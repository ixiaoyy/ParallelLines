"""只准备既有上传卷中的两条投稿子树。部署时不触碰应用、配置、密钥或数据库。"""

import os
from pathlib import Path
import secrets
import stat
import subprocess
import sys

if __name__ != "__main__":
    from check_uploads import (
        FOLDERS, ROOT, STATIC, TARGET, UPLOADS, directory, docker, inspect_uploads, selected,
    )

IDENTITY = 10001
TLS = Path("/opt/parallellines-tools/ops/tls.lock")
# 只传入两个已打开子目录的描述符，模拟容器仅挂子树，不要求宿主机上传根对外可遍历。
CREATE = """
import os, sys
a, b = map(int, sys.argv[1:3])
name = sys.argv[3]
if os.geteuid() != 10001 or os.getegid() != 10001 or os.getgroups():
    raise SystemExit(1)
data = sys.stdin.buffer.read(257)
if len(data) != 256:
    raise SystemExit(1)
fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=a)
with os.fdopen(fd, "wb") as stream:
    stream.write(data)
    stream.flush()
    os.fsync(stream.fileno())
# 同一 inode 的第二个名字，验证缩略图子树的写入，不生成第二份样本。
os.link(name, name + ".webp", src_dir_fd=a, dst_dir_fd=b, follow_symlinks=False)
"""
# 依据目录、设备、inode 和随机文件完整内容确认归属，不读同名替换物。
ACCESS = """
import os, stat
for path in paths:
    meta = os.lstat(path)
    if not stat.S_ISREG(meta.st_mode) or (meta.st_dev, meta.st_ino) != ident or meta.st_size != 256:
        raise SystemExit(1)
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW), "rb") as f:
        if not os.path.samestat(meta, os.fstat(f.fileno())) or f.read(257) != payload:
            raise SystemExit(1)
    if remove:
        os.unlink(path)
print("ok")
"""


class Stop(Exception):
    """仅输出受控的阶段标识。"""


def check(condition, reason):
    """条件不满足时不猜测站点、目录或样本归属。"""
    if not condition:
        raise Stop(reason)


def verify_layout(*, prepared):
    """实际挂载与原图、缩略图、静态隔离须同时符合要求。"""
    data = inspect_uploads()
    check(data["same"] and data["fs_rw"] == 1 and data["free_mib"] > 0, "upload_layout")
    check(data["web"] == [0] * len(STATIC), "static_isolation")
    wanted = [1, 700, 1, 1] if prepared else [0, 0, 0, 0]
    check(data["dirs"][1:] == [wanted, wanted], "directory_state")
    for role in ("api", "worker"):
        check(data[role][:8] == [1] * 8, "application_mount")
        if prepared:
            check(data[role][8:] == [1] * 6, "application_access")


def ensure_binding(path, fd):
    """检查固定目录、真实路径及操作前后目录描述符都指向同一对象。"""
    ok, info = directory(path)
    check(ok == 1 and os.path.samestat(info, os.fstat(fd)), "directory_changed")


def verify_private(relative):
    """经真实匿名首跳核对两条路径，禁止把超时、重定向或其他成功页面当拒绝。"""
    for site in ("", "games.", "forum.", "admin.", "img."):
        host = site + "pingxingxian.space"
        public = site == "img."
        path = "/" + relative if public else "/uploads/" + relative
        resolve = [] if public else ["--resolve", host + ":443:127.0.0.1"]
        result = subprocess.run(
            ["curl", "-q", "-sS", "--noproxy", "*", "--connect-timeout", "3", "--max-time", "6",
             "--max-filesize", "65536", *resolve, "-o", "/dev/null", "-w", "%{http_code}",
             "https://" + host + path], capture_output=True, check=True, timeout=8,
        )
        check(result.stdout in (b"401", b"403", b"404"), "public_route_unconfirmed")


def cleanup(created, names, payload, *, keep):
    """只移除本轮自己的小样；失败仅撤销仍为空、身份未变的本次目录。"""
    for (path, fd), name in reversed(list(zip(created, names))):
        ensure_binding(path, fd)
        try:
            info = os.stat(name, dir_fd=fd, follow_symlinks=False)
        except FileNotFoundError:
            continue
        check(stat.S_ISREG(info.st_mode) and info.st_uid == IDENTITY and info.st_size <= 256,
              "sample_changed")
        with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=fd), "rb") as stream:
            check(os.path.samestat(info, os.fstat(stream.fileno()))
                  and stream.read(257) == payload[:info.st_size], "sample_changed")
        os.unlink(name, dir_fd=fd)
    for path, fd in reversed(created):
        ensure_binding(path, fd)
        if not keep:
            path.rmdir()
        os.close(fd)


def prepare():
    """先查清同源和两个目录都缺失，创建后只允许使用本轮随机样本。"""
    ids = selected()
    verify_layout(prepared=False)
    # 缩略图父目录为全站共用设施，本次不能自行新建或修改。
    for path in (UPLOADS, UPLOADS / "_thumbnails"):
        status, meta = directory(path)
        check(status == 1 and not meta.st_mode & 0o002, "parent_unavailable")
    check(selected() == ids, "service_changed")
    check(not os.path.lexists(ROOT / ".deployment/catalog-api/run/active"), "already_active")
    name = secrets.token_hex(16) + ".webp"
    names = (name, name + ".webp")
    relative = [folder + "/" + entry for folder, entry in zip(FOLDERS, names)]
    payload = secrets.token_bytes(256)
    created = []
    success = False
    phase = "directory_create"
    try:
        for folder in FOLDERS:
            path = UPLOADS / folder
            path.mkdir(mode=0o700)
            fd = os.open(path, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
            created.append((path, fd))
            os.fchown(fd, IDENTITY, IDENTITY)
            ensure_binding(path, fd)
        phase = "layout_changed"
        verify_layout(prepared=True)
        phase = "identity_write"
        fds = tuple(fd for _, fd in created)
        subprocess.run(
            [sys.executable, "-I", "-B", "-c", CREATE, *map(str, fds), name],
            user=IDENTITY, group=IDENTITY, extra_groups=[], pass_fds=fds,
            input=payload, capture_output=True, check=True, timeout=6,
        )
        info = os.stat(name, dir_fd=fds[0], follow_symlinks=False)
        check(info.st_nlink == 2 and info.st_uid == info.st_gid == IDENTITY, "sample_identity")
        paths = [TARGET + "/" + rel for rel in relative]
        program = (f"ident = {(info.st_dev, info.st_ino)!r}\npaths = {paths!r}\n"
                   f"payload = {payload!r}\n")
        for role in ("api", "worker"):
            if role == "worker":
                phase = "anonymous_check"
                for item in relative:
                    verify_private(item)
            phase = "worker_delete" if role == "worker" else "api_read"
            code = program + f"remove = {role == 'worker'}\n" + ACCESS
            check(docker("exec", "-i", ids[role], "python", "-I", "-B", "-", program=code,
                         timeout=8) == "ok", "application_check")
        check(not any(os.path.lexists(UPLOADS / rel) for rel in relative), "sample_remains")
        check(selected() == ids, "service_changed")
        success = True
    except (OSError, subprocess.SubprocessError) as exc:
        raise Stop(phase + "_failed") from exc
    finally:
        try:
            cleanup(created, names, payload, keep=success)
        except Exception:
            raise Stop("cleanup_unconfirmed") from None


def execute():
    """与主站、目录预置和域名交接互斥；不重试或打印命令、样本、路径与容器输出。"""
    import fcntl

    os.umask(0o077)
    check(os.geteuid() == 0 and TLS.parent.resolve(strict=True) == TLS.parent, "host")
    with os.fdopen(os.open(TLS, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as lock:
        info = os.fstat(lock.fileno())
        check(stat.S_ISREG(info.st_mode) and not info.st_uid and not info.st_mode & 0o022, "lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        check(os.path.samestat(info, TLS.lstat()), "lock_changed")
        prepare()
    print("private_covers_prepared identity_write api_read anonymous_denied worker_delete empty")


# RUNNER_ONLY
if __name__ == "__main__":
    from check_uploads import probe_source

    code = Path(__file__).read_text(encoding="utf8").split("\n# RUNNER_ONLY\n")[0]
    sys.stdout.buffer.write((probe_source() + "\n" + code + """
try:
    execute()
except Exception as exc:
    print("private_covers_stopped:" + (str(exc) if isinstance(exc, Stop) else "unconfirmed"))
    raise SystemExit(1) from None
""").encode("utf8"))
