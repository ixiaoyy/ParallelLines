import { expect, test, type Page } from "@playwright/test";

import { fixture, TOPIC, USER } from "./fixtures/forum";

test.use({serviceWorkers:"block",locale:"zh-CN"});
const scope = "**/api/v1/topics/201/ai-discussion*";
const key = "forum:discussion:v1:"+USER.id+":201";
const b = (page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const panel = (page:Page)=>page.getByRole("region",{name:"讨论总结"});
const confirm = async (page:Page)=>{
  await b(page,"AI 总结讨论").click();
  await expect(b(page,"确认总结一次")).toBeDisabled();
  await panel(page).getByRole("checkbox").check();
};
const topic = "/topics/201/forum-entry";

async function discussion(page:Page) {
  const app=await fixture(page,"user");
  app.topic.title="末班船要不要晚半小时？";
  app.posts[0].raw_md="周末夜航，大家希望几点收船？";
  app.posts[0].cooked_html="<p>"+app.posts[0].raw_md+"</p>";
  for (const [floor,text] of [[3,"我支持晚半小时，赶完晚班还有船。"],[7,"我担心返程接不上地铁。"]] as const) {
    app.posts.push({...app.posts[0],id:String(300+floor),post_number:floor,raw_md:text,
      cooked_html:"<p>"+text+"</p>",share_url:TOPIC.share_url+"#post-"+floor});
  }
  const control={
    app, posts:[] as Record<string,unknown>[], gets:0, status:200, revision:"a".repeat(64),
    parts:[{start:1,end:7,count:3,fragment:false}],
    hold:undefined as Promise<void>|undefined,
    answer:{
      summary:{text:"大家在讨论周末末班船的时间。",floor:1,post_id:"301",quote:"周末夜航"},
      views:[{text:"延后发船，方便下晚班的人。",floor:3,post_id:"303",quote:"赶完晚班还有船"},
        {text:"也有人担心错过地铁。",floor:7,post_id:"307",quote:"接不上地铁"}],
    },
  };
  await page.route(scope,async route=>{
    const req=route.request();
    if(req.method()==="GET") {
      control.gets++;
      return route.fulfill({json:{data:{topic_id:"201",reader_id:USER.id,revision:control.revision,
        post_count:3,model:"fixture-model",parts:control.parts}}});
    }
    const data=req.postDataJSON();
    control.posts.push(data);
    if (control.hold) await control.hold;
    if (control.status!==200) return route.fulfill({status:control.status,json:{error:{code:"expired"}}});
    return route.fulfill({json:{data:{...control.answer,topic_id:"201",revision:data.revision,part:data.part}}});
  });
  return control;
}

test("真实主题页：确认前只读，摘要与两种观点引用真实楼层，版本撤销即收起",async({page},info)=>{
  const c=await discussion(page);
  await page.goto(topic);
  await expect(b(page,"AI 总结讨论")).toBeVisible();
  expect(c.gets).toBe(0);
  await confirm(page);
  expect(c.posts).toHaveLength(0);
  await page.locator(".topic-detail-hero").screenshot({path:info.outputPath("digest-preview.png")});
  await panel(page).getByRole("button",{name:/^取\s*消$/}).click();
  expect(c.posts).toHaveLength(0);
  await confirm(page);
  await b(page,"确认总结一次").click();
  await expect(panel(page)).toContainText("讨论中的观点");
  await expect(panel(page).getByRole("link")).toHaveCount(3);
  expect(c.posts).toHaveLength(1);
  expect(c.posts[0]).toEqual({confirmed:true,part:0,model:"fixture-model",
    revision:c.revision,request_id:expect.stringMatching(/^[a-f0-9]{32}$/)});
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  await page.locator(".topic-detail-hero").screenshot({path:info.outputPath("digest-result.png")});
  await page.setViewportSize({width:390,height:844});
  expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await panel(page).screenshot({path:info.outputPath("digest-phone.png")});
  await panel(page).getByRole("link",{name:"查看原文 #7"}).click();
  await expect(page).toHaveURL(/#post-7$/);
  await expect(page.locator("#post-7")).toBeInViewport();
  c.revision="b".repeat(64);
  await panel(page).getByRole("link",{name:"查看原文 #3"}).click();
  await expect(panel(page)).not.toContainText("赶完晚班还有船");
  await expect(panel(page)).toContainText("暂时无法核对");
  expect(c.posts).toHaveLength(1);
  expect(c.app.errors).toEqual([]);
});

test("展示期间只读复核，权限变化自动撤下内容，不续费",async({page})=>{
  const c=await discussion(page);
  await page.clock.install();
  await page.goto(topic);
  await confirm(page);
  await b(page,"确认总结一次").click();
  await expect(panel(page)).toContainText("讨论摘要");
  c.revision="b".repeat(64);
  await page.clock.fastForward(21_000);
  await expect(panel(page)).toContainText("暂时无法核对");
  await expect(panel(page)).not.toContainText("晚班");
  expect(c.gets).toBe(2);
  expect(c.posts).toHaveLength(1);
});

test("显式分段、401、刷新、跨窗口等待和人工核账不重复提交",async({page})=>{
  const c=await discussion(page);
  c.parts=[{start:1,end:1,count:1,fragment:false},{start:3,end:7,count:2,fragment:false}];
  let release!:()=>void;
  c.hold=new Promise(resolve=>{release=resolve;});
  c.status=401;
  await page.addInitScript(()=>localStorage.setItem("parallellines.refresh_token","fixture-only"));
  await page.goto(topic);
  await confirm(page);
  await panel(page).getByLabel("选择总结范围").selectOption("1");
  await expect(b(page,"确认总结一次")).toBeDisabled();
  await panel(page).getByRole("checkbox").check();
  await b(page,"确认总结一次").click();
  await expect.poll(()=>c.posts.length).toBe(1);
  expect(c.posts[0].part).toBe(1);
  const peer=await page.context().newPage();
  const other=await discussion(peer);
  await peer.goto(topic);
  await b(peer,"AI 总结讨论").click();
  await panel(peer).getByRole("checkbox").check();
  await b(peer,"结束核对，不重发").click();
  await expect(panel(peer)).toContainText("另一窗口");
  expect(other.posts).toHaveLength(0);
  await peer.close();
  release();
  await expect(panel(page)).toContainText("请先核对本人钱包");
  expect(c.app.requested.some(x=>x.includes("/auth/refresh"))).toBe(false);
  await page.reload();
  await b(page,"AI 总结讨论").click();
  await expect(b(page,"结束核对，不重发")).toBeDisabled();
  await panel(page).getByRole("checkbox").check();
  await b(page,"结束核对，不重发").click();
  await expect(panel(page)).toHaveCount(0);
  expect(c.posts).toHaveLength(1);
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
});

test("访客、私有版块不展示入口；账号切换后撤下结果",async({page})=>{
  await fixture(page);
  await page.goto(topic);
  await expect(page.locator("#post-1")).toBeVisible();
  await expect(b(page,"AI 总结讨论")).toHaveCount(0);
  const c=await discussion(page);
  c.app.topic.board_visibility="private";
  await page.reload();
  await expect(page.locator("#post-1")).toBeVisible();
  await expect(b(page,"AI 总结讨论")).toHaveCount(0);
  c.app.topic.board_visibility="public";
  await page.reload();
  await confirm(page);
  await b(page,"确认总结一次").click();
  await expect(panel(page)).toContainText("讨论摘要");
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","another-fixture");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(panel(page)).toHaveCount(0);
  expect(c.posts).toHaveLength(1);
});
