#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const contract = JSON.parse(fs.readFileSync(path.join(skillRoot, 'references', 'design-system-contract.json'), 'utf8'));
const derivation = JSON.parse(fs.readFileSync(path.join(skillRoot, 'references', 'design-system-component-derivation.json'), 'utf8'));
const colorPattern = /#[0-9a-fA-F]{3,8}|rgba?\([^\)]+\)/g;
const requiredIdentity = ['schema_version', 'id', 'name', 'platform', 'preview', 'design_mapping', 'presentation_archetype', 'artifact_role', 'validation_profile', 'applicable_states'];

function normalizeColor(value) {
  let result = String(value).toUpperCase().replace(/\s/g, '').replace(/^#FFF$/, '#FFFFFF');
  result = result.replace(/RGBA?\(([^)]+)\)/gu, (match, body) => {
    const functionName = match.startsWith('RGBA') ? 'RGBA' : 'RGB';
    const channels = body.split(',').map(channel => {
      const numeric = Number(channel);
      return Number.isFinite(numeric) ? String(numeric) : channel;
    });
    return `${functionName}(${channels.join(',')})`;
  });
  return result;
}

function collectColors(value) {
  return new Set((String(value).match(colorPattern) || []).map(normalizeColor));
}

function declaredExceptions(json) {
  const values = Array.isArray(json.local_color_exceptions) ? json.local_color_exceptions : [];
  return collectColors(JSON.stringify(values));
}

function inspectPair(htmlText, json, names = { html: 'component.html', json: 'component.json' }) {
  const issues = [];
  const allowed = collectColors(JSON.stringify(contract));
  const exceptions = declaredExceptions(json);
  const used = collectColors(`${htmlText}\n${JSON.stringify(json)}`);
  const outside = [...used].filter(color => !allowed.has(color) && !exceptions.has(color));
  if (outside.length) issues.push({ code: 'NON_V3_COLOR', values: outside });

  const missing = requiredIdentity.filter(field => !Object.hasOwn(json, field));
  if (missing.length) issues.push({ code: 'MISSING_IDENTITY', values: missing });
  if (!Array.isArray(json.applicable_states) || json.applicable_states.length === 0) {
    issues.push({ code: 'EMPTY_APPLICABLE_STATES' });
  }
  if (json.platform !== 'web') issues.push({ code: 'INVALID_PLATFORM', expected: 'web', value: json.platform });
  const expectedPreview = `./${path.basename(names.html)}`;
  if (json.preview !== expectedPreview) issues.push({ code: 'PREVIEW_MISMATCH', expected: expectedPreview, actual: json.preview });
  if (!json.design_mapping || typeof json.design_mapping !== 'object') issues.push({ code: 'INVALID_DESIGN_MAPPING' });
  const mappingText = JSON.stringify(json.design_mapping || {});
  if (!mappingText.includes('design-system-contract.json#/platforms/')) issues.push({ code: 'MISSING_MASTER_POINTER' });
  if (!mappingText.includes('design-system-component-derivation.json#/platforms/')) issues.push({ code: 'MISSING_FAMILY_POINTER' });
  const componentName = String(json.id || '').split('.').at(-1);
  const family = json.design_mapping?.family || json.family;
  const override = derivation.family_archetype_map?.component_overrides?.[`${json.platform}.${componentName}`];
  const expectedArchetype = override || derivation.family_archetype_map?.[json.platform]?.[family];
  if (!expectedArchetype) issues.push({ code: 'UNRESOLVED_PRESENTATION_ARCHETYPE', component: componentName, family });
  else if (json.presentation_archetype !== expectedArchetype) issues.push({ code: 'PRESENTATION_ARCHETYPE_MISMATCH', expected: expectedArchetype, actual: json.presentation_archetype });

  if (!/^<!doctype html>/i.test(htmlText.trim())) issues.push({ code: 'INCOMPLETE_HTML' });
  if ((htmlText.match(/<h1\b/gi) || []).length !== 1) issues.push({ code: 'H1_COUNT' });
  if (!/data-ant-component=["'][^"']+["']/i.test(htmlText)) issues.push({ code: 'MISSING_HTML_COMPONENT_IDENTITY' });
  if (!new RegExp(`data-platform=["']${json.platform}["']`, 'i').test(htmlText)) issues.push({ code: 'MISSING_HTML_PLATFORM_IDENTITY' });
  const expectedStyle = 'web-d';
  if (!new RegExp(`data-style=["']${expectedStyle}["']`, 'i').test(htmlText)) issues.push({ code: 'MISSING_HTML_STYLE_IDENTITY' });

  const combined = `${htmlText}\n${JSON.stringify(json)}`;
  const absolutePaths = combined.match(/(?:[A-Za-z]:\\|file:\/\/\/|\/Users\/|\\Users\\)/g) || [];
  if (absolutePaths.length) issues.push({ code: 'ABSOLUTE_PATH', count: absolutePaths.length });
  const noise = combined.match(/\b(?:github|commit|qa[-_ ]?artifact|test[-_ ]?mapping|source[-_ ]?mapping)\b/gi) || [];
  if (noise.length) issues.push({ code: 'DEVELOPMENT_NOISE', values: [...new Set(noise.map(value => value.toLowerCase()))] });

  return {
    html: names.html,
    json: names.json,
    used_color_count: used.size,
    declared_exception_count: exceptions.size,
    issue_count: issues.length,
    issues,
    status: issues.length ? 'failed' : 'passed'
  };
}

function selfTest() {
  const validJson = {
    schema_version: '1.0.0',
    id: 'ant-design-web.sample',
    name: 'Sample',
    platform: 'web',
    family: 'actions',
    preview: './sample.html',
    artifact_role: 'component-specimen',
    validation_profile: 'component-reference',
    presentation_archetype: 'atomic-control-matrix',
    applicable_states: ['default'],
    design_mapping: {
      master: '../../design-system-contract.json#/platforms/web',
      derivation: '../../design-system-component-derivation.json#/platforms/web/family_rules/actions'
    },
    color: '#376FE6'
  };
  const validHtml = '<!doctype html><html><head></head><body><main data-ant-component="Sample" data-platform="web" data-style="web-d"><h1>Sample</h1></main></body></html>';
  const invalidJson = { ...validJson, preview: './wrong.html', applicable_states: [], color: '#123456' };
  delete invalidJson.artifact_role;
  const valid = inspectPair(validHtml, validJson, { html: 'sample.html', json: 'sample.json' });
  const invalid = inspectPair(validHtml, invalidJson, { html: 'sample.html', json: 'sample.json' });
  const result = {
    valid_passed: valid.status === 'passed',
    invalid_failed: invalid.status === 'failed' && invalid.issue_count >= 3,
  };
  console.log(JSON.stringify({ mode: 'self-test', result, valid, invalid }, null, 2));
  if (!Object.values(result).every(Boolean)) process.exit(1);
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  const [htmlArg, jsonArg] = process.argv.slice(2);
  if (!htmlArg || !jsonArg) {
    console.error('用法：node scripts/audit-component-v3-pair.mjs <组件HTML> <组件JSON>');
    process.exit(1);
  }
  const htmlPath = path.resolve(htmlArg);
  const jsonPath = path.resolve(jsonArg);
  const result = inspectPair(
    fs.readFileSync(htmlPath, 'utf8'),
    JSON.parse(fs.readFileSync(jsonPath, 'utf8')),
    { html: path.basename(htmlPath), json: path.basename(jsonPath) }
  );
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'passed') process.exit(1);
}
