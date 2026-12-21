"""在 Actions 运行器上向受限的 SSH 发布命令发送一个归档。"""

import os
import select
import subprocess
import sys
import time
from pathlib import Path

from hotel import MIB, READY


def send(pipe, path, idle_timeout=180):
    size = path.stat().st_size
    print(f"发送 {path.name}，共 {size / MIB:.2f} MiB。以下进度按本地写入 SSH 的字节统计。")
    os.set_blocking(pipe.fileno(), False)
    start = last_write = last_report = time.monotonic()
    sent = 0
    with path.open("rb") as source:
        block = b""
        while sent < size:
            if not block:
                block = source.read(64 * 1024)
                if not block:
                    raise RuntimeError("发布包读取中断")
            if select.select([], [pipe], [], min(15, idle_timeout))[1]:
                try:
                    count = os.write(pipe.fileno(), block)
                except BlockingIOError:
                    pass
                else:
                    block = block[count:]
                    sent += count
                    last_write = time.monotonic()
            now = time.monotonic()
            if now - last_write >= idle_timeout:
                raise TimeoutError(f"连续 {idle_timeout} 秒无法继续写入 SSH，已发送 {sent}/{size} 字节")
            if now - last_report >= 15 or sent == size:
                print(f"已交给 SSH {sent / size:.1%}，{sent / MIB:.2f} MiB，已用 {now-start:.1f} 秒")
                last_report = now


def upload(archive, command, hello_timeout=10, finish_timeout=300):
    print("正在连接 SSH。新版接收程序会主动声明支持 XZ，旧版直接等待 ZIP。")
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0) as ssh:
        try:
            if select.select([ssh.stdout], [], [], hello_timeout)[0]:
                hello = ssh.stdout.readline(128)
                if hello == READY:
                    archive = archive.with_name(archive.name + ".xz")
                elif not hello:
                    raise RuntimeError("发送前 SSH 已关闭，请查看上方连接或接收程序错误")
                else:
                    raise RuntimeError("接收程序响应异常，已停止发送")
            else:
                print("未收到 XZ 支持声明，自动使用兼容 ZIP。")
            send(ssh.stdin, archive)
            ssh.stdin.close()
            print("等待服务器完成接收、解压和两个入口校验。")
            # 服务器进度走 stderr，stdout 仅有能力声明和成功回执。
            ssh.stdin = None
            output, _ = ssh.communicate(timeout=finish_timeout)
            status = ssh.returncode
            receipt = output.decode("utf-8", errors="replace")
            if status:
                raise RuntimeError(f"SSH 或服务器接收程序退出，状态码 {status}")
            if "酒店原型发布成功" not in receipt:
                raise RuntimeError("未收到服务器的发布成功回执，请核对部署目录")
            print(receipt.strip())
        except subprocess.TimeoutExpired:
            raise TimeoutError(f"等待服务器完成发布超过 {finish_timeout} 秒，请检查服务器接收记录") from None
        finally:
            if ssh.poll() is None:
                ssh.kill()


if __name__ == "__main__":
    try:
        upload(Path(sys.argv[1]), sys.argv[2:])
    except (OSError, RuntimeError) as exc:
        sys.exit(f"发布失败：{exc}")
