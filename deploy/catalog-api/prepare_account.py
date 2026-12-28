"""只初始化空槽：为目录服务创建受限账号和私有运行目录，不装载镜像或修改路由。"""

import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import stat
import subprocess
import sys
from urllib.parse import quote

ROOT = Path("/opt/parallellines/.deployment/catalog-api")
LOCK = Path("/opt/parallellines-tools/ops/tls.lock")
NETWORK = "parallellines_default"
# 固定本次审核过的十张表；不得把工作流输入、新增 ORM 字段或文档直接拼进授权。
READ = {
    "catalog_categories": None,
    "catalog_projects": None,
    "catalog_ratings": None,
    "catalog_submissions": None,
    "catalog_ai_rating_rules": None,
    "catalog_ai_rating_weight_schemes": None,
    "catalog_ai_game_assessments": (
        "id game_id rule_version batch_id evaluated_at reported_review_date reported_timezone "
        "game_version play_scope limitations created_at"
    ),
    "catalog_ai_rating_batches": "id source_kind",
    "catalog_ai_assessment_dimensions": "assessment_id dimension_key score",
    "uploads": (
        "id user_id board_id topic_id post_id space_journal_id kind status is_image "
        "deleted_at storage_backend storage_key media_type expires_at"
    ),
}
CREATE = {
    "catalog_categories": "slug name icon_upload_id sort_order is_visible created_at updated_at",
    "catalog_projects": (
        "category_id slug name destination_url destination_kind description author_name "
        "author_url icon_upload_id sort_order is_visible view_count created_at updated_at"
    ),
    "catalog_ratings": "project_id ip_digest score created_at",
    "catalog_submissions": (
        "category_name project_name destination_url author_name contact submitter_ip_digest "
        "pending_url_digest cover_upload_id status project_id reviewed_by_id reviewed_at created_at updated_at"
    ),
    "uploads": (
        "user_id board_id topic_id post_id space_journal_id original_filename storage_backend "
        "storage_key media_type byte_size sha256 kind status is_image expires_at deleted_at created_at updated_at"
    ),
}
CHANGE = {
    "catalog_categories": "slug name icon_upload_id sort_order is_visible updated_at",
    "catalog_projects": (
        "category_id slug name destination_url destination_kind description author_name "
        "author_url icon_upload_id sort_order is_visible view_count updated_at"
    ),
    "catalog_submissions": "status contact pending_url_digest reviewed_by_id reviewed_at project_id updated_at",
    "uploads": "storage_key user_id kind status expires_at updated_at",
}
POLICY = {"SELECT": READ, "INSERT": CREATE, "UPDATE": CHANGE}


class Stop(Exception):
    """只向外报告固定原因，不输出 SQL、主机信息或驱动错误。"""


def require(ok, reason):
    """前置条件不满足时停止，绝不接管已有账号或目录。"""
    if not ok:
        raise Stop(reason)


def docker(*args, sql=None):
    """封闭命令输出；只有受信脚本内部能处理数据库返回的初始化随机口令。"""
    return subprocess.run(
        ["docker", *args], capture_output=True, input=sql, timeout=12, check=True, encoding="utf8",
    ).stdout.rstrip("\n")


def database():
    """仅在主站已有 MySQL 容器及唯一私有 IPv4 网段可核实时继续，不使用通配来源。"""
    cid = docker("ps", "-q", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                 "--filter", "label=com.docker.compose.service=db", "--filter", "health=healthy")
    require(re.fullmatch("[a-f0-9]{64}", cid), "db_not_unique")
    subnets = json.loads(docker("network", "inspect", NETWORK, "-f", "{{json .IPAM.Config}}"))
    networks = [ipaddress.ip_network(item["Subnet"]) for item in subnets if ":" not in item["Subnet"]]
    require(len(networks) == 1 and networks[0].is_private and networks[0].prefixlen >= 8,
            "unverified_network")
    ip = docker("inspect", "-f", '{{(index .NetworkSettings.Networks "parallellines_default").IPAddress}}', cid)
    require(ipaddress.IPv4Address(ip) in networks[0], "unexpected_db_network")
    return cid, str(networks[0])


def mysql(cid, statement):
    """走容器原生本地套接字认证，凭据不出容器；仅从标准输入执行固定语句，禁止自动重连。"""
    return docker(
        "exec", "-i", cid, "sh", "-ec",
        'export MYSQL_PWD="${MYSQL_ROOT_PASSWORD:?}"; exec mysql --no-defaults '
        '--protocol=socket --user=root --connect-timeout=4 --batch --raw '
        '--skip-column-names --skip-reconnect --database=parallellines',
        sql=statement + ";\n",
    )


def grant_sql(account):
    """仅对固定政策中的表和列生成授权；账号来源是已规范化的 IPv4 网络。"""
    grants = []
    for table in READ:
        clauses = []
        for verb, tables in POLICY.items():
            if table in tables:
                columns = tables[table]
                suffix = "" if columns is None else " (" + ", ".join(
                    "`" + name + "`" for name in columns.split()
                ) + ")"
                clauses.append(verb + suffix)
        grants.append("GRANT " + ", ".join(clauses) + " ON `parallellines`.`" + table + "` TO " + account)
    return ";\n".join(grants)


def verify_grants(lines, network):
    """对照完整表列集合。任何额外角色、全库权限、转授权和缺列均拒绝。"""
    expected = {(verb, table): None if names is None else set(names.split())
                for verb, tables in POLICY.items() for table, names in tables.items()}
    actual = {}
    for line in lines.splitlines():
        grant, _, subject = line.replace("`", "").replace("'", "").partition(" TO ")
        require(subject == "pl_catalog@" + network, "grant_identity")
        if grant == "GRANT USAGE ON *.*":
            continue
        match = re.fullmatch(r"GRANT (.+) ON parallellines[.]([a-z_]+)", grant)
        require(match, "grant_scope")
        for clause in re.split(r",\s*(?=[A-Z])", match[1]):
            part = re.fullmatch(r"(SELECT|INSERT|UPDATE)(?:\s*\(([a-z0-9_, ]+)\))?", clause)
            require(part and (part[1], match[2]) not in actual, "grant_operation")
            actual[part[1], match[2]] = set(part[2].replace(",", " ").split()) if part[2] else None
    require(actual == expected, "grant_mismatch")


def owned(cid, network, marker):
    """核对本次随机创建标记；同名但不同来源的用户绝不解锁或删除。"""
    return mysql(cid, (
        "SELECT COUNT(*) FROM information_schema.USER_ATTRIBUTES WHERE USER='pl_catalog' "
        f"AND HOST='{network}' AND JSON_UNQUOTE(JSON_EXTRACT(ATTRIBUTE,'$.comment'))='{marker}'"
    )) == "1"


def provision():
    """账户先锁定，核对授权、专用文件及连接限制后再解锁，失败仅清理有确切归属的本次新建项。"""
    require(not os.path.lexists(ROOT), "existing_catalog_directory")
    # 必须先确认账号空缺、MySQL 版本及强制角色；失败只记录阶段，不输出驱动错误。
    phase = "network_check"
    try:
        cid, network = database()
        phase = "account_check"
        require(mysql(cid, "SELECT COUNT(*) FROM mysql.user WHERE User='pl_catalog'") == "0",
                "existing_catalog_account")
        phase = "mysql_check"
        baseline = mysql(cid, "SELECT @@version LIKE '8.4.%', @@global.mandatory_roles = ''")
        version_ok, roles_ok = baseline.split("\t")
        require(version_ok == "1", "mysql_version")
        require(roles_ok == "1", "mandatory_roles")
    except (OSError, subprocess.SubprocessError, ValueError, KeyError) as exc:
        reason = "_timeout" if isinstance(exc, subprocess.TimeoutExpired) else "_failed"
        raise Stop(phase + reason) from None
    account = "'pl_catalog'@'" + network + "'"
    marker = "catalog-" + secrets.token_hex(16)
    private = ROOT / "runtime.env"
    run_dir = ROOT / "run"
    phase = "create"
    try:
        ROOT.mkdir(mode=0o700)
        root_id = ROOT.stat()
    except OSError:
        raise Stop("directory_setup_failed") from None
    try:
        result = mysql(cid, f"CREATE USER {account} IDENTIFIED BY RANDOM PASSWORD "
                       f"WITH MAX_USER_CONNECTIONS 2 ACCOUNT LOCK COMMENT '{marker}'")
        fields = result.split("\t")
        require(len(fields) == 4 and fields[:2] == ["pl_catalog", network]
                and fields[3] == "1" and len(fields[2]) >= 20 and fields[2].isprintable(),
                "generation_failed")
        require(owned(cid, network, marker), "unknown_account")
        phase = "grants"
        mysql(cid, grant_sql(account))
        verify_grants(mysql(cid, "SHOW GRANTS FOR " + account), network)
        phase = "files"
        # 只写 URL 编码后的专用连接。存储未交付前缺少必需字段，运行配方不会接收该文件。
        url = "mysql+asyncmy://pl_catalog:" + quote(fields[2], safe="") + "@db:3306/parallellines?charset=utf8mb4"
        raw = ("CATALOG_DATABASE_URL=" + url + "\n").encode()
        with private.open("xb") as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        run_dir.mkdir(mode=0o700)
        os.chown(run_dir, 10001, 10001)
        require(private.read_bytes() == raw and stat.S_IMODE(private.stat().st_mode) == 0o600
                and private.stat().st_uid == 0 and stat.S_IMODE(run_dir.stat().st_mode) == 0o700
                and run_dir.stat().st_uid == run_dir.stat().st_gid == 10001
                and not any(run_dir.iterdir()) and os.path.samestat(ROOT.lstat(), root_id), "file_identity")
        phase = "confirm"
        require(owned(cid, network, marker), "account_changed")
        mysql(cid, "ALTER USER " + account + " ACCOUNT UNLOCK")
        require(mysql(cid, "SELECT max_user_connections,account_locked FROM mysql.user "
                      f"WHERE User='pl_catalog' AND Host='{network}'") == "2\tN", "limits")
        verify_grants(mysql(cid, "SHOW GRANTS FOR " + account), network)
    except BaseException as exc:
        try:
            # 创建响应超时时也先核对唯一随机标记，不能根据同名推断有权回收。
            if owned(cid, network, marker):
                mysql(cid, "DROP USER " + account)
            require(mysql(cid, "SELECT COUNT(*) FROM mysql.user WHERE User='pl_catalog'") == "0",
                    "account_cleanup_unconfirmed")
            require(os.path.samestat(root_id, ROOT.lstat()), "directory_changed")
            if run_dir.exists():
                run_dir.rmdir()
            private.unlink(missing_ok=True)
            ROOT.rmdir()
        except Exception:
            raise Stop("recovery_unconfirmed") from None
        raise Stop(str(exc) if isinstance(exc, Stop) else phase + "_failed_restored") from None


def main():
    """与主站发布串行；只打开现有 TLS 锁，不添加账号以外的其他服务。"""
    import fcntl

    os.umask(0o077)
    require(os.geteuid() == 0 and ROOT.parent.resolve(strict=True) == ROOT.parent
            and LOCK.parent.resolve(strict=True) == LOCK.parent, "host_layout")
    with os.fdopen(os.open(LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as lock:
        meta = os.fstat(lock.fileno())
        require(stat.S_ISREG(meta.st_mode) and meta.st_uid == 0 and not meta.st_mode & 0o022,
                "unexpected_lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        require(os.path.samestat(meta, LOCK.lstat()), "lock_changed")
        provision()
    print("catalog_account_ready tables=10 limit=2 storage_pending socket_directory_ready")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        reason = str(exc) if isinstance(exc, Stop) else "preflight_unconfirmed"
        print("catalog_account_stopped:" + reason, file=sys.stderr)
        raise SystemExit(1) from None
