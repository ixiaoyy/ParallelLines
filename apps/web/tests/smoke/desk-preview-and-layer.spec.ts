import { expect, test, type Locator, type Page } from "@playwright/test";

// 本地工作台构建预览；设置 DESK_TEST_BROWSER=msedge 可在 Edge 复查。
const origin = process.env.DESK_TEST_ORIGIN || "http://127.0.0.1:15228";
test.use({
  baseURL: origin,
  channel: process.env.DESK_TEST_BROWSER || undefined,
  locale: "zh-CN",
  serviceWorkers: "block",
});

async function openDesk(page: Page) {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === "fonts.googleapis.com") {
      return route.fulfill({ contentType: "text/css", body: "" });
    }
    return route.abort();
  });
  await page.goto("/desk/");
  return page.getByRole("button", { name: "添加组件", exact: true });
}

function previewSize(card: Locator) {
  return card.evaluate(el => ({
    width: Number.parseFloat((el as HTMLElement).style.width),
    height: Number.parseFloat((el as HTMLElement).style.height),
  }));
}

test("栅格和固定预览中的宽高独立变化，超出区域可以滚动", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const add = await openDesk(page);
  await add.click();
  const gallery = page.getByRole("dialog", { name: "添加组件" });
  await gallery.getByRole("button", { name: /备忘清单/ }).click();
  const stage = gallery.getByRole("region", { name: "组件尺寸预览，可滚动查看" });
  const card = stage.locator(".preview-card-shell");
  const w = gallery.getByRole("spinbutton", { name: "宽度" });
  const h = gallery.getByRole("spinbutton", { name: "高度" });
  await w.fill("5");
  await h.fill("6");
  await expect.poll(async () => (await previewSize(card)).height).toBeGreaterThan(0);
  const start = await previewSize(card);
  await h.fill("7");
  await expect.poll(async () => (await previewSize(card)).height).toBeGreaterThan(start.height);
  expect((await previewSize(card)).width).toBe(start.width);
  await expect(w).toHaveValue("5");

  await h.fill("12");
  await expect.poll(() => stage.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
  expect((await previewSize(card)).width).toBe(start.width);
  await stage.focus();
  await page.keyboard.press("End");
  await expect.poll(() => stage.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("desk-preview-scroll.png"), animations: "disabled" });

  await gallery.getByRole("button", { name: "固定", exact: true }).click();
  await w.fill("320");
  await h.fill("220");
  const fixed = await previewSize(card);
  await w.fill("420");
  await expect.poll(async () => (await previewSize(card)).width).toBeGreaterThan(fixed.width);
  expect((await previewSize(card)).height).toBe(fixed.height);
});

test("高层级固定组件不能遮挡窄屏工具栏，弹窗仍覆盖工具栏", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const add = await openDesk(page);
  await expect(add).toBeVisible();
  // 用当前预设作测试底稿，只在隔离的浏览器上下文写入一个固定组件。
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem("config"))).toBe(true);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("config")!);
    state.affix = [...(state.affix || []), {
      i: "toolbar-layer-check", customId: "toolbar-layer-check", material: "Empty", position: 2,
      affixInfo: { mode: 2, x: 0, y: 0 }, x: 0, y: 0, w: 240, h: 80, zIndex: 9999,
      borderRadius: 8, background: "rgba(0,0,0,0.2)", backgroundFilter: "brightness(1)",
      componentSetting: { customText: "固定组件", position: 5, textFontSize: 14, textColor: "#d8d8d8", padding: 10 },
    }];
    localStorage.setItem("config", JSON.stringify(state));
  });
  await page.reload();
  const widget = page.locator("#toolbar-layer-check");
  await expect(widget).toBeVisible();
  const pointHits = (element: Locator) => element.evaluate(el => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { widget: !!hit?.closest("#toolbar-layer-check"), button: el.contains(hit) };
  });
  const box = await add.boundingBox(), fixed = await widget.boundingBox();
  if (!box || !fixed) throw new Error("缺少测试目标的布局框");
  expect(box.x + box.width / 2).toBeGreaterThan(fixed.x);
  expect(box.y + box.height / 2).toBeLessThan(fixed.y + fixed.height);
  await expect.poll(() => pointHits(add)).toEqual({ widget: false, button: true });
  await add.click();
  const gallery = page.getByRole("dialog", { name: "添加组件" });
  await expect(gallery).toBeVisible();
  await expect.poll(() => pointHits(add)).toEqual({ widget: false, button: false });
  await page.screenshot({ path: info.outputPath("desk-toolbar-layer.png"), animations: "disabled" });
  await gallery.getByRole("button", { name: "关闭", exact: true }).click();
  await expect.poll(() => pointHits(add)).toEqual({ widget: false, button: true });
});
