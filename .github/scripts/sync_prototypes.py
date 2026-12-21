"""从 Git 中的原型首页生成 GitHub 手动发布菜单，仅替换标记之间的内容。"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

from prototypes import targets

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = (".github/workflows/deploy-hotel.yml", ".github/workflows/stop-prototype.yml")
ENTRIES = ":(glob)*/界面原型/**/index.html"
BEGIN = "        # BEGIN PROTOTYPES"
END = "        # END PROTOTYPES"


def git(*args, data=None):
    return subprocess.check_output(["git", *args], input=data, cwd=ROOT)


def discover():
    # 仅取提交中的普通文件，不收录未暂存的项目、符号链接或子模块。
    folders = []
    for record in git("ls-files", "--stage", "-z", "--", ENTRIES).split(b"\0"):
        if record.startswith((b"100644 ", b"100755 ")):
            path = record.split(b"\t", 1)[1].decode("utf-8")
            folders.append(path.rsplit("/", 1)[0])
    return targets(folders)


def render(content, choices):
    lines = content.decode("utf-8").splitlines(keepends=True)
    start, = [i for i, line in enumerate(lines) if line.startswith(BEGIN)]
    end, = [i for i, line in enumerate(lines) if line.rstrip() == END]
    if end <= start:
        raise ValueError("工作流的项目列表标记位置无效。")
    options = [json.dumps(name, ensure_ascii=False) for name in choices or ["暂无可发布原型"]]
    block = [f"        default: {options[0]}", "        options:"]
    block.extend(f"          - {option}" for option in options)
    newline = "\r\n" if lines[start].endswith("\r\n") else "\n"
    lines[start + 1:end] = [line + newline for line in block]
    return "".join(lines).encode("utf-8")


def sync(path, choices, args):
    workflow = ROOT / path
    if workflow.is_symlink():
        sys.exit("工作流不能是符号链接。")
    original = workflow.read_bytes()
    updated = render(original, choices)
    if args.check:
        if updated != original:
            sys.exit(f"{path} 的项目菜单需要刷新，请运行 .github/scripts/sync_prototypes.py。")
        return

    if args.staged:
        # 分别更新索引和工作区，不能用 git add 把用户未暂存的其他 YML 改动带入提交。
        entry = git("ls-files", "--stage", "--", path).split()
        if not entry or entry[0] not in (b"100644", b"100755"):
            sys.exit(f"请先将 {path} 加入暂存区。")
        staged = git("show", ":" + path)
        if BEGIN.encode() not in staged:
            sys.exit("请先将带有项目菜单标记的新版发布工作流加入暂存区。")
        replacement = render(staged, choices)
        if replacement == staged:
            return
        oid = git("hash-object", "-w", "--stdin", data=replacement).decode().strip()
        git("update-index", "--cacheinfo", entry[0].decode(), oid, path)

    if original != updated:
        workflow.write_bytes(updated)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--staged", action="store_true", help="提交钩子使用，同步暂存的工作流")
    mode.add_argument("--check", action="store_true", help="只检查菜单是否已同步")
    args = parser.parse_args()
    choices = discover()
    for path in WORKFLOWS:
        sync(path, choices, args)
    if not args.check:
        print(f"已为发布和停止发布菜单同步 {len(choices)} 个目标。")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"同步项目菜单失败，{error}")
