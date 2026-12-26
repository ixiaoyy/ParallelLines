import { expect, test } from "@playwright/test";

import { admin, setup } from "./fixture";

test("投稿依据只按需读取；失效可重查，不能替管理员决定",async({page},info)=>{
  const state=await setup(page,"admin");
  let reads=0;
  const item={id:"80",name:"星海漫游",category:"旧版冒险",source:"hidden",same_name:true,address:"same"};
  await page.route("**/api/v1/admin/catalog/submissions/15/evidence",route=>{
    expect(route.request().method()).toBe("GET");
    reads++;
    if (reads===1) return route.fulfill({status:404,json:{error:{code:"not_found"}}});
    return route.fulfill({json:{data:{submission_id:"15",matches:reads===2?[
      item,{...item,id:"127",source:"pending",address:"route",name:"星海漫游 2",same_name:false},
    ]:[]}}});
  });
  await page.goto(admin+"/games/submissions");
  const check=page.getByRole("button",{name:"核对重复投稿"});
  const panel=page.getByRole("region",{name:"审核依据"});
  await expect(check).toBeVisible();
  expect(reads).toBe(0);
  await check.click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel).not.toContainText("未匹配到");
  await panel.getByRole("button",{name:"重新加载"}).click();
  await expect(panel).toContainText("隐藏目录 #80");
  await expect(panel).toContainText("其他待审 #127");
  await expect(panel).toContainText("路径相同，参数或锚点不同");
  await expect(panel.getByRole("link")).toHaveCount(0);
  const card=page.locator(".catalog-admin__submission");
  await card.screenshot({path:info.outputPath("review.png")});
  await page.setViewportSize({width:390,height:850});
  await expect(page.locator("#admin-console-navigation")).not.toBeInViewport();
  await card.screenshot({path:info.outputPath("review-phone.png")});
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await panel.getByRole("button",{name:/^收\s*起$/}).click();
  await check.click();
  await expect(panel).toContainText("未匹配到");
  expect(state.writes).toBe(0);
  await page.getByRole("button",{name:"通过 星海漫游 的投稿"}).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(()=>state.approved).toBe(true);
  expect(state.writes).toBe(1);
  expect(state.errors).toEqual([]);
});
