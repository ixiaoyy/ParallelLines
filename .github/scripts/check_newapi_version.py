"""只读核对 New API 运行镜像、编译版本和公网状态，不发起模型请求。"""

import json
import re
import subprocess


def version_docker(*args):
    """只返回选定的身份字段；不展开容器环境。"""
    return subprocess.check_output(["docker", *args], text=True, timeout=12).strip()


def gateway_identity(docker_run):
    """限定在生产网关的 Compose 服务，拒绝多副本或切换中的容器。"""
    cid = docker_run(
        "ps", "-q", "--no-trunc",
        "--filter", "label=com.docker.compose.project=pl-official-candidate-20261030",
        "--filter", "label=com.docker.compose.service=newapi",
    )
    if not re.fullmatch(r"[a-f0-9]{64}", cid):
        raise RuntimeError("gateway_running_instance_not_unique")
    running, image_id = json.loads(
        docker_run("inspect", "--format", "[{{json .State.Running}},{{json .Image}}]", cid)
    )
    if running is not True or not re.fullmatch(r"sha256:[a-f0-9]{64}", image_id):
        raise RuntimeError("gateway_running_image_unavailable")
    return cid, image_id


def public_gateway_status():
    """验证浏览器会访问的原始公网 URL；不跟随重定向，不携带令牌。"""
    response = subprocess.check_output(
        [
            "curl", "--proto", "=https", "--noproxy", "*", "--fail", "--silent", "--show-error",
            "--connect-timeout", "4", "--max-time", "12", "--max-filesize", "1048576",
            "--write-out", "\n%{http_code}", "https://api.pingxingxian.space/api/status",
        ],
        timeout=15,
    )
    body, _, status = response.rpartition(b"\n")
    if status != b"200":
        raise RuntimeError("gateway_public_status_not_ok")
    return json.loads(body)


def verify_public_image(expected_image=None, expected_version=None, *,
                        docker_run=version_docker, read_status=public_gateway_status):
    """镜像批次同时核对制品回执；网页批次只核对当时运行的后端。"""
    cid, image_id = gateway_identity(docker_run)
    if expected_image is not None and image_id != expected_image:
        raise RuntimeError("gateway_image_does_not_match_release")
    label = docker_run(
        "image", "inspect", "--format",
        '{{index .Config.Labels "org.opencontainers.image.version"}}', image_id,
    )
    # 清除本次 --version 进程的环境覆盖；不改变主进程，更不发模型请求。
    compiled = docker_run("exec", "-e", "VERSION=", cid, "/new-api", "--version")
    if not re.fullmatch(r"v[0-9][a-zA-Z0-9._+-]{1,127}", compiled) or label != compiled:
        raise RuntimeError("gateway_image_label_does_not_match_binary")
    if expected_version is not None and compiled != expected_version:
        raise RuntimeError("gateway_binary_does_not_match_release")
    status = read_status()
    if status.get("success") is not True or status.get("data", {}).get("version") != compiled:
        raise RuntimeError("gateway_public_version_does_not_match_image")
    if gateway_identity(docker_run) != (cid, image_id):
        raise RuntimeError("gateway_changed_during_public_version_check")
    print(json.dumps({"public_version": compiled, "running_image_id": image_id, "paid_requests": 0}), flush=True)
