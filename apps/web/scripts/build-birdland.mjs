import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = fileURLToPath(new URL("../", import.meta.url));
const sourceRoot = path.join(webRoot, "game-sources/birdland");
const outputPath = path.join(webRoot, "public/games/birdland/index.html");
const imagePrefix = "/games/birdland/2026-11-05-v1";
const defaultAssetBase = "https://img.pingxingxian.space/static/web";
const passagePattern = /(<tw-passagedata pid="(\d+)" name="([^"]+)" tags="[^"]*" position="[^"]*">)([\s\S]*?)(<\/tw-passagedata>)/g;
const languageControls = '<div id="birdland-language" role="group" aria-label="Language / 语言">'
  + '<button type="button" value="en" lang="en" aria-pressed="true">English</button>'
  + '<button type="button" value="zh-CN" lang="zh-CN" aria-pressed="false">中文</button></div>';

function readSource(filename) {
  return fs.readFileSync(path.join(sourceRoot, filename), "utf8").replaceAll("\r\n", "\n");
}

const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

function escapePassage(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function decodePassage(value) {
  return value.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity]);
}

function withoutPreload(body) {
  return body.replace(/<div id="preload">[^<]*(?:<img [^>]+>)*<\/div>/, "");
}

/** 中文沿用原维护入口，英文源文本由库存归档随同一运行时提供。 */
export function renderBirdland({ assetBaseUrl = process.env.VITE_STATIC_ASSET_BASE_URL || defaultAssetBase } = {}) {
  const assetBase = assetBaseUrl.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s"'<>]+$/.test(assetBase)) {
    throw new Error("Birdland asset base must be an absolute HTTP(S) URL");
  }
  const imageMap = JSON.parse(readSource("image-map.json"));
  const passages = new Map();
  for (let part = 1; part <= 62; part++) {
    const filename = "translations/part_" + String(part).padStart(2, "0") + "_zh.json";
    const translated = JSON.parse(readSource(filename));
    for (const [id, entry] of Object.entries(translated)) {
      const body = typeof entry === "string" ? entry : entry.body;
      if (passages.has(id) || typeof body !== "string") throw new Error("Invalid or duplicate passage " + id);
      passages.set(id, body);
    }
  }
  if (passages.size !== 927) throw new Error("Expected 927 passages, received " + passages.size);

  const stylesheet = readSource("language-switch.css");
  const script = readSource("language-switch.js");
  let html = readSource("birdland_en.html");
  html = html.replace("<html>", '<html lang="en">')
    .replace("<meta charset=utf-8>", '<meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">')
    .replace("<body>", "<body>" + languageControls)
    .replace('font-family:"Georgia",serif;', 'font-family:"Songti SC","Noto Serif SC","Source Han Serif SC","STSong","Georgia","PingFang SC","Microsoft YaHei",serif;\n\tline-height:175%;')
    .replace('font-family:"Century Gothic","Verdana",sans-serif;', 'font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Century Gothic","Verdana",sans-serif;')
    .replace(".dream a {\n\tcolor:#CF1020;trans\n}", ".dream a {\n\tcolor:#CF1020;\n}")
    .replace("@media screen and (max-device-width:480px){#passage{font-size:70%}}", "")
    .replace("#menu a {\n\tcolor:white;\n}", "#menu a {\n\tcolor:white;\n\tdisplay:inline-block;\n\tmin-height:44px;\n\twhite-space:nowrap;\n}")
    .replace('</style><script role="script"', '@media screen and (max-width:360px){.sidebox{float:none;margin:0 auto 1em;}}\n' + stylesheet + '</style><script role="script"');

  const englishSources = new Map();
  html = html.replace(passagePattern, (_passage, opening, id, name, encodedEnglish, closing) => {
    if (!passages.has(id)) throw new Error("Missing passage " + id + " (" + name + ")");
    const english = decodePassage(encodedEnglish);
    const chinese = passages.get(id);
    // Both languages fetch each portrait only when a scene or the credits shows it.
    englishSources.set(id, name === "title" ? withoutPreload(english) : english);
    return opening + escapePassage(name === "title" ? withoutPreload(chinese) : chinese) + closing;
  });
  if (englishSources.size !== passages.size) {
    throw new Error("Matched " + englishSources.size + " of " + passages.size + " passages");
  }

  const english = JSON.stringify(Object.fromEntries(englishSources)).replaceAll("<", "\\u003c");
  html = html.replace("</tw-storydata>", () =>
    '<script type="text/twine-javascript">' + script + "</script></tw-storydata>"
    + '<script type="application/json" id="birdland-english">' + english + "</script>");

  const usedImages = new Set();
  html = html.replace(/img\/([a-zA-Z0-9_.-]+\.png)/g, (_match, filename) => {
    const selected = imageMap[filename];
    if (!selected || !/^[a-zA-Z0-9_.-]+\.webp$/.test(selected)) throw new Error("Missing optimized image " + filename);
    const localAsset = path.resolve(webRoot, "../../static/web", "." + imagePrefix, selected);
    if (!fs.existsSync(localAsset)) throw new Error("Missing CDN source " + localAsset);
    usedImages.add(filename);
    return assetBase + imagePrefix + "/" + selected;
  });
  if (usedImages.size !== Object.keys(imageMap).length) throw new Error("Unused image manifest entry");
  return { html, passageCount: englishSources.size, imageCount: usedImages.size };
}

// 生成文件随源码入库，普通 Vite 构建无需本机路径、额外下载或预先执行此脚本。
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { html, passageCount, imageCount } = renderBirdland();
  if (process.argv.includes("--check")) {
    if (fs.readFileSync(outputPath, "utf8").replaceAll("\r\n", "\n") !== html) {
      throw new Error("Birdland generated entry is stale");
    }
  } else {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, html, "utf8");
  }
  console.log("Birdland: " + passageCount + " passages, " + imageCount + " CDN images, " + Buffer.byteLength(html) + " bytes");
}
