import childProcess from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(scriptDir, '..')
const webDir = path.join(root, 'references', 'component-paradigms', 'ant-design-web')
const defaultBaseline = path.join(root, 'references', 'web-frozen-baseline.json')
const expectedComponentDirectorySha = '979e3eaffefff89dd87da25088ad37154e201c9303be405bb369762dab53e4e2'

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const valueOf = (args, flag) => {
  const index = args.indexOf(flag)
  return index >= 0 ? args[index + 1] : null
}

export function runWebBranchAudit(args = []) {
  const issues = []
  const record = (code, detail = '') => issues.push({ code, detail })
  const required = [
    'assets/web-d-starter.html',
    'assets/web-d-list-starter.html',
    'references/design-system-index.md',
    'references/web-composition-contract.md',
    'references/component-family-contracts.md',
    'references/component-adoption-contract.md',
    'references/component-paradigms/ant-design-web/app-shell.json',
    'references/component-paradigms/ant-design-web/app-shell.html',
    'references/component-paradigms/ant-design-web/page-layout.json',
    'references/component-paradigms/ant-design-web/page-layout.html',
    'references/web-runtime-verification.json',
    'references/component-catalog-data.js',
    'scripts/query-runtime-catalog.mjs',
  ]
  for (const relative of required) if (!fs.existsSync(path.join(root, ...relative.split('/')))) record('missing-web-file', relative)

  const webHtml = fs.readdirSync(webDir).filter(name => name.endsWith('.html')).map(name => path.basename(name, '.html')).sort()
  const webJson = fs.readdirSync(webDir).filter(name => name.endsWith('.json') && !['official-inventory.json', 'composite-inventory.json', 'system-spec.json'].includes(name)).map(name => path.basename(name, '.json')).sort()
  if (webHtml.length !== 100 || JSON.stringify(webHtml) !== JSON.stringify(webJson)) record('web-pair-mismatch', `${webHtml.length}/${webJson.length}`)

  const official = readJson(path.join(webDir, 'official-inventory.json'))
  const composite = readJson(path.join(webDir, 'composite-inventory.json'))
  if (official.components.length !== 72 || official.verification?.verified_count !== 72) record('web-official-inventory-mismatch')
  if (composite.components.length !== 28 || composite.verification?.verified_count !== 28) record('web-composite-inventory-mismatch')

  const design = readJson(path.join(root, 'references', 'design-system-contract.json'))
  if (!design.platforms?.web || design.platforms.web.style_id !== 'web-d') record('web-design-platform-missing')
  if (design.platforms?.web?.shell?.sider_expanded_px !== 196 || design.platforms?.web?.shell?.sider_collapsed_px !== 56) record('web-sider-geometry-changed')
  if (design.platforms?.web?.shell?.topbar_px !== 48 || design.platforms?.web?.shell?.system_tabs_px !== 40) record('web-shell-geometry-changed')
  if (design.shared?.typography?.web_d?.body_base_px !== 14 || design.shared?.typography?.web_d?.minimum_visible_text_px !== 12) record('web-typography-changed')

  const verification = readJson(path.join(root, 'references', 'web-runtime-verification.json'))
  if (verification.component_review?.status !== 'passed' || verification.unified_browser_review?.status !== 'passed') record('web-runtime-verification-not-passed')

  try {
    const query = childProcess.execFileSync(process.execPath, [path.join(root, 'scripts', 'query-runtime-catalog.mjs'), '--platform', 'web', '--query', '订单列表 表单 下拉选择 日期选择 抽屉 弹窗', '--limit', '15'], { encoding: 'utf8' })
    const plan = JSON.parse(query)
    const expected = ['web.select', 'web.date-picker', 'web.form', 'web.formitem', 'web.table', 'web.pagination', 'web.toolbar-search', 'web.drawer', 'web.modal']
    const missing = expected.filter(id => !plan.required_component_ids?.includes(id))
    if (missing.length) record('web-routing-plan-missing', missing.join(','))
  } catch (error) {
    record('web-routing-self-test-failed', error.message)
  }

  const requestedBaseline = valueOf(args, '--baseline')
  const baselinePath = requestedBaseline
    ? path.isAbsolute(requestedBaseline) ? requestedBaseline : path.resolve(root, requestedBaseline)
    : defaultBaseline
  let immutableChecked = 0
  let semanticChecked = false
  if (!fs.existsSync(baselinePath)) record('web-frozen-baseline-missing', path.relative(root, baselinePath).replaceAll('\\', '/'))
  else {
    const baseline = readJson(baselinePath)
    const files = baseline.files || []
    const controlled = new Set(['SKILL.md', 'agents/openai.yaml', 'references/design-system-contract.json'])
    if (baseline.path_base !== 'skill_root' || baseline.algorithm !== 'SHA-256') record('web-frozen-baseline-header-invalid')
    if (baseline.file_count !== 270 || files.length !== 270) record('web-frozen-baseline-count-invalid', `${baseline.file_count}/${files.length}`)
    if (new Set(files.map(item => item.path)).size !== files.length) record('web-frozen-baseline-path-duplicate')
    for (const item of files) {
      if (!item.path || path.isAbsolute(item.path) || /^[A-Za-z]:[\\/]/u.test(item.path)) {
        record('web-frozen-baseline-absolute-path', item.path || 'missing')
        continue
      }
      if (item.path.startsWith('.playwright-cli/') || controlled.has(item.path)) {
        record('web-frozen-baseline-forbidden-path', item.path)
        continue
      }
      const file = path.join(root, ...item.path.split('/'))
      immutableChecked += 1
      if (!fs.existsSync(file)) record('web-baseline-file-missing', item.path)
      else if (fs.statSync(file).size !== item.bytes) record('web-baseline-byte-mismatch', item.path)
      else if (hash(file) !== item.sha256) record('web-baseline-hash-mismatch', item.path)
    }
    const semantic = baseline.semantic_snapshot || {}
    if (semantic.allowed_component_system_web !== design.allowed_component_systems?.web) record('web-component-system-semantic-diff')
    if (JSON.stringify(design.platforms.web) !== JSON.stringify(semantic.platform_web)) record('web-platform-semantic-diff')
    if (JSON.stringify(design.shared.typography.web_d) !== JSON.stringify(semantic.typography_web)) record('web-typography-semantic-diff')
    semanticChecked = true
    if (baseline.web_component_pairs !== 100) record('web-frozen-pair-count-invalid')
    if (baseline.web_component_directory_sha256 !== expectedComponentDirectorySha) record('web-frozen-component-directory-sha-invalid', baseline.web_component_directory_sha256)
  }
  if (immutableChecked !== 270) record('web-frozen-files-checked-not-270', String(immutableChecked))

  const branchFiles = fs.readdirSync(webDir).filter(name => fs.statSync(path.join(webDir, name)).isFile()).sort()
  const branchSha = crypto.createHash('sha256').update(branchFiles.map(name => `${name}:${hash(path.join(webDir, name))}`).join('\n')).digest('hex')
  if (branchSha !== expectedComponentDirectorySha) record('web-component-directory-sha-mismatch', branchSha)
  return {
    schema_version: '1.0.0',
    status: issues.length ? 'failed' : 'passed',
    scope: 'web-branch',
    web_component_pairs: webHtml.length,
    frozen_baseline: 'references/web-frozen-baseline.json',
    immutable_baseline_files_checked: immutableChecked,
    semantic_snapshot_checked: semanticChecked,
    web_component_directory_sha256: branchSha,
    issues,
  }
}

if (path.resolve(process.argv[1] || '') === path.resolve(fileURLToPath(import.meta.url))) {
  const report = runWebBranchAudit(process.argv.slice(2))
  console.log(JSON.stringify(report, null, 2))
  if (report.status !== 'passed') process.exit(1)
}
