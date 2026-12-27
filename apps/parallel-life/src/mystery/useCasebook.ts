import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { apiSessionRevision, getAccessToken } from "@/shared/api/client";
import { currentUnifiedState } from "@/features/auth/unified/session";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { requestNarration, verifyStoryOwner } from "../storyText";
import { files, possibilities } from "./cases";
import {
  decode, examine, followupQuestion, promptFor, start, submit, verdict, type Investigation,
} from "./progress";

export function useCasebook(owner: string, dismiss: () => void) {
  const key = "parallel-life:harbor-case:v1:" + encodeURIComponent(owner) + ":";
  const revision = apiSessionRevision.value;
  const epoch = currentUnifiedState().auth_epoch;
  const initial = getAccessToken();
  const data = shallowRef<(Investigation | null)[]>([]);
  const invalid = ref<number[]>([]);
  const index = ref(-1), witness = ref(0), focus = ref(-1);
  const busy = ref(false), sending = ref(false), message = ref(""), error = ref("");
  const carrier = ref(""), stop = ref(""), question = ref(""), consent = ref(false);
  const file = computed(() => files[index.value]);
  const run = computed(() => data.value[index.value]);
  const result = computed(() => run.value ? verdict(run.value) : "open");
  const hold = computed(() => data.value.findIndex(row => row?.interview?.state === "pending"));
  const options = computed(() => run.value ? possibilities(file.value,run.value.marked).size : 0);
  const followup = computed(() => !!navigator.locks && hold.value < 0 && !invalid.value.length &&
    !run.value?.interview && result.value === "open");
  let live = true, source: (string | null)[] = [];
  let controller: AbortController | undefined;

  function current() {
    if (!live || !owner || revision !== apiSessionRevision.value || !getAccessToken()) return false;
    const session = currentUnifiedState();
    return UNIFIED_AUTH_ENABLED ? session.subject === owner && session.auth_epoch === epoch : initial === getAccessToken();
  }

  function clearInput() {
    question.value = carrier.value = stop.value = message.value = error.value = "";
    consent.value = false;
    witness.value = 0;
    focus.value = -1;
  }

  /** 每案独立存取。异常记录不覆盖，也不能借切换案卷跳过尚未核实的模型请求。 */
  function read() {
    if (!current()) return;
    try {
      source = files.map((_, i) => localStorage.getItem(key + i));
      invalid.value = [];
      data.value = source.map((raw,i) => {
        if (raw === null) return null;
        try { return decode(raw,i); }
        catch { invalid.value.push(i); return null; }
      });
      if (index.value >= 0 && !run.value) index.value = -1;
    } catch {
      data.value = [];
      index.value = -1;
      error.value = "无法读取本机案卷，请检查浏览器存储权限。";
    }
  }

  /** 同一浏览器按账号串行写入；过期页面不能替换另一页的答卷或费用回执。 */
  async function commit(next: Investigation, reserving = false) {
    const save = () => {
      if (!current() || localStorage.getItem(key + next.file) !== source[next.file]) throw new Error("stale");
      if (reserving && files.some((_,i) => source[i] !== localStorage.getItem(key + i))) throw new Error("stale");
      const raw = JSON.stringify(next);
      decode(raw,next.file);
      localStorage.setItem(key + next.file,raw);
      source[next.file] = raw;
      data.value = data.value.map((row,i) => i === next.file ? next : row);
    };
    if (navigator.locks) await navigator.locks.request(key,save);
    else save();
  }

  function failed(e: unknown) {
    const stale = e instanceof Error && e.message === "stale";
    clearInput();
    read();
    error.value = stale ? "另一窗口已更新进度，请核对后再选。" : "本次操作未能确认保存，请先检查本机存储。";
  }

  async function update(next: Investigation, done?: () => void) {
    if (busy.value || !current()) return;
    busy.value = true;
    message.value = error.value = "";
    try {
      await commit(next);
      if (current()) done?.();
    } catch (e) { if (current()) failed(e); }
    finally { busy.value = false; }
  }

  async function open(i: number, restart = false) {
    if (!current() || busy.value || !files[i]) return;
    clearInput();
    read();
    if (!data.value.length) return;
    if (invalid.value.includes(i)) {
      if (!window.confirm("案卷无法核对。请先核对本人钱包。确认用新一局替换损坏的本机记录？")) return;
    } else if (restart) {
      if (hold.value === i || !window.confirm("重新调查会替换本案进度和已保存对话，不影响其他案件。继续？")) return;
    } else if (data.value[i]) {
      index.value = i;
      message.value = "已恢复本机案卷。";
      return;
    }
    await update(start(i),() => {
      invalid.value = invalid.value.filter(n => n !== i);
      index.value = i;
    });
  }

  function toList() {
    if (busy.value) return;
    index.value = -1;
    clearInput();
    read();
  }

  function inspect(id: number) {
    if (!run.value || busy.value || !file.value.clues[id]) return;
    const next = examine(run.value,id);
    if (next) void update(next, () => { focus.value = id; message.value = "已取得证物：" + file.value.clues[id].proof; });
    else if (run.value.asked.includes(id)) focus.value = id;
  }

  function mark(id: number) {
    const record = run.value;
    if (!record || result.value !== "open" || !record.asked.includes(id)) return;
    const marked = record.marked.includes(id) ? record.marked.filter(n => n !== id) : [...record.marked,id];
    void update({ ...record, marked });
  }

  function report() {
    const record = run.value;
    if (!record || result.value !== "open" || !carrier.value || !stop.value) return;
    if (options.value !== 1) {
      message.value = "目前圈出的依据还不能锁定唯一去向，不扣机会。请再询问证人或勾选已有证物。";
      return;
    }
    const next = submit(record,carrier.value + ":" + stop.value);
    if (!next) { message.value = "已经排除过这个组合，请重新推理。"; return; }
    void update(next, () => {
      if (verdict(next) === "open") message.value = "推断与所选证物矛盾，还剩一次机会。可继续调查或重新选择。";
    });
  }

  async function ask() {
    const record = run.value, clue = focus.value, text = question.value.trim();
    if (!record || !current() || !record.asked.includes(clue) || busy.value || !followup.value ||
        !consent.value || !followupQuestion(text)) return;
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(115000)]);
    const prompt = promptFor(file.value,clue,text);
    controller = request;
    busy.value = sending.value = true;
    consent.value = false;
    error.value = message.value = "";
    try {
      // 先确认主站账号和费用标记，再进行唯一一次请求；角色补充永不成为判案输入。
      await navigator.locks.request(key + "interview", { ifAvailable: true }, async lock => {
        if (!lock) { error.value = "另一窗口正在追问，本次未发送。"; return; }
        const verified = await verifyStoryOwner(owner,epoch,signal);
        if (!current()) return;
        if (!verified || signal.aborted) {
          error.value = "未确认当前账号或已停止，本次追问未发送。";
          return;
        }
        const pending = { ...record, interview: { clue, question: text, state: "pending" as const } };
        await commit(pending,true);
        if (!current() || signal.aborted) return;
        const answer = await requestNarration(prompt,signal);
        if (!current() || signal.aborted) return;
        // 同局另一页面可继续查案，迟到的台词只补入原证言。
        await navigator.locks.request(key, () => {
          if (!current() || signal.aborted) return;
          read();
          const latest = data.value[record.file];
          if (latest?.id !== record.id || latest.interview?.state !== "pending" ||
              latest.interview.clue !== clue || latest.interview.question !== text) throw new Error("stale");
          const completed: Investigation = {
            ...latest, interview: { state: "done", clue, question: text, text: answer },
          };
          const raw = JSON.stringify(completed);
          decode(raw,record.file);
          localStorage.setItem(key + record.file,raw);
          read();
        });
        question.value = "";
      });
    } catch (e) {
      if (current() && hold.value < 0) failed(e);
    } finally {
      controller = undefined;
      busy.value = sending.value = false;
    }
  }

  async function reconcile() {
    const record = data.value[hold.value];
    if (!current() || busy.value || record?.interview?.state !== "pending" || !navigator.locks) return;
    if (!window.confirm("已核对本人钱包？这次追问将封存，不会再次发送。")) return;
    const next: Investigation = { ...record, interview: { ...record.interview, state: "closed" } };
    await navigator.locks.request(key + "interview", { ifAvailable: true }, async lock => {
      if (lock) await update(next);
      else error.value = "另一窗口的追问还没有结束。";
    });
  }

  function interrupt() { controller?.abort(); }
  function close() { live = false; interrupt(); dismiss(); }
  function changed(event: StorageEvent) {
    if (!current()) { if (owner) close(); return; }
    if (!busy.value && (!event.key || event.key.startsWith(key))) {
      clearInput();
      read();
      message.value = "已同步另一窗口的调查进度。";
    }
  }

  watch([question,focus,witness], () => { consent.value = false; }, { flush: "sync" });
  watch(apiSessionRevision,close,{ flush: "sync" });
  onMounted(() => {
    read();
    window.addEventListener("storage",changed);
    window.addEventListener("pagehide",close);
  });
  onUnmounted(() => {
    live = false;
    interrupt();
    window.removeEventListener("storage",changed);
    window.removeEventListener("pagehide",close);
  });
  return {
    data,invalid,index,witness,focus,busy,sending,message,error,carrier,stop,question,consent,
    file,run,result,hold,options,followup,open,toList,inspect,mark,report,ask,reconcile,interrupt,close,
  };
}
