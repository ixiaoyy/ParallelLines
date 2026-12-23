# PingX 访问统计｜2026-12-18 生产交付记录

时间均为北京时间。主站管理员进入 [全系统分析](https://pingxingxian.space/admin/analytics)，点击 `打开 Umami`，使用独立的 [Umami 登录页](https://stats.pingxingxian.space/login) 进入 `PingX`。选今天或自定义时间范围，按标签 `Tag` 查看单站；看全站时清除筛选。没有开放分享链接。

## 验收快照

截至 18:56:22，Umami 的站点报表接口返回 9 次浏览、3 个访客。下表为同一时间窗口的实际页面浏览与按站去重指标，包含本次浏览器验收，不能当成自然流量样本。多人聊天室和 AI Chat 只计公开入口。

| 入口 | 标签 | 页面浏览 | 按站去重访客 | 首次记录 |
|---|---|---:|---:|---|
| 工作台 | `desk` | 2 | 2 | 18:28:11 |
| 圈子 | `forum` | 1 | 1 | 18:29:08 |
| 游戏 | `games` | 3 | 2 | 18:32:59 |
| 工具箱 | `tools` | 1 | 1 | 18:45:36 |
| 多人聊天室 | `chatroom` | 1 | 1 | 18:46:09 |
| AI Chat | `ai-chat` | 1 | 1 | 18:50:23 |

六个正式入口都用浏览器打开过。数据库核对了同一站点的页面浏览与各标签按 `session_id` 去重的结果，和 Umami 的总览、标签接口一致。标签表统计去重访客，不能相加当作全站访客或浏览量。已查九条均为归一化路径，没有查询参数、来源域名、来源路径或自定义身份标识。主站管理员入口实点到独立登录页；后台通过管理员登录与报表接口验收，未在用户浏览器中代填口令。

旧库 `traffic_events` 最后一条接收于 17:18:07。17:30 后旧接收接口随主站更新移除，新站从上表各自首条起有记录。不能把最后一条视为精确停收时间。旧库未删、未导入；空窗期没有可靠的浏览器记录可用于完整回填。旧队列停用前后均为零，未清理 Redis。

## 实际交付与恢复

- Umami `3.5.1` 和独立 PostgreSQL 16：生产目录 `/data/services/pingx-umami`，使用该目录的 `compose.yaml` 与 `--env-file private/runtime.env`。仅回环暴露服务端口 3030；数据库不发布端口，使用 `pingx-umami-postgres` 私有别名，避免和主站 `db` 重名。管理员初次改密、重新登录、创建站点均通过。初始登录文件仅由服务器管理员保管；交接后通过 [Umami 账户安全设置](https://docs.umami.is/docs/login) 更换口令。
- 统计域名由用户添加。网关使用 `/opt/parallellines/nginx/sites.d/pingx-umami.conf` 与 `assets/pingx.js`，已登记 `.deployment/gateway-sites-enabled`。只信任 Cloudflare 官方 [IPv4](https://www.cloudflare.com/ips-v4) 和 [IPv6](https://www.cloudflare.com/ips-v6) 边缘网段转交的访客地址。证书有效至 2027-03-18，续期配置已生成，未强制执行续签。公网登录页、两个脚本和心跳返回 200，匿名查询站点返回 401。
- 主站、圈子、工作台：[9f3b11ff 发布](https://github.com/ixiaoyy/ParallelLines/actions/runs/50274180107)。其他任务随后发布 `7445c752`，保留统计。工具箱：[18307f44 对应的生产任务](https://github.com/ixiaoyy/ParallelLines/actions/runs/50277543591)；聊天室：[c6ca181c 对应的生产任务](https://github.com/ixiaoyy/ParallelLines/actions/runs/50277119642)。两站都修复了内容安全策略对统计脚本的拦截。
- 游戏站独立镜像：以当前游戏基线 `62fa6b1b7a8af0de85e9756b3c6db28f3a9d8f1f` 仅合入统计变更，版本 `487478152b569c066c95db1e4eb7b5357bc72f07`。没有把其他主站功能一起切到游戏站。生产 `private/` 保留对应补丁、压缩包及 `games-enabled.before`。首次验收遇到页面骨架的短缓存，已恢复前版，调整验收窗口后再切换，最终静态页、源站和公网均为新入口。恢复需持共享 TLS 锁，核实当前版本，成对恢复游戏版本标记与 `:local` 镜像标签，只切换 `games-web`，等缓存过期再核对公网入口。
- Chat：[f984991d 前端发布](https://github.com/ixiaoyy/ParallelLines/actions/runs/50274831580)。首次重启等待不足导致恢复前版，期间短暂 502，工具箱因跨站健康检查回退；后续已逐项补发。最终在其他站完成、Chat 无活动连接后单独重启，允许等待 6 分钟。已核对原镜像、注册保护、内外加载器和前端发布回执。恢复时先核对现行版本，保留独立前端发布目录与 `private/chat-final-before/` 的启动文件、清单前像。加载器变化不能只热换前端目录。
- 四仓 `VITE_UMAMI_ANALYTICS_ENABLED` 已设为 `true`。工具箱、Chat、娱乐仓使用远端 `main` 上的定向提交，本地未切换分支或清扫其他暂存工作；下次推送前先对齐远端。主站 `deploy-production` 共用队列中，主站与工具箱都出现过待执行发布被替换；已确认补跑成功。以后要看实际生产任务、页面和按站入库，不能只看构建。
- 旧 `traffic-worker` 已停止，原标记另存为 `.deployment/traffic-disabled-by-umami`。模型网关不属于六个统计站点，当前网页仍引用已返回 410 的旧脚本；未重启计费网关或身份桥。后续需在独立网关变更中移除旧配置并核对发布回执。
- 紧急停收：经授权先在统计域的网关入口停收，再关闭构建开关并定向发布。网关改动必须复用现有 TLS 锁、保留其他站点的路由登记，校验后再加载。不要回写整份旧网关标记，不要清空统计数据卷或恢复旧采集队列。
