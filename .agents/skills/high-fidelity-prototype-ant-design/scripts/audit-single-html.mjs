import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const targetArg = process.argv[2];
if (!targetArg) {
  console.error("用法：node audit-single-html.mjs <目标HTML>");
  process.exit(1);
}

const targetPath = path.resolve(targetArg);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, "..");
if (!fs.existsSync(targetPath)) {
  console.error(`目标 HTML 不存在：${targetPath}`);
  process.exit(1);
}

const html = fs.readFileSync(targetPath, "utf8");
if (
  !/<\/?html\b/i.test(html) ||
  !/<\/head>/i.test(html) ||
  !/<\/body>/i.test(html)
) {
  throw new Error("目标文件不是完整 HTML 文档");
}

const issues = [];
let embeddedImageCount = 0;
let relativeLocalAssetCount = 0;

const organizationProvenanceTerms = [
  [0x6211, 0x53F8], [0x672C, 0x516C, 0x53F8], [0x516C, 0x53F8, 0x5185, 0x90E8],
  [0x96C6, 0x56E2, 0x5185, 0x90E8], [0x4F01, 0x4E1A, 0x5185, 0x90E8], [0x5185, 0x90E8, 0x4E13, 0x7528],
  [0x4EC5, 0x4F9B, 0x5185, 0x90E8], [0x9650, 0x5185, 0x90E8, 0x4F7F, 0x7528], [0x9650, 0x5185, 0x90E8, 0x6D41, 0x8F6C],
  [0x5185, 0x90E8, 0x7CFB, 0x7EDF], [0x5185, 0x90E8, 0x89C4, 0x8303], [0x5185, 0x90E8, 0x5E73, 0x53F0],
  [0x5185, 0x90E8, 0x4EA7, 0x54C1], [0x5185, 0x90E8, 0x8D44, 0x6599], [0x5185, 0x90E8, 0x6587, 0x6863],
  [0x5185, 0x90E8, 0x5458, 0x5DE5], [0x5185, 0x90E8, 0x7EC4, 0x4EF6, 0x5E93],
].map(points => String.fromCodePoint(...points));
organizationProvenanceTerms.push(['our', ' company'].join(''), ['internal', '-only'].join(''), ['for internal', ' use only'].join(''));
const organizationProvenancePattern = new RegExp(organizationProvenanceTerms.join('|'), 'iu');
const policySource = html.replace(/data:(?:image|audio|video)\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/giu, '[embedded-data]');
if (organizationProvenancePattern.test(policySource) || organizationProvenancePattern.test(path.basename(targetPath))) {
  report('ORGANIZATION_PROVENANCE_LANGUAGE', 'HTML 包含来源归属或专属使用措辞');
}

const correctionResiduePattern = /已移除|已删除|去掉|不再使用|无需|不需要|修复后|因为[^\n]{0,30}不需要/iu;
for (const match of html.matchAll(/<!--[\s\S]*?-->/gu)) {
  if (correctionResiduePattern.test(match[0])) {
    report("CORRECTION_RESIDUE_COMMENT", "HTML 注释包含修正过程或未采用方案", match[0].replace(/\s+/gu, " ").slice(0, 180));
  }
}

const visibleText = html
  .replace(/<!--([\s\S]*?)-->/gu, ' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, ' ')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, ' ')
  .replace(/<[^>]+>/gu, ' ')
  .replace(/\s+/gu, ' ');
const visibleCorrectionResiduePattern = /(?:本版|当前版本|当前页面|当前原型)[^\n]{0,24}(?:已移除|已删除|去掉|不再使用|不再包含|不再支持)|(?:已移除|已删除|去掉|不再使用|不再包含|不再支持)[^\n]{0,24}(?:旧版|旧组件|旧样式|原方案|原组件|原页面)|(?:修复前|修复后)(?:版本|页面|样式|产物|原型)|[（(【[](?:无|不含|去除|删除|移除)[\p{L}\p{N}_-]{1,24}版[）)】\]]/iu;
if (visibleCorrectionResiduePattern.test(visibleText)) {
  report('CORRECTION_RESIDUE_VISIBLE', '可见文案包含修正过程或未采用方案');
}
if (/(?:^|[-_])(?:无|不含|去除|删除|移除|修复后|without[-_])[^\\/]{0,40}/iu.test(path.basename(targetPath))) {
  report('CORRECTION_RESIDUE_FILENAME', '文件名包含修正过程或范围排除说明', path.basename(targetPath));
}

function report(code, message, value = "") {
  issues.push({ code, message, value });
}

function isInsideSkill(absolute) {
  const relative = path.relative(skillRoot, absolute);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function collectDeclaredLocalAssets() {
  const pairedJson = targetPath.replace(/\.html$/i, ".json");
  if (!fs.existsSync(pairedJson))
    return { enabled: false, files: new Set(), pairedJson: null };
  let contract;
  try {
    contract = JSON.parse(fs.readFileSync(pairedJson, "utf8"));
  } catch (error) {
    report("INVALID_PAIRED_JSON", "同名 JSON 无法解析", error.message);
    return { enabled: false, files: new Set(), pairedJson };
  }
  const declarations = Array.isArray(contract.local_assets)
    ? contract.local_assets
    : [];
  const enabled = contract.family === "media" && declarations.length > 0;
  const files = new Set();
  if (!enabled) return { enabled: false, files, pairedJson };
  for (const declaration of declarations) {
    const relative = String(declaration?.file || "").trim();
    const mime = String(declaration?.mime || "")
      .trim()
      .toLowerCase();
    if (
      !relative ||
      path.isAbsolute(relative) ||
      /^[a-z][a-z0-9+.-]*:/i.test(relative)
    ) {
      report(
        "INVALID_LOCAL_ASSET_DECLARATION",
        "媒体资产必须使用相对路径",
        relative,
      );
      continue;
    }
    if (!/^(?:image|audio|video)\//.test(mime)) {
      report(
        "INVALID_LOCAL_ASSET_MIME",
        "媒体资产 MIME 必须为 image/audio/video",
        mime,
      );
      continue;
    }
    const absolute = path.resolve(path.dirname(pairedJson), relative);
    if (!isInsideSkill(absolute)) {
      report("LOCAL_ASSET_OUTSIDE_SKILL", "媒体资产解析后超出 Skill", relative);
      continue;
    }
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
      report("MISSING_LOCAL_ASSET", "声明的媒体资产不存在", relative);
      continue;
    }
    if (declaration.sha256) {
      const actual = createHash("sha256")
        .update(fs.readFileSync(absolute))
        .digest("hex")
        .toUpperCase();
      if (actual !== String(declaration.sha256).toUpperCase()) {
        report(
          "LOCAL_ASSET_HASH_MISMATCH",
          "媒体资产 SHA-256 与声明不一致",
          relative,
        );
        continue;
      }
    }
    files.add(path.normalize(absolute));
  }
  return { enabled: true, files, pairedJson };
}

const localAssetContract = collectDeclaredLocalAssets();

function isAllowedLocalAsset(source, contract = localAssetContract) {
  const value = String(source || "").trim();
  if (
    !contract.enabled ||
    !value ||
    path.isAbsolute(value) ||
    /^[a-z][a-z0-9+.-]*:/i.test(value)
  ) {
    return false;
  }
  const clean = value.split(/[?#]/)[0];
  const absolute = path.normalize(
    path.resolve(path.dirname(targetPath), clean),
  );
  return contract.files.has(absolute);
}

if (process.argv.includes("--self-test")) {
  const results = {
    declared_video_allowed: isAllowedLocalAsset(
      "../../../assets/ant-design-web/video-viewer-flower.mp4",
    ),
    declared_poster_allowed: isAllowedLocalAsset(
      "../../../assets/ant-design-web/video-viewer-flower-poster.jpg",
    ),
    undeclared_asset_rejected: !isAllowedLocalAsset(
      "../../../assets/ant-design-web/video-viewer-headphones.jpg",
    ),
    traversal_rejected: !isAllowedLocalAsset("../../../../outside.mp4"),
    network_rejected: !isAllowedLocalAsset("https://example.test/video.mp4"),
  };
  const ok = Object.values(results).every(Boolean);
  console.log(JSON.stringify({ mode: "self-test", ok, results }, null, 2));
  if (!ok) process.exit(1);
  process.exit(0);
}

function isEmbeddedResource(value) {
  const source = String(value || "").trim();
  return (
    source.startsWith("data:") ||
    source.startsWith("#") ||
    source === "about:blank"
  );
}

function inspectEmbeddedImage(source, context) {
  if (!source.startsWith("data:image/")) return;
  embeddedImageCount += 1;
  const separator = source.indexOf(",");
  if (separator < 0 || !source.slice(separator + 1).trim()) {
    report("INVALID_IMAGE_DATA_URI", `${context} 的图片 data URI 无有效内容`);
    return;
  }
  if (/;base64/i.test(source.slice(0, separator))) {
    try {
      if (!Buffer.from(source.slice(separator + 1), "base64").length) {
        report("INVALID_IMAGE_DATA_URI", `${context} 的 Base64 图片为空`);
      }
    } catch (error) {
      report(
        "INVALID_IMAGE_DATA_URI",
        `${context} 的 Base64 图片无效`,
        error.message,
      );
    }
  }
}

function inspectResourceValue(value, context) {
  const source = String(value || "").trim();
  inspectEmbeddedImage(source, context);
  if (!source || isEmbeddedResource(source)) return;
  if (isAllowedLocalAsset(source)) {
    relativeLocalAssetCount += 1;
    return;
  }
  report(
    "EXTERNAL_RESOURCE",
    `${context} 必须内嵌为 data URI`,
    source.slice(0, 180),
  );
}

function inspectCss(css, context) {
  const importPattern = /@import\s+(?:url\(\s*)?["']?([^"'\s);]+)["']?\s*\)?/gi;
  for (const match of css.matchAll(importPattern))
    inspectResourceValue(match[1], `${context} @import`);
  const urlPattern = /url\(\s*(["']?)(.*?)\1\s*\)/gi;
  for (const match of css.matchAll(urlPattern))
    inspectResourceValue(match[2], `${context} url()`);
}

function inspectRichText(value, context) {
  const markdownImagePattern =
    /!\[[^\]]*]\(\s*<?([^\s)>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;
  for (const match of value.matchAll(markdownImagePattern))
    inspectResourceValue(match[1], `${context} Markdown 图片`);
  const htmlAssetPattern =
    /<(?:img|source|video|audio|track|iframe|object|embed)\b[^>]*\b(?:src|srcset|poster|data)\s*=\s*(["'])(.*?)\1/gi;
  for (const match of value.matchAll(htmlAssetPattern))
    inspectResourceValue(match[2], `${context} HTML 资源`);
  inspectCss(value, `${context} 富文本样式`);
}

function walkStrings(value, visitor, pathParts = []) {
  if (typeof value === "string") {
    visitor(value, pathParts.join("."));
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      walkStrings(item, visitor, [...pathParts, String(index)]),
    );
    return;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, item]) =>
      walkStrings(item, visitor, [...pathParts, key]),
    );
  }
}

for (const id of ["prototypeAnnotationData"]) {
  const pattern = new RegExp(
    `<script\\b(?=[^>]*\\bid=["']${id}["'])[^>]*>([\\s\\S]*?)<\\/script\\s*>`,
    "i",
  );
  const match = html.match(pattern);
  if (!match) continue;
  try {
    const data = JSON.parse(match[1]);
    walkStrings(data, (value, dataPath) =>
      inspectRichText(value, `${id}.${dataPath}`),
    );
  } catch (error) {
    report("INVALID_ANNOTATION_JSON", `${id} 不是合法 JSON`, error.message);
  }
}

const htmlWithoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
const htmlWithoutScriptBodies = htmlWithoutComments.replace(
  /(<script\b[^>]*>)[\s\S]*?(<\/script\s*>)/gi,
  "$1$2",
);
const inlineImageAssets = new Map();
const inlineImageAssetPattern =
  /(?:^|[{,;\s])(["']?)([A-Za-z][\w-]*)\1\s*:\s*(["'])(data:image\/[^"']+)\3/gm;
for (const match of htmlWithoutComments.matchAll(inlineImageAssetPattern)) {
  if (inlineImageAssets.has(match[2])) continue;
  inlineImageAssets.set(match[2], match[4]);
  inspectResourceValue(match[4], `内嵌图片资源表.${match[2]}`);
}
const styleBlocks = Array.from(
  htmlWithoutComments.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi),
);
styleBlocks.forEach((match, index) =>
  inspectCss(match[1], `style[${index + 1}]`),
);

const tagText = htmlWithoutScriptBodies.replace(
  /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,
  "",
);
const tags = tagText.match(/<(?![!/?])[a-z][^>]*>/gi) || [];
const resourceAttributes = {
  script: ["src"],
  link: ["href"],
  img: ["src", "srcset"],
  source: ["src", "srcset"],
  video: ["src", "poster"],
  audio: ["src"],
  track: ["src"],
  iframe: ["src"],
  object: ["data"],
  embed: ["src"],
  input: ["src"],
  base: ["href"],
};
const ids = [];
for (const tag of tags) {
  const tagName = tag.match(/^<\s*([a-z0-9-]+)/i)?.[1]?.toLowerCase();
  if (!tagName) continue;
  const id = tag.match(/\bid\s*=\s*(["'])(.*?)\1/i)?.[2];
  if (id) ids.push(id);
  if (tagName === "img") {
    const sourceMatch = tag.match(/\bsrc\s*=\s*(["'])(.*?)\1/i);
    const assetKey = tag
      .match(/\bdata-asset\s*=\s*(["'])(.*?)\1/i)?.[2]
      ?.trim();
    if (!sourceMatch || !sourceMatch[2].trim()) {
      if (!assetKey)
        report(
          "MISSING_IMAGE_SOURCE",
          "<img> 必须提供内嵌 src，或引用同页内嵌图片资源表的 data-asset",
        );
      else if (!inlineImageAssets.has(assetKey))
        report(
          "UNRESOLVED_IMAGE_ASSET",
          "<img> 的 data-asset 未在同页内嵌图片资源表中定义",
          assetKey,
        );
    }
  }
  for (const attribute of resourceAttributes[tagName] || []) {
    const match = tag.match(
      new RegExp(`\\b${attribute}\\s*=\\s*(["'])(.*?)\\1`, "i"),
    );
    if (!match) continue;
    const srcset = match[2].trim();
    const values =
      attribute === "srcset" && !srcset.startsWith("data:")
        ? srcset.split(",").map((item) => item.trim().split(/\s+/)[0])
        : [srcset];
    values.forEach((value) =>
      inspectResourceValue(value, `<${tagName}> ${attribute}`),
    );
  }
  const inlineStyle = tag.match(/\bstyle\s*=\s*(["'])(.*?)\1/i)?.[2];
  if (inlineStyle) inspectCss(inlineStyle, `<${tagName}> style`);
}

const duplicateIds = Array.from(
  ids
    .reduce(
      (counts, id) => counts.set(id, (counts.get(id) || 0) + 1),
      new Map(),
    )
    .entries(),
)
  .filter(([, count]) => count > 1)
  .map(([id, count]) => ({ id, count }));
duplicateIds.forEach((item) =>
  report("DUPLICATE_ID", `HTML id 重复 ${item.count} 次`, item.id),
);

const unresolvedImageTokens = Array.from(
  new Set(html.match(/__PROTOTYPE_IMAGE_[A-Z0-9_]+__/g) || []),
);
unresolvedImageTokens.forEach((token) =>
  report("UNRESOLVED_IMAGE_TOKEN", "图片占位符尚未替换", token),
);

const result = {
  target: targetPath,
  status: issues.length ? "fail" : "pass",
  bytes: Buffer.byteLength(html),
  embeddedImageCount,
  relativeLocalAssetCount,
  localAssetContract: localAssetContract.enabled
    ? path
        .relative(skillRoot, localAssetContract.pairedJson)
        .replaceAll(path.sep, "/")
    : null,
  annotationData: ids.includes("prototypeAnnotationData"),
  duplicateIds,
  issueCount: issues.length,
  issues,
};

console.log(JSON.stringify(result, null, 2));
if (issues.length) process.exit(1);
