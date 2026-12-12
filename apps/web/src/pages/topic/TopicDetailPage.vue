<script lang="ts">
// 尺寸跟随本次查询返回的首帖对象回收；不记录图片地址、正文、身份或滚动位置。
const articleImageSizes = new WeakMap<object, Array<{ width: number; height: number }>>();
</script>

<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { ArrowLeftOutlined } from "@ant-design/icons-vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { message, Modal } from "ant-design-vue";
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, toRaw, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { PostItemVM } from "@/entities/post/model";
import { publicSettingString } from "@/features/admin/model";
import { usePublicSiteSettings } from "@/features/admin/queries";
import { isAdmin } from "@/features/auth/permissions";
import { useCurrentUser } from "@/features/auth/queries";
import { useBoards } from "@/features/boards/queries";
import { useTags } from "@/features/tags/queries";
import type { PostSort } from "@/features/posts/api";
import PostItem from "@/features/posts/components/PostItem.vue";
import { useCreatePost, useTopicPosts } from "@/features/posts/queries";
import { setUserRelationship } from "@/features/social/api";
import { useSyncSpaceRelationship } from "@/features/social/queries";
import TopicRepliesPanel from "@/features/topics/components/TopicRepliesPanel.vue";
import TopicDetailHero from "@/features/topics/components/TopicDetailHero.vue";
import TopicSwipeNavigator from "@/features/topics/components/TopicSwipeNavigator.vue";
import {
  useBoardTopics,
  useSetTopicSolution,
  useTopicDetail,
  useVotePoll,
} from "@/features/topics/queries";
import { useAdminTopicDelete } from "@/features/topics/useAdminTopicDelete";
import { hasAccessToken } from "@/shared/api/client";
import { contentPolicyMessage, isApiErrorCode } from "@/shared/api/errors";
import { queryKeys } from "@/shared/api/queryKeys";
import { useMediaQuery } from "@/shared/lib/useMediaQuery";
import { useOutsidePointerDown } from "@/shared/lib/useOutsidePointerDown";
import { readRouteParam } from "@/shared/router/params";
import { topicDetailRoute } from "@/shared/router/topicRoutes";
import { useSeoMeta } from "@/shared/seo/meta";
import {
  absoluteSeoUrl,
  browserSeoOrigin,
  buildForumTopicStructuredData,
  markdownToPlainText,
  SEO_PAGE_STRUCTURED_DATA_ID,
  useStructuredData,
} from "@/shared/seo/structuredData";
import UiCard from "@/shared/ui/Card.vue";
import UiEmptyState from "@/shared/ui/EmptyState.vue";

const COMIC_READER_TAG = "漫画阅读";
const TOPIC_SWIPE_TOPIC_LIMIT = 24;
const TOPIC_STRUCTURED_POST_LIMIT = 51;

interface ReplyComposerExpose {
  canSubmit: boolean;
  submitFromParent: () => void;
}

// Loads the reply composer only after a signed-in user opens the full-page reply surface.
// Key parameters: none. Return value is the ComposerDrawer component; side effect is deferred editor-shell loading.
const ComposerDrawer = defineAsyncComponent(() => import("@/features/topics/components/ComposerDrawer.vue"));

// Loads poll UI only for topics that actually contain a poll.
// Key parameters: none. Return value is the PollPanel component; side effect is deferred poll chunk loading.
const PollPanel = defineAsyncComponent(() => import("@/features/topics/components/PollPanel.vue"));

// Loads the reusable desktop forum rail only when the topic detail layout can show it.
// Key parameters: none. Return value is the ForumLeftRail component; side effect is deferred navigation chunk loading.
const ForumLeftRail = defineAsyncComponent(() => import("@/features/navigation/components/ForumLeftRail.vue"));


const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const isDesktopRailVisible = useMediaQuery("(min-width: 981px)", true);

const topicId = computed(() => readRouteParam(route.params.id));
const postSort = ref<PostSort>("chronological");
const topicQuery = useTopicDetail(topicId);
const postsQuery = useTopicPosts(topicId, postSort);
const createPost = useCreatePost(topicId);
const currentUserQuery = useCurrentUser();
const siteSettingsQuery = usePublicSiteSettings();
const boardsQuery = useBoards(isDesktopRailVisible);
const tagsQuery = useTags(30, isDesktopRailVisible);
const topic = computed(() => topicQuery.data.value);
const railBoards = computed(() => boardsQuery.data.value ?? []);
const railTags = computed(() => tagsQuery.data.value?.slice(0, 10) ?? []);
const siteTitle = computed(() =>
  publicSettingString(siteSettingsQuery.data.value, "site_title", "平行线"),
);
useSeoMeta(
  computed(() => {
    const current = topic.value;
    if (!current) {
      return topicQuery.isError.value
        ? {
            title: uiText("页面不存在 · {value0}", { value0: siteTitle.value }),
            description: uiText("请求的主题不存在、已被移除或不可公开访问。"),
            canonicalPath: route.path,
            robots: "noindex,nofollow",
            siteName: siteTitle.value,
          }
        : null;
    }
    if (!isTopicIndexableForSeo(current)) {
      return {
        title: uiText("受限内容 · {value0}", { value0: siteTitle.value }),
        description: uiText("该主题需要相应访问权限。"),
        canonicalPath: route.path,
        robots: "noindex,nofollow",
        siteName: siteTitle.value,
      };
    }
    return {
      title: `${current.title} · ${current.boardName} · ${siteTitle.value}`,
      description: current.excerpt || uiText("{value0} 中的公开主题：{value1}", { value0: current.boardName, value1: current.title }),
      canonicalPath: `/topics/${current.id}/${current.slug}`,
      ogType: "article",
      siteName: siteTitle.value,
    };
  }),
);
const posts = computed(() => postsQuery.data.value ?? []);
const replyStatus = ref("");
const replyResetToken = ref(0);
const replyComposerOpen = ref(false);
const replyDialog = ref<HTMLDialogElement | null>(null);
const replyComposerRef = ref<ReplyComposerExpose | null>(null);
const replyTargetPost = ref<PostItemVM | null>(null);
const replyInsertText = ref("");
const replyInsertToken = ref(0);
const currentUserId = computed(() => currentUserQuery.data.value?.id ?? null);
const currentUserRole = computed(() => currentUserQuery.data.value?.role ?? null);
const comicReader = computed(() => topic.value?.tags.includes(COMIC_READER_TAG) ?? false);
const canManageTopic = computed(
  () => currentUserRole.value === "admin" || currentUserRole.value === "moderator",
);
const canDeleteTopic = computed(() => isAdmin(currentUserQuery.data.value));
const canManageSolution = computed(
  () => Boolean(topic.value && currentUserId.value && currentUserId.value === topic.value.authorId) || canManageTopic.value,
);
const displayedPosts = computed(() => posts.value);
const firstPost = computed(() => displayedPosts.value.find((post) => post.floor === 1) ?? displayedPosts.value[0] ?? null);
const replyPosts = computed(() => displayedPosts.value.filter((post) => post.id !== firstPost.value?.id));
// 仅为实际可见的采纳回答生成锚点，不能根据隐藏或已删除楼层拼链接。
const acceptedFloor = computed(() => replyPosts.value.find(
  (post) => post.id === topic.value?.acceptedAnswerPostId && post.floor > 1 && !post.deleted,
)?.floor);

interface ArticleSection {
  target: HTMLElement;
  title: string;
  nested: boolean;
}

const originalPost = ref<HTMLElement | null>(null);
const articleOutline = ref<HTMLDetailsElement | null>(null);
const articleSections = shallowRef<ArticleSection[]>([]);
const currentSection = ref(-1);
let sectionJump: { target: HTMLElement; scrollY: number } | null = null;

// 在路由恢复滚动前，为首帖中未标尺寸的普通配图预留空间。仅同一版正文按图序复用，跳过图册和自定义尺寸。
function prepareArticleImages(body: HTMLElement, post: PostItemVM, signal: AbortSignal) {
  const images = body.querySelectorAll<HTMLImageElement>(
    ":scope > .markdown-body > p > img, :scope > .markdown-body > :is(ul, ol) > li > img",
  );
  if (!images.length) return;
  const key = toRaw(post);
  const sizes = articleImageSizes.get(key) ?? [];
  articleImageSizes.set(key, sizes);
  images.forEach((image, index) => {
    // 先取原图序号再排除特殊图片，失败状态所加的 class 不能导致后续配图错用尺寸。
    if (image.matches("[width], [height], [style], [class]")) return;
    if (image.complete) {
      if (image.naturalWidth) sizes[index] = { width: image.naturalWidth, height: image.naturalHeight };
      return;
    }
    const size = sizes[index];
    if (size) {
      image.width = size.width;
      image.height = size.height;
    }
    image.addEventListener("load", () => {
      sizes[index] = { width: image.naturalWidth, height: image.naturalHeight };
      // 首次阅读没有已知尺寸。只有目录目标仍聚焦、用户没有滚走时，才校正上方慢图引起的偏移。
      const jump = sectionJump;
      if (!jump || document.activeElement !== jump.target || window.scrollY !== jump.scrollY) return;
      if (image.compareDocumentPosition(jump.target) & Node.DOCUMENT_POSITION_FOLLOWING) {
        jump.target.scrollIntoView({ block: "start" });
        jump.scrollY = window.scrollY;
      }
    }, { once: true, signal });
  });
}

// 只从首帖正文的直接子节点生成目录。纯文本小节仅在阅读时补充标题语义，保留原始文字与锚点。
function readArticleSections(body: HTMLElement): ArticleSection[] {
  const sections: ArticleSection[] = [];
  for (const target of body.querySelectorAll<HTMLElement>(":scope > .markdown-body > :is(h2, h3, p)")) {
    if (target.hidden) continue;
    const text = target.textContent ?? "";
    if (target.tagName === "P") {
      // 排除多行段落的 br、行内代码和图片等，不能把普通段落或引用中的井号当成标题。
      if (target.childElementCount && !target.classList.contains("article-heading")) continue;
      const match = /^(#{2,3}) +([^\r\n]+)$/.exec(text);
      if (match && match[2].trim()) {
        const nested = match[1] === "###";
        // 仅隐藏井号和分隔空格，正文始终是可选中的文本，绝不重新解析用户输入。
        if (!target.childElementCount) {
          const prefix = document.createElement("span");
          prefix.hidden = true;
          prefix.textContent = match[1] + " ";
          target.replaceChildren(prefix, text.slice(prefix.textContent.length));
          target.classList.add("article-heading");
          target.setAttribute("role", "heading");
          target.setAttribute("aria-level", nested ? "3" : "2");
        }
        sections.push({ target, title: match[2].trim(), nested });
      }
    } else if (text.trim()) {
      sections.push({ target, title: text.trim(), nested: target.tagName === "H3" });
    }
  }
  return sections;
}

// 切换话题、进入编辑或取消编辑时正文会被替换；仅监听当前首帖的正文容器，不扫描回复。
watch([originalPost, firstPost, comicReader, topicId], ([root, post, comic, id], _, onCleanup) => {
  articleSections.value = [];
  if (!root || comic || post?.floor !== 1 || post.deleted || post.topicId !== id) return;
  const body = root.querySelector<HTMLElement>(":scope > .post-item--article > .post-body");
  if (!body) return;

  const controller = new AbortController();
  prepareArticleImages(body, post, controller.signal);
  articleSections.value = readArticleSections(body);
  const observer = new MutationObserver(() => {
    articleSections.value = readArticleSections(body);
  });
  observer.observe(body, { childList: true });
  onCleanup(() => {
    controller.abort();
    sectionJump = null;
    observer.disconnect();
    // 同一段正文可能被复用到漫画或其他话题，离开前只撤销本页的展示修饰。
    for (const { target } of articleSections.value) {
      if (!target.classList.contains("article-heading")) continue;
      target.replaceChildren(target.textContent ?? "");
      target.classList.remove("article-heading");
      target.removeAttribute("role");
      target.removeAttribute("aria-level");
    }
  });
}, { flush: "post" });

// 只在可见的首帖目录上跟踪阅读进度。按正文顺序二分定位，滚动每帧最多量一次，不逐段监听。
watch([articleOutline, articleSections], ([outline, sections], _, cleanup) => {
  currentSection.value = -1;
  const article = originalPost.value;
  if (!outline || !article || sections.length < 2) return;
  let frame = 0;
  let reading: { width: number; scrollY: number; fraction: number } | undefined;

  /** 一帧内只校正一次横竖屏换行差。用户另行滚动、切页或离开正文后不恢复旧位置。 */
  function measure() {
    frame = 0;
    if (!outline?.isConnected || !article?.isConnected) return;
    const rect = article.getBoundingClientRect();
    const bar = outline.getBoundingClientRect();
    // 短文或末尾小节可能已经滚到底，标题无法再对齐目录下沿。停在本次跳转位置时以本人选择为准。
    if (sectionJump && window.scrollY !== sectionJump.scrollY) sectionJump = null;
    if (sectionJump && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
      const target = sectionJump.target;
      const index = sections.findIndex(section => section.target === target);
      if (index >= 0 && target.getBoundingClientRect().top >= bar.bottom) {
        currentSection.value = index;
        reading = undefined;
        return;
      }
    }
    // 未进正文时保持原有的简洁入口，不把屏幕下方第一节误报成正在阅读。
    if (bar.top > parseFloat(getComputedStyle(outline).top) + 1 || rect.bottom <= bar.bottom) {
      currentSection.value = -1;
      reading = undefined;
      return;
    }
    const line = bar.bottom + parseFloat(getComputedStyle(document.documentElement).fontSize);
    const current = currentSection.value;
    if (reading && current >= 0 && rect.width !== reading.width && window.scrollY === reading.scrollY) {
      const start = sections[current].target.getBoundingClientRect().top;
      const end = sections[current + 1]?.target.getBoundingClientRect().top ?? rect.bottom;
      const shift = start + reading.fraction * (end - start) - line;
      if (Math.abs(shift) >= 1) window.scrollBy({ top: shift, behavior: "instant" });
    }

    // 目录跳转的上边距留有 1rem，舍入误差在 1px 以内仍然属于当前标题。
    let start = 0;
    let end = sections.length;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (sections[middle].target.getBoundingClientRect().top <= line + 1) start = middle + 1;
      else end = middle;
    }
    currentSection.value = start - 1;
    const bottom = article.getBoundingClientRect().bottom;
    if (!start || line >= bottom || rect.top > 0) {
      reading = undefined;
      return;
    }
    const top = sections[start - 1].target.getBoundingClientRect().top;
    const next = sections[start]?.target.getBoundingClientRect().top ?? bottom;
    reading = { width: rect.width, scrollY: window.scrollY, fraction: Math.max(0, line - top) / Math.max(1, next - top) };
  }

  /** 布局与滚动事件共用一次测量，离开当前首帖即停止。 */
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure);
  }
  // 键盘焦点离开菜单时同步收起，避免遮挡 Tab 到达的正文链接。
  function dismissOutside(event: Event) {
    if (outline?.open && event.target instanceof Node && !outline.contains(event.target)) outline.open = false;
  }
  document.addEventListener("focusin", dismissOutside);
  const resize = new ResizeObserver(schedule);
  resize.observe(article);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  schedule();
  cleanup(() => {
    resize.disconnect();
    document.removeEventListener("focusin", dismissOutside);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
  });
}, { flush: "post" });

/** 只滚动已展开的目录，不用 scrollIntoView 带走正文；长目录把正在阅读的小节放在中间。 */
function showCurrentSection() {
  const outline = articleOutline.value;
  if (!outline?.open) return;
  const nav = outline.querySelector("nav");
  const item = nav?.querySelector<HTMLElement>("[aria-current]");
  if (nav) nav.scrollTop = item ? item.offsetTop - (nav.clientHeight - item.offsetHeight) / 2 : 0;
}

// 点正文收起浮层，保留链接、选择文字和滚动等原操作的焦点。
useOutsidePointerDown(articleOutline, () => {
  if (articleOutline.value) articleOutline.value.open = false;
}, () => Boolean(articleOutline.value?.open));

// 屏幕宽度变化时可能在展开后的下一帧才定位到当前小节。
watch(currentSection, showCurrentSection, { flush: "post" });

/** 键盘收起目录后返回展开按钮，不移动正文阅读位置。 */
function closeOutline() {
  const outline = articleOutline.value;
  if (!outline?.open) return;
  outline.open = false;
  outline.querySelector("summary")?.focus({ preventScroll: true });
}

// 按实际节点跳转，标题重名或含标点也能定位。临时焦点不改变已有锚点和浏览历史。
function focusSection(target: HTMLElement) {
  if (!originalPost.value?.contains(target)) return;
  if (articleOutline.value) articleOutline.value.open = false;
  if (!target.hasAttribute("tabindex")) {
    target.tabIndex = -1;
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
  }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
  sectionJump = { target, scrollY: window.scrollY };
  // 同一屏内跳转可能没有 scroll 事件，仍需立即更新小节提示。
  currentSection.value = articleSections.value.findIndex(section => section.target === target);
}

const topicStructuredData = computed(() => {
  const current = topic.value;
  if (current && current.id !== topicId.value) {
    return null;
  }
  if (!current || !firstPost.value) {
    return topicQuery.isLoading.value || postsQuery.isLoading.value ? undefined : null;
  }
  if (!isTopicIndexableForSeo(current)) {
    return null;
  }

  const origin = browserSeoOrigin();
  const visiblePosts = displayedPosts.value
    .filter((post) => !post.deleted)
    .sort((left, right) => left.floor - right.floor)
    .slice(0, TOPIC_STRUCTURED_POST_LIMIT);
  const original = visiblePosts.find((post) => post.floor === 1) ?? null;
  if (!origin || !original) {
    return origin ? null : undefined;
  }

  const topicUrl = absoluteSeoUrl(origin, `/topics/${current.id}/${current.slug}`);
  return buildForumTopicStructuredData({
    topicAuthorIsPersona: current.authorIsPersona,
    authorIsPersona: original.authorIsPersona,
    topicUrl,
    title: current.title,
    boardName: current.boardName,
    boardUrl: absoluteSeoUrl(origin, `/b/${encodeURIComponent(current.boardSlug)}`),
    publishedAt: original.createdAt,
    modifiedAt: current.lastPostedAt,
    authorName: original.authorName,
    text: markdownToPlainText(original.rawMd),
    replyCount: current.replyCount,
    viewCount: current.viewCount,
    likeCount: current.likeCount,
    replies: visiblePosts
      .filter((post) => post.id !== original.id)
      .map((post) => ({
        authorIsPersona: post.authorIsPersona,
        authorName: post.authorName,
        publishedAt: post.createdAt,
        postNumber: post.floor,
        text: markdownToPlainText(post.rawMd),
      })),
  });
});
useStructuredData(SEO_PAGE_STRUCTURED_DATA_ID, topicStructuredData);
const hiddenRelationshipPostCount = computed(() => {
  const expectedPostCount = (topic.value?.replyCount ?? 0) + (topic.value ? 1 : 0);
  return Math.max(0, expectedPostCount - posts.value.length);
});
const canReply = computed(() => Boolean(currentUserId.value));
const shouldRenderReplyComposer = computed(() =>
  topic.value?.status === "open" && canReply.value && replyComposerOpen.value,
);
// 原生对话框限制键盘焦点，关闭时在组件卸载前归还焦点。
watch(replyDialog, (dialog) => dialog?.showModal(), { flush: "post" });
// 详情路由可复用组件。切换话题时不把上一话题的引用、回复目标和状态回填到下一页。
watch(topicId, () => {
  replyComposerOpen.value = false;
  replyTargetPost.value = null;
  replyStatus.value = "";
  clearReplyInsertRequest();
});
watch(shouldRenderReplyComposer, (open) => {
  if (!open) replyDialog.value?.close();
});

// Summarizes the floor being replied to for the full-screen composer context card.
// Key parameters: none. Return value: display-ready floor metadata; side effect: none.
const replyComposerTarget = computed(() => {
  const target = replyTargetPost.value;
  if (!target) {
    return null;
  }

  return {
    authorName: target.authorName,
    excerpt: buildQuoteExcerpt(target),
    floor: target.floor,
  };
});
const boardSwipeTopicsQuery = useBoardTopics(
  () => topic.value?.boardSlug ?? "",
  "latest",
  TOPIC_SWIPE_TOPIC_LIMIT,
);
const boardSwipeTopics = computed(() => boardSwipeTopicsQuery.data.value ?? []);
const currentSwipeTopicIndex = computed(() =>
  boardSwipeTopics.value.findIndex((candidate) => candidate.id === topic.value?.id),
);
const previousSwipeTopic = computed(() => {
  const index = currentSwipeTopicIndex.value;
  return index > 0 ? boardSwipeTopics.value[index - 1] : null;
});
const nextSwipeTopic = computed(() => {
  const index = currentSwipeTopicIndex.value;
  return index >= 0 && index < boardSwipeTopics.value.length - 1 ? boardSwipeTopics.value[index + 1] : null;
});
const solutionMutation = useSetTopicSolution(topicId);
const pollVoteMutation = useVotePoll(topicId);
const {
  deletingTopicId,
  requestDeleteTopic: requestAdminDeleteTopic,
} = useAdminTopicDelete({
  note: "前台主题详情管理员删除主题。",
  successMessage: "主题已删除，已返回所在版块。",
  onDeleted: async (deletedTopic) => {
    await router.push({ name: "board-detail", params: { slug: deletedTopic.boardSlug } });
  },
});
const deletingCurrentTopic = computed(() =>
  Boolean(topic.value && deletingTopicId.value === topic.value.id),
);
const syncSpaceRelationship = useSyncSpaceRelationship();
const blockAuthorMutation = useMutation({
  networkMode: "always",
  retry: false,
  mutationFn: (username: string) => setUserRelationship(username, "block", true),
  onSuccess: (response) => {
    // 在话题里屏蔽作者也会解除关注，返回圈子后不能继续沿用旧关系。
    void syncSpaceRelationship(response);
    queryClient.setQueryData(queryKeys.userRelationship(response.target_username), response);
    void queryClient.invalidateQueries({ queryKey: queryKeys.posts(topicId.value) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.topic(topicId.value) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.topics("feed:latest") });
    void queryClient.invalidateQueries({ queryKey: queryKeys.topics("feed:hot") });
    void queryClient.invalidateQueries({ queryKey: queryKeys.topics("feed:top") });
    void queryClient.invalidateQueries({ queryKey: queryKeys.userTopics(response.target_username) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
  },
});
watch(
  topic,
  (current) => {
    if (!current || route.name !== "topic-detail") {
      return;
    }

    const currentRouteSlug = readRouteParam(route.params.slug);
    if (currentRouteSlug === current.slug) {
      return;
    }

    void router.replace({
      ...topicDetailRoute(current),
      query: route.query,
      hash: route.hash,
    });
  },
  { immediate: true },
);

watch(
  () => [topicId.value, route.hash] as const,
  ([, hash]) => {
    if (isReplyHashTarget(hash)) {
      void scrollHashIntoViewAfterRepliesRender(hash);
    }
  },
  { immediate: true },
);


function handleReply(rawMd: string) {
  replyStatus.value = "";
  if (topic.value?.status !== "open") {
    replyStatus.value = "主题当前不可回复，草稿已保留。";
    return;
  }
  if (!currentUserId.value) {
    confirmLogin("登录后才能发布回复，草稿会继续保留在当前页面。");
    return;
  }

  if (!navigator.onLine) {
    replyStatus.value = "当前离线，内容已保留。联网后请手动发送。";
    return;
  }
  const composer = replyComposerRef.value;
  const sourceId = topicId.value;
  createPost.mutate(
    { raw_md: rawMd },
    {
      onSuccess: async () => {
        if (topicId.value !== sourceId || composer !== replyComposerRef.value) return;
        // 先让已挂载的编辑器收到清理信号，避免下次打开仍带着已发布的正文。
        replyResetToken.value += 1;
        await nextTick();
        replyStatus.value = "回复已发布。";
        replyComposerOpen.value = false;
        replyTargetPost.value = null;
      },
      onError: (error) => {
        if (topicId.value !== sourceId || composer !== replyComposerRef.value) return;
        replyStatus.value = contentPolicyMessage(
          error,
          "回复发布失败，请登录后重试；草稿已保留。",
        );
      },
    },
  );
}

function requireLogin(message: string) {
  confirmLogin(message);
}

// Shows the shared login confirmation before redirecting gated interactions.
// Key parameter: `content` explains the blocked action. Side effect: may route to auth after user confirmation.
function confirmLogin(content: string) {
  Modal.confirm({
    title: uiText("登录后继续"),
    content: uiText(content),
    okText: uiText("去登录"),
    cancelText: uiText("先看看"),
    centered: true,
    class: "auth-gate-modal",
    onOk: () => router.push({ name: "auth", query: { redirect: route.fullPath } }),
  });
}

function togglePostSolution(post: PostItemVM) {
  if (!topic.value?.id || !canManageSolution.value) {
    return;
  }

  const clearing = topic.value.acceptedAnswerPostId === post.id;
  solutionMutation.mutate(
    { post_id: clearing ? null : post.id },
    {
      onSuccess: () => {
        setToolbarStatus(clearing ? uiText("已取消采纳答案") : uiText("已采纳 #{value0} 为解决方案", { value0: post.floor }));
      },
      onError: () => setToolbarStatus(uiText("采纳失败，请确认主题权限和楼层状态")),
    },
  );
}

function votePoll(optionIds: string[]) {
  if (!topic.value?.poll) {
    return;
  }

  if (!hasAccessToken()) {
    confirmLogin("登录后才能参与投票，当前选择会留在页面上。");
    return;
  }

  pollVoteMutation.mutate(
    { option_ids: optionIds },
    {
      onSuccess: () => setToolbarStatus(uiText("投票已提交，提交后不可修改")),
      onError: (error) =>
        setToolbarStatus(
          isApiErrorCode(error, "poll_already_voted")
            ? uiText("你已经投过票，不能修改选择")
            : uiText("投票失败，可能已截止或选项无效"),
        ),
    },
  );
}

// Navigates to the previous or next topic in the current board's latest feed.
// Key parameter: `direction` selects the adjacent topic. Return value: none; side effect: routes to another topic detail.
function navigateSwipeTopic(direction: "previous" | "next") {
  const target = direction === "previous" ? previousSwipeTopic.value : nextSwipeTopic.value;
  if (!target) {
    setToolbarStatus(direction === "previous" ? uiText("已经是最新主题") : uiText("没有更多主题"));
    return;
  }

  replyComposerOpen.value = false;
  void router.push(topicDetailRoute(target));
}

// Checks whether a hash points into the always-visible reply area.
// Key parameter: `hash` is a route hash. Return value: true when the page should scroll to replies; no side effects.
function isReplyHashTarget(hash: string) {
  return hash === "#replies" || (/^#post-\d+$/.test(hash) && hash !== "#post-1");
}

// Scrolls to a hash after Vue has mounted the reply list.
// Key parameter: `hash` is the element id hash. Return value: promise with no value; side effect: scrolls the page.
async function scrollHashIntoViewAfterRepliesRender(hash: string) {
  if (!hash) {
    return;
  }

  await nextTick();
  document.querySelector(hash)?.scrollIntoView({ block: "start" });
}

function quotePost(post: PostItemVM) {
  if (!canReply.value) {
    openReplyComposer();
    return;
  }

  const excerpt = buildQuoteExcerpt(post);
  const quoteText = `> ${post.authorName} #${post.floor}\n> ${excerpt}\n\n`;
  replyTargetPost.value = post;
  insertReplyDraft(quoteText);
  openReplyComposer();
  setToolbarStatus(uiText("已引用 {value0} #{value1}", { value0: post.authorName, value1: post.floor }));
}

// Opens the reply composer without injecting quoted text.
// Key parameter: `post` is the floor that initiated the action. Side effect: reveals the full-page composer.
function replyToPost(post: PostItemVM) {
  clearReplyInsertRequest();
  replyTargetPost.value = post;
  openReplyComposer();
  if (canReply.value) {
    setToolbarStatus(uiText("正在回复 {value0} #{value1}", { value0: post.authorName, value1: post.floor }));
  }
}

function blockPostAuthor(post: PostItemVM) {
  if (post.userId === currentUserId.value) {
    setToolbarStatus(uiText("不能屏蔽自己。"));
    return;
  }
  if (!hasAccessToken()) {
    requireLogin("请先登录后再屏蔽用户。");
    return;
  }
  if (blockAuthorMutation.isPending.value) {
    return;
  }
  Modal.confirm({
    title: uiText("屏蔽 {value0}？", { value0: post.authorName }),
    content: uiText("之后将不再显示该用户的主题和楼层，也不能互发私信。"),
    okText: uiText("屏蔽用户"),
    cancelText: uiText("取消"),
    okType: "danger",
    onOk: () => {
      blockAuthorMutation.mutate(post.authorName, {
        onSuccess: () => setToolbarStatus(uiText("已屏蔽 {value0}，正在隐藏相关楼层。", { value0: post.authorName })),
        onError: () => setToolbarStatus(uiText("屏蔽失败，请稍后重试。")),
      });
    },
  });
}

// Deletes the current topic from the public detail page after the shared admin confirmation.
// Key parameters: none. Return value: none; side effect hides the topic and navigates back to its board on success.
function deleteCurrentTopic() {
  if (!topic.value || !canDeleteTopic.value) {
    return;
  }

  requestAdminDeleteTopic(topic.value);
}

function buildQuoteExcerpt(post: PostItemVM) {
  const source = post.rawMd || htmlToPlainText(post.cookedHtml);
  return source.replace(/\s+/g, " ").trim().slice(0, 180) || "（无正文）";
}

function htmlToPlainText(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content.textContent ?? "";
}

// Confirms that loaded topic data is anonymously indexable before client JSON-LD or indexable meta is emitted.
// Key parameter: the mapped topic visibility contract. Return value: public-indexability flag; side effect: none.
function isTopicIndexableForSeo(value: {
  boardVisibility?: string;
  status: string;
  topicType?: string;
  visibility?: string;
}): boolean {
  return (
    value.boardVisibility === "public" &&
    value.visibility === "public" &&
    value.topicType === "regular" &&
    value.status !== "hidden"
  );
}

// Opens the full-page reply composer on demand so entering a topic does not download the editor bundle.
// Key parameters: none. Return value is none. Side effect: flips the local composer-open state.
function openReplyComposer() {
  if (topic.value?.status !== "open") {
    return;
  }
  if (!canReply.value) {
    confirmLogin("登录后才能回复，回来后可以继续阅读这个主题。");
    return;
  }

  replyStatus.value = "";
  replyComposerOpen.value = true;
}

// Closes the full-page reply composer while leaving any saved local draft intact.
// Key parameters: none. Return value: none. Side effect: hides the composer surface.
function closeReplyComposer() {
  if (createPost.isPending.value) {
    return;
  }

  replyComposerOpen.value = false;
}

// Publishes the mounted reply composer from the full-screen sheet header.
// Key parameters: none. Return value: none. Side effect: delegates to ComposerDrawer submit validation.
function publishReplyComposer() {
  replyComposerRef.value?.submitFromParent();
}

// Queues quoted text for ComposerDrawer before or after the editor is mounted.
// Key parameter: `prefix` is Markdown to prepend. Side effect: updates insert props and focuses any mounted editor input.
function insertReplyDraft(prefix: string) {
  replyInsertText.value = prefix;
  replyInsertToken.value += 1;
}

// Clears any queued quote text before a plain reply opens the composer.
// Key parameters: none. Return value: none. Side effect: prevents stale quote props on the next mount.
function clearReplyInsertRequest() {
  replyInsertText.value = "";
}


function setToolbarStatus(content: string) {
  void message.open({ key: "topic-detail-status", type: "info", content: uiText(content), duration: 2.6 });
}

</script>

<template>
  <div class="topic-detail-page" :class="{ 'topic-detail-page--comic-reader': comicReader }">
    <UiCard v-if="topicQuery.isLoading.value" class="topic-state" role="status">
      {{ uiText("正在加载主题…") }}
    </UiCard>

    <UiEmptyState
      v-else-if="topicQuery.isError.value"
      :title="uiText('无法加载这个主题')"
      :description="uiText('这个主题暂时无法访问，可能已被删除或链接已变更。请稍后重试。')"
    >
      <RouterLink class="empty-link" to="/forum">{{ uiText("返回首页") }}</RouterLink>
    </UiEmptyState>

    <template v-else-if="topic">
      <div class="topic-layout">
        <ForumLeftRail
          v-if="isDesktopRailVisible"
          class="topic-layout__rail"
          :boards="railBoards"
          :tags="railTags"
          :boards-loading="boardsQuery.isLoading.value"
          :boards-error="boardsQuery.isError.value"
          :tags-loading="tagsQuery.isLoading.value"
          :tags-error="tagsQuery.isError.value"
        />

        <div class="topic-content">
          <TopicDetailHero
            :topic="topic"
            :created-at="firstPost?.floor === 1 ? firstPost.createdAt : undefined"
            :accepted-floor="acceptedFloor"
          />

          <main class="post-stream" :aria-label="uiText('主题正文与回复')">
            <UiCard v-if="postsQuery.isLoading.value" class="topic-state" role="status">
              {{ uiText("正在加载正文…") }}
            </UiCard>

            <UiCard v-else-if="postsQuery.isError.value" class="topic-state topic-state--error" role="alert">
              {{ uiText("楼层暂时加载失败，请稍后刷新。") }}
            </UiCard>

            <template v-else>
              <div v-if="firstPost" class="article-reading">
                <details
                  v-if="articleSections.length >= 2"
                  :key="topic.id"
                  ref="articleOutline"
                  class="article-outline"
                  @toggle="showCurrentSection"
                  @keydown.esc.prevent.stop="closeOutline"
                >
                  <summary>
                    <span>{{ uiText("文章目录") }}</span>
                    <template v-if="articleSections[currentSection]">
                      <span class="reading-section">{{ articleSections[currentSection].title }}</span>
                      <span class="reading-count">{{ currentSection + 1 }} / {{ articleSections.length }}</span>
                    </template>
                  </summary>
                  <nav :aria-label="uiText('文章目录')">
                    <button
                      v-for="(section, index) in articleSections"
                      :key="index"
                      type="button"
                      :class="{ 'is-nested': section.nested }"
                      :aria-current="currentSection === index ? 'location' : undefined"
                      @click="focusSection(section.target)"
                    >
                      {{ section.title }}
                    </button>
                  </nav>
                </details>
                <div ref="originalPost" :id="`post-${firstPost.floor}`" class="post-anchor topic-original">
                  <PostItem
                    :post="firstPost"
                    variant="article"
                    :replies-open="topic.status === 'open'"
                    :comic-reader="comicReader"
                    hide-header
                    :current-user-id="currentUserId"
                    :current-user-role="currentUserRole"
                    :can-manage-solution="canManageSolution"
                    :can-delete-topic="canDeleteTopic"
                    :topic-delete-pending="deletingCurrentTopic"
                    :solution-pending="solutionMutation.isPending.value"
                    @quote="quotePost"
                    @reply="replyToPost"
                    @require-login="requireLogin"
                    @toggle-solution="togglePostSolution"
                    @delete-topic="deleteCurrentTopic"
                    @block-author="blockPostAuthor"
                  />
                </div>
              </div>
              <UiCard v-if="hiddenRelationshipPostCount > 0" class="topic-state topic-state--muted" role="status">
                {{ uiText("已隐藏 {count} 条来自已屏蔽用户的楼层。", { count: hiddenRelationshipPostCount }) }}
              </UiCard>

              <PollPanel
                v-if="topic.poll"
                :poll="topic.poll"
                :pending="pollVoteMutation.isPending.value"
                @vote="votePoll"
              />

              <TopicRepliesPanel
                :replies="replyPosts"
                :replies-open="topic.status === 'open'"
                :current-user-id="currentUserId"
                :current-user-role="currentUserRole"
                :can-manage-solution="canManageSolution"
                :solution-pending="solutionMutation.isPending.value"
                @quote="quotePost"
                @reply="replyToPost"
                @require-login="requireLogin"
                @toggle-solution="togglePostSolution"
                @block-author="blockPostAuthor"
              />
            </template>

            <Teleport v-if="topic.status === 'open'" to="body">
              <dialog
                v-if="shouldRenderReplyComposer"
                ref="replyDialog"
                class="reply-composer-overlay"
                aria-labelledby="reply-composer-title"
                @click.self="closeReplyComposer"
                @cancel.prevent="closeReplyComposer"
              >
                <section id="reply-composer" class="reply-composer-sheet">
                  <header class="reply-composer-sheet__header">
                    <button
                      class="reply-composer-sheet__back"
                      type="button"
                      :aria-label="uiText('关闭回复编辑器')"
                      :disabled="createPost.isPending.value"
                      @click="closeReplyComposer"
                    >
                      <ArrowLeftOutlined aria-hidden="true" />
                    </button>
                    <div class="reply-composer-sheet__title">
                      <h2 id="reply-composer-title">{{ uiText("回复话题") }}</h2>
                      <span>{{ topic.title }}</span>
                    </div>
                    <button
                      class="reply-composer-sheet__publish"
                      type="button"
                      :disabled="createPost.isPending.value || !replyComposerRef?.canSubmit"
                      @click="publishReplyComposer"
                    >
                      {{ createPost.isPending.value ? uiText("发布中") : uiText("发布") }}
                    </button>
                  </header>

                  <div class="reply-composer-sheet__body">
                    <section v-if="replyComposerTarget" class="reply-composer-target" :aria-label="uiText('回复目标')">
                      <div class="reply-composer-target__meta">
                        <strong>#{{ replyComposerTarget.floor }} {{ uiText("楼层") }}</strong>
                        <span>{{ uiText("回复给 {name}", { name: replyComposerTarget.authorName }) }}</span>
                      </div>
                      <p>{{ replyComposerTarget.excerpt }}</p>
                    </section>
                    <ComposerDrawer
                      :key="topic.id"
                      ref="replyComposerRef"
                      class="reply-composer-sheet__composer"
                      mode="reply"
                      compact
                      :topic-title="topic.title"
                      :board-name="topic.boardName"
                      :submitting="createPost.isPending.value"
                      :reset-token="replyResetToken"
                      :draft-storage-key="`parallellines:reply-draft:${topic.id}`"
                      :insert-text="replyInsertText"
                      :insert-token="replyInsertToken"
                      @submit="handleReply"
                    />
                    <p v-if="replyStatus" class="reply-composer-sheet__status" role="status">{{ uiText(replyStatus) }}</p>
                  </div>
                </section>
              </dialog>
            </Teleport>
            <p v-if="replyStatus && !shouldRenderReplyComposer" class="reply-status" role="status">{{ uiText(replyStatus) }}</p>
            <TopicSwipeNavigator
              v-if="!postsQuery.isLoading.value && !postsQuery.isError.value"
              :previous-topic="previousSwipeTopic"
              :next-topic="nextSwipeTopic"
              :loading="boardSwipeTopicsQuery.isFetching.value"
              @navigate="navigateSwipeTopic"
            />

            <span id="topic-end" class="topic-end-anchor" aria-hidden="true" />
          </main>
        </div>
      </div>

    </template>

    <UiEmptyState v-else :title="uiText('没有找到这个主题')" :description="uiText('主题可能已被移动、隐藏或不存在，回到首页继续浏览。')">
      <RouterLink class="empty-link" to="/forum">{{ uiText("返回首页") }}</RouterLink>
    </UiEmptyState>
  </div>
</template>

<style scoped lang="scss" src="./TopicDetailPage.scss"></style>
