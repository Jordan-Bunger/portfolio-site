export default {
  'kafka-partitions-offsets': {
    title: 'Kafka 主题、分区与偏移量',
    summary:
      '探索带单调递增偏移量的 3D 仅追加提交日志，对比 Key-Hash 与轮询有序性，并借 acks=all ISR 副本抵御主节点宕机。',
    params: {
      partitionStrategy: {
        label: '分区路由策略',
        options: { 0: '轮询 Round-Robin（无键）', 1: '键哈希 hash(k) % P' },
      },
      acksMode: {
        label: '生产者持久性',
        options: { 0: 'acks=0（发后即忘）', 1: 'acks=1（仅 Leader）', 2: 'acks=all（ISR 持久）' },
      },
      numPartitions: { label: '主题分区数' },
      brokerFail: {
        label: 'Broker 故障',
        options: { 0: '健康集群', 1: '模拟 Leader 宕机' },
      },
      eventsKps: { label: '流量 (k/s)' },
    },
    architecture: {
      title: 'Kafka 仅追加分区提交日志与 ISR 复制架构',
      nodes: {
        producer: { label: 'Kafka 生产者', role: '批量发送与 acks=all 配置' },
        partitioner: { label: 'Key-Hash 路由器', role: '确定性 hash(key) % P 顺序保障' },
        'broker-log': { label: '分区提交日志', role: '不可变顺序偏移量日志段' },
        isr: { label: '同步副本 ISR', role: '多数派复制保障零数据丢失' },
        consumers: { label: '偏移量读取器', role: '独立可重放消费游标' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Kafka 主题由不可变、仅追加的分区日志组成。消息顺序仅在单分区内严格保证，因此按实体有序必须使用 hash(key) % P。',
        codeLines: [
          '# 使用 key=order_id 保障同一订单的严格 FIFO 顺序',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # 将 order_42 固定路由到同一分区',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # 在目标分区内顺序分配单调递增 Offset',
        ],
        challenge: {
          prompt:
            '用 key=None（轮询）向 4 分区主题先后发送 order_42 的 OrderCreated 和 OrderCancelled，可能发生什么？',
          choices: {
            order: '两条事件落入不同分区，消费者可能先处理 OrderCancelled 再处理 OrderCreated',
            reject: 'Kafka 会直接拒收没有键的消息',
            slow: '所有事件会自动合并到 Partition 0',
          },
          successFeedback: '精准！只要需要按实体保序，务必传入实体 ID 作为分区键。',
          hintFeedback: '将分区路由切为轮询，观察 Key Order 变为 BROKEN。',
        },
      },
      intermediate: {
        summary:
          '在 acks=1 下 Leader 写入页缓存即确认，若同步副本前 Leader 宕机，已确认事件仍会永久丢失。',
        codeLines: [
          '# 生产级零丢失 Kafka 生产者配置',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # 等待全部 ISR 同步落盘',
          '    "enable.idempotence": True,    # 严格有序 + 防止重复',
          '}  # 配合 Broker 端 min.insync.replicas = 2',
        ],
        challenge: {
          prompt:
            '修复乱序与丢数：Leader 宕机下轮询 + acks=1 丢失 18 条且乱序！达成 Key Order = STRICT 且 Lost Events = 0。',
          successFeedback: '零丢失 + 严格有序！Key-Hash + acks=all 从容抵御 Leader 宕机。',
          hintFeedback: '保持 Leader 宕机开启，切换为键哈希与 acks=all（ISR 持久）。',
        },
      },
      advanced: {
        summary:
          '上线前应按 acks=all 峰值容量规划分区数，因为上线后扩容分区会改变 hash(key) % P 的路由归属。',
        codeLines: [
          '# 面向 acks=all 峰值吞吐提前规划主题分区数',
          '# 90k/s / ~19k 每分区 => 至少需要 5 个分区！',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # 避免饱和并保持稳定键哈希',
        ],
        challenge: {
          prompt:
            '资深容量规划：在 90k/s 流量且模拟 Leader 宕机下，达成 Durability = SAFE（STRICT、0 丢失、Cap >= 90k/s、Ack < 10 ms）！',
          successFeedback: '生产级高可靠主题！5–6 分区 + Key-Hash + acks=all 零丢失扛住 90k/s。',
          hintFeedback: '保持 90k/s 与 Leader 宕机，选 Key-Hash、acks=all 并将分区增至 5 或 6。',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: '消费者组与重平衡机制',
    summary:
      '在 3D 中映射分区独占所有权，直击消费者超额扩容造成的空闲 Pod，并用协作粘性重平衡消除全停顿。',
    params: {
      rebalanceProto: {
        label: '重平衡协议',
        options: { 0: 'Eager（全局停顿）', 1: 'Cooperative Sticky 协作粘性' },
      },
      numPartitions: { label: '主题分区数' },
      numConsumers: { label: '组内消费者数' },
      incomingKps: { label: '流入速率 (k/s)' },
      perConsumerKps: { label: '单消费者上限 (k/s)' },
    },
    architecture: {
      title: 'Kafka 组协调器与协作粘性分区分配',
      nodes: {
        coordinator: { label: '组协调器', role: '心跳检测与成员代际管理' },
        rebalance: { label: '粘性分配器', role: '增量协作式分区交接' },
        workers: { label: '消费者实例', role: '同组单分区独占锁' },
        'lag-mon': { label: '积压与背压监控', role: '追踪 latest_offset − committed_offset' },
        offsets: { label: '__consumer_offsets', role: '持久化消费位点主题' },
      },
    },
    tiers: {
      basic: {
        summary:
          '同一消费者组内，每个分区最多由一个消费者独占以保序。消费者数超过分区数时，多余实例完全空闲。',
        codeLines: [
          '# 以协作粘性重平衡加入消费者组',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # 安全处理后再手动提交位点',
          '})',
        ],
        challenge: {
          prompt:
            '主题有 4 个分区且正在积压，你将 K8s 消费者组从 4 个 Pod 扩容到 8 个，能提升多少吞吐？',
          choices: {
            none: '零提升 — 多出的 4 个消费者完全空闲，因为同组每个分区最多只能分配给 1 个消费者',
            double: '吞吐立即翻倍，Kafka 会把每个分区一分为二',
            crash: '消费者组会因分区锁异常崩溃',
          },
          successFeedback: '精准！分区数是消费者组并行度的硬天花板。',
          hintFeedback: '设置 4 分区与 8 消费者，查看 HUD 中的 Active/Idle。',
        },
      },
      intermediate: {
        summary:
          '传统 Eager 重平衡会在重启时一次性回收全部分区造成全局停顿；Cooperative Sticky 仅迁移受影响的少数分区。',
        codeLines: [
          '# Cooperative Sticky 消除滚动发布期间的全局停顿',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # 静态成员身份',
          'conf["session.timeout.ms"] = 45000  # 平滑吸收快速重启',
          '# 未受影响的分区继续 0 ms 停顿流式消费',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            '消除空闲与停顿：4 分区配 8 消费者浪费 4 个 Pod 且 Eager 停顿 ~1,180 ms！达成 0 Idle、0 ms Pause、0 Lag。',
          successFeedback: '精准扩缩容！协作粘性清零停顿，4:4 匹配消除了 4 个空闲 Pod。',
          hintFeedback: '切换为 Cooperative Sticky 并将消费者数匹配为分区数（4 和 4）。',
        },
      },
      advanced: {
        summary:
          '面对 100k/s 流量与单消费者 15k/s 上限，必须在 Cooperative Sticky 下同步扩展分区数（>= 7）与消费者数（>= 7）。',
        codeLines: [
          '# 同步扩展分区与消费者，零积压零空闲吃下 100k/s',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) 将主题扩展至 >= 7 个分区',
          '# 2) 将 K8s HPA 消费者副本精准扩至 7（0 空闲）',
          '# 3) 开启 cooperative-sticky 保障 0 ms 重平衡停顿',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            '资深弹性伸缩：在 100k/s 流入与 15k/s 单节点上限下，达成 Health = OPTIMAL（0 Lag、0 Idle、0 ms Pause）！',
          successFeedback: '零积压、零浪费、零停顿！7–8 分区与消费者协同稳吃 100k/s。',
          hintFeedback: '开启 Cooperative Sticky 并把分区数与消费者数同时调到 7 或 8。',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: '事件时间与水位线 (Watermark)',
    summary:
      '观察 3D 水位线玻璃墙扫过乱序抖动事件，权衡完整性与延迟，并用 withIdleness() 解除静默分区僵死。',
    params: {
      clockMode: {
        label: '时间语义',
        options: { 0: '处理时间（机器时钟）', 1: '事件时间 + 水位线' },
      },
      watermarkDelaySec: { label: '水位线延迟 (s)' },
      networkJitterSec: { label: '网络抖动 (s)' },
      idlePartition: {
        label: '静默分区',
        options: { 0: '全部分区活跃', 1: '1 个分区静默' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: '关闭（可能卡死！）', 1: '开启（跳过静默）' },
      },
    },
    architecture: {
      title: '事件时间水位线生成与多分区 Min 合并',
      nodes: {
        extractor: { label: '时间戳提取器', role: '从消息头读取 event_ts' },
        'watermark-gen': { label: '水位线生成器', role: 'W(t) = max_event_ts − 容忍延迟' },
        'idle-guard': { label: '空闲检测器', role: '将静默分区排除出 min() 计算' },
        'window-op': { label: '事件时间算子', role: '安全缓冲乱序到达事件' },
        sink: { label: '窗口触发器', role: '确定性输出已闭合窗口' },
      },
    },
    tiers: {
      basic: {
        summary:
          '处理时间依赖服务器时钟，重放历史时会算出错误结果；事件时间配合水位线忠实反映事件真实发生时间。',
        codeLines: [
          '# PySpark Structured Streaming：事件时间 + 10 秒有界水位线',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# 即使重放昨天的 Kafka 日志结果依然严格一致！',
        ],
        challenge: {
          prompt:
            '为何把水位线延迟从 2s 提高到 10s 能提升完整度，同时却会增加输出延迟？',
          choices: {
            tradeoff: '流引擎在宣告窗口闭合与触发输出前，会多等待乱序迟到事件到达',
            cpu: '长水位线会关闭多分区并行',
            drop: '长水位线会自动丢弃更多事件',
          },
          successFeedback: '精准！水位线延迟正是流计算中“完整性 vs 延迟”核心权衡的旋钮。',
          hintFeedback: '将水位线延迟从 2s 滑到 10s，观察 Accuracy % 与 Emit Delay 联动。',
        },
      },
      intermediate: {
        summary:
          '处理时间会把弱网迟到的移动端事件分到错误分钟；切换到事件时间并匹配 P99 抖动可恢复 100% 准确。',
        codeLines: [
          '# Flink 有界乱序 WatermarkStrategy',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# 安全接纳落后 max_event_ts 最长 10 秒的乱序事件',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            '修复乱序失真：10s 抖动下处理时间错分 40% 事件！切回事件时间达成 100% Accuracy 且 Emit Delay <= 11s。',
          successFeedback: '100% 确定性准确！8–10s 水位线吸收全部抖动并在 11s 内触发。',
          hintFeedback: '切换为事件时间 + 水位线，并将水位线延迟调至 8–10s。',
        },
      },
      advanced: {
        summary:
          '全局水位线取各分区水位线的最小值 min()，因此若未配置 withIdleness()，哪怕 1 个静默分区也会冻住下游全部窗口！',
        codeLines: [
          '# 防止静默 Kafka 分区冻死全局水位线！',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # 生产必备！',
          '# 将静默分区标记为空闲，确保 min(watermarks) 持续推进',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            '解除生产卡死：1 个静默分区使 Emit Delay 停在 STALLED！在 12s 抖动 + 静默分区下解冻并达成 100% Accuracy、<= 12s。',
          successFeedback: '卡死解除！withIdleness() + 10–11s 水位线兼顾 100% 准确与 <= 12s 触发。',
          hintFeedback: '保持 1 分区静默与 12s 抖动，开启 withIdleness() 并设延迟为 10–11s。',
        },
      },
    },
  },
  'windows-late-data': {
    title: '流式窗口与迟到数据处理',
    summary:
      '在 3D 中切换滚动、滑动与会话窗口及 Allowed Lateness 宽限光环，控制 RocksDB 状态内存并将超迟到数据导入旁路输出。',
    params: {
      windowType: {
        label: '窗口类型',
        options: { 0: '滚动窗口 (Tumbling)', 1: '滑动窗口 (Sliding)', 2: '会话窗口 (Session)' },
      },
      lateHandling: {
        label: '超迟到策略',
        options: { 0: '静默丢弃（丢数！）', 1: '撤回更新 + 旁路输出' },
      },
      allowedLatenessSec: { label: '允许迟到宽限 (s)' },
      lateEventDelaySec: { label: '迟到延误 (s)' },
      windowSizeSec: { label: '窗口大小 / 间隔 (s)' },
    },
    architecture: {
      title: '有状态流窗口、允许迟到宽限与旁路输出管线',
      nodes: {
        assigner: { label: '窗口分配器', role: '滚动 / 滑动 / 会话窗口桶' },
        'state-store': { label: 'RocksDB 状态库', role: '保留窗口直至水位线 + 宽限到期' },
        'late-router': { label: '迟到路由器', role: '宽限内撤回更新，超限走 Side-Out' },
        sinks: { label: 'Upsert + 旁路汇', role: '幂等 Upsert 与异步回补存储' },
      },
    },
    tiers: {
      basic: {
        summary:
          '滚动窗口互不重叠，滑动窗口重叠计算滚动指标，会话窗口按不活跃静默期动态聚合用户行为脉冲。',
        codeLines: [
          '# 带 Allowed Lateness 与 Side Output 标签的 Flink/Beam 窗口',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            '需统计用户点击会话：只要点击间隔 <= 20s 就保持会话开启，静默超过 20s 则关闭。应选哪种窗口？',
          choices: {
            session: '会话窗口 (Session) — 动态合并邻近事件并在不活跃间隔到期后关闭',
            tumbling: '滚动窗口 (Tumbling) — 每 20s 按整点机械切割',
            global: '无触发器的全局窗口',
          },
          successFeedback: '精准！会话窗口贴合真实用户活跃节奏，不会把一次连续访问生硬截断。',
          hintFeedback: '切换窗口类型为会话窗口，观察可变宽度的 3D 穹顶。',
        },
      },
      intermediate: {
        summary:
          '超过水位线 + Allowed Lateness 的事件默认会被静默丢弃；配置 Side Output 可在不撑爆 RocksDB 的前提下实现 100% 完整。',
        codeLines: [
          '# 捕获超迟到记录，杜绝静默丢数',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# 主链路保持低延迟；旁路输出驱动异步对账回补',
          'agg.sink_to(postgres_upsert_sink)  # 幂等吸收撤回更新',
          '# 零静默丢失 + 有界 RocksDB 状态内存！',
        ],
        challenge: {
          prompt:
            '止住静默丢数：+18s 迟到超过 5s 宽限（丢失 10%）！在 State MB <= 180 MB 下达成 100% Complete（0% Lost）。',
          successFeedback: '轻状态 100% 完整！撤回更新 + 旁路输出稳稳兜住所有超迟到事件。',
          hintFeedback: '将超迟到策略切为撤回更新 + 旁路输出。',
        },
      },
      advanced: {
        summary:
          '滑动窗口会按重叠倍数放大状态内存，若再配 30s 超长宽限会撑爆 RocksDB——应收紧宽限并把超迟到交给旁路输出。',
        codeLines: [
          '# 收紧 Allowed Lateness 以控制滑动窗口 RocksDB 内存',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # 保持 RocksDB 精简！',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# 100% 完整度且杜绝多 GB 状态膨胀',
        ],
        challenge: {
          prompt:
            '资深状态调优：滑动窗口 (>= 40s) + 30s 宽限使 State > 1,100 MB！在 +28s 迟到下达成 100% Complete 且 State MB <= 550 MB。',
          successFeedback: 'RocksDB 稳健控容！0–5s 宽限 + 旁路输出削减超 55% 状态内存且 100% 完整。',
          hintFeedback: '保持滑动窗口、>= 40s 与 +28s 迟到，开启旁路输出并将允许迟到宽限降至 0–5s。',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: '精确一次与幂等生产者',
    summary:
      '向 3D 事务流水线注入网络重试风暴，依次启用 PID+Seq、2PC 事务、read_committed 与幂等 Sink UPSERT 杜绝重复扣款。',
    params: {
      idempotentProducer: {
        label: '生产者 PID+Seq',
        options: { 0: '关闭（重试重复）', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: '2PC 事务',
        options: { 0: '关闭', 1: '开启 2PC 事务' },
      },
      readCommitted: {
        label: '消费隔离级别',
        options: { 0: 'read_uncommitted（脏读！）', 1: 'read_committed（安全）' },
      },
      idempotentSink: {
        label: '外部 Sink 写入',
        options: { 0: '盲目 INSERT（重复！）', 1: '幂等 UPSERT 键' },
      },
      retryStorm: {
        label: '网络故障',
        options: { 0: '平稳网络', 1: '活跃重试风暴' },
      },
    },
    architecture: {
      title: '端到端精确一次语义 (PID+Seq + 2PC + 幂等 Sink)',
      nodes: {
        producer: { label: '幂等生产者', role: '单调 (PID, Seq#) 去重护盾' },
        'tx-coord': { label: '2PC 事务协调器', role: '输出与位点原子提交标记' },
        consumer: { label: '读已提交消费者', role: '过滤所有中止的事务批次' },
        sink: { label: '幂等 Sink 数据库', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          '分布式系统通过三道防线实现“等效精确一次”：幂等重试、原子 2PC 事务与外部去重 Sink。',
        codeLines: [
          '# Kafka 幂等 + 事务 Produce-Transform-Consume 循环',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # 输出与消费位点原子提交！',
          '# 消费端必须配置 isolation.level = "read_committed"',
        ],
        challenge: {
          prompt:
            '当生产者因 ACK 丢失触发重试时，enable.idempotence=True 如何防止 Broker 写入重复记录？',
          choices: {
            seq: 'Broker 为每个分区维护 (PID, SequenceNumber)，在 O(1) 时间内静默丢弃已提交序号的重试批次',
            hash: 'Kafka 全量扫描 7 天日志比对 SHA-256 哈希',
            tcp: 'TCP 保证跨重启绝不会重发数据包',
          },
          successFeedback: '精准！每分区仅占几字节的 (PID, Seq#) 状态即可实现 O(1) 幂等去重。',
          hintFeedback: '在活跃重试风暴下开启生产者 PID+Seq，观察 Duplicates 从 14 归零。',
        },
      },
      intermediate: {
        summary:
          '2PC 事务将下游输出记录与上游消费偏移量绑定为一次原子提交，避免宕机重启后重复发出已处理结果。',
        codeLines: [
          '# 同时开启幂等性与 transactional.id 构建原子流应用',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            '止住重试重复：14 条重复进入 Broker！开启 PID+Seq 与 2PC 达成 End-to-End = EXACT（0 Duplicates、0 Dirty Reads）。',
          successFeedback: '风暴下零重复！PID+Seq + 2PC 牢牢锁死流式主干。',
          hintFeedback: '保持活跃重试风暴，开启生产者 PID+Seq 与 2PC 事务。',
        },
      },
      advanced: {
        summary:
          'Kafka EOS 仅覆盖 Kafka 内部！忘了 read_committed 会出现脏读，外部数据库若用盲目 INSERT 仍会在故障恢复时重复入账。',
        codeLines: [
          '# 贯通 Kafka -> 外部数仓/数据库的完整 E2E-EOS',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# 外部 Sink SQL (Postgres / Iceberg / Snowflake MERGE):',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- 幂等 Sink 防线！',
        ],
        challenge: {
          prompt:
            '资深 E2E 审计：仍有 6 次脏读和 9 次外部重复入账！达成 Guarantee = E2E-EOS（0 Duplicates、0 Dirty Reads、EXACT）。',
          successFeedback: '端到端精确一次认证通过！read_committed + 幂等 UPSERT 彻底封堵边界漏洞。',
          hintFeedback: '保持重试风暴开启，选择 read_committed 与幂等 UPSERT 键。',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: '变更数据捕获 (CDC) 与发件箱',
    summary:
      '透视 3D OLTP + 事务发件箱 + WAL 磁带 (Debezium)，揭露双写脑裂缺陷，并以 3% 数据库开销同步物理 DELETE。',
    params: {
      cdcPattern: {
        label: '捕获架构',
        options: {
          0: '应用双写 Dual-Write（危险！）',
          1: 'updated_at 轮询 CDC',
          2: '发件箱 + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: '应用崩溃窗口 %' },
      deleteOpsPct: { label: '物理 DELETE %' },
      txPerSec: { label: 'OLTP 写入 tx/s' },
    },
    architecture: {
      title: '事务发件箱与基于 WAL 的日志型 CDC (Debezium)',
      nodes: {
        'oltp-db': { label: '主 OLTP + 发件箱', role: '单事务 ACID 提交（orders + outbox）' },
        'wal-cdc': { label: 'WAL / Debezium 采集', role: '零表扫描顺序读取预写日志' },
        'kafka-bus': { label: 'Kafka 事件总线', role: '有序领域事件与墓碑删除标记' },
        'mat-views': { label: '下游物化视图', role: '湖仓、搜索与特征库实时同步' },
      },
    },
    tiers: {
      basic: {
        summary:
          '应用代码里先写 Postgres 再调 kafka.send() 是典型的双写缺陷：两者之间一旦进程崩溃，数据库与事件总线便永久分叉。',
        codeLines: [
          '-- 事务发件箱：业务订单与事件在同一 ACID 事务内原子提交！',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- Debezium 顺序追踪 Postgres WAL -> Kafka！',
        ],
        challenge: {
          prompt:
            '为何事务发件箱模式无需在 Postgres 和 Kafka 间引入昂贵的分布式 XA 2PC 就能消除双写问题？',
          choices: {
            atomic: '业务行与发件箱事件在同一个本地 Postgres ACID 事务中同时提交，随后 WAL CDC 异步可靠地推送到 Kafka',
            retry: 'Kafka 会自动回滚已提交的 Postgres 事务',
            poll: '发件箱关闭了 Postgres 的 ACID 持久性',
          },
          successFeedback: '精准！单库本地 ACID + 异步 WAL 日志追踪是可靠事件发布的黄金架构。',
          hintFeedback: '对比应用双写与发件箱 + WAL CDC 的 Lost/Ghost 指标。',
        },
      },
      intermediate: {
        summary:
          '双写会在崩溃时丢事件，轮询会漏掉物理 DELETE 并拖垮 OLTP CPU；WAL 日志 CDC 仅 3% 开销即可一举双解。',
        codeLines: [
          '-- 为 Debezium WAL CDC 开启 Postgres 逻辑复制槽',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- Debezium 顺序读取 WAL（约 3% 负载，<100ms 延迟）',
          '-- 物理 DELETE 会发送 Kafka 墓碑消息 (key, value=NULL)',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            '消除双写脑裂：2,500 tx/s 下 9% 崩溃窗口每秒丢失 22 条事件！达成 Sync = ATOMIC（0 丢失、0 漏删、DB Load <= 5%）。',
          successFeedback: '脑裂已根除！发件箱 + WAL CDC 零丢失、零漏删且数据库开销仅 3%。',
          hintFeedback: '保持崩溃 >= 9% 与 tx/s >= 2500，切换为发件箱 + WAL CDC (Debezium)。',
        },
      },
      advanced: {
        summary:
          '在 4,500+ tx/s 且 20% 物理删除下，轮询会将主库负载顶破 65% 并持续漏删；WAL CDC 以 <100 ms 精准同步增删改。',
        codeLines: [
          '-- 下游湖仓 MERGE 精准消费 WAL CDC 操作码 (c/u/d)',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- 精确同步物理删除！',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- 3% 主库开销实现亚秒级湖仓同步',
        ],
        challenge: {
          prompt:
            '资深 CDC 迁移：4,500 tx/s & 20% DELETE 轮询导致 68% DB 负载并漏删 90 条！迁移至 ATOMIC、Load <= 5%、延迟 < 150 ms。',
          successFeedback: '零漂移 WAL CDC 上线！主库负载从 68% 暴降至 3%，延迟从 15s 降至 85 ms。',
          hintFeedback: '保持 tx/s >= 4500 与 DELETE >= 20%，切换为发件箱 + WAL CDC (Debezium)。',
        },
      },
    },
  },
};
