#!/usr/bin/env python3
"""将编辑器、启动脚本和当前项目的页面映射打包到可搬移的启动目录。"""

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


SKILL = Path(__file__).resolve().parents[1]
CLI = SKILL / "scripts/html-editor-session.mjs"


def package(project, selected, output):
    root = project.resolve(strict=True)
    if not root.is_dir():
        raise ValueError(f"项目目录不存在：{root}")
    if selected:
        files = list(dict.fromkeys((root / name).resolve() for name in selected))
    else:
        files = sorted(root.glob("*.html"), key=lambda p: (p.name != "index.html", p.name))
    if not files:
        raise ValueError("项目中没有 HTML 页面。子目录里的页面可按项目相对路径指定。")

    destination = (output or root / "启动脚本").resolve()
    if destination.exists():
        raise ValueError(f"输出目录已存在：{destination}。更新已有入口时可用 --output 生成到新的目录。")
    node = shutil.which("node")
    if not node:
        raise ValueError("打包需要 Node.js 18 或更新版本。")
    layouts = {}
    for page in files:
        if not page.is_file() or root not in page.resolve().parents or page.suffix.lower() != ".html":
            raise ValueError(f"找不到项目内的 HTML：{page}")
        # inspect without --fresh is read-only and honors a current reviewed map.
        result = subprocess.run([node, str(CLI), "inspect", str(page)], check=True,
                                stdout=subprocess.PIPE, encoding="utf-8")
        report = json.loads(result.stdout)
        layout = {key: report[key] for key in ("sourceHash", "platform", "pages", "surfaces")}
        layout["source"] = "agent" if report["analysis"]["method"] == "agent-map" else "automatic"
        layouts[page.relative_to(root).as_posix()] = layout

    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as temporary:
        bundle = Path(temporary) / "启动脚本"
        shutil.copytree(SKILL / "assets/project-launcher", bundle,
                        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".DS_Store"))
        if selected:
            launcher = bundle / "prototype-editor.py"
            script = launcher.read_text(encoding="utf-8")
            launcher.write_text(script.replace("PROJECT_FILES = ()", f"PROJECT_FILES = {tuple(layouts)!r}", 1),
                                encoding="utf-8")
        runtime = bundle / "editor-runtime"
        (runtime / "scripts").mkdir(parents=True)
        shutil.copy2(CLI, runtime / "scripts" / CLI.name)
        for asset in ("editor-app", "licenses"):
            shutil.copytree(SKILL / "assets" / asset, runtime / "assets" / asset)
        for name in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
            shutil.copy2(SKILL / name, runtime / name)
        (runtime / "assets/project-page-maps.json").write_text(
            json.dumps(layouts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        bundle.rename(destination)
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="原型项目根目录")
    parser.add_argument("pages", nargs="*", help="可选的项目相对路径，首页在前")
    parser.add_argument("--output", type=Path, help="可选的全新输出目录，默认位于项目根目录的「启动脚本」")
    args = parser.parse_args()
    try:
        print(package(args.project, args.pages, args.output))
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"打包失败：{error}")
