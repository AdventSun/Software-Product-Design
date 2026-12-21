#!/usr/bin/env node
import crypto from 'node:crypto';
import childProcess from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const references = path.join(root, 'references');
const webDir = path.join(references, 'component-paradigms', 'ant-design-web');
const issues = [];
const record = (code, detail = '') => issues.push({ code, detail });
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sorted = values => [...values].sort((a, b) => a.localeCompare(b, 'en'));
const organizationLineageTerms = [
  ['zar', 't'].join(''),
  ['zar', 't', 'ui'].join(''),
  ['e', 'gova'].join(''),
  ['za', 'nn'].join(''),
  ['zm', 'ann'].join(''),
  ['t', 'og'].join(''),
  String.fromCodePoint(0x6570, 0x5B57, 0x653F, 0x901A),
  String.fromCodePoint(0x9E92, 0x8230),
];
const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const organizationLineagePattern = new RegExp(`(?:^|[^A-Za-z0-9])(?:${organizationLineageTerms.map(escapePattern).join('|')})(?:[^A-Za-z0-9]|$)`, 'iu');
const organizationMediaLineagePattern = new RegExp(organizationLineageTerms.filter(term => term.length >= 4).map(escapePattern).join('|'), 'iu');
const organizationProvenanceTerms = [
  [0x6211, 0x53F8],
  [0x672C, 0x516C, 0x53F8],
  [0x516C, 0x53F8, 0x5185, 0x90E8],
  [0x96C6, 0x56E2, 0x5185, 0x90E8],
  [0x4F01, 0x4E1A, 0x5185, 0x90E8],
  [0x5185, 0x90E8, 0x4E13, 0x7528],
  [0x4EC5, 0x4F9B, 0x5185, 0x90E8],
  [0x9650, 0x5185, 0x90E8, 0x4F7F, 0x7528],
  [0x9650, 0x5185, 0x90E8, 0x6D41, 0x8F6C],
  [0x5185, 0x90E8, 0x7CFB, 0x7EDF],
  [0x5185, 0x90E8, 0x89C4, 0x8303],
  [0x5185, 0x90E8, 0x5E73, 0x53F0],
  [0x5185, 0x90E8, 0x4EA7, 0x54C1],
  [0x5185, 0x90E8, 0x8D44, 0x6599],
  [0x5185, 0x90E8, 0x6587, 0x6863],
  [0x5185, 0x90E8, 0x5458, 0x5DE5],
  [0x5185, 0x90E8, 0x7EC4, 0x4EF6, 0x5E93],
].map(points => String.fromCodePoint(...points));
organizationProvenanceTerms.push(['our', ' company'].join(''), ['internal', '-only'].join(''), ['for internal', ' use only'].join(''));
const organizationProvenancePattern = new RegExp(organizationProvenanceTerms.map(escapePattern).join('|'), 'iu');

for (const required of [
  'SKILL.md', 'agents/openai.yaml', 'references/design-system-contract.json',
  'references/design-system-component-derivation.json', 'references/component-catalog-data.js',
  'references/component-paradigms/ant-design-web/app-shell.html',
  'references/component-paradigms/ant-design-web/app-shell.json',
  'references/component-paradigms/ant-design-web/page-layout.html',
  'references/component-paradigms/ant-design-web/page-layout.json',
  'scripts/audit-ant-component-usage.mjs',
  'scripts/audit-component-v3-pair.mjs',
  'scripts/audit-paradigm-authoring.mjs',
  'scripts/init-web-prototype.mjs',
  'assets/web-d-starter.html',
  'assets/web-d-list-starter.html',
  'references/component-adoption-contract.md',
  'references/component-family-contracts.md',
  'references/normative-architecture.md',
]) if (!fs.existsSync(path.join(root, ...required.split('/')))) record('missing-required-file', required);

const skillSource = fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8');
const agentSource = fs.readFileSync(path.join(root, 'agents', 'openai.yaml'), 'utf8');
if (!/^name:\s*high-fidelity-prototype-ant-design-web\s*$/mu.test(skillSource)) record('entrypoint-name-not-web-only');
if (!/固定 Web D/iu.test(skillSource) || !/Ant Design Web 6\.6\.1/iu.test(skillSource)) record('entrypoint-platform-not-frozen');
if (!/高保真原型设计（Ant Design Web）/u.test(agentSource)) record('agent-metadata-not-web-only');
if (/app-shell\.json\+html/iu.test(skillSource)) record('entrypoint-reads-app-shell-preview');
if (!/normative-architecture\.md/iu.test(skillSource)) record('entrypoint-missing-governance-route');
if (!/1920x1080/iu.test(skillSource)) record('entrypoint-missing-1920-viewport');
if (/首次创建文件必须先运行/iu.test(skillSource)) record('entrypoint-init-helper-promoted-to-authority');
const starterHasFlushPadding = source => /\[data-page-panel-body\]\[data-body-padding=["']flush["']\]\s*\{\s*padding\s*:\s*0(?:px)?\s*;?\s*\}/iu.test(source);
const baseStarterSource = fs.readFileSync(path.join(root, 'assets', 'web-d-starter.html'), 'utf8');
const listStarterSource = fs.readFileSync(path.join(root, 'assets', 'web-d-list-starter.html'), 'utf8');
if (!starterHasFlushPadding(baseStarterSource)) record('base-starter-flush-padding-not-implemented');
if (!starterHasFlushPadding(listStarterSource)) record('list-starter-flush-padding-not-implemented');
if (!/\.list-form-error:empty\s*\{\s*display\s*:\s*none\s*;?\s*\}/iu.test(listStarterSource)) record('list-starter-empty-error-slot-reserves-space');
if (!/<form\b[^>]*data-starter-form[^>]*\bnovalidate\b/iu.test(listStarterSource)) record('list-starter-native-validation-bypasses-inline-errors');
const scopeResidue = [
  String.fromCodePoint(0x79FB, 0x52A8, 0x7AEF),
  String.fromCodePoint(77, 111, 98, 105, 108, 101, 32, 67),
  String.fromCodePoint(0x539F, 0x578B, 0x6807, 0x6CE8),
  String.fromCodePoint(0x4E13, 0x9879, 0x80FD, 0x529B, 0x5C1A, 0x672A, 0x5E76, 0x5165),
];
if (scopeResidue.some(term => skillSource.includes(term))) record('entrypoint-scope-residue');

try {
  const output = childProcess.execFileSync(process.execPath, [path.join(root, 'scripts', 'query-runtime-catalog.mjs'), '--platform', 'web', '--query', '订单列表 表单 关键词 下拉选择 日期选择 抽屉 弹窗', '--limit', '15'], { encoding: 'utf8' });
  const plan = JSON.parse(output);
  const expected = ['web.input', 'web.select', 'web.date-picker', 'web.form', 'web.formitem', 'web.table', 'web.pagination', 'web.toolbar-search', 'web.drawer', 'web.modal'];
  const missing = expected.filter(id => !plan.required_component_ids?.includes(id));
  if (missing.length) record('routing-plan-missing-required-components', missing.join(','));
  if (plan.fixed_sources?.application_shell !== 'assets/web-d-starter.html') record('routing-plan-invalid-shell-source');
} catch (error) {
  record('routing-plan-self-test-failed', error.message);
}

const paradigmRoot = path.join(references, 'component-paradigms');
const paradigmDirectories = fs.readdirSync(paradigmRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
if (JSON.stringify(paradigmDirectories) !== JSON.stringify(['ant-design-web'])) record('unexpected-component-platform-directory', paradigmDirectories.join(','));
const allowedAssetDirectories = new Set(['ant-design-web', 'generic-images', 'official-references']);
const assetDirectories = fs.readdirSync(path.join(root, 'assets'), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
for (const directory of assetDirectories) {
  if (allowedAssetDirectories.has(directory)) continue;
  if (directory === 'style-previews' && fs.readdirSync(path.join(root, 'assets', directory)).length === 0) continue;
  record('unexpected-asset-directory', directory);
}

const design = readJson(path.join(references, 'design-system-contract.json'));
if (Object.keys(design.platforms || {}).join(',') !== 'web') record('design-platform-not-web-only', Object.keys(design.platforms || {}).join(','));
const componentSystems = Object.keys(design.allowed_component_systems || {}).filter(key => key !== 'rule');
if (componentSystems.join(',') !== 'web') record('component-system-not-web-only', componentSystems.join(','));
const derivation = readJson(path.join(references, 'design-system-component-derivation.json'));
if (Object.keys(derivation.platforms || {}).join(',') !== 'web') record('derivation-platform-not-web-only', Object.keys(derivation.platforms || {}).join(','));
if (Object.keys(derivation.family_archetype_map || {}).some(key => !['web', 'component_overrides'].includes(key))) record('unexpected-family-map');

const expectedFullPageViewports = ['1920x1080', '1440x900', '1366x768', '1280x720'];
const sameViewports = value => JSON.stringify(value || []) === JSON.stringify(expectedFullPageViewports);
const appShell = readJson(path.join(webDir, 'app-shell.json'));
const pageLayout = readJson(path.join(webDir, 'page-layout.json'));
const authoring = readJson(path.join(references, 'paradigm-authoring-contract.json'));
const runtimeVerification = readJson(path.join(references, 'web-runtime-verification.json'));
if (!sameViewports(appShell.responsive?.viewports)) record('app-shell-viewports-not-current');
if (!sameViewports(pageLayout.responsive_contract?.formal_viewports)) record('page-layout-viewports-not-current');
if (!sameViewports(authoring.validation_profiles?.['platform-shell']?.web_viewports)) record('authoring-shell-viewports-not-current');
if (!sameViewports(authoring.validation_profiles?.['full-page']?.web_viewports)) record('authoring-full-page-viewports-not-current');
if (!sameViewports(runtimeVerification.unified_browser_review?.application_shell_viewports)) record('runtime-verification-viewports-not-current');
if (runtimeVerification.component_review?.status !== 'passed' || runtimeVerification.unified_browser_review?.status !== 'passed') record('runtime-verification-not-passed');

const official = readJson(path.join(webDir, 'official-inventory.json'));
const composite = readJson(path.join(webDir, 'composite-inventory.json'));
if (official.components.length !== 72 || official.verification.verified_count !== 72) record('official-inventory-mismatch');
if (composite.components.length !== 28 || composite.verification.verified_count !== 28) record('composite-inventory-mismatch');
const historyFields = ['demoted_at', 'demoted_components', 'demotion_rule', 'last_restored_batch', 'reviewed_disabled_components', 'reviewed_disabled_count', 'strict_reviewed_count', 'reopened_at', 'reopened_components', 'reopen_reason'];
if (historyFields.some(field => Object.hasOwn(official.verification, field) || Object.hasOwn(composite.verification, field))) record('inventory-review-history-present');

const webHtml = sorted(fs.readdirSync(webDir).filter(name => name.endsWith('.html')).map(name => path.basename(name, '.html')));
const webJson = sorted(fs.readdirSync(webDir).filter(name => name.endsWith('.json') && !['official-inventory.json', 'composite-inventory.json', 'system-spec.json'].includes(name)).map(name => path.basename(name, '.json')));
if (JSON.stringify(webHtml) !== JSON.stringify(webJson) || webHtml.length !== 100) record('web-pair-mismatch', `${webHtml.length}/${webJson.length}`);

const catalogSource = fs.readFileSync(path.join(references, 'component-catalog-data.js'), 'utf8');
const match = catalogSource.match(/^\s*window\.ANT_COMPONENT_CATALOG\s*=\s*([\s\S]*?)\s*;?\s*$/u);
if (!match) record('invalid-catalog-js');
else {
  const catalog = JSON.parse(match[1]);
  if (catalog.items.length !== 100) record('catalog-count-mismatch', String(catalog.items.length));
  if (catalog.items.some(item => item.platform !== 'web')) record('catalog-non-web-item');
  const computed = {
    verified_runtime_entries: catalog.items.filter(item => item.runtime_default && item.verified).length,
    pending_runtime_entries: catalog.items.filter(item => item.runtime_default && !item.verified).length,
    nondefault_entries: catalog.items.filter(item => !item.runtime_default).length,
  };
  if (catalog.statistics.verified_runtime_entries !== computed.verified_runtime_entries || catalog.statistics.pending_runtime_entries !== computed.pending_runtime_entries || catalog.statistics.nondefault_entries !== computed.nondefault_entries) record('catalog-statistics-mismatch', JSON.stringify({ declared: catalog.statistics, computed }));
}

const textExtensions = new Set(['.md', '.json', '.html', '.js', '.mjs', '.yaml', '.yml', '.svg']);
const mediaExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.mp4', '.webm']);
const reviewOnlyFields = new Set(['reference_capability_review', 'independent_design_boundary', 'same_role_capability_check']);
function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const allFiles = walk(root);
for (const file of allFiles) {
  const relativeFile = path.relative(root, file).replaceAll('\\', '/');
  const isPackageAuditor = relativeFile === 'scripts/audit-web-skill-package.mjs';
  if (!isPackageAuditor && organizationLineagePattern.test(relativeFile)) record('organization-lineage-path', relativeFile);
  if (!isPackageAuditor && organizationProvenancePattern.test(relativeFile)) record('organization-provenance-path', relativeFile);
  const extension = path.extname(file).toLowerCase();
  if (mediaExtensions.has(extension)) {
    const bytes = fs.readFileSync(file);
    const metadataText = `${bytes.toString('utf8')}\n${bytes.toString('utf16le')}\n${bytes.toString('latin1')}`;
    if (organizationMediaLineagePattern.test(metadataText)) record('organization-lineage-media-metadata', relativeFile);
    if (organizationProvenancePattern.test(metadataText)) record('organization-provenance-media-metadata', relativeFile);
  }
  if (!textExtensions.has(extension)) continue;
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes('\uFFFD')) record('invalid-utf8', relativeFile);
  if (!isPackageAuditor && /(?:^|["'])[A-Za-z]:[\\/]|file:\/\/\/|\/Users\//mu.test(source)) record('absolute-path', relativeFile);
  if (!isPackageAuditor && organizationLineagePattern.test(source)) record('organization-lineage', relativeFile);
  if (!isPackageAuditor && organizationProvenancePattern.test(source)) record('organization-provenance', relativeFile);
  if (file.endsWith('.html') && /<script\b[^>]+src=|<link\b[^>]+stylesheet|url\(["']?https?:/iu.test(source)) record('external-runtime', relativeFile);
  if (file.endsWith('.md')) {
    for (const match of source.matchAll(/\[[^\]]*\]\(([^)]+)\)/gu)) {
      const reference = match[1].trim().split('#')[0];
      if (!reference || /^(?:https?:|#)/iu.test(reference)) continue;
      if (!fs.existsSync(path.resolve(path.dirname(file), reference))) record('missing-markdown-link', `${relativeFile}:${match[1]}`);
    }
    for (const match of source.matchAll(/`((?:references|scripts|assets)\/[A-Za-z0-9._\-/]+)`/gu)) {
      if (!fs.existsSync(path.resolve(root, match[1]))) record('missing-inline-path', `${relativeFile}:${match[1]}`);
    }
  }
  if (!file.endsWith('.json')) continue;
  let json;
  try { json = JSON.parse(source); } catch { record('invalid-json', relativeFile); continue; }
  if (file.startsWith(`${webDir}${path.sep}`)) {
    const residue = Object.keys(json).filter(field => /ui.?ux/iu.test(field) || reviewOnlyFields.has(field));
    if (residue.length) record('component-review-metadata-present', `${relativeFile}:${residue.join(',')}`);
  }
  const visit = value => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (value && typeof value === 'object') return Object.values(value).forEach(visit);
    if (typeof value !== 'string' || value.includes('<component>') || !/^\.\.?[\\/].+\.(?:json|md|html|png|jpe?g|svg|webp|mp4|webm)$/iu.test(value.split('#')[0])) return;
    const target = path.resolve(path.dirname(file), value.split('#')[0]);
    if (!fs.existsSync(target)) record('missing-relative-reference', `${relativeFile}:${value}`);
  };
  visit(json);
}

const manifestPath = path.join(references, 'runtime-manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = readJson(manifestPath);
  for (const item of manifest.files || []) {
    const file = path.join(root, ...item.path.split('/'));
    if (!fs.existsSync(file)) { record('manifest-missing-file', item.path); continue; }
    const current = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if (current !== item.sha256) record('manifest-hash-mismatch', item.path);
  }
}

const report = {
  schema_version: '1.0.0',
  status: issues.length ? 'failed' : 'passed',
  root,
  files: allFiles.length,
  bytes: allFiles.reduce((sum, file) => sum + fs.statSync(file).size, 0),
  web_component_pairs: webHtml.length,
  web_data_entries: 0,
  issues,
  package_sha256: crypto.createHash('sha256').update(allFiles.sort().map(file => `${path.relative(root, file)}:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`).join('\n')).digest('hex'),
};
console.log(JSON.stringify(report, null, 2));
if (issues.length) process.exit(1);
