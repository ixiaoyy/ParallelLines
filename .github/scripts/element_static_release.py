"""在 CI 里发布已核验的 Element 静态制品，复用现有静态切换器。"""

import hashlib
import os
from pathlib import Path, PurePosixPath
import re
import runpy
import tarfile
import time
import urllib.request
from urllib.parse import urlsplit


ROOT = Path("/data/services/parallellines-entertainment/runtime")
HOSTS = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"}
LIMIT = 128 * 1024 * 1024
BUNDLE_PATH = re.compile(r"element/bundles/[a-f0-9]{20}/(?:[A-Za-z0-9_@.~-]+/)*[A-Za-z0-9_@.~-]+")


class GitHubAsset(urllib.request.HTTPRedirectHandler):
    """只接收固定 GitHub 发布资产，不接受任意来源或跨站跳转。"""

    def redirect_request(self, request, fp, code, message, headers, new_url):
        target = urlsplit(new_url)
        if target.scheme != "https" or target.hostname not in HOSTS or target.username or target.password:
            raise ValueError("element_static_archive_redirect")
        return super().redirect_request(request, fp, code, message, headers, new_url)


def download(revision, expected, archive):
    """按已审提交取固定包，限制体积和总用时；先验证完整摘要再展开。"""
    url = ("https://github.com/ixiaoyy/parallellines-entertainment/releases/download/"
           f"element-static-{revision}/element-static.tar.gz")
    digest = hashlib.sha256()
    total = 0
    deadline = time.monotonic() + 180
    with (urllib.request.build_opener(GitHubAsset()).open(url, timeout=15) as source,
          archive.open("xb") as output):
        while block := source.read(1024 * 1024):
            total += len(block)
            if total > LIMIT or time.monotonic() >= deadline:
                raise ValueError("element_static_archive_bound")
            digest.update(block)
            output.write(block)
    if digest.hexdigest() != expected:
        raise ValueError("element_static_archive_digest")


def unpack(archive, root):
    """只展开 index、摘要及一个构建批次的 bundle；不接收包内脚本或配置。"""
    names, cohorts, total = set(), set(), 0
    with tarfile.open(archive, "r:gz") as package:
        members = []
        for item in package:
            name = item.name
            if (len(members) >= 2048 or not item.isfile() or name in names
                    or not (name in {"element/index.html", "element.json"} or BUNDLE_PATH.fullmatch(name))
                    or any(part.startswith(".") for part in PurePosixPath(name).parts)
                    or name.endswith((".map", ".key", ".pem"))):
                raise ValueError("element_static_archive_member")
            names.add(name)
            members.append(item)
            total += item.size
            if total > LIMIT:
                raise ValueError("element_static_archive_bound")
            if name.startswith("element/bundles/"):
                cohorts.add(PurePosixPath(name).parts[2])
        if not {"element/index.html", "element.json"} <= names or len(cohorts) != 1:
            raise ValueError("element_static_archive_layout")
        for item in members:
            target = root / item.name
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with package.extractfile(item) as source, target.open("xb") as output:
                while block := source.read(1024 * 1024):
                    output.write(block)
    return next(iter(cohorts))


def release(operation, revision, archive_digest, before, tools):
    """按同一容器前像切换或回退 index；不重建 Synapse、Element 或网关。"""
    if (operation not in ("publish-element-static", "rollback-element-static")
            or not re.fullmatch("[a-f0-9]{40}", revision)
            or not re.fullmatch("[a-f0-9]{64}", archive_digest)
            or not re.fullmatch("[a-f0-9]{64}", before)):
        raise ValueError("element_static_release_arguments")
    if not ROOT.is_dir() or ROOT.resolve(strict=True) != ROOT or ROOT.stat().st_uid != 0:
        raise ValueError("element_static_runtime_root")
    path = ROOT / ("ci-element-static-" + revision)
    write = operation == "publish-element-static"
    # 同版本只创建一次原子切换前像；回退不依赖外部制品仍可下载。
    if write:
        path.mkdir(mode=0o700)
        archive = path / "element-static.tar.gz"
        download(revision, archive_digest, archive)
        cohort = unpack(archive, path / "artifacts")
        for name in ("tavern-invite-web.py", "element-appearance.py"):
            (path / name).write_text(tools[name], encoding="utf-8")
        expected = set(re.findall(rb"bundles/([a-f0-9]{20})/", (path / "artifacts/element/index.html").read_bytes()))
        if expected != {cohort.encode()}:
            raise ValueError("element_static_index_cohort")
        (path / "inputs").write_text(archive_digest + "\n" + before + "\n", encoding="ascii")
    if (path.resolve(strict=True) != path or path.stat().st_uid != 0
            or path.stat().st_mode & 0o077
            or (path / "inputs").read_text(encoding="ascii").splitlines() != [archive_digest, before]):
        raise ValueError("element_static_receipt_preimage")
    # 原发布器自带 SSO 恢复检查、生产写锁、容器身份检查和原子入口切换。
    for name in ("tavern-invite-web.py", "element-appearance.py"):
        file = path / name
        if file.is_symlink() or file.read_text(encoding="utf-8") != tools[name]:
            raise ValueError("element_static_publisher_changed")
    native = runpy.run_path(str(path / "tavern-invite-web.py"))
    routine = native["run"]
    scope = routine.__globals__
    scope["WORK"] = path / "state"
    scope["PACKAGE"] = path / "artifacts"
    previous_reader = scope["read_origin"]

    def check_previous(url, body):
        # 创建前像时约束当前入口；若已有私有回执，原发布器继续按它的 CAS 校验。
        if not (scope["WORK"] / "element/transition.json").exists() and hashlib.sha256(body).hexdigest() != before:
            raise ValueError("element_static_index_preimage")
        previous_reader(url, body)

    scope["read_origin"] = check_previous
    try:
        return routine("element", "apply" if write else "rollback")
    except Exception:
        receipt = scope["WORK"] / "element/transition.json"
        if write and receipt.is_file():
            row = json.loads(native["private_read"](receipt))
            current = native["cmd"](
                ["docker", "exec", row["runtime"]["id"], "cat", "/app/index.html"],
                "element_static_rollback_inspection_failed",
            )
            # 仅在实际切换入口而校验失败时，沿用原专属恢复路径；不为失败的预检切换任何内容。
            if hashlib.sha256(current).hexdigest() == row["after"]:
                routine("element", "rollback")
        raise
