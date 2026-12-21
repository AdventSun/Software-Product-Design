#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const contract = JSON.parse(fs.readFileSync(path.join(skillRoot, 'references', 'design-system-contract.json'), 'utf8'));
const args = process.argv.slice(2);
const platformIndex = args.indexOf('--platform');
const platform = platformIndex >= 0 ? args[platformIndex + 1] : '';
const requireCountIndex = args.indexOf('--require-count');
const requiredCount = requireCountIndex >= 0 ? Number(args[requireCountIndex + 1]) : 2;
const jsonOutput = args.includes('--json');
const optionValues = new Set([
  platformIndex,
  platformIndex + 1,
  requireCountIndex,
  requireCountIndex + 1,
].filter(index => index >= 0));
const files = args
  .filter((argument, index) => !optionValues.has(index) && !argument.startsWith('--'))
  .map(file => path.resolve(file));

if (platform !== 'web' || files.length < requiredCount || !Number.isInteger(requiredCount) || requiredCount < 2) {
  console.error('用法: node scripts/audit-generated-stability.mjs --platform web --require-count 3 <html1> <html2> <html3> [--json]');
  process.exit(2);
}

const normalize = value => String(value ?? '').replace(/\s+/g, '').toUpperCase();
const text = source => source.replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<script\b[\s\S]*?<\/script>/gi, '');
const cleanText = value => value.replace(/<[^>]+>/g, '').replace(/\s+/g, '').trim();
const attr = (source, name) => source.match(new RegExp(`${name}=["']([^"']+)["']`, 'i'))?.[1] || '';
const variable = (source, name) => {
  const values = [...source.matchAll(new RegExp(`--${name}\\s*:\\s*([^;}]+)`, 'gi'))].map(match => match[1].trim());
  return values.length === 1 ? normalize(values[0]) : `DECLARATIONS:${values.length}`;
};
const count = (source, pattern) => (source.match(pattern) || []).length;
const cssProperty = (source, selectorPattern, property) => {
  for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectorPattern.test(match[1])) continue;
    const value = match[2].match(new RegExp(`${property}\\s*:\\s*([^;}]+)`, 'i'))?.[1]?.trim();
    if (!value) continue;
    const variableName = value.match(/^var\(--([\w-]+)\)$/i)?.[1];
    return variableName ? variable(source, variableName) : normalize(value);
  }
  return '';
};

function commonSignature(source) {
  const profile = contract.platforms[platform];
  const shared = contract.shared;
  return {
    platform: attr(source, 'data-proto-platform'),
    style_id: attr(source, 'data-style-id'),
    shell_version: attr(source, 'data-shell-version'),
    primary: variable(source, 'ds-primary'),
    primary_hover: variable(source, 'ds-primary-hover'),
    primary_active: variable(source, 'ds-primary-active'),
    primary_action: variable(source, 'ds-primary-action'),
    primary_text: variable(source, 'ds-primary-text'),
    canvas: variable(source, 'ds-canvas'),
    surface: variable(source, 'ds-surface'),
    text: variable(source, 'ds-text'),
    secondary_text: variable(source, 'ds-text-secondary'),
    border: variable(source, 'ds-border'),
    divider: variable(source, 'ds-divider'),
    radius: variable(source, 'ds-radius'),
    expected: {
      style_id: profile.style_id,
      primary: normalize(profile.primary.default),
      primary_hover: normalize(profile.primary.hover),
      primary_active: normalize(profile.primary.active),
      primary_action: normalize(profile.primary.solid_action),
      primary_text: normalize(profile.primary.text),
      canvas: normalize(shared.surfaces.canvas),
      surface: normalize(shared.surfaces.module),
      text: normalize(shared.surfaces.text),
      secondary_text: normalize(shared.surfaces.secondary_text),
      border: normalize(shared.surfaces.border),
      divider: normalize(shared.surfaces.divider),
      radius: normalize(`${profile.radius_px.standard}px`),
    },
  };
}

function webSignature(source) {
  const profile = contract.platforms.web;
  const pinnedBlock = source.match(/<[^>]+class=["'][^"']*\bis-pinned\b[^"']*["'][^>]*>[\s\S]*?<\/[^>]+>/i)?.[0] || '';
  const regionOrder = ['sider', 'topbar', 'system-tabs', 'workspace'].map(region => source.indexOf(`data-shell-region="${region}"`));
  return {
    ...commonSignature(source),
    root_count: count(source, /data-web-app(?=[\s>])/gi),
    sider_expanded: variable(source, 'shell-sider-expanded'),
    sider_collapsed: variable(source, 'shell-sider-collapsed'),
    sider_surface: cssProperty(source, /\.sider\b/i, 'background(?:-color)?'),
    topbar_height: variable(source, 'shell-topbar'),
    tabs_height: variable(source, 'shell-system-tabs'),
    navigation_depth: attr(source, 'data-nav-depth-capacity'),
    pinned_home_label: cleanText(pinnedBlock).includes('工作台') ? '工作台' : '',
    pinned_home_close_count: count(pinnedBlock, /data-close-tab/gi),
    region_counts: Object.fromEntries(['sider', 'topbar', 'system-tabs', 'workspace'].map(region => [region, count(source, new RegExp(`data-shell-region=["']${region}["']`, 'gi'))])),
    region_order_valid: regionOrder.every(index => index >= 0) && regionOrder.every((index, position) => position === 0 || index > regionOrder[position - 1]),
    scroll_owner_count: count(source, /data-page-scroll-owner(?=[\s>])/gi),
    tab_actions: Object.fromEntries(profile.system_tabs.actions.map(label => [label, label === '切换' ? count(source, /data-system-tab(?=[\s>])/gi) > 1 : true])),
    action_markers: Object.fromEntries(['refresh', 'close-current', 'close-left', 'close-right', 'close-others', 'close-all'].map(action => [action, count(source, new RegExp(`data-tab-action=["']${action}["']`, 'gi'))])),
    expected_shell: {
      shell_version: 'web-d-3.0.0',
      sider_expanded: normalize(`${profile.shell.sider_expanded_px}px`),
      sider_collapsed: normalize(`${profile.shell.sider_collapsed_px}px`),
      sider_surface: normalize(profile.shell.sider_surface),
      topbar_height: normalize(`${profile.shell.topbar_px}px`),
      tabs_height: normalize(`${profile.shell.system_tabs_px}px`),
    },
  };
}

function verifyFile(file, source, signature) {
  const issues = [];
  if (signature.platform !== platform) issues.push(`data-proto-platform 应为 ${platform}`);
  for (const [key, expected] of Object.entries(signature.expected)) {
    if (signature[key] !== expected) issues.push(`${key} 应为 ${expected}，实际为 ${signature[key] || '缺失'}`);
  }
  for (const [key, expected] of Object.entries(signature.expected_shell)) {
    if (signature[key] !== expected) issues.push(`${key} 应为 ${expected}，实际为 ${signature[key] || '缺失'}`);
  }
  if (signature.root_count !== 1) issues.push(`应用根应为 1 个，实际为 ${signature.root_count}`);
  if (/(?:src|href)=["']https?:\/\//i.test(source)) issues.push('存在外部网络运行依赖');
  if (signature.navigation_depth !== '4') issues.push('必须声明四级导航能力');
  if (signature.pinned_home_label !== '工作台' || signature.pinned_home_close_count) issues.push('固定首页页签必须命名“工作台”且不可关闭');
  if (!signature.region_order_valid || Object.values(signature.region_counts).some(value => value !== 1)) issues.push('Web 框架区域缺失、重复或顺序不稳定');
  if (signature.scroll_owner_count !== 1) issues.push('页面主滚动容器必须恰好 1 个');
  for (const [action, occurrences] of Object.entries(signature.action_markers)) if (occurrences !== 1) issues.push(`系统页签动作 ${action} 应为 1 个，实际为 ${occurrences}`);
  return { file, issues };
}

const records = files.map(file => {
  const source = fs.readFileSync(file, 'utf8');
  const signature = webSignature(source);
  return { source, signature, ...verifyFile(file, source, signature) };
});

const comparable = signature => {
  const clone = structuredClone(signature);
  delete clone.expected;
  delete clone.expected_shell;
  return clone;
};
const baseline = JSON.stringify(comparable(records[0].signature));
records.slice(1).forEach(record => {
  if (JSON.stringify(comparable(record.signature)) !== baseline) {
    record.issues.push(`固定框架签名与基准文件 ${records[0].file} 不一致`);
  }
});

const report = {
  platform,
  required_count: requiredCount,
  files: records.map(({ file, issues, signature }) => ({ file, issues, signature })),
  passed: records.every(record => record.issues.length === 0),
};

if (jsonOutput) console.log(JSON.stringify(report, null, 2));
else {
  records.forEach(record => {
    console.log(`${record.issues.length ? 'FAIL' : 'PASS'} ${record.file}`);
    record.issues.forEach(issue => console.log(`  - ${issue}`));
  });
}

process.exit(report.passed ? 0 : 1);
