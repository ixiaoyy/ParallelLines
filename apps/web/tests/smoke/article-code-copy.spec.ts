import { expect, test, type Locator, type Page } from "@playwright/test";

import { fixture, TOPIC } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const first = "  if (a < b && b > 0) {\n\tprint(\"<标签>\");\n  }  \n";
const second = "\n    id = \"" + "0123456789".repeat(34) + "\"\n\n    return id  ";
const reply = "   A & B\n\t<这是纯文本>  \n";

/** 在应用启动前替换剪贴板；所有写入及拒绝均留在模拟页面中，不授予系统剪贴板权限。 */
async function mockClipboard(page: Page) {
  await page.addInitScript(() => {
    const copied: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(value: string) {
          const data = document.documentElement.dataset;
          if (data.denyCopy) throw new DOMException("No clipboard access", "NotAllowedError");
          copied.push(value);
          data.testCopies = JSON.stringify(copied);
        },
      },
    });
    // 即使以后新增传统复制降级路径，也不能触及真实剪贴板。
    document.addEventListener("copy", event => event.preventDefault(), true);
  });
}

/** 逐字符比较，包括起始缩进、空行及末尾空格，按钮和状态文案均不得写入代码。 */
async function expectPristine(original: Locator, response: Locator) {
  expect(await original.locator(".markdown-body pre").allTextContents()).toEqual([first, second]);
  expect(await response.locator(".markdown-body pre").allTextContents()).toEqual([reply]);
}

for (const width of [320, 1366]) {
  test(`长文代码复制 ${width}px：每楼独立编号，保留原文，拒绝后可重试，更多菜单复制首段`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const state = await fixture(page);
    await mockClipboard(page);
    const post = state.posts[0]!;
    post.raw_md = [first, second].map(text => "```\n" + text + "\n```").join("\n\n");
    post.cooked_html = [
      "<p>行内 <code>示意</code> 不占用编号。</p>",
      "<pre><code>  if (a &lt; b &amp;&amp; b &gt; 0) {\n\tprint(&quot;&lt;标签&gt;&quot;);\n  }  \n</code></pre>",
      "<p>下一段是长行代码。</p>",
      "<pre><code>" + second + "</code></pre>",
    ].join("");
    state.topic.reply_count = 1;
    state.posts.push({
      ...post, id: "302", post_number: 2, raw_md: reply, share_url: TOPIC.share_url + "#post-2",
      cooked_html: "<pre>   A &amp; B\n\t&lt;这是纯文本&gt;  \n</pre>",
    });
    await page.goto(TOPIC.share_url);
    const original = page.locator("#post-1");
    const response = page.locator("#post-2");
    const firstButton = original.getByRole("button", { name: "复制第 1 段代码", exact: true });
    const secondButton = original.getByRole("button", { name: "复制第 2 段代码", exact: true });
    const replyButton = response.getByRole("button", { name: "复制第 1 段代码", exact: true });
    await expect(firstButton).toBeVisible();
    await expect(secondButton).toBeVisible();
    await expect(replyButton).toBeVisible();
    await expect(original.getByRole("button", { name: /^复制第 \d+ 段代码$/ })).toHaveCount(2);
    await expect(response.getByRole("button", { name: /^复制第 \d+ 段代码$/ })).toHaveCount(1);
    await expectPristine(original, response);
    const start = page.url();
    const copies = () => page.evaluate(() => JSON.parse(document.documentElement.dataset.testCopies ?? "[]"));
    await secondButton.click();
    await expect.poll(copies).toEqual([second]);

    await page.evaluate(() => { document.documentElement.dataset.denyCopy = "yes"; });
    await firstButton.click();
    const notice = original.getByText("无法访问剪贴板，请手动复制", { exact: true });
    await expect(notice).toBeVisible();
    await expect(notice).toBeInViewport();
    await expect(page).toHaveURL(start);
    expect(await copies()).toEqual([second]);
    await expectPristine(original, response);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(await original.locator(".markdown-body pre").last().evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1;
    })).toBe(true);
    await page.screenshot({ path: info.outputPath(`copy-denied-${width}.png`) });
    await page.evaluate(() => { delete document.documentElement.dataset.denyCopy; });
    await firstButton.press("Enter");
    await expect.poll(copies).toEqual([second, first]);
    await replyButton.click();
    await expect.poll(copies).toEqual([second, first, reply]);

    await original.locator(".post-more summary").click();
    await original.getByRole("button", { name: "复制第一段代码", exact: true }).click();
    await response.locator(".post-more summary").click();
    await response.getByRole("button", { name: "复制代码", exact: true }).click();
    await expect.poll(copies).toEqual([second, first, reply, first, reply]);
    await expectPristine(original, response);
    await expect(page).toHaveURL(start);
    expect(state.writes).toEqual([]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}
