import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imagePattern = /\.(?:png|jpe?g|gif|webp|svg)$/iu;
const repositories = [
  ['generic', 'assets/generic-images'],
  ['localized-reference', 'assets/official-references'],
  ['web-media', 'assets/ant-design-web'],
];
const defaultEmpty = 'assets/generic-images/空状态.png';
const intents = [
  ['empty-content', '暂无内容', ['暂无内容', '暂无数据', '无数据', '空内容', '空状态']],
  ['empty-search', '无搜索结果', ['无搜索结果', '搜索为空', '搜索无结果', '未找到']],
  ['empty-message', '无消息', ['无消息', '暂无消息', '消息为空']],
  ['empty-approval', '无审批', ['无审批', '暂无审批', '审批为空']],
  ['empty-comment', '无评论', ['无评论', '暂无评论', '评论为空']],
  ['empty-image', '无图片', ['无图片', '暂无图片', '图片为空']],
].map(([id, label, aliases]) => ({ id, label, aliases, files: [defaultEmpty] }));

function showHelp() {
  console.error('命令格式：\n  node scripts/embed-image.mjs list [检索词]\n  node scripts/embed-image.mjs inject <HTML文件> <占位标识> <本地图片> [更多成对参数]');
}

const relativeToSkill = (file) => path.relative(skillRoot, file).replaceAll('\\', '/');
const normalize = (value) => String(value || '').trim().toLocaleLowerCase('zh-CN').replace(/[\s_-]+/gu, '');

function scanDirectory(directory, source) {
  if (!fs.existsSync(directory)) return [];
  const pending = [directory];
  const images = [];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const resolved = path.join(current, entry.name);
      if (entry.isDirectory()) pending.push(resolved);
      else if (entry.isFile() && imagePattern.test(entry.name)) images.push({ absolute: resolved, source });
    }
  }
  return images;
}

function dimensionsOfPng(bytes) {
  if (bytes.length < 24) return null;
  const expected = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!bytes.subarray(0, 8).equals(expected)) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function locateImage(input) {
  const attempts = path.isAbsolute(input) ? [path.normalize(input)] : [path.resolve(process.cwd(), input), path.resolve(skillRoot, input)];
  let resolved = null;
  for (const candidate of attempts) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) { resolved = candidate; break; }
  }
  if (!resolved) throw new Error(`没有找到图片：${input}`);
  if (!imagePattern.test(resolved)) throw new Error(`图片类型不在允许范围：${path.extname(resolved) || 'unknown'}`);
  return resolved;
}

function mimeFor(file) {
  const extension = path.extname(file).toLowerCase();
  const mapping = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
  return mapping[extension];
}

function intentMatches(intent, keyword) {
  return keyword && [intent.label, ...intent.aliases].map(normalize).some((alias) => alias.includes(keyword) || keyword.includes(alias));
}

function list(keywordText) {
  const keyword = normalize(keywordText);
  const routes = intents.filter((intent) => intentMatches(intent, keyword));
  const routedFiles = new Set(routes.flatMap((intent) => intent.files));
  const assets = repositories.flatMap(([source, folder]) => scanDirectory(path.join(skillRoot, folder), source));
  const output = [];
  for (const asset of assets) {
    const relative = relativeToSkill(asset.absolute);
    const direct = Boolean(keyword && normalize(relative).includes(keyword));
    const semantic = routes.filter((intent) => intent.files.includes(relative));
    if (keyword && !direct && !routedFiles.has(relative)) continue;
    const bytes = fs.readFileSync(asset.absolute);
    const dimensions = path.extname(asset.absolute).toLowerCase() === '.png' ? dimensionsOfPng(bytes) : null;
    output.push({
      path: relative,
      source: asset.source,
      match: semantic.length ? 'semantic' : direct ? 'filename' : 'catalog',
      semanticRoutes: semantic.map(({ id, label }) => ({ id, label })),
      bytes: bytes.byteLength,
      ...(dimensions || {}),
    });
  }
  const order = { semantic: 0, filename: 1, catalog: 2 };
  output.sort((left, right) => order[left.match] - order[right.match] || left.path.localeCompare(right.path, 'zh-CN'));
  console.log(JSON.stringify({ keyword: keywordText || null, matchedSemanticRoutes: routes.map(({ id, label, aliases }) => ({ id, label, aliases })), searchedRoots: repositories.map(([source, folder]) => ({ source, path: folder })), count: output.length, assets: output }, null, 2));
}

function inject(parameters) {
  const [htmlInput, ...mapping] = parameters;
  if (!htmlInput || mapping.length < 2 || mapping.length % 2) throw new Error('inject 需要一个 HTML 文件以及至少一组“占位标识 + 图片”');
  const target = path.resolve(htmlInput);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) throw new Error(`HTML 文件不存在：${htmlInput}`);
  let documentText = fs.readFileSync(target, 'utf8');
  const changes = [];
  for (let index = 0; index < mapping.length; index += 2) {
    const token = mapping[index];
    if (!/^__PROTOTYPE_IMAGE_[A-Z0-9_]+__$/u.test(token)) throw new Error(`占位标识不合法：${token}`);
    const count = documentText.split(token).length - 1;
    if (count === 0) throw new Error(`HTML 中没有找到占位标识：${token}`);
    const image = locateImage(mapping[index + 1]);
    const bytes = fs.readFileSync(image);
    const encoded = `data:${mimeFor(image)};base64,${bytes.toString('base64')}`;
    documentText = documentText.replaceAll(token, encoded);
    changes.push({ token, source: relativeToSkill(image), replaced: count, byteLength: bytes.byteLength });
  }
  fs.writeFileSync(target, documentText, 'utf8');
  console.log(JSON.stringify({ status: 'passed', file: target, changes }, null, 2));
}

const [mode, ...parameters] = process.argv.slice(2);
try {
  if (mode === 'list') list(parameters.join(' ').trim());
  else if (mode === 'inject') inject(parameters);
  else { showHelp(); process.exitCode = 2; }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
