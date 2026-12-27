import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { currentUnifiedState } from "@/features/auth/unified/session";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { apiSessionRevision, getAccessToken } from "@/shared/api/client";
import { requestNarration, verifyStoryOwner } from "../storyText";
import { cavernKey, decode, updateJournal } from "./journal";
import { explore, guidePrompt, routes, topics, type Difficulty, type Expedition, type Topic } from "./expedition";

export function useExpedition(owner: string, dismiss: () => void) {
  const key = cavernKey(owner);
  const epoch = currentUnifiedState().auth_epoch;
  const revision = apiSessionRevision.value;
  const initialToken = getAccessToken();
  const run = shallowRef<Expedition | null>(null);
  const state = computed(() => run.value && explore(run.value));
  const choices = computed(() => state.value ? routes(state.value) : []);
  const selected = ref<number | null>(null);
  const route = computed(() => choices.value.find(option => option.node === selected.value));
  const difficulty = ref<Difficulty>("coast");
  const busy = ref(false), invalid = ref(false), restarting = ref(false);
  const sending = ref(false), reviewing = ref(false), consent = ref(false);
  const topic = ref<Topic>(topics[0]);
  const note = ref(""), error = ref("");
  const canAsk = computed(() => !!navigator.locks && !run.value?.guide && !!state.value?.turn &&
    state.value.status === "exploring");
  let raw: string | null = null;
  let live = true;
  let request: AbortController | undefined;

  function current() {
    if (!live || !owner || revision !== apiSessionRevision.value || !getAccessToken()) return false;
    const session = currentUnifiedState();
    return UNIFIED_AUTH_ENABLED ? session.subject === owner && session.auth_epoch === epoch : getAccessToken() === initialToken;
  }
  function reset() {
    note.value = error.value = "";
    selected.value = null;
    consent.value = reviewing.value = restarting.value = false;
  }

  /** 恢复时不启动任何模型或图片接口。 */
  function read() {
    reset();
    run.value = null;
    invalid.value = false;
    if (!owner) return;
    if (!current()) { error.value = "账号尚未确认，请重新登录后再打开。"; return; }
    try { raw = localStorage.getItem(key); }
    catch { error.value = "无法访问本机存档，请检查浏览器存储权限。"; return; }
    try {
      run.value = decode(raw);
      if (run.value) {
        difficulty.value = run.value.difficulty;
        note.value = "已恢复本机进度。";
      }
    } catch {
      invalid.value = true;
      error.value = "现有路线无法核对，未覆盖存档，也未重新呼叫向导。";
    }
  }

  async function commit(next: Expedition) {
    const expected = raw;
    const saved = await updateJournal(key,current, stored => {
      if (stored !== expected) throw new Error("conflict");
      return next;
    });
    if (!current()) return;
    raw = saved.raw;
    run.value = saved.value;
    invalid.value = false;
    reset();
    note.value = "已自动存档";
  }

  function failed(cause: unknown) {
    if (!current()) return;
    if (cause instanceof Error && cause.message === "conflict") {
      read();
      note.value = "其他窗口已更改进度，请重新选择。";
    } else error.value = "无法保存本次操作，未继续前进。请检查浏览器存储空间。";
  }

  function restart() {
    if (!current() || busy.value || run.value?.guide?.state === "pending") return;
    if (invalid.value && !window.confirm("请先核对本人钱包。重新出发将替换已损坏的路线，不会重新发出旧请求。继续？")) return;
    reset();
    restarting.value = true;
  }

  async function start() {
    if (!current() || busy.value || ((invalid.value || run.value) && !restarting.value) ||
        run.value?.guide?.state === "pending") return;
    busy.value = true;
    try {
      await commit({ version:1, id:crypto.randomUUID(), difficulty:difficulty.value, steps:[] });
    } catch (cause) { failed(cause); }
    finally { busy.value = false; }
  }

  /** 确认时再核对相邻、涨潮和装备条件；存档写成之后才显示新地点。 */
  async function move() {
    const old = run.value;
    const crossing = route.value;
    if (busy.value || !current() || !old || !crossing || crossing.reason || restarting.value || reviewing.value) return;
    busy.value = true;
    try {
      await commit({ ...old, steps:[...old.steps, crossing.node] });
    } catch (cause) { failed(cause); }
    finally { busy.value = false; }
  }

  /** 同账号单局只占用一次可选向导。先落盘待核标记，后发送；未知结果不可自动重试。 */
  async function ask() {
    const old = run.value, question = topic.value;
    if (!current() || !old || !canAsk.value || busy.value || !reviewing.value || !consent.value) return;
    const controller = new AbortController();
    request = controller;
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(115000)]);
    const active = () => current() && !signal.aborted;
    const index = old.steps.length;
    busy.value = sending.value = true;
    reset();
    try {
      await navigator.locks.request(key + ":guide", { ifAvailable:true }, async lock => {
        if (!lock) { error.value = "另一窗口正在询问向导，本次没有发送。"; return; }
        if (!await verifyStoryOwner(owner,epoch,signal) || !active()) {
          error.value = "尚未确认登录或已停止，本次未发送。";
          return;
        }
        const marker = { at:index, topic:question, state:"pending" as const };
        await commit({ ...old, guide:marker });
        if (!active()) return;
        const text = await requestNarration(guidePrompt(old,question),signal);
        if (!active()) return;
        // 其他窗口可继续探索。只补原局该步的回答，绝不覆盖新路线。
        const saved = await updateJournal(key,active, stored => {
          const latest = decode(stored);
          if (!latest || latest.id !== old.id || latest.guide?.state !== "pending" ||
            latest.guide.at !== index || latest.guide.topic !== question ||
            old.steps.some((node,i) => latest.steps[i] !== node)) throw new Error("conflict");
          return { ...latest, guide:{ ...marker, state:"done", text } };
        });
        if (!active()) return;
        raw = saved.raw;
        run.value = saved.value;
        note.value = "向导回答已记入原步骤。";
      });
    } catch (cause) {
      if (current() && run.value?.guide?.state !== "pending") {
        if (cause instanceof Error && cause.message === "conflict") failed(cause);
        else error.value = "未能核对身份或写入待核标记，未发送向导请求。";
      }
    } finally {
      request = undefined;
      busy.value = sending.value = false;
      if (current()) sync();
    }
  }

  async function reconcile() {
    const old = run.value;
    if (!current() || busy.value || !old || old.guide?.state !== "pending" || !navigator.locks) return;
    if (!window.confirm("已核对本人钱包？本局将保留原路线，不补发向导请求。")) return;
    const guide = { ...old.guide, state:"closed" as const };
    busy.value = true;
    try {
      await navigator.locks.request(key + ":guide", { ifAvailable:true }, async lock => {
        if (!lock) { error.value = "另一窗口仍在等待向导回答。"; return; }
        await commit({ ...old,guide });
      });
    } catch (cause) { failed(cause); }
    finally { busy.value = false; }
  }

  function stop() { request?.abort(); }
  function close() { live = false; stop(); dismiss(); }
  function sync() {
    if (!current()) { if (owner) close(); return; }
    if (busy.value) return;
    try {
      if (raw !== localStorage.getItem(key)) {
        read();
        note.value = "已同步另一个窗口的进度。";
      }
    } catch { error.value = "暂时无法核对本机进度。"; }
  }
  function changed(event: StorageEvent) {
    if (!event.key || event.key === key || event.key === "parallellines.access_token" || event.key === "access_token") sync();
  }
  watch(apiSessionRevision,close,{ flush:"sync" });
  watch(topic, () => { consent.value = false; }, { flush:"sync" });
  onMounted(() => {
    read();
    window.addEventListener("storage",changed);
    window.addEventListener("focus",sync);
    window.addEventListener("pagehide",close);
  });
  onUnmounted(() => {
    live = false;
    stop();
    window.removeEventListener("storage",changed);
    window.removeEventListener("focus",sync);
    window.removeEventListener("pagehide",close);
  });
  return {
    run,state,choices,selected,route,difficulty,busy,invalid,restarting,sending,reviewing,consent,topic,
    note,error,canAsk,read,restart,start,move,ask,stop,reconcile,close,
  };
}
