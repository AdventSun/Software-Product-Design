"""Render a manual review draft from the workspace root. Uses only Python 3."""
import argparse
import os
import re
from functools import lru_cache
from html import escape
from itertools import groupby
from pathlib import Path
from typing import NamedTuple
from urllib.parse import quote

CLIENTS = {
    "qianmi-service": "后端",
    "qianmi-miniapp-member": "会员端",
    "qianmi-miniapp-community": "社区小程序",
    "qianmi-web-community": "社区 Web",
    "qianmi-web-platform": "平台 Web",
}
TOC = "## 事件目录"
PARTS = ["**1. 流程图**", "**2. 伪代码**", "**3. 源码树与函数说明**", "**4. 重点关注**"]
MONO = "ui-monospace,Menlo,Consolas,monospace"
BORDER = "1px solid #8899a666"


class Source(NamedTuple):
    number: str
    root: str
    directory: str
    file: str
    href: str
    lines: str
    symbol: str
    details: list


@lru_cache(maxsize=None)
def length(path):
    with path.open(encoding="utf-8") as source:
        return sum(1 for _ in source)


def parse_source(line, index, output):
    fields = line.split(" | ")
    match = re.fullmatch(r"(\d+) (.+)#L(\d+)(?:-L(\d+))?", fields[0])
    if len(fields) != 5 or not match or not all(f.strip() for f in fields):
        raise ValueError(f"请按示例填写第 {index} 条源码记录的路径和四项说明")
    number, name, start, end = match.groups()
    if number != f"{index:02}":
        raise ValueError(f"源码编号应为 {index:02}，实际为 {number}")
    path = Path(name)
    if (path.is_absolute() or '..' in path.parts or len(path.parts) < 2
            or any(part.startswith('.env') for part in path.parts)
            or any(p.is_symlink() for p in (path, *path.parents))):
        raise ValueError(f"{number} 请使用工作区内的实际源码相对路径")
    start, end = int(start), int(end or start)
    if not path.is_file() or not 1 <= start <= end <= length(path):
        raise ValueError(f"{number} 文件不存在或行号越界，检查 {fields[0]}")
    # Keep the workspace path in the tree, but link from the final document.
    depth = 2 if len(path.parts) > 2 and path.parts[1] == 'src' else 1
    root = '/'.join(path.parts[:depth]) + '/'
    folder = '/'.join(path.parts[depth:-1]) or '.'
    href = quote(os.path.relpath(path, output.parent.resolve())) + f"#L{start}"
    lines = str(start) if start == end else f"{start}–{end}"
    return Source(number, root, folder + '/', path.name, href, lines, fields[1], fields[2:])


def summary(entries, label, folder=False, repeated=False):
    span = entries[0].number
    if len(entries) > 1:
        span += '–' + entries[-1].number
    if folder:
        icon = ('<span style="flex:none;width:14px;height:11px;background:#cb9942;border-radius:2px;'
                'clip-path:polygon(0 0,40% 0,55% 20%,100% 20%,100% 100%,0 100%)">&#160;</span>')
        parts = label.strip('/').split('/')
        short = '/'.join([parts[0], '…', *parts[-2:]]) + '/' if repeated and len(parts) > 3 else label
        title = f'{icon}<strong style="flex:1;min-width:0" title="{escape(label)}">{escape(short)}</strong>'
        style = 'padding:6px 0'
    else:
        client = CLIENTS.get(label.split('/')[0], '源码')
        title = (f'<strong style="font:600 14px/20px system-ui">{client}</strong>'
                 f'<span style="flex:1;min-width:0">{escape(label)}</span>')
        style = 'padding:9px 14px;background:#7796af1a;border-radius:6px'
    return (f'<summary style="cursor:pointer;display:list-item;list-style-position:inside;{style}">'
            '<span style="display:inline-flex;vertical-align:top;width:calc(100% - 1.5em);'
            f'align-items:baseline;gap:8px">{title}<small title="函数编号" style="flex:none;'
            'min-width:26px;padding:0 4px;text-align:center;white-space:nowrap;'
            f'background:#3fa89e29;border-radius:4px;font:600 12px/20px {MONO}">{span}</small></span></summary>')


def function_html(item):
    yield (f'<a href="{item.href}" style="display:flex;align-items:baseline;padding:6px 0 5px;'
           'color:inherit;text-decoration:none"><b style="flex:none;min-width:26px;text-align:center;'
           f'background:#3fa89e36;border-radius:4px;font-size:12px">{item.number}</b> '
           '<span style="flex:1;min-width:0;margin:0 9px;text-decoration:underline;'
           f'text-decoration-color:#78a0b6ad;text-underline-offset:3px">{escape(item.symbol)}</span> '
           f'<small style="flex:none;opacity:.85;font-size:12px;white-space:nowrap">{item.lines}</small></a>')
    yield ('<div style="display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;'
           'gap:1px 12px;margin:0 0 8px 12px;border-left:2px solid #3fa89e59;padding-left:20px;'
           'font:14px/1.55 system-ui,sans-serif">')
    for key, value in zip(('作用', '输入', '输出'), item.details):
        hint = ' title="输出或副作用"' if key == '输出' else ''
        content = re.sub(r'`([^`]+)`', r'<code style="white-space:normal;overflow-wrap:anywhere">\1</code>', escape(value))
        yield f'<b{hint} style="font-size:12px;opacity:.8">{key}</b><span>{content}</span>'
    yield '</div>'


def branches(entries, key):
    groups = [(name, list(items)) for name, items in groupby(entries, key)]
    for i, (name, items) in enumerate(groups):
        last = i == len(groups) - 1
        trunk = '' if last else f'border-left:{BORDER};'
        elbow = f'border-left:{BORDER};border-radius:0 0 0 5px;' if last else ''
        yield (f'<div style="display:flex;align-items:flex-start;margin:0 14px;{trunk}">'
               f'<span style="width:15px;height:16px;flex:none;border-bottom:{BORDER};'
               f'{elbow}margin-right:7px">&#160;</span>'), name, items


def compact_paths(calls):
    # Keep short paths together in the 265px file column. For long paths fold
    # each directory separately, so file names stay visible without truncation.
    for _, group in groupby(calls, lambda item: item.directory.split('/')[0]):
        group = list(group)
        prefix = (os.path.commonpath([item.directory for item in group]) or '.') + '/'
        names = [(item.directory + item.file)[len(prefix):] for item in group]
        if max(map(len, names)) <= 32:
            for item, name in zip(group, names):
                yield item._replace(directory=prefix, file=name)
        else:
            yield from group


def tree(entries):
    yield (f'<div style="border:{BORDER};border-radius:9px;font:13px/20px {MONO};'
           'overflow-wrap:anywhere;text-align:left;margin:12px 0">')
    # Only merge adjacent calls. A request can return to a previous client or file.
    seen = set()
    for root, calls in groupby(entries, lambda item: item.root):
        calls = list(compact_paths(calls))
        yield '<details style="margin:0;padding:0">'
        yield summary(calls, root)
        for stem, directory, files in branches(calls, lambda item: item.directory):
            yield stem + '<details style="flex:1;min-width:0;margin:0;padding:0">'
            yield summary(files, directory, folder=True, repeated=(root, directory) in seen)
            seen.add((root, directory))
            for twig, name, functions in branches(files, lambda item: item.file):
                yield twig + '<div style="display:flex;flex-wrap:wrap;flex:1;min-width:0">'
                yield f'<span style="flex:1 1 265px;min-width:0;padding:6px 8px 5px 0">{escape(name)}</span>'
                yield '<div style="flex:7 1 410px;min-width:0">'
                for item in functions:
                    yield from function_html(item)
                yield '</div></div></div>'
            yield '</details></div>'
        yield '</details>'
    yield '</div>'


def event(body, output):
    labels = re.findall(r'^\*\*[1-4]\. [^\n]+?\*\*$', body, re.M)
    if labels != PARTS:
        raise ValueError("每个事件需按顺序完整填写四项加粗标题")
    scenario, diagram, pseudo, sources, focus = re.split('|'.join(map(re.escape, PARTS)), body)
    graph = re.search(r'^```mermaid\ngraph TD\n(.+?)\n```$', diagram, re.S | re.M)
    block = re.fullmatch(r'```sources\n(.+)\n```', sources.strip(), re.S)
    if not (scenario.strip() and graph and block and focus.strip()
            and re.search(r'^```text\n.+?\n```$', pseudo, re.S | re.M)):
        raise ValueError("请核对场景、mermaid、text、sources 和重点关注内容")
    rows = block[1].strip().splitlines()
    items = [parse_source(row.strip(), i, output) for i, row in enumerate(rows, 1)]
    symbols = {item.number: item.symbol for item in items}
    refs = re.findall(r'[\[({]\s*"?([0-9]+)[ \t]+([^"\n\]})]+?)\s+·\s+', graph[1])
    if not refs:
        raise ValueError("图中缺少带编号的函数节点")
    for number, symbol in refs:
        name = symbols.get(number, '')
        if name != symbol and not name.endswith(('::' + symbol, '.' + symbol, ' ' + symbol)):
            raise ValueError(f"流程图中的 {number} {symbol} 与源码树不符，查到 {name or '空'}")
    return body.replace(sources.strip(), '\n'.join(tree(items))), len(items)


def link(anchor, label):
    return f'<a href="#{anchor}" style="text-decoration:none">{escape(label).replace("|", "&#124;")}</a>'


def render(text, output):
    if text.count('\n' + TOC + '\n') != 1 or not text.startswith('# '):
        raise ValueError("草稿需要一个标题和一个空的事件目录")
    intro, chapters = text.split('\n' + TOC + '\n')
    sections = re.split(r'^(#{2,4}) (.+)$', chapters, flags=re.M)
    if sections[0].strip() or len(sections) == 1:
        raise ValueError("事件目录下应直接开始编号章节")
    toc = [TOC, '', '每节先说明发生了什么、结果如何。图中的编号对应源码树里的函数，每个事件都从 01 开始编号。',
           '', '| 章节 | 直接跳到事件 |', '| --- | --- |']
    result, parents, chapters_toc = [], (), []
    numbers, anchors = set(), set()
    count = total = 0
    for i in range(1, len(sections), 3):
        marks, title, body = sections[i:i+3]
        level = len(marks) - 2
        number, _, name = title.partition(' ')
        if not name or not re.fullmatch(r'\d{2,}' if not level else r'\d+(?:\.\d+){%d}' % level, number):
            raise ValueError(f"检查标题层级和编号 {title}")
        parts = tuple(map(int, number.split('.')))
        anchor = re.sub(r'[^\w -]', '', title.lower()).replace(' ', '-')
        if parts in numbers or anchor in anchors:
            raise ValueError(f"重复的编号或跳转锚点 {title}")
        numbers.add(parts)
        anchors.add(anchor)
        if parts[:-1] != parents[:level]:
            raise ValueError(f"找不到上级章节 {title}")
        parents = parts
        has_children = i + 3 < len(sections) and len(sections[i+3]) > len(marks)
        if level == 0:
            chapters_toc.append((link(anchor, title), []))
        if has_children:
            if not body.strip() or PARTS[0] in body:
                raise ValueError(f"分组需有概述，具体流程放在子事件中 {title}")
        else:
            if not level:
                raise ValueError(f"章节缺少具体事件 {title}")
            chapters_toc[-1][1].append(link(anchor, name))
            try:
                body, size = event(body, output)
            except ValueError as error:
                raise ValueError(f"{title} — {error}") from error
            count += 1
            total += size
        result.append(f"{marks} {title}{body}")
    toc.extend(f"| {chapter} | {' · '.join(events)} |" for chapter, events in chapters_toc)
    table = '\n'.join(toc)
    return intro.rstrip() + '\n\n' + table + '\n\n' + ''.join(result).rstrip() + '\n', count, total


def main():
    parser = argparse.ArgumentParser(description="从工作区根目录渲染人工代码审查指南，只新建 Markdown 文件")
    parser.add_argument('draft', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        for path in (args.draft, args.output):
            if path.suffix != '.md' or any(part.startswith('.env') for part in path.resolve().parts + path.parts):
                raise ValueError("输入和输出须为 Markdown 文档")
        doc, events, functions = render(args.draft.read_text(encoding='utf-8'), args.output)
        with args.output.open('x', encoding='utf-8') as target:
            target.write(doc)
        print(f"{args.output}  共 {events} 个事件，{functions} 条函数记录")
    except (ValueError, OSError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
