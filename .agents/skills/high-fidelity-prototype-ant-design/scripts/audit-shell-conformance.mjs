#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const contract = JSON.parse(fs.readFileSync(path.join(skillRoot, 'references', 'design-system-contract.json'), 'utf8'));
const target = process.argv.slice(2).find(argument => !argument.startsWith('--'));

if (!target) {
  console.error('用法: node scripts/audit-shell-conformance.mjs <html>');
  process.exit(2);
}

const file = path.resolve(target);
const source = fs.readFileSync(file, 'utf8');
const issues = [];
const count = pattern => (source.match(pattern) || []).length;
const requireCount = (label, pattern, expected = 1) => {
  const actual = count(pattern);
  if (actual !== expected) issues.push(`${label} 应为 ${expected} 个，实际为 ${actual} 个`);
};
const normalize = value => value.replace(/\s+/g, '').toUpperCase();

function variableValues(name) {
  const pattern = new RegExp(`--${name}\\s*:\\s*([^;}]+)`, 'gi');
  return [...source.matchAll(pattern)].map(match => match[1].trim());
}

function requireVariable(name, expected) {
  const values = variableValues(name);
  if (values.length !== 1) {
    issues.push(`CSS 变量 --${name} 应只声明 1 次，实际为 ${values.length} 次`);
    return;
  }
  if (normalize(values[0]) !== normalize(String(expected))) {
    issues.push(`CSS 变量 --${name} 应为 ${expected}，实际为 ${values[0]}`);
  }
}

function requireSharedVariables(platform) {
  const shared = contract.shared;
  const profile = contract.platforms[platform];
  const values = {
    'ds-primary': profile.primary.default,
    'ds-primary-hover': profile.primary.hover,
    'ds-primary-active': profile.primary.active,
    'ds-primary-action': profile.primary.solid_action,
    'ds-primary-text': profile.primary.text,
    'ds-primary-soft': shared.semantic_surfaces.info.background,
    'ds-canvas': shared.surfaces.canvas,
    'ds-surface': shared.surfaces.module,
    'ds-text': shared.surfaces.text,
    'ds-text-secondary': shared.surfaces.secondary_text,
    'ds-border': shared.surfaces.border,
    'ds-divider': shared.surfaces.divider,
    'ds-control-border': shared.surfaces.control_border,
    'ds-radius': `${profile.radius_px.standard}px`,
  };
  Object.entries(values).forEach(([name, value]) => requireVariable(name, value));
}

function between(pattern) {
  return source.match(pattern)?.[0] || '';
}

function cssProperty(selectorPattern, property) {
  for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectorPattern.test(match[1])) continue;
    const value = match[2].match(new RegExp(`${property}\\s*:\\s*([^;}]+)`, 'i'))?.[1]?.trim();
    if (value) return value;
  }
  return '';
}

const platform = source.match(/data-proto-platform=["'](web)["']/i)?.[1]?.toLowerCase();
if (!platform) issues.push('缺少合法的 data-proto-platform="web"');
if (!/<meta[^>]+name=["']viewport["']/i.test(source)) issues.push('缺少 viewport meta');
if (/(?:src|href)=["']https?:\/\//i.test(source)) issues.push('存在外部网络运行依赖');

if (platform === 'web') {
  const profile = contract.platforms.web;
  requireSharedVariables('web');
  requireVariable('shell-sider-expanded', `${profile.shell.sider_expanded_px}px`);
  requireVariable('shell-sider-collapsed', `${profile.shell.sider_collapsed_px}px`);
  requireVariable('shell-topbar', `${profile.shell.topbar_px}px`);
  requireVariable('shell-system-tabs', `${profile.shell.system_tabs_px}px`);

  requireCount('Web 应用根节点', /data-web-app(?=[\s>])/gi);
  requireCount('Web D 版本', /data-shell-version=["']web-d-3\.0\.0["']/gi);
  requireCount('Web D 风格标识', /data-style-id=["']web-d["']/gi);
  requireCount('四级导航能力声明', /data-nav-depth-capacity=["']4["']/gi);
  for (const region of ['sider', 'topbar', 'system-tabs', 'workspace']) {
    requireCount(`${region} 框架区域`, new RegExp(`data-shell-region=["']${region}["']`, 'gi'));
  }
  requireCount('页面主滚动容器', /data-page-scroll-owner(?=[\s>])/gi);
  if (!/min-width\s*:\s*1280px/i.test(source)) issues.push('未锁定 Web 最低支持宽度 1280px');
  if (!/html\s*,\s*body[^{}]*\{[^{}]*overflow\s*:\s*hidden/i.test(source)) issues.push('html/body 未固定为不滚动');
  if (!/\.workspace[^{}]*\{[^{}]*overflow-y\s*:\s*auto/i.test(source)) issues.push('workspace 未声明为唯一主纵向滚动区');
  const siderBackground = cssProperty(/\.sider\b/i, 'background(?:-color)?');
  if (!/^(?:#fff(?:fff)?|white|var\(--(?:ds-)?surface\))$/i.test(siderBackground.replace(/\s+/g, ''))) {
    issues.push(`Sider 必须使用纯白表面，实际为 ${siderBackground || '未声明'}`);
  }

  const pinnedHome = between(/<div\b[^>]*class=["'][^"']*\bis-pinned\b[^"']*["'][^>]*data-tab-key=["']home["'][\s\S]*?<\/div>/i);
  if (!pinnedHome || !/>\s*工作台\s*</i.test(pinnedHome)) issues.push('缺少名称固定为“工作台”的不可关闭首页页签');
  if (/data-close-tab/i.test(pinnedHome)) issues.push('固定首页页签不得带关闭入口');
  for (const action of ['refresh', 'close-current', 'close-left', 'close-right', 'close-others', 'close-all']) {
    if (!new RegExp(`data-tab-action=["']${action}["']`, 'i').test(source)) issues.push(`缺少系统页签动作 ${action}`);
  }
  for (const marker of ['data-tab-list-trigger', 'data-tab-fullscreen', 'data-tab-more', 'data-tab-refresh']) {
    if (!new RegExp(marker, 'i').test(source)) issues.push(`缺少系统页签能力 ${marker}`);
  }
  const topbar = between(/<header\b[^>]*data-shell-region=["']topbar["'][\s\S]*?<\/header>/i);
  const topbarOrder = ['breadcrumb', 'quick-search', '通知', 'avatar'].map(term => topbar.indexOf(term));
  if (topbarOrder.some(index => index < 0) || topbarOrder.some((index, i) => i > 0 && index <= topbarOrder[i - 1])) {
    issues.push('Topbar 必须按“路径/搜索/通知/用户”固定顺序组织');
  }
}

if (issues.length) {
  console.error(`应用框架一致性审计失败: ${file}`);
  issues.forEach(issue => console.error(`- ${issue}`));
  process.exit(1);
}

console.log(`应用框架一致性审计通过: ${file}`);
