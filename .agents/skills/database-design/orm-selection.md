# ORM 与查询工具选型

先看项目语言、锁文件、驱动、现有模型和迁移历史。选型结论应能解释一个项目里的实际操作，例如“写入订单和明细必须共用同一个事务”。

| 使用方式 | 适合考虑的工具 | 用项目中的什么来验证 |
| --- | --- | --- |
| TypeScript，以模型定义生成客户端并维护关系 | Prisma | 用现有表名、联合唯一键和一条关联查询验证映射，查看生成的迁移 SQL。[Prisma 模型](https://www.prisma.io/docs/orm/prisma-schema/data-model/models) |
| TypeScript，用表定义组合接近 SQL 的查询 | Drizzle | 用目标引擎和部署驱动验证事务、连接生命周期及生成的 SQL。[Drizzle ORM](https://orm.drizzle.team/docs/overview) |
| TypeScript，已有 SQL 模型，主要需要类型安全的查询构建 | Kysely | 明确表类型如何与数据库同步，迁移沿用项目流程或使用其迁移工具。[Kysely](https://kysely.dev/) |
| Python 服务，或项目已有成熟的数据访问层 | SQLAlchemy 或现有驱动与参数化 SQL | 检查事务边界、查询可观察性，以及团队如何审查和发布迁移。 |

对已有项目，只在现有工具遇到具体限制时比较替换成本。涉及边缘环境时，用实际适配器和运行时验证所需能力。
