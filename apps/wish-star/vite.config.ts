import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

import { browserSite } from "./.pinned/browser-site/vite";

export default defineConfig(({ command, mode }) => ({
  ...browserSite("wish-star", command, process.env.WISH_STAR_REVISION,
    vue({ template: { transformAssetUrls: { includeAbsolute: false } } }), mode === "games" ? "games" : "main"),
}));
