"""对应用指定的私有子目录补齐 UID 10001 的最小文件权限，不复制或改写业务内容。"""

import ctypes
import errno
import os
from pathlib import Path
import stat
import time

from release import require

UID = 10001
UPLOAD = Path("/data/uploads/parallellines")
BACKUP = Path("/data/backups/parallellines")


def permissions(mask):
    """转换单个主体的 POSIX 位；不放宽组和其他人权限。"""
    return "".join(letter if mask & bit else "-" for letter, bit in zip("rwx", (4, 2, 1)))


def allow(path, need, *, folder):
    """只对没有自定义 ACL 的受控文件添加一个具名用户，已有权限足够时不写入。"""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | (os.O_DIRECTORY if folder else 0))
    try:
        info = os.fstat(fd)
        require((stat.S_ISDIR(info.st_mode) if folder else stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
                and os.path.samestat(info, path.lstat()), "unexpected_storage_entry")
        mode = stat.S_IMODE(info.st_mode)
        perm = (mode >> (6 if info.st_uid == UID else 3 if info.st_gid == UID else 0)) & 7
        if perm & need == need:
            return
        require(info.st_uid != UID and not mode & 0o7000, "storage_owner_mode")
        group, other = (mode >> 3) & 7, mode & 7
        policy = (f"u::{permissions((mode >> 6) & 7)},u:{UID}:{permissions(need | perm)},"
                  f"g::{permissions(group)},m::{permissions(group | need | perm)},o::{permissions(other)}")
        lib = ctypes.CDLL("libacl.so.1", use_errno=True)
        lib.acl_from_text.restype = ctypes.c_void_p
        lib.acl_get_fd.restype = ctypes.c_void_p
        acl = ctypes.c_void_p(lib.acl_from_text(policy.encode("ascii")))
        require(acl.value and lib.acl_valid(acl) == 0, "invalid_file_acl")
        try:
            try:
                os.getxattr(fd, "system.posix_acl_access")
            except OSError as error:
                if error.errno != errno.ENODATA:
                    raise
            else:
                # 前一次已成功的设置可重入，其他具名主体或特殊 ACL 不自动改写。
                old = ctypes.c_void_p(lib.acl_get_fd(fd))
                require(old.value, "acl_read_failed")
                try:
                    require(lib.acl_cmp(old, acl) == 0, "custom_acl_requires_review")
                finally:
                    lib.acl_free(old)
                return
            require(lib.acl_set_fd(fd, acl) == 0, "storage_acl_denied")
        finally:
            lib.acl_free(acl)
    finally:
        os.close(fd)


def prepare_storage():
    """仅授权目录遍历、必要的创建删除和文件读取；写照片使用新文件名，不放开原文件写权限。"""
    require(UPLOAD.resolve(strict=True) == UPLOAD and BACKUP.resolve(strict=True) == BACKUP, "storage_root")
    deadline = time.monotonic() + 60
    count = 0
    for root, rights in ((UPLOAD / "wish-trees", 7), (UPLOAD / "dongjing", 7),
                         (UPLOAD / "feedback", 5), (BACKUP, 7)):
        if not os.path.lexists(root) and root.parent == UPLOAD:
            root.mkdir(mode=0o755)
        require(root.resolve(strict=True) == root, "unexpected_storage_root")
        work = [root]
        while work:
            folder = work.pop()
            allow(folder, rights, folder=True)
            with os.scandir(folder) as entries:
                for item in entries:
                    count += 1
                    require(count <= 100000 and time.monotonic() < deadline, "storage_inventory_limit")
                    require(not item.is_symlink(), "unexpected_storage_link")
                    if item.is_dir(follow_symlinks=False):
                        work.append(Path(item.path))
                    else:
                        require(item.is_file(follow_symlinks=False), "unexpected_storage_file")
                        allow(Path(item.path), 4, folder=False)
