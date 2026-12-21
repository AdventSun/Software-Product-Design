#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const countIndex = args.indexOf('--require-count')
const requiredCount = countIndex >= 0 ? Number.parseInt(args[countIndex + 1], 10) : 3
const files = args.filter((item, index) => index !== countIndex && index !== countIndex + 1 && !item.startsWith('--')).map(file => path.resolve(file))
const issues = []

if (!Number.isInteger(requiredCount) || requiredCount < 3 || files.length !== requiredCount) {
  console.error('用法: node scripts/audit-mobile-generated-stability.mjs --require-count 3 <html1> <html2> <html3>')
  process.exit(2)
}

const contract = JSON.parse(fs.readFileSync(path.join(root, 'references', 'mobile-c-platform-contract.json'), 'utf8'))
const attr = (source, name) => source.match(new RegExp(`${name}=["']([^"']+)["']`, 'iu'))?.[1] || null
const variable = (source, name) => source.match(new RegExp(`--${name}:\\s*([^;]+);`, 'iu'))?.[1]?.trim().toLowerCase() || null
const count = (source, pattern) => [...source.matchAll(pattern)].length

const signatures = files.map(file => {
  if (!fs.existsSync(file)) {
    issues.push({ code: 'file-missing', file })
    return null
  }
  const source = fs.readFileSync(file, 'utf8')
  const signature = {
    platform: attr(source, 'data-proto-platform'),
    style: attr(source, 'data-mobile-platform'),
    shell_version: attr(source, 'data-shell-version'),
    ia_signature: attr(source, 'data-ia-signature'),
    nav_height: variable(source, 'nav-height'),
    tabs_height: variable(source, 'tabs-height'),
    tabbar_height: variable(source, 'tabbar-height'),
    primary: variable(source, 'primary'),
    canvas: variable(source, 'canvas'),
    navbar_count: count(source, /data-ant-mobile-component=["']nav-?bar["']/giu),
    tabbar_count: count(source, /data-ant-mobile-component=["']tab-?bar["']/giu),
    primary_scroll_count: count(source, /data-primary-scroll(?=[\s>])/giu),
    safe_area_top: source.includes('safe-area-inset-top'),
    safe_area_bottom: source.includes('safe-area-inset-bottom'),
  }
  if (signature.platform !== 'mobile' || signature.style !== 'mobile-c') issues.push({ code: 'platform-identity', file })
  if (signature.shell_version !== contract.shell_version) issues.push({ code: 'shell-version', file })
  if (!signature.ia_signature) issues.push({ code: 'ia-signature-missing', file })
  if (signature.nav_height !== `${contract.frame.navbar_px}px` || signature.tabs_height !== `${contract.frame.content_tabs_px}px` || signature.tabbar_height !== `${contract.frame.tab_bar_px}px`) issues.push({ code: 'shell-geometry', file })
  if (signature.navbar_count !== 1 || signature.tabbar_count !== 1 || signature.primary_scroll_count !== 1) issues.push({ code: 'shell-region-count', file })
  if (!signature.safe_area_top || !signature.safe_area_bottom) issues.push({ code: 'safe-area', file })
  return signature
})

const first = signatures[0]
for (let index = 1; index < signatures.length; index += 1) {
  if (JSON.stringify(signatures[index]) !== JSON.stringify(first)) issues.push({ code: 'mobile-signature-drift', file: files[index] })
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', required_count: requiredCount, files, signatures, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
