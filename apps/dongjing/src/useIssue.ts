import { computed, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { apiGet, apiPost } from "@/shared/api/client";
import { uiText as t } from "@/shared/i18n/locale";
import { message } from "ant-design-vue";
import { changeBadge, changeReaction, failure, getIssue, options, retire, visitor } from "@/features/dongjing/api";
import type { Feed, Bookmark } from "@/features/dongjing/api";
import { titles } from "./art";

/** 按身份和期号读取，所有翻页保持原题 ID；迟到的旧响应不得覆盖新的登录状态。 */
export function useIssue() {
  const route = useRoute(),
    router = useRouter();
  const feed = ref<Feed>(),
    loading = ref(false),
    busy = ref(false),
    error = ref(""),
    temporary = ref(false);
  const selected = ref(""),
    notice = ref(""),
    report = ref(false),
    claimOpen = ref(false);
  const saved = ref<Bookmark[]>([]);
  const entries = computed(() => feed.value?.items ?? []);
  const index = computed(() =>
    Math.max(
      0,
      entries.value.findIndex((x) => x.id === selected.value),
    ),
  );
  const item = computed(() => entries.value[index.value]);
  const mine = computed(() => feed.value?.reactions[item.value?.id]);
  const open = computed(() => !!mine.value?.revealed || item.value?.cut === 0);
  const issue = computed(() => feed.value?.issue ?? 0);
  const scored = computed(() => entries.value.flatMap((x) => feed.value?.reactions[x.id]?.score || []));
  const earned = computed(() =>
    Object.keys(feed.value?.badges ?? {}).filter((k) => titles[k] && feed.value?.badges[k] === issue.value),
  );
  const nextUnread = computed(() => entries.value.find((x) => !feed.value?.reactions[x.id]?.revealed));
  let seq = 0,
    alive = true;
  onUnmounted(() => {
    alive = false;
    seq++;
  });

  /** 刷新后保留本期落点；内容下架或期号不存在时不展示旧图。 */
  async function load(number?: number, id?: string) {
    const order = ++seq;
    loading.value = true;
    error.value = "";
    try {
      const local = visitor();
      temporary.value = local.temporary;
      const result = await getIssue(number, local.token);
      if (!alive || order !== seq) return;
      if (result.guest_retired) retire(local.token);
      feed.value = result;
      selected.value = result.items.find((row) => row.id === id)?.id ?? result.items[0]?.id ?? "";
      if (id && !result.items.some((row) => row.id === id)) message.info(t("该条已不在本期"));
    } catch (e) {
      if (alive && order === seq) {
        error.value = failure(e);
        feed.value = undefined;
      }
    } finally {
      if (alive && order === seq) loading.value = false;
    }
  }
  function navigate(num: number, id?: string) {
    if (busy.value || loading.value) return;
    report.value = false;
    void router.replace({ name: "dongjing", query: { issue: String(num), item: id } });
  }
  // 公开分享只包含期号和条目，不携带访客凭据或是否已揭晓。
  watch(
    () => route.fullPath,
    () => {
      report.value = false;
      const n = Number(route.query.issue);
      const id = typeof route.query.item === "string" ? route.query.item : undefined;
      const number = Number.isSafeInteger(n) && n > 0 ? n : undefined;
      if (number === issue.value && id && entries.value.some((x) => x.id === id)) {
        selected.value = id;
      } else void load(number, id);
      window.scrollTo(0, 0);
    },
    { immediate: true },
  );

  /** 一次只处理一个主动动作；回包失败可重试原动作，奖励只由服务端状态决定。 */
  async function write(run: (token: string) => Promise<unknown>) {
    if (busy.value || loading.value || !feed.value) return;
    const before = feed.value,
      original = selected.value;
    busy.value = true;
    try {
      await run(visitor().token);
      if (!alive || feed.value !== before) return;
      await load(before.issue ?? undefined, original || undefined);
      if (!alive) return;
      const after: Feed | undefined = feed.value;
      const wins = Object.keys(after?.badges ?? {}).filter((k) => !(k in before.badges) && titles[k]);
      const key = wins.at(-1);
      if (key === "pass") message.success(t("获得称号：路过的"));
      else if (key) notice.value = key;
    } catch (e) {
      if (alive) message.error(failure(e));
    } finally {
      busy.value = false;
    }
  }
  function reveal() {
    if (!item.value) return;
    return write((token) => changeReaction({ item_id: item.value.id, action: "reveal" }, token));
  }
  /** 直出图加载成功才记已读，不因慢图阻塞下一条，也不覆盖后到的评分或收藏。 */
  async function viewed(id: string) {
    const current = feed.value;
    if (!current || id !== item.value?.id || item.value.cut || current.reactions[id]?.revealed) return;
    try {
      await changeReaction({ item_id: id, action: "reveal" }, visitor().token);
      if (!alive || feed.value !== current || current.reactions[id]?.revealed) return;
      current.reactions[id] = {
        ...current.reactions[id],
        favorite: current.reactions[id]?.favorite ?? false,
        revealed: true,
      };
      const info = current.issues.find((x) => x.issue === current.issue);
      if (info) info.revealed++;
    } catch (e) {
      if (alive && feed.value === current) message.error(failure(e));
    }
  }
  function vote(score: number) {
    if (!item.value || !open.value) return;
    return write((token) => changeReaction({ item_id: item.value.id, action: "score", score }, token));
  }
  function favorite() {
    return write((token) =>
      changeReaction({ item_id: item.value.id, action: "favorite", favorite: !mine.value?.favorite }, token),
    );
  }
  function badge(key: string, reject = false) {
    if (busy.value) return;
    notice.value = "";
    return write((token) =>
      changeBadge({ badge: key, action: reject ? "reject" : feed.value?.wearing === key ? "remove" : "wear" }, token),
    );
  }
  /** 登录后由本人确认才迁入。认领不因登录或打开投稿而触发。 */
  async function claim() {
    if (!feed.value?.claim || busy.value) return;
    busy.value = true;
    try {
      const { token } = visitor();
      await apiPost("/dongjing/claim", {}, options(token));
      retire(token);
      if (!alive) return;
      claimOpen.value = false;
      await load(issue.value || undefined, selected.value || undefined);
      if (feed.value) message.success(t("本机记录已认领"));
    } catch (e) {
      if (alive) message.error(failure(e));
    } finally {
      busy.value = false;
    }
  }
  async function bookmarks() {
    saved.value = [];
    try {
      const list = await apiGet<Bookmark[]>("/dongjing/favorites", options(visitor().token));
      if (alive) saved.value = list;
    } catch (e) {
      if (alive) message.error(failure(e));
    }
  }
  function toggleReport(value: boolean) {
    report.value = value;
    window.scrollTo(0, 0);
  }
  return {
    feed,
    item,
    entries,
    index,
    issue,
    open,
    mine,
    loading,
    error,
    busy,
    notice,
    report,
    saved,
    temporary,
    claimOpen,
    scored,
    earned,
    nextUnread,
    load,
    navigate,
    viewed,
    reveal,
    vote,
    favorite,
    badge,
    claim,
    bookmarks,
    toggleReport,
  };
}
