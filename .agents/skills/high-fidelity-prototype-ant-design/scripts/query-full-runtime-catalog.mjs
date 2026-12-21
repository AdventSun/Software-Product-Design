#!/usr/bin/env node
import childProcess from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const valueOf = (flag, fallback = null) => {
  const index = args.indexOf(flag)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const platform = valueOf('--platform', 'web').toLowerCase()
const query = valueOf('--query', '').trim()
const kind = valueOf('--kind', null)
const limit = Number.parseInt(valueOf('--limit', platform === 'mobile' ? '40' : '12'), 10)
const includePending = args.includes('--include-pending')

if (platform === 'web') {
  const webScript = path.join(root, 'scripts', 'query-runtime-catalog.mjs')
  const webArgs = ['--platform', 'web', '--query', query, '--limit', String(limit)]
  const output = childProcess.execFileSync(process.execPath, [webScript, ...webArgs], { encoding: 'utf8' })
  process.stdout.write(output)
  process.exit(0)
}

if (platform !== 'mobile') {
  console.error(`不支持的平台: ${platform}`)
  process.exit(2)
}

const inventory = JSON.parse(fs.readFileSync(path.join(root, 'references', 'mobile-component-inventory.json'), 'utf8'))
const verified = new Set(inventory.verification?.verified_entries || [])
const officialItems = inventory.official || []
const compositionItems = inventory.compositions || []
const official = new Set(officialItems.map(item => item.id))
const compositions = new Set(compositionItems.map(item => item.id))
const aliases = new Map(inventory.aliases.map(item => [item.id, item.canonical]))
const canonical = [...official, ...compositions]
const metadata = new Map([...officialItems, ...compositionItems].map(item => [item.id, item]))
const familyOf = name => metadata.get(name)?.family || 'composition'
const titleOf = name => metadata.get(name)?.official_document_name || metadata.get(name)?.name || name.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
const normalizeSignal = value => value
  .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
  .toLowerCase()
  .replace(/[-_]+/gu, ' ')
  .replace(/\s+/gu, ' ')
  .trim()
const text = normalizeSignal(query)
const compactText = text.replace(/\s+/gu, '')
const queryTokens = new Set(text.split(/[\s,，;；]+/u).filter(Boolean))
const selected = new Map()

const add = (name, reason, score = 100) => {
  if (!canonical.includes(name)) return
  const current = selected.get(name)
  if (!current || score > current.score) selected.set(name, { name, reason, score })
}

const desktopOnly = /宽表|固定列|桌面分页|表格分页|分页器|鼠标悬停|桌面侧栏|批量列操作/iu.test(query)

if (!desktopOnly) {
  const exactNames = [...canonical, ...aliases.keys()].filter(name => {
    const normalizedName = normalizeSignal(name)
    const compactName = normalizedName.replace(/\s+/gu, '')
    return queryTokens.has(normalizedName) || text.includes(normalizedName) || compactText.includes(compactName)
  })
  exactNames.forEach(name => {
    if (aliases.has(name)) add(aliases.get(name), `Alias ${name}`, 500)
    else add(name, '组件名称命中', 420)
  })

  const intents = [
    [/按钮|提交|确认操作|主操作/iu, [['button', '动作入口']]],
    [/表单|信息填写|信息录入|资料录入|字段校验/iu, [['form', '表单任务'], ['form-list', '移动表单组合'], ['input', '文本录入']]],
    [/(?<!虚拟)(?<!密码)输入框|文本输入|关键词输入/iu, [['input', '文本录入']]],
    [/搜索|检索/iu, [['search-bar', '页面搜索']]],
    [/多行输入|文本域|备注说明/iu, [['text-area', '多行文本录入']]],
    [/数字键盘|自定义数字键盘/iu, [['number-keyboard', '受控数字面板']]],
    [/虚拟输入框|虚拟键盘输入/iu, [['virtual-input', '虚拟值与光标'], ['number-keyboard', '直接组合数字键盘']]],
    [/密码格|验证码格|固定长度密码|密码输入框/iu, [['passcode-input', '固定长度密码输入'], ['number-keyboard', '可选虚拟数字键盘']]],
    [/复选框|独立复选|布尔勾选/iu, [['checkbox', '独立多项选择']]],
    [/可勾选列表|勾选列表|列表多选|列表单选/iu, [['check-list', '连续选择列表']]],
    [/单选/iu, [['radio', '单项选择']]],
    [/开关|启用|停用/iu, [['switch', '二元状态']]],
    [/选择组|块状选择|选项块/iu, [['selector', '直接展示的选择组']]],
    [/评分|星级/iu, [['rate', '等级评价']]],
    [/分段控制|视图切换/iu, [['segmented', '紧凑单选切换']]],
    [/滑块|区间滑动/iu, [['slider', '连续值与区间选择']]],
    [/步进器|数量增减/iu, [['stepper', '数值步进输入']]],
    [/浮动气泡|悬浮辅助入口/iu, [['floating-bubble', '可拖动辅助入口']]],
    [/内嵌日期轮盘|日期轮盘视图/iu, [['date-picker-view', '内嵌日期轮盘']]],
    [/日期时间|时间选择|预约日期|日期字段|(?<!内嵌)日期轮盘/iu, [['date-picker', '日期时间轮盘']]],
    [/内嵌月历|连续月份|日历选择器视图/iu, [['calendar-picker-view', '内嵌连续月历']]],
    [/日期范围|月历选择|日历选择(?!器视图)/iu, [['calendar-picker', '日期或范围月历']]],
    [/单月日历|兼容日历/iu, [['calendar', '单月日历兼容']]],
    [/日期选择(?!器视图)/iu, [['date-picker', '轮盘日期'], ['calendar-picker', '月历日期']]],
    [/滚轮选择|轮盘选择|多列选择|普通选择器|类型选择|类别选择|服务类型|事项类型|(?<!级联)(?<!日期)(?<!日历)选择器/iu, [['picker', '结构化选择']]],
    [/内嵌级联轮盘|级联轮盘视图/iu, [['cascade-picker-view', '内嵌级联轮盘']]],
    [/(?<!内嵌)级联轮盘|地区轮盘/iu, [['cascade-picker', '弹出级联轮盘']]],
    [/内嵌级联列表|级联选择视图/iu, [['cascader-view', '内嵌逐层级联']]],
    [/(?<!内嵌)级联列表|逐层级联|层级列表选择/iu, [['cascader', '弹出逐层级联']]],
    [/地区选择|层级选择|级联选择(?!视图)/iu, [['cascade-picker', '轮盘层级选择'], ['cascader', '列表层级选择']]],
    [/(?:^|[\s,，])列表(?:$|[\s,，])|事项列表|记录列表|连续事项|联系人/iu, [['list', '连续列表']]],
    [/自动居中|内容自适应居中|短内容居中/iu, [['auto-center', '固有宽度自动居中']]],
    [/全局语言配置|局部语言配置|本地化配置|locale|组件图标槽/iu, [['config-provider', '组件配置作用域']]],
    [/分割线|分隔线|竖向分隔/iu, [['divider', '内容分隔']]],
    [/栅格布局|多列等分|跨列布局|二维网格/iu, [['grid', '栅格布局']]],
    [/间距组件|同组间距|排列间距|换行间距/iu, [['space', '同组内容间距']]],
    [/顶部导航(?:栏)?|标题栏|返回栏|页面导航栏|(?:^|[\s,，])导航栏(?:$|[\s,，])|nav\s*bar/iu, [['nav-bar', '顶部导航']]],
    [/底部标签栏|底部导航(?:栏)?|四个入口|主导航|一级导航|tab\s*bar/iu, [['tab-bar', '顶层导航'], ['safe-area', '底部安全区']]],
    [/(?<!胶囊)(?<!双层)页签|(?<!双层)标签页|内容标签|页面标签|同级切换/iu, [['tabs', '内容面板切换']]],
    [/安全区|系统边缘|刘海|手势区|safe\s*area/iu, [['safe-area', '设备安全区']]],
    [/(?<!纵向操作)弹窗|关键确认|对话框/iu, [['dialog', '关键决策'], ['mask', '浮层遮罩']]],
    [/Modal|纵向操作浮层/iu, [['modal', '纵向操作弹窗']]],
    [/背景蒙层|背景遮罩|页面遮罩/iu, [['mask', '背景隔离']]],
    [/居中弹层|中心弹窗|居中浮层/iu, [['center-popup', '居中自定义内容']]],
    [/(?<!居中)(?<!中心)弹出层|(?<!居中)(?<!中心)弹层|底部弹层|底部弹出层|侧边弹层|筛选面板|轻量任务|popup/iu, [['popup', '边缘浮层']]],
    [/操作列表|更多操作/iu, [['action-sheet', '短操作集']]],
    [/短时反馈|轻提示|操作成功|成功提示|失败提示|结果提示/iu, [['toast', '短时结果']]],
    [/兼容空状态|Empty/iu, [['empty', '简单空状态兼容']]],
    [/可恢复空状态|异常状态/iu, [['error-block', '可恢复状态反馈']]],
    [/空数据|暂无内容|(?<!兼容)(?<!可恢复)空状态/iu, [['empty', '简单空状态'], ['error-block', '可恢复空状态']]],
    [/通告栏|公告栏|持续通知/iu, [['notice-bar', '页面内持续通告']]],
    [/气泡菜单|锚定菜单|Popover/iu, [['popover', '锚定低频功能']]],
    [/下拉筛选|下拉菜单|顶部筛选栏/iu, [['dropdown', '页面顶部下拉筛选']]],
    [/点状加载|行内加载|加载中省略/iu, [['dot-loading', '行内轻量等待']]],
    [/转圈加载|局部加载|加载图标/iu, [['spin-loading', '独立局部等待']]],
    [/骨架|结构占位/iu, [['skeleton', '结构加载占位']]],
    [/(?<!点状)(?<!行内)(?<!转圈)(?<!局部)加载/iu, [['skeleton', '结构加载骨架'], ['spin-loading', '局部加载指示']]],
    [/图片上传|照片上传/iu, [['image-uploader', '图片上传']]],
    [/签名|手写/iu, [['signature', '签名组合']]],
    [/下拉刷新/iu, [['pull-to-refresh', '刷新手势']]],
    [/无限加载|继续加载/iu, [['infinite-scroll', '连续加载']]],
    [/多级栏目|逐级进入|栏目返回/iu, [['hierarchy-navigation', '多级栏目与返回状态']]],
    [/任务进度|暂停.*重试|进度结果/iu, [['task-progress', '任务进度状态流']]],
    [/联合选择|选择表单|单选.*多选/iu, [['selection-form', '选择与联合校验']]],
    [/分步数量|数量.*阶段/iu, [['quantity-step-workflow', '数量分步流程']]],
    [/轮播.*行操作|手势.*列表操作/iu, [['gesture-content-actions', '手势区域与操作恢复']]],
    [/事件时间线|物流轨迹|审批记录/iu, [['event-timeline', '已发生事件顺序']]],
    [/普通附件|PDF上传|Office上传|压缩包上传/iu, [['attachment-uploader', '普通附件上传']]],
    [/媒体预览|图片全屏|保存图片|分享图片/iu, [['media-preview', '媒体查看与业务动作']]],
    [/移动应用框架|移动应用外壳|多页面移动应用/iu, [['app-shell', 'Mobile C应用框架']]],
    [/附件上传|文件上传|文档上传/iu, [['attachment-uploader', '普通附件上传']]],
    [/个人头像|用户头像|人员头像|头像展示/iu, [['avatar', '身份头像']]],
    [/消息角标|未读数|红点提醒/iu, [['badge', '数量或红点徽标']]],
    [/胶囊下拉|胶囊筛选条件|紧凑下拉条件/iu, [['capsule-dropdown', '胶囊内容与下拉条件组合']]],
    [/胶囊页签|胶囊标签页/iu, [['capsule-tabs', '紧凑胶囊切换']]],
    [/信息卡片|内容卡片|摘要卡片/iu, [['card', '内容分组卡片']]],
    [/折叠面板|展开收起分组|可折叠内容/iu, [['collapse', '折叠内容分组']]],
    [/详情字段列表|只读详情|字段详情|列表详情|任务详情|事项详情|记录详情|详情页面/iu, [['details-list', '结构化详情组合']]],
    [/长文本省略|多行省略|展开全文/iu, [['ellipsis', '文本截断与展开']]],
    [/筛选条件|条件筛选|高级筛选/iu, [['filter', '移动筛选组合']]],
    [/可拖拽浮动面板|半屏浮动面板|浮动抽屉/iu, [['floating-panel', '可拖动高度面板']]],
    [/页面页脚|底部帮助链接|版本信息页脚/iu, [['footer', '页面补充信息']]],
    [/图片展示|缩略图|图片加载状态/iu, [['image', '图片内容']]],
    [/图片沉浸预览|图片查看器|单图预览|多图预览/iu, [['image-viewer', '沉浸图片查看']]],
    [/字母索引栏|通讯录索引条|侧边字母索引/iu, [['index-bar', '字母分组索引']]],
    [/联系人索引选择|地区索引选择|索引筛选列表/iu, [['index-selector', '搜索与索引选择组合']]],
    [/双层标签页|复杂标签页|标题描述标签页/iu, [['jumbo-tabs', '双层文字标签切换']]],
    [/轮播分页符|分页指示点|页码指示器/iu, [['page-indicator', '当前位置指示']]],
    [/安全密码输入|登录密码与验证码|密码录入流程/iu, [['password-input', '密码输入组合']]],
    [/线性进度条|条形进度|百分比进度条/iu, [['progress-bar', '线性进度表达']]],
    [/环形进度|圆形进度|进度圆环/iu, [['progress-circle', '环形进度表达']]],
    [/操作结果状态|状态结果|操作结果$/iu, [['result', '局部结果反馈']]],
    [/完成结果页面|结果详情页|操作完成页/iu, [['result-page', '完整结果页面']]],
    [/横向滚动两侧遮罩|滚动边缘提示|内容溢出遮罩/iu, [['scroll-mask', '滚动方向提示']]],
    [/侧边分类导航|侧栏分类切换|纵向分类菜单/iu, [['side-bar', '侧边分类导航']]],
    [/流程步骤条|办理步骤|步骤进度/iu, [['steps', '流程步骤']]],
    [/列表滑动操作|侧滑操作|左滑删除/iu, [['swipe-action', '列表行滑动操作']]],
    [/图片轮播|横幅轮播|走马灯/iu, [['swiper', '内容轮播']]],
    [/状态标签|分类标签|可点击标签/iu, [['tag', '轻量标签']]],
    [/树形选择|多列树选择|层级树选择/iu, [['tree-select', '树形层级选择']]],
    [/页面水印|内容水印|防扩散水印/iu, [['water-mark', '内容水印']]],
  ]

  intents.forEach(([pattern, matches]) => {
    if (!pattern.test(text)) return
    matches.forEach(([name, reason], index) => add(name, reason, 320 - index))
  })
}

const dependencyQueue = [...selected.values()]
for (let index = 0; index < dependencyQueue.length; index += 1) {
  const source = dependencyQueue[index]
  const contractPath = path.join(root, 'references', 'component-paradigms', 'ant-design-mobile', `${source.name}.json`)
  if (!fs.existsSync(contractPath)) continue
  let contract
  try {
    contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'))
  } catch {
    continue
  }
  for (const id of contract.required_component_ids || []) {
    const match = /^mobile\.(.+)$/u.exec(id)
    const name = match?.[1]
    if (!name || name === source.name || !canonical.includes(name)) continue
    const existed = selected.has(name)
    add(name, `依赖于 mobile.${source.name}`, Math.max(1, source.score - 1))
    if (!existed && selected.has(name)) dependencyQueue.push(selected.get(name))
  }
}

const aliasMatches = inventory.aliases.filter(alias => {
  const normalizedAlias = normalizeSignal(alias.id)
  const compactAlias = normalizedAlias.replace(/\s+/gu, '')
  return queryTokens.has(normalizedAlias) || text.includes(normalizedAlias) || compactText.includes(compactAlias)
})
const selectedRows = [...selected.values()]
  .filter(item => includePending || verified.has(item.name))
  .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name, 'en'))
  .slice(0, Number.isFinite(limit) ? limit : 12)

const requiredNames = [...new Set(selectedRows.map(item => item.name))]
const fixedComponentIds = ['mobile.app-shell', 'mobile.nav-bar', 'mobile.tab-bar', 'mobile.safe-area']
const fixedAuditComponents = fixedComponentIds.map(id => id.replace(/^mobile\./u, ''))
const allRequiredComponentIds = [...new Set([...fixedComponentIds, ...requiredNames.map(name => `mobile.${name}`)])]
const allAuditComponents = allRequiredComponentIds.map(id => id.replace(/^mobile\./u, ''))
const canonicalResults = selectedRows.map(item => ({
  id: `mobile.${item.name}`,
  title: titleOf(item.name),
  summary: item.reason,
  platform: 'mobile',
  category: familyOf(item.name),
  inventory_kind: official.has(item.name) ? 'official' : 'composition',
  verified: verified.has(item.name),
  routing_status: verified.has(item.name) ? 'verified' : 'pending',
  relevance_score: item.score,
  json: `references/component-paradigms/ant-design-mobile/${item.name}.json`,
  html: `references/component-paradigms/ant-design-mobile/${item.name}.html`,
}))

const aliasResults = aliasMatches.map(alias => ({
  id: `mobile.${alias.id}`,
  title: alias.id,
  platform: 'mobile',
  category: 'alias',
  inventory_kind: 'alias',
  verified: verified.has(alias.canonical),
  routing_status: 'alias',
  alias_of: `mobile.${alias.canonical}`,
  json: null,
  html: null,
}))

const plan = {
  filters: { requested_platform: 'mobile', catalog_platform: 'mobile', kind, query, include_pending: includePending },
  path_base: 'skill_root',
  fixed_sources: {
    design_system: 'references/design-system-contract.json#/platforms/mobile',
    platform_contract: 'references/mobile-c-platform-contract.json',
    platform_preview: 'references/mobile-c-platform-contract.html',
    page_composition: 'references/mobile-page-composition-contract.md',
    page_composition_machine: 'references/mobile-page-composition-contract.json',
    page_starter: 'assets/mobile-c-starter.html',
    component_families: 'references/mobile-component-family-contracts.md',
    component_adoption: 'references/mobile-component-adoption-contract.md',
  },
  fixed_component_ids: fixedComponentIds,
  fixed_audit_components: fixedAuditComponents,
  required_component_ids: requiredNames.map(name => `mobile.${name}`),
  audit_components: requiredNames,
  all_required_component_ids: allRequiredComponentIds,
  all_audit_components: allAuditComponents,
  matching: '按明确Mobile需求信号、canonical名称和轻量Alias生成组件读取计划。',
  returned: canonicalResults.length + aliasResults.length,
  limit,
  results: [...aliasResults, ...canonicalResults],
}

console.log(JSON.stringify(plan, null, 2))
