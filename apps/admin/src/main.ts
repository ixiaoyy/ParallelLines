import { CALLBACK_PATH, finishSilentLogin, startUnifiedBrowserSession } from "@management/session";

// 后台回调帧只执行兑换，不加载管理工作区和整套组件库。
if (window.parent !== window && location.pathname === CALLBACK_PATH) {
  void finishSilentLogin();
} else {
  // 顶层回调先兑换，普通页面让身份复核与工作区下载并行；权限门禁仍在 App 和 Workspace。
  if (location.pathname !== CALLBACK_PATH) startUnifiedBrowserSession();
  void import("./bootstrap").catch(error => console.error("admin_start_failed", error));
}
