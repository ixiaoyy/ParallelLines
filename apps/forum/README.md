# 圈子前端

圈子域的首页是手账，/forum 是讨论。主域和游戏域保留各自的 /space，圈子域 /space 回到其首页，保留查询和片段。页面不把同源存档、凭据或邀请片段搬到其他域。

- src/main.ts 启动独立会话与页面；src/pages.ts 只装配圈子页面。AppShell、用户资料、权限和路由元信息复用现有平台合同。旧手账和主题详情仍从 Web 源码位置编译，不在 Web 镜像中加载。新圈子页面和组件放入本应用。
- 原工作区用 pnpm --dir apps/web dev:forum 调试，保留代理和登录回调。独立安装时在 apps/forum 下使用仓库锁定版本的 pnpm install --frozen-lockfile；生产由 [Forum site](../../.github/workflows/forum-site.yml) 提供 FORUM_REVISION、原有站点开关和同源 API，分别生成 main、forum、games 三套产物。
- 首次交接：同次推送先生成静态版本；[Deploy](../../.github/workflows/deploy.yml) 核对已安装版本、加载外壳并挂载只读资源，逐域检查后写入 forum-assets-enabled。仅有预置指针时不算接管。已启用域名仍由 forum-enabled 控制，旧的圈子和统一登录首装流程不得覆盖已交接站点。
- 日常发布：只改圈子包不重建 Web、API 或网关。共享登录、路由等输入变化时各应用按实际依赖选择版本。Web 联合回执跟踪的是 HTTP 外壳容器，不代替 /forum-assets/current.json 中的业务版本。不要删除旧版本，打开的标签页仍可能加载旧分块。
- 回退：在 Forum site 选择 rollback，current 填正在服务的完整提交号，restore 填保留的已安装版本。核实指针、入口、主脚本及旧链接，再检查手账和公开讨论。首版没有历史独立包；若须撤销首次接管，应另行按核实过的原外壳和挂载前像恢复，不能使用旧部署事务覆盖后续业务或回滚数据库。
