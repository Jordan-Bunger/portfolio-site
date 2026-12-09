export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'DAG 스케줄링 및 동적 태스크',
    summary:
      '3D로 위상적 팬아웃/팬인을 시각화하고 Deferrable 비동기 센서로 워커 슬롯 교착을 해소하며 지수 백오프로 429 폭풍을 제어합니다.',
    params: {
      sensorMode: {
        label: '센서 아키텍처',
        options: { 0: 'Blocking Poke (슬롯 점유!)', 1: 'Deferrable 비동기 트리거러' },
      },
      retryBackoff: {
        label: '재시도 전략',
        options: { 0: '즉시 재시도 (폭풍)', 1: '지수 백오프 + 지터' },
      },
      dynamicTasks: { label: '동적 태스크 수' },
      workerSlots: { label: '워커 풀 슬롯' },
      transientFail: {
        label: 'API 장애 테스트',
        options: { 0: '정상 업스트림', 1: '429 레이트 리밋 시뮬레이션' },
      },
    },
    architecture: {
      title: '오케스트레이터 DAG 스케줄러·Deferrable 트리거러·동적 팬아웃',
      nodes: {
        sensor: { label: 'Deferrable 센서', role: '워커 슬롯 0 점유 비동기 트리거 대기' },
        mapper: { label: '동적 태스크 매퍼', role: '발견된 파일 기준 런타임 expand()' },
        workers: { label: '워커 슬롯 풀', role: '동시성 제한 병렬 웨이브 실행' },
        retries: { label: '백오프 제어기', role: '429 발생 시 지수 재시도 및 지터 적용' },
        fanin: { label: '팬인 집계기', role: '모든 동적 태스크 완료 후 위상 조인' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DAG는 태스크의 위상 순서를 보장합니다. Dynamic Task Mapping은 런타임에 파티션을 감지해 하드코딩 없이 N개 병렬 태스크로 확장합니다.',
        codeLines: [
          '# Airflow 2+ 동적 태스크 매핑과 Deferrable 센서',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # 런타임 동적 팬아웃!',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            '워커 슬롯이 16개인 클러스터에서 16개의 DAG 실행이 동시에 Blocking Poke 센서를 시작하면 어떤 일이 발생하나요?',
          choices: {
            deadlock: '16개 워커 슬롯이 모두 대기 중인 센서에 점유되어 클러스터가 교착 상태에 빠지고 실제 태스크가 진행되지 않는다',
            autoscale: 'Poke 센서는 확인 간격 사이에 자동으로 워커 슬롯을 반환하여 다른 태스크에 양보한다',
            skip: '스케줄러가 대기 센서를 자동으로 건너뛰고 하위 태스크를 즉시 실행한다',
          },
          successFeedback: '정답입니다! 대기 센서에는 항상 deferrable=True 또는 mode="reschedule"을 사용해 슬롯 고갈을 방지합니다.',
          hintFeedback: '센서 아키텍처를 Blocking Poke로 전환해 Blocked Slots와 Deadlock 지표를 확인해 보세요.',
        },
      },
      intermediate: {
        summary:
          'Deferrable 센서는 대기를 경량 비동기 트리거러 루프로 오프로드하여 100% 워커 슬롯을 병렬 계산 웨이브에 해방합니다.',
        codeLines: [
          '# 블로킹 Poke 센서를 경량 Deferrable 트리거로 교체',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # 대기 중 워커 슬롯 즉시 해제!',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            '교착 해제: Blocking Poke가 4슬롯 중 3개를 잡아 8태스크가 64초나 걸립니다! Deadlock = NONE, Blocked = 0/4, Makespan <= 20s를 달성하세요.',
          successFeedback: '교착 상태를 해소했습니다! Deferrable 비동기가 모든 4슬롯을 열어 완료 시간을 19초로 단축했습니다.',
          hintFeedback: '동적 태스크 8개 이상을 유지한 채 센서 아키텍처를 Deferrable 비동기 트리거러로 변경하세요.',
        },
      },
      advanced: {
        summary:
          '동적 태스크 10개가 동시에 429 레이트 리밋에 부딪히면 즉시 재시도가 썬더링 허드를 유발합니다. Deferrable과 지수 백오프+지터를 결합하세요.',
        codeLines: [
          '# 복원력 있는 팬아웃: Deferrable 센서 + 지수 백오프',
          '@task(retries=4, retry_delay=timedelta(seconds=5),',
          '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
          'def fetch_partner_shard(shard_id: int):',
          '    return call_rate_limited_api(shard_id)',
          'fetch_partner_shard.expand(shard_id=range(10))',
        ],
        challenge: {
          prompt:
            '스태프 장애 대응: 429 발생, >= 10 태스크, 6슬롯 조건에서 DAG Health = HEALTHY(0 Blocked, NONE Deadlock, <= 24s)를 달성하세요!',
          successFeedback: '복원력 DAG 가동! Deferrable 비동기 + 지수 백오프로 429 폭풍을 23초 만에 돌파했습니다.',
          hintFeedback: '429 장애와 >= 10 태스크를 유지하고 Deferrable 비동기와 지수 백오프 + 지터를 모두 활성화하세요.',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: '멱등성 및 원자적 파티션 스왑 (WAP)',
    summary:
      '3D에서 맹목 APPEND 중복, TRUNCATE 공백 시간, 그리고 무중단 Write-Audit-Publish (WAP) 원자적 파티션 스왑을 비교합니다.',
    params: {
      writePattern: {
        label: '퍼블리시 패턴',
        options: {
          0: '맹목 APPEND (중복 발생!)',
          1: 'TRUNCATE + INSERT (공백 발생!)',
          2: 'Write-Audit-Publish (원자적)',
        },
      },
      auditGate: {
        label: '사전 감사 게이트',
        options: { 0: '감사 건너뛰기 (위험)', 1: '품질 게이트 강제 적용' },
      },
      rerunCount: { label: '파이프라인 재실행 횟수' },
      badBatch: {
        label: '불량 배치 주입',
        options: { 0: '정상 데이터 배치', 1: '손상된 Null 배치 주입' },
      },
    },
    architecture: {
      title: 'Write-Audit-Publish (WAP) 격리 브랜치 및 원자적 스왑',
      nodes: {
        stage: { label: '격리 WAP 브랜치', role: '비공개 스테이징 브랜치에 파티션 선기록' },
        audit: { label: '사전 감사 게이트', role: 'Null 비율·기본키 유일성·행 수 엄격 검증' },
        swap: { label: '원자적 카탈로그 스왑', role: '즉각 메타데이터 fast-forward 전환 (0s)' },
        prod: { label: '프로덕션 테이블', role: '1.0배 멱등·무공백 안정 조회 제공' },
      },
    },
    tiers: {
      basic: {
        summary:
          '멱등 파이프라인은 f(f(x)) = f(x)를 만족합니다. 같은 날짜를 3번 재실행해도 매출이 3배로 부풀지 않고 정확히 1.0배 행을 유지합니다.',
        codeLines: [
          '-- 원자적 파티션 덮어쓰기 (DuckDB / BigQuery / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- 3회 재실행해도 정확히 1.0x 행 보장!',
        ],
        challenge: {
          prompt:
            '실시간 BI 대시보드에 원자적 파티션 스왑 대신 TRUNCATE TABLE + INSERT를 쓰는 것이 위험한 이유는 무엇인가요?',
          choices: {
            empty: 'TRUNCATE와 INSERT 완료 사이의 공백에 실행된 쿼리가 0행을 읽어 매출을 $0로 잘못 보고한다',
            dupes: 'TRUNCATE는 테이블 안의 모든 기존 행을 자동으로 2배 중복 생성한다',
            slow: '표준 SQL에서는 TRUNCATE 직후 INSERT 문 실행이 문법적으로 금지되어 있다',
          },
          successFeedback: '정답입니다! 항상 스테이징 브랜치에 쓴 뒤 원자적 메타데이터 포인터 스왑으로 전환해야 합니다.',
          hintFeedback: '퍼블리시 패턴을 TRUNCATE + INSERT로 바꾸어 Empty Win이 45초로 뛰는 것을 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '맹목 APPEND는 온콜 재시도마다 핵심 지표를 2배·3배로 부풀립니다. WAP 원자적 스왑은 모든 재실행을 안전하게 만듭니다.',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) 격리 브랜치 전환',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- 품질 감사 통과 후 main으로 원자적 전환:',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            '중복 차단: 맹목 APPEND로 3회 재실행해 행이 3배가 되었습니다! >= 3회 재실행에서 Row Mult = 1x, Empty Win = 0s, WAP SAFE를 달성하세요.',
          successFeedback: '완벽한 멱등성 달성! WAP는 항상 정확히 1.0배 행과 0초 공백을 보장합니다.',
          hintFeedback: '재실행 횟수 >= 3을 유지한 채 Write-Audit-Publish (원자적)을 선택하세요.',
        },
      },
      advanced: {
        summary:
          'WAP는 멱등성과 품질 방화벽을 결합합니다. 손상된 Null 배치는 비공개 브랜치에서 감사 게이트에 차단되어 운영 오염을 원천 봉쇄합니다.',
        codeLines: [
          '-- WAP 감사 게이트: 스왑 전 Null과 0건 강제 검사',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- PASS일 때만 fast_forward(\'main\') 실행!',
          '-- 손상 배치는 격리 브랜치에 멈추며 운영 테이블은 100% 청정 유지',
        ],
        challenge: {
          prompt:
            '스태프 WAP 방어: 4회 재실행 중 손상된 Null 배치가 유입되었습니다! 0s 공백, 1x 행, Prod Clean = CLEAN (WAP SAFE)를 달성하세요.',
          successFeedback: '운영 테이블 완벽 방어! WAP + 품질 게이트가 무중단으로 손상 배치를 차단했습니다.',
          hintFeedback: '손상된 Null 배치 주입과 4회 재실행을 유지하고 WAP 원자적 + 품질 게이트 강제를 켜세요.',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: '백필 및 파티션 재계산',
    summary:
      '3D 파티션 캘린더 그리드를 제어하고 결정적 {{ ds }} 논리 날짜 바인딩과 격리 백필 풀로 운영 자원 고갈을 방지합니다.',
    params: {
      logicalDateSafe: {
        label: '날짜 바인딩',
        options: { 0: 'CURRENT_DATE() (이력 오염!)', 1: '논리 날짜 {{ ds }} 파라미터' },
      },
      poolIsolation: {
        label: '컴퓨트 자원 격리',
        options: { 0: '공유 운영 풀 (위험)', 1: '전용 백필 풀' },
      },
      backfillDays: { label: '백필 일수' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: '웨어하우스 슬롯' },
    },
    architecture: {
      title: '결정적 파티션 백필 및 격리 컴퓨트 풀',
      nodes: {
        calendar: { label: '파티션 캘린더', role: '누락·재계산 대상 과거 날짜 목록 관리' },
        'date-bind': { label: '논리 날짜 {{ ds }}', role: '불변 실행 날짜 파라미터 주입' },
        pools: { label: '전용 백필 풀', role: '동시성 제한으로 실시간 운영 BI 보호' },
        warehouse: { label: '파티션 레이크하우스', role: '일별 멱등 덮어쓰기로 이력 재구축' },
      },
    },
    tiers: {
      basic: {
        summary:
          '백필은 과거 파티션을 다시 계산합니다. 모든 파이프라인은 반드시 {{ ds }} 논리 날짜로 파라미터화해야 하며 CURRENT_DATE()는 금물입니다.',
        codeLines: [
          '# 모범 사례: 결정적 {{ ds }} 파티션 파라미터 바인딩',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # 백필 SQL에 CURRENT_DATE() 또는 NOW() 절대 금지!',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            '4월 1일에 1월 30일치 백필을 실행했는데 SQL이 {{ ds }} 대신 CURRENT_DATE()를 실수로 사용하면 어떻게 되나요?',
          choices: {
            corrupt: '1월의 30개 파티션 모두가 4월 1일 데이터로 조용히 덮어씌워져 한 달 치 이력이 손상된다',
            override: 'Airflow가 SQL 문자열 안의 CURRENT_DATE()를 대상 날짜로 자동 치환해 준다',
            noop: '데이터 웨어하우스가 과거 파티션에 대한 덮어쓰기를 자동으로 건너뛴다',
          },
          successFeedback: '정답입니다! 명시적 {{ ds }} 파라미터화가 안전한 백필의 제1원칙입니다.',
          hintFeedback: '날짜 바인딩을 CURRENT_DATE()로 바꾸고 History 지표를 확인해 보세요.',
        },
      },
      intermediate: {
        summary:
          '공유 운영 풀에서 무제한 16병렬 백필을 실행하면 모든 슬롯을 잠식해 운영 대시보드가 굶주립니다. 반드시 전용 백필 풀로 격리하세요.',
        codeLines: [
          '# 동시성 제한 전용 Airflow 풀로 백필 격리',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # 실시간 운영 BI SLA 완벽 보호!',
        ],
        challenge: {
          prompt:
            '할당량 폭풍 해결: CURRENT_DATE() + 공유 16병렬이 이력을 오염시키고 운영을 굶겼습니다! EXACT, PROTECTED, Duration <= 2.0h를 달성하세요.',
          successFeedback: '안전한 백필 완료! {{ ds }} + 전용 풀로 운영을 보호하며 30일 백필을 약 1.1시간에 마칩니다.',
          hintFeedback: '논리 날짜 {{ ds }}와 전용 백필 풀을 활성화하고 max_active_runs >= 4를 유지하세요.',
        },
      },
      advanced: {
        summary:
          '60~90일 대규모 백필에서는 클러스터 슬롯의 50%를 전용 풀에 할당해 운영 SLA 영향 없이 한 근무 교대 안에 완료합니다.',
        codeLines: [
          '# 격리 풀 기반 60일 CLI 스로틀 백필',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60일 / 6 격리 슬롯 = 10 웨이브 (~1.3시간, 운영 영향 0)")',
          '# 멱등 {{ ds }} + 격리 풀 = 스트레스 없는 대규모 재계산',
        ],
        challenge: {
          prompt:
            '스태프 60일 캐치업: >= 60일 및 <= 12슬롯에서 Status = SAFE & FAST(EXACT, PROTECTED, Duration <= 1.5h)를 달성하세요!',
          successFeedback: '스트레스 없는 60일 캐치업! 6개 격리 슬롯으로 운영 영향 0, 1.3시간 완료를 달성했습니다.',
          hintFeedback: '>= 60일과 12슬롯을 유지하고 {{ ds }}, 전용 백필 풀, max_active_runs >= 6을 설정하세요.',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: '데이터 컨트랙트 및 스키마 진화',
    summary:
      '3D 호환성 그리드와 CI 게이트로 스키마 변경을 검증하고 BACKWARD/FULL_TRANSITIVE 규칙이 호환성 파괴를 병합 전 차단하는 과정을 봅니다.',
    params: {
      changeType: {
        label: '스키마 변경 유형',
        options: {
          0: '기본값 포함 선택 열 추가 (안전)',
          1: '필수 열 삭제 / 이름 변경',
          2: '타입 변경 INT → STRING',
        },
      },
      compatMode: {
        label: '레지스트리 호환 모드',
        options: { 0: 'NONE (미검사)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'CI 컨트랙트 게이트',
        options: { 0: '꺼짐 (맹목 배포)', 1: '켜짐 (PR 빌드 차단)' },
      },
      numConsumers: { label: '다운스트림 작업 수' },
    },
    architecture: {
      title: '시프트 레프트 데이터 컨트랙트 레지스트리 및 CI 호환성 게이트',
      nodes: {
        producer: { label: '업스트림 서비스 PR', role: '버전 관리된 Avro/Protobuf 계약 제출' },
        registry: { label: '스키마 레지스트리', role: 'BACKWARD / FULL_TRANSITIVE 규칙 강제' },
        'ci-gate': { label: 'CI 파괴 변경 게이트', role: '비호환 PR을 병합 전에 자동 거부' },
        consumers: { label: '다운스트림 소비자', role: 'BI 마트·스트림·ML 피처 안전 보호' },
      },
    },
    tiers: {
      basic: {
        summary:
          '데이터 컨트랙트는 프로듀서 단계에서 스키마와 SLA를 강제합니다. 기본값 있는 선택 필드는 안전하지만 열 삭제나 타입 변경은 소비자를 깨뜨립니다.',
        codeLines: [
          '# FULL_TRANSITIVE 하의 안전한 Avro/Protobuf 추가 진화',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            'FULL_TRANSITIVE 모드에서 프로듀서와 컨슈머를 동시에 배포하지 않고도 안전하게 적용할 수 있는 스키마 변경은 무엇인가요?',
          choices: {
            optional: '명시적 기본값을 가진 새로운 선택적 필드를 추가하는 변경',
            retype: '기존 amount_cents 필드의 타입을 INT에서 STRING으로 즉시 변경',
            drop: '기존 customer_id 필드를 cust_id로 즉시 이름 변경',
          },
          successFeedback: '정답입니다! 기본값이 있는 선택 필드는 전방·후방 호환성을 모두 유지합니다.',
          hintFeedback: 'FULL_TRANSITIVE 모드에서 세 가지 변경을 테스트하며 CI Gate와 Outcome을 비교하세요.',
        },
      },
      intermediate: {
        summary:
          '스키마 레지스트리와 연동된 CI 게이트가 없으면 업스트림의 사소한 열 이름 변경이 심야에 5개의 웨어하우스·ML 작업을 무너뜨립니다.',
        codeLines: [
          '# GitHub Actions에서 Schema Registry 호환성 검사 실행',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            '심야 장애 예방: 열 삭제로 5개 작업이 깨졌습니다! 레지스트리 + CI 게이트로 BLOCKED IN CI와 0 Broken Jobs를 달성하세요.',
          successFeedback: '시프트 레프트 성공! CI 게이트가 병합 전에 파괴적 PR을 깔끔하게 차단했습니다.',
          hintFeedback: '필수 열 삭제와 5+ 작업을 유지하고 BACKWARD 또는 FULL_TRANSITIVE와 CI 게이트를 켜세요.',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVE는 모든 과거 버전과의 호환성을 보장해 수개월 치 리플레이와 무중단 롤링 업그레이드를 가능하게 합니다.',
        codeLines: [
          '# 모든 이력 버전에 FULL_TRANSITIVE 및 CI 차단 강제',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# INT -> STRING 안전 전환에는 Expand-Contract 패턴 사용:',
          '# 1) 선택 열 amount_str 추가  2) 리더 전환',
          '# 3) 기존 INT 열 리더 0 확인 후 제거',
        ],
        challenge: {
          prompt:
            '스태프 거버넌스: INT → STRING 변경이 6개 작업을 위협합니다! FULL_TRANSITIVE + CI 게이트로 BLOCKED IN CI, 0 Broken Jobs를 달성하세요.',
          successFeedback: '엔터프라이즈 거버넌스 완료! FULL_TRANSITIVE + CI 게이트가 무사고로 타입 파괴를 차단했습니다.',
          hintFeedback: 'INT → STRING 및 6개 작업을 유지하고 FULL_TRANSITIVE와 CI 컨트랙트 게이트를 켜세요.',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: '컬럼 리니지 및 영향 반경 분석',
    summary:
      '4개 3D 레이어에 걸쳐 SQL-AST 컬럼 계보를 추적하고 테이블 단위 오탐을 제거하며 Expand-Contract로 무중단 마이그레이션을 수행합니다.',
    params: {
      targetColIdx: {
        label: '변경 대상 컬럼',
        options: {
          0: 'orders.amount_usd (핵심 KPI)',
          1: 'orders.internal_note (미사용)',
          2: 'customers.tier (ML 피처)',
        },
      },
      astColumnLineage: {
        label: '리니지 정밀도',
        options: { 0: '테이블 수준만 (노이즈)', 1: '컬럼 수준 SQL-AST' },
      },
      expandContract: {
        label: '마이그레이션 전략',
        options: { 0: '직접 이름 변경 (파괴!)', 1: 'Expand-Contract 별칭' },
      },
      hopDepth: { label: '그래프 홉 깊이' },
    },
    architecture: {
      title: 'SQL-AST 컬럼 계보 그래프 및 폭발 반경 엔진',
      nodes: {
        'ast-parser': { label: 'SQL-AST 파서', role: 'SQLGlot / OpenLineage 기반 열 참조 추출' },
        'lineage-graph': { label: '컬럼 DAG 스토어', role: '세밀한 열 → 열 의존성 간선 관리' },
        'blast-calc': { label: '영향 반경 엔진', role: '실제 영향 BI 및 ML 목록 정확 산출' },
        migrate: { label: 'Expand-Contract 뷰', role: '이중 별칭 병행으로 무중단 전환' },
      },
    },
    tiers: {
      basic: {
        summary:
          '테이블 리니지는 거친 의존성만 보여주지만, 컬럼 SQL-AST 리니지는 SQL 식을 파싱해 영향을 받는 정확한 BI 대시보드와 ML 피처를 지목합니다.',
        codeLines: [
          '-- SQL-AST가 CTE와 뷰를 넘어 정확한 컬럼 파생 계보를 추적',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- 계보: raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- internal_note는 미참조!',
        ],
        challenge: {
          prompt:
            '하위 7개 테이블 중 1개만 읽는 orders.internal_note를 삭제할 때 컬럼 AST 리니지가 테이블 리니지보다 압도적으로 유리한 이유는?',
          choices: {
            precision: '실제 영향 받는 1개 뷰만 정확히 찾아내어 매출 대시보드와 ML 팀에 6건의 오탐 알림을 보내지 않기 때문',
            faster_sql: '컬럼 리니지가 웨어하우스의 ORDER BY 쿼리 속도를 자동으로 높여주기 때문',
            auto_fix: '컬럼 리니지가 운영 테이블의 미사용 컬럼을 자동으로 삭제해 주기 때문',
          },
          successFeedback: '정답입니다! 정밀한 폭발 반경 분석이 알림 피로를 없애고 안전한 정리를 가능케 합니다.',
          hintFeedback: 'orders.internal_note를 선택하고 테이블 수준과 컬럼 수준 SQL-AST의 False Alarms를 비교하세요.',
        },
      },
      intermediate: {
        summary:
          '오탐이 넘치는 테이블 단위 봇은 알림 피로를 유발합니다. SQLGlot/OpenLineage AST 파싱으로 100% 정밀도와 0 오탐을 달성하세요.',
        codeLines: [
          '-- 재귀 컬럼 계보 조회 (OpenLineage / dbt)',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            '알림 피로 종식: orders.internal_note 변경이 6건의 오탐(정밀도 14%)을 냈습니다! 100% Precision(0 False Alarms, SAFE)을 달성하세요.',
          successFeedback: '100% 외과적 정밀도 달성! 컬럼 AST가 유일한 영향 모델을 오탐 없이 격리했습니다.',
          hintFeedback: 'orders.internal_note를 유지하고 리니지 정밀도를 컬럼 수준 SQL-AST로 전환하세요.',
        },
      },
      advanced: {
        summary:
          'orders.amount_usd 같은 핵심 컬럼을 변경할 때는 SQL-AST 컬럼 리니지와 Expand-Contract 별칭을 결합해 하위 장애 0건을 달성합니다.',
        codeLines: [
          '-- Expand-Contract: 전환 기간 동안 신·구 컬럼명을 함께 제공!',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- 리더가 0이 될 때까지 호환 별칭 유지!',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            '스태프 무중단 리팩터: orders.amount_usd(4홉) 이름 변경이 5개 모델을 깨뜨립니다! 100% Precision, 0 Broken Jobs, SAFE를 달성하세요.',
          successFeedback: '무중단 리팩터링 성공! SQL-AST + Expand-Contract로 정밀도 100%·장애 0건을 이뤘습니다.',
          hintFeedback: 'orders.amount_usd와 4홉을 유지하고 컬럼 수준 SQL-AST + Expand-Contract 별칭을 선택하세요.',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: '신선도 SLA 및 서킷 브레이커',
    summary:
      '3D 텔레메트리 게이지가 고전압 서킷 브레이커를 차단하고 ML 서빙을 Last-Known-Good 스냅샷으로 안전 우회시키는 과정을 시각화합니다.',
    params: {
      circuitBreakerOn: {
        label: '서킷 브레이커',
        options: { 0: '꺼짐 (알림만)', 1: '켜짐 (불량 게시 차단)' },
      },
      fallbackSnapshotOn: {
        label: 'LKG 스냅샷 폴백',
        options: { 0: '없음 (전면 장애)', 1: '최근 정상본(LKG) 고정' },
      },
      nullRatePct: { label: 'Null 비율 % (최대 5%)' },
      rowDropPct: { label: '행 급감 % (최대 20%)' },
      delayMins: { label: '신선도 지연 (분)' },
    },
    architecture: {
      title: '데이터 가시성·신선도 SLA 및 ML 서킷 브레이커',
      nodes: {
        observer: { label: '배치 텔레메트리', role: 'Null 비율·볼륨 급감·신선도 지연 측정' },
        rules: { label: '이상 임계치 규칙', role: 'Null <= 5% · 급감 <= 20% · SLA <= 45분' },
        breaker: { label: '서킷 브레이커 스위치', role: 'ML 오염 전 이상 배치 승격 차단' },
        fallback: { label: 'LKG 스냅샷 우회', role: '99.9% 가동률의 청정 서빙 유지' },
        serving: { label: 'BI & ML 서빙', role: '보호된 실시간 추론 및 핵심 KPI' },
      },
    },
    tiers: {
      basic: {
        summary:
          '게시 후 알림은 이미 늦습니다. 데이터 서킷 브레이커는 게시 전 임계치를 검증해 불량 배치의 승격을 자동 차단합니다.',
        codeLines: [
          '# ML 피처 승격 전 데이터 서킷 브레이커 검사',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # 운영 피처를 절대 덮어쓰지 않음!',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            '단순히 파이프라인만 중단하는 하드 스톱보다 서킷 브레이커 + 최근 정상 스냅샷(LKG) 폴백이 더 뛰어난 이유는?',
          choices: {
            both: '오염된 ML 예측을 막는 동시에 직전 검증 스냅샷으로 99.9% 온라인 가동률을 유지하기 때문',
            fix: 'LKG 폴백이 업스트림 서비스의 스키마 버그를 자동으로 수정해 주기 때문',
            faster: 'LKG 폴백을 쓰면 신선도 SLA 모니터링 자체가 더 이상 필요 없어지기 때문',
          },
          successFeedback: '정답입니다! 약간 오래된 검증 피처가 NaN 예측 오염이나 500 전면 장애보다 훨씬 안전합니다.',
          hintFeedback: '브레이커를 켠 상태에서 LKG 스냅샷 폴백 OFF와 ON의 Serving 상태를 비교해 보세요.',
        },
      },
      intermediate: {
        summary:
          '알림만 켜두면 Null 15%·행 40% 급감 배치가 ML 모델을 오염시킵니다. 능동 서킷 브레이커로 운영 반영을 막아야 합니다.',
        codeLines: [
          '# 능동 품질 게이트 (Great Expectations / Soda / dbt tests)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# 실패 시 서빙 별칭을 이전 정상 Iceberg 스냅샷에 고정',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            'ML 오염 차단: Null 15%·40% 급감이 모델을 오염 중입니다! 브레이커를 작동시켜 PROTECTED와 SAFE FALLBACK을 달성하세요.',
          successFeedback: 'ML 모델 보호 완료! 서킷 브레이커가 불량 배치를 차단하고 LKG로 안전 전환했습니다.',
          hintFeedback: 'Null >= 15% 및 행 급감 >= 40%를 유지하고 서킷 브레이커를 켜세요.',
        },
      },
      advanced: {
        summary:
          '삼중 장애(Null 20% + 행 50% 급감 + 60분 지연)에서는 서킷 브레이커와 LKG 스냅샷 폴백이 함께 99.9% 청정 가동률을 지켜냅니다.',
        codeLines: [
          '# 엔드투엔드 장애 가드레일 (브레이커 + LKG 별칭 고정)',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            '스태프 삼중 장애: Null 20%, 행 50% 급감, 60분 지연 상황에서 ML 오염과 전면 장애를 모두 막으세요(SAFE FALLBACK, Uptime >= 99%)!',
          successFeedback: '우아한 성능 저하 달성! 브레이커 + LKG 스냅샷이 삼중 장애 속에서도 99.9% 가동률을 지켰습니다.',
          hintFeedback: 'Null 20%·급감 50%·지연 60분을 유지하고 서킷 브레이커 ON과 LKG 스냅샷 고정을 모두 켜세요.',
        },
      },
    },
  },
};
