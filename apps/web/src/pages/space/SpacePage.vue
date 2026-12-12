<script setup lang="ts">
import { builtinSiteText, currentLocale, uiText } from "@/shared/i18n/locale";
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message, Modal as AModal } from "ant-design-vue";
import {
  ArrowUpOutlined, CalendarOutlined, CloudOutlined, EditOutlined, EllipsisOutlined, GlobalOutlined,
  LockOutlined, PictureOutlined, ReloadOutlined, SearchOutlined, SettingOutlined, SmileOutlined,
  TeamOutlined, UserOutlined, WalletOutlined,
} from "@ant-design/icons-vue";

import { useCurrentUser } from "@/features/auth/queries";
import { setUserRelationship } from "@/features/social/api";
import { useSyncSpaceRelationship } from "@/features/social/queries";
import FeedTagPicker from "@/features/space/components/FeedTagPicker.vue";
import MomentComposer from "@/features/space/components/MomentComposer.vue";
import { useMomentDrafts } from "@/features/space/momentDrafts";
import { useSpaceAlbum } from "@/features/space/album";
import MomentPhotos from "@/features/space/components/MomentPhotos.vue";
import SpacePhoto from "@/features/space/components/SpacePhoto.vue";
import SpaceDaySliceModal from "@/features/space/components/SpaceDaySliceModal.vue";
import SpaceJournalCard from "@/features/space/components/SpaceJournalCard.vue";
import SpaceLedgerPanel from "@/features/space/components/SpaceLedgerPanel.vue";
import SpaceMoodCalendarCard from "@/features/space/components/SpaceMoodCalendarCard.vue";
import SpaceSettingsDrawer from "@/features/space/components/SpaceSettingsDrawer.vue";
import { getPendingLocalSpaceSummary, SpaceLocalSyncError, type LocalSpacePendingSummary } from "@/features/space/api";
import {
  currentMonthString,
  formatCentsToYuan,
  getLedgerCategoryMeta,
  getMoodMeta,
  JOURNAL_CARD_THEMES,
  JOURNAL_MOODS,
  JOURNAL_WEATHERS,
  LEDGER_CATEGORIES,
  LEDGER_PAYMENT_METHODS,
  SPACE_STATUS_PRESETS,
  todayDateString,
  type JournalCardTheme,
  type JournalMood,
  type JournalVisibility,
  type JournalWeather,
  type LedgerCategory,
  type LedgerKind,
  type LedgerPaymentMethod,
  type SpaceChecklistItem,
  type SpaceCoverPreset,
  type SpaceJournalItem,
  type SpaceFeedScope,
  type SpaceJournalCreatePayload,
  type SpaceJournalUpdatePayload,
  type SpaceLedgerMonthlySummary,
  type SpaceLedgerItem,
  type SpaceReactionKind,
} from "@/features/space/model";
import {
  useCreateSpaceJournal,
  useCreateSpaceLedgerEntry,
  useDeleteSpaceJournal,
  useDeleteSpaceLedgerEntry,
  useLikeSpaceJournal,
  useMySpaceWorkspace,
  usePublicSpaceFeed,
  useReactSpaceJournal,
  useSyncLocalSpaceToCloud,
  useUpdateSpaceJournal,
  useUpdateSpaceSettings,
} from "@/features/space/queries";
import { uploadFile } from "@/features/uploads/api";
import { hasAccessToken, resolveApiAssetUrl } from "@/shared/api/client";
import { queryClient } from "@/shared/api/queryClient";
import { queryKeys } from "@/shared/api/queryKeys";
import UiAvatar from "@/shared/ui/Avatar.vue";
import UiButton from "@/shared/ui/Button.vue";

type SpaceMainTab = "journals" | "ledger";
const route = useRoute();
const router = useRouter();
// 动态与我的空间共用同一页面实例，切换入口不重新初始化手账、账本或编辑中的草稿。
const isMine = computed(() => route.query.view === "mine");
const isTools = computed(() => route.query.view === "tools");
const isFeed = computed(() => !isMine.value && !isTools.value);

const currentUserQuery = useCurrentUser();
const currentUser = computed(() => currentUserQuery.data.value);
const isLoggedIn = computed(() => Boolean(currentUser.value || hasAccessToken()));
const workspaceAuthScope = computed(() =>
  currentUser.value?.id ? `user:${currentUser.value.id}` : hasAccessToken() ? "token" : "guest",
);

const selectedMonth = ref(currentMonthString());
const activeTab = ref<SpaceMainTab>("journals");
const composerRef = ref<HTMLElement | null>(null);
const imageInputRef = ref<HTMLInputElement | null>(null);
const uploadingImage = ref(false);
const settingsOpen = ref(false);
const statusPickerOpen = ref(false);
const daySliceDate = ref<string | null>(null);
const mobileCalendarExpanded = ref(false);

// Filters for My Journals
const filterDate = ref("");
const filterMood = ref<string>("");
const filterTag = ref("");
const filterKeyword = ref("");
const filterVisibility = ref<"all" | JournalVisibility>("all");
// 登录中先等账号查询完成，避免以临时身份读取一次、再以用户 ID 读取一次本人空间。
const awaitingAccount = computed(() => workspaceAuthScope.value === "token");
const workspaceQuery = useMySpaceWorkspace(selectedMonth, workspaceAuthScope, () => !isFeed.value && !awaitingAccount.value);

// URL 保留当前来源与标签，查看成员再后退时可复用原查询的分页和浏览器滚动位置。
const communityScope = computed<SpaceFeedScope>(() => route.query.scope === "following" ? "following" : "all");
const communityTag = computed(() => typeof route.query.tag === "string" ? route.query.tag : "");
// 旧链接可不带标签；重复参数和过长名称不能悄悄退回未筛选的全站结果。
const tagError = computed(() => Array.isArray(route.query.tag) ? "一次只能查看一个动态标签"
  : Array.from(communityTag.value).length > 32 ? "标签名不能超过 32 个字" : "");
const needsFeedLogin = computed(() => communityScope.value === "following" && !isLoggedIn.value);
const syncSpaceRelationship = useSyncSpaceRelationship();
const followBusyUsername = ref("");
const communityFeedQuery = usePublicSpaceFeed(
  workspaceAuthScope, communityScope, communityTag,
  () => isFeed.value && !awaitingAccount.value && !tagError.value && !needsFeedLogin.value && !currentUserQuery.isLoading.value,
);

// 分页过程中动态可能被编辑，按 ID 保留第一次出现的位置。私密或重新锁定的记录不参与展示。
const visibleCommunityFeed = computed(() => {
  if (tagError.value || needsFeedLogin.value) return [];
  const seen = new Set<string>();
  const visible: SpaceJournalItem[] = [];
  for (const page of communityFeedQuery.data.value?.pages ?? []) {
    for (const item of page.items) {
      if (seen.has(item.id) || item.is_locked || (item.visibility !== "public" &&
        !(item.visibility === "friends" && isLoggedIn.value))) continue;
      if (communityTag.value && !item.tags.includes(communityTag.value)) continue;
      seen.add(item.id);
      visible.push(item);
    }
  }
  return visible;
});

const feedList = ref<HTMLElement | null>(null);
const hasNewMoments = ref(false);
const reading = useMomentDrafts();

// 评论区收起或设备横竖屏切换后，浏览器保存的绝对 scrollY 不再对应原动态。
// 只对返回首帧已可见的同一条记录校正，不重放历史分页，不重新展开之前读过的评论。
watch([feedList, () => route.fullPath], ([container], _, cleanup) => {
  if (!container) return;
  const owner = reading.value;
  const point = owner.feedPosition;
  if (!point || point.historyIndex !== window.history.state?.position || point.path !== route.fullPath) return;
  owner.feedPosition = null;
  const frame = requestAnimationFrame(() => {
    if (reading.value !== owner || feedList.value !== container || !container.isConnected || point.path !== route.fullPath) return;
    const selector = point.tag ? `[data-entry-tag="${CSS.escape(point.tag)}"]` : ".space-journal-card__author-link";
    const link = container.querySelector<HTMLElement>(`[data-moment-id="${CSS.escape(point.entryId)}"] ${selector}`);
    if (!link) return;
    const rect = link.getBoundingClientRect();
    const header = document.querySelector(".app-shell .topbar")?.getBoundingClientRect().bottom ?? 0;
    const y = point.height === window.innerHeight ? point.top : point.top * window.innerHeight / point.height;
    const target = Math.max(header, Math.min(y, window.innerHeight - rect.height));
    if (Math.abs(rect.top - target) > 1) window.scrollBy({ top: rect.top - target, behavior: "instant" });
    link.focus({ preventScroll: true });
  });
  cleanup(() => cancelAnimationFrame(frame));
}, { flush: "post" });

// 从成员页返回后缓存可能刚好过期。新动态插在顶部时锚定当前正在阅读的卡片，不抢走阅读位置。
watch([visibleCommunityFeed, communityScope, communityTag, workspaceAuthScope, isFeed], async (
  [items, scope, tag, viewer, active], [previous, oldScope, oldTag, oldViewer, wasActive],
) => {
  const container = feedList.value;
  if (!container || !items.length || !active || !wasActive || scope !== oldScope || tag !== oldTag || viewer !== oldViewer) {
    hasNewMoments.value = false;
    return;
  }
  if (!previous.length || previous[0].id === items[0].id || window.scrollY <= 0) return;
  // 翻页追加、主动切源和删除不会触发新内容提示。只在旧首条确实被向后推时处理。
  const inserted = items.findIndex(item => item.id === previous[0].id);
  if (inserted < 1) return;
  const box = container.getBoundingClientRect();
  const at = document.elementFromPoint(box.left + box.width / 2, window.innerHeight * 0.42);
  const anchor = at?.closest<HTMLElement>("[data-moment-id]");
  const anchorId = anchor?.dataset.momentId;
  if (box.top >= 0 || !anchor || !anchorId || !container.contains(anchor)) return;
  const top = anchor.getBoundingClientRect().top;
  const initialScroll = window.scrollY;
  await nextTick();
  if (feedList.value !== container || window.scrollY !== initialScroll) return;

  // 原卡片被新内容挤出已读页时最多补读一页；已删除、不可见的条目不能从旧缓存拼回。
  let current: HTMLElement | null = anchor;
  const previousIndex = previous.findIndex(item => item.id === anchorId);
  if (!anchor.isConnected && previousIndex + inserted >= items.length &&
      communityFeedQuery.hasNextPage.value && !communityFeedQuery.isFetching.value) {
    await communityFeedQuery.fetchNextPage({ cancelRefetch: false });
    await nextTick();
    if (feedList.value !== container || scope !== communityScope.value || tag !== communityTag.value ||
        viewer !== workspaceAuthScope.value || window.scrollY !== initialScroll) return;
    current = container.querySelector<HTMLElement>(`[data-moment-id="${CSS.escape(anchorId)}"]`);
  }

  // 浏览器自行完成滚动锚定时无需二次修正。定位目标不在本次可见结果中也不再追页。
  if (!current?.isConnected) return;
  const shift = current.getBoundingClientRect().top - top;
  if (shift) window.scrollBy({ top: shift, behavior: "instant" });
  hasNewMoments.value = true;
});

// 用户自己向上读到第一条后关闭提示；离开视图时释放事件监听，不进行后台轮询。
watch(hasNewMoments, (visible, _, cleanup) => {
  if (!visible) return;
  const reachedTop = () => {
    if (!feedList.value || feedList.value.getBoundingClientRect().top >= 0) hasNewMoments.value = false;
  };
  window.addEventListener("scroll", reachedTop, { passive: true });
  cleanup(() => window.removeEventListener("scroll", reachedTop));
});

/** 使用已加载的新动态回到时间线顶部，给键盘用户保留阅读起点。 */
function showNewMoments() {
  hasNewMoments.value = false;
  window.scrollTo({ top: 0, behavior: "instant" });
  feedList.value?.querySelector<HTMLElement>(".space-journal-card__author-link")?.focus({ preventScroll: true });
}

// 关注标记来自该页作者集合，不再依赖成员资料页只返回前 50 人的关注列表。
const followingIds = computed(() => {
  const pages = communityFeedQuery.data.value?.pages;
  if (!pages || pages.some(page => page.followingAuthorIds === null)) return null;
  return new Set(pages.flatMap(page => page.followingAuthorIds ?? []));
});
// 首次出现的 8 个可用标签供侧栏和手机共用，后续分页无需反复展开全部记录的标签。
const feedTags = computed(() => {
  const tags = new Set<string>();
  for (const entry of visibleCommunityFeed.value) {
    for (const tag of entry.tags) {
      if (!tag || Array.from(tag).length > 32) continue;
      tags.add(tag);
      if (tags.size === 8) return [...tags];
    }
  }
  return [...tags];
});

/** 切换到指定动态源，保留其他查询项。点关注源时先登录，再回到选中的来源。 */
function selectCommunityScope(scope: SpaceFeedScope, tag = "") {
  const target = {
    name: "personal-space",
    query: {
      ...route.query, view: "feed", tab: undefined,
      scope: scope === "following" ? "following" : undefined,
      tag: tag || undefined,
    },
  };
  if (scope === "following" && !currentUser.value) {
    void router.push({ name: "auth", query: { redirect: router.resolve(target).fullPath } });
    return;
  }
  void router.push(target);
}

/** 已加载的标签只用于快速入口，查找相同标签时由服务端在分页前筛选。 */
function toggleCommunityTag(tag: string) {
  selectCommunityScope(communityScope.value, tag === communityTag.value ? "" : tag);
}

/** 只请求一页；同一来源不能并发推进或在刷新期间从旧游标续读。 */
function loadEarlierMoments() {
  if (!communityFeedQuery.hasNextPage.value || communityFeedQuery.isFetching.value) return;
  void communityFeedQuery.fetchNextPage({ cancelRefetch: false });
}

/** 手动刷新仅核对当前条件已加载的内容；失败保留可读列表，未浏览的页不预取。 */
function refreshMoments() {
  if (communityFeedQuery.isFetching.value) return;
  void communityFeedQuery.refetch();
}

/** 用户主动核对发布结果才打开我的动态。与切页时的读取合并，只接受当前用户的云端工作区回执。 */
async function reviewMyPosts() {
  const author = currentUser.value?.id;
  if (!author || !hasAccessToken() || !navigator.onLine) return false;
  if (!isMine.value || albumOpen.value) await router.push({ name: "personal-space", query: { view: "mine" } });
  await nextTick();
  if (!isMine.value || author !== currentUser.value?.id) return false;
  const result = await workspaceQuery.refetch({ cancelRefetch: false });
  return result.isSuccess && isMine.value && author === currentUser.value?.id && result.data.settings.user_id === author;
}

/** 使用当前页的真实关注状态提交操作；关系变化后从服务端重取当前允许的内容。 */
async function handleToggleFollowAuthor(entry: SpaceJournalItem) {
  const username = entry.author?.username;
  const actorId = currentUser.value?.id;
  if (!actorId || !username || !followingIds.value || followBusyUsername.value) return;
  const wasFollowing = followingIds.value.has(entry.user_id);
  followBusyUsername.value = username;
  try {
    const updated = await setUserRelationship(username, "follow", !wasFollowing);
    if (actorId !== currentUser.value?.id) return;
    queryClient.setQueryData(queryKeys.userRelationship(username), updated);
    await syncSpaceRelationship(updated);
    message.success(updated.following ? uiText("已关注 @{username}", { username }) : uiText("已取消关注 @{username}", { username }));
  } catch {
    message.error(uiText("关注操作失败，请稍后重试"));
  } finally {
    followBusyUsername.value = "";
  }
}

const createJournalMutation = useCreateSpaceJournal();
const updateJournalMutation = useUpdateSpaceJournal();
const deleteJournalMutation = useDeleteSpaceJournal();
const likeJournalMutation = useLikeSpaceJournal();
const reactJournalMutation = useReactSpaceJournal();
const reactionBusy = computed(() => likeJournalMutation.isPending.value || reactJournalMutation.isPending.value);
const createLedgerMutation = useCreateSpaceLedgerEntry();
const deleteLedgerMutation = useDeleteSpaceLedgerEntry();
const updateSettingsMutation = useUpdateSpaceSettings();
const syncLocalMutation = useSyncLocalSpaceToCloud();

const pendingLocalSummary = ref<LocalSpacePendingSummary>({ journalCount: 0, ledgerCount: 0, totalCount: 0 });
const localSyncBannerDismissed = ref(false);
const localDataError = ref("");
const localSyncError = ref("");
const syncNeedsReview = ref(false);
// 同步提示只派生可见文案，保留原有零数量省略和本机同步状态。
const localSyncPrompt = computed(() => {
  const { journalCount, ledgerCount } = pendingLocalSummary.value;
  if (journalCount > 0 && ledgerCount > 0) return uiText("检测到本地保存了 {journals} 篇手账和 {ledgers} 笔账单，是否合并到云端空间？", { journals: journalCount, ledgers: ledgerCount });
  return journalCount > 0
    ? uiText("检测到本地保存了 {count} 篇手账，是否合并到云端空间？", { count: journalCount })
    : uiText("检测到本地保存了 {count} 笔账单，是否合并到云端空间？", { count: ledgerCount });
});

/** 读取待同步计数；存储不可用时保留错误，不让页面初始化失败或伪装空数据。 */
function refreshPendingLocalSummary() {
  try {
    pendingLocalSummary.value = getPendingLocalSpaceSummary();
    localDataError.value = "";
  } catch (error) {
    localDataError.value = error instanceof Error ? uiText(error.message) : "无法读取本机记录，请勿清空浏览器数据";
  }
}
watch([isTools, isLoggedIn], ([tools]) => {
  if (tools) refreshPendingLocalSummary();
}, { immediate: true });

async function handleSyncLocalToCloud() {
  if (syncNeedsReview.value || syncLocalMutation.isPending.value) return;
  localSyncError.value = "";
  try {
    const result = await syncLocalMutation.mutateAsync();
    refreshPendingLocalSummary();
    message.success(
      uiText("已同步 {journals} 篇手账和 {ledgers} 笔账单到云端", { journals: result.journalsSynced, ledgers: result.ledgersSynced }),
    );
  } catch (error) {
    refreshPendingLocalSummary();
    void queryClient.invalidateQueries({ queryKey: queryKeys.spaceRoot });
    localSyncError.value = error instanceof Error ? uiText(error.message) : "同步未完成，请先核对云端记录";
    syncNeedsReview.value = error instanceof SpaceLocalSyncError && error.needsCloudReview;
  }
}

// Journal Composer State
/** 新建手账只带技术默认值，不预填用户心情、天气、标签或公开范围。 */
function buildJournalDraft() { return {
  entry_date: todayDateString(),
  title: "",
  content: "",
  mood: "" as JournalMood,
  weather: "" as JournalWeather,
  location: "",
  visibility: "private" as JournalVisibility,
  is_pinned: false,
  card_theme: "paper" as JournalCardTheme,
  tagInput: "",
  tags: [] as string[],
  media_urls: [] as string[],
  checklist: [] as SpaceChecklistItem[],
  newCheckItem: "",
  unlock_at: "",
  showTools: false,
}; }
const journalDraft = reactive(buildJournalDraft());
const journalSaving = ref(false);
const journalError = ref("");
const editingEntry = ref<SpaceJournalItem | null>(null);
// 手账内容只在登录并选择分享范围时对别人可见，访客保存不能宣称已发布。
const journalAction = computed(() => {
  if (journalSaving.value) return uiText("保存中…");
  if (editingEntry.value) return uiText("保存修改");
  if (journalDraft.visibility === "private") return uiText("保存手账");
  if (!isLoggedIn.value) return uiText("保存到本机");
  return journalDraft.visibility === "public" ? uiText("保存并公开") : uiText("分享给互关好友");
});
let savedNewDraft: ReturnType<typeof buildJournalDraft> | null = null;
let editingInitialDraft: ReturnType<typeof buildJournalDraft> | null = null;

/** 拷贝编辑表单的数组，取消编辑时恢复此前尚未发布的新手账。 */
function copyJournalDraft() {
  return { ...journalDraft, tags: [...journalDraft.tags], media_urls: [...journalDraft.media_urls],
    checklist: journalDraft.checklist.map((item) => ({ ...item })) };
}

/** 将已拆封记录载入同一编辑器；账单快照不进入表单，也不会随正文编辑被覆盖。 */
function editJournal(entry: SpaceJournalItem) {
  if (journalSaving.value || uploadingImage.value || entry.is_locked) return;
  if (editingEntry.value && !window.confirm(uiText("切换记录会放弃当前编辑，确定继续吗？"))) return;
  if (!editingEntry.value) savedNewDraft = copyJournalDraft();
  Object.assign(journalDraft, {
    ...buildJournalDraft(), entry_date: entry.entry_date, title: entry.title, content: entry.content,
    mood: JOURNAL_MOODS.find((m) => m.key === entry.mood)?.key ?? "",
    weather: JOURNAL_WEATHERS.find((w) => w.key === entry.weather)?.key ?? "",
    location: entry.location, visibility: entry.visibility === "public" ? "public" : entry.visibility === "friends" ? "friends" : "private",
    is_pinned: entry.is_pinned, card_theme: JOURNAL_CARD_THEMES.find((t) => t.key === entry.card_theme)?.key ?? "paper",
    tags: [...entry.tags], media_urls: [...entry.media_urls], checklist: entry.checklist.map((item) => ({ ...item })),
    unlock_at: entry.unlock_at ?? "",
  });
  editingEntry.value = entry;
  editingInitialDraft = copyJournalDraft();
  journalError.value = "";
  void scrollToComposer("journals");
}

/** 退出编辑只恢复新建草稿，不写入或删除任何记录。 */
function cancelJournalEdit() {
  Object.assign(journalDraft, savedNewDraft ?? buildJournalDraft());
  editingEntry.value = null; editingInitialDraft = null; savedNewDraft = null;
  journalError.value = "";
}

// Ledger Composer State
const ledgerDraft = reactive({
  entry_date: todayDateString(),
  kind: "expense" as LedgerKind,
  amountYuan: "",
  category: "dining" as LedgerCategory,
  payment_method: "wechat" as LedgerPaymentMethod,
  note: "",
  syncToJournal: false,
  journalVisibility: "private" as JournalVisibility,
});
const ledgerSaving = ref(false);
const pendingLedgerJournal = ref<SpaceJournalCreatePayload | null>(null);
const ledgerCardError = ref("");
const monthlyPreview = ref<SpaceLedgerMonthlySummary | null>(null);
const monthlyVisibility = ref<JournalVisibility>("private");
const monthlyHideAmount = ref(true);
const monthlySaving = ref(false);
const monthlyError = ref("");

// Space Settings Modal State
const settingsDraft = reactive({
  space_title: "",
  space_subtitle: "",
  cover_preset: "aurora" as SpaceCoverPreset,
  monthlyBudgetYuan: "",
});

const workspace = computed(() => workspaceQuery.data.value);
const myJournals = computed(() => workspace.value?.journals ?? []);
// 个人动态与相册只收录账号已分享、已解锁的记录，访客的本机内容留在个人工具。
const myShares = computed(() => currentUser.value ? myJournals.value.filter(item =>
  item.user_id === currentUser.value?.id && !item.is_locked && (item.visibility === "friends" || item.visibility === "public"),
) : []);
const { albumOpen, selectAlbum, albumPhotos, stream, openSource, loadingSource, reloadStream } = useSpaceAlbum(
  myShares, () => workspaceQuery.refetch({ cancelRefetch: false }),
);
const myLedgers = computed(() => workspace.value?.ledger_entries ?? []);
const ledgerSummary = computed(() => workspace.value?.ledger_summary);
const spaceSettings = computed(() => workspace.value?.settings);
// 设置接口是整份更新。未读取成功时不能用空标题和零预算组装仅修改状态的请求。
const settingsReady = computed(() => Boolean(spaceSettings.value && workspaceQuery.isSuccess.value &&
  !workspaceQuery.isFetching.value && !updateSettingsMutation.isPending.value));

watch(
  spaceSettings,
  (next) => {
    if (!next) return;
    settingsDraft.space_title = next.space_title || "";
    settingsDraft.space_subtitle = next.space_subtitle || "";
    settingsDraft.cover_preset = (next.cover_preset as SpaceCoverPreset) || "aurora";
    // 0 沿用未设置预算的语义；真实预算保留到分，避免保存装扮时改变金额。
    settingsDraft.monthlyBudgetYuan = next.monthly_budget_cents > 0
      ? String(next.monthly_budget_cents / 100)
      : "";
  },
  { immediate: true },
);

const displaySpaceTitle = computed(() => {
  if (spaceSettings.value?.space_title?.trim()) {
    return spaceSettings.value.space_title.trim();
  }
  if (isMine.value && currentUser.value) {
    return uiText("{name} 的空间", { name: currentUser.value.display_name || currentUser.value.username });
  }
  return builtinSiteText("nav.my_space", "我的空间", currentLocale.value);
});

const activeCoverPreset = computed<SpaceCoverPreset>(
  () => (spaceSettings.value?.cover_preset as SpaceCoverPreset) || "aurora",
);

const recordedDaysCount = computed(() => {
  const days = new Set<string>();
  for (const item of myJournals.value) days.add(item.entry_date);
  for (const item of myLedgers.value) days.add(item.entry_date);
  return days.size;
});

// 互关可见单独统计，不把它计入「仅自己」。
const visibilityCounts = computed(() => {
  const counts = { public: 0, friends: 0, private: 0 };
  for (const { visibility } of myJournals.value) {
    if (visibility === "public" || visibility === "friends" || visibility === "private") counts[visibility] += 1;
  }
  return counts;
});

const filteredJournals = computed(() => {
  const kw = filterKeyword.value.trim().toLowerCase();
  return myJournals.value.filter((item) => {
    if (filterDate.value && item.entry_date !== filterDate.value) return false;
    if (filterMood.value && item.mood !== filterMood.value) return false;
    if (filterTag.value && !item.tags?.includes(filterTag.value)) return false;
    if (filterVisibility.value !== "all" && item.visibility !== filterVisibility.value) {
      return false;
    }
    if (kw) {
      const hay = `${item.title} ${item.content} ${item.location} ${(item.tags ?? []).join(" ")}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
});

const hasActiveJournalFilters = computed(() =>
  Boolean(
    filterDate.value ||
      filterMood.value ||
      filterTag.value ||
      filterKeyword.value.trim() ||
      filterVisibility.value !== "all",
  ),
);

function clearJournalFilters() {
  filterDate.value = "";
  filterMood.value = "";
  filterTag.value = "";
  filterKeyword.value = "";
  filterVisibility.value = "all";
}

const tagCloud = computed(() => {
  const counts = new Map<string, number>();
  for (const item of myJournals.value) {
    for (const tag of item.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14);
});

function shiftMonth(delta: number) {
  const [yStr, mStr] = selectedMonth.value.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  const nextY = date.getFullYear();
  const nextM = String(date.getMonth() + 1).padStart(2, "0");
  selectedMonth.value = `${nextY}-${nextM}`;
  filterDate.value = "";
}

const budgetUsagePercent = computed(() => {
  const summary = ledgerSummary.value;
  if (!summary || summary.monthly_budget_cents <= 0) return 0;
  return Math.min(
    100,
    Math.round((summary.total_expense_cents * 100) / summary.monthly_budget_cents),
  );
});

const remainingBudgetCents = computed(() => {
  const summary = ledgerSummary.value;
  if (!summary) return 0;
  return summary.monthly_budget_cents - summary.total_expense_cents;
});

// Composer helpers
function addTagFromInput() {
  const raw = journalDraft.tagInput.trim().replace(/^#+/, "").trim();
  journalDraft.tagInput = "";
  if (!raw) return;
  if (!journalDraft.tags.includes(raw) && journalDraft.tags.length < 10) {
    journalDraft.tags.push(raw);
  }
}

function removeDraftTag(tag: string) {
  journalDraft.tags = journalDraft.tags.filter((t) => t !== tag);
}

function addDraftChecklistItem() {
  const text = journalDraft.newCheckItem.trim();
  if (!text) return;
  journalDraft.checklist.push({
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    done: false,
  });
  journalDraft.newCheckItem = "";
}

function removeDraftChecklistItem(id: string) {
  journalDraft.checklist = journalDraft.checklist.filter((item) => item.id !== id);
}

async function handleImagePick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;

  if (journalDraft.media_urls.length >= 9) {
    message.warning(uiText("单篇手账最多添加 9 张配图"));
    return;
  }

  uploadingImage.value = true;
  try {
    const uploaded = await uploadFile(file, "space_image");
    journalDraft.media_urls.push(uploaded.url);
    message.success(uiText("配图已添加"));
  } catch {
    // 上传失败不添加刷新后会失效的 blob 地址，也不伪装为已保存的配图。
    message.error(uiText("配图上传失败，未添加图片；文字草稿已保留"));
  } finally {
    uploadingImage.value = false;
  }
}

async function submitJournal() {
  if (journalSaving.value || uploadingImage.value) return;
  if (journalDraft.newCheckItem.trim()) addDraftChecklistItem();
  if (journalDraft.tagInput.trim()) addTagFromInput();
  const title = journalDraft.title.trim();
  const content = journalDraft.content.trim();
  if (!content && !title && !journalDraft.checklist.length && !journalDraft.media_urls.length) {
    journalError.value = "写点内容、添加图片或清单后再保存";
    return;
  }
  if (journalDraft.visibility === "public" && !window.confirm(isLoggedIn.value
    ? uiText("这篇手账将公开给所有访客，确定保存并公开吗？")
    : uiText("这篇手账会先保存在本机，同步到云端后将对所有访客公开。确定保存吗？"))) return;
  // 新建沿用仅标题可作正文的入口；编辑保持标题和正文的独立含义。
  const finalTitle = editingEntry.value ? title : content ? title : "";
  const finalContent = content || (!editingEntry.value ? title : "") || (journalDraft.checklist.length ? "打卡清单" : "图片记录");
  const inlineTags = Array.from(finalContent.matchAll(/#([\p{L}\p{N}_-]{1,24})/gu), (match) => match[1]!).filter(Boolean);
  const tags = editingEntry.value ? [...journalDraft.tags] : Array.from(new Set([...journalDraft.tags, ...inlineTags])).slice(0, 12);
  const payload: SpaceJournalCreatePayload = {
    entry_date: journalDraft.entry_date || todayDateString(), title: finalTitle, content: finalContent,
    mood: journalDraft.mood, weather: journalDraft.weather, location: journalDraft.location.trim(),
    visibility: journalDraft.visibility, is_pinned: journalDraft.is_pinned, card_theme: journalDraft.card_theme,
    tags, media_urls: [...journalDraft.media_urls], checklist: journalDraft.checklist.map((item) => ({ ...item })),
    unlock_at: journalDraft.unlock_at || null,
  };
  journalSaving.value = true;
  journalError.value = "";
  const saveToCloud = hasAccessToken();
  try {
    if (editingEntry.value && editingInitialDraft) {
      // 只提交实际改过的字段；不重写账单快照、历史未知枚举或未修改的个人资料。
      const base = editingInitialDraft;
      const patch: SpaceJournalUpdatePayload = {};
      if (finalTitle !== base.title) patch.title = finalTitle;
      if (finalContent !== base.content) patch.content = finalContent;
      if (journalDraft.entry_date !== base.entry_date) patch.entry_date = payload.entry_date;
      if (journalDraft.mood !== base.mood) patch.mood = payload.mood;
      if (journalDraft.weather !== base.weather) patch.weather = payload.weather;
      if (journalDraft.location !== base.location) patch.location = payload.location;
      if (journalDraft.visibility !== base.visibility) patch.visibility = payload.visibility;
      if (journalDraft.is_pinned !== base.is_pinned) patch.is_pinned = payload.is_pinned;
      if (journalDraft.card_theme !== base.card_theme) patch.card_theme = payload.card_theme;
      if (JSON.stringify(tags) !== JSON.stringify(base.tags)) patch.tags = tags;
      if (JSON.stringify(payload.media_urls) !== JSON.stringify(base.media_urls)) patch.media_urls = payload.media_urls;
      if (JSON.stringify(payload.checklist) !== JSON.stringify(base.checklist)) patch.checklist = payload.checklist;
      if (journalDraft.unlock_at !== base.unlock_at) patch.unlock_at = payload.unlock_at;
      await updateJournalMutation.mutateAsync({ id: editingEntry.value.id, payload: patch });
      cancelJournalEdit();
    } else {
      await createJournalMutation.mutateAsync(payload);
      Object.assign(journalDraft, buildJournalDraft());
    }
    message.success(saveToCloud ? uiText("已保存到云端") : uiText("已保存到本机浏览器，尚未同步云端"));
  } catch (error) {
    journalError.value = error instanceof Error ? uiText(error.message) : "保存失败，草稿已保留，请重试";
  } finally {
    journalSaving.value = false;
  }
}

function selectLedgerCategory(catKey: LedgerCategory) {
  ledgerDraft.category = catKey;
  const meta = getLedgerCategoryMeta(catKey);
  ledgerDraft.kind = meta.defaultKind;
}

async function submitLedgerEntry() {
  if (ledgerSaving.value || pendingLedgerJournal.value) return;
  const parsedYuan = Number.parseFloat(ledgerDraft.amountYuan);
  if (!Number.isFinite(parsedYuan) || parsedYuan <= 0) {
    message.warning(uiText("请输入有效的记账金额")); return;
  }
  if (ledgerDraft.syncToJournal && ledgerDraft.journalVisibility === "public" && !window.confirm(uiText("同时生成的手账将公开，包含本笔金额和备注，确定继续吗？"))) return;
  const amountCents = Math.round(parsedYuan * 100);
  const catMeta = getLedgerCategoryMeta(ledgerDraft.category);
  const ledgerPayload = {
    entry_date: ledgerDraft.entry_date || todayDateString(), kind: ledgerDraft.kind, amount_cents: amountCents,
    category: ledgerDraft.category, note: ledgerDraft.note.trim() || catMeta.label, payment_method: ledgerDraft.payment_method,
  };
  const card: SpaceJournalCreatePayload | null = ledgerDraft.syncToJournal ? {
    entry_date: ledgerPayload.entry_date, title: "",
    content: ledgerDraft.note.trim() || `记录一笔${catMeta.label}${ledgerDraft.kind === "income" ? "收入" : "支出"}`,
    mood: "", weather: "", location: "", visibility: ledgerDraft.journalVisibility,
    is_pinned: false, card_theme: "paper", tags: ["随手记账", catMeta.label], media_urls: [], checklist: [],
    ledger_snapshot: { single_entry: { kind: ledgerDraft.kind, category: ledgerDraft.category, amount_cents: amountCents, note: ledgerPayload.note } },
  } : null;
  ledgerSaving.value = true;
  ledgerCardError.value = "";
  // 账目和卡片有各自的提交结果，卡片失败时绝不重新创建账目。
  try {
    await createLedgerMutation.mutateAsync(ledgerPayload);
  } catch (error) {
    message.error(error instanceof Error ? uiText(error.message) : uiText("记账失败，输入已保留"));
    ledgerSaving.value = false; return;
  }
  ledgerDraft.amountYuan = ""; ledgerDraft.note = "";
  pendingLedgerJournal.value = card;
  ledgerSaving.value = false;
  if (card) await retryLedgerJournal();
  else message.success(hasAccessToken() ? uiText("已记入云端私人账本") : uiText("已记入本机私人账本"));
}

/** 仅重试已保存账目对应的手账卡片，不再次写入账本。 */
async function retryLedgerJournal() {
  if (!pendingLedgerJournal.value || ledgerSaving.value) return;
  ledgerSaving.value = true;
  try {
    await createJournalMutation.mutateAsync(pendingLedgerJournal.value);
    pendingLedgerJournal.value = null; ledgerCardError.value = "";
    message.success(hasAccessToken() ? uiText("账目和手账卡片已保存到云端") : uiText("账目和手账卡片已保存到本机"));
  } catch (error) {
    ledgerCardError.value = uiText("账目已保存，手账卡片尚未确认保存。{reason}", { reason: error instanceof Error ? uiText(error.message) : uiText("请先核对手账列表，再决定是否重试卡片") });
  } finally {
    ledgerSaving.value = false;
  }
}

/** 预览冻结当前月真实统计；打开预览不创建记录，默认仅自己可见。 */
function shareMonthlyBillToJournal(_visibility: JournalVisibility, hideExactAmount = true) {
  const summary = ledgerSummary.value;
  if (!summary || summary.entry_count === 0) return;
  monthlyPreview.value = { ...summary, category_breakdown: summary.category_breakdown.map((item) => ({ ...item })) };
  monthlyVisibility.value = "private"; monthlyHideAmount.value = hideExactAmount; monthlyError.value = "";
}

/** 确认后才创建月度卡；隐藏金额时请求本身就不携带结构化精确金额。 */
async function saveMonthlyBill() {
  const summary = monthlyPreview.value;
  if (!summary || monthlySaving.value) return;
  monthlySaving.value = true;
  try {
    await createJournalMutation.mutateAsync({
      entry_date: todayDateString(), title: `${summary.month} 月度生活账单小结`,
      content: `${summary.month} 共记录 ${summary.entry_count} 笔收支。`,
      mood: "", weather: "", location: "", visibility: monthlyVisibility.value,
      is_pinned: false, card_theme: "sky", tags: ["月度账单", "生活复盘"], media_urls: [], checklist: [],
      ledger_snapshot: {
        month: summary.month, entry_count: summary.entry_count, hide_exact_amount: monthlyHideAmount.value,
        ...(monthlyHideAmount.value ? {} : { total_expense_cents: summary.total_expense_cents, total_income_cents: summary.total_income_cents }),
        top_categories: summary.category_breakdown.slice(0, 4).map((c) => ({ category: c.category, ratio_percent: c.ratio_percent,
          ...(monthlyHideAmount.value ? {} : { amount_cents: c.amount_cents }) })),
      },
    });
    monthlyPreview.value = null; activeTab.value = "journals";
    message.success(hasAccessToken() ? uiText("月度小结已按所选范围保存到云端") : uiText("月度小结已保存到本机，尚未同步云端"));
  } catch (error) {
    monthlyError.value = error instanceof Error ? uiText(error.message) : "保存失败，预览已保留，请重试";
  } finally { monthlySaving.value = false; }
}

async function saveSpaceSettings(payload: {
  space_title: string;
  space_subtitle: string;
  cover_preset: SpaceCoverPreset;
  monthly_budget_cents: number;
  current_status: string;
}) {
  if (!settingsReady.value) return;
  try {
    await updateSettingsMutation.mutateAsync(payload);
    settingsOpen.value = false;
    message.success(uiText("空间装扮与预算设置已保存"));
  } catch {
    message.error(uiText("保存失败，请稍后重试"));
  }
}

async function selectQuickStatus(statusText: string) {
  const current = spaceSettings.value;
  if (!settingsReady.value || !current) return;
  statusPickerOpen.value = false;
  try {
    await updateSettingsMutation.mutateAsync({
      space_title: current.space_title,
      space_subtitle: current.space_subtitle,
      cover_preset: current.cover_preset,
      monthly_budget_cents: current.monthly_budget_cents,
      current_status: statusText,
    });
    message.success(statusText ? uiText("当前状态已设为 {status}", { status: statusText }) : uiText("已清除当前状态"));
  } catch {
    message.error(uiText("状态更新失败，请稍后重试"));
  }
}

async function handleTogglePin(entry: SpaceJournalItem) {
  try {
    await updateJournalMutation.mutateAsync({
      id: entry.id,
      payload: { is_pinned: !entry.is_pinned },
    });
  } catch {
    message.error(uiText("更新置顶状态失败"));
  }
}

async function handleToggleVisibility(entry: SpaceJournalItem) {
  const nextVis = entry.visibility === "private" ? "public" : "private";
  if (nextVis === "public" && !window.confirm(uiText("这篇手账将公开给所有访客，包含其中的正文和账单信息，确定公开吗？"))) return;
  try {
    await updateJournalMutation.mutateAsync({
      id: entry.id,
      payload: { visibility: nextVis },
    });
    message.success(nextVis === "public" ? uiText("已设为公开到个人主页") : uiText("已设为仅自己可见"));
  } catch {
    message.error(uiText("切换可见性失败，请稍后重试"));
  }
}

async function handleToggleChecklist(entry: SpaceJournalItem, itemId: string) {
  const nextChecklist = (entry.checklist ?? []).map((item) =>
    item.id === itemId ? { ...item, done: !item.done } : item,
  );
  try {
    await updateJournalMutation.mutateAsync({
      id: entry.id,
      payload: { checklist: nextChecklist },
    });
  } catch {
    message.error(uiText("更新打卡状态失败"));
  }
}

/** 区分社交动态与私人记录，提示删除会连带移除的内容；未确认时保留当前条目。 */
async function handleRemoveJournal(entry: SpaceJournalItem) {
  if (deleteJournalMutation.isPending.value) return;
  const tools = isTools.value;
  const confirmation = !tools ? "确定删除这条动态及其评论？"
    : entry.id.startsWith("local-") ? "确定要删除这篇手账吗？" : "确定删除这篇手账及其关联评论？";
  if (!window.confirm(uiText(confirmation))) return;
  try {
    await deleteJournalMutation.mutateAsync(entry.id);
    message.success(uiText(tools ? "手账已删除" : "动态已删除"));
  } catch {
    message.error(uiText(tools ? "删除手账失败，请稍后重试" : "未确认删除，请先刷新动态核对。"));
  }
}

async function handleLikeJournal(entry: SpaceJournalItem) {
  if (reactionBusy.value) return;
  try {
    await likeJournalMutation.mutateAsync(entry.id);
  } catch {
    message.error(uiText("点赞失败，请稍后重试"));
  }
}

async function handleReactJournal(entry: SpaceJournalItem, kind: SpaceReactionKind) {
  if (reactionBusy.value) return;
  try {
    await reactJournalMutation.mutateAsync({ entryId: entry.id, kind });
  } catch {
    message.error(uiText("回应失败，请稍后重试"));
  }
}

async function handleDeleteLedger(item: SpaceLedgerItem) {
  try {
    await deleteLedgerMutation.mutateAsync(item.id);
    message.success(uiText("账单记录已删除"));
  } catch {
    message.error(uiText("删除账单失败，请稍后重试"));
  }
}

/** 在个人工具内切换记录方式，表单挂载后聚焦，不改变草稿可见性。 */
async function scrollToComposer(mode: SpaceMainTab) {
  activeTab.value = mode;
  mobileCalendarExpanded.value = false;
  await nextTick();
  const editor = composerRef.value;
  editor?.querySelector<HTMLElement>(mode === "journals" ? "textarea" : "input[type=number]")?.focus({ preventScroll: true });
  editor?.scrollIntoView({ block: "start" });
}
</script>

<template>
  <div class="space-page" :class="{ 'moment-profile': isMine, 'circle-home': isFeed }">
    <div v-if="awaitingAccount && currentUserQuery.isError.value" class="space-data-error" role="alert">
      <span>{{ uiText('暂时无法确认当前账号，请重试。') }}</span>
      <UiButton tone="ghost" :aria-label="uiText('重试')" @click="currentUserQuery.refetch()">{{ uiText('重试') }}</UiButton>
    </div>
    <div v-else-if="awaitingAccount" class="space-empty-card" role="status">
      {{ currentUserQuery.isPaused.value ? uiText('当前离线，联网后继续加载动态。') : uiText('正在加载动态…') }}
    </div>
    <section v-else-if="!isFeed" class="space-hero" :aria-label="uiText('个人空间封面')">
      <div :class="['space-hero__cover', `space-hero--${activeCoverPreset}`]" aria-hidden="true"></div>
      <div class="space-hero__inner">
        <UiAvatar
          :name="currentUser?.display_name || currentUser?.username || displaySpaceTitle"
          :src="resolveApiAssetUrl(currentUser?.avatar_url)"
          class="space-hero__avatar"
          size="lg"
        />
        <div class="space-hero__copy">
          <div class="space-hero__title-row">
            <h1>{{ displaySpaceTitle }}</h1>
            <button
              type="button"
              class="space-hero__live-status"
              :disabled="!settingsReady"
              :aria-expanded="statusPickerOpen"
              :aria-label="spaceSettings?.current_status ? uiText('此刻：{status}（点击切换）', { status: spaceSettings.current_status }) : uiText('设置此刻状态')"
              @click="statusPickerOpen = !statusPickerOpen"
            >
              <template v-if="spaceSettings?.current_status">{{ spaceSettings.current_status }}</template>
              <template v-else><SmileOutlined aria-hidden="true" /> {{ uiText('设状态') }}</template>
            </button>
          </div>
          <p v-if="spaceSettings?.space_subtitle?.trim()" class="space-hero__subtitle">{{ spaceSettings.space_subtitle }}</p>
        </div>
        <div class="space-hero__actions">
          <button
            type="button"
            class="space-hero__btn"
            :aria-label="uiText('空间装扮 / 预算')"
            :title="uiText('空间装扮 / 预算')"
            :disabled="!settingsReady && !settingsOpen"
            :aria-expanded="settingsOpen"
            @click="settingsOpen = !settingsOpen"
          >
            <SettingOutlined aria-hidden="true" /><span>{{ uiText('装扮空间') }}</span>
          </button>
          <RouterLink
            v-if="currentUser"
            class="space-hero__btn"
            :aria-label="uiText('个人主页')"
            :title="uiText('个人主页')"
            :to="{ name: 'user-profile', params: { id: currentUser.id } }"
          >
            <UserOutlined aria-hidden="true" /><span>{{ uiText('个人主页') }}</span>
          </RouterLink>
          <RouterLink
            v-else
            class="space-hero__btn"
            :title="uiText('登录同步云端')"
            :aria-label="uiText('登录同步云端')"
            :to="{ name: 'auth', query: { redirect: route.fullPath } }"
          >
            <CloudOutlined aria-hidden="true" /><span>{{ uiText('登录同步云端') }}</span>
          </RouterLink>
        </div>
      </div>
      <div v-if="statusPickerOpen" class="space-status-picker" @keydown.esc="statusPickerOpen = false">
        <button
          v-for="preset in SPACE_STATUS_PRESETS"
          :key="preset"
          type="button"
          :aria-pressed="spaceSettings?.current_status === preset"
          :disabled="!settingsReady"
          @click="selectQuickStatus(preset)"
        >
          {{ uiText(preset) }}
        </button>
        <button v-if="spaceSettings?.current_status" type="button" :disabled="!settingsReady" @click="selectQuickStatus('')">{{ uiText('清除状态') }}</button>
      </div>

      <!-- 空间装扮与月度预算抽屉面板 -->
      <SpaceSettingsDrawer
        v-if="settingsOpen"
        :space-title="settingsDraft.space_title"
        :space-subtitle="settingsDraft.space_subtitle"
        :cover-preset="settingsDraft.cover_preset"
        :monthly-budget-yuan="settingsDraft.monthlyBudgetYuan"
        :current-status="spaceSettings?.current_status"
        :saving="updateSettingsMutation.isPending.value"
        :disabled="!settingsReady"
        @save="saveSpaceSettings"
        @close="settingsOpen = false"
      />
    </section>

    <!-- 社交页只展示动态、相册和个人入口，不混入私密手账及收支数据。 -->
    <div v-if="!awaitingAccount" v-show="!isTools" class="moment-layout">
      <div class="moment-stream">
        <h1 v-if="isFeed" class="screen-title">{{ uiText("圈友动态") }}</h1>
        <MomentComposer
          v-show="!isMine || !albumOpen"
          :user="currentUser ?? null"
          :busy="currentUserQuery.isLoading.value"
          :review-posts="reviewMyPosts"
          @published="isFeed && selectCommunityScope('all')"
        />
        <section v-if="isFeed" class="space-community-section" :aria-label="uiText('圈友动态')">
          <header class="community-head feed-head" :class="{ 'feed-head--new': hasNewMoments }">
            <div class="space-nav-tabs">
              <button type="button" :aria-pressed="communityScope === 'all'" @click="selectCommunityScope('all', communityTag)">
                {{ uiText('全部动态') }}
              </button>
              <button type="button" :aria-pressed="communityScope === 'following'" :disabled="currentUserQuery.isLoading.value" @click="selectCommunityScope('following', communityTag)">
                {{ uiText('我关注的') }}
              </button>
            </div>
            <button v-if="hasNewMoments" type="button" class="new-moments" @click="showNewMoments">
              <ArrowUpOutlined aria-hidden="true" />{{ uiText('查看新动态') }}
            </button>
            <div v-else class="feed-tools">
              <FeedTagPicker
                v-if="!needsFeedLogin" :tag="communityTag" :scope="communityScope" :suggestions="feedTags"
                @select="selectCommunityScope(communityScope, $event)"
              />
              <button v-if="!needsFeedLogin && !tagError" type="button" class="refresh-feed"
                :disabled="communityFeedQuery.isFetching.value || communityFeedQuery.isPaused.value"
                :title="uiText('刷新动态')" :aria-label="uiText('刷新动态')" @click="refreshMoments">
                <ReloadOutlined :spin="communityFeedQuery.isRefetching.value" aria-hidden="true" />
              </button>
              <RouterLink class="people-link" :to="{ name: 'user-directory' }" :aria-label="uiText('认识圈友')" :title="uiText('认识圈友')">
                <TeamOutlined aria-hidden="true" /><span class="people-label">{{ uiText('认识圈友') }}</span>
              </RouterLink>
            </div>
          </header>
          <div v-if="communityTag && !tagError" class="community-filter">
            <button type="button" class="filter-chip" :aria-label="uiText('移除动态标签 {tag}', { tag: communityTag })"
              @click="toggleCommunityTag(communityTag)">#{{ communityTag }} ×</button>
          </div>
          <div v-if="needsFeedLogin" class="space-empty-card">
            <RouterLink class="empty-topics" :to="{ name: 'auth', query: { redirect: route.fullPath } }">{{ uiText('登录后查看关注动态') }}</RouterLink>
          </div>
          <div v-else-if="tagError" class="space-data-error" role="alert">
            <span>{{ uiText(tagError) }}</span>
            <UiButton tone="ghost" @click="selectCommunityScope(communityScope)">{{ uiText('清除标签') }}</UiButton>
          </div>
          <div v-else-if="communityFeedQuery.isPaused.value && !communityFeedQuery.data.value" class="space-empty-card" role="status">
            {{ uiText('当前离线，联网后继续加载动态。') }}
          </div>
          <div v-else-if="communityFeedQuery.isError.value && !communityFeedQuery.data.value" class="space-data-error" role="alert">
            <span>{{ uiText('动态暂时无法加载') }}</span>
            <UiButton tone="ghost" @click="refreshMoments">{{ uiText('重新加载') }}</UiButton>
          </div>
          <div v-else-if="!communityFeedQuery.data.value" class="space-empty-card" role="status">
            {{ uiText('正在加载动态…') }}
          </div>
          <template v-else>
            <div v-if="communityFeedQuery.isRefetchError.value" class="space-data-error" role="alert">
              {{ uiText('刷新失败，仍显示之前的动态。') }}
              <UiButton tone="ghost" :aria-label="uiText('重试')" @click="refreshMoments">{{ uiText('重试') }}</UiButton>
            </div>
            <div v-if="visibleCommunityFeed.length" ref="feedList" class="space-journal-timeline">
              <SpaceJournalCard
                v-for="item in visibleCommunityFeed"
                :key="item.id"
                :data-moment-id="item.id"
                :entry="item"
                social
                :show-author="true"
                :editable="Boolean(currentUser && item.user_id === currentUser.id)"
                :show-follow="Boolean(currentUser && item.author && item.user_id !== currentUser.id && followingIds)"
                :is-following="followingIds?.has(item.user_id) ?? false"
                :follow-busy="Boolean(followBusyUsername)"
                :reaction-busy="reactionBusy"
                @like="handleLikeJournal"
                @react="handleReactJournal"
                @toggle-pin="handleTogglePin"
                @toggle-visibility="handleToggleVisibility"
                @toggle-checklist="handleToggleChecklist"
                @toggle-follow="handleToggleFollowAuthor"
                @remove="handleRemoveJournal"
                @select-tag="toggleCommunityTag"
              />
            </div>
            <div v-else-if="!communityFeedQuery.hasNextPage.value" class="space-empty-card">
              <div v-if="communityScope === 'all' && !communityTag" class="empty-landscape space-hero--aurora" aria-hidden="true"></div>
              <strong>{{ communityTag ? uiText('没有匹配的动态') : communityScope === 'following' ? uiText('关注的圈友还没有可见动态') : uiText('还没有圈友动态') }}</strong>
              <button v-if="communityScope === 'following' && communityTag" type="button" class="link-btn"
                @click="selectCommunityScope('all', communityTag)">
                {{ uiText('在全部动态中查看这个标签') }}
              </button>
              <button v-else-if="communityScope === 'following' || communityTag" type="button" class="link-btn" @click="selectCommunityScope('all')">
                {{ uiText('查看全部动态') }}
              </button>
              <template v-else>
                <p>{{ uiText('可以先去话题里看看大家在聊什么。') }}</p>
                <RouterLink class="empty-topics" :to="{ name: 'forum-home', hash: '#hot' }">{{ uiText('浏览热门话题') }} →</RouterLink>
              </template>
            </div>
            <footer v-if="communityFeedQuery.hasNextPage.value || communityFeedQuery.isFetchNextPageError.value" class="feed-more">
              <span v-if="communityFeedQuery.isPaused.value" role="status">{{ uiText('当前离线，联网后继续加载动态。') }}</span>
              <span v-else-if="communityFeedQuery.isFetchNextPageError.value" role="alert">{{ uiText('更早的动态加载失败') }}</span>
              <button type="button" :disabled="communityFeedQuery.isFetching.value || communityFeedQuery.isPaused.value" @click="loadEarlierMoments">
                {{ communityFeedQuery.isFetchingNextPage.value ? uiText('正在加载动态…') : communityFeedQuery.isFetchNextPageError.value ? uiText('重试') : uiText('查看更早的动态') }}
              </button>
            </footer>
            <p v-else-if="communityFeedQuery.data.value.pages.length > 1" class="feed-end" role="status">{{ uiText("已经看到最早的动态") }}</p>
          </template>
        </section>

        <section v-else-if="isMine" ref="stream" class="space-feed-section" :aria-label="uiText('我的动态')">
          <header class="community-head">
            <div class="space-nav-tabs">
              <button type="button" :aria-pressed="!albumOpen" @click="selectAlbum(false)">{{ uiText('我的动态') }}</button>
              <button type="button" :aria-pressed="albumOpen" @click="selectAlbum(true)">{{ uiText('相册') }} · {{ albumPhotos.length }}</button>
            </div>
            <RouterLink class="people-link" :to="{ name: 'personal-space', query: { view: 'tools' } }">
              <SettingOutlined aria-hidden="true" />{{ uiText('个人工具') }}
            </RouterLink>
          </header>
          <div v-if="workspaceQuery.isError.value" class="space-data-error" role="alert">
            {{ uiText('动态暂时无法加载') }}
            <UiButton tone="ghost" :disabled="workspaceQuery.isFetching.value" @click="reloadStream">{{ uiText('重新加载') }}</UiButton>
          </div>
          <div v-else-if="workspaceQuery.isPending.value || (loadingSource && !albumOpen)" class="space-empty-card" role="status">
            {{ workspaceQuery.isPaused.value ? uiText('当前离线，联网后继续加载动态。') : uiText('正在加载动态…') }}
          </div>
          <template v-else-if="albumOpen">
            <MomentPhotos v-if="albumPhotos.length" :album="albumPhotos" @source="openSource" />
            <div v-else class="space-empty-card">{{ uiText('分享过的照片会出现在这里。') }}</div>
          </template>
          <div v-else-if="myShares.length" class="space-journal-timeline">
            <SpaceJournalCard
              v-for="item in myShares"
              :data-album-entry="item.id"
              tabindex="-1"
              social
              :key="item.id"
              :entry="item"
              :editable="true"
              :reaction-busy="reactionBusy"
              @like="handleLikeJournal"
              @react="handleReactJournal"
              @toggle-pin="handleTogglePin"
              @toggle-visibility="handleToggleVisibility"
              @toggle-checklist="handleToggleChecklist"
              @remove="handleRemoveJournal"
              @select-tag="(tag) => selectCommunityScope('all', tag)"
            />
          </div>
          <div v-else class="space-empty-card">{{ uiText('还没有分享过动态') }}</div>
        </section>
      </div>

      <aside v-if="isFeed" class="moments-rail">
        <RouterLink class="space-link" :to="{ name: 'personal-space', query: { view: 'mine' } }">
          <div class="space-link__cover space-hero--aurora" aria-hidden="true"></div>
          <span class="space-link__identity">
            <UiAvatar v-if="currentUser" :name="currentUser.display_name || currentUser.username" :src="currentUser.avatar_url" size="lg" />
            <strong>{{ currentUser?.display_name || currentUser?.username || uiText('我的空间') }}</strong>
            <span>{{ uiText('我的动态与相册') }} →</span>
          </span>
        </RouterLink>
        <section v-if="feedTags.length" class="moment-tags">
          <h2>{{ uiText("大家在聊") }}</h2>
          <button
            v-for="tag in feedTags"
            :key="tag"
            type="button"
            :aria-pressed="communityTag === tag"
            @click="toggleCommunityTag(tag)"
          ># {{ tag }}</button>
        </section>
        <nav class="more-links" :aria-label="uiText('探索圈子')">
          <RouterLink :to="{ name: 'board-directory' }"><GlobalOutlined aria-hidden="true" />{{ uiText('话题目录') }}</RouterLink>
          <RouterLink :to="{ name: 'new-topic' }"><EditOutlined aria-hidden="true" />{{ uiText('写长文') }}</RouterLink>
        </nav>
      </aside>
    </div>

    <template v-if="isTools && !awaitingAccount">
        <div v-if="workspaceQuery.isError.value || localDataError" class="space-data-error" role="alert">
          <strong>{{ isLoggedIn && workspaceQuery.isError.value ? uiText('云端个人空间加载失败，请检查网络或重新登录后再试。') : uiText('记录暂时无法读取') }}</strong>
          <p>{{ uiText(localDataError || (workspaceQuery.error.value instanceof Error ? workspaceQuery.error.value.message : '请重试，不要清空浏览器数据')) }}</p>
          <UiButton tone="subtle" @click="refreshPendingLocalSummary(); workspaceQuery.refetch()">{{ uiText('重新读取') }}</UiButton>
        </div>

        <div v-if="localSyncError" class="space-data-error" role="alert">
          <p>{{ uiText(localSyncError) }}</p>
          <UiButton tone="subtle" @click="activeTab = 'journals'; workspaceQuery.refetch()">{{ uiText('查看云端记录') }}</UiButton>
        </div>
        <!-- 登录后本地草稿一键同步提示 -->
        <div
          v-if="isLoggedIn && !localSyncBannerDismissed && pendingLocalSummary.totalCount > 0"
          class="space-sync-banner"
          role="status"
        >
          <span>{{ localSyncPrompt }}</span>
          <div class="space-sync-banner__actions">
            <UiButton
              type="button"
              tone="primary"
              size="sm"
              :loading="syncLocalMutation.isPending.value"
              :disabled="syncNeedsReview"
              @click="handleSyncLocalToCloud"
            >
              {{ uiText('同步到云端') }}
            </UiButton>
            <UiButton
              type="button"
              tone="ghost"
              size="sm"
              @click="localSyncBannerDismissed = true"
            >
              {{ uiText('暂不同步') }}
            </UiButton>
          </div>
        </div>

        <div class="space-workspace-grid">
          <div class="space-main-column">
            <!-- 记录类型和时间线使用同一个选中值，两个草稿分别留在页面实例中。 -->
            <section ref="composerRef" class="space-composer">
              <nav class="space-nav-bar" :aria-label="uiText('个人空间模块切换')">
                <div class="space-nav-tabs">
                  <button type="button" :aria-pressed="activeTab === 'journals'" @click="activeTab = 'journals'">
                    <EditOutlined aria-hidden="true" /> {{ uiText('我的手账') }}
                  </button>
                  <button type="button" :aria-pressed="activeTab === 'ledger'" @click="activeTab = 'ledger'">
                    <WalletOutlined aria-hidden="true" /> {{ uiText('随手记账') }}
                  </button>
                </div>
                <button
                  type="button"
                  class="space-mobile-cal-toggle"
                  :aria-expanded="mobileCalendarExpanded"
                  aria-controls="space-sidebar"
                  :aria-label="uiText('心情日历')"
                  @click="mobileCalendarExpanded = !mobileCalendarExpanded"
                >
                  <CalendarOutlined aria-hidden="true" />
                </button>
              </nav>

              <fieldset v-if="activeTab === 'journals'" class="space-composer__journal composer-fieldset" :disabled="journalSaving">
                <div v-if="editingEntry" class="composer-edit-notice" role="status">
                  <strong>{{ uiText('正在编辑 {date} 的手账', { date: editingEntry.entry_date }) }}</strong>
                  <button type="button" class="link-btn" @click="cancelJournalEdit">{{ uiText('取消编辑') }}</button>
                </div>
                <div class="composer-inputs" :class="`composer-inputs--${journalDraft.card_theme}`">
                  <textarea v-model="journalDraft.content" rows="3" class="composer-body-input" maxlength="4000"
                    :aria-label="uiText('手账正文')" :placeholder="uiText('写下想记录的事…')"></textarea>
                  <div v-if="journalDraft.media_urls.length" class="composer-media-preview">
                    <div v-for="(url, idx) in journalDraft.media_urls" :key="`${url}-${idx}`" class="composer-media-thumb">
                      <SpacePhoto :src="url" :alt="uiText('手账配图')" />
                      <button type="button" :aria-label="uiText('移除配图')" @click="journalDraft.media_urls.splice(idx, 1)">×</button>
                    </div>
                  </div>
                </div>
                <div v-show="journalDraft.showTools" id="journal-more-options" class="composer-more-options">
                  <label>{{ uiText('标题（选填）') }}<input v-model="journalDraft.title" type="text" class="composer-title-input" maxlength="120" /></label>
                  <div class="composer-picker-row">
                    <span class="picker-label">{{ uiText('心情（选填）') }}</span>
                    <div class="mood-scroll-strip" :aria-label="uiText('选择心情贴纸')">
                      <button type="button" class="tool-btn" :aria-pressed="journalDraft.mood === ''" @click="journalDraft.mood = ''">{{ uiText('不记录') }}</button>
                      <button v-for="m in JOURNAL_MOODS" :key="m.key" type="button" class="mood-pill"
                        :class="{ active: journalDraft.mood === m.key }" :aria-pressed="journalDraft.mood === m.key"
                        :style="{ '--mood-color': m.color, '--mood-bg': m.softBg }" @click="journalDraft.mood = m.key">
                        <em>{{ m.emoji }}</em><span>{{ uiText(m.label) }}</span>
                      </button>
                    </div>
                  </div>
                  <div class="weather-strip" :aria-label="uiText('选择天气')">
                    <button type="button" class="weather-chip" :aria-pressed="journalDraft.weather === ''" @click="journalDraft.weather = ''">{{ uiText('不记录天气') }}</button>
                    <button v-for="w in JOURNAL_WEATHERS" :key="w.key" type="button" class="weather-chip"
                      :class="{ active: journalDraft.weather === w.key }" :aria-pressed="journalDraft.weather === w.key" @click="journalDraft.weather = w.key">{{ w.emoji }} {{ uiText(w.label) }}</button>
                  </div>
                  <div class="theme-strip" :aria-label="uiText('选择信纸底纹')">
                    <button v-for="t in JOURNAL_CARD_THEMES" :key="t.key" type="button" class="theme-dot"
                      :class="{ active: journalDraft.card_theme === t.key }" :aria-pressed="journalDraft.card_theme === t.key"
                      :style="{ backgroundColor: t.swatch }" :title="uiText('信纸：{theme}', { theme: uiText(t.label) })" @click="journalDraft.card_theme = t.key"><span>{{ uiText(t.label) }}</span></button>
                  </div>
                  <div class="composer-tags-bar">
                    <span v-for="tag in journalDraft.tags" :key="tag" class="draft-tag">#{{ tag }}
                      <button type="button" :aria-label="uiText('移除标签 {tag}', { tag })" @click="removeDraftTag(tag)">×</button>
                    </span>
                    <input v-model="journalDraft.tagInput" type="text" :aria-label="uiText('添加标签')" maxlength="24" :placeholder="uiText('标签，回车添加')" @keydown.enter.prevent="addTagFromInput" @blur="addTagFromInput" />
                    <input v-model="journalDraft.location" type="text" :aria-label="uiText('地点或场景')" maxlength="40" class="composer-location-input" :placeholder="uiText('地点或场景（选填）')" />
                    <input v-model="journalDraft.entry_date" type="date" class="composer-date-input" :aria-label="uiText('手账日期')" />
                  </div>
                  <div class="composer-checklist-box">
                    <strong class="picker-label">{{ uiText('打卡清单') }}</strong>
                    <div v-for="item in journalDraft.checklist" :key="item.id" class="composer-check-item">
                      <input v-model="item.done" type="checkbox" :aria-label="item.text" /><span>{{ item.text }}</span>
                      <button type="button" :aria-label="uiText('移除清单 {item}', { item: item.text })" @click="removeDraftChecklistItem(item.id)">×</button>
                    </div>
                    <div class="composer-check-add">
                      <input v-model="journalDraft.newCheckItem" type="text" maxlength="120" :placeholder="uiText('添加打卡事项，回车添加')" @keydown.enter.prevent="addDraftChecklistItem" />
                      <button type="button" @click="addDraftChecklistItem">{{ uiText('添加') }}</button>
                    </div>
                  </div>
                  <div class="composer-tools">
                    <label class="pin-check"><input v-model="journalDraft.is_pinned" type="checkbox" /><span>{{ uiText('置顶手账') }}</span></label>
                    <label class="capsule-date-picker"><span>{{ uiText('拆封日（选填）') }}</span><input v-model="journalDraft.unlock_at" type="date" :min="todayDateString()" :aria-label="uiText('时间胶囊拆封日期')" /></label>
                  </div>
                </div>
                <p v-if="journalError" class="space-form-error" role="alert">{{ uiText('{error}；当前草稿未清空。', { error: uiText(journalError) }) }}</p>
                <div class="space-composer__footer">
                  <div class="composer-tools">
                    <input ref="imageInputRef" tabindex="-1" type="file" accept="image/png,image/jpeg,image/gif,image/webp" class="sr-only-file" @change="handleImagePick" />
                    <button type="button" class="tool-btn" :disabled="uploadingImage" @click="imageInputRef?.click()"><PictureOutlined aria-hidden="true" /> {{ uploadingImage ? uiText('上传中…') : uiText('添加图片') }}</button>
                    <button type="button" class="tool-btn" :aria-expanded="journalDraft.showTools" aria-controls="journal-more-options" @click="journalDraft.showTools = !journalDraft.showTools"><EllipsisOutlined aria-hidden="true" /> {{ journalDraft.showTools ? uiText('收起选项') : uiText('更多选项') }}</button>
                  </div>
                  <div class="composer-submit-group">
                    <label class="visibility-field">
                      <LockOutlined v-if="journalDraft.visibility === 'private'" aria-hidden="true" />
                      <TeamOutlined v-else-if="journalDraft.visibility === 'friends'" aria-hidden="true" />
                      <GlobalOutlined v-else aria-hidden="true" />
                      <select v-model="journalDraft.visibility" class="visibility-select" :aria-label="uiText('手账可见性')">
                        <option value="private">{{ uiText('仅自己可见') }}</option>
                        <option value="friends">{{ uiText('仅互关好友可见') }}</option>
                        <option value="public">{{ uiText('公开到圈友动态') }}</option>
                      </select>
                    </label>
                    <UiButton type="button" tone="primary" :disabled="journalSaving || uploadingImage" @click="submitJournal">{{ journalAction }}</UiButton>
                  </div>
                </div>
                <span class="private-hint">{{ isLoggedIn ? uiText('保存到当前账号的云端空间') : journalDraft.visibility !== 'private' ? uiText('本机保存不会分享，登录并同步后才按所选范围展示') : uiText('保存到本机浏览器；登录后可选择同步云端') }}</span>
              </fieldset>

              <!-- 模式 B：随手记一笔账 -->
              <fieldset v-else class="space-composer__ledger composer-fieldset" :disabled="ledgerSaving">
                <div class="ledger-top-row">
                  <div class="ledger-kind-switch">
                    <button
                      type="button"
                      :class="{ active: ledgerDraft.kind === 'expense' }"
                      @click="ledgerDraft.kind = 'expense'"
                    >
                      {{ uiText('支出') }}
                    </button>
                    <button
                      type="button"
                      :class="{ active: ledgerDraft.kind === 'income' }"
                      @click="ledgerDraft.kind = 'income'"
                    >
                      {{ uiText('收入') }}
                    </button>
                  </div>

                  <div class="ledger-amount-box">
                    <span class="currency">¥</span>
                    <input
                      v-model="ledgerDraft.amountYuan"
                      type="number"
                      step="0.01"
                      min="0.01"
                      inputmode="decimal"
                      :aria-label="uiText('记账金额（元）')"
                      placeholder="0.00"
                    />
                  </div>

                  <input
                    v-model="ledgerDraft.entry_date"
                    type="date"
                    class="composer-date-input"
                    :aria-label="uiText('记账日期')"
                  />
                </div>

                <div class="ledger-category-grid" role="radiogroup" :aria-label="uiText('收支分类')">
                  <button
                    v-for="cat in LEDGER_CATEGORIES"
                    :key="cat.key"
                    type="button"
                    class="ledger-cat-btn"
                    :class="{ active: ledgerDraft.category === cat.key }"
                    :aria-pressed="ledgerDraft.category === cat.key"
                    :style="{ '--cat-color': cat.color, '--cat-bg': cat.softBg }"
                    @click="selectLedgerCategory(cat.key)"
                  >
                    <em>{{ cat.emoji }}</em>
                    <span>{{ uiText(cat.label) }}</span>
                  </button>
                </div>

                <div class="ledger-note-row">
                  <input
                    v-model="ledgerDraft.note"
                    type="text"
                    maxlength="140"
                    :placeholder="uiText('一句话备注（例如：买独立游戏 / 桂花拿铁 / 稿费入账）')"
                    @keydown.enter.prevent="submitLedgerEntry"
                  />
                  <select v-model="ledgerDraft.payment_method" :aria-label="uiText('支付方式')">
                    <option v-for="pm in LEDGER_PAYMENT_METHODS" :key="pm.key" :value="pm.key">
                      {{ uiText(pm.label) }}
                    </option>
                  </select>
                </div>

                <div class="space-composer__footer">
                  <label class="sync-journal-toggle">
                    <input v-model="ledgerDraft.syncToJournal" type="checkbox" />
                    <span>{{ uiText('✨ 同时生成一张带账单胶囊的手账日签') }}</span>
                  </label>

                  <div class="composer-submit-group">
                    <select
                      v-if="ledgerDraft.syncToJournal"
                      v-model="ledgerDraft.journalVisibility"
                      :aria-label="uiText('手账可见性')"
                      class="visibility-select"
                    >
                      <option value="private">{{ uiText('🔒 手账仅自己可见') }}</option>
                      <option value="public">{{ uiText('🌐 手账公开到空间') }}</option>
                    </select>
                    <span v-else class="private-hint">{{ uiText('🔒 账本明细默认严格仅自己可见') }}</span>
                    <UiButton
                      type="button"
                      tone="primary"
                      :disabled="ledgerSaving || Boolean(pendingLedgerJournal)"
                      @click="submitLedgerEntry"
                    >
                      {{ ledgerSaving ? uiText('保存中…') : uiText('记入账本') }}
                    </UiButton>
                  </div>
                </div>
              </fieldset>
              <div v-if="ledgerCardError" class="space-form-error" role="alert">
                <p>{{ uiText(ledgerCardError) }}</p>
                <UiButton tone="subtle" :disabled="ledgerSaving" @click="retryLedgerJournal">{{ uiText('只重试手账卡片') }}</UiButton>
                <UiButton tone="ghost" :disabled="ledgerSaving" @click="pendingLedgerJournal = null; ledgerCardError = ''">{{ uiText('仅保留账目') }}</UiButton>
              </div>
            </section>

            <!-- 我的时间线和筛选只读取本人手账。 -->
            <section v-if="activeTab === 'journals'" class="space-feed-section" :aria-label="uiText('我的手账时间线')">
              <!-- 筛选状态条 -->
              <div class="space-filter-bar">
                <select v-model="filterVisibility" class="visibility-filter" :aria-label="uiText('按可见范围筛选手账')">
                  <option value="all">{{ uiText('全部 ({count})', { count: myJournals.length }) }}</option>
                  <option value="private">{{ uiText('仅自己') }} ({{ visibilityCounts.private }})</option>
                  <option value="friends">{{ uiText('互关好友') }} ({{ visibilityCounts.friends }})</option>
                  <option value="public">{{ uiText('公开') }} ({{ visibilityCounts.public }})</option>
                </select>
                <label class="space-filter-search">
                  <SearchOutlined aria-hidden="true" />
                  <input
                    v-model="filterKeyword"
                    type="search"
                    :placeholder="uiText('搜索手账、地点或标签')"
                    :aria-label="uiText('搜索我的手账')"
                  />
                </label>
                <div v-if="hasActiveJournalFilters" class="space-active-filters">
                  <button v-if="filterDate" type="button" class="filter-chip" @click="filterDate = ''">{{ filterDate }} ×</button>
                  <button v-if="filterMood" type="button" class="filter-chip" @click="filterMood = ''">
                    {{ getMoodMeta(filterMood).emoji }} {{ uiText(getMoodMeta(filterMood).label) }} ×
                  </button>
                  <button v-if="filterTag" type="button" class="filter-chip" @click="filterTag = ''">#{{ filterTag }} ×</button>
                  <button type="button" class="link-btn" @click="clearJournalFilters">{{ uiText('重置筛选') }}</button>
                </div>
              </div>
              <div v-if="workspaceQuery.isLoading.value" class="space-empty-card" role="status">{{ uiText('正在加载手账时间线…') }}</div>
              <div v-else-if="filteredJournals.length" class="space-journal-timeline">
                <SpaceJournalCard
                  v-for="item in filteredJournals"
                  :key="item.id"
                  :entry="item"
                  :editable="true"
                  :reaction-busy="reactionBusy"
                  @like="handleLikeJournal"
                  @react="handleReactJournal"
                  @toggle-pin="handleTogglePin"
                  @toggle-visibility="handleToggleVisibility"
                  @toggle-checklist="handleToggleChecklist"
                  @remove="handleRemoveJournal"
                  @edit="editJournal"
                  @select-tag="(t) => (filterTag = filterTag === t ? '' : t)"
                />
              </div>

              <div v-else-if="!workspaceQuery.isError.value && !localDataError" class="space-empty-card">
                <strong>{{ hasActiveJournalFilters ? uiText('没有匹配的手账记录') : uiText('还没有手账记录') }}</strong>
                <p>
                  {{
                    hasActiveJournalFilters
                      ? uiText('尝试清除日期或标签筛选，查看更多历史手账。')
                      : uiText('直接写下第一条记录，默认仅自己可见。')
                  }}
                </p>
                <UiButton
                  v-if="hasActiveJournalFilters"
                  type="button"
                  tone="subtle"
                  @click="clearJournalFilters"
                >
                  {{ uiText('清除筛选条件') }}
                </UiButton>
              </div>
            </section>

            <!-- 随手记账与月度报表 -->
            <SpaceLedgerPanel
              v-else-if="workspace"
              :selected-month="selectedMonth"
              :ledger-summary="ledgerSummary"
              :ledgers="myLedgers"
              :budget-usage-percent="budgetUsagePercent"
              :remaining-budget-cents="remainingBudgetCents"
              @share-monthly-bill="shareMonthlyBillToJournal"
              @delete-ledger="handleDeleteLedger"
              @compose-ledger="scrollToComposer('ledger')"
            />

          </div>

          <!-- 侧栏仅个人空间可见，窄屏移到编辑区下方。 -->
          <aside
            id="space-sidebar"
            class="space-sidebar"
            :class="{ 'is-mobile-open': mobileCalendarExpanded }"
            :aria-label="uiText('心情日历与账本速览')"
          >
            <SpaceMoodCalendarCard
              :selected-month="selectedMonth"
              :journals="myJournals"
              :ledgers="myLedgers"
              :filter-date="filterDate"
              :filter-mood="filterMood"
              @shift-month="shiftMonth"
              @select-date="
                (dateStr) => {
                  daySliceDate = dateStr;
                }
              "
              @select-mood="
                (moodKey) => {
                  filterMood = filterMood === moodKey ? '' : moodKey;
                  activeTab = 'journals';
                }
              "
            />

            <div class="space-hero__stats">
              <span><b>{{ recordedDaysCount }}</b> {{ recordedDaysCount === 1 ? builtinSiteText('space.day_recorded_one', '记录天数', currentLocale) : uiText('记录天数') }}</span>
              <span><b>{{ myJournals.length }}</b> {{ myJournals.length === 1 ? builtinSiteText('space.journal_entry_one', '篇手账', currentLocale) : uiText('篇手账') }}</span>
            </div>

            <!-- 侧栏月度记账速览卡 -->
            <section v-if="ledgerSummary && activeTab === 'journals'" class="space-side-card space-mini-ledger">
              <header class="side-card-head">
                <strong>{{ uiText('本月账本') }}</strong>
                <button type="button" class="link-btn" @click="scrollToComposer('ledger')">
                  {{ uiText('详情 →') }}
                </button>
              </header>

              <div class="mini-ledger-numbers">
                <div>
                  <span>{{ uiText('本月已支出') }}</span>
                  <strong>{{ formatCentsToYuan(ledgerSummary.total_expense_cents) }}</strong>
                </div>
                <div>
                  <span>{{ uiText('预算剩余') }}</span>
                  <b :class="{ 'is-over': ledgerSummary.monthly_budget_cents > 0 && remainingBudgetCents < 0 }">
                    {{ ledgerSummary.monthly_budget_cents > 0 ? formatCentsToYuan(remainingBudgetCents) : uiText('未设置') }}
                  </b>
                </div>
              </div>

              <!-- 未设置预算时不展示剩余额度或使用进度。 -->
              <div v-if="ledgerSummary.monthly_budget_cents > 0" class="budget-progress-bar">
                <i
                  :style="{ width: `${budgetUsagePercent}%` }"
                  :class="{ 'is-warn': budgetUsagePercent >= 85 }"
                ></i>
              </div>

              <div v-if="ledgerSummary.category_breakdown.length" class="mini-top-cats">
                <span
                  v-for="cat in ledgerSummary.category_breakdown.slice(0, 3)"
                  :key="cat.category"
                  class="mini-cat-pill"
                >
                  {{ getLedgerCategoryMeta(cat.category).emoji }}
                  {{ uiText(getLedgerCategoryMeta(cat.category).label) }}
                  <b>{{ cat.ratio_percent }}%</b>
                </span>
              </div>
            </section>

            <!-- 手账标签云 -->
            <section v-if="tagCloud.length" class="space-side-card">
              <header class="side-card-head">
                <strong>{{ uiText('我的手账标签') }}</strong>
              </header>
              <div class="side-tag-cloud">
                <button
                  v-for="[tag, count] in tagCloud"
                  :key="tag"
                  type="button"
                  :class="{ active: filterTag === tag }"
                  @click="
                    filterTag = filterTag === tag ? '' : tag;
                    activeTab = 'journals';
                  "
                >
                  #{{ tag }} <em>{{ count }}</em>
                </button>
              </div>
            </section>
          </aside>
        </div>

        <AModal :open="Boolean(monthlyPreview)" :title="uiText('预览月度小结')" :footer="null" :mask-closable="!monthlySaving" :closable="!monthlySaving" @cancel="!monthlySaving && (monthlyPreview = null)">
          <div v-if="monthlyPreview" class="monthly-preview">
            <h3>{{ uiText('{month} 月度生活账单小结', { month: monthlyPreview.month }) }}</h3>
            <p>{{ uiText('共记录 {count} 笔收支。', { count: monthlyPreview.entry_count }) }}</p>
            <div v-if="!monthlyHideAmount" class="monthly-preview__amounts">
              <span>{{ uiText('支出') }} {{ formatCentsToYuan(monthlyPreview.total_expense_cents) }}</span>
              <span>{{ uiText('收入') }} {{ formatCentsToYuan(monthlyPreview.total_income_cents) }}</span>
            </div>
            <p v-for="cat in monthlyPreview.category_breakdown.slice(0, 4)" :key="cat.category">{{ uiText(getLedgerCategoryMeta(cat.category).label) }} {{ cat.ratio_percent }}%</p>
            <label><input v-model="monthlyHideAmount" type="checkbox" :disabled="monthlySaving" /> {{ uiText('仅晒比例（隐藏金额）') }}</label>
            <label>{{ uiText('可见范围') }}<select v-model="monthlyVisibility" :aria-label="uiText('月度小结可见范围')" :disabled="monthlySaving"><option value="private">{{ uiText('仅自己可见') }}</option><option value="friends">{{ uiText('仅互关好友可见') }}</option><option value="public">{{ uiText('公开到圈友动态') }}</option></select></label>
            <p class="monthly-preview__notice">{{ monthlyVisibility === 'public' ? monthlyHideAmount ? uiText('确认后将公开笔数和分类比例，不包含精确金额。') : uiText('确认后将公开精确收支金额，请确认愿意分享。') : monthlyVisibility === 'friends' ? uiText('小结将分享给互关好友。') : uiText('小结仅自己可见。') }}</p>
            <p v-if="monthlyError" class="space-form-error" role="alert">{{ uiText(monthlyError) }}</p>
            <div class="monthly-preview__actions"><UiButton tone="ghost" :disabled="monthlySaving" @click="monthlyPreview = null">{{ uiText('取消') }}</UiButton><UiButton :disabled="monthlySaving" @click="saveMonthlyBill">{{ monthlySaving ? uiText('保存中…') : monthlyVisibility === 'public' ? uiText('确认公开发布') : monthlyVisibility === 'friends' ? uiText('确认分享给互关好友') : uiText('保存为私密手账') }}</UiButton></div>
          </div>
        </AModal>
        <!-- 一日生活切片弹窗 -->
        <SpaceDaySliceModal
          v-if="daySliceDate"
          :date="daySliceDate"
          :journals="myJournals"
          :ledgers="myLedgers"
          @close="daySliceDate = null"
          @filter-by-date="
            (d) => {
              filterDate = d;
              activeTab = 'journals';
              daySliceDate = null;
            }
          "
          @write-for-date="
            (d) => {
              journalDraft.entry_date = d;
              daySliceDate = null;
              scrollToComposer('journals');
            }
          "
        />
    </template>
  </div>
</template>

<style scoped lang="scss" src="./SpacePage.scss"></style>
