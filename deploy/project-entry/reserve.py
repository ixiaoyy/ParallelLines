"""先登记空入口，再正常发布网关。此步骤不读密钥、不切流、不替换生产进程。"""

import os
from pathlib import Path
import runpy
import stat
import subprocess
import sys

ROOT = Path("/opt/parallellines")
sys.path[:0] = [str(ROOT / ".github/scripts"), str(ROOT / "deploy/project-api")]
from release import BASE, ROUTES, persist, private, require, revision

HOME = BASE / "project-entry"
MOUNT = BASE / "project-entry-mounted"


def directory(path, mode):
    """仅新建路径可以设权限，既有文件或目录权限不符则停止。"""
    if not os.path.lexists(path):
        path.mkdir(mode=mode)
        path.chmod(mode)
    info = path.lstat()
    require(path.resolve(strict=True) == path and stat.S_ISDIR(info.st_mode)
            and info.st_uid == info.st_gid == 0 and stat.S_IMODE(info.st_mode) == mode, "unsafe_entry_directory")


def prepare():
    """登记两个空的只读网关挂载，另设只供入口写入的缓存代次目录。"""
    require(ROUTES.resolve(strict=True) == ROUTES and private(ROUTES / "enabled") == b"v1\n",
            "project_routes_unavailable")
    directory(HOME, 0o700)
    directory(HOME / "run", 0o755)
    directory(HOME / "routes", 0o700)
    directory(ROUTES / "entry-cache", 0o700)
    require(not any((HOME / "routes").iterdir()) and not os.path.lexists(HOME / "route-pending.json"),
            "entry_already_used")
    if os.path.lexists(MOUNT):
        require(private(MOUNT) == b"v1\n", "invalid_mount_receipt")
    else:
        persist(MOUNT, b"v1\n")


if __name__ == "__main__":
    try:
        _, ver = sys.argv
        require(os.geteuid() == 0 and ROOT.resolve(strict=True) == ROOT and Path.cwd() == ROOT
                and sys.flags.isolated and sys.dont_write_bytecode, "unexpected_host")
        subprocess.run(["git", "diff", "--quiet", "--no-ext-diff", revision(ver), "--", "."],
                       check=True, timeout=15, stderr=subprocess.DEVNULL)
        os.umask(0o077)
        locks = runpy.run_path(str(ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"))
        with locks["existing_tls_lock"](locks["LOCK_FILE"]):
            prepare()
        print(f"entry_reserved platform={ver} routes=unchanged")
    except Exception as exc:
        raise SystemExit("entry_reserve_failed:" + type(exc).__name__) from None
