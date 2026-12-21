"""从仓库的界面原型目录识别发布目标，校验运行参数。"""

import hashlib
import os
import re
from pathlib import Path

MIB = 1024 * 1024
HOTEL = "酒店日常订房管理系统（双端）"
ADMIN = "酒店日常订房管理系统/界面原型/管理Web端/v1"
GUEST = "酒店日常订房管理系统/界面原型/客人手机端/v2"

# 保持原有站点的服务端目录不变。新增项目由目录名生成标识，无需在此登记。
SITE_ALIASES = {
    HOTEL: "hotel",
    ADMIN: "hotel-admin",
    GUEST: "hotel-guest",
    "实验室管理系统/界面原型": "lab",
    "活动小组管理系统/界面原型": "group",
}
EXCLUDED = {"启动脚本", "验收", "验收资料", "node_modules", "editor-runtime", "__pycache__"}


def eligible(folder):
    parts = folder.split("/")
    return (
        len(parts) >= 2 and parts[1] == "界面原型"
        and all(part not in EXCLUDED and re.fullmatch(r"[\w（(][\w ().（）+【】_-]*", part)
                and part == part.rstrip(" .") for part in parts)
    )


def targets(folders):
    available = {folder for folder in folders if eligible(folder)}
    # 仅当两个入口都存在时才提供酒店联动发布。
    choices = [HOTEL] if {ADMIN, GUEST} <= available else []
    choices.extend(folder for folder in (ADMIN, GUEST) if folder in available)
    choices.extend(sorted(available - {ADMIN, GUEST}))
    return choices


def selection():
    target = os.environ["TARGET"]
    port = os.environ["WEB_PORT"]
    if not re.fullmatch(r"[1-9][0-9]{3,4}", port) or not 1024 <= int(port) <= 65535:
        raise ValueError("网站端口应为 1024–65535 的整数。")
    if port == "8080" and target != HOTEL:
        raise ValueError("8080 已保留给酒店双端，请指定其他空闲网站端口。")

    workspace = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    for folder in ([ADMIN, GUEST] if target == HOTEL else [target]):
        entry = workspace / folder / "index.html"
        if not eligible(folder) or not entry.is_file() or entry.resolve() != entry:
            raise ValueError("找不到有效的原型首页，请检查所选目录并刷新项目列表。")

    # 用户选择的中文路径只在运行器内使用。SSH 和 Nginx 只接收固定格式的标识。
    site = SITE_ALIASES.get(target) or "p-" + hashlib.sha256(target.encode()).hexdigest()[:24]
    return target, site, port
