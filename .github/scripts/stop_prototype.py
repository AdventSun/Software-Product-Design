"""请求服务器停用指定站点，核对端口已释放的回执。"""

import os
import subprocess
import sys

from prototype_ssh import ssh_command
from prototypes import selection


def main():
    target, site, port = selection()
    with ssh_command(f"stop-prototype {site} {port}") as command:
        try:
            result = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                    timeout=120)
        except subprocess.TimeoutExpired:
            raise TimeoutError("等待服务器回执超时，请核实端口状态。") from None

    if result.returncode:
        raise RuntimeError(f"SSH 或服务器返回状态码 {result.returncode}，请检查日志及服务器安装版本。")
    if result.stdout.strip() != f"PROTOTYPE-STOPPED {site} {port}".encode():
        raise RuntimeError("未收到与停止目标匹配的回执，请核实端口状态。")

    print(f"已停止发布 {target}，网站端口 {port} 已释放。")
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
        print(f"### 已停止发布 · {target}\n", file=summary)
        print(f"服务器已确认网站端口 `{port}` 无监听。页面版本保留，可重新发布恢复。", file=summary)
        print("\n安全组和防火墙规则未修改。如不再使用该端口，请收回放行。", file=summary)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, RuntimeError, ValueError) as error:
        sys.exit(f"::error::停止发布失败，{error}")
