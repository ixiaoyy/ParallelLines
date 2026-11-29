import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { catalogPublicFixture } from "./catalog-public-fixture";

const cdnPrefix = "https://img.pingxingxian.space/static/web/games/birdland/2026-11-05-v1/";
const gamePath = "/games/birdland/index.html";
const publicRoot = path.resolve(process.cwd(), "../../static/web/games/birdland/2026-11-05-v1");
const project = {
  id: "242", slug: "birdland", name: "BIRDLAND", url: gamePath, kind: "internal",
  description: "涓枃姹夊寲鏂囧瓧浜掑姩鍓ф儏锛涘寘鍚矖鍙ｄ笌鎴愮啛璇濋銆?,
  author_name: "Brendan Patrick Hennessy / Izzy Marbella", author_url: "https://bphennessy.com/",
  icon_url: null, created_at: "2026-11-05T00:01:00Z", average_score: null, rating_count: 0,
  rating_score_sum: 0, view_count: 123, my_score: null,
};
const categories = [{ id: "18", slug: "romance", name: "鎭嬬埍", icon_url: null, projects: [project] }];

/** 绛夊緟鍘熸湁娣″叆鍜屽満鏅繃娓＄湡瀹炲畬鎴愶紝閬垮厤鎶婂姩鐢讳腑鐨勯粦灞忔垨鍗婇€忔槑鐢婚潰褰撴垚瑙嗚楠屾敹銆?*/
async function waitForPassage(page: Page) {
  await expect.poll(() => page.locator("#passage > :not(#preload)").evaluateAll((elements) =>
    elements.every((element) => Number(getComputedStyle(element).opacity) >= 0.999))).toBe(true);
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
  test(`Birdland 姹夊寲绔欏唴鍏ュ彛銆佺湡瀹?CDN銆佽彍鍗曚笌瀛樻。 ${viewport.width}px`, async ({ page, context }, testInfo) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    const output = process.env.BIRDLAND_QA_DIR ?? testInfo.outputDir;
    await mkdir(output, { recursive: true });
    const errors: string[] = [];
    const localImageRequests: string[] = [];
    const images = new Map<string, { status: number; mime: string; bytes: number; matchesLocal: boolean }>();
    const bodyChecks: Promise<void>[] = [];
    context.on("page", (created) => created.on("pageerror", (error) => errors.push(error.message)));
    page.on("pageerror", (error) => errors.push(error.message));
    context.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/games/birdland/img/")) localImageRequests.push(request.url());
    });
    context.on("response", (response) => {
      if (!response.url().startsWith(cdnPrefix)) return;
      const filename = response.url().slice(cdnPrefix.length);
      bodyChecks.push((async () => {
        const body = await response.body();
        images.set(filename, { status: response.status(), mime: response.headers()["content-type"] ?? "",
          bytes: body.length, matchesLocal: body.equals(await readFile(path.join(publicRoot, filename))) });
      })());
    });

    let game = page;
    let opened = 0;
    if (viewport.width === 1280) {
      // 浠呯洰褰?API 浣跨敤鍐荤粨澶瑰叿锛涘崱鐗囥€佹父鎴?HTML 鍜屽叏閮?CDN 鍥剧墖鍧囪蛋鐪熷疄鏈湴/鍏紑璧勬簮銆?      await context.route("**/api/v1/**", async (route) => {
        const url = new URL(route.request().url());
        const fixture = catalogPublicFixture(url, categories);
        if (fixture) return route.fulfill({ json: fixture });
        if (url.pathname === "/api/v1/catalog") return route.fulfill({ json: { data: { categories } } });
        if (url.pathname === "/api/v1/catalog/projects/242/views") {
          expect(route.request().method()).toBe("POST");
          opened++;
          return route.fulfill({ json: { data: { project_id: "242", view_count: 123 + opened } } });
        }
        expect(route.request().method()).toBe("GET");
        return route.fulfill({ json: { data: url.pathname.endsWith("/settings/public") ? { settings: {} } : [] } });
      });
      await page.goto("/games");
      const search = page.getByRole("searchbox", { name: "鎼滅储娓告垙鍚嶇О", exact: true });
      await search.fill("BIRDLAND");
      await search.press("Enter");
      const card = page.locator('article.catalog-card[data-project-id="242"]');
      await expect(card).toHaveCount(1);
      const cover = card.locator(".catalog-card__cover img");
      await expect(cover).toHaveAttribute("src", /\/catalog\/2026-11-05-v4\/covers\/birdland\.jpg$/);
      await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
      const link = card.getByRole("link", { name: "鎵撳紑BIRDLAND", exact: true });
      await expect(link).toHaveAttribute("href", gamePath);
      await card.screenshot({ path: path.join(output, "catalog-internal-card.png") });
      const popup = context.waitForEvent("page");
      await link.click();
      game = await popup;
      await game.setViewportSize(viewport);
      await expect(game).toHaveURL(new URL(gamePath, page.url()).href);
      await expect.poll(() => opened).toBe(1);
    } else {
      await game.goto(gamePath);
    }
    await expect(game).toHaveTitle("BIRDLAND 路 楦熶箣鍥藉害锛堜腑鏂囨眽鍖栫増锛?);
    await expect(game.locator('#menu a[data-passage="newgame"]')).toHaveText("寮€濮嬫父鎴?);
    await expect.poll(() => game.locator("#menu a").evaluateAll((elements) => elements.every((element) =>
      getComputedStyle(element).whiteSpace === "nowrap" && element.getBoundingClientRect().height >= 44))).toBe(true);
    await waitForPassage(game);
    await game.screenshot({ path: path.join(output, `title-${viewport.width}.png`), fullPage: true });
    await expect.poll(() => game.locator("#birdland img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);

    await Promise.all(bodyChecks);
    expect([...images.keys()]).toEqual(["title.webp"]);
    await game.locator('#menu a[data-passage="about"]').click();
    await expect(game.locator("#passage")).toContainText("Brendan Patrick Hennessy");
    await expect(game.locator("#passage")).toContainText("Izzy Marbella");
    await expect(game.locator(".characters img")).toHaveCount(19);
    await expect.poll(() => game.locator(".characters img").evaluateAll((elements) => elements.every((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await waitForPassage(game);
    await game.screenshot({ path: path.join(output, `about-${viewport.width}.png`), fullPage: true });
    await expect.poll(() => images.size).toBe(20);
    await Promise.all(bodyChecks);
    await writeFile(path.join(output, `cdn-browser-${viewport.width}.json`), JSON.stringify(Object.fromEntries(images), null, 2));
    for (const [filename, response] of images) {
      expect(response.status, filename).toBe(200);
      expect(response.mime, filename).toContain("image/webp");
      expect(response.matchesLocal, filename).toBe(true);
    }
    expect([...images.values()].reduce((sum, image) => sum + image.bytes, 0)).toBe(435272);
    await game.locator('.close a[data-passage="title"]').click();
    await game.locator('#menu a[data-passage="options"]').focus();
    await game.keyboard.press("Enter");
    await expect(game.locator("#passage")).toContainText("娓告垙璁剧疆");
    await game.locator("#undoswitchon").click();
    await expect(game.locator("#undoswitchoff")).toBeVisible();
    await game.locator("#undoswitchoff").click();
    await expect(game.locator("#undoswitchon")).toBeVisible();
    await game.locator("#moodswitchon").click();
    await expect(game.locator("#moodswitchoff")).toBeVisible();
    await game.locator("#moodswitchoff").click();
    await expect(game.locator("#moodswitchon")).toBeVisible();
    await game.locator('.close a[data-passage="title"]').click();
    await game.locator('#menu a[data-passage="chapters"]').click();
    await expect(game.locator("#passage")).toContainText("绔犺妭閫夋嫨");
    await expect(game.locator('a[data-passage="west-start"]')).toHaveText("鑱屼綅鍚嶇О锛氳闀?);
    await game.locator('.close a[data-passage="title"]').click();
    await game.locator('#menu a[data-passage="newgame"]').click();
    await expect(game.locator(".intro").first()).toBeVisible();
    await game.locator('a[data-passage="intro1"]').click();
    await expect(game.locator("#passage")).toContainText("浜屽崄浠€涔?);
    await game.locator('a[data-passage="intro2"]').click();
    await game.locator('a[data-passage="intro-end"]').click();
    await expect(game.locator("#passage")).toContainText("璀﹂暱");
    await expect(game.locator("body")).toHaveClass("dream");
    await expect.poll(() => game.locator(".delay1s").evaluateAll((elements) => elements.every((element) =>
      Number(getComputedStyle(element).opacity) >= 0.999))).toBe(true);
    await waitForPassage(game);
    const save = await game.evaluate(() => localStorage.getItem("birdlandautosave"));
    expect(save).not.toBeNull();
    expect(JSON.parse(save!).savedPassage).toBe("intro-end");
    await game.screenshot({ path: path.join(output, `story-${viewport.width}.png`), fullPage: true });
    if (viewport.width <= 360) {
      expect(await game.locator(".sidebox").evaluate((element) => getComputedStyle(element).cssFloat)).toBe("none");
    }
    expect(await game.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(await game.locator("#passage").evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
    await english.click();
    await expect(game.locator("#passage")).toContainText("Sheriff");
    await expect(game.locator('a[data-passage="west2"]')).toBeVisible();
    expect(await game.evaluate(() => localStorage.getItem("birdlandautosave"))).toBe(save);
    await chinese.click();
    await expect(game.locator('a[data-passage="west2"]')).toHaveText("让大伙儿守法。");
    expect(await game.evaluate(() => localStorage.getItem("birdlandautosave"))).toBe(save);
    await game.reload();
    await expect(game.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(game.locator('#menu a[data-passage="continue"]')).toHaveText("缁х画娓告垙");
    await game.locator('#menu a[data-passage="continue"]').click();
    await expect(game.locator("#passage")).toContainText("璀﹂暱");
    expect(await game.evaluate(() => localStorage.getItem("birdlandautosave"))).toBe(save);
    await game.goto(gamePath);
    await game.locator('#menu a[data-passage="newgame"]').click();
    await expect(game.locator(".intro").first()).toBeVisible();
    expect(await game.evaluate(() => localStorage.getItem("birdlandautosave"))).toBeNull();
    // This choice is revealed by the passage's own script.
    await game.goto(gamePath);
    await game.locator('#menu a[data-passage="chapters"]').click();
    await game.locator('a[data-passage="follow-start"]').click();
    await game.locator('a[data-passage="follow17"]').click();
    await game.locator("#follow17a2link").click();
    await expect(game.locator("#follow17b2link")).toBeVisible();
    await english.click();
    await expect(game.locator("#follow17a2link")).toBeHidden();
    await game.locator("#follow17b2link").click();
    await expect(game.locator("#follow17c2link")).toBeVisible();
    await chinese.click();
    await expect(game.locator("#follow17c2link")).toBeVisible();
    expect(localImageRequests).toEqual([]);
    expect(errors).toEqual([]);
    await writeFile(path.join(output, `game-${viewport.width}-evidence.json`), JSON.stringify({ viewport, cdnImages: images.size,
      localImageRequests, errors, saveRestore: true, restartClearedSave: true, catalogOpenCount: opened,
      boundary: "鐪熷疄鏈湴 HTML/椤甸潰 + 鐪熷疄鍏紑 CDN锛涗粎鐩綍 API 涓哄喕缁撳す鍏凤紝鏈繛鎺ョ湡瀹炰笟鍔″簱鎴栭儴缃插簲鐢ㄣ€? }, null, 2));
  });
}
