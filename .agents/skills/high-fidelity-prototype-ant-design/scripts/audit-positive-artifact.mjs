#!/usr/bin/env node
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const targetArg = args.find(item => !item.startsWith('--'))
const target = path.resolve(targetArg || root)
const ownFile = fileURLToPath(import.meta.url)
const valueOf = flag => {
  const index = args.indexOf(flag)
  return index >= 0 ? args[index + 1] : null
}
const requiredComponents = new Set((valueOf('--required-components') || '').split(',').map(item => item.trim().toLowerCase()).filter(Boolean))
const reviewPath = valueOf('--media-review')
const requireMediaReview = args.includes('--require-media-review')
const textExtensions = new Set(['.html', '.json', '.js', '.mjs', '.yaml', '.yml', '.svg'])
const mediaExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.mp4', '.webm'])
const issues = []
const media = []
const baselineManifestPath = path.join(root, 'references', 'runtime-manifest.json')
const baselineHashes = new Map()
if (fs.existsSync(baselineManifestPath)) {
  const baselineManifest = JSON.parse(fs.readFileSync(baselineManifestPath, 'utf8'))
  for (const item of baselineManifest.files || []) baselineHashes.set(item.path, item.sha256)
}
const phrases = [
  [0x4FEE, 0x590D, 0x524D],
  [0x4FEE, 0x590D, 0x540E],
  [0x5DF2, 0x5220, 0x9664],
  [0x5220, 0x9664, 0x8BB0, 0x5F55],
  [0x8FC1, 0x79FB, 0x81EA],
  [0x672A, 0x91C7, 0x7528],
  [0x88AB, 0x5426, 0x51B3],
  [0x5386, 0x53F2, 0x7248, 0x672C],
].map(points => String.fromCodePoint(...points))
const reviewFields = new Set([
  ['migration', 'status'].join('_'),
  ['source', 'coverage'].join('_'),
  ['rejected', 'options'].join('_'),
  ['removed', 'capabilities'].join('_'),
  ['review', 'history'].join('_'),
])

function filesOf(entry) {
  if (!fs.existsSync(entry)) return []
  if (fs.statSync(entry).isFile()) return [entry]
  return fs.readdirSync(entry, { withFileTypes: true }).flatMap(item => filesOf(path.join(entry, item.name)))
}

function containsProcessLanguage(source) {
  return phrases.filter(phrase => source.includes(phrase))
}

function inspectJson(value, file, trail = '$') {
  if (Array.isArray(value)) return value.forEach((item, index) => inspectJson(item, file, `${trail}[${index}]`))
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (reviewFields.has(key)) issues.push({ code: 'review-field', file, detail: `${trail}.${key}` })
      inspectJson(item, file, `${trail}.${key}`)
    }
    return
  }
  if (typeof value === 'string') {
    for (const phrase of containsProcessLanguage(value)) issues.push({ code: 'process-language-json', file, detail: `${trail}:${phrase}` })
  }
}

for (const file of filesOf(target)) {
  if (path.resolve(file) === path.resolve(ownFile)) continue
  const relative = path.relative(target, file).replaceAll('\\', '/')
  const skillRelative = path.relative(root, file).replaceAll('\\', '/')
  if (!skillRelative.startsWith('../') && baselineHashes.get(skillRelative) === crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')) continue
  for (const phrase of containsProcessLanguage(relative)) issues.push({ code: 'process-language-path', file: relative, detail: phrase })
  const extension = path.extname(file).toLowerCase()
  if (mediaExtensions.has(extension)) {
    const bytes = fs.readFileSync(file)
    const metadata = `${bytes.toString('utf8')}\n${bytes.toString('utf16le')}\n${bytes.toString('latin1')}`
    for (const phrase of containsProcessLanguage(metadata)) issues.push({ code: 'process-language-media-metadata', file: relative, detail: phrase })
    media.push({ file: relative, sha256: crypto.createHash('sha256').update(bytes).digest('hex') })
    continue
  }
  if (!textExtensions.has(extension)) continue
  const source = fs.readFileSync(file, 'utf8')
  if (extension === '.json') {
    try { inspectJson(JSON.parse(source), relative) } catch { issues.push({ code: 'invalid-json', file: relative }) }
    continue
  }
  let inspected = source
  if (extension === '.html') {
    const comments = [...source.matchAll(/<!--[\s\S]*?-->/gu)].map(match => match[0]).join('\n')
    const visible = source.replace(/<style\b[\s\S]*?<\/style>/giu, '').replace(/<script\b[\s\S]*?<\/script>/giu, '').replace(/<[^>]+>/gu, ' ')
    inspected = `${comments}\n${visible}`
  }
  for (const phrase of containsProcessLanguage(inspected)) issues.push({ code: 'process-language-text', file: relative, detail: phrase })
}

if (requiredComponents.size && fs.statSync(target).isFile() && path.extname(target).toLowerCase() === '.html') {
  const html = fs.readFileSync(target, 'utf8')
  const adopted = [...html.matchAll(/data-ant-(?:mobile-)?component=["']([^"']+)["']/giu)]
    .flatMap(match => match[1].split(/[\s,]+/u))
    .map(item => item.toLowerCase())
  for (const component of adopted) if (!requiredComponents.has(component)) issues.push({ code: 'requirement-scope-expansion', file: path.basename(target), detail: component })
}

if (requireMediaReview && media.length) {
  if (!reviewPath || !fs.existsSync(path.resolve(reviewPath))) issues.push({ code: 'media-visual-review-missing', file: target })
  else {
    const review = JSON.parse(fs.readFileSync(path.resolve(reviewPath), 'utf8'))
    for (const item of media) {
      const evidence = (review.files || []).find(candidate => candidate.path === item.file && candidate.sha256 === item.sha256)
      if (!evidence || evidence.visible_review_status !== 'passed') issues.push({ code: 'media-visual-review-incomplete', file: item.file })
    }
  }
}

const report = { schema_version: '1.0.0', status: issues.length ? 'failed' : 'passed', target, media_files: media, issues }
console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
