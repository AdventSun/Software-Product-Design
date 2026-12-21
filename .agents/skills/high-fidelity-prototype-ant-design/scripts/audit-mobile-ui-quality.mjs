#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const target = path.resolve(process.argv[2] || path.join(root, 'references', 'mobile-c-platform-contract.html'))
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })

if (!fs.existsSync(target)) record('missing-target', target)
else {
  const html = fs.readFileSync(target, 'utf8')
  const design = JSON.parse(fs.readFileSync(path.join(root, 'references', 'design-system-contract.json'), 'utf8'))
  const expected = {
    primary: design.platforms.mobile.primary.default,
    'primary-pressed': design.platforms.mobile.primary.active,
    'primary-soft': design.platforms.mobile.primary.soft,
    canvas: design.shared.surfaces.canvas,
    surface: design.shared.surfaces.module,
    text: design.shared.surfaces.text,
    'text-secondary': design.shared.surfaces.secondary_text,
    border: design.shared.surfaces.border,
    success: design.shared.semantic_colors.success,
    warning: design.shared.semantic_colors.warning,
    danger: design.shared.semantic_colors.danger,
  }
  for (const [name, value] of Object.entries(expected)) {
    const match = html.match(new RegExp(`--${name}:\\s*([^;]+);`, 'iu'))
    if (!match || match[1].trim().toLowerCase() !== String(value).toLowerCase()) record('mobile-token-mismatch', `${name}:${match?.[1]?.trim() || 'missing'}/${value}`)
  }
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/giu)].map(match => match[1]).join('\n').replace(/\/\*[\s\S]*?\*\//gu, '')
  const cssRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(match => ({ selectors: match[1].trim(), body: match[2].trim() }))
  const controlRadius = Number(design.platforms.mobile.radius_roles?.ordinary_control_px ?? design.shared.radius.small)
  const controlSelector = /\.(?:button|primary-button|icon-btn|filter-btn|search-box|search-input|input-shell|select-control|choice-row|evidence-action)\b|(?:^|[,\s>])(?:button|input|textarea|select)(?=[.#:[,\s>]|$)/iu
  for (const rule of cssRules) {
    if (!controlSelector.test(rule.selectors)) continue
    const radius = rule.body.match(/border-radius\s*:\s*([\d.]+)px/iu)
    if (radius && Number(radius[1]) !== controlRadius) record('mobile-control-radius-mismatch', `${rule.selectors}:${radius[1]}px/${controlRadius}px`)
  }
  const gradients = [...html.matchAll(/linear-gradient\(/giu)].length
  if (gradients !== 1 || !/\.safe-nav\s*\{[\s\S]*?linear-gradient\(/iu.test(html)) record('mobile-gradient-boundary')
  if (!/font-size:\s*16px/iu.test(html)) record('editable-input-size-missing')
  if (!/min-height:\s*44px/iu.test(html) || !/width:\s*44px[\s\S]*?height:\s*44px/iu.test(html)) record('touch-geometry-missing')
  if (!/focus-visible/iu.test(html)) record('focus-visible-missing')
  if (!/prefers-reduced-motion/iu.test(html)) record('reduced-motion-missing')
  if (!/safe-area-inset-top/iu.test(html) || !/safe-area-inset-bottom/iu.test(html)) record('safe-area-missing')
  if (!/overflow-x:\s*hidden/iu.test(html)) record('horizontal-overflow-control-missing')
  if (/letter-spacing:\s*-/iu.test(html)) record('negative-letter-spacing')
  if (/[\u{1F300}-\u{1FAFF}]/u.test(html)) record('emoji-control-or-content')
  const markup = html.replace(/<style\b[\s\S]*?<\/style>/giu, '').replace(/<script\b[\s\S]*?<\/script>/giu, '').replace(/<!--[\s\S]*?-->/gu, '')
  for (const match of markup.matchAll(/<(span|i)\b([^>]*)>\s*([›‹→←×])\s*<\/\1>/giu)) record('character-icon-substitute', match[3])
  const iconButtons = [...html.matchAll(/<button\b[^>]*class=["'][^"']*icon-button[^"']*["'][^>]*>/giu)].map(match => match[0])
  if (iconButtons.some(button => !/aria-label=/iu.test(button))) record('icon-button-name-missing')
  const singleActionFooters = [...html.matchAll(/<(?:footer|div)\b[^>]*class=["'][^"']*(?:popup-foot(?:er)?|dialog-foot(?:er)?)[^"']*["'][^>]*>([\s\S]*?)<\/(?:footer|div)>/giu)]
    .filter(match => (match[1].match(/<button\b/giu) || []).length === 1)
  if (singleActionFooters.length) {
    const fixedTwoColumnFooter = /\.(?:popup-foot(?:er)?|dialog-foot(?:er)?)\s*\{[^}]*grid-template-columns\s*:\s*(?:repeat\(2\s*,|1fr\s+1fr)/iu.test(html)
    const flexibleFooter = /\.(?:popup-foot(?:er)?|dialog-foot(?:er)?)\s*\{[^}]*display\s*:\s*flex/iu.test(html)
    const singleActionSpansGrid = /\.(?:popup-foot(?:er)?|dialog-foot(?:er)?)[^,{]*>[^,{]*:only-child\s*\{[^}]*grid-column\s*:\s*1\s*\/\s*-1/iu.test(html)
    if (fixedTwoColumnFooter && !flexibleFooter && !singleActionSpansGrid) record('single-action-footer-empty-column')
  }
  if (/<script\b[^>]+src=|<link\b[^>]+stylesheet|url\(\s*["']?https?:/iu.test(html)) record('external-runtime')
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', target, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
