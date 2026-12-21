#!/usr/bin/python3
"""macOS 启动入口，保留原有命令行用法。"""

from pathlib import Path
from runpy import run_path

run_path(str(Path(__file__).resolve().with_name("prototype-editor.py")), run_name="__main__")
