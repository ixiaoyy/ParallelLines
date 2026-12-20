"""圈子固定运维入口。本机检查与 GitHub Actions 使用相同的程序。"""
from pathlib import Path
import runpy


_builder = runpy.run_path(str(Path(__file__).resolve().parent / "community_native" / "bundle.py"))
exec(compile(_builder["native_source"](), "<fixed-community-ops>", "exec"))
