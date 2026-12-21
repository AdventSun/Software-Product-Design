# Mobile C 整页组合合同

本合同决定已验证组件如何组合成完整移动原型。组件 JSON+HTML 决定局部能力，Mobile C 平台合同决定框架，本合同负责页面类型、区域职责、纵向节奏、操作位置和跨页面流程。任何完整 Mobile 原型都必须读取本文件；组件 Preview 不使用本合同的业务页面外壳。

## 生成入口

1. 从用户材料建立页面与流程清单，区分一级目的地、二至四级页面、同级 Tabs、浮层和运行状态。
2. 使用 `scripts/init-mobile-prototype.mjs` 从 `assets/mobile-c-starter.html` 按业务页生成独立 HTML，不从组件展板或平台预览复制整页。
3. 查询组件并逐项读取实际采用的 JSON+HTML；初始化脚本从 starter 选取当前模式的正文骨架并复用其外壳、滚动区和浮层宿主。
4. 移除 starter 中所有 `data-starter-placeholder`，再运行 `audit-mobile-composition.mjs`。

## 唯一结构

```text
[data-mobile-app][data-mobile-platform="mobile-c"]
  [data-safe-area="top"]
  [data-mobile-navbar]
    [data-nav-left-slot]
    [data-nav-title]
    [data-nav-right-slot]
  [data-primary-scroll]
    [data-mobile-screen][data-screen-id][data-page-level][data-page-pattern]
  [data-mobile-tabbar]
  [data-safe-area="bottom"]

[data-overlay-host]
  Popup | Dialog | ActionSheet | Picker | CalendarPicker | Toast
```

- 一个 HTML 只允许一个应用根、一个 NavBar、一个主滚动区、一个 TabBar 和一个 Overlay Host。应用根固定声明 `data-proto-platform="mobile"`、`data-shell-version="mobile-c-1.0.0"` 与当前需求的稳定 `data-ia-signature`。
- NavBar 使用 `44px minmax(0,1fr) 44px`。根页不渲染返回动作，但左槽容器继续占位；禁止把会被 `display:none` 的返回按钮直接作为 Grid 第一列，否则标题会左移。
- TabBar 固定四项，只在一级目的地显示；二至四级页面隐藏 TabBar并由明确返回栈回到上一层。
- 每个业务文件只有一个 `data-mobile-screen`，其层级与应用根一致。TabBar 和详情入口跳转至目标文件，子页提供上级页面的相对路径，返回时恢复上一页滚动、筛选、输入和触发焦点。
- 浮层位于 `data-overlay-host`，不嵌入正文滚动区。

## 页面模式

| `data-page-pattern` | 必要区域 | 组合规则 |
| --- | --- | --- |
| `list` | 可选 Page Tools、结果摘要、连续 List、加载/空/错状态 | 搜索和筛选只在 Page Tools；页面级新建在 NavBar 右槽或明确页面动作区；行级次要操作超过两个使用 ActionSheet |
| `detail` | 主信息、属性/关联内容、可选 Tabs、页面操作区 | 不重复 NavBar 标题；短内容的操作区贴住可用区底部，长内容随主滚动区保持可达 |
| `form` | 错误摘要、分组字段、内联错误、页面操作区 | 多错误先聚焦摘要；Picker 保持确认事务；键盘出现时当前字段和提交入口可见 |
| `state` | 上下文、Loading/Empty/Error/Permission、恢复操作 | 状态属于真实业务分支，不显示调试切换器 |
| `data` | 指标摘要、关系图形、精确值和运行状态 | 追加数据可视化合同，不把桌面多栏页面直接缩放到手机 |
| `mixed` | 两种以上已声明页面区域 | 仅用于确有多个相邻业务区的一级首页；每个区块仍遵守自己的区域职责 |

页面类型来自需求，不为了显得丰富而创建无业务依据的页面或组件。

## 页面与流程覆盖

- PRD 中明确要求用户完成的核心任务必须有可达入口、目标页面、关键状态和返回路径；功能清单中的示例文案不等于固定页面结构。
- 复杂需求先形成“页面 → 入口 → 核心操作 → 成功/失败 → 下一步”矩阵。只展示首页或单个列表不能代表多对象、多步骤需求已完成。
- 一级目的地最多四个。超过四个业务域时，将低频能力收敛到当前域的二级页面或“我的”，不临时增加第五个 TabBar 项。
- 同一对象的概览、活动、联系人、关联信息可使用内容 Tabs；筛选、日期和排序属于当前页面工具，不作为 Tabs。
- 页面栈最多四级；流程过长时使用步骤页或分段任务，不连续叠加 Popup。

## 区域职责

- `data-page-tools`：只放当前页面搜索、筛选、日期、排序和视图切换。
- `data-list-region`：只放连续业务对象及其行级状态/操作。
- `data-page-actions`：只放当前详情或表单的完成、取消、推进等动作。
- NavBar 右槽最多一个高频图标动作；更多动作收敛为一个具名入口并使用 ActionSheet。
- 业务页面中的返回、前进、展开和关闭图标使用同一线性SVG语义；不得用 `›`、`‹`、`→`、`←` 或 `×` 字符临时代替图标。
- 筛选条件不进入操作区，提交按钮不进入筛选区，页面级新建不重复出现在列表行。

## 纵向节奏

- 正文水平内距固定 16px；横屏可收敛为 12px，但文字和触控不缩小。
- 一个页面区块序列使用 `data-page-stack`，由父级 `gap` 统一提供 8px、12px 或 16px 间距。
- 相邻区块不得同时设置前一区块 `margin-bottom` 和后一区块 `margin-top`；按钮、NoticeBar 与下一模块之间不插入空白容器。
- 连续列表内部使用 Divider，不把每一行做成独立悬浮卡。卡片只用于确有独立对象边界的重复实体。
- 短内容详情/表单的 `data-page-actions` 使用 `margin-top:auto` 贴住可用区底部；内容超高时操作区位于主滚动上下文内并保持可达。

## 操作数量

- 单个主操作占满操作区可用宽度。
- 两个操作等宽，间隔 8px，次操作在左、主操作在右。
- 三个短操作优先收敛为主操作、一个次操作和 ActionSheet 入口；确需并列时必须验证 375px 下文案完整和 44px 触控。
- 三个以上短操作使用 ActionSheet 或纵向操作列表；不得用固定两列网格承载单按钮或保留空列。

## 运行状态

- Loading、Empty、Error、Permission、Offline 等状态必须由真实操作或稳定测试入口到达，不在业务页面增加状态演示开关。
- Toast 只表达刚完成的短时结果，2.0–2.4 秒后消失；跨页面后不得长期遮住新的主任务。
- Dialog 用于关键决策；Popup 用于底部内容或轻量任务；ActionSheet 用于短操作集；表单字段选择使用 Picker/CalendarPicker。
- 所有浮层打开后锁定背景，焦点进入浮层；关闭后恢复触发焦点和页面位置。

## 页面范围文件

- 按页调用 catalog 并保存该页的 scope，至少包含 `required_component_ids`、`audit_components`、`required_screens` 和 `required_flows` 四个数组。
- `required_component_ids` 使用查询结果的 `all_required_component_ids`，`audit_components` 使用 `all_audit_components`；不得手工省略固定 App Shell 或实际采用组件。
- 每条 `required_flow` 都必须在浏览器中完成“入口 → 关键交互/校验 → 成功或失败状态 → 下一页面/返回”的闭环。只证明页面和按钮存在不算流程通过。

## 验收

```bash
node scripts/audit-mobile-composition.mjs "原型目录/当前页.html" --project-page --scope "当前页面范围.json"
```

四个 Mobile C 视口均需实际验证当前主页面和全部核心流程。门禁通过但页面仍存在标题偏移、空操作列、重复间距、短内容操作悬空、内容遮挡或明显低密度占位时，仍判定失败。
