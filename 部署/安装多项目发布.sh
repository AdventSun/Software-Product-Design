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
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

# 只有这个固定入口可提权。标准输入为站点标识、十进制端口，可选第三项 stop。
cat > "$work/listen" <<'LISTEN'
#!/bin/bash -p
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 022
cd /
[[ $# == 0 ]] || exit 1
IFS=' ' read -r -t 5 -n 64 site port action extra
[[ -z "$extra" && ( -z "$action" || "$action" == stop ) &&
   "$site" =~ ^(hotel|hotel-admin|hotel-guest|lab|group|p-[0-9a-f]{24})$ &&
   "$port" =~ ^[1-9][0-9]{3,4}$ && ( "$port" != 8080 || "$site" == hotel ) ]] &&
   (( port >= 1024 && port <= 65535 )) || exit 1

exec 9>/run/prototype-listen.lock
flock -w 45 9
conf=/etc/nginx/conf.d/prototype-$port.conf
if [[ "$port" == 8080 ]]; then
  conf=/etc/nginx/conf.d/hotel-prototype.conf
fi
disabled=$conf.stopped
tmp=$(mktemp /etc/nginx/conf.d/.prototype.XXXXXXXX)
rollback=''
cleanup() {
  rm -f -- "$tmp"
  case "$rollback" in
    stop) mv -T "$disabled" "$conf" ;;
    resume) mv -T "$conf" "$disabled" ;;
    create) rm -f -- "$conf" ;;
    *) return ;;
  esac
  nginx -t && systemctl reload nginx
}
trap cleanup EXIT

if [[ "$port" == 8080 ]]; then
  # 原酒店初始化说明允许公网或仅本机监听。恢复时沿用原文件，不能扩大监听范围。
  cat > "$tmp" <<'HOTEL'
server {
    listen 8080;
    server_name _;
    root /srv/hotel-prototype/current;
    index index.html;
    charset utf-8;
    gzip on;
    gzip_comp_level 5;
    open_file_cache off;
    add_header Cache-Control "no-cache";
    add_header X-Robots-Tag "noindex, nofollow" always;
    location = / { absolute_redirect off; return 302 /admin/; }
    location / { try_files $uri $uri/ =404; }
}
HOTEL
else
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
fi

verify_config() {
  local file=$1
  if [[ -f "$file" && ! -L "$file" ]]; then
    if [[ "$port" == 8080 ]] && grep -Fxq '    listen 127.0.0.1:8080;' "$file"; then
      sed -i 's/listen 8080;/listen 127.0.0.1:8080;/' "$tmp"
    fi
    if cmp -s "$tmp" "$file"; then return 0; fi
  fi
  echo "端口 $port 的配置不属于所选站点或已被修改，拒绝操作。" >&2
  exit 1
}

if [[ -e "$conf" || -L "$conf" ]]; then
  verify_config "$conf"
  [[ ! -e "$disabled" && ! -L "$disabled" ]] || { echo "已有 $disabled，请检查。" >&2; exit 1; }
  if [[ "$action" == stop ]]; then
    mv -T "$conf" "$disabled"
    rollback=stop
    nginx -t
    systemctl reload nginx
    # reload 异步退出旧监听，确认端口实际释放后才报告成功。
    for attempt in {1..40}; do
      listeners=$(ss -H -ltn "sport = :$port")
      [[ -z "$listeners" ]] && break
      sleep 0.25
    done
    [[ -z "$listeners" ]] || { echo "端口 $port 仍在监听，恢复原配置。" >&2; exit 1; }
    if [[ "$port" != 8080 ]]; then rm -- "$disabled"; fi
    rollback=''
    exit 0
  fi
else
  listeners=$(ss -H -ltn "sport = :$port")
  [[ -z "$listeners" ]] || { echo "端口 $port 已被其他服务占用。" >&2; exit 1; }
  if [[ "$port" == 8080 ]]; then
    verify_config "$disabled"
  fi
  if [[ "$action" == stop ]]; then exit 0; fi

  # 在监听锁内检查新增和恢复操作。每个启用的端口占一个名额，同端口更新不占新名额。
  readonly max_projects=3
  active=0
  if [[ -f /etc/nginx/conf.d/hotel-prototype.conf ]]; then active=1; fi
  for file in /etc/nginx/conf.d/prototype-[0-9]*.conf; do
    [[ -f "$file" && "$file" =~ /prototype-[1-9][0-9]{3,4}\.conf$ ]] || continue
    grep -q '^# Managed prototype ' "$file" || continue
    ((++active))
  done
  if (( active >= max_projects )); then
    echo "最多同时发布 $max_projects 个项目（每个端口计一个）。请先停止一个项目，再启用端口 $port。" >&2
    exit 1
  fi

  if [[ "$port" == 8080 ]]; then
    mv -T "$disabled" "$conf"
    rollback=resume
  else
    chmod 0644 "$tmp"
    ln -T "$tmp" "$conf"
    rollback=create
  fi
  nginx -t
  systemctl reload nginx
fi
# 读取网页、访问本机 HTTP 均降回部署账号。检查失败会撤销本次新增的监听。
runuser -u hotel-deploy -- /usr/bin/python3 -I /usr/local/lib/prototype-receive check "$site" "$port"
rollback=''
LISTEN

# 服务器沿用系统 Python 标准库，GitHub 运行器只发送静态页面。
cat > "$work/receive" <<'RECEIVE'
import fcntl
import io
import lzma
import os
import re
import runpy
import shutil
import subprocess
import sys
import tempfile
import time
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile

BASE = Path("/srv/prototype-sites")
HOTEL_RECEIVER = "/usr/local/lib/hotel-prototype.py"
MIB = 1024 * 1024


def site_root(site, port):
    return Path("/srv/hotel-prototype") if port == "8080" else BASE / site / port


def configure(site, port, stop=False):
    action = " stop" if stop else ""
    subprocess.run(["/usr/bin/sudo", "-n", "/usr/local/sbin/prototype-listen"],
                   input=f"{site} {port}{action}\n".encode(), check=True)


def stop(site, port):
    root = site_root(site, port)
    if not root.is_dir():
        sys.exit("没有找到该项目在此端口的发布记录，请核对项目和端口。")
    with (root / "publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        configure(site, port, stop=True)
        print(f"PROTOTYPE-STOPPED {site} {port}", flush=True)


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
    root = site_root(site, port) / "current"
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
    root = site_root(site, port)
    root.mkdir(parents=True, exist_ok=True)
    current = root / "current"

    def switch(target):
        link = root / "next"
        link.unlink(missing_ok=True)
        link.symlink_to(target)
        link.replace(current)

    with (root / "publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        previous = current.resolve(strict=True) if current.is_symlink() else None
        release = Path(tempfile.mkdtemp(dir=root, prefix="release-"))
        try:
            if port == "8080":
                # 恢复酒店时沿用旧程序的握手和 17 页校验，解包完成后才重新开启监听。
                runpy.run_path(HOTEL_RECEIVER)["unpack"](release)
            else:
                print(f"PROTOTYPE-XZ-1 {site} {port}", flush=True)
                unpack(release, site)
            release.chmod(0o755)
            switch(release)
            try:
                configure(site, port)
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
        if port == "8080":
            print("酒店原型发布成功，已恢复并验证 /admin/ 和 /guest/。", flush=True)
        else:
            print(f"PROTOTYPE-OK {site} {port}", flush=True)


if sys.argv[1:2] == ["check"]:
    check(*sys.argv[2:])
elif len(sys.argv) == 1:
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    if command == "publish-hotel":
        if not Path("/etc/nginx/conf.d/hotel-prototype.conf.stopped").exists():
            os.execv("/usr/bin/python3", ["python3", "-I", HOTEL_RECEIVER, "publish"])
        action, site, port = "publish", "hotel", "8080"
    else:
        match = re.fullmatch(r"(publish|stop)-prototype (hotel|hotel-admin|hotel-guest|lab|group|p-[0-9a-f]{24}) ([1-9][0-9]{3,4})", command)
        if not match or not 1024 <= int(match[3]) <= 65535:
            sys.exit("不支持的操作或端口")
        action, site, port = match.groups()
        if port == "8080" and (action, site) != ("stop", "hotel"):
            sys.exit("8080 仅供酒店双端使用")
    try:
        if action == "stop":
            stop(site, port)
        else:
            publish(site, port)
    except subprocess.CalledProcessError:
        if action == "stop":
            sys.exit("停止发布失败，请检查端口归属和 Nginx 配置。")
        sys.exit("端口配置或本机校验失败，已撤销本次页面切换。")
    except BlockingIOError:
        sys.exit("同一站点仍在操作，请稍后重试。")
else:
    sys.exit("不支持的操作")
RECEIVE

echo 'hotel-deploy ALL=(root) NOPASSWD: /usr/local/sbin/prototype-listen ""' > "$work/rule"
bash -n "$work/listen"
/usr/bin/python3 -I -m py_compile "$work/receive"
visudo -c -f "$work/rule"
visudo -c

if grep -Fq "restrict,command=\"$new\" " "$keys"; then
  # 升级只替换本仓库已知版本的程序，保留密钥、sudo 规则和所有现有站点。
  [[ -d "$base" && ! -L "$base" && -f "$rule" && ! -L "$rule" ]] &&
    cmp -s "$work/rule" "$rule" || fail '多项目发布配置不完整或 sudo 规则已修改。'
  check_version() {
    local path=$1 source=$2 previous=$3
    [[ -f "$path" && ! -L "$path" && $(stat -c %u "$path") == 0 ]] || fail "请核实 $path"
    cmp -s "$source" "$path" || echo "$previous  $path" | sha256sum -c - ||
      fail "$path 与仓库版本不符，请先核实自定义改动。"
  }
  # 旧版摘要对应 a088f76 的 LISTEN、RECEIVE 两段。
  check_version "$helper" "$work/listen" 5d84bca1654b5ea1cc6bbfee4c12581187373c6f8520c58f9eb03da803df1356
  check_version "$receiver" "$work/receive" e960b12130b15c7cfa9cb8280fab9369139647c6fcf74595a4a767b092b7a5d7
  exec 9>/run/prototype-listen.lock
  flock -n 9 || fail '正在修改站点，请稍后重试。'
  # 先更新兼容原输入格式的 helper。两次替换之间中断也可以重跑。
  replace_program() {
    local temp
    temp=$(mktemp "$2.XXXXXXXX")
    install -o root -g root -m "$3" "$1" "$temp"
    mv -T "$temp" "$2"
  }
  replace_program "$work/listen" "$helper" 0755
  replace_program "$work/receive" "$receiver" 0644
  echo '多项目发布已更新，支持停止发布。现有站点保持不变。'
  exit 0
fi

for path in "$receiver" "$helper" "$rule" "$base" "$keys.before-prototypes" "$keys.new"; do
  [[ ! -e "$path" && ! -L "$path" ]] || fail "已存在 $path，请先核实现有安装。"
done
[[ $(grep -Fc "restrict,command=\"$old\" " "$keys") == 1 ]] || fail '原受限 SSH 命令不匹配，未修改密钥。'
sed 's|^restrict,command="/usr/bin/python3 -I /usr/local/lib/hotel-prototype\.py publish" |restrict,command="/usr/bin/python3 -I /usr/local/lib/prototype-receive" |' "$keys" > "$work/keys"
grep -Fq "restrict,command=\"$new\" " "$work/keys" || fail '无法识别部署密钥。'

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
echo '多项目发布已安装，支持停止发布。酒店原有站点保持不变，新端口在首次发布时启用。'
INSTALL_PROTOTYPES
