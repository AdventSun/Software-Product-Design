# Web 需求到组件路由

先识别页面职责，再查询组件；不要先选视觉组件后反推业务。

查询结果中的 `fixed_sources` 是页面框架权威源，`required_component_ids` 是由明确能力信号确定的必读组件。业务名词只用于理解页面，不得因示例文案偶然命中而改变组件选择。

## 页面模式

| 需求信号 | 页面模式 | 必读组合 |
| --- | --- | --- |
| 查询、批量、导入导出、列设置、分页 | 列表页 | `page-layout`、`form`、`table`、`pagination`、相关输入组件 |
| 对象属性、状态、关联对象、时间线 | 详情页 | `page-layout`、`page-header`、`descriptions`、`tabs`、`timeline` |
| 新建、编辑、配置、分步录入 | 表单页 | `page-layout`、`form`、`input/select/date-picker` 等真实字段组件 |
| Loading、Empty、Error、Permission | 页面状态 | `page-layout`、`skeleton/spin`、`empty/result/alert`、恢复操作 |
| 少量核心数字、进度和明细 | 轻量指标页 | `page-layout`、`statistic`、`progress`、`card`、`table` |

## 组件选择

- 单个明确命令：`Button`；危险操作增加 `Popconfirm` 或确认 `Modal`。
- 自由文本：`Input`；多行文本：`Input.TextArea`；提及人员：`Mentions`。
- 有限枚举单选：少量用 `Radio`，较多用 `Select`；多选用 `Checkbox` 或 Select multiple。
- 自由输入并提供建议：`AutoComplete`；不能用 Select 假装自由输入。
- 日期粒度：`DatePicker`；连续范围：`RangePicker`；日期时间按 `datepicker` 组合合同。
- 层级选择：`Cascader` 或 `TreeSelect`；展示树结构用 `Tree`。
- 结构化对比、排序、筛选和批量选择：`Table`。
- 长连续列表、虚拟化、分组吸顶或程序化定位：`Listy`；旧 `List` 只用于维护既有页面。
- 详情属性：`Descriptions`；单个突出数值：`Statistic`；过程：`Steps` 或 `Timeline`。
- 页面持续状态：`Alert`；短暂反馈：`Message`；右上角异步结果：`Notification`；整页结果：`Result`。
- 短确认或短表单：`Modal`；复杂详情或长编辑：`Drawer`；就近解释：`Popover/Tooltip`。
- 图片、音频、视频分别读取对应 Image/ImageViewer、Audio Viewer、Video Viewer 合同，不自行模拟媒体状态。

## 操作归属

- 页面级动作位于 Page Header 的 `data-page-actions`；新建属于页面级动作。
- 列表导入、导出、批量和列设置只位于 List Toolbar，并与 Table 直接相邻。
- 区块动作位于对应区块标题栏。
- 行级动作位于当前行；超过两个次要动作时使用 Dropdown。
- 系统页签工具只位于系统页签栏，不进入 Page Header 或列表操作区。
- 查询条件只位于 Search Area，查询/重置只位于其 `data-search-actions`；状态演示开关不进入业务页面。

## 查询方式

```bash
node scripts/query-runtime-catalog.mjs --platform web --query "页面能力和组件关键词"
```

查询后只读取实际采用项的完整 JSON+HTML。列表、表单、抽屉或弹窗等明确需求必须覆盖 `required_component_ids`；无关低分候选不得为了“丰富页面”加入原型。禁用、非默认和未验证入口不得用于生成。
