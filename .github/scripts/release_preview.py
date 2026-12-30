"""仅供 Runner 和本地推送预览，不传入服务器或独立服务操作包。"""

import io
import json
import os
import re
import subprocess
import sys
from contextlib import redirect_stdout

from release_preflight import OVERLAY, SCRIPT, SHA, migration_chain, run


def pack(target, approved):
    """只传已提交的预检程序、迁移编号及非秘密 worker 隔离规则；不发送工作区内容。"""
    if not SHA.fullmatch(target):
        raise ValueError("invalid_target")
    policy = run("git", "show", target + ":" + OVERLAY)
    manifest = dict(policy=policy, chain=migration_chain(target), approved=approved)
    # repr 将清单封装成单个数据字面量；不解释来自文件的参数或环境变量。
    program = run("git", "show", target + ":" + SCRIPT)
    print("PREFLIGHT_INPUT = " + ascii(manifest))
    print(program)


def compare_scope(target, before, state):
    """推送前复用增量发布路径，比对生产累计差异与本次推送能交付的制品。"""
    from deploy_artifacts import RELEASE_PATHS, release_inputs_changed, revision

    def changes(base, paths):
        return release_inputs_changed(base, target, paths)

    active = [name for name, paths in RELEASE_PATHS.items()
              if not state["revisions"][name] or changes(state["revisions"][name], paths)]
    if state.get("admin_revision"):
        import hashlib
        from deploy_artifacts import ADMIN_RECIPES, ADMIN_REDIRECT_RECIPES
        deployed = state["admin_recipes"]
        for path in ADMIN_RECIPES + ADMIN_REDIRECT_RECIPES:
            if path not in deployed:
                continue
            raw = subprocess.check_output(["git", "show", revision(target) + ":" + path], timeout=15)
            if hashlib.sha256(raw).hexdigest() != deployed[path]:
                raise ValueError("admin_recipe_update_requires_approval")
    print("release=" + (",".join(active) or "none"), file=sys.stderr)
    if "compose" in active and not changes(before, RELEASE_PATHS["compose"]):
        raise ValueError("pending_full_stack_review")
    # 历史变更也可能要求镜像；没有同次推送的输入时应在推送前报告。
    # 两个发布入口变更均需支持续发前次中断的组件；范围仍由生产回执决定。
    helpers = (".github/scripts/deploy_artifacts.py", SCRIPT)
    if "backend" in active and not changes(
        before, RELEASE_PATHS["backend"] + helpers + (".github/workflows/ci.yml",)
    ):
        raise ValueError("pending_backend_checks")
    if "frontend" in active and not changes(
        before, RELEASE_PATHS["frontend"] + RELEASE_PATHS["compose"] + helpers
    ):
        raise ValueError("pending_web_artifact")


def preview(args):
    """生成远端只读检查包，或将审批后的迁移目标与远端差异对照。"""
    if args.mode == "pack":
        pack(args.target, None)
        return
    host = os.environ.get("PL_RELEASE_SSH", "")
    if not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.@-]*", host):
        raise ValueError("set_PL_RELEASE_SSH_for_authorized_main_release")
    approved = os.environ.get("PL_RELEASE_MIGRATIONS", "").split()
    payload = io.StringIO()
    with redirect_stdout(payload):
        pack(args.target, approved)
    result = subprocess.run(
        ["ssh", "-T", "-o", "ConnectTimeout=12", "-o", "BatchMode=yes",
         "-o", "StrictHostKeyChecking=yes", "-o", "UpdateHostKeys=no",
         "-o", "HostKeyAlgorithms=ssh-ed25519", host, "sudo -n python3 -B - probe"],
        input=payload.getvalue().encode("utf-8"), stdout=subprocess.PIPE, timeout=110, check=True,
    )
    compare_scope(args.target, args.before, json.loads(result.stdout))
