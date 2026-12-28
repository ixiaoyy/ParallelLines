# 目录 API 的访问边界

这份清单描述独立候选的运行前提，不是开户、改授权、迁数据或切流的指令。构建成功不代表生产具备这些权限。未逐项确认前，原主站继续处理全部目录请求。

## 入口和身份

- 沿用目录的 6 个公开操作和 9 个后台操作。独立进程仅经 `/run/parallellines-catalog/api.sock` 接收主站请求，不监听公网端口。限制套接字和父目录访问者；不能把任何前端传入的身份、摘要头原样转发。
- 主站仍核实会话、账号及权限，向目录传当前请求所需的账号 ID、角色、状态，或按原用途计算的评分、投稿最终摘要。只有封面操作另带限时的 R2 会话。目录仍执行管理员检查。不给目录用户表、会话表、原始令牌、Cookie、IP、JWT 密钥或评分密钥；不能为新进程重算另一套匿名身份。
- `apps/admin/src/features/catalog/SubmissionEvidence.vue` 请求 `GET /api/v1/admin/catalog/submissions/{id}/evidence`。后台网关仅放行该路径的 GET，投稿 ID 必须是 1–19 位不带前导零的十进制正整数。后端仍校验有符号 BIGINT 上限、管理员权限和待审状态。按 [单路由交接](../admin/evidence_release.py) 核对旧配置、运行挂载和原入口；响应保留 `private, no-store`；检查无凭据、非管理员、非待审及其他方法仍不可用。该接口只读站内查重依据，不访问投递网址，也不用 AI 原始证据。

## 数据库

`CATALOG_DATABASE_URL` 使用独立的 `mysql+asyncmy` 账号 `pl_catalog`，目标 `db:3306/parallellines`。只启一份进程，池大小 2、溢出 0。迁移、清理和定时任务仍归平台。不要给全局、库级、角色、转授权、删除、建表或改表权限。启动时的核对规则见 `apps/api/catalog_api/access.py`；仅核对本账号与其授权，不代为授权。

下表是当前模型的权限全集。表级读取指 `SELECT` 该表；其余均按列授予。每个 `INSERT` 都排除自增 `id`，保留 ORM 会显式写入的默认值、时间戳和空外键。空项表示不授予。

| 表 | SELECT | INSERT | UPDATE |
| --- | --- | --- | --- |
| `catalog_categories` | 表级 | `slug name icon_upload_id sort_order is_visible created_at updated_at` | `slug name icon_upload_id sort_order is_visible updated_at` |
| `catalog_projects` | 表级 | `category_id slug name destination_url destination_kind description author_name author_url icon_upload_id sort_order is_visible view_count created_at updated_at` | `category_id slug name destination_url destination_kind description author_name author_url icon_upload_id sort_order is_visible view_count updated_at` |
| `catalog_ratings` | 表级 | `project_id ip_digest score created_at` | — |
| `catalog_submissions` | 表级 | `category_name project_name destination_url author_name contact submitter_ip_digest pending_url_digest cover_upload_id status project_id reviewed_by_id reviewed_at created_at updated_at` | `status contact pending_url_digest reviewed_by_id reviewed_at project_id updated_at` |
| `uploads` | `id user_id board_id topic_id post_id space_journal_id kind status is_image deleted_at storage_backend storage_key media_type expires_at` | `user_id board_id topic_id post_id space_journal_id original_filename storage_backend storage_key media_type byte_size sha256 kind status is_image expires_at deleted_at created_at updated_at` | `storage_key user_id kind status expires_at updated_at` |
| `catalog_ai_rating_rules` | 表级 | — | — |
| `catalog_ai_rating_weight_schemes` | 表级 | — | — |
| `catalog_ai_game_assessments` | `id game_id rule_version batch_id evaluated_at reported_review_date reported_timezone game_version play_scope limitations created_at` | — | — |
| `catalog_ai_rating_batches` | `id source_kind` | — | — |
| `catalog_ai_assessment_dimensions` | `assessment_id dimension_key score` | — | — |

公开 AI 评分读取完整规则、权重模型，没有 ORM 关联加载；其余三表只投影公开摘要所需列。不接入 AI 导入、原始证据、人工复核或其他榜单查询。`uploads` 的列权限不能提供行级隔离：目录查询还要同时限制附件 ID、归属、种类、状态、未删除图片和无圈子关联，禁止隐式读取用户、版块、话题及帖子。若要求数据库本身隔离行，当前共表方案不能满足，不能用扩大授权代替。

## 封面存储与切换条件

- `r2-scoped` 是当前候选的预置方案。`runtime.env` 只保留 `CATALOG_DATABASE_URL`，**不要追加任何对象存储密钥**。主站保持原 R2 账号。主站桥接和目录实例都必须显式启用 `CATALOG_R2_SCOPED=true`；后者由操作器随 `UPLOAD_STORAGE_BACKEND=s3` 注入。独立进程不挂上传卷，不接受任何 `UPLOAD_S3_*` 环境字段。不使用自定义 CDN 域名做授权端点。
- 主站按 [Cloudflare R2 临时凭据协议](https://developers.cloudflare.com/r2/examples/authenticate-r2-temp-credentials/) 对每次请求独立签发 120 秒授权。带图投稿只允许对 `catalog-submissions/` 的 PutObject、DeleteObject；另一个令牌只允许对 `_thumbnails/catalog-submissions/` 的 DeleteObject。已登录的活动管理员预览只允许对原图前缀的 GetObject，并须由目录核实投稿状态和图片归属。无图片投稿、审批、普通读取、匿名或未授权用户不获得令牌。无列桶、跨桶、授权管理或其他前缀权限。
- 请求头只经过私有套接字，不转发客户端自带身份或 R2 头。目录不持有父密钥，按会话签名访问 R2，由 R2 验签和执行授权。过期或缺少能力时禁止回落到其他存储、自动重放或记录签名。单次存储传输最多 8 秒，连接最多 3 秒；只读既有压缩封面，响应上限 4 MiB。首切前另核实真实 R2 端点、授权、隐私和补偿。候选构建或空概览不能证明实际 R2 读写。
- 以下 `local` / `s3` 仅用于原有独立配方的兼容与恢复，必须显式提供 `UPLOAD_STORAGE_BACKEND`。本轮预置入口拒绝这两种配方。
- `local`：仅挂载 `catalog-submissions/`、`_thumbnails/catalog-submissions/` 两个预先存在的子目录到同名相对位置，进程 `10001:10001` 可读写，父目录不可写，不挂通用上传卷。检查宿主机路径及中间目录没有软链或其他跨目录别名。当前独立配方取 `/data/uploads/parallellines`，对应 `deploy/docker-compose.migration.yml`；基础 `docker-compose.yml` 取 `/opt/parallellines/var/uploads`。必须核实运行中的主站 API、清理 worker 与候选实际同源、双方能处理对方新建的子目录及文件，不能自动创建空目录顶替。
- `s3`：不挂本地上传卷。只读配置提供 `UPLOAD_S3_BUCKET`、`UPLOAD_S3_ENDPOINT_URL`、`UPLOAD_S3_ACCESS_KEY_ID`、`UPLOAD_S3_SECRET_ACCESS_KEY`；可选 `UPLOAD_S3_REGION`、`UPLOAD_S3_REQUEST_TIMEOUT_SECONDS`（默认 10，须大于 0 且不超过 15 秒）。使用同一存储的 HTTPS 直达地址和独立凭据，只允许 `catalog-submissions/*` 的 GetObject、PutObject、DeleteObject 和 `_thumbnails/catalog-submissions/*` 的 DeleteObject。禁止列桶、其他对象、通用凭据；待审原图不能经公网桶或 CDN 绕过审核读取。启动配置核对不能证明供应商策略生效；若只能授权整个共享桶，禁止切换。
- 切换前核实存量待审、已通过投稿的封面均在候选可访问的后端，原图键为 `catalog-submissions/YYYY/MM/<32 位小写十六进制>.webp`，缩略图键为 `_thumbnails/<原图键>.webp`。待审为匿名 `catalog_submission_cover`，通过后归原审核人，种类与状态均为 `catalog_icon`，不移动对象。跨后端混存（包括 S3 模式仍需本地历史封面）、旧键不符或归属无法对应时停止；不能当作文件丢失、改写记录或回退到根目录权限。
- 游客封面仍由主站上传组件识别、压缩为 WebP 并在投稿事务内登记；提交失败沿用原对象补偿，拒稿交原清理任务。普通后台图标仍由主站 `POST /api/v1/uploads` 接收，目录只绑定当前管理员的临时或已绑定图标。公开图片、缩略图及可见性判断仍由主站交付。
- 新旧进程不能同时接收目录写入。恢复先让原入口接管并核准唯一写入方，保留已提交记录、封面与清理队列；不回滚数据库或删除文件。
