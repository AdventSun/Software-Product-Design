# Web 图片选择与内嵌

按以下顺序选择图片：

1. 用户提供且与需求一致的原图。
2. `assets/generic-images/` 中的中性业务图片。
3. `assets/official-references/` 中与 Ant Design 组件状态匹配的本地图片。
4. `assets/ant-design-web/` 中媒体范式已声明的图片、音频或视频资源。
5. 没有合适素材时使用真实空状态，不用无关图片或 CSS 插画凑数。

使用 `node scripts/embed-image.mjs list "关键词"` 查询候选；不明确时逐张查看。HTML 中先放唯一 `__PROTOTYPE_IMAGE_*__` 占位符，再运行 `embed-image.mjs inject` 写入 data URI。

最终检查：无网络 URL、无空 `src`、无残留占位符，图片 `complete=true` 且 `naturalWidth>0`。
