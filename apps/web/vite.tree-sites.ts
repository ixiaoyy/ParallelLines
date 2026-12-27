import { createReadStream, realpathSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { Connect } from "vite";

const root = fileURLToPath(new URL("../tree-sites/", import.meta.url));
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".js": "application/javascript",
  ".css": "text/css",
  ".ttf": "font/ttf",
  ".jpg": "image/jpeg",
  ".hdr": "application/octet-stream",
  ".m4a": "audio/mp4",
};

// 对齐 Web 容器的原地址白名单。请求不能指定磁盘目录或从工作区读取其他文件。
const publicFiles = [
  /^(?:index\.html|LICENSE\.txt|THIRD-PARTY-NOTICES\.txt)$/,
  /^assets\/[\w-]+-[\w-]{8}\.(?:js|css)$/,
  /^static\/fonts\/(?:OFL\.txt|SpaceMono-(?:Regular|Bold)\.ttf)$/,
  /^static\/examples\/christmas-(?:cabin|cocoa|ornament)\.jpg$/,
  /^static\/(?:music\/Christmas_List\.m4a|environment\/potsdamer_platz_1k\.hdr)$/,
];

/** 开发和预览按原路径直接交付独立发布文件，不让 Vite 改写指纹脚本或把资源缺失当成 SPA。 */
export const serveTreeSites: Connect.NextHandleFunction = (request, response, next) => {
  const url = request.url ?? "";
  const path = url.split("?", 1)[0];
  const match = /^\/(christmas-tree|games\/wish-tree)(?=$|[/%\\])/.exec(path);
  if (!match) return next();
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  if (path === match[0]) {
    response.writeHead(301, { Location: path + "/" + url.slice(path.length) }).end();
    return;
  }
  const suffix = path.slice(match[0].length);
  const name = suffix === "/" ? "index.html" : suffix.slice(1);
  if (!suffix.startsWith("/") || !publicFiles.some(rule => rule.test(name))) {
    response.writeHead(404).end();
    return;
  }
  const folder = match[1] === "christmas-tree" ? "christmas-tree" : "legacy-tree";
  const file = join(root, folder, name);
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || relative(file, realpathSync.native(file))) {
    response.writeHead(404).end();
    return;
  }

  // 支持浏览器的首字节探测、指定区间和后缀读取；不合并多段请求。
  let start = 0;
  let end = stat.size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      response.writeHead(416, { "Content-Range": "bytes */" + stat.size }).end();
      return;
    }
    response.statusCode = 206;
    response.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
  }
  response.setHeader("Content-Type", mime[extname(name)]);
  response.setHeader("Content-Length", end - start + 1);
  response.setHeader("Accept-Ranges", "bytes");
  response.setHeader("Cache-Control", "no-cache");
  if (request.method === "HEAD" || !stat.size) {
    response.end();
    return;
  }
  const stream = createReadStream(file, { start, end });
  response.on("close", () => stream.destroy());
  stream.on("error", next).pipe(response);
};
