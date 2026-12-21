"""在本地用子进程模拟 SSH，两端均无需密钥或网络。"""

import contextlib
import io
import lzma
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import hotel
import upload


class TransferTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.zip = Path(directory.name) / "hotel.zip"
        self.zip.write_bytes(b"legacy")
        self.zip.with_suffix(".zip.xz").write_bytes(b"compact")

    def peer(self, code, **options):
        with contextlib.redirect_stdout(io.StringIO()):
            upload.upload(self.zip, [sys.executable, "-c", "import sys, time\n" + code], **options)

    def test_legacy_receiver(self):
        self.peer('assert sys.stdin.buffer.read() == b"legacy"\nprint("酒店原型发布成功")',
                  hello_timeout=0.02)

    def test_new_receiver(self):
        self.peer('print("HOTEL-XZ-1", flush=True)\n'
                  'assert sys.stdin.buffer.read() == b"compact"\nprint("酒店原型发布成功")')

    def test_no_receipt_or_server_failure(self):
        with self.assertRaisesRegex(RuntimeError, "未收到服务器"):
            self.peer("sys.stdin.buffer.read()", hello_timeout=0.02)
        with self.assertRaisesRegex(RuntimeError, "状态码 1"):
            self.peer("sys.stdin.buffer.read(); sys.exit(1)", hello_timeout=0.02)

    def test_no_progress_and_no_completion(self):
        self.zip.write_bytes(b"x" * (4 * hotel.MIB))
        read_fd, write_fd = os.pipe()
        with os.fdopen(read_fd, "rb"), os.fdopen(write_fd, "wb") as pipe:
            with self.assertRaisesRegex(TimeoutError, "无法继续写入"):
                upload.send(pipe, self.zip, idle_timeout=0.05)
        with self.assertRaisesRegex(TimeoutError, "等待服务器"):
            self.peer("sys.stdin.buffer.read(); time.sleep(5)", hello_timeout=0.02, finish_timeout=0.1)

    def test_receiver_detects_damaged_or_trailing_data(self):
        data = lzma.compress(b"payload")
        with patch.dict(os.environ, {"SSH_ORIGINAL_COMMAND": ""}):
            for broken in (data[:-1], data + b"extra"):
                with patch.object(sys, "stdin", io.TextIOWrapper(io.BytesIO(broken))):
                    with self.assertRaisesRegex(ValueError, "XZ"):
                        hotel.receive()


if __name__ == "__main__":
    unittest.main()
