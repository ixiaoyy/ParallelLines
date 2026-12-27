import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

import {
  buildSeoSiteAlternateNames,
  buildSeoSiteDescription,
  buildSeoSiteName,
  buildSiteStructuredData,
} from "../../src/shared/seo/structuredData";
import type { JsonLdObject } from "../../src/shared/seo/structuredData";

const TITLE = "平行线 ParallelLines（pingxingxian）· 发现游戏、工具与创意";
const DESCRIPTION = "平行线 ParallelLines（pingxingxian）是发现游戏、实用工具与创意内容的空间。浏览游戏目录，使用办公与创作工具，参与圈子讨论，或进入聊天。";
const SITE_NAME = "平行线 ParallelLines";
const TOOLS_URL = "https://tools.pingxingxian.space/";
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5173";
const LOCAL_ORIGIN = new URL(BASE_URL).origin;

test.use({ serviceWorkers: "block" });

/**
 * 全部业务接口由空公开目录替身接管，其他站外请求直接阻止，不访问真实服务或写库。
 * @param page - 本地页面；即便 API 配置指向独立 origin，也只能返回浏览器内替身。
 * @returns 页面错误与未登记接口记录，供调用方确认没有隐藏失败。
 */
async function isolateBrandPage(
  page: Page, serverGraph?: JsonLdObject, faviconUrl = "/favicon.svg",
  serverGame?: { title: string; canonical: string },
) {
  expect(["127.0.0.1", "localhost", "[::1]"].includes(new URL(BASE_URL).hostname)).toBe(true);
  const errors: string[] = [];
  const unexpectedApi: string[] = [];
  const requested: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    // 即便开发配置使用独立 API origin，也只在浏览器内返回替身，绝不转发。
    if (url.pathname.startsWith("/api/")) {
      const method = request.method();
      requested.push(`${method} ${url.pathname}`);
      const headers = {
        "access-control-allow-origin": LOCAL_ORIGIN,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type, authorization, x-visitor-id",
      };
      if (method === "OPTIONS") return route.fulfill({ status: 204, headers, body: "" });
      const send = (data: unknown) => route.fulfill({ headers, json: { data } });
      if (method === "GET" && url.pathname === "/api/v1/catalog/overview") {
        return send({ categories: [], hero: { projects: [], total: 0, next_offset: null } });
      }
      if (method === "GET" && url.pathname === "/api/v1/catalog") return send({ categories: [] });
      if (method === "GET" && url.pathname === "/api/v1/auth/me") return send(null);
      if (method === "GET" && url.pathname === "/api/v1/site/settings") {
        return send({ settings: { site_title: "云游馆 & 创意", site_tagline: "论坛验证", brand_logo_url: "/custom-logo.svg", brand_favicon_url: faviconUrl }, updated_at: null });
      }
      if (method === "GET" && ["/api/v1/boards", "/api/v1/tags", "/api/v1/topics", "/api/v1/site/extensions", "/api/v1/auth/oauth/providers"].includes(url.pathname)) {
        return send([]);
      }
      unexpectedApi.push(`${method} ${url.pathname}`);
      return route.fulfill({ status: 501, headers, json: { error: { code: "unmocked_api", message: url.pathname } } });
    }
    if (url.origin !== LOCAL_ORIGIN || !["GET", "HEAD"].includes(request.method())) {
      return route.abort();
    }
    // 仅本地文档替身可注入公开图谱和游戏首屏，保留 Vite 入口，不加载真实服务。
    if (serverGraph && request.resourceType() === "document") {
      const response = await route.fetch();
      let shell = await response.text();
      if (serverGame && url.pathname.startsWith("/play/")) {
        shell = shell
          .replace(/<title>.*?<\/title>/, `<title>${serverGame.title}</title>`)
          .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${serverGame.canonical}" />`)
          .replace("<!-- parallellines-seo-body -->", '<main class="seo-fallback" data-seo-page-kind="game"></main>');
      }
      const json = JSON.stringify(serverGraph).replaceAll("<", "\\u003c");
      return route.fulfill({ response, body: shell.replace("<!-- parallellines-seo-head-end -->", `<script id="seo-site-structured-data" type="application/ld+json">${json}</script><!-- parallellines-seo-head-end -->`) });
    }
    return route.continue();
  });
  return { errors, unexpectedApi, requested };
}

/** 跨应用必须请求新文档，不能只改变旧页面的地址栏。 */
async function openDocument(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page).toHaveURL(new URL(path, BASE_URL).href);
}

/** 用论坛现有的命名路由入口验证 Web 向目录交接整页。 */
async function returnToCatalog(page: Page): Promise<void> {
  await page.locator(".forum-site-footer").getByRole("link", { name: "游戏", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", BASE_URL).href);
}

/** 读取唯一站点槽的公开 JSON，重复脚本由数量断言直接判为失败。 */
async function expectSiteGraph(page: Page, graph: JsonLdObject): Promise<void> {
  const script = page.locator("#seo-site-structured-data");
  await expect(script).toHaveCount(1);
  await expect.poll(async () => JSON.parse(await script.textContent() ?? "null")).toEqual(graph);
}

/** 读取全部浏览器图标候选，避免只检查首条 href 而遗漏类型、尺寸和其他默认候选。 */
async function faviconCandidates(page: Page) {
  return page.locator('link[rel="icon"]').evaluateAll((links) => links.map((link) => ({
    href: link.getAttribute("href"), type: link.getAttribute("type"), sizes: link.getAttribute("sizes"),
  })));
}

const DEFAULT_FAVICONS = [
  { href: "/favicon.svg?v=logo-20261111", type: "image/svg+xml", sizes: "any" },
  { href: "/favicon.png?v=logo-20261111", type: "image/png", sizes: "96x96" },
];

test("默认图标产物尺寸真实，SVG复用同一PNG，安装声明指向正式Logo", () => {
  for (const [filename, size] of [["favicon.png", 96], ["apple-touch-icon.png", 180], ["app-icon-192.png", 192], ["logo-lines-mark.png", 512]] as const) {
    const bytes = readFileSync(new URL(`../../public/${filename}`, import.meta.url));
    expect(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  }
  const svg = readFileSync(new URL("../../public/favicon.svg", import.meta.url), "utf8");
  const embedded = svg.match(/href="data:image\/png;base64,([^"]+)"/);
  expect(embedded).not.toBeNull();
  expect(Buffer.from(embedded?.[1] ?? "", "base64").equals(readFileSync(new URL("../../public/favicon.png", import.meta.url)))).toBe(true);
  const manifest: unknown = JSON.parse(readFileSync(new URL("../../public/manifest.webmanifest", import.meta.url), "utf8"));
  expect(manifest).toMatchObject({ icons: [
    { src: "/app-icon-192.png?v=logo-20261111", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/logo-lines-mark.png", sizes: "512x512", type: "image/png", purpose: "any" },
  ] });
});

test("默认图标在浏览器内完整加载且两种格式一致，论坛仍使用同一固定版本", async ({ page }) => {
  const state = await isolateBrandPage(page);
  await page.goto("/");
  await expectBrandMeta(page);
  expect(await faviconCandidates(page)).toEqual(DEFAULT_FAVICONS);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/apple-touch-icon.png?v=logo-20261111");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("sizes", "180x180");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest?v=logo-20261111");
  const rendered = await page.evaluate(async () => {
    const pixels: string[] = [];
    const sizes: number[][] = [];
    for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) {
      const image = new Image();
      image.src = link.href;
      await image.decode();
      sizes.push([image.naturalWidth, image.naturalHeight]);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 96;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Icon canvas unavailable");
      context.drawImage(image, 0, 0, 96, 96);
      pixels.push(JSON.stringify(Array.from(context.getImageData(0, 0, 96, 96).data)));
    }
    return { sizes, equal: pixels[0] === pixels[1] };
  });
  expect(rendered).toEqual({ sizes: [[96, 96], [96, 96]], equal: true });
  await openDocument(page, "/forum");
  await expect(page.locator(".forum-home")).toBeVisible();
  await expect.poll(() => faviconCandidates(page)).toEqual(DEFAULT_FAVICONS);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("后台自定义PNG图标覆盖全部候选，离开论坛恢复完整默认属性", async ({ page }) => {
  const state = await isolateBrandPage(page, undefined, "/logo-lines-mark.png");
  await page.goto("/");
  // 首屏静态图标先于入口执行，等待应用接管后再验证跨文档导航。
  await expect(page.locator(".catalog-page")).toBeVisible();
  expect(await faviconCandidates(page)).toEqual(DEFAULT_FAVICONS);
  await openDocument(page, "/forum");
  await expect(page.locator(".forum-home")).toBeVisible();
  await expect.poll(() => faviconCandidates(page)).toEqual([
    { href: "/logo-lines-mark.png", type: null, sizes: null },
    { href: "/logo-lines-mark.png", type: null, sizes: null },
  ]);
  await returnToCatalog(page);
  await expectBrandMeta(page);
  expect(await faviconCandidates(page)).toEqual(DEFAULT_FAVICONS);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

/**
 * 核对 Vue 接管后的同一首页合同，参数和兼容地址不得污染规范地址。
 * @param page - 已导航至根入口或 `/games` 的本地页面。
 * @returns 断言完成时结束；发现元信息、介绍或导航偏离约定时抛出测试失败。
 */
async function expectBrandMeta(page: Page) {
  await expect(page.locator(".catalog-page")).toBeVisible();
  await expect(page).toHaveTitle(TITLE);
  for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
    await expect(page.locator(selector)).toHaveCount(1);
    await expect(page.locator(selector)).toHaveAttribute("content", DESCRIPTION);
  }
  for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
    await expect(page.locator(selector)).toHaveCount(1);
    await expect(page.locator(selector)).toHaveAttribute("content", TITLE);
  }
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", SITE_NAME);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index,follow");
  await expect(page.locator('meta[name="keywords"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${LOCAL_ORIGIN}/`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `${LOCAL_ORIGIN}/`);
  await expect(page.locator(".catalog-footer__about")).toHaveText(DESCRIPTION);
  const footerNav = page.getByRole("navigation", { name: "页脚导航", exact: true });
  await expect(footerNav.getByRole("link", { name: "圈子", exact: true })).toHaveAttribute("href", "https://forum.pingxingxian.space/");
  await expect(footerNav.getByRole("link", { name: "聊天", exact: true })).toHaveAttribute("href", "https://chat.pingxingxian.space/");
  await expect(footerNav.getByRole("link", { name: "工具", exact: true })).toHaveAttribute("href", TOOLS_URL);
  await expect(footerNav.getByRole("link", { name: "游戏", exact: true })).toHaveAttribute("href", "/");
  await expect(page.locator('a[href="/forum"]')).toHaveCount(0);
}

test("静态应用壳保留同一品牌标题、说明和分享元信息", () => {
  const shell = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  expect(shell.match(/<title>/g)).toHaveLength(1);
  expect(shell).toContain(`<title>${TITLE}</title>`);
  for (const name of ["description", "twitter:description"]) {
    expect(shell).toContain(`<meta name="${name}" content="${DESCRIPTION}"`);
  }
  expect(shell).toContain(`<meta property="og:description" content="${DESCRIPTION}"`);
  expect(shell).toContain(`<meta property="og:title" content="${TITLE}"`);
  expect(shell).toContain(`<meta name="twitter:title" content="${TITLE}"`);
  expect(shell).toContain(`<meta property="og:site_name" content="${SITE_NAME}"`);
  expect(shell).toContain('<link rel="canonical" href="https://pingxingxian.space/"');
  expect(shell).not.toContain('name="keywords"');
});

test("根入口与 games 兼容地址的品牌元信息和可见介绍一致", async ({ page }) => {
  const state = await isolateBrandPage(page);
  for (const path of ["/", "/games", "/?source=seo#brand", "/games?source=seo#brand"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new URL(path, BASE_URL).href);
    await expectBrandMeta(page);
  }
  await page.reload();
  await expectBrandMeta(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("主域清单迁移保留查询及片段，浏览器返回原目录仍可读", async ({ page }) => {
  const state = await isolateBrandPage(page);
  const before = "/games?source=seo#library";
  await openDocument(page, before);
  await expectBrandMeta(page);
  await openDocument(page, "/game-library-transfer?source=seo#entry");
  await expect(page.locator(".game-library-transfer")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
  await expect(page.locator("#seo-site-structured-data")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(new URL(before, BASE_URL).href);
  await expectBrandMeta(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("首屏自定义图谱由根应用接续，后台登录移除后返回首页可恢复", async ({ page }) => {
  const name = "云游馆 & 创意 ParallelLines";
  const graph = buildSiteStructuredData({
    title: "云游馆 & 创意", siteUrl: "https://canonical.example/", description: buildSeoSiteDescription(name), logoUrl: "/custom-logo.svg",
  });
  const state = await isolateBrandPage(page, graph);
  await page.goto("/");
  await expectBrandMeta(page);
  await expectSiteGraph(page, graph);
  await openDocument(page, "/auth?redirect=/admin");
  await expect(page.getByRole("form", { name: "登录表单" })).toBeVisible();
  await expect(page.locator("#seo-site-structured-data")).toHaveCount(0);
  await openDocument(page, "/games?source=seo");
  await expectBrandMeta(page);
  await expectSiteGraph(page, graph);
  expect(state.requested.some((request) => request.includes("/site/settings"))).toBe(false);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("论坛切回目录及四款独立游戏保留唯一站点图谱，论坛描述不残留", async ({ page }) => {
  const brand = { title: "云游馆 & 创意", siteUrl: LOCAL_ORIGIN, logoUrl: "/custom-logo.svg" };
  const graph = buildSiteStructuredData({ ...brand, description: buildSeoSiteDescription("云游馆 & 创意 ParallelLines") });
  // 交接后的游戏和返回目录都是新文档，每次都由首屏提供真实站点图谱。
  const state = await isolateBrandPage(page, graph);
  await page.goto("/forum");
  await expect(page.locator(".forum-home")).toBeVisible();
  await expectSiteGraph(page, buildSiteStructuredData({ ...brand, description: "云游馆 & 创意 ParallelLines：论坛验证。浏览公开版块与可追溯讨论。" }));
  await returnToCatalog(page);
  await expectBrandMeta(page);
  await expectSiteGraph(page, graph);
  const games = [
    ["generals-soldiers", "将军战小兵"], ["snake-escape", "蛇蛇出洞"], ["flappy-dunk", "飞翼灌篮"],
    ["minesweeper", "经典扫雷"],
  ];
  for (const [slug, title] of games) {
    await page.goto(`/play/${slug}`);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`${title} · 平行线`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${LOCAL_ORIGIN}/play/${slug}`);
    await expectSiteGraph(page, graph);
    await expect(page.locator("#seo-page-structured-data")).toHaveCount(0);
    // 棋局没有返回按钮；其余游戏验证同域链接及真正的跨文档导航。
    if (slug === "generals-soldiers") {
      await page.goBack();
    } else {
      const back = page.getByRole("link", { name: slug === "minesweeper" ? "返回游戏目录" : /返回目录/ }).first();
      await expect(back).toHaveAttribute("href", "/games");
      await back.click();
    }
    await expectBrandMeta(page);
    await expectSiteGraph(page, graph);
  }
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("直接打开游戏保留服务端标题、规范域和站点图谱", async ({ page }) => {
  const graph = buildSiteStructuredData({
    title: "云游馆 & 创意", siteUrl: "https://canonical.example/",
    description: buildSeoSiteDescription("云游馆 & 创意 ParallelLines"), logoUrl: "/custom-logo.svg",
  });
  const game = { title: "经典扫雷 · 云游馆 & 创意", canonical: "https://canonical.example/play/minesweeper" };
  const state = await isolateBrandPage(page, graph, undefined, game);
  await page.goto("/play/minesweeper?source=seo#board");
  await expect(page.locator(".ms-studio")).toBeVisible();
  await expect(page).toHaveTitle(game.title);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", game.canonical);
  await expectSiteGraph(page, graph);
  expect(state.requested.some(request => request.includes("/site/settings"))).toBe(false);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("独立游戏缺少服务端首屏时补齐本站元信息", async ({ page }) => {
  const state = await isolateBrandPage(page);
  await page.goto("/play/minesweeper?source=seo#board");
  await expect(page.locator(".ms-studio")).toBeVisible();
  await expect(page).toHaveTitle("经典扫雷 · 平行线");
  const canonical = `${LOCAL_ORIGIN}/play/minesweeper`;
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
  await expectSiteGraph(page, buildSiteStructuredData({
    title: "平行线", siteUrl: LOCAL_ORIGIN, description: DESCRIPTION, logoUrl: "/logo-lines-mark.png",
  }));
  expect(state.requested.some(request => request.includes("/site/settings"))).toBe(false);
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("品牌页脚在桌面和两种手机宽度可读且无横向溢出", async ({ page }, testInfo) => {
  const state = await isolateBrandPage(page);
  await page.goto("/");
  await expectBrandMeta(page);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const footer = page.locator(".catalog-footer");
    const about = page.locator(".catalog-footer__about");
    await footer.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    await expect(about).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    const bounds = await about.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, viewport: innerWidth, fits: element.scrollWidth <= element.clientWidth + 1 };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewport + 1);
    expect(bounds.fits).toBe(true);
    await footer.screenshot({ path: testInfo.outputPath(`brand-footer-${width}.png`), animations: "disabled" });
  }
  expect(state.errors).toEqual([]);
  expect(state.unexpectedApi).toEqual([]);
});

test("结构化品牌别名去重并保留自定义名称、规范地址和 Logo", () => {
  expect(buildSeoSiteName(" 平行线 ")).toBe("平行线 ParallelLines");
  expect(buildSeoSiteName("平行线 PARALLELLINES")).toBe("平行线 PARALLELLINES");
  expect(buildSeoSiteDescription(SITE_NAME)).toBe(DESCRIPTION);
  expect(buildSeoSiteAlternateNames("平行线", "https://PINGXINGXIAN.space/")).toEqual([
    "平行线", "ParallelLines", "pingxingxian", "pingxingxian.space",
  ]);
  expect(buildSeoSiteAlternateNames("PINGXINGXIAN", "https://pingxingxian.space/")).toEqual([
    "PINGXINGXIAN", "平行线", "ParallelLines", "pingxingxian.space",
  ]);
  const graph = buildSiteStructuredData({
    title: "云游馆 & 创意", siteUrl: "https://pingxingxian.space/", description: "自定义站点说明", logoUrl: "/custom-logo.svg",
  });
  expect(graph).toEqual({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite", "@id": "https://pingxingxian.space/#website", url: "https://pingxingxian.space/",
        name: "云游馆 & 创意 ParallelLines", alternateName: ["云游馆 & 创意", "平行线", "ParallelLines", "pingxingxian", "pingxingxian.space"],
        description: "自定义站点说明", inLanguage: "zh-CN", publisher: { "@id": "https://pingxingxian.space/#organization" },
      },
      {
        "@type": "Organization", "@id": "https://pingxingxian.space/#organization", url: "https://pingxingxian.space/",
        name: "云游馆 & 创意 ParallelLines", alternateName: ["云游馆 & 创意", "平行线", "ParallelLines", "pingxingxian", "pingxingxian.space"],
        logo: { "@type": "ImageObject", url: "https://pingxingxian.space/custom-logo.svg" },
      },
    ],
  });
});
