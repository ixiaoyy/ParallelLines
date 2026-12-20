"""按固定顺序组装运维程序，不接受工作流输入指定文件。"""
from pathlib import Path


def native_source():
    """统一换行，返回可通过标准输入执行的单文件源码，远端不安装脚本。"""
    root = Path(__file__).resolve().parent
    return "\n\n".join(
        (root / f"{part}.py.inc").read_text(encoding="utf-8")
        for part in ("inventory", "preparation", "release")
    )
