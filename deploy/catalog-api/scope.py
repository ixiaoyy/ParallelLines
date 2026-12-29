"""只在独立目录候选与其发布接线同次提交时，不联动主站生产运维。"""

import re
import subprocess
import sys

OWNED = ("apps/api/catalog_api/", "deploy/catalog-api/")
SUPPORT = {
    ".github/workflows/catalog-volume.yml",
    ".github/workflows/catalog-stage.yml", ".github/workflows/catalog-cover-check.yml",
    "apps/api/Dockerfile.catalog", ".github/ops-domains.json", ".github/workflows/catalog-account.yml",
    ".github/scripts/frontend_images.py", ".github/scripts/deploy_artifacts.py",
    ".github/workflows/catalog-api.yml", ".github/workflows/read-capacity.yml",
    ".github/workflows/ci.yml", ".github/workflows/deploy.yml",
}


def candidate_only(paths: list[str]) -> bool:
    """不可用目录包掩盖平台、主站或任何共享源码修改；改名需同时检查两端。"""
    candidate = any(path.startswith(OWNED) or path == "apps/api/Dockerfile.catalog" for path in paths)
    return candidate and all(
        path.startswith(OWNED) or path in SUPPORT or path.startswith("apps/api/tests/test_catalog_")
        for path in paths
    )


if __name__ == "__main__":
    before, target = sys.argv[1:]
    if not all(re.fullmatch("[0-9a-f]{40}", sha) for sha in (before, target)):
        raise SystemExit("invalid candidate boundary")
    names = subprocess.check_output(
        ["git", "diff", "--name-only", "--no-renames", "--no-textconv", "--no-ext-diff",
         "-z", before, target, "--"], timeout=35,
    ).decode("utf-8", errors="surrogateescape").split("\0")
    print(str(candidate_only(names[:-1])).lower())
