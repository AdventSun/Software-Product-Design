#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const target = process.argv.slice(2).find(argument => !argument.startsWith('--'));
const jsonOutput = process.argv.includes('--json');
const requiredIndex = process.argv.indexOf('--require-components');
const requiredComponents = requiredIndex >= 0
  ? (process.argv[requiredIndex + 1] || '').split(',').map(value => value.trim()).filter(Boolean)
  : [];
if (!target) {
  console.error('用法：node scripts/audit-ant-component-usage.mjs <目标HTML> [--json]');
  process.exit(2);
}
const file = path.resolve(target);
const source = fs.readFileSync(file, 'utf8');
const markup = source
  .replace(/<template\b[^>]*>[\s\S]*?<\/template>/giu, '')
  .replace(/<!--([\s\S]*?)-->/gu, '')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, '')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, '');

const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const root = { tag: '#document', attrs: {}, parent: null, children: [], text: '' };
const stack = [root];
const nodes = [];
function parseAttributes(raw) {
  const attrs = {};
  for (const match of raw.matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gu)) {
    const key = match[1].toLowerCase();
    if (key === raw.match(/^<\/?([\w:-]+)/u)?.[1]?.toLowerCase()) continue;
    attrs[key] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
}
for (const match of markup.matchAll(/<[^>]+>|[^<]+/gu)) {
  const raw = match[0];
  if (!raw.startsWith('<')) { stack.at(-1).text += raw; continue; }
  const tagMatch = raw.match(/^<\/?([a-z][\w:-]*)\b/iu);
  if (!tagMatch) continue;
  const tag = tagMatch[1].toLowerCase();
  if (raw.startsWith('</')) {
    for (let index = stack.length - 1; index > 0; index -= 1) {
      if (stack[index].tag === tag) { stack.length = index; break; }
    }
    continue;
  }
  const parent = stack.at(-1);
  const node = { tag, raw, attrs: parseAttributes(raw), parent, children: [], text: '' };
  parent.children.push(node); nodes.push(node);
  if (!raw.endsWith('/>') && !voidTags.has(tag)) stack.push(node);
}

const issues = [];
const scriptSource = [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/giu)].map(match => match[1]).join('\n');
const scriptedNativeSelects = [...scriptSource.matchAll(/<select\b(?![^>]*\bdata-native-allowed=["']true["'])[^>]*>/giu)];
const scriptedNativeDateInputs = [...scriptSource.matchAll(/<input\b(?=[^>]*\btype=["'](?:date|time|datetime-local|month|week)["'])(?![^>]*\bdata-native-allowed=["']true["'])[^>]*>/giu)];
if (scriptedNativeSelects.length) issues.push({ code: 'scripted-native-select', expected: ['Ant Select trigger + listbox'], actual: `${scriptedNativeSelects.length}处` });
if (scriptedNativeDateInputs.length) issues.push({ code: 'scripted-native-date-input', expected: ['Ant DatePicker/TimePicker trigger + popup'], actual: `${scriptedNativeDateInputs.length}处` });
const declared = new Set(nodes.map(node => node.attrs['data-ant-component']).filter(Boolean));
const detected = new Set();
const normalizeComponent = value => String(value || '').replace(/^web\./iu, '').replace(/[^a-z0-9]/giu, '').toLowerCase();
const videoViewerRoot = nodes.find(node => node.attrs['data-component'] === 'video-viewer');
if (videoViewerRoot && normalizeComponent(videoViewerRoot.attrs['data-ant-component']) === 'videoviewer') {
  issues.push({ code: 'fake-video-viewer-component-identity', expected: ['native HTMLVideoElement + real composition components'], actual: videoViewerRoot.attrs['data-ant-component'] });
}
if (videoViewerRoot) {
  const requiredVideoComposition = ['Modal', 'Slider', 'Button', 'Tooltip', 'Popover', 'Tabs', 'Listy', 'Spin', 'Empty', 'Result'];
  const normalizedDeclared = [...declared].map(normalizeComponent);
  for (const required of requiredVideoComposition) {
    const normalized = normalizeComponent(required);
    if (!normalizedDeclared.some(value => value === normalized || value.includes(normalized) || normalized.includes(value))) {
      issues.push({ code: 'video-viewer-missing-composition-component', expected: [required], actual: [...declared].sort().join(', ') || 'none' });
    }
  }
}
if ([...declared].some(marker => marker.trim().toLowerCase() === 'list') && !nodes.some(node => node.attrs['data-allow-deprecated-list'] === 'true')) {
  issues.push({ code: 'deprecated-list-component', expected: ['Listy or semantic list'], actual: 'List' });
}
const markerOf = node => {
  let current = node;
  while (current && current !== root) {
    const marker = current.attrs['data-ant-component'];
    if (marker) return marker;
    current = current.parent;
  }
  return '';
};
const hidden = node => {
  let current = node;
  while (current && current !== root) {
    if ('hidden' in current.attrs || current.attrs['aria-hidden'] === 'true' || /(?:^|;)\s*display\s*:\s*none\b/iu.test(current.attrs.style || '')) return true;
    current = current.parent;
  }
  return false;
};
const selfHidden = node => 'hidden' in node.attrs
  || node.attrs['aria-hidden'] === 'true'
  || /(?:^|;)\s*display\s*:\s*none\b/iu.test(node.attrs.style || '');
const insideAuditableOverlay = node => {
  let current = node;
  while (current && current !== root) {
    if (/(?:^|\+)\s*(?:Modal|Drawer|Notification)(?:\s*\+|$)/iu.test(current.attrs['data-ant-component'] || '')) return true;
    current = current.parent;
  }
  return false;
};
const adoptedDeclared = new Set(nodes.filter(node => {
  const marker = node.attrs['data-ant-component'] || '';
  return !hidden(node) || 'data-runtime-component-state' in node.attrs || insideAuditableOverlay(node) || /(?:^|\+)\s*(?:Modal|Drawer|Notification)(?:\s*\+|$)/iu.test(marker);
}).map(node => node.attrs['data-ant-component']).filter(Boolean));
const normalizedAdoptedDeclared = [...adoptedDeclared].flatMap(value => value.split('+')).map(normalizeComponent);
for (const required of requiredComponents) {
  const normalized = normalizeComponent(required);
  if (!normalizedAdoptedDeclared.some(value => value === normalized || value.includes(normalized) || normalized.includes(value))) {
    issues.push({ code: 'required-component-not-adopted', expected: [required], actual: [...adoptedDeclared].sort().join(', ') || 'none' });
  }
}
const classes = node => new Set((node.attrs.class || '').split(/\s+/u).filter(Boolean));
const subtree = node => {
  const result = [];
  const visit = current => { result.push(current); current.children.forEach(visit); };
  visit(node);
  return result;
};
const subtreeHas = (node, predicate) => subtree(node).some(predicate);
const closest = (node, predicate) => {
  let current = node;
  while (current && current !== root) {
    if (predicate(current)) return current;
    current = current.parent;
  }
  return null;
};
const hasClass = (node, names) => {
  const current = classes(node);
  return names.some(name => current.has(name));
};
const hasAttr = (node, name) => Object.prototype.hasOwnProperty.call(node.attrs, name);
const textContent = node => `${node.text || ''} ${node.children.map(textContent).join(' ')}`.replace(/\s+/gu, ' ').trim();
const hasSemanticPart = (node, part, classes) => subtreeHas(node, candidate => candidate.attrs['data-ant-semantic'] === part || hasClass(candidate, classes));
const namedCloseButton = node => subtree(node).some(candidate => candidate.tag === 'button' && /关闭|取消|完成|确定|确认|放弃|继续编辑/u.test(candidate.attrs['aria-label'] || candidate.attrs.title || textContent(candidate)));
const requireMarker = (node, expected, code) => {
  const marker = markerOf(node);
  const allowed = Array.isArray(expected) ? expected : [expected];
  const normalizedMarker = normalizeComponent(marker);
  if (normalizedMarker && allowed.some(name => {
    const normalizedExpected = normalizeComponent(name);
    return normalizedMarker === normalizedExpected || normalizedMarker.includes(normalizedExpected) || normalizedExpected.includes(normalizedMarker);
  })) { detected.add(marker); return; }
  issues.push({ code, tag: node.tag, expected: allowed, actual: marker || 'missing', snippet: node.raw.slice(0, 180) });
};

for (const node of nodes) {
  if (selfHidden(node)) continue;
  if (hidden(node) && !insideAuditableOverlay(node) && !('data-runtime-component-state' in node.attrs)) continue;
  const cls = classes(node);
  if (node.tag === 'select' && node.attrs['data-native-allowed'] !== 'true') {
    issues.push({ code: 'visible-native-select', snippet: node.raw.slice(0, 180) });
    continue;
  }
  if (node.tag === 'input') {
    const type = (node.attrs.type || 'text').toLowerCase();
    if (['date', 'time', 'datetime-local', 'month', 'week', 'number'].includes(type) && node.attrs['data-native-allowed'] !== 'true') {
      issues.push({ code: `visible-native-input-${type}`, snippet: node.raw.slice(0, 180) });
      continue;
    }
    if (type === 'hidden') continue;
    const selectionInput = node.attrs.role === 'combobox' || node.attrs['aria-haspopup'] === 'listbox';
    const normalizedMarker = normalizeComponent(markerOf(node));
    const pickerInput = ['datepicker', 'rangepicker', 'timepicker'].some(name => normalizedMarker.includes(name));
    const mapping = type === 'checkbox' ? 'Checkbox' : type === 'radio' ? 'Radio' : type === 'file' ? 'Upload' : type === 'range' ? 'Slider' : pickerInput ? ['DatePicker', 'RangePicker', 'TimePicker'] : selectionInput ? ['Select', 'AutoComplete', 'Cascader', 'TreeSelect'] : type === 'search' ? ['Input.Search', 'Input'] : 'Input';
    requireMarker(node, mapping, `native-${type}-missing-ant-marker`);
    if (type === 'checkbox' || type === 'radio') {
      const local = node.parent || node;
      const visualClasses = type === 'checkbox'
        ? ['checkbox-icon', 'ant-checkbox-inner']
        : ['radio-icon', 'ant-radio-inner'];
      const visualAttribute = type === 'checkbox' ? 'data-checkbox-visual' : 'data-radio-visual';
      if (!subtreeHas(local, candidate => hasClass(candidate, visualClasses) || visualAttribute in candidate.attrs)) {
        issues.push({ code: `${type}-missing-standard-visual`, tag: node.tag, expected: visualClasses, snippet: local.raw.slice(0, 180) });
      }
    }
  }
  if (node.tag === 'textarea') requireMarker(node, ['Input.TextArea', 'Input'], 'textarea-missing-ant-marker');
  if (node.tag === 'form') requireMarker(node, 'Form', 'form-missing-ant-marker');
  if (node.tag === 'table') {
    const owner = normalizeComponent(markerOf(node));
    const componentInternalLayout = cls.has('descriptions-table');
    const nativeTypographyTable = node.attrs['data-native-document-table'] === 'true'
      && Boolean(closest(node, candidate => candidate.attrs['data-native-document-content'] === 'true' && normalizeComponent(candidate.attrs['data-ant-component']).includes('typography')));
    if (!owner.includes('calendar') && !componentInternalLayout && !nativeTypographyTable) requireMarker(node, 'Table', 'table-missing-ant-marker');
  }
  if (node.attrs.role === 'tablist') requireMarker(node, 'Tabs', 'tablist-missing-ant-marker');
  if (node.attrs['aria-haspopup'] === 'listbox' && node.attrs.role !== 'combobox') issues.push({ code: 'selection-trigger-missing-combobox-role', tag: node.tag, snippet: node.raw.slice(0, 180) });
  const normalizedNodeMarker = normalizeComponent(markerOf(node));
  const pickerTrigger = 'data-picker-trigger' in node.attrs || 'data-popup-trigger' in node.attrs || cls.has('ant-picker') || cls.has('date-picker') || ['datepicker', 'rangepicker', 'timepicker'].some(name => normalizedNodeMarker.includes(name));
  if ((node.attrs.role === 'combobox' || node.attrs['aria-haspopup'] === 'listbox') && !pickerTrigger) requireMarker(node, ['Select', 'AutoComplete', 'Cascader', 'TreeSelect'], 'selection-trigger-missing-ant-marker');
  if (node.attrs['aria-haspopup'] === 'menu') requireMarker(node, 'Dropdown', 'menu-trigger-missing-ant-marker');
  if (node.tag === 'nav' && (cls.has('app-menu') || cls.has('ant-menu'))) requireMarker(node, 'Menu', 'menu-missing-ant-marker');
  if (cls.has('pagination') || 'data-pagination' in node.attrs) requireMarker(node, 'Pagination', 'pagination-missing-ant-marker');
  if (cls.has('drawer')) requireMarker(node, 'Drawer', 'drawer-missing-ant-marker');
  if (cls.has('modal')) requireMarker(node, 'Modal', 'modal-missing-ant-marker');
  if (cls.has('alert')) requireMarker(node, 'Alert', 'alert-missing-ant-marker');
  if (cls.has('skeleton')) requireMarker(node, 'Skeleton', 'skeleton-missing-ant-marker');
  if ('data-picker-trigger' in node.attrs || cls.has('ant-picker') || cls.has('date-picker')) requireMarker(node, ['DatePicker', 'RangePicker', 'TimePicker'], 'picker-missing-ant-marker');
}

for (const componentRoot of nodes.filter(node => node.attrs['data-ant-component'])) {
  const names = componentRoot.attrs['data-ant-component'].split('+').map(normalizeComponent);
  const contains = name => names.includes(normalizeComponent(name));
  if (componentRoot.tag === 'form' && names.length > 1) {
    issues.push({ code: 'form-composite-component-marker', expected: ['Form on form; child components use independent roots'], actual: componentRoot.attrs['data-ant-component'] });
  }
  if (/\b(?:Select|DatePicker)\s+(?:Select|DatePicker)\b/u.test(componentRoot.attrs['data-ant-component'])) {
    issues.push({ code: 'combined-component-marker-with-space', expected: ['separate roots or + separated composite'], actual: componentRoot.attrs['data-ant-component'] });
  }
  if (contains('Select')) {
    const staticSample = 'data-static-sample' in componentRoot.attrs || /(?:^|\s)static-state(?:\s|$)/u.test(componentRoot.attrs.class || '');
    const trigger = subtree(componentRoot).find(node => node.attrs.role === 'combobox');
    const listbox = subtree(componentRoot).find(node => node.attrs.role === 'listbox') || nodes.find(node => node.attrs.role === 'listbox' && trigger?.attrs['aria-controls'] === node.attrs.id);
    if (!staticSample && (!trigger || !listbox)) issues.push({ code: 'select-missing-trigger-or-listbox', expected: ['combobox trigger', 'listbox popup'], actual: componentRoot.raw.slice(0, 180) });
    if (trigger && !subtreeHas(trigger, node => node.tag === 'svg') && !subtreeHas(componentRoot, node => node.tag === 'svg')) issues.push({ code: 'select-trigger-missing-svg-icon', expected: ['16px inline SVG caret'], actual: trigger.raw.slice(0, 180) });
  }
  if (contains('DatePicker') || contains('RangePicker') || contains('TimePicker')) {
    const staticSample = 'data-static-sample' in componentRoot.attrs || /(?:^|\s)static-state(?:\s|$)/u.test(componentRoot.attrs.class || '');
    const noninteractive = staticSample || componentRoot.attrs['aria-readonly'] === 'true' || componentRoot.attrs['aria-disabled'] === 'true' || 'disabled' in componentRoot.attrs;
    const trigger = subtree(componentRoot).find(node => 'data-picker-trigger' in node.attrs || 'data-popup-trigger' in node.attrs || node.attrs.role === 'combobox');
    const popup = subtree(componentRoot).find(node => node.attrs.role === 'dialog' || node.attrs.role === 'grid')
      || nodes.find(node => trigger?.attrs['aria-controls'] && node.attrs.id === trigger.attrs['aria-controls'] && (node.attrs.role === 'dialog' || node.attrs.role === 'grid'));
    if (!noninteractive && (!trigger || !popup)) issues.push({ code: 'picker-missing-trigger-or-popup', expected: ['picker trigger', 'calendar/time popup'], actual: componentRoot.raw.slice(0, 180) });
    if (trigger && !subtreeHas(trigger, node => node.tag === 'svg')) issues.push({ code: 'picker-trigger-missing-svg-icon', expected: ['16px inline SVG calendar/clock'], actual: trigger.raw.slice(0, 180) });
  }
  if (contains('Switch')) {
    const control = subtree(componentRoot).find(node => node.attrs.role === 'switch');
    if (!control || !('aria-checked' in control.attrs)) issues.push({ code: 'switch-missing-role-state', expected: ['role=switch', 'aria-checked'], actual: componentRoot.raw.slice(0, 180) });
  }
  if (contains('Table') && !subtreeHas(componentRoot, node => node.tag === 'table')) issues.push({ code: 'table-marker-without-table', actual: componentRoot.raw.slice(0, 180) });
  if (contains('Form') && componentRoot.tag !== 'form' && !subtreeHas(componentRoot, node => node.tag === 'form')) issues.push({ code: 'form-marker-without-form', actual: componentRoot.raw.slice(0, 180) });
  if (contains('Tabs') && (!subtreeHas(componentRoot, node => node.attrs.role === 'tablist') || !subtreeHas(componentRoot, node => node.attrs.role === 'tab'))) issues.push({ code: 'tabs-missing-tablist-or-tab', actual: componentRoot.raw.slice(0, 180) });
  if (contains('Watermark') && !hasAttr(componentRoot, 'data-watermark-host')) {
    issues.push({ code: 'watermark-identity-not-on-real-host', expected: ['Watermark root with data-watermark-host and runtime Canvas layer'], actual: componentRoot.raw.slice(0, 180) });
  }
  if (contains('Pagination')) {
    const nav = componentRoot.tag === 'nav' ? componentRoot : subtree(componentRoot).find(node => node.tag === 'nav');
    const current = subtree(componentRoot).find(node => node.attrs['aria-current'] === 'page');
    const previous = subtree(componentRoot).find(node => node.tag === 'button' && /(上一页|previous(?: page)?)/iu.test(node.attrs['aria-label'] || ''));
    const next = subtree(componentRoot).find(node => node.tag === 'button' && /(下一页|next(?: page)?)/iu.test(node.attrs['aria-label'] || ''));
    if (!nav || !nav.attrs['aria-label']) issues.push({ code: 'pagination-missing-named-navigation', expected: ['nav with aria-label'], actual: componentRoot.raw.slice(0, 180) });
    if (!current) issues.push({ code: 'pagination-missing-current-page', expected: ['aria-current=page'], actual: componentRoot.raw.slice(0, 180) });
    for (const [direction, button] of [['previous', previous], ['next', next]]) {
      if (!button || !subtreeHas(button, node => node.tag === 'svg')) issues.push({ code: `pagination-${direction}-missing-svg`, expected: ['named button with inline SVG'], actual: button?.raw.slice(0, 180) || 'missing' });
    }
    for (const button of subtree(componentRoot).filter(node => node.tag === 'button')) {
      const text = textContent(button);
      if (/^[<>‹›«»]+$/u.test(text)) issues.push({ code: 'pagination-character-arrow', expected: ['inline SVG icon'], actual: text });
    }
  }
  if (contains('Modal') || contains('Drawer')) {
    const dialog = subtree(componentRoot).find(node => node.attrs.role === 'dialog' || node.attrs.role === 'alertdialog');
    if (!dialog) issues.push({ code: 'overlay-marker-without-dialog', actual: componentRoot.raw.slice(0, 180) });
    else {
      if (dialog.attrs['aria-modal'] !== 'true') issues.push({ code: 'overlay-missing-aria-modal', expected: ['aria-modal=true'], actual: dialog.raw.slice(0, 180) });
      const isConfirm = hasAttr(componentRoot, 'data-confirm-modal') || componentRoot.attrs['data-modal-kind'] === 'confirm' || hasAttr(dialog, 'data-confirm-modal') || dialog.attrs['data-modal-kind'] === 'confirm';
      const explicitNoFooter = componentRoot.attrs['data-overlay-footer'] === 'none' || dialog.attrs['data-overlay-footer'] === 'none';
      if (contains('Drawer') && !hasSemanticPart(componentRoot, 'header', ['drawer-header'])) issues.push({ code: 'drawer-missing-header', actual: componentRoot.raw.slice(0, 180) });
      if (contains('Modal') && !isConfirm && !hasSemanticPart(componentRoot, 'header', ['modal-header'])) issues.push({ code: 'modal-missing-header', actual: componentRoot.raw.slice(0, 180) });
      if (contains('Drawer') && !hasSemanticPart(componentRoot, 'body', ['drawer-body'])) issues.push({ code: 'drawer-missing-body', actual: componentRoot.raw.slice(0, 180) });
      if (contains('Modal') && !hasSemanticPart(componentRoot, 'body', ['modal-body'])) issues.push({ code: 'modal-missing-body', actual: componentRoot.raw.slice(0, 180) });
      if (contains('Drawer') && !explicitNoFooter && !hasSemanticPart(componentRoot, 'footer', ['drawer-footer'])) issues.push({ code: 'drawer-missing-footer', actual: componentRoot.raw.slice(0, 180) });
      if (contains('Modal') && !explicitNoFooter && !hasSemanticPart(componentRoot, 'footer', ['modal-footer'])) issues.push({ code: 'modal-missing-footer', actual: componentRoot.raw.slice(0, 180) });
      if (!namedCloseButton(componentRoot)) issues.push({ code: 'overlay-missing-visible-close-path', expected: ['关闭、取消、完成或确认按钮'], actual: componentRoot.raw.slice(0, 180) });
    }
  }
}

const report = { status: issues.length ? 'fail' : 'pass', file, required_components: requiredComponents, declared_components: [...declared].sort(), adopted_components: [...adoptedDeclared].sort(), detected_components: [...detected].sort(), issues };
if (jsonOutput) console.log(JSON.stringify(report, null, 2));
else if (issues.length) {
  console.error(`Ant 组件使用审计失败：${file}`);
  issues.forEach(issue => console.error(`- ${issue.code}: 需要 ${issue.expected?.join('/') || 'Ant组件'}，实际 ${issue.actual || issue.snippet}`));
} else console.log(`Ant 组件使用审计通过：${file}`);
if (issues.length) process.exit(1);
