# 完整Skill规范治理

## 权威层级

1. `design-system-contract.json`：全部平台共用的唯一视觉和状态角色。
2. 平台合同：Web读取现有Web D合同；Mobile读取 `mobile-c-platform-contract.json+html`。
3. 整页组合合同：Web读取 `web-composition-contract.md`；Mobile读取 `mobile-page-composition-contract.md+json` 并从对应 starter 创建页面。
4. 大类合同：Web读取现有Web大类合同；Mobile读取 `mobile-component-family-contracts.md`；图表页面读取数据专项合同。
5. 单组件合同：组件专属JSON+HTML，复杂状态机或决策边界追加同名MD。
6. 路由与目录：PRD信号形成组件计划，catalog负责检索，inventory负责范围，verification负责当前通过状态，manifest负责当前文件哈希。

## 规则归位

| 问题范围 | 唯一位置 |
| --- | --- |
| 所有平台的视觉角色 | 唯一Design System |
| Web应用框架与页面区域 | 现有Web D平台和页面合同 |
| Mobile应用框架、返回栈、安全区和滚动 | Mobile C平台合同 |
| Mobile页面类型、区域职责、操作位置和跨页流程 | Mobile整页组合合同 |
| 同类组件的共同节奏 | 对应组件大类合同 |
| 一个组件的结构、状态和交互 | 该组件JSON+HTML+必要MD |
| 图表数据关系与六类运行状态 | 数据可视化合同 |
| 可机器判断的不变量 | 对应专项门禁 |
| 调用顺序与资源路由 | `SKILL.md`和路由合同 |

每项规则只保存在一个权威位置，其他文件通过相对路径引用。运行资源只描述当前采用能力，维护过程保存在Skill外证据中。
