import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

// 只在发布机调用目录的实际解析函数，不靠正则猜测旧集合、映射优先级或宽高比格式。
// 目录代码无需启动站点、读取 Web 的 .env 或安装另一套前端依赖。
const root = fileURLToPath(new URL("../web/src", import.meta.url)).replaceAll("\\", "/");
const { module: catalog } = await runnerImport(root + "/features/catalog/covers.ts", {
  root,
  esbuild: { tsconfigRaw: "{}" },
  resolve: { alias: { "@": root } },
});

const slug = process.argv[2];
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? "")) throw new Error("Invalid game slug");
const file = new URL("./dist/" + slug + "/game.json", import.meta.url);
const info = JSON.parse(readFileSync(file, "utf8"));
const project = { slug, iconUrl: null };
const cover = catalog.catalogCoverUrl(project);
const aspect = catalog.catalogCoverAspect(project);
if (info.slug !== slug || !cover || cover !== "https://img.pingxingxian.space/static/web" + info.cover
  || !Number.isFinite(aspect) || !Number.isFinite(info.cover_aspect)
  || Math.abs(aspect - info.cover_aspect) > 1e-6) {
  throw new Error("Game cover or dimensions differ from the catalog: " + slug);
}
