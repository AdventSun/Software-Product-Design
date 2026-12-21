"""通过一个受限 SSH 会话发送原型包，等待服务器验证网站入口。"""

import os
import re
import select
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from prototypes import MIB, selection


def ssh_command(directory, site, port):
    for name, secret in (("HOST", "HOTEL_SSH_HOST"), ("SSH_KEY", "HOTEL_SSH_KEY"),
                         ("HOST_KEY", "HOTEL_HOST_KEY")):
        if not os.environ.get(name, "").strip():
            raise ValueError(f"请配置 {secret}")
    ssh_port = os.environ.get("SSH_PORT") or "22"
    if not re.fullmatch(r"[1-9][0-9]{0,4}", ssh_port) or int(ssh_port) > 65535:
        raise ValueError("请检查 HOTEL_SSH_PORT")

    # 密钥只写到本次运行的私有临时目录，不在 ssh 的参数或环境中传递内容。
    key = directory / "key"
    known_hosts = directory / "known_hosts"
    key.write_text(os.environ.pop("SSH_KEY").replace("\r", "").rstrip("\n") + "\n")
    known_hosts.write_text("hotel-server " + os.environ.pop("HOST_KEY").strip() + "\n")
    command = "publish-hotel" if port == "8080" else f"publish-prototype {site} {port}"
    return [
        "ssh", "-T", "-p", ssh_port, "-i", str(key),
        "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-o", "ConnectTimeout=20",
        "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=4",
        "-o", "HostKeyAlias=hotel-server", "-o", "StrictHostKeyChecking=yes",
        "-o", f"UserKnownHostsFile={known_hosts}",
        "hotel-deploy@" + os.environ["HOST"], command,
    ]


def choose_archive(pipe, site, port):
    # 只有 8080 的酒店双端可以回退到无握手的旧版 ZIP 接收程序。
    legacy = port == "8080"
    expected = b"HOTEL-XZ-1\n" if legacy else f"PROTOTYPE-XZ-1 {site} {port}\n".encode()
    deadline = time.monotonic() + (10 if legacy else 30)
    hello = b""
    while hello != expected:
        remaining = deadline - time.monotonic()
        if remaining <= 0 or not select.select([pipe], [], [], remaining)[0]:
            if legacy and not hello:
                print("未收到 XZ 声明，使用酒店兼容 ZIP。")
                return "hotel.zip"
            raise TimeoutError("服务器声明超时，请检查接收程序和多项目发布配置。")
        data = os.read(pipe.fileno(), len(expected) - len(hello))
        if not data:
            raise RuntimeError("发送前 SSH 已关闭，请检查连接和服务器接收程序。")
        hello += data
        if not expected.startswith(hello):
            raise RuntimeError("服务器声明与本次发布目标不符，已停止发送。")
    return "site.zip.xz"


def send(pipe, archive, idle_timeout=180):
    size = archive.stat().st_size
    print(f"发送 {archive.name}，共 {size / MIB:.2f} MiB")
    os.set_blocking(pipe.fileno(), False)
    sent = 0
    last_write = last_report = time.monotonic()
    with archive.open("rb") as source:
        block = b""
        while sent < size:
            if not block:
                block = source.read(64 * 1024)
                if not block:
                    raise RuntimeError("发布包读取中断。")
            if select.select([], [pipe], [], min(15, idle_timeout))[1]:
                try:
                    count = os.write(pipe.fileno(), block)
                except BlockingIOError:
                    pass
                else:
                    sent += count
                    block = block[count:]
                    last_write = time.monotonic()
            now = time.monotonic()
            if now - last_write >= idle_timeout:
                raise TimeoutError(f"连续 {idle_timeout} 秒无法继续写入 SSH。")
            if now - last_report >= 15 or sent == size:
                print(f"已交给本地 SSH 客户端 {sent / size:.1%}")
                last_report = now


def upload(command, package_dir, site, port, finish_timeout=300):
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0) as ssh:
        try:
            archive = choose_archive(ssh.stdout, site, port)
            send(ssh.stdin, package_dir / archive)
            # 服务器读到 EOF 后开始校验。communicate 只需读取剩余的回执。
            ssh.stdin.close()
            ssh.stdin = None
            print("等待服务器校验网站入口。")
            output, _ = ssh.communicate(timeout=finish_timeout)
        except subprocess.TimeoutExpired:
            raise TimeoutError(f"等待服务器回执超过 {finish_timeout} 秒。") from None
        finally:
            if ssh.poll() is None:
                ssh.kill()
    if ssh.returncode:
        raise RuntimeError(f"SSH 或服务器接收程序退出，状态码 {ssh.returncode}。")
    receipt = output.decode("utf-8", errors="replace").strip()
    if port == "8080":
        verified = "酒店原型发布成功" in receipt
    else:
        verified = receipt == f"PROTOTYPE-OK {site} {port}"
    if not verified:
        raise RuntimeError("未收到与发布目标匹配的成功回执。")
    print(receipt)


def main():
    target, site, port = selection()
    package_dir = Path(os.environ["PACKAGE_DIR"])
    names = ["site.zip.xz", "hotel.zip"] if port == "8080" else ["site.zip.xz"]
    for name in names:
        archive = package_dir / name
        if archive.is_symlink() or not archive.is_file() or not 0 < archive.stat().st_size <= 64 * MIB:
            raise ValueError(f"发布包缺失或大小异常 {name}")

    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="prototype-ssh-") as directory:
        command = ssh_command(Path(directory), site, port)
        upload(command, package_dir, site, port)

    url = f"http://服务器地址:{port}"
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
        print(f"### 发布成功 · {target}\n", file=summary)
        if site == "hotel":
            print(f"酒店管理端 `{url}/admin/`，客人端 `{url}/guest/`", file=summary)
        else:
            print(f"访问入口 `{url}/`", file=summary)
        print("\n服务器已完成本机校验。外网访问还需安全组和防火墙允许该网站端口。", file=summary)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, RuntimeError, ValueError) as error:
        sys.exit(f"::error::发布失败，{error}")
