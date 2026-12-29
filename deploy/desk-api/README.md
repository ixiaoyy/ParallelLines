# 工作台项目发布与恢复

[Desk operations](../../.github/workflows/desk-ops.yml) 是统一入口，一次只操作所选组件。工作台 API 保留配置、天气、热榜、待办和设备的 7 个操作，提醒负责原队列的 `workspace_todo_send`。统一登录、分享、研究订阅、AI 接口仍在主站，其他任务仍由通用 worker 领取。此入口不迁移这些业务。

## 日常发布

在 main 上手动选择 `component`。版本参数使用完整提交号，不能拿主站 HEAD 猜当前服务版本。

| 组件 | 发布与核验 | 回退 |
| --- | --- | --- |
| `frontend`（默认） | 保留原有自动发布和首页开关。手动 `deploy-desk` 默认当前 main；`health` 核对入口 | `rollback-version` 指定保留版本和预期在用版本；`rollback-desk` 仅用于撤销入口 |
| `api` | `deploy-desk` 仅构建工作台服务；`health` 指明在用 SHA，核对私有就绪、匿名拒绝和原域天气版本 | `rollback-version` 恢复上一成功版，不换主 API，不回灌数据 |
| `reminders` | 先用在用版本 `pause`，等双方确认排空再 `deploy-desk`。成功后仍暂停，明确选择 `resume` 才交付投递权 | 暂停后 `rollback-version` 只退程序。若需把调度权交还原 worker，用 `return-platform`，不重放结果不明的投递 |

例如同一提交更新游戏和天气：选择 `api`、`deploy-desk`，`source_revision` 填该提交，`expected_revision` 填工作台 API 在用版。只取天气所属镜像的配方和输入。后续无关提交不影响发布；更新的同组件版本、共享输入变化或在用版不符时停止。共享输入需要平台和项目共同核准，不能通过这个入口顺带更新。

服务版本回退同样填写目标版和当前版。中断后只用 `recover-service`，分别填恢复版和中断目标；若已自动恢复，不重复执行。核验、暂停、继续或交还时只需在 `source_revision` 填在用版。旧 [Desk API](../../.github/workflows/desk-api.yml) 与 [Desk Reminders](../../.github/workflows/reminders.yml) 的 `publish`、`rollback-service`、`recover-service` 仍可用，沿用 `revision`、`expected` 参数。

日常服务发布在云端构建一次，归档只供当次切换，保留 1 天。切换作业使用当前受信操作器、独立运行目录和现有生产互斥锁，不更新服务器主站 Git 工作树。回退依赖主机保留的版本及回执，不依赖云端归档。不要用首次接管回退替代版本回退。

## 首次交接

经单独授权，用主站 main 的 [Desk API](../../.github/workflows/desk-api.yml) 手动派发。所有版本均为完整提交号。

- `activate`：revision 是首切提交，expected 是切换前的主 API 提交。仅在此前已完成目录交接、确认旧主 API 镜像及配置可恢复时执行。先检查两份镜像，专户同名即停。只在原主 API 仍在用时建立私有服务，确认就绪、版本与匿名拒绝后才排空并替换主 API。单实例切换可能短时 502/503。工作台失联不回落到组合处理器、不重放写操作。
- `verify`：使用首切原参数核对首次交接的回执、容器、原域目录和匿名天气请求。不能用它证明已登录写入或设备投递。
- `recover`：工作流中断且确有未决记录时，用原参数恢复。`rollback` 仅针对仍为首切两版本且没有后续独立换版的系统。先排空写入、恢复旧主 API 和目录挂载，再清理有本次归属凭据的工作台容器、专户和私有配置。失败若已显示 restored，不能盲目重派。业务数据、提醒记录与已有订阅不回灌。

## 专用权限

数据库账号 pl_desk 限 2 个连接，不授账号或会话写权。不可登录的 pl_desk_guard 仅通过固定过程按会话、用户顺序锁定主键，不自行提交；变更前检查 [表列清单](../../apps/api/desk_api/access.py)。当前主 API、通用任务、圈子任务、目录、工作台 API 和提醒上限合计 23，维护预留 4。工作台不承担提醒任务领取。

Redis 只允许专用热榜前缀读写和查询本账号身份，不修改共享 Redis 启动配置。Redis 重启导致内存专户丢失时，经授权用 `restore-cache` 和首切原参数按私有回执恢复；已有同名用户时拒绝覆盖。原域匿名天气检查只查本地索引，不提交数据。
