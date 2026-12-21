#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const referencesDir = path.join(skillRoot, 'references');
const sources = [
  { kind: 'official', file: 'component-paradigms/ant-design-web/official-inventory.json' },
  { kind: 'composition', file: 'component-paradigms/ant-design-web/composite-inventory.json' },
];
const labels = { foundation: '基础规范', shell: '页面框架', input: '数据录入', navigation: '导航与筛选', display: '数据展示', feedback: '反馈与浮层', layout: '布局', composition: '组合范式', other: '其他' };

const flatten = (value) => {
  if (value === null || value === undefined) return '';
  if (['string', 'number', 'boolean'].includes(typeof value)) return String(value);
  if (Array.isArray(value)) return value.map(flatten).filter(Boolean).join('；');
  return Object.values(value).map(flatten).filter(Boolean).join('；');
};

function categoryOf(raw, kind, component) {
  const value = `${component} ${raw || ''}`.toLowerCase();
  if (/app-shell|page-layout|main-sidenav|sidenav|tab-bar/.test(value)) return 'shell';
  if (/global|color-system|typography|config-provider/.test(value)) return 'foundation';
  if (kind === 'composition') return 'composition';
  if (/form|input|select|picker|checkbox|radio|switch|slider|upload|mentions/.test(value)) return 'input';
  if (/menu|breadcrumb|tabs|anchor|pagination|dropdown|navigation/.test(value)) return 'navigation';
  if (/modal|drawer|message|notification|popover|popconfirm|tooltip|empty|result|spin|alert/.test(value)) return 'feedback';
  if (/layout|grid|space|flex|divider|splitter/.test(value)) return 'layout';
  if (/table|list|card|avatar|badge|image|statistic|timeline|tree|progress|carousel|media/.test(value)) return 'display';
  return 'other';
}

function collect() {
  const inventories = [];
  const items = [];
  for (const source of sources) {
    const inventoryPath = path.join(referencesDir, source.file);
    const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));
    const components = inventory.components || [];
    const verification = inventory.verification || {};
    const verified = new Set(verification.verified_components || []);
    if (inventory.expected_components !== components.length) throw new Error(`${source.file}: expected_components 不一致`);
    if (verification.expected_count !== components.length) throw new Error(`${source.file}: verification.expected_count 不一致`);
    if (verification.verified_count !== verified.size) throw new Error(`${source.file}: verified_count 不一致`);
    if (verification.static_verified_count !== verified.size || verification.browser_verified_count !== verified.size) throw new Error(`${source.file}: static/browser verified_count 不一致`);
    for (const component of components) {
      const base = path.dirname(source.file).replaceAll('\\', '/');
      const json = `${base}/${component}.json`;
      const html = `${base}/${component}.html`;
      const jsonPath = path.join(referencesDir, json);
      const htmlPath = path.join(referencesDir, html);
      if (!fs.existsSync(jsonPath) || !fs.existsSync(htmlPath)) throw new Error(`${component}: JSON/HTML 配对缺失`);
      const spec = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (spec.preview !== `./${component}.html`) throw new Error(`${component}: preview 与同名 HTML 不一致`);
      const routing = spec.routing_status || {};
      const runtimeDefault = routing.disabled_for_generation !== true && routing.runtime_default !== false;
      const category = categoryOf(spec.category, source.kind, component);
      const title = spec.name || spec.title || component;
      const summary = flatten(spec.purpose || spec.description || spec.summary || spec.usage) || '组件结构、状态与交互范式。';
      items.push({
        id: `web.${component}`,
        contract_id: spec.id || `ant-design-web.${component}`,
        component,
        title,
        summary,
        platform: 'web',
        platform_label: 'Web',
        library: 'Ant Design Web',
        library_version: inventory.version || inventory.release?.npm_version || '6.6.1',
        inventory_kind: source.kind,
        category,
        category_label: labels[category],
        entry_role: 'authoritative-entry',
        canonical: routing.canonical !== false,
        runtime_default: runtimeDefault,
        alias_of: routing.alias_of || null,
        superseded_by: routing.superseded_by || null,
        verified: verified.has(component),
        json: `./${json}`,
        html: `./${html}`,
        search_text: `${component} ${title} ${summary} ${labels[category]}`.toLowerCase(),
      });
    }
    inventories.push({ platform: 'web', kind: source.kind, path: `./${source.file}`, expected: components.length, verified: verified.size, compatibility_entries: 0, status: verification.status || 'in-progress' });
  }
  const statistics = {
    total_file_pairs: items.length,
    authoritative_entries: items.length,
    compatibility_entries: 0,
    runtime_default_entries: items.filter((item) => item.runtime_default).length,
    verified_runtime_entries: items.filter((item) => item.runtime_default && item.verified).length,
    pending_runtime_entries: items.filter((item) => item.runtime_default && !item.verified).length,
    nondefault_entries: items.filter((item) => !item.runtime_default).length,
  };
  return { inventories, items, statistics };
}

function markdown(catalog) {
  const lines = [
    '# Ant Design Web 组件范式索引',
    '',
    '> 本索引由 `../scripts/build-runtime-index.mjs` 根据 Web official/composite inventory 自动生成；禁用入口不得用于生成。',
    '',
    `- 总文件对：${catalog.statistics.total_file_pairs}`,
    `- 当前默认入口：${catalog.statistics.runtime_default_entries}`,
    `- 已验证默认入口：${catalog.statistics.verified_runtime_entries}`,
    `- 条件入口：${catalog.statistics.nondefault_entries}`,
    '',
    '| 状态 | 组件 | JSON | HTML |',
    '| --- | --- | --- | --- |',
  ];
  for (const item of catalog.items) {
    const status = !item.runtime_default ? '条件入口' : item.verified ? '已验证' : '待验证';
    lines.push(`| ${status} | ${item.title} | [JSON](${item.json}) | [HTML](${item.html}) |`);
  }
  return `${lines.join('\n')}\n`;
}

function catalogHtml(existing, catalog) {
  const start = existing.indexOf('const data=');
  const end = existing.indexOf(';const root=', start);
  if (start < 0 || end < 0) throw new Error('component-catalog.html data 边界无效');
  const payload = JSON.stringify({ schema_version: '2.0.0', ...catalog }).replaceAll('<', '\\u003c');
  return `${existing.slice(0, start)}const data=${payload}${existing.slice(end)}`;
}

const catalog = collect();
const generated = {
  data: `window.ANT_COMPONENT_CATALOG = ${JSON.stringify({ schema_version: '2.0.0', ...catalog }, null, 2)};\n`,
  markdown: markdown(catalog),
};
const paths = {
  data: path.join(referencesDir, 'component-catalog-data.js'),
  markdown: path.join(referencesDir, 'component-catalog-index.md'),
  html: path.join(referencesDir, 'component-catalog.html'),
};
generated.html = catalogHtml(fs.readFileSync(paths.html, 'utf8'), catalog);
const check = process.argv.includes('--check');
for (const key of Object.keys(generated)) {
  if (check) {
    if (fs.readFileSync(paths[key], 'utf8') !== generated[key]) throw new Error(`${path.relative(skillRoot, paths[key])} 已过期`);
  } else fs.writeFileSync(paths[key], generated[key], 'utf8');
}
console.log(JSON.stringify({ status: 'passed', catalog_items: catalog.items.length, runtime_default_items: catalog.statistics.runtime_default_entries, verified_runtime_items: catalog.statistics.verified_runtime_entries, nondefault_entries: catalog.statistics.nondefault_entries }, null, 2));
