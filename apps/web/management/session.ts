// 后台独立入口只依赖协议值和回调处理，避免通过完整管理组件导出链加载页面。
export { CALLBACK_PATH } from "@/features/auth/unified/protocol";
export { finishSilentLogin } from "@/features/auth/unified/frameFlow";
export { startUnifiedBrowserSession, stopUnifiedBrowserSession } from "@/features/auth/unified/session";
