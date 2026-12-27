# 主域和游戏域的历史工具

此应用保留三条既有入口，不替代独立工具箱。操作表格、名单和图片都留在浏览器，无需上传用户文件。

- `/tools/excel-formulas`：教程定位、分享链接及练习工作簿。公式试算和工作簿处理分别由 `formulaTrial.worker.ts`、`localWorkbook.worker.ts` 执行。
- `/tools/list-compare`：保留片段，固定跳至 `/tools/excel-formulas?op=compare`，不继承其他查询。
- `/tools/bead-pattern`：原图取样、色卡和导出；量化由 `algorithm.worker.ts` 执行。示例、来源和许可仍通过原域 `public/tools` 与 `public/licenses` 对应地址提供。
- `/tools` 仍跳转到工具箱，保留原查询和片段。反馈、语言、统计和统一登录由共享浏览器入口接入；工具不拥有主站或工作台首页。

## 开发与交付

依赖与根工作区隔离。使用 Node 22 和 pnpm 11.1.1，在本目录执行 `pnpm install --frozen-lockfile`。`pnpm dev` 和 `pnpm dev:games` 分别模拟主域和游戏域。联调可用原 Web 开发服务器打开上述原地址；各自依赖需事先就绪。单元测试在 `src/features`，浏览器入口回归仍在 [Web 冒烟测试](../web/tests/smoke)。

[工具工作流](../../.github/workflows/local-tools.yml) 从同一提交生成 `dist/main` 和 `dist/games`，两个构建以一个版本切换与回退。`LOCAL_TOOLS_REVISION` 绑定入口、样式、分块和线程，`current.json` 由发布脚本生成。首次预置不代表原址已接管；切换前保留旧 Web 版本。验收需分别检查实际启用的域名、三个线程、练习文件、示例与许可、旧页面分块、查询和锚点。保留原域和用户已有数据，不随发布复制账号或浏览器存储。
