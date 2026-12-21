# 按查询设计索引

先写出查询的筛选、连接、排序、分页条件和预期返回行数，再检查现有主键、唯一约束及其索引能覆盖哪些访问方式。以下用 B-tree 说明列顺序。

```sql
SELECT event_id, registered_at
FROM registration
WHERE user_id = ?
ORDER BY registered_at DESC, event_id DESC
LIMIT 20;
```

示例采用 SQLite 参数占位符。候选索引 `(user_id, registered_at DESC, event_id DESC)` 先定位用户，再按列表顺序读取。若一名用户在同一活动有多条历史记录，分页排序需追加唯一的报名记录 ID 作为稳定排序键，并相应调整索引。

- 联合唯一键 `(user_id, event_id)` 可以支持按用户定位和防重，按活动读取名单是另一种访问方式。用数据分布和执行计划判断是否还需要以 `event_id` 开头的索引。[PostgreSQL 多列索引](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- 核对等值前缀之后的范围条件、排序方向和已有索引重叠度。大多数记录共享一个状态时，若查询只取少量待处理记录，在支持部分索引的引擎上可评估部分索引。MySQL 可按这条查询的状态筛选和排序列评估联合索引，用执行计划核对实际扫描范围。
- 特定检索需求再考虑专用索引，例如 PostgreSQL 的 GIN 用于支持的 JSONB 查询运算符。说明每个新增索引服务哪条查询，并考虑额外写入和存储成本。
