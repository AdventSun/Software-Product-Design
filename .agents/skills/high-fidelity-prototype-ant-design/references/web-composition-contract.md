# Web 页面组合合同

本文件约束 Ant Design Web 原型的整页结构。组件 JSON+HTML 决定局部能力，本合同决定组件如何进入同一套 Web D 页面，避免每次生成重新发明导航、页签、内距和滚动。

本合同适用于 `application-shell`、`full-page-pattern` 与 `generated-prototype`。普通 `component-specimen` 和 `data-content-pattern` 只提供可嵌入内容，不复制本合同的全局外壳和主滚动。

## 读取时机

- 所有 Web 页面从 `assets/web-d-starter.html` 创建，并在读取 `app-shell.json` 后立即读取本文件。
- 再按页面类型读取 `page-layout.json+html` 与实际业务组件。

## 唯一结构

```text
[data-web-app][data-proto-app]
  [data-shell-region="sider"]
  [data-shell-region="topbar"]
  [data-shell-region="system-tabs"]
  [data-shell-region="workspace"]
    [data-page-scroll-owner]
      [data-page-host]
        [data-page-scope]
        [data-page-panel]
            [data-page-pattern="list|detail|form|state|light-metric"]
            [data-page-titlebar]
            [data-page-panel-body][data-body-padding]
```

- starter 是 Sider、Topbar、System Tabs 和 Workspace 的唯一可复制来源；`app-shell.json` 只补充状态机和能力边界，业务范式不得重复实现这些区域。
- 一个业务 HTML 只允许一个 `data-web-app`、一个 `data-page-scroll-owner` 和一个 `data-page-host`。
- 每个业务 HTML 保留一套 Web D 壳层和一个 `data-page-scope`。菜单和系统页签按相对路径打开目标 HTML，当前 URL 决定激活的业务页。
- 每个 `data-page-panel` 必须用 `data-page-pattern` 声明自身职责；列表、详情、表单、状态和轻量指标分别使用 `list`、`detail`、`form`、`state`、`light-metric`。starter中的`placeholder`只用于等待替换，不能通过业务原型审计。
- Topbar承担唯一业务路径Breadcrumb，并随当前页面同步。可见页面必须只有一个主标题；`data-page-titlebar`只承载标题、必要状态和页面级操作，禁止重复Breadcrumb或放置页面副标题。必要上下文说明进入`data-page-panel-body`中的对应内容模块。

## 页面内距

| 正文类型 | `data-body-padding` | 规则 |
| --- | --- | --- |
| 列表、表格、树表 | `flush` | 查询区自行使用 16px；操作栏紧贴表格，表格边缘不再叠加内距 |
| 详情、表单、分析、状态 | `default` | 正文统一 16px；内部模块间距 12px |

- Workspace 负责页面外侧 20px，Page Panel 负责白色内容表面；同一方向不得重复增加页面外距和正文内距。
- 页面背景固定浅灰，页面主体固定纯白，不把每个字段、图表或说明都做成独立浮卡。
- 正文 14px；紧凑辅助信息最小 12px。圆角、边框和颜色只从 `design-system-contract.json` 读取。

## 滚动与高度

- `html`、`body`、应用根节点和 Workspace 必须形成完整高度链，并设置 `min-width:0`、`min-height:0`。
- 页面级纵向滚动只属于 `data-page-scroll-owner`；Sider 菜单和超宽表格可以拥有各自职责明确的局部滚动。
- `data-page-scroll-owner` 设置固定 Topbar 与系统页签所需的 `scroll-padding-top`；页面标题、错误摘要和可定位字段使用 `scroll-margin-top`，键盘或脚本聚焦后必须完整可见。
- 表格横向滚动只属于表格容器；固定识别列和操作列不得遮住中间字段。
- Modal、Drawer、Dropdown、Message、Notification 等浮层不放入页面滚动内容中。

## 页面类型

- 列表：Page Header → Search/Form → List Toolbar → Table → Pagination。
- 详情：Page Header → 主信息区 + 可选辅助区；长内容在正文内分节，不重复页面标题。
- 表单：Page Header → 分组表单 → 固定或就近操作；错误紧邻字段。多个错误时先聚焦顶部摘要，摘要项可定位对应字段，并保留内联错误。
- 轻量指标：Page Header → Statistic/Progress 摘要 → 明细；指标、比较关系和明细均来自需求证据。
- 状态：保留页面标题和恢复路径，再展示 Loading、Empty、Error 或权限状态。

## 页面区域职责

列表页必须使用以下互斥区域，业务控件不得跨区摆放：

```text
[data-page-titlebar]
  页面标题 + 可选状态
  [data-page-actions]            页面级动作，例如新建
[data-search-area]
  [data-filter-grid]
    [data-filter-field]          只放查询条件
    [data-search-actions]        只放查询、重置、展开/收起
[data-list-toolbar]
  [data-list-summary]            总数与已选数量
  [data-list-actions]            批量、导入、导出、列设置
[data-table-region]
  Table
[data-pagination-region]
  Pagination
```

- 查询条件只能位于 `data-search-area`；字段标签、控件和帮助信息组成完整 `data-filter-field`，不得把日期后缀、状态切换或业务动作伪装成过滤条件。
- `data-page-pattern="list"` 必须包含且只包含一组 Search Area、List Toolbar、Table Region和Pagination Region；四个区域按顺序位于同一个Page Body，List Toolbar与Table Region必须是真实相邻兄弟节点。
- 查询/重置位于同一个 `data-search-actions`，与本行控件底部对齐并整体靠右；不得跟随某一个日期字段换行，也不得散落到 Page Header 或 List Toolbar。
- 新建等页面级动作只位于 `data-page-actions`。批量、导入、导出和列设置只位于 `data-list-actions`，同一动作不得在 Page Header 与 List Toolbar 重复。
- List Toolbar 与 Table 必须直接相邻；左侧为摘要和批量状态，右侧为实际列表操作，不生成空白图标按钮或没有名称的占位。
- Loading、Empty、Error 是业务内容状态，不是页面筛选项。业务原型不得显示“正常/加载中/空数据/加载失败”等演示切换器；自动测试通过隐藏测试接口或真实操作进入状态。
- 列表分页只位于 Table 之后的 `data-pagination-region`，使用 Pagination 组件的图标、页码和文本，不用字符 `>`、`<` 或空按钮代替。

## 系统页签边界

- 系统页签只管理应用内页面：首页固定、切换、刷新、关闭当前、关闭左右、关闭其他、关闭全部、页签列表和全屏。
- 页面内同级内容使用 Ant Design Tabs，位于 Page Header 下方；不得复用系统页签样式或工具。
- 查询、日期、筛选和业务操作属于当前页面，不进入 Topbar 或系统页签工具区。

## 验收

```bash
node scripts/audit-web-composition.mjs "目标原型.html"
```

审计失败时先修复真实结构，不通过新增隐藏副本、伪标记或跳过规则绕过。
