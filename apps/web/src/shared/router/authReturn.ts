/** Canonical same-origin paths only; kept equivalent to the local OP safe-return core. */
export function safeReturn(value: unknown, origin: string, fallback = "/chat/"): string {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/")) return fallback;
  let decoded = value;
  for (let index = 0; index < 4; index++) {
    if (decoded.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(decoded)) return fallback;
    const pathname = decoded.split(/[?#]/)[0];
    if (pathname.split("/").some(part => part === "." || part === "..")
      || /%2f|%5c/i.test(pathname)) return fallback;
    let next: string;
    try { next = decodeURIComponent(decoded); } catch { return fallback; }
    if (next === decoded) break;
    decoded = next;
    if (index === 3) return fallback;
  }
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}

function decodedPath(value: string, origin: string): string {
  let pathname = new URL(value, origin).pathname;
  for (let index = 0; index < 4; index++) {
    const next = decodeURIComponent(pathname);
    if (next === pathname) break;
    pathname = next;
  }
  return pathname;
}

/** Main auth must not return to an auth loop or directly to protocol/API callbacks. */
export function resolveAuthReturn(value: unknown, origin: string, fallback = "/forum"): string {
  const target = safeReturn(value, origin, fallback);
  try {
    const pathname = decodedPath(target, origin);
    // 仅放行固定的扩展确认页。登录返回后仍需重新核验回调并由本人批准。
    if (pathname === "/auth/extension-translate" && target.startsWith("/auth/extension-translate?")) {
      const query = new URL(target, origin).searchParams;
      const names = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method"];
      if (names.every(name => query.getAll(name).length === 1 && query.get(name))
        && query.get("client_id") === "parallellines-translate-ext"
        && query.get("code_challenge_method") === "S256") return target;
    }
    if (pathname === "/auth" || (pathname.startsWith("/auth/") && pathname !== "/auth/chat" && pathname !== "/auth/unified")
      || pathname === "/api" || pathname.startsWith("/api/")) return fallback;
    return target;
  } catch { return fallback; }
}

/** 仅同域的授权接续页可从主站登录恢复；页面自身再核固定client/PKCE/callback，非退出或出票页。 */
export function isUnifiedSsoContinuation(value: unknown, origin: string): boolean {
  const target = resolveAuthReturn(value, origin, "/");
  return new URL(target, origin).pathname === "/auth/unified";
}

/** 工作台、简历、聊天和独立圣诞树由网关/静态页接入，登录后整页回跳，不交给主站 SPA 路由。 */
export function needsFullAuthNavigation(value: string, origin: string): boolean {
  const pathname = decodedPath(value, origin);
  return pathname === "/desk/" || pathname === "/desk"
    || pathname === "/resume" || pathname.startsWith("/resume/")
    || pathname === "/chat" || pathname.startsWith("/chat/") || pathname === "/auth/chat"
    || pathname === "/christmas-tree" || pathname.startsWith("/christmas-tree/");
}

/** A validated OP interaction is the only login continuation that hides the forum shell. */
export function isChatSsoContinuation(value: unknown, origin: string): boolean {
  const target = resolveAuthReturn(value, origin, "/forum");
  const url = new URL(target, origin);
  const interactions = url.searchParams.getAll("interaction_id");
  return url.pathname === "/auth/chat" && interactions.length === 1
    && /^[A-Za-z0-9_-]{8,128}$/.test(interactions[0]);
}

/** Only the fixed same-origin OP finish path may receive an approval via POST. */
export function trustedChatFinish(value: unknown, origin: string): string | null {
  if (typeof value !== "string" || /[\\\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password || url.search || url.hash
      || url.pathname !== "/auth/oidc/interaction/finish") return null;
    return url.href;
  } catch { return null; }
}
