#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const skillDir = path.dirname(scriptDir)
const strict = process.argv.includes('--strict')
const jsonOutput = process.argv.includes('--json')
const textExtensions = new Set(['.md', '.json', '.html', '.js', '.mjs', '.yaml', '.yml', '.svg'])
const excludedFiles = new Set(['runtime-manifest.json', 'audit-skill-neutrality.mjs'])
const identityTerms = [
  ['zar', 't'].join(''),
  ['zar', 'tui'].join(''),
  ['e', 'gova'].join(''),
  String.fromCodePoint(0x6570, 0x5B57, 0x653F, 0x901A),
  String.fromCodePoint(0x9E92, 0x8230),
  ['za', 'nn'].join(''),
  ['zm', 'ann'].join(''),
]
const shortCode = ['t', 'og'].join('')
const organizationProvenanceTerms = [
  [0x6211, 0x53F8], [0x672C, 0x516C, 0x53F8], [0x516C, 0x53F8, 0x5185, 0x90E8],
  [0x96C6, 0x56E2, 0x5185, 0x90E8], [0x4F01, 0x4E1A, 0x5185, 0x90E8], [0x5185, 0x90E8, 0x4E13, 0x7528],
  [0x4EC5, 0x4F9B, 0x5185, 0x90E8], [0x9650, 0x5185, 0x90E8, 0x4F7F, 0x7528], [0x9650, 0x5185, 0x90E8, 0x6D41, 0x8F6C],
  [0x5185, 0x90E8, 0x7CFB, 0x7EDF], [0x5185, 0x90E8, 0x89C4, 0x8303], [0x5185, 0x90E8, 0x5E73, 0x53F0],
  [0x5185, 0x90E8, 0x4EA7, 0x54C1], [0x5185, 0x90E8, 0x8D44, 0x6599], [0x5185, 0x90E8, 0x6587, 0x6863],
  [0x5185, 0x90E8, 0x5458, 0x5DE5], [0x5185, 0x90E8, 0x7EC4, 0x4EF6, 0x5E93],
].map(points => String.fromCodePoint(...points))
organizationProvenanceTerms.push(['our', ' company'].join(''), ['internal', '-only'].join(''), ['for internal', ' use only'].join(''))
const characters = Object.fromEntries(Object.entries({
  none: 0x65E0,
  company: [0x516C, 0x53F8],
  information: [0x4FE1, 0x606F],
  content: [0x5185, 0x5BB9],
  related: [0x76F8, 0x5173],
  colorValue: [0x8272, 0x503C],
  material: [0x7D20, 0x6750],
  example: [0x793A, 0x4F8B],
  exclude: 0x4E0D,
  contain: 0x542B,
  old: 0x65E7,
  original: 0x539F,
  path: [0x8DEF, 0x5F84],
  layout: [0x7248, 0x5F0F],
}).map(([key, value]) => [key, String.fromCodePoint(...(Array.isArray(value) ? value : [value]))]))
const migrationMetaTerms = [
  `${characters.none}\\s*${characters.company}\\s*(?:${characters.information}|${characters.content})`,
  `${characters.company}\\s*${characters.related}\\s*${characters.content}`,
  `${characters.company}\\s*(?:${characters.colorValue}|${characters.material})`,
  `${characters.example}[^\\n]{0,24}${characters.exclude}\\s*${characters.contain}\\s*${characters.company}`,
  `${characters.old}\\s*Skill`,
  `${characters.original}\\s*(?:Token|${characters.path}|${characters.layout})`,
  ['company', '\\s*Skill'].join(''),
  ['company', 'edition'].join(''),
  ['migrated', 'from'].join(''),
  ['enterprise', 'lineage', 'cleanup'].join(''),
]
const industryLineageTerms = [
  ['gas', 'enterprise'].join('-'),
  ['expired', 'cylinder'].join('-'),
  ['cylinder', 'anomaly'].join('-'),
  ['gas', 'workbench'].join('-'),
  ['gas', 'station'].join('-'),
  ['gas', 'cylinder'].join('-'),
  ['bottled', 'gas'].join('-'),
  ['cylinder', 'safety'].join('-'),
  ['gas', 'user'].join('-'),
  ['pipeline', 'gas'].join('-'),
]

function collect(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) return collect(target)
    if (excludedFiles.has(entry.name) || !textExtensions.has(path.extname(entry.name).toLowerCase())) return []
    return [target]
  })
}

function stripEmbeddedData(source) {
  return source
    .replace(/data:(?:image|audio|video)\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/giu, '[embedded-data]')
    .replace(/(?:const|let|var)\s+\w+\s*=\s*["'][a-z0-9+/=]{4096,}["'];?/giu, '[embedded-data]')
}

const rules = [
  { id: 'company-identity', pattern: new RegExp(identityTerms.join('|'), 'giu') },
  { id: 'organization-short-code', pattern: new RegExp(`(?:^|[^a-z0-9])${shortCode}(?:[^a-z0-9]|$)`, 'giu') },
  { id: 'organization-provenance-language', pattern: new RegExp(organizationProvenanceTerms.join('|'), 'giu') },
  { id: 'company-lineage-field', pattern: /["'](?:source_coverage|legacy_special_baseline_mapping|migration_status)["']\s*:|legacy-design-paradigm/giu },
  { id: 'migration-meta-language', pattern: new RegExp(migrationMetaTerms.join('|'), 'giu') },
  { id: 'industry-lineage-identifier', pattern: new RegExp(industryLineageTerms.join('|'), 'giu') },
  { id: 'absolute-local-path', pattern: /(?:(?<![a-z0-9+.-])[a-z]:[\\/]|file:\/\/\/|\\\\[a-z0-9_.-]+[\\/])/giu },
]

const componentRuntime = [
  path.join(skillDir, 'references', 'component-paradigms'),
]

const results = []
for (const file of collect(skillDir)) {
  const source = stripEmbeddedData(fs.readFileSync(file, 'utf8'))
  const issues = []
  const isToolSource = file.startsWith(`${path.join(skillDir, 'scripts')}${path.sep}`)
  const relativeFile = path.relative(skillDir, file).replaceAll('\\', '/')
  for (const rule of rules) {
    if (isToolSource && rule.id === 'absolute-local-path') continue
    rule.pattern.lastIndex = 0
    if (rule.pattern.test(source)) issues.push(rule.id)
  }
  for (const rule of rules.filter(item => ['company-identity', 'organization-short-code', 'organization-provenance-language'].includes(item.id))) {
    rule.pattern.lastIndex = 0
    if (rule.pattern.test(relativeFile)) issues.push(`${rule.id}-filename`)
  }
  if (componentRuntime.some(directory => file.startsWith(`${directory}${path.sep}`))) {
    if (/https?:\/\/(?:www\.)?github\.com|raw\.githubusercontent\.com/iu.test(source)) issues.push('github-runtime-noise')
    if (/\b(?:commit|sha)[\s:_-]*[0-9a-f]{7,40}\b/iu.test(source)) issues.push('commit-runtime-noise')
    if (/\bwindow\s*\.\s*__[a-z0-9_]+/iu.test(source)) issues.push('qa-runtime-hook')
  }
  if (issues.length) {
    results.push({
      file: relativeFile,
      issues: [...new Set(issues)],
    })
  }
}

const summary = results.reduce((counts, result) => {
  result.issues.forEach(issue => { counts[issue] = (counts[issue] || 0) + 1 })
  return counts
}, {})
const report = {
  ok: results.length === 0,
  files_scanned: collect(skillDir).length,
  files_with_issues: results.length,
  summary,
  results,
}

if (jsonOutput) console.log(JSON.stringify(report, null, 2))
else {
  console.log(`通用化审计：扫描 ${report.files_scanned} 个运行文本，${report.files_with_issues} 个存在问题`)
  Object.entries(summary).sort((left, right) => right[1] - left[1]).forEach(([issue, count]) => console.log(`- ${issue}: ${count}`))
  results.forEach(result => console.log(`${result.file}: ${result.issues.join(', ')}`))
}

if (strict && !report.ok) process.exit(1)
