# 跨平台路由合同

## 判定顺序

1. 用户明确指定 Web 或移动端时，直接采用该平台。
2. 未明确指定时，从设备尺寸、输入方式、导航结构、任务密度和使用场景判断。
3. 用户要求交付多个端时，按端分别选择平台和输出目录。材料涉及多端但本次交付范围不清时，仅确认目标端。
4. 同一套原型使用一个平台，响应式 Web 仍属于 Web。

## 平台信号

| 平台 | 主要信号 | 固定体系 | 查询入口 |
| --- | --- | --- | --- |
| Web | 桌面浏览器、键鼠、宽表、批量、配置、审批、运营工作区 | Web D + Ant Design Web 6.6.1 | `query-runtime-catalog.mjs --platform web` |
| Mobile | 手机、App、小程序、触摸、扫码、定位、底部导航、单手任务 | Mobile C + Ant Design Mobile 5.42.3 | `query-full-runtime-catalog.mjs --platform mobile` |

数据可视化是页面能力模式，不改变设备平台。Web数据沿用Web D外壳，Mobile数据沿用Mobile C外壳。

## 输出合同

平台判定后形成以下记录：

```json
{
  "platform": "web|mobile",
  "evidence": ["用户指定或材料中的平台信号"],
  "page_mode": "list|detail|form|state|data",
  "fixed_sources": [],
  "required_component_ids": [],
  "audit_components": []
}
```

## 读取顺序

- Web：继续读取 `design-system-index.md` 规定的现有Web链路。
- Mobile：读取 `design-system-contract.json#/shared`、`#/platforms/mobile`、`mobile-c-platform-contract.json+html`、命中的Mobile大类章节和组件采用合同。
- Data：在平台链路上追加 `data-visualization-contract.md`。

## 验收

- 相同Web需求通过完整入口与Web专项入口获得相同的Web组件计划。
- Mobile正向需求命中明确组件；轻量Alias解析为canonical组件且不产生实现文件。
- 桌面专属负向需求不会路由到Mobile组件。
- `required_component_ids`与最终采用组件保持一致。
