import { expect, test, type Page } from "@playwright/test";

import { fixture, USER } from "./fixtures/forum";

test.use({serviceWorkers:"block",locale:"zh-CN"});
const question="平行线有哪些适合和朋友一起玩的网页游戏？";
const game={id:"3",name:"灯塔远航",category:"航海",kind:"external",
  url:"https://game.invalid/demo",description:"多人联机协作驾驶。",average_score:4,rating_count:2};
const sources=[
  {post_id:"301",topic_id:"201",slug:"forum-entry",title:"灯塔远航初体验",floor:1,accepted:false,
    excerpt:"灯塔远航适合慢慢玩。"},
  {post_id:"401",topic_id:"202",slug:"sail",title:"航海日记",floor:1,accepted:false,
    excerpt:"灯塔远航转向有点难。"},
];
const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});

/** 只替代搜索接口，复用真实圈子页面。校验模型请求不携带网址、评分或帖子正文。 */
async function search(page:Page,withPosts=true) {
  const app=await fixture(page,"user");
  const state={version:"b".repeat(64),checks:0,calls:0,open:0};
  const posts=withPosts?sources:[];
  const query={games:true,question};
  await page.route(game.url,route=>{
    state.open++;
    return route.fulfill({contentType:"text/plain",body:"isolated game"});
  });
  await page.route("**/api/v1/search/ai-*",route=>{
    const req=route.request(), body=req.postDataJSON();
    const send=(data:unknown)=>route.fulfill({json:{data}});
    if (req.url().endsWith("/ai-sources")) {
      expect(body).toEqual(query);
      return send({reader_id:USER.id,model:withPosts?"test":null,revision:state.version,
        games:[game],sources:posts});
    }
    expect(body.selection??body).toEqual({query,game_ids:["3"],post_ids:posts.map(p=>p.post_id)});
    if (req.url().endsWith("/ai-check")) {
      state.checks++;
      return send(state.version);
    }
    state.calls++;
    return send({revision:state.version,claims:[
      {game_id:"3",kind:"opinion",text:game.name,citations:[
        {post_id:"301",quote:"适合慢慢玩"},{post_id:"401",quote:"转向有点难"},
      ]},
    ]});
  });
  await page.goto("/search");
  await button(page,"找游戏").click();
  const panel=page.getByRole("region",{name:"跨帖问答",exact:true});
  await panel.getByRole("textbox").fill(question);
  await button(page,"免费查找游戏和讨论").click();
  await expect(panel).toContainText("玩家评分 4.0/5 · 2 人");
  expect(state.calls).toBe(0);
  expect(app.errors).toEqual([]);
  return {panel,state,app};
}

test("游戏目录与玩家原文分开，授权只提交一次，目录撤下时拦住跳转",async({page},info)=>{
  const {panel,state,app}=await search(page);
  await expect(panel).toContainText("多人联机协作驾驶");
  await expect(panel).toContainText("玩家讨论");
  await expect(button(page,"生成一次回答")).toBeDisabled();
  await page.locator(".forum-answers").screenshot({path:info.outputPath("game-source.png")});
  await panel.getByRole("checkbox").check();
  await button(page,"生成一次回答").click();
  await expect(panel).toContainText("AI 推荐");
  await expect(panel.locator(".answers-point a")).toHaveCount(2);
  await expect(panel.locator(".answers-point a").last()).toHaveAttribute("href","/topics/202/sail#post-1");
  await page.setViewportSize({width:390,height:850});
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator(".forum-answers").screenshot({path:info.outputPath("game-phone.png")});
  state.version="c".repeat(64);
  await button(page,"前往外站").click();
  await expect(panel).toContainText("暂时无法核对");
  await expect(panel).not.toContainText("转向有点难");
  expect(state.open).toBe(0);
  expect(state.calls).toBe(1);
  expect(app.errors).toEqual([]);
});

test("没有讨论仍可免费核验游戏入口，不出现消费按钮",async({page})=>{
  const {state,panel}=await search(page,false);
  await expect(panel.getByRole("checkbox")).toHaveCount(0);
  await expect(button(page,"生成一次回答")).toHaveCount(0);
  await button(page,"前往外站").click();
  await expect(page).toHaveURL(game.url);
  expect(state.checks).toBeGreaterThan(0);
  expect(state.open).toBe(1);
  expect(state.calls).toBe(0);
});
