"""仅核对私有上传卷的挂载和权限元数据，不枚举上传内容、不写测试文件。"""

import json
import os
from pathlib import Path
import re
import stat
import sys

if __name__ != "__main__":
    from check_access import ROOT, UPLOADS, docker, writable_upload_mount

TARGET = "/var/lib/parallellines/uploads"
SERVICES = ("api", "worker")
STATIC = ("nginx", "web", "games-web", "forum-web", "admin-web", "desk-web")
FOLDERS = ("catalog-submissions", "_thumbnails/catalog-submissions")

# 容器内仅检查固定目录、单项路径和实际访问位，绝不读取 .env、业务数据或文件内容。
CHECK = """
import json, os
from pathlib import Path

base = Path("/var/lib/parallellines/uploads")
def probe(path):
    try:
        if path.resolve(strict=True) != path or not path.is_dir():
            return None
        meta = path.stat()
        writable = not os.statvfs(path).f_flag & os.ST_RDONLY
        return [meta.st_dev, meta.st_ino, int(os.access(path, os.R_OK | os.X_OK)),
                int(writable and os.access(path, os.W_OK | os.X_OK))]
    except (FileNotFoundError, PermissionError):
        return None

print(json.dumps([os.getenv("UPLOAD_STORAGE_PATH") == str(base), probe(base),
                  *[probe(base / folder) for folder in FOLDERS]]))
"""


def selected():
    """只取现有项目的固定角色，主进程必须唯一；缺失的已启用静态服务单独报告。"""
    rows = docker("ps", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                  "--filter", "label=com.docker.compose.oneoff=False",
                  "--format", '{{.ID}} {{.Label "com.docker.compose.service"}}')
    active = {}
    for row in rows.splitlines():
        cid, name = row.split()
        if name not in SERVICES + STATIC:
            continue
        if name in active or not re.fullmatch("[a-f0-9]{64}", cid):
            raise ValueError
        active[name] = cid
    if not all(role in active for role in SERVICES):
        raise ValueError
    return active


def directory(path):
    """只检查指定路径各级是否为真实目录；区分不存在和非目录、链接等异常。"""
    for node in reversed([path, *path.parents]):
        try:
            info = node.lstat()
        except FileNotFoundError:
            return 0, None
        if not stat.S_ISDIR(info.st_mode):
            return -1, None
    return 1, info


def permissions(meta):
    """输出模式、属主及组是否为目录进程身份；模式位不等价于 ACL 或真实写入。"""
    return [int(oct(stat.S_IMODE(meta.st_mode))[2:]), int(meta.st_uid == 10001),
            int(meta.st_gid == 10001)] if meta else [0, 0, 0]


def overlaps(source, upload):
    """Web 不得挂载上传目录、父目录或其下的其他子树。仅比较宿主路径。"""
    return source == upload or source in upload.parents or upload in source.parents


def inspect_uploads():
    """按角色返回可核对的有限状态，末次检查容器身份防止把两代结果合并。"""
    active = selected()
    bindings = {}
    for name, cid in active.items():
        bindings[name] = json.loads(docker("inspect", "--format", "{{json .Mounts}}", cid)) or []
    roots = {UPLOADS, ROOT / "var/uploads"}
    paths = [UPLOADS, *(UPLOADS / folder for folder in FOLDERS)]
    dirs = [directory(path) for path in paths]
    result = {}
    seen = []
    for name in SERVICES:
        item = next((m for m in bindings[name] if m["Destination"] == TARGET), {})
        source = item.get("Source")
        if source:
            roots.add(Path(source).resolve())
        # 检查容器看到的真实 inode，防止子挂载遮蔽原始目录。未命中时不推测具体原因。
        configured, *stats = json.loads(docker(
            "exec", "-i", active[name], "python", "-I", "-B", "-",
            program="FOLDERS = " + repr(FOLDERS) + "\n" + CHECK, timeout=8,
        ))
        seen.append(stats[0])
        flags = [item.get("Type") == "bind", source == str(UPLOADS), item.get("RW") is True,
                 writable_upload_mount(item), configured]
        for (_, meta), row in zip(dirs, stats, strict=True):
            matches = bool(row and meta and row[:2] == [meta.st_dev, meta.st_ino])
            flags.extend([matches, bool(row and row[2]), bool(row and row[3])])
        result[name] = list(map(int, flags))
    result["same"] = int(bool(seen[0] and seen[1] and seen[0][:2] == seen[1][:2]))
    result["dirs"] = [[status, *permissions(meta)] for status, meta in dirs]
    result["free_mib"] = -1
    result["fs_rw"] = -1
    if dirs[0][1]:
        fs = os.statvfs(UPLOADS)
        result["free_mib"] = fs.f_bavail * fs.f_frsize // (1024 * 1024)
        result["fs_rw"] = int(not fs.f_flag & os.ST_RDONLY)
    result["web"] = []
    for name in STATIC:
        if name not in bindings:
            result["web"].append(-1)
            continue
        exposed = any(
            overlaps(Path(item["Source"]).resolve(), root)
            for item in bindings[name] if item.get("Source") for root in roots
        )
        result["web"].append(int(exposed))
    if selected() != active:
        raise ValueError
    return result


def inspect_once_uploads():
    """限制摘要大小；错误不回显宿主机路径或 Docker 返回。"""
    try:
        raw = json.dumps(inspect_uploads(), separators=(",", ":"))
        if len(raw) > 430:
            raise ValueError
        print(raw)
    except Exception:
        raise SystemExit("upload_mounts_unconfirmed") from None


# RUNNER_ONLY
def probe_source():
    """供两个受控操作共用同一套只读卷检查，不隐式执行任何探针。"""
    import ast

    shared = Path(__file__).with_name("check_access.py").read_text(encoding="utf8")
    source = Path(__file__).read_text(encoding="utf8").split("\n# RUNNER_ONLY\n")[0]
    # 只打包所需的固定常量和两个函数，不运行其他探测，不带出主机环境。
    names = {"ROOT", "UPLOADS", "docker", "writable_upload_mount"}
    parts = []
    for node in ast.parse(shared).body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
        elif isinstance(node, ast.FunctionDef):
            name = node.name
        else:
            continue
        if name in names:
            parts.append(ast.get_source_segment(shared, node))
            names.remove(name)
    if names:
        raise SystemExit("incomplete_mount_checker")
    return "\n".join([source, "import subprocess", *parts])


if __name__ == "__main__":
    if sys.argv[1:] != ["pack"]:
        raise SystemExit(2)
    sys.stdout.buffer.write((probe_source() + "\ninspect_once_uploads()\n").encode("utf8"))
