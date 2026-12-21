# Mobile组件采用合同

## 采用顺序

1. 通过跨平台路由确认Mobile。
2. 读取唯一Design System的 `shared` 与 `platforms.mobile`。
3. 读取 `mobile-c-platform-contract.json+html`。
4. 读取 `mobile-page-composition-contract.md+json`，并从 `assets/mobile-c-starter.html` 创建完整页面。
5. 运行 `query-full-runtime-catalog.mjs --platform mobile --query "需求关键词"`。
6. 读取命中组件所属的大类章节。
7. 读取 `mobile-component-specimen-contract.md`，确认展板DOM和JSON反向覆盖要求。
8. 对每个实际采用组件先完整读取JSON，再立即读取同名HTML；复杂组件按路由追加MD。

## JSON职责

JSON保存组件身份、官方版本、适用边界、Anatomy、值模型、状态、交互、响应式、无障碍、Design System映射和验收条件，并通过 `json_to_html_coverage` 与 `html_audit_profile` 约束同名HTML。

## HTML职责

HTML是组件实物范式展板，直接成组展示组件变体、适用状态、边界和核心交互。组件真实Anatomy根使用稳定的 `data-ant-mobile-component`，局部CSS与JavaScript只服务当前组件。

## 页面采用

- 从Preview提取目标组件根、必要局部样式和交互，不提取Preview说明区域或页面框架。
- 完整页面只包含一个Mobile C应用根、一个页面级纵向滚动区和当前流程需要的浮层。
- 完整页面的页面类型、区域职责、返回栈、操作位置和纵向节奏由 `mobile-page-composition-contract.md` 决定，不从单组件Preview推导整页结构。
- `required_component_ids`、`audit_components`与实际DOM保持一致。
- 每页的 scope 保存本页查询结果中的完整组件清单、页面标识和涉及的流程清单；最终必须同时通过组件采用、需求范围和整页组合门禁。
- 运行状态通过真实操作或稳定测试接口到达，不在业务页面展示调试切换器。
- 相邻区块的纵向间距只由同一个父容器或相邻关系规则负责，不同时叠加前一区块的底部间距和后一区块的顶部间距。
- 页面内按钮、NoticeBar和下一内容模块之间使用8px、12px或16px的单一节奏值；不得用空白容器或重复margin、padding制造间隔。
- Popup、Dialog等浮层的操作区按实际操作数量自适应，单操作占满可用宽度，双操作等宽，三个及以上短操作使用纵向操作集合。

## 页面文件交付

原型目录中的每个页面包含完整doctype、内联CSS、内联JavaScript和已内嵌媒体。图片使用Data URI或合同声明的同文件资源表达，跨页入口使用目标 HTML 的相对路径。

## 验收

- 375×812、390×844、414×896和844×390视口均可读、可触达。
- 触控、键盘、返回、浮层、焦点恢复、安全区、滚动与横屏行为符合平台合同。
- Console、Page error和外部网络请求均为0。
