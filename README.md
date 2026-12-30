# 产品设计与 Codex 技能

这里收录了 5 个产品设计案例和 8 个项目级 Codex 技能。第一次看原型，建议从[活动小组管理系统](活动小组管理系统/界面原型/index.html)开始。对照[需求文档（PRD）](活动小组管理系统/prd/20261209活动小组管理系统PRD-v1.md)，在活动详情、小组详情和活动汇总三个页面里走一遍报名、审批和到场登记。

## 项目导航

| 项目 | 需求文档 | 原型入口 | 验收记录 |
| --- | --- | --- | --- |
| 活动小组管理系统 | [分组报名与到场登记](活动小组管理系统/prd/20261209活动小组管理系统PRD-v1.md) | [活动详情](活动小组管理系统/界面原型/index.html) | [桌面 Web 端](活动小组管理系统/验收/原型验收.md) |
| 酒店日常订房管理系统 | [订房、改期与入住](酒店日常订房管理系统/prd/20261209酒店日常订房管理系统PRD-v1.md) | [管理 Web 端 v1](酒店日常订房管理系统/界面原型/管理Web端/v1/index.html) · [客人手机端 v2](酒店日常订房管理系统/界面原型/客人手机端/v2/index.html) | [管理端](酒店日常订房管理系统/界面原型/管理Web端/验收/v1/验收记录.md) · [客人端](酒店日常订房管理系统/界面原型/客人手机端/验收/v2/验收记录.md) |
| 实验室管理系统 | [系统总览](实验室管理系统/prd/20261209实验室管理系统总览PRD-v1.md) · [四份模块 PRD](实验室管理系统/prd/) | [实验室工作台](实验室管理系统/界面原型/index.html) | [桌面 Web 端](实验室管理系统/验收/20261209桌面原型验收记录.md) |
| 智慧图书馆系统 | [图书借阅、续借与归还](智慧图书馆系统/prd/20261213图书借阅管理PRD-v1.md) | 暂无 | — |
| 蛋糕店铺管理系统 | [预订、制作与收银](蛋糕店铺管理系统/prd/20261213蛋糕店铺管理系统PRD-v1.md) | 暂无 | — |

想看业务规则如何落到技术设计，可以从实验室的[架构与技术选型](实验室管理系统/架构设计/架构与技术选型.md)读起，再对照[数据库设计说明](实验室管理系统/数据库设计/数据库设计说明.md)、[全局 ER 图](实验室管理系统/数据库设计/ER图/全局ER图.svg)、[建表脚本](实验室管理系统/数据库设计/schema.sql)和[资源交接验收脚本](实验室管理系统/数据库设计/资源交接验收.sql)。

## 本地预览

查看单端原型时，用浏览器打开表中对应的 `index.html` 即可。各业务页面保存在独立的 HTML 文件中，复制原型时请保留整个目录。

**体验酒店双端联动**时，在工作区根目录运行以下命令，让两个端共用同一个本地地址。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory "酒店日常订房管理系统/界面原型"
```

1. 在同一浏览器窗口的两个标签页中打开[管理 Web 端](http://127.0.0.1:8000/管理Web端/v1/)和[客人手机端](http://127.0.0.1:8000/客人手机端/v2/)。
2. 在管理端用演示手机号 `13800000001` 代客订房，记下订单号。
3. 在客人端进入「我的」，用同一号码和页面显示的验证码完成验证，在「我的订单」中核对订单号。

演示订单保存在当前浏览器中。预览结束后，在终端按 `Ctrl+C` 停止服务。

## 通过 GitHub Actions 自助部署

共享服务器的访问 IP 为 `120.76.63.237`，仅开放 `8095`、`8096` 和 `8080` 三个网站端口，**最多同时部署 3 个原型站点**。每个站点占用一个端口，`8080` 仅供酒店双端使用。

1. 打开 [GitHub Actions → 发布界面原型](https://github.com/AdventSun/Software-Product-Design/actions/workflows/deploy-hotel.yml)，点击 **Run workflow**，选择 `main` 分支和要发布的项目，填写空闲端口后运行。
2. 更新已有站点时，选择原项目并填写原端口。若可用端口都已占用，请先通过 [GitHub Actions → 停止发布界面原型](https://github.com/AdventSun/Software-Product-Design/actions/workflows/stop-prototype.yml) 停止不再使用的站点，等端口释放后再部署。

部署成功后，按所选端口访问 [8095 站点](http://120.76.63.237:8095/) 或 [8096 站点](http://120.76.63.237:8096/)。酒店双端部署在 `8080` 时，可分别打开[管理端](http://120.76.63.237:8080/admin/)和[客人端](http://120.76.63.237:8080/guest/)。停止与恢复步骤以及新增项目的方法见[部署说明](部署/README.md)。

## 在 Codex 中使用技能

用 Codex 打开本工作区，新建对话，按任务选择一条请求即可。左栏链接指向 [`.agents/skills/`](.agents/skills/) 下对应的 `SKILL.md`。

| 任务 | 可直接发送的请求 |
| --- | --- |
| [编写或修订 PRD](.agents/skills/prd-outputs-interactive/SKILL.md) | `$prd-outputs-interactive 更新智慧图书馆系统的借阅管理 PRD，只梳理读者手机端的续借条件、失败提示和成功后的到期日。` |
| [评审架构与技术选型](.agents/skills/senior-architect/SKILL.md) | `$senior-architect 对照实验室管理系统的 PRD，评审现有架构如何处理设备交接，列出需要补充的约束和验证方法。` |
| [设计数据库](.agents/skills/database-design/SKILL.md) | `$database-design 根据活动小组管理系统的 PRD 设计报名表结构，说明如何防止重复报名，以及取消后如何保留历史。` |
| [生成高保真原型](.agents/skills/high-fidelity-prototype-ant-design/SKILL.md) | `$high-fidelity-prototype-ant-design 根据蛋糕店铺管理系统 PRD 的 P0 需求，制作电脑 Web 端订单列表和详情原型，以 index.html 为列表入口。` |
| [添加业务标注](.agents/skills/prototype-annotation/SKILL.md) | `$prototype-annotation 对照活动小组管理系统的 PRD，给界面原型/group.html 中的撤回申请操作标注可用条件和操作结果。` |
| [生成原型画布](.agents/skills/prototype-canvas/SKILL.md) | `$prototype-canvas 根据活动小组管理系统/界面原型/group.html 生成画布，只展示该文件内的审批状态和弹窗。` |
| [可视化编辑](.agents/skills/html-editor/SKILL.md) | `$html-editor 打开活动小组管理系统/界面原型/group.html，让我在本地工作台调整按钮文字和位置。` |
| [编写人工代码审查指南](.agents/skills/manual-code-review/SKILL.md) | `$manual-code-review 梳理活动小组管理系统原型的报名和取消报名流程，按事件生成带流程图、伪代码、源码链接和审查要点的阅读指南。` |

原型画布每次处理一个自包含 HTML，跨文件跳转需分开梳理。使用可视化编辑器时，请在请求中明确写出 `$html-editor`。

## 交付目录与依赖

- **PRD** 在目标项目或独立模块的 `prd/` 下新建 `YYYYMMDD<需求主题>PRD-v1.md`。按端或模块分册时用文件名区分，修订时在原路径更新主稿。只写 PRD 时无需创建原型目录。
- **原型** 单端入口通常为 `界面原型/index.html`。多端按端分目录，有独立版本时再分版本目录，例如 `界面原型/客人手机端/v2/index.html`。标注、画布和编辑器沿用选定的端和版本。
- **本地编辑器** 已打包的原型在入口旁附有 `启动脚本/`，需要 Python 3.9+ 和 Node.js 18+。按系统运行 `原型编辑器.command`（macOS）、`原型编辑器.bat`（Windows）或 `原型编辑器.sh`（Linux）。
- **原型画布** 首次使用时，在 `.agents/skills/prototype-canvas/` 下运行 `npm ci --include=dev` 安装依赖。采集快照需要 Chrome、Edge 或 Playwright Chromium。
- **数据库检查** 可选的 [Prisma 初筛脚本](.agents/skills/database-design/scripts/schema_validator.py)仅使用 Python 3 标准库。
