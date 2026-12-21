# Mobile组件实物范式展板合同

## 职责

Mobile组件HTML是组件实物范式展板，不是业务页面、API说明页或完整应用示例。它同时服务人工快速查看、AI读取真实DOM/CSS/交互、JSON能力反向核对和浏览器状态验收。

HTML主体必须由成行、成组的真实组件构成。短标题只标识分组、变体或状态；不能用说明文字代替实物。

## JSON到HTML闭环

每个JSON必须声明：

- `specimen_groups`：展板分组与职责。
- `required_variants`：必须可见的类型、尺寸或模式。
- `required_states`：必须可见或可操作进入的状态。
- `interaction_entry_points`：核心交互入口及预期结果。
- `boundary_cases`：长内容、极值、空值、滚动或平台边界。
- `json_to_html_coverage`：JSON路径、实物ID、DOM选择器和浏览器断言的逐项映射。
- `html_audit_profile`：门禁使用的Anatomy、状态、交互选择器及最低数量。
- `artifact_role` 与 `validation_profile`：运行产物职责和对应验收剖面，所有组件均为公共必填字段。
- `focus_contract`：输入控件、其他控件和固定Focus实物的选择器边界。
- `minimum_font_px`、`contrast_pairs`、`size_progression`：字号、文字对比度和视觉尺寸递增门禁。

JSON中声明但HTML没有对应实物、真实交互入口或浏览器断言的能力视为未完成。HTML不得采用 `required_component_ids` 之外的组件。

## 展板DOM

- 展板根：`data-specimen-board="canonical-id"`。
- 分组：`data-specimen-group="group-id"`。
- 单个实物：`data-specimen-id="stable-id"`。
- 组件真实结构：`data-component-anatomy="part-name"`。
- 可见状态或变体使用 `data-state`、`data-variant`、`data-size`、`data-mode` 等稳定属性。
- 真实交互入口使用 `data-interaction`，结果使用就近可读状态区域。

marker必须挂在真实组件Anatomy根上。普通容器只挂 `data-ant-mobile-component` 不构成组件。

门禁只把“同一 `data-specimen-id` 范围内同时存在目标组件 `data-ant-mobile-component` 与 `data-component-anatomy`”的节点计为真实实物。`json_to_html_coverage.dom_selector` 必须在该行指定的 specimen 内命中；命中其他 specimen 或展板其他位置不构成覆盖。说明、规则、边界提示可以保留为辅助文本，但不得携带用于计数的 specimen、state 或 variant 标记。

## 首屏和密度

- 首屏直接出现多个组件实物，数量由JSON的 `first_view_min_specimens` 定义。
- 优先使用行、网格、连续组和窄工具带；不使用大幅hero、手机模型或整页业务壳。
- 不留大面积无意义空白，不用一个卡片包住全部内容后只放少量状态。
- 不嵌套装饰卡片；官方card模式只能作为对应组件的明确变体。
- 各组件按自身Anatomy组织，不套统一页面模板。
- 连续列表、表格或复合选择等一个specimen内含多个真实单元的组件，使用 `minimum_dom_counts` 约束内部Anatomy数量；不得只靠降低外层specimen门槛获得通过。

## 状态表达

- 常用类型、尺寸和持久状态使用直接可见的静态实物。
- Pressed、Focus、Loading、Error等瞬时状态可提供固定状态实物，同时必须保留真实交互入口。
- 输入控件Focus严格使用1px主色边界和唯一2px柔和环；其他控件只使用2px outline与2px offset，禁止叠加第二个环。
- 固定Focus实物必须使用 `data-static-state`，从Tab顺序移除并禁止指针事件；真实焦点仅用于交互入口。
- Checkbox、Radio、Switch等由隐藏原生控件接收焦点、相邻视觉结构显示焦点框的组件，使用 `focus_contract.proxy_control_pairs` 明确 `trigger_selector` 与 `indicator_selector`，不得假装焦点画在隐藏控件本体。
- Selected、Disabled、ReadOnly、Loading、Error、Warning、空状态只在组件职责适用时要求。
- 核心交互不能依赖调试面板；交互后DOM、ARIA和值模型必须同步。
- 快速连续切换必须直接得到最终语义状态，不能依赖 `transitionend` 或 `animationend` 才完成逻辑。

## Mobile C

- 使用唯一Design System和Mobile C平台合同；正文14px、可编辑输入16px、辅助文字不低于12px。
- 语义触控区不小于44x44px；视觉尺寸可按官方语义递增，小尺寸通过独立触控包络扩展，不得把视觉高度强行托平为44px。
- 375x812、390x844、414x896、844x390均无页面横向溢出、遮挡或不可达状态。
- 图标使用一致的矢量表达；装饰图标隐藏于可访问树，交互图标有名称。
- 动效只使用合同允许的属性，并提供 `prefers-reduced-motion` 最终状态。

## 颜色

HTML颜色只能来自唯一Design System。确有组件局部功能色时，JSON必须在 `local_functional_colors` 中声明值、角色、原因和作用域；未声明颜色由门禁拒绝。

## 禁止

- 只展示一个业务场景或完整业务系统页面。
- 用大段说明、API表、参数控制台或调试开关代替组件实物。
- 为了首屏紧凑缩小触控区、字号或隐藏必需状态。
- 复制其他组件的DOM外壳、版式、类名、文案或视觉身份。
- 在运行JSON中保存源码路径、导出行、审查记录或开发证据。
