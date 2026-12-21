#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const target = process.argv[2] ? path.resolve(process.argv[2]) : null
const contractPath = path.join(root, 'references', 'data-visualization-contract.md')
const designPath = path.join(root, 'references', 'design-system-contract.json')
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })

const contract = fs.readFileSync(contractPath, 'utf8')
const design = JSON.parse(fs.readFileSync(designPath, 'utf8'))
for (const term of ['Ant Design Charts/AntV', 'Loading', 'Empty', 'Error', 'Partial', 'Stale', 'Permission']) {
  if (!contract.includes(term)) record('contract-capability-missing', term)
}
if ((design.shared?.data_palette?.categorical || []).length < 8) record('insufficient-categorical-palette')
if (design.shared?.data_palette?.rules?.color_only_forbidden !== true) record('color-only-rule-missing')
if (design.shared?.data_palette?.rules?.exact_value_on_hover_focus_or_tap !== true) record('exact-value-rule-missing')

if (target) {
  if (!fs.existsSync(target)) record('missing-target', target)
  else {
    const html = fs.readFileSync(target, 'utf8')
    if (!/<!doctype html>/iu.test(html) || !/<style\b/iu.test(html) || !/<script\b/iu.test(html)) record('not-self-contained-html')
    if (/<script\b[^>]+src=|<link\b[^>]+stylesheet|url\(\s*["']?https?:/iu.test(html)) record('external-runtime')
    if (!/role=["']img["']|data-chart-summary/iu.test(html)) record('missing-chart-accessible-name')
    if (!/data-exact-value|data-value-table/iu.test(html)) record('missing-exact-value-source')
    for (const state of ['loading', 'empty', 'error', 'partial', 'stale', 'permission']) {
      if (!new RegExp(`data-data-state=["']${state}["']`, 'iu').test(html)) record('missing-data-state', state)
    }
  }
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', target, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
