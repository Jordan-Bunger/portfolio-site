export default {
  'mapreduce-combiner-mechanics': {
    title: 'MapReduce & Combiner 메커니즘',
    summary:
      '병렬 Map 분할, 로컬 Combiner 깔때기, 이분 셔플 네트워크를 3D로 추적하고 비결합 AVG Combiner 버그를 포착합니다.',
    params: {
      combinerOn: {
        label: '로컬 Combiner',
        options: { 0: '비활성 (원시 셔플)', 1: '활성 (Map 측 사전 집계)' },
      },
      aggOp: {
        label: '집계 대수',
        options: { 0: 'SUM / COUNT (안전 모노이드)', 1: '원시 AVG (위험!)' },
      },
      numMappers: { label: '병렬 Mapper 수' },
      numReducers: { label: '병렬 Reducer 수' },
      uniqueKeys: { label: '고유 키 수' },
    },
    architecture: {
      title: 'MapReduce 분할, Combiner & 셔플 아키텍처',
      nodes: {
        mappers: { label: 'Map 워커', role: '병렬 키-값 방출' },
        combiner: { label: 'Map 측 Combiner', role: '결합 법칙 로컬 사전 집계' },
        partitioner: { label: '해시 파티셔너', role: '결정적 hash(key) % R 라우팅' },
        shuffle: { label: '이분 셔플 메시', role: '노드 간 정렬 및 전송' },
        reducers: { label: 'Reduce 워커', role: '최종 병합 및 분산 출력' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MapReduce는 데이터를 병렬 Mapper로 나누고 hash(key) % R로 같은 키를 동일 Reducer로 보내며, 로컬 Combiner로 네트워크 트래픽을 크게 줄입니다.',
        codeLines: [
          '# Map + 결합적 Combiner (지역별 매출 합계)',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # Mapper 노드에서 로컬 실행',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            'Map 측 Combiner가 네트워크 셔플 바이트를 가장 크게 줄여 주는 경우는?',
          choices: {
            lowcard: '각 Mapper의 많은 레코드가 저카디널리티 키를 공유할 때 (예: 4,800행이 8개 지역에 집중)',
            unique: '모든 입력 행이 전역 고유 UUID 키를 가질 때',
            sort: 'Reducer 수가 1일 때만',
          },
          successFeedback: '정확합니다! 키 중복도가 높을수록 네트워크 전송 전 수천 행을 소수의 부분합으로 압축합니다.',
          hintFeedback: 'Combiner를 켜고 고유 키 8 vs 32의 Net Saved %를 비교하세요.',
        },
      },
      intermediate: {
        summary:
          'Combiner가 없으면 방출된 모든 쌍이 네트워크를 건넙니다. 로컬 사전 집계는 기가바이트 원시 데이터를 경량 부분합으로 압축합니다.',
        codeLines: [
          '# PySpark reduceByKey는 Map 측 Combiner를 자동 주입합니다!',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# 나쁨: rdd.groupByKey().mapValues(sum)   # 모든 원시 행 셔플',
          '# 좋음: rdd.reduceByKey(lambda a, b: a + b) # Map 사전 집계',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            '셔플 병목 해결: 5개 Mapper 원시 셔플이 375 KB를 전송합니다! EXACT 결과로 Net Saved >= 95%, Total ms < 130 ms를 달성하세요.',
          successFeedback: '병목 해결! Combiner가 셔플을 99% 줄이고 130 ms 미만으로 낮췄습니다.',
          hintFeedback: 'SUM / COUNT와 Mapper >= 5를 유지하고 로컬 Combiner를 켜세요.',
        },
      },
      advanced: {
        summary:
          'Combiner는 교환·결합 모노이드에만 유효합니다. 원시 AVG()는 가중 평균을 왜곡하므로 반드시 (sum, count) 튜플을 결합해야 합니다.',
        codeLines: [
          '# 안전한 분산 AVG: (sum, count) 모노이드 튜플 결합!',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# 99% 셔플 절감과 정확한 가중 평균을 동시 달성!',
        ],
        challenge: {
          prompt:
            '스태프 정확성 복구: 6 Mapper × 4 Reducer에서 원시 AVG가 결과를 오염 중입니다! 안전 모노이드로 EXACT 및 Net Saved >= 98%를 달성하세요.',
          successFeedback: '대수적 정확성 확보! (sum, count) 모노이드가 오차 0과 99% 절감을 모두 제공합니다.',
          hintFeedback: 'Combiner 활성, 6 Mapper, 4 Reducer 상태에서 집계 대수를 SUM / COUNT로 바꾸세요.',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'Spark 논리 → 물리 DAG',
    summary:
      'Catalyst 푸시다운, 3D Whole-Stage CodeGen 캡슐 융합, 스테이지 경계, 리니지 장애 복구를 시각화합니다.',
    params: {
      predicatePushdown: {
        label: 'Catalyst 푸시다운',
        options: { 0: '비활성 (늦은 필터)', 1: '활성 (푸시다운 + 열 가지치기)' },
      },
      wholeStageCodegen: {
        label: '실행 엔진',
        options: { 0: 'Volcano 이터레이터 (미융합)', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: 'Wide Exchange 수' },
      executorLoss: {
        label: '노드 장애 테스트',
        options: { 0: '정상 클러스터', 1: 'Executor 손실 시뮬레이션' },
      },
      inputGb: { label: '데이터 크기 (GB)' },
    },
    architecture: {
      title: 'Spark Catalyst 최적화기 & Tungsten DAG 실행 엔진',
      nodes: {
        'catalyst-parse': { label: '논리 분석기', role: '카탈로그에서 AST 컬럼·타입 해석' },
        'catalyst-opt': { label: 'Catalyst 최적화기', role: '조건 푸시다운 및 컬럼 가지치기' },
        'dag-sched': { label: 'DAGScheduler', role: 'Wide Exchange 경계에서 스테이지 분할' },
        codegen: { label: 'Whole-Stage CodeGen', role: '스테이지 연산자를 단일 루프로 융합' },
        executors: { label: 'TaskSet & 리니지', role: '태스크 실행 + 결정적 파티션 재계산' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark 변환은 지연 평가되어 Action이 호출될 때까지 논리 DAG만 쌓아 두고, 실행 시 Catalyst가 전체 계획을 최적화합니다.',
        codeLines: [
          '# 지연 변환으로 논리 계획 구성, Action에서 물리 실행',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # 논리 -> 물리 DAG 검사',
        ],
        challenge: {
          prompt:
            'Spark가 .filter()와 .select()를 즉시 실행하지 않고 지연 평가하는 이유는?',
          choices: {
            holistic: 'Catalyst가 전체 쿼리 트리를 보고 첫 바이트를 읽기 전에 Parquet 푸시다운·컬럼 제거·루프 융합을 수행하기 때문',
            memory: 'Python이 collect() 전까지 함수를 실행할 수 없기 때문',
            shuffle: '지연 평가가 모든 셔플을 없애 주기 때문',
          },
          successFeedback: '정확합니다! 전체 최적화로 100 GB 스캔을 22 GB 단일 JIT 루프로 줄입니다.',
          hintFeedback: '푸시다운과 CodeGen을 켜고 끄며 Scan GB와 Runtime을 비교하세요.',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGen은 수백만 번의 Volcano 가상 호출을 단일 생성 루프로 대체해 데이터를 CPU 레지스터에 유지합니다.',
        codeLines: [
          '# EXPLAIN에서 *(1) / *(2) Whole-Stage CodeGen 융합 표시 확인',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- 스테이지 경계',
          '#    +- *(1) HashAggregate(partial_sum)        # Stage 1 융합',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            '느린 플랜 복구: 100 GB에서 Volcano + 늦은 필터가 87초! 푸시다운 + CodeGen으로 Runtime < 22s를 달성하세요.',
          successFeedback: '고속 물리 플랜 완성! I/O를 22 GB로 줄이고 4개 연산자를 융합했습니다.',
          hintFeedback: 'Catalyst 푸시다운과 Whole-Stage CodeGen (JIT)을 켜세요.',
        },
      },
      advanced: {
        summary:
          '불변 리니지 덕분에 실행 중 Executor가 죽어도 전체 작업을 재시작하지 않고 누락된 파티션만 정밀하게 재계산합니다.',
        codeLines: [
          '# 최소 셔플 스테이지 기반 장애 내성 실행',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# 불필요한 Wide Exchange 제거로 스테이지 3 -> 2 축소',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            '스태프 내성 튜닝: 120 GB에서 Executor 손실을 시뮬레이션한 상태로 DAG 최적화(Exchange=1, 푸시다운, CodeGen)해 총 Runtime <= 20s를 달성하세요.',
          successFeedback: '신속하고 견고합니다! 노드 장애 복구 시간을 포함해도 20초 내에 끝납니다.',
          hintFeedback: 'Executor 손실 및 120 GB+ 유지 후 Wide Exchange=1, 푸시다운, CodeGen을 활성화하세요.',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: 'Narrow vs. Wide 셔플 스테이지',
    summary:
      '1:1 Narrow 파이프라인과 전체-대-전체 Wide 셔플 격자를 3D로 대조하고 coalesce() vs repartition() 및 128 MB 규칙을 실험합니다.',
    params: {
      opMode: {
        label: '변환 연산',
        options: { 0: 'Narrow (filter / coalesce)', 1: 'Wide (groupBy / join)', 2: 'Wide (전체 repartition)' },
      },
      inputPartitions: { label: '입력 파티션 수' },
      shufflePartitions: { label: '목표 파티션 수' },
      dataGb: { label: '데이터 볼륨 (GB)' },
    },
    architecture: {
      title: 'Narrow 파이프라인 vs. Wide 전체 셔플 토폴로지',
      nodes: {
        'input-parts': { label: '입력 파티션', role: '병렬 업스트림 분할' },
        'dep-graph': { label: '의존성 분류기', role: '1:1 Narrow vs M:N Wide 경계' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: '디스크 기록 및 노드 간 TCP 전송' },
        'output-parts': { label: '목표 파티션', role: '128–256 MB 균형 버킷' },
        sink: { label: '스테이지 싱크', role: '다음 스테이지 또는 Parquet 기록' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Narrow 변환(map, filter, coalesce)은 네트워크 없이 로컬에서 흐르고, Wide 변환(groupBy, join, repartition)은 전체 셔플을 유발합니다.',
        codeLines: [
          '# Narrow는 Stage 1 유지, groupBy가 Wide 셔플 유발!',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# 16 -> 8 셔플 없이 축소: coalesce(8) 사용!',
          'shrunk = narrow.coalesce(8)            # Narrow (0 GB 셔플)',
          'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            'Parquet 쓰기 전 16개 파티션을 8개로 줄일 때 coalesce(8)이 repartition(8)보다 훨씬 빠른 이유는?',
          choices: {
            noshuffle: 'coalesce()는 Narrow 의존으로 로컬 파티션을 합쳐 셔플이 0 GB인 반면 repartition()은 전체 Wide 셔플을 실행하기 때문',
            compress: 'coalesce()가 Parquet 압축을 끄기 때문',
            driver: 'repartition()이 모든 데이터를 Driver JVM으로 복사하기 때문',
          },
          successFeedback: '정답입니다! 축소에는 coalesce(), 확장이나 스큐 재분배에만 repartition()을 쓰세요.',
          hintFeedback: 'Narrow와 Wide (전체 repartition)의 Shuffle GB를 비교해 보세요.',
        },
      },
      intermediate: {
        summary:
          '불필요한 repartition()은 로컬 coalesce()로 끝낼 작업을 테라바이트 네트워크 전송으로 바꿔 클라우드 비용을 폭증시킵니다.',
        codeLines: [
          '# 파티션 축소 시 비싼 repartition() 교체',
          '# 이전: df.repartition(8).write.parquet(path)  # 8 GB 셔플!',
          '# 이후: df.coalesce(8).write.parquet(path)     # 0 GB 셔플!',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# 스테이지 2 -> 1 축소 및 네트워크 I/O 100% 절감',
        ],
        challenge: {
          prompt:
            '클라우드 비용 누수 차단: 8 GB repartition(8)이 128개 간선으로 8 GB를 셔플합니다! 8 GB+ 상태에서 Shuffle GB=0, Stages=1로 줄이세요.',
          successFeedback: '제로 셔플 달성! Narrow coalesce()로 8 GB 전송을 단일 스테이지로 해결했습니다.',
          hintFeedback: '데이터 볼륨 >= 8 GB를 유지하고 Narrow (filter / coalesce)로 전환하세요.',
        },
      },
      advanced: {
        summary:
          'Spark 기본값 200 셔플 파티션은 4 GB에는 너무 잘게 쪼개지고 1 TB에는 너무 큽니다. 파티션당 128–256 MB를 목표로 맞추세요.',
        codeLines: [
          '# 128–256 MB 스위트 스팟에 맞춰 셔플 파티션 조정',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# 64+ 미세 태스크나 1 GB+ 스필 파티션 방지',
        ],
        challenge: {
          prompt:
            '스태프 셔플 튜닝: 4 GB Wide groupBy의 64 파티션은 TOO TINY입니다! Sizing = OPTIMAL (128–256 MB) 및 Runtime < 6.0s로 맞추세요.',
          successFeedback: '스위트 스팟 적중! 16–32 파티션으로 128–256 MB 균형 태스크를 확보했습니다.',
          hintFeedback: 'Wide (groupBy / join) 및 4 GB 상태에서 목표 파티션을 16, 24 또는 32로 내리세요.',
        },
      },
    },
  },
  'data-skew-salting': {
    title: '데이터 스큐 및 솔팅 전략',
    summary:
      '8개 3D 실행기 레인에서 핫 키가 붉은 지연 스파이크를 만드는 모습을 보고 복합 솔팅이나 AQE Skew Split으로 꼬리 지연을 분쇄합니다.',
    params: {
      skewPct: { label: '핫 키 비중 %' },
      saltFactor: { label: 'Salt 버킷 수' },
      aqeSkewSplit: {
        label: 'AQE Skew Split',
        options: { 0: '비활성', 1: '활성 (자동 분할)' },
      },
      totalRowsM: { label: '전체 행 수 (M)' },
    },
    architecture: {
      title: '핫 키 프로파일링, 복합 솔팅 & AQE 분할 파이프라인',
      nodes: {
        sampler: { label: '스큐 프로파일러', role: 'Zipfian 초대형 / NULL 키 탐지' },
        salter: { label: 'Salt / AQE 분할기', role: 'rand(0..K-1) 부착 또는 서브태스크 분할' },
        executors: { label: '8-레인 실행기 풀', role: '균형 병렬 태스크 실행' },
        desalt: { label: '2단계 디솔터', role: '솔트 제거 후 부분합 통합' },
        output: { label: '균형 결과', role: '99% 진행 정지 해소' },
      },
    },
    tiers: {
      basic: {
        summary:
          '분산 스테이지는 가장 느린 단일 태스크에 묶입니다. 행의 75%가 한 핫 키에 몰리면 1개 노드가 막히고 나머지 7대는 99%에서 유휴 대기합니다.',
        codeLines: [
          '# NULL/초대형 핫 키로 인한 99% 멈춤 해결',
          'from pyspark.sql import functions as F',
          '# 1단계: 무작위 솔트 (0..7) 부여해 병렬 부분합 계산',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            '"199 / 200 태스크 완료"에서 멈춘 Spark 작업에 Executor를 추가해도 거의 빨라지지 않는 이유는?',
          choices: {
            single: '핫 키의 모든 행이 단일 파티션·단일 태스크로 몰려 솔팅이나 분할 없이는 추가 노드가 놀기만 하기 때문',
            driver: 'Executor 추가 시 Catalyst가 꺼지기 때문',
            network: 'Spark는 마지막 10%를 항상 1대만 쓰기 때문',
          },
          successFeedback: '정확합니다! 스큐에 하드웨어 증설은 유휴 CPU만 늘릴 뿐이며 솔팅 또는 AQE 분할이 해법입니다.',
          hintFeedback: '핫 키 75%, Salt = 1일 때 Cluster Idle %와 Task #0 높이를 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '복합 키 솔팅은 1단계에서 핫 키를 K개 버킷으로 고르게 분산시키고 가벼운 2단계에서 솔트를 벗겨 최종 합산합니다.',
        codeLines: [
          '# Salted Join: 팩트 솔팅(0..7) + 작은 차원 8배 확장',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# 핫 파티션 크기를 1/8로 줄여 OOM과 지연 제거!',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            '지연 태스크 격파: 80% 핫 키가 32x 스큐와 85% 유휴를 초래했습니다! AQE OFF 상태에서 Salt 버킷으로 BALANCED (Skew<=1.2x, <=12s) 달성하세요.',
          successFeedback: '지연 스파이크 분쇄! 8개 솔트 버킷으로 48초에서 ~9초로 단축했습니다.',
          hintFeedback: '핫 키 >= 80%, AQE OFF 상태에서 Salt 버킷 수를 8로 올리세요.',
        },
      },
      advanced: {
        summary:
          'Spark 3+ AQE는 런타임 셔플 통계를 보고 비대해진 스큐 파티션을 자동 분할하므로 수동 솔팅 코드 없이도 균형을 잡습니다.',
        codeLines: [
          '# Spark 3+ AQE 런타임 자동 스큐 조인 분할 활성화',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# SQL 수정 없이 런타임에 거대 파티션을 자동 분할',
        ],
        challenge: {
          prompt:
            '스태프 스큐 대응: 85% 핫 키와 60M 행에서 BALANCED (Skew<=1.2x, Idle<=5%) 및 Stage Sec <= 15s를 달성하세요.',
          successFeedback: '완벽한 8-레인 균형! 85% 극단 스큐에서도 유휴 0%, 12.7초를 달성했습니다.',
          hintFeedback: '핫 키 >= 85%, 행 >= 60M 상태에서 Salt = 8 (및/또는 AQE Skew Split)을 설정하세요.',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: 'Broadcast vs. Sort-Merge Join',
    summary:
      '3D Driver 비컨이 팩트 셔플 없이 해시 테이블을 전파하는 BHJ, Driver OOM 한계, 페타바이트급 Sort-Merge Join을 비교합니다.',
    params: {
      joinStrategy: {
        label: '조인 전략',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: '작은 테이블 (MB)' },
      largeTableGb: { label: '대형 팩트 (GB)' },
      numExecutors: { label: 'Executor 수' },
      driverMemMb: { label: 'Driver RAM (MB)' },
    },
    architecture: {
      title: '분산 Broadcast Hash vs. Sort-Merge Join 아키텍처',
      nodes: {
        planner: { label: '조인 플래너', role: '크기 대비 브로드캐스트 임계치 비교' },
        driver: { label: 'Driver 브로드캐스트', role: '읽기 전용 해시 맵 수집·배포' },
        shuffle: { label: '전체 셔플', role: '양쪽 테이블 해시 재분할 (SMJ)' },
        executors: { label: 'Executor 풀', role: '로컬 해시 프로브 또는 외부 정렬 병합' },
        output: { label: '조인 스트림', role: '무셔플 BHJ 또는 PB급 SMJ' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Join은 작은 차원(< 10–100 MB)을 모든 Executor에 복제해 대형 팩트 테이블의 네트워크 셔플을 완전히 없앱니다.',
        codeLines: [
          '# 명시적 broadcast 힌트로 120 GB 팩트 셔플 제거',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25 MB 차원을 전 노드에 배포',
          '    on="product_sk", how="inner"',
          ')  # 팩트 테이블 셔플 0 GB!',
        ],
        challenge: {
          prompt:
            '80 GB 팩트와 25 MB 차원을 조인할 때 Broadcast Hash Join이 Sort-Merge Join보다 약 4배 빠른 이유는?',
          choices: {
            noshuffle: 'BHJ는 80 GB 팩트의 네트워크 셔플과 정렬을 완전히 생략하고 각 Executor가 메모리 내 25 MB 복사본을 로컬 조회하기 때문',
            skip: 'BHJ가 80 GB 팩트 읽기를 건너뛰기 때문',
            gpu: 'BHJ가 GPU 코어에서만 실행되기 때문',
          },
          successFeedback: '정확합니다! 80 GB 셔플+정렬 제거는 분산 SQL에서 가장 효과가 큰 최적화입니다.',
          hintFeedback: '25 MB 조건에서 BHJ와 SMJ의 Net Transfer와 Runtime을 비교하세요.',
        },
      },
      intermediate: {
        summary:
          '통계가 누락되면 Spark는 30 MB 차원에도 Sort-Merge Join을 선택해 120 GB 팩트를 불필요하게 셔플합니다.',
        codeLines: [
          '# autoBroadcastJoinThreshold 상향 또는 F.broadcast() 적용',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# 네트워크 전송량이 120 GB -> 0.23 GB로 급감!',
          'result.show()',
        ],
        challenge: {
          prompt:
            '불필요한 셔플 제거: 30 MB 차원이 120 GB SMJ(~79s)를 유발했습니다! OOM 없이 Net Transfer < 1 GB, Runtime < 22s를 달성하세요.',
          successFeedback: '120 GB 셔플 제거 완료! BHJ가 단 0.23 GB 전송으로 ~19.8초 만에 끝냈습니다.',
          hintFeedback: '대형 팩트 >= 120 GB, 작은 테이블 30 MB를 유지하고 Broadcast Hash (BHJ)로 바꾸세요.',
        },
      },
      advanced: {
        summary:
          '260 MB 테이블(JVM HashMap ~650 MB)을 강제 broadcast하면 512 MB Driver가 OOM으로 죽습니다. SMJ로 전환하거나 Driver RAM을 증설하세요.',
        codeLines: [
          '# 큰 테이블 강제 broadcast 시 Driver OOM 방지',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB Driver RAM!',
          '# 안 A: 힌트 제거 -> 확장형 Sort-Merge Join (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# 안 B: Driver RAM >= 1024 MB 확보 후 브로드캐스트',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            '스태프 장애 복구: 260 MB 강제 BHJ가 512 MB Driver를 OOM 충돌시켰습니다! >= 260 MB 및 >= 100 GB에서 SAFE 및 Optimal = YES를 달성하세요.',
          successFeedback: '장애 해결! SMJ 전환 또는 1024 MB Driver 증설로 안전하고 최적인 실행을 복구했습니다.',
          hintFeedback: 'Sort-Merge Join (SMJ)로 바꾸거나 Driver RAM을 1024 MB로 올리세요.',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: '디스크 스필, 통합 메모리 & AQE',
    summary:
      'Spark 3D 통합 메모리 탱크를 투시하고 NVMe 스필 현상과 AQE 런타임 파티션 병합·동적 BHJ 전환을 체험합니다.',
    params: {
      executorHeapGb: { label: 'Executor 힙 (GB)' },
      storageCachePct: { label: '고정 캐시 %' },
      shuffleDataGb: { label: '셔플 크기 (GB)' },
      aqeCoalesce: {
        label: 'AQE Coalesce',
        options: { 0: '비활성 (200 고정)', 1: '활성 (런타임 조정)' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE Dynamic BHJ',
        options: { 0: '정적 SMJ 플랜', 1: '런타임 SMJ → BHJ' },
      },
    },
    architecture: {
      title: '통합 메모리 관리자, 외부 디스크 스필 & AQE 루프',
      nodes: {
        'unified-mem': { label: '통합 메모리 풀', role: 'Execution ↔ Storage 동적 경계' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Execution RAM 내 정렬 버퍼' },
        'spill-disk': { label: 'NVMe 스필 플래터', role: '초과 시 외부 정렬 병합 저장소' },
        'aqe-ctrl': { label: 'AQE 런타임 플래너', role: '파티션 병합 및 SMJ → BHJ 전환' },
        output: { label: '균형 스테이지 싱크', role: '무스필·저GC 완료' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark는 하나의 통합 메모리 풀을 Execution(셔플/정렬)과 Storage(.cache())가 공유하며, 넘치면 충돌 대신 디스크로 스필합니다.',
        codeLines: [
          '# 불필요한 캐시를 해제해 Execution에 충분한 RAM 확보!',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # Storage 메모리 점유',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # Execution으로 RAM 반환',
          '# 피할 수 있는 UnsafeExternalSorter 디스크 스필 방지',
        ],
        challenge: {
          prompt:
            '중간 DataFrame에 .cache()를 남발하면 오히려 Spark 조인이 더 느려지는 이유는?',
          choices: {
            starve: '고정 Storage 캐시가 통합 풀의 Execution 메모리를 잠식해 디스크 스필과 GC 일시 정지를 유발하기 때문',
            disk: '.cache()가 Parquet 컬럼형 읽기를 끄기 때문',
            single: '.cache()가 후속 스테이지를 단일 스레드로 제한하기 때문',
          },
          successFeedback: '정확합니다! 여러 번 재사용하는 DataFrame만 캐시하고 사용 후 즉시 .unpersist() 하세요.',
          hintFeedback: '고정 캐시 %를 10%에서 70%로 올리며 Disk Spill 급증을 확인하세요.',
        },
      },
      intermediate: {
        summary:
          'AQE는 스테이지 간 실제 셔플 바이트를 바탕으로 200개 소형 파티션을 합치고 과대추정된 SMJ를 BHJ로 동적 전환합니다.',
        codeLines: [
          '# Spark 3+ Adaptive Query Execution (AQE) 전체 활성화',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# 수동 파티션 추정과 런타임 스필 해소',
        ],
        challenge: {
          prompt:
            '스필 중단: 12 GB 힙의 60% 캐시 + 정적 SMJ가 8.9 GB를 스필합니다! Shuffle>=16 GB, Heap<=16 GB에서 Spill=0 GB, OPTIMAL을 달성하세요.',
          successFeedback: '제로 스필 OPTIMAL! 캐시 축소 + AQE로 8.9 GB NVMe 스필을 완전히 제거했습니다.',
          hintFeedback: '고정 캐시를 10–20%로 낮추고 AQE Coalesce 및 AQE Dynamic BHJ를 켜세요.',
        },
      },
      advanced: {
        summary:
          '24 GB+ 대형 셔플에서는 힙 크기, 캐시 해제, AQE 동적 브로드캐스트를 함께 조율해 적은 메모리로 무스필 고속 실행을 달성합니다.',
        codeLines: [
          '# 24 GB+ 중량 셔플용 프로덕션 메모리 + AQE 튜닝',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# 제로 스필 + 병합 파티션 + 10초 미만 실행',
        ],
        challenge: {
          prompt:
            '스태프 성능 튜닝: Shuffle >= 24 GB, Heap <= 20 GB에서 Disk Spill = 0 GB, OPTIMAL, Runtime <= 8.0s를 달성하세요!',
          successFeedback: '스태프급 Spark 튜닝! 20 GB 힙에서 0 GB 스필과 ~6.7초 실행을 달성했습니다.',
          hintFeedback: 'Heap = 20 GB, 캐시 = 10%로 설정하고 AQE Coalesce와 AQE Dynamic BHJ를 켜세요.',
        },
      },
    },
  },
};
