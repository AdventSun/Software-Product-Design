#!/usr/bin/env node
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const output = path.join(root, 'references', 'full-runtime-manifest.json')
const inventoryPath = path.join(root, 'references', 'mobile-component-inventory.json')
const mobileRoot = path.join(root, 'references', 'component-paradigms', 'ant-design-mobile')
const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'))
const canonical = [...inventory.official, ...inventory.compositions].map(item => item.id)
const verified = inventory.verification?.verified_entries || []

for (const name of verified) {
  if (!canonical.includes(name)) throw new Error(`verified组件不在canonical范围: ${name}`)
  for (const extension of ['json', 'html']) {
    if (!fs.existsSync(path.join(mobileRoot, `${name}.${extension}`))) throw new Error(`verified组件缺少${extension}: ${name}`)
  }
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.DS_Store') return []
    const file = path.join(directory, entry.name)
    if (path.resolve(file) === path.resolve(output)) return []
    return entry.isDirectory() ? walk(file) : [file]
  })
}

const files = walk(root)
  .sort((left, right) => left.localeCompare(right, 'en'))
  .map(file => ({
    path: path.relative(root, file).replaceAll('\\', '/'),
    bytes: fs.statSync(file).size,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
  }))

const implementedPairs = canonical.filter(name =>
  fs.existsSync(path.join(mobileRoot, `${name}.json`)) &&
  fs.existsSync(path.join(mobileRoot, `${name}.html`))
)

const manifest = {
  schema_version: '1.0.0',
  platform: 'full',
  deterministic: true,
  self_excluded: 'references/full-runtime-manifest.json',
  source_versions: {
    ant_design_web: '6.6.1',
    ant_design_mobile: '5.42.3',
    web_design: 'web-d',
    mobile_design: 'mobile-c',
  },
  catalog_source: 'scripts/query-full-runtime-catalog.mjs',
  inventory_source: 'references/mobile-component-inventory.json',
  mobile_catalog_source: 'references/mobile-component-catalog-data.js',
  mobile_verification_source: 'references/mobile-runtime-verification.json',
  total_files: files.length,
  total_bytes: files.reduce((sum, file) => sum + file.bytes, 0),
  capabilities: {
    web_frozen_files: 270,
    web_component_directory_sha256: '979e3eaffefff89dd87da25088ad37154e201c9303be405bb369762dab53e4e2',
    mobile_official: inventory.counts.official,
    mobile_formal_compositions: inventory.counts.formal_compositions,
    mobile_aliases: inventory.counts.aliases,
    mobile_canonical_implementations: inventory.counts.canonical_implementations,
    mobile_route_entries: inventory.counts.route_entries,
    mobile_implemented_pairs: implementedPairs.length,
    mobile_verified_canonical: verified.length,
  },
  files,
}

fs.writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
console.log(JSON.stringify({
  status: 'passed',
  total_files: manifest.total_files,
  mobile_implemented_pairs: manifest.capabilities.mobile_implemented_pairs,
  mobile_verified_canonical: manifest.capabilities.mobile_verified_canonical,
}, null, 2))
