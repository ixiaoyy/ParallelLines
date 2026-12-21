import { statusClientOrigin } from "@/features/auth/unified/protocol";
import { IS_FORUM_SITE } from "./links";

// 后台验收之前不切现有站点；切换构建只保留白名单跳转，不挂载旧管理页面。
export const ADMIN_SITE_ENABLED = import.meta.env.VITE_ADMIN_SITE_ENABLED === "true";
export const ADMIN_ORIGIN = ADMIN_SITE_ENABLED ? statusClientOrigin("admin") : "";

const destinations = new Map([
  ["/admin/forum", "/"],
  ["/admin/analytics", "/analytics"],
  ["/admin/users", "/users"],
  ["/admin/system", "/system"],
  ["/admin/moderation", "/moderation"],
  ["/admin/dongjing", "/dongjing"],
]);
const filters: Record<string, RegExp> = {
  period: /^(today|7d|30d)$/,
  site: /^(desk|forum|games|tools|ai-chat|chatroom)$/,
  status: /^[a-z_]{1,24}$/,
  tab: /^(reviewables|flags|audit)$/,
  page: /^\d{1,9}$/,
};

/** 只接收旧站后台路径，按所在产品恢复原默认落点；不透传令牌、回调或用户搜索词。 */
export function adminDestination(path: unknown): string | null {
  if (!ADMIN_SITE_ENABLED || typeof path !== "string" || !/^\/admin(?:[/?#]|$)/i.test(path)) return null;
  const old = new URL(path, window.location.origin);
  const key = old.pathname.toLowerCase().replace(/\/$/, "");
  const target = new URL(destinations.get(key) ?? (IS_FORUM_SITE ? "/" : "/games/submissions"), ADMIN_ORIGIN);
  for (const [field, pattern] of Object.entries(filters)) {
    const values = old.searchParams.getAll(field);
    if (values.length === 1 && pattern.test(values[0])) target.searchParams.set(field, values[0]);
  }
  if (/^#[\w-]{1,64}$/.test(old.hash)) target.hash = old.hash;
  return target.href;
}
