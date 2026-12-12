import { inject, onScopeDispose, provide, ref, watch, type InjectionKey, type Ref } from "vue";

import { cancelCircleWrites } from "@/features/auth/circleSession";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { apiSessionRevision } from "@/shared/api/client";
import type { SpaceJournalItem } from "./model";

/** 新建不预选范围，编辑只复制当前动态的可编辑字段；数组独立，取消时不改缓存。 */
export function buildDraft(entry?: SpaceJournalItem) {
  const visibility: "" | "friends" | "public" =
    entry?.visibility === "friends" || entry?.visibility === "public" ? entry.visibility : "";
  return {
    title: entry?.title ?? "",
    content: entry?.content ?? "",
    location: entry?.location ?? "",
    existingTags: [...(entry?.tags ?? [])],
    tags: "",
    visibility,
    photos: [...(entry?.media_urls ?? [])],
    needsReview: false,
    sending: false,
    uploading: false,
    expanded: Boolean(entry),
    error: "",
  };
}

interface CommentInput {
  friendsAuthorId?: string;
  unavailable: boolean;
  content: string;
  error: string;
  needsReview: boolean;
  sending: boolean;
}

/** 从评论作者返回时只定位最近一次点击；不保存评论正文、作者资料或图片地址。 */
export interface CommentPosition {
  historyIndex: number;
  path: string;
  entryId: string;
  commentId: string;
  before: string | null;
  top: number;
}

/** 每个圈子页面外壳只有一份新动态，以及按动态 ID 区分的本人评论。绝不持久化或存原帖快照。 */
function emptySession() {
  return {
    version: Symbol("moment-session"),
    post: buildDraft(),
    comments: new Map<string, CommentInput>(),
    // 仅跟随当前账号可见的查询对象保留展开状态；不复制正文，缓存回收即释放。
    textLayout: new WeakMap<SpaceJournalItem, "expanded" | "folded">(),
    commentPosition: null as CommentPosition | null,
    // 作者和标签只留最近一次返回点；评论入口另存游标。
    feedPosition: null as {
      historyIndex: number; path: string; entryId: string; tag?: string; top: number; height: number;
    } | null,
  };
}

const key: InjectionKey<Ref<ReturnType<typeof emptySession>>> = Symbol("circle-drafts");

/** 提供当前标签页内存草稿。账号或会话变化时同步更换容器，旧异步操作只能触及已分离的对象。 */
export function provideMomentDrafts(userId: () => string | undefined) {
  const session = ref(emptySession());
  const needsReload = ref(false);
  provide(key, session);

  /** 切换会话时丢弃内存输入，不接续旧的上传地址或核对状态。 */
  function resetDrafts() {
    cancelCircleWrites();
    session.value = emptySession();
    needsReload.value = false;
  }
  watch([userId, apiSessionRevision], resetDrafts, { flush: "sync" });

  /** 旧登录模式仅响应换会话通知，不读取存储内容或把旧输入带入新账号。 */
  function handleSessionChange(event: StorageEvent) {
    if (event.storageArea !== window.localStorage) return;
    if (event.key !== null && event.key !== "parallellines.refresh_token" && event.key !== "refresh_token") return;
    resetDrafts();
    needsReload.value = true;
  }
  if (!UNIFIED_AUTH_ENABLED) window.addEventListener("storage", handleSessionChange);
  onScopeDispose(() => {
    window.removeEventListener("storage", handleSessionChange);
    resetDrafts();
  });
  return needsReload;
}

/** 仅用于圈子外壳中的编辑器与评论区；返回会随账号变化替换的临时容器。 */
export function useMomentDrafts() {
  const session = inject(key);
  if (!session) throw new Error("圈子草稿需要在圈子页面内使用");
  return session;
}
