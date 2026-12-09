export default {
  'mapreduce-combiner-mechanics': {
    title: 'MapReduce 与 Combiner 机制',
    summary:
      '在 3D 中追踪并行 Map 分片、本地 Combiner 聚合漏斗与二分 Shuffle 网络，并捕获经典的非结合 AVG Combiner 缺陷。',
    params: {
      combinerOn: {
        label: '本地 Combiner',
        options: { 0: '关闭（原始 Shuffle）', 1: '开启（Map 端预聚合）' },
      },
      aggOp: {
        label: '聚合代数性质',
        options: { 0: 'SUM / COUNT（安全幺半群）', 1: '原始 AVG（危险！）' },
      },
      numMappers: { label: '并行 Mapper 数' },
      numReducers: { label: '并行 Reducer 数' },
      uniqueKeys: { label: '唯一键数量' },
    },
    architecture: {
      title: 'MapReduce 分片、Combiner 与 Shuffle 架构',
      nodes: {
        mappers: { label: 'Map 分片节点', role: '并行发射键值对' },
        combiner: { label: 'Map 端 Combiner', role: '满足结合律的本地预聚合' },
        partitioner: { label: '哈希分区器', role: '确定性 hash(key) % R 路由' },
        shuffle: { label: '二分 Shuffle 网格', role: '跨节点排序与网络传输' },
        reducers: { label: 'Reducer 节点', role: '最终归并与分布式输出' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MapReduce 将大数据集拆给并行 Mapper，按 hash(key) % R 将相同键发往同一 Reducer，并借助本地 Combiner 大幅削减网络流量。',
        codeLines: [
          '# Map + 结合律 Combiner（区域金额汇总）',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # 在 Mapper 节点本地运行',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            'Map 端 Combiner 在哪种场景下最能大幅削减网络 Shuffle 字节数？',
          choices: {
            lowcard: '每个 Mapper 上大量记录共享低基数键（例如 4,800 行只分布于 8 个区域）',
            unique: '每一条输入记录都有全局唯一的 UUID 键',
            sort: '仅当 Reducer 数量等于 1 时',
          },
          successFeedback: '精准！键重复度越高，本地越能在触碰网络前将上千条记录压成几条部分和。',
          hintFeedback: '开启本地 Combiner，对比唯一键为 8 与 32 时的 Net Saved %。',
        },
      },
      intermediate: {
        summary:
          '没有 Combiner 时每条发射记录都要跨网传输；Map 端预聚合可将海量原始事件压缩为紧凑的局部汇总。',
        codeLines: [
          '# PySpark reduceByKey 会自动注入 Map 端 Combiner！',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# 差: rdd.groupByKey().mapValues(sum)   # 全量原始行跨网 Shuffle',
          '# 优: rdd.reduceByKey(lambda a, b: a + b) # Map 端预聚合',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            '消除网络瓶颈：5 个 Mapper 原始 Shuffle 发送 375 KB！在结果 EXACT 下达成 Net Saved >= 95% 且 Total ms < 130 ms。',
          successFeedback: '瓶颈消除！Map 端 Combiner 节省 99% 网络流量并将延迟压至 130 ms 内。',
          hintFeedback: '保持 SUM / COUNT 与 Mapper >= 5，开启本地 Combiner（Map 端预聚合）。',
        },
      },
      advanced: {
        summary:
          'Combiner 仅对交换结合幺半群成立。直接对 AVG() 做 Combiner 会破坏加权均值，必须改为合并 (sum, count) 二元组！',
        codeLines: [
          '# 安全的分布式 AVG：合并 (sum, count) 幺半群二元组！',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# 99% 减少 Shuffle 且保证加权均值 100% 精确！',
        ],
        challenge: {
          prompt:
            '资深正确性修复：6 Mapper × 4 Reducer 上原始 AVG 正在污染结果！切回安全幺半群达成 EXACT 且 Net Saved >= 98%。',
          successFeedback: '代数精确！用 (sum, count) 幺半群兼得 99% 网络节省与零数学误差。',
          hintFeedback: '保持 Combiner 开启、6 Mapper 与 4 Reducer，将聚合代数切换为 SUM / COUNT。',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'Spark 逻辑 → 物理 DAG 演进',
    summary:
      '观察 Catalyst 谓词下推、3D Whole-Stage CodeGen 算子融合胶囊、宽依赖阶段切分以及基于血缘的分区故障恢复。',
    params: {
      predicatePushdown: {
        label: 'Catalyst 下推',
        options: { 0: '关闭（延迟过滤）', 1: '开启（下推 + 列裁剪）' },
      },
      wholeStageCodegen: {
        label: '执行引擎',
        options: { 0: 'Volcano 迭代器（未融合）', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: '宽 Exchange 数量' },
      executorLoss: {
        label: '节点故障测试',
        options: { 0: '健康集群', 1: '模拟 Executor 宕机' },
      },
      inputGb: { label: '数据集大小 (GB)' },
    },
    architecture: {
      title: 'Spark Catalyst 优化器与 Tungsten DAG 执行引擎',
      nodes: {
        'catalyst-parse': { label: '逻辑分析器', role: '结合目录解析 AST 列与类型' },
        'catalyst-opt': { label: 'Catalyst 优化器', role: '谓词下推与列裁剪' },
        'dag-sched': { label: 'DAGScheduler', role: '在宽 Exchange 边界切分阶段' },
        codegen: { label: 'Whole-Stage CodeGen', role: '将阶段算子融合为单一紧凑循环' },
        executors: { label: 'TaskSet 与血缘', role: '任务执行与确定性故障重算' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark 转换算子（filter/select/groupBy）均为惰性求值，只在遇到 Action 时触发 Catalyst 全局优化与物理阶段执行。',
        codeLines: [
          '# 惰性转换构建逻辑计划，Action 触发物理执行',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # 查看逻辑 -> 物理 DAG',
        ],
        challenge: {
          prompt:
            '为何 Spark 采用惰性求值而不逐行立刻执行 .filter() 和 .select()？',
          choices: {
            holistic: '让 Catalyst 看到完整查询树，在读取首字节前完成 Parquet 谓词下推、列裁剪与循环融合',
            memory: 'Python 在调用 collect() 之前不能运行函数',
            shuffle: '惰性求值可以彻底消除所有 Shuffle',
          },
          successFeedback: '准确！全局视野能把 100 GB 扫描压到 22 GB 并融合为单一字节码循环。',
          hintFeedback: '切换 Catalyst 下推与 Whole-Stage CodeGen，对比 Scan GB 与 Runtime。',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGen 用单一生成的紧密循环取代数百万次 Volcano 虚函数调用，让中间数据驻留在 CPU 寄存器中。',
        codeLines: [
          '# 在 EXPLAIN 中查看 *(1) / *(2) Whole-Stage CodeGen 融合标记',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- 阶段边界',
          '#    +- *(1) HashAggregate(partial_sum)        # 阶段 1 融合',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            '优化慢查询：100 GB 上未融合 Volcano + 延迟过滤耗时 87s！开启下推 + CodeGen 使 Runtime < 22s。',
          successFeedback: '物理计划提速！下推将 I/O 降至 22 GB，CodeGen 融合 4 个算子。',
          hintFeedback: '开启 Catalyst 下推与 Whole-Stage CodeGen (JIT)。',
        },
      },
      advanced: {
        summary:
          '由于每个阶段记录确定性转换血缘，Executor 中途宕机不会重启整个作业，Spark 只重算丢失的那一小块分区。',
        codeLines: [
          '# 最少宽阶段的容错高效执行配置',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# 消除冗余宽 Exchange，将阶段数从 3 降至 2',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            '资深容错调优：在 120 GB 数据集且模拟 Executor 宕机下，优化 DAG（1 Exchange、下推、CodeGen）使含重算总 Runtime <= 20s！',
          successFeedback: '既快又稳！即便发生中途节点故障，总耗时依然稳稳控制在 20s 以内。',
          hintFeedback: '保持 Executor 宕机与 >= 120 GB，将宽 Exchange 设为 1 并开启下推 + CodeGen。',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: '窄依赖与宽依赖 Shuffle 阶段',
    summary:
      '在 3D 中对比 1:1 窄流水线与全对全宽 Shuffle 网格，理解 coalesce() 与 repartition() 差异及 128 MB 分区法则。',
    params: {
      opMode: {
        label: '转换类型',
        options: { 0: '窄依赖 (filter / coalesce)', 1: '宽依赖 (groupBy / join)', 2: '宽依赖 (全量 repartition)' },
      },
      inputPartitions: { label: '输入分区数' },
      shufflePartitions: { label: '目标分区数' },
      dataGb: { label: '数据体量 (GB)' },
    },
    architecture: {
      title: '窄流水线 vs. 宽全对全 Shuffle 拓扑',
      nodes: {
        'input-parts': { label: '输入分区', role: '上游并行数据分片' },
        'dep-graph': { label: '依赖分类器', role: '1:1 窄依赖 vs M:N 宽依赖' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: '落盘与跨机架 TCP 拉取' },
        'output-parts': { label: '目标分区', role: '128–256 MB 均衡任务桶' },
        sink: { label: '阶段输出汇', role: '下游阶段或 Parquet 落盘' },
      },
    },
    tiers: {
      basic: {
        summary:
          '窄依赖（map、filter、coalesce）在单分区本地流水执行、零网络传输；宽依赖（groupBy、join、repartition）触发全对全集群 Shuffle。',
        codeLines: [
          '# 窄算子留在阶段 1；groupBy 触发宽 Shuffle！',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# 16 -> 8 缩减分区且零 Shuffle：使用 coalesce(8)！',
          'shrunk = narrow.coalesce(8)            # 窄依赖（0 GB Shuffle）',
          'wide   = shrunk.groupBy("region").sum("net")  # 宽 Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            '写 Parquet 前将 16 个分区缩减为 8 个，为何 coalesce(8) 比 repartition(8) 快得多？',
          choices: {
            noshuffle: 'coalesce() 通过窄依赖本地合并分区（0 GB Shuffle），而 repartition() 触发全量宽 Shuffle',
            compress: 'coalesce() 关闭了 Parquet 压缩',
            driver: 'repartition() 会把全表复制到 Driver JVM',
          },
          successFeedback: '精准！缩减分区首选 coalesce()，扩容或打散倾斜再用 repartition()。',
          hintFeedback: '在窄依赖与宽依赖（全量 repartition）间切换，观察 Shuffle GB。',
        },
      },
      intermediate: {
        summary:
          '多余的 repartition() 是云账单飙升的头号元凶之一，常在只需本地 coalesce() 时白白跨可用区传输 TB 级数据。',
        codeLines: [
          '# 缩减分区时替换掉昂贵的 repartition()',
          '# 改前: df.repartition(8).write.parquet(path)  # 8 GB Shuffle！',
          '# 改后: df.coalesce(8).write.parquet(path)     # 0 GB Shuffle！',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# 阶段从 2 降到 1，彻底消除网络 I/O',
        ],
        challenge: {
          prompt:
            '堵住云账单漏洞：8 GB 上调用 repartition(8) 引发 128 条边 8 GB Shuffle！在 >= 8 GB 下将 Shuffle GB 归零、Stages 降为 1。',
          successFeedback: '零 Shuffle 达成！窄依赖 coalesce() 单阶段完成且省下全部 8 GB 流量。',
          hintFeedback: '保持数据体量 >= 8 GB，切换为窄依赖 (filter / coalesce)。',
        },
      },
      advanced: {
        summary:
          'Spark 默认 200 个 Shuffle 分区对 4 GB 来说过于细碎、对 1 TB 又过大。应以每分区 128–256 MB 为黄金目标。',
        codeLines: [
          '# 将 Shuffle 分区数精准调至 128–256 MB 甜点区间',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# 避免 64+ 碎片任务或单分区 > 1 GB 溢写',
        ],
        challenge: {
          prompt:
            '资深分区调优：4 GB 宽 groupBy 配 64 分区导致 TOO TINY！调至 Sizing = OPTIMAL（128–256 MB）且 Runtime < 6.0s。',
          successFeedback: '甜点命中！16–32 分区实现 128–256 MB 均衡任务与低调度开销。',
          hintFeedback: '保持宽依赖 (groupBy / join) 与 4 GB，将目标分区调为 16、24 或 32。',
        },
      },
    },
  },
  'data-skew-salting': {
    title: '数据倾斜与加盐 (Salting) 策略',
    summary:
      '观察热点大键如何在 8 条 3D 执行器泳道上竖起红色拖尾尖峰，再通过复合加盐或 AQE Skew Split 彻底削平长尾。',
    params: {
      skewPct: { label: '热点键占比 %' },
      saltFactor: { label: '加盐桶数' },
      aqeSkewSplit: {
        label: 'AQE 倾斜拆分',
        options: { 0: '关闭', 1: '开启（自动拆分）' },
      },
      totalRowsM: { label: '总行数（百万）' },
    },
    architecture: {
      title: '热点键剖析、复合加盐与 AQE 拆分管线',
      nodes: {
        sampler: { label: '倾斜分析器', role: '识别 Zipfian 巨鲸 / NULL 键' },
        salter: { label: '加盐 / AQE 拆分器', role: '追加 rand(0..K-1) 或拆分子任务' },
        executors: { label: '8 泳道执行池', role: '均衡并行任务执行' },
        desalt: { label: '二阶段去盐聚合', role: '剥离盐值并汇总部分和' },
        output: { label: '均衡输出', role: '终结 99% 进度卡死' },
      },
    },
    tiers: {
      basic: {
        summary:
          '分布式阶段取决于最慢的那个任务。若 75% 数据集中在同一热点键，1 个执行器会卡死数分钟，其余 7 个在 99% 空转。',
        codeLines: [
          '# 破解 NULL / 巨鲸热点键导致的 99% 卡死',
          'from pyspark.sql import functions as F',
          '# 第一阶段：附加随机盐 (0..7) 做并行局部聚合',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            '为何卡在“199 / 200 任务完成”的 Spark 作业单纯加机器几乎永远不会变快？',
          choices: {
            single: '该热点键全部行都哈希进单一分区由单一任务处理，不加盐或拆分前新增节点只会空转',
            driver: '增加执行器会关闭 Catalyst 优化器',
            network: 'Spark 最后 10% 强制只用 1 台机器',
          },
          successFeedback: '精准！堆硬件治不了倾斜，必须靠加盐或 AQE 拆开热点分区。',
          hintFeedback: '查看 75% 热点键 + 加盐桶 1 时的 Cluster Idle % 和 Task #0 高度。',
        },
      },
      intermediate: {
        summary:
          '复合键加盐在阶段 1 为热点键加上 0..K-1 随机数打散到 K 个执行器，再在轻量阶段 2 去盐汇总。',
        codeLines: [
          '# 加盐 Join：事实表加盐 (0..7) 并把小维表膨胀 8 倍',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# 热点分区缩小 8 倍，告别 OOM 与长尾拖累！',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            '击碎长尾：80% 热点键引发 > 32x 倾斜与 85% 空转！在关闭 AQE 下通过加盐达成 BALANCED（Skew <= 1.2x, <= 12s）。',
          successFeedback: '长尾已击碎！8 个加盐桶将阶段耗时从 ~48s 压至 ~9s。',
          hintFeedback: '保持热点键 >= 80% 且关闭 AQE，将加盐桶数拉至 8。',
        },
      },
      advanced: {
        summary:
          'Spark 3+ AQE 在运行时检查真实 Shuffle 统计，自动把超大倾斜分区拆成均衡子任务，无需手写加盐代码。',
        codeLines: [
          '# 启用 Spark 3+ AQE 运行时自动倾斜连接拆分',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# 零 SQL 改写即可在运行时自动切分巨鲸分区',
        ],
        challenge: {
          prompt:
            '资深治理：在 85% 热点键与 60M 行下，达成 BALANCED（Skew <= 1.2x、Idle <= 5%）且 Stage Sec <= 15s。',
          successFeedback: '8 泳道完美均衡！即便 85% 极端倾斜仍实现 0% 空转与 12.7s 完结。',
          hintFeedback: '保持热点 >= 85% 与 60M 行，设置加盐桶 = 8（和/或开启 AQE 倾斜拆分）。',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: '广播连接与排序归并连接',
    summary:
      '在 3D 中观察 Driver 信标零事实 Shuffle 广播哈希表 (BHJ)、识别 Driver OOM 红线，并对比 PB 级 Sort-Merge Join。',
    params: {
      joinStrategy: {
        label: '连接策略',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: '小表体积 (MB)' },
      largeTableGb: { label: '大事实表 (GB)' },
      numExecutors: { label: '执行器数' },
      driverMemMb: { label: 'Driver 内存 (MB)' },
    },
    architecture: {
      title: '分布式广播哈希 vs. 排序归并连接架构',
      nodes: {
        planner: { label: '连接规划器', role: '比较表体积与广播阈值' },
        driver: { label: 'Driver 广播信标', role: '收集并分发只读哈希表' },
        shuffle: { label: '全对全 Shuffle', role: '双表哈希重分区 (SMJ)' },
        executors: { label: '执行器集群', role: '本地哈希探测或外部排序归并' },
        output: { label: '连接结果流', role: '零 Shuffle BHJ 或 PB 级 SMJ' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Join 将小维表 (< 10–100 MB) 广播至每个执行器，使大事实表完全无需跨网 Shuffle，速度常提升 4 倍以上。',
        codeLines: [
          '# 显式 broadcast 提示彻底省去 120 GB 事实表 Shuffle',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25 MB 维表广播到所有执行器',
          '    on="product_sk", how="inner"',
          ')  # 事实表 0 GB 网络 Shuffle！',
        ],
        challenge: {
          prompt:
            '关联 80 GB 事实表与 25 MB 维表时，为何 Broadcast Hash Join 比 Sort-Merge Join 快约 4 倍？',
          choices: {
            noshuffle: 'BHJ 完全避免了 80 GB 事实表的网络 Shuffle 与排序，每个执行器直接探测本地内存中的 25 MB 哈希副本',
            skip: 'BHJ 跳过读取 80 GB 事实表的行',
            gpu: 'BHJ 只在 GPU 上运行',
          },
          successFeedback: '精准！省掉 80 GB Shuffle + Sort 是分布式 SQL 收益最高的优化手段。',
          hintFeedback: '在 25 MB 下对比 BHJ 与 SMJ 的 Net Transfer 和 Runtime。',
        },
      },
      intermediate: {
        summary:
          '若表统计信息缺失或过期，Spark 会对 30 MB 维表也退回 Sort-Merge Join，白白在网络上搬运 120 GB 事实表。',
        codeLines: [
          '# 调高 autoBroadcastJoinThreshold 或添加 F.broadcast()',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# 网络传输从 120 GB 骤降至 0.23 GB！',
          'result.show()',
        ],
        challenge: {
          prompt:
            '消除无效 Shuffle：30 MB 维表引发了 120 GB SMJ（~79s）！在无 OOM 下将 Net Transfer 压至 < 1 GB 且 Runtime < 22s。',
          successFeedback: '120 GB Shuffle 彻底消除！BHJ 仅传输 0.23 GB，约 19.8s 完结。',
          hintFeedback: '保持大事实表 >= 120 GB、小表 30 MB，切换为 Broadcast Hash (BHJ)。',
        },
      },
      advanced: {
        summary:
          '盲目对 260 MB 表（JVM HashMap 膨胀约 2.5 倍至 650 MB）强制 broadcast 会直接打爆 512 MB Driver 内存！应切回 SMJ 或扩容 Driver。',
        codeLines: [
          '# 防止在大表上强制 broadcast 引发 Driver OOM',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB Driver RAM！',
          '# 方案 A：去掉强制提示 -> 可扩展 Sort-Merge Join (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# 方案 B：将 Driver 内存扩容至 >= 1024 MB 后再广播',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            '资深故障排查：对 260 MB 强制 BHJ 打爆了 512 MB Driver！在 >= 260 MB 与 >= 100 GB 下实现 SAFE 且 Optimal = YES。',
          successFeedback: '故障解除！切换为 SMJ 或将 Driver 扩容到 1024 MB 均可恢复安全最优执行。',
          hintFeedback: '切换为 Sort-Merge Join (SMJ)，或将 Driver 内存提升至 1024 MB。',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: '磁盘溢写、统一内存与 AQE',
    summary:
      '透视 Spark 3D 统一内存池水箱，观察 Execution 溢出倾泻至 NVMe 盘片，并启用 AQE 运行时分区合并与动态 BHJ 降级。',
    params: {
      executorHeapGb: { label: 'Executor 堆内存 (GB)' },
      storageCachePct: { label: '固定缓存占比 %' },
      shuffleDataGb: { label: 'Shuffle 体量 (GB)' },
      aqeCoalesce: {
        label: 'AQE 分区合并',
        options: { 0: '关闭（静态 200）', 1: '开启（运行时自适应）' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE 动态 BHJ',
        options: { 0: '静态 SMJ 计划', 1: '运行时 SMJ → BHJ' },
      },
    },
    architecture: {
      title: '统一内存管理器、外部磁盘溢写与 AQE 运行时闭环',
      nodes: {
        'unified-mem': { label: '统一内存池', role: 'Execution ↔ Storage 动态边界' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Execution 内存排序聚合缓冲' },
        'spill-disk': { label: 'NVMe 溢写盘', role: '内存溢出时的外部归并落盘' },
        'aqe-ctrl': { label: 'AQE 运行时规划器', role: '合并小分区并动态转 BHJ' },
        output: { label: '均衡阶段输出', role: '零溢写、低 GC 完结' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark 将同一块统一内存池共享给 Execution（Shuffle/排序）与 Storage（.cache()）。Execution 溢出时会先排序溢写到磁盘以免 OOM。',
        codeLines: [
          '# 及时释放不再复用的缓存，把内存还给 Execution！',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # 占用 Storage 内存',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # 归还内存给 Execution',
          '# 防止本可避免的 UnsafeExternalSorter 磁盘溢写',
        ],
        challenge: {
          prompt:
            '为何对中间 DataFrame 滥用 .cache() 反而可能让 Spark Join 变慢？',
          choices: {
            starve: '固定的 Storage 缓存挤压了统一内存池中的 Execution 空间，迫使 Shuffle/Sort 溢写磁盘并加重 GC 停顿',
            disk: '.cache() 会关闭 Parquet 列式读取',
            single: '.cache() 会把后续阶段限制为单线程',
          },
          successFeedback: '精准！只缓存多次复用的 DataFrame，用完立即 .unpersist()。',
          hintFeedback: '将固定缓存占比从 10% 拉到 70%，观察 Disk Spill 飙升。',
        },
      },
      intermediate: {
        summary:
          'Adaptive Query Execution (AQE) 在阶段间依据真实字节数动态重规划：合并 200 个碎分区并将高估的 SMJ 转为 BHJ。',
        codeLines: [
          '# 全面开启 Spark 3+ Adaptive Query Execution (AQE)',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# 告别手动猜分区与运行时磁盘溢写',
        ],
        challenge: {
          prompt:
            '消除溢写：12 GB 堆上 60% 缓存 + 静态 SMJ 溢写 8.9 GB！在 Shuffle >= 16 GB、Heap <= 16 GB 下实现 0 GB 溢写且 OPTIMAL。',
          successFeedback: '零溢写 OPTIMAL！释放缓存 + AQE 合并与动态 BHJ 彻底清零 8.9 GB 溢写。',
          hintFeedback: '将固定缓存降至 10–20%，并开启 AQE 分区合并与 AQE 动态 BHJ。',
        },
      },
      advanced: {
        summary:
          '在 24 GB+ 重 Shuffle 场景下，协同调优堆内存、缓存淘汰与 AQE 动态广播能以精简内存换取零溢写高速执行。',
        codeLines: [
          '# 24 GB+ 重 Shuffle 生产级内存与 AQE 调优',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# 零溢写 + 合并分区 + 10 秒内完结',
        ],
        challenge: {
          prompt:
            '资深性能调优：在 Shuffle >= 24 GB 且 Heap <= 20 GB 下，实现 Disk Spill = 0 GB、OPTIMAL 且 Runtime <= 8.0s！',
          successFeedback: '资深调优水准！精简 20 GB 堆实现 0 GB 溢写与约 6.7s 运行时间。',
          hintFeedback: '设 Heap = 20 GB、缓存 = 10%，开启 AQE 分区合并与 AQE 动态 BHJ 并保持 Shuffle >= 24 GB。',
        },
      },
    },
  },
};
