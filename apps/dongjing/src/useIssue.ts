import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { onBeforeRouteUpdate, useRoute, useRouter } from "vue-router";
import { ApiError, apiGet, apiPost } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { localizedText, uiText as t } from "@/shared/i18n/locale";
import { message } from "ant-design-vue";
import { changeBadge, changeReaction, failure, getIssue, options, retire, visitor } from "@/features/dongjing/api";
import type { Feed, Bookmark } from "@/features/dongjing/api";
import { titles } from "./art";

type ReaderAction = ApiSchema<"DjReaction"> | ApiSchema<"DjChoice">;

/** 阅读辅助弹层共用一层同地址历史。仅在内存记住弹层，刷新不恢复私人内容。 */
function useReaderLayer() {
  const router = useRouter();
  const selected = ref<"photo" | "marks" | "contents" | "badges" | "copy">();
  const present = computed(() => router.currentRoute.value.name === "dongjing" && router.options.history.state.djLayer === true);
  const active = computed(() => present.value ? selected.value : undefined);
  let moving = false;
  watch(present, () => { moving = false; });
  /** 刷新后的空历史层可以重用，避免关闭一次仍停留在重复的条目上。 */
  async function show(name: NonNullable<typeof selected.value>) {
    if (moving) return;
    selected.value = name;
    if (present.value) return;
    const { path, query, hash } = router.currentRoute.value;
    moving = true;
    try {
      await router.push({ path, query, hash, force: true, state: { djLayer: true } });
    } finally {
      moving = false;
    }
  }
  /** 关闭键、遮罩和 Esc 都只回退这一层，连按不多退条目。 */
  function close() {
    if (!active.value || moving) return;
    moving = true;
    router.back();
  }
  return { active, show, close };
}

/** 预览限于正文已显示的图像范围。source 用于核对原图版本，不把图片或阅读进度写进历史。 */
export function usePhotoViewer(source: () => string, layer: ReturnType<typeof useReaderLayer>) {
  const viewer = ref<HTMLElement>(), enlarged = ref(false);
  const previewState = ref<"loading" | "ready" | "failed">("loading");
  const selectedImage = ref("");
  let previewY: number | undefined;
  // 同地址只加一个预览层。前进时需再次确认仍是原条目、原版本。
  const previewOpen = computed(() => layer.active.value === "photo" && !!selectedImage.value && selectedImage.value === source());
  watch(previewOpen, (active) => {
    if (active) {
      // 从遮挡条放大小字时，窄屏仅适应宽度与正文相差很小，直接从左上角放大看。
      enlarged.value = previewY === undefined && window.innerWidth <= 520;
      previewState.value = "loading";
    }
  });
  /** 记录点中的那一行，键盘打开时取可见部分中心；遮挡条的独立放大入口从头看。 */
  function preview(event?: MouseEvent) {
    const image = source();
    if (!image || previewOpen.value) return;
    previewY = undefined;
    if (event?.currentTarget instanceof HTMLElement) {
      const box = event.currentTarget.getBoundingClientRect();
      const y = event.detail ? event.clientY : (Math.max(0, box.top) + Math.min(innerHeight, box.bottom)) / 2;
      previewY = (y - box.top) / box.height;
    }
    selectedImage.value = image;
    void layer.show("photo");
  }
  /** 按可见图像中的相对坐标居中，边缘由预览容器自身的滚动范围限制。 */
  function centerAt(pane: HTMLElement, x: number, y: number) {
    pane.scrollTo(x * pane.scrollWidth - pane.clientWidth / 2, y * pane.scrollHeight - pane.clientHeight / 2);
  }
  // 转屏或改变窗口宽度后仍看同一行；主动变倍率时由 zoom 按点击位置定位。
  watch([viewer, previewOpen, previewState, enlarged], ([pane, active, state], _, cleanup) => {
    if (!pane || !active || state !== "ready") return;
    let width = 0, height = 0, x = 0, y = 0;
    const remember = () => {
      // 尺寸刚变时浏览器可能先收缩滚动范围，不用这次临时位置覆盖原焦点。
      if (!height || pane.clientWidth !== width || pane.clientHeight !== height) return;
      x = (pane.scrollLeft + width / 2) / pane.scrollWidth;
      // 正在看开头或结尾时贴住那一端，不让横屏后较矮的窗口截掉首句或末句。
      const top = pane.scrollTop;
      y = top <= 0 ? 0 : top + height >= pane.scrollHeight - 1 ? 1 : (top + height / 2) / pane.scrollHeight;
    };
    const observer = new ResizeObserver(() => {
      if (!pane.clientHeight || (pane.clientWidth === width && pane.clientHeight === height)) return;
      // 弹层刚挂载时尺寸可能还是零，首次排版只记录 onPreview 或 zoom 已经确定的落点。
      if (height) centerAt(pane, x, y);
      width = pane.clientWidth;
      height = pane.clientHeight;
      remember();
    });
    pane.addEventListener("scroll", remember);
    observer.observe(pane);
    cleanup(() => {
      observer.disconnect();
      pane.removeEventListener("scroll", remember);
    });
  }, { flush: "post" });
  /** 大图与阅读页独立加载，慢回包或预览失败都不能撤掉读者已经看见的原图。 */
  async function onPreview(event: Event) {
    const pane = viewer.value;
    if (!previewOpen.value || !pane || !pane.contains(event.target as Node)) return;
    previewState.value = event.type === "error" ? "failed" : "ready";
    if (previewState.value === "failed") return;
    await nextTick();
    if (viewer.value === pane) centerAt(pane, 0, previewY ?? 0);
  }
  let drag: { x: number; y: number; left: number; top: number; moved: boolean } | undefined;
  /** 只接管可滚原图的鼠标左键。触摸屏保留原生滑动和惯性，下一次按下即清除上次拖动。 */
  function startPan(event: PointerEvent) {
    drag = undefined;
    const pane = viewer.value;
    if (!pane || event.pointerType !== "mouse" || event.button !== 0) return;
    if (pane.scrollWidth <= pane.clientWidth && pane.scrollHeight <= pane.clientHeight) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, left: pane.scrollLeft, top: pane.scrollTop, moved: false };
  }
  /** 捕获期间允许拖出图外；松开或取消后浏览器自动释放，轻微抖动仍算单击。 */
  function pan(event: PointerEvent) {
    if (!drag || !(event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) return;
    const dx = drag.x - event.clientX, dy = drag.y - event.clientY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    viewer.value?.scrollTo(drag.left + dx, drag.top + dy);
  }
  /** 点击原图时放大所点的细节；工具栏和键盘操作则保留当前视口中心。滚动只发生在弹层内。 */
  async function zoom(event?: MouseEvent) {
    // 拖动结束后浏览器仍会派发 click；工具栏不受这次拖动影响。
    if (event?.detail && drag?.moved) return;
    const pane = viewer.value;
    if (!pane || previewState.value !== "ready" || !pane.scrollHeight) return;
    const frame = pane.getBoundingClientRect();
    const x = event?.detail ? event.clientX - frame.left : pane.clientWidth / 2;
    const y = event?.detail ? event.clientY - frame.top : pane.clientHeight / 2;
    const focusX = (pane.scrollLeft + x) / pane.scrollWidth;
    const focusY = (pane.scrollTop + y) / pane.scrollHeight;
    enlarged.value = !enlarged.value;
    await nextTick();
    if (viewer.value !== pane) return;
    centerAt(pane, focusX, focusY);
  }
  return { viewer, enlarged, preview, previewOpen, previewState, onPreview, startPan, pan, zoom };
}

/** 按身份和期号读取，所有翻页保持原题 ID；迟到的旧响应不得覆盖新的登录状态。 */
export function useIssue() {
  const route = useRoute(), router = useRouter();
  const feed = ref<Feed>(), selected = ref(""), unlocked = ref<string[]>([]);
  const loading = ref(false), error = ref(""), writing = ref<ReaderAction | "claim">();
  const panel = ref(""), temporary = ref(false), claimOpen = ref(false);
  const reason = ref(""), sending = ref(false);
  const layer = useReaderLayer();
  watch(layer.active, (name, previous) => {
    if (name && name !== "photo") panel.value = name;
    else if (panel.value === previous) panel.value = "";
  });
  // 共用写入锁，但仅被点击的条目和操作展示保存进度，不能将等待态当成已保存。
  const busy = computed(() => writing.value !== undefined);
  const pending = computed(() => {
    const action = writing.value;
    return action && action !== "claim" && "item_id" in action && action.item_id === selected.value ? action : undefined;
  });
  // 投稿属于当前账号，不依赖某一期。只有已打开的表单可以在切期请求失败时继续编辑。
  const draftOwner = ref<string>();
  // 浏览器前进可能重新打开刚关掉的同址列表，销毁正在编辑的表单。只阻止这次叠层，不拦换条和离站。
  onBeforeRouteUpdate((to, from) => {
    if (!router.options.history.state.djLayer || (!draftOwner.value && panel.value !== "flag")) return;
    if (to.path === from.path && to.hash === from.hash && to.query.issue === from.query.issue
      && to.query.item === from.query.item) return false;
  });
  watch([panel, () => feed.value?.account_id], ([dialog, account], [, previous]) => {
    if (dialog !== "submit") draftOwner.value = undefined;
    if (account === undefined) return;
    const owner = previous === undefined ? draftOwner.value : previous;
    if (owner !== undefined && owner !== account) panel.value = "";
    else if (dialog === "submit") draftOwner.value = account ?? undefined;
  });
  const report = computed(() => route.hash === "#report");
  const saved = ref<Bookmark[]>();
  const marksError = ref("");
  // 仅记录已保存评分、但未能读到票数的条目。换到同一期的另一条不会沿用此错误。
  const resultErrors = ref<Record<string, string>>({});
  const resultError = computed(() => resultErrors.value[selected.value]);
  const entries = computed(() => feed.value?.items ?? []);
  // 刷新目录时若原条目已下架，保留空落点，不能把第一条误当成原条目。
  const index = computed(() => entries.value.findIndex((x) => x.id === selected.value));
  const item = computed(() => entries.value[index.value]);
  const mine = computed(() => feed.value?.reactions[item.value?.id]);
  // 在架列表确认原条目已消失时，一并退出依赖它的同址弹层，避免空链接框或多按一次返回。
  watch([layer.active, item, loading], ([name, entry, fetching]) => {
    if (!fetching && feed.value && !entry && (name === "photo" || name === "copy")) layer.close();
  });
  // 本次连读中从未读状态打开的条目，跨期后退时也不插入续读行，保持原图位置。
  // 只在当前阅读器内保留排版状态，换号、离开页面或长时间离开后重新判定。
  const openedUnread = new Set<string>();
  const revisiting = ref(false), keepCovered = ref(false);
  watch([selected, () => feed.value?.account_id], ([id, account], [, previous]) => {
    if (account !== previous) openedUnread.clear();
    if (id && !mine.value?.revealed) openedUnread.add(id);
    revisiting.value = !!mine.value?.revealed && !openedUnread.has(id);
    unlocked.value = [];
    keepCovered.value = false;
  });
  const open = computed(() => item.value?.cut === 0 || (!!mine.value?.revealed && !keepCovered.value));
  const issue = computed(() => feed.value?.issue ?? 0);
  const requestedIssue = computed(() => {
    const n = Number(route.query.issue);
    return Number.isSafeInteger(n) && n > 0 ? n : undefined;
  });
  const requestedId = computed(() => typeof route.query.item === "string" ? route.query.item : undefined);
  // 跨期或换条时不能展示、分享上一条；评分等操作后的同条刷新则保留原图和阅读位置。
  const pendingIssue = computed(() => {
    if (!loading.value || !feed.value) return;
    const number = requestedIssue.value ?? feed.value.issues[0]?.issue;
    if (number !== issue.value || (requestedId.value && requestedId.value !== selected.value)) return number;
  });
  const scored = computed(() => entries.value.flatMap((x) => feed.value?.reactions[x.id]?.score || []));
  // 报告优先展示真实已读进度。只收藏、跳过均不算已读，未评分不参与均分和最高分。
  const readCount = computed(() => entries.value.filter((row) => feed.value?.reactions[row.id]?.revealed).length);
  const headline = computed(() => {
    const a = scored.value;
    if (!a.length) return t("已读") + " " + readCount.value + " / " + entries.value.length;
    if (a.includes(5) && a.includes(1)) return t("笑点忽高忽低。");
    if (a.every((x) => x <= 2)) return t("嘴角守住了。");
    if (a.every((x) => x >= 4)) return t("气氛全靠你了。");
    return t("你有自己的笑点。");
  });
  const best = computed(() => {
    if (!scored.value.length) return;
    const max = Math.max(...scored.value);
    return entries.value.find((row) => feed.value?.reactions[row.id]?.score === max);
  });
  const avg = computed(() => scored.value.length
    ? (scored.value.reduce((sum, score) => sum + score, 0) / scored.value.length).toFixed(1)
    : "—");
  const side = computed(() => feed.value?.issues.find((row) => row.issue !== issue.value && row.rated > 0));
  const earned = computed(() =>
    Object.keys(feed.value?.badges ?? {}).filter((k) => titles[k] && feed.value?.badges[k] === issue.value),
  );
  const otherUnread = computed(() => feed.value?.issues.filter((row) =>
    row.issue !== issue.value && row.revealed < row.total,
  ) ?? []);
  /** 选期提示和接读按钮显示目标期的未读数，不混入其他期或仅未评分的内容。 */
  function unreadLabel(num: number, count: number) {
    return t("第 {n} 期", { n: num }) + " · " + localizedText({ "en-US": `${count} unread` }, `${count} 条未读`);
  }
  // 旧链接或回访仍然停在原条目。即使本期尚未读完，也能从选期框发现更新。
  const newerLabel = computed(() => {
    const newest = otherUnread.value[0];
    if (item.value && !pendingIssue.value && newest?.issue > issue.value) {
      return unreadLabel(newest.issue, newest.total - newest.revealed);
    }
  });
  // 已读和评分相互独立。先按顺序读完本期，再回到跳过的条目；直出图尚未记为已读时也不能原地打转。
  const nextUnread = computed(() => {
    const current = feed.value;
    if (!current) return;
    // 报告中接读未揭晓的当前条，不把查看报告当成跳过。
    if (report.value && item.value && !mine.value?.revealed) return item.value;
    const ahead = current.items.find((row, i) => i > index.value && !current.reactions[row.id]?.revealed);
    if (ahead) return ahead;
    const earlier = current.items.find((row) =>
      row.id !== selected.value && !current.reactions[row.id]?.revealed,
    );
    if (earlier && (open.value || report.value)) return earlier;

    // 跳过不记已读，连续跳过时先往旧期走，避免在前两期来回切换。期号可能不连续。
    const others = otherUnread.value;
    const other = revisiting.value ? others[0] : others.find((row) => row.issue < issue.value) ?? others[0];
    return other ? { issue: other.issue, id: undefined, unread: other.total - other.revealed } : earlier;
  });
  // 看完后可以顺序重读。最新一期到尾时只推荐本人给过满分的单条期；
  // 多条期的平均分不能定位原条目，回看往期也不再互相推荐。
  const replay = computed(() => {
    if (!mine.value?.revealed || nextUnread.value) return;
    const row = entries.value[index.value + 1];
    if (row) return { issue: row.issue, id: row.id, label: localizedText({ "en-US": "Replay next" }, "重看下一条") };
    const list = feed.value?.issues;
    if (list?.[0]?.issue !== issue.value) return;
    const pick = list.find((x) => x.issue !== issue.value && x.total === 1 && x.rated === 1 && x.average === 5);
    if (!pick) return;
    const label = localizedText({ "en-US": `Your 5/5 · Issue ${pick.issue}` }, `你的满分 · 第 ${pick.issue} 期`);
    return { issue: pick.issue, id: undefined, label };
  });
  const nextLabel = computed(() => {
    const next = nextUnread.value;
    if (!next) return "";
    if (next.id === undefined) {
      if (next.issue > issue.value) return unreadLabel(next.issue, next.unread);
      return t("接着看") + " · " + t("第 {n} 期", { n: next.issue });
    }
    // 同期只用已返回的标题，不预取原图。补看时按列表顺序标出实际落点，不能直接用可能断号的位置字段。
    const ordinal = entries.value.indexOf(next) + 1;
    const action = ordinal <= index.value
      ? localizedText({ "en-US": `Back to #${ordinal}` }, `回到第 ${ordinal} 条`)
      : t(report.value ? "接着看" : "下一条");
    return action + " · " + next.title;
  });
  let seq = 0,
    alive = true;
  // 路由恢复位置时原图可能尚未撑开页面，先沿用原有滚动行为，记住本次返回需要的高度。
  const scrollBehavior = router.options.scrollBehavior;
  let restoreTop = 0;
  router.options.scrollBehavior = (to, from, saved) => {
    // 同页弹层可能把旧链接里的 %20 规范化为 +，开关时不让底图回到页首。
    if (to.name === "dongjing" && to.path === from.path && router.options.history.state.djLayer) return false;
    restoreTop = to.name === "dongjing" && from.name === "dongjing" ? saved?.top ?? 0 : 0;
    return scrollBehavior?.(to, from, saved);
  };
  // 只在读者回到旧标签页时核对一次目录。短时切换、恢复事件连发以及正在操作时不额外取数。
  const indexAge = 30 * 60_000;
  let checkedAt = 0, guestKey = "", resuming = false;
  /** 同一次回访的 pageshow 和可见事件只共用一次请求；丢弃的回包不占用下次回访机会。 */
  async function resumeIndex() {
    if (document.visibilityState !== "visible" || !feed.value || loading.value || busy.value || reading.size) return;
    if (resuming || Date.now() - checkedAt < indexAge) return;
    resuming = true;
    try {
      await refreshIndex(feed.value);
    } finally {
      resuming = false;
    }
  }
  document.addEventListener("visibilitychange", resumeIndex);
  window.addEventListener("pageshow", resumeIndex);
  onBeforeUnmount(() => {
    document.removeEventListener("visibilitychange", resumeIndex);
    window.removeEventListener("pageshow", resumeIndex);
    router.options.scrollBehavior = scrollBehavior;
    alive = false;
    seq++;
  });

  // 仅跟踪尚未完成的直出图写入和本次取数期间收到的回执，不跨账号、页面或批次持久化。
  const reading = new Set<string>();
  const readsDuringLoad = new Map<string, number>();
  let indexRevision = 0;

  /** 只合并本期在架且服务端已确认的阅读回执；保留收藏和分数，不给已读项重复计数。 */
  function mergeReads(target: Feed, confirmed: (id: string) => boolean) {
    const info = target.issues.find((row) => row.issue === target.issue);
    for (const { id } of target.items) {
      const state = target.reactions[id];
      if (state?.revealed || !confirmed(id)) continue;
      target.reactions[id] = { ...state, favorite: state?.favorite ?? false, revealed: true };
      if (info) info.revealed++;
    }
  }

  /** 回访更新条目目录和实际进度。保留手头的原图，不让其他设备的已读回执自动揭开答案。 */
  function syncContents(target: Feed, actual: Feed) {
    const current = item.value;
    // 回访取数期间读者可能刚刚揭晓或加载完直出图，不能用较早的目录快照撤销已确认的进度。
    mergeReads(actual, (id) => !!target.reactions[id]?.revealed);
    if (current && !open.value && actual.reactions[current.id]?.revealed) keepCovered.value = true;
    target.items = actual.items.map((row) => row.id === current?.id ? current : row);
    target.reactions = actual.reactions;
    resultErrors.value = {};
    openedUnread.clear();
    if (current && !open.value) openedUnread.add(current.id);
    revisiting.value = open.value && !!mine.value?.revealed;
  }

  /** 回访时读最新目录；有跨期回执时按受影响的期核对，不能根据总数推算已读数。 */
  async function refreshIndex(target: Feed, previous?: Set<number>) {
    const affected = previous && target.issues.find((row) => previous.has(row.issue) && row.revealed < row.total);
    if (previous && !affected) return;
    const token = visitor().token;
    if (!target.account_id && token !== guestKey) return;
    const order = ++indexRevision;
    try {
      const actual = await getIssue(affected?.issue ?? target.issue ?? undefined, token);
      if (!alive || order !== indexRevision || feed.value !== target || actual.account_id !== target.account_id) return;
      if (actual.guest_retired || (!actual.account_id && visitor().token !== token)) return;
      if (!previous) {
        if (loading.value || busy.value || reading.size || document.hidden) return;
        if (target.issue && actual.issue === target.issue) syncContents(target, actual);
        target.issues = actual.issues;
        checkedAt = Date.now();
      } else {
        // 跨期迟到的回执只校正其他期的汇总，不覆盖当前期的明细。
        const current = target.issues.find((row) => row.issue === target.issue);
        target.issues = actual.issues.map((row) => current && row.issue === current.issue ? current : row);
      }
    } catch (e) {
      if (!alive || order !== indexRevision || feed.value !== target) return;
      if (previous) message.error(failure(e));
      else {
        // 网络故障仍按原间隔退避，不随切换标签反复重试。
        checkedAt = Date.now();
        console.warn("dongjing_index_resume_failed", e instanceof ApiError ? e.status : "network");
      }
    }
  }

  /** 刷新后保留本期落点。recordedScore 仅用于服务端已经确认的本人评分，不推算其他读者的票数。 */
  async function load(number?: number, id?: string, recordedScore?: number) {
    const order = ++seq;
    readsDuringLoad.clear();
    // 仅栏目根入口和主动接读可以选择未读。手选期号从头读，分享、收藏及报告按原落点打开。
    const home = !number && route.query.issue == null && route.query.item == null && !route.hash;
    const resume = !id && (home || router.options.history.state.djResume === true);
    const pick = !id && report.value && router.options.history.state.djPick === true;
    loading.value = true;
    error.value = "";
    try {
      const local = visitor();
      temporary.value = local.temporary;
      const result = await getIssue(number, local.token);
      if (!alive || order !== seq) return;
      checkedAt = Date.now();
      guestKey = result.account_id ? "" : local.token;
      if (result.guest_retired) retire(local.token);
      // 刷新或翻期的查询可能先拿到旧快照、后于已读回执返回；选取未读落点前先合并。
      const previous = new Set<number>();
      if (readsDuringLoad.size && !result.guest_retired && result.account_id === feed.value?.account_id) {
        mergeReads(result, (id) => readsDuringLoad.get(id) === result.issue);
        for (const origin of readsDuringLoad.values()) if (origin !== result.issue) previous.add(origin);
      }
      // 旧期可能已补发或换过条目。重新核对本人的实际评分，没有满分就留在该期报告。
      const target = result.items.find((row) => {
        if (id) return row.id === id;
        if (pick) return result.reactions[row.id]?.score === 5;
        return resume && !result.reactions[row.id]?.revealed;
      });
      feed.value = result;
      resultErrors.value = {};
      // 分享和收藏明确指定的条目下架后保持空落点，避免加载第一张直出图并误记已读。
      selected.value = id || target?.id || result.items[0]?.id || "";
      if (previous.size) void refreshIndex(feed.value, previous);
      if (id && !target) restoreTop = 0;
      // 固定接读落点，避免揭晓后按返回又被送到下一条。保留入口原有查询参数，不额外压入历史。
      if ((resume || pick) && target) {
        const dest = itemRoute(target.issue, target.id);
        void router.replace({ ...dest, query: { ...route.query, ...dest.query } });
      }
    } catch (e) {
      if (alive && order === seq) {
        // 只在补读票数遇到网络或服务故障时保留原文。权限、身份与下架错误仍走整页失效流程。
        const transient = !(e instanceof ApiError) || e.status === 0 || e.status >= 500;
        const current = feed.value;
        if (transient && recordedScore && current && current.issue === number && id && id === item.value?.id
          && sameReader(current, visitor().token)) {
          mergeReads(current, (key) => key === id);
          current.reactions[id] = { ...current.reactions[id], score: recordedScore, counts: null };
          resultErrors.value[id] = failure(e);
          // 先于本次评分发出的回访目录不能再覆盖这笔回执。
          indexRevision++;
          return;
        }
        // 网络或服务错误不代表退出登录；身份或权限失效则仍销毁私有弹层。
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) panel.value = "";
        error.value = failure(e);
        feed.value = undefined;
      }
    } finally {
      if (alive && order === seq) {
        loading.value = false;
        readsDuringLoad.clear();
      }
    }
  }
  /** 重读当前期的最新状态，固定在当前选择，避免写入后顺带翻页。 */
  function refresh() {
    return feed.value ? load(issue.value || undefined, selected.value || undefined) : loadRequested();
  }
  /** 首次打开与加载失败后重试，均按当前链接的有效期号、条目定位。 */
  function loadRequested() {
    return load(requestedIssue.value, requestedId.value);
  }
  /** 构造公开阅读地址；跨期接读时先只带期号，加载后补上条目。 */
  function itemRoute(num: number, id?: string) {
    return { name: "dongjing", query: { issue: String(num), item: id } };
  }
  // 分享与手动复制共用一条公开地址，不带入口参数、报告锚点或个人阅读进度。
  const shareUrl = computed(() => item.value
    ? new URL(router.resolve(itemRoute(issue.value, item.value.id)).href, location.origin).href : "");
  /** 剪贴板授权等待期间可能已经翻页，只在原来的条目提供手动复制。 */
  async function share() {
    const url = shareUrl.value, from = router.currentRoute.value;
    if (!url || pendingIssue.value) return;
    try {
      await navigator.clipboard.writeText(url);
      if (alive && from === router.currentRoute.value) message.success(t("链接已复制"));
    } catch {
      if (alive && from === router.currentRoute.value && shareUrl.value === url && !panel.value) void layer.show("copy");
    }
  }
  /** 主动切换期号或条目。跨期接读和满分回看意图不进入公开链接；指定 ID 优先。 */
  function navigate(num: number, id?: string, mode?: "resume" | "pick") {
    if (busy.value || loading.value) return;
    // 从收藏或本期目录选中条目时替换列表层，后退直接回到原文。
    const replace = layer.active.value === "marks" || layer.active.value === "contents";
    if (replace && !report.value && num === issue.value && id === selected.value) return layer.close();
    panel.value = "";
    if (!replace && report.value && num === issue.value && id === selected.value) return toggleReport(false);
    // 主动翻页保留来路，尤其要能退回分享链接中的原条目。
    const pick = mode === "pick" && !id;
    void router.push({ ...itemRoute(num, id), replace, hash: pick ? "#report" : "",
      state: { djLayer: false, djResume: mode === "resume", djPick: pick } });
  }
  /** 从阅读页或报告继续。跨期只读一次目标期，失败重试保留接读意图。 */
  function readNext() {
    const next = nextUnread.value;
    if (!next || loading.value || busy.value) return;
    navigate(next.issue, next.id, "resume");
  }
  // 只在期号或条目变化时加载；进出报告、原图和来源参数的编码变化均沿用当前内容。
  watch(
    [requestedIssue, requestedId],
    ([number, id]) => {
      restoreTop = 0;
      if (number === issue.value && id && entries.value.some((x) => x.id === id) && !(busy.value && loading.value)) {
        // 跨期请求未完成就退回当前期，旧响应不得再次改变内容和地址。写入后的重读仍需取最新进度。
        seq++;
        loading.value = false;
        readsDuringLoad.clear();
        selected.value = id;
      } else void loadRequested();
    },
    { immediate: true },
  );

  /** 登录态由阅读器换号时销毁；游客还须核对读期刊、发请求和接回执时的凭据一致。 */
  function sameReader(current: Feed, token: string) {
    return !!current.account_id || (guestKey === token && visitor().token === token);
  }
  /** 手动揭晓与直出图共用同一回执。揭晓只写已读，不产生分数或称号，成功即可展开原图。 */
  async function recordRead(current: Feed, id: string) {
    const token = visitor().token;
    const confirmed = await changeReaction({ item_id: id, action: "reveal" }, token);
    const latest = feed.value;
    if (!alive || !latest || latest.account_id !== current.account_id) return;
    // 游客凭据变更或未获确认时不推算进度，仍在原页才重新核对。
    if (!confirmed || !sameReader(current, token)) {
      if (latest === current && !loading.value) await refresh();
      return;
    }
    if (current.issue === latest.issue) mergeReads(latest, (key) => key === id);
    else if (!loading.value && current.issue) void refreshIndex(latest, new Set([current.issue]));
    if (loading.value && current.issue) readsDuringLoad.set(id, current.issue);
  }
  /** 刷新评分分布与称号。只有原条目、同一身份且成功取回新快照时才显示新称号。 */
  async function refreshResults(before: Feed, original: string, recordedScore?: number) {
    await load(issue.value || undefined, selected.value || undefined, recordedScore);
    const latest = feed.value;
    if (!alive || selected.value !== original || !latest || latest === before || latest.account_id !== before.account_id) return;
    const wins = Object.keys(latest.badges).filter((k) => !(k in before.badges) && titles[k]);
    if (wins.length) unlocked.value = wins;
  }
  /** 重试只读整期结果，不再次提交评分或触发首评。 */
  function retryResults() {
    if (busy.value || loading.value || !feed.value || !resultError.value || !mine.value?.score) return;
    return refreshResults(feed.value, selected.value, mine.value.score);
  }
  /** 一次只处理一个主动动作；回包失败可重试原动作，奖励只由服务端状态决定。 */
  async function write(action: ReaderAction) {
    if (busy.value || loading.value || !feed.value) return;
    const before = feed.value,
      original = selected.value;
    writing.value = action;
    try {
      if (action.action === "reveal") {
        await recordRead(before, action.item_id);
        return;
      }
      const token = visitor().token;
      const confirmed = "item_id" in action ? await changeReaction(action, token) : await changeBadge(action, token);
      // 等待写入的过程中可以用浏览器返回。只刷新当前仍在看的期，落点以最新一次导航为准。
      if (!alive || feed.value !== before || loading.value) return;
      // 收藏只改这一位。回访目录尚未返回时仍整期核对，避免较早的快照把刚保存的收藏覆盖。
      if (action.action === "favorite" && typeof action.favorite === "boolean" && confirmed && !resuming && sameReader(before, token)) {
        const id = action.item_id;
        before.reactions[id] = { ...before.reactions[id], favorite: action.favorite };
        return;
      }
      const recorded = action.action === "score" && confirmed && original === selected.value && sameReader(before, token)
        ? action.score ?? undefined : undefined;
      await refreshResults(before, original, recorded);
    } catch (e) {
      if (alive) message.error(failure(e));
    } finally {
      writing.value = undefined;
    }
  }
  function reveal() {
    if (!item.value) return;
    // 其他设备已记为已读时，本次点击只揭开画面，不重复上报。
    if (keepCovered.value && mine.value?.revealed) {
      keepCovered.value = false;
      return;
    }
    return write({ item_id: item.value.id, action: "reveal" });
  }
  /** 直出图加载成功才记已读，不因慢图阻塞下一条，也不覆盖后到的评分或收藏。 */
  async function viewed(id: string) {
    const current = feed.value;
    if (!current?.issue || id !== item.value?.id) return;
    // 等原图尺寸和首屏续读行都完成排版再恢复，避免浏览器的滚动锚定把行高重复加进来。
    if (restoreTop && !loading.value) {
      const top = restoreTop;
      restoreTop = 0;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!alive || current !== feed.value || id !== item.value?.id) return;
      if (window.scrollY !== top) window.scrollTo(0, top);
    }
    if (item.value.cut || current.reactions[id]?.revealed || reading.has(id)) return;
    reading.add(id);
    try {
      await recordRead(current, id);
    } catch (e) {
      // 同一期刷新后数据对象可能已替换；只要仍在看这一条，就要告知写入失败。
      if (alive && item.value?.id === id && feed.value?.account_id === current.account_id) message.error(failure(e));
    } finally {
      reading.delete(id);
    }
  }
  function vote(score: number) {
    if (!item.value || !open.value) return;
    return write({ item_id: item.value.id, action: "score", score });
  }
  function favorite() {
    return write({ item_id: item.value.id, action: "favorite", favorite: !mine.value?.favorite });
  }
  /** 只收起本次发送的举报表单。请求返回时可能已经在写新稿或查看别的条目。 */
  async function flag() {
    const id = item.value?.id, draft = reason.value;
    if (!id || !draft.trim() || sending.value) return;
    sending.value = true;
    try {
      await apiPost("/dongjing/report", { item_id: id, reason: draft }, options());
      if (!alive) return;
      if (item.value?.id === id && reason.value === draft) {
        reason.value = "";
        if (panel.value === "flag") panel.value = "";
      }
      message.success(t("举报已收到"));
    } catch (e) {
      if (alive) message.error(failure(e));
    } finally {
      sending.value = false;
    }
  }
  function badge(key: string, reject = false) {
    return write({ badge: key, action: reject ? "reject" : feed.value?.wearing === key ? "remove" : "wear" });
  }
  /** 登录后由本人确认才迁入。认领不因登录或打开投稿而触发。 */
  async function claim() {
    if (!feed.value?.claim || busy.value || loading.value) return;
    writing.value = "claim";
    try {
      const { token } = visitor();
      await apiPost("/dongjing/claim", {}, options(token));
      retire(token);
      if (!alive) return;
      claimOpen.value = false;
      await refresh();
      if (feed.value) message.success(t("本机记录已认领"));
    } catch (e) {
      if (alive) message.error(failure(e));
    } finally {
      writing.value = undefined;
    }
  }
  let marksRequest = 0;
  // 紧接着打开收藏夹时等收藏或认领结束，再按服务端实际顺序读取一次。提前关闭则不再请求。
  watch(() => {
    const action = writing.value;
    return panel.value === "marks" && action !== "claim" && action?.action !== "favorite";
  }, (ready) => {
    if (ready) void showFavorites();
    else {
      marksRequest++;
      saved.value = undefined;
      marksError.value = "";
    }
  });
  /** 打开或原位重试收藏夹。只更新这一次打开的结果，只有成功返回空数组才显示空收藏。 */
  async function showFavorites() {
    const order = ++marksRequest;
    marksError.value = "";
    saved.value = undefined;
    try {
      const list = await apiGet<Bookmark[]>("/dongjing/favorites", options(visitor().token));
      if (alive && order === marksRequest && panel.value === "marks") saved.value = list;
    } catch (e) {
      if (alive && order === marksRequest && panel.value === "marks") marksError.value = failure(e);
    }
  }
  /** 报告独占一个浏览历史位置；从外部直接打开报告时，只移除锚点，不把人送回站外。 */
  function toggleReport(value: boolean) {
    if (busy.value || loading.value) return;
    const here = { path: route.path, query: route.query };
    if (value) void router.push({ ...here, hash: "#report", state: { djReport: true } });
    else if (router.options.history.state.djReport) router.back();
    else void router.replace(here);
  }
  return {
    feed, entries, index, issue, item, mine, open,
    loading, pendingIssue, error, busy, pending, temporary, loadRequested, refresh,
    nextUnread, nextLabel, newerLabel, revisiting, replay, readNext, navigate, share, shareUrl,
    viewed, reveal, vote, resultError, retryResults, favorite, reason, sending, flag,
    report, toggleReport, headline, scored, readCount, best, avg, side, earned,
    panel, layer, draftOwner, saved, marksError, showFavorites, unlocked, badge, claimOpen, claim,
  };
}
