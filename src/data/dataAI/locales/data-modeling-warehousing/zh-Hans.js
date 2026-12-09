export default {
  'star-vs-snowflake-schemas': {
    title: '星型与雪花模型对比',
    summary:
      '在 3D 中对比单跳星型模型与多跳 3NF 雪花链，量化代理键与反规范化对 OLAP 查询延迟的影响。',
    params: {
      schemaType: {
        label: '模型拓扑',
        options: { 0: '星型（反规范化维度）', 1: '雪花（3NF 链）', 2: '混合外延维度' },
      },
      snowflakeDepth: { label: '规范化深度' },
      useSurrogateKeys: {
        label: '主键策略',
        options: { 0: '自然复合键', 1: 'INT64 代理键' },
      },
      factMillions: { label: '事实行数（百万）' },
      dimScale: { label: '维度基数规模' },
    },
    architecture: {
      title: '星型 vs. 雪花 OLAP 查询管线',
      nodes: {
        'dim-filter': { label: '维度属性过滤', role: '应用 BI 查询谓词' },
        'dim-chains': { label: '层级关联遍历', role: '星型 0 额外跳 vs 3NF 多跳连接' },
        'key-bridge': { label: '代理键哈希探测', role: '紧凑 INT64 Bloom/Hash 探测' },
        'fact-core': { label: '中心事实核心', role: '列式扫描 fact_sales 度量' },
        'bi-serve': { label: 'BI 语义聚合层', role: '低延迟 GROUP BY 输出' },
      },
    },
    tiers: {
      basic: {
        summary:
          '星型模型将层级属性反规范化保留在宽维度表中，使分析查询只需单跳即可关联中心事实表。',
        codeLines: [
          '-- 星型模型：围绕中心 fact_sales 的单跳连接',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            '为什么现代列式数仓（BigQuery、Snowflake、DuckDB）在 BI 集市中更偏爱星型模型而非深度 3NF 雪花模型？',
          choices: {
            joins: '反规范化维度消除了多跳连接链，而列式字典编码能以极低成本压缩重复维度字符串',
            nosql: '列式数仓无法执行超过两个 JOIN 子句',
            smaller: '星型模型总能在压缩前消除所有重复字符串',
          },
          successFeedback: '完全正确！维度表远小于事实表，字典/RLE 压缩让反规范化几乎零成本却大幅降低连接延迟。',
          hintFeedback: '对比星型与深度为 3 的雪花模型下的 Query ms 和 Join Hops。',
        },
      },
      intermediate: {
        summary:
          '整数代理键将数仓连接与易变的源系统业务键解耦，缩小事实表体积并显著加速向量化哈希探测。',
        codeLines: [
          '-- 雪花模型需要额外穿越多层 3NF 子维度表',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            '修复集市：深层雪花链 + 自然复合键导致延迟超 180 ms。在事实行数 >= 80M 下将 Join Hops 降至 4 且 Query ms < 75 ms！',
          successFeedback: '集市已优化！星型拓扑 + INT64 代理键消除级联连接并将延迟砍半。',
          hintFeedback: '选择星型（反规范化维度）与 INT64 代理键。',
        },
      },
      advanced: {
        summary:
          '在亿级事实表上，外键每多占一字节都会成倍放大存储与内存带宽；混合外延维度仅保留给超大共享子维度。',
        codeLines: [
          '-- 借助紧凑 INT64 代理键启用 Star-Join Bloom 下推',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- 整数代理键大幅加速向量化连接过滤下推',
        ],
        challenge: {
          prompt:
            '资深建模挑战：在事实行数 >= 120M 且维度基数 >= 4 时，达成 BI Score = 100、Join Hops = 4 且 Query ms <= 105 ms。',
          successFeedback: '教科书级 Kimball 设计！在 1.2 亿+ 事实行下实现满分 BI 可用性与 105 ms 内扫描。',
          hintFeedback: '保持事实行数 >= 120、基数 >= 4，并启用星型模型 + INT64 代理键。',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: '缓慢变化维度 (SCD 1–6)',
    summary:
      '在 3D 中可视化 SCD Type 1、2、3、4、6 的时间版本演化，捕捉未来态泄露并检验 Type 4 迷你维度存储收益。',
    params: {
      scdType: {
        label: 'SCD 策略',
        options: {
          0: 'Type 1（直接覆盖）',
          1: 'Type 2（有效时间行）',
          2: 'Type 3（前一值列）',
          3: 'Type 4（迷你维度）',
          4: 'Type 6（混合 1+2+3）',
        },
      },
      pitJoinEnabled: {
        label: '事实关联模式',
        options: { 0: '仅关联最新行（缺陷！）', 1: '时间点 BETWEEN 关联' },
      },
      historyChanges: { label: '状态变更次数' },
      rapidAttrChurn: { label: '高频属性抖动' },
    },
    architecture: {
      title: 'SCD 时间版本管理与时间点关联管线',
      nodes: {
        'cdc-diff': { label: 'CDC 哈希比对', role: '检测跟踪属性的变更' },
        'scd-merge': { label: 'SCD 合并引擎', role: '关闭旧区间并插入新代理键' },
        'dim-table': { label: '版本化维度表', role: '[valid_from, valid_to) + 迷你维度' },
        'pit-join': { label: 'As-Of 事实关联', role: '按 order_ts 命中有效窗口' },
        'bi-view': { label: 'As-Was 与 As-Is 视图', role: '历史审计与当前口径汇总' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Type 1 原地覆盖历史，而 Type 2 追加带半开区间 [valid_from, valid_to) 的新行，确保历史订单保留当时真实状态。',
        codeLines: [
          '-- SCD Type 2 时间点关联（半开区间）',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            '若数仓使用 SCD Type 1，当一名 Basic 客户升级为 Enterprise 时，历史分套餐收入报表会发生什么？',
          choices: {
            rewrite: '过去所有 Basic 订单会被追溯改写为 Enterprise，破坏历史同期群分析',
            preserve: '历史订单会通过 SQL 缓存自动保留 Basic 状态',
            error: '数据库会因历史外键锁拒绝该 UPDATE 操作',
          },
          successFeedback: '准确无误！Type 1 会擦除历史，因此财务、审计和 ML 特征必须依赖 Type 2/4/6。',
          hintFeedback: '切换到 Type 1，观察 PIT Acc 暴跌与 Leaked Facts 上升。',
        },
      },
      intermediate: {
        summary:
          '即便建了 Type 2 表，若仅用 is_current = TRUE 关联仍会导致未来态泄露。务必使用 [valid_from, valid_to) 或事实表上的历史代理键。',
        codeLines: [
          '-- 原子 MERGE 关闭旧 SCD2 行并准备插入新版本',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- 紧接着 INSERT 新的 [eff_ts, 9999-12-31) 版本行',
        ],
        challenge: {
          prompt:
            '修复时间泄露：3 条历史事实泄露至最新 Enterprise！实现 100% PIT Acc、0 Leaked 且原生支持 As-Is 当前视角（Type 6 混合）。',
          successFeedback: '零泄露 + As-Was/As-Is 双视角！Type 6 将 Type 2 历史行与同步的 Type 1 当前列合二为一。',
          hintFeedback: '选择 Type 6（混合 1+2+3）与时间点 BETWEEN 关联。',
        },
      },
      advanced: {
        summary:
          '在 5000 万行客户表上若少数属性每日剧变，纯 Type 2 会导致行数爆炸。SCD Type 4 将高频属性拆分到紧凑的迷你维度中。',
        codeLines: [
          '-- SCD Type 4：将高频变更分档拆分至 dim_customer_mini',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- 避免 5000 万行基础维度每周倍增',
        ],
        challenge: {
          prompt:
            '资深架构挑战：在变更次数 = 4 且高频抖动 = 4 时，保持 100% PIT Acc（0 Leaked）且存储开销 <= 1.5x！',
          successFeedback: '漂亮！SCD Type 4 将高频抖动隔离到迷你维度，存储仅 1.28x（而非 3.9x+）且 100% 精准。',
          hintFeedback: '选择 Type 4（迷你维度）并开启时间点 BETWEEN 关联。',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: '事实粒度与一致性维度',
    summary:
      '在 3D 中解析事务、周期快照与累积快照事实表，揭露多对多扇出陷阱并用一致性维度修正半可加余额汇总。',
    params: {
      factType: {
        label: '事实原型',
        options: { 0: '事务事实表', 1: '周期快照事实表', 2: '累积快照事实表' },
      },
      grainMatch: {
        label: '多事实策略',
        options: { 0: '直接关联（扇出陷阱！）', 1: '一致性维度跨钻' },
      },
      semiAdditiveSafe: {
        label: '余额聚合方式',
        options: { 0: '跨时间朴素 SUM()', 1: '期末值 / 日均安全聚合' },
      },
      linesPerOrder: { label: '每单明细行数' },
      snapshotDays: { label: '快照天数' },
    },
    architecture: {
      title: 'Kimball 总线矩阵与多事实跨钻管线',
      nodes: {
        'grain-spec': { label: '粒度契约', role: '事务 / 周期快照 / 累积快照' },
        'conformed-dim': { label: '一致性维度', role: '共享 dim_date 与 dim_customer 键' },
        additivity: { label: '可加性护栏', role: '可加 SUM vs 半可加 LAST' },
        'bus-matrix': { label: '跨钻 CTE 关联', role: '先分别聚合再关联事实' },
        'kpi-layer': { label: '语义 KPI 层', role: '零扇出高管指标输出' },
      },
    },
    tiers: {
      basic: {
        summary:
          '每张事实表都必须先明确唯一原子粒度。将订单头事实直接关联订单明细事实会导致订单头金额按明细行数倍增。',
        codeLines: [
          '-- 安全跨钻：先将每张事实表分别聚合到一致性维度 dim_date',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            '一笔含 $20 运费的订单有 5 条明细。直接 JOIN 订单头与订单明细并执行 SUM(shipping_usd) 会发生什么？',
          choices: {
            fanout: '因 1:N 粒度扇出陷阱，运费被重复统计 5 次（变成 $100 而非 $20）',
            dedup: 'SQL 会按主键自动去重订单头度量',
            null: '混合粒度下 SUM(shipping_usd) 返回 NULL',
          },
          successFeedback: '精准命中！多事实组合前必须先分别聚合到共享一致性维度。',
          hintFeedback: '切换到直接关联（扇出陷阱！）并将每单明细设为 5，观察 Rev Error。',
        },
      },
      intermediate: {
        summary:
          '一致性维度构成企业总线矩阵：销售、库存与账单共享同一套键与定义，确保跨业务过程安全钻取。',
        codeLines: [
          '-- 累积快照跟踪多阶段履约里程碑耗时',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            '修复鸿沟陷阱：直接关联使收入膨胀 +400%（5× 扇出）！在明细 >= 5 下恢复 Drill-Across = SAFE 且 Rev Error = 0%。',
          successFeedback: '扇出已消除！先聚合至一致性维度使收入误差归零。',
          hintFeedback: '保持明细 >= 5，并将多事实策略切换为一致性维度跨钻。',
        },
      },
      advanced: {
        summary:
          '周期快照（账户日终余额、库存）属于半可加度量：同一天可跨账户 SUM，但绝不能跨多天直接 SUM，应取期末值或日均。',
        codeLines: [
          '-- 半可加周期快照：同日跨账户 SUM，跨时间取 AVG/LAST',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            '资深语义层挑战：在 >= 7 天的周期快照上，同时消除粒度扇出与半可加余额膨胀（Rev +0%、Bal +0%、SAFE）。',
          successFeedback: '语义层认证通过！多事实扇出与半可加时间聚合双双受控。',
          hintFeedback: '保持周期快照与天数 >= 7，开启一致性维度跨钻及期末值/日均安全聚合。',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: '奖牌湖仓架构 (Medallion)',
    summary:
      '追踪数据流经 3D Bronze、Silver、Gold 三层，将异常记录分流至死信隔离库，并用压缩整理治理小文件风暴。',
    params: {
      incrementalMode: {
        label: '处理模式',
        options: { 0: '全表重算', 1: '增量 MERGE' },
      },
      quarantineGate: {
        label: '质量闸门',
        options: { 0: '放行坏数据（高危）', 1: '死信隔离库' },
      },
      compactionOn: {
        label: '文件压缩',
        options: { 0: '未压缩小文件', 1: 'OPTIMIZE 装箱合并' },
      },
      badRecordPct: { label: '异常输入占比 %' },
      numSources: { label: '上游数据源数' },
    },
    architecture: {
      title: 'Bronze → Silver → Gold 奖牌湖仓管线',
      nodes: {
        bronze: { label: 'Bronze 原始区', role: '不可变追加日志，支持完整重放' },
        quarantine: { label: '死信隔离库', role: '隔离模式错误或空值载荷' },
        silver: { label: 'Silver 清洗层', role: '去重、强类型与合并后的 Parquet' },
        gold: { label: 'Gold 服务集市', role: '星型集市与 ML 特征表' },
      },
    },
    tiers: {
      basic: {
        summary:
          '奖牌架构在廉价对象存储上分层治理：Bronze 原样保留不可变历史，Silver 负责清洗去重，Gold 面向 BI 与 AI 服务。',
        codeLines: [
          '-- Silver 层：从 Bronze 去重并过滤非法空键',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            '为何 Bronze 层必须保持不可变与仅追加，而不是在入湖时直接丢弃格式错误的行？',
          choices: {
            replay: '保留原始载荷可在修复解析 Bug 后确定性重放 Silver/Gold，避免永久丢失源数据',
            faster: '对象存储不允许删除 Silver 层文件',
            bi: 'BI 看板应当直接查询 Bronze 原始嵌套 JSON',
          },
          successFeedback: '完全正确！不可变 Bronze 是你的时间机器安全网，逻辑修复后随时可重放。',
          hintFeedback: '设想 Silver 转换逻辑出现 Bug 误删了两天有效记录该如何恢复。',
        },
      },
      intermediate: {
        summary:
          '生产级 Silver 作业不会因单条异常事件中断，而是将坏数据分流至死信隔离表，并用增量 MERGE 稳住延迟与算力成本。',
        codeLines: [
          '-- 增量 Silver MERGE，异常数据已旁路至隔离表',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            '修复管线：12% 异常输入污染了 Gold 纯度（88%），全表重算击穿 60s SLA！恢复 100% 纯度且 Freshness <= 60s。',
          successFeedback: '湖仓恢复健康！死信隔离保证 100% 纯度，增量 MERGE 稳稳守住 SLA。',
          hintFeedback: '启用死信隔离库并切换到增量 MERGE。',
        },
      },
      advanced: {
        summary:
          '流式微批写入会产生数千个碎片 Parquet 文件。定期执行 OPTIMIZE 装箱与 Z-Order 聚簇可恢复列式扫描速度并压低元数据开销。',
        codeLines: [
          '-- 合并碎片 Parquet 文件并清理过期快照',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            '资深运维挑战：在 >= 5 个源且 >= 14% 异常输入下达成 SLA = MET（纯度 100%、Silver 文件 <= 12、鲜度 <= 55s、成本 <= $25）。',
          successFeedback: '生产级湖仓达成！增量 MERGE + 死信隔离 + OPTIMIZE 全部达标。',
          hintFeedback: '同时开启增量 MERGE、死信隔离库与 OPTIMIZE 装箱合并。',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Iceberg 与 Delta 表快照机制',
    summary:
      '在 3D 中探索不可变元数据快照树，对比 Copy-on-Write 与 Merge-on-Read 删除向量、OCC 并发冲突及时间旅行。',
    params: {
      writeMode: {
        label: '行级写入策略',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: '行更新比例 %' },
      concurrentWriters: { label: '并发写入数' },
      compactionLag: { label: '未合并增量数' },
      timeTravelSnap: { label: '时间旅行快照' },
    },
    architecture: {
      title: '开放表格式不可变快照与 ACID 提交树',
      nodes: {
        catalog: { label: '目录根指针', role: '原子 CAS 指向最新 metadata.json' },
        manifests: { label: 'Manifest 清单树', role: '分区边界与文件级统计信息' },
        storage: { label: 'Parquet + 删除向量', role: '不可变数据块与 MoR 位置删除' },
        occ: { label: 'OCC 冲突校验', role: '检测重叠文件的并发提交' },
        reader: { label: '时间旅行读取器', role: '无锁快照隔离扫描' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Iceberg 与 Delta 先写入新 Parquet 文件再原子切换目录指针，从而在不可变对象存储上实现 ACID 事务与时间旅行。',
        codeLines: [
          '-- 查询历史不可变 Iceberg 快照用于审计或回滚',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- S4 并发写入期间，读请求仍可见一致的 S2',
        ],
        challenge: {
          prompt:
            '为何并发写入者在提交 S4 时，查询仍能无锁读取历史快照 S2？',
          choices: {
            immutable: 'Parquet 数据文件与 Manifest 树均不可变；在 expire_snapshots() 前每个快照都指向其精确文件集合',
            lock: '对象存储在读取期间通过 POSIX 行锁暂停所有写入',
            copy: '每次提交都会把 100% 文件完整复制到新存储桶',
          },
          successFeedback: '精准！跨快照结构共享不可变 Parquet 文件实现了无锁快照隔离。',
          hintFeedback: '把时间旅行快照从 S4 拨回 S2，观察底层共享的 Parquet 数据块。',
        },
      },
      intermediate: {
        summary:
          'CoW 零读取开销但在高频小规模 CDC 更新下写放大极高；MoR 通过追加小巧的位置删除向量大幅加快写入。',
        codeLines: [
          '-- 为高频 CDC Upsert 表启用 Merge-on-Read',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            '解决写放大危机：4% CDC 更新配 4 个并发写入引发 10.5x 写放大与 5+ 次 OCC 重试！将写放大降至 < 2.0x 且 OCC <= 2。',
          successFeedback: 'CDC 写入稳住了！Merge-on-Read 避免整文件重写并显著降低 OCC 冲突。',
          hintFeedback: '保持更新比例 <= 6% 与并发写入 >= 4，切换为 Merge-on-Read (MoR)。',
        },
      },
      advanced: {
        summary:
          'MoR 将合并代价转移到了读取端；若后台压缩滞后，堆积的删除向量会拖慢 BI 查询，需定期调度 rewrite_data_files()。',
        codeLines: [
          '-- 将堆积的 MoR 删除向量压缩回干净的 Parquet 文件',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- 兼顾 MoR 高速写入并将读取合并开销控制在 10% 以内',
        ],
        challenge: {
          prompt:
            '资深表维护：保持 MoR、并发写入 >= 4 与快照 S2，压缩未合并增量使 Read Merge <= +8% 且 Write Amp <= 1.5x。',
          successFeedback: '维护策略平衡！清零未合并增量在保持 MoR 写速的同时将读合并压到 +7%。',
          hintFeedback: '保持 MoR、写入 >= 4、快照 = 2，并将未合并增量降至 0。',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault 与规范化权衡',
    summary:
      '探索 3D Hub–Link–Satellite 数据保险库星座，直击直接查询 Raw Vault 的连接爆炸，并通过 PIT/Bridge 集市兼顾审计与性能。',
    params: {
      vaultPattern: {
        label: '架构模式',
        options: { 0: '仅 Raw Vault（BI 直连）', 1: 'Vault + PIT/Bridge 集市', 2: '直接星型集市' },
      },
      sourceSystems: { label: '源系统数量' },
      schemaDriftFreq: { label: '模式漂移频率' },
      auditRequired: {
        label: '合规审计要求',
        options: { 0: '可选', 1: '严格不可变审计' },
      },
    },
    architecture: {
      title: 'Data Vault 2.0 入库与 PIT 信息集市管线',
      nodes: {
        hubs: { label: 'Hub（业务键核心）', role: '哈希键索引的不可变实体' },
        links: { label: 'Link（多对多关系）', role: '与粒度解耦的实体关联' },
        satellites: { label: 'Satellite（上下文属性）', role: '按源隔离的仅追加历史表' },
        'pit-bridge': { label: 'PIT 与 Bridge 表', role: '预对齐多 Satellite 生效时间' },
        'info-mart': { label: '星型信息集市', role: '高速 4-Join 维度 BI 层' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0 将企业实体拆为三种仅追加组件：Hub（唯一业务键）、Link（多对多关系）与 Satellite（分源历史属性）。',
        codeLines: [
          '-- Data Vault 2.0 核心表：Hub + Satellite（仅追加）',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            '为什么将 Raw Data Vault 直接暴露给自助 BI 工具通常被视为反模式？',
          choices: {
            joins: '若不经 PIT/Bridge 集市投影，还原单个实体需要跨越 Hub、Link 与多个分源 Satellite 执行几十次时间区间连接',
            nomath: 'Data Vault 表无法存储数值度量列',
            nosql: 'SQL 引擎无法用哈希键连接 Hub 与 Satellite',
          },
          successFeedback: '精准！Data Vault 优化入库敏捷性与审计血缘，PIT/Bridge 信息集市优化分析读取。',
          hintFeedback: '对比仅 Raw Vault 与 Vault + PIT/Bridge 集市下的 BI Joins 和延迟。',
        },
      },
      intermediate: {
        summary:
          '时间点表 (PIT) 按快照日预先对齐多个 Satellite 的有效 load_ts，把昂贵的时间范围连接转化为简单等值连接。',
        codeLines: [
          '-- PIT 表将多个 Satellite 对齐为单一星型维度视图',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            '解除 BI 瓶颈：5 个源系统直连 Raw Vault 迫使 15 次连接（~485 ms）！在 100% 审计下将 BI Joins 降至 <= 4 且延迟 < 80 ms。',
          successFeedback: '鱼与熊掌兼得！PIT & Bridge 在 100% 不可变审计之上提供高速 4-Join 星型体验。',
          hintFeedback: '保持源系统 >= 5，切换为 Vault + PIT/Bridge 集市。',
        },
      },
      advanced: {
        summary:
          '直接星型与 Data Vault + PIT 是明确的工程权衡：1–2 个稳定源适合直接星型，而 6+ 高漂移强监管源会迅速收回 Vault 投资。',
        codeLines: [
          '-- 新增第 6 个易变源 = 新增 1 个隔离 Satellite（零破坏现有 Hub）',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- 既有 CRM/账单 Satellite 与下游 PIT 视图不受影响',
        ],
        challenge: {
          prompt:
            '资深权衡：在源系统 >= 6、漂移 = 5 且严格审计下，将 Drift Cost 压至 < 12h，同时达到 100% 审计与 BI 延迟 <= 75 ms。',
          successFeedback: '架构判断到位！Vault + PIT/Bridge 将漂移重构从 96h 降至 8h，兼具完全审计与高速 BI。',
          hintFeedback: '保持源系统 >= 6、漂移 = 5 与严格审计，选择 Vault + PIT/Bridge 集市。',
        },
      },
    },
  },
};
