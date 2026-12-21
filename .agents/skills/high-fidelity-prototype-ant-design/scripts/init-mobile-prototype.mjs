#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const valued = new Set(['--title', '--root-one', '--root-two', '--root-three', '--root-four', '--ia-signature', '--pattern', '--level', '--parent'])
const requested = args.find((argument, index) => !argument.startsWith('--') && !valued.has(args[index - 1]))
if (!requested) {
  console.error('用法：node scripts/init-mobile-prototype.mjs <原型目录/页面.html> [--pattern list|detail|form|state|mixed|data] [--level root|secondary|tertiary|quaternary] [--parent 上级页面.html] [--title 名称] [--root-one 首页] [--root-two 事项] [--root-three 消息] [--root-four 我的] [--ia-signature 信息架构签名]')
  process.exit(2)
}
const option = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] || fallback : fallback
}
const versioned = file => {
  if (!fs.existsSync(file)) return file
  const parsed = path.parse(file)
  for (let index = 2; index < 100; index += 1) {
    const candidate = path.join(parsed.dir, `${parsed.name}-v${index}${parsed.ext}`)
    if (!fs.existsSync(candidate)) return candidate
  }
  throw new Error('无法生成可用版本文件名')
}
const output = versioned(path.resolve(requested))
let html = fs.readFileSync(path.join(root, 'assets', 'mobile-c-starter.html'), 'utf8')
const contract = JSON.parse(fs.readFileSync(path.join(root, 'references', 'mobile-page-composition-contract.json'), 'utf8'))
const pattern = option('--pattern', 'list')
const level = option('--level', ['list', 'mixed', 'data'].includes(pattern) ? 'root' : 'secondary')
if (!contract.page_patterns.includes(pattern) || !contract.page_levels.includes(level)) {
  throw new Error(`无效页面模式或层级：${pattern} / ${level}`)
}

// The starter contains seed sections for different business page types.
const sections = [...html.matchAll(/<section class="mobile-screen"[^>]*data-page-pattern="([^"]+)"[^>]*>([\s\S]*?)<\/section>/gu)]
const seed = sections.find(section => section[1] === pattern)
if (!seed && !['mixed', 'data'].includes(pattern)) throw new Error(`缺少页面骨架：${pattern}`)
const content = seed?.[2] ?? '<div class="page-stack" data-page-stack data-starter-placeholder></div>'
const escapeAttr = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const screenId = escapeAttr(path.parse(output).name)
const screen = `<section class="mobile-screen" data-mobile-screen data-screen-id="${screenId}" data-page-level="${level}" data-page-pattern="${pattern}">${content}</section>`
html = html.replace(/(<main\b[^>]*data-primary-scroll[^>]*>)[\s\S]*?(<\/main>)/u, (_, open, close) => `${open}\n      ${screen}\n    ${close}`)
html = html.replace('data-page-level="root"', `data-page-level="${level}"`)
if (level !== 'root') {
  html = html.replace('aria-label="返回" hidden', 'aria-label="返回"')
  html = html.replace('id="mobile-back" data-page-href="index.html"', () => `id="mobile-back" data-page-href="${escapeAttr(option('--parent', 'index.html'))}"`)
}
const values = {
  APP_TITLE: option('--title', '移动业务'),
  ROOT_1: option('--root-one', '首页'),
  ROOT_2: option('--root-two', '事项'),
  ROOT_3: option('--root-three', '消息'),
  ROOT_4: option('--root-four', '我的'),
  IA_SIGNATURE: option('--ia-signature', 'four-root-destinations'),
}
for (const [key, value] of Object.entries(values)) html = html.replaceAll(`__${key}__`, () => escapeAttr(value))
fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, html, 'utf8')
console.log(JSON.stringify({ status: 'created', output, starter: 'assets/mobile-c-starter.html', next: '根据需求替换全部 data-starter-placeholder 后运行 Mobile 门禁' }, null, 2))
