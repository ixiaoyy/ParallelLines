import { useQueryClient } from "@tanstack/vue-query";
import { onScopeDispose } from "vue";

import type { UserPublic } from "@/features/auth/model";
import { apiSessionRevision, hasAccessToken } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { lookupDraft } from "./api";

/** 绑定打开编辑器时的已登录用户和话题。云端仍用原 target_id，本地按用户隔离，绝不认领没有归属的旧键。 */
export function useWritingDraft(baseKey: string, targetType: "new_topic" | "topic", targetId: string) {
  const client = useQueryClient();
  const currentId = () => client.getQueryData<UserPublic | null>(queryKeys.currentUser)?.id;
  const ownerId = currentId();
  const revision = apiSessionRevision.value;
  const storageKey = ownerId && baseKey ? baseKey + ":user:" + ownerId : "";
  let localCopy: string | null = null;
  let mounted = true;
  onScopeDispose(() => { mounted = false; });

  /** 旧面板的读取、定时保存和回执不能进入新会话，正常短令牌续期不改变会话。 */
  function current() {
    return mounted && revision === apiSessionRevision.value && ownerId === currentId() &&
      (!baseKey || (Boolean(storageKey) && hasAccessToken()));
  }

  /** 只取当前登录者的云端草稿。按现有响应合同核对账号、目标和草稿类型，缺少归属也不能回填。 */
  async function lookup() {
    if (!storageKey || !current()) return null;
    const draft = await lookupDraft(targetType, targetId);
    if (!current()) return null;
    if (draft && (draft.user_id !== ownerId || draft.target_type !== targetType || draft.target_id !== targetId ||
        draft.draft_type !== (targetType === "new_topic" ? "topic" : "reply"))) {
      throw new Error("草稿归属与当前账号或话题不符");
    }
    return draft;
  }

  /** 只读取当前用户的副本，保留原序列化内容供发布后比对。 */
  function read() {
    if (!storageKey || !current()) return null;
    localCopy = window.localStorage.getItem(storageKey);
    return localCopy;
  }

  /** 在用户或话题发生变化时停止写入，不把输入转存到访客或其他人的键中。 */
  function write(value: object) {
    if (!storageKey || !current()) return false;
    const next = JSON.stringify(value);
    window.localStorage.setItem(storageKey, next);
    localCopy = next;
    return true;
  }

  /** 发布接口已清理云端草稿。仅移除与本页读写快照一致的本地副本，保留其他标签页后续的修改。 */
  function clearPublished() {
    if (!storageKey || !current()) return;
    client.removeQueries({ queryKey: queryKeys.draft(targetType, targetId), exact: true });
    if (localCopy !== null && window.localStorage.getItem(storageKey) === localCopy) {
      window.localStorage.removeItem(storageKey);
      localCopy = null;
    }
  }
  return { current, lookup, read, write, clearPublished };
}
