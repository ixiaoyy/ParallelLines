import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { apiSessionRevision, getAccessToken } from "@/shared/api/client";
import { currentUnifiedState } from "@/features/auth/unified/session";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { requestNarration, verifyStoryOwner } from "../storyText";
import {
  advance, completed, debatePrompt, decodeDebate, finish, motions, opposite, pending, start,
  transcript, validText, type Debate, type Persona, type Side,
} from "./debate";

export function useDebate(owner: string, dismiss: () => void) {
  const key = "parallel-life:debate:v1:" + encodeURIComponent(owner);
  const epoch = currentUnifiedState().auth_epoch;
  const revision = apiSessionRevision.value;
  const initial = getAccessToken();
  const run = shallowRef<Debate | null>(null);
  const motion = ref<string>(motions[0].text), side = ref<Side>("for"), persona = ref<Persona>("skeptic");
  const draft = ref(""), note = ref("");
  const confirmed = ref(false), busy = ref(false), preparing = ref(false), choosing = ref(true);
  const invalid = ref(false), sending = ref(false), message = ref(""), error = ref("");
  const waiting = computed(() => !!run.value && pending(run.value));
  const ended = computed(() => !!run.value && completed(run.value));
  const canSpeak = computed(() => !!run.value && !waiting.value && !ended.value && validText(draft.value.trim(),320));
  const prompt = computed(() => run.value ? debatePrompt(run.value,draft.value.trim()) : null);
  const locks = !!navigator.locks;
  let live = true, raw: string | null = null;
  let request: AbortController | undefined;

  function current() {
    if (!live || !owner || revision !== apiSessionRevision.value || !getAccessToken()) return false;
    const session = currentUnifiedState();
    return UNIFIED_AUTH_ENABLED ? session.subject === owner && session.auth_epoch === epoch :
      initial === getAccessToken();
  }

  function reset() {
    message.value = error.value = draft.value = "";
    preparing.value = confirmed.value = false;
  }

  /** 在同一个账号的本机空间恢复。恢复不触发续费、模型调用或新一轮发言。 */
  function load() {
    reset();
    run.value = null;
    invalid.value = false;
    choosing.value = true;
    note.value = "";
    if (!owner) return;
    if (!current()) { error.value = "请先确认主站登录。"; return; }
    try { raw = localStorage.getItem(key); }
    catch { error.value = "无法读取本机记录，请检查浏览器存储权限。"; return; }
    try {
      run.value = decodeDebate(raw);
      if (run.value) {
        note.value = run.value.reflection;
        choosing.value = false;
        message.value = "已恢复本局，未发送新请求。";
      }
    } catch {
      invalid.value = true;
      error.value = "本机记录无法核对，不会自动覆盖或重发。";
    }
  }

  /** 通过本机版本比较防止旧标签重复提交或覆盖新一局的记录。 */
  async function commit(next: Debate, expected: string | null) {
    const save = () => {
      if (!current() || expected !== localStorage.getItem(key)) throw new Error("stale");
      const encoded = JSON.stringify(next);
      const checked = decodeDebate(encoded);
      localStorage.setItem(key,encoded);
      raw = encoded;
      run.value = checked;
      invalid.value = choosing.value = false;
      reset();
      note.value = next.reflection;
      message.value = "已保存到本机。";
    };
    if (locks) await navigator.locks.request(key,save);
    else save();
  }

  function failed(cause: unknown) {
    if (!current()) return;
    if (cause instanceof Error && cause.message === "stale") {
      load();
      message.value = "另一窗口已更新对局。未覆盖新的记录。";
    } else error.value = "未能保存本机记录，请检查存储权限与空间。";
  }

  async function write(next: Debate) {
    if (!current() || busy.value || waiting.value) return;
    busy.value = true;
    try { await commit(next,raw); }
    catch (cause) { failed(cause); }
    finally { busy.value = false; }
  }

  function begin() {
    if (!choosing.value || !validText(motion.value.trim(),100) || busy.value || waiting.value) return;
    if (invalid.value && !window.confirm("请先核对本人钱包。确认用新一局替换损坏的记录？")) return;
    if (run.value && !window.confirm("确认替换上一局的发言和复盘？需要保留时请先下载。")) return;
    void write(start({ motion:motion.value.trim(),side:side.value,persona:persona.value }));
  }

  function setup(swap: boolean) {
    if (busy.value || !run.value || waiting.value) return;
    if (!mayDiscard()) return;
    reset();
    motion.value = run.value.motion;
    side.value = swap ? opposite(run.value.side) : run.value.side;
    persona.value = run.value.persona;
    choosing.value = true;
  }

  function local() {
    if (!run.value || !canSpeak.value || busy.value || preparing.value) return;
    void write(advance(run.value,draft.value.trim(),"script"));
  }

  function review() {
    if (!run.value || !canSpeak.value || !prompt.value || busy.value || !locks) return;
    message.value = error.value = "";
    preparing.value = true;
    confirmed.value = false;
  }

  /** 一轮只发一次。先把本轮原话和待核状态写成，再调用模型；核验失败不得写入新轮次。 */
  async function send() {
    const old = run.value, payload = prompt.value, speech = draft.value.trim(), before = raw;
    if (!old || !payload || !confirmed.value || !preparing.value || !current() || busy.value || !locks) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(115000)]);
    const active = () => current() && !signal.aborted;
    request = controller;
    busy.value = sending.value = true;
    confirmed.value = false;
    error.value = message.value = "";
    let sent = false;
    try {
      await navigator.locks.request(key + ":reply", { ifAvailable:true }, async lock => {
        if (!lock) { error.value = "另一窗口正在等待辩手，本轮未发送。"; return; }
        if (!await verifyStoryOwner(owner,epoch,signal) || !active()) {
          error.value = "尚未确认当前账号或已停止，未发送本轮发言。";
          return;
        }
        const next = advance(old,speech,"pending");
        await commit(next,before);
        if (!active()) return;
        sent = true;
        const marked = raw;
        const text = await requestNarration(payload,signal);
        if (!active()) return;
        await commit(finish(next,text),marked);
      });
    } catch (cause) {
      if (!current()) return;
      if (cause instanceof Error && cause.message === "stale") failed(cause);
      else if (!sent && !waiting.value) error.value = "无法确认会话或保存发送记录，未发起生成。";
    } finally {
      request = undefined;
      sending.value = busy.value = false;
      if (current()) sync();
    }
  }

  /** 丢失回包时，不允许为已经提交的同一轮再申请一次模型调用。 */
  async function reconcile() {
    const old = run.value, before = raw;
    if (!current() || busy.value || !old || !waiting.value || !locks) return;
    if (!window.confirm("已核对本人钱包？本轮将用本机陪练完成，不会重发或撤销原请求。")) return;
    busy.value = true;
    try {
      await navigator.locks.request(key + ":reply", { ifAvailable:true }, async lock => {
        if (!lock) { error.value = "请等另一窗口的请求结束后再核对。"; return; }
        await commit(finish(old,null),before);
      });
    } catch (cause) { failed(cause); }
    finally { busy.value = false; }
  }

  function recordNote() {
    if (run.value && ended.value && (!note.value.trim() || validText(note.value.trim(),500))) {
      void write({ ...run.value, reflection:note.value.trim() });
    }
  }

  function download() {
    if (!run.value || !current() || busy.value) return;
    try {
      const url = URL.createObjectURL(new Blob([transcript(run.value)], { type:"text/plain;charset=utf-8" }));
      window.setTimeout(() => URL.revokeObjectURL(url),30000);
      const link = document.createElement("a");
      link.href = url;
      link.download = "雾港辩论记录.txt";
      link.click();
      message.value = "已将本局保存的记录交给浏览器下载。";
    } catch { error.value = "未能下载记录，本机保存内容没有变化。"; }
  }

  function stop() { request?.abort(); }
  function mayDiscard() {
    if (!draft.value.trim() && (!run.value || note.value.trim() === run.value.reflection) && !sending.value) return true;
    return window.confirm("离开会丢弃尚未保存的输入，停止等待不会撤销已经发出的请求。继续？");
  }
  function leave() { live = false; stop(); dismiss(); }
  function close() { if (mayDiscard()) leave(); }
  function sync() {
    if (!current()) { if (owner) leave(); return; }
    if (busy.value) return;
    try {
      if (raw !== localStorage.getItem(key)) {
        load();
        message.value = "已同步另一个窗口的对局，原输入未发送。";
      }
    } catch { error.value = "暂时无法核对本机版本。"; }
  }
  function changed(event: StorageEvent) {
    if (!event.key || event.key === key || event.key === "parallellines.access_token" || event.key === "access_token") sync();
  }
  watch(apiSessionRevision,leave,{flush:"sync"});
  watch(draft,() => { confirmed.value = false; },{flush:"sync"});
  onMounted(() => {
    load();
    window.addEventListener("storage",changed);
    window.addEventListener("focus",sync);
    window.addEventListener("pagehide",leave);
  });
  onUnmounted(() => {
    live = false;
    stop();
    window.removeEventListener("storage",changed);
    window.removeEventListener("focus",sync);
    window.removeEventListener("pagehide",leave);
  });
  return {
    run,motion,side,persona,draft,note,confirmed,busy,preparing,choosing,invalid,sending,
    message,error,waiting,ended,canSpeak,prompt,locks,load,begin,setup,local,review,send,reconcile,recordNote,download,stop,close,
  };
}
