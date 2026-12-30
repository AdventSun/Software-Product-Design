# 交友名片草稿预览代码阅读指南

会员可以在保存前切换视角，检查哪些资料会显示。小程序只向服务端查询预览规则，草稿正文留在本机。

## 事件目录

## 01 本人名片与预览

小林想改写介绍，又不想在检查完之前让别人看到新内容。

### 1.1 预览未保存的草稿

小林写好“周末喜欢徒步”，点了“访客预览”。他能在编辑器里检查这句话。别人打开名片时，看到的仍是上次保存的版本。

**1. 流程图**

```mermaid
graph TD
    A["01 trial · 选择草稿预览视角"]
    B["02 getMyCard · 只提交视角和草稿标记"]
    C["03 preview::build · 返回规则，省去已保存的预览正文"]
    D("01 trial · 页面仍有效？")
    E["丢弃迟到的结果"]
    F["04 previewAnswers · 按规则过滤本地副本"]
    G["05 Editor · 展示预览和当前查看权限"]
    A --> B
    B --> C
    C --> D
    D -->|否| E
    D -->|是| F
    F --> G
    classDef decision fill:#fff4dc,stroke:#ad762e,color:#513615
    class D decision
```

**2. 伪代码**

```text
清除旧预览，查询本人卡，参数为所选视角和 unsaved = true
服务端计算 viewable 和 private_visible，省去 preview.saved_visible
如果页面已失效，丢弃结果
副本 ← 复制本地答案
如果不允许披露，删除副本中的隐私字段
按处置记录过滤答案和照片，展示预览
若 viewable 为假，另提示当前对方无法查看
```

**3. 源码树与函数说明**

```sources
01 qianmi-miniapp-member/src/pages/dating-card-edit/index.tsx#L60-L65 | Editor.trial | 切换预览视角，清除旧结果 | 所选视角 | 页面仍有效时更新预览状态
02 qianmi-miniapp-member/src/api/datingCards.ts#L184-L186 | getMyCard | 查询本人名片 | 视角与 `unsaved=true` | 返回含预览规则的 `MyCard`
03 qianmi-service/src/application/dating_card/member/card/get_my_dating_card/preview.rs#L12-L51 | preview::build | 分别计算查看和披露权限 | 查询、原策略、内容、展示状态、暂停原因 | 返回 `CardPreviewView`，本次不附 `saved_visible`
04 qianmi-miniapp-member/src/utils/datingCard.ts#L106-L117 | previewAnswers | 在副本中过滤隐私与被处置的内容 | 本地答案、照片 ID、本人卡 | 返回过滤后的答案和照片列表
05 qianmi-miniapp-member/src/pages/dating-card-edit/index.tsx#L23-L237 | Editor | 组合草稿与预览规则 | 原卡、编辑模式、刷新状态和回调 | 展示表单、预览内容和权限提示
```

**4. 重点关注**

- 这次查询没有上传草稿正文和照片 ID。核对 01 的请求参数，再看 04 删除字段时操作的是哪个对象。
- 即使 `viewable=false`，本人仍能检查内容。05 会提示“当前对方无法查看”，这次预览不会改变访客权限。
