"""前端镜像交接：主站保留双标签，独立管理中心只交付不可变的提交标签。"""

import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import threading

from deploy_artifacts import ADMIN_ARCHIVE_LIMIT, checksum, content_digest, revision, write_json

WEB = "parallellines-web"
ADMIN = "parallellines-admin-web"
CATALOG_API = "parallellines-catalog-api"
COMMUNITY_API = "parallellines-community-api"
DESK_API = "parallellines-desk-api"
DESK_REMINDERS = "parallellines-desk-reminders"
BACKEND = "parallellines-backend"
PROJECT_ENTRY = "parallellines-project-entry"
PROJECT_JOBS = {f"parallellines-jobs-{name}" for name in ("afei", "admin", "desk")}
PROJECT_APIS = {f"parallellines-project-{name}" for name in (
    "community", "admin", "afei", "wish-star", "dongjing", "parallel-life",
)}
METADATA_LIMIT = 4 * 1024 * 1024
REVISION_LABEL = "org.opencontainers.image.revision"
MANIFEST_TYPES = {"application/vnd.oci.image.manifest.v1+json",
                  "application/vnd.docker.distribution.manifest.v2+json"}
CONFIG_TYPES = {"application/vnd.oci.image.config.v1+json",
                "application/vnd.docker.container.image.v1+json"}
LAYER_TYPES = {"application/vnd.oci.image.layer.v1.tar",
               "application/vnd.oci.image.layer.v1.tar+gzip",
               "application/vnd.oci.image.layer.v1.tar+zstd",
               "application/vnd.docker.image.rootfs.diff.tar",
               "application/vnd.docker.image.rootfs.diff.tar.gzip"}


def image_tags(sha: str, image: str) -> list[str]:
    """主站沿用双标签；后台、独立 API 和执行器只接受各自的完整提交标签。"""
    if (image not in (WEB, ADMIN, CATALOG_API, COMMUNITY_API, DESK_API, DESK_REMINDERS, BACKEND, PROJECT_ENTRY)
            and image not in PROJECT_APIS | PROJECT_JOBS):
        raise ValueError("invalid_image_family")
    tags = [f"{image}:{revision(sha)}"]
    return tags if image != WEB else tags + [f"{image}:latest"]


def archive_name(sha: str, image: str = WEB) -> str:
    """返回完整提交 ID 对应的归档名，不接受分支或任意路径。"""
    return f"{image}-{revision(sha)}.tar.gz"


def config_identity(config: dict, sha: str) -> dict:
    """提取当前单平台 config 的公开身份；不返回 Env 或其他运行配置。"""
    if (config.get("os") != "linux" or config.get("architecture") != "amd64"
            or config.get("variant", "") not in ("", None)):
        raise ValueError("web_image_platform_not_linux_amd64")
    if config.get("config", {}).get("Labels", {}).get(REVISION_LABEL) != sha:
        raise ValueError("web_image_revision_mismatch")
    rootfs = config.get("rootfs", {})
    layers = rootfs.get("diff_ids")
    if (rootfs.get("type") != "layers" or not isinstance(layers, list) or not layers
            or any(content_digest(value) != value for value in layers)):
        raise ValueError("web_image_rootfs_invalid")
    return {"platform": {"os": "linux", "architecture": "amd64", "variant": ""},
            "rootfs_diff_ids": layers, "image_revision": sha}


def archive_identity(archive: Path, sha: str, image: str = WEB, *, check_config=None) -> dict:
    """从 docker-save 归档原始 config bytes 取摘要，不解包、不重序列化 config。"""
    revision(sha)
    with tarfile.open(archive, "r:gz") as bundle:
        members = bundle.getmembers()
        names = [member.name for member in members]
        if len(names) != len(set(names)):
            raise ValueError("web_archive_duplicate_member")

        def read_member(name: str) -> bytes:
            member = bundle.getmember(name)
            if not member.isfile() or member.size > METADATA_LIMIT:
                raise ValueError("web_archive_metadata_invalid")
            return bundle.extractfile(member).read(METADATA_LIMIT + 1)

        manifest = json.loads(read_member("manifest.json"))
        # 一个站点只接收自己的精确标签；多余别名会在 docker load 时改动其他版本。
        tags = image_tags(sha, image)
        if (not isinstance(manifest, list) or len(manifest) != 1
                or sorted(manifest[0].get("RepoTags", [])) != sorted(tags)):
            raise ValueError("web_archive_alias_or_platform_ambiguous")
        entry = manifest[0]
        name = entry.get("Config", "")
        if not re.fullmatch(r"(?:[0-9a-f]{64}\.json|blobs/sha256/[0-9a-f]{64})", name):
            raise ValueError("web_archive_config_path_invalid")
        raw = read_member(name)
        digest = "sha256:" + hashlib.sha256(raw).hexdigest()
        if name.removesuffix(".json").split("/")[-1] != digest.removeprefix("sha256:"):
            raise ValueError("web_archive_config_digest_mismatch")
        config = json.loads(raw)
        identity = config_identity(config, sha)
        # 服务可就地核对镜像入口与默认环境，不能向公开回执添加运行配置。
        if check_config is not None:
            check_config(config["config"])
        layers = entry.get("Layers", [])
        if (not isinstance(layers, list) or len(layers) != len(identity["rootfs_diff_ids"])
                or any(not bundle.getmember(layer).isfile() for layer in layers)):
            raise ValueError("web_archive_layers_missing")
        return {"image_config_digest": digest, **identity}


def platform_archive(*, seal: bool) -> None:
    """封存或复核主干增量发布的后端制品；仅允许工作台已接管的 platform 配方。"""
    sha = revision(os.environ["GITHUB_SHA" if seal else "DEPLOY_SHA"])
    source = os.environ["GITHUB_RUN_ID" if seal else "SOURCE_RUN_ID"]
    directory = Path(os.environ["RUNNER_TEMP"]) / "platform-image"
    archive = directory / "backend.tar.gz"
    receipt = directory / "backend.json"

    def check_platform(config):
        """先核对平台接管标签，避免把组合版交给启用独立服务的主机。"""
        labels = config.get("Labels") or {}
        if (labels.get("io.parallellines.desk-bridge") != "v1"
                or labels.get("io.parallellines.catalog-bridge") != "r2-v1"):
            raise ValueError("platform_archive_bridge_mismatch")

    # 压缩包仍按原提交和运行校验；差量传输额外绑定 Docker 原始 tar 的完整字节。
    with gzip.open(archive, "rb") as stream:
        tar_digest = hashlib.file_digest(stream, "sha256").hexdigest()
    data = {
        "revision": sha, "run_id": source, "archive_sha256": checksum(archive),
        "tar_sha256": tar_digest,
        "identity": archive_identity(archive, sha, BACKEND, check_config=check_platform),
    }
    if seal:
        write_json(receipt, data)
    elif data != json.loads(receipt.read_text(encoding="utf-8")):
        raise ValueError("platform_archive_identity_mismatch")
    else:
        # 接收方仍对实际到达的字节核对该摘要，不能取上传后另外计算的摘要。
        print(data["archive_sha256"])


def receipt_identity(receipt: dict, sha: str, run_id: str, image: str = WEB) -> dict:
    """正常自动链只接受显式 schema 2；旧清单须另走人工确认入口。"""
    if (receipt.get("schema") != 2 or receipt.get("revision") != revision(sha)
            or receipt.get("run_id") != str(run_id)
            or receipt.get("image") != f"{image}:{sha}"
            or receipt.get("archive") != archive_name(sha, image)):
        raise ValueError("web_artifact_identity_mismatch_schema_2_required")
    content_digest(receipt.get("image_id"))
    content_digest(receipt.get("image_config_digest"))
    # 复用 config 约束，拒绝错误平台、无序/缺失 RootFS 和错误 revision。
    identity = config_identity({**receipt.get("platform", {}),
                                "config": {"Labels": {REVISION_LABEL: receipt.get("image_revision")}},
                                "rootfs": {"type": "layers", "diff_ids": receipt.get("rootfs_diff_ids")}}, sha)
    return {"image_config_digest": receipt["image_config_digest"], **identity}


def write_receipt(directory: Path, sha: str, image_id: str, image_revision: str, run_id: str,
                  image: str = WEB) -> None:
    """绑定原 native ID 审计值和独立 config 摘要；两者含义不得混用。"""
    revision(sha)
    if image_revision != sha:
        raise ValueError("built_image_revision_mismatch")
    content_digest(image_id)
    archive = directory / archive_name(sha, image)
    identity = archive_identity(archive, sha, image)
    digest = checksum(archive)
    write_json(directory / "web-image.json", {
        "schema": 2, "revision": sha, "run_id": str(run_id),
        "image": f"{image}:{sha}", "image_id": image_id,
        "archive": archive.name, "archive_sha256": digest, **identity,
    })
    (directory / f"{archive.name}.sha256").write_text(f"{digest}  {archive.name}\n", encoding="ascii")
    (directory / f"{image}-{sha}.image-id").write_text(image_id + "\n", encoding="ascii")
    (directory / f"{image}-{sha}.image-config-digest").write_text(
        identity["image_config_digest"] + "\n", encoding="ascii")


def export_web_images(root: Path, sha: str, run_id: str, *, admin: bool = False,
                      include_forum: bool = True, shell: str | None = None) -> None:
    """导出本次实际构建的外壳；后台独立交付。圈子业务包和版本选择不在此处。"""
    revision(sha)
    shells = [WEB, "parallellines-games-web"]
    if include_forum:
        shells.insert(1, "parallellines-forum-web")
    # 自动构建每个作业只导出自己的双标签归档；手动全栈与后台沿用原入口。
    if shell is not None:
        selected = "parallellines-" + shell
        if admin or selected not in shells:
            raise ValueError("unexpected_web_shell")
        shells = [selected]
    for image in ([ADMIN] if admin else shells):
        directory = root / f"{image}-image"
        directory.mkdir(parents=True, exist_ok=True)
        archive = directory / f"{image}-{sha}.tar.gz"
        tagged = f"{image}:{sha}"
        # 保留 docker 与 gzip 任一端失败时的退出语义；标签通过固定脚本的位置参数传入。
        tags = [tagged] if admin else [tagged, f"{image}:latest"]
        with archive.open("wb") as stream:
            subprocess.run(["bash", "-o", "pipefail", "-c", 'docker save "$@" | gzip -1',
                            "export-web", *tags], stdout=stream, check=True, timeout=600)
        if image in (WEB, ADMIN):
            image_id, image_revision = (
                subprocess.check_output(["docker", "image", "inspect", "--format", fmt, tagged],
                                        text=True, timeout=30).rstrip("\n")
                for fmt in ("{{.Id}}", f'{{{{ index .Config.Labels "{REVISION_LABEL}" }}}}'))
            write_receipt(directory, sha, image_id, image_revision, run_id, image)
        else:
            with (directory / f"{archive.name}.sha256").open("wb") as stream:
                subprocess.run(["sha256sum", archive.name], cwd=directory, stdout=stream, check=True, timeout=120)


def verify_web(directory: Path, sha: str, run_id: str, image: str = WEB) -> dict:
    """拒绝错提交、错来源或损坏产物，不自动换 SHA 或重新构建兜底。"""
    archive = directory / archive_name(sha, image)
    receipt = json.loads((directory / "web-image.json").read_text(encoding="utf-8"))
    identity = receipt_identity(receipt, sha, run_id, image)
    digest = checksum(archive)
    if receipt.get("archive_sha256") != digest:
        raise ValueError("web_artifact_archive_changed")
    expected = f"{digest}  {archive.name}\n"
    if (directory / f"{archive.name}.sha256").read_text(encoding="ascii") != expected:
        raise ValueError("web_artifact_checksum_sidecar_changed")
    if (directory / f"{image}-{sha}.image-id").read_text(encoding="ascii") != receipt["image_id"] + "\n":
        raise ValueError("web_artifact_image_sidecar_changed")
    if ((directory / f"{image}-{sha}.image-config-digest").read_text(encoding="ascii")
            != identity["image_config_digest"] + "\n"):
        raise ValueError("web_artifact_config_sidecar_changed")
    if archive_identity(archive, sha, image) != identity:
        raise ValueError("web_artifact_config_identity_changed")
    return receipt


def read_metadata(command: list[str]) -> bytes:
    """执行有限时本机只读命令；错误不回显可能含运行配置的 stdout/stderr。"""
    try:
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    except FileNotFoundError:
        raise ValueError("metadata_tool_missing:" + command[0]) from None
    except PermissionError:
        raise ValueError("metadata_command_failed_check_local_permissions:" + command[0]) from None
    expired = threading.Event()

    def deadline() -> None:
        expired.set()
        process.kill()

    # 限制实际读取量；只检查 communicate 完成后的长度不能限制内存占用。
    timer = threading.Timer(30, deadline)
    with process:
        timer.start()
        try:
            raw = process.stdout.read(METADATA_LIMIT + 1)
            if len(raw) > METADATA_LIMIT:
                process.kill()
            process.wait()
        finally:
            timer.cancel()
    if expired.is_set():
        raise ValueError("metadata_command_timeout:" + command[0])
    if len(raw) > METADATA_LIMIT:
        raise ValueError("metadata_output_too_large")
    if process.returncode:
        raise ValueError("metadata_command_failed_check_local_permissions:" + command[0])
    return raw


def verify_loaded(sha: str, expected_digest: str, expected_identity: dict | None = None,
                  run=read_metadata, *, image: str = WEB) -> dict:
    """只读核验当前产品的全部交付标签；classic 比 config ID，containerd 校验小 blob 内容链。"""
    revision(sha)
    content_digest(expected_digest)
    # 只读取公开身份字段，禁止将完整 inspect Config/Env 打入日志或交接清单。
    template = ('{"id":{{json .Id}},"descriptor":{{json (index . "Descriptor")}},'
                '"os":{{json .Os}},"architecture":{{json .Architecture}},'
                '"variant":{{json (index . "Variant")}},"rootfs":{{json .RootFS}},'
                '"revision":{{json (index .Config.Labels "' + REVISION_LABEL + '")}}}')
    tags = image_tags(sha, image)
    records = [json.loads(line) for line in run([
        "docker", "image", "inspect", "--format", template,
        *tags]).splitlines()]
    if len(records) != len(tags) or any(item["id"] != records[0]["id"] for item in records):
        raise ValueError("loaded_image_alias_mismatch")
    native_id = content_digest(records[0]["id"])
    identities = [config_identity({"os": item.get("os"), "architecture": item.get("architecture"),
                                   "variant": item.get("variant"),
                                   "config": {"Labels": {REVISION_LABEL: item.get("revision")}},
                                   "rootfs": {"type": item.get("rootfs", {}).get("Type"),
                                              "diff_ids": item.get("rootfs", {}).get("Layers")}}, sha)
                  for item in records]
    if any(item != identities[0] for item in identities):
        raise ValueError("loaded_image_alias_metadata_mismatch")
    identity = {"image_config_digest": expected_digest, **identities[0]}
    if expected_identity is not None and identity != expected_identity:
        raise ValueError("loaded_image_receipt_metadata_mismatch")
    descriptors = [item.get("descriptor") for item in records]
    if all(item is None for item in descriptors):
        if native_id != expected_digest:
            raise ValueError("classic_image_config_digest_mismatch")
        store = "classic"
    else:
        # native ID 在 containerd store 表示 manifest，不跨存储类型直接比较 .Id。
        for descriptor in descriptors:
            if (not isinstance(descriptor, dict) or descriptor.get("digest") != native_id
                    or descriptor.get("mediaType") not in MANIFEST_TYPES
                    or type(descriptor.get("size")) is not int
                    or not 0 < descriptor["size"] <= METADATA_LIMIT):
                raise ValueError("loaded_descriptor_not_single_manifest")
        if any((d["size"], d["mediaType"]) != (descriptors[0]["size"], descriptors[0]["mediaType"])
               for d in descriptors):
            raise ValueError("loaded_descriptor_alias_mismatch")
        info = json.loads(run(["docker", "info", "--format", "{{json .Containerd}}"]))
        address = info.get("Address") if isinstance(info, dict) else None
        namespace = info.get("Namespaces", {}).get("Containers") if isinstance(info, dict) else None
        if (not isinstance(address, str) or not address.startswith("/")
                or not isinstance(namespace, str) or not re.fullmatch(r"[a-zA-Z0-9_.-]+", namespace)):
            raise ValueError("local_containerd_address_or_namespace_unavailable")
        ctr = shutil.which("ctr")
        if not ctr:
            raise ValueError("containerd_ctr_missing_no_install_or_fallback")

        def blob(digest: str, size: int) -> bytes:
            raw = run([ctr, "--address", address, "--namespace", namespace, "content", "get", digest])
            if len(raw) != size or "sha256:" + hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError("containerd_blob_digest_or_size_mismatch")
            return raw

        manifest = json.loads(blob(native_id, descriptors[0]["size"]))
        config = manifest.get("config", {})
        if (manifest.get("schemaVersion") != 2
                or manifest.get("mediaType") != descriptors[0]["mediaType"]
                or config.get("mediaType") not in CONFIG_TYPES
                or config.get("digest") != expected_digest or type(config.get("size")) is not int
                or not 0 < config["size"] <= METADATA_LIMIT):
            raise ValueError("loaded_manifest_config_mismatch")
        raw_identity = config_identity(json.loads(blob(expected_digest, config["size"])), sha)
        layers = manifest.get("layers")
        if (raw_identity != identities[0] or not isinstance(layers, list)
                or len(layers) != len(raw_identity["rootfs_diff_ids"])):
            raise ValueError("loaded_config_rootfs_mismatch")
        for layer in layers:
            if (not isinstance(layer, dict) or layer.get("mediaType") not in LAYER_TYPES
                    or type(layer.get("size")) is not int or layer["size"] < 0):
                raise ValueError("loaded_manifest_layer_descriptor_invalid")
            content_digest(layer.get("digest"))
        store = "containerd"
    return {"store": store, "native_image_id": native_id, **identity}


def add_image_options(command, name: str) -> None:
    """为选中的镜像命令登记参数；主站的单文件部署门禁不需要这些依赖。"""
    command.add_argument("--sha", required=True)
    if name == "archive-identity":
        command.add_argument("--archive", type=Path, required=True)
    elif name == "verify-loaded":
        command.add_argument("--receipt", type=Path)
        command.add_argument("--run-id")
        command.add_argument("--expected-config-digest")
    else:
        command.add_argument("--directory", type=Path, required=True)
        command.add_argument("--run-id", required=True)
        if name == "export-web":
            group = command.add_mutually_exclusive_group()
            group.add_argument("--skip-forum-shell", action="store_true")
            group.add_argument("--shell", choices=("web", "forum-web", "games-web"))


def run_image_command(parser, args) -> None:
    """沿用 deploy_artifacts 的命令、校验及输出，避免主机独立脚本携带镜像处理逻辑。"""
    if args.command in ("export-web", "export-admin"):
        export_web_images(args.directory, args.sha, args.run_id, admin=args.command == "export-admin",
                          include_forum=args.command == "export-web" and not args.skip_forum_shell,
                          shell=args.shell if args.command == "export-web" else None)
    elif args.command == "verify-admin":
        if (args.directory / archive_name(args.sha, ADMIN)).stat().st_size > ADMIN_ARCHIVE_LIMIT:
            parser.error("admin_archive_too_large")
        receipt = verify_web(args.directory, args.sha, args.run_id, ADMIN)
        print(receipt["archive_sha256"], receipt["image_config_digest"])
    elif args.command == "verify-web":
        verify_web(args.directory, args.sha, args.run_id)
    elif args.command == "archive-identity":
        print(json.dumps(archive_identity(args.archive, args.sha), sort_keys=True))
    elif args.command == "verify-loaded":
        identity = None
        if args.receipt:
            if not args.run_id:
                parser.error("verify-loaded --receipt requires --run-id")
            identity = receipt_identity(json.loads(args.receipt.read_text(encoding="utf-8")),
                                    args.sha, args.run_id)
            digest = identity["image_config_digest"]
            if args.expected_config_digest and args.expected_config_digest != digest:
                raise ValueError("loaded_config_sidecar_mismatch")
            mode = "schema_2_receipt"
        else:
            # 旧 schema 1 只供操作员先核原归档/收据后显式恢复；自动链没有降级。
            if not args.expected_config_digest or args.run_id:
                parser.error("operator mode requires --expected-config-digest and no --run-id")
            digest = args.expected_config_digest
            mode = "explicit_operator_config_digest"
        print(json.dumps({"mode": mode, **verify_loaded(args.sha, digest, identity)}, sort_keys=True))
