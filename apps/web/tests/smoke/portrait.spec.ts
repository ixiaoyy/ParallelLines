import { expect, test } from "@playwright/test";
import type { ApiSchema } from "../../src/shared/api/generated";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai", serviceWorkers: "block" });

const deck: ApiSchema<"PortraitDeck"> = {
  owner: USER.id, limit: 18, known: { texture: "直发" },
  questions: [
    { key: "gender", slot: "gender", title: "你的性别是？", options: ["男", "女", "非二元", "其他"], when: {} },
    { key: "region", slot: "region", title: "你觉得自己来自哪里？",
      options: ["东亚", "东南亚", "南亚", "中亚", "西亚", "欧洲", "非洲", "北美", "拉丁美洲及加勒比", "大洋洲"], when: {} },
    { key: "men", slot: "hair", title: "平时最常留哪种发型？", options: ["露额短发", "寸头"], when: { gender: ["男"] } },
    { key: "texture", slot: "texture", title: "头发呢？", options: ["直发", "微卷或波浪"], when: { hair: ["露额短发"] } },
    { key: "glasses", slot: "glasses", title: "平时出门，你更常戴哪一种？",
      options: ["框架眼镜", "隐形眼镜", "不戴眼镜"], when: {} },
    { key: "frame", slot: "frame", title: "最常戴的镜框是哪种？", options: ["透明框", "无框"], when: { glasses: ["框架眼镜"] } },
  ],
};

for (const width of [390, 1280]) {
  test("无照片画像：按答案改题、一次确认、私密反馈 " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 820 });
    const state = await fixture(page, "user");
    const requests: Record<string, unknown>[] = [];
    let quotes = 0;
    let published: Record<string, unknown> | undefined;
    await page.route("**/api/v1/uploads", route => route.fulfill({
      json: { data: { url: "/uploads/123/content", is_image: true } },
    }));
    await page.route("**/api/v1/space/journals", route => {
      published = route.request().postDataJSON();
      return route.fulfill({ json: { data: { id: "27", user_id: USER.id } } });
    });
    await page.route("**/api/v1/parallel-life/portrait/questions", route => route.fulfill({ json: { data: deck } }));
    await page.route("**/api/v1/parallel-life/quote?portrait=true", route => {
      quotes++;
      expect(route.request().postDataJSON()).toEqual({});
      return route.fulfill({ json: { data: { owner: USER.id, quota: 320, quote_id: "a".repeat(32) } } });
    });
    await page.route("**/api/v1/parallel-life/render", async route => {
      requests.push(route.request().postDataJSON());
      const image = await page.evaluate(() => document.createElement("canvas").toDataURL());
      return route.fulfill({ json: { data: { image, day: "2026-12-15", card: null } } });
    });
    await page.goto("/parallel-life");
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await page.getByText("猜猜我的长相", { exact: false }).first().click();
    await expect(page.locator("dialog input[type=file]")).toHaveCount(0);
    await click("男");
    await click("东亚");
    await click("欧洲");
    await page.locator("dialog").screenshot({ path: info.outputPath("region.png") });
    await click("下一题");
    await click("露额短发");
    await click("框架眼镜");
    await click("上一题");
    await click("不戴眼镜");
    const generate = page.getByText("生成画像 · 预计 320 额度");
    await expect(generate).toBeEnabled();
    await expect(page.getByText("来自个人简介：直发")).toBeVisible();
    await page.locator("dialog summary").click();
    await page.locator(".portrait-answers button", { hasText: "露额短发" }).click();
    await click("寸头");
    await expect(generate).toBeEnabled();
    await expect(page.getByText("来自个人简介：直发")).toHaveCount(0);
    expect(requests).toHaveLength(0);
    const review = page.locator("dialog textarea");
    if (width === 390) await review.fill("慢热");
    await page.locator("dialog").screenshot({ path: info.outputPath("confirm.png") });
    await generate.click();
    await click("有点像");
    await page.locator("dialog summary").click();
    await click("眉眼猜中");
    await click("鼻子猜偏");
    await page.getByText("圈子", { exact: true }).click();
    expect(published).toBeUndefined();
    await click("确认公开发布");
    await expect(page.getByText("已发布到圈子")).toBeVisible();
    expect(published?.content).toBe("平行人生 · 猜猜我的长相（AI 创作）\nhttps://pingxingxian.space/parallel-life#play=portrait");
    expect(JSON.stringify(published)).not.toMatch(/慢热|猜偏|猜中|有点像|东亚|寸头/);
    await click("关闭");
    await page.getByText("我的图鉴", { exact: true }).click();
    await page.locator(".life-tile").click();
    for (const key of ["有点像", "眉眼猜中", "鼻子猜偏"]) {
      if (key === "眉眼猜中") await page.locator("dialog summary").click();
      await expect(page.getByRole("button", { name: key })).toHaveAttribute("aria-pressed", "true");
    }
    await expect(page.locator("dialog")).not.toContainText("慢热");
    expect(quotes).toBe(1);
    expect(requests).toEqual([{
      mode: "portrait", quote_id: "a".repeat(32),
      answers: { gender: ["男"], region: ["东亚", "欧洲"], men: ["寸头"], glasses: ["不戴眼镜"] },
      ...(width === 390 ? { self_review: "慢热" } : {}),
    }]);
    await click("再猜一次");
    await click("跳过");
    await click("跳过");
    await expect(page.getByText("还没有可用的线索")).toBeVisible();
    expect(quotes).toBe(1);
    expect(state.errors).toEqual([]);
  });
}
