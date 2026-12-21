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
const valuedFlags = new Set(['--component', '--contract', '--contracts'])
let targetArg = null
for (let index = 0; index < args.length; index += 1) {
  if (valuedFlags.has(args[index])) {
    index += 1
    continue
  }
  if (!args[index].startsWith('--') && !targetArg) targetArg = args[index]
}

const componentName = valueOf('--component')
const contractArg = valueOf('--contract')
const contractNames = (valueOf('--contracts') || '').split(',').map(item => item.trim().toLowerCase()).filter(Boolean)
const design = JSON.parse(fs.readFileSync(path.join(root, 'references', 'design-system-contract.json'), 'utf8'))
const specimenContract = JSON.parse(fs.readFileSync(path.join(root, 'references', 'mobile-component-specimen-contract.json'), 'utf8'))
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })

function colorsOf(source) {
  if (typeof source !== 'string') return []
  return [
    ...source.matchAll(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-f])/giu),
    ...source.matchAll(/rgba?\([^)]*\)/giu),
  ].map(match => match[0])
}

function normalizeColor(value) {
  const color = value.trim().toLowerCase()
  if (color.startsWith('#')) {
    const hex = color.slice(1)
    if (hex.length === 3 || hex.length === 4) return `#${[...hex].map(char => `${char}${char}`).join('')}`
    return `#${hex}`
  }
  const match = color.match(/^(rgba?)\(([^)]*)\)$/u)
  if (!match) return color.replaceAll(/\s+/gu, '')
  const parts = match[2].split(',').map(part => part.trim())
  if (![3, 4].includes(parts.length)) return color.replaceAll(/\s+/gu, '')
  const normalized = parts.map((part, index) => {
    const number = Number(part)
    if (!Number.isFinite(number)) return part.replaceAll(/\s+/gu, '')
    return index === 3 ? String(number) : String(Math.round(number * 1000) / 1000)
  })
  return `${match[1]}(${normalized.join(',')})`
}

function collectDesignColors(value, output) {
  if (typeof value === 'string') {
    colorsOf(value).forEach(color => output.add(normalizeColor(color)))
    return
  }
  if (Array.isArray(value)) {
    value.forEach(item => collectDesignColors(item, output))
    return
  }
  if (value && typeof value === 'object') Object.values(value).forEach(item => collectDesignColors(item, output))
}

function readContract(file) {
  if (!fs.existsSync(file)) {
    record('missing-color-contract', file)
    return null
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

let target = targetArg ? path.resolve(targetArg) : null
const contracts = []
if (componentName) {
  target = path.join(root, 'references', 'component-paradigms', 'ant-design-mobile', `${componentName}.html`)
  const contract = readContract(path.join(root, 'references', 'component-paradigms', 'ant-design-mobile', `${componentName}.json`))
  if (contract) contracts.push(contract)
}
if (contractArg) {
  const contract = readContract(path.resolve(contractArg))
  if (contract) contracts.push(contract)
}
for (const name of contractNames) {
  const contract = readContract(path.join(root, 'references', 'component-paradigms', 'ant-design-mobile', `${name}.json`))
  if (contract) contracts.push(contract)
}

const allowed = new Set()
collectDesignColors(design, allowed)
const exceptions = []
for (const contract of contracts) {
  for (const item of contract.local_functional_colors || []) {
    for (const field of specimenContract.color_exception_contract.required_fields) {
      if (!item?.[field]) record('color-exception-incomplete', `${contract.canonical_id || contract.id}:${field}`)
    }
    if (item?.value) {
      const normalized = normalizeColor(item.value)
      allowed.add(normalized)
      exceptions.push({ component: contract.canonical_id || contract.id, ...item, normalized })
    }
  }
}

let source = ''
if (!target) record('missing-color-target')
else if (!fs.existsSync(target)) record('missing-color-target', target)
else source = fs.readFileSync(target, 'utf8')

const checked = [...new Set(colorsOf(source).map(normalizeColor))].sort()
for (const color of checked) if (!allowed.has(color)) record('undeclared-mobile-color', color)

const report = {
  schema_version: '1.0.0',
  status: issues.length ? 'failed' : 'passed',
  target,
  component: componentName,
  contracts: contracts.map(contract => contract.canonical_id || contract.id),
  colors_checked: checked.length,
  colors: checked,
  local_functional_colors: exceptions,
  issues,
}
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
