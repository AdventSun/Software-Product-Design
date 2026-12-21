#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const references = path.join(root, 'references')
const componentRoot = path.join(references, 'component-paradigms', 'ant-design-mobile')
const inventory = JSON.parse(fs.readFileSync(path.join(references, 'mobile-component-inventory.json'), 'utf8'))
const canonical = [
  ...inventory.official.map(item => ({ ...item, inventory_kind: 'official' })),
  ...inventory.compositions.map(item => ({ ...item, inventory_kind: 'composition' })),
]

const textOf = value => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join('；')
  if (value && typeof value === 'object') return Object.values(value).map(textOf).filter(Boolean).join('；')
  return ''
}

const items = canonical.map(item => {
  const jsonPath = path.join(componentRoot, `${item.id}.json`)
  const htmlPath = path.join(componentRoot, `${item.id}.html`)
  if (!fs.existsSync(jsonPath) || !fs.existsSync(htmlPath)) throw new Error(`缺少Mobile组件文件对：${item.id}`)
  const contract = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  return {
    id: `mobile.${item.id}`,
    canonical_id: item.id,
    title: contract.name,
    summary: textOf(contract.purpose),
    family: contract.family,
    inventory_kind: item.inventory_kind,
    stability: contract.stability,
    verified: inventory.verification.verified_entries.includes(item.id),
    json: `./component-paradigms/ant-design-mobile/${item.id}.json`,
    html: `./component-paradigms/ant-design-mobile/${item.id}.html`,
    required_component_ids: contract.required_component_ids || [],
    specimen_groups: contract.specimen_groups?.length || 0,
    minimum_specimens: Number(contract.html_audit_profile?.minimum_specimens || 0),
    required_variants: contract.required_variants?.length || 0,
    required_states: contract.required_states?.length || 0,
    interaction_entries: contract.interaction_entry_points?.length || 0,
  }
})

const aliases = inventory.aliases.map(alias => ({
  id: `mobile.${alias.id}`,
  alias_of: `mobile.${alias.canonical}`,
  inventory_kind: 'alias',
  verified: inventory.verification.verified_entries.includes(alias.canonical),
}))

const catalog = {
  schema_version: '1.0.0',
  platform: 'mobile',
  library: 'Ant Design Mobile 5.42.3',
  design: 'Mobile C',
  counts: inventory.counts,
  items,
  aliases,
}

const data = `window.ANT_MOBILE_COMPONENT_CATALOG = ${JSON.stringify(catalog, null, 2)};\n`
fs.writeFileSync(path.join(references, 'mobile-component-catalog-data.js'), data, 'utf8')

const familyLabels = {
  'foundation-layout': '基础与布局',
  navigation: '导航',
  action: '操作',
  'data-entry': '数据录入',
  selection: '选择',
  'data-display': '数据展示',
  'feedback-overlay': '反馈与浮层',
  'gesture-media': '手势与媒体',
  composition: '组合范式',
  'platform-shell': '平台框架',
}
const families = [...new Set(items.map(item => item.family))]
const markdownRows = families.flatMap(family => {
  const heading = `\n## ${familyLabels[family] || family}\n\n| 组件 | 类型 | JSON | HTML | 实物 / 状态 |\n| --- | --- | --- | --- | --- |`
  const rows = items.filter(item => item.family === family).map(item => `| ${item.title} | ${item.inventory_kind} | \`${item.json.slice(2)}\` | \`${item.html.slice(2)}\` | ${item.minimum_specimens} / ${item.required_states} |`)
  return [heading, ...rows]
})
const markdown = `# Ant Design Mobile 组件目录\n\n本索引覆盖 ${items.length} 个 canonical 组件和 ${aliases.length} 个 Alias。生成原型时优先运行：\n\n\`\`\`bash\nnode scripts/query-full-runtime-catalog.mjs --platform mobile --query "需求关键词"\n\`\`\`\n\n查询结果直接给出当前任务需要读取的 JSON、HTML、组件依赖与审计参数。只有查询无法定位时才查看本索引。\n${markdownRows.join('\n')}\n\n## Alias\n\n| 入口 | canonical |\n| --- | --- |\n${aliases.map(alias => `| \`${alias.id}\` | \`${alias.alias_of}\` |`).join('\n')}\n`
fs.writeFileSync(path.join(references, 'mobile-component-catalog-index.md'), markdown, 'utf8')

const embedded = JSON.stringify(catalog).replaceAll('<', '\\u003c')
const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Ant Design Mobile 组件目录</title>
  <style>
    :root{--canvas:#F6F8FB;--surface:#FFFFFF;--strong:#172033;--text:#2B3447;--secondary:#5F697C;--border:#E3E8EF;--divider:#E9EDF3;--primary:#376FE6;--primary-soft:#EEF4FF;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif}
    *{box-sizing:border-box}body{margin:0;background:var(--canvas);color:var(--text);font-size:14px;line-height:22px;letter-spacing:0}.app{min-height:100vh;display:grid;grid-template-rows:56px minmax(0,1fr)}header{display:flex;align-items:center;gap:16px;padding:0 20px;border-bottom:1px solid var(--border);background:var(--surface)}h1{margin:0;color:var(--strong);font-size:18px;line-height:26px}.summary{color:var(--secondary);font-size:12px}.workspace{min-height:0;display:grid;grid-template-columns:360px minmax(0,1fr)}aside{min-height:0;display:grid;grid-template-rows:auto auto minmax(0,1fr);border-right:1px solid var(--border);background:var(--surface)}.search{padding:12px}.search input{width:100%;height:36px;padding:0 12px;border:1px solid #C9D2DE;border-radius:4px;background:var(--surface);color:var(--text);font:inherit}.search input:focus-visible,.entry:focus-visible,.open-link:focus-visible{outline:2px solid var(--primary);outline-offset:2px}.filters{display:flex;gap:6px;overflow-x:auto;padding:0 12px 10px}.filter{flex:none;min-height:32px;padding:0 10px;border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--secondary);font:inherit;font-size:12px;cursor:pointer}.filter[aria-pressed="true"]{border-color:var(--primary);background:var(--primary-soft);color:var(--primary)}.list{min-height:0;overflow:auto;border-top:1px solid var(--divider)}.entry{display:grid;width:100%;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:10px 12px;border:0;border-bottom:1px solid var(--divider);background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}.entry[aria-current="true"]{box-shadow:inset 3px 0 var(--primary);background:var(--primary-soft)}.entry strong{display:block;color:var(--strong)}.entry small{display:block;color:var(--secondary);font-size:12px}.metrics{align-self:center;color:var(--secondary);font-size:12px;white-space:nowrap}.preview{min-width:0;min-height:0;display:grid;grid-template-rows:44px minmax(0,1fr)}.preview-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 16px;border-bottom:1px solid var(--border);background:var(--surface)}.preview-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--strong);font-weight:600}.open-link{color:var(--primary);text-decoration:none}.preview iframe{width:100%;height:100%;border:0;background:var(--canvas)}.empty{padding:24px;color:var(--secondary)}@media(max-width:760px){.app{grid-template-rows:auto auto}.workspace{grid-template-columns:1fr;grid-template-rows:420px minmax(600px,1fr)}header{padding:12px 16px;align-items:flex-start;flex-direction:column;gap:2px}aside{border-right:0;border-bottom:1px solid var(--border)}.preview{min-height:640px}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}
  </style>
</head>
<body>
  <main class="app">
    <header><h1>Ant Design Mobile 组件目录</h1><span class="summary">${items.length} 个 canonical · ${aliases.length} 个 Alias · Mobile C</span></header>
    <div class="workspace">
      <aside>
        <div class="search"><input id="search" type="search" placeholder="搜索组件、能力或职责" aria-label="搜索组件"></div>
        <div class="filters" id="filters" aria-label="组件分类"></div>
        <div class="list" id="list" aria-live="polite"></div>
      </aside>
      <section class="preview" aria-label="组件预览">
        <div class="preview-bar"><span class="preview-title" id="preview-title">选择组件</span><a class="open-link" id="open-link" href="#" target="_blank" rel="noopener">新窗口打开</a></div>
        <iframe id="preview-frame" title="组件实物预览"></iframe>
      </section>
    </div>
  </main>
  <script>
    const catalog=${embedded};const state={query:'',family:'all',active:null};const list=document.getElementById('list'),filters=document.getElementById('filters'),frame=document.getElementById('preview-frame'),title=document.getElementById('preview-title'),openLink=document.getElementById('open-link');const labels=${JSON.stringify(familyLabels)};const families=['all',...new Set(catalog.items.map(item=>item.family))];const renderFilters=()=>{filters.replaceChildren(...families.map(family=>{const button=document.createElement('button');button.className='filter';button.type='button';button.textContent=family==='all'?'全部':labels[family]||family;button.setAttribute('aria-pressed',String(state.family===family));button.onclick=()=>{state.family=family;renderFilters();renderList()};return button}))};const select=item=>{state.active=item.id;title.textContent=item.title+' · '+item.id;frame.src=item.html;openLink.href=item.html;renderList()};const renderList=()=>{const query=state.query.trim().toLowerCase();const rows=catalog.items.filter(item=>(state.family==='all'||item.family===state.family)&&(!query||[item.id,item.title,item.summary,item.family].join(' ').toLowerCase().includes(query)));if(!rows.length){list.innerHTML='<div class="empty">没有匹配组件</div>';return}list.replaceChildren(...rows.map(item=>{const button=document.createElement('button');button.className='entry';button.type='button';button.setAttribute('aria-current',String(state.active===item.id));const copy=document.createElement('span');const strong=document.createElement('strong');strong.textContent=item.title;const small=document.createElement('small');small.textContent=item.id+' · '+(labels[item.family]||item.family);copy.append(strong,small);const metrics=document.createElement('span');metrics.className='metrics';metrics.textContent=item.minimum_specimens+' 实物';button.append(copy,metrics);button.onclick=()=>select(item);return button}))};document.getElementById('search').addEventListener('input',event=>{state.query=event.target.value;renderList()});renderFilters();select(catalog.items[0]);
  </script>
</body>
</html>
`
fs.writeFileSync(path.join(references, 'mobile-component-catalog.html'), html, 'utf8')

console.log(JSON.stringify({
  status: 'passed',
  canonical: items.length,
  aliases: aliases.length,
  files: [
    'references/mobile-component-catalog-data.js',
    'references/mobile-component-catalog-index.md',
    'references/mobile-component-catalog.html',
  ],
}, null, 2))
