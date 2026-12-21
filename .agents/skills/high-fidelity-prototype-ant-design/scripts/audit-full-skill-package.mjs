#!/usr/bin/env node
import childProcess from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const stage = args.includes('--stage') ? args[args.indexOf('--stage') + 1] : 'complete'
const mediaReview = args.includes('--media-review') ? args[args.indexOf('--media-review') + 1] : null
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))
let webBranchReport = null

const required = [
  'SKILL.md',
  'scripts/audit-prototype-directory.py',
  'agents/openai.yaml',
  'references/design-system-contract.json',
  'references/web-frozen-baseline.json',
  'references/cross-platform-routing-contract.md',
  'references/full-normative-architecture.md',
  'references/mobile-c-platform-contract.json',
  'references/mobile-c-platform-contract.html',
  'references/mobile-page-composition-contract.md',
  'references/mobile-page-composition-contract.json',
  'references/mobile-component-family-contracts.md',
  'references/mobile-component-adoption-contract.md',
  'references/mobile-component-specimen-contract.md',
  'references/mobile-component-specimen-contract.json',
  'references/mobile-component-inventory.json',
  'references/mobile-component-catalog-data.js',
  'references/mobile-component-catalog-index.md',
  'references/mobile-component-catalog.html',
  'references/mobile-runtime-verification.json',
  'references/full-runtime-manifest.json',
  'references/data-visualization-contract.md',
  'scripts/query-full-runtime-catalog.mjs',
  'scripts/audit-web-skill-package.mjs',
  'scripts/audit-web-branch-core.mjs',
  'scripts/audit-mobile-platform.mjs',
  'scripts/audit-mobile-composition.mjs',
  'scripts/audit-mobile-runtime-selectors.mjs',
  'scripts/audit-mobile-ui-quality.mjs',
  'scripts/audit-mobile-generated-stability.mjs',
  'scripts/audit-mobile-component.mjs',
  'scripts/audit-mobile-colors.mjs',
  'scripts/audit-data-visualization.mjs',
  'scripts/audit-cross-platform-routing.mjs',
  'scripts/audit-requirement-scope.mjs',
  'scripts/audit-positive-artifact.mjs',
  'scripts/build-mobile-runtime-index.mjs',
  'scripts/build-full-runtime-manifest.mjs',
  'assets/mobile-c-starter.html',
  'scripts/init-mobile-prototype.mjs',
]
for (const relative of required) if (!fs.existsSync(path.join(root, ...relative.split('/')))) record('missing-required-file', relative)

if (!issues.length) {
  const skill = fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8')
  if (!/^name:\s*high-fidelity-prototype-ant-design\s*$/mu.test(skill)) record('invalid-skill-name')
  if (!/Ant Design Mobile 5\.42\.3/u.test(skill) || !/Ant Design Web 6\.6\.1/u.test(skill)) record('fixed-versions-missing')

  const design = readJson(path.join(root, 'references', 'design-system-contract.json'))
  if (design.platforms?.web?.style_id !== 'web-d' || design.platforms?.mobile?.style_id !== 'mobile-c') record('platform-design-missing')
  if (design.allowed_component_systems?.web !== 'Ant Design Web 6.6.1') record('web-version-mismatch')
  if (design.allowed_component_systems?.mobile !== 'Ant Design Mobile 5.42.3') record('mobile-version-mismatch')

  const inventory = readJson(path.join(root, 'references', 'mobile-component-inventory.json'))
  if (inventory.official?.length !== 83 || inventory.counts?.official !== 83) record('mobile-official-count-mismatch')
  if (inventory.compositions?.length !== 16 || inventory.counts?.formal_compositions !== 16) record('mobile-composition-count-mismatch')
  if (inventory.aliases?.length !== 7 || inventory.counts?.aliases !== 7 || inventory.counts?.route_entries !== 106 || inventory.counts?.canonical_implementations !== 99) record('mobile-entry-count-mismatch')
  const officialIds = new Set((inventory.official || []).map(item => item.id))
  const compositionIds = new Set((inventory.compositions || []).map(item => item.id))
  if (officialIds.size !== 83 || compositionIds.size !== 16) record('mobile-canonical-id-duplicate')
  for (const item of inventory.official || []) {
    if (!item.id || !item.official_document_name || !item.export_name || item.official_component !== true || !item.family || item.requires_json_html !== true || item.duplicate_of !== null) record('mobile-official-record-incomplete', item.id || 'unknown')
  }
  for (const item of inventory.compositions || []) {
    if (!item.id || !item.name || item.official_component !== false || !item.family || item.requires_json_html !== true || !Array.isArray(item.components) || !item.independent_responsibility) record('mobile-composition-record-incomplete', item.id || 'unknown')
  }
  for (const removedId of ['color', 'typography', 'typography-foundation', 'navbar', 'progress', 'radio-checkbox', 'stepper-steps', 'swipe', 'textellipsis']) {
    if (compositionIds.has(removedId)) record('mobile-noncanonical-composition-present', removedId)
  }
  for (const alias of inventory.aliases || []) {
    if (alias.implementation !== 'canonical-only') record('alias-has-implementation', alias.id)
    if (!officialIds.has(alias.canonical) && !compositionIds.has(alias.canonical)) record('alias-canonical-missing', alias.id)
  }

  const mobileCatalogSource = fs.readFileSync(path.join(root, 'references', 'mobile-component-catalog-data.js'), 'utf8')
  const mobileCatalogMatch = mobileCatalogSource.match(/window\.ANT_MOBILE_COMPONENT_CATALOG\s*=\s*([\s\S]+);\s*$/u)
  if (!mobileCatalogMatch) record('mobile-catalog-data-invalid')
  else {
    const mobileCatalog = JSON.parse(mobileCatalogMatch[1])
    if (mobileCatalog.platform !== 'mobile' || mobileCatalog.items?.length !== 99 || mobileCatalog.aliases?.length !== 7) record('mobile-catalog-count-mismatch')
    const catalogIds = new Set((mobileCatalog.items || []).map(item => item.canonical_id))
    if (catalogIds.size !== 99) record('mobile-catalog-id-duplicate')
    for (const name of [...officialIds, ...compositionIds]) if (!catalogIds.has(name)) record('mobile-catalog-entry-missing', name)
    for (const item of mobileCatalog.items || []) {
      for (const field of ['json', 'html']) {
        const relative = item[field]
        if (!relative || path.isAbsolute(relative) || /^[A-Za-z]:[\\/]/u.test(relative)) record('mobile-catalog-path-invalid', `${item.id}:${field}`)
        else if (!fs.existsSync(path.resolve(path.join(root, 'references'), relative))) record('mobile-catalog-file-missing', `${item.id}:${relative}`)
      }
      if (item.verified !== true) record('mobile-catalog-entry-not-verified', item.id)
    }
  }
  const mobileCatalogIndex = fs.readFileSync(path.join(root, 'references', 'mobile-component-catalog-index.md'), 'utf8')
  const mobileCatalogHtml = fs.readFileSync(path.join(root, 'references', 'mobile-component-catalog.html'), 'utf8')
  if (!mobileCatalogIndex.includes('99 个 canonical') || !mobileCatalogIndex.includes('7 个 Alias')) record('mobile-catalog-index-summary-mismatch')
  if (!mobileCatalogHtml.includes('ANT_MOBILE_COMPONENT_CATALOG') && !mobileCatalogHtml.includes('const catalog=')) record('mobile-catalog-html-data-missing')

  const mobileVerification = readJson(path.join(root, 'references', 'mobile-runtime-verification.json'))
  if (mobileVerification.platform !== 'mobile' || mobileVerification.component_review?.status !== 'passed' || mobileVerification.component_review?.component_gate_passed !== 99) record('mobile-runtime-component-verification-invalid')
  if (mobileVerification.browser_review?.status !== 'passed' || mobileVerification.browser_review?.component_pages_checked !== 297 || mobileVerification.browser_review?.component_pages_failed !== 0) record('mobile-runtime-browser-verification-invalid')
  if (mobileVerification.page_composition_review?.status !== 'passed' || mobileVerification.page_composition_review?.negative_rules_verified < 6 || mobileVerification.page_composition_review?.complex_requirement_flows < 10 || mobileVerification.page_composition_review?.complex_requirement_viewports !== 4 || mobileVerification.page_composition_review?.baseline_alignment !== 'passed') record('mobile-page-composition-verification-invalid')
  if (mobileVerification.generated_page_contract?.status !== 'passed' || mobileVerification.generated_page_contract?.fixed_component_ids?.length !== 4 || mobileVerification.generated_page_contract?.required_scope_fields?.length !== 4 || mobileVerification.generated_page_contract?.ordinary_control_radius_px !== 4 || mobileVerification.generated_page_contract?.character_icon_substitutes_allowed !== false || mobileVerification.generated_page_contract?.required_flow_browser_closure !== true) record('mobile-generated-page-contract-invalid')
  if (mobileVerification.routing_review?.status !== 'passed' || mobileVerification.routing_review?.canonical_covered !== 99 || mobileVerification.routing_review?.route_entries !== 106) record('mobile-runtime-routing-verification-invalid')
  if (mobileVerification.catalog_review?.status !== 'passed' || mobileVerification.catalog_review?.canonical_entries !== 99 || mobileVerification.catalog_review?.alias_entries !== 7) record('mobile-runtime-catalog-verification-invalid')
  if (mobileVerification.forward_stability?.status !== 'passed' || mobileVerification.forward_stability?.realistic_requirement_outputs !== 3 || mobileVerification.forward_stability?.formal_viewport_pages !== 12 || mobileVerification.forward_stability?.core_flows !== 3 || mobileVerification.forward_stability?.visual_reviewed !== true) record('mobile-runtime-forward-stability-invalid')

  const verifiedEntries = inventory.verification?.verified_entries || []
  if (inventory.verification?.verified_canonical_count !== verifiedEntries.length) record('mobile-verification-count-mismatch')
  if (new Set(verifiedEntries).size !== verifiedEntries.length) record('mobile-verification-duplicate')
  for (const name of verifiedEntries) {
    if (!officialIds.has(name) && !compositionIds.has(name)) record('mobile-verified-id-outside-canonical', name)
    for (const extension of ['json', 'html']) {
      if (!fs.existsSync(path.join(root, 'references', 'component-paradigms', 'ant-design-mobile', `${name}.${extension}`))) record('mobile-verified-file-missing', `${name}.${extension}`)
    }
    for (const script of ['audit-mobile-component.mjs', 'audit-mobile-colors.mjs']) {
      try {
        childProcess.execFileSync(process.execPath, [path.join(root, 'scripts', script), '--component', name], { encoding: 'utf8' })
      } catch (error) {
        record('mobile-verified-gate-failed', `${name}:${script}:${error.stdout || error.message}`)
      }
    }
  }

  const fullManifestPath = path.join(root, 'references', 'full-runtime-manifest.json')
  const fullManifest = readJson(fullManifestPath)
  if (fullManifest.platform !== 'full' || fullManifest.self_excluded !== 'references/full-runtime-manifest.json') record('full-manifest-identity-mismatch')
  if (fullManifest.capabilities?.mobile_verified_canonical !== verifiedEntries.length) record('full-manifest-verification-mismatch')
  if (fullManifest.capabilities?.web_frozen_files !== 270) record('full-manifest-web-freeze-mismatch')
  const manifestFiles = fullManifest.files || []
  if (fullManifest.total_files !== manifestFiles.length) record('full-manifest-count-mismatch')
  if (new Set(manifestFiles.map(item => item.path)).size !== manifestFiles.length) record('full-manifest-path-duplicate')
  const actualManifestFiles = walk(root)
    .filter(file => path.resolve(file) !== path.resolve(fullManifestPath))
    .map(file => path.relative(root, file).replaceAll('\\', '/'))
    .sort((left, right) => left.localeCompare(right, 'en'))
  const declaredManifestFiles = manifestFiles.map(item => item.path).sort((left, right) => left.localeCompare(right, 'en'))
  if (JSON.stringify(actualManifestFiles) !== JSON.stringify(declaredManifestFiles)) record('full-manifest-file-set-mismatch')
  for (const item of manifestFiles) {
    const file = path.join(root, ...item.path.split('/'))
    if (!fs.existsSync(file)) continue
    const bytes = fs.statSync(file).size
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
    if (bytes !== item.bytes || sha256 !== item.sha256) record('full-manifest-file-mismatch', item.path)
  }

  try {
    const output = childProcess.execFileSync(process.execPath, [
      path.join(root, 'scripts', 'audit-web-branch-core.mjs'),
      '--baseline',
      'references/web-frozen-baseline.json',
    ], { encoding: 'utf8' })
    webBranchReport = JSON.parse(output)
    if (webBranchReport.status !== 'passed') record('web-branch-gate-failed')
    if (webBranchReport.immutable_baseline_files_checked !== 270) record('web-frozen-files-checked-not-270', String(webBranchReport.immutable_baseline_files_checked))
    if (webBranchReport.web_component_directory_sha256 !== '979e3eaffefff89dd87da25088ad37154e201c9303be405bb369762dab53e4e2') record('web-component-directory-sha-mismatch', webBranchReport.web_component_directory_sha256)
  } catch (error) {
    record('web-branch-gate-failed', String(error.stdout || error.message))
  }

  const childChecks = [
    ['mobile-platform', 'audit-mobile-platform.mjs', []],
    ['mobile-ui-quality', 'audit-mobile-ui-quality.mjs', []],
    ['mobile-composition-starter', 'audit-mobile-composition.mjs', [path.join(root, 'assets', 'mobile-c-starter.html'), '--allow-starter']],
    ['mobile-runtime-selectors', 'audit-mobile-runtime-selectors.mjs', [path.join(root, 'references', 'mobile-c-platform-contract.html')]],
    ['mobile-colors', 'audit-mobile-colors.mjs', [path.join(root, 'references', 'mobile-c-platform-contract.html')]],
    ['cross-platform-routing', 'audit-cross-platform-routing.mjs', []],
    ['data-contract', 'audit-data-visualization.mjs', []],
    ['neutrality', 'audit-skill-neutrality.mjs', ['--strict']],
    ['requirement-scope', 'audit-requirement-scope.mjs', [root]],
    ['positive-artifact', 'audit-positive-artifact.mjs', [root, '--require-media-review', ...(mediaReview ? ['--media-review', mediaReview] : [])]],
  ]
  for (const [name, script, childArgs] of childChecks) {
    try {
      childProcess.execFileSync(process.execPath, [path.join(root, 'scripts', script), ...childArgs], { encoding: 'utf8' })
    } catch (error) {
      record('child-gate-failed', `${name}:${error.stdout || error.message}`)
    }
  }

  if (stage === 'complete') {
    const mobileDir = path.join(root, 'references', 'component-paradigms', 'ant-design-mobile')
    const canonical = [...inventory.official, ...inventory.compositions].map(item => item.id)
    if (!fs.existsSync(mobileDir)) record('mobile-component-directory-missing')
    else {
      for (const name of canonical) {
        if (!fs.existsSync(path.join(mobileDir, `${name}.json`)) || !fs.existsSync(path.join(mobileDir, `${name}.html`))) record('mobile-component-pair-missing', name)
      }
      for (const alias of inventory.aliases) {
        if (fs.existsSync(path.join(mobileDir, `${alias.id}.json`)) || fs.existsSync(path.join(mobileDir, `${alias.id}.html`))) record('alias-implementation-present', alias.id)
      }
    }
    if (inventory.verification?.verified_canonical_count !== 99) record('mobile-verification-incomplete')
  }
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.DS_Store') return []
    const file = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(file) : [file]
  })
}

const files = walk(root).sort()
const packageSha = crypto.createHash('sha256').update(files.map(file => `${path.relative(root, file)}:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`).join('\n')).digest('hex')
const report = {
  schema_version: '1.0.0',
  status: issues.length ? 'failed' : 'passed',
  stage,
  files: files.length,
  web_frozen_files_checked: webBranchReport?.immutable_baseline_files_checked || 0,
  web_component_directory_sha256: webBranchReport?.web_component_directory_sha256 || null,
  issues,
  package_sha256: packageSha,
}
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
