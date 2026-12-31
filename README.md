# 平行线 · AI 游戏收录

平行线收录可直接游玩的 AI 游戏与独立项目。访客可以按分类浏览、按项目名称搜索、查看作者和评分，再打开游戏原站。站内作品也保留直达入口。

## 网站功能

- 游戏目录：分类、名称搜索、最新与热门排序；游戏卡片展示封面、作者及评分。
- 游客评分：每个 IP 对同一项目只能提交一次 1–5 心评分。
- 游戏投稿：游客填写分类、项目名和 HTTPS 链接，可选填作者、联系方式及封面；管理员审核通过后才公开。
- 目录后台：`/admin` 登录后可查看流量统计、审核投稿、维护分类与项目。
- 产品入口：游戏主站、圈子（原论坛）、工具和聊天并列；原论坛整套功能继续复用现有账号、API 与数据，通过 `pnpm build:forum` 独立构建前端。拆分和发布前置见 [圈子独立站说明](docs/FORUM_SITE_SPLIT.md)，本地材料不表示已上线。

公开站不要求登录。目录、评分和投稿由 API 提供；项目资料存于 MySQL，图片可使用本地存储或 S3 兼容对象存储。

## 界面语言

游戏目录、圈子、账号、后台及主站保留的工具界面支持简体中文和英文。使用页面上的语言选择器即时切换；已保存的手动选择优先，首次访问按浏览器英文偏好进入英文，其他语言回退简体中文。浏览器禁止存储时仍可在本页切换，并提示选择未保存。

各域名分别保存偏好，暂不跨站同步。界面切换不自动翻译或改写游戏名称与简介、帖子、手账、用户输入、内置教程正文或模型生成内容，也不改变账号、权限、计算、金额、导出和登录协议。已有作者多语言字段仍按原实现选择；站点 Logo、中文品牌名及业务内容保持原有归属。

前端复用 `apps/web/src/shared/i18n/locale.ts`：普通界面文案使用 `uiText`，英文按领域维护在 `apps/web/src/shared/i18n/en/`；状态、操作、历史等同名但不同含义的文案使用 `builtinSiteText` 的独立语义键。命名参数只用于显示，不把翻译结果写入业务枚举或请求。后台自定义文案与未知业务标签保留原文。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `apps/web` | 主站兼容壳、账号、公共资料与共享客户端 |
| `apps/forum` | 圈子独立前端，按原访问域加载手账和讨论 |
| `apps/catalog` | 主域与游戏域的游戏目录、搜索、投稿及本机游戏清单 |
| `apps/parallel-life` | 平行人生、图鉴、闪卡与故事入口；主域账号与本机数据 |
| `apps/wish-star` | 许愿星、原有账号树与新旧邀请分流；礼盒版仍由 `apps/wish-tree` 维护 |
| `apps/afei` | 阿废公共房间；本机玩法仅开发入口开放 |
| `apps/dongjing` | 主域什么动静阅读端，不含后台管理页 |
| `apps/local-tools` | 两域原有 Excel 公式、名单核对、拼豆工具 |
| `apps/browser-site` | [独立前端的装载、发布与恢复](apps/browser-site/README.md) |
| `apps/games` | 扫雷、蛇蛇出洞、飞翼灌篮、将军战小兵各自交付 |
| `apps/api` | FastAPI、SQLAlchemy、Alembic 后端 |
| `apps/api/catalog_api` | 目录查询、浏览、评分、投稿和后台审核；由主站 v1 路由组合 |
| `apps/api/alembic` | 数据表与初始目录迁移 |
| `static/web/catalog` | 目录封面等静态图片源文件 |
| `deploy/nginx` | 公网站点与 API 的 Nginx 配置 |

## 本地启动

仓库使用 pnpm 11 和 Python 项目的 uv。先复制 `apps/api/.env.example` 为 `apps/api/.env`，设置本地 `DATABASE_URL`、`JWT_SECRET_KEY` 等配置。

使用 Docker Compose：

```powershell
docker compose up -d --build
```

基础 Compose 不预置独立静态站；访问独立页面请用下面的开发入口。Compose 会启动 MySQL、Redis、API、静态 Web、Nginx 和后台清理 worker，并在 API 启动时执行 Alembic 迁移。网站地址为 `http://localhost`，API 健康检查为 `http://localhost/healthz`。Compose 使用的数据库地址应指向服务名 `db`。

分别运行前后端：

```powershell
cd apps/api
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

```powershell
pnpm install
# 仅为需要联调的独立应用准备对应依赖。
pnpm --dir apps/catalog install --frozen-lockfile
pnpm --dir apps/local-tools install --frozen-lockfile
pnpm --dir apps/dongjing install --frozen-lockfile
pnpm --dir apps/parallel-life install --frozen-lockfile
pnpm --dir apps/wish-star install --frozen-lockfile
pnpm --dir apps/afei install --frozen-lockfile
pnpm --dir apps/games install --frozen-lockfile
pnpm dev:web
```

前端通过 `VITE_API_BASE_URL` 连接 API；本地默认是 `http://127.0.0.1:8000/api/v1`，Compose 构建使用同源的 `/api/v1`。

### 浏览器扩展云翻译

选区翻译仍默认本机引擎。正式站的 LibreTranslate 由主站 API 经 Docker 内网调用自建中英实例，扩展登录后手动选择。Key 只保存在服务器，内网失败时不会切换到官方服务。

如需使用 [B 站 Index-Translate](https://github.com/bilibili/Index-Translate#-free-public-api-quick-start)，额外设置 `CLOUD_TRANSLATE_INDEX_ENABLED=true`（默认关闭）。该选项不使用任何厂商 Key。只有用户手动选择并确认后，才由主站调用 B 站官方公开文本接口；失败时保留已有译文，不自动重发或切走其它服务。

参照 [API 配置模板](apps/api/.env.example) 配置所需引擎。正式站的厂商凭据和合并日限额由 API 专用的 [多引擎配置](BROWSER_TRANSLATE_PRODUCTION.md#多引擎配置) 加载，不放进与 worker 共享的环境文件、代码或浏览器扩展。临时录入脚本只用于隔离验收。

| 引擎 | 服务端配置项 |
| --- | --- |
| LibreTranslate | `CLOUD_TRANSLATE_LIBRETRANSLATE_URL`、`CLOUD_TRANSLATE_LIBRETRANSLATE_KEY`，自建部署见[正式接线说明](BROWSER_TRANSLATE_PRODUCTION.md#自建中英实例) |
| 百度[通用文本翻译](https://fanyi-api.baidu.com/product/11) | `CLOUD_TRANSLATE_BAIDU_APP_ID`、`CLOUD_TRANSLATE_BAIDU_SECRET`，均取自[开发者信息](https://fanyi-api.baidu.com/manage/developer)。 |
| 阿里云机器翻译 | `CLOUD_TRANSLATE_ALIYUN_ACCESS_KEY_ID`、`CLOUD_TRANSLATE_ALIYUN_ACCESS_KEY_SECRET`（需有 `TranslateGeneral` 权限，不复用短信凭据） |
| 有道翻译 | `CLOUD_TRANSLATE_YOUDAO_APP_KEY`、`CLOUD_TRANSLATE_YOUDAO_APP_SECRET`（应用需绑定文本翻译服务） |
| RapidAPI Text Translator | `CLOUD_TRANSLATE_RAPIDAPI_KEY`（应用需订阅 `text-translator2`） |

`CLOUD_TRANSLATE_LOCAL_ENABLED` 默认关闭，仅用于 `local/test` 环境的回环请求。正式入口另外受 `CLOUD_TRANSLATE_SERVER_ENABLED` 和每个引擎的日上限控制，预发布环境不开放。服务器环境项、迁移和启停顺序见[正式接线说明](BROWSER_TRANSLATE_PRODUCTION.md)。`GET /api/v1/cloud-translate/providers` 不探测实例、不调用厂商，也不代表调用者已获授权。

本机和 B 站 Index-Translate 不需要登录。使用服务端厂商 Key 的引擎与平行线 AI 共用一次扩展登录授权：登录不改变当前引擎，仍须手动选服务并确认。服务器核验扩展授权后，普通厂商翻译使用项目配置的 Key，平行线 AI 仍使用登录用户自己的 New API 额度。厂商 Key 不下发扩展，扩展令牌不转发给厂商。退出或撤销后不能再用原授权提交需登录的请求，免费引擎不受影响。

本机联调登录时，用 `EXT_TRANSLATE_DEV_ALLOWED_REDIRECT_URIS` 登记浏览器生成的完整 `/translate-auth` 回调（JSON 字符串数组，默认空）。不要把本机回调或测试凭据写入正式配置。

## 内容与图片

管理员在 `/admin` 维护目录。隐藏项目不会出现在公开目录；游客投稿在审核通过前也不会公开。初始游戏及分类由 Alembic 数据迁移导入，之后可在后台调整。

部分游戏的收录线索来自 [awesome-gpt-6-astra](https://github.com/MartinDelophy/awesome-gpt-6-astra)。感谢维护者 martindelophy；各游戏的作者仍按项目本身署名。

内置目录封面位于 `static/web/catalog`，正式页面从 `img.pingxingxian.space` 的版本化目录读取。新图片应压缩后上传到新版本路径，避免覆盖旧图；管理员和游客提交的封面由上传服务管理，待审封面只在后台预览。

本地上传默认保存在 `apps/api/var/uploads`；Compose 将上传文件映射到宿主机的 `/opt/parallellines/var/uploads`。如使用 S3 兼容存储，在 `apps/api/.env` 配置 `UPLOAD_STORAGE_BACKEND=s3` 及对应连接参数，不要把密钥提交到仓库。

## 游戏站与工作台切流（Stage 4）

发布使用已验收的 40 位 Git SHA，不用 latest。生产标记、镜像别名与网关切换均复用 `deploy/nginx/run-deploy-with-tls-lock.py`。每一步重新 source `.github/scripts/select_compose_files.sh` 保留现场 overlays，先 Compose `config --quiet` 再用不发布端口的一次性 Nginx 容器执行 `nginx -t`；保留切前镜像 ID，不打印完整配置或环境。

1. **先上线迁移入口**：三项切流开关都关闭时，验证旧主站、`/desk/`、API 和旧域 `/game-library-transfer`。清单由用户手动导出与合并，不上传或自动同步。
2. **预览 Games**：确认 DNS 与公网 HTTP-01 探针到达正确源站，复用现有 Certbot webroot 签发。证书和密钥位于 `/opt/parallellines/var/letsencrypt/live/games.pingxingxian.space/{fullchain.pem,privkey.pem}`。校验加载 `parallellines-games-web:$SHA` 后将同一镜像标记为 `parallellines-games-web:local`（防 sudo 清除变量；选择器核对两标签镜像 ID）。写普通文件 `.deployment/games-enabled`，内容为 SHA；先启动并确认 Games 容器健康，再应用 API 和 Nginx 配置。验证源站与公网 TLS（不用 -k）、目录/游戏、登录和旧域导出/新域合并；旧域路由与 sitemap 不切换。
3. **切旧路径 302**：预览验收后才创建普通文件 `.deployment/games-redirect-enabled`。应用 Nginx 跳转挂载与 API 旧 sitemap 开关；验证旧域 `/games`、`/play/` 和已登记深链 302、保留查询串，迁移入口仍在。首期不要设 301。
4. **最后切主域首页**：验收 `.deployment/desk-enabled` 的版本后，再创建普通文件 `.deployment/desk-root-enabled`，只重建 Nginx；验证根页与 `/desk/assets/`，并确认登录和旧迁移路由不变。

**独立回退**：仅撤 `desk-root-enabled` 并重建 Nginx 可还原首页。仅撤 `games-redirect-enabled` 并重建 Nginx 可先停止 302，再重建 API 恢复旧 sitemap；保留 Games 预览。退出预览须先撤旧路径跳转，再撤 `games-enabled` 并重建 Nginx/API。每次都重新解析 overlays；Nginx 用 `up -d --no-deps --no-build --force-recreate nginx`，仅 reload 不会解除旧挂载。不要全栈 down、清理无关 overlay 或删除两域用户清单。

**续期验收**：既有 Certbot renew 不等于 Nginx 已加载新证书。独立核验 Games lineage 的续签与 reload 入口；将真实源站 SNI 返回的叶证书序列号或 SHA-256 指纹与磁盘链比对。证书更新只在现有 TLS 锁内通过 `nginx -t` 后 reload，再核源站与公网；CDN 证书不能证明源站已更新。自动加载未验证前，应将续签后的检查与加载纳入运维台账。

## 检查与部署

按[分项目交付说明](INDEPENDENT_DELIVERY.md)选取目标。[目录 API](deploy/catalog-api/README.md)由 `Catalog API` 单独构建候选，已接管后通过 `Stage catalog API` 的 `live-*` 操作发布和恢复。平台镜像的 `catalog-package` 用于原路由、登录和组合实现，不能用目录网页或主站 API 的回退代替独立目录版本恢复。

工作台、管理中心前端各自从主干构建和发布。只改专属代码不触发主站 CI。各自按项目队列和主机锁独立切换，主站手动全栈恢复沿用已登记的前端版本，不补发这两项。跨项目的首次挂载、证书或共享协议变更另行协调。

- [圈子](apps/forum/README.md)：页面由 **Forum site** 构建与回退。主站、圈子域和游戏域按各自身份加载同一个已验收版本；Web 的 build:forum 仅构建登录、SEO 和路由外壳。
- 数据库连接：总上限 30、维护预留 4。主 API 与业务任务合用 12 个名额；三项业务任务启用前，先将主 API 从 5+7 切到 5+4 并核实生效。通用任务 1、独立内容任务 2、目录 2、工作台 API 2、待办提醒 1、六项独立 API 各 1。详见[进程预算](apps/api/app/db/capacity.py)与[任务交接](deploy/project-jobs/README.md)，预留不代表已接管。
- 只改连接池时，增量 Deploy 先核对实例、可用镜像、原域健康和迁移版本，再按 API → worker 的顺序切换。失败后按配对的旧镜像恢复，不降数据库。如果中断，确认没有后续版本及依赖新限额的服务，再于 **Deploy** 的 `recover_pool` 指定本次提交全号恢复；此字段留空是原手动全栈发布，不能当作恢复使用。
- 工作台：在 **Desk operations** 检查 `health`。已启用站点随输入变更更新，保留 `/` 开关与 `/desk/`。回退版本用 `rollback-version`，填当前登记版本 `expected_revision` 和保留的旧版本 `source_revision`（均为完整提交号）。`rollback-desk` 会撤销入口与首页接管，不能充当版本回退。
- 管理中心：从 **Admin Web** 单独构建、发布、回退或恢复；同时变更 API 或编排时先核对实际发布回执。具体条件见 [管理中心发布说明](apps/admin/RELEASE.md)。
- 线上核对：受新流程管理的 HTML 分别携带 `desk-revision` 和 `admin-revision`。核对原域入口、主脚本和预期版本；回退至引入标记之前的旧版时按登记镜像和实际页面核对。

站内游戏的目录、图片 CDN、数据迁移、分阶段发布及验收要求见 [站内游戏开发与部署规范](docs/INTERNAL_GAME_DEVELOPMENT_DEPLOYMENT.md)。开始此类任务前先读项目 `AGENTS.md` 和该文档，不把本地完成当成已经上线。

```powershell
pnpm typecheck:web
pnpm lint:web
pnpm build:web
pnpm lint:api
```

`pnpm test:api` 需要事先配置可用的测试数据库，不能直接使用默认本地地址运行。部署前检查迁移、目录图片与 API 配置；部署后检查 `/healthz`、首页目录、投稿审核及图片访问。不要删除持久化的 MySQL、上传文件和备份目录。
