import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

import { browserSite } from "../browser-site/vite";

export default defineConfig(({ command }) => ({
  ...browserSite("dongjing", command, process.env.DONGJING_REVISION,
    vue({ template: { transformAssetUrls: { includeAbsolute: false } } })),
}));
