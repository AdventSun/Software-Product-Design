#!/usr/bin/env node
import childProcess from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const webQuery = path.join(root, 'scripts', 'query-runtime-catalog.mjs')
const fullQuery = path.join(root, 'scripts', 'query-full-runtime-catalog.mjs')
const issues = []

const run = (script, args) => JSON.parse(childProcess.execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }))
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)

const webArgs = ['--platform', 'web', '--query', '列表 表单 下拉选择 日期选择 弹窗', '--limit', '12']
const webDirect = run(webQuery, webArgs)
const webFull = run(fullQuery, webArgs)
if (!same(webDirect, webFull)) issues.push('web-routing-output-changed')

const mobileForm = run(fullQuery, ['--platform', 'mobile', '--query', '移动表单 输入 校验', '--include-pending', '--limit', '8'])
for (const source of ['page_composition', 'page_composition_machine', 'page_starter']) {
  if (!mobileForm.fixed_sources?.[source]) issues.push(`mobile-fixed-source-missing:${source}`)
}
for (const id of ['mobile.form', 'mobile.form-list', 'mobile.input']) {
  if (!mobileForm.required_component_ids.includes(id)) issues.push(`mobile-positive-missing:${id}`)
}

const commonTerms = [
  ['安全区', ['mobile.safe-area']],
  ['表单', ['mobile.form', 'mobile.button', 'mobile.form-list', 'mobile.input', 'mobile.list']],
  ['页签', ['mobile.tabs']],
  ['弹出层', ['mobile.popup']],
  ['导航栏', ['mobile.nav-bar']],
  ['底部标签栏', ['mobile.tab-bar', 'mobile.safe-area']],
  ['手机安全区', ['mobile.safe-area']],
  ['移动端表单', ['mobile.form', 'mobile.button', 'mobile.form-list', 'mobile.input', 'mobile.list']],
  ['页面页签', ['mobile.tabs']],
  ['底部弹出层', ['mobile.popup']],
  ['顶部导航栏', ['mobile.nav-bar']],
  ['底部主导航', ['mobile.tab-bar', 'mobile.safe-area']],
  ['nav bar', ['mobile.nav-bar']],
  ['nav-bar', ['mobile.nav-bar']],
  ['NavBar', ['mobile.nav-bar']],
  ['safe area', ['mobile.safe-area']],
  ['safe-area', ['mobile.safe-area']],
  ['SafeArea', ['mobile.safe-area']],
  ['tab bar', ['mobile.tab-bar', 'mobile.safe-area']],
  ['tab-bar', ['mobile.tab-bar', 'mobile.safe-area']],
  ['TabBar', ['mobile.tab-bar', 'mobile.safe-area']],
  ['信息录入', ['mobile.form', 'mobile.button', 'mobile.form-list', 'mobile.input', 'mobile.list']],
  ['自动居中', ['mobile.auto-center']],
  ['全局语言配置', ['mobile.config-provider']],
  ['分割线', ['mobile.divider']],
  ['栅格布局', ['mobile.grid']],
  ['间距组件', ['mobile.space']],
  ['复选框', ['mobile.checkbox']],
  ['单选框', ['mobile.radio']],
  ['开关设置', ['mobile.switch']],
  ['选择组', ['mobile.selector']],
  ['可勾选列表', ['mobile.check-list']],
  ['评分', ['mobile.rate']],
  ['分段控制', ['mobile.segmented']],
  ['滑块', ['mobile.slider']],
  ['步进器', ['mobile.stepper']],
  ['浮动气泡', ['mobile.floating-bubble']],
  ['搜索', ['mobile.search-bar']],
  ['文本域', ['mobile.text-area']],
  ['数字键盘', ['mobile.number-keyboard']],
  ['虚拟键盘输入', ['mobile.virtual-input', 'mobile.number-keyboard']],
  ['密码格', ['mobile.passcode-input', 'mobile.number-keyboard']],
  ['轮盘选择', ['mobile.picker', 'mobile.picker-view']],
  ['内嵌级联轮盘', ['mobile.cascade-picker-view']],
  ['级联轮盘', ['mobile.cascade-picker', 'mobile.picker-view']],
  ['内嵌级联列表', ['mobile.cascader-view', 'mobile.check-list', 'mobile.tabs']],
  ['级联列表', ['mobile.cascader', 'mobile.cascader-view', 'mobile.check-list', 'mobile.tabs']],
  ['日期时间', ['mobile.date-picker', 'mobile.picker', 'mobile.picker-view']],
  ['内嵌日期轮盘', ['mobile.date-picker-view']],
  ['日期范围', ['mobile.calendar-picker', 'mobile.button', 'mobile.calendar-picker-view', 'mobile.divider', 'mobile.popup']],
  ['内嵌月历', ['mobile.calendar-picker-view']],
  ['单月日历', ['mobile.calendar']],
  ['背景蒙层', ['mobile.mask']],
  ['居中弹层', ['mobile.center-popup', 'mobile.mask']],
  ['对话框', ['mobile.dialog', 'mobile.auto-center', 'mobile.button', 'mobile.center-popup', 'mobile.mask']],
  ['更多操作', ['mobile.action-sheet', 'mobile.popup', 'mobile.safe-area']],
  ['轻提示', ['mobile.toast', 'mobile.mask']],
  ['点状加载', ['mobile.dot-loading']],
  ['转圈加载', ['mobile.spin-loading']],
  ['骨架', ['mobile.skeleton']],
  ['Loading兼容', ['mobile.loading', 'mobile.dot-loading']],
  ['兼容空状态', ['mobile.empty']],
  ['可恢复空状态', ['mobile.error-block']],
  ['通告栏', ['mobile.notice-bar']],
  ['气泡菜单', ['mobile.popover']],
  ['下拉筛选', ['mobile.dropdown', 'mobile.popup']],
  ['纵向操作浮层', ['mobile.modal', 'mobile.button', 'mobile.center-popup', 'mobile.mask']],
  ['移动应用框架', ['mobile.app-shell', 'mobile.nav-bar', 'mobile.safe-area', 'mobile.tab-bar', 'mobile.tabs']],
  ['PDF附件上传', ['mobile.attachment-uploader', 'mobile.button', 'mobile.image-uploader', 'mobile.list', 'mobile.grid', 'mobile.image', 'mobile.image-viewer', 'mobile.space', 'mobile.spin-loading', 'mobile.mask', 'mobile.safe-area']],
  ['用户头像', ['mobile.avatar']],
  ['消息角标', ['mobile.badge']],
  ['胶囊下拉条件', ['mobile.capsule-dropdown', 'mobile.capsule-tabs', 'mobile.dropdown', 'mobile.popup', 'mobile.scroll-mask']],
  ['胶囊页签', ['mobile.capsule-tabs', 'mobile.scroll-mask']],
  ['信息卡片', ['mobile.card']],
  ['折叠面板', ['mobile.collapse']],
  ['详情字段列表', ['mobile.details-list', 'mobile.card', 'mobile.list']],
  ['长文本省略', ['mobile.ellipsis']],
  ['移动筛选条件', ['mobile.filter', 'mobile.dropdown', 'mobile.popup', 'mobile.selector']],
  ['可拖拽浮动面板', ['mobile.floating-panel']],
  ['页面页脚', ['mobile.footer', 'mobile.divider']],
  ['图片展示', ['mobile.image']],
  ['图片沉浸预览', ['mobile.image-viewer', 'mobile.button', 'mobile.mask', 'mobile.safe-area']],
  ['字母索引栏', ['mobile.index-bar']],
  ['联系人索引选择', ['mobile.index-selector', 'mobile.list', 'mobile.index-bar', 'mobile.search-bar']],
  ['双层标签页', ['mobile.jumbo-tabs', 'mobile.scroll-mask']],
  ['轮播分页符', ['mobile.page-indicator']],
  ['安全密码输入', ['mobile.password-input', 'mobile.input', 'mobile.number-keyboard', 'mobile.passcode-input', 'mobile.virtual-input']],
  ['线性进度条', ['mobile.progress-bar', 'mobile.spin-loading']],
  ['环形进度', ['mobile.progress-circle']],
  ['操作结果状态', ['mobile.result']],
  ['完成结果页面', ['mobile.result-page', 'mobile.button', 'mobile.card']],
  ['横向滚动两侧遮罩', ['mobile.scroll-mask']],
  ['侧边分类导航', ['mobile.side-bar', 'mobile.badge']],
  ['流程步骤条', ['mobile.steps']],
  ['列表滑动操作', ['mobile.swipe-action', 'mobile.button', 'mobile.dialog', 'mobile.auto-center', 'mobile.center-popup', 'mobile.mask']],
  ['图片轮播', ['mobile.swiper', 'mobile.page-indicator']],
  ['状态标签', ['mobile.tag']],
  ['树形选择', ['mobile.tree-select']],
  ['页面水印', ['mobile.water-mark']],
  ['审批记录', ['mobile.event-timeline', 'mobile.infinite-scroll', 'mobile.list', 'mobile.steps', 'mobile.button', 'mobile.dot-loading', 'mobile.search-bar', 'mobile.tabs']],
  ['手势列表操作', ['mobile.gesture-content-actions', 'mobile.swipe-action', 'mobile.swiper', 'mobile.button', 'mobile.dialog', 'mobile.page-indicator', 'mobile.auto-center', 'mobile.center-popup', 'mobile.mask']],
  ['多级栏目', ['mobile.hierarchy-navigation', 'mobile.list', 'mobile.nav-bar', 'mobile.safe-area']],
  ['无限加载', ['mobile.infinite-scroll', 'mobile.skeleton', 'mobile.button', 'mobile.dot-loading', 'mobile.list', 'mobile.search-bar', 'mobile.spin-loading', 'mobile.tabs']],
  ['媒体预览', ['mobile.media-preview', 'mobile.action-sheet', 'mobile.image', 'mobile.image-viewer', 'mobile.button', 'mobile.mask', 'mobile.popup', 'mobile.safe-area']],
  ['下拉刷新', ['mobile.pull-to-refresh']],
  ['分步数量流程', ['mobile.quantity-step-workflow', 'mobile.stepper', 'mobile.steps']],
  ['联合选择表单', ['mobile.form', 'mobile.selection-form', 'mobile.button', 'mobile.check-list', 'mobile.checkbox', 'mobile.form-list', 'mobile.input', 'mobile.radio', 'mobile.list']],
  ['手写签名', ['mobile.signature', 'mobile.button', 'mobile.safe-area']],
  ['任务进度', ['mobile.task-progress', 'mobile.button', 'mobile.progress-bar', 'mobile.progress-circle', 'mobile.result', 'mobile.spin-loading']],
]
const commonTermResults = commonTerms.map(([query, expected]) => {
  const result = run(fullQuery, ['--platform', 'mobile', '--query', query, '--include-pending', '--limit', '20'])
  const missing = expected.filter(id => !result.required_component_ids.includes(id))
  const extra = result.required_component_ids.filter(id => !expected.includes(id))
  if (result.returned === 0 || missing.length || extra.length) issues.push(`mobile-common-route-mismatch:${query}:missing=${missing.join(',')}:extra=${extra.join(',')}`)
  return { query, expected, actual: result.required_component_ids }
})

const mobileScenario = run(fullQuery, [
  '--platform',
  'mobile',
  '--query',
  '移动端服务申请管理，页面包含顶部导航、待办和已完成标签页、关键词搜索、筛选条件、事项列表；新建申请打开表单，包含联系人、服务类型、预约日期和附件上传；提交校验并显示成功提示；列表详情可打开更多操作',
])
const mobileScenarioRequired = [
  'mobile.action-sheet',
  'mobile.attachment-uploader',
  'mobile.button',
  'mobile.date-picker',
  'mobile.details-list',
  'mobile.filter',
  'mobile.form',
  'mobile.list',
  'mobile.nav-bar',
  'mobile.picker',
  'mobile.search-bar',
  'mobile.tabs',
  'mobile.toast',
]
const mobileScenarioMissing = mobileScenarioRequired.filter(id => !mobileScenario.required_component_ids.includes(id))
if (mobileScenarioMissing.length) issues.push(`mobile-real-demand-route-missing:${mobileScenarioMissing.join(',')}`)
const mobileFixedExpected = ['mobile.app-shell', 'mobile.nav-bar', 'mobile.tab-bar', 'mobile.safe-area']
const mobileFixedMissing = mobileFixedExpected.filter(id => !mobileScenario.fixed_component_ids?.includes(id) || !mobileScenario.all_required_component_ids?.includes(id))
if (mobileFixedMissing.length) issues.push(`mobile-fixed-component-route-missing:${mobileFixedMissing.join(',')}`)

const alias = run(fullQuery, ['--platform', 'mobile', '--query', 'noticebar tabbar navbar textellipsis radio-checkbox stepper-steps swipe', '--include-pending'])
for (const [aliasId, canonical] of [
  ['mobile.noticebar', 'mobile.notice-bar'],
  ['mobile.tabbar', 'mobile.tab-bar'],
  ['mobile.navbar', 'mobile.nav-bar'],
  ['mobile.textellipsis', 'mobile.ellipsis'],
  ['mobile.radio-checkbox', 'mobile.selection-form'],
  ['mobile.stepper-steps', 'mobile.quantity-step-workflow'],
  ['mobile.swipe', 'mobile.gesture-content-actions'],
]) {
  const item = alias.results.find(result => result.id === aliasId)
  if (!item || item.alias_of !== canonical || item.json !== null || item.html !== null) issues.push(`invalid-alias:${aliasId}`)
  if (!alias.required_component_ids.includes(canonical)) issues.push(`alias-canonical-missing:${canonical}`)
}

const negative = run(fullQuery, ['--platform', 'mobile', '--query', '桌面宽表 固定列 分页 鼠标悬停', '--include-pending'])
if (negative.returned !== 0 || negative.required_component_ids.length !== 0) issues.push('mobile-negative-route-not-empty')

const report = {
  schema_version: '1.0.0',
  status: issues.length ? 'failed' : 'passed',
  checks: {
    web_parity: same(webDirect, webFull),
    mobile_positive: mobileForm.required_component_ids,
    mobile_common_terms: commonTermResults,
    mobile_real_demand: {
      required: mobileScenarioRequired,
      actual: mobileScenario.required_component_ids,
      missing: mobileScenarioMissing,
      fixed: mobileScenario.fixed_component_ids,
      all_required: mobileScenario.all_required_component_ids,
      fixed_missing: mobileFixedMissing,
    },
    aliases: alias.results.filter(item => item.inventory_kind === 'alias').map(item => ({ id: item.id, alias_of: item.alias_of })),
    mobile_negative_count: negative.returned,
  },
  issues,
}

console.log(JSON.stringify(report, null, 2))
if (issues.length) process.exit(1)
