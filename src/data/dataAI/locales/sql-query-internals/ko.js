export default {
  'joins-execution-plans': {
    title: 'SQL 조인 및 실행 계획',
    summary:
      'Nested-Loop, Hash, Sort-Merge 조인을 3D로 단계별 실행하고 낮은 work_mem에서의 디스크 스필과 물리 실행 계획을 분석합니다.',
    params: {
      joinAlgo: {
        label: '조인 연산자',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: '좌측 행 수 (orders)' },
      rightRows: { label: '우측 행 수 (customers)' },
      selectivity: { label: '키 선택도' },
      workMemMb: { label: 'work_mem (MB)' },
    },
    architecture: {
      title: '물리 쿼리 실행 파이프라인',
      nodes: {
        parser: { label: 'SQL 파서 & 바인더', role: 'AST 생성 및 스키마 해석' },
        planner: { label: '비용 기반 옵티마이저', role: '히스토그램 및 조인 순서 DP' },
        operator: { label: '물리 조인 연산자', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: '술어 필터 & 프로젝션', role: '잔여 조건 필터 및 컬럼 프루닝' },
        output: { label: '튜플 구체화기', role: '벡터화 결과 스트림 출력' },
      },
    },
    tiers: {
      basic: {
        summary:
          '관계형 조인은 공통 키로 행을 결합합니다. Nested-Loop은 O(N·M) 전체 비교를 수행하지만, Hash Join은 작은 테이블을 해시 버킷에 담아 O(N+M)으로 탐색합니다.',
        codeLines: [
          '-- orders와 customers의 기본 INNER JOIN',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Build 측 (작은 테이블)',
          'INNER JOIN customers AS c     -- Probe 측',
          '  ON o.customer_id = c.id     -- 동등 조인 키',
          'WHERE o.status = \'settled\';   -- 매칭 튜플 스트리밍',
        ],
        challenge: {
          prompt:
            'RAM이 충분하고 인덱스가 없는 동등 키로 20×20 행을 조인할 때 비교 횟수가 가장 적은 연산자는?',
          choices: {
            nested: 'Nested Loop — O(N·M) 쌍별 스캔',
            hash: 'Hash Join — O(N+M) 버킷 빌드 및 프로브',
            cross: '카티션 Cross Join 후 필터링',
          },
          successFeedback:
            '정답입니다! Hash Join은 Build 측 O(1) 버킷 조회로 제곱 시간 비교를 피합니다.',
          hintFeedback:
            '파라미터에서 Nested Loop와 Hash Join을 번갈아 선택하며 Comparisons 지표를 비교해 보세요.',
        },
      },
      intermediate: {
        summary:
          '옵티마이저는 Hash Join(인메모리 고속), Sort-Merge Join(정렬 스트림에 유리), Nested Loop(작은 외부 테이블+인덱스) 중 최적 비용을 선택합니다.',
        codeLines: [
          '-- 물리 연산자와 실제 행 수 검사',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            '파이프라인 수정: 좌측 20행·work_mem 12MB에서 DISK SPILL이 발생했습니다. 스필을 제거하면서 Est. Cost를 32 미만으로 유지하세요!',
          successFeedback:
            '수정 완료! work_mem을 조정해 디스크 스필을 제거하고 낮은 실행 비용을 유지했습니다.',
          hintFeedback:
            'work_mem을 해시 빌드 크기(좌측 행 × ~1.15MB) 이상으로 올리고 Est. Cost < 32를 만족하세요.',
        },
      },
      advanced: {
        summary:
          '해시 테이블이 work_mem을 초과하면 PostgreSQL/Spark/BigQuery는 Grace Hash Join으로 전환해 임시 파티션을 디스크로 스필하며 I/O 비용이 급증합니다.',
        codeLines: [
          '-- Grace Hash Join 스필 방지를 위한 work_mem 튜닝',
          'SET LOCAL work_mem = \'32MB\';',
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
          'WITH filtered_orders AS MATERIALIZED (',
          '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
          ') SELECT f.customer_id, c.segment, f.amount',
          'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
        ],
        challenge: {
          prompt:
            '시니어 튜닝 챌린지: Left Rows >= 20, Right Rows >= 20 조건에서 디스크 스필 0회와 Comparisons < 80을 달성하세요.',
          successFeedback:
            '최적의 물리 실행 계획입니다! 충분한 work_mem의 Hash Join으로 20×20 조인을 80회 미만 비교로 처리했습니다.',
          hintFeedback:
            'Left/Right 행을 20 이상, Hash Join 선택, work_mem >= 24MB로 설정해 보세요.',
        },
      },
    },
  },
  'window-functions-frames': {
    title: '윈도우 함수와 슬라이딩 프레임',
    summary: '파티션별 3D 레인에서 ROWS 대 RANGE 프레임, 동점 피어 확장, 행을 축소하지 않는 누적 집계를 시각화합니다.',
    params: {
      frameMode: { label: '프레임 단위', options: { 0: 'ROWS (물리 오프셋)', 1: 'RANGE (논리 피어 값)' } },
      aggFn: { label: '윈도우 함수', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'PRECEDING 범위' },
      following: { label: 'FOLLOWING 범위' },
      numPartitions: { label: '파티션 수' },
    },
    architecture: {
      title: '윈도우 연산자 실행 파이프라인',
      nodes: {
        scan: { label: '테이블 스캔', role: 'GROUP BY 없이 전체 행 스트리밍' },
        partition: { label: '해시 파티셔너', role: 'PARTITION BY 레인 분리' },
        sort: { label: '정렬 버퍼', role: '레인별 정렬 및 동점 피어 감지' },
        frame: { label: '슬라이딩 프레임 엔진', role: '증분 ROWS / RANGE 경계 평가' },
        output: { label: '확장 결과 스트림', role: '1:1 카디널리티 + 윈도우 컬럼' },
      },
    },
    tiers: {
      basic: {
        summary: '윈도우 함수는 입력 행을 하나로 축소하지 않고 1:1로 유지한 채 연관 행 범위를 집계합니다.',
        codeLines: [
          '-- 행을 축소하지 않고 지역별 누적 합계 계산',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: '두 행이 동일한 ORDER BY 타임스탬프(ts = 2)를 가질 때 RANGE와 ROWS의 차이는?',
          choices: {
            peers: 'RANGE는 ts = 2의 동점 피어를 모두 함께 포함하고, ROWS는 현재 물리 행에서 정확히 멈춘다',
            drops: 'RANGE는 중복 타임스탬프 행을 삭제한다',
            identical: 'ROWS와 RANGE는 항상 같은 합계를 반환한다',
          },
          successFeedback: '정답입니다! 물리 행 개수 기준의 결정적 윈도우가 필요하면 항상 ROWS를 명시하세요.',
          hintFeedback: 'PRECEDING=0에서 ROWS와 RANGE를 전환하며 Peer Ties와 E3 SUM을 비교해 보세요.',
        },
      },
      intermediate: {
        summary: 'PARTITION BY, ORDER BY, 명시적 프레임 절을 결합해 롤링 지표와 그룹별 Top-N을 한 번의 정렬로 처리합니다.',
        codeLines: [
          '-- 논리 RANGE 피어 확장 vs 물리 ROWS 프레임 비교',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: '파이프라인 수정: RANGE 모드에서 동점 피어 확장이 발생했습니다! 물리 ROWS로 전환해 Max Frame = 2, Peer Ties = 0을 만드세요.',
          successFeedback: '결정적 윈도우 완성! ROWS(1 PRECEDING .. CURRENT ROW)로 프레임 크기를 2행으로 고정했습니다.',
          hintFeedback: 'ROWS 선택 후 PRECEDING = 1, FOLLOWING = 0으로 설정하세요.',
        },
      },
      advanced: {
        summary: 'SQL 엔진은 호환되는 윈도우 간 정렬 버퍼를 공유하고 가역 집계를 O(1)로 슬라이딩 갱신합니다.',
        codeLines: [
          '-- 전체 3개 파티션의 중심 3행 이동 평균',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: '시니어 챌린지: 3개 파티션(Out Rows = 12)에서 중심 3행 물리 ROWS AVG()를 구성해 Max Frame = 3, Peer Ties = 0을 달성하세요.',
          successFeedback: '전체 3개 파티션에서 피어 왜곡 없는 정확한 3행 중심 이동 평균을 구현했습니다!',
          hintFeedback: 'ROWS, AVG(), PRECEDING = 1, FOLLOWING = 1, 파티션 수 = 3으로 설정하세요.',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: '재귀 CTE 및 서브쿼리 비상관화',
    summary: '앵커에서 작업 테이블로 이어지는 3D BFS 확장을 추적하고 UNION ALL 순환 무한 루프 방어 및 세미 조인 최적화를 비교합니다.',
    params: {
      maxDepth: { label: '최대 깊이' },
      unionMode: { label: '집합 연산자', options: { 0: 'UNION ALL (중복 유지)', 1: 'UNION (중복 제거)' } },
      hasCycle: { label: '순환 간선 주입 (N6→N1)', options: { 0: '비순환 DAG', 1: '순환 그래프' } },
      unnestSubquery: { label: '서브쿼리 비상관화', options: { 0: '상관 O(N·M)', 1: '비상관 세미 조인' } },
    },
    architecture: {
      title: '재귀 고정점 및 비상관화 엔진',
      nodes: {
        anchor: { label: '앵커 시드', role: '기본 관계 W₀ 평가' },
        working: { label: '작업 테이블 루프', role: 'W_k와 간선 조인 → W_{k+1}' },
        dedup: { label: 'UNION / 순환 가드', role: '방문 집합 및 깊이 상한' },
        unnest: { label: '서브쿼리 비상관화기', role: 'EXISTS → Hash Semi-Join 변환' },
        output: { label: '고정점 출력', role: '전체 리니지 폐포 방출' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE는 앵커 SELECT로 작업 테이블을 초기화한 뒤 새 행이 나오지 않을 때까지 반복 조인합니다.',
        codeLines: [
          '-- 루트 노드 N0에서 의존성 그래프 탐색',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- 앵커 멤버',
          '  UNION                              -- 다이아몬드 경로 중복 제거',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: '다이아몬드 DAG나 순환 그래프에서 UNION ALL을 쓰면 행 수가 폭발하는 이유는?',
          choices: {
            revisit: 'UNION ALL은 이미 방문한 노드를 중복 제거하지 않아 다른 경로나 순환마다 같은 서브트리를 반복 방출하기 때문',
            sort: 'UNION ALL이 매 홉마다 전체 테이블을 정렬하기 때문',
            null: 'UNION ALL이 깊이 1 이후 앵커 행을 삭제하기 때문',
          },
          successFeedback: '정답입니다! UNION이나 명시적 CYCLE/경로 검사가 경로 폭발과 무한 루프를 막아줍니다.',
          hintFeedback: '순환 그래프를 켜고 UNION과 UNION ALL을 번갈아 선택하며 Total Rows를 비교하세요.',
        },
      },
      intermediate: {
        summary: '프로덕션 SQL 그래프 쿼리는 UNION 중복 제거 또는 경로 배열과 깊이 제한으로 순환 데이터에 대비해야 합니다.',
        codeLines: [
          '-- 방문 집합 중복 제거 기반 순환 안전 탐색',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: '파이프라인 수정: 순환 N6→N1 + UNION ALL에서 LOOP RISK 발생! 순환 ON·깊이 >= 5를 유지하며 LOOP RISK를 제거하고 8개 노드에 도달하세요.',
          successFeedback: '순환이 안전하게 차단되었습니다! UNION으로 8개 고유 노드에 모두 도달했습니다.',
          hintFeedback: '순환 그래프 ON·최대 깊이 >= 5 유지 후 집합 연산자를 UNION으로 변경하세요.',
        },
      },
      advanced: {
        summary: '최신 옵티마이저는 상관 EXISTS를 Hash Semi-Join으로 비상관화해 O(N·M)을 O(N+M)으로 단축합니다.',
        codeLines: [
          '-- 상관 EXISTS를 O(N+M) Hash Semi-Join으로 변환',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- 비상관화!',
        ],
        challenge: {
          prompt: '시니어 챌린지: 순환 ON·최대 깊이 = 6 상태에서 LOOP RISK를 없애고 Subquery Ops <= 35를 달성하세요!',
          successFeedback: '두 가지 병목을 모두 해결했습니다! UNION과 비상관 세미 조인으로 216 ops를 30 ops로 줄였습니다.',
          hintFeedback: 'UNION과 비상관 세미 조인을 선택하세요.',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'B-Tree, LSM 및 컬럼 인덱스',
    summary: 'B+Tree 피라미드, 블룸 필터가 있는 LSM 컴팩션 캐스케이드, Parquet 컬럼 스트라이드를 3D로 전환해 읽기/쓰기/분석 증폭을 비교합니다.',
    params: {
      engineType: { label: '스토리지 엔진', options: { 0: 'B+Tree (OLTP 행)', 1: 'LSM-Tree (RocksDB)', 2: '컬럼형 (Parquet)' } },
      workload: { label: '워크로드 패턴', options: { 0: '포인트 조회', 1: '대량 쓰기', 2: '분석 스캔' } },
      colsProjected: { label: '프로젝션 컬럼 수 (16개 중)' },
      bloomEnabled: { label: 'LSM 블룸 필터', options: { 1: '활성화', 0: '비활성화' } },
    },
    architecture: {
      title: '스토리지 엔진 및 인덱스 접근 경로',
      nodes: {
        router: { label: '접근 플래너', role: '포인트 탐색 대 컬럼 스캔 선택' },
        index: { label: 'B+Tree / Bloom / 푸터', role: 'O(log N) 탐색 또는 컬럼 맵' },
        storage: { label: '페이지 / SST / 행 그룹', role: '물리 디스크 블록 및 컴팩션' },
        decode: { label: '튜플 / RLE 디코더', role: '컬럼 프루닝 및 벡터 언팩' },
        output: { label: '실행 버퍼', role: '매칭 행 또는 벡터 전달' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Tree는 포인트 조회, LSM-Tree는 고속 순차 쓰기, 컬럼형 Parquet는 넓은 분석 스캔에서 압도적인 성능을 냅니다.',
        codeLines: [
          '-- OLTP 포인트 조회 vs 넓은 OLAP 컬럼 프로젝션 비교',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- 16개 컬럼 중 2개만 읽는 분석 스캔:',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- 컬럼형은 14개 컬럼을 건너뛰고 ~3.5x 압축!',
        ],
        challenge: {
          prompt: '16개 컬럼 테이블의 `SELECT region, SUM(revenue)`에서 Parquet/BigQuery가 B+Tree 행 저장소보다 훨씬 빠른 이유는?',
          choices: {
            prune: '컬럼형은 행마다 16개 전체가 아닌 참조된 2개 컬럼만 읽고 압축 해제하기 때문',
            memory: '컬럼형 테이블은 디스크에 데이터를 쓰지 않기 때문',
            hash: 'B+Tree는 숫자 컬럼을 저장할 수 없기 때문',
          },
          successFeedback: '정답입니다! 컬럼 프로젝션 프루닝과 RLE/사전 압축이 분석 I/O를 10~30배 줄여줍니다.',
          hintFeedback: '워크로드를 분석 스캔으로 바꾸고 B+Tree와 컬럼형의 MB Scanned를 비교해 보세요.',
        },
      },
      intermediate: {
        summary: 'LSM-Tree는 MemTable과 SSTable로 쓰기 처리량을 극대화하며, 포인트 조회 시 블룸 필터로 불필요한 SSTable을 건너뜁니다.',
        codeLines: [
          '-- MemTable + L0/L1/L2 SSTable 대상 LSM 포인트 조회',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% 오탐률',
          'GET key = "user:9821";              -- MemTable 우선 확인',
          '-- 블룸 필터가 키가 없는 SSTable을 즉시 제외',
          '-- 백그라운드 컴팩션으로 읽기 증폭 제어',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: '파이프라인 수정: 블룸 필터가 꺼져 LSM 포인트 조회가 14.8 ms 걸립니다! p95 Lat을 4 ms 미만으로 낮추세요.',
          successFeedback: '지연 시간이 14.8 ms에서 3.2 ms로 단축되었습니다! 블룸 필터가 불필요한 SSTable 읽기를 차단했습니다.',
          hintFeedback: 'LSM-Tree + 포인트 조회 상태에서 LSM 블룸 필터를 활성화하세요.',
        },
      },
      advanced: {
        summary: '접근 패턴에 맞는 스토리지를 선택해야 합니다. 컬럼형 레이크하우스에서 SELECT *는 컬럼 프루닝을 무력화합니다.',
        codeLines: [
          '-- 16컬럼 팩트 테이블(480 MB) 분석 스캔',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- 목표: <= 20 MB 스캔 & p95 <= 25 ms',
          '-- 안티패턴: SELECT *는 컬럼 프루닝을 무효화!',
        ],
        challenge: {
          prompt: '웨어하우스 튜닝 챌린지: 분석 스캔에서 엔진과 컬럼 수(<= 2)를 설정해 MB Scanned <= 20 MB, p95 Lat <= 25 ms를 달성하세요!',
          successFeedback: '최적의 레이크하우스 스캔! 컬럼형 + 2컬럼 이하 프로젝션으로 480 MB를 16.8 MB 이하로 줄였습니다.',
          hintFeedback: '스토리지 엔진을 컬럼형(Parquet)으로 바꾸고 컬럼 수를 1~2로 줄이세요.',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: '파티셔닝, 클러스터링 & 프루닝',
    summary: '24개 3D 마이크로 파티션이 카탈로그 프루닝과 Min/Max 존 맵으로 제거되는 과정과 Z-Order 다차원 클러스터링을 비교합니다.',
    params: {
      partitionPrune: { label: '파티션 프루닝', options: { 1: '활성화 (Sargable)', 0: '비활성화 (함수 래핑)' } },
      clusterMode: { label: '클러스터링 배치', options: { 0: '비정렬 힙', 1: '선형 클러스터', 2: 'Z-Order (다차원)' } },
      predicatePushdown: { label: '존 맵 푸시다운', options: { 1: '활성화', 0: '비활성화' } },
      rangeDays: { label: '조회 기간 (일)' },
    },
    architecture: {
      title: '레이크하우스 파티션 & 존 맵 프루닝 파이프라인',
      nodes: {
        predicates: { label: 'Sargable 필터 추출기', role: 'WHERE 범위를 메타데이터로 푸시' },
        catalog: { label: '파티션 메타데이터', role: '범위 밖 날짜 전체 제외' },
        zonemap: { label: 'Min/Max 존 맵 필터', role: '겹치지 않는 블록 스킵' },
        storage: { label: '오브젝트 스토리지 리더', role: '생존 Parquet 파일만 읽기' },
        output: { label: '필터링 결과 배치', role: '저비용 서브초 분석' },
      },
    },
    tiers: {
      basic: {
        summary: '파티셔닝은 날짜 등 큰 디렉터리 단위로 나누고, 클러스터링은 내부 블록을 정렬해 Min/Max 존 맵이 무관한 블록을 건너뛰게 합니다.',
        codeLines: [
          '-- BigQuery / Iceberg 파티션 + 클러스터 테이블 DDL',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- 날짜 단위 1차 프루닝',
          'CLUSTER BY tenant_id, scene_name;      -- 촘촘한 Min/Max 존 맵',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: '`WHERE DATE_TRUNC(\'day\', event_date) = ...`처럼 파티션 컬럼을 함수로 감싸면 전체 스캔이 발생하는 이유는?',
          choices: {
            sargable: '파티션 컬럼에 함수를 적용하면 비-Sargable 술어가 되어 메타데이터 프루닝이 비활성화되기 때문',
            syntax: 'SQL WHERE 절에서 함수 사용이 금지되어 있기 때문',
            cache: '함수 사용 시 쿼리 캐시만 꺼지기 때문',
          },
          successFeedback: '정답입니다! 파티션 컬럼은 가공하지 않고 비교 연산자 한쪽에 그대로 두어야 합니다.',
          hintFeedback: '파티션 프루닝을 켜고 끄며 GB Scanned 차이를 확인해 보세요.',
        },
      },
      intermediate: {
        summary: 'Min/Max 존 맵은 데이터가 필터 컬럼 기준으로 물리 클러스터링되어 있을 때만 효과적으로 동작합니다.',
        codeLines: [
          '-- 비정렬 vs 선형 vs Z-Order 프루닝 효과 비교',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- 3/4 파티션 제외',
          '  AND tenant_id = 42 AND region = \'US\' -- 존 맵 푸시다운',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: '파이프라인 수정: 현재 24개 블록 전체(60 GB)를 스캔 중입니다! 1일 조회에서 Pruned % >= 85%(<= 3블록)를 달성하세요.',
          successFeedback: '88~92% I/O 절감 성공! 파티션 프루닝과 클러스터링이 대부분의 블록을 건너뛰었습니다.',
          hintFeedback: '1일 기간에서 파티션 프루닝, 존 맵 푸시다운, 선형 또는 Z-Order 클러스터링을 켜세요.',
        },
      },
      advanced: {
        summary: '다차원 조건 필터에서는 Z-Order / 힐베르트 곡선이 여러 컬럼의 지역성을 동시에 유지합니다.',
        codeLines: [
          '-- 다차원 Z-Order 클러스터링 + 엄격한 스캔 한도',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- 목표: 2일간 <= 4블록 (10 GB)!',
        ],
        challenge: {
          prompt: '페타바이트 챌린지: 2일 조회 범위에서 Pruned % >= 80% 및 GB Scanned <= 10.0 GB를 동시에 달성하세요!',
          successFeedback: '최적의 Z-Order 배치! 2일 범위에서도 83% 블록을 제거해 10.0 GB 이하로 유지했습니다.',
          hintFeedback: '조회 기간 = 2일, 프루닝 & 푸시다운 활성화, Z-Order(다차원)를 선택하세요.',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: '비용 모델 및 카디널리티 추정',
    summary: '3D 히스토그램, HyperLogLog NDV, 조인 순서 DP 트리를 살피며 오래된 통계와 컬럼 상관이 유발하는 Q-Error 계획 퇴행을 진단합니다.',
    params: {
      statsFresh: { label: '카탈로그 통계', options: { 1: '최신 (ANALYZE 완료)', 0: '오래됨 (적재 전)' } },
      correlatedCols: { label: '상관 컬럼 조건', options: { 0: '독립 컬럼', 1: '상관됨 (city+state)' } },
      extStats: { label: '다중 컬럼 확장 통계', options: { 0: '비활성 (단일 컬럼)', 1: '활성 (MCV+종속성)' } },
      numTables: { label: 'Join DP 테이블 수' },
    },
    architecture: {
      title: '비용 기반 옵티마이저 (CBO) & Join-Order DP',
      nodes: {
        stats: { label: '히스토그램 & HLL 카탈로그', role: '구간 빈 + HyperLogLog NDV' },
        estimator: { label: '카디널리티 추정기', role: '선택도 결합 + MCV 통계' },
        dp: { label: '조인 순서 DP 탐색', role: 'O(n·2^n) 조인 트리 탐색' },
        selector: { label: '물리 비용 비교기', role: 'CPU·I/O·메모리 비용 평가' },
        output: { label: '컴파일된 물리 계획', role: '최적 연산자 DAG 실행' },
      },
    },
    tiers: {
      basic: {
        summary: 'CBO는 히스토그램과 HyperLogLog 스케치로 결과 행 수를 예측해 최저 비용의 물리 실행 계획을 선택합니다.',
        codeLines: [
          '-- 카탈로그 히스토그램 및 HyperLogLog 고유값 갱신',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- 예측 행 수 대 실제 행 수 비교 (Q-Error)',
        ],
        challenge: {
          prompt: '심각한 카디널리티 과소추정(실제 12,000행을 400행으로 예측)이 프로덕션에서 매우 위험한 이유는?',
          choices: {
            nl: '옵티마이저가 Nested-Loop 조인이나 과소한 메모리를 선택하게 만들어 심각한 지연 급등을 유발하기 때문',
            wrong: 'SQL이 수학적으로 틀린 행을 반환하기 때문',
            syntax: 'SQL 파서가 쿼리를 컴파일하지 못하기 때문',
          },
          successFeedback: '정답입니다! 20배 과소추정은 50 ms Hash Join을 1.5초 Nested Loop 함정으로 바꿉니다.',
          hintFeedback: '카탈로그 통계를 오래됨으로 바꾸고 NL TRAP을 확인해 보세요.',
        },
      },
      intermediate: {
        summary: '대량 적재 후 오래된 통계는 Q-Error를 급증시킵니다. ANALYZE로 히스토그램과 HLL을 즉시 복구할 수 있습니다.',
        codeLines: [
          '-- 오래된 통계로 인한 실행 계획 퇴행 진단',
          'ANALYZE VERBOSE customers; -- 히스토그램 및 HLL 재구축',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error 28.6x -> 1.05x 감소!',
        ],
        challenge: {
          prompt: '파이프라인 수정: 오래된 통계로 Q-Error 28.6× 및 NL TRAP 발생! Q-Error < 1.2×, Actual ms < 70 ms를 달성하세요.',
          successFeedback: '계획 퇴행 해소! 최신 히스토그램으로 옵티마이저가 Hash Join을 선택했습니다.',
          hintFeedback: '카탈로그 통계를 최신(ANALYZE 완료)으로 전환하세요.',
        },
      },
      advanced: {
        summary: '단일 컬럼 통계가 최신이어도 상관 컬럼(`city`, `state`)에서는 독립성 가정이 깨지므로 다중 컬럼 확장 통계가 필요합니다.',
        codeLines: [
          '-- 확장 다중 컬럼 통계로 독립성 가정 함정 해결',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17.6x -> 1.08x!',
        ],
        challenge: {
          prompt: '시니어 CBO 챌린지: 상관 컬럼 ON·테이블 >= 5 조건에서 NL TRAP을 제거하고 Q-Error <= 1.2×, Actual ms <= 75 ms를 달성하세요!',
          successFeedback: '마스터급 CBO 튜닝! 다중 컬럼 MCV 통계가 독립성 가정 오차를 완벽히 해결했습니다.',
          hintFeedback: '최신 통계와 테이블 >= 5 상태에서 다중 컬럼 확장 통계(MCV+종속성)를 활성화하세요.',
        },
      },
    },
  },
};
