export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'DAG 调度与动态任务映射',
    summary:
      '在 3D 中直观演示拓扑扇出/扇入，使用 Deferrable 异步传感器释放被占用的 Worker 槽位，并通过指数退避化解 429 限流风暴。',
    params: {
      sensorMode: {
        label: '传感器架构',
        options: { 0: 'Blocking Poke (占用槽位!)', 1: 'Deferrable 异步触发器' },
      },
      retryBackoff: {
        label: '重试策略',
        options: { 0: '立即重试 (限流风暴)', 1: '指数退避 + 随机抖动' },
      },
      dynamicTasks: { label: '动态任务数量' },
      workerSlots: { label: 'Worker 池槽位' },
      transientFail: {
        label: 'API 故障测试',
        options: { 0: '上游健康', 1: '模拟 429 限流故障' },
      },
    },
    architecture: {
      title: '编排器 DAG 调度、Deferrable 触发器与动态扇出',
      nodes: {
        sensor: { label: 'Deferrable 传感器', role: '零槽位占用的异步事件轮询' },
        mapper: { label: '动态任务映射器', role: '运行时按检测文件数 expand()' },
        workers: { label: 'Worker 槽位池', role: '受控并发波次调度执行' },
        retries: { label: '退避控制器', role: '429 故障下的指数退避与抖动' },
        fanin: { label: '扇入聚合节点', role: '全部动态任务完成后的拓扑汇合' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DAG 保证严格的拓扑执行顺序。Dynamic Task Mapping 可在运行时动态发现分区并扇出 N 个并行任务，无需硬编码任务列表。',
        codeLines: [
          '# Airflow 2+ 动态任务映射与 Deferrable 异步传感器',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # 运行时动态扇出！',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            '在仅有 16 个 Worker 槽位的集群上，同时触发 16 个带有 Blocking Poke 传感器的 DAG 运行会发生什么？',
          choices: {
            deadlock: '全部 16 个 Worker 槽位被等待中的传感器占满，导致集群死锁且任何实际计算任务都无法运行',
            autoscale: 'Poke 传感器会在每次轮询间隙自动释放槽位供其他计算任务复用',
            skip: '调度器会自动跳过等待中的传感器并立即启动下游计算任务',
          },
          successFeedback: '完全正确！务必使用 deferrable=True 或 mode="reschedule" 避免传感器长期占用 Worker 槽位。',
          hintFeedback: '将传感器架构切换为 Blocking Poke，观察 Blocked Slots 与 Deadlock 指标变化。',
        },
      },
      intermediate: {
        summary:
          'Deferrable 传感器将等待逻辑卸载至轻量级异步 Triggerer 循环，把 100% 的 Worker 槽位释放给并行计算波次。',
        codeLines: [
          '# 用轻量级 Deferrable 触发器替换阻塞式 Poke 传感器',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # 等待期间立即释放 Worker 槽位！',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            '解除死锁：Blocking Poke 占用了 4 个槽位中的 3 个，导致 8 个任务耗时 64s！请达成 Deadlock = NONE、Blocked = 0/4 且 Makespan <= 20s。',
          successFeedback: '成功解除死锁！Deferrable 异步触发器释放了全部 4 个槽位并将总耗时降至 19s。',
          hintFeedback: '保持动态任务数 >= 8，将传感器架构切换为 Deferrable 异步触发器。',
        },
      },
      advanced: {
        summary:
          '当 10 个动态任务同时遭遇 429 限流时，立即重试会引发惊群效应；将 Deferrable 与指数退避+抖动结合即可平稳恢复。',
        codeLines: [
          '# 高弹性扇出：Deferrable 传感器 + 指数退避重试',
          '@task(retries=4, retry_delay=timedelta(seconds=5),',
          '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
          'def fetch_partner_shard(shard_id: int):',
          '    return call_rate_limited_api(shard_id)',
          'fetch_partner_shard.expand(shard_id=range(10))',
        ],
        challenge: {
          prompt:
            '专家级故障演练：在 429 限流开启、>= 10 个任务与 6 个槽位下达成 DAG Health = HEALTHY（0 阻塞、NONE 死锁、<= 24s）！',
          successFeedback: '高弹性 DAG 部署成功！Deferrable 异步 + 指数退避在 23s 内平稳化解 429 风暴。',
          hintFeedback: '保持 429 故障与 >= 10 个任务，开启 Deferrable 异步触发器与指数退避 + 随机抖动。',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: '幂等性与原子分区切换 (WAP)',
    summary:
      '在 3D 场景中对比盲目 APPEND 重复行、TRUNCATE 零行空窗期以及零停机 Write-Audit-Publish (WAP) 原子分区切换。',
    params: {
      writePattern: {
        label: '发布写入模式',
        options: {
          0: '盲目 APPEND (重复数据!)',
          1: 'TRUNCATE + INSERT (空窗期!)',
          2: 'Write-Audit-Publish (原子切换)',
        },
      },
      auditGate: {
        label: '发布前审计门禁',
        options: { 0: '跳过审计 (高风险)', 1: '强制质量审计门禁' },
      },
      rerunCount: { label: '管道重跑次数' },
      badBatch: {
        label: '注入异常批次',
        options: { 0: '正常有效数据', 1: '注入损坏空值批次' },
      },
    },
    architecture: {
      title: 'Write-Audit-Publish (WAP) 隔离分支与原子目录切换',
      nodes: {
        stage: { label: '隔离 WAP 分支', role: '在不可见分支预写入目标分区' },
        audit: { label: '发布前审计门禁', role: '校验空值率、主键唯一性与行数' },
        swap: { label: '原子元数据切换', role: '瞬时 fast-forward 指针切流 (0s)' },
        prod: { label: '生产服务表', role: '1.0 倍幂等且零空窗期的稳定查询' },
      },
    },
    tiers: {
      basic: {
        summary:
          '幂等管道满足 f(f(x)) = f(x)：同一天的任务重跑 3 次，产出仍然是精确的 1.0 倍行数，而非翻三倍的虚假营收。',
        codeLines: [
          '-- 原子分区覆盖写入 (DuckDB / BigQuery / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- 重跑 3 次依然保证精确 1.0x 行数！',
        ],
        challenge: {
          prompt:
            '对于在线 BI 仪表盘，为什么 TRUNCATE TABLE + INSERT 比原子分区切换更具破坏性？',
          choices: {
            empty: '在 TRUNCATE 与 INSERT 完成之间的查询会读到 0 行数据，导致仪表盘误报 $0 营收',
            dupes: 'TRUNCATE 语句会自动把表中的现有数据行全部复制翻倍',
            slow: 'SQL 标准禁止在 TRUNCATE 之后立刻执行 INSERT 语句',
          },
          successFeedback: '完全正确！务必先写入隔离分支，再通过原子元数据指针切换对外发布。',
          hintFeedback: '切换为 TRUNCATE + INSERT，观察 Empty Win 跳升至 45s。',
        },
      },
      intermediate: {
        summary:
          '盲目 APPEND 会让每次值班重跑把核心指标翻倍。采用 WAP 原子分区切换即可让任意次数重跑都安全无忧。',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) 隔离分支发布',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- 质量审计通过后原子快进至 main 分支：',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            '杜绝重复数据：盲目 APPEND 重跑 3 次使行数膨胀到 3x！请在 >= 3 次重跑下达成 Row Mult = 1x、Empty Win = 0s 且 WAP SAFE。',
          successFeedback: '实现严格幂等！WAP 保证精确 1.0 倍行数与 0 秒空窗期。',
          hintFeedback: '保持重跑次数 >= 3，将发布写入模式切换为 Write-Audit-Publish (原子切换)。',
        },
      },
      advanced: {
        summary:
          'WAP 将幂等性与数据质量防火墙合二为一：损坏的空值批次会被隔离在不可见分支中并由审计门禁拦截，绝不污染生产。',
        codeLines: [
          '-- WAP 审计门禁：原子切换前强制校验空值与行数',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- 仅在审计 PASS 时执行 fast_forward(\'main\')！',
          '-- 异常批次滞留隔离分支，生产表保持 100% 洁净',
        ],
        challenge: {
          prompt:
            '专家级 WAP 防御：4 次重跑中出现损坏空值批次！请达成 0s 空窗、1x 行数且 Prod Clean = CLEAN (WAP SAFE)。',
          successFeedback: '成功守护生产表！WAP + 质量门禁零停机拦截了损坏批次。',
          hintFeedback: '保持损坏空值批次注入与 4 次重跑，启用 WAP 原子切换与强制质量审计门禁。',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: '历史回刷与分区重算',
    summary:
      '操控 3D 分区日历网格，绑定确定性的 {{ ds }} 逻辑日期并隔离专用回刷资源池，防止历史补数压垮线上 BI。',
    params: {
      logicalDateSafe: {
        label: '日期绑定方式',
        options: { 0: 'CURRENT_DATE() (历史污染!)', 1: '逻辑日期 {{ ds }} 参数' },
      },
      poolIsolation: {
        label: '计算资源隔离',
        options: { 0: '共享生产资源池 (高危)', 1: '专用回刷资源池' },
      },
      backfillDays: { label: '回刷天数' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: '数仓槽位数' },
    },
    architecture: {
      title: '确定性分区回刷与隔离计算资源池',
      nodes: {
        calendar: { label: '分区日历表', role: '枚举缺失或需重算的历史日期分区' },
        'date-bind': { label: '逻辑日期 {{ ds }}', role: '注入不可变的目标业务日期参数' },
        pools: { label: '专用回刷池', role: '限制回刷并发以保护在线生产查询' },
        warehouse: { label: '分区湖仓表', role: '按日幂等覆盖重建历史分区' },
      },
    },
    tiers: {
      basic: {
        summary:
          '回刷用于重算历史分区。所有任务必须以逻辑日期 {{ ds }} 参数化，严禁在 SQL 中使用 CURRENT_DATE()！',
        codeLines: [
          '# 正确示范：确定性 {{ ds }} 分区参数绑定',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # 回刷 SQL 中严禁出现 CURRENT_DATE() 或 NOW()！',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            '你在 4 月 1 日触发一月份 30 天的历史回刷，但 SQL 误用了 CURRENT_DATE() 而非 {{ ds }}，会导致什么后果？',
          choices: {
            corrupt: '一月份的 30 个历史分区全被 4 月 1 日的数据静默覆盖，整月历史数据遭到破坏',
            override: 'Airflow 会自动改写 SQL 字符串中的 CURRENT_DATE() 函数调用',
            noop: '数据仓库会自动跳过所有历史分区的覆盖写入操作',
          },
          successFeedback: '完全正确！显式绑定 {{ ds }} 逻辑日期是安全回刷的第一铁律。',
          hintFeedback: '将日期绑定方式设为 CURRENT_DATE()，观察 History 指标状态。',
        },
      },
      intermediate: {
        summary:
          '在共享生产池中无节制运行 16 路并发回刷会耗尽全部数仓槽位并饿死在线看板；务必将回刷隔离到专用资源池。',
        codeLines: [
          '# 将历史回刷隔离至限流的专用 Airflow 资源池',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # 切实守护生产 BI 服务 SLA！',
        ],
        challenge: {
          prompt:
            '遏制资源争抢：CURRENT_DATE() + 16 路共享并发既污染历史又饿死生产！请达成 EXACT、PROTECTED 且 Duration <= 2.0h。',
          successFeedback: '安全回刷就绪！{{ ds }} + 专用回刷池保护了生产并用约 1.1h 完成 30 天补数。',
          hintFeedback: '启用逻辑日期 {{ ds }} 参数与专用回刷资源池，并确保 max_active_runs >= 4。',
        },
      },
      advanced: {
        summary:
          '面对 60–90 天的大规模补数，为专用回刷池分配 50% 集群槽位即可在一个班次内完成追赶且零影响生产 SLA。',
        codeLines: [
          '# CLI 限流执行 60 天隔离池历史回刷',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60 天 / 6 隔离槽位 = 10 波次 (~1.3h，零生产影响)")',
          '# 幂等 {{ ds }} + 隔离资源池 = 从容应对大规模补数',
        ],
        challenge: {
          prompt:
            '专家级 60 天追赶：在 >= 60 天且 <= 12 槽位下达成 Status = SAFE & FAST（EXACT、PROTECTED、Duration <= 1.5h）！',
          successFeedback: '60 天补数方案完美落地！6 路隔离并发在 1.3h 内零干扰完成全部重算。',
          hintFeedback: '保持 >= 60 天与 12 槽位，开启 {{ ds }}、专用回刷资源池并将 max_active_runs >= 6。',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: '数据契约与模式演进',
    summary:
      '通过 3D 兼容性网格与 CI 门禁实时测试模式变更，直观呈现 BACKWARD / FULL_TRANSITIVE 如何在合并前拦截破坏性变更。',
    params: {
      changeType: {
        label: '模式变更类型',
        options: {
          0: '新增带默认值的可选列 (安全)',
          1: '删除或重命名必填列',
          2: '字段类型变更 INT → STRING',
        },
      },
      compatMode: {
        label: '注册中心模式',
        options: { 0: 'NONE (不校验)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'CI 契约门禁',
        options: { 0: '关闭 (盲目发布)', 1: '开启 (阻断破坏性 PR)' },
      },
      numConsumers: { label: '下游消费作业数' },
    },
    architecture: {
      title: '左移数据契约注册中心与 CI 兼容性门禁',
      nodes: {
        producer: { label: '上游服务 PR', role: '维护版本化的 Avro/Protobuf 契约' },
        registry: { label: '模式注册中心', role: '强制执行 BACKWARD / FULL_TRANSITIVE' },
        'ci-gate': { label: 'CI 破坏变更门禁', role: '在合并前自动拒绝不兼容 PR' },
        consumers: { label: '下游消费方', role: '保障 BI 集市、流作业与 ML 特征安全' },
      },
    },
    tiers: {
      basic: {
        summary:
          '数据契约在生产端强制约束模式与 SLA。新增带默认值的可选列是安全演进；删除列或更改类型则会击穿下游消费者。',
        codeLines: [
          '# FULL_TRANSITIVE 下的安全增量 Avro/Protobuf 演进',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            '在 FULL_TRANSITIVE 模式下，无需同步发布生产者和消费者即可安全上线的模式变更是哪一项？',
          choices: {
            optional: '添加一个带有明确默认值的可选新字段',
            retype: '将现有字段 amount_cents 的类型直接从 INT 改为 STRING',
            drop: '将现有字段 customer_id 立即重命名为 cust_id',
          },
          successFeedback: '完全正确！带默认值的可选字段同时保持向前与向后兼容。',
          hintFeedback: '在 FULL_TRANSITIVE 模式下逐一测试三种变更，观察 CI Gate 与 Outcome。',
        },
      },
      intermediate: {
        summary:
          '若缺少对接模式注册中心的 CI 门禁，上游团队一次随手改名就会在半夜击垮 5 个数仓与机器学习任务。',
        codeLines: [
          '# GitHub Actions 调用 Schema Registry 校验兼容性',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            '阻断午夜事故：删除列击垮了 5 个下游作业！请配置注册中心与 CI 门禁达成 BLOCKED IN CI 且 Broken Jobs = 0。',
          successFeedback: '质量左移生效！CI 门禁在代码合并前成功拦截了破坏性 PR。',
          hintFeedback: '保持删除列与 5+ 作业，选择 BACKWARD 或 FULL_TRANSITIVE 并开启 CI 契约门禁。',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVE 保证与所有历史版本完全兼容，是跨月历史重放与零停机滚动升级的关键基石。',
        codeLines: [
          '# 对全部历史版本强制开启 FULL_TRANSITIVE 并启用 CI 阻断',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# INT -> STRING 安全迁移请采用 Expand-Contract：',
          '# 1) 新增可选列 amount_str  2) 迁移全部读取方',
          '# 3) 确认旧 INT 列零读取后再下线',
        ],
        challenge: {
          prompt:
            '专家级治理：INT → STRING 变更威胁 6 个下游作业！请强制 FULL_TRANSITIVE + CI 门禁达成 BLOCKED IN CI 与 0 Broken Jobs。',
          successFeedback: '企业级数据治理就位！FULL_TRANSITIVE + CI 门禁零事故拦下类型破坏。',
          hintFeedback: '保持 INT → STRING 与 6 个作业，选择 FULL_TRANSITIVE 并开启 CI 契约门禁。',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: '列级血缘与爆炸半径分析',
    summary:
      '跨 4 层 3D 图谱追踪 SQL-AST 列级血缘，彻底消除表级血缘误报，并通过 Expand-Contract 视图实现零中断重构。',
    params: {
      targetColIdx: {
        label: '变更目标列',
        options: {
          0: 'orders.amount_usd (核心指标)',
          1: 'orders.internal_note (未使用)',
          2: 'customers.tier (ML 特征)',
        },
      },
      astColumnLineage: {
        label: '血缘解析精度',
        options: { 0: '仅表级血缘 (噪音大)', 1: '列级 SQL-AST 解析' },
      },
      expandContract: {
        label: '字段迁移策略',
        options: { 0: '直接硬重命名 (破坏!)', 1: 'Expand-Contract 双别名' },
      },
      hopDepth: { label: '血缘追踪跳数' },
    },
    architecture: {
      title: 'SQL-AST 列级血缘图谱与爆炸半径引擎',
      nodes: {
        'ast-parser': { label: 'SQL-AST 解析器', role: '基于 SQLGlot / OpenLineage 提取列依赖' },
        'lineage-graph': { label: '列级 DAG 存储', role: '维护细粒度 列 → 列 血缘边' },
        'blast-calc': { label: '爆炸半径引擎', role: '精确输出受影响的 BI 与 ML 清单' },
        migrate: { label: 'Expand-Contract 视图', role: '双别名并行过渡确保零作业中断' },
      },
    },
    tiers: {
      basic: {
        summary:
          '表级血缘只能给出粗粒度依赖；列级 SQL-AST 血缘直接解析表达式，将变更精准定位到具体 BI 看板与 ML 特征。',
        codeLines: [
          '-- SQL-AST 跨 CTE 与视图精确追踪列级衍生关系',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- 血缘: raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- 未引用 internal_note！',
        ],
        challenge: {
          prompt:
            '你要删除下游 7 张表中仅有 1 张用到的 orders.internal_note，为什么列级 AST 血缘远胜表级血缘？',
          choices: {
            precision: '列级血缘能精准定位唯一受影响的 1 个视图，避免向营收看板和 ML 团队发送 6 条误报',
            faster_sql: '列级血缘能够自动加速数据库里的 ORDER BY 排序查询',
            auto_fix: '列级血缘会自动在生产数仓中删除所有未被引用的冗余列',
          },
          successFeedback: '完全正确！精准的爆炸半径分析能消除告警疲劳，让数据清理安全高效。',
          hintFeedback: '选择 orders.internal_note，对比表级血缘与列级 SQL-AST 的 False Alarms。',
        },
      },
      intermediate: {
        summary:
          '噪音满天飞的表级告警机器人会导致严重的告警疲劳。借助 SQLGlot / OpenLineage AST 解析可实现 100% 精确率与零误报。',
        codeLines: [
          '-- 递归查询列级血缘影响范围 (OpenLineage / dbt)',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            '终结告警疲劳：orders.internal_note 触发了 6 条误报（精确率仅 14%）！请达成 100% Precision（0 False Alarms、SAFE）。',
          successFeedback: '实现 100% 外科级精度！列级 AST 零误报锁定了唯一受影响的下游模型。',
          hintFeedback: '保持 orders.internal_note，将血缘解析精度切换为列级 SQL-AST 解析。',
        },
      },
      advanced: {
        summary:
          '重构 orders.amount_usd 等核心列时，将 SQL-AST 列级血缘与 Expand-Contract 双别名结合，即可做到零下游作业失败。',
        codeLines: [
          '-- Expand-Contract：过渡期内同时暴露新旧列名！',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- 保留兼容别名直到零读取！',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            '专家级零中断重构：重命名 orders.amount_usd（4 跳）击垮了 5 个模型！请达成 100% Precision、0 Broken Jobs 且 SAFE。',
          successFeedback: '零故障重构达成！SQL-AST + Expand-Contract 拿下 100% 精确率与 0 中断。',
          hintFeedback: '保持 orders.amount_usd 与 4 跳，开启列级 SQL-AST 解析与 Expand-Contract 双别名。',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: '数据新鲜度 SLA 与熔断器',
    summary:
      '观察 3D 遥测液位触发高压数据熔断器，自动将在线 ML 推理安全切换至最近一次已知健康快照 (LKG)。',
    params: {
      circuitBreakerOn: {
        label: '数据熔断器',
        options: { 0: '关闭 (仅告警)', 1: '开启 (阻断异常发布)' },
      },
      fallbackSnapshotOn: {
        label: 'LKG 快照回退',
        options: { 0: '无回退 (硬中断)', 1: '固定至最近健康版 (LKG)' },
      },
      nullRatePct: { label: '空值率 % (上限 5%)' },
      rowDropPct: { label: '行数骤降 % (上限 20%)' },
      delayMins: { label: '新鲜度延迟 (分钟)' },
    },
    architecture: {
      title: '数据可观测性、新鲜度 SLA 与 ML 数据熔断器',
      nodes: {
        observer: { label: '批次遥测器', role: '实时检测空值率、数据量与新鲜度延迟' },
        rules: { label: '异常规则阈值', role: 'Null <= 5% · 骤降 <= 20% · SLA <= 45m' },
        breaker: { label: '熔断闸刀开关', role: '在污染 ML 之前截断异常批次晋升' },
        fallback: { label: 'LKG 快照旁路', role: '维持 99.9% 可用性的洁净在线特征' },
        serving: { label: 'BI 与 ML 服务', role: '受保护的在线预测与核心指标展示' },
      },
    },
    tiers: {
      basic: {
        summary:
          '数据发布后再发告警为时已晚。数据熔断器在晋升前评估质量阈值，自动截断异常批次进入生产。',
        codeLines: [
          '# ML 特征晋升前的数据熔断检查',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # 绝不用脏数据覆盖生产特征！',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            '相比仅停止异常管道的硬阻断，为什么数据熔断器 + 最近已知健康快照 (LKG) 回退更为优越？',
          choices: {
            both: '它既能阻止脏数据污染 ML 预测，又能依托上一份校验快照维持 99.9% 在线可用率',
            fix: 'LKG 快照回退可以自动修复上游微服务的代码与模式缺陷',
            faster: '启用 LKG 快照回退后就不再需要监控数据新鲜度 SLA',
          },
          successFeedback: '完全正确！略微陈旧但经过验证的特征远胜于充满 NaN 的预测或 500 宕机。',
          hintFeedback: '在熔断器开启状态下对比 LKG 快照回退关闭与开启时的 Serving 状态。',
        },
      },
      intermediate: {
        summary:
          '仅发告警会让 15% 空值且行数骤降 40% 的批次直接毒化 ML 模型。主动熔断器可在发布前拦截故障。',
        codeLines: [
          '# 主动质量门禁 (Great Expectations / Soda / dbt tests)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# 失败时将在线特征别名锁定在上一份健康 Iceberg 快照',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            '阻止 ML 投毒：15% 空值与 40% 骤降正在污染模型！请触发熔断器达成 PROTECTED 与 SAFE FALLBACK。',
          successFeedback: '成功守护 ML 模型！数据熔断器截断了异常批次并平滑回退至 LKG。',
          hintFeedback: '保持空值率 >= 15% 且行数骤降 >= 40%，开启数据熔断器。',
        },
      },
      advanced: {
        summary:
          '面对三重雪崩事故（20% 空值 + 50% 骤降 + 60m SLA 延迟），熔断器与 LKG 快照回退协同守住 99.9% 洁净可用率。',
        codeLines: [
          '# 端到端事故护栏（熔断器 + LKG 快照别名锁定）',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            '专家级三重故障：在 20% 空值、50% 骤降与 60m 延迟下同时避免 ML 投毒与服务中断（SAFE FALLBACK、Uptime >= 99%）！',
          successFeedback: '优雅降级达成！熔断器 + LKG 快照在三重故障下依然守住了 99.9% 可用率。',
          hintFeedback: '保持 20% 空值、50% 骤降与 60m 延迟，同时开启数据熔断器与 LKG 快照固定。',
        },
      },
    },
  },
};
