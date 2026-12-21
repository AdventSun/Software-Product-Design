"""Check page boundaries and relative navigation in a delivered prototype."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.roots = []
        self.links = []

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        for marker in ("data-mobile-screen", "data-page-scope"):
            if marker in attrs:
                self.roots.append(marker)
        if tag in ("area", "a") and "download" not in attrs and "href" in attrs:
            self.links.append(attrs["href"])
        if "data-page-href" in attrs:
            self.links.append(attrs["data-page-href"])
        if tag == "form" and "action" in attrs:
            self.links.append(attrs["action"])
        if tag in ("button", "input") and "formaction" in attrs:
            self.links.append(attrs["formaction"])


def audit(root):
    entry = root / "index.html"
    if not entry.is_file():
        return ["原型目录缺少 index.html"]
    files = {p for p in root.rglob("*") if p.is_file() and p.suffix.lower() == ".html"}
    graph = {p: set() for p in files}
    issues = []
    for path in sorted(files):
        if path.resolve() != path:
            issues.append(f"业务页面应保存在原型目录内：{path.relative_to(root)}")
            continue
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        page.close()
        name = path.relative_to(root)
        if len(page.roots) != 1:
            issues.append(f"{name} 应包含一个业务页面根，实际为 {len(page.roots)}")
        for link in page.links:
            try:
                url = urlsplit((link or "").strip())
            except ValueError:
                issues.append(f"{name} 的链接格式无效：{link}")
                continue
            if url.scheme in ("mailto", "tel", "sms"):
                continue
            target = unquote(url.path)
            if url.scheme or url.netloc or target.startswith("/") or "\\" in target:
                issues.append(f"{name} 需要目录内的相对页面链接，实际为 {link}")
            elif target:
                dest = (path.parent / target).resolve()
                if dest in files:
                    graph[path].add(dest)
                else:
                    issues.append(f"{name} 的目标页面不存在或超出原型目录：{link}")
    pending = [entry]
    visited = set()
    while pending:
        current = pending.pop()
        if current not in visited:
            visited.add(current)
            pending.extend(graph[current] - visited)
    for path in sorted(files - visited):
        issues.append(f"从 index.html 无法到达 {path.relative_to(root)}")
    return issues


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    errors = audit(args.directory.resolve())
    for error in errors:
        print(error)
    if errors:
        raise SystemExit(1)
    print("原型目录的页面结构和静态导航通过检查")
