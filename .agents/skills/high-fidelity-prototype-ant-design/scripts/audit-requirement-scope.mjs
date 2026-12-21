#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const valueOf = flag => {
  const index = args.indexOf(flag)
  return index >= 0 ? args[index + 1] : null
}
const targetArg = args.find((item, index) => !item.startsWith('--') && (index === 0 || !args[index - 1]?.startsWith('--')))
const target = path.resolve(targetArg || root)
const scopePath = valueOf('--scope')
const scope = scopePath ? JSON.parse(fs.readFileSync(path.resolve(scopePath), 'utf8')) : {}
const requiredIds = new Set([
  ...(scope.required_component_ids || []),
  ...(valueOf('--required-components') || '').split(',').map(item => item.trim()).filter(Boolean),
])
const allowedPaths = new Set(scope.allowed_files || scope.allowed_paths || [])
const issues = []

function filesOf(entry) {
  if (!fs.existsSync(entry)) return []
  if (fs.statSync(entry).isFile()) return [entry]
  return fs.readdirSync(entry, { withFileTypes: true }).flatMap(item => filesOf(path.join(entry, item.name)))
}

if (!fs.existsSync(target)) issues.push({ code: 'target-missing', file: target })
else {
  const files = filesOf(target)
  if (allowedPaths.size && fs.statSync(target).isDirectory()) {
    for (const file of files) {
      const relative = path.relative(target, file).replaceAll('\\', '/')
      if (!allowedPaths.has(relative)) issues.push({ code: 'path-outside-allowed-files', file: relative })
    }
    for (const relative of allowedPaths) {
      if (!fs.existsSync(path.join(target, ...relative.split('/')))) issues.push({ code: 'allowed-file-missing', file: relative })
    }
  }

  if (fs.statSync(target).isFile() && path.extname(target).toLowerCase() === '.html') {
    const html = fs.readFileSync(target, 'utf8')
    const adopted = [...html.matchAll(/data-ant-(?:mobile-)?component=["']([^"']+)["']/giu)]
      .flatMap(match => match[1].split(/[\s,]+/u))
      .filter(Boolean)
    const adoptedIds = new Set(adopted.map(name => {
      const platform = /data-ant-mobile-component/iu.test(html) ? 'mobile' : 'web'
      return `${platform}.${name.toLowerCase()}`
    }))
    for (const id of adoptedIds) if (!requiredIds.has(id)) issues.push({ code: 'component-outside-required-ids', component_id: id })
    for (const id of requiredIds) if (!adoptedIds.has(id)) issues.push({ code: 'required-component-not-adopted', component_id: id })
  }

  if (fs.statSync(target).isDirectory()) {
    const inventoryPath = path.join(target, 'references', 'mobile-component-inventory.json')
    const mobileDir = path.join(target, 'references', 'component-paradigms', 'ant-design-mobile')
    if (fs.existsSync(inventoryPath) && fs.existsSync(mobileDir)) {
      const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'))
      for (const alias of inventory.aliases || []) {
        for (const extension of ['.json', '.html', '.md']) {
          if (fs.existsSync(path.join(mobileDir, `${alias.id}${extension}`))) issues.push({ code: 'alias-has-implementation', component_id: alias.id, file: `${alias.id}${extension}` })
        }
      }
    }
  }
}

const report = {
  schema_version: '1.0.0',
  status: issues.length ? 'failed' : 'passed',
  target,
  scope: { required_component_ids: [...requiredIds], allowed_files: [...allowedPaths] },
  issues,
}
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
