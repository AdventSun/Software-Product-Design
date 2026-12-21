#!/usr/bin/env bash
# 将整个文件粘贴到已完成酒店部署的 Ubuntu 服务器 root 终端，或执行 sudo bash 安装多项目发布.sh。
bash <<'INSTALL_PROTOTYPES'
set -euo pipefail
umask 022
fail() { echo "安装停止，$*" >&2; exit 1; }
[[ $EUID == 0 ]] || fail '请在服务器上使用 root。'
for tool in nginx ss systemctl runuser sudo visudo flock python3; do
  command -v "$tool" >/dev/null || fail "缺少 $tool"
done
exec 8>/run/prototype-install.lock
flock -n 8 || fail '另一项安装正在进行。'
id hotel-deploy >/dev/null
systemctl is-active --quiet nginx
nginx -t
keys=/home/hotel-deploy/.ssh/authorized_keys
receiver=/usr/local/lib/prototype-receive
helper=/usr/local/sbin/prototype-listen
rule=/etc/sudoers.d/prototype-listen
base=/srv/prototype-sites
old='/usr/bin/python3 -I /usr/local/lib/hotel-prototype.py publish'
new="/usr/bin/python3 -I $receiver"
[[ -f /usr/local/lib/hotel-prototype.py && -s "$keys" && ! -L "$keys" ]] || fail '未找到原酒店部署配置。'
for path in /home/hotel-deploy /home/hotel-deploy/.ssh "$keys"; do
  [[ ! -L "$path" && $(stat -c %u "$path") == 0 && $(stat -c %a "$path") =~ ^[0-7][0145][0145]$ ]] ||
    fail "请确认 $path 由 root 管理且组和其他用户不可写。"
done
for path in "$receiver" "$helper" "$rule" "$base" "$keys.before-prototypes" "$keys.new"; do
  [[ ! -e "$path" && ! -L "$path" ]] || fail "已存在 $path，请先核实现有安装。"
done
[[ $(grep -Fc "restrict,command=\"$old\" " "$keys") == 1 ]] || fail '原受限 SSH 命令不匹配，未修改密钥。'
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
sed 's|^restrict,command="/usr/bin/python3 -I /usr/local/lib/hotel-prototype\.py publish" |restrict,command="/usr/bin/python3 -I /usr/local/lib/prototype-receive" |' "$keys" > "$work/keys"
grep -Fq "restrict,command=\"$new\" " "$work/keys" || fail '无法识别部署密钥。'

# 只有这个固定入口可提权。标准输入只接受经过校验的站点标识和十进制端口。
cat > "$work/listen" <<'LISTEN'
#!/bin/bash -p
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 022
cd /
[[ $# == 0 ]] || exit 1
IFS=' ' read -r -t 5 -n 64 site port extra
[[ -z "$extra" && "$site" =~ ^(hotel|hotel-admin|hotel-guest|lab|group|p-[0-9a-f]{24})$ &&
   "$port" =~ ^[1-9][0-9]{3,4}$ ]] && (( port >= 1024 && port <= 65535 && port != 8080 )) || exit 1

exec 9>/run/prototype-listen.lock
flock -w 45 9
conf=/etc/nginx/conf.d/prototype-$port.conf
tmp=$(mktemp /etc/nginx/conf.d/.prototype.XXXXXXXX)
created=0
cleanup() {
  rm -f -- "$tmp"
  if (( created )); then
    rm -f -- "$conf"
    nginx -t && systemctl reload nginx
  fi
}
trap cleanup EXIT
redirect=''
if [[ "$site" == hotel ]]; then
  redirect='location = / { absolute_redirect off; return 302 /admin/; }'
fi
cat > "$tmp" <<NGINX
# Managed prototype $site $port
server {
    listen $port;
    server_name _;
    root /srv/prototype-sites/$site/$port/current;
    index index.html;
    charset utf-8;
    gzip on;
    gzip_comp_level 5;
    open_file_cache off;
    disable_symlinks if_not_owner;
    add_header Cache-Control "no-cache";
    add_header X-Robots-Tag "noindex, nofollow" always;
    $redirect
    location / { try_files \$uri \$uri/ =404; }
}
NGINX
if [[ -e "$conf" || -L "$conf" ]]; then
  if [[ ! -f "$conf" || -L "$conf" ]] || ! cmp -s "$tmp" "$conf"; then
    echo "端口 $port 已分配给其他站点或配置已修改，拒绝覆盖。" >&2
    exit 1
  fi
else
  listeners=$(ss -H -ltn "sport = :$port")
  [[ -z "$listeners" ]] || { echo "端口 $port 已被占用，请换一个端口。" >&2; exit 1; }
  chmod 0644 "$tmp"
  ln -T "$tmp" "$conf"
  created=1
  nginx -t
  systemctl reload nginx
fi
# 读取网页、访问本机 HTTP 均降回部署账号。检查失败会撤销本次新增的监听。
runuser -u hotel-deploy -- /usr/bin/python3 -I /usr/local/lib/prototype-receive check "$site" "$port"
created=0
LISTEN

# 服务器沿用系统 Python 标准库，GitHub 运行器只发送静态页面。
cat > "$work/receive" <<'RECEIVE'
import fcntl
import io
import lzma
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile

BASE = Path("/srv/prototype-sites")
MIB = 1024 * 1024


def unpack(release, site):
    data = sys.stdin.buffer.read(64 * MIB + 1)
    if len(data) > 64 * MIB:
        sys.exit("接收包超过 64 MiB")
    decoder = lzma.LZMADecompressor(format=lzma.FORMAT_XZ, memlimit=64 * MIB)
    data = decoder.decompress(data, max_length=96 * MIB + 1)
    if len(data) > 96 * MIB or not decoder.eof or decoder.unused_data:
        sys.exit("XZ 发布包无效或解压后超过 96 MiB")
    with ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        roots = ["admin/", "guest/"] if site == "hotel" else [""]
        if (len(names) > 100 or len(set(names)) != len(names)
                or any(prefix + "index.html" not in names for prefix in roots)):
            sys.exit("页面重复、数量过多或缺少首页")
        for prefix in roots:
            (release / prefix).mkdir(exist_ok=True)
        for entry in archive.infolist():
            name = entry.filename
            if (entry.compress_type != ZIP_STORED or not 0 < entry.file_size <= 16 * MIB
                    or not any(re.fullmatch(prefix + r"[\w-]+\.html", name) for prefix in roots)):
                sys.exit("仅允许站点目录下的独立 HTML 文件")
            html = archive.read(entry)
            if b"<title>" not in html or not html.rstrip().endswith(b"</html>"):
                sys.exit("页面内容不完整")
            (release / name).write_bytes(html)


def check(site, port):
    root = BASE / site / port / "current"
    for path in (["admin/", "guest/"] if site == "hotel" else [""]):
        expected = (root / path / "index.html").read_bytes()
        for _ in range(20):
            conn = HTTPConnection("127.0.0.1", int(port), timeout=2)
            try:
                conn.request("GET", "/" + path)
                response = conn.getresponse()
                if response.status == 200 and response.read(len(expected) + 1) == expected:
                    break
            except (OSError, HTTPException):
                pass
            finally:
                conn.close()
            time.sleep(0.25)
        else:
            sys.exit(f"Nginx 校验失败，端口 {port} 的 /{path} 与发布包不符")


def publish(site, port):
    os.umask(0o022)
    root = BASE / site / port
    root.mkdir(parents=True, exist_ok=True)
    current = root / "current"

    def switch(target):
        link = root / "next"
        link.unlink(missing_ok=True)
        link.symlink_to(target)
        link.replace(current)

    with (root / "publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        print(f"PROTOTYPE-XZ-1 {site} {port}", flush=True)
        previous = current.resolve(strict=True) if current.is_symlink() else None
        release = Path(tempfile.mkdtemp(dir=root, prefix="release-"))
        try:
            unpack(release, site)
            release.chmod(0o755)
            switch(release)
            try:
                subprocess.run(["/usr/bin/sudo", "-n", "/usr/local/sbin/prototype-listen"],
                               input=f"{site} {port}\n".encode(), check=True)
            except BaseException:
                if previous:
                    switch(previous)
                else:
                    current.unlink()
                raise
        finally:
            if current.resolve() != release:
                shutil.rmtree(release)
        for old in root.glob("release-*"):
            if old not in (release, previous) and old.is_dir() and not old.is_symlink():
                shutil.rmtree(old)
        print(f"PROTOTYPE-OK {site} {port}", flush=True)


if sys.argv[1:2] == ["check"]:
    check(*sys.argv[2:])
elif len(sys.argv) == 1:
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    if command == "publish-hotel":
        os.execv("/usr/bin/python3", ["python3", "-I", "/usr/local/lib/hotel-prototype.py", "publish"])
    match = re.fullmatch(r"publish-prototype (hotel|hotel-admin|hotel-guest|lab|group|p-[0-9a-f]{24}) ([1-9][0-9]{3,4})", command)
    if not match or not 1024 <= int(match[2]) <= 65535 or match[2] == "8080":
        sys.exit("不支持的发布命令或端口")
    try:
        publish(*match.groups())
    except subprocess.CalledProcessError:
        sys.exit("端口配置或本机校验失败，已撤销本次页面切换。")
    except BlockingIOError:
        sys.exit("同一站点仍在发布，请稍后重试。")
else:
    sys.exit("不支持的操作")
RECEIVE

echo 'hotel-deploy ALL=(root) NOPASSWD: /usr/local/sbin/prototype-listen ""' > "$work/rule"
bash -n "$work/listen"
/usr/bin/python3 -I -m py_compile "$work/receive"
visudo -c -f "$work/rule"
visudo -c
# 只清理此次预检确认不存在的安装文件，保留原部署入口和所有站点数据。
rollback_install() {
  rm -f -- "$rule" "$helper" "$receiver" "$keys.new" "$keys.before-prototypes"
  rmdir "$base" 2>/dev/null || true
  rm -rf -- "$work"
}
trap rollback_install EXIT
install -d -o hotel-deploy -g hotel-deploy -m 0755 "$base"
install -o root -g root -m 0644 "$work/receive" "$receiver"
install -o root -g root -m 0755 "$work/listen" "$helper"
install -o root -g root -m 0440 "$work/rule" "$rule"
visudo -c || fail 'sudo 规则检查未通过，原 SSH 入口未修改。'
cp -p -- "$keys" "$keys.before-prototypes"
install -o root -g root -m 0644 "$work/keys" "$keys.new"
mv -T "$keys.new" "$keys"
trap 'rm -rf -- "$work"' EXIT
echo '多项目发布已安装。酒店原有站点保持不变，新端口在首次发布时启用。'
INSTALL_PROTOTYPES
