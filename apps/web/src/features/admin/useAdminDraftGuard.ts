import { onBeforeUnmount } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { IS_ADMIN_SITE } from "@/shared/site/links";
import { uiText } from "@/shared/i18n/locale";

/** 后台编辑页用实时草稿差异保护切页、关闭和刷新；保存、强制换号或退出组件后不持久化草稿。 */
export function useAdminDraftGuard(dirty: () => boolean): () => boolean {
  if (!IS_ADMIN_SITE) return () => true;

  const mayLeave = () => !dirty() || window.confirm(uiText("有未保存的修改，确定离开？"));
  const beforeUnload = (event: BeforeUnloadEvent) => {
    if (dirty()) event.preventDefault();
  };
  window.addEventListener("beforeunload", beforeUnload);
  onBeforeRouteLeave(mayLeave);
  onBeforeUnmount(() => window.removeEventListener("beforeunload", beforeUnload));
  return mayLeave;
}
