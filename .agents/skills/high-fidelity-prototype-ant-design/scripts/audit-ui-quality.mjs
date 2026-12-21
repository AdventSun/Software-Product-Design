#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const designSystem = JSON.parse(fs.readFileSync(path.join(skillRoot, 'references', 'design-system-contract.json'), 'utf8'));
const shared = designSystem.shared;
const canonicalTokens = {
  canvas: shared.surfaces.canvas,
  surface: shared.surfaces.module,
  text: shared.surfaces.text,
  secondary: shared.surfaces.secondary_text,
  border: shared.surfaces.border,
  divider: shared.surfaces.divider,
  controlBorder: shared.surfaces.control_border,
  controlBorderHover: shared.surfaces.control_border_hover,
  controlBorderFocus: shared.surfaces.control_border_focus,
  controlFocusRing: shared.control_states?.focus?.ring_color,
  controlFocusRingWidth: shared.control_states?.focus?.ring_width_px,
  controlWarningRing: shared.control_states?.warning?.ring_color,
  controlErrorRing: shared.control_states?.error?.ring_color,
  floatingShadow: shared.elevation.floating,
  motionFast: `${shared.motion.fast_ms}ms`,
  motionStandard: `${shared.motion.standard_ms}ms`,
  webDropdownZ: String(designSystem.platforms.web.z_index.dropdown),
  primaryDefault: designSystem.platforms.web.primary.default,
  primaryAction: designSystem.platforms.web.primary.solid_action,
  primaryHover: designSystem.platforms.web.primary.hover,
  primaryPressed: designSystem.platforms.web.primary.active,
  primaryText: designSystem.platforms.web.primary.text,
  linkHover: shared.interaction_roles.link_hover,
  primarySoft: shared.semantic_surfaces.info.background,
  semantic: Object.fromEntries(
    ['info', 'success', 'warning', 'danger', 'processing', 'neutral'].map(role => [role, {
      marker: shared.semantic_colors[role],
      text: shared.semantic_text_colors[role],
      background: shared.semantic_surfaces[role].background,
      border: shared.semantic_surfaces[role].border,
    }]),
  ),
};

const target = process.argv[2] || 'references';
const strict = process.argv.includes('--strict');
const jsonOutput = process.argv.includes('--json');

function collect(entry) {
  const absolute = path.resolve(entry);
  const stat = fs.statSync(absolute);
  if (stat.isFile()) return absolute.endsWith('.html') ? [absolute] : [];
  return fs.readdirSync(absolute, {withFileTypes:true}).flatMap(item => {
    const child = path.join(absolute, item.name);
    return item.isDirectory() ? collect(child) : child.endsWith('.html') ? [child] : [];
  });
}

function stripMarkup(value) {
  return value.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/gi, ' ').trim();
}

function stripEmbeddedData(value) {
  return value
    .replace(/data:(?:image|audio|video)\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/giu, '[embedded-data]')
    .replace(/(?:const|let|var)\s+\w+\s*=\s*["'][a-z0-9+/=]{4096,}["'];?/giu, '[embedded-data]');
}

function hasAccessibleName(attrs) {
  return /aria-label(?:ledby)?=["'][^"']+["']|title=["'][^"']+["']/i.test(attrs);
}

function isSymbolOnly(value) {
  const compact = value.replace(/\s+/g, '');
  return compact !== '' && compact.replace(/[\p{P}\p{S}]/gu, '') === '';
}

function normalizeHex(value) {
  return String(value || '').trim().toUpperCase();
}

function rootVariables(source) {
  const result = new Map();
  for (const block of source.matchAll(/:root\s*\{([\s\S]*?)\}/gi)) {
    for (const declaration of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;}{]+)/gi)) {
      result.set(declaration[1].toLowerCase(), declaration[2].trim());
    }
  }
  return result;
}

function tokenIssue(issues, variables, names, expected, issue) {
  const allowed = new Set((Array.isArray(expected) ? expected : [expected]).map(normalizeHex));
  for (const name of names) {
    if (!variables.has(name)) continue;
    const value = variables.get(name);
    const hex = value.match(/^#[0-9a-f]{6}$/i)?.[0];
    if (hex && !allowed.has(normalizeHex(hex))) issues.push(issue);
  }
}

function exactTokenIssue(issues, variables, names, expected, issue) {
  const normalize = value => String(value ?? '')
    .replace(/\s+/g, '')
    .replace(/(?<![\w-])(?:\d+\.\d+|\.\d+)(?![\w-])/g, number => String(Number(number)))
    .toLowerCase();
  const allowed = new Set((Array.isArray(expected) ? expected : [expected]).map(normalize));
  for (const name of names) {
    if (!variables.has(name)) continue;
    if (!allowed.has(normalize(variables.get(name)))) issues.push(issue);
  }
}

function auditApplicationTokens(source, relative, issues) {
  const variables = rootVariables(source);
  tokenIssue(issues, variables, ['--canvas', '--ds-canvas', '--prototype-canvas', '--ant-color-bg-layout'], canonicalTokens.canvas, 'token-canvas-mismatch');
  tokenIssue(issues, variables, ['--surface', '--module', '--ds-surface', '--prototype-surface'], canonicalTokens.surface, 'token-surface-mismatch');
  tokenIssue(issues, variables, ['--text', '--ds-text', '--prototype-text'], canonicalTokens.text, 'token-text-mismatch');
  tokenIssue(issues, variables, ['--muted', '--text-secondary', '--secondary-text', '--ds-text-secondary', '--prototype-text-secondary'], canonicalTokens.secondary, 'token-secondary-mismatch');
  tokenIssue(issues, variables, ['--border', '--ds-border', '--prototype-border'], canonicalTokens.border, 'token-border-mismatch');
  tokenIssue(issues, variables, ['--divider', '--ds-divider', '--prototype-divider'], canonicalTokens.divider, 'token-divider-mismatch');
  tokenIssue(issues, variables, ['--control-border', '--ds-control-border', '--prototype-control-border'], canonicalTokens.controlBorder, 'token-control-border-mismatch');
  tokenIssue(issues, variables, ['--control-border-hover', '--ds-control-border-hover', '--prototype-control-border-hover'], canonicalTokens.controlBorderHover, 'token-control-border-hover-mismatch');
  tokenIssue(issues, variables, ['--control-border-focus', '--ds-control-border-focus', '--prototype-control-border-focus'], canonicalTokens.controlBorderFocus, 'token-control-border-focus-mismatch');
  exactTokenIssue(issues, variables, ['--focus-ring', '--control-focus-ring', '--ds-control-focus-ring', '--prototype-control-focus-ring'], canonicalTokens.controlFocusRing, 'token-control-focus-ring-mismatch');
  exactTokenIssue(issues, variables, ['--warning-ring', '--control-warning-ring', '--ds-warning-ring', '--prototype-warning-ring'], canonicalTokens.controlWarningRing, 'token-control-warning-ring-mismatch');
  exactTokenIssue(issues, variables, ['--danger-ring', '--error-ring', '--control-error-ring', '--ds-error-ring', '--prototype-error-ring'], canonicalTokens.controlErrorRing, 'token-control-error-ring-mismatch');
  exactTokenIssue(issues, variables, ['--shadow-popup', '--shadow-floating', '--ds-shadow-floating', '--prototype-shadow-floating'], canonicalTokens.floatingShadow, 'token-floating-shadow-mismatch');
  exactTokenIssue(issues, variables, ['--motion-fast', '--ds-motion-fast', '--prototype-motion-fast'], canonicalTokens.motionFast, 'token-motion-fast-mismatch');
  exactTokenIssue(issues, variables, ['--motion-base', '--motion-standard', '--ds-motion-standard', '--prototype-motion-standard'], canonicalTokens.motionStandard, 'token-motion-standard-mismatch');
  exactTokenIssue(issues, variables, ['--z-dropdown', '--popup-z-index', '--ds-z-dropdown', '--prototype-z-dropdown'], canonicalTokens.webDropdownZ, 'token-dropdown-z-mismatch');
  tokenIssue(issues, variables, ['--primary-default', '--ds-primary', '--prototype-primary-default'], canonicalTokens.primaryDefault, 'token-primary-default-mismatch');
  tokenIssue(issues, variables, ['--primary-action', '--ds-primary-action', '--prototype-primary-action'], canonicalTokens.primaryAction, 'token-primary-action-mismatch');
  tokenIssue(issues, variables, ['--primary-hover', '--ds-primary-hover', '--prototype-primary-hover'], canonicalTokens.primaryHover, 'token-primary-hover-mismatch');
  tokenIssue(issues, variables, ['--primary-pressed', '--primary-active', '--ds-primary-pressed', '--prototype-primary-pressed'], canonicalTokens.primaryPressed, 'token-primary-pressed-mismatch');
  tokenIssue(issues, variables, ['--primary-text', '--ds-primary-text', '--prototype-primary-text'], canonicalTokens.primaryText, 'token-primary-text-mismatch');
  tokenIssue(issues, variables, ['--link-hover', '--ds-link-hover', '--prototype-link-hover'], canonicalTokens.linkHover, 'token-link-hover-mismatch');
  tokenIssue(issues, variables, ['--primary-soft', '--ds-primary-soft', '--prototype-primary-soft'], canonicalTokens.primarySoft, 'token-primary-soft-mismatch');
  tokenIssue(issues, variables, ['--primary'], [canonicalTokens.primaryDefault, canonicalTokens.primaryAction], 'token-primary-mismatch');

  for (const [role, token] of Object.entries(canonicalTokens.semantic)) {
    tokenIssue(
      issues,
      variables,
      [`--${role}`, `--${role}-marker`, `--${role}-icon`, `--ds-${role}`, `--prototype-${role}`],
      token.marker,
      `token-${role}-marker-mismatch`,
    );
    tokenIssue(
      issues,
      variables,
      [`--${role}-text`, `--${role}-critical`, `--ds-${role}-text`, `--prototype-${role}-text`],
      token.text,
      `token-${role}-text-mismatch`,
    );
    tokenIssue(
      issues,
      variables,
      [`--${role}-bg`, `--${role}-background`, `--${role}-soft`, `--${role}-surface`, `--ds-${role}-surface`, `--prototype-${role}-surface`],
      token.background,
      `token-${role}-surface-mismatch`,
    );
    tokenIssue(
      issues,
      variables,
      [`--${role}-border`, `--ds-${role}-border`, `--prototype-${role}-border`],
      token.border,
      `token-${role}-border-mismatch`,
    );
  }

  for (const match of source.matchAll(/(?:html\s*,\s*)?body\s*\{([^{}]*)\}/gi)) {
    const background = match[1].match(/background(?:-color)?\s*:\s*(#[0-9a-f]{6})/i)?.[1];
    if (background && normalizeHex(background) !== normalizeHex(canonicalTokens.canvas)) issues.push('token-body-canvas-mismatch');
    const color = match[1].match(/(?:^|;)\s*color\s*:\s*(#[0-9a-f]{6})/i)?.[1];
    if (color && normalizeHex(color) !== normalizeHex(canonicalTokens.text)) issues.push('token-body-text-mismatch');
  }

}

function auditWebControlStates(source, relative, issues) {
  if (!relative.includes('ant-design-web/') || !/<(?:input|select|textarea)\b/i.test(source)) return;
  const formControl = /(?:\binput\b|\bselect\b|\btextarea\b|\.ant-(?:input|select|picker|cascader|mentions|input-number)|\.control\b|\.field\b|\.quick-search\b)/i;
  const primaryValue = /var\(--[\w-]*primary[\w-]*\)|#(?:376fe6|2f64d8|2859c5)\b/i;

  for (const rule of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1];
    const body = rule[2];
    if (!formControl.test(selector)) continue;

    if (/(?:\:hover|static-hover|\.hover\b)/i.test(selector)) {
      const border = body.match(/border-color\s*:\s*([^;}{]+)/i)?.[1] || '';
      if (primaryValue.test(border)) issues.push('control-hover-uses-focus-primary');
    }

    if (/(?:focus|static-focus)/i.test(selector)) {
      const ringWidth = Number(body.match(/box-shadow\s*:\s*0\s+0\s+0\s+([0-9.]+)px/i)?.[1]);
      if (Number.isFinite(ringWidth) && ringWidth !== canonicalTokens.controlFocusRingWidth) {
        issues.push('control-focus-ring-width-mismatch');
      }
      const outlineWidth = Number(body.match(/outline\s*:\s*([0-9.]+)px\s+(?:solid|double|dashed)/i)?.[1]);
      if (Number.isFinite(outlineWidth) && outlineWidth > 2) issues.push('control-focus-outline-too-heavy');
      const outlineValue = body.match(/outline\s*:\s*([^;}{]+)/i)?.[1]?.trim() || '';
      if (Number.isFinite(ringWidth) && outlineValue && !/^(?:0(?:\D|$)|none\b)/i.test(outlineValue)) {
        issues.push('control-double-focus-indicator');
      }
    }
  }

  if (/ant-input-static-(?:hover|focus)/i.test(source)) {
    for (const match of source.matchAll(/<input\b([^>]*ant-input-static-(?:hover|focus)[^>]*)>/gi)) {
      if (!/\breadonly\b/i.test(match[1]) || !/tabindex=["']-1["']/i.test(match[1])) {
        issues.push('interactive-static-control-preview');
      }
    }
  }
}

function inspect(file) {
  const source = stripEmbeddedData(fs.readFileSync(file, 'utf8'));
  const markup = source.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const initializesAccessibleNames = /setAttribute\(\s*["']aria-label["']/i.test(source);
  const relative = path.relative(process.cwd(), file).replaceAll('\\', '/');
  const issues = [];
  const interactive = /<(button|a|input|select|textarea)\b|role=["'](?:button|tab|menuitem|switch)["']|tabindex=/i.test(source);
  const motion = /\btransition(?:-[\w-]+)?\s*:|\banimation(?:-[\w-]+)?\s*:|@keyframes\b|\bscroll-behavior\s*:\s*smooth\b/i.test(source);
  if (!/<meta[^>]+name=["']viewport["']/i.test(source)) issues.push('missing-viewport');
  if (interactive && !/:focus-visible\b/i.test(source)) issues.push('missing-focus-visible');
  if (motion && !/@media\s*\([^)]*prefers-reduced-motion\s*:\s*reduce/i.test(source)) issues.push('missing-reduced-motion');
  if (/background(?:-color)?\s*:\s*var\(--primary\)(?=[^{}]{0,240}\bcolor\s*:\s*(?:#fff(?:fff)?|white)\b)/i.test(source)) issues.push('unmapped-solid-primary');
  if (/(?<![-\w])(?:color|fill)\s*:\s*var\(--primary\)/i.test(source)) issues.push('unmapped-primary-foreground');
  if (/\b(?:color|fill|--[\w-]*(?:muted|weak|subtle)[\w-]*)\s*:\s*#98a2b3\b/i.test(source)) issues.push('low-contrast-subtle-foreground');
  if (/#(?:ff6b1a|ffbf29|00b0a3|ff4096)\b/i.test(source)) issues.push('deprecated-low-contrast-chart-color');
  if (/#(?:a3320b|80520f|067647|5b3fd1)\b/i.test(source)) issues.push('deprecated-legacy-palette-color');
  if (/#(?:1677ff|4096ff|0958d9|f5f7fa|e5e7eb|8c8c8c|1f2329|646a73|ff8a00|f26450)\b/i.test(source)) issues.push('deprecated-v2-design-token');
  if (/\bwindow\s*\.\s*__[a-z0-9_]+/i.test(source)) issues.push('runtime-test-hook');
  const characterArrowIcon = /(?:>\s*|\bcontent\s*:\s*["'])(?:⌄|⌃|▾|▴|▼|▲|‹|›|«|»|←|→|↔|↕)(?:\s*<|["'])|&#(?:8249|8250|8963|8964|8592|8593|8594|8595|8596|8597|171|187);/i;
  if (characterArrowIcon.test(markup)) issues.push('character-arrow-icon');
  const contextualCharacterArrow = /<(?:button|span|i|b)\b[^>]*(?:class|data-[\w-]+)=["'][^"']*(?:arrow|chevron|caret|suffix|nav|direction|resize)[^"']*["'][^>]*>\s*(?:v|\^|→|←|↔|↕|⌄|⌃|▾|▴|▼|▲|‹|›|«|»)\s*<\/(?:button|span|i|b)>/i;
  if (contextualCharacterArrow.test(markup)) issues.push('contextual-character-arrow-icon');
  auditApplicationTokens(source, relative, issues);
  auditWebControlStates(source, relative, issues);

  for (const match of source.matchAll(/--primary\s*:\s*(#[0-9a-f]{6})[\s\S]{0,240}?--primary-hover\s*:\s*(#[0-9a-f]{6})/gi)) {
    if (match[1].toUpperCase() === match[2].toUpperCase()) {
      issues.push('primary-hover-equals-default');
      break;
    }
  }

  const fakeButtons = [...markup.matchAll(/<(div|span)\b([^>]*role=["']button["'][^>]*)>/gi)];
  for (const [, tag, attrs] of fakeButtons) {
    if (!/tabindex=["']0["']/i.test(attrs)) issues.push(`non-semantic-${tag}-button`);
  }

  const buttons = [...markup.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];
  for (const [, attrs, body] of buttons) {
    const name = stripMarkup(body);
    if ((!name || isSymbolOnly(name)) && !hasAccessibleName(attrs) && !initializesAccessibleNames) issues.push('unnamed-icon-button');
    if (/^[+＋×✕✓✔‹›←→]\s*\p{L}/u.test(name)) issues.push('character-command-icon');
  }

  const forms = [...markup.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)];
  for (const [, formBody] of forms) {
    const formButtons = [...formBody.matchAll(/<button\b([^>]*)>/gi)];
    if (formButtons.some(([, attrs]) => !/\btype=["'](?:button|submit|reset)["']/i.test(attrs))) {
      issues.push('form-button-missing-type');
    }
  }

  const links = [...markup.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  for (const [, attrs, body] of links) {
    const name = stripMarkup(body);
    const disabledLink = /role=["']link["']/i.test(attrs)
      && /aria-disabled=["']true["']/i.test(attrs)
      && /tabindex=["']-1["']/i.test(attrs);
    if ((!name || isSymbolOnly(name)) && !hasAccessibleName(attrs)) issues.push('unnamed-icon-link');
    if (/href=["']#["']/i.test(attrs)) issues.push('placeholder-link');
    if (!/\bhref\s*=/i.test(attrs) && !/role=["']button["']/i.test(attrs) && !disabledLink) issues.push('anchor-without-target');
    if (/<(?:button|input|select|textarea)\b|\brole=["'](?:button|link)["']/i.test(body)) issues.push('nested-interactive-control');
  }

  const images = [...markup.matchAll(/<img\b([^>]*)>/gi)];
  for (const [, attrs] of images) {
    if (!/\balt=["'][^"']*["']/i.test(attrs)) issues.push('image-missing-alt');
  }

  const external = source.replace(/http:\s*['"]?\s*\+\s*['"]?\/\//g, '').match(/(?:src|href)=["']https?:\/\//i);
  if (external) issues.push('external-runtime-resource');
  return {file:relative, issues:[...new Set(issues)]};
}

const files = collect(target);
const results = files.map(inspect).filter(result => result.issues.length);
const summary = results.reduce((counts, result) => {
  for (const issue of result.issues) counts[issue] = (counts[issue] || 0) + 1;
  return counts;
}, {});

if (jsonOutput) console.log(JSON.stringify({files_scanned:files.length, files_with_issues:results.length, summary, results}, null, 2));
else {
  console.log(`UI 静态预检：扫描 ${files.length} 个 HTML，${results.length} 个存在问题`);
  Object.entries(summary).sort((a,b)=>b[1]-a[1]).forEach(([issue, count]) => console.log(`- ${issue}: ${count}`));
  results.forEach(result => console.log(`${result.file}: ${result.issues.join(', ')}`));
}

if (strict && results.length) process.exit(1);
