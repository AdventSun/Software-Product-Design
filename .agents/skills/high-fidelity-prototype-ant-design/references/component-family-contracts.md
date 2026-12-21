# Web D 组件大类合同

本文件位于全局 Design System 与单组件 JSON+HTML 之间。生成页面时只读取实际命中的组件大类，不一次加载全部大类。

组件归属以 `design-system-component-derivation.json#/platforms/web/family_rules` 为机器权威源；本文件说明各大类如何落地。

## Foundations

颜色、字体、图标、间距与全局 reset 只负责基础角色，不直接决定业务页面结构。任何组件不得新建第二套主色、文字色、边界或状态色。

## Layout 与应用框架

应用外壳只能来自 `assets/web-d-starter.html`。业务布局使用 `page-layout.json+html`，在唯一 Workspace 内组织内容；组件 Preview 不得提供第二套 Sider、Topbar、系统页签或页面滚动。

## Navigation

区分应用侧栏、系统页签、页面内容 Tabs、Breadcrumb、Pagination 与步骤导航。它们不能互相替代。选中、展开、溢出、键盘顺序和返回路径必须与对应单组件合同一致。

## Actions

Button、Dropdown、Popconfirm 等按照命令风险和执行范围选择。主操作、次操作、危险操作和文字操作保持固定层级；图标按钮必须有可访问名称。

## Data Entry

Form 负责标签、字段关系、校验和提交闭环；Input、Select、DatePicker、TimePicker、Cascader、TreeSelect、InputNumber 等负责真实字段交互。所有字段共享 14px 正文、4px 控件圆角及统一 Default/Hover/Focus/Disabled/ReadOnly/Warning/Error 状态，但 Popup、键盘和值模型服从单组件合同。

`data-ant-component` 只是采用证明，不是组件本身。Checkbox、Radio 使用透明原生输入承载语义，并由同一 Label 内的可见 Ant 风格方框/圆点承担外观；Checkbox 必须支持未选、已选、半选、Focus 和 Disabled。Switch 使用 `role="switch"` 与 `aria-checked`。Select 使用 combobox + listbox，DatePicker 使用 picker trigger + calendar dialog；Select 箭头和 DatePicker 日历入口使用同一套 16px 线性 SVG 图标，不使用文字、Unicode 符号或浏览器默认外观代替。

## Data Display

Table、Descriptions、Listy、Card、Statistic 等用于呈现数据，不承担输入职责。必须覆盖真实长内容、Loading、Empty、Error 和权限边界；宽内容仅在组件自身产生局部横向滚动。

## Feedback 与 Overlay

Alert、Message、Notification、Modal、Drawer、Popover 等根据是否阻断、信息持续时间和任务复杂度选择。浮层必须具有明确标题或可访问名称、唯一滚动 body、关闭路径、焦点进入与返回；触发型 Popup 必须锚定 Trigger 并保持在视口内。

## Media

Image、Upload、音视频查看器使用真实媒体内核，覆盖加载、失败、空内容和控制器。原生媒体元素只承担底层能力，外观和操作仍使用当前 Ant Design 组合范式。

## Lightweight Metrics

Statistic、Progress 与 Metric Card 用于少量核心数值、目标进度和明细摘要。页面只采用需求明确的指标和比较关系，并提供文本值与状态说明。

## Utilities

Affix、BackTop、Watermark 等只能增强已有页面，不得改变唯一滚动 owner、页面框架或业务信息层级。
