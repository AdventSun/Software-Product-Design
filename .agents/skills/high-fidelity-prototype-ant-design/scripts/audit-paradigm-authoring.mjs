#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const contract = JSON.parse(fs.readFileSync(path.join(skillRoot, 'references', 'paradigm-authoring-contract.json'), 'utf8'));
const targetArg = process.argv.slice(2).find(arg => !arg.startsWith('--')) || 'references/component-paradigms/ant-design-web';
const strict = process.argv.includes('--strict');
const jsonOutput = process.argv.includes('--json');
const requireMigrated = process.argv.includes('--require-migrated');
const target = path.resolve(targetArg);

function collectHtml(entry) {
  if (!fs.existsSync(entry)) return [];
  const stat = fs.statSync(entry);
  if (stat.isFile()) return entry.toLowerCase().endsWith('.html') ? [entry] : [];
  return fs.readdirSync(entry, { withFileTypes: true }).flatMap(item => collectHtml(path.join(entry, item.name)));
}

function rootOpeningTag(html) {
  return html.match(/<(?:main|div|article|section)\b[^>]*(?:data-(?:ant-component|component|web-app|proto-app))[^>]*>/i)?.[0] || '';
}

function hasCharacterControlIcon(html) {
  return /<(?:button|a|span)\b[^>]*(?:class=["'][^"']*(?:icon|arrow|chevron|close)[^"']*["']|aria-label=["'][^"']*(?:关闭|展开|收起|上一|下一)[^"']*["'])[^>]*>\s*(?:×|✕|✓|✔|›|‹|⌄|⌃|↑|↓|←|→|\^|v)\s*<\/(?:button|a|span)>/i.test(html);
}

function inspect(htmlFile) {
  const relativeHtml = path.relative(skillRoot, htmlFile).replaceAll('\\', '/');
  const jsonFile = htmlFile.replace(/\.html$/i, '.json');
  const result = { html: relativeHtml, json: path.relative(skillRoot, jsonFile).replaceAll('\\', '/'), migrated: false, errors: [], warnings: [] };
  const html = fs.readFileSync(htmlFile, 'utf8');

  if (!fs.existsSync(jsonFile)) {
    result.errors.push('missing-paired-json');
    return result;
  }

  let json;
  try {
    json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  } catch (error) {
    result.errors.push(`invalid-json:${error.message}`);
    return result;
  }

  const role = json.artifact_role;
  const profile = json.validation_profile;
  const expectedProfile = contract.artifact_roles?.[role]?.validation_profile;
  result.artifact_role = role || '';
  result.validation_profile = profile || '';
  result.applicable_state_count = Array.isArray(json.applicable_states) ? json.applicable_states.length : 0;
  result.migrated = Boolean(role && profile && result.applicable_state_count);

  if (!role) result.warnings.push('missing-artifact-role');
  else if (!contract.artifact_roles[role]) result.errors.push(`unknown-artifact-role:${role}`);
  if (!profile) result.warnings.push('missing-validation-profile');
  else if (!contract.validation_profiles[profile]) result.errors.push(`unknown-validation-profile:${profile}`);
  if (role && profile && expectedProfile !== profile) result.errors.push(`role-profile-mismatch:${role}:${profile}:${expectedProfile}`);
  if (!Array.isArray(json.applicable_states) || !json.applicable_states.length) result.warnings.push('missing-applicable-states');

  for (const field of ['schema_version', 'id', 'name', 'platform', 'preview', 'design_mapping']) {
    if (json[field] === undefined || json[field] === null || json[field] === '') result.errors.push(`missing-json-field:${field}`);
  }
  if (json.platform && json.platform !== 'web') result.errors.push(`invalid-platform:${json.platform}`);
  if (json.preview) {
    const previewPath = path.resolve(path.dirname(jsonFile), json.preview.split('#')[0]);
    if (previewPath !== htmlFile) result.errors.push(`preview-not-paired-html:${json.preview}`);
  }

  const h1Count = (html.match(/<h1\b/gi) || []).length;
  if (h1Count !== 1) result.errors.push(`h1-count:${h1Count}`);
  if (!/data-ant-component\s*=/i.test(html)) result.errors.push('missing-data-ant-component');
  if (!/data-(?:platform|proto-platform)\s*=\s*["']web["']/i.test(html)) result.errors.push('missing-html-platform');
  if (!/data-style(?:-id)?\s*=/i.test(html)) result.errors.push('missing-html-style');
  if (!/data-ant-component\s*=|data-component\s*=/i.test(rootOpeningTag(html)) && !/data-web-app\b/i.test(rootOpeningTag(html))) result.warnings.push('root-identity-not-explicit');
  if (!/(?:<button\b|<input\b|<select\b|<textarea\b|data-ant-component\s*=)/i.test(html)) result.errors.push('no-representative-component-object');
  if (/window\s*\.\s*__[A-Za-z0-9_]+|__QA__|data-qa\b|quality audit|测试映射|回归用例/i.test(html)) result.errors.push('runtime-qa-or-debug-hook');
  if (hasCharacterControlIcon(html)) result.errors.push('character-control-icon');
  if (/\[hidden\][^{]*\{[^}]*display\s*:\s*none/i.test(html) === false && /\shidden(?:\s|>|=)/i.test(html)) result.warnings.push('hidden-rule-not-explicit');

  if (requireMigrated) {
    result.errors.push(...result.warnings.filter(item => item.startsWith('missing-')));
  }
  return result;
}

const files = collectHtml(target).sort((a, b) => a.localeCompare(b, 'en'));
if (!files.length) {
  console.error(`未找到 HTML：${target}`);
  process.exit(1);
}

const results = files.map(inspect);
const report = {
  ok: results.every(result => result.errors.length === 0),
  contract: 'references/paradigm-authoring-contract.json',
  target: path.relative(skillRoot, target).replaceAll('\\', '/') || '.',
  files: files.length,
  migrated: results.filter(result => result.migrated).length,
  errors: results.reduce((sum, result) => sum + result.errors.length, 0),
  warnings: results.reduce((sum, result) => sum + result.warnings.length, 0),
  require_migrated: requireMigrated,
  results: results.filter(result => result.errors.length || result.warnings.length)
};

if (jsonOutput) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`范式编写审计：${report.files}个HTML，${report.migrated}个已迁移，${report.errors}个错误，${report.warnings}个迁移提示`);
  for (const result of report.results) console.log(`- ${result.html}: ${[...result.errors, ...result.warnings].join(', ')}`);
}
if (strict && !report.ok) process.exitCode = 1;
