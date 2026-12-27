import { test, expect } from "@playwright/test";
import { admin, setup } from "./fixture";

test("什么动静自动发布只允许启停并展示日批次回执", async ({page}, info) => {
  await setup(page, "admin");
  const key = "dongjing_auto_publish";
  const now = "2026-12-23T10:08:00+08:00";
  const ticket = {id:"72", task:key, batch:"2026-12-23", action:"publish", status:"succeeded",
    created_at:now, finished_at:now, receipt:{result:"succeeded",count:4}};
  let version = 1;
  await page.route("**/api/v1/admin/automation/tasks**", async route => {
    const req = route.request();
    if (req.method() !== "GET") {
      expect(req.method()).toBe("PUT");
      expect(req.url()).toContain("/" + key + "/slots");
      expect(req.postDataJSON()).toEqual({slots:version === 1 ? [] : ["10:00"], version});
      return route.fulfill({json:{data:++version}});
    }
    const live = version !== 2;
    const item = {key, label:"什么动静 · 自动发布",group:"内容采集",mode:"offline",owner:"本机 Codex",
      entry:"scripts.dongjing_daily", controlled:true, version, ticket, actions:[],
      schedule:live ? "每天一次" : "已暂停", slots:live ? ["10:00"] : [],
      note:"按北京时间每天最多执行一次。排除隐私风险和重复来源，合格原截图直接发布。"};
    const data = req.url().endsWith("/tickets") ? [ticket] : {items:[item],slots:["10:00"],enabled:true,generated_at:now};
    return route.fulfill({json:{data}});
  });
  await page.goto(admin+"/automation/tasks?task="+key);
  const detail = page.locator(".task-detail");
  await expect(detail).toContainText("每天一次");
  await expect(detail).toContainText("晚到当天仍可执行");
  await expect(detail.locator("article")).toContainText("4 条");
  await expect(detail.getByText("业务批次")).toHaveCount(0);
  await detail.screenshot({path:info.outputPath("daily.png"),animations:"disabled"});
  for (const action of ["暂停自动发布","启用自动发布"]) {
    page.once("dialog",d=>d.accept());
    await detail.getByRole("button",{name:action}).click();
    await expect(detail.getByRole("status")).toHaveText(action.startsWith("暂停") ? "已暂停" : "已启用");
  }
  await expect(detail.getByRole("button",{name:"暂停自动发布"})).toBeVisible();
  expect(version).toBe(3);
});

test("原任务总览分清观测、暂停、交接；筛选与取消不执行", async ({page}, info) => {
  const state = await setup(page,"admin");
  const now = "2026-12-21T18:53:00+08:00";
  const slots = ["10:00","14:00","18:00"];
  const items = ["微博热搜快照","科技资讯","体坛快讯","热搜话题","每日读书","海外动态"].map((name,i) => ({
    key:"circle_"+["weibo_snapshot","news","sports","hot_search","reading","overseas"][i], label:name,
    group:"内容采集", mode:"channel", owner:"圈子执行器", schedule:slots.join(" / "),source:"community",
    entry:"community_content_slot", task:"community_content_slot", controlled:true, version:1, slots,
    note:"OpenAI 和 Google 官方订阅源；按来源与事件去重。",heartbeat:now,
    next_at:"2026-12-22T10:00:00+08:00",
    latest:{id:String(4200+i),created_at:"2026-12-21T18:00:23+08:00", status:i===2?"dead":"succeeded",
      outcome:i===2?null:i===0?"snapshot":i===1?"no_candidate":"published"},
  }));
  const rows = [...items, ...["资源更新","系统维护","项目运维","历史任务","复核流程"].map((group,i) => ({
    key:"sample"+i, label:["静态图片压缩","站点备份","网关维护","旧邮件摘要","封面与资源"][i], group,owner:"主站仓库",
    entry:"optimize_static_images.py",note:"先看原图与候选差异，写入和发布须另行确认。",mode:i===3?"retired":"offline",
    actions:i===3?[]:["prepare"],schedule:"指定批次",origin:i===2?"host":null,
  }))];
  let writes=0;
  await page.route("**/api/v1/admin/automation/tasks**",async route=>{
    const req=route.request();
    if(req.method()!=="GET"){
      writes++;
      if(req.method()==="PUT"){
        expect(req.postDataJSON()).toEqual({slots:["14:00","18:00"],version:1});
        return route.fulfill({json:{data:2}});
      }
      expect(req.postDataJSON()).toEqual({batch:"covers-1",action:"prepare"});
      return route.fulfill({json:{data:{id:"1",status:"requested"}}});
    }
    return route.fulfill({json:{data:req.url().endsWith("/tickets")?[]:{items:rows,slots,generated_at:now,enabled:true,network:true}}});
  });
  await page.goto(admin+"/automation/tasks");
  await expect(page.locator(".task-row")).toHaveCount(11);
  await page.screenshot({path:info.outputPath("board.png")});
  await page.getByRole("button",{name:/需关注/}).click();
  await expect(page.locator(".task-row")).toHaveCount(1);
  await page.getByRole("button",{name:/登记任务/}).click();
  await page.getByRole("button",{name:/科技资讯/}).click();
  await page.getByRole("checkbox",{name:"10:00"}).uncheck();
  page.once("dialog",d=>d.dismiss());
  await page.getByRole("button",{name:"保存时段"}).click();
  expect(writes).toBe(0);
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"保存时段"}).click();
  await expect(page.getByText("已更新原执行器的排期")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".task-detail")).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator(".task-board")).toBeVisible();
  await page.screenshot({path:info.outputPath("mobile.png"),animations:"disabled"});
  await page.getByRole("combobox",{name:"任务分类"}).selectOption({label:"资源更新"});
  await expect(page.locator(".task-row")).toHaveCount(1);
  await page.getByLabel("搜索任务").fill("optimize");
  await page.getByRole("button",{name:/静态图片压缩/}).click();
  await page.getByLabel("业务批次").fill("covers-1");
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"准备批次"}).click();
  await expect(page.getByText("#1 · 待批准")).toBeVisible();
  await page.screenshot({path:info.outputPath("handoff.png"),animations:"disabled"});
  expect(writes).toBe(2);
  await page.keyboard.press("Escape");
  await page.setViewportSize({width:320,height:760});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  state.role="moderator";
  await page.goto(admin+"/automation/tasks");
  await expect(page.getByText("此页面仅管理员可用")).toBeVisible();
  expect(state.errors).toEqual([]);
});

test("原发布版本和回退目标一起确认，批准仅交接", async ({page},info) => {
  await setup(page, "admin");
  const current="a".repeat(40), target="b".repeat(40);
  const now="2026-12-21T10:00:00+08:00";
  const ticket={id:"90",task:"service_admin",action:"rollback",batch:current+target,status:"requested",created_at:now};
  const row={key:"service_admin",label:"管理中心",group:"项目运维",owner:"生产服务",mode:"project",
    entry:"parallellines-admin-web-1",origin:"host",schedule:"常驻服务",
    note:"健康状态仅代表容器探针，版本取自运行镜像；不接管服务进程。",
    observation:{status:"healthy",revision:current},heartbeat:now,actions:["publish","rollback","repair"]};
  const changes:string[]=[];
  await page.route("**/api/v1/admin/automation/**", async route=>{
    const req=route.request();
    const url=new URL(req.url());
    if (req.method()==="POST"){
      expect(req.postDataJSON()).toEqual({action:"rollback",batch:current+target});
      changes.push("requested");
      return route.fulfill({json:{data:ticket}});
    }
    if (req.method()==="PUT") {
      expect(url.pathname.endsWith("/tickets/90")).toBeTruthy();
      expect(req.postDataJSON()).toEqual({decision:"approve"});
      ticket.status="approved";
      changes.push("approved");
      return route.fulfill({json:{data:ticket}});
    }
    const data=url.pathname.endsWith("/tickets") ? (changes.length?[ticket]:[])
      : {generated_at:now,items:[{...row,ticket:changes.length?ticket:null}],enabled:true,slots:[]};
    return route.fulfill({json:{data}});
  });
  await page.goto(admin+"/automation/tasks?task=service_admin");
  await page.getByLabel("操作类型").selectOption("rollback");
  await page.getByLabel("目标提交号").fill(target);
  await expect(page.locator(".task-preview")).toContainText(current + " → " + target);
  await page.screenshot({path:info.outputPath("rollback.png"),animations:"disabled"});
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"申请回退"}).click();
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"批准交接"}).click();
  await expect(page.getByText("#90 · 申请回退 · 待认领",{exact:true})).toBeVisible();
  await expect(page.locator(".task-detail").getByRole("status")).toHaveText("待认领");
  expect(changes).toEqual(["requested","approved"]);
});
