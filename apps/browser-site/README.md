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

## 首次交接

1. 从最新已验证主干运行对应应用的 `prepare`，或由首次发布自动预置。主站发布前要保留旧 Web 与挂载配方。应用代码通过各自锁文件构建；目录自身改动不触发主站流水线。共用源码改变时，相关应用分别构建和验收。仅更新发布脚本时校验制品，不自动更换应用版本。
2. [操作器](../../.github/scripts/browser_sites.py) 检查版本号、入口、脚本、样式、分块及媒体类型。每套包不超过 192 个文件、24 MiB，单个文件不超过 8 MiB。工具另验三个计算线程和八个固定下载件。文件超出范围或缺失时不切换。入口保留旧地址，动态资源只按完整提交号访问；API 继续提供已接管页面的 SEO 首屏。
3. Web 镜像加载前检查预置目录；任意一个缺失都不能撤旧 Web 入口。挂载后从在用域名复核版本清单与实际文件，再核实浏览器页面和交互。`/game-library-transfer` 留在主域；工作台首页标记与游戏域跳转标记不属于目录发布，不可顺带更改。

## 更新和恢复

日常发布只在本应用目录持锁切换 `current`；不停止其他进程。保留旧版本以支持在读标签页。资源验收失败会尝试换回原指针并复核。手动 `rollback` 需要精确填写当前提交 `current` 和已安装的不同版本 `restore`，不安装包、不重编译。恢复目标若仍不通过，保留恢复目标并排查，不重放业务操作。首次接管没有可用前版时必须恢复旧 Web 和挂载配置，不能只换指针。

本地联调用根目录 `pnpm dev:web` 或 `pnpm dev:games` 访问原路径。独立包需在其目录按锁安装；只构建本应用时使用 Node 22、pnpm 11.1.1，从[公共工作流](../../.github/workflows/browser-site.yml)读取环境、版本与命令。正式构建不使用开发服务器转发路径。
