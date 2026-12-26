import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { apiGet, apiSessionRevision, getAccessToken } from "@/shared/api/client";
import { currentUnifiedState, preparePrimarySubmission } from "@/features/auth/unified/session";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { fresh, replay, type Reading, type Trade, type Voyage } from "./journey";
import { decodeVoyage, finishReading, localName, SaveConflict, storeVoyage, voyageKey } from "./save";
import { narratorPrompt, requestNarration } from "./narration";

export function useVoyage(owner: string, cardName: string | undefined, dismiss: () => void) {
  const run = shallowRef<Voyage | null>(null);
  const state = computed(() => run.value ? replay(run.value) : null);
  const notice = ref(""), issue = ref(""), selected = ref("");
  const busy = ref(false), reviewing = ref(false), confirmed = ref(false), invalid = ref(false);
  const restarting = ref(false), trade = ref<Trade>("maker");
  const name = ref(localName(cardName) ? cardName : "阿灯");
  const choice = computed(() => state.value?.next?.options.find(item => item.id === selected.value));
  const pending = computed(() => run.value?.turns.findIndex(turn => turn.reading?.state === "pending") ?? -1);
  const last = computed(() => state.value?.journal.at(-1));
  const canRead = computed(() => !!last.value && !last.value.reading && pending.value < 0 && !!navigator.locks);
  const version = apiSessionRevision.value;
  const epoch = currentUnifiedState().auth_epoch;
  const initialToken = getAccessToken();
  let snapshot: string | null = null;
  let live = true;
  let generation = 0;
  let asking: AbortController | undefined;
  const key = voyageKey(owner);

  function current() {
    if (!live || !owner || apiSessionRevision.value !== version || !getAccessToken()) return false;
    if (!UNIFIED_AUTH_ENABLED) return getAccessToken() === initialToken;
    const login = currentUnifiedState();
    return login.subject === owner && login.auth_epoch === epoch;
  }

  function resetSelection() {
    selected.value = "";
    confirmed.value = reviewing.value = restarting.value = false;
    notice.value = issue.value = "";
  }

  /** 恢复只读取本机结果；未决请求即使来自上个页面也不能触发补写。 */
  function load() {
    generation++;
    resetSelection();
    run.value = null;
    invalid.value = false;
    if (!owner) return;
    if (!current()) { issue.value = "当前身份尚未确认，请重新登录。"; return; }
    try {
      snapshot = localStorage.getItem(key);
    } catch {
      issue.value = "无法访问本机存档，请检查浏览器存储权限。";
      return;
    }
    try {
      run.value = decodeVoyage(snapshot);
      if (run.value) notice.value = "已恢复本机存档，未调用模型。";
    } catch {
      invalid.value = true;
      issue.value = "现有存档无法核对，已停止读取。不会自动覆盖，也不会重新生成旁白。";
    }
  }

  async function commit(next: Voyage, expected: number) {
    const raw = await storeVoyage(owner, snapshot, next, () => current() && expected === generation);
    if (!current() || expected !== generation) throw new SaveConflict();
    snapshot = raw;
    run.value = next;
  }

  function writeProblem(error: unknown) {
    if (error instanceof SaveConflict) {
      load();
      notice.value = "存档或身份已变化，旧操作未覆盖新进度。";
    } else issue.value = "未能写入本机存档，已保留上一次进度。请检查存储空间。";
  }

  /** 开局和确认动作共用同一写入关口；不先扣库存再等存档。 */
  async function move(start = false) {
    if (busy.value || !current() || (invalid.value && !restarting.value)) return;
    const old = run.value;
    const chosen = choice.value;
    if (start) {
      if ((old && (!restarting.value || pending.value >= 0)) || !localName(name.value.trim())) return;
    } else if (!old || !chosen || chosen.reason || restarting.value) return;
    const next = start ? fresh(trade.value, name.value.trim()) : {
      ...old!, revision: old!.revision + 1, turns: [...old!.turns, { action: chosen!.id }],
    };
    const expected = generation;
    busy.value = true;
    try {
      await commit(next, expected);
      invalid.value = false;
      resetSelection();
      notice.value = "已保存到此浏览器。";
    } catch (error) {
      if (live && expected === generation) writeProblem(error);
    } finally { busy.value = false; }
  }

  function withReading(old: Voyage, index: number, reading: Reading): Voyage {
    return { ...old, revision: old.revision + 1, turns: old.turns.map((turn, i) =>
      i === index ? { action: turn.action, reading } : turn) };
  }

  /** 费用不明时可继续本机游玩；仅核对后封存已尝试的这一幕，不能再提交它。 */
  async function reconcile() {
    if (busy.value || !run.value || pending.value < 0 || !current() || !navigator.locks) return;
    if (!window.confirm("已核对本人钱包？本幕将保留原文，不会补发模型请求。")) return;
    const expected = generation;
    const next = withReading(run.value, pending.value, { state: "closed" });
    busy.value = true;
    try {
      await navigator.locks.request(key + ":narration", { ifAvailable: true }, async lock => {
        if (!lock) { issue.value = "另一窗口仍在生成，请等它结束后再核对。"; return; }
        await commit(next, expected);
        resetSelection();
        notice.value = "已封存本次尝试，未重发。";
      });
    } catch (error) {
      if (live && expected === generation) writeProblem(error);
    } finally { busy.value = false; }
  }

  /** 续期、重核归属、持久化待核标记后才发一次请求；成功正文随该幕存档，失败绝不重放。 */
  async function narrate() {
    const original = run.value, entry = last.value;
    if (!current() || !original || !entry || !canRead.value || !reviewing.value ||
      !confirmed.value || busy.value || !navigator.locks) return;
    const expected = generation;
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(115000)]);
    const active = () => current() && !signal.aborted && generation === expected;
    const index = original.turns.length - 1;
    asking = request;
    busy.value = true;
    resetSelection();
    try {
      await navigator.locks.request(key + ":narration", { ifAvailable: true }, async lock => {
        if (!lock) { issue.value = "另一窗口正在补写旁白，本次未发送。"; return; }
        await preparePrimarySubmission(owner, epoch);
        if (!active()) return;
        // 非统一登录没有可复核的会话代次。只在本人同意付费之后、发送之前核实账号。
        if (!UNIFIED_AUTH_ENABLED) {
          const me = await apiGet<{ id: string }>("/auth/me", {
            signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), redirect: "error",
          });
          if (me.id !== owner || !active()) {
            close();
            return;
          }
        }
        const marked = withReading(original, index, { state: "pending" });
        await commit(marked, expected);
        if (!active()) return;
        const text = await requestNarration(narratorPrompt(original.trade, entry), signal);
        if (!active()) return;
        const completed = await finishReading(owner, marked, text, active);
        if (!active()) return;
        snapshot = completed.raw;
        run.value = completed.latest;
        notice.value = "旁白已保存。重新打开不会再次生成。";
      });
    } catch (error) {
      if (live && expected === generation) {
        if (error instanceof SaveConflict) writeProblem(error);
        else if (pending.value < 0) issue.value = "未能确认登录或写入存档，未发起生成。";
      }
    } finally {
      if (asking === request) asking = undefined;
      busy.value = false;
    }
  }

  function stop() { asking?.abort(); }
  function recover() {
    if (!invalid.value || busy.value || !current()) return;
    if (!window.confirm("存档无法核对。请先核对本人钱包，重新启程会替换这份存档，不会补发旧请求。继续？")) return;
    restarting.value = true;
  }
  function close() { stop(); live = false; dismiss(); }
  function sync() {
    if (owner && !current()) { close(); return; }
    if (busy.value) return;
    try {
      if (owner && localStorage.getItem(key) !== snapshot) {
        load();
        notice.value = "另一窗口已更新存档，请重新选择。";
      }
    } catch { issue.value = "暂时无法核对本机存档。"; }
  }
  function changed(e: StorageEvent) {
    if (!e.key || e.key === key || e.key === "parallellines.access_token" || e.key === "access_token") sync();
  }
  watch(apiSessionRevision, close, { flush: "sync" });
  onMounted(() => {
    load();
    window.addEventListener("storage", changed);
    window.addEventListener("focus", sync);
    window.addEventListener("pagehide", close);
  });
  onUnmounted(() => {
    live = false;
    stop();
    window.removeEventListener("storage", changed);
    window.removeEventListener("focus", sync);
    window.removeEventListener("pagehide", close);
  });

  return {
    run, state, choice, selected, name, trade, pending, last, canRead, notice, issue, busy, reviewing,
    confirmed, restarting, invalid, load, recover, move, narrate, reconcile, stop, close,
  };
}
