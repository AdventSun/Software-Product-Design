#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, '..');
const catalogPath = path.join(skillRoot, 'references', 'component-catalog-data.js');
const derivationPath = path.join(skillRoot, 'references', 'design-system-component-derivation.json');

function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] || fallback : fallback;
}

const source = fs.readFileSync(catalogPath, 'utf8');
const match = source.match(/^\s*window\.ANT_COMPONENT_CATALOG\s*=\s*([\s\S]*?)\s*;?\s*$/);
if (!match) throw new Error('component-catalog-data.js 格式无效');

const catalog = JSON.parse(match[1]);
const derivation = JSON.parse(fs.readFileSync(derivationPath, 'utf8'));
const familiesByComponent = new Map();
for (const [family, value] of Object.entries(derivation.platforms?.web?.family_rules || {})) {
  for (const component of value.components || []) {
    if (!familiesByComponent.has(component)) familiesByComponent.set(component, []);
    familiesByComponent.get(component).push(family);
  }
}
const requestedPlatform = option('--platform').toLowerCase();
const category = option('--category').toLowerCase();
const kind = option('--kind').toLowerCase();
const query = option('--query').trim().toLowerCase();
const includePending = process.argv.includes('--include-pending');
const limit = Math.max(1, Math.min(50, Number(option('--limit', '12')) || 12));

const validPlatforms = new Set(['', 'web']);
if (!validPlatforms.has(requestedPlatform)) {
  console.error(`当前 Skill 的 --platform 只支持 web，收到：${requestedPlatform}`);
  process.exit(1);
}
const platform = requestedPlatform;

const synonymGroups = [
  ['工作台', '看板', '仪表盘', 'dashboard', 'console', '总览', '运营首页'],
  ['指标', 'kpi', 'metric', '统计', '数据卡', '摘要'],
  ['趋势', '折线', '时序', '变化', 'trend', 'line'],
  ['长列表', '虚拟列表', '虚拟滚动', '分组吸顶', '粘性分组', '指定项定位', '指定分组定位', 'listy'],
  ['列表', '表格', '清单', '记录', 'table', 'list'],
  ['筛选', '过滤', '查询', '检索', 'filter', 'search'],
  ['下拉选择', '下拉', '枚举选择', '单选下拉', '多选下拉', 'select', 'combobox'],
  ['表单', '字段', '录入', '填写', 'form', 'formitem'],
  ['详情', '属性', '描述', '明细', 'description', 'detail'],
  ['页签', '标签页', 'tab', 'tabs', '系统内页签', '内容页签', '详情页签'],
  ['日期选择', '日期选择器', '日期范围', '时间选择', '日期', 'datepicker', 'date-picker', 'rangepicker', 'range-picker'],
  ['动态表情', '表情', '字符语义', '领域字符', 'character', '语义评分'],
  ['评分', '星级评分', '等级评价', 'rate', 'rating'],
  ['图片查看器', '图片预览', '多图预览', '预览器', 'image-viewer', 'previewgroup'],
  ['视频查看器', '视频预览', '视频播放器', '播放器', '视频播放', '播放列表', '字幕', 'video-viewer', 'video player', 'captions'],
  ['水印', '内容水印', '图片水印', 'watermark'],
  ['图片展示', '图片', '图像', 'image'],
  ['页面布局', '内容布局', '工作区布局', '工作区', 'page-layout', 'layout'],
  ['弹窗', '对话框', 'modal', 'dialog'],
  ['抽屉', '侧滑', 'drawer'],
  ['消息', '通知', '提醒', 'message', 'notification', 'toast'],
  ['错误', '异常', '失败', 'error', 'failure'],
  ['重试', '重新加载', 'retry', 'reload'],
  ['排行', '排名', 'top', 'ranking'],
  ['构成', '占比', '分布', 'composition', 'donut', 'pie'],
  ['流程', '进度', '阶段', 'workflow', 'progress', 'funnel'],
  ['事项', '任务', '待办', '工单', 'task', 'todo'],
  ['底部导航', '一级导航', '底部标签栏', '标签栏', 'tabbar', 'tab-bar'],
  ['导航栏', '顶部导航', '返回按钮', 'nav-bar', 'navbar', 'app-shell', '应用框架'],
  ['公告栏', '通告栏', 'noticebar', 'notice-bar'],
  ['网页端', '桌面端', '后台', 'web', 'desktop'],
  ['客服', '客户服务', '服务运营', 'customer service', 'support'],
  ['运营', '经营', '业务运行', 'operation', 'operations'],
  ['订单', '交易', '履约', 'order', 'fulfillment'],
  ['客户', '用户', '会员', 'customer', 'user'],
];

function flattenText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join(' ');
  if (typeof value === 'object') return Object.values(value).map(flattenText).join(' ');
  return '';
}

function searchableText(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const preferred = value.use_for || value.recommended_for || value.purpose || value.description || value.summary;
    if (preferred) return flattenText(preferred);
  }
  return flattenText(value);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(haystack, term) {
  if (!term) return false;
  if (/^[a-z0-9_.+-]+$/iu.test(term)) {
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`, 'iu').test(haystack);
  }
  return haystack.includes(term);
}

function runtimeRouting(item) {
  const raw = String(item.json || '').replaceAll('\\', '/').replace(/^\.\//, '');
  if (!raw) return {enabled: true};
  const jsonPath = path.resolve(skillRoot, 'references', raw);
  try {
    const spec = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const routing = spec.routing_status || {};
    const runtimeStatus = typeof spec.runtime_status === 'string' ? spec.runtime_status : spec.runtime_status?.status;
    const compatibilityAlias = spec.kind === 'compatibility-alias' || runtimeStatus === 'alias';
    const disabled = runtimeStatus === 'disabled'
      || compatibilityAlias
      || routing.runtime_default === false
      || routing.enabled_for_generation === false
      || routing.disabled_for_generation === true;
    return {
      enabled: !disabled,
      canonical: routing.canonical !== false,
      reason: routing.use_only_when || routing.reason || null,
      defaultPriority: Number(routing.default_priority) || 0,
    };
  } catch {
    return {enabled: true, defaultPriority: 0};
  }
}

function expandTerm(term) {
  const matched = synonymGroups.find(group => group.some(value => {
    const normalized = value.toLowerCase();
    return normalized === term || term.includes(normalized) || normalized.includes(term);
  }));
  return matched ? [...new Set([term, ...matched.map(value => value.toLowerCase())])] : [term];
}

const platformWords = platform === 'web' ? new Set(['网页端', '桌面端', '后台', 'web', 'desktop']) : new Set();
const terms = query.split(/\s+/).filter(term => term && !platformWords.has(term));
const termGroups = terms.map(expandTerm);
const complexDate = /日期范围|时间选择|组合提交|提交时机|业务预设|跨字段|表单校验|form/.test(query);
const numericComposition = /金额|百分比|单位|精度|数量步进|高精度/.test(query);
const semanticRating = /动态表情|表情|字符语义|领域字符|character|点赞|热度/.test(query);
const contentTabs = /内容页签|详情页签|详情页|业务内容分区|业务分区|badge|溢出菜单|未保存状态|未保存/.test(query);
const composedLayout = /workspace|工作区|页面高度链|页面内距|内容分带|单列布局|双列布局|滚动归属|详情编辑/.test(query);
const imageReview = /图片查看器|图片预览|多图预览|预览器|成组|缩放|旋转|全屏|下载权限/.test(query);
const videoViewerIntent = /视频查看器|视频预览|视频播放器|视频播放|播放列表|字幕|\bvideo-viewer\b|\bvideo player\b|\bcaptions\b/iu.test(query);
const watermarkIntent = /水印|内容水印|图片水印|\bwatermark\b/iu.test(query);
const requiredByIntent = new Map();
const requireComponent = (id, reason) => requiredByIntent.set(`web.${id}`, reason);
if (/下拉选择|下拉|枚举选择|单选下拉|多选下拉|\bselect\b|\bcombobox\b/iu.test(query)) requireComponent('select', '需求包含下拉或枚举选择');
if (/日期选择|日期范围|\bdatepicker\b|\bdate-picker\b|\brangepicker\b|\brange-picker\b/iu.test(query)) requireComponent('date-picker', '需求包含日期或日期范围选择');
if (/时间选择|\btimepicker\b|\btime-picker\b/iu.test(query)) requireComponent('time-picker', '需求包含时间选择');
if (/表单|字段录入|填写|\bform\b/iu.test(query)) {
  requireComponent('form', '需求包含表单任务');
  requireComponent('formitem', '表单需要统一字段结构与校验');
}
if (/查询|搜索|关键词|自由文本|\bsearch\b|\binput\b/iu.test(query)) requireComponent('input', '需求包含文本查询或输入');
if (!videoViewerIntent && /列表|表格|清单|\btable\b/iu.test(query)) {
  requireComponent('table', '需求包含结构化列表');
  requireComponent('pagination', '列表需要分页边界');
  requireComponent('toolbar-search', '列表需要查询与操作区');
}
if (/抽屉|侧滑|\bdrawer\b/iu.test(query)) requireComponent('drawer', '需求明确包含抽屉');
if (/弹窗|对话框|\bmodal\b|\bdialog\b/iu.test(query)) requireComponent('modal', '需求明确包含弹窗');
if (/按钮|查询|重置|新建|保存|取消|提交|批量|操作|\bbutton\b/iu.test(query)) requireComponent('button', '需求包含可执行命令，必须采用 Button');
if (/复选|全选|半选|已选|批量|\bcheckbox\b/iu.test(query)) requireComponent('checkbox', '需求包含复选、全选或批量选择');
if (/单选|优先级|\bradio\b/iu.test(query)) requireComponent('radio', '需求包含单选或优先级选择');
if (/加载|请求中|\bloading\b|\bspin\b/iu.test(query)) requireComponent('spin', '需求包含运行时加载状态');
if (/空状态|无结果|暂无数据|\bempty\b/iu.test(query)) requireComponent('empty', '需求包含运行时空状态');
if (/错误|失败|异常|\berror\b|\bfailure\b|\bresult\b/iu.test(query)) requireComponent('result', '需求包含失败结果与恢复路径');
if (videoViewerIntent) {
  requireComponent('video-viewer', '需求包含视频播放、预览、字幕或播放列表');
  requireComponent('modal', 'Video Viewer 使用 Modal 承担遮罩、焦点与滚动锁定');
  requireComponent('slider', 'Video Viewer 使用 Slider 承担进度和音量');
  requireComponent('button', 'Video Viewer 的播放、静音、字幕和关闭均使用 Button');
  requireComponent('tooltip', 'Video Viewer 的图标控制需要 Tooltip 名称提示');
  requireComponent('popover', 'Video Viewer 的音量和倍速设置使用 Popover');
  requireComponent('tabs', '多组视频使用 Tabs');
  requireComponent('listy', '播放列表使用 Listy/listbox 组合');
  requireComponent('spin', '媒体缓冲使用 Spin');
  requireComponent('empty', '空播放列表使用 Empty');
  requireComponent('result', '加载失败和重试使用 Result');
}
if (watermarkIntent) requireComponent('watermark', '需求明确包含内容或图片水印');

function conditionalCompositionAllowed(item) {
  const id = String(item.id || '').toLowerCase();
  const conditions = {
    'web.datepicker': complexDate,
    'web.number-input': numericComposition,
    'web.rating': semanticRating,
    'web.tab': contentTabs,
    'web.page-layout': composedLayout,
    'web.image-viewer': imageReview,
  };
  return !(id in conditions) || conditions[id];
}

function intentBoost(item) {
  const id = String(item.id || '').toLowerCase();
  let boost = 0;
  if (requiredByIntent.has(id)) boost += 240;
  const exact = (name) => id === `web.${name}`;
  const highPerformanceList = /长列表|虚拟列表|虚拟滚动|分组吸顶|粘性分组|指定项定位|指定分组定位|listy/.test(query);
  const shortList = /短列表|普通列表|轻量列表|静态列表/.test(query);
  if (highPerformanceList) {
    if (exact('listy')) boost += 140;
    if (exact('list')) boost -= 100;
  }
  if (shortList) {
    if (exact('list')) boost += 120;
    if (exact('listy')) boost -= 100;
  }
  if (/日期|datepicker|date-picker|rangepicker|range-picker|时间选择/.test(query)) {
    if (exact('date-picker')) boost += 80;
    if (exact('datepicker') && complexDate) boost += 58;
  }
  if (/评分|评价|rate|rating|表情|字符语义/.test(query)) {
    if (exact('rate')) boost += 80;
    if (exact('rating') && semanticRating) boost += 58;
  }
  if ((/页签|标签页|tabs?/.test(query) || contentTabs) && !/系统.*页签|内页签/.test(query)) {
    if (exact('tabs')) boost += 120;
    if (exact('tab') && contentTabs) boost += 58;
    if (exact('layout')) boost -= 40;
  }
  if (/页面布局|内容布局|工作区布局|工作区/.test(query) || composedLayout) {
    if (exact('layout')) boost += 120;
    if (exact('page-layout') && composedLayout) boost += 58;
    if (exact('app-shell') && composedLayout) boost += 46;
  }
  if (/图片|图像|image|预览/.test(query)) {
    if (exact('image')) boost += 80;
    if (exact('image-viewer') && imageReview) boost += 58;
  }
  if (videoViewerIntent) {
    if (exact('video-viewer')) boost += 420;
    if (/image-viewer|audio-viewer/.test(id)) boost -= 90;
    if (!requiredByIntent.has(id)) boost -= 100;
  }
  if (watermarkIntent) {
    if (exact('watermark')) boost += 320;
    if (!requiredByIntent.has(id)) boost -= 100;
  }
  if (/系统.*页签|内页签/.test(query) && /(?:^|\.)tab-bar$|app-shell/.test(id)) boost += 40;
  if (/顶部.*导航|主导航/.test(query) && /app-shell/.test(id)) boost += 60;
  if (/错误|异常|失败/.test(query) && /error-block|result|empty|alert/.test(id)) boost += 24;
  if (/重试|恢复|重新加载/.test(query) && /error-block|result|empty|alert|loading/.test(id)) boost += 18;
  if (/错误|异常|失败/.test(query) && /重试|恢复|重新加载/.test(query) && /error-block/.test(id)) boost += 32;
  if (/订单.*列表|列表.*订单/.test(query)) {
    if (platform === 'web' && /(?:^|\.)table$/.test(id)) boost += 30;
    else if (/(?:^|\.)list$/.test(id)) boost += 18;
    else if (/toolbar-search|pagination/.test(id)) boost += 12;
  }
  if (/任务.*列表|事项.*列表/.test(query) && /(?:^|\.)list$|filter|details-list/.test(id)) boost += 22;
  if (/详情|属性|明细/.test(query) && /descriptions|details-list|drawer/.test(id)) boost += 18;
  return boost;
}

const ranked = catalog.items.flatMap((item) => {
  if (item.id === 'web.app-shell') return [];
  const routing = runtimeRouting(item);
  if (!routing.enabled) return [];
  if (!conditionalCompositionAllowed(item)) return [];
  if (!includePending && !item.verified) return [];
  if (platform && item.platform !== platform) return [];
  if (category && item.category !== category) return [];
  if (kind && item.inventory_kind !== kind) return [];
  const identity = `${flattenText(item.id)} ${flattenText(item.component)} ${flattenText(item.title)}`.toLowerCase();
  const haystack = `${flattenText(item.search_text)} ${identity} ${searchableText(item.summary)} ${flattenText(item.category_label)}`.toLowerCase();
  const boost = intentBoost(item);
  let score = terms.length ? boost : 1;
  score += Math.min(12, Math.max(0, routing.defaultPriority / 10));
  const matchedTerms = [];
  termGroups.forEach((group, index) => {
    const original = terms[index];
    if (identity.includes(original)) {
      score += 8;
      matchedTerms.push(original);
      return;
    }
    const matchedAlias = group.find(alias => containsTerm(haystack, alias));
    if (matchedAlias) {
      score += matchedAlias === original ? 5 : 3;
      matchedTerms.push(original);
    }
  });
  if (terms.length && matchedTerms.length === 0 && boost <= 0) return [];
  if (score <= 0) return [];
  if (terms.length > 1 && matchedTerms.length === terms.length) score += 4;
  if (item.inventory_kind === 'official') score += 1;
  return [{item, score, matchedTerms}];
});

ranked.sort((left, right) => right.score - left.score
  || Number(requiredByIntent.has(String(right.item.id || '').toLowerCase())) - Number(requiredByIntent.has(String(left.item.id || '').toLowerCase()))
  || right.matchedTerms.length - left.matchedTerms.length
  || String(left.item.title).localeCompare(String(right.item.title), 'zh-CN'));

function skillRelative(value) {
  const normalized = String(value || '').replaceAll('\\', '/').replace(/^\.\//, '');
  return normalized ? `references/${normalized}` : '';
}

const results = ranked.slice(0, limit).map(({item, score, matchedTerms}) => ({
  id: item.id,
  title: item.title,
  summary: searchableText(item.summary),
  platform: item.platform,
  category: item.category,
  families: familiesByComponent.get(String(item.component || '').toLowerCase()) || familiesByComponent.get(String(item.id || '').replace(/^web\./u, '').toLowerCase()) || [],
  family_contract: 'references/component-family-contracts.md',
  inventory_kind: item.inventory_kind,
  composition_preset_id: null,
  preset_match_status: null,
  verified: item.verified,
  relevance_score: score,
  matched_terms: matchedTerms,
  required_by_intent: requiredByIntent.get(String(item.id || '').toLowerCase()) || null,
  unmatched_terms: terms.filter(term => !matchedTerms.includes(term)),
  match_ratio: terms.length ? Number((matchedTerms.length / terms.length).toFixed(2)) : 1,
  json: skillRelative(item.json),
  json_contracts: (item.json_contracts || [item.json]).map(skillRelative),
  html: skillRelative(item.html),
}));

console.log(JSON.stringify({
  filters: {
    requested_platform: requestedPlatform || null,
    catalog_platform: platform || null,
    category: category || null,
    kind: kind || null,
    query: query || null,
  },
  path_base: 'skill_root',
  fixed_sources: {
    application_shell: 'assets/web-d-starter.html',
    shell_state_contract: 'references/component-paradigms/ant-design-web/app-shell.json',
    page_composition: 'references/web-composition-contract.md',
    component_families: 'references/component-family-contracts.md',
  },
  required_component_ids: [...requiredByIntent.keys()],
  audit_components: [...requiredByIntent.keys()].map(id => id.replace(/^web\./u, '')),
  matching: '按明确需求信号、同义词和相关度返回已验证生成入口；多关键词允许返回部分命中的高相关候选。',
  returned: results.length,
  limit,
  results,
}, null, 2));
