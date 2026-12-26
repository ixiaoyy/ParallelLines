import { expect, test } from "@playwright/test";

import { fixture, TOPIC, USER } from "./fixtures/forum";

// 使用启用统一登录、VITE_UNIFIED_MAIN_ORIGIN=http://127.0.0.1:4183 的圈子构建。
// 主站页面和服务端仅由路由替身提供，运行真实的子站回调、兑换和提交前续期。
test.use({serviceWorkers:"block",locale:"zh-CN"});
test("统一登录在总结前换取短凭据，续期换号时不提交",async({page})=>{
  test.skip(process.env.PLAYWRIGHT_FORUM_UNIFIED!=="true","仅用于统一登录隔离构建");
  const state=await fixture(page);
  const main="http://127.0.0.1:4183";
  const origin=new URL(process.env.PLAYWRIGHT_BASE_URL!).origin;
  const identity={authenticated:true,subject:USER.id,auth_epoch:"a".repeat(32)};
  let exchanges=0,change=false;
  const requests:string[]=[];
  await page.route(main+"/auth/unified/state?*",route=>route.fulfill({
    contentType:"text/html",
    body:'<script>parent.postMessage({...'+JSON.stringify(identity)+
      ',type:"pl:unified-session",version:1,available:true,request_id:new URL(location.href).searchParams.get("request_id")},'+
      JSON.stringify(origin)+');</script>',
  }));
  await page.route(main+"/auth/unified?*",async route=>{
    const params=new URL(route.request().url()).searchParams;
    expect(params.get("client_id")).toBe("parallellines-circle");
    expect(params.get("silent")).toBe("1");
    expect(params.get("redirect_uri")).toBe(origin+"/auth/unified/callback");
    const callback=new URL("/auth/unified/callback",origin);
    callback.search=new URLSearchParams({code:"c".repeat(64),state:params.get("state")!}).toString();
    return route.fulfill({status:302,headers:{Location:callback.href}});
  });
  await page.route("**/api/v1/auth/unified/exchange",route=>{
    exchanges++;
    const next=change?{authenticated:true,subject:"102",auth_epoch:"b".repeat(32)}:identity;
    return route.fulfill({json:{data:{...next,access_token:"fixture-"+exchanges,token_type:"bearer",
      session_id:"test-session",expires_in:300,user:{...USER,id:next.subject}}}});
  });
  await page.route("**/api/v1/topics/201/ai-discussion*",route=>{
    const req=route.request();
    const base={topic_id:"201",revision:"c".repeat(64)};
    if (req.method()==="GET") return route.fulfill({json:{data:{...base,reader_id:USER.id,model:"test",
      post_count:1,parts:[{start:1,end:1,count:1,fragment:false}]}}});
    requests.push(req.headers().authorization);
    return route.fulfill({json:{data:{...base,part:0,summary:{floor:1,post_id:"301",text:"入口已恢复",quote:"固定正文"},views:[]}}});
  });
  await page.goto(TOPIC.share_url);
  const b=(name:string)=>page.getByRole("button",{name,exact:true});
  const body=page.getByRole("region",{name:"讨论总结"});
  async function commit() {
    await expect(b("AI 总结讨论")).toBeVisible();
    await b("AI 总结讨论").click();
    await body.getByRole("checkbox").check();
    await b("确认总结一次").click();
  }
  await commit();
  await expect(body).toContainText("入口已恢复");
  expect(exchanges).toBe(2);
  expect(requests).toEqual(["Bearer fixture-2"]);
  await b("收起总结").click();
  change=true;
  await commit();
  await expect(body).toContainText("暂时无法核对");
  expect(exchanges).toBe(3);
  expect(requests).toHaveLength(1);
  expect(state.errors).toEqual([]);
});
