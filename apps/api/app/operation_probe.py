"""只读采样器：在对应设备运行，不连接业务库，不读取命令参数、日志或容器环境。"""

import argparse
import json
import os
import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path

from app.operation_registry import DESKTOP, HOST_ENTRIES, HOST_SLOTS, SERVICES, WORKFLOWS

# pythonw 只隐藏自身。每一个命令行子进程都必须在创建时禁止分配控制台。
NO_CONSOLE = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0


def read(*args: str, timeout: int = 8) -> str:
    """仅供下列固定只读参数调用，不启动 shell，不向回执复制标准错误。"""
    proc = subprocess.run(
        args,
        creationflags=NO_CONSOLE,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        timeout=timeout,
        check=True,
        env={
            **os.environ,
            "LC_ALL": "C",
            "TZ": "UTC",
            "GH_PROMPT_DISABLED": "1",
            "GH_NO_UPDATE_NOTIFIER": "1",
            "GH_NO_EXTENSION_UPDATE_NOTIFIER": "1",
        },
    )
    if len(proc.stdout) > 512 * 1024:
        raise ValueError("probe_too_large")
    return proc.stdout.decode("utf-8-sig").strip()


def timer(name: str) -> dict:
    """只读原定时器的状态、最近触发时间和下一日历时刻。"""
    text = read(
        "systemctl", "show", name, "-p", "ActiveState,LastTriggerUSec,NextElapseUSecRealtime"
    )
    fields = dict(line.split("=", 1) for line in text.splitlines() if "=" in line)
    state = fields.get("ActiveState")
    item = {
        "status": {"active": "enabled", "inactive": "disabled", "failed": "failed"}.get(
            state, "unknown"
        )
    }
    for prop, field in (("LastTriggerUSec", "last_at"), ("NextElapseUSecRealtime", "next_at")):
        raw = fields.get(prop)
        if raw and raw != "n/a":
            item[field] = (
                datetime.strptime(raw, "%a %Y-%m-%d %H:%M:%S UTC").replace(tzinfo=UTC).isoformat()
            )
    return item


def cron_status(key: str, path: Path, active: bool) -> str:
    """只对照固定 cron 文件和预期时段。未识别和改过时区的文件不推算运行时间。"""
    if not active:
        return "disabled"
    if not path.is_file() or path.is_symlink() or path.stat().st_size > 65536:
        return "unknown"
    lines = path.read_text(encoding="utf-8").splitlines()
    if any(re.match(r"\s*(?:CRON_)?TZ\s*=", v) for v in lines):
        return "unknown"
    schedules = [v.split()[:5] for v in lines if re.match(r"\s*[\d@*]", v)]
    hour, minute, step = HOST_SLOTS[key]
    expected = [str(minute), str(hour) if step == 24 else f"*/{step}", "*", "*", "*"]
    if not schedules:
        return "disabled"
    return "enabled" if schedules == [expected] else "unknown"


def containers(output: str) -> dict:
    """精确匹配服务名；Chat 和模型网关只认唯一在运行的 Compose 服务。"""
    rows = [line.split("|") for line in output.splitlines() if line.count("|") == 4]
    result = {}
    for code, (_, name) in {**SERVICES, "certbot": ("", "parallellines-certbot-1")}.items():
        key = "tls_main" if code == "certbot" else "service_" + code
        hits = [
            r
            for r in rows
            if r[0] == name
            or (
                code in ("chat", "newapi")
                and r[1] == name
                and r[0].startswith("pl-official-candidate-")
            )
        ]
        if len(hits) != 1:
            result[key] = {"status": "unknown"}
            continue
        _, _, status, image, revision = hits[0]
        state = (
            "healthy"
            if "(healthy)" in status
            else "failed"
            if "(unhealthy)" in status or not status.startswith("Up ") or "(Paused)" in status
            else "running"
        )
        item = {"status": state}
        for value in (revision, image.split(":")[-1]):
            if re.fullmatch("[0-9a-f]{40}", value):
                item["revision"] = value
                break
        result[key] = item
    return result


def host() -> dict:
    """只查询原计划、守护进程、容器状态。启动中或缺标识的版本不猜测。"""
    fmt = (
        '{{.Names}}|{{.Label "com.docker.compose.service"}}|{{.Status}}|{{.Image}}|'
        '{{.Label "org.opencontainers.image.revision"}}'
    )
    result = containers(read("docker", "ps", "--format", fmt))
    # 圈子实际执行只读挂载的发布包，不能把旧基座镜像标签当生效版本。
    community = result["service_community"]
    community.pop("revision", None)
    if community["status"] != "unknown":
        release = read(
            "docker",
            "inspect",
            "--format",
            '{{index .Config.Labels "io.parallellines.community-content.release"}}',
            SERVICES["community"][1],
        )
        matched = re.fullmatch(r"ci-([a-f0-9]{40})-[0-9]+-[0-9]+", release)
        if matched:
            community["revision"] = matched[1]
    active = read("systemctl", "show", "cron.service", "-p", "ActiveState", "--value") == "active"
    zone = read("timedatectl", "show", "-p", "Timezone", "--value")
    for key, (_, name) in HOST_ENTRIES.items():
        if name.endswith(".timer"):
            result[key] = timer(name)
        elif key != "tls_main":
            state = (
                cron_status(key, Path("/etc/cron.d") / name, active)
                if zone == "Asia/Shanghai"
                else "unknown"
            )
            result[key] = {"status": state}
    result["account"] = timer("parallellines-account-projection.timer")
    return result


def latest_run(repo: str, file: str) -> list:
    """直接按固定工作流文件读取最新运行，避免 gh run list 额外解析工作流和任务。"""
    return json.loads(
        read(
            "gh",
            "api",
            f"repos/ixiaoyy/{repo}/actions/workflows/{file}/runs?per_page=1",
            "--jq",
            ".workflow_runs | map({databaseId: .id,status,conclusion,"
            "headSha: .head_sha,updatedAt: .updated_at})",
            timeout=12,
        )
    )


def actions(only: str | None = None) -> dict:
    """逐一读取已登记工作流的最后一轮，失败中止，不派发或重试。"""
    items = {}
    for key, (_, repo, file) in WORKFLOWS.items():
        if only and key != only:
            continue
        runs = latest_run(repo, file)
        if not runs:
            items[key] = {"status": "unknown"}
            continue
        run = runs[0]
        state = {
            "success": "succeeded",
            "failure": "failed",
            "timed_out": "failed",
            "cancelled": "unknown",
        }.get(run["conclusion"], "unknown")
        if run["status"] != "completed":
            state = "running" if run["status"] == "in_progress" else "pending"
        items[key] = {
            "status": state,
            "run": str(run["databaseId"]),
            "last_at": run["updatedAt"],
            "revision": run["headSha"],
        }
    return items


def desktop() -> dict:
    """仅读本机三项 Windows 任务状态和旧资讯任务启停状态，不读取任务动作。"""
    import tomllib

    script = r"""
    $ErrorActionPreference='Stop'
    [Console]::OutputEncoding=[System.Text.Encoding]::UTF8
    $names='ParallelLines-Daily-AI-Sports-News','ParallelLines-Fun-Hot-Search',
      'PingX Daily Local Build Cleanup'
    $out=foreach ($name in $names) {
      $task=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
      if ($task -and @($task).Count -eq 1) {
        $info=$task | Get-ScheduledTaskInfo
        [PSCustomObject]@{name=$name; state=$task.State.ToString();
          last=if($info.LastRunTime.Year -gt 2000){
            $info.LastRunTime.ToUniversalTime().ToString('o')};
          next=if($info.NextRunTime){$info.NextRunTime.ToUniversalTime().ToString('o')}}
      }
    }
    ConvertTo-Json -InputObject @($out) -Compress
    """
    states = json.loads(
        read("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script, timeout=15)
    )
    items = {key: {"status": "unknown"} for key in DESKTOP}
    for key, name in DESKTOP.items():
        for row in states:
            if row["name"] == name:
                items[key] = {
                    "status": {
                        "Ready": "enabled",
                        "Running": "running",
                        "Disabled": "disabled",
                    }.get(row["state"], "unknown"),
                    "last_at": row["last"],
                    "next_at": row["next"],
                }
    file = (
        Path(os.getenv("CODEX_HOME", str(Path.home() / ".codex")))
        / "automations/ai-2/automation.toml"
    )
    if file.is_file() and not file.is_symlink() and file.stat().st_size <= 128 * 1024:
        obj = tomllib.loads(file.read_text(encoding="utf-8"))
        if obj.get("name") == DESKTOP["legacy_codex_news"]:
            items["legacy_codex_news"] = {
                "status": {"PAUSED": "disabled", "ACTIVE": "enabled"}.get(
                    obj.get("status"), "unknown"
                )
            }
    return items


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", choices=["host", "actions", "desktop"])
    parser.add_argument("--workflow", choices=sorted(WORKFLOWS), help="仅读取指定原工作流")
    args = parser.parse_args()
    name = args.origin
    if args.workflow and name != "actions":
        parser.error("--workflow is for actions only")
    observed = datetime.now(UTC).isoformat()
    try:
        data = (
            actions(args.workflow)
            if name == "actions"
            else {"host": host, "desktop": desktop}[name]()
        )
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as exc:
        raise SystemExit(f"probe_failed:{name}:{type(exc).__name__}") from None
    print(json.dumps({"origin": name, "observed_at": observed, "items": data}))
