// 页面采集开关与主站管理员读取历史报表的权限相互独立。
const UMAMI_ANALYTICS_ENABLED = import.meta.env.VITE_UMAMI_ANALYTICS_ENABLED === "true";
const UMAMI_ANALYTICS_URL = "https://stats.pingxingxian.space";

/** 显式开启后，仅在首屏加载和浏览器空闲后安装采集器；不等待网络、不读取身份凭据。 */
export function installUmami(): void {
  if (!UMAMI_ANALYTICS_ENABLED) return;
  const { origin } = window.location;
  if (!["https://forum.pingxingxian.space", "https://games.pingxingxian.space", "https://pingxingxian.space"].includes(origin)) return;
  const load = () => {
    // 统一适配器负责对首次直达和站内导航分类，登录、授权等页面不上报。
    if (document.getElementById("pl-umami-loader")) return;
    const script = document.createElement("script");
    script.id = "pl-umami-loader";
    script.dataset.pingxEntry = location.hostname === "forum.pingxingxian.space" ? "forum" : "games";
    script.src = `${UMAMI_ANALYTICS_URL}/pingx.js`;
    script.async = true;
    script.referrerPolicy = "no-referrer";
    document.head.append(script);
  };
  const schedule = () => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(load, { timeout: 2000 });
    else window.setTimeout(load, 1000);
  };
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
}
