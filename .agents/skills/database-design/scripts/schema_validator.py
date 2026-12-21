#!/usr/bin/env python3
"""只读扫描项目目录或单个 Prisma 文件。JSON 是审查线索，退出码 2 表示尚未完成正式校验。"""

import argparse
import json
import os
import re
from pathlib import Path


SKIP_DIRS = {".git", ".venv", ".next", "node_modules", "dist", "build", "__pycache__"}
COMMENTS_OR_STRINGS = re.compile(r'"(?:\\.|[^"\\])*"|//[^\n]*|/\*[\s\S]*?\*/')
MODEL = re.compile(r"\bmodel\s+(\w+)\s*\{([^{}]*)\}")
FIELD = re.compile(r"^\s*(\w+)[ \t]+([\w?]+)(?:\[\])?[ \t]*(.*)$")
BLOCK_KEY = re.compile(r"@@(id|unique|index)\s*\(\s*(?:fields\s*:\s*)?\[([^\]]+)\]")
RELATION = re.compile(r"@relation\s*\([^)]*?\bfields\s*:\s*\[([^\]]+)\]")


def candidate_type(path):
    if path.suffix == ".prisma":
        return "prisma"
    if path.suffix == ".ts" and (
        path.stem == "schema" or path.parent.name in {"schema", "drizzle"}
    ):
        return "drizzle"
    return None


def scan_paths(root, errors):
    if root.is_file():
        yield root, candidate_type(root) or "unsupported"
        return

    for directory, subdirs, files in os.walk(root, onerror=lambda exc: errors.append(str(exc))):
        subdirs[:] = sorted(name for name in subdirs if name not in SKIP_DIRS)
        for name in sorted(files):
            path = Path(directory, name)
            kind = candidate_type(path)
            if kind and not path.is_symlink():
                yield path, kind


def column_list(fields):
    # Prisma 索引项可以带 sort、length 等参数，先移除这些参数再按列拆分。
    return tuple(value.strip() for value in re.sub(r"\([^()]*\)", "", fields).split(","))


def review_model(name, body):
    required = set()
    indexes = []
    identifiers = []
    for line in body.splitlines():
        field = FIELD.match(line)
        if field:
            column, field_type, attrs = field.groups()
            if not field_type.endswith("?"):
                required.add(column)
            if re.search(r"@(id|unique)\b", attrs):
                indexes.append((column,))
                identifiers.append((column,))

    for kind, columns in BLOCK_KEY.findall(body):
        key = column_list(columns)
        indexes.append(key)
        if kind in {"id", "unique"}:
            identifiers.append(key)

    if not any(required.issuperset(key) for key in identifiers):
        yield f"模型 {name} 未识别到由必填字段组成的主键或唯一键，请核对行标识。"

    for fields in RELATION.findall(body):
        key = column_list(fields)
        # 等值连接已知所有关联列时，索引前缀中的这些列可交换顺序。
        if not any(set(index[:len(key)]) == set(key) for index in indexes):
            columns = ", ".join(key)
            yield f"模型 {name} 的关联字段 ({columns}) 未识别到匹配的索引前缀。结合关联查询和迁移 SQL 核对。"


def validate_prisma_schema(path):
    content = path.read_text(encoding="utf-8")
    # 保留换行，避免注释、默认字符串里的 @id 或花括号参与匹配。
    content = COMMENTS_OR_STRINGS.sub(lambda match: " " + "\n" * match[0].count("\n"), content)
    issues = []
    for name, body in MODEL.findall(content):
        if not re.search(r"@@ignore\b", body):
            issues.extend(review_model(name, body))
    return issues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", default=".", help="项目目录或结构定义文件")
    root = Path(parser.parse_args().path).resolve()
    errors = []
    unsupported = []
    findings = []
    checked = 0
    if not root.exists():
        errors.append(f"路径不存在：{root}")
    else:
        for path, kind in scan_paths(root, errors):
            label = str(path.relative_to(root)) if root.is_dir() else path.name
            if kind != "prisma":
                unsupported.append(label)
                continue
            try:
                issues = validate_prisma_schema(path)
            except (OSError, UnicodeError) as exc:
                errors.append(f"{label}：{exc}")
                continue
            checked += 1
            if issues:
                findings.append({"file": label, "type": kind, "issues": issues})

    if checked:
        message = "已完成启发式扫描。请用项目本地 ORM 工具验证语法，并核对数据库实际约束。"
    elif errors:
        message = "未能扫描 Prisma 文件，详见 errors。"
    elif unsupported:
        message = "仅找到当前脚本不支持的文件。"
    else:
        message = "未找到结构定义文件。"
    report = {
        "script": "schema_validator",
        "project": str(root),
        "schemas_checked": checked,
        "issues_found": sum(len(item["issues"]) for item in findings),
        "passed": False,
        "analysis_complete": False,
        "unsupported": unsupported,
        "errors": errors,
        "message": message,
        "issues": findings,
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
