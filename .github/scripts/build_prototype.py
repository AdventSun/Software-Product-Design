"""在 GitHub Actions 中校验页面，生成整包压缩的 XZ 和旧酒店入口需要的 ZIP。"""

import lzma
import os
import re
import shutil
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path
from zipfile import ZIP_LZMA, ZIP_STORED, BadZipFile, ZipFile

from prototypes import ADMIN, GUEST, MIB, selection

# 仅酒店 8080 仍使用旧接收程序固定的 17 页清单。
LEGACY_PAGES = {
    ADMIN: "index availability booking order-detail orders rooms settings",
    GUEST: "index account booking-form booking-result change-dates order-detail "
           "orders room-detail stay-guide verify-phone",
}


def pages(workspace, target, site, port):
    folders = [("admin/", ADMIN), ("guest/", GUEST)] if site == "hotel" else [("", target)]
    for prefix, folder in folders:
        source = workspace / folder
        if not source.is_dir() or source.resolve() != source:
            raise ValueError(f"目录缺失或经过符号链接 {folder}")
        if port == "8080":
            files = [source / f"{name}.html" for name in LEGACY_PAGES[folder].split()]
        else:
            # 每个 index.html 所在的目录单独发布，禁止递归混入其他版本和编辑器。
            files = sorted(p for p in source.glob("*.html") if not p.name.startswith("."))
        for page in files:
            if not re.fullmatch(r"[\w-]+\.html", page.name):
                raise ValueError(f"页面文件名仅支持文字、数字、下划线和短横线 {page.name}")
            if page.is_symlink() or not page.is_file() or not 0 < page.stat().st_size <= 16 * MIB:
                raise ValueError(f"页面缺失、为空、经过链接或超过 16 MiB {page}")
            html = page.read_bytes()
            if b"<title>" not in html or not html.rstrip().endswith(b"</html>"):
                raise ValueError(f"页面不完整 {page}")
            yield prefix + page.name, html


def build(workspace, out, target, site, port):
    # 整包压缩可复用多个页面中重复的脚本和样式。服务器对解压大小有上限。
    with tempfile.TemporaryFile(dir=out) as raw:
        with ExitStack() as stack:
            archive = stack.enter_context(ZipFile(raw, "w", ZIP_STORED))
            legacy = None
            if port == "8080":
                legacy = stack.enter_context(ZipFile(out / "hotel.zip", "w", ZIP_LZMA))
            for filename, html in pages(workspace, target, site, port):
                if len(archive.filelist) >= 100 or raw.tell() + len(html) > 96 * MIB:
                    raise ValueError("发布包最多包含 100 个页面，解压后不能超过 96 MiB。")
                archive.writestr(filename, html)
                if legacy is not None:
                    legacy.writestr(filename, html)
            count = len(archive.namelist())
        if raw.tell() > 96 * MIB:
            raise ValueError("站点超出服务器 96 MiB 解压上限。")
        raw.seek(0)
        payload = out / "site.zip.xz"
        with lzma.open(payload, "wb", preset=6) as compressed:
            shutil.copyfileobj(raw, compressed)

    if payload.stat().st_size > 64 * MIB:
        raise ValueError("压缩包超过服务器 64 MiB 接收上限。")
    with lzma.open(payload, "rb") as compressed:
        while compressed.read(MIB):
            pass  # 读到末尾以校验 XZ 完整性。
    if port == "8080":
        with ZipFile(out / "hotel.zip") as legacy:
            if legacy.testzip() is not None:
                raise ValueError("酒店兼容 ZIP 校验失败。")
    print(f"已校验并打包 {target} 共 {count} 个页面，网站端口 {port}")


def main():
    target, site, port = selection()
    workspace = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    out = Path(tempfile.mkdtemp(prefix="prototype.", dir=os.environ["RUNNER_TEMP"]))
    build(workspace, out, target, site, port)
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        print(f"directory={out}", file=output)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError, BadZipFile, lzma.LZMAError) as error:
        sys.exit(f"::error::打包失败，{error}")
