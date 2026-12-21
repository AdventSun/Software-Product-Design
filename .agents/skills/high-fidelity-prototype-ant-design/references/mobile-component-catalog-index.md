# Ant Design Mobile 组件目录

本索引覆盖 99 个 canonical 组件和 7 个 Alias。生成原型时优先运行：

```bash
node scripts/query-full-runtime-catalog.mjs --platform mobile --query "需求关键词"
```

查询结果直接给出当前任务需要读取的 JSON、HTML、组件依赖与审计参数。只有查询无法定位时才查看本索引。

## 反馈与浮层

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| ActionSheet 动作面板 | official | `component-paradigms/ant-design-mobile/action-sheet.json` | `component-paradigms/ant-design-mobile/action-sheet.html` | 10 / 8 |
| CenterPopup 居中弹出层 | official | `component-paradigms/ant-design-mobile/center-popup.json` | `component-paradigms/ant-design-mobile/center-popup.html` | 10 / 7 |
| Dialog 对话框 | official | `component-paradigms/ant-design-mobile/dialog.json` | `component-paradigms/ant-design-mobile/dialog.html` | 10 / 8 |
| DotLoading 点状加载中 | official | `component-paradigms/ant-design-mobile/dot-loading.json` | `component-paradigms/ant-design-mobile/dot-loading.html` | 8 / 5 |
| Dropdown 下拉菜单 | official | `component-paradigms/ant-design-mobile/dropdown.json` | `component-paradigms/ant-design-mobile/dropdown.html` | 10 / 6 |
| Empty 空状态兼容组件 | official | `component-paradigms/ant-design-mobile/empty.json` | `component-paradigms/ant-design-mobile/empty.html` | 8 / 5 |
| ErrorBlock 异常状态 | official | `component-paradigms/ant-design-mobile/error-block.json` | `component-paradigms/ant-design-mobile/error-block.html` | 8 / 6 |
| FloatingPanel 浮动面板 | official | `component-paradigms/ant-design-mobile/floating-panel.json` | `component-paradigms/ant-design-mobile/floating-panel.html` | 10 / 6 |
| ImageViewer 图片查看器 | official | `component-paradigms/ant-design-mobile/image-viewer.json` | `component-paradigms/ant-design-mobile/image-viewer.html` | 10 / 4 |
| InfiniteScroll 无限滚动 | official | `component-paradigms/ant-design-mobile/infinite-scroll.json` | `component-paradigms/ant-design-mobile/infinite-scroll.html` | 11 / 6 |
| Loading 兼容点状加载 | official | `component-paradigms/ant-design-mobile/loading.json` | `component-paradigms/ant-design-mobile/loading.html` | 7 / 5 |
| Mask 背景蒙层 | official | `component-paradigms/ant-design-mobile/mask.json` | `component-paradigms/ant-design-mobile/mask.html` | 10 / 7 |
| Modal 弹窗 | official | `component-paradigms/ant-design-mobile/modal.json` | `component-paradigms/ant-design-mobile/modal.html` | 10 / 9 |
| NoticeBar 通告栏 | official | `component-paradigms/ant-design-mobile/notice-bar.json` | `component-paradigms/ant-design-mobile/notice-bar.html` | 10 / 8 |
| Popover 气泡弹出框 | official | `component-paradigms/ant-design-mobile/popover.json` | `component-paradigms/ant-design-mobile/popover.html` | 10 / 7 |
| Popup 弹出层 | official | `component-paradigms/ant-design-mobile/popup.json` | `component-paradigms/ant-design-mobile/popup.html` | 14 / 9 |
| PullToRefresh 下拉刷新 | official | `component-paradigms/ant-design-mobile/pull-to-refresh.json` | `component-paradigms/ant-design-mobile/pull-to-refresh.html` | 9 / 6 |
| Result 结果 | official | `component-paradigms/ant-design-mobile/result.json` | `component-paradigms/ant-design-mobile/result.html` | 10 / 6 |
| ResultPage 结果页面 | official | `component-paradigms/ant-design-mobile/result-page.json` | `component-paradigms/ant-design-mobile/result-page.html` | 10 / 8 |
| Skeleton 骨架屏 | official | `component-paradigms/ant-design-mobile/skeleton.json` | `component-paradigms/ant-design-mobile/skeleton.html` | 8 / 4 |
| SpinLoading 转圈加载中 | official | `component-paradigms/ant-design-mobile/spin-loading.json` | `component-paradigms/ant-design-mobile/spin-loading.html` | 8 / 5 |
| Toast 轻提示 | official | `component-paradigms/ant-design-mobile/toast.json` | `component-paradigms/ant-design-mobile/toast.html` | 10 / 8 |

## 基础与布局

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| AutoCenter 自动居中 | official | `component-paradigms/ant-design-mobile/auto-center.json` | `component-paradigms/ant-design-mobile/auto-center.html` | 6 / 4 |
| ConfigProvider 配置 | official | `component-paradigms/ant-design-mobile/config-provider.json` | `component-paradigms/ant-design-mobile/config-provider.html` | 9 / 6 |
| Divider 分割线 | official | `component-paradigms/ant-design-mobile/divider.json` | `component-paradigms/ant-design-mobile/divider.html` | 7 / 4 |
| Grid 栅格 | official | `component-paradigms/ant-design-mobile/grid.json` | `component-paradigms/ant-design-mobile/grid.html` | 10 / 6 |
| SafeArea 安全区 | official | `component-paradigms/ant-design-mobile/safe-area.json` | `component-paradigms/ant-design-mobile/safe-area.html` | 8 / 5 |
| Space 间距 | official | `component-paradigms/ant-design-mobile/space.json` | `component-paradigms/ant-design-mobile/space.html` | 12 / 7 |

## 数据展示

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| Avatar 头像 | official | `component-paradigms/ant-design-mobile/avatar.json` | `component-paradigms/ant-design-mobile/avatar.html` | 10 / 5 |
| Badge 徽标 | official | `component-paradigms/ant-design-mobile/badge.json` | `component-paradigms/ant-design-mobile/badge.html` | 11 / 7 |
| Card 卡片 | official | `component-paradigms/ant-design-mobile/card.json` | `component-paradigms/ant-design-mobile/card.html` | 10 / 7 |
| Collapse 折叠面板 | official | `component-paradigms/ant-design-mobile/collapse.json` | `component-paradigms/ant-design-mobile/collapse.html` | 8 / 7 |
| Ellipsis 文本省略 | official | `component-paradigms/ant-design-mobile/ellipsis.json` | `component-paradigms/ant-design-mobile/ellipsis.html` | 10 / 6 |
| Image 图片 | official | `component-paradigms/ant-design-mobile/image.json` | `component-paradigms/ant-design-mobile/image.html` | 9 / 5 |
| List 列表 | official | `component-paradigms/ant-design-mobile/list.json` | `component-paradigms/ant-design-mobile/list.html` | 12 / 8 |
| ProgressBar 进度条 | official | `component-paradigms/ant-design-mobile/progress-bar.json` | `component-paradigms/ant-design-mobile/progress-bar.html` | 10 / 5 |
| ProgressCircle 进度圈 | official | `component-paradigms/ant-design-mobile/progress-circle.json` | `component-paradigms/ant-design-mobile/progress-circle.html` | 15 / 5 |
| Tag 标签 | official | `component-paradigms/ant-design-mobile/tag.json` | `component-paradigms/ant-design-mobile/tag.html` | 11 / 10 |
| WaterMark 水印 | official | `component-paradigms/ant-design-mobile/water-mark.json` | `component-paradigms/ant-design-mobile/water-mark.html` | 8 / 5 |
| Footer 页脚 | official | `component-paradigms/ant-design-mobile/footer.json` | `component-paradigms/ant-design-mobile/footer.html` | 10 / 6 |
| 详情列表 | composition | `component-paradigms/ant-design-mobile/details-list.json` | `component-paradigms/ant-design-mobile/details-list.html` | 8 / 6 |
| 任务进度 | composition | `component-paradigms/ant-design-mobile/task-progress.json` | `component-paradigms/ant-design-mobile/task-progress.html` | 8 / 7 |
| 移动事件时间线 | composition | `component-paradigms/ant-design-mobile/event-timeline.json` | `component-paradigms/ant-design-mobile/event-timeline.html` | 5 / 7 |

## 操作

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| Button 按钮 | official | `component-paradigms/ant-design-mobile/button.json` | `component-paradigms/ant-design-mobile/button.html` | 18 / 8 |
| FloatingBubble 浮动气泡 | official | `component-paradigms/ant-design-mobile/floating-bubble.json` | `component-paradigms/ant-design-mobile/floating-bubble.html` | 12 / 8 |

## 数据录入

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| Calendar 日历 | official | `component-paradigms/ant-design-mobile/calendar.json` | `component-paradigms/ant-design-mobile/calendar.html` | 11 / 8 |
| CalendarPicker 日历选择器 | official | `component-paradigms/ant-design-mobile/calendar-picker.json` | `component-paradigms/ant-design-mobile/calendar-picker.html` | 11 / 8 |
| CalendarPickerView 日历选择器视图 | official | `component-paradigms/ant-design-mobile/calendar-picker-view.json` | `component-paradigms/ant-design-mobile/calendar-picker-view.html` | 11 / 8 |
| CascadePicker 级联轮盘选择器 | official | `component-paradigms/ant-design-mobile/cascade-picker.json` | `component-paradigms/ant-design-mobile/cascade-picker.html` | 12 / 8 |
| CascadePickerView 级联轮盘视图 | official | `component-paradigms/ant-design-mobile/cascade-picker-view.json` | `component-paradigms/ant-design-mobile/cascade-picker-view.html` | 11 / 6 |
| Cascader 级联选择 | official | `component-paradigms/ant-design-mobile/cascader.json` | `component-paradigms/ant-design-mobile/cascader.html` | 12 / 8 |
| CascaderView 级联选择视图 | official | `component-paradigms/ant-design-mobile/cascader-view.json` | `component-paradigms/ant-design-mobile/cascader-view.html` | 11 / 7 |
| DatePicker 日期选择器 | official | `component-paradigms/ant-design-mobile/date-picker.json` | `component-paradigms/ant-design-mobile/date-picker.html` | 12 / 8 |
| DatePickerView 日期轮盘视图 | official | `component-paradigms/ant-design-mobile/date-picker-view.json` | `component-paradigms/ant-design-mobile/date-picker-view.html` | 12 / 7 |
| Form 表单 | official | `component-paradigms/ant-design-mobile/form.json` | `component-paradigms/ant-design-mobile/form.html` | 13 / 11 |
| ImageUploader 图片上传 | official | `component-paradigms/ant-design-mobile/image-uploader.json` | `component-paradigms/ant-design-mobile/image-uploader.html` | 10 / 7 |
| Input 输入框 | official | `component-paradigms/ant-design-mobile/input.json` | `component-paradigms/ant-design-mobile/input.html` | 11 / 11 |
| NumberKeyboard 数字键盘 | official | `component-paradigms/ant-design-mobile/number-keyboard.json` | `component-paradigms/ant-design-mobile/number-keyboard.html` | 12 / 7 |
| PasscodeInput 密码输入框 | official | `component-paradigms/ant-design-mobile/passcode-input.json` | `component-paradigms/ant-design-mobile/passcode-input.html` | 13 / 8 |
| Picker 选择器 | official | `component-paradigms/ant-design-mobile/picker.json` | `component-paradigms/ant-design-mobile/picker.html` | 12 / 8 |
| PickerView 选择器视图 | official | `component-paradigms/ant-design-mobile/picker-view.json` | `component-paradigms/ant-design-mobile/picker-view.html` | 11 / 6 |
| SearchBar 搜索框 | official | `component-paradigms/ant-design-mobile/search-bar.json` | `component-paradigms/ant-design-mobile/search-bar.html` | 11 / 8 |
| TextArea 文本域 | official | `component-paradigms/ant-design-mobile/text-area.json` | `component-paradigms/ant-design-mobile/text-area.html` | 13 / 8 |
| TreeSelect 级联选择器 | official | `component-paradigms/ant-design-mobile/tree-select.json` | `component-paradigms/ant-design-mobile/tree-select.html` | 10 / 6 |
| VirtualInput 虚拟输入框 | official | `component-paradigms/ant-design-mobile/virtual-input.json` | `component-paradigms/ant-design-mobile/virtual-input.html` | 12 / 7 |
| 移动筛选 | composition | `component-paradigms/ant-design-mobile/filter.json` | `component-paradigms/ant-design-mobile/filter.html` | 8 / 6 |
| 移动连续表单 | composition | `component-paradigms/ant-design-mobile/form-list.json` | `component-paradigms/ant-design-mobile/form-list.html` | 8 / 7 |
| 安全输入 | composition | `component-paradigms/ant-design-mobile/password-input.json` | `component-paradigms/ant-design-mobile/password-input.html` | 8 / 7 |
| 手写签名 | composition | `component-paradigms/ant-design-mobile/signature.json` | `component-paradigms/ant-design-mobile/signature.html` | 8 / 7 |
| 数量分步流程 | composition | `component-paradigms/ant-design-mobile/quantity-step-workflow.json` | `component-paradigms/ant-design-mobile/quantity-step-workflow.html` | 5 / 7 |
| 附件上传 | composition | `component-paradigms/ant-design-mobile/attachment-uploader.json` | `component-paradigms/ant-design-mobile/attachment-uploader.html` | 8 / 7 |

## 导航

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| CapsuleTabs 胶囊选项卡 | official | `component-paradigms/ant-design-mobile/capsule-tabs.json` | `component-paradigms/ant-design-mobile/capsule-tabs.html` | 10 / 7 |
| IndexBar 序列 | official | `component-paradigms/ant-design-mobile/index-bar.json` | `component-paradigms/ant-design-mobile/index-bar.html` | 9 / 6 |
| JumboTabs 复杂选项卡 | official | `component-paradigms/ant-design-mobile/jumbo-tabs.json` | `component-paradigms/ant-design-mobile/jumbo-tabs.html` | 10 / 7 |
| NavBar 导航栏 | official | `component-paradigms/ant-design-mobile/nav-bar.json` | `component-paradigms/ant-design-mobile/nav-bar.html` | 9 / 6 |
| PageIndicator 分页符 | official | `component-paradigms/ant-design-mobile/page-indicator.json` | `component-paradigms/ant-design-mobile/page-indicator.html` | 9 / 8 |
| ScrollMask 滚动两侧遮罩 | official | `component-paradigms/ant-design-mobile/scroll-mask.json` | `component-paradigms/ant-design-mobile/scroll-mask.html` | 9 / 5 |
| SideBar 侧边导航 | official | `component-paradigms/ant-design-mobile/side-bar.json` | `component-paradigms/ant-design-mobile/side-bar.html` | 9 / 6 |
| Steps 步骤条 | official | `component-paradigms/ant-design-mobile/steps.json` | `component-paradigms/ant-design-mobile/steps.html` | 10 / 6 |
| TabBar 标签栏 | official | `component-paradigms/ant-design-mobile/tab-bar.json` | `component-paradigms/ant-design-mobile/tab-bar.html` | 10 / 7 |
| Tabs 标签页 | official | `component-paradigms/ant-design-mobile/tabs.json` | `component-paradigms/ant-design-mobile/tabs.html` | 12 / 9 |
| 胶囊内容与下拉条件组合 | composition | `component-paradigms/ant-design-mobile/capsule-dropdown.json` | `component-paradigms/ant-design-mobile/capsule-dropdown.html` | 8 / 6 |
| 索引选择 | composition | `component-paradigms/ant-design-mobile/index-selector.json` | `component-paradigms/ant-design-mobile/index-selector.html` | 8 / 6 |
| 多级栏目导航 | composition | `component-paradigms/ant-design-mobile/hierarchy-navigation.json` | `component-paradigms/ant-design-mobile/hierarchy-navigation.html` | 8 / 6 |

## 选择

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| CheckList 可勾选列表 | official | `component-paradigms/ant-design-mobile/check-list.json` | `component-paradigms/ant-design-mobile/check-list.html` | 11 / 9 |
| Checkbox 复选框 | official | `component-paradigms/ant-design-mobile/checkbox.json` | `component-paradigms/ant-design-mobile/checkbox.html` | 12 / 8 |
| Radio 单选框 | official | `component-paradigms/ant-design-mobile/radio.json` | `component-paradigms/ant-design-mobile/radio.html` | 11 / 7 |
| Rate 评分 | official | `component-paradigms/ant-design-mobile/rate.json` | `component-paradigms/ant-design-mobile/rate.html` | 12 / 9 |
| Segmented 分段控制器 | official | `component-paradigms/ant-design-mobile/segmented.json` | `component-paradigms/ant-design-mobile/segmented.html` | 12 / 8 |
| Selector 选择组 | official | `component-paradigms/ant-design-mobile/selector.json` | `component-paradigms/ant-design-mobile/selector.html` | 12 / 8 |
| Slider 滑动输入条 | official | `component-paradigms/ant-design-mobile/slider.json` | `component-paradigms/ant-design-mobile/slider.html` | 12 / 9 |
| Stepper 步进器 | official | `component-paradigms/ant-design-mobile/stepper.json` | `component-paradigms/ant-design-mobile/stepper.html` | 12 / 8 |
| Switch 开关 | official | `component-paradigms/ant-design-mobile/switch.json` | `component-paradigms/ant-design-mobile/switch.html` | 11 / 9 |
| 选择表单 | composition | `component-paradigms/ant-design-mobile/selection-form.json` | `component-paradigms/ant-design-mobile/selection-form.html` | 8 / 6 |

## gesture-motion

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| SwipeAction 滑动操作 | official | `component-paradigms/ant-design-mobile/swipe-action.json` | `component-paradigms/ant-design-mobile/swipe-action.html` | 10 / 6 |
| Swiper 走马灯 | official | `component-paradigms/ant-design-mobile/swiper.json` | `component-paradigms/ant-design-mobile/swiper.html` | 14 / 7 |
| 手势内容与行操作 | composition | `component-paradigms/ant-design-mobile/gesture-content-actions.json` | `component-paradigms/ant-design-mobile/gesture-content-actions.html` | 8 / 6 |

## 平台框架

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| Mobile C 应用框架 | composition | `component-paradigms/ant-design-mobile/app-shell.json` | `component-paradigms/ant-design-mobile/app-shell.html` | 7 / 7 |

## media

| 组件 | 类型 | JSON | HTML | 实物 / 状态 |
| --- | --- | --- | --- | --- |
| 媒体预览 | composition | `component-paradigms/ant-design-mobile/media-preview.json` | `component-paradigms/ant-design-mobile/media-preview.html` | 8 / 6 |

## Alias

| 入口 | canonical |
| --- | --- |
| `mobile.noticebar` | `mobile.notice-bar` |
| `mobile.tabbar` | `mobile.tab-bar` |
| `mobile.navbar` | `mobile.nav-bar` |
| `mobile.textellipsis` | `mobile.ellipsis` |
| `mobile.radio-checkbox` | `mobile.selection-form` |
| `mobile.stepper-steps` | `mobile.quantity-step-workflow` |
| `mobile.swipe` | `mobile.gesture-content-actions` |
