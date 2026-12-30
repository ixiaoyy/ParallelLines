# 分项目交付与恢复

先根据项目和操作选入口，再核对项目自己的在用版本和可恢复版本。下表是交付合同，不是投产证明。构建候选、安装、切流及版本恢复分别确认。

## 日常操作

| 目标 | 入口 | 独占资源和恢复 |
|---|---|---|
| 九个浏览器站点 | 各自工作流，复用 `browser-site.yml` | 只监听本项目目录。按本应用指针、版本和原域静态文件核验；手动 `rollback` 不构建。七个 Vue 应用的公共输入见[源锁](apps/browser-site/README.md)。 |
| 管理中心网页 | [Admin Web](.github/workflows/admin-web.yml) | 后台自己的 pnpm 和源码锁。操作器随本次交付送达，只继承 `admin-web`。日常更新、回退、恢复只锁 `admin-web.lock`。[恢复说明](apps/admin/RELEASE.md) |
| 工作台 | [Desk operations](.github/workflows/desk-ops.yml) | 前端自有品牌、构建上下文和锁；API 与提醒分别使用自己的目录和版本回执。已接管的提醒按暂停、换版、确认、继续的顺序操作。[注意事项](deploy/desk-api/README.md) |
| 游戏目录 API | [Stage catalog API](.github/workflows/catalog-stage.yml) | 已接管用 `live-*`。只检查本目录镜像、运行身份、配额、私有就绪与概览；首次接管和旧操作器的约束见[目录说明](deploy/catalog-api/README.md)。 |
| 圈子、管理中心、四个小应用 API | [Independent project API](.github/workflows/project-api.yml) | [独立源码、配额、配置和接管顺序](deploy/project-api/README.md)。每个项目一个版本、容器、套接字和恢复记录；主站路由只在另行批准的交接动作变更。 |
| 阿废模拟、自动化、研究检查 | [Independent project jobs](.github/workflows/project-jobs.yml) | [任务交接](deploy/project-jobs/README.md)后按项目暂停、换版、恢复领取。邮件投递仍属平台，不能通过重新领取确认不明的投递。 |
| 主站平台 | CI / Deploy | 主站维护 Web 外壳、API、通用执行器和共享基础设施。常规 Web 换版不遍历已接管站点；全栈更新也不选择后台和工作台站点容器。首次交出旧入口仍检查预置资源。 |
| 公共项目入口 | [Project entry](.github/workflows/project-entry.yml) | 入口专属镜像、版本回执和目录锁。首次切流与换版分开，见[入口交接顺序](deploy/project-entry/README.md)。 |
| 独立小游戏 | [Independent static games](.github/workflows/static-games.yml) | 只有通过原域验收的版本可供[后台待上架发现](apps/games/DISCOVERY.md)，回退按本款版本更新，后台只读并预填。 |
| 工具箱 | 来源仓库 `release-site.yml` → 主仓运维分支 `tools-ops.yml` | 纯站点更新走工具箱自己的目录锁和版本前像；显式网关操作和历史网关事务保留原保护。简历服务单独选版。 |
| 个人聊天、模型网关、聊天室 | 各来源仓库 → 主仓对应受信工作流 | 日常交付按目标分组。Chat 网页不占账号写锁；更新真实账号投影规则时保留其写锁。身份桥所有写入口共用同一发布队列，不并发写 SQLite。聊天室消息服务和角色服务不互相部署。 |

## 跨仓按目标恢复

使用 [Restore one component](.github/workflows/component-restore.yml) 选择一个目标，`receipt` 来自原始发布回执，不填新主干版本。无可信前像、实际在用版或配置已经变化时不得强退。

| component | receipt | 范围 |
|---|---|---|
| `issuer`、`resume`、`roles` | 在用完整提交号-运行号-尝试号 | 分别恢复共享身份桥、工具箱简历、角色服务。身份桥始终单写，角色服务只处理原回执内实例。 |
| `chat-ui`、`chat-api` | `release-提交号-时间戳` 或 `backend-提交号-时间戳` | 分别恢复前端文件或镜像与相应投影约束，不重置用户连接或聊天记录。 |
| `element`、`synapse` | 运行号-尝试号，或 `modules-时间戳` | 恢复静态入口或受控消息模块，不恢复数据库或覆盖设备信息。 |
| `gateway-web`、`gateway-api` | 在用完整提交号-目标完整提交号 | 恢复网页或已核准的同代前一镜像。镜像恢复限兼容的 pkce.16 系列，必须满足结构、钱包预留、价格及授权保护条件；不以快照覆盖实际余额。 |

工具箱网站仍在 `ops/tools-deploy-20261109` 的 `Tools operations` 操作。纯站点发布可用 `expected_site_revision` 绑定现版；回退时 `release_tag` 填当前 `site-<SHA>`，可用 `expected_site_revision` 限定应恢复的上一版。不接受任意历史镜像。

## 发布条件与限制

- 各项目仍需要自己的运行基础，例如 Docker、私有目录、静态文件服务、数据库、缓存及必要的入口网络。共享设施故障、项目自身配置失配、未决事务或缺失上个可用版本时，不绕过校验。
- GitHub 工作流复用的是受信执行入口，不要求主站业务进程在线。工作流能派发不等于目标制品已送达；以目标项目的回执、运行版本、其他项目版本未变化为准。对外的登录、AI、投递与计费仍依赖对应服务。
- 切换网关挂载、修改证书或共享身份、第一次登记和历史跨站恢复属于协调操作，不能当作普通换版。数据库、消息、模型额度、存档和业务记录不随镜像回滚。
- 先协调主仓平台与工作流升级，工具箱运维变更必须单独交付到原有 `ops/tools-deploy-20261109`。不要把该分支历史合入主仓 main。之后各来源仓库按自己的目标发布；本地候选没有更改远端分支或服务器。
- 六项 API 的发布、退版、失败恢复和中断处理已有离线模拟记录。模拟容器回执不能证明实际镜像、专户权限、原域访问和故障隔离。仅在获准环境验证，禁止为验收主动中断生产服务。
