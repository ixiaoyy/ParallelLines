"""Assemble the fixed native program without changing its transported bytes."""
from pathlib import Path


PARTS = (
    "common", "services", "bootstrap_tls", "gateway",
    "publication", "renewal", "dispatch",
)


def native_source():
    root = Path(__file__).resolve().parent
    return b"\n\n".join((root / f"{name}.py.inc").read_bytes() for name in PARTS).decode("utf-8")
