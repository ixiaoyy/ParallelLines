"""Local entry point for the fixed Matrix entertainment operations."""
from pathlib import Path
import runpy


_source_builder = runpy.run_path(str(Path(__file__).resolve().parent / "entertainment_native" / "bundle.py"))
exec(compile(_source_builder["native_source"](), "<fixed-entertainment-ops>", "exec"))
