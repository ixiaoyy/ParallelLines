# PingX 访问统计：自托管 Umami

旧访问采集脚本、Redis worker、旧访问 API 和旧后台报表全部退役。不导入旧数据，也不改业务账号、内容或聊天数据。
此切换不附带删除数据库历史表或 Redis 通用清理；归档/物理销毁应另行按目标表执行，现有 Alembic 历史不可删。

## 一次性准备

- 用独立 Compose 项目运行 Umami 和 PostgreSQL，应用的宿主机端口只绑定回环，数据库不发布端口。设置 `UMAMI_GATEWAY_NETWORK` 接入现有网关网络；数据库留在私有网络。
  Compose 沿用原包中 [Umami v3.5.1](https://github.com/umami-software/umami/tree/v3.5.1) 的镜像摘要，首次部署前核实目标平台可拉取、镜像摘要对应官方版本。离线 tracker 验证不代表镜像和服务端已验收。
  以私有 .env 设置 URL 安全的随机 `UMAMI_DB_PASSWORD` 和独立 `UMAMI_APP_SECRET`，不使用业务数据库或共享秘密。
- 用 [vhost 示例](vhost.conf.example) 接入现有持久化网关和 TLS；先通过私有访问登录并改掉默认管理员密码，再开放收集。
  用现有受信网关提供真实客户端地址，不信任公网可伪造的转发头。保留 Umami 管理登录，不开公开分享。
- 建一个 PingX Website，所有站点使用同一个 UUID。运行
  `node render-collector.mjs <Website UUID> runtime/pingx.js`（先创建 runtime）。
  将生成文件原子安装到网关的 `sites.d/assets/pingx.js` 后再开启前端。网关将该文件作为 `/pingx.js` 提供（JavaScript MIME、短缓存），`/api/send` 使用现有 Umami 接口；`/script.js` 保留供上一版缓存和回退使用。
  安全策略只增加对这个 HTTPS 域的 script-src/connect-src（若目标站已有相关限制）；部署验收确认 HTTP Referer 不含路径，统计写入路由不记录请求体。
- 各仓构建用 `VITE_UMAMI_ANALYTICS_ENABLED=true`，默认关闭。主站仓库的变量供工作台、圈子、游戏和 Tavern 自动发布使用，工具箱、Chat、Tavern 手动候选和 New API 网页构建分别读取本仓变量。Chat 构建把开关传给 `--umami`，Tavern 缓存键包含开关。模型网关只统计网页，不统计 API 请求；Matrix homeserver 不采集。
- 首次切换前核查实际 Compose 链：Chat 仅移除已由更新的镜像层取代的旧统计覆盖，保留现行镜像、注册保护和回退登记；New API 移除旧脚本覆盖并核对活动回执。不可把现有镜像部署直接当作已完成退役。Chat 启动时复制静态加载器，首次更换时需单独更新运行环境；后续普通热更新仍要求启动资源一致。
- 发布前停止已运行的旧 `traffic-worker`（仅该 Compose 服务；不清理其他容器/卷），取消该旧 worker 启用标记。旧站缓存仍可能请求退役路径，不能让旧路径落到 SPA HTML。

## 主站管理员查看报表

登录主站后直接进入 `/admin/analytics`，按北京时间选择今天、近 7 天或近 30 天。点选站点行查看单站汇总和趋势，分站表仍显示同一时段的全站对照。主站不跳转到 Umami，不需要用户再注册；独立管理员登录只用于运维。

主站 `GET /api/v1/admin/analytics/overview` 复用账号、会话与管理员校验。主站 API 通过共同的网关内网访问 `http://pingx-umami:3000`，固定读取 PingX 的 `stats`、`pageviews` 和 `metrics/expanded`，不会代理用户指定的 URL。全站访客取去重总数，不累加分站或分时数据。

生产通过 `.deployment/umami-report.env` 配置 `UMAMI_REPORT_WEBSITE_ID` 和 `UMAMI_REPORT_API_KEY`。文件应由服务器管理员独占读写，禁止提交。发布选择器只给 API 加载 [报表覆盖](api.overlay.yaml)，不传给 worker 或前端。Umami 密钥继承签发人的权限，不能作为面向浏览器的只读凭证。轮换时先签发新密钥、更新私有文件并重新加载 API，验收成功后再撤销原密钥。保留上一份有效配置用于切换失败时恢复。

报表和浏览器采集开关独立。若只需停用报表，撤销专用密钥并移出私有配置后重新加载 API；不停止采集，不删除统计数据。未配置时接口返回 503，上游异常返回 502，不能显示为零访问。

## 回退与隐私

每次打开或切换到业务网页记一次浏览。多人聊天室和 AI Chat 的直达房间、会话分别计入固定类型 `/chatroom/room`、`/ai-chat/conversation`；同一房间内的消息锚点、站内查询参数、标题及内容刷新不另计。登录、授权回调、邀请链接、后台报表和服务接口不计。历史未记录流量不补采，浏览量不代表活跃或在线人数。

浏览器只提交站点标签、固定页面类型和固定标题，不传完整 URL、来源页、查询参数、房间/会话 ID、用户 ID 或聊天内容。接口请求禁用 Referer、凭据和重定向；保留原有退出统计偏好。Umami 仍会接收请求所需的网络信息，应限制后台权限、日志和数据保留周期。

扩大范围时先发布兼容七站的主站报表，再更换共用适配器，然后逐站切前端（模型网关仅换网页）。回退时先关闭新增加载器或恢复上一版适配器；保留能识别新标签的报表，避免回退后查询历史数据出错。不回滚数据库。

已有生产采集器通过主站的 `Release PingX Umami collector` 手动更新。传本次 `main` 的完整提交号；操作只替换现有 `/pingx.js`，在共享发布锁下验证源站内容，失败恢复前像，不改网关配置或重启服务。需要回退时选 `rollback` 并传该次发布的运行号与尝试次数。前像留在服务器私有目录中，只允许当前文件仍是该次发布产物时回退。

紧急停用时先让统计入口停止接收请求，再关闭各仓构建开关，更新静态入口。回退应用时不要恢复旧采集服务或旧队列。业务数据库与旧统计表不参与部署，禁止自动导入、删表和清队列。

## 验收

1. 从普通浏览器访问七个正式入口及代表性业务子页，确认同一 Umami Website 可按标签筛选：`desk`、`forum`、`games`、`tools`、`ai-chat`、`chatroom`、`model-api`。
2. 检查发出的真实 POST、Umami 看板及站点标签，不把 HTTP 200 当作完整验收。同一浏览器跨站的访客数是近似量，不加总各标签 UV，不与 Cloudflare 计数直接对比。
3. 用测试房间和会话核对直达、切换、刷新与前进后退；房间、会话、邀请和查询参数的原值不得出现在上报请求中。隐私信号开启时不发；聊天消息、工具下载和复制不计。
4. 核对主站管理员直接看到报表，不再跳到 Umami 登录。未登录请求返回 401，普通用户、版主返回 403。用相同时间窗复核总览和分站数字，统计端不可用时不影响各业务主流程。

定向检查：`node --test deploy/umami/pingx.test.mjs`。
