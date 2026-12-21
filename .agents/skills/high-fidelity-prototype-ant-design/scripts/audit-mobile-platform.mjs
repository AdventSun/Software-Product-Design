#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const contractPath = path.join(root, 'references', 'mobile-c-platform-contract.json')
const target = path.resolve(process.argv[2] || path.join(root, 'references', 'mobile-c-platform-contract.html'))
const issues = []
const record = (code, detail = '') => issues.push({ code, detail })

if (!fs.existsSync(contractPath)) record('missing-platform-contract')
if (!fs.existsSync(target)) record('missing-target', target)

if (!issues.length) {
  const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'))
  const html = fs.readFileSync(target, 'utf8')
  const requiredViewports = ['375x812', '390x844', '414x896', '844x390']
  const actualViewports = (contract.responsive?.required_viewports || []).map(item => `${item.width}x${item.height}`)

  if (contract.component_system !== 'Ant Design Mobile 5.42.3') record('invalid-mobile-version')
  if (contract.frame?.navbar_px !== 52 || contract.frame?.content_tabs_px !== 44 || contract.frame?.tab_bar_px !== 72) record('invalid-frame-geometry')
  if (contract.frame?.tab_bar_items !== 4) record('invalid-tabbar-count')
  if (contract.navigation?.navbar_slots_px?.left !== 44 || contract.navigation?.navbar_slots_px?.right !== 44) record('invalid-navbar-slots')
  if (contract.touch?.target_min_px !== 44 || contract.touch?.adjacent_gap_min_px !== 8) record('invalid-touch-contract')
  if (contract.typography?.editable_input_px !== 16 || contract.typography?.minimum_visible_text_px !== 12) record('invalid-mobile-typography')
  if (contract.radius?.ordinary_control_px !== 4 || contract.radius?.module_px !== 6 || contract.radius?.floating_feedback_px !== 8 || contract.radius?.overlay_px !== 10) record('invalid-mobile-radius-roles')
  if (JSON.stringify(actualViewports) !== JSON.stringify(requiredViewports)) record('invalid-required-viewports', actualViewports.join(','))

  if (!/<!doctype html>/iu.test(html) || !/<style\b/iu.test(html) || !/<script\b/iu.test(html)) record('not-self-contained-html')
  if (/<script\b[^>]+src=|<link\b[^>]+stylesheet|url\(\s*["']?https?:/iu.test(html)) record('external-runtime')
  if (!/data-mobile-platform=["']mobile-c["']/iu.test(html)) record('missing-mobile-platform-root')
  if (!/data-ant-mobile-component=["']nav-?bar["']/iu.test(html)) record('missing-navbar-object')
  const isPlatformPreview = path.resolve(target) === path.resolve(path.join(root, 'references', 'mobile-c-platform-contract.html'))
  if (isPlatformPreview && !/data-ant-mobile-component=["']tabs["']/iu.test(html)) record('missing-tabs-object')
  if (!/data-ant-mobile-component=["']tab-?bar["']/iu.test(html)) record('missing-tabbar-object')
  if (!/data-primary-scroll/u.test(html)) record('missing-primary-scroll-owner')
  if (!/safe-area-inset-top/u.test(html) || !/safe-area-inset-bottom/u.test(html)) record('missing-safe-area')
  if (!/grid-template-columns:\s*44px\s+minmax\(0,\s*1fr\)\s+44px/iu.test(html)) record('navbar-title-grid-not-symmetric')
  if (!/font-size:\s*16px/iu.test(html)) record('missing-editable-input-size')
  if (!/prefers-reduced-motion/iu.test(html)) record('missing-reduced-motion')

  const ids = [...html.matchAll(/(?<![\w-])id=["']([^"']+)["']/giu)].map(match => match[1])
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]
  if (duplicates.length) record('duplicate-id', duplicates.join(','))
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', target, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
