#!/usr/bin/env python3
"""打开原型编辑器控制面板。无参数时，SSH 会话或无图形界面的 Linux 默认允许远程编辑，桌面会话默认仅限本机。"""

import argparse
import errno
import hashlib
import html
import json
import mimetypes
import os
import platform
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import webbrowser
from contextlib import contextmanager
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import quote, unquote, urlsplit


LAUNCHER_DIR = Path(__file__).resolve().parent
PAGES_DIR = LAUNCHER_DIR.parent
# Empty means all HTML files in the project directory. Explicit paths are project-relative.
PROJECT_FILES = ('index.html', 'projects.html', 'project.html', 'tasks.html', 'task.html', 'records.html', 'record-form.html', 'record.html', 'servers.html', 'devices.html', 'asset.html', 'requests.html', 'request-form.html', 'request.html', 'usage.html', 'usage-detail.html', 'meters.html', 'readings.html', 'reports.html', 'report.html')
# Set only when the installed skill is outside the project and its parent directories.
EDITOR_CLI = None
SKILL_CLI = Path(".agents/skills/html-editor/scripts/html-editor-session.mjs")
BUNDLED_CLI = LAUNCHER_DIR / "editor-runtime/scripts/html-editor-session.mjs"
PROJECT_STATE = PAGES_DIR / ".html-editor" / "project"
SERVER_VERSION = 5
SYSTEM = platform.system()
WINDOWS = SYSTEM == "Windows"
BACKGROUND_PROCESS = {"creationflags": subprocess.CREATE_NO_WINDOW} if WINDOWS else {"start_new_session": True}
COMMAND_ERRORS = (OSError, ValueError, RuntimeError, subprocess.SubprocessError)
EDITOR_ASSET_TYPES = {".js": "text/javascript", ".css": "text/css"}


def pages():
    if not PROJECT_FILES:
        return sorted(PAGES_DIR.glob("*.html"), key=lambda p: (p.name != "index.html", p.name))
    sources = []
    for name in PROJECT_FILES:
        source = (PAGES_DIR / name).resolve()
        if PAGES_DIR not in source.parents or source.suffix.lower() != ".html" or not source.is_file():
            raise ValueError(f"找不到启动范围内的原 HTML 页面：{name}")
        sources.append(source)
    return list(dict.fromkeys(sources))


def page_path(source):
    return source.relative_to(PAGES_DIR).as_posix()


def page_state(source):
    # Match html-editor's manifest key on both Windows and POSIX.
    key = hashlib.sha256(source.as_posix().lower().encode("utf-8")).hexdigest()[:16]
    return source.parent / ".html-editor" / key


def editor_cli():
    if EDITOR_CLI:
        cli = (PAGES_DIR / EDITOR_CLI).resolve()
        if cli.is_file():
            return cli
        raise RuntimeError(f"找不到已配置的编辑器脚本：{cli}")
    candidates = (BUNDLED_CLI, *(parent / SKILL_CLI for parent in (PAGES_DIR, *PAGES_DIR.parents)))
    for candidate in candidates:
        if candidate.is_file():
            cli = candidate.resolve()
            if (cli.parent.parent / "assets/editor-app/index.html").is_file():
                return cli
    raise RuntimeError("找不到编辑器运行文件。请把包含 editor-runtime 的「启动脚本」文件夹完整上传。")


def editor_assets():
    return editor_cli().parent.parent / "assets/editor-app"


def editor_path(name):
    return "/edit/" + quote(name)


@contextmanager
def launcher_lock(path):
    with path.open("a+b", buffering=0) as lock:
        if WINDOWS:
            import msvcrt

            if lock.tell() == 0:
                lock.write(b"\0")
            while True:
                lock.seek(0)
                try:
                    msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                except OSError as error:
                    if error.errno != errno.EACCES:
                        raise
                    time.sleep(0.15)
                else:
                    break
            try:
                yield
            finally:
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl

            fcntl.flock(lock, fcntl.LOCK_EX)
            yield


def page_label(path):
    with path.open(encoding="utf-8") as html:
        title = re.search(r"<title>(.*?)</title>", html.read(8192), re.I | re.S)
    return f"{title[1].split(' - ')[0].strip()}（{page_path(path)}）" if title else page_path(path)


def active_server(source, state_dir):
    manifest = state_dir / "manifest.json"
    if not manifest.is_file():
        return None
    state = json.loads(manifest.read_text(encoding="utf-8"))
    server = state.get("server") or {}
    match = re.fullmatch(r"http://127\.0\.0\.1:(\d{1,5})/", server.get("url", ""))
    if not match or not (0 < int(match[1]) <= 65535):
        return None
    port = int(match[1])
    conn = HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        conn.request("GET", "/api/bootstrap")
        response = conn.getresponse()
        if response.status != 200:
            return None
        info = json.loads(response.read())
    except ConnectionRefusedError:
        return None
    except (ValueError, HTTPException):
        return None
    finally:
        conn.close()
    if (not isinstance(info, dict) or info.get("sourcePath") != source.as_posix()
            or not server.get("sessionId") or server["sessionId"] != info.get("sessionId")):
        return None
    editable = info.get("status") == "active" and state.get("activeSessionId") == info["sessionId"]
    return dict(server, port=port, editable=editable)


def startup_failure(source, log, exit_code):
    with log.open("rb") as stream:
        size = stream.seek(0, os.SEEK_END)
        stream.seek(max(0, size - 16384))
        lines = stream.read().decode("utf-8", "replace").splitlines()
    if any("heap out of memory" in line.lower() for line in lines):
        reason = "Node.js 堆内存不足"
    elif not WINDOWS and exit_code == -signal.SIGKILL:
        reason = "进程被系统强制终止（SIGKILL），请检查服务器内存及系统日志"
    else:
        reason = f"进程退出码 {exit_code}"
        for line in reversed(lines):
            if line.startswith("{"):
                try:
                    message = json.loads(line).get("error")
                except (ValueError, AttributeError):
                    continue
                if message:
                    reason = str(message)[:400]
                    break
            if re.match(r"(?:Fatal error|(?:\w+)?Error)(?: \[[\w_]+\])?:", line, re.I):
                reason = line[:400]
                break
    return RuntimeError(f"{source.name} 启动失败：{reason}。日志：{log}")


def start_server(source, state_dir, report):
    cli = editor_cli()
    path = os.environ.get("PATH", os.defpath)
    if SYSTEM == "Darwin":
        path += os.pathsep + os.pathsep.join(("/opt/homebrew/bin", "/usr/local/bin"))
    node = shutil.which("node.exe" if WINDOWS else "node", path=path)
    if not node:
        raise RuntimeError("请安装 Node.js 18 或更新版本并加入 PATH，然后重新打开控制面板。")
    log = state_dir / "launcher.log"
    report(f"正在启动 {source.name} …")
    with log.open("w", encoding="utf-8") as output:
        process = subprocess.Popen(
            [node, str(cli.resolve()), "serve", str(source)], cwd=source.parent,
            stdin=subprocess.DEVNULL, stdout=output, stderr=subprocess.STDOUT,
            **BACKGROUND_PROCESS,
        )
    try:
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            if process.poll() is not None:
                raise startup_failure(source, log, process.returncode)
            with log.open(encoding="utf-8", errors="replace") as output:
                for line in output:
                    if not line.startswith("{") or not line.endswith("\n"):
                        continue
                    ready = json.loads(line)
                    if ready.get("status") == "ready":
                        active = active_server(source, state_dir)
                        if active and active["url"] == ready.get("editUrl") and active["pid"] == process.pid:
                            return ready["editUrl"]
                        raise RuntimeError(f"{source.name} 已监听，但会话记录与当前页面不符。日志：{log}")
            time.sleep(0.2)
        raise RuntimeError(f"{source.name} 在 60 秒内未就绪。日志：{log}")
    except BaseException:
        if process.poll() is None:
            process.terminate()
        raise


def windows_listens(pid, port):
    netstat = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/netstat.exe"
    result = subprocess.run(
        [str(netstat), "-ano", "-p", "tcp"], capture_output=True, text=True,
        errors="replace", check=True, creationflags=subprocess.CREATE_NO_WINDOW,
    )
    # Use numeric endpoints and PID so the Windows display language is irrelevant.
    return any(
        len(columns) == 5 and columns[0] == "TCP" and columns[2] == "0.0.0.0:0"
        and columns[1] in (f"127.0.0.1:{port}", f"0.0.0.0:{port}")
        and columns[-1] == str(pid)
        for columns in (line.split() for line in result.stdout.splitlines())
    )


def linux_listens(pid, port):
    process = Path("/proc") / str(pid)
    try:
        entries = (process / "net/tcp").read_text(encoding="ascii").splitlines()[1:]
        localhost = int.from_bytes(socket.inet_aton("127.0.0.1"), sys.byteorder)
        addresses = {f"{localhost:08X}:{port:04X}", f"00000000:{port:04X}"}
        sockets = {
            f"socket:[{row[9]}]" for row in (line.split() for line in entries)
            if row[1] in addresses and row[3] == "0A"
        }
        if sockets:
            for fd in (process / "fd").iterdir():
                try:
                    if os.readlink(fd) in sockets:
                        return True
                except FileNotFoundError:
                    continue  # The process closed this descriptor during the check.
    except (FileNotFoundError, ProcessLookupError):
        pass
    return False


def listens(pid, port):
    if WINDOWS:
        return windows_listens(pid, port)
    if SYSTEM == "Linux":
        return linux_listens(pid, port)
    result = subprocess.run(
        ["/usr/sbin/lsof", "-nP", "-a", "-p", str(pid), f"-iTCP:{port}", "-sTCP:LISTEN", "-t"],
        capture_output=True, text=True, check=False,
    )
    return str(pid) in result.stdout.splitlines()


def stop_server(active, label, report):
    if not active:
        report(f"{label}：已关闭。")
        return
    port = active["port"]
    pid = active.get("pid")
    if not isinstance(pid, int) or pid <= 1 or not listens(pid, port):
        raise RuntimeError(f"未能核对 {label} 的服务进程。请重试。")
    try:
        os.kill(pid, signal.SIGTERM)
    except OSError:
        if listens(pid, port):
            raise
    deadline = time.monotonic() + 10
    while listens(pid, port):
        if time.monotonic() >= deadline:
            raise RuntimeError("已请求关闭，服务仍在处理连接。请稍后重试。")
        time.sleep(0.15)
    report(f"{label}：已关闭，草稿已保留。")


def manage_page(source, action, report, started=None):
    state_dir = page_state(source)
    state_dir.mkdir(parents=True, exist_ok=True)
    with launcher_lock(state_dir / "launcher.lock"):
        active = active_server(source, state_dir)
        if action == "stop":
            stop_server(active, source.name, report)
            return
        if active and not active["editable"]:
            stop_server(active, source.name, report)
            active = None
        if active:
            return active["url"]
        url = start_server(source, state_dir, report)
        if started is not None:
            started.append(source)
        return url


# The editor UI stays bound to one original file. A common origin lets the
# project's previews navigate normally and share browser storage.
PROJECT_BAR = """
<style>
body{display:flex;flex-direction:column}#root{flex:1;min-height:0}
#project-bar{display:flex;align-items:center;gap:12px;padding:6px 14px;background:#f6f8fb;
border-bottom:1px solid #dce3ed;font:13px system-ui;color:#334155}
#project-page{border:1px solid #bfccdd;border-radius:4px;padding:4px 8px;background:white;color:inherit}
</style>
<nav id="project-bar" aria-label="原型项目"><label for="project-page">项目页面</label>
<select id="project-page">OPTIONS</select></nav>
<script>
(() => {
  const select = document.getElementById('project-page');
  const pending = new Set();
  const originalFetch = window.fetch.bind(window);
  let failedSave = false;
  window.fetch = (...args) => {
    const request = originalFetch(...args);
    if (['/api/command','/api/history'].includes(args[0])) {
      const saved = request.then(async response => {
        const result = await response.clone().json();
        failedSave = !response.ok || Boolean(result.error);
      }).catch(() => { failedSave = true; });
      pending.add(saved);
      saved.finally(() => pending.delete(saved));
    }
    return request;
  };
  select.addEventListener('change', async () => {
    select.disabled = true;
    const editing = document.querySelector('.app.mode-edit');
    if (editing) editing.querySelector('.mode-switch button').click();
    // Leaving edit mode commits the focused text. Let the editor finish
    // its serialized commands before unloading this page's workspace.
    do {
      await new Promise(resolve => setTimeout(resolve, 0));
      await Promise.all([...pending]);
      await new Promise(resolve => setTimeout(resolve, 0));
    } while (pending.size);
    if (failedSave) {
      select.value = decodeURIComponent(location.pathname.slice('/edit/'.length));
      select.disabled = false;
      alert('本页修改尚未保存，请检查编辑器提示后再切换。');
      return;
    }
    if (editing) sessionStorage.setItem('prototype-next-edit','yes');
    location.assign('/edit/' + encodeURIComponent(select.value));
  });
  if (sessionStorage.getItem('prototype-next-edit') === 'yes') {
    sessionStorage.removeItem('prototype-next-edit');
    const ready = new MutationObserver(() => {
      const button = document.querySelector('[data-html-editor-status="ready"] .mode-switch button:last-child');
      if (button) { ready.disconnect(); button.click(); }
    });
    ready.observe(document.body, {childList:true,subtree:true,attributes:true});
  }
})();
</script>"""

# Mirror same-page query updates made by the business prototype.
SYNC_QUERY = """<script>
if (parent !== window && parent.location.pathname.startsWith('/edit/')) {
  const replace = history.replaceState.bind(history);
  history.replaceState = (...args) => {
    replace(...args);
    parent.history.replaceState(null,'',parent.location.pathname+location.search+location.hash);
  };
}
</script>"""


class LocalHandler(BaseHTTPRequestHandler):
    @property
    def host(self):
        value = self.headers.get("Host", "")
        match = re.fullmatch(r"([a-zA-Z0-9.-]+):([0-9]{1,5})", value)
        if match and 0 < int(match[2]) <= 65535:
            if self.server.server_address[0] == "127.0.0.1" and value.lower() not in (
                f"localhost:{self.server.server_port}", f"127.0.0.1:{self.server.server_port}",
            ):
                return ""
            return value.lower()
        return ""

    @property
    def origin(self):
        return f"http://{self.host}"

    @property
    def is_local(self):
        hostname = self.host.partition(":")[0]
        return self.client_address[0].startswith("127.") and hostname in ("127.0.0.1", "localhost")

    def respond(self, status, data=b"", mime="text/plain; charset=utf-8", location=None, headers=()):
        if isinstance(data, str):
            data = data.encode()
        self.send_response(status)
        if location:
            self.send_header("Location", location)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "same-origin")
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def respond_json(self, status, data):
        return self.respond(status, json.dumps(data), "application/json; charset=utf-8")

    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)


class ProjectHandler(LocalHandler):
    def forward(self, source, endpoint, body=None):
        active = active_server(source, page_state(source))
        if not active:
            return 503, "text/plain; charset=utf-8", "该页面的编辑服务已关闭，请重新启动整个项目。".encode()
        conn = HTTPConnection("127.0.0.1", active["port"], timeout=15)
        try:
            conn.request(self.command, endpoint, body, {"Content-Type": "application/json"} if body else {})
            response = conn.getresponse()
            return response.status, response.getheader("Content-Type") or "application/octet-stream", response.read()
        finally:
            conn.close()

    def handle_route(self):
        origin = self.origin
        if not self.host:
            return self.respond(403)
        request = urlsplit(self.path)
        path = unquote(request.path)
        if path == "/_project":
            return self.respond_json(200, local_identity()) if self.is_local else self.respond(403)
        referer = urlsplit(self.headers.get("Referer", ""))
        refpath = unquote(referer.path) if referer.scheme + "://" + referer.netloc == origin else ""
        files = {page_path(p): p for p in pages()}
        owner = files.get(refpath[6:]) if refpath.startswith("/edit/") else None
        if self.command == "POST" or path.startswith("/api/"):
            reads = {"/api/bootstrap", "/api/health"}
            writes = {"/api/command", "/api/history", "/api/pages", "/api/ui"}
            if not owner or path not in (writes if self.command == "POST" else reads):
                return self.respond(403)
            if self.command == "POST" and self.headers.get("Origin") != origin:
                return self.respond(403)
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 <= size <= 12 * 1024 * 1024:
                return self.respond(413)
            status, mime, data = self.forward(owner, path, self.rfile.read(size) if size else None)
            return self.respond(status, data, mime)
        if path == "/favicon.ico":
            return self.respond(204)
        if path == "/" and files:
            return self.respond(302, location=editor_path(next(iter(files))))
        if path.startswith("/editor-assets/"):
            assets = editor_assets()
            asset = (assets / path[len("/editor-assets/"):]).resolve()
            if assets not in asset.parents or not asset.is_file():
                return self.respond(404)
            mime = EDITOR_ASSET_TYPES.get(asset.suffix) or mimetypes.guess_type(str(asset))[0]
            return self.respond(200, asset.read_bytes(), mime or "application/octet-stream")
        if path == "/preview" and owner:
            target = "/pages/" + quote(page_path(owner)) + ("?" + referer.query if referer.query else "")
            return self.respond(302, location=target)
        area, _, name = path.lstrip("/").partition("/")
        source = files.get(name)
        if not source:
            return self.respond(404)
        if area == "edit":
            # Serialize first visits with project stop, including visits through
            # the public panel after the separate project gateway has stopped.
            with launcher_lock(PROJECT_STATE / "launcher.lock"):
                if not project_server():
                    return self.respond(503, "项目已关闭，请返回控制面板启动。")
                manage_page(source, "start", lambda message: None)
            options = "".join('<option value="{}"{}>{}</option>'.format(
                html.escape(page_path(p), quote=True), " selected" if p == source else "", html.escape(page_label(p)))
                for p in files.values())
            ui = (editor_assets() / "index.html").read_text(encoding="utf-8")
            return self.respond(200, ui.replace('<div id="root">', PROJECT_BAR.replace("OPTIONS", options) + '<div id="root">', 1), "text/html; charset=utf-8")
        if area == "pages":
            target = editor_path(name) + ("?" + request.query if request.query else "")
            if self.headers.get("Sec-Fetch-Dest") == "document":
                return self.respond(302, location=target)
            if refpath.startswith("/pages/") and refpath != path:
                # The native business navigation changed file. Rebind the
                # outer editor before it can record edits in the wrong session.
                script = '<script>parent.location.replace(' + json.dumps(target).replace("<", "\\u003c") + '+location.hash)</script>'
                return self.respond(200, script, "text/html; charset=utf-8")
            status, mime, data = self.forward(source, "/preview")
            return self.respond(status, data.replace(b"</head>", SYNC_QUERY.encode() + b"</head>", 1), mime)
        self.respond(404)

    def do_GET(self):
        try:
            self.handle_route()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (OSError, ValueError, RuntimeError, HTTPException) as error:
            self.respond(502, f"项目编辑服务暂时无法访问：{error}")

    do_POST = do_GET

class ProjectServer(ThreadingHTTPServer):
    allow_reuse_address = not WINDOWS

    def server_bind(self):
        if WINDOWS:
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def local_identity():
    return {"directory": str(PAGES_DIR), "pid": os.getpid()}


def local_server(record, handler, bind="127.0.0.1"):
    previous = json.loads(record.read_text()) if record.is_file() else {}
    try:
        return ProjectServer((bind, previous.get("port", 0)), handler)
    except OSError:
        return ProjectServer((bind, 0), handler)


def publish_server(record, server):
    port = server.server_port
    tmp = record.with_suffix(".tmp")
    tmp.write_text(json.dumps({
        "pid": os.getpid(), "port": port, "bind": server.server_address[0],
        "url": f"http://127.0.0.1:{port}/", "version": SERVER_VERSION,
    }))
    tmp.replace(record)


def serve_project():
    record = PROJECT_STATE / "server.json"
    with local_server(record, ProjectHandler) as server:
        editor_cli()
        publish_server(record, server)
        server.serve_forever()


def project_server():
    return verified_server(PROJECT_STATE / "server.json", "/_project")


def verified_server(record, route):
    if not record.is_file():
        return None
    state = json.loads(record.read_text())
    conn = HTTPConnection("127.0.0.1", state["port"], timeout=3)
    try:
        conn.request("GET", route)
        response = conn.getresponse()
        if response.status == 200 and json.loads(response.read()) == {"directory": str(PAGES_DIR), "pid": state["pid"]}:
            return state
    except (OSError, ValueError, HTTPException):
        pass
    finally:
        conn.close()
    return None


def server_url(record, route, command, log, remote=False):
    bind = "0.0.0.0" if remote else "127.0.0.1"
    current = verified_server(record, route)
    if current:
        if current.get("bind") == bind and current.get("version") == SERVER_VERSION:
            return current["url"]
        stop_server(current, "原监听", lambda message: None)
    with log.open("w") as output:
        child = subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), command] + (["--remote"] if remote else []),
            stdin=subprocess.DEVNULL, stdout=output, stderr=output, **BACKGROUND_PROCESS,
        )
    try:
        deadline = time.monotonic() + 15
        while child.poll() is None and time.monotonic() < deadline:
            active = verified_server(record, route)
            if active and active["pid"] == child.pid:
                return active["url"]
            time.sleep(0.1)
        raise RuntimeError(f"本地服务启动失败，详见 {log}")
    except BaseException:
        if child.poll() is None:
            child.terminate()
        raise


def project_url():
    return server_url(PROJECT_STATE / "server.json", "/_project", "--serve-project", PROJECT_STATE / "launcher.log")


def open_browser(url):
    if WINDOWS:
        os.startfile(url)
    elif SYSTEM == "Darwin":
        subprocess.run(["/usr/bin/open", url], check=True)
    elif not webbrowser.open(url):
        raise RuntimeError(f"无法打开默认浏览器。请在浏览器打开 {url}")


def run_action(action, page=None, report=lambda message: print(message, flush=True), progress=None):
    scope = pages()
    if not scope:
        raise RuntimeError("脚本所在目录没有 HTML 页面。")
    PROJECT_STATE.mkdir(parents=True, exist_ok=True)
    with launcher_lock(PROJECT_STATE / "launcher.lock"):
        if page:
            source = PAGES_DIR / page
            if source not in scope:
                raise ValueError("请选择当前目录的 HTML：" + "、".join(page_path(p) for p in scope))
            url = manage_page(source, action, report)
        elif action == "stop":
            errors = []
            try:
                stop_server(project_server(), "项目入口", report)
            except COMMAND_ERRORS as error:
                errors.append(str(error))
            for source in scope:
                try:
                    manage_page(source, "stop", report)
                except COMMAND_ERRORS as error:
                    errors.append(f"{source.name}：{error}")
            if errors:
                raise RuntimeError("\n".join(errors))
            return
        else:
            started = []
            try:
                manage_page(scope[0], "start", report, started)
                if progress:
                    progress(1, len(scope))
                url = project_url()
            except BaseException:
                for source in reversed(started):
                    try:
                        manage_page(source, "stop", report)
                    except COMMAND_ERRORS as error:
                        report(f"{source.name}：{error}")
                raise
            report("首页已就绪。其他页面将在首次打开时启动。")
    if url:
        report(f"编辑器地址：{url}")
        if action == "open":
            open_browser(url)
            report("在顶部选择「编辑」即可修改当前页面。")
    return url


def project_status():
    scope = pages()
    gateway = project_server()
    ready = 0
    running = bool(gateway)
    for source in scope:
        active = active_server(source, page_state(source))
        if active:
            running = True
            ready += int(active["editable"])
    url = gateway["url"] if scope and gateway and gateway.get("version") == SERVER_VERSION else ""
    return ready, len(scope), running, url


PANEL_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>原型编辑器 · {{PROJECT_NAME}}</title>
<style>
  * { box-sizing: border-box; }
  :root {
    color-scheme: light; font-family: Inter, system-ui, sans-serif;
    color: #19273b; background: #edf2f8; line-height: 1.5;
  }
  body { margin: 0; padding: 64px 20px 32px; }
  main {
    max-width: 660px; margin: 0 auto; padding: 36px; background: #fff;
    border: 1px solid #dbe4ef; border-radius: 20px; box-shadow: 0 12px 36px #16365a12;
  }
  h1 { margin: 0 0 22px; font-size: clamp(22px, 4vw, 30px); letter-spacing: -.02em; }
  .summary {
    display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px;
    padding: 15px 18px; border-radius: 10px; background: #f4f7fc;
  }
  #state { font-weight: 650; }
  #state::before {
    content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%;
    margin-right: 8px; background: #8794a4; vertical-align: 2px;
  }
  #state[data-health="ready"]::before { background: #168665; }
  #state[data-health="partial"]::before { background: #b77512; }
  #count, .note { color: #536479; font-size: .9rem; }
  .address { margin: 20px 0 23px; }
  .address dt { font-weight: 600; margin-bottom: 4px; }
  .address dd { margin: 0; overflow-wrap: anywhere; }
  #url { color: #2458b1; font-family: ui-monospace, monospace; font-size: .9rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  button {
    min-height: 42px; padding: 8px 16px; border: 1px solid #c6d2e2; border-radius: 8px;
    background: #fff; color: #263b57; font: inherit; font-weight: 600; cursor: pointer;
  }
  button:hover:not(:disabled) { background: #f4f7fc; }
  button.primary { background: #285dcb; color: #fff; border-color: #285dcb; }
  button.primary:hover:not(:disabled) { background: #204da9; }
  button:focus-visible, a:focus-visible { outline: 3px solid #81afff; outline-offset: 3px; }
  button:disabled { cursor: default; opacity: .5; }
  .note { margin: 18px 0 0; }
  #detail { white-space: pre-wrap; overflow-wrap: anywhere; margin: 8px 0 0; }
  #detail.error { color: #a52432; }
  @media (max-width: 480px) {
    body { padding: 24px 12px; }
    main { padding: 24px; }
    button { flex: 1 1 auto; }
    button.primary { flex-basis: 100%; }
  }
</style>
</head>
<body>
<main>
  <h1>{{PROJECT_NAME}}</h1>
  <div class="summary" aria-live="polite">
    <span id="state">正在检查服务…</span>
    <span id="count"></span>
  </div>
  <dl class="address">
    <dt>编辑器地址</dt>
    <dd><span id="no-url">启动后显示</span><a id="url" target="_blank" rel="noopener" hidden></a></dd>
  </dl>
  <div class="actions">
    <button class="primary" type="button" data-action="open">启动并打开</button>
    <button type="button" data-action="start">仅启动</button>
    <button type="button" data-action="stop">关闭服务</button>
  </div>
  <p class="note">首页先启动，其他页面首次打开时启动。关闭服务会保留编辑草稿。</p>
  <p id="detail" role="status"></p>
</main>
<script>
  const state = document.querySelector("#state");
  const count = document.querySelector("#count");
  const address = document.querySelector("#url");
  const noUrl = document.querySelector("#no-url");
  const detail = document.querySelector("#detail");
  const buttons = [...document.querySelectorAll("[data-action]")];
  let working = "";
  let status = {};
  let statusRequest = 0;

  function render() {
    const phase = working || (status.busy ? status.action : "");
    const transition = phase === "stop" ? "正在关闭" :
      phase === "open" && status.url ? "正在打开" : phase ? "正在启动" : "";
    state.textContent = transition || (status.url ? "运行中" : status.running ? "部分服务运行中" :
      status.total === undefined ? "正在检查服务…" : "未启动");
    state.dataset.health = transition ? "partial" : status.url ? "ready" : status.running ? "partial" : "stopped";
    count.textContent = status.total === undefined ? "" :
      status.ready + " / " + status.total + " 个页面就绪";
    address.hidden = !status.url;
    noUrl.hidden = Boolean(status.url);
    address.textContent = status.url ? new URL(status.url, location.href).href : "";
    if (status.url) address.href = status.url;
    else address.removeAttribute("href");
    buttons[0].textContent = status.url ? "打开编辑器" : "启动并打开";
    buttons[0].disabled = working || status.busy;
    buttons[1].disabled = working || status.busy || Boolean(status.url);
    buttons[2].disabled = working || status.busy || status.running === false;
  }

  function showDetail(message, error = false) {
    detail.textContent = message;
    detail.classList.toggle("error", error);
  }

  async function request(path, options) {
    const response = await fetch(path, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "无法连接控制面板。");
    return result;
  }

  async function refresh() {
    const requestId = ++statusRequest;
    try {
      const latest = await request("/api/status");
      if (requestId !== statusRequest) return;
      status = { ...status, ...latest };
      render();
      if (status.busy) showDetail(status.activity);
    } catch (error) {
      if (requestId === statusRequest && !working) showDetail(error.message, true);
    }
  }

  async function act(action) {
    working = action;
    render();
    showDetail({ open: "正在打开编辑器…", start: "正在启动项目…", stop: "正在关闭项目…" }[action]);
    let error;
    let result;
    try {
      result = await request("/api/" + action, { method: "POST" });
    } catch (problem) {
      error = problem;
    }
    if (result && result.url) {
      location.assign(result.url);
      return;
    }
    working = "";
    render();
    showDetail(error ? error.message : result.message, Boolean(error));
    await refresh();
  }

  async function poll() {
    await refresh();
    setTimeout(poll, working || status.busy ? 650 : 2000);
  }

  for (const button of buttons) button.addEventListener("click", () => act(button.dataset.action));
  poll();
</script>
</body>
</html>"""


PANEL_POLICY = (
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
    "connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
)


class PanelHandler(ProjectHandler):
    def check_origin(self, write=False):
        if not self.host or (write and self.headers.get("Origin") != self.origin):
            self.respond_json(403, {"error": "请从控制面板执行此操作。"})
            return False
        return True

    def editor_address(self, url):
        if not url or self.server.server_address[0] == "127.0.0.1":
            return url
        return editor_path(page_path(pages()[0]))

    def do_GET(self):
        if not self.check_origin():
            return
        if self.path == "/_panel":
            return self.respond_json(200, local_identity()) if self.is_local else self.respond(403)
        self.server.last_activity = time.monotonic()
        if self.path == "/":
            document = PANEL_HTML.replace("{{PROJECT_NAME}}", html.escape(PAGES_DIR.name))
            return self.respond(200, document, "text/html; charset=utf-8", headers=(("Content-Security-Policy", PANEL_POLICY),))
        if self.path == "/favicon.ico":
            return self.respond(204)
        if self.path != "/api/status":
            return super().do_GET()
        if self.server.action_lock.locked():
            action, counts = self.server.operation
            status = {"busy": True, "action": action, "activity": self.server.activity}
            if counts is not None:
                status["ready"], status["total"] = counts
            return self.respond_json(200, status)
        try:
            ready, total, running, url = project_status()
        except COMMAND_ERRORS as error:
            return self.respond_json(502, {"error": str(error)})
        return self.respond_json(200, {
            "busy": False, "ready": ready, "total": total, "running": running, "url": self.editor_address(url),
        })

    def do_POST(self):
        if not self.check_origin(write=True):
            return
        self.server.last_activity = time.monotonic()
        action = self.path.removeprefix("/api/")
        if self.path != "/api/" + action or action not in ("open", "start", "stop"):
            return super().do_POST()
        if not self.server.action_lock.acquire(blocking=False):
            return self.respond_json(409, {"error": "正在处理另一项操作，请稍后重试。"})
        self.server.operation = (action, None)
        self.server.activity = "正在处理请求…"

        def report(message):
            self.server.activity = message

        def progress(ready, total):
            self.server.operation = (action, (ready, total))

        try:
            open_in_client = action == "open" and self.server.server_address[0] != "127.0.0.1"
            if action != "stop":
                progress(0, len(pages()))
            url = run_action("start" if open_in_client else action, report=report, progress=progress)
            message = "项目服务已关闭。编辑草稿已保留。" if action == "stop" else self.server.activity
            if open_in_client:
                message = "编辑器已就绪。"
            status, result = 200, {"message": message, "url": self.editor_address(url) if open_in_client else ""}
        except COMMAND_ERRORS as error:
            status, result = 500, {"error": str(error)}
        finally:
            self.server.last_activity = time.monotonic()
            self.server.action_lock.release()
        try:
            return self.respond_json(status, result)
        except (BrokenPipeError, ConnectionResetError):
            pass


def serve_browser_panel(remote=False):
    record = PROJECT_STATE / "panel.json"
    with local_server(record, PanelHandler, "0.0.0.0" if remote else "127.0.0.1") as server:
        server.action_lock = Lock()
        server.activity = ""
        server.operation = ("", None)
        server.last_activity = time.monotonic()
        server.timeout = 2
        publish_server(record, server)
        while True:
            server.handle_request()
            if time.monotonic() - server.last_activity < 600 or server.action_lock.locked():
                continue
            if not project_server():
                return
            server.last_activity = time.monotonic()


def launch_panel(remote=None):
    server_session = bool(os.environ.get("SSH_CONNECTION") or os.environ.get("SSH_CLIENT")) or (
        SYSTEM == "Linux" and not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))
    )
    if remote is None:
        remote = server_session
    PROJECT_STATE.mkdir(parents=True, exist_ok=True)
    with launcher_lock(PROJECT_STATE / "panel.lock"):
        url = server_url(PROJECT_STATE / "panel.json", "/_panel", "--serve-panel", PROJECT_STATE / "panel.log", remote)
    if remote:
        print(f"远程编辑地址：http://<服务器 IP 或主机名>:{urlsplit(url).port}/", flush=True)
        return
    print(f"原型编辑器控制面板：{url}", flush=True)
    if not server_session:
        open_browser(url)


def main():
    if sys.version_info < (3, 9):
        raise RuntimeError("请使用 Python 3.9 或更新版本。")
    if SYSTEM not in ("Darwin", "Windows", "Linux"):
        raise RuntimeError(f"当前系统 {SYSTEM} 无法运行此启动器。")
    if sys.argv[1:] == ["--serve-project"]:
        return serve_project()
    if sys.argv[1:] in (["--serve-panel"], ["--serve-panel", "--remote"]):
        return serve_browser_panel("--remote" in sys.argv)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", choices=("open", "start", "stop"), help="open 启动并打开，start 仅启动，stop 关闭")
    parser.add_argument("page", nargs="?", help="可选的单页 HTML 文件名。省略时操作整个项目")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--remote", dest="remote", action="store_true", help="允许远程访问控制面板")
    mode.add_argument("--local", dest="remote", action="store_false", help="仅允许从本机访问控制面板")
    parser.set_defaults(remote=None)
    args = parser.parse_args()
    if args.remote is not None and args.action:
        parser.error("--remote 和 --local 用于打开控制面板，请在面板中启动项目。")
    if args.action:
        run_action(args.action, args.page)
    else:
        launch_panel(args.remote)


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        sys.exit(0)
    except COMMAND_ERRORS as error:
        sys.exit(f"原型编辑器：{error}")
