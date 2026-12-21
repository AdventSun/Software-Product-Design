#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const targetArg = process.argv[2]
if (!targetArg) {
  console.error('用法：node scripts/audit-mobile-runtime-selectors.mjs <目标HTML>')
  process.exit(2)
}
const target = path.resolve(targetArg)
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })

if (!fs.existsSync(target)) record('missing-target', target)
else {
  const html = fs.readFileSync(target, 'utf8')
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/giu)].map(match => match[1]).join('\n')
  const ids = new Set([...html.matchAll(/(?<![\w-])id=["']([^"']+)["']/giu)].map(match => match[1]))

  for (const match of scripts.matchAll(/(?:document\.)?getElementById\(\s*(["'])([^"']+)\1\s*\)/gu)) {
    if (!ids.has(match[2])) record('runtime-id-reference-missing', match[2])
  }

  for (const match of scripts.matchAll(/(?:document\.)?querySelector(?:All)?\(\s*(["'])([^"']+)\1\s*\)/gu)) {
    const selector = match[2]
    for (const idMatch of selector.matchAll(/#([A-Za-z][\w-]*)/gu)) {
      if (!ids.has(idMatch[1])) record('runtime-selector-id-missing', `${idMatch[1]}:${selector}`)
    }
  }

  const duplicateIssues = new Set()
  for (const issue of issues) {
    const key = `${issue.code}:${issue.detail}`
    if (duplicateIssues.has(key)) issue.duplicate = true
    duplicateIssues.add(key)
  }
  for (let index = issues.length - 1; index >= 0; index -= 1) if (issues[index].duplicate) issues.splice(index, 1)
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', target, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
