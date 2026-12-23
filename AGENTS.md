# 游戏目录局部设计例外（2026-10-29）

- 本节是用户明确授权的新设计，仅游戏目录范围优先于下文通用蓝色按钮规则；其他页面保持原规则。
- 游戏目录采用用户明确授权的「玉青＋温灰」新设计，以 `apps/web/src/pages/catalog/DESIGN.md` 为准，替代旧夜景街机方案。仅目录页及其榜单、投稿弹窗允许墨绿主 CTA（默认 `#315F4E`、悬停玉青 `#3B7864`、按下 `#244E3F`）与白字，焦点使用玉青；通过目录根节点局部变量实现，不修改全站按钮源或其他页面蓝色规则。游戏与正式封面优先，小比例狐狸、书卷等民俗装饰只匹配真实分类；游戏、分类、数量、作者和封面沿用真实 API 与现有映射，不写死参考图示例、不为装饰编造分类。主域 `/` 与 `/games` 保持游戏目录。2026-11-12 用户确认将原完整论坛独立到 `forum.pingxingxian.space`，对外名称为 `圈子`（保留 `forum` 技术标识），导航为 `游戏｜圈子｜工具｜聊天`，工具指向 `tools.pingxingxian.space`，聊天指向 `chat.pingxingxian.space`。论坛同仓共享源码与原 API/账号/数据，使用独立前端构建与发布；旧论坛和帖子链接按可选发布覆盖兼容迁移，未启用前保留原入口。发布前置、域名证书和恢复见 `docs/FORUM_SITE_SPLIT.md`；本地完成不代表上线。不恢复自动资讯、日报、自动发帖或浏览器推送。

---

# 本地验证与测试约定

- **不要默认运行 `pnpm test:api`**：本地测试数据库并不是默认的 `127.0.0.1:3306/parallellines_test`，直接跑会因 MySQL 连接被拒绝产生无效失败。
- 只有在用户明确要求，或用户说明测试数据库已按当前环境配置就绪时，才运行 `pnpm test:api`。
- API 改动默认做轻量验证：`git diff --check`、相关 Python 文件 `python -m py_compile ...`，以及必要的迁移/schema 语法检查。
- Web 改动可默认运行 `pnpm typecheck:web`。

# 直接提交推送约定

- 用户在投产前完成本地检查和测试。直接推送发布时，不重复执行代码检查、类型检查、接口快照比对、架构检查、测试库迁移或业务测试（含后端全量测试）。合并请求（PR）保留原有检查。按变更范围构建和发布，保留版本与产物核验、必要的生产迁移、健康检查、失败保护和回退机制。
- 直接推送 `main` 时，`CI` 负责生成发布范围和所需镜像，`Deploy` 只接收本仓对应提交的成功运行。发布范围标记不是远端测试通过的证明。

- 用户明确要求直接提交并推送时，开发阶段已做的验证不在交付阶段重复运行；不要追加测试、构建、lint、审查或反复查询 Git 状态。只查看一次提交范围，执行必要的 `git add`、`git commit`、`git push`；仅在 Git 命令失败时处理阻断问题。
- 用户说全部改动都提交时才包含暂存、未暂存和未跟踪的交付内容；否则只暂存本次明确交付的文件，保留其他本地工作。
- 临时生成物使用 `.gitignore`。`.gitignore` 不影响已跟踪文件，不用 `assume-unchanged` 或 `skip-worktree` 隐藏真实源码和测试改动。

---

# 品牌 Logo 规范（禁止顺手修改）

- 当前正式站点 Logo 是 `apps/web/public/logo-lines-mark.png`，后台默认配置是 `brand_logo_url="/logo-lines-mark.png"`；浏览器图标是 `apps/web/public/favicon.svg`，默认配置是 `brand_favicon_url="/favicon.svg"`。
- Logo / favicon / 品牌图形属于受保护品牌资产。普通性能优化、页面样式调整、主题色调整、布局重构、组件拆分时，**禁止**替换、重绘、删除、重命名或改默认路径。
- 允许后台管理员通过已有 `brand_logo_url` 配置预览/保存运行时 Logo；但代码里的默认 Logo、内置资源和旧 Logo 兼容映射不能借普通需求顺手改。
- 真正换 Logo 必须是独立、明确的产品/设计需求，并同步检查：`apps/web/src/app/layouts/AppShell.vue`、`apps/web/src/app/layouts/AppShell.scss`、`apps/web/public/*logo*`、`apps/api/app/services/admin.py`、`.trellis/spec/frontend/site-theme-i18n-branding.md`、`.trellis/spec/backend/site-theme-i18n-branding.md`。
- 禁止把 `/logo-lines.png`、`/logo.png`、`/brand-mark.svg` 或 `/favicon.svg` 当作顶栏默认 Logo 的替代品；如需兼容旧值，应继续回退到 `/logo-lines-mark.png`。

---

# 前端配色与按钮规范（ParallelLines / apps/web）

**修改配色前必读。** 不要凭感觉改渐变或「更现代」的实心色；全局只改下面列出的源文件，页面里尽量用 CSS 变量。

## 唯一配置源（改主按钮色必须同步检查整表）

| 用途 | 文件 | 说明 |
|------|------|------|
| **全站主按钮（权威）** | `apps/web/src/shared/styles/button-surfaces.scss` | `--btn-primary-*` **写死 `#409EFF`**，不读 `--primary` |
| 全局设计令牌 | `apps/web/src/shared/styles/tokens.scss` | `--primary: #409eff`（链接、焦点等） |
| Ant Design 运行时主题 | `apps/web/src/app/App.vue` | `theme.token.colorPrimary` / `components.Button` 均为 `#409EFF` |
| 站点品牌运行时注入 | `apps/web/src/shared/theme/siteBranding.ts` | 读后台 `brand_primary_color` 改 `--primary`；**同时强制写回 `--btn-primary-* = #409EFF`** |
| 后台默认品牌色 | `apps/api/app/services/admin.py` | `brand_primary_color` 默认 `#409EFF`（仅新装/未改过库时） |
| 版块 / 标签 tone | `apps/web/src/shared/theme/boardPalette.ts` | 与主按钮蓝无关 |
| `UiButton` | `apps/web/src/shared/ui/Button.vue` | `primary` 走 Ant + `button-surfaces` |
| 顶栏通知中心 | `apps/web/src/features/notifications/components/NotificationBell.*` | 主题点缀用 `--btn-primary-*`，勿再用 `--accent-geek` 绿 |

注入顺序：`main.ts` → `tokens.scss` → `button-surfaces.scss` → 页面加载后 `AppShell` 调用 `applySiteBranding()`。

### 已避免的复发点（2026-05 按钮偏深问题）

1. 后台默认曾是旧深蓝品牌色，`siteBranding` 覆盖 `--primary` → 用 `var(--primary)` 的按钮变深蓝。**现主按钮只用 `--btn-primary-*`，已脱钩。**
2. `App.vue` 曾用非规范蓝色，与 SCSS 不一致。**现已对齐 `#409EFF`。**
3. `siteBranding` 曾把 `--primary-hover` 与深色标题色混色。**已改为与白色混亮。**

### 仍可能「看起来不像 #409EFF」的情况（非主按钮）

| 场景 | 原因 | 处理 |
|------|------|------|
| 链接、标签、图标高亮 | 仍用 `--primary`，跟随后台品牌色 | 后台「品牌主色」改为 `#409EFF`，或改 `siteBranding` 默认值 |
| 新版块页排序 Tab 选中 | 用版块 `--board-mark-bg` 浅底深字 | **设计如此**，不是主按钮 |
| 新页面手写 `background: var(--primary)` 当按钮 | 未走 `--btn-primary-*` | Code review / 改用 `UiButton` 或 `var(--btn-primary-bg)` |
| 数据库里仍是旧深蓝品牌色 | 只影响 `--primary`，不影响主按钮 | 可选：管理后台改设置，或跑 SQL 更新 `brand_primary_color` |
| 侧栏「本周热议」序号 `.rank` | 曾用 `var(--primary)` + 灰底 | **透底**：浅蓝半透明底 + `#409EFF` 数字（非实心按钮） |

## 主色与主按钮（禁止擅自改成浅底深字或渐变按钮）

产品约定：**Element UI 经典主色**，主 CTA 为 **实心 `#409EFF` + 白色文字**。

```text
--primary:         #409eff
--primary-hover:   #66b1ff   /* 悬停略亮 */
--primary-active:  #3a8ee6   /* 按下略深 */
--btn-primary-fg:  #ffffff   /* 主按钮文字始终白色 */
```

### 悬停两套语义（勿混用）

| 类型 | 默认 | 悬停 | 用于 |
|------|------|------|------|
| **实心** `--btn-primary-*` | `#409EFF` 底 + 白字 | `#66B1FF` 底 + 白字 | 发布、登录、实心 Tab 选中 |
| **透底** `--theme-soft-*` | 12% 透明蓝底 + `#409EFF` 字 | 18% 透明蓝底 + `#66B1FF` 字 | 热议序号、标签、全部已读、次要按钮 |

透底元素 **禁止** 悬停时用 `var(--btn-primary-bg-hover)` 铺实心亮蓝底。

- `button-surfaces.scss` 统一覆盖 `ant-btn-primary` 与 `--btn-primary-*` / `--theme-soft-*` 变量。
- 各页自定义 CTA（`RouterLink`、`.hero-link`、`.ask-link`、`.open-board-link` 等）应使用 **`var(--btn-primary-*)`**，不要写死渐变或 `var(--gradient-brand)` 当按钮底。
- **`UiButton tone="primary"`**：蓝底白字（由 `button-surfaces` 驱动）。
- **`UiButton tone="subtle"`**：浅底 `#e0f2fe`（`--bg-selected`）+ `--primary` 文字，用于次要操作。
- **`UiButton tone="success"`**：实心 `#10b981` + 白字（认领、通过等），不要改成浅绿底深字。
- **`UiButton tone="ghost"` / `danger`**：保持现有语义，勿与 primary 混用。

### 不要做的事

- 不要把主按钮改成 **浅蓝底 + 深蓝字**（曾误改，已恢复）。
- 不要用 **`--gradient-brand`** 做主按钮背景（渐变仅装饰，见下）。
- 不要把 `--primary` 改成 非规范蓝色等，除非产品明确要求。

## 品牌渐变（仅装饰，非按钮）

`tokens.scss` 中的 `--gradient-brand` 用于 **Hero 标题「平行线」文字裁剪**、少量视觉点缀，**不用于可点击主按钮**。

```text
--gradient-brand: 135deg #6dd0fa → #5ec4f4 → #66d4cb（柔和青蓝，非 #409EFF 实心）
```

## 版块色 vs 主色蓝（职责分离）

- **蓝色 `#409EFF`**：全站主 CTA（发布、登录提交、筛选 pill「全部」选中、链接型主按钮等）。
- **彩色 tone**（`boardPalette.ts`）：版块卡片、标签、版块页 Hero 徽标、**版块内排序 Tab 选中**（浅底 `--board-mark-bg` + 深字 `--board-mark-fg`），**不要**用主色蓝覆盖版块个性色。

### `boardPalette.ts` slug → tone（摘要）

| tone | slug | accent（强调色） |
|------|------|------------------|
| 1 | resources, experience, engineering, dev | `#ea580c` 暖橙 |
| 2 | health, qna, questions, support | `#65a30d` 柠绿 |
| 3 | news, frontier, frontend | `#6366f1` 紫 |
| 4 | announcements, official | `#ca8a04` 金 |
| 5 | reading, plugins | `#db2777` 粉 |
| 6 | feedback, lounge, chat, community | `#475569` 灰 |

未映射 slug / 标签名：哈希稳定分配到 1–6。修改色值只改 `BOARD_PALETTE`，刷新即全局生效。

版块 Hero 徽标（`.board-hero__mark`）：**浅色底** `--board-mark-bg` + **深色图标** `--board-accent`，不用深色渐变块 + 白图标。

## 文字与背景（常用）

```text
--title: #334155    --text: #475569    --muted: #94a3b8
--bg-app: #f8fafc   --bg-surface: #ffffff   --border: #e2e8f0
--accent-geek: #10b981   /* 高信号 / 成功点缀 */
```

## 改色检查清单

1. 主按钮是否仍通过 `button-surfaces.scss` / `--btn-primary-*`？
2. 版块相关是否只动 `boardPalette.ts`？
3. 是否在单页 SCSS 里写死了 `#409eff` 以外的主按钮色？
4. 排序 Tab（版块页）是否仍为 **版块 tone 浅底深字**，而非全局蓝实心？
5. 改完后刷新首页、版块页、发帖页各看一个 primary 按钮。

---

# 游戏收录与正式封面交付

- 新增、汉化、接入或发布站内游戏前，按需读取 [站内游戏开发与部署规范](docs/INTERNAL_GAME_DEVELOPMENT_DEPLOYMENT.md)，核对本体、CDN、单款网关、目录数据的先后顺序；文档不授予额外上传或部署权限。
- 收录游戏必须配套与游戏实际内容相符的正式封面。禁止把纯文字、分类渐变、色块或默认占位图作为收录交付结果；素材未就绪时，不得以占位图代替完成。
- 素材文件、前端封面映射和静态资源发布清单属于同一项收录需求，必须一起核对和交付。已在本地制作或暂存的相关素材及引用，不得遗漏在本次提交和发布范围之外；其他无关改动仍须保留。
- 提交前沿真实页面调用链核对游戏标识与封面映射，确认实际读取的是正式图片，并检查图片压缩格式、卡片尺寸及裁切效果。
- 每次新增或更新游戏上线，都必须逐款执行封面检查。获得目标环境授权后，先上传本批正式图片并确认公开地址可访问，再发布目录数据和前端引用，避免目录记录先出现而图片尚未就绪。
- 获得上传或发布授权后，必须核对目标环境实际加载的前端版本和图片地址，并以目录页面确实显示对应正式封面作为上线验收。文件存在、上传成功、存储回读通过或部署任务成功，均不能单独代替页面验收。
- 上线后逐款检查真实卡片使用的图片地址返回 `200` 和图片类型，浏览器图片加载成功且自然尺寸大于零，卡片实际显示与裁切正确；保存目录页面截图及检查结果。任一游戏缺图时，本次游戏发布验收未完成，继续修复，不得先报告上线完成。
- 仅完成本地工作时，明确说明尚未上线；发现封面仍是占位、引用缺失、资源访问失败或前端版本未生效时，明确保留未完成项，不得宣称收录已在线上完成。

---

# 图片压缩与按需加载

- 全站新增或替换的位图在交付前必须执行压缩检查，优先采用更小的 WebP 等适合浏览器的格式；已有 WebP 也要检查体积，不因扩展名就认定已优化。只有结果更小且符合画质要求时才采用，不能为压缩重复有损编码已优化图片。
- 复用 `apps/api/scripts/optimize_static_images.py` 离线检查静态图片，默认只预览，显式 `--write` 才写入。游戏精灵、裁切图集及透明装饰默认无损，保留尺寸、RGBA、裁切坐标；动画保留全部帧、时长和循环。不得用铺白、裁切、缺帧或占位图换取体积减少。Logo、favicon 和品牌图形仍遵守上文保护规则，不随普通压缩处理。
- 按实际展示尺寸控制新素材像素与体积；保留必要的原图和旧路径用于兼容、恢复。压缩文件、页面真实引用、CDN 静态发布清单必须同批检查，避免只生成压缩图而页面仍下载原图。交付记录列出优化前后体积及未采用原因。
- 页面非首屏图片默认使用 `loading="lazy"`、`decoding="async"`；首屏关键内容、Logo 和游戏即时交互所需素材不机械懒加载。目录首组或筛选结果的前三张封面立即加载，仅首张设高优先级；非关键装饰不抢占关键封面的请求优先级。移动端不展示的大装饰图应通过响应式图片来源等方式避免下载，不能只用 CSS 隐藏。
- 修改后检查电脑和手机首屏、滚动后图片加载、自然尺寸及裁切；懒加载图片须确认接近可视区后能正常显示，不能只检查标签属性。压缩与本地验证不代表线上生效；CDN 新文件须获得本次目标环境授权后先上传并确认可访问，再发布引用，不自动清缓存、上传或部署。

---

# 游戏目录分批数据与缓存

- 默认发现页使用公开概览和分类游标分页，按横排真实容器、卡片及间距的像素宽度决定请求量。每分类保留一横排，接近纵向可视区才激活，横向滑动临近末尾再补充；不得用全局固定 24 条或先拉完整目录再隐藏卡片冒充分批加载。
- 分类总数、推荐、搜索和作者/贡献榜沿用真实全量语义；未加载的项目不能被算作不存在。搜索、榜单和个人清单等需要完整目录时才按需启用旧接口。图片保持独立懒加载，未知封面形状不通过预加载全部图片来推测；正式封面变更时同步 `coverAspectManifest.ts`。
- 同分类请求串行、游标推进去重，失败保留已加载内容并允许定向重试；离开分类附近不继续补页，离页取消请求。混排只排列新增完整三元组，已展示前缀、焦点和滚动位置不因后续图片或分页结果重新排列。
- 公开概览和分页复用有上限的 60 秒进程内缓存、ETag 协商缓存及前端查询缓存；公开请求不携带身份、访客头或 Cookie。写事务提交成功后失效相应目录缓存，加载期间失效的旧结果不得回填；跨 worker 或外部 AI 导入最多等待 60 秒自然更新，不承诺进程内 clear 能全局即时生效。
- 旧 `/catalog` 含按访客 IP 区分的个人评分，匿名响应同样保持 `private, no-store`。个人评分、登录、后台、待审内容不得进入公开共享缓存；禁止为静态站点性能对全站或所有接口启用共享缓存。图片用新版本地址承接内容变更，不依赖全局清缓存。

---

# 回廊彼岸各关终点行为

- `apps/web/public/games/illusion-prototype/` 的现有关卡及今后新增关卡统一执行：满足本关机关、剧情和阶段条件后，角色真实登上终点台，自动按正常步速走到既定终点标记中心，准确抵达后停止并触发原有通关演出。
- 登台按当前有效终点台面的实际边界和脚下高度判断，包含合法共享接边；不得只依赖道路编号或很小的中心距离。终点标记与平台几何中心不重合时，保留既定标记和演出位置。
- 自动归中期间及通关后，点按道路、WASD 和机关操作均不能改写路线或移动角色；重新开始必须清理归中状态并恢复操作。保留正常行走速度、真实支撑、普通道路的精确落点，以及各关原有前置条件。
- 沿用各关完成演出、下一关或重开入口；末关不得凭空添加下一关。不得为归中改动其他机关、剧情、关卡几何或用户可见文案。
- 终点问题必须逐关检查和验证，不能只修反馈截图所在的一关。每关覆盖偏心落点、平台接边、台面外和错误高度不触发、前置条件未完成不触发、平滑归中且中心才通关、输入锁定及重开恢复；代码回归不能代替真实浏览器或手机验收。
