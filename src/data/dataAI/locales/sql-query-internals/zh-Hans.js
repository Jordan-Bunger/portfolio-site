export default {
  'joins-execution-plans': {
    title: 'SQL 连接算子与执行计划',
    summary:
      '在 3D 中单步追踪 Nested-Loop、Hash 与 Sort-Merge 连接算子，观察低 work_mem 下的磁盘溢写（Spill）并检查物理执行计划。',
    params: {
      joinAlgo: {
        label: '连接算子',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: '左表行数 (orders)' },
      rightRows: { label: '右表行数 (customers)' },
      selectivity: { label: '连接键选择率' },
      workMemMb: { label: 'work_mem (MB)' },
    },
    architecture: {
      title: '物理查询执行流水线',
      nodes: {
        parser: { label: 'SQL 解析与绑定器', role: 'AST 构建与元数据解析' },
        planner: { label: '代价优化器 (CBO)', role: '统计直方图与连接顺序 DP' },
        operator: { label: '物理连接算子', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: '谓词过滤与投影', role: '残余过滤与列裁剪' },
        output: { label: '结果物化输出', role: '向量化结果批次流' },
      },
    },
    tiers: {
      basic: {
        summary:
          '关系连接按公共键配对记录。Nested-Loop 需 O(N·M) 两两扫描，而 Hash Join 先将小表哈希分桶，再以 O(N+M) 探测匹配。',
        codeLines: [
          '-- orders 与 customers 的基础 INNER JOIN',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Build 端（较小表）',
          'INNER JOIN customers AS c     -- Probe 端',
          '  ON o.customer_id = c.id     -- 等值连接键',
          'WHERE o.status = \'settled\';   -- 输出匹配元组',
        ],
        challenge: {
          prompt:
            '在内存充足且无索引的等值键上连接 20×20 行数据时，哪种连接算子的比较次数最少？',
          choices: {
            nested: 'Nested Loop — O(N·M) 两两扫描',
            hash: 'Hash Join — O(N+M) 哈希建表与探测',
            cross: '笛卡尔积 Cross Join 后再过滤',
          },
          successFeedback:
            '回答正确！Hash Join 通过 Build 端 O(1) 哈希桶查找避免了平方级比较。',
          hintFeedback:
            '尝试在参数面板切换 Nested Loop 与 Hash Join，对比 Comparisons 指标。',
        },
      },
      intermediate: {
        summary:
          '代价优化器在 Hash Join（内存高效）、Sort-Merge Join（有序流优势）与 Nested Loop（小外层表+索引）之间权衡选择。',
        codeLines: [
          '-- 检查物理连接算子与真实行数',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            '修复流水线：左表 20 行且 work_mem 仅 12 MB 时触发了 Hash Join 磁盘溢写。请消除 DISK SPILL 且保持 Est. Cost < 32！',
          successFeedback:
            '流水线已修复！提升 work_mem 消除了临时磁盘溢写并保持低执行代价。',
          hintFeedback:
            '将 work_mem 提高到超过哈希表估算体积（左表行数 × ~1.15 MB），并使 Est. Cost < 32。',
        },
      },
      advanced: {
        summary:
          '当哈希表超出 work_mem 上限时，PostgreSQL/Spark/BigQuery 会退化为 Grace Hash Join，将分片写盘造成 I/O 成倍增长。',
        codeLines: [
          '-- 调优 work_mem 避免 Grace Hash Join 批次写盘',
          'SET LOCAL work_mem = \'32MB\';',
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
          'WITH filtered_orders AS MATERIALIZED (',
          '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
          ') SELECT f.customer_id, c.segment, f.amount',
          'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
        ],
        challenge: {
          prompt:
            '资深调优挑战：在 Left Rows >= 20 且 Right Rows >= 20 时，配置算子与 work_mem 实现零磁盘溢写且比较次数 < 80。',
          successFeedback:
            '最优物理执行计划！充足 work_mem 下的 Hash Join 将 20×20 连接控制在 80 次比较以内。',
          hintFeedback:
            '设置 Left Rows >= 20、Right Rows >= 20，选择 Hash Join 并将 work_mem 调至 >= 24 MB。',
        },
      },
    },
  },
  'window-functions-frames': {
    title: '窗口函数与滑动窗口帧',
    summary: '在 3D 分区泳道中对比 ROWS 与 RANGE 滑动帧，观察并列时间戳引发的 Peer 扩展，在不折叠行的前提下完成滚动聚合。',
    params: {
      frameMode: { label: '窗口帧单位', options: { 0: 'ROWS（物理行偏移）', 1: 'RANGE（逻辑对等值）' } },
      aggFn: { label: '窗口函数', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'PRECEDING 边界' },
      following: { label: 'FOLLOWING 边界' },
      numPartitions: { label: '分区数' },
    },
    architecture: {
      title: '窗口算子执行流水线',
      nodes: {
        scan: { label: '关系表扫描', role: '流式读取全部行（不折叠）' },
        partition: { label: '哈希分区器', role: '按 PARTITION BY 拆分泳道' },
        sort: { label: '分区排序缓冲', role: '按键排序并识别并列 Peer' },
        frame: { label: '滑动帧计算引擎', role: '增量计算 ROWS / RANGE 边界' },
        output: { label: '增强结果流', role: '保持 1:1 行数并附加窗口列' },
      },
    },
    tiers: {
      basic: {
        summary: '窗口函数跨关联行计算聚合结果，但完整保留每一条输入行（与 GROUP BY 聚合折叠不同）。',
        codeLines: [
          '-- 按地区计算滚动汇总且不折叠明细行',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: '当两行共享相同 ORDER BY 时间戳 (ts = 2) 时，RANGE 与 ROWS 的核心区别是什么？',
          choices: {
            peers: 'RANGE 会将所有 ts = 2 的并列行一并纳入窗口帧，而 ROWS 严格止步于当前物理行',
            drops: 'RANGE 会丢弃重复时间戳的行',
            identical: 'ROWS 与 RANGE 永远得到相同总和',
          },
          successFeedback: '回答正确！需要确定性物理行数窗口时，务必显式声明 ROWS。',
          hintFeedback: '在 PRECEDING=0 时切换 ROWS 与 RANGE，观察 Peer Ties 与 E3 SUM 的变化。',
        },
      },
      intermediate: {
        summary: '组合 PARTITION BY、ORDER BY 与显式帧子句可在单次排序中完成滚动指标与分组 Top-N。',
        codeLines: [
          '-- 对比逻辑 RANGE 并列扩展与物理 ROWS 窗口',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: '修复流水线：RANGE 模式引发了并列行扩展！请切换为物理 ROWS，使 Max Frame = 2 且 Peer Ties = 0。',
          successFeedback: '确定性窗口达成！ROWS (1 PRECEDING .. CURRENT ROW) 严格将窗口限制为 2 行。',
          hintFeedback: '选择 ROWS，设置 PRECEDING = 1、FOLLOWING = 0。',
        },
      },
      advanced: {
        summary: '当多个窗口共享兼容前缀时，查询引擎复用同一排序缓冲，并对可逆聚合执行 O(1) 滑动更新。',
        codeLines: [
          '-- 在全部 3 个分区上计算前后 1 行的中心移动平均',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: '资深挑战：在全部 3 个分区（Out Rows = 12）配置中心 3 行物理 ROWS AVG()，达成 Max Frame = 3 且 Peer Ties = 0。',
          successFeedback: '精准的 3 行中心移动平均，跨全部分区零并列畸变！',
          hintFeedback: '设置 ROWS、AVG()、PRECEDING = 1、FOLLOWING = 1、分区数 = 3。',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: '递归 CTE 与子查询去关联',
    summary: '在 3D 中追踪锚点到工作表的 BFS 扩展，防范 UNION ALL 环路死循环，并对比关联子查询与半连接优化。',
    params: {
      maxDepth: { label: '最大深度' },
      unionMode: { label: '集合算子', options: { 0: 'UNION ALL（保留重复）', 1: 'UNION（去重）' } },
      hasCycle: { label: '注入图环 (N6→N1)', options: { 0: '无环 DAG', 1: '含环图' } },
      unnestSubquery: { label: '子查询去关联', options: { 0: '关联循环 O(N·M)', 1: '去关联半连接' } },
    },
    architecture: {
      title: '递归不动点与子查询去关联引擎',
      nodes: {
        anchor: { label: '锚点种子', role: '计算初始基表 W₀' },
        working: { label: '工作表迭代环', role: 'W_k 与边表连接生成 W_{k+1}' },
        dedup: { label: 'UNION / 环路守卫', role: '已访问哈希集与深度上限' },
        unnest: { label: '子查询去关联器', role: '将 EXISTS 改写为 Hash Semi-Join' },
        output: { label: '不动点输出', role: '输出完整血缘闭包' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE 由锚点 SELECT 初始化工作表，随后迭代连接边表直至不再产生新行。',
        codeLines: [
          '-- 从根节点 N0 遍历依赖图',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- 锚点成员',
          '  UNION                              -- 对菱形路径去重',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: '为什么菱形 DAG 或含环图在 UNION ALL 下会导致行数急剧膨胀？',
          choices: {
            revisit: 'UNION ALL 不会对已访问节点去重，每条重复路径或环路都会反复展开同一子树',
            sort: 'UNION ALL 每跳都执行全表排序',
            null: 'UNION ALL 在深度 1 后丢弃锚点行',
          },
          successFeedback: '完全正确！使用 UNION 或显式 CYCLE / 路径数组检查可防止路径爆炸与死循环。',
          hintFeedback: '开启含环图后切换 UNION 与 UNION ALL，观察 Total Rows 变化。',
        },
      },
      intermediate: {
        summary: '生产级 SQL 图遍历必须通过 UNION 去重或路径数组加深度上限来抵御环状血缘。',
        codeLines: [
          '-- 基于已访问去重的防环图遍历',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: '修复流水线：含环图 + UNION ALL 触发了 LOOP RISK！保持含环图开启且深度 >= 5，消除 LOOP RISK 并到达全部 8 个节点。',
          successFeedback: '环路已安全拦截！UNION 去重确保终止并覆盖全部 8 个节点。',
          hintFeedback: '保持含环图开启与最大深度 >= 5，将集合算子切换为 UNION（去重）。',
        },
      },
      advanced: {
        summary: '现代优化器会将关联 EXISTS 子查询改写为 Hash Semi-Join，将 O(N·M) 降至 O(N+M)。',
        codeLines: [
          '-- 将关联 EXISTS 去关联为 O(N+M) Hash Semi-Join',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- 已去关联！',
        ],
        challenge: {
          prompt: '资深挑战：在含环图开启且最大深度 = 6 时，同时消除 LOOP RISK 并将 Subquery Ops 降至 <= 35！',
          successFeedback: '双隐患全清！UNION 阻止死循环，去关联半连接将 216 次操作压至 30 次。',
          hintFeedback: '选择 UNION 与去关联半连接。',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'B 树、LSM 树与列式存储索引',
    summary: '在 3D 中变形对比 B+Tree 金字塔、带布隆过滤器的 LSM 层级压缩以及 Parquet 列条带，直观权衡读写与分析放大。',
    params: {
      engineType: { label: '存储引擎', options: { 0: 'B+Tree（OLTP 行存）', 1: 'LSM-Tree（RocksDB）', 2: '列式存储（Parquet）' } },
      workload: { label: '负载模式', options: { 0: '点查询', 1: '高吞吐写入', 2: '分析扫描' } },
      colsProjected: { label: '投影列数（共 16 列）' },
      bloomEnabled: { label: 'LSM 布隆过滤器', options: { 1: '开启', 0: '关闭' } },
    },
    architecture: {
      title: '存储引擎与索引访问路径',
      nodes: {
        router: { label: '访问计划器', role: '选择点查寻址或列扫描' },
        index: { label: 'B+Tree / Bloom / 页脚', role: 'O(log N) 定位或列偏移图' },
        storage: { label: '页 / SST / 行组', role: '物理磁盘块与后台合并' },
        decode: { label: '元组 / RLE 解码器', role: '列裁剪与向量化解包' },
        output: { label: '执行缓冲', role: '输出匹配行或列向量' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Tree 擅长点查询，LSM-Tree 擅长高吞吐顺序写，列式 Parquet 在宽表分析聚合中遥遥领先。',
        codeLines: [
          '-- 对比 OLTP 点查询与宽表 OLAP 列投影',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- 对比 16 列中仅投影 2 列的分析扫描:',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- 列式存储跳过 14 个无关列并实现 ~3.5x 压缩！',
        ],
        challenge: {
          prompt: '在 16 列宽表执行 `SELECT region, SUM(revenue)` 时，为何 Parquet/BigQuery 远快于 B+Tree 行存？',
          choices: {
            prune: '列式存储仅读取并解压所需的 2 列，而不是每行都读取全部 16 列',
            memory: '列式表从不将数据写入磁盘',
            hash: 'B+Tree 无法存储数值列',
          },
          successFeedback: '完全正确！列投影裁剪叠加 RLE/字典压缩可将分析 I/O 降低 10–30 倍。',
          hintFeedback: '将负载切换为分析扫描，对比 B+Tree 与列式存储的 MB Scanned。',
        },
      },
      intermediate: {
        summary: 'LSM-Tree 通过只追加 MemTable + SSTable 实现超高写吞吐，并依赖布隆过滤器在点查时快速跳过无关 SSTable。',
        codeLines: [
          '-- 跨 MemTable 与 L0/L1/L2 SSTable 的 LSM 点查询',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% 误判率',
          'GET key = "user:9821";              -- 先查内存 MemTable',
          '-- 布隆过滤器直接跳过确定不含该键的 SSTable',
          '-- 后台 Compaction 合并层级以控制读放大',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: '修复流水线：因关闭布隆过滤器，LSM 点查询延迟高达 14.8 ms！请将 p95 Lat 压低至 4 ms 以下。',
          successFeedback: '延迟从 14.8 ms 降至 3.2 ms！布隆过滤器直接短路无关 SSTable。',
          hintFeedback: '保持 LSM-Tree + 点查询，开启 LSM 布隆过滤器。',
        },
      },
      advanced: {
        summary: '架构师需按访问模式匹配存储引擎；在列式湖仓中滥用 SELECT * 会彻底破坏列裁剪优势。',
        codeLines: [
          '-- 16 列事实表（480 MB）的分析扫描',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- 目标: 扫描量 <= 20 MB 且 p95 <= 25 ms',
          '-- 反模式: SELECT * 会让列裁剪失效！',
        ],
        challenge: {
          prompt: '数仓调优挑战：在分析扫描负载下配置引擎与投影列数 (<= 2)，使 MB Scanned <= 20 MB 且 p95 Lat <= 25 ms！',
          successFeedback: '最优湖仓扫描！列式存储 + 投影 <= 2 列将 480 MB 降至 <= 16.8 MB。',
          hintFeedback: '选择列式存储（Parquet）并将投影列数调至 1–2。',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: '分区、聚簇与谓词下推',
    summary: '在 3D 24 块微分区仓库中直观观察目录分区裁剪与 Min/Max 区域图过滤，对比无序、线性与 Z-Order 聚簇。',
    params: {
      partitionPrune: { label: '分区裁剪', options: { 1: '开启（可索引谓词）', 0: '关闭（函数包裹列）' } },
      clusterMode: { label: '聚簇布局', options: { 0: '无序堆', 1: '线性聚簇', 2: 'Z-Order（多维）' } },
      predicatePushdown: { label: '区域图下推', options: { 1: '开启', 0: '关闭' } },
      rangeDays: { label: '查询天数' },
    },
    architecture: {
      title: '湖仓分区与区域图裁剪流水线',
      nodes: {
        predicates: { label: 'Sargable 谓词提取', role: '将 WHERE 边界下推到元数据' },
        catalog: { label: '分区元数据树', role: '整批跳过范围外日期目录' },
        zonemap: { label: 'Min/Max 区域图过滤', role: '跳过不相交的聚簇数据块' },
        storage: { label: '对象存储读取器', role: '仅读取存活的 Parquet 文件' },
        output: { label: '过滤结果批次', role: '低成本亚秒级分析' },
      },
    },
    tiers: {
      basic: {
        summary: '分区按粗粒度目录（如日期）切分数据，聚簇则在分区内物理排序，使 Min/Max 区域图跳过无关微分区。',
        codeLines: [
          '-- BigQuery / Iceberg 分区 + 聚簇建表 DDL',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- 粗粒度日期分区裁剪',
          'CLUSTER BY tenant_id, scene_name;      -- 紧凑 Min/Max 区域图',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: '为何 `WHERE DATE_TRUNC(\'day\', event_date) = ...` 常常导致昂贵的全表扫描？',
          choices: {
            sargable: '对分区列套用函数使谓词不可下推（非 Sargable），导致元数据分区裁剪失效',
            syntax: 'SQL 禁止在 WHERE 中使用函数',
            cache: '函数只会关闭查询缓存',
          },
          successFeedback: '回答正确！保持分区列裸露在比较表达式一侧才能触发元数据裁剪。',
          hintFeedback: '切换分区裁剪开启与关闭，对比 GB Scanned。',
        },
      },
      intermediate: {
        summary: '只有数据按过滤列物理聚簇时，Min/Max 区域图才能高效裁剪；无序写入会让每个块都覆盖全量键值。',
        codeLines: [
          '-- 对比无序堆、线性聚簇与 Z-Order 裁剪效果',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- 裁掉 3/4 分区',
          '  AND tenant_id = 42 AND region = \'US\' -- 区域图下推',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: '修复流水线：当前扫描了全部 24 块（60 GB）！在 1 天查询中实现 Pruned % >= 85%（<= 3 块）。',
          successFeedback: '节省 88–92% I/O！分区裁剪叠加聚簇区域图跳过了绝大多数数据块。',
          hintFeedback: '开启分区裁剪与区域图下推，在 1 天范围内选择线性或 Z-Order 聚簇。',
        },
      },
      advanced: {
        summary: '针对多维联合过滤，Z-Order / 希尔伯特空间填充曲线可同时保持多列局部性。',
        codeLines: [
          '-- 多维 Z-Order 聚簇与严格扫描量预算',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- 目标: 2 天内 <= 4 块 (10 GB)！',
        ],
        challenge: {
          prompt: 'PB 级成本挑战：在 2 天查询范围内同时达成 Pruned % >= 80% 与 GB Scanned <= 10.0 GB！',
          successFeedback: '最优 Z-Order 布局！2 天范围仍裁掉 83% 数据块，仅扫描 10.0 GB。',
          hintFeedback: '保持查询天数 = 2，开启裁剪与下推，选择 Z-Order（多维）。',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: '代价模型与基数估计',
    summary: '检查 3D 直方图、HyperLogLog 基数草图与连接顺序 DP 树，剖析过时统计与列相关性如何触发 Q-Error 计划退化。',
    params: {
      statsFresh: { label: '目录统计信息', options: { 1: '最新（已 ANALYZE）', 0: '过时（入库前）' } },
      correlatedCols: { label: '列相关性', options: { 0: '相互独立', 1: '强相关 (city+state)' } },
      extStats: { label: '多列扩展统计', options: { 0: '关闭（仅单列）', 1: '开启（MCV+依赖）' } },
      numTables: { label: 'Join DP 表数量' },
    },
    architecture: {
      title: '代价优化器 (CBO) 与连接顺序 DP',
      nodes: {
        stats: { label: '直方图与 HLL 目录', role: '等深直方图 + HyperLogLog NDV' },
        estimator: { label: '基数估计器', role: '选择率组合与 MCV 多列统计' },
        dp: { label: '连接顺序 DP 搜索', role: '探索 O(n·2^n) 连接树' },
        selector: { label: '物理代价比较器', role: '评估 CPU、I/O 与内存代价' },
        output: { label: '编译物理计划', role: '执行最优算子 DAG' },
      },
    },
    tiers: {
      basic: {
        summary: 'CBO 借助直方图和 HyperLogLog 估算每步过滤与连接的行数，从而挑选代价最低的物理执行计划。',
        codeLines: [
          '-- 刷新目录直方图与 HyperLogLog 基数统计',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- 对比估计行数与真实行数 (Q-Error)',
        ],
        challenge: {
          prompt: '为何严重低估基数（实际 12,000 行却估成 400 行）是生产 SQL 最危险的故障之一？',
          choices: {
            nl: '会误导优化器选择嵌套循环连接或过小内存预算，导致严重的延迟雪崩或写盘',
            wrong: '会导致 SQL 返回错误的数据行',
            syntax: '会导致 SQL 解析器编译失败',
          },
          successFeedback: '回答正确！20 倍低估会把 50 ms 的 Hash Join 变成 1.5 秒的 Nested Loop 陷阱。',
          hintFeedback: '将目录统计切换为过时，观察 Chosen Plan 变为 NL TRAP！',
        },
      },
      intermediate: {
        summary: '大批量导入后过时的目录统计会导致巨大 Q-Error，执行 ANALYZE 可立即恢复直方图与 HLL 精度。',
        codeLines: [
          '-- 用 EXPLAIN ANALYZE 诊断过时统计引发的计划退化',
          'ANALYZE VERBOSE customers; -- 重建直方图与 HLL',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error 从 28.6x 降至 1.05x！',
        ],
        challenge: {
          prompt: '修复流水线：过时统计造成 28.6× Q-Error 与 NL TRAP！请将 Q-Error 降至 < 1.2× 且 Actual ms < 70 ms。',
          successFeedback: '计划退化已修复！最新直方图让优化器重新选中 Hash Join。',
          hintFeedback: '将目录统计信息切换为最新（已 ANALYZE）。',
        },
      },
      advanced: {
        summary: '即便单列直方图最新，对强相关列（`city` 与 `state`）套用独立性假设仍会严重低估，需建立多列扩展统计。',
        codeLines: [
          '-- 用多列扩展统计破解列相关独立性陷阱',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17.6x -> 1.08x！',
        ],
        challenge: {
          prompt: '资深 CBO 挑战：保持列相关开启且表数 >= 5，消除 NL TRAP 并达成 Q-Error <= 1.2×、Actual ms <= 75 ms！',
          successFeedback: '大师级 CBO 调优！多列 MCV 与函数依赖统计彻底根除了独立性估计偏差。',
          hintFeedback: '保持最新统计与表数 >= 5，开启多列扩展统计（MCV+依赖）。',
        },
      },
    },
  },
};
