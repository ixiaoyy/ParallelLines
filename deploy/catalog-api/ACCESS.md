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

- 新建投稿封面必须选择 `private-covers`。组合版与独立版均将投稿压缩为 WebP 后按 `local` 登记；不改变全站的默认后端及普通管理员上传、公开静态资源或历史记录。任何存储异常都不回落到公开桶。主站的回退基线也须包含这一限制。
- 专用实例以 `10001:10001` 运行，只挂载运行目录和现有上传根 `/data/uploads/parallellines` 下的 `catalog-submissions/`、`_thumbnails/catalog-submissions/`。两个子目录须由该身份持有、模式 `0700`、无跳转。与主 API 和清理进程的卷必须同源，Web 与网关不得直接挂载。不创建空宿主路径顶替缺失的挂载。备份计划须确认包含上传文件。
- 宿主 `runtime.env` 仅允许 `CATALOG_DATABASE_URL`。镜像配方注入 `UPLOAD_STORAGE_BACKEND=local`、`CATALOG_R2_SCOPED=true`、`CATALOG_REVISION` 和 `UPLOAD_STORAGE_PATH=/var/lib/parallellines/uploads`。不挂主站环境，不接收长期对象存储密钥。
- 待审图片仅管理员可按原审核接口预览。批准时仍在原事务内变更为审核员所属的 `catalog_icon`，不移动原图；主站按可见性通过原内容与缩略图接口交付，本地记录不跳到公共 CDN。失败按原流程清理，拒稿仍由原清理任务回收。不要回灌或移除其他投稿数据。
- 历史 R2 预览仍需核实记录、管理员及原图键；仅委托对应单个对象的 GetObject。此前的 R2 直读检查已发现匿名可读，不能据此认定任何存量对象私有。旧写入探针锁定过往源码，严禁重派。交接窗口前需确认没有新增且待处理的旧公开封面。旧 `r2-scoped`、`local`、`s3` 配方保留用于核验已有记录，不作为新的写入方案。
- 新旧进程不能同时接收目录写入。撤回已接管版本前必须先排空独立服务并确认组合版同样保护新稿。旧 R2 实例只能作为未接管的历史候选恢复。
