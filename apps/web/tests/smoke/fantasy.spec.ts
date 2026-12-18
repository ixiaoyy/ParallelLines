import { expect, test, type Page } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai", serviceWorkers: "block", reducedMotion: "reduce" });

const modes = {
  blind: "人生盲盒", fortune: "今日命运", soul: "灵魂动物", alternate: "平行人格",
  rebirth: "异世界转生", ideal: "理想人生", guardian: "专属守护灵", dream: "梦境具象化",
};
const decks = {
  soul: [
    ["林间小路突然断了，你会？", "钻进灌木探路", "等同伴一起走", "爬到高处看全貌", "沿溪慢慢绕行"],
    ["小屋里只剩一盏灯，你会把它放在哪？", "带出门去探险", "挂门口给人指路"],
    ["捡到一枚会说话的贝壳，你最想问？", "远方有什么", "你在等谁"],
  ],
  alternate: [
    ["末班列车多停了一站，你会？", "第一个下车", "问问身旁的旅人"],
    ["如果能给过去的自己寄一样东西？", "单程船票", "一盒热饭"],
    ["午夜，全城的灯都熄了。你先做什么？", "出发寻找光源", "点蜡烛召集邻居"],
  ],
  rebirth: [
    ["降生的世界", "浮空群岛", "海底王城", "机械荒原", "永夜森林"],
    ["种族", "翼人", "龙裔", "木精灵", "发条人偶"],
    ["天赋", "折叠空间", "唤醒古树", "驱使星火", "倒转沙漏"],
  ],
  ideal: [
    ["住在哪儿", "海边白屋", "山中木屋", "城市阁楼", "田间小院"],
    ["做什么工作", "面包师", "插画师", "花艺师", "旧书店主"],
    ["最想留给自己的时光", "清晨骑车买菜", "午后和猫打盹", "黄昏约朋友聚餐", "深夜独自看星星"],
  ],
  guardian: [
    ["守护元素", "潮汐", "火焰", "风", "大地"],
    ["诞生的季节", "春天", "夏天", "秋天", "冬天"],
    ["灵光的颜色", "琥珀金", "月光银", "苔藓绿", "星云紫"],
  ],
};

/** 只拦截本站业务接口，记录报价和生成请求；不连接服务商。 */
async function setup(page: Page) {
  const state = await fixture(page, "user");
  const requests: Record<string, unknown>[] = [];
  const quotes: string[] = [];
  const day = await page.evaluate(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date()));
  const image = await page.evaluate(() => document.createElement("canvas").toDataURL("image/png"));
  await page.route("**/parallel-life/fantasy/questions?*", route => {
    const mode = new URL(route.request().url()).searchParams.get("mode") as keyof typeof decks;
    return route.fulfill({ json: { data: decks[mode].map(([title, ...options]) => ({ title, options })) } });
  });
  await page.route("**/parallel-life/quote?fantasy=*", route => {
    quotes.push(new URL(route.request().url()).searchParams.get("fantasy")!);
    expect(route.request().postDataJSON()).toEqual({});
    return route.fulfill({ json: { data: { quote_id: "a".repeat(32), owner: USER.id, quota: 320 } } });
  });
  await page.route("**/parallel-life/render", route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const card = body.mode === "dream" ? null : {
      universe: "0321", name: "小满", job: "梦境放映师", home: "云端车站", species: "银狐",
      gift: "收集月光", motto: "迷路也是发现新路。", story: "一卷没放完的梦。", next_scenes: ["穿过银幕", "倒放胶片"],
    };
    return route.fulfill({ json: { data: { day, card, image } } });
  });
  return { state, quotes, requests };
}

test("卡包分开，八种幻想从选择到拆包不传图片，当日复看不重新询价", async ({ page }, info) => {
  const { state, quotes, requests } = await setup(page);
  await page.goto("/parallel-life");
  const dialog = page.locator("dialog");
  const create = dialog.getByText("生成 1 张 · 预计 320 额度");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(page.getByRole("button", { name: /幻想卡包/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("随机穿越", { exact: true })).toHaveCount(0);
  await expect(page.getByText("猫化的我")).toHaveCount(0);
  for (const width of [1280, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByText("猜猜我的长相")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ fullPage: true, path: info.outputPath("fantasy-" + width + ".png") });
  }
  await page.getByRole("button", { name: /照片卡包/ }).click();
  await expect(page.getByText("人生盲盒", { exact: true })).toHaveCount(0);
  await expect(page.getByText("猜猜我的长相")).toHaveCount(0);
  await expect(page.locator(".life-list button")).toHaveCount(39);
  await page.screenshot({ path: info.outputPath("photos.png") });
  await page.getByRole("button", { name: /幻想卡包/ }).click();

  for (const [mode, title] of Object.entries(modes)) {
    await page.getByRole("button", { name: new RegExp(title) }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("input[type=file]")).toHaveCount(0);
    const rows = decks[mode as keyof typeof decks];
    if (rows) {
      if (mode === "rebirth") await dialog.getByText("全部随机", { exact: true }).click();
      if (mode === "soul") {
        await button("等同伴一起走").click();
        await dialog.getByText("上一题", { exact: true }).click();
        await dialog.screenshot({ path: info.outputPath("soul.png") });
      }
      for (const row of rows) await button(row[1]).click();
      if (mode === "ideal" || mode === "rebirth") {
        await dialog.screenshot({ path: info.outputPath(mode + ".png") });
      }
    }
    if (mode === "dream") {
      await expect(create).toBeDisabled();
      await dialog.locator("textarea").fill("冰箱里开着海棠花");
    }
    await expect(create).toBeEnabled();
    expect(requests).toHaveLength(quotes.length - 1);
    await create.click();
    await expect(dialog.locator(".foil-title")).toHaveText(title);
    const body = requests.at(-1)!;
    expect(body.mode).toBe(mode);
    if (rows) expect(body.choices).toEqual(rows.map(row => row[1]));
    if (mode === "dream") expect(body.idea).toBe("冰箱里开着海棠花");
    if (mode === "blind") {
      await dialog.screenshot({ path: info.outputPath("blind.png") });
      await dialog.locator(".foil-open").click();
      await expect(dialog.locator(".foil-title")).toContainText("小满");
      await button("查看作品").click();
      await dialog.getByText("收藏", { exact: true }).click();
    } else await button("直接看图").click();
    await button("关闭").click();
  }
  await page.reload();
  await page.getByRole("button", { name: /今日命运/ }).click();
  await expect(dialog).toContainText("小满");
  await button("关闭").click();
  await page.getByText("我的图鉴").click();
  await expect(page.locator(".life-tile")).toHaveCount(8);
  // 重新从图鉴打开，验证保存的三项配置可续写，无需重答或提交成片。
  await page.locator(".life-tile").filter({ hasText: "专属守护灵" }).click();
  await expect(dialog).toContainText("专属守护灵 · 平行宇宙");
  expect(quotes).toEqual(Object.keys(modes));
  await button("续写人生").click();
  await dialog.locator("textarea").fill("一起飞过沉睡的海港");
  await create.click();
  await button("直接看图").click();
  expect(requests.at(-1)).toMatchObject({
    mode: "guardian", choices: ["潮汐", "春天", "琥珀金"], scene: "一起飞过沉睡的海港",
  });
  await button("关闭").click();
  await page.getByText("我的收藏").click();
  await page.locator(".life-tile").click();
  expect(quotes).toEqual([...Object.keys(modes), "guardian"]);
  await button("续写人生").click();
  await button("穿过银幕").click();
  await create.click();
  await button("直接看图").click();
  expect(requests.at(-1)).toMatchObject({ mode: "blind", scene: "穿过银幕", universe: "0321" });
  expect(requests).toHaveLength(10);
  for (const body of requests) expect(body).not.toHaveProperty("image");
  expect(JSON.stringify(requests)).not.toMatch(/data:image|reference|jpeg/);
  expect(state.errors).toEqual([]);
});

test("梦境同款只公开成片和入口，续写不泄露原文", async ({ page }) => {
  const { quotes, requests } = await setup(page);
  let journal: Record<string, unknown> | undefined;
  await page.route("**/api/v1/uploads", route => route.fulfill({
    json: { data: { url: "/uploads/123/content", is_image: true } },
  }));
  await page.route("**/api/v1/space/journals", route => {
    journal = route.request().postDataJSON();
    return route.fulfill({ json: { data: { id: "21", user_id: USER.id } } });
  });
  await page.goto("/parallel-life#play=dream&idea=private&scene=hidden");
  const dialog = page.locator("dialog");
  const create = dialog.getByText("生成 1 张 · 预计 320 额度");
  await expect(dialog.locator("textarea")).toHaveValue("");
  await dialog.locator("textarea").fill("青色的小岛");
  await create.click();
  await dialog.getByText("直接看图").click();
  await dialog.locator(".life-close").click();
  await page.reload();
  await page.getByText("我的图鉴").click();
  await page.locator(".life-tile").click();
  await dialog.getByText("续写人生").click();
  await dialog.locator("textarea").fill("红色的树");
  await create.click();
  await dialog.getByText("直接看图").click();
  await dialog.getByText("圈子", { exact: true }).click();
  expect(journal).toBeUndefined();
  await dialog.getByText("确认公开发布").click();
  await expect(dialog).toContainText("已发布到圈子");
  expect(journal?.content).toBe("平行人生 · 梦境具象化（AI 创作）\nhttps://pingxingxian.space/parallel-life#play=dream");
  expect(quotes).toEqual(["dream", "dream"]);
  expect(requests.at(-1)).toEqual({
    mode: "dream", quote_id: "a".repeat(32), idea: "青色的小岛", scene: "红色的树",
  });
  await page.route("**/api/v1/space/feed?*", route => route.fulfill({ json: { data: [{
    ...journal, id: "21", user_id: USER.id, author: USER, created_at: "2026-12-14T08:00:00Z",
    updated_at: "2026-12-14T08:00:00Z", title: "", likes_count: 0, is_locked: false,
  }], meta: { next_cursor: null, following_author_ids: [] } } }));
  await page.goto("/space?view=feed");
  await expect(page.getByText("玩同款 · 无需照片", { exact: false })).toHaveAttribute("href", /#play=dream$/);
});
