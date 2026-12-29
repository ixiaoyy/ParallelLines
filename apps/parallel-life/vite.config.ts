import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

import { browserSite } from "./.pinned/browser-site/vite";

export default defineConfig(({ command }) => ({
  ...browserSite("parallel-life", command, process.env.PARALLEL_LIFE_REVISION,
    vue({ template: { transformAssetUrls: { includeAbsolute: false } } })),
}));
