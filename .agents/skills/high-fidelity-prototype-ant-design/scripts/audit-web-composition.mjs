#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
if (!file) {
  console.error('用法: node scripts/audit-web-composition.mjs <html>');
  process.exit(2);
}

const source = fs.readFileSync(file, 'utf8');
const issues = [];
const styleText = [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/giu)].map(match => match[1]).join('\n');
const styleRules = [...styleText.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(match => ({ selector: match[1], declarations: match[2] }));
const hasFlushPaddingRule = styleRules.some(rule => /\[data-body-padding\s*=\s*["']?flush["']?\]/iu.test(rule.selector)
  && /(?:^|;)\s*padding\s*:\s*(?:0(?:px)?\s*){1,4}(?:;|$)/iu.test(rule.declarations));
const templateBlocks = [...source.matchAll(/<template\b[^>]*>[\s\S]*?<\/template>/giu)].map(match => match[0]);
const inertTemplateCount = templateBlocks.filter(block => /data-(?:web-app|shell-region|page-scroll-owner|page-host|page-scope|page-panel|page-titlebar|page-panel-body)/iu.test(block)).length;
if (inertTemplateCount) issues.push(`检测到 ${inertTemplateCount} 个使用 template 伪装页面骨架的片段`);
const markup = source
  .replace(/<template\b[^>]*>[\s\S]*?<\/template>/giu, '')
  .replace(/<!--([\s\S]*?)-->/gu, '')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, '')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, '');
const hiddenContractTags = [...markup.matchAll(/<[^>]+>/gu)].filter(match => /\b(?:hidden|aria-hidden=["']true["'])\b/iu.test(match[0]) && /data-(?:web-app|shell-region|page-scroll-owner|page-host|page-panel|page-titlebar|page-panel-body)/iu.test(match[0]));
if (hiddenContractTags.length) issues.push(`检测到 ${hiddenContractTags.length} 个隐藏页面契约节点`);
const count = pattern => (markup.match(pattern) || []).length;
const requireCount = (label, pattern, expected = 1) => {
  const actual = count(pattern);
  if (actual !== expected) issues.push(`${label} 应为 ${expected} 个，实际为 ${actual} 个`);
};

const hasWebPlatform = /data-platform=["']web["']/i.test(markup) || /data-proto-platform=["']web["']/i.test(markup);
if (!hasWebPlatform) issues.push('缺少 Web 平台身份 data-platform="web"');
if (!/<meta[^>]+name=["']viewport["']/i.test(source)) issues.push('缺少 viewport meta');
if (/(?:src|href)=["']https?:\/\//i.test(source)) issues.push('存在外部网络运行依赖');

const normalizedFile = path.resolve(file).replaceAll('\\', '/').toLowerCase();
const isShellDemo = normalizedFile.endsWith('/references/component-paradigms/ant-design-web/app-shell.html');
const isPatternPreview = normalizedFile.endsWith('/references/component-paradigms/ant-design-web/page-layout.html');
const isReference = isShellDemo || isPatternPreview;
if (!isReference && /data-composition-mode=["'](?:shell-demo|page-pattern-preview)["']|data-paradigm-root|data-page-content-preview/iu.test(markup)) issues.push('业务原型复制了范式 Preview 身份或演示外壳');
if (!isReference && /返回组件首页|查看规范|组件范式目录|class=["'][^"']*\bcatalog-head\b/iu.test(markup)) issues.push('业务原型包含 Preview 辅助内容');

if (!isPatternPreview && !isShellDemo) {
  requireCount('Web 应用根节点', /data-web-app(?=[\s>])/gi);
  requireCount('Sider 区域', /data-shell-region=["']sider["']/gi);
  requireCount('Topbar 区域', /data-shell-region=["']topbar["']/gi);
  requireCount('系统页签区域', /data-shell-region=["']system-tabs["']/gi);
  requireCount('Workspace 区域', /data-shell-region=["']workspace["']/gi);
}

if (isShellDemo) {
  requireCount('Web 应用根节点', /data-web-app(?=[\s>])/gi);
  requireCount('Sider 示例', /class=["'][^"']*\bsider\b[^"']*["']/gi);
  requireCount('Topbar 示例', /class=["'][^"']*\btopbar\b[^"']*["']/gi);
  requireCount('系统页签示例', /class=["'][^"']*\bsystem-tabs\b[^"']*["']/gi);
  requireCount('Workspace 示例', /class=["'][^"']*\bworkspace\b[^"']*["']/gi);
}

if (!isShellDemo) {
  requireCount('页面滚动容器', /data-page-scroll-owner(?=[\s>])/gi, isPatternPreview ? 0 : 1);
  requireCount('页面内容宿主', /data-page-host(?=[\s>])/gi);
  if (!/data-page-scope=["'][^"']+["']/i.test(markup)) issues.push('缺少 data-page-scope');
  if (!/data-page-panel(?=[\s>])/i.test(markup)) issues.push('缺少 data-page-panel');
  if (!/data-page-titlebar(?=[\s>])/i.test(markup)) issues.push('缺少 data-page-titlebar');
  if (!/data-page-panel-body(?=[\s>])/i.test(markup)) issues.push('缺少 data-page-panel-body');
  const paddingValues = [...markup.matchAll(/data-body-padding=["']([^"']+)["']/gi)].map(match => match[1]);
  const invalid = paddingValues.filter(value => !['default', 'flush'].includes(value));
  if (!paddingValues.length) issues.push('缺少 data-body-padding');
  if (invalid.length) issues.push(`存在非法 data-body-padding: ${[...new Set(invalid)].join(', ')}`);
  if (paddingValues.includes('flush') && !hasFlushPaddingRule) issues.push('data-body-padding="flush" 未实现 padding:0');
}

if (count(/<h1\b/gi) < 1 && !isShellDemo) issues.push('业务页面缺少 h1 主标题');
if (count(/<main\b[^>]*data-page-scroll-owner/gi) > 1) issues.push('页面级纵向滚动区不唯一');
if (/class=["'][^"']*system-tabs[^"']*["'][\s\S]*class=["'][^"']*system-tabs[^"']*["']/i.test(markup)) issues.push('疑似重复实现系统页签');
if (/data-list-toolbar/i.test(markup) && !/data-toolbar-table-boundary=["']direct["']/i.test(markup)) issues.push('列表工具栏未声明与表格直接相邻');

const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const domRoot = { tag: '#document', attrs: {}, parent: null, children: [], text: '', index: -1 };
const domStack = [domRoot];
const domNodes = [];
const parseAttributes = raw => {
  const attrs = {};
  const tagName = raw.match(/^<\/?([\w:-]+)/u)?.[1]?.toLowerCase();
  for (const match of raw.matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gu)) {
    const key = match[1].toLowerCase();
    if (key === tagName) continue;
    attrs[key] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
};
for (const token of markup.matchAll(/<[^>]+>|[^<]+/gu)) {
  const raw = token[0];
  if (!raw.startsWith('<')) { domStack.at(-1).text += raw; continue; }
  const tagMatch = raw.match(/^<\/?([a-z][\w:-]*)\b/iu);
  if (!tagMatch) continue;
  const tag = tagMatch[1].toLowerCase();
  if (raw.startsWith('</')) {
    for (let index = domStack.length - 1; index > 0; index -= 1) {
      if (domStack[index].tag === tag) { domStack.length = index; break; }
    }
    continue;
  }
  const parent = domStack.at(-1);
  const node = { tag, raw, attrs: parseAttributes(raw), parent, children: [], text: '', index: token.index };
  parent.children.push(node); domNodes.push(node);
  if (!raw.endsWith('/>') && !voidTags.has(tag)) domStack.push(node);
}

const descendants = node => {
  const result = [];
  const visit = current => current.children.forEach(child => { result.push(child); visit(child); });
  visit(node);
  return result;
};
const nodeText = node => `${node.text} ${node.children.map(nodeText).join(' ')}`.replace(/\s+/gu, ' ').trim();
const hasAttr = (node, name) => Object.prototype.hasOwnProperty.call(node.attrs, name);
const inside = (node, ancestor) => {
  let current = node;
  while (current && current !== domRoot) { if (current === ancestor) return true; current = current.parent; }
  return false;
};
const hiddenNode = node => {
  let current = node;
  while (current && current !== domRoot) {
    if (hasAttr(current, 'hidden') || current.attrs['aria-hidden'] === 'true' || /(?:^|;)\s*display\s*:\s*none\b/iu.test(current.attrs.style || '')) return true;
    current = current.parent;
  }
  return false;
};
const within = (rootNode, attribute) => [rootNode, ...descendants(rootNode)].filter(node => hasAttr(node, attribute));
const requireWithin = (panel, attribute, expected, label) => {
  const found = within(panel, attribute);
  if (found.length !== expected) issues.push(`${label} 应为 ${expected} 个，实际为 ${found.length} 个`);
  return found;
};

const classTokens = node => new Set((node.attrs.class || '').split(/\s+/u).filter(Boolean));
const allTitlebars = domNodes.filter(node => hasAttr(node, 'data-page-titlebar'));
for (const [titlebarIndex, titlebar] of allTitlebars.entries()) {
  const label = `Page Header ${titlebarIndex + 1}`;
  const nodes = [titlebar, ...descendants(titlebar)];
  const hasBreadcrumb = nodes.some(node => {
    const classes = classTokens(node);
    return hasAttr(node, 'data-page-breadcrumb')
      || classes.has('breadcrumb')
      || classes.has('page-breadcrumb')
      || classes.has('ant-breadcrumb')
      || /(?:^|[+.])Breadcrumb(?:$|[+.])/u.test(node.attrs['data-ant-component'] || '');
  });
  const hasSubtitle = nodes.some(node => {
    const classes = classTokens(node);
    return hasAttr(node, 'data-page-subtitle')
      || classes.has('page-subtitle')
      || classes.has('page-description')
      || classes.has('subtitle')
      || classes.has('description');
  });
  if (hasBreadcrumb) issues.push(`${label} 重复了只应位于 Topbar 的 Breadcrumb`);
  if (hasSubtitle) issues.push(`${label} 包含页面副标题；必要说明应进入 Page Body`);
}

if (!isReference) {
  const panels = domNodes.filter(node => hasAttr(node, 'data-page-panel'));
  if (!panels.length) issues.push('缺少真实 data-page-panel');
  const allowedPatterns = new Set(['list', 'detail', 'form', 'state', 'light-metric']);
  for (const [panelIndex, panel] of panels.entries()) {
    const label = `页面面板 ${panelIndex + 1}`;
    const pattern = panel.attrs['data-page-pattern'];
    if (!allowedPatterns.has(pattern)) issues.push(`${label} 缺少有效 data-page-pattern`);
    const titlebars = requireWithin(panel, 'data-page-titlebar', 1, `${label} Page Header`);
    const bodies = requireWithin(panel, 'data-page-panel-body', 1, `${label} Page Body`);
    for (const actionRegion of within(panel, 'data-page-actions')) {
      if (!titlebars.some(titlebar => inside(actionRegion, titlebar))) issues.push(`${label} 的 data-page-actions 不在 Page Header 内`);
    }
    for (const button of [panel, ...descendants(panel)].filter(node => node.tag === 'button' && !hiddenNode(node))) {
      const text = nodeText(button);
      const hasSvg = descendants(button).some(node => node.tag === 'svg');
      const accessibleName = button.attrs['aria-label'] || button.attrs.title || text;
      if (!accessibleName) issues.push(`${label} 存在无可访问名称的空白按钮`);
      if (hasSvg && !text && !button.attrs['aria-label'] && !button.attrs.title) issues.push(`${label} 存在无名称图标按钮`);
      if (/^[<>‹›«»]+$/u.test(text)) issues.push(`${label} 使用字符箭头代替标准图标：${text}`);
    }
    if (pattern !== 'list') continue;

    const searchAreas = requireWithin(panel, 'data-search-area', 1, `${label} Search Area`);
    const filterGrids = requireWithin(panel, 'data-filter-grid', 1, `${label} Filter Grid`);
    const searchActions = requireWithin(panel, 'data-search-actions', 1, `${label} Search Actions`);
    const listToolbars = requireWithin(panel, 'data-list-toolbar', 1, `${label} List Toolbar`);
    const listSummaries = requireWithin(panel, 'data-list-summary', 1, `${label} List Summary`);
    const listActions = requireWithin(panel, 'data-list-actions', 1, `${label} List Actions`);
    const tableRegions = requireWithin(panel, 'data-table-region', 1, `${label} Table Region`);
    const paginationRegions = requireWithin(panel, 'data-pagination-region', 1, `${label} Pagination Region`);

    const searchArea = searchAreas[0], filterGrid = filterGrids[0], searchAction = searchActions[0];
    const toolbar = listToolbars[0], summary = listSummaries[0], listAction = listActions[0];
    const tableRegion = tableRegions[0], pagination = paginationRegions[0], body = bodies[0];
    if (filterGrid && searchArea && !inside(filterGrid, searchArea)) issues.push(`${label} 的 Filter Grid 不在 Search Area 内`);
    if (searchAction && searchArea && !inside(searchAction, searchArea)) issues.push(`${label} 的 Search Actions 不在 Search Area 内`);
    if (summary && toolbar && !inside(summary, toolbar)) issues.push(`${label} 的 List Summary 不在 List Toolbar 内`);
    if (listAction && toolbar && !inside(listAction, toolbar)) issues.push(`${label} 的 List Actions 不在 List Toolbar 内`);
    for (const field of within(panel, 'data-filter-field')) if (!filterGrid || !inside(field, filterGrid)) issues.push(`${label} 的过滤字段不在 Filter Grid 内`);
    if (!within(panel, 'data-filter-field').length) issues.push(`${label} 缺少 data-filter-field`);
    for (const region of [searchArea, toolbar, tableRegion, pagination].filter(Boolean)) if (body && !inside(region, body)) issues.push(`${label} 的列表区域未放在 Page Body 内`);
    if (tableRegion && !descendants(tableRegion).some(node => node.tag === 'table')) issues.push(`${label} 的 Table Region 不含真实 table`);
    if (toolbar && toolbar.attrs['data-toolbar-table-boundary'] !== 'direct') issues.push(`${label} 的 List Toolbar 未声明 direct 边界`);
    if (toolbar && tableRegion) {
      const siblings = toolbar.parent?.children || [];
      if (toolbar.parent !== tableRegion.parent || siblings.indexOf(tableRegion) !== siblings.indexOf(toolbar) + 1) issues.push(`${label} 的 List Toolbar 与 Table Region 未直接相邻`);
    }
    const ordered = [searchArea, toolbar, tableRegion, pagination].filter(Boolean).map(node => node.index);
    if (ordered.some((value, index) => index > 0 && value <= ordered[index - 1])) issues.push(`${label} 的 Search/Toolbar/Table/Pagination 顺序错误`);

    const actionRegions = [
      ['page', within(panel, 'data-page-actions')[0]],
      ['search', searchAction],
      ['list', listAction],
    ].filter(([, region]) => region);
    const actionOwners = new Map();
    for (const [owner, region] of actionRegions) {
      for (const button of descendants(region).filter(node => node.tag === 'button' && !hiddenNode(node))) {
        const text = nodeText(button).replace(/\s+/gu, ' ').trim();
        if (!text) continue;
        if (!actionOwners.has(text)) actionOwners.set(text, new Set());
        actionOwners.get(text).add(owner);
      }
    }
    for (const [text, owners] of actionOwners) if (owners.size > 1) issues.push(`${label} 的操作“${text}”跨区域重复：${[...owners].join('/')}`);
  }
}

const orderedMarkers = isPatternPreview
  ? ['data-page-host', 'data-page-scope', 'data-page-panel', 'data-page-titlebar', 'data-page-panel-body']
  : ['data-web-app', 'data-shell-region="sider"', 'data-shell-region="topbar"', 'data-shell-region="system-tabs"', 'data-shell-region="workspace"'];
const markerIndexes = orderedMarkers.map(marker => markup.indexOf(marker));
if (markerIndexes.some(index => index < 0) || markerIndexes.some((index, position) => position > 0 && index <= markerIndexes[position - 1])) issues.push('页面骨架节点缺失或顺序错误');

if (issues.length) {
  console.error(`Web 页面组合审计失败: ${path.resolve(file)}`);
  issues.forEach(issue => console.error(`- ${issue}`));
  process.exit(1);
}

console.log(`Web 页面组合审计通过: ${path.resolve(file)}`);
