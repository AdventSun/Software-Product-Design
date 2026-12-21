# 查询优化

从一次慢操作取到实际 SQL、参数分布、返回行数、查询次数与耗时。缺少执行数据时，给出待验证的原因和测量方法。先确定时间花在数据库执行、往返次数，还是返回过多数据。

| 观察结果 | 下一步 |
| --- | --- |
| 列表有 N 条记录，日志里随之出现 N 次同形的关联查询 | 对列表中的关联 ID 批量读取，或使用 ORM 预加载。改为 JOIN 时验证一对多展开后的行数、父记录分页和去重。 |
| 只取少量记录却读取或排序大量行 | 对照查询条件及现有索引看执行计划，核实统计信息和参数分布。[索引设计](indexing.md) |
| 小表全表扫描，或查询本来就要返回大部分行 | 比较实际耗时和读取量；顺序扫描可能是合理计划。 |
| 翻到后面的页越来越慢 | 若产品只需“上一页／下一页”，按稳定且唯一的排序组合评估游标分页；保留产品要求的跳页能力。 |

PostgreSQL 先用 `EXPLAIN` 看估算。要比较实际行数、循环次数和读缓冲区情况时，在适合执行该语句的环境使用 `EXPLAIN (ANALYZE, BUFFERS)`；该命令会真正执行语句，写操作也会产生效果。SQLite 可使用 `EXPLAIN QUERY PLAN` 查看扫描与索引选择。[PostgreSQL EXPLAIN](https://www.postgresql.org/docs/current/sql-explain.html)

MySQL 可用 `EXPLAIN FORMAT=TRADITIONAL` 查看优化器选择的索引（`key`）与预计读取行数（`rows`）。需要核对估算时，在支持 `EXPLAIN ANALYZE` 的版本上用代表性参数实际执行该 SELECT，比较各步的估算行数、实际行数和循环次数。[MySQL EXPLAIN](https://dev.mysql.com/doc/refman/8.4/en/explain.html)

复测时使用相同参数和有代表性的数据量，对比结果内容、顺序、查询次数与耗时。报告中标明哪些指标已经测到，哪些仍待验证。
