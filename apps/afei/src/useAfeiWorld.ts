import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useCurrentUser } from "@/features/auth/queries";
import { ApiError, apiGet, apiPost, apiSessionRevision, publicApiGet } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";

export type PropKey =
  | "desk"
  | "bookshelf"
  | "badge"
  | "cat_box"
  | "pot"
  | "rent_notice"
  | "chair"
  | "parcel"
  | "plant";

export interface RoomProp {
  key: PropKey;
  label: string;
  state: string;
  event_id: number | null;
  updated_at: string | null;
}

export interface PropEvent {
  prop: RoomProp;
  event: Entry | null;
}

export interface AwayItem {
  kind: "suggestion_echo" | "milestone" | "story";
  event_id: number | null;
  occurred_at: string;
  content: string;
  prop_key: PropKey | null;
  outcome: "followed" | "resisted" | "interrupted" | null;
  suggested_action: string | null;
}

export interface AwaySummary {
  should_show: boolean;
  since_version: number | null;
  current_version: number;
  away_hours: number;
  items: AwayItem[];
  quiet_line: string | null;
}

export type ResidenceKind = "studio" | "sunny";

export interface AfeiContact {
  key: "neighbor" | "clerk" | "landlord";
  name: string;
  stage: number;
  last_line: string;
}

export interface AfeiChapter {
  code: string;
  title: string;
  summary: string;
  day: number;
  event_id: number | null;
}

type World = ApiSchema<"AfeiSnapshot"> & {
  room_props?: Partial<Record<PropKey, RoomProp>>;
  residence?: ResidenceKind;
  contacts?: AfeiContact[];
  chapters?: AfeiChapter[];
};
type Me = ApiSchema<"AfeiMe">;
export type Choice =
  | ApiSchema<"AfeiRequest">["action_type"]
  | "shim_desk"
  | "add_blanket"
  | "tend_plant";
type Request = { action_type: Choice; request_id: string };
export type Entry = ApiSchema<"AfeiEntry">;
type Page = ApiSchema<"AfeiPage">;
type Update = Omit<ApiSchema<"AfeiUpdate">, "world"> & { world: World | null };
type Result = Omit<ApiSchema<"AfeiResult">, "world"> & { world: World };

const SEEN_VERSION_KEY = "parallellines.afei.seen_version.v1";

function readSeenVersion(): number | null {
  try {
    const raw = localStorage.getItem(SEEN_VERSION_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeSeenVersion(version: number) {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, String(version));
  } catch {
    // 隐私模式或存储受限时忽略，不影响房间正常展示。
  }
}

export const attributes: Record<string,string> = {
  health:"健康", satiety:"饱腹", mood:"心情", energy:"精力", stress:"压力",
};
export const choices: Record<Choice, [string, number, number]> = {
  feed_noodles: ["泡面", 1, 5], feed_fruit: ["水果", 1, 5], feast: ["大餐", 2, 5],
  encourage: ["鼓励", 1, 10], play: ["陪玩", 1, 7], study: ["学习", 1, 8],
  exercise: ["运动", 1, 9], work: ["工作", 1, 6], sleep: ["休息", 1, 4],
  book: ["送书", 2, 8], startup: ["创业", 3, 13],
  shim_desk: ["垫桌脚", 1, 8], add_blanket: ["铺毛毯", 1, 10], tend_plant: ["照料绿萝", 1, 2],
};

/** 统一按接口的北京时间显示，忽略客户端本地时区。 */
export function stamp(time: string) {
  return time.slice(5,16).replace("T", " ");
}

/** 后端和日记以整数分结算，展示时再换算成虚拟元。 */
export function yuan(cents: number) {
  return (cents / 100).toFixed(2) + " 元";
}

/** 只显示实际生效的数值，不预先推算操作结果。 */
export function changes(entry: Entry) {
  return Object.entries(entry.effects).map(([key,value]) => {
    const sign = value > 0 ? "+" : "";
    return key === "balance" ? sign + yuan(value) : attributes[key] + sign + value;
  }).join("  ");
}

/** 公共同步与账号请求隔离，切换账号不沿用私人历史、额度或未确认的写入。 */
export function useAfeiWorld() {
  const current = useCurrentUser();
  const uid = computed(() => current.data.value?.id);
  const world = ref<World>();
  const me = ref<Me>();
  const time = ref("");
  const error = ref("");
  const accountError = ref("");
  const pending = ref<Request>();
  const busy = ref(false);
  const failure = ref("");
  const receipt = ref<{ entry: Entry; replayed: boolean }>();
  const list = ref<Entry[]>([]);
  const cursor = ref<number|null>(null);
  const loading = ref(false);
  const listError = ref("");
  const away = ref<AwaySummary>();
  const awayVisible = ref(false);
  const propDetail = ref<PropEvent>();
  const propLoading = ref(false);
  const propError = ref("");
  let initialSeenVersion = readSeenVersion();
  let awayLoaded = false;
  let privateList = false;
  let timer = 0;
  let delay = 15000;
  let poll: AbortController | undefined;
  let session = new AbortController();
  let page: AbortController | undefined;
  let revision = 0;

  /** 拉取「你不在的时候」缺席简报；登录态携带个人建议回响，风平浪静时不弹窗。 */
  async function loadAway(force = false) {
    if (!world.value) return;
    if (awayLoaded && !force) return;
    awayLoaded = true;
    const since = initialSeenVersion;
    const suffix = since ? `?since_version=${since}` : "";
    try {
      const data = uid.value
        ? await apiGet<AwaySummary>("/afei/away" + suffix, {
            signal: AbortSignal.any([session.signal, AbortSignal.timeout(8000)]),
          })
        : await publicApiGet<AwaySummary>("/afei/away" + suffix);
      away.value = data;
      if (data.should_show) {
        awayVisible.value = true;
      } else {
        writeSeenVersion(data.current_version);
        initialSeenVersion = data.current_version;
      }
    } catch {
      // 离线简报为增量增强，失败不阻塞主房间。
    }
  }

  function dismissAway() {
    awayVisible.value = false;
    if (world.value) {
      writeSeenVersion(world.value.version);
      initialSeenVersion = world.value.version;
    }
  }

  /** 点击房间物件时读取造成当前状态的真实历史日记。 */
  async function inspectProp(key: PropKey) {
    propLoading.value = true;
    propError.value = "";
    propDetail.value = undefined;
    try {
      propDetail.value = await publicApiGet<PropEvent>(`/afei/props/${key}/event`);
    } catch {
      propError.value = "暂时无法读取这件物品的记录";
    } finally {
      propLoading.value = false;
    }
  }

  /** 仅推进版本，忽略落后于本地写入的响应。 */
  function accept(w: World) {
    if (world.value && world.value.version > w.version) return;
    world.value = w;
    time.value = w.server_time;
    error.value = "";
    if (!awayLoaded) {
      void loadAway();
    } else if (!awayVisible.value) {
      writeSeenVersion(w.version);
    }
  }

  /** 同账号多标签也要重读额度；旧查询不得覆盖提交回执。 */
  async function refreshMe() {
    if (!uid.value || busy.value) return;
    const call = ++revision;
    try {
      const data = await apiGet<Me>("/afei/me", {signal: AbortSignal.any([session.signal, AbortSignal.timeout(8000)])});
      if (revision !== call) return;
      me.value = data;
      accountError.value = "";
    } catch {
      if (revision !== call) return;
      me.value = undefined;
      accountError.value = "干预值暂时无法读取，请刷新状态。";
    }
  }

  /** 前台串行轮询，网络失败按 30/60 秒退避；隐藏时取消。 */
  async function sync() {
    if (document.hidden || poll) return;
    clearTimeout(timer);
    const controller = new AbortController();
    poll = controller;
    try {
      const last = world.value;
      const data = await publicApiGet<Update>("/afei/world" + (last ? "?since=" + last.version : ""), controller.signal);
      if (controller.signal.aborted) return;
      if (data.world) accept(data.world);
      else if (last && last.version === data.version && world.value === last) {
        // 跨日即使没有新互动也必须更新年龄和时钟。
        if (time.value) {
          const day = (s:string) => Date.parse(s.slice(0,10));
          last.age_days += Math.round((day(data.server_time)-day(time.value))/86400000);
        }
        time.value = data.server_time;
      }
      error.value = "";
      delay = 15000;
      if (uid.value && !busy.value) await refreshMe();
    } catch {
      if (!controller.signal.aborted) {
        error.value = world.value ? "同步中断，显示上次状态" : "暂时连不上公共房间";
        delay = Math.min(delay*2,60000);
      }
    } finally {
      if (poll === controller) {
        poll = undefined;
        if (!document.hidden) timer = window.setTimeout(sync, delay);
      }
    }
  }

  /** 同一请求重试复用原 UUID，不对结果不明的写入自动发起新操作。 */
  async function send(action: Choice) {
    if (busy.value || !uid.value || !me.value || error.value || !world.value) return;
    // 补算期间禁止新干预，但允许在原请求号下找回已提交的回执。
    if (world.value.recovering && !pending.value) return;
    const body = pending.value ?? { action_type: action, request_id: crypto.randomUUID() };
    if (body.action_type !== action) return;
    const signal = session.signal;
    pending.value = body;
    failure.value = "";
    busy.value = true;
    revision++;
    try {
      const result = await apiPost<Result,Request>("/afei/interactions",body,{
        signal: AbortSignal.any([signal,AbortSignal.timeout(10000)]),
      });
      if (signal.aborted) return;
      accept(result.world);
      me.value = result.me;
      pending.value = undefined;
      receipt.value = { entry: result.receipt, replayed: result.replayed };
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        pending.value = undefined;
        failure.value = e.message;
      } else {
        failure.value = e instanceof ApiError && e.status === 429 ? "操作太快，请稍后重试。" : "结果未确认，请用原请求重试。";
      }
    } finally {
      if (!signal.aborted) {
        busy.value = false;
        if (failure.value) void sync();
      }
    }
  }

  /** 切换时间线会取消上一页读取，游标翻页只追加当前列表。 */
  async function history(section: "日记" | "账本" | "我的参与", more = false) {
    const mine = section === "我的参与";
    if (more && (!cursor.value || loading.value)) return;
    page?.abort();
    page = new AbortController();
    const signal = page.signal;
    privateList = mine;
    loading.value = true;
    listError.value = "";
    if (!more) {
      list.value = [];
      cursor.value = null;
    }
    const query = new URLSearchParams();
    if (more) query.set("before", String(cursor.value));
    if (section === "账本") query.set("ledger","true");
    const suffix = query.size ? "?" + query : "";
    try {
      const data = mine
        ? await apiGet<Page>("/afei/me/interactions"+suffix,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])})
        : await publicApiGet<Page>("/afei/events"+suffix,signal);
      if (signal.aborted) return;
      list.value.push(...data.items);
      cursor.value = data.next_cursor;
    } catch {
      if (!signal.aborted) listError.value = "暂时无法读取记录";
    } finally {
      if (!signal.aborted) loading.value = false;
    }
  }

  function resetIdentity() {
    session.abort();
    session = new AbortController();
    revision++;
    me.value = pending.value = receipt.value = undefined;
    busy.value = false;
    accountError.value = failure.value = "";
    if (privateList) {
      page?.abort();
      list.value = [];
      cursor.value = null;
      loading.value = false;
      listError.value = "";
    }
  }
  watch([uid,apiSessionRevision], () => {
    resetIdentity();
    if (!document.hidden) {
      void refreshMe();
      if (world.value) void loadAway(true);
    }
  }, {flush:"sync"});

  function pause() {
    clearTimeout(timer);
    poll?.abort();
    poll = undefined;
  }
  function visibility() {
    if (document.hidden) pause();
    else void sync();
  }
  onMounted(() => {
    document.addEventListener("visibilitychange",visibility);
    void sync();
  });
  onUnmounted(() => {
    document.removeEventListener("visibilitychange",visibility);
    pause();
    session.abort();
    page?.abort();
    revision++;
  });
  return { world, time, uid, me, busy, error, accountError, failure, receipt, pending,
    list, cursor, loading, listError, history, send, sync,
    away, awayVisible, loadAway, dismissAway, propDetail, propLoading, propError, inspectProp };
}
