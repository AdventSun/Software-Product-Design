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
const valuedFlags = new Set(['--component', '--contract', '--require-components'])
let targetArg = null
for (let index = 0; index < args.length; index += 1) {
  if (valuedFlags.has(args[index])) {
    index += 1
    continue
  }
  if (!args[index].startsWith('--') && !targetArg) targetArg = args[index]
}

const componentName = valueOf('--component')
const explicitContractPath = valueOf('--contract')
const target = targetArg ? path.resolve(targetArg) : null
const requestedComponents = (valueOf('--require-components') || '').split(',').map(item => item.trim().toLowerCase()).filter(Boolean)
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })
const specimenContractPath = path.join(root, 'references', 'mobile-component-specimen-contract.json')
const specimenContract = JSON.parse(fs.readFileSync(specimenContractPath, 'utf8'))
const designSystem = JSON.parse(fs.readFileSync(path.join(root, 'references', 'design-system-contract.json'), 'utf8'))

function parseStartTags(html) {
  const markup = html
    .replace(/<style\b[\s\S]*?<\/style>/giu, '')
    .replace(/<script\b[\s\S]*?<\/script>/giu, '')
    .replace(/<!--[\s\S]*?-->/gu, '')
  const nodes = []
  const stack = []
  const voidElements = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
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
    const source = match[2]
    const pattern = /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu
    for (const attr of source.matchAll(pattern)) attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4] ?? '')
    const parent = stack.at(-1) || null
    const node = { tag, attrs, raw, parent, children: [] }
    if (parent) parent.children.push(node)
    nodes.push(node)
    if (!voidElements.has(tag) && !/\/\s*>$/u.test(raw)) stack.push(node)
  }
  return nodes
}

function selectorMatches(node, selector) {
  const value = selector.trim()
  if (!value || /\s|>|\+|~/u.test(value)) return false
  const tag = value.match(/^[a-z][\w-]*/iu)?.[0]?.toLowerCase()
  if (tag && node.tag !== tag) return false
  const id = value.match(/#([\w-]+)/u)?.[1]
  if (id && node.attrs.get('id') !== id) return false
  const classes = [...value.matchAll(/\.([\w-]+)/gu)].map(match => match[1])
  const actualClasses = new Set((node.attrs.get('class') || '').split(/\s+/u).filter(Boolean))
  if (classes.some(name => !actualClasses.has(name))) return false
  for (const match of value.matchAll(/\[([:\w-]+)(?:=["']?([^\]"']+)["']?)?\]/gu)) {
    const name = match[1].toLowerCase()
    if (!node.attrs.has(name)) return false
    if (match[2] !== undefined && node.attrs.get(name) !== match[2]) return false
  }
  return true
}

function countSelector(nodes, selector) {
  return nodes.filter(node => selectorMatches(node, selector)).length
}

function nodeScope(node) {
  const result = []
  const visit = current => {
    result.push(current)
    for (const child of current.children || []) visit(child)
  }
  visit(node)
  return result
}

function countSelectorWithin(node, selector) {
  return countSelector(nodeScope(node), selector)
}

function insideTemplate(node) {
  for (let current = node; current; current = current.parent) if (current.tag === 'template') return true
  return false
}

function insideLifecycleDestroy(node) {
  for (let current = node; current; current = current.parent) if (current.attrs.get('data-lifecycle') === 'destroy') return true
  return false
}

function adoptedComponents(nodes) {
  return new Set(nodes
    .filter(node => node.attrs.has('data-ant-mobile-component'))
    .flatMap(node => node.attrs.get('data-ant-mobile-component').split(/[\s,]+/u))
    .map(item => item.trim().toLowerCase())
    .filter(Boolean))
}

function expectedComponentIds(contract) {
  return new Set((contract.required_component_ids || []).map(id => id.replace(/^mobile\./u, '').toLowerCase()))
}

function isRealSpecimen(node, contract) {
  if (!node?.attrs.has('data-specimen-id') || insideTemplate(node)) return false
  const scope = nodeScope(node)
  const anatomyPresent = scope.some(item => item.attrs.has('data-component-anatomy'))
  const adopted = adoptedComponents(scope)
  const expected = expectedComponentIds(contract)
  return anatomyPresent && [...adopted].some(id => expected.has(id))
}

function resolveJsonPath(value, jsonPath) {
  if (typeof jsonPath !== 'string' || !jsonPath.startsWith('$')) return { exists: false, value: undefined }
  let current = value
  let rest = jsonPath.slice(1)
  while (rest.length) {
    let key
    let match = rest.match(/^\.([A-Za-z_$][\w$-]*)/u)
    if (match) {
      key = match[1]
      rest = rest.slice(match[0].length)
    } else {
      match = rest.match(/^\[(\d+)\]/u)
      if (match) {
        key = Number(match[1])
        rest = rest.slice(match[0].length)
      } else {
        match = rest.match(/^\[['"]([^'"]+)['"]\]/u)
        if (!match) return { exists: false, value: undefined }
        key = match[1]
        rest = rest.slice(match[0].length)
      }
    }
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) return { exists: false, value: undefined }
    current = current[key]
  }
  return { exists: true, value: current }
}

const normalizeCapability = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

function capabilitySignals(nodes, verifiedCoverageSignals = []) {
  const signals = [...verifiedCoverageSignals]
  for (const node of nodes) {
    for (const [name, value] of node.attrs) {
      if (['data-state', 'data-variant', 'data-size', 'data-mode', 'data-color', 'data-fill', 'data-position', 'data-interaction', 'data-lifecycle', 'data-badge', 'type'].includes(name)) signals.push(value)
      if (name.startsWith('data-') && value) signals.push(`${name.slice(5)}-${value}`)
    }
  }
  return signals.map(normalizeCapability).filter(Boolean)
}

function inspectRequiredCoverage(contract, nodes, verifiedCoverageSignals, label) {
  const signals = capabilitySignals(nodes, verifiedCoverageSignals)
  const covered = required => {
    const target = normalizeCapability(required)
    return signals.some(signal => signal === target || (target.length >= 4 && signal.includes(target)) || (signal.length >= 4 && target.includes(signal)))
  }
  for (const variant of contract.required_variants || []) if (!covered(variant)) record('required-variant-uncovered', `${label}:${variant}`)
  for (const state of contract.required_states || []) if (!covered(state)) record('required-state-uncovered', `${label}:${state}`)
}

function parseCssRules(html) {
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/giu)].map(match => match[1]).join('\n').replace(/\/\*[\s\S]*?\*\//gu, '')
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(match => ({ selectors: match[1].trim(), body: match[2].trim() }))
}

function inspectFocusGeometry(html, nodes, profile, label) {
  const focusRules = parseCssRules(html).filter(rule => /:focus-visible|:focus-within|\[data-state=["']focus-visible["']\]/iu.test(rule.selectors) && /outline|box-shadow/iu.test(rule.body))
  for (const rule of focusRules) {
    const selectorRoots = rule.selectors.split(',').map(selector => selector.replace(/:focus-visible|:focus-within/giu, '').trim())
    const inputRule = /:focus-within/iu.test(rule.selectors) || selectorRoots.some(selector => nodes.some(node => node.tag === 'input' && selectorMatches(node, selector)))
    const hasOutline = /outline\s*:\s*2px\s+solid\s+var\(--primary\)/iu.test(rule.body)
    const offset = rule.body.match(/outline-offset\s*:\s*(-?[\d.]+)px/iu)?.[1]
    const shadow = rule.body.match(/box-shadow\s*:\s*([^;]+)/iu)?.[1]?.trim()
    if (inputRule) {
      if (!/border-color\s*:\s*var\(--primary\)/iu.test(rule.body) || !/box-shadow\s*:\s*0\s+0\s+0\s+2px\s+var\(--focus-ring\)/iu.test(rule.body)) record('input-focus-geometry-invalid', `${label}:${rule.selectors}`)
      if (hasOutline || !/outline\s*:\s*none/iu.test(rule.body)) record('focus-double-ring', `${label}:${rule.selectors}`)
    } else {
      if (!hasOutline || Number(offset) !== 2) record('control-focus-geometry-invalid', `${label}:${rule.selectors}`)
      if (shadow && shadow.toLowerCase() !== 'none') record('focus-double-ring', `${label}:${rule.selectors}`)
    }
  }
  const staticStates = nodes.filter(node => node.attrs.get('data-state') === 'focus-visible')
  for (const node of staticStates) {
    if (!node.attrs.has('data-static-state')) record('static-focus-not-isolated', `${label}:${node.raw}`)
    if (!node.attrs.has('inert')) record('static-focus-not-inert', `${label}:${node.raw}`)
    if (['button', 'input', 'a', 'select', 'textarea'].includes(node.tag) && node.attrs.get('tabindex') !== '-1' && !node.attrs.has('disabled')) record('static-focus-tabbable', `${label}:${node.raw}`)
  }
  if (staticStates.length && !/\[data-static-state\][^{]*\{[^}]*pointer-events\s*:\s*none/iu.test(html)) record('static-focus-pointer-active', label)
  const contract = profile.focus_contract || {}
  for (const selector of [...(contract.input_root_selectors || []), ...(contract.other_control_selectors || []), ...(contract.static_state_selectors || [])]) {
    if (countSelector(nodes, selector) === 0) record('focus-contract-selector-missing', `${label}:${selector}`)
  }
  for (const pair of contract.proxy_control_pairs || []) {
    if (!pair?.trigger_selector || !pair?.indicator_selector) record('proxy-focus-pair-incomplete', label)
    else {
      if (countSelector(nodes, pair.trigger_selector) === 0) record('proxy-focus-trigger-missing', `${label}:${pair.trigger_selector}`)
      if (countSelector(nodes, pair.indicator_selector) === 0) record('proxy-focus-indicator-missing', `${label}:${pair.indicator_selector}`)
    }
  }
}

function relativeLuminance(hex) {
  const channels = hex.slice(1).match(/../gu)?.map(value => Number.parseInt(value, 16) / 255)
  if (!channels || channels.length !== 3 || channels.some(Number.isNaN)) return null
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function inspectTypographyAndContrast(html, nodes, profile, label) {
  const minimum = Number(profile.minimum_font_px || 12)
  for (const match of html.matchAll(/font-size\s*:\s*([\d.]+)px/giu)) {
    const size = Number(match[1])
    if (size < minimum) record('font-size-below-minimum', `${label}:${size}px/${minimum}px`)
  }
  if (/<small\b/iu.test(html)) {
    const validSmallRule = parseCssRules(html).some(rule => /(^|[\s>+~,.])small([\s>+~:,.]|$)/iu.test(rule.selectors) && Number(rule.body.match(/font-size\s*:\s*([\d.]+)px/iu)?.[1]) >= minimum)
    if (!validSmallRule) record('small-font-size-undeclared', `${label}:${minimum}px`)
  }
  for (const [index, pair] of (profile.contrast_pairs || []).entries()) {
    const foreground = typeof pair.foreground === 'string' ? relativeLuminance(pair.foreground) : null
    const background = typeof pair.background === 'string' ? relativeLuminance(pair.background) : null
    const threshold = Number(pair.minimum || 4.5)
    if (foreground === null || background === null) {
      record('contrast-pair-invalid', `${label}:${index}`)
      continue
    }
    const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
    if (ratio + 0.001 < threshold) record('text-contrast-low', `${label}:${index}:${ratio.toFixed(2)}/${threshold}`)
    if (pair.selector && countSelector(nodes, pair.selector) === 0) record('contrast-selector-missing', `${label}:${pair.selector}`)
  }
}

function inspectAriaRelationships(html, nodes, label) {
  const ids = new Set(nodes.map(node => node.attrs.get('id')).filter(Boolean))
  const runtimeTabLinkage = /setAttribute\(['"]aria-controls['"]/u.test(html) && /setAttribute\(['"]aria-labelledby['"]/u.test(html) && /setAttribute\(['"]role['"],\s*['"]tabpanel['"]\)/u.test(html)
  for (const node of nodes) {
    for (const attribute of ['aria-controls', 'aria-describedby', 'aria-labelledby']) {
      const value = node.attrs.get(attribute)
      if (!value) continue
      for (const id of value.split(/\s+/u).filter(Boolean)) if (!ids.has(id) && !insideLifecycleDestroy(node)) record('aria-reference-missing', `${label}:${attribute}:${id}`)
    }
    if (node.attrs.get('role') === 'tab' && !node.attrs.get('aria-controls') && !runtimeTabLinkage) record('tab-controls-missing', `${label}:${node.raw}`)
    if (node.attrs.get('role') === 'tabpanel' && !node.attrs.get('aria-labelledby')) record('tabpanel-labelledby-missing', `${label}:${node.raw}`)
    if (node.attrs.get('role') === 'dialog' && !node.attrs.get('aria-labelledby') && !node.attrs.get('aria-label')) record('dialog-label-missing', `${label}:${node.raw}`)
  }
  for (const match of html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/giu)) if (/<button\b/iu.test(match[1])) record('interactive-control-inside-label', label)
}

function inspectSizeProgression(nodes, profile, label) {
  const contract = profile.size_progression
  if (!contract) return
  const order = contract.order || []
  const pixels = contract.visual_height_px || []
  if (order.length < 2 || order.length !== pixels.length || pixels.some((value, index) => index > 0 && Number(value) <= Number(pixels[index - 1]))) record('size-progression-invalid', label)
  for (const size of order) if (countSelector(nodes, `[data-size="${size}"]`) === 0) record('size-variant-missing', `${label}:${size}`)
  if (contract.touch_envelope_selector && countSelector(nodes, contract.touch_envelope_selector) < order.length) record('touch-envelope-missing', `${label}:${contract.touch_envelope_selector}`)
}

function inspectDevelopmentEvidence(value, trail = '$') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => inspectDevelopmentEvidence(item, `${trail}[${index}]`))
    return
  }
  if (value && typeof value === 'object') {
    const forbiddenFields = [
      ['source', 'entry'].join('_'),
      ['export', 'source'].join('_'),
      ['export', 'evidence'].join('_'),
      ...specimenContract.forbidden_development_fields,
    ]
    for (const [key, item] of Object.entries(value)) {
      if (forbiddenFields.includes(key)) record('development-evidence-field', `${trail}.${key}`)
      inspectDevelopmentEvidence(item, `${trail}.${key}`)
    }
    return
  }
  if (typeof value === 'string') {
    const sourceRoot = ['official', 'sources'].join('-')
    const forbiddenFragments = [...specimenContract.forbidden_runtime_path_fragments, `${sourceRoot}/`, `${sourceRoot}\\`]
    for (const fragment of forbiddenFragments) {
      if (value.includes(fragment)) record('development-evidence-path', `${trail}:${fragment}`)
    }
  }
}

function inspectContract(contract, html, nodes, label) {
  for (const field of specimenContract.required_core_fields) {
    if (!Object.hasOwn(contract, field) || contract[field] === null) record('component-core-field-missing', `${label}:${field}`)
  }
  inspectDevelopmentEvidence(contract)
  const radiusRoles = designSystem.platforms.mobile.radius_roles || {}
  if ((radiusRoles.ordinary_control_components || []).includes(contract.canonical_id)) {
    const declaredRadius = contract.design_system_mapping?.control_radius_px ?? contract.design_system_mapping?.radius_px
    if (Number(declaredRadius) !== Number(radiusRoles.ordinary_control_px)) record('component-control-radius-role-mismatch', `${label}:${declaredRadius}/${radiusRoles.ordinary_control_px}`)
  }

  const specimenNodes = nodes.filter(node => node.attrs.has('data-specimen-id'))
  const realSpecimens = specimenNodes.filter(node => isRealSpecimen(node, contract))
  const realSpecimenSet = new Set(realSpecimens)
  const realNodes = realSpecimens.flatMap(nodeScope)
  const specimensById = new Map()
  const verifiedCoverageSignals = []
  for (const specimen of specimenNodes) {
    const id = specimen.attrs.get('data-specimen-id')
    const entries = specimensById.get(id) || []
    entries.push(specimen)
    specimensById.set(id, entries)
    if (!realSpecimenSet.has(specimen)) record('specimen-without-real-component', `${label}:${id}`)
  }
  for (const [id, entries] of specimensById) if (entries.length !== 1) record('duplicate-specimen-id', `${label}:${id}:${entries.length}`)

  if (!Array.isArray(contract.json_to_html_coverage) || !contract.json_to_html_coverage.length) {
    record('coverage-matrix-missing', label)
  } else {
    for (const [index, row] of contract.json_to_html_coverage.entries()) {
      for (const field of specimenContract.coverage_required_fields) {
        if (!row?.[field]) record('coverage-row-incomplete', `${label}:${index}:${field}`)
      }
      const jsonPathResult = row?.json_path ? resolveJsonPath(contract, row.json_path) : { exists: false }
      if (row?.json_path && !jsonPathResult.exists) record('coverage-json-path-invalid', `${label}:${row.json_path}`)
      const matchingSpecimens = row?.specimen_id ? specimensById.get(row.specimen_id) || [] : []
      if (row?.specimen_id && matchingSpecimens.length === 0) record('coverage-specimen-missing', `${label}:${row.specimen_id}`)
      if (matchingSpecimens.length === 1 && !realSpecimenSet.has(matchingSpecimens[0])) record('coverage-specimen-not-real', `${label}:${row.specimen_id}`)
      let domInsideSpecimen = false
      if (row?.dom_selector && countSelector(nodes, row.dom_selector) === 0) {
        record('coverage-dom-missing', `${label}:${row.dom_selector}`)
      } else if (row?.dom_selector && matchingSpecimens.length === 1 && countSelectorWithin(matchingSpecimens[0], row.dom_selector) === 0) {
        record('coverage-dom-outside-specimen', `${label}:${row.specimen_id}:${row.dom_selector}`)
      } else if (row?.dom_selector && matchingSpecimens.length === 1) {
        domInsideSpecimen = true
      }
      if (jsonPathResult.exists && matchingSpecimens.length === 1 && realSpecimenSet.has(matchingSpecimens[0]) && domInsideSpecimen) {
        verifiedCoverageSignals.push(row.capability_id, row.specimen_id, String(row.json_path || '').split(/[.\[]/u).filter(Boolean).at(-1))
      }
    }
  }

  const profile = contract.html_audit_profile
  if (!profile || typeof profile !== 'object') {
    record('html-audit-profile-missing', label)
    return
  }
  for (const field of specimenContract.html_audit_profile_required_fields) {
    if (!Object.hasOwn(profile, field)) record('html-audit-profile-field-missing', `${label}:${field}`)
  }
  if (profile.board_selector && countSelector(nodes, profile.board_selector) !== 1) record('specimen-board-invalid', `${label}:${profile.board_selector}`)
  const groupNodes = profile.group_selector ? nodes.filter(node => selectorMatches(node, profile.group_selector)) : []
  const realGroupCount = groupNodes.filter(group => realSpecimens.some(specimen => nodeScope(group).includes(specimen))).length
  for (const group of groupNodes) {
    const groupId = group.attrs.get('data-specimen-group') || group.raw
    if (!realSpecimens.some(specimen => nodeScope(group).includes(specimen))) record('specimen-group-without-real-component', `${label}:${groupId}`)
  }
  const specimenCount = realSpecimens.length
  if (realGroupCount < Number(profile.minimum_groups || 0)) record('specimen-group-count-low', `${label}:${realGroupCount}/${profile.minimum_groups}`)
  if (specimenCount < Number(profile.minimum_specimens || 0)) record('specimen-count-low', `${label}:${specimenCount}/${profile.minimum_specimens}`)
  const firstViewCount = realSpecimens.filter(node => node.attrs.has('data-first-view-specimen')).length
  if (firstViewCount < Number(profile.first_view_min_specimens || 0)) record('first-view-specimen-count-low', `${label}:${firstViewCount}/${profile.first_view_min_specimens}`)
  for (const selector of profile.anatomy_selectors || []) if (countSelector(realNodes, selector) === 0) record('component-anatomy-missing', `${label}:${selector}`)
  for (const selector of profile.state_selectors || []) if (countSelector(realNodes, selector) === 0) record('component-state-missing', `${label}:${selector}`)
  for (const selector of profile.interaction_selectors || []) if (countSelector(realNodes, selector) === 0) record('component-interaction-missing', `${label}:${selector}`)
  for (const item of profile.minimum_dom_counts || []) {
    const actual = countSelector(realNodes, item.selector)
    if (actual < Number(item.minimum || 0)) record('component-dom-count-low', `${label}:${item.selector}:${actual}/${item.minimum}`)
  }
  inspectRequiredCoverage(contract, realNodes, verifiedCoverageSignals, label)
  inspectFocusGeometry(html, nodes, profile, label)
  inspectTypographyAndContrast(html, nodes, profile, label)
  inspectSizeProgression(nodes, profile, label)

  const expectedIds = new Set((contract.required_component_ids || []).map(id => id.replace(/^mobile\./u, '').toLowerCase()))
  const actualIds = adoptedComponents(nodes)
  for (const id of expectedIds) if (!actualIds.has(id)) record('required-component-not-adopted', `${label}:mobile.${id}`)
  for (const id of actualIds) if (!expectedIds.has(id)) record('component-outside-required-ids', `${label}:mobile.${id}`)
}

function inspectHtml(html, label, contract = null) {
  if (!/<!doctype html>/iu.test(html) || !/<style\b/iu.test(html)) record('not-self-contained-html', label)
  if ((contract?.interaction_entry_points || []).length > 0 && !/<script\b/iu.test(html)) record('interactive-html-missing-script', label)
  if (/<script\b[^>]+src=|<link\b[^>]+stylesheet|url\(\s*["']?https?:/iu.test(html)) record('external-runtime', label)
  const nodes = parseStartTags(html)
  const focusContract = contract?.html_audit_profile?.focus_contract || {}
  const declaredFocus = [...(focusContract.input_root_selectors || []), ...(focusContract.other_control_selectors || []), ...(focusContract.static_state_selectors || []), ...(focusContract.proxy_control_pairs || [])].length > 0
  const operableNodes = nodes.some(node => ['button', 'input', 'select', 'textarea'].includes(node.tag) || node.attrs.has('href') || ['button', 'switch', 'tab'].includes(node.attrs.get('role')))
  if ((declaredFocus || operableNodes) && !/focus-visible/iu.test(html)) record('missing-focus-visible', label)
  if (!/prefers-reduced-motion/iu.test(html)) record('missing-reduced-motion', label)
  const ids = nodes.map(node => node.attrs.get('id')).filter(Boolean)
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]
  if (duplicates.length) record('duplicate-id', `${label}:${duplicates.join(',')}`)
  inspectAriaRelationships(html, nodes, label)
  const adopted = adoptedComponents(nodes)
  for (const name of requestedComponents) if (!adopted.has(name)) record('required-component-missing', `${label}:${name}`)
  const markerNodes = nodes.filter(node => node.attrs.has('data-ant-mobile-component'))
  if (markerNodes.some(node => !node.attrs.has('data-component-anatomy'))) record('marker-without-anatomy', label)
  if (contract) inspectContract(contract, html, nodes, label)
}

let resolvedContract = null
let resolvedHtml = null
let resolvedLabel = componentName || target

if (componentName) {
  const base = path.join(root, 'references', 'component-paradigms', 'ant-design-mobile', componentName)
  const jsonPath = `${base}.json`
  const htmlPath = `${base}.html`
  if (!fs.existsSync(jsonPath) || !fs.existsSync(htmlPath)) record('missing-component-pair', componentName)
  else {
    resolvedContract = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
    resolvedHtml = fs.readFileSync(htmlPath, 'utf8')
    if (resolvedContract.id !== `ant-design-mobile.${componentName}` || resolvedContract.canonical_id !== componentName || resolvedContract.platform !== 'mobile') record('component-identity-mismatch', componentName)
    if (!String(resolvedContract.library || '').includes('5.42.3') || !String(resolvedContract.official_version || '').includes('5.42.3')) record('component-version-mismatch', componentName)
    if (resolvedContract.preview !== `./${componentName}.html`) record('component-preview-mismatch', componentName)
  }
} else if (target) {
  if (!fs.existsSync(target)) record('missing-target', target)
  else {
    resolvedHtml = fs.readFileSync(target, 'utf8')
    if (explicitContractPath) {
      const contractPath = path.resolve(explicitContractPath)
      if (!fs.existsSync(contractPath)) record('missing-contract', contractPath)
      else resolvedContract = JSON.parse(fs.readFileSync(contractPath, 'utf8'))
    }
  }
} else record('missing-target-or-component')

if (resolvedHtml) inspectHtml(resolvedHtml, resolvedLabel, resolvedContract)

const report = {
  schema_version: '3.0.0',
  status: issues.length ? 'failed' : 'passed',
  target,
  component: componentName,
  contract: explicitContractPath || (componentName ? `references/component-paradigms/ant-design-mobile/${componentName}.json` : null),
  required_components: requestedComponents,
  issues,
}
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
