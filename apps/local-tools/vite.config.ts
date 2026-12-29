import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

import { browserSite } from "./.pinned/browser-site/vite";

export default defineConfig(({ command, mode }) => ({
  ...browserSite("local-tools", command, process.env.LOCAL_TOOLS_REVISION,
    vue({ template: { transformAssetUrls: { includeAbsolute: false } } }), mode === "games" ? "games" : "main"),
  worker: { rollupOptions: { output: { entryFileNames: "assets/worker-[name]-[hash].js" } } },
}));
