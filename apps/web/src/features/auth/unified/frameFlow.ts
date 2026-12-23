import { parseQuery, type LocationQuery } from "vue-router";

import { IS_SUBDOMAIN_SITE } from "@/shared/site/links";
import { getRefreshToken } from "@/shared/api/client";

import { authorizeSubdomain, exchangeSubdomain, UnifiedApiError } from "./api";
import { ADMIN_CLIENT_ID, CALLBACK_PATH, CIRCLE_CLIENT_ID, clearCircleTransaction, GAMES_CLIENT_ID,
  mainAuthOrigin, readCircleTransaction, statusClientOrigin, SUBDOMAIN_CLIENT_ID, SUBDOMAIN_STATUS_CLIENT,
  UNIFIED_AUTH_ENABLED } from "./protocol";
import { ACCESS_RESULT_TYPE, ensurePrimarySession } from "./session";

/** 复核固定子站和回调后申请单次码；返回 false 表示顶层窗口需进入登录页。 */
export async function authorizeBrowser(query: LocationQuery, silent: boolean): Promise<boolean> {
  const { client_id: clientId, redirect_uri: redirectUri, state, code_challenge: challenge, code_challenge_method: method } = query;
  // 后台、圈子和游戏站各自只允许自己的固定回调，不能跨客户端接收授权码。
  const client = clientId === CIRCLE_CLIENT_ID || clientId === GAMES_CLIENT_ID || clientId === ADMIN_CLIENT_ID ? clientId : null;
  const expectedCallback = client ? statusClientOrigin(SUBDOMAIN_STATUS_CLIENT[client]) + CALLBACK_PATH : "";
  if (!UNIFIED_AUTH_ENABLED || window.location.origin !== mainAuthOrigin() || !client
    || redirectUri !== expectedCallback || typeof state !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(state)
    || typeof challenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || method !== "S256") {
    throw new Error("invalid_unified_request");
  }
  try {
    // 中央 Cookie 由 authorize 接口实时验证，仅有旧刷新凭据时先执行原主站迁移。
    if (getRefreshToken() && !await ensurePrimarySession()) {
      throw new UnifiedApiError("unified_login_required", "请先登录主站。", 401);
    }
    const destination = new URL(await authorizeSubdomain(client, { redirect_uri: redirectUri, state, code_challenge: challenge }));
    if (destination.origin !== new URL(expectedCallback).origin || destination.pathname !== CALLBACK_PATH
      || destination.username || destination.password || destination.hash || destination.searchParams.get("state") !== state
      || !/^[A-Za-z0-9_-]{32,128}$/.test(destination.searchParams.get("code") || "")) throw new Error("invalid_redirect");
    window.location.replace(destination.href);
    return true;
  } catch (failure) {
    const anonymous = failure instanceof UnifiedApiError && failure.status === 401 && failure.code === "unified_login_required";
    if (!silent) {
      if (anonymous) return false;
      throw failure;
    }
    const callback = new URL(expectedCallback);
    callback.search = new URLSearchParams({ error: anonymous ? "login_required" : "unavailable", state }).toString();
    window.location.replace(callback.href);
    return true;
  }
}

/** 授权帧不启动主站界面；无效地址不能作为回跳目标，由父页原超时处理。 */
export async function authorizeFrame(): Promise<void> {
  await authorizeBrowser(parseQuery(location.search), true);
}

/** 隐藏回调仅向同源父窗口交付本标签本次交易的结果，不写入用户或全局缓存。 */
export async function finishSilentLogin(): Promise<void> {
  const { state, error, code } = parseQuery(location.search);
  history.replaceState(history.state, "", CALLBACK_PATH);
  if (window.parent === window || !IS_SUBDOMAIN_SITE || !UNIFIED_AUTH_ENABLED || typeof state !== "string") return;
  const message = { type: ACCESS_RESULT_TYPE, version: 1, state };
  try {
    const transaction = readCircleTransaction(state, sessionStorage);
    if (transaction.mode !== "silent") throw new Error("invalid_login_window");
    if (error) {
      clearCircleTransaction(sessionStorage);
      window.parent.postMessage({ ...message, error: error === "login_required" ? error : "unavailable" }, location.origin);
      return;
    }
    const access = await exchangeLoginCode(state, code, transaction.verifier);
    window.parent.postMessage({ ...message, access }, location.origin);
  } catch {
    window.parent.postMessage({ ...message, error: "unavailable" }, location.origin);
  }
}

/** 校验回调一次码并兑换本标签的交易；过期或被换号覆盖时不发布结果。 */
export async function exchangeLoginCode(state: string, code: unknown, verifier: string) {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(code)) throw new Error("登录回调无效，请重试。");
  const access = await exchangeSubdomain(SUBDOMAIN_CLIENT_ID, {
    redirect_uri: location.origin + CALLBACK_PATH, code, code_verifier: verifier,
  });
  // 兑换期间父页可能发起了新流程，不允许迟到结果清掉新交易。
  readCircleTransaction(state, sessionStorage);
  clearCircleTransaction(sessionStorage);
  return access;
}
