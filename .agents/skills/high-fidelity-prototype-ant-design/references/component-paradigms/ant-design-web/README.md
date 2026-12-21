# Ant Design Web 组件范式索引

## 固定范围

- 平台：Web
- 版本：6.6.1
- 官方组件：72 对 HTML+JSON
- 应用组合与基础能力：28 对 HTML+JSON
- 总计：100 对 HTML+JSON

本目录是生成原型时读取的本地运行时范式，不包含 GitHub 链接、commit、源码文件清单、测试日志或 QA 截图。所有路径均相对于本目录。

## 读取规则

1. 先通过运行目录查询命中唯一 canonical 组件；只在核对组件版本、官方/组合边界或兼容别名时读取 inventory 中的目标记录，不先加载完整 inventory。
2. 每个实际使用的组件必须同时读取同名 JSON 与 HTML。
3. JSON 用于结构、状态、Token、交互、可访问性和使用边界；HTML 用于视觉、布局、密度和可运行交互。
4. 不读取与当前需求无关的组件，不根据文件名猜测组件行为。
5. 页面级组合必须同时读取其内部使用的官方组件范式。
6. `app-shell.json+html` 是唯一全局应用框架；`layout` 只提供结构原语，`main-sidenav`、`tab-bar` 和 `page-layout` 只在 app-shell 指定区域内工作。
7. 内容区横向入口读取 `menu` 与 `dropdown`。

## 官方组件

- `affix`：`./affix.json` + `./affix.html`
- `alert`：`./alert.json` + `./alert.html`
- `anchor`：`./anchor.json` + `./anchor.html`
- `app`：`./app.json` + `./app.html`
- `auto-complete`：`./auto-complete.json` + `./auto-complete.html`
- `avatar`：`./avatar.json` + `./avatar.html`
- `badge`：`./badge.json` + `./badge.html`
- `border-beam`：`./border-beam.json` + `./border-beam.html`
- `breadcrumb`：`./breadcrumb.json` + `./breadcrumb.html`
- `button`：`./button.json` + `./button.html`
- `calendar`：`./calendar.json` + `./calendar.html`
- `card`：`./card.json` + `./card.html`
- `carousel`：`./carousel.json` + `./carousel.html`
- `cascader`：`./cascader.json` + `./cascader.html`
- `checkbox`：`./checkbox.json` + `./checkbox.html`
- `collapse`：`./collapse.json` + `./collapse.html`
- `color-picker`：`./color-picker.json` + `./color-picker.html`
- `config-provider`：`./config-provider.json` + `./config-provider.html`
- `date-picker`：`./date-picker.json` + `./date-picker.html`
- `descriptions`：`./descriptions.json` + `./descriptions.html`
- `divider`：`./divider.json` + `./divider.html`
- `drawer`：`./drawer.json` + `./drawer.html`
- `dropdown`：`./dropdown.json` + `./dropdown.html`
- `empty`：`./empty.json` + `./empty.html`
- `flex`：`./flex.json` + `./flex.html`
- `float-button`：`./float-button.json` + `./float-button.html`
- `form`：`./form.json` + `./form.html`
- `grid`：`./grid.json` + `./grid.html`
- `icon`：`./icon.json` + `./icon.html`
- `image`：`./image.json` + `./image.html`
- `input`：`./input.json` + `./input.html`
- `input-number`：`./input-number.json` + `./input-number.html`
- `layout`：`./layout.json` + `./layout.html`（仅结构原语，不是第二套应用框架）
- `list`：`./list.json` + `./list.html`
- `listy`：`./listy.json` + `./listy.html`（6.6.0 起的高性能列表；新页面默认使用，`list` 仅用于维护旧页面）
- `masonry`：`./masonry.json` + `./masonry.html`
- `mentions`：`./mentions.json` + `./mentions.html`
- `menu`：`./menu.json` + `./menu.html`
- `message`：`./message.json` + `./message.html`
- `modal`：`./modal.json` + `./modal.html`
- `notification`：`./notification.json` + `./notification.html`
- `pagination`：`./pagination.json` + `./pagination.html`
- `popconfirm`：`./popconfirm.json` + `./popconfirm.html`
- `popover`：`./popover.json` + `./popover.html`
- `progress`：`./progress.json` + `./progress.html`
- `qr-code`：`./qr-code.json` + `./qr-code.html`
- `radio`：`./radio.json` + `./radio.html`
- `rate`：`./rate.json` + `./rate.html`
- `result`：`./result.json` + `./result.html`
- `segmented`：`./segmented.json` + `./segmented.html`
- `select`：`./select.json` + `./select.html`
- `skeleton`：`./skeleton.json` + `./skeleton.html`
- `slider`：`./slider.json` + `./slider.html`
- `space`：`./space.json` + `./space.html`
- `spin`：`./spin.json` + `./spin.html`
- `splitter`：`./splitter.json` + `./splitter.html`
- `statistic`：`./statistic.json` + `./statistic.html`
- `steps`：`./steps.json` + `./steps.html`
- `switch`：`./switch.json` + `./switch.html`
- `table`：`./table.json` + `./table.html`
- `tabs`：`./tabs.json` + `./tabs.html`
- `tag`：`./tag.json` + `./tag.html`
- `time-picker`：`./time-picker.json` + `./time-picker.html`
- `timeline`：`./timeline.json` + `./timeline.html`
- `tooltip`：`./tooltip.json` + `./tooltip.html`
- `tour`：`./tour.json` + `./tour.html`
- `transfer`：`./transfer.json` + `./transfer.html`
- `tree`：`./tree.json` + `./tree.html`
- `tree-select`：`./tree-select.json` + `./tree-select.html`
- `typography`：`./typography.json` + `./typography.html`
- `upload`：`./upload.json` + `./upload.html`
- `watermark`：`./watermark.json` + `./watermark.html`

## 应用组合与基础能力

- `app-shell`：`./app-shell.json` + `./app-shell.html`（生成任何 Web 页面时强制先读取）
- `audio-viewer`：`./audio-viewer.json` + `./audio-viewer.html`
- `back-to-top`：`./back-to-top.json` + `./back-to-top.html`
- `button-responsive-actions`：`./button-responsive-actions.json` + `./button-responsive-actions.html`
- `button-pill`：`./button-pill.json` + `./button-pill.html`
- `captcha`：`./captcha.json` + `./captcha.html`
- `color-system`：`./color-system.json` + `./color-system.html`
- `datepicker`：`./datepicker.json` + `./datepicker.html`
- `field-setting`：`./field-setting.json` + `./field-setting.html`
- `formitem`：`./formitem.json` + `./formitem.html`
- `global`：`./global.json` + `./global.html`
- `image-viewer`：`./image-viewer.json` + `./image-viewer.html`
- `main-sidenav`：`./main-sidenav.json` + `./main-sidenav.html`
- `metric-card`：`./metric-card.json` + `./metric-card.html`
- `multiselect`：`./multiselect.json` + `./multiselect.html`
- `number-input`：`./number-input.json` + `./number-input.html`
- `page-header`：`./page-header.json` + `./page-header.html`
- `page-layout`：`./page-layout.json` + `./page-layout.html`
- `rating`：`./rating.json` + `./rating.html`
- `rich-text`：`./rich-text.json` + `./rich-text.html`
- `scrollbar`：`./scrollbar.json` + `./scrollbar.html`
- `sidenav`：`./sidenav.json` + `./sidenav.html`
- `tab`：`./tab.json` + `./tab.html`
- `tab-bar`：`./tab-bar.json` + `./tab-bar.html`
- `table-form`：`./table-form.json` + `./table-form.html`
- `toolbar-search`：`./toolbar-search.json` + `./toolbar-search.html`
- `typography-system`：`./typography-system.json` + `./typography-system.html`
- `video-viewer`：`./video-viewer.json` + `./video-viewer.html`
