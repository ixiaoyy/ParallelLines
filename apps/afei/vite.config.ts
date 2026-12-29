import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

import { browserSite } from "./.pinned/browser-site/vite";

export default defineConfig(({ command, mode }) => ({
  ...browserSite("afei", command, process.env.AFEI_REVISION,
    vue({ template: { transformAssetUrls: { includeAbsolute: false } } }), mode === "games" ? "games" : "main"),
}));
