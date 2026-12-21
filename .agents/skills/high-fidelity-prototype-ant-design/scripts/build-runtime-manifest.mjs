#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'references', 'runtime-manifest.json');
const componentRoot = path.join(root, 'references', 'component-paradigms', 'ant-design-web');
const inventoryFiles = ['official-inventory.json', 'composite-inventory.json'];

function collectCapabilities() {
  let webComponentPairs = 0;
  let nondefaultEntries = 0;
  for (const inventoryFile of inventoryFiles) {
    const inventory = JSON.parse(fs.readFileSync(path.join(componentRoot, inventoryFile), 'utf8'));
    if (inventory.expected_components !== inventory.components.length) {
      throw new Error(`${inventoryFile}: expected_components 与 components 数量不一致`);
    }
    for (const component of inventory.components) {
      const contract = JSON.parse(fs.readFileSync(path.join(componentRoot, `${component}.json`), 'utf8'));
      const routing = contract.routing_status || {};
      webComponentPairs += 1;
      if (routing.disabled_for_generation === true || routing.runtime_default === false) nondefaultEntries += 1;
    }
  }
  return {
    web_component_pairs: webComponentPairs,
    runtime_default_entries: webComponentPairs - nondefaultEntries,
    nondefault_entries: nondefaultEntries,
  };
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (file === output) return [];
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const files = walk(root).sort((left, right) => left.localeCompare(right, 'en')).map(file => ({
  path: path.relative(root, file).replaceAll('\\', '/'),
  bytes: fs.statSync(file).size,
  sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
}));
const capabilities = collectCapabilities();
const manifest = {
  schema_version: '1.0.0',
  platform: 'web',
  source_version: { ant_design_web: '6.6.1', design_system: 'web-d-v3' },
  deterministic: true,
  self_excluded: 'references/runtime-manifest.json',
  total_files: files.length,
  total_bytes: files.reduce((sum, file) => sum + file.bytes, 0),
  capabilities,
  files,
};
fs.writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ status: 'passed', total_files: manifest.total_files, total_bytes: manifest.total_bytes }, null, 2));
