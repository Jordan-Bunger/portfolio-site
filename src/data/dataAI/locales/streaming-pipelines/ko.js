export default {
  'kafka-partitions-offsets': {
    title: 'Kafka 토픽, 파티션 & 오프셋',
    summary:
      '단조 오프셋을 가진 3D 추가 전용 커밋 로그를 탐색하고, Key-Hash vs Round-Robin 순서 보장과 acks=all ISR 내구성을 검증합니다.',
    params: {
      partitionStrategy: {
        label: '파티셔너',
        options: { 0: 'Round-Robin (키 없음)', 1: 'Key-Hash hash(k) % P' },
      },
      acksMode: {
        label: '프로듀서 내구성',
        options: { 0: 'acks=0 (응답 대기 없음)', 1: 'acks=1 (리더만)', 2: 'acks=all (ISR 내구성)' },
      },
      numPartitions: { label: '토픽 파티션 수' },
      brokerFail: {
        label: '브로커 장애',
        options: { 0: '정상 브로커', 1: '리더 장애 시뮬레이션' },
      },
      eventsKps: { label: '트래픽 (k/s)' },
    },
    architecture: {
      title: 'Kafka 추가 전용 파티션 커밋 로그 & ISR 복제 아키텍처',
      nodes: {
        producer: { label: 'Kafka 프로듀서', role: '배치 전송 + acks=all 설정' },
        partitioner: { label: 'Key-Hash 라우터', role: '결정적 hash(key) % P 순서 보장' },
        'broker-log': { label: '파티션 로그', role: '불변 순차 오프셋 세그먼트' },
        isr: { label: 'In-Sync 복제본', role: '데이터 손실 없는 정족수 복제' },
        consumers: { label: '오프셋 리더', role: '독립적 재처리 가능 커서' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Kafka 토픽은 불변 추가 전용 파티션으로 나뉩니다. 순서는 단일 파티션 내부에서만 보장되므로 엔티티 키에 hash(key) % P를 적용합니다.',
        codeLines: [
          '# 엄격한 FIFO 순서를 위해 key=order_id 지정해 발행',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # order_42를 항상 같은 파티션으로',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # 대상 파티션에 단조 증가 오프셋 순차 부여',
        ],
        challenge: {
          prompt:
            'order_42의 OrderCreated와 OrderCancelled를 key=None(Round-Robin)으로 4파티션 토픽에 보내면 어떤 문제가 생기나요?',
          choices: {
            order: '두 이벤트가 서로 다른 파티션에 배정되어 OrderCancelled가 OrderCreated보다 먼저 처리될 수 있다',
            reject: 'Kafka가 키 없는 메시지를 거부한다',
            slow: '모든 이벤트가 자동으로 Partition 0으로 합쳐진다',
          },
          successFeedback: '정확합니다! 엔티티별 순서가 중요하면 반드시 엔티티 ID를 파티션 키로 전달해야 합니다.',
          hintFeedback: '파티셔너를 Round-Robin으로 바꾸고 Key Order가 BROKEN으로 변하는지 보세요.',
        },
      },
      intermediate: {
        summary:
          'acks=1은 리더 페이지 캐시 기록 직후 응답하므로 팔로워 복제 전 리더가 죽으면 승인된 이벤트가 영구 손실됩니다.',
        codeLines: [
          '# 손실 없는 프로덕션 프로듀서 설정',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # 모든 ISR 동기화 대기',
          '    "enable.idempotence": True,    # 엄격 순서 + 중복 방지',
          '}  # 브로커 min.insync.replicas = 2 와 함께 구성',
        ],
        challenge: {
          prompt:
            '순서 & 손실 복구: 리더 장애 시 Round-Robin + acks=1이 18건을 잃고 순서를 깹니다! STRICT와 Lost Events = 0을 달성하세요.',
          successFeedback: '손실 제로 + 엄격 순서! Key-Hash + acks=all이 리더 장애를 무사히 견딥니다.',
          hintFeedback: '리더 장애를 유지하고 Key-Hash 및 acks=all (ISR 내구성)로 전환하세요.',
        },
      },
      advanced: {
        summary:
          '운영 중 파티션 수를 바꾸면 hash(key) % P 매핑이 틀어지므로 출시 전 acks=all 피크 트래픽에 맞춰 파티션 수를 산정합니다.',
        codeLines: [
          '# acks=all 피크 처리량에 맞춘 사전 파티션 용량 산정',
          '# 90k/s / ~19k per partition => >= 5 파티션 필요!',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # 포화를 방지하며 안정적 키 해시 유지',
        ],
        challenge: {
          prompt:
            '스태프 용량 계획: 90k/s + 리더 장애 시뮬레이션에서 Durability = SAFE (STRICT, 0 Lost, Cap >= 90k/s, Ack < 10 ms)를 달성하세요!',
          successFeedback: '프로덕션급 토픽 완성! 5–6 파티션 + Key-Hash + acks=all이 90k/s를 무손실 처리합니다.',
          hintFeedback: '90k/s 및 리더 장애 유지 후 Key-Hash, acks=all, 파티션 5~6으로 설정하세요.',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: '컨슈머 그룹 & 리밸런싱',
    summary:
      '파티션 독점 소유권을 3D로 매핑하고, 파티션 수 초과 증설 시 유휴 Pod 한계와 Cooperative Sticky 무중단 이전을 확인합니다.',
    params: {
      rebalanceProto: {
        label: '리밸런스 프로토콜',
        options: { 0: 'Eager (전체 중단)', 1: 'Cooperative Sticky' },
      },
      numPartitions: { label: '토픽 파티션 수' },
      numConsumers: { label: '그룹 컨슈머 수' },
      incomingKps: { label: '유입 속도 (k/s)' },
      perConsumerKps: { label: '컨슈머 한계 (k/s)' },
    },
    architecture: {
      title: '그룹 코디네이터 & Cooperative Sticky 할당 아키텍처',
      nodes: {
        coordinator: { label: '그룹 코디네이터', role: '하트비트 및 멤버 세대 관리' },
        rebalance: { label: 'Sticky 할당기', role: '점진적 협력 파티션 인계' },
        workers: { label: '컨슈머 인스턴스', role: '파티션당 최대 1컨슈머 독점 잠금' },
        'lag-mon': { label: '랙 & 백프레셔', role: 'latest_offset − committed_offset 추적' },
        offsets: { label: '__consumer_offsets', role: '내구성 그룹 체크포인트 토픽' },
      },
    },
    tiers: {
      basic: {
        summary:
          '컨슈머 그룹 내에서 각 파티션은 최대 1개의 컨슈머만 소유할 수 있습니다. 파티션 수보다 많은 컨슈머는 완전히 놀게 됩니다.',
        codeLines: [
          '# Cooperative Sticky 리밸런싱으로 컨슈머 그룹 합류',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # 안전한 처리 후 수동 커밋',
          '})',
        ],
        challenge: {
          prompt:
            '4개 파티션 토픽에 랙이 쌓여 K8s 컨슈머 그룹을 4 Pod에서 8 Pod로 늘렸습니다. 처리량이 얼마나 증가하나요?',
          choices: {
            none: '추가 처리량 0 — 그룹 내 파티션당 1컨슈머 제한으로 추가 4대는 완전히 유휴 상태가 된다',
            double: 'Kafka가 각 파티션을 반으로 나눠 즉시 2배가 된다',
            crash: '파티션 잠금 예외로 그룹이 중단된다',
          },
          successFeedback: '정확합니다! 파티션 수가 컨슈머 그룹 병렬성의 엄격한 상한선입니다.',
          hintFeedback: '파티션 4, 컨슈머 8로 두고 HUD의 Active/Idle을 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '기존 Eager 리밸런스는 Pod 재시작 시 모든 파티션을 동시에 회수해 전체 중단을 유발합니다. Cooperative Sticky는 최소 파티션만 이동합니다.',
        codeLines: [
          '# Cooperative Sticky로 배포 시 전체 중단 랙 제거',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # 정적 멤버십',
          'conf["session.timeout.ms"] = 45000  # 빠른 롤링 재시작 흡수',
          '# 영향 없는 파티션은 0 ms 중단으로 계속 소비',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            '유휴 & 중단 제거: 4파티션에 8컨슈머는 4 Pod 낭비 + Eager ~1,180 ms 정지! Idle=0, Pause=0 ms, Lag=0을 달성하세요.',
          successFeedback: '깔끔한 스케일링! Cooperative Sticky로 정지 0 ms, 4:4로 유휴 Pod 4개를 제거했습니다.',
          hintFeedback: 'Cooperative Sticky로 전환하고 컨슈머 수를 파티션 수(4 & 4)에 맞추세요.',
        },
      },
      advanced: {
        summary:
          '100k/s 유입과 컨슈머당 15k/s 환경에서는 Cooperative Sticky 아래 파티션(>=7)과 컨슈머(>=7)를 함께 증설해야 합니다.',
        codeLines: [
          '# 100k/s 무랙·무유휴 처리를 위한 파티션 + 컨슈머 동시 확장',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) 토픽을 >= 7 파티션으로 확장',
          '# 2) K8s HPA를 정확히 7 레플리카로 확장 (유휴 0)',
          '# 3) cooperative-sticky로 0 ms 리밸런스 유지',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            '스태프 오토스케일링: 100k/s 유입 & 15k/s 상한에서 Health = OPTIMAL (Lag=0, Idle=0, Pause=0 ms)을 달성하세요!',
          successFeedback: '무랙·무유휴·무중단! 7–8 파티션과 컨슈머 조합이 100k/s를 여유롭게 소화합니다.',
          hintFeedback: 'Cooperative Sticky를 켜고 파티션과 컨슈머 둘 다 7 또는 8로 맞추세요.',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: '이벤트 시간 & 워터마크',
    summary:
      '지연·역전된 이벤트를 훑고 나가는 3D 워터마크 유리벽을 관찰하고, 완전성 vs 지연 트레이드오프와 유휴 파티션 정체를 해결합니다.',
    params: {
      clockMode: {
        label: '시간 시맨틱스',
        options: { 0: '처리 시간 (서버 시계)', 1: '이벤트 시간 + 워터마크' },
      },
      watermarkDelaySec: { label: '워터마크 유예 (s)' },
      networkJitterSec: { label: '네트워크 지터 (s)' },
      idlePartition: {
        label: '유휴 파티션',
        options: { 0: '모두 활성', 1: '1 파티션 유휴' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: '비활성 (정체 위험!)', 1: '활성 (유휴 우회)' },
      },
    },
    architecture: {
      title: '이벤트 시간 워터마크 생성 & 다중 파티션 Min 병합',
      nodes: {
        extractor: { label: '타임스탬프 추출기', role: '페이로드에서 event_ts 추출' },
        'watermark-gen': { label: '워터마크 생성기', role: 'W(t) = max_event_ts − 유예' },
        'idle-guard': { label: '유휴 감지기', role: '조용한 파티션을 min()에서 제외' },
        'window-op': { label: '이벤트 시간 연산자', role: '역전 도착 이벤트를 안전 버퍼링' },
        sink: { label: '윈도우 트리거 싱크', role: '결정론적으로 닫힌 윈도우 방출' },
      },
    },
    tiers: {
      basic: {
        summary:
          '처리 시간은 서버 도착 시각에 의존해 리플레이 결과가 어긋납니다. 이벤트 시간 + 워터마크는 실제 발생 시각을 기준으로 일관성을 지킵니다.',
        codeLines: [
          '# PySpark Structured Streaming: 이벤트 시간 + 10초 워터마크',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# 어제 Kafka 로그를 재처리해도 정확히 동일한 결과!',
        ],
        challenge: {
          prompt:
            '워터마크 유예를 2초에서 10초로 늘리면 완전성(Accuracy)이 높아지지만 출력 지연도 늘어나는 이유는?',
          choices: {
            tradeoff: '윈도우를 닫고 결과를 내보내기 전에 역전·지연된 이벤트를 더 오래 기다리기 때문',
            cpu: '긴 워터마크가 병렬 파티션을 끄기 때문',
            drop: '긴 워터마크가 더 많은 이벤트를 자동 삭제하기 때문',
          },
          successFeedback: '정확합니다! 워터마크 유예는 스트리밍의 핵심 트레이드오프(완전성 vs 지연)를 조절합니다.',
          hintFeedback: '워터마크 유예를 2s→10s로 조절하며 Accuracy %와 Emit Delay 변화를 보세요.',
        },
      },
      intermediate: {
        summary:
          '처리 시간은 지연된 모바일 이벤트를 잘못된 분 버킷에 넣습니다. P99 지터에 맞춘 이벤트 시간 워터마크로 100% 정확도를 회복합니다.',
        codeLines: [
          '# Flink 유계 역전 WatermarkStrategy',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# max_event_ts 대비 최대 10초 지연 이벤트까지 안전 포착',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            '역전 오집계 복구: 10s 지터에서 처리 시간이 40%를 오분류합니다! 이벤트 시간으로 Accuracy 100%, Emit Delay <= 11s를 달성하세요.',
          successFeedback: '100% 결정론적 정확도! 8–10s 워터마크가 지터를 흡수하고 11s 내에 방출합니다.',
          hintFeedback: '이벤트 시간 + 워터마크로 바꾸고 워터마크 유예를 8–10s로 올리세요.',
        },
      },
      advanced: {
        summary:
          '전역 워터마크는 파티션 워터마크의 최솟값 min()이므로 withIdleness() 없이는 조용한 파티션 단 1개가 전체 윈도우를 영구 정체시킵니다!',
        codeLines: [
          '# 조용한 Kafka 파티션의 전역 워터마크 동결 방지!',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # 운영 필수!',
          '# 조용한 파티션을 유휴 처리해 min(watermarks) 전진 유지',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            '운영 정체 해소: 유휴 파티션 1개가 Emit Delay를 STALLED로 얼렸습니다! 12s 지터 & 유휴 유지 상태에서 100% Accuracy, <= 12s를 달성하세요.',
          successFeedback: '정체 해소 완료! withIdleness() + 10–11s 유예로 100% 정확도와 <= 12s 방출을 달성했습니다.',
          hintFeedback: '1 파티션 유휴 & 12s 지터를 유지하고 withIdleness()를 켠 뒤 유예를 10–11s로 맞추세요.',
        },
      },
    },
  },
  'windows-late-data': {
    title: '윈도우 & 지연 데이터 처리',
    summary:
      'Tumbling·Sliding·Session 3D 윈도우와 Allowed Lateness 유예 후광을 전환하고, RocksDB 상태 메모리와 Side Output 분기를 최적화합니다.',
    params: {
      windowType: {
        label: '윈도우 유형',
        options: { 0: 'Tumbling (고정 비겹침)', 1: 'Sliding (겹침 이동)', 2: 'Session (비활동 간격)' },
      },
      lateHandling: {
        label: '초지연 정책',
        options: { 0: '조용히 드롭 (손실!)', 1: '정정 + Side Output' },
      },
      allowedLatenessSec: { label: 'Allowed Lateness (s)' },
      lateEventDelaySec: { label: '지연 도착 (s)' },
      windowSizeSec: { label: '윈도우 크기 / 간격 (s)' },
    },
    architecture: {
      title: '스테이트풀 윈도우, Allowed Lateness & Side-Output 파이프라인',
      nodes: {
        assigner: { label: '윈도우 할당기', role: 'Tumbling / Sliding / Session 버킷' },
        'state-store': { label: 'RocksDB 상태 저장소', role: '워터마크 + 유예까지 페인 유지' },
        'late-router': { label: '지연 라우터', role: '유예 내 정정, 초과 시 Side-Out' },
        sinks: { label: 'Upsert + Side 싱크', role: '멱등 Upsert + 비동기 백필 버킷' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tumbling은 겹치지 않는 고정 구간, Sliding은 이동 지표용 겹침 구간, Session은 비활동 공백으로 사용자 활동 묶음을 동적 구분합니다.',
        codeLines: [
          '# Allowed Lateness + Side Output 태그 기반 Flink/Beam 윈도우',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            '20초 이내 연속 클릭을 하나의 세션으로 묶고 20초 무응답 시 닫으려면 어떤 윈도우가 적합한가요?',
          choices: {
            session: 'Session Window — 인접 이벤트를 동적 병합하고 비활동 간격 만료 시 닫는다',
            tumbling: 'Tumbling Window — 시계 20초 경계마다 무조건 자른다',
            global: '트리거 없는 Global Window',
          },
          successFeedback: '정답입니다! Session 윈도우는 임의 시계 경계로 활성 세션을 자르지 않고 실제 행동을 반영합니다.',
          hintFeedback: '윈도우 유형을 Session으로 바꿔 가변 폭 3D 돔을 확인해 보세요.',
        },
      },
      intermediate: {
        summary:
          '워터마크 + Allowed Lateness 이후 도착한 이벤트는 기본적으로 조용히 버려집니다. Side Output은 RocksDB 비대화 없이 100% 완전성을 지킵니다.',
        codeLines: [
          '# 조용한 손실 없이 초지연 레코드를 Side Output으로 격리',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# 메인 스트림은 저지연 유지, Side Output이 비동기 보정 수행',
          'agg.sink_to(postgres_upsert_sink)  # 정정 업데이트 멱등 반영',
          '# 무손실 + 통제된 RocksDB 상태 크기!',
        ],
        challenge: {
          prompt:
            '조용한 손실 차단: +18s 지연이 5s 유예를 넘어 10% 손실 중! State MB <= 180 MB로 Complete 100%(Lost 0%)를 달성하세요.',
          successFeedback: '가벼운 상태로 100% 완전성! 정정 + Side Output이 초지연 이벤트를 모두 보존합니다.',
          hintFeedback: '초지연 정책을 정정 + Side Output으로 전환하세요.',
        },
      },
      advanced: {
        summary:
          'Sliding 윈도우는 겹침 배수만큼 상태 메모리를 늘립니다. Allowed Lateness를 짧게 묶고 초지연은 Side Output에 맡기세요.',
        codeLines: [
          '# 짧은 Allowed Lateness로 Sliding 윈도우 RocksDB RAM 절제',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # RocksDB 경량 유지!',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# 멀티 GB 상태 폭발 없이 100% 데이터 완전성 보장',
        ],
        challenge: {
          prompt:
            '스태프 상태 튜닝: Sliding(>=40s) + 30s 유예로 State > 1,100 MB! +28s 지연에서 100% Complete & State MB <= 550 MB를 달성하세요.',
          successFeedback: '단단한 RocksDB 풋프린트! 0–5s 유예 + Side Output으로 메모리를 55%+ 줄이며 100% 보존.',
          hintFeedback: 'Sliding, >=40s, +28s 유지 후 정정 + Side Output을 켜고 Allowed Lateness를 0–5s로 낮추세요.',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: 'Exactly-Once & 멱등 프로듀서',
    summary:
      '3D 리트라이 폭풍을 트랜잭션 파이프라인에 투입하고 PID+Seq, 2PC, read_committed, 멱등 Sink UPSERT로 중복을 제로화합니다.',
    params: {
      idempotentProducer: {
        label: '프로듀서 PID+Seq',
        options: { 0: '비활성 (재시도 중복)', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: '2PC 트랜잭션',
        options: { 0: '비활성', 1: '2PC 트랜잭션 활성' },
      },
      readCommitted: {
        label: '컨슈머 격리 수준',
        options: { 0: 'read_uncommitted (오염!)', 1: 'read_committed (안전)' },
      },
      idempotentSink: {
        label: '외부 Sink 쓰기',
        options: { 0: '단순 INSERT (중복!)', 1: '멱등 UPSERT 키' },
      },
      retryStorm: {
        label: '네트워크 장애',
        options: { 0: '안정 네트워크', 1: '활성 리트라이 폭풍' },
      },
    },
    architecture: {
      title: '엔드투엔드 Exactly-Once (PID+Seq + 2PC + 멱등 Sink)',
      nodes: {
        producer: { label: '멱등 프로듀서', role: '(PID, Seq#) 단조 순번 중복 방패' },
        'tx-coord': { label: '2PC TX 코디네이터', role: '출력 + 오프셋 원자적 커밋' },
        consumer: { label: 'Read-Committed 리더', role: '중단된 트랜잭션 배치 제외' },
        sink: { label: '멱등 Sink DB', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          '분산 시스템의 실질적 1회 처리는 멱등 재시도, 원자적 2PC 트랜잭션, 중복 제거 싱크의 3중 조합으로 완성됩니다.',
        codeLines: [
          '# Kafka 멱등 + 트랜잭션 Produce-Transform-Consume 루프',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # 출력과 오프셋 원자 커밋!',
          '# 컨슈머는 isolation.level = "read_committed" 설정',
        ],
        challenge: {
          prompt:
            'ACK 유실 후 프로듀서 재시도 시 enable.idempotence=True가 브로커 중복 저장을 막는 원리는?',
          choices: {
            seq: '브로커가 파티션별 (PID, SequenceNumber)를 추적해 이미 커밋된 순번의 재시도를 O(1)에 폐기하기 때문',
            hash: 'Kafka가 7일 로그 전체를 SHA-256 비교 스캔하기 때문',
            tcp: 'TCP가 브로커 재시작 시 패킷 재전송을 막기 때문',
          },
          successFeedback: '정확합니다! 파티션당 몇 바이트의 (PID, Seq#) 상태만으로 O(1) 멱등성을 달성합니다.',
          hintFeedback: '리트라이 폭풍 중 프로듀서 PID+Seq를 켜서 Duplicates가 14→0이 되는지 보세요.',
        },
      },
      intermediate: {
        summary:
          '2PC 트랜잭션은 생성된 출력과 소비 오프셋을 하나의 원자 커밋으로 묶어 장애 복구 시 중복 방출을 차단합니다.',
        codeLines: [
          '# 원자적 스트림 앱을 위해 멱등성과 transactional.id 동시 활성',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            '리트라이 중복 제거: 14개 중복이 브로커에 들어왔습니다! PID+Seq와 2PC를 켜서 End-to-End = EXACT (중복 0, 오염 0) 달성하세요.',
          successFeedback: '폭풍 속에서도 중복 0! PID+Seq + 2PC가 스트리밍 백본을 단단히 잠갔습니다.',
          hintFeedback: '활성 리트라이 폭풍을 유지하고 프로듀서 PID+Seq와 2PC 트랜잭션을 켜세요.',
        },
      },
      advanced: {
        summary:
          'Kafka EOS는 Kafka 경계에서 끝납니다! read_committed 누락은 오염 읽기를 부르고, 외부 DB 단순 INSERT는 여전히 이중 청구됩니다.',
        codeLines: [
          '# Kafka -> 외부 DB 싱크까지 완결하는 E2E-EOS',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# 외부 Sink SQL (Postgres / Iceberg / Snowflake MERGE):',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- 멱등 Sink 가드!',
        ],
        challenge: {
          prompt:
            '스태프 E2E 감사: Dirty Read 6건과 외부 이중 청구 9건이 남아 있습니다! Guarantee = E2E-EOS (중복 0, 오염 0, EXACT)를 달성하세요.',
          successFeedback: '완전 E2E-EOS 검증 완료! read_committed + 멱등 UPSERT가 두 경계를 모두 봉인했습니다.',
          hintFeedback: '활성 리트라이 폭풍 상태에서 read_committed와 멱등 UPSERT 키를 활성화하세요.',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: 'Change Data Capture & Outbox',
    summary:
      '3D OLTP + 트랜잭션 Outbox + WAL 테이프(Debezium)를 탐색하고, Dual-Write 분할 장애를 해소하며 3% DB 부하로 물리 DELETE까지 동기화합니다.',
    params: {
      cdcPattern: {
        label: '캡처 아키텍처',
        options: {
          0: '앱 Dual-Write (위험!)',
          1: 'updated_at 폴링 CDC',
          2: 'Outbox + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: '앱 크래시 창 %' },
      deleteOpsPct: { label: '물리 DELETE %' },
      txPerSec: { label: 'OLTP 쓰기 tx/s' },
    },
    architecture: {
      title: '트랜잭션 Outbox & WAL 로그 기반 CDC (Debezium)',
      nodes: {
        'oltp-db': { label: '주 OLTP + Outbox', role: '단일 ACID 커밋 (orders + outbox)' },
        'wal-cdc': { label: 'WAL / Debezium 리더', role: '테이블 스캔 없는 순차 로그 추적' },
        'kafka-bus': { label: 'Kafka 이벤트 버스', role: '순서 보장 도메인 이벤트 + 툼스톤' },
        'mat-views': { label: '하위 구체화 뷰', role: '레이크하우스·검색·피처스토어 동기화' },
      },
    },
    tiers: {
      basic: {
        summary:
          '앱 코드에서 Postgres 쓰기 후 kafka.send()를 호출하는 Dual-Write는 중간 크래시 시 DB와 이벤트 버스가 영구 불일치하는 버그입니다.',
        codeLines: [
          '-- 트랜잭션 Outbox: 주문과 이벤트를 단 하나의 ACID 트랜잭션에 커밋!',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- Debezium이 Postgres WAL -> Kafka로 원자 전송!',
        ],
        challenge: {
          prompt:
            '트랜잭션 Outbox가 느린 분산 XA 2PC 없이도 Dual-Write 문제를 해결하는 원리는?',
          choices: {
            atomic: '비즈니스 행과 Outbox 이벤트가 단일 Postgres 로컬 ACID 안에서 함께 커밋되고 WAL CDC가 확정 행을 안정적으로 Kafka에 흘리기 때문',
            retry: 'Kafka가 커밋된 Postgres 트랜잭션을 자동 롤백하기 때문',
            poll: 'Outbox가 Postgres ACID 내구성을 끄기 때문',
          },
          successFeedback: '정확합니다! 로컬 단일 DB ACID + 비동기 WAL 테일링이 이벤트 발행의 표준 해법입니다.',
          hintFeedback: '앱 Dual-Write와 Outbox + WAL CDC의 Lost/Ghost 지표를 비교하세요.',
        },
      },
      intermediate: {
        summary:
          'Dual-Write는 크래시 시 이벤트를 잃고, 폴링은 물리 DELETE를 놓치며 OLTP를 과부하시킵니다. WAL CDC는 3% 부하로 둘 다 해결합니다.',
        codeLines: [
          '-- Debezium WAL CDC용 Postgres 논리 복제 슬롯 활성화',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- Debezium은 순차 WAL 읽기 (~3% 부하, <100ms 지연)',
          '-- 물리 DELETE는 Kafka 툼스톤(key, value=NULL)으로 전달',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            '스플릿 브레인 해결: 2,500 tx/s & 9% 크래시 창에서 초당 22건 유실! Sync = ATOMIC (유실 0, 삭제 누락 0, DB Load <= 5%) 달성하세요.',
          successFeedback: '스플릿 브레인 해결! Outbox + WAL CDC로 유실 0건, DB 부하 3%를 달성했습니다.',
          hintFeedback: '크래시 >= 9%, tx/s >= 2500 유지 후 Outbox + WAL CDC (Debezium)로 전환하세요.',
        },
      },
      advanced: {
        summary:
          '4,500+ tx/s & 20% 물리 DELETE에서 폴링은 DB 부하를 65% 이상 올리고 삭제를 누락합니다. WAL CDC는 100 ms 미만으로 c/u/d를 완전 동기화합니다.',
        codeLines: [
          '-- WAL CDC 연산 코드(c/u/d)를 반영하는 레이크하우스 MERGE',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- 물리 삭제 정확 동기화!',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- 3% OLTP 오버헤드로 서브초 신선도 유지',
        ],
        challenge: {
          prompt:
            '스태프 CDC 마이그레이션: 4,500 tx/s & 20% DELETE 폴링이 68% 부하와 90건 삭제 누락을 유발! ATOMIC, Load <= 5%, 지연 < 150 ms로 전환하세요.',
          successFeedback: '제로 드리프트 WAL CDC 가동! DB 부하 68%→3%, 지연 15s→85 ms로 혁신했습니다.',
          hintFeedback: 'tx/s >= 4500 & DELETE >= 20% 유지 후 Outbox + WAL CDC (Debezium)로 전환하세요.',
        },
      },
    },
  },
};
