"""在 Actions 中生成酒店原型压缩包，在服务器上通过受限 SSH 命令接收。"""

import fcntl
import io
import lzma
import os
import shutil
import sys
import tempfile
import time
from http.client import HTTPConnection
from pathlib import Path
from zipfile import ZIP_LZMA, ZIP_STORED, ZipFile


ROOT = Path("/srv/hotel-prototype")
SOURCES = {"admin": "管理Web端/v1", "guest": "客人手机端/v2"}
PAGES = {
    "admin": "index availability booking order-detail orders rooms settings",
    "guest": "index account booking-form booking-result change-dates order-detail "
             "orders room-detail stay-guide verify-phone",
}
FILES = [f"{side}/{name}.html" for side, names in PAGES.items() for name in names.split()]
MIB = 1024 * 1024
READY = b"HOTEL-XZ-1\n"


def pack(output, compression=ZIP_LZMA):
    source = Path(__file__).resolve().parents[1] / "界面原型"
    with ZipFile(output, "w", compression=compression) as archive:
        for name in FILES:
            side, filename = name.split("/")
            page = source / SOURCES[side] / filename
            if page.is_symlink() or not page.is_file():
                raise ValueError(f"找不到原型页面或页面是符号链接：{page}")
            html = page.read_bytes()
            if b"<title>" not in html or not html.rstrip().endswith(b"</html>"):
                raise ValueError(f"页面不完整：{page}")
            archive.writestr(name, html)
    print(f"已打包 {len(FILES)} 个酒店原型页面", file=sys.stderr)


def receive():
    # 只向 SSH 客户端声明能力。旧客户端仍可直接发 ZIP。
    if os.environ.get("SSH_ORIGINAL_COMMAND") == "publish-hotel":
        sys.stdout.buffer.write(READY)
        sys.stdout.buffer.flush()
    data = bytearray()
    last = time.monotonic()
    while True:
        block = sys.stdin.buffer.read1(64 * 1024)
        if not block:
            break
        data.extend(block)
        if len(data) > 64 * MIB:
            raise ValueError("压缩包超过 64 MiB")
        if time.monotonic() - last >= 15:
            print(f"服务器已收到 {len(data)/MIB:.2f} MiB", file=sys.stderr, flush=True)
            last = time.monotonic()
    print(f"服务器接收结束，共 {len(data)} 字节，开始校验", file=sys.stderr, flush=True)
    if data.startswith(b"\xfd7zXZ\x00"):
        decoder = lzma.LZMADecompressor(format=lzma.FORMAT_XZ, memlimit=64 * MIB)
        data = decoder.decompress(data, max_length=96 * MIB + 1)
        if len(data) > 96 * MIB or not decoder.eof or decoder.unused_data:
            raise ValueError("XZ 包不完整、含多余数据或解压后超过 96 MiB")
    return data


def unpack(release):
    # 只写入清单中的固定路径，限制压缩包和单页大小。
    data = receive()
    with ZipFile(io.BytesIO(data)) as archive:
        if sorted(archive.namelist()) != sorted(FILES):
            raise ValueError("发布包页面清单与服务器不一致")
        for side in SOURCES:
            (release / side).mkdir()
        for name in FILES:
            if not 0 < archive.getinfo(name).file_size <= 16 * 1024 * 1024:
                raise ValueError(f"页面大小异常：{name}")
            (release / name).write_bytes(archive.read(name))


def check_site(release):
    for side in SOURCES:
        print(f"服务器正在核对 /{side}/", file=sys.stderr, flush=True)
        connection = HTTPConnection("127.0.0.1", 8080, timeout=10)
        try:
            connection.request("GET", f"/{side}/")
            response = connection.getresponse()
            expected = (release / side / "index.html").read_bytes()
            if response.status != 200 or response.read(len(expected) + 1) != expected:
                raise RuntimeError(f"Nginx 返回的 /{side}/ 与本次发布的首页不符")
        finally:
            connection.close()


def switch(target):
    link = ROOT / "next"
    link.unlink(missing_ok=True)
    link.symlink_to(target)
    link.replace(ROOT / "current")


def publish():
    os.umask(0o022)
    with (ROOT / "publish.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            sys.exit("另一项发布仍持有锁，请等待它结束后再发布。")
        current = ROOT / "current"
        previous = current.resolve(strict=True) if current.is_symlink() else None
        release = Path(tempfile.mkdtemp(prefix="release-", dir=ROOT))
        try:
            unpack(release)
            release.chmod(0o755)
            switch(release)
            try:
                check_site(release)
            except Exception:
                if previous:
                    switch(previous)
                else:
                    current.unlink()
                raise
        finally:
            if current.resolve() != release:
                shutil.rmtree(release)

        # 此目录专供酒店原型使用，仅保留当前版本和上一个成功版本。
        for old in ROOT.glob("release-*"):
            if old not in (release, previous) and old.is_dir() and not old.is_symlink():
                shutil.rmtree(old)
        print(f"酒店原型发布成功，已验证 /admin/ 和 /guest/（{release.name}）")


if __name__ == "__main__":
    if sys.argv[1:] == ["pack"]:
        pack(sys.stdout.buffer)
    elif sys.argv[1:] == ["pack-xz"]:
        # 统一压缩整份 ZIP，让重复内嵌的脚本和样式只需传输一次。
        with lzma.LZMAFile(sys.stdout.buffer, "wb", preset=6) as stream:
            pack(stream, ZIP_STORED)
    elif sys.argv[1:] == ["publish"]:
        publish()
    else:
        sys.exit("用法：hotel.py pack、pack-xz 或 publish")
