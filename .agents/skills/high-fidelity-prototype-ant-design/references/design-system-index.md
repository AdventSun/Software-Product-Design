# Web D 唯一规范入口

Web 原型逐页使用 Ant Design Web 6.6.1，视觉和交互固定为 Web D V3。各业务页在原型目录中独立保存。

## 权威分层

- 全局基础：`design-system-contract.json`
- Web D 平台：`assets/web-d-starter.html`、`app-shell.json`、`web-composition-contract.md`、`page-layout.json+html`
- 组件大类：`component-family-contracts.md`、`design-system-component-derivation.json`
- 单组件：当前任务实际采用的 JSON+HTML

规则归位和维护方法见 `normative-architecture.md`；日常生成不需要读取该维护文件。

## 读取顺序

1. `design-system-contract.json#/shared`
2. `design-system-contract.json#/platforms/web`
3. `assets/web-d-starter.html`
4. `component-paradigms/ant-design-web/app-shell.json`
5. `web-composition-contract.md`
6. `component-paradigms/ant-design-web/page-layout.json+html`
7. 通过 `query-runtime-catalog.mjs` 得到组件读取计划
8. 只读取命中组件所属的大类章节及对应 JSON+HTML

## 不可变项

- 唯一组件体系：Ant Design Web 6.6.1。
- 唯一风格：Web D；不得另建 Ant 官方主题、个人主题或业务主题。
- 固定应用壳层：196/56px 侧栏、48px 顶栏、40px 系统页签和唯一 Workspace。
- 侧栏固定纯白表面、轻分隔线和浅主色选中态；禁止深色或渐变侧栏。
- 正文与控件 14px；辅助文字不低于 12px。
- 控件圆角 4px、普通模块 6px、浮层 10px。
- 页面浅灰画布、纯白模块、轻边界；无大面积框架渐变。
- Warning 与 Danger 使用独立语义角色。
- 页面级一个纵向滚动 owner；表格、媒体和浮层仅按各自合同局部滚动。

`app-shell.html` 仅供人工查看完整框架能力，不是业务页面复制源。组件 HTML 没展示某项能力，不代表可以自由设计；先确定组件族，再完整读取对应 JSON+HTML。
