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
const targetArg = args.find((item, index) => !item.startsWith('--') && args[index - 1] !== '--scope')
const target = path.resolve(targetArg || path.join(root, 'assets', 'mobile-c-starter.html'))
const scopePath = valueOf('--scope')
const allowStarter = args.includes('--allow-starter')
const contract = JSON.parse(fs.readFileSync(path.join(root, 'references', 'mobile-page-composition-contract.json'), 'utf8'))
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })

function parseNodes(html) {
  const markup = html.replace(/<style\b[\s\S]*?<\/style>/giu, '').replace(/<script\b[\s\S]*?<\/script>/giu, '').replace(/<!--[\s\S]*?-->/gu, '')
  const nodes = []
  const stack = []
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
  for (const match of markup.matchAll(/<\/?([a-z][\w-]*)\b([^<>]*)>/giu)) {
    const raw = match[0]
    const tag = match[1].toLowerCase()
    if (raw.startsWith('</')) {
      while (stack.length) {
        const current = stack.pop()
        if (current.tag === tag) break
      }
      continue
    }
    const attrs = new Map()
    for (const attr of match[2].matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu)) attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4] ?? '')
    const parent = stack.at(-1) || null
    const node = { tag, attrs, parent, children: [], raw }
    if (parent) parent.children.push(node)
    nodes.push(node)
    if (!voidTags.has(tag) && !/\/\s*>$/u.test(raw)) stack.push(node)
  }
  return nodes
}

function descendants(node) {
  const result = []
  const visit = current => {
    result.push(current)
    current.children.forEach(visit)
  }
  visit(node)
  return result
}

const has = (node, name) => node.attrs.has(name)
const childrenWith = (node, name) => descendants(node).filter(item => has(item, name))
const byAttr = (nodes, name) => nodes.filter(node => has(node, name))

if (!fs.existsSync(target)) record('missing-target', target)
else {
  const html = fs.readFileSync(target, 'utf8')
  const nodes = parseNodes(html)
  const singletonAttrs = ['data-mobile-app', 'data-mobile-navbar', 'data-primary-scroll', 'data-mobile-tabbar', 'data-overlay-host']
  for (const name of singletonAttrs) {
    const count = byAttr(nodes, name).length
    if (count !== 1) record('mobile-composition-singleton-invalid', `${name}:${count}`)
  }
  if (!allowStarter && /data-starter-placeholder/iu.test(html)) record('starter-placeholder-present')
  if (!/data-mobile-platform=["']mobile-c["']/iu.test(html)) record('mobile-c-root-missing')
  if (!/data-proto-platform=["']mobile["']/iu.test(html)) record('mobile-platform-identity-missing')
  if (!new RegExp(`data-shell-version=["']${contract.shell_version.replaceAll('.', '\\.')}["']`, 'iu').test(html)) record('mobile-shell-version-missing')
  if (!/data-ia-signature=["'][^"']+["']/iu.test(html)) record('mobile-ia-signature-missing')
  if (!/grid-template-columns\s*:\s*44px\s+minmax\(0\s*,\s*1fr\)\s+44px/iu.test(html)) record('navbar-columns-invalid')

  const appRoot = byAttr(nodes, 'data-mobile-app')[0]
  const appComponents = new Set((appRoot?.attrs.get('data-ant-mobile-component') || '').split(/[\s,]+/u).filter(Boolean))
  if (!appComponents.has('app-shell')) record('app-shell-component-identity-missing')
  const hasPortraitWidthLimit = /\.mobile-app\s*\{[^}]*max-width\s*:\s*\d+px/iu.test(html)
  const releasesLandscapeWidth = /@media[^{}]*(?:orientation\s*:\s*landscape|max-height\s*:\s*500px)[\s\S]*?\.mobile-app\s*\{[^}]*(?:max-width\s*:\s*none|width\s*:\s*100(?:vw|%))/iu.test(html)
  if (hasPortraitWidthLimit && !releasesLandscapeWidth) record('landscape-app-width-not-released')

  const navbar = byAttr(nodes, 'data-mobile-navbar')[0]
  if (navbar) {
    if (childrenWith(navbar, 'data-nav-left-slot').length !== 1 || childrenWith(navbar, 'data-nav-right-slot').length !== 1 || childrenWith(navbar, 'data-nav-title').length !== 1) record('navbar-slot-structure-invalid')
    if (navbar.children.some(child => child.tag === 'button' && child.attrs.has('hidden'))) record('hidden-back-removes-grid-slot')
    const rightSlot = childrenWith(navbar, 'data-nav-right-slot')[0]
    const rightActions = rightSlot ? descendants(rightSlot).filter(node => ['button', 'a'].includes(node.tag)).length : 0
    if (rightActions > contract.navbar.right_high_frequency_actions_max) record('navbar-right-actions-excess', String(rightActions))
  }

  const tabbar = byAttr(nodes, 'data-mobile-tabbar')[0]
  if (tabbar) {
    const buttons = descendants(tabbar).filter(node => node.tag === 'button' || (node.tag === 'a' && has(node, 'href')))
    if (buttons.length !== contract.tabbar.items) record('tabbar-item-count-invalid', String(buttons.length))
    for (const button of buttons) {
      const scope = descendants(button)
      if (!scope.some(node => node.tag === 'svg') || !scope.some(node => node.tag === 'span')) record('tabbar-icon-label-missing', button.raw)
    }
  }

  const screens = byAttr(nodes, 'data-mobile-screen')
  if (!screens.length) record('mobile-screen-missing')
  const screenIds = new Set()
  for (const screen of screens) {
    for (const attribute of contract.required_page_attributes) if (!has(screen, attribute)) record('screen-attribute-missing', `${screen.attrs.get('data-screen-id') || 'unknown'}:${attribute}`)
    const id = screen.attrs.get('data-screen-id')
    if (id) {
      if (screenIds.has(id)) record('screen-id-duplicate', id)
      screenIds.add(id)
    }
    const pattern = screen.attrs.get('data-page-pattern')
    const level = screen.attrs.get('data-page-level')
    if (!contract.page_patterns.includes(pattern)) record('page-pattern-invalid', `${id}:${pattern}`)
    if (!contract.page_levels.includes(level)) record('page-level-invalid', `${id}:${level}`)
    const scope = descendants(screen)
    if (['list', 'mixed'].includes(pattern) && !scope.some(node => has(node, 'data-page-stack'))) record('page-stack-missing', id)
    if (pattern === 'list' && !scope.some(node => has(node, 'data-list-region'))) record('list-region-missing', id)
    if (['detail', 'form'].includes(pattern) && !scope.some(node => has(node, 'data-page-actions')) && screen.attrs.get('data-actions') !== 'none') record('page-actions-missing', id)
  }
  if (args.includes('--project-page')) {
    if (screens.length !== 1) record('project-page-screen-count', String(screens.length))
    if (appRoot?.attrs.get('data-page-level') !== screens[0]?.attrs.get('data-page-level')) record('project-page-level-mismatch')
  } else if (!screens.some(screen => screen.attrs.get('data-page-level') === 'root')) record('root-screen-missing')

  const actionRegions = [...byAttr(nodes, 'data-page-actions'), ...nodes.filter(node => {
    const classes = (node.attrs.get('class') || '').split(/\s+/u)
    return classes.includes('popup-footer') || classes.includes('dialog-actions')
  })]
  for (const region of actionRegions) {
    const buttons = descendants(region).filter(node => node.tag === 'button')
    if (buttons.length > 3) record('action-region-overloaded', `${region.attrs.get('class') || 'actions'}:${buttons.length}`)
  }
  const hasSingleAction = actionRegions.some(region => descendants(region).filter(node => node.tag === 'button').length === 1)
  const fixedTwoColumns = /\.(?:popup-foot(?:er)?|dialog-actions|page-actions)\s*\{[^}]*grid-template-columns\s*:\s*(?:repeat\(2\s*,|1fr\s+1fr)/iu.test(html)
  const flexibleActions = /\.(?:popup-foot(?:er)?|dialog-actions|page-actions)\s*\{[^}]*display\s*:\s*flex/iu.test(html)
  const singleGridSpan = /:only-child\s*\{[^}]*grid-column\s*:\s*1\s*\/\s*-1/iu.test(html)
  if (hasSingleAction && fixedTwoColumns && !flexibleActions && !singleGridSpan) record('single-action-empty-column')
  if (byAttr(nodes, 'data-page-actions').length && !/\.page-actions\s*\{[^}]*margin-top\s*:\s*auto/iu.test(html)) record('short-content-actions-not-bottom-aligned')
  if (screens.some(screen => screen.attrs.get('data-page-pattern') === 'form')) {
    const flexForm = /(?:\.form|>\s*\.form)\s*\{[^}]*display\s*:\s*flex[^}]*flex-direction\s*:\s*column/iu.test(html)
    const gridForm = /(?:\.form|>\s*\.form)\s*\{[^}]*display\s*:\s*grid[^}]*grid-template-rows\s*:[^}]*(?:1fr|minmax\(0\s*,\s*1fr\))/iu.test(html)
    if (!flexForm && !gridForm) record('form-short-content-fill-missing')
  }

  if (!/\.page-stack\s*\{[^}]*gap\s*:\s*(?:8|12|16)px/iu.test(html)) record('page-stack-gap-invalid')
  if (/\.(?:spacer|blank-gap|empty-gap)\b/iu.test(html)) record('spacing-placeholder-present')
  if (/\.page-stack\s*>\s*\*\s*\{[^}]*(?:margin-top|margin-bottom)/iu.test(html)) record('page-stack-duplicate-spacing-risk')

  if (scopePath) {
    const scopeFile = path.resolve(scopePath)
    if (!fs.existsSync(scopeFile)) record('scope-missing', scopeFile)
    else {
      const scope = JSON.parse(fs.readFileSync(scopeFile, 'utf8'))
      for (const field of contract.scope_required_fields || []) {
        if (!Array.isArray(scope[field])) record('scope-field-missing', field)
      }
      if (Array.isArray(scope.required_component_ids) && scope.required_component_ids.length === 0) record('scope-components-empty')
      if (Array.isArray(scope.audit_components) && scope.audit_components.length === 0) record('scope-audit-components-empty')
      for (const id of scope.required_screens || []) if (!screenIds.has(id)) record('required-screen-missing', id)
      const flowIds = new Set(byAttr(nodes, 'data-flow-id').map(node => node.attrs.get('data-flow-id')).filter(Boolean))
      for (const id of scope.required_flows || []) if (!flowIds.has(id)) record('required-flow-missing', id)
    }
  }
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', target, allow_starter: allowStarter, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
