# 组件采用合同

本合同解决“范式文件正确，但生成结果重新手写近似组件”的问题。生成页面时必须采用组件，不得仅参考名称或颜色。

## 采用步骤

1. 通过 `query-runtime-catalog.mjs` 确定组件与变体。
   - 页面模式为 list 时，先用 `init-web-prototype.mjs --pattern list` 建立真实 Search/List Toolbar/Table/Pagination 区域；不得从空白 base 手写一套近似列表骨架。
2. 读取该组件所属的 `component-family-contracts.md` 章节。
3. 完整读取组件 JSON，确认公开语义、状态、尺寸、组合边界和禁用能力。
4. 完整读取同名 HTML，只定位该组件的 `data-ant-component` 根、局部 CSS、交互脚本和异常状态。
5. 将组件语义结构和必要交互嵌入 starter 页面，CSS 角色映射到 starter 的 `--ds-*` 变量；不复制 Preview 的页面背景、说明头、目录、返回入口、邻近示例组件或独立外壳。
6. 在实际组件根或有效容器上声明 `data-ant-component="组件名"`，用于证明采用关系和审计定位。
7. 把查询结果的 `audit_components` 传给 `audit-ant-component-usage.mjs --require-components`，证明必读组件已真实进入页面，再做浏览器交互和 computed style 验证。

在写页面前把 `required_component_ids` 转成逐项清单；完成后每一项必须能定位到真实 `data-ant-component` 根。不得省略 `--require-components` 后仅凭默认审计通过。

组件标记必须落在真实组件根上，并满足对应实物签名。仅给原生控件或普通容器增加 `data-ant-component`，但缺少组件 HTML 中的可见结构、状态和交互，不构成组件采用。

## 统一禁止的替代实现

| 需求能力 | 必须采用 | 禁止替代 |
| --- | --- | --- |
| 下拉单选/多选 | Select JSON+HTML 的 Trigger、Popup、Option、键盘和回焦 | 可见原生 `<select>` |
| 日期/范围/时间 | DatePicker、RangePicker、TimePicker 对应范式 | 可见 `input[type=date/time/datetime-local/month/week]` |
| 数值与步进 | InputNumber / number-input 范式 | 可见 `input[type=number]` 浏览器步进器 |
| 表单 | Form 与真实字段组件，包含标签、帮助、校验、提交 | 只画输入框，没有 Form 状态闭环 |
| 表格 | Table 范式，按需组合 Pagination、Checkbox、Dropdown | div 伪表格或无标记原生 table |
| 内容页签 | Tabs / tab 范式，真实切换面板 | 只有激活线的假 Tab |
| 系统页签 | app-shell / tab-bar 固定状态机 | 页面内 Tabs 冒充系统页签 |
| 抽屉/弹窗 | Drawer / Modal 完整层级、滚动、关闭和回焦 | 固定定位白块或浏览器 `<dialog>` 近似实现 |
| 上传 | Upload 范式，原生 file input 只能隐藏为数据内核 | 直接显示浏览器文件控件 |
| 单选/复选/滑块 | Radio、Checkbox、Slider 范式 | 未标记的浏览器默认外观 |

普通文本 Input 可以使用原生输入内核，但实际输入节点必须位于 `data-ant-component="Input"` 或对应 Input 变体容器内，并遵循 4px 圆角、状态边界、14px 字号和错误说明。

## 采用闭环

- 页面级“查询、重置、新建、保存、取消、批量、重试、关闭”等独立命令必须采用 Button；不能只有 `.button`/`.primary` 样式而缺少组件根。Select Option、Tabs Item、Pagination Item 等组件内部按钮继续归所属组件，不重复冒充 Button。
- Loading、Empty、Error 由运行条件触发，不得做成可见调试开关。初始隐藏的真实状态根分别声明 `data-ant-component="Spin|Empty|Result"` 与 `data-runtime-component-state="loading|empty|error"`；脚本只切换这些实物，不用 `innerHTML` 临时拼一个无身份状态。
- Radio、Checkbox、DatePicker、Pagination、Drawer 等不得只在外层字段或白块上挂名称。Radio/Checkbox 必须包含真实选择视觉；DatePicker 根必须包含 `data-picker-trigger` 与日期 Popup；Pagination 上一页/下一页使用具名 SVG 图标；Drawer 使用自己的 header/body/footer 语义，不能借 Modal 类名冒充。
- 表单内所有 Button 必须显式 `type="button|submit|reset"`；运行时拼接的按钮同样需要组件身份、类型和可访问名称。
- Search Area、Search Actions、List Toolbar、Table Region、Pagination Region 标记必须直接落在实际可见职责容器上；禁止使用 `hidden`、`display:contents`、空 span 或 template 代理真实页面区域。

## 家族级落地要求

- **Data Entry**：可见标签、Default/Hover/Focus/ReadOnly/Disabled/Warning/Error 和恢复说明；Popup 10px，Dropdown z60。Select、DatePicker、Cascader 等 Popup 必须锚定实际 Trigger，在下方或空间不足时上方展开，边缘间距不超过 12px并完整留在视口内；Drawer滚动或窗口变化后重新定位。
- **Data Display**：长内容、Empty/Loading/Error、局部滚动和操作归属清楚。
- **Feedback/Overlay**：标题、唯一滚动 body、页脚操作、背景锁定、Escape/取消、焦点进入与返回。
- **Navigation**：选中、展开、溢出、键盘顺序和层级路径一致；应用侧栏始终纯白。
- **Media**：真实媒体内核、加载/失败、控制器和可访问名称，不用计时器模拟。

本表只用于解释采用关系，具体结构和状态仍以单组件 JSON+HTML 为准。审计标记不替代视觉和交互验证；它只证明生成结果选择了正确的组件职责。
