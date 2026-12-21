#!/usr/bin/env node
import childProcess from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const fixtureIndex = args.indexOf('--fixtures')
if (fixtureIndex < 0 || !args[fixtureIndex + 1]) {
  console.error('需要 --fixtures <目录>')
  process.exit(2)
}
const fixtures = path.resolve(args[fixtureIndex + 1])
const mobileFixtureIndex = args.indexOf('--mobile-fixtures')
if (mobileFixtureIndex < 0 || !args[mobileFixtureIndex + 1]) {
  console.error('需要 --mobile-fixtures <目录>')
  process.exit(2)
}
const mobileFixtures = path.resolve(args[mobileFixtureIndex + 1])
const script = name => path.join(root, 'scripts', name)
const fixture = (...segments) => path.join(fixtures, ...segments)
const mobileFixture = (...segments) => path.join(mobileFixtures, ...segments)

const cases = [
  { name: 'mobile-platform-positive', script: 'audit-mobile-platform.mjs', args: [], pass: true },
  { name: 'mobile-ui-positive', script: 'audit-mobile-ui-quality.mjs', args: [], pass: true },
  { name: 'mobile-component-positive', script: 'audit-mobile-component.mjs', args: [path.join(root, 'references', 'mobile-c-platform-contract.html'), '--require-components', 'NavBar,Tabs,List,TabBar'], pass: true },
  { name: 'routing-positive-alias-negative', script: 'audit-cross-platform-routing.mjs', args: [], pass: true },
  { name: 'data-contract-positive', script: 'audit-data-visualization.mjs', args: [fixture('positive', 'data-complete.html')], pass: true },
  { name: 'positive-language-context', script: 'audit-positive-artifact.mjs', args: [fixture('positive', 'technical-context.json')], pass: true },
  { name: 'requirement-scope-positive', script: 'audit-requirement-scope.mjs', args: [fixture('positive', 'scope-button.html'), '--scope', fixture('positive', 'scope-button.json')], pass: true },
  { name: 'mobile-stability-positive', script: 'audit-mobile-generated-stability.mjs', args: ['--require-count', '3', fixture('positive', 'mobile-stability-a.html'), fixture('positive', 'mobile-stability-b.html'), fixture('positive', 'mobile-stability-c.html')], pass: true },
  { name: 'mobile-specimen-positive', script: 'audit-mobile-component.mjs', args: [mobileFixture('positive', 'specimen-valid.html'), '--contract', mobileFixture('positive', 'specimen-valid.json')], pass: true },
  { name: 'mobile-static-reference-positive', script: 'audit-mobile-component.mjs', args: [mobileFixture('positive', 'static-reference-valid.html'), '--contract', mobileFixture('positive', 'static-reference-valid.json')], pass: true },
  { name: 'mobile-note-specimen-negative', script: 'audit-mobile-component.mjs', args: [mobileFixture('negative', 'note-specimen-invalid.html'), '--contract', mobileFixture('positive', 'specimen-valid.json')], pass: false, issueCodes: ['specimen-without-real-component', 'coverage-specimen-not-real', 'coverage-dom-outside-specimen'] },
  { name: 'mobile-cross-specimen-coverage-negative', script: 'audit-mobile-component.mjs', args: [mobileFixture('negative', 'cross-specimen-coverage-invalid.html'), '--contract', mobileFixture('negative', 'cross-specimen-coverage-invalid.json')], pass: false, issueCodes: ['coverage-dom-outside-specimen'] },
  { name: 'mobile-interactive-script-negative', script: 'audit-mobile-component.mjs', args: [mobileFixture('negative', 'interactive-no-script.html'), '--contract', mobileFixture('positive', 'specimen-valid.json')], pass: false, issueCodes: ['interactive-html-missing-script'] },
  { name: 'mobile-interactive-focus-negative', script: 'audit-mobile-component.mjs', args: [mobileFixture('negative', 'interactive-focus-missing.html'), '--contract', mobileFixture('positive', 'specimen-valid.json')], pass: false, issueCodes: ['missing-focus-visible'] },
  { name: 'mobile-color-positive', script: 'audit-mobile-colors.mjs', args: [mobileFixture('positive', 'mobile-color-valid.html')], pass: true },
  { name: 'mobile-platform-negative', script: 'audit-mobile-platform.mjs', args: [fixture('negative', 'mobile-platform-invalid.html')], pass: false },
  { name: 'mobile-ui-negative', script: 'audit-mobile-ui-quality.mjs', args: [fixture('negative', 'mobile-platform-invalid.html')], pass: false },
  { name: 'data-contract-negative', script: 'audit-data-visualization.mjs', args: [fixture('negative', 'data-incomplete.html')], pass: false },
  { name: 'process-language-negative', script: 'audit-positive-artifact.mjs', args: [fixture('negative', 'process-language.json')], pass: false },
  { name: 'requirement-scope-negative', script: 'audit-requirement-scope.mjs', args: [fixture('negative', 'scope-extra.html'), '--scope', fixture('negative', 'scope-button-only.json')], pass: false },
  { name: 'mobile-stability-negative', script: 'audit-mobile-generated-stability.mjs', args: ['--require-count', '3', fixture('positive', 'mobile-stability-a.html'), fixture('positive', 'mobile-stability-b.html'), fixture('negative', 'mobile-stability-drift.html')], pass: false },
  {
    name: 'mobile-hardening-negative',
    script: 'audit-mobile-component.mjs',
    args: [mobileFixture('negative', 'hardening-invalid.html'), '--contract', mobileFixture('negative', 'hardening-invalid.json')],
    pass: false,
    issueCodes: ['coverage-json-path-invalid', 'required-variant-uncovered', 'required-state-uncovered', 'focus-double-ring', 'static-focus-not-isolated', 'font-size-below-minimum', 'text-contrast-low', 'aria-reference-missing', 'size-progression-invalid', 'marker-without-anatomy'],
  },
  { name: 'mobile-color-negative', script: 'audit-mobile-colors.mjs', args: [mobileFixture('negative', 'mobile-color-invalid.html')], pass: false },
]

const results = cases.map(test => {
  let exitCode = 0
  let output = ''
  try {
    output = childProcess.execFileSync(process.execPath, [script(test.script), ...test.args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    exitCode = error.status || 1
    output = String(error.stdout || error.stderr || error.message)
  }
  const actualPass = exitCode === 0
  let actualIssueCodes = []
  try { actualIssueCodes = (JSON.parse(output).issues || []).map(issue => issue.code) } catch {}
  const missingIssueCodes = (test.issueCodes || []).filter(code => !actualIssueCodes.includes(code))
  return {
    name: test.name,
    expected: test.pass ? 'pass' : 'fail',
    actual: actualPass ? 'pass' : 'fail',
    expected_issue_codes: test.issueCodes || [],
    actual_issue_codes: actualIssueCodes,
    missing_issue_codes: missingIssueCodes,
    ok: actualPass === test.pass && missingIssueCodes.length === 0,
    output: output.trim().slice(0, 400),
  }
})

const report = { schema_version: '1.0.0', status: results.every(item => item.ok) ? 'passed' : 'failed', cases: results }
console.log(JSON.stringify(report, null, 2))
if (report.status !== 'passed') process.exit(1)
