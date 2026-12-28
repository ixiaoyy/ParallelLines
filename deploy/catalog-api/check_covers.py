"""一次格式固定的封面汇总。仅查生产主 API 容器的现有库，数据库中完成分组，不传出记录。"""

import json
import re
import subprocess

# 单语句一致读。封面可以为空，不将没有上传的投稿视为异常；键异常与归属异常可重叠。
PROBE = r"""
import asyncio
import json
import signal

signal.alarm(12)
from app.db.session import engine

SQL = '''
SELECT /*+ MAX_EXECUTION_TIME(5000) */
  s.status,
  COUNT(*),
  SUM(CASE WHEN BINARY u.storage_backend = 's3' THEN 1 ELSE 0 END),
  SUM(CASE WHEN BINARY u.storage_backend = 'local' THEN 1 ELSE 0 END),
  SUM(CASE WHEN u.id IS NULL THEN 1 ELSE 0 END),
  SUM(CASE WHEN u.id IS NOT NULL AND NOT REGEXP_LIKE(u.storage_key,
      '^catalog-submissions/[0-9]{4}/[0-9]{2}/[0-9a-f]{32}[.]webp$', 'c') THEN 1 ELSE 0 END),
  SUM(CASE WHEN u.id IS NULL THEN 0
           WHEN u.is_image = 1 AND u.deleted_at IS NULL AND u.board_id IS NULL
             AND u.topic_id IS NULL AND u.post_id IS NULL AND u.space_journal_id IS NULL
             AND ((s.status = 'pending' AND u.user_id IS NULL
                   AND BINARY u.kind = 'catalog_submission_cover'
                   AND BINARY u.status = 'catalog_submission_cover')
               OR (s.status = 'approved' AND u.user_id = s.reviewed_by_id
                   AND BINARY u.kind = 'catalog_icon' AND BINARY u.status = 'catalog_icon'))
             THEN 0 ELSE 1 END)
FROM catalog_submissions AS s LEFT JOIN uploads AS u ON u.id = s.cover_upload_id
WHERE s.status IN ('pending', 'approved') AND s.cover_upload_id IS NOT NULL
GROUP BY s.status
'''


async def measure():
    # 两个状态必须都能区分无封面和未完成查询；未匹配的存储类型单独计数。
    counts = {group: [0] * 7 for group in ("pending", "approved")}
    async with engine.connect() as conn:
        for group, *values in await conn.exec_driver_sql(SQL):
            total, s3, local, missing, path, owner = map(int, values)
            counts[group] = [total, s3, local, total - s3 - local - missing, missing, path, owner]
    await engine.dispose()
    return counts


print(json.dumps(asyncio.run(asyncio.wait_for(measure(), timeout=9))))
"""


def docker(*args, program=None):
    """只返回固定命令的标准输出，不转发容器环境和错误正文。"""
    return subprocess.run(
        ["docker", *args], capture_output=True, input=program, check=True,
        encoding="utf8", timeout=16,
    ).stdout.strip()


def summary():
    """按每组的封面数、S3、本地、其他、未匹配、路径异常、归属异常返回非负计数。"""
    cid = docker(
        "ps", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
        "--filter", "label=com.docker.compose.service=api",
        "--filter", "label=com.docker.compose.oneoff=False", "--format", "{{.ID}}",
    )
    if not re.fullmatch("[0-9a-f]{64}", cid):
        raise ValueError
    data = json.loads(docker("exec", "-i", cid, "python", "-B", "-", program=PROBE))
    if set(data) != {"pending", "approved"}:
        raise ValueError
    for values in data.values():
        if (not isinstance(values, list) or len(values) != 7
                or not all(type(v) is int and 0 <= v <= values[0] for v in values)
                or sum(values[1:5]) != values[0]):
            raise ValueError
    return data


if __name__ == "__main__":
    try:
        print(json.dumps(summary()))
    except Exception:
        raise SystemExit("cover_summary_unavailable") from None
