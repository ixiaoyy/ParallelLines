import { readonly, ref } from "vue";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
const API_UPLOAD_DELIVERY_PATH_PATTERN =
  /^\/(?:api\/v1\/)?uploads\/(?:[1-9][0-9]*|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(?:content|thumbnail)$/i;
export interface ApiEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiBlobResponse {
  blob: Blob;
  headers: Headers;
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
    public status = 0,
  ) {
    super(message);
  }
}

interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
}

interface RefreshAccessTokenResponse {
  access_token: string;
  token_type: string;
}

let refreshAccessTokenPromise: Promise<string | null> | null = null;
let sessionAccessRefresher: (() => Promise<string | null>) | null = null;
let transientAccessToken: string | null | undefined;
const adminClient = import.meta.env.VITE_SITE_MODE === "admin";
let adminExpiresAt = 0;
let accessDenied: (() => void) | undefined;

/** 仅管理中心注册失权复核入口；离开当前身份时撤销，不能影响其他客户端。 */
export function onAdminAccessDenied(check: () => void): () => void {
  accessDenied = check;
  return () => { if (accessDenied === check) accessDenied = undefined; };
}
let apiIdentityContext: string | null | undefined;
// 只暴露会话是否更换，不向临时 UI 状态提供令牌或身份值。同会话短令牌续期不递增。
const sessionRevision = ref(0);
export const apiSessionRevision = readonly(sessionRevision);
const activeApiRequestCount = ref(0);
const VISITOR_ID_STORAGE_KEY = "parallellines.visitor_id";

// Expose global API request activity for app-level pending feedback.
// Key parameters: none. Return value is a readonly ref with the active request
// count. Side effect: none; `apiRequest` mutates the backing counter.
export function useApiRequestActivity() {
  return readonly(activeApiRequestCount);
}

export function getApiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

// Return the origin/root that owns the configured API prefix.
// Key parameters: none. Return value is an absolute or same-origin root without `/api/v1`; side effect: none.
function apiRootUrl(): string {
  return API_BASE_URL.replace(/\/api\/v1\/?$/, "");
}

// Rewrite legacy absolute upload delivery URLs to the currently configured API base.
// Key parameter: `url` may point at an old API host/IP. Return value is the normalized
// delivery URL when the path is a known upload endpoint, otherwise undefined. Side effect: none.
function resolveLegacyApiUploadUrl(url: string): string | undefined {
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return undefined;
  }

  try {
    const parsedUrl = new URL(url);
    if (!API_UPLOAD_DELIVERY_PATH_PATTERN.test(parsedUrl.pathname)) {
      return undefined;
    }

    const pathAndSuffix = `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
    if (parsedUrl.pathname.startsWith("/api/v1/")) {
      return `${apiRootUrl()}${pathAndSuffix}`;
    }
    return getApiUrl(pathAndSuffix);
  } catch {
    return undefined;
  }
}

export function resolveApiAssetUrl(url: string): string;
export function resolveApiAssetUrl(url: null | undefined): undefined;
export function resolveApiAssetUrl(url: string | null | undefined): string | undefined;
export function resolveApiAssetUrl(url: string | null | undefined): string | undefined {
  if (!url) {
    return undefined;
  }

  const legacyUploadUrl = resolveLegacyApiUploadUrl(url);
  if (legacyUploadUrl) {
    return legacyUploadUrl;
  }

  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }

  if (url.startsWith("/uploads/")) {
    return getApiUrl(url);
  }

  if (url.startsWith("/api/v1/")) {
    return `${apiRootUrl()}${url}`;
  }

  return url;
}

// Convert an upload content URL to its cached thumbnail URL before resolving the API origin.
// Key parameter: `url` can be API-relative or absolute; return value is display-ready for upload URLs only.
// Side effects: none.
export function resolveApiThumbnailUrl(url: string | null | undefined): string | undefined {
  if (!url) {
    return undefined;
  }

  const thumbnailUrl = url.replace(/\/uploads\/([^/?#]+)\/content(\?.*)?$/, "/uploads/$1/thumbnail$2");
  if (thumbnailUrl === url) {
    return undefined;
  }
  return resolveApiAssetUrl(thumbnailUrl);
}

export function getAccessToken(): string | null {
  if (transientAccessToken !== undefined) return transientAccessToken;
  if (adminClient) return null;
  return getStoredToken("parallellines.access_token", "access_token");
}

export function getRefreshToken(): string | null {
  if (adminClient) return null;
  return getStoredToken("parallellines.refresh_token", "refresh_token");
}

export function hasAccessToken(): boolean {
  return Boolean(getAccessToken());
}

export function setAuthTokens(accessToken: string, refreshToken: string): void {
  sessionRevision.value++;
  try {
    window.localStorage.setItem("parallellines.access_token", accessToken);
    window.localStorage.setItem("parallellines.refresh_token", refreshToken);
    transientAccessToken = undefined;
  } catch {
    // Ignore storage failures; callers will still see API errors if auth cannot persist.
  }
}

function setAccessToken(accessToken: string): void {
  try {
    window.localStorage.setItem("parallellines.access_token", accessToken);
    transientAccessToken = undefined;
  } catch {
    // Ignore storage failures; the retry will surface auth errors if persistence fails.
  }
}

export function clearAuthTokens(): void {
  sessionRevision.value++;
  transientAccessToken = apiIdentityContext === undefined ? undefined : null;
  try {
    window.localStorage.removeItem("parallellines.access_token");
    window.localStorage.removeItem("parallellines.refresh_token");
    window.localStorage.removeItem("access_token");
    window.localStorage.removeItem("refresh_token");
  } catch {
    // Ignore storage failures during logout.
  }
}

/** 保存已核定的短凭据；后台用有效秒数预判续期，不从磁盘接受其他标签的登录。 */
export function setSessionAccessToken(token: string | null, expiresIn?: number): void {
  if (token === null) { clearAuthTokens(); return; }
  transientAccessToken = token;
  // 管理中心只认当前标签复核过的短会话，刷新页面后重新向主站接续。
  if (adminClient) {
    adminExpiresAt = Date.now() + (expiresIn ?? 0) * 1000;
    return;
  }
  try {
    window.localStorage.removeItem("parallellines.refresh_token");
    window.localStorage.removeItem("refresh_token");
    window.localStorage.removeItem("access_token");
    window.localStorage.setItem("parallellines.access_token", token);
    // 各标签只使用自己已核实的身份；其他标签写入磁盘不能在本标签缓存仍属A时换成B的请求头。
  } catch { /* 本页内存凭据仍绑定当前身份，不声称已持久化。 */ }
}

/** 中央身份核实前不使用磁盘旧令牌，但不删除尚未迁移的主站旧会话。 */
export function suspendSessionAccess(): void {
  transientAccessToken = null;
}

/** 业务层接入其会话续发；未注册时完整沿用原 refresh 协议，卸载时只撤自己的回调。 */
export function registerSessionAccessRefresher(refresher: () => Promise<string | null>): () => void {
  sessionAccessRefresher = refresher;
  return () => { if (sessionAccessRefresher === refresher) sessionAccessRefresher = null; };
}

/** 身份切换后迟到的私有响应不得交给新账号消费；同身份的短 token 更新不改变上下文。 */
export function setApiIdentityContext(identity: string | null): void {
  if (apiIdentityContext !== identity) sessionRevision.value++;
  apiIdentityContext = identity;
}

function requireSameIdentity(identity: typeof apiIdentityContext, path: string): void {
  // 凭据表单本身就是显式登录意图；普通私有请求不能借刷新跨账号自动重放。
  if (/^\/auth\/(?:login|register|verify-email|2fa\/verify-login|password-reset(?:\/|$))/.test(path)) return;
  if (identity !== apiIdentityContext) throw new ApiError("identity_changed", "账号已变更，请重新操作。", {}, 409);
}

export function createApiHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  headers.set("Accept", "application/json");

  const visitorId = getVisitorId();
  if (visitorId) {
    headers.set("X-ParallelLines-Visitor", visitorId);
  }

  const token = getAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return headers;
}

// Return the stable anonymous visitor id used by backend topic-view dedupe.
// Side effect: creates and persists the id in localStorage on first use.
function getVisitorId(): string | null {
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (existing) {
      return existing;
    }

    const nextVisitorId = createVisitorId();
    window.localStorage.setItem(VISITOR_ID_STORAGE_KEY, nextVisitorId);
    return nextVisitorId;
  } catch {
    return null;
  }
}

// Create a browser-local visitor id; return value is safe to send as a header.
// Side effects: none.
function createVisitorId(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const identity = apiIdentityContext;
  activeApiRequestCount.value += 1;
  try {
    const first = await performApiRequest(path, init);
    requireSameIdentity(identity, path);
    if (first.response.ok) {
      return unwrapApiResponse<T>(first.payload);
    }

    const firstError = toApiError(first.response, first.payload);
    if (shouldRefreshAfterFailure(path, first.response, init)) {
      const refreshedToken = await refreshAccessToken();
      requireSameIdentity(identity, path);
      if (refreshedToken) {
        const retry = await performApiRequest(path, init);
        requireSameIdentity(identity, path);
        if (retry.response.ok) {
          return unwrapApiResponse<T>(retry.payload);
        }
        throw toApiError(retry.response, retry.payload);
      }
    }

    throw firstError;
  } finally {
    activeApiRequestCount.value = Math.max(0, activeApiRequestCount.value - 1);
  }
}

// Request a binary API response while retaining normal auth refresh and typed API errors.
// Key parameters are the API path and optional request init. Return value contains the
// response Blob and headers. Side effect: increments global request activity and may refresh auth.
export async function apiBlob(path: string, init?: RequestInit): Promise<ApiBlobResponse> {
  const identity = apiIdentityContext;
  activeApiRequestCount.value += 1;
  try {
    const first = await performApiBlobRequest(path, init);
    requireSameIdentity(identity, path);
    if (first.response.ok) {
      return { blob: first.blob ?? new Blob(), headers: first.response.headers };
    }

    const firstError = toApiError(first.response, first.payload);
    if (shouldRefreshAfterFailure(path, first.response, init)) {
      const refreshedToken = await refreshAccessToken();
      requireSameIdentity(identity, path);
      if (refreshedToken) {
        const retry = await performApiBlobRequest(path, init);
        requireSameIdentity(identity, path);
        if (retry.response.ok) {
          return { blob: retry.blob ?? new Blob(), headers: retry.response.headers };
        }
        throw toApiError(retry.response, retry.payload);
      }
    }

    throw firstError;
  } finally {
    activeApiRequestCount.value = Math.max(0, activeApiRequestCount.value - 1);
  }
}

// Request an API envelope when callers need response metadata such as cursors.
// Key parameters match `apiRequest`. Return value preserves `data` and `meta`.
// Side effect: increments the global request activity counter and may refresh auth.
export async function apiRequestEnvelope<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiEnvelope<T>> {
  const identity = apiIdentityContext;
  activeApiRequestCount.value += 1;
  try {
    const first = await performApiRequest(path, init);
    requireSameIdentity(identity, path);
    if (first.response.ok) {
      return unwrapApiEnvelope<T>(first.payload);
    }

    const firstError = toApiError(first.response, first.payload);
    if (shouldRefreshAfterFailure(path, first.response, init)) {
      const refreshedToken = await refreshAccessToken();
      requireSameIdentity(identity, path);
      if (refreshedToken) {
        const retry = await performApiRequest(path, init);
        requireSameIdentity(identity, path);
        if (retry.response.ok) {
          return unwrapApiEnvelope<T>(retry.payload);
        }
        throw toApiError(retry.response, retry.payload);
      }
    }

    throw firstError;
  } finally {
    activeApiRequestCount.value = Math.max(0, activeApiRequestCount.value - 1);
  }
}

async function performApiRequest(
  path: string,
  init?: RequestInit,
): Promise<{ response: Response; payload: unknown }> {
  const response = await performFetch(path, init);
  return { response, payload: await readJsonPayload(response) };
}

// Perform a binary-aware request and parse JSON only for failed responses.
// Key parameters mirror `performApiRequest`. Return value carries either a Blob or
// an error payload beside the raw response. Side effect: performs one network request.
async function performApiBlobRequest(
  path: string,
  init?: RequestInit,
): Promise<{ response: Response; blob?: Blob; payload: unknown }> {
  const response = await performFetch(path, init);
  if (response.ok) {
    return { response, blob: await response.blob(), payload: {} };
  }
  return { response, payload: await readJsonPayload(response) };
}

// Apply shared API headers and body content rules before issuing fetch.
// Key parameters are the API path and optional request init. Return value is the raw
// Fetch response. Side effect: performs one browser network request.
async function performFetch(path: string, init?: RequestInit): Promise<Response> {
  if (adminClient) {
    const identity = apiIdentityContext;
    // 临近过期时先续同一个会话再提交，避免保存到一半才发现登录过期；换号必须停止本次动作。
    if (init?.method && init.method !== "GET" && Date.now() + 10_000 >= adminExpiresAt) {
      const token = await refreshAccessToken();
      requireSameIdentity(identity, path);
      if (!token) throw new ApiError("admin_login_expired", "请重新登录。", {}, 401);
    }
    const timeout = AbortSignal.timeout(30_000);
    init = { ...init, cache: "no-store", signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout };
  }
  const headers = createApiHeaders(init?.headers);
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  if (init?.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const identity = apiIdentityContext;
  const response = await fetch(getApiUrl(path), { ...init, headers });
  // 读请求的 401 由既有续期流程处理；写入只复核身份，不重放。复核本身不能递归发请求。
  if (adminClient && identity === apiIdentityContext && path !== "/auth/me" &&
    (response.status === 403 || (response.status === 401 && init?.method !== "GET"))) {
    accessDenied?.();
  }
  return response;
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshAccessTokenPromise) {
    refreshAccessTokenPromise = requestAccessTokenRefresh().finally(() => {
      refreshAccessTokenPromise = null;
    });
  }

  return refreshAccessTokenPromise;
}

async function requestAccessTokenRefresh(): Promise<string | null> {
  if (sessionAccessRefresher) return sessionAccessRefresher();
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await fetch(getApiUrl("/auth/refresh"), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    const payload = await readJsonPayload(response);
    if (!response.ok) {
      const error = toApiError(response, payload);
      if (isAuthenticationError(error) || error.code === "invalid_token") {
        clearAuthTokens();
        return null;
      }
      throw error;
    }

    const data = unwrapApiResponse<RefreshAccessTokenResponse>(payload);
    if (!data.access_token) {
      clearAuthTokens();
      return null;
    }

    setAccessToken(data.access_token);
    return data.access_token;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError("refresh_unavailable", "Session refresh unavailable", {}, 0);
  }
}

async function readJsonPayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return {};
  }
}

function unwrapApiResponse<T>(payload: unknown): T {
  return (payload as ApiEnvelope<T>).data;
}

// Normalize an API payload into the envelope shape expected by cursor readers.
// Key parameter `payload` is parsed JSON. Return value always includes `meta`.
// Side effect: none.
function unwrapApiEnvelope<T>(payload: unknown): ApiEnvelope<T> {
  const envelope = payload as ApiEnvelope<T>;
  return {
    data: envelope.data,
    meta: envelope.meta ?? {},
  };
}

function toApiError(response: Response, payload: unknown): ApiError {
  const error = (payload as ApiErrorEnvelope).error;
  return new ApiError(
    error?.code ?? "request_failed",
    error?.message ?? "Request failed",
    error?.details ?? {},
    response.status,
  );
}

function shouldRefreshAfterFailure(path: string, response: Response, init?: RequestInit): boolean {
  // 圈子付费归纳只在发送前续期；401 时不得重放 POST。只读范围核验仍走原续期逻辑。
  if (init?.method === "POST" && (path === "/search/ai-answer" || /^\/topics\/\d+\/ai-discussion$/.test(path)
    || /^\/ai\/writing\/(?:advice|preview)$/.test(path)
    || /^\/ai\/similar-topics(?:\/compare|\/preview)?$/.test(path))) return false;
  // 后台写操作可能已生效，未确认结果前不自动重发审批、上传或积分调整。
  if (adminClient && (init?.method ?? "GET").toUpperCase() !== "GET") return false;
  return response.status === 401 && Boolean(sessionAccessRefresher || getRefreshToken()) && !isRefreshExcludedPath(path);
}

function isRefreshExcludedPath(path: string): boolean {
  return (
    // 图片生成只允许用户主动确认，401 后不重放付费请求。
    path === "/parallel-life/render" ||
    // 公开游戏浏览计数每次打开只提交一次，不能在 401 后刷新令牌并自动重发。
    /^\/catalog\/projects\/[^/]+\/views$/.test(path) ||
    path === "/auth/refresh" ||
    path === "/auth/login" ||
    path === "/auth/register" ||
    path === "/auth/verify-email" ||
    path === "/auth/resend-verification" ||
    path === "/auth/2fa/verify-login" ||
    path.startsWith("/auth/password-reset/") ||
    path === "/auth/oauth/providers"
  );
}

function getStoredToken(primaryKey: string, legacyKey: string): string | null {
  try {
    return window.localStorage.getItem(primaryKey) ?? window.localStorage.getItem(legacyKey);
  } catch {
    return null;
  }
}

export function isAuthenticationError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(path, { cache: "no-cache", ...init, method: "GET" });
}

/** 匿名表单只发送明确填写的字段；跳过身份头、访客标识和自动续期重试。 */
export async function postPublicForm<T>(path: string, body: FormData, signal: AbortSignal): Promise<T> {
  const response = await fetch(getApiUrl(path), {
    method: "POST", body, signal, credentials: "omit", cache: "no-store",
    referrerPolicy: "no-referrer", redirect: "error", headers: { Accept: "application/json" },
  });
  const payload = await readJsonPayload(response);
  if (!response.ok) throw toApiError(response, payload);
  return unwrapApiResponse<T>(payload);
}

/** 读取新增的公开缓存接口；不携带身份、访客标识或 Cookie，最多等待 8 秒并支持调用方取消。 */
export async function publicApiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort(signal?.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(() => controller.abort(), 8_000);
  activeApiRequestCount.value += 1;
  try {
    const response = await fetch(getApiUrl(path), {
      method: "GET", credentials: "omit", cache: "default",
      headers: { Accept: "application/json" }, signal: controller.signal,
    });
    const payload = await readJsonPayload(response);
    if (!response.ok) throw toApiError(response, payload);
    return unwrapApiResponse<T>(payload);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
    activeApiRequestCount.value = Math.max(0, activeApiRequestCount.value - 1);
  }
}

// GET an API envelope while preserving response metadata like `next_cursor`.
// Key parameters are request path and optional init. Return value is the full
// API envelope. Side effect: performs a network request.
export async function apiGetEnvelope<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiEnvelope<T>> {
  return apiRequestEnvelope<T>(path, { cache: "no-cache", ...init, method: "GET" });
}

export async function apiPut<T, TBody extends object>(
  path: string,
  body?: TBody,
  init?: RequestInit,
): Promise<T> {
  return apiRequest<T>(path, {
    ...init,
    method: "PUT",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function apiPatch<T, TBody extends object>(
  path: string,
  body?: TBody,
  init?: RequestInit,
): Promise<T> {
  return apiRequest<T>(path, {
    ...init,
    method: "PATCH",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function apiPost<T, TBody extends object>(
  path: string,
  body: TBody,
  init?: RequestInit,
): Promise<T> {
  return apiRequest<T>(path, {
    ...init,
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function apiDelete<T>(path: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(path, { ...init, method: "DELETE" });
}
