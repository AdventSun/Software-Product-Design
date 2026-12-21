---
name: high-fidelity-prototype-ant-design
description: 为整个系统、单个模块或局部功能新建、检查或增量修改 HTML 高保真原型。结合需求、PRD、项目代码、已有原型、截图或线框，按业务页面分文件交付。使用 Web D 与 Ant Design Web 6.6.1，或 Mobile C 与 Ant Design Mobile 5.42.3，图表采用 AntV 语义。
---

# 高保真原型设计（Ant Design）

## 职责

把产品需求转换成 Web D 或 Mobile C 高保真原型。新建时每套原型使用专用目录，每个独立业务页面对应一个可直接打开的 HTML。

- 每套原型采用一个平台。用户指定多个端时按端分别生成和验收；平台无法从材料判断时再确认。
- Web 固定使用 Web D 与 Ant Design Web 6.6.1；移动端固定使用 Mobile C 与 Ant Design Mobile 5.42.3。
- 负责需求梳理、页面架构、组件选型、视觉与交互、状态、图片内嵌、可访问性和浏览器验收。
- 产物只呈现当前需求采用的页面、组件、状态和业务说明；审查证据独立保存在 Skill 外。
- 产物使用中立的产品、角色、业务与素材命名，不携带来源身份、专属归属或历史清理痕迹。
- 组件范式只提供可嵌入的实物、样式和交互，业务原型保持自身信息结构与文案。

## 动笔前确认范围与现状

先区分只检查、新建和修改。只检查时返回问题所在的文件、复现步骤和建议，不改文件。制作或修改前，用户已说清范围就直接继续。范围不明时，先用实际业务名称询问“这次要做整个系统、一个完整模块，还是模块内的部分功能或页面？”只补问仍不明确的对象、要实现的操作、目标端或版本。等待答复时只读材料。系统级 PRD 或完整代码库本身不能决定本次范围。

从用户指定路径或目标项目查找相关材料。按系统总览和模块链接定位有效 PRD，沿代码中的页面、路由、事件、接口或测试核实现有行为，再打开对应端和版本的原型，核对入口、操作及上下游。原型中的模拟数据不能证明已上线。用户本轮明确要求决定变化，现行 PRD 提供其余规则。证据不一致且会改变交互时只问分歧点。材料缺失时利用已有依据，不推测权限、字段或流程。

| 已确认范围 | 页面安排 |
| --- | --- |
| 整个系统 | 按本期模块梳理导航、共同规则及跨模块主流程。 |
| 一个完整模块 | 覆盖模块内的任务和状态，接入已有上下游入口，未涉及的其他模块不重做。 |
| 部分功能或页面 | 定位承载操作的页面，只改指定交互与直接依赖。例如只改详情页的取消弹窗时，保留列表和筛选，验证取消后返回列表的状态。 |

## 复用已有原型

- 有现行原型时，先查找目标文件的入口和引用，记录受影响页面及操作。沿用当前目录、文件名、导航、有效交互和稳定标识，保留未涉及内容及人工编辑。主稿、业务代码与其他端只作参考，除非用户另有要求。
- 若原型存在未应用的编辑或标注草稿，先核对其对应的 HTML 版本。直接修改源文件会使基于原文件哈希的草稿无法应用。遇到冲突先明确应以哪份内容为准。对已有标注和编辑补丁，检查改动后仍能定位到原控件。
- 只为新增的独立目的地运行初始化脚本。脚本遇到重名文件会另建带版本号的文件，修改已有页面时直接编辑所属 HTML。删除入口或功能时只清理确定失效的引用、事件和状态，保留其他入口仍使用的页面与共用逻辑。仅在明确要求移除页面时删除对应文件。
- 局部修订历史单文件原型时保留其入口和组织方式，不自行拆分或迁移。没有可复用原型时，依据已确认范围新建。若用户点名的原型找不到，先核实位置，不另建重复版本。

## 稳定生成原则

1. **一个权威视觉源**：颜色、字体、间距、圆角、边界、层级和动效只读取 `references/design-system-contract.json`。
2. **一个平台框架**：先读取 `references/cross-platform-routing-contract.md`。Web 使用现有 Web D starter 与页面合同；移动端使用 `mobile-c-platform-contract.json+html`。平台外壳只决定结构与通用交互，不决定业务内容。
3. **一个页面组合合同**：Web 读取现有 Web 页面组合合同；移动端读取 `mobile-page-composition-contract.md+json` 并从 Mobile C starter 创建页面；图表页只追加数据专项合同。
4. **按需加载**：先查询 catalog，再逐个完整读取当前页面真实使用的 JSON+HTML。
5. **先证据后界面**：页面、字段、状态、操作、权限、数据和弹层必须来自用户材料；缺失事实只能使用明确的模拟内容或标为待确认。
6. **先静态门禁后浏览器**：脚本通过不等于视觉通过；最终必须真实查看规定视口和核心流程。

## 资源导航

所有路径均相对于本 Skill 目录。

- `references/design-system-index.md`：Web D 固定规则、读取顺序和不可变项；Web任务先读。
- `references/design-system-contract.json`：唯一机器 Design System，保存 shared、Web D 与 Mobile C。
- `references/web-frozen-baseline.json`：完整Skill内置的270项Web运行资源与合同SHA及必要Web语义快照。
- `references/cross-platform-routing-contract.md`：Web/Mobile判定和数据模式的唯一入口。
- `references/mobile-c-platform-contract.json` + `references/mobile-c-platform-contract.html`：Mobile C 平台结构与可运行实物。
- `references/mobile-page-composition-contract.md` + `references/mobile-page-composition-contract.json`：Mobile完整页面类型、区域职责、操作位置、纵向节奏和跨页流程的唯一合同。
- `references/mobile-component-family-contracts.md`：Mobile组件大类共享规则。
- `references/mobile-component-adoption-contract.md`：把Mobile JSON+HTML落入完整页面的方法。
- `references/mobile-component-specimen-contract.md+json`：Mobile单组件实物展板、JSON反向覆盖、真实Anatomy和首屏密度合同。
- `references/mobile-component-inventory.json`：83个官方组件、16个正式组合和7个轻量Alias，共99个canonical实现与106个路由入口。
- `references/mobile-component-catalog-data.js`：Mobile可视化目录的99个canonical与7个Alias机器数据。
- `references/mobile-component-catalog-index.md`：Mobile查询无法定位时使用的按组件族相对路径索引。
- `references/mobile-component-catalog.html`：Mobile组件实物的可查询可视化目录，仅用于人工浏览。
- `references/mobile-runtime-verification.json`：Mobile组件、浏览器、路由和catalog的当前验收摘要。
- `references/data-visualization-contract.md`：Web/Mobile数据关系、AntV语义、状态与可访问性。
- `references/design-system-component-derivation.json`：Web 组件族到唯一 Design System 的派生关系。
- `references/component-family-contracts.md`：组件大类共享的结构、状态和交互规则；只读当前命中的大类。
- `references/prd-to-component-routing.md`：Web 页面模式、组件和变体路由。
- `references/component-adoption-contract.md`：把组件 JSON+HTML 落入生成页的统一方法，以及原生控件替代禁令。
- `references/normative-architecture.md`：规则归位和维护方法；仅在修改本 Skill 时读取，日常生成不读取。
- `references/component-catalog-data.js`：Web 组件与页面组合范式的可查询目录数据。
- `references/component-catalog-index.md`：冻结Web组件的相对路径索引；Web查询脚本无法定位时再读。
- `references/component-catalog.html`：冻结Web组件的可视化目录。
- `references/component-paradigms/ant-design-web/`：72 个官方组件（含 1 个 Deprecated 兼容入口）与 28 个组合范式的 JSON+HTML；合计 99 个默认生成入口。
- `references/image-assets.md`：Web 图片选择和内嵌规则。
- `references/web-runtime-verification.json`：当前 Web 能力覆盖与验收摘要。
- `scripts/query-runtime-catalog.mjs`：按需求查询已验证 Web 组件与组合范式。
- `scripts/query-full-runtime-catalog.mjs`：保持Web查询结果并追加Mobile路由。
- `assets/mobile-c-starter.html`：唯一可复制的Mobile C整页骨架；平台Preview和组件展板不得代替它。
- `scripts/init-mobile-prototype.mjs`：从Mobile C starter为指定业务页面选取一个页面骨架。
- `scripts/audit-mobile-composition.mjs`：检查Mobile整页区域、标题槽位、页面模式、操作数量、纵向节奏和核心流程覆盖。
- `scripts/audit-mobile-runtime-selectors.mjs`：检查内联JavaScript引用的静态DOM ID是否真实存在。
- `scripts/audit-web-skill-package.mjs`：保持原Web-only Package专项门禁。
- `scripts/audit-web-branch-core.mjs`：独立验证完整Skill中的Web运行分支。
- `scripts/audit-full-skill-package.mjs`：验证完整Skill公共边界和全部平台能力。
- `scripts/audit-requirement-scope.mjs`：检查允许文件、`required_component_ids`与HTML实际采用组件一致。
- `scripts/audit-mobile-platform.mjs`、`scripts/audit-mobile-component.mjs`、`scripts/audit-mobile-colors.mjs`：Mobile C平台、真实组件Anatomy与颜色门禁。
- `scripts/audit-data-visualization.mjs`：Web/Mobile图表页面专项门禁。
- `scripts/audit-cross-platform-routing.mjs`：跨平台正向、Alias和负向路由门禁。
- `assets/web-d-starter.html`：唯一白色 Web D 应用框架种子，不作为业务示例。
- `assets/web-d-list-starter.html`：从同一框架派生的列表页区域种子，直接提供 Search/List Toolbar/Table/Pagination 顺序和基础组件实物；只在 list 模式读取。
- `scripts/init-web-prototype.mjs`：新建原型的强制入口，按 `--pattern base|list` 复制种子并自动避免覆盖既有文件。
- `scripts/embed-image.mjs`：把本地图片转为 data URI 写入 HTML。
- `scripts/audit-single-html.mjs`：检查完整 HTML、外部依赖、重复 ID 和资源。
- `scripts/audit-shell-conformance.mjs`：检查 Web D 壳层、Token、导航、页签和滚动。
- `scripts/audit-web-composition.mjs`：检查页面高度链、内距、列表操作和唯一滚动职责。
- `scripts/audit-ant-component-usage.mjs`：检查生成页是否真实采用命中组件，拒绝原生控件冒充。
- `scripts/audit-ui-quality.mjs`：检查文字下限、状态、focus、motion、链接和交互嵌套。
- `scripts/audit-component-v3-pair.mjs`：维护时检查单组 HTML/JSON 与唯一 V3、身份和相对路径；日常生成不读取脚本源码。
- `scripts/audit-paradigm-authoring.mjs`：维护时全量检查 Web 范式角色、配对和可读实物；日常生成不读取脚本源码。
- `scripts/audit-generated-stability.mjs`：检查同一需求多次生成的框架稳定性。
- `scripts/audit-mobile-generated-stability.mjs`：检查同一Mobile需求三次生成的Mobile C框架稳定性。
- `scripts/build-runtime-index.mjs`：维护时根据两个 Web inventory 重建 catalog data、Markdown 索引和可视化目录。
- `scripts/build-mobile-runtime-index.mjs`：维护时根据Mobile inventory与99个组件合同重建Mobile catalog data、Markdown索引和可视化目录。
- `scripts/build-full-runtime-manifest.mjs`：维护完整技能时重建 `references/full-runtime-manifest.json`。Web 冻结基线中的 `runtime-manifest.json` 保持不变。
- `scripts/audit-web-skill-package.mjs`：维护时检查 Web-only 边界、catalog、manifest、资源和运行依赖。
- `scripts/serve-single-html.mjs`：预览独立组件或历史单文件。产品原型按下文启动整个目录的静态预览。

不要把 `runtime-manifest.json` 或完整 catalog 载入上下文。它们用于覆盖审计；日常生成使用查询脚本。

## 平台与能力路由

1. 读取 `cross-platform-routing-contract.md`，为当前端选择 Web 或 Mobile。
2. Web 保持下述既有读取顺序；不得因完整Skill加入Mobile而改变Web D、组件清单、页面区域或交互。
3. Mobile 依次读取唯一Design System的 `shared` 与 `platforms.mobile`、Mobile C平台合同、Mobile整页组合合同、组件采用合同和实物展板合同。仅新页面从 Mobile starter 创建，再查询组件与命中大类。
4. 指标、图表和分析页面追加 `data-visualization-contract.md`，仍使用当前 Web 或 Mobile 平台外壳。

## Web D 强制读取顺序

生成或大幅修改原型前执行：

1. 读取 `design-system-index.md`。
2. 读取 `design-system-contract.json` 的 `shared` 与 `platforms.web`。
3. 读取 `assets/web-d-starter.html`、`references/component-paradigms/ant-design-web/app-shell.json`、`references/web-composition-contract.md` 和 `references/component-paradigms/ant-design-web/page-layout.json+html`。
   - 页面模式为 list 时，同时完整读取 `assets/web-d-list-starter.html`。新建列表页从该文件创建。
4. 读取 `component-adoption-contract.md`。
5. 整理“需求能力 → 页面模式 → Ant Design 组件 → 状态/弹层”清单。
6. 运行组件查询：

   ```bash
   node scripts/query-runtime-catalog.mjs --platform web --query "需求关键词"
   ```

7. 按查询结果读取当前组件所属的 `component-family-contracts.md` 章节。
8. 对每个实际采用的候选，先完整读取 JSON，再立即读取同名 HTML。JSON 决定结构、API、状态、边界与路由；HTML 中只复用对应 `data-ant-component` 实物及其必要 CSS/JS。

Mobile查询结果将平台固定组件与业务组件分开：`fixed_component_ids`固定包含App Shell、NavBar、TabBar和SafeArea，`required_component_ids`来自当前需求；生成完整页面时使用合并后的`all_required_component_ids`与`all_audit_components`写入当前页面的 scope。需求调整时同步更新组件、页面和流程清单，不能在实现过程中遗失已确定项。

查询结果非空时，最终组件采用审计必须传入完整 `audit_components`；省略 `--require-components` 得到的通过结果不构成验收。Loading、Empty、Error 等运行态也属于该清单，按 `component-adoption-contract.md` 使用带身份的隐藏状态根，不生成可见调试切换器。

查询结果中的非默认或未验证入口按组件 JSON 的路由条件处理。

## 权威应用

- starter 决定应用外壳；`web-composition-contract.md` 决定页面组合；组件大类合同决定共同节奏；单组件 JSON+HTML 决定具体结构、状态与交互。
- Topbar 是业务路径 Breadcrumb 的唯一位置；`data-page-titlebar` 只放唯一页面标题、必要状态和页面级操作，禁止重复 Breadcrumb 或页面副标题。必要说明进入 Page Body 的对应内容模块。
- 不在业务 HTML 中重新定义第二套 Token、导航、系统页签、滚动模型或浮层选择。
- 组件 Preview 只提供局部实物，不得复制说明外壳、其他示例组件或页面框架。
- 任何新问题按 `normative-architecture.md` 归位；禁止直接把局部故障追加成全局禁令。
- 生成结果必须通过组件采用审计，组件选择与实现不得绕过查询清单、组件大类合同或单组件合同。

## Mobile C 权威应用

- Mobile C固定使用52px NavBar、按需求出现的44px内容Tabs、唯一正文滚动区和四项72px TabBar。
- NavBar保留对称的44px左右槽位；标题保持几何居中。二至四级页面使用明确返回栈并恢复滚动、筛选和输入状态。
- 根页即使没有返回动作也保留左侧44px布局槽；二至四级页面隐藏只属于一级目的地的TabBar。
- 语义触控区不小于44×44px，相邻目标保持至少8px间隔；可编辑输入使用16px字号，普通正文使用14px，可见辅助文字不低于12px。
- 页面处理顶部与底部安全区，固定栏为正文预留滚动内距；横屏仍保持可读、可触达且无页面横向滚动。
- Dialog、Popup、ActionSheet、Picker、CalendarPicker、Toast和Mask按职责选择；浮层关闭后恢复触发位置与焦点。
- 完整页面必须使用 `data-page-pattern` 声明 list、detail、form、state、data 或 mixed，并按 Mobile整页组合合同放置搜索筛选、连续列表、详情内容、表单错误和底部操作。
- 单个底部操作占满可用宽度，双操作等宽并保持8px间隔；短内容详情和表单的操作区贴住可用区底部。纵向间距只由一个父级 `data-page-stack` 负责。
- 手势能力同时提供可见点击入口；图标按装饰、表达含义和交互控制三种语义分别处理可访问性。

## 生成流程

1. 从本次范围内的材料提取平台、页面、角色、核心流程、数据、状态、权限、操作和弹层清单。修订时区分保留、新增、修改和移除。
2. 确定平台及列表、详情、表单、状态、数据或混合模式；先建立“业务页面 → 相对文件名 → 入口 → 核心操作 → 下一步/返回”对应关系，再按页查询组件。Mobile 每页的 scope 保存本页完整组件、screen 与涉及的 flow，总流程按需求逐条验收。
3. 在选定的原型目录中，仅对新页面用 `init-web-prototype.mjs` 或 `init-mobile-prototype.mjs` 创建 HTML。Web 列表使用 `--pattern list`，Mobile 传入对应 `--pattern`、层级 `--level` 和必要的上级页面 `--parent`。已有原型按上文就地修订。
4. Web读取 `component-adoption-contract.md`；Mobile读取 `mobile-page-composition-contract.md+json`、`mobile-component-adoption-contract.md` 与 `mobile-component-specimen-contract.md`；图表页面追加 `data-visualization-contract.md`。按当前平台合同把命中组件嵌入唯一页面宿主。
5. 从唯一 Design System 映射 CSS 变量；页面没有采用的组件不加载、不展示。
6. 逐文件实现页面正文，按实际页面清单替换 starter 的导航示例，将菜单、系统页签、底部导航和业务操作连接到页面清单中的相对 URL，并标明当前选中项。
7. 添加稳定的页面、路由、弹层和滚动属性；逐项核对页面/流程矩阵，移除全部 `data-starter-placeholder`，保证交互定位、关键状态和后续维护一致。
8. 需要图片时先写唯一 `__PROTOTYPE_IMAGE_*__` 占位符，再用 `embed-image.mjs inject` 写回；最终不得残留占位符。
9. 运行门禁，分析失败原因后修复；禁止通过删标记、放宽版本或跳过 Token 规避。
10. 启动本地预览；普通组件按自身职责验证，完整外壳、完整页面和最终原型检查四个正式视口、当前主页面和至少一条核心流程，完成后关闭服务。

## 原型目录与页面契约

下列目录和拆页约定适用于新建及已经按页分文件的原型。修订历史单文件时优先遵循[复用已有原型](#复用已有原型)，按实际入口预览、验收和交付。

- 用户指定的位置优先。已有项目复用实际目录。从模块 PRD 生成原型时，沿目录向上找到所属项目，在与 `prd/` 同级的 `界面原型/` 中交付。全新项目才从工作区根目录创建 `<项目名>/`，其中并列建立 `prd/` 和 `界面原型/`。
- 只有一端时可直接使用 `界面原型/index.html`。分端交付时，按实际端名使用 `界面原型/<端名>/index.html`，例如 `管理端/`、`客人手机端/`。需要并存多个整套版本时，在对应端内按版本分目录。更新已有交付时沿用指定版本与入口。
- 以下命令中的“原型目录”指含本次 `index.html` 的目录。逐页初始化、目录审计和预览均使用这个目录。初始化脚本接收目标文件的实际路径，例如 `node scripts/init-mobile-prototype.mjs "/项目路径/酒店管理系统/界面原型/客人手机端/room-detail.html" --pattern detail --title "房型详情" --parent index.html`。
- `index.html` 直接呈现业务入口页。其余独立目的地各用一个有业务含义的文件名。例如同一订房原型目录包含 `index.html`（房型列表）、`room-detail.html`（房型详情）、`booking-form.html`（填写订单）。单页需求也使用专用目录，仅生成所需页面。
- 列表、详情、表单等按需求中的独立目的地拆分。筛选、弹窗、抽屉、同页内容 Tabs 和加载/空/错状态留在所属文件。每份 HTML 只包含当前业务页正文，Web 使用一个 `data-page-scope`，Mobile 使用一个 `data-mobile-screen`。组件范式中的“单 HTML”约束适用于单个页面或展板。
- 跨页入口使用相对 `href`。表单可用相对 `action`；需先校验或用按钮跳转时，将相对目标写入 `data-page-href` 并由事件处理器实际导航。根据需要用 URL 参数传递模拟对象 ID，在预览的同一来源下恢复筛选、草稿、滚动和已打开的页签。子页直接打开或刷新时有合理默认数据和可用的上级入口。
- 交付时给出原型目录和 `index.html` 的路径。PRD、验收记录和 scope 存在原型目录之外。
- 每个页面包含完整 `doctype`、`html`、`head`、内联 `style`、`body` 和 `script`。
- 不依赖 npm、CDN、外部字体、网络图片、后端接口或其他 UI 组件库。
- 图片最终使用 data URI；视频和音频使用本地声明资源或内嵌数据，并遵循对应媒体合同。
- 菜单、Tabs、筛选、分页、上传、表单校验、浮层、通知和媒体等需求涉及的交互必须真实可用。
- 业务模拟数据应自然、可读且能展示边界，不能使用整齐空洞的“示例1/示例2”。

## 目录与逐页验收

整套交付时核对本期所有独立目的地。局部修改时先对照文件变化，确认没有重建无关页面。对按页分文件的原型运行整个目录的静态导航检查，核实从入口可达、无悬空链接。历史单文件只做适用的单页检查，按实际文件名预览和交付。动态参数、提交结果与返回状态在浏览器中验证。

```bash
python3 scripts/audit-prototype-directory.py "原型目录"
```

整套交付逐页运行对应平台的下列命令。局部修改检查新增、修改和直接受影响的页面，用各页保留与新增能力的完整组件清单验收，回归原有入口、返回路径和相邻操作。数据可视化专项只在含图表的页面运行。交付时列明变动文件、验证过的范围、已有问题和未验证项，不将局部通过表述为整套通过。

## Web门禁

```bash
node scripts/audit-single-html.mjs "原型目录/当前页.html"
node scripts/audit-shell-conformance.mjs "原型目录/当前页.html"
node scripts/audit-web-composition.mjs "原型目录/当前页.html"
node scripts/audit-ui-quality.mjs "原型目录/当前页.html" --strict
node scripts/audit-ant-component-usage.mjs "原型目录/当前页.html" --require-components "查询结果中的 audit_components，以逗号分隔"
```

## Mobile门禁

```bash
node scripts/audit-single-html.mjs "原型目录/当前页.html"
node scripts/audit-mobile-platform.mjs "原型目录/当前页.html"
node scripts/audit-mobile-composition.mjs "原型目录/当前页.html" --project-page --scope "当前页面范围.json"
node scripts/audit-mobile-ui-quality.mjs "原型目录/当前页.html"
node scripts/audit-mobile-runtime-selectors.mjs "原型目录/当前页.html"
node scripts/audit-mobile-component.mjs "原型目录/当前页.html" --require-components "查询结果中的 all_audit_components，以逗号分隔"
node scripts/audit-mobile-colors.mjs "原型目录/当前页.html" --contracts "查询结果中的 all_audit_components，以逗号分隔"
node scripts/audit-requirement-scope.mjs "原型目录/当前页.html" --scope "当前页面范围.json"
```

## 数据可视化门禁

先运行当前平台的Web或Mobile门禁，再运行：

```bash
node scripts/audit-data-visualization.mjs "原型目录/当前页.html"
```

完整Skill维护时分别运行 `audit-web-branch-core.mjs`、`audit-cross-platform-routing.mjs`、`audit-requirement-scope.mjs` 和 `audit-full-skill-package.mjs`。

从原型专用目录启动同源预览，在浏览器中打开实际入口（新建项目为 `/index.html`）。逐步点击核心流程，核对地址栏中的 HTML 文件名和业务数据，验证直达子页、刷新、浏览器后退及页面返回操作。

```bash
python3 -m http.server 0 --bind 127.0.0.1 --directory "原型目录"
```

Web完整外壳、完整页面和最终原型覆盖 `1920x1080`、`1440x900`、`1366x768`、`1280x720`。Mobile完整外壳、完整页面和最终原型覆盖 `375x812`、`390x844`、`414x896`、`844x390`：

- 首屏非空，文本不遮挡、不裁切、不低于字号下限。
- 若移动端原型随附编辑工作台，从交付入口直接打开含底部导航的一级页。在较矮的桌面浏览器窗口中，确认首次预览无需手动缩放即可同时看到手机顶栏和完整底栏，并点击底栏入口验证跳转。
- 页面无横向溢出和双纵向滚动；宽表仅局部横滚。
- 跨文件切换后，导航选中项、系统页签与目标页面一致。
- 若页面有内容 Tabs，至少切换一个非激活 Tab，确认面板真实变化且隐藏内容不占布局。
- 核心流程出现浮层时，验证焦点进入、Escape/具名按钮关闭、关闭后回焦和背景不误滚动。
- Mobile对scope中的每条 `required_flow` 分别完成浏览器闭环；报告逐条记录入口、关键校验、结果状态和下一页面/返回，任一未执行不得声明整体通过。
- 图片实际加载；Console/Page error 和外部请求均为 0。

以下稳定性检查用于重复生成验证。对同一需求在独立临时目录生成三次，不在用户的原型目录中增加试验版本。局部修订以原稿对照和交互回归为准。

Web 使用以下命令。

```bash
node scripts/audit-generated-stability.mjs --platform web --require-count 3 "原型1/当前页.html" "原型2/当前页.html" "原型3/当前页.html"
```

Mobile 使用以下命令。

```bash
node scripts/audit-mobile-generated-stability.mjs --require-count 3 "原型1/当前页.html" "原型2/当前页.html" "原型3/当前页.html"
```

Web保持Web D框架、Token、导航顺序、系统页签、滚动和浮层选型一致。Mobile保持Mobile C版本、Token、NavBar/Tabs/TabBar几何、一级信息架构签名、页面栈、滚动所有权、浮层选型和通用交互一致。

## 长任务状态

跨页面或上下文缩减时保留一份最小状态：需求证据、页面清单、角色、核心流程、已选择页面模式、已读 JSON+HTML、组件映射、唯一 Design System 版本、完成项、待办、测试结果和未决问题。恢复后先核对这份状态，不重新选择主色、导航、页签、圆角、浮层或滚动模型。
