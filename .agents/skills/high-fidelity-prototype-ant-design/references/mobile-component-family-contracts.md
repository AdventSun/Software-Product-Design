# Mobile组件大类合同

本合同只定义Ant Design Mobile 5.42.3组件族的共同结构、状态和交互。单组件差异由专属JSON+HTML决定。

## 全体组件

- 视觉角色读取唯一Design System的 `shared` 与 `platforms.mobile`。
- 语义触控区不小于44×44px，相邻目标保持至少8px间隔。
- 普通正文14px，可编辑输入16px，可见辅助文字不低于12px。
- 默认、按压、焦点、选中、禁用、只读、加载、成功、警告、错误和空状态按组件职责声明。
- 图标本体可小于触控区；装饰图标从可访问树隐藏，交互图标具有可访问名称和状态。
- 动效使用opacity和transform，并提供 `prefers-reduced-motion` 最终可读状态。

## Foundation与Layout

适用：ConfigProvider、AutoCenter、Grid、Space、SafeArea、Divider。Color与Typography属于平台和大类基础能力，不登记为组件或组合入口。

- 只映射唯一Token，不建立页面级第二套色板或排版体系。
- SafeArea为固定导航、固定操作栏和底部手势区提供实际内距。
- Grid在375、390、414和844横屏宽度保持内容可读且无页面横向滚动。

## Navigation

适用：NavBar、TabBar、Tabs、CapsuleTabs、JumboTabs、SideBar、IndexBar、PageIndicator、Steps。

- NavBar左右各保留44px槽位，标题几何居中。
- TabBar固定四个顶层入口，图标与文字同时存在，并分别保持页面状态。
- Tabs只切换当前页面同级面板；选中项、tabpanel和键盘状态同步。
- 返回操作恢复上一层的滚动、筛选和输入状态。

## Action与Input

适用：Button、Input、TextArea、SearchBar、Form、Picker、DatePicker、CalendarPicker、Cascader、Selector、NumberKeyboard、PasscodeInput等。

- 一个屏幕保持一个主操作层级；异步操作保持按钮宽度并防止重复提交。
- Button、Input、SearchBar、TextArea、选择触发器和表单内普通控件统一使用4px圆角；6px只用于Card或具有独立内容边界的模块。
- 字段具有可见标签、帮助、错误和恢复路径；多错误时提供可聚焦摘要与字段定位。
- Picker类浮层保持选择事务，确认后提交，取消后恢复原值与触发焦点。
- 输入、软键盘和固定操作栏共同出现时，当前焦点保持完整可见。

## Selection

适用：Checkbox、Radio、CheckList、Switch、Segmented、Slider、Stepper、Rate、TreeSelect。

- 选择值、可见状态与无障碍状态使用同一数据源。
- 颜色之外使用勾选、位置、文字或形状表达状态。
- Slider和手势选择提供按钮或键盘替代入口。

## Data Display

适用：List、Card、Avatar、Badge、Tag、Collapse、Ellipsis、Image、ImageViewer、Progress、Result、Timeline等。

- 列表使用连续行表达层级与操作，不缩放桌面宽表和分页。
- 动态数量使用上下文完整的live region播报，更新不移动焦点。
- 图片和媒体使用稳定尺寸或 `aspect-ratio`，加载前后不改变布局。

## Feedback与Overlay

适用：Toast、NoticeBar、Dialog、CenterPopup、Popup、ActionSheet、Popover、Mask、ErrorBlock、Empty、Skeleton、SpinLoading等。

- Toast用于短时结果且不抢焦点；字段错误保持在字段附近。
- Dialog用于关键决策，Popup用于底部内容或轻量任务，ActionSheet用于短操作集。
- 浮层打开后锁定背景滚动；关闭后恢复触发焦点和页面滚动位置。
- 浮层正文可滚动，标题和操作区保持稳定，当前焦点不被固定区域遮挡。
- 浮层操作区按实际按钮数量排版：单个主操作占满可用宽度；两个操作等宽并保持8px间隔；三个及以上短操作改用ActionSheet或纵向列表，不得预留空列。

## Gesture与Media

适用：SwipeAction、Swiper、PullToRefresh、InfiniteScroll、FloatingPanel、FloatingBubble、ImageViewer及媒体组合。

- 手势不是关键操作的唯一入口。
- SwipeAction保留可见操作入口；Swiper自动播放具有暂停路径并响应减少动态效果设置。
- 列表刷新、继续加载和错误重试保持清晰状态与可恢复位置。

## Composition

16个正式组合范式在独立JSON+HTML中定义组合边界：`app-shell`、`capsule-dropdown`、`details-list`、`filter`、`form-list`、`index-selector`、`hierarchy-navigation`、`password-input`、`media-preview`、`task-progress`、`selection-form`、`signature`、`quantity-step-workflow`、`gesture-content-actions`、`event-timeline`、`attachment-uploader`。

7个Alias只解析到官方组件或正式组合，不创建JSON、HTML或MD：`noticebar`、`tabbar`、`navbar`、`textellipsis`、`radio-checkbox`、`stepper-steps`、`swipe`。Color与Typography基础能力由唯一Design System、Mobile C平台合同和本大类合同统一承载。
