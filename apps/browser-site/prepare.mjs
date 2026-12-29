/** 按应用的源锁读取已提交文件；本地与 CI 使用同一份清单，不跟随相邻工程工作树。 */
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const apps = fileURLToPath(new URL("../", import.meta.url));
const root = process.cwd();
const { revision, files } = JSON.parse(readFileSync("source-lock.json", "utf8"));
const limit = 64 * 1024 * 1024;
const allowed = /^(?:web\/(?:src|public)|browser-site|wish-tree\/utils)\/[a-zA-Z0-9_.\/-]+$/;
if (dirname(root) !== resolve(apps) || !/^[a-f0-9]{40}$/.test(revision) ||
    !Array.isArray(files) || !files.length || files.length > 1024 ||
    files.some(p => !allowed.test(p) || p.split("/").some(s => !s || s === "." || s === "..")) ||
    new Set(files.map(p => p.toLowerCase())).size !== files.length) {
  throw new Error("invalid application source lock");
}

/** 仅从固定版本读 Git 对象；缺少历史、文件或权限时失败，不改工作树、不代为联网拉分支。 */
function git(args, input) {
  return execFileSync("git", args, {
    cwd: resolve(apps, ".."), input, timeout: 60000, maxBuffer: limit, windowsHide: true,
  });
}

const listing = git(["ls-tree", "-rz", revision, "--", "apps/web/src", "apps/web/public",
  "apps/browser-site", "apps/wish-tree/utils"]).toString().split("\0");
const ids = new Map();
for (const row of listing) {
  const match = /^100(?:644|755) blob ([0-9a-f]{40})\tapps\/(.+)$/.exec(row);
  if (match) ids.set(match[2], match[1]);
}
const selected = files.map(name => {
  if (!ids.has(name)) throw new Error("missing locked input: " + name);
  return ids.get(name);
});
const batch = git(["cat-file", "--batch"], selected.join("\n") + "\n");
const sources = new Map();
let offset = 0;
for (const [index, name] of files.entries()) {
  const end = batch.indexOf(10, offset);
  const [id, kind, length] = batch.toString("ascii", offset, end).split(" ");
  const size = Number(length);
  offset = end + 1;
  if (id !== selected[index] || kind !== "blob" || !Number.isSafeInteger(size) ||
      size < 0 || batch[offset + size] !== 10) throw new Error("invalid source object: " + name);
  sources.set(name, batch.subarray(offset, offset + size));
  offset += size + 1;
}
if (offset !== batch.length) throw new Error("invalid source inventory");

// 只管理本应用的专用缓存。额外文件不能参与下一次解析，拒绝跟随链接或覆盖未知文件。
function checkDirectory(path, prefix = "") {
  if (lstatSync(path).isSymbolicLink()) throw new Error("unsafe source directory");
  for (const item of readdirSync(path, { withFileTypes: true })) {
    const relative = prefix + item.name;
    if (item.isDirectory()) checkDirectory(join(path, item.name), relative + "/");
    else if (!item.isFile() || !sources.has(relative)) {
      throw new Error("unexpected source cache entry: " + relative + "; move .pinned aside before refreshing");
    }
  }
}

if (process.argv[2] !== "--check") {
  const target = join(root, ".pinned");
  if (existsSync(target)) checkDirectory(target);
  for (const [name, data] of sources) {
    const dest = join(target, name);
    if (existsSync(dest) && readFileSync(dest).equals(data)) continue;
    mkdirSync(dirname(dest), { recursive: true });
    const temp = dest + "." + process.pid + ".tmp";
    writeFileSync(temp, data, { flag: "wx" });
    renameSync(temp, dest);
  }
}
console.log(basename(root) + ": " + sources.size + " locked source files at " + revision);
