"""发布与停止发布共用的受限 SSH 连接参数。"""

import os
import re
import tempfile
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def ssh_command(command):
    for name, secret in (("HOST", "HOTEL_SSH_HOST"), ("SSH_KEY", "HOTEL_SSH_KEY"),
                         ("HOST_KEY", "HOTEL_HOST_KEY")):
        if not os.environ.get(name, "").strip():
            raise ValueError(f"请配置 {secret}")
    ssh_port = os.environ.get("SSH_PORT") or "22"
    if not re.fullmatch(r"[1-9][0-9]{0,4}", ssh_port) or int(ssh_port) > 65535:
        raise ValueError("请检查 HOTEL_SSH_PORT")

    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="prototype-ssh-") as tmp:
        directory = Path(tmp)
        # 密钥只写到本次运行的私有临时目录，不在 ssh 的参数或环境中传递内容。
        key = directory / "key"
        known_hosts = directory / "known_hosts"
        key.write_text(os.environ.pop("SSH_KEY").replace("\r", "").rstrip("\n") + "\n")
        known_hosts.write_text("hotel-server " + os.environ.pop("HOST_KEY").strip() + "\n")
        yield [
            "ssh", "-T", "-p", ssh_port, "-i", str(key),
            "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-o", "ConnectTimeout=20",
            "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=4",
            "-o", "HostKeyAlias=hotel-server", "-o", "StrictHostKeyChecking=yes",
            "-o", f"UserKnownHostsFile={known_hosts}",
            "hotel-deploy@" + os.environ["HOST"], command,
        ]
