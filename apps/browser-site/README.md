# 原域独立前端

主站交接最外层文档；页面实现和依赖各自打包，不把多个应用挂进同一个 Vue 路由器。独立入口与原 Web 共享会话协议、语言、反馈和统计。不复制账号、存档或数据库。切换同域入口不迁移另一个域的浏览器存储。

| 负责人 | 独立输入和工作流 | 版本与验收入口 |
| --- | --- | --- |
| 游戏目录 | `apps/catalog`、[catalog-site](../../.github/workflows/catalog-site.yml) | 主域清单导出、未跳转的 `/games`、未由工作台接管的首页；启用后另验游戏域首页 |
| 阅读端 | `apps/dongjing`、[dongjing](../../.github/workflows/dongjing.yml) | `/dongjing` 与分享查询；主域原访客凭据、登录认领、投稿与收藏 |
| 平行人生 | `apps/parallel-life`、[parallel-life](../../.github/workflows/parallel-life.yml) | 主域 `/parallel-life`，保留图鉴、登录回跳和故事片段，不重放创作请求 |
| 许愿星 | `apps/wish-star`、[wish-star](../../.github/workflows/wish-star.yml) | `/wish-tree` 和 `/wish-tree/share`；片段由浏览器区分原邀请和礼盒入口 |
| 阿废 | `apps/afei`、[afei](../../.github/workflows/afei.yml) | `/play/afei`；原游戏域重定向开启时验收游戏域，单机模式不可作为服务故障退路 |
| 历史工具 | `apps/local-tools`、[local-tools](../../.github/workflows/local-tools.yml) | 原域的 `/tools/excel-formulas`、`/tools/list-compare`、`/tools/bead-pattern`；本机计算、练习文件及许可 |

目录、旧工具、许愿星和阿废分别构建 `main` 与 `games`，两个域使用不同的登录客户端，同一应用成对换版。阅读与平行人生仅使用主域。后台与目录共用 Web 的分类、封面和投稿合同；阅读与后台共用栏目 API 和排版。不要删掉共享清单或将本应用的版本号写到其他应用。原工具箱入口 `/tools` 不变。

## 独立构建输入

每个应用只监听自己维护的目录，公共源码、发布脚本或其他站点的变化不自动替换当前版本。七个 Vue 应用和管理中心各有自己的 `source-lock.json`。清单列出 Git 完整提交号及该应用使用的文件；路径相对 `apps/`。开发、类型检查和构建先用 `prepare.mjs` 从 Git 对象读取这些文件，生成应用内的 `.pinned/`，不读取相邻项目的当前源码。通知铃铛、样式及数据处理在目录、圈子、管理中心各自的 `src/features/notifications/` 维护。

例如只升级圈子的公共登录代码，在 `apps/forum/source-lock.json` 中更新提交号并核对该应用的完整文件清单，再在应用目录用 `node ../browser-site/prepare.mjs --check` 只读核对锁定对象。更新提交号会升级清单中所有文件，须先确认这些差异均属于本次升级。缺失提交时先补齐本地 Git 历史；清单缩小时若提示旧缓存有额外文件，先移走本应用的 `.pinned/` 再生成。不会回退到主干最新文件。正常构建和开发仍使用各应用原有的 pnpm 命令。圣诞树与旧许愿树分别使用原有静态源和独立入口，旧树统计标签单独维护。

## 首次交接

1. 从最新已验证主干运行对应应用的 `prepare`，或由首次发布自动预置。主站发布前要保留旧 Web 与挂载配方。应用代码通过各自锁文件构建；目录自身改动不触发主站流水线。仅更新发布脚本不自动构建或更换应用版本。
2. [操作器](../../.github/scripts/browser_sites.py) 检查版本号、入口、脚本、样式、分块及媒体类型。每套包不超过 192 个文件、24 MiB，单个文件不超过 8 MiB。工具另验三个计算线程和八个固定下载件。文件超出范围或缺失时不切换。入口保留旧地址，动态资源只按完整提交号访问；API 继续提供已接管页面的 SEO 首屏。
3. Web 镜像加载前检查预置目录；任意一个缺失都不能撤旧 Web 入口。挂载后从在用域名复核版本清单与实际文件，再核实浏览器页面和交互。`/game-library-transfer` 留在主域；工作台首页标记与游戏域跳转标记不属于目录发布，不可顺带更改。

## 更新和恢复

日常切换检查本站版本指针及实际静态域名的清单、资源；依赖提供这些资源的静态 Web 和网关，不请求主 API 的页面。外壳加载器仍在 Web 交接时检查。两棵树共用的目录读锁只防止与挂载变更冲突，不占全站 TLS 锁。

日常发布只在本应用目录持锁切换 `current`；不停止其他进程。保留旧版本以支持在读标签页。资源验收失败会尝试换回原指针并复核。手动 `rollback` 需要精确填写当前提交 `current` 和已安装的不同版本 `restore`，不安装包、不重编译。恢复目标若仍不通过，保留恢复目标并排查，不重放业务操作。首次接管没有可用前版时必须恢复旧 Web 和挂载配置，不能只换指针。

本地联调用根目录 `pnpm dev:web` 或 `pnpm dev:games` 访问原路径。独立包需在其目录按锁安装；只构建本应用时使用 Node 22、pnpm 11.1.1，从[公共工作流](../../.github/workflows/browser-site.yml)读取环境、版本与命令。正式构建不使用开发服务器转发路径。
