import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// 旧命令直接启动 Vite，会绕过管理中心的包脚本。按同一份源锁准备依赖。
execFileSync(process.execPath, ["../browser-site/prepare.mjs"], {
  cwd: fileURLToPath(new URL("../admin", import.meta.url)), timeout: 130_000, windowsHide: true,
});

export { default } from "../admin/vite.config";
