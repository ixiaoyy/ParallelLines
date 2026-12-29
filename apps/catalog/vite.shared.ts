import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL(".", import.meta.url));
export const web = fileURLToPath(new URL("./.pinned/web/src", import.meta.url));
export const sourceRoots = [root, web, fileURLToPath(new URL("./.pinned/browser-site", import.meta.url))];
const dependencies = [
  "vue", "vue-router", "ant-design-vue", "@tanstack/vue-query", "@ant-design/icons-vue",
  "@fortawesome/fontawesome-svg-core", "@fortawesome/free-solid-svg-icons", "@fortawesome/vue-fontawesome",
];

// 共享源码由独立目录的编译器处理，不让 esbuild 去 Web 工作区查找 tsconfig 扩展。
const tsconfigRaw = JSON.stringify({
  compilerOptions: { target: "ES2022", useDefineForClassFields: true, jsx: "preserve" },
});

export const sharedSource = {
  root,
  publicDir: false as const,
  resolve: { alias: { "@": web }, dedupe: dependencies },
  esbuild: { tsconfigRaw },
  optimizeDeps: { esbuildOptions: { tsconfigRaw } },
};
