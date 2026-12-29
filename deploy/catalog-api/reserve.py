"""为主 API 独立升级预留可私有写入的组合版，不启动服务或复用公网写入版。"""

import json
import os

import api_upgrade
import handoff
import handoff_host as machine
import release_preflight as pre
import stage
from backend_pool_release import image_id
from deploy_artifacts import read_release_state, revision
from handoff_host import API_TAG, BACKEND, DEPLOYMENT, ROOT, require, run

# 独立进程无网络、无生产环境文件，不启动服务或迁移，仅验证真实主站导入和封面策略。
PROBE = """
import hashlib
from pathlib import Path
from app.main import app
from catalog_api import uploads
from catalog_api.bridge import route_class
from fastapi.routing import APIRoute

if route_class() is not APIRoute or uploads.PRIVATE_SUBMISSION_COVERS is not True:
    raise ValueError
paths = app.openapi()["paths"]
if "post" not in paths["/api/v1/catalog/submissions"] or "get" not in paths["/healthz"]:
    raise ValueError
print("private_source=" + hashlib.sha256(Path(uploads.__file__).read_bytes()).hexdigest())
"""


def receipt(versions):
    """按升级目标隔离备用记录，不能把其他发布的镜像当成此次恢复点。"""
    return DEPLOYMENT / ("catalog-api-reserve-" + revision(versions["platform"]) + ".json")


def verify_reserved(versions):
    """恢复时不依赖故障 API 或目录健康，仅信任核准版本、不可变 ID 和私有策略。"""
    path = receipt(versions)
    require(pre.catalog_file(path, 0o600), "reserve_missing")
    record = json.loads(stage.private(path, 4096))
    sha = versions["catalog"]
    require(record["versions"] == versions and record["source"] == machine.private_source(sha)
            == machine.private_source(versions["platform"]), "reserve_policy_drift")
    ident = image_id(BACKEND + sha, sha)
    require(ident == record["image"] == pre.candidate_image(sha)["Id"], "reserve_image_changed")
    return ident


def prepare(versions, archive, digest):
    """核实独立恢复镜像及原实例；仅登记已通过隔离导入检查的主 API 备用版。"""
    compose = api_upgrade.embedded()
    require(not any(os.path.lexists(p) for p in (
        api_upgrade.PENDING, api_upgrade.RECEIPT, api_upgrade.archived(versions)
    )), "upgrade_already_recorded")
    head = api_upgrade.sources(versions)
    old = read_release_state(ROOT)["backend"]
    require(old and set(old["containers"]) == {"api", "worker"}, "unknown_backend")
    worker = machine.worker_preimage(versions["previous"], revision(old["revision"]))
    cid, wid = old["containers"]["api"], old["containers"]["worker"]
    require(machine.api_id() == cid and machine.inspect(cid)["Image"] == image_id(
        API_TAG, versions["previous"]
    ) and pre.migration_status(cid) == head, "unexpected_api")
    require(not pre.check_backend(old["containers"], compose), "unsafe_platform")
    others = machine.members()
    require(machine.inspect(wid)["Image"] == worker["image"], "unexpected_worker")
    sha = versions["catalog"]
    require(sha != versions["previous"], "reserve_not_independent")
    policy = machine.cover_snapshot(sha)["source"]
    require(policy == machine.private_source(versions["platform"]), "reserve_policy_changed")
    backup = machine.load_bridge(sha, archive, digest)
    machine.recipe(compose, backup, enabled=False)
    # 不带宿主目录或密钥，按镜像 ID 运行固定的离线探针，禁止拉取和外部网络。
    output = run("docker", "run", "--rm", "--pull", "never", "--network", "none",
                 "--no-healthcheck", "--read-only", "--cap-drop", "ALL",
                 "--security-opt", "no-new-privileges:true", "--entrypoint", "python",
                 "-i", backup["Id"], "-B", "-", data=PROBE, seconds=65)
    require(output.splitlines()[-1:] == ["private_source=" + policy], "reserve_probe_failed")
    require(machine.api_id() == cid and machine.members() == others, "reserve_platform_changed")
    path = receipt(versions)
    if not os.path.lexists(path):
        handoff.write(path, json.dumps({
            "versions": versions, "source": policy, "image": backup["Id"]
        }, sort_keys=True).encode())
    require(verify_reserved(versions) == backup["Id"], "reserve_not_saved")
