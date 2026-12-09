export default {
  'star-vs-snowflake-schemas': {
    title: '스타 vs. 스노우플레이크 스키마',
    summary:
      '1-홉 스타 스키마와 다단계 3NF 스노우플레이크 체인을 3D로 비교하고, 대리 키가 OLAP 지연 시간에 미치는 영향을 정량화합니다.',
    params: {
      schemaType: {
        label: '스키마 토폴로지',
        options: { 0: '스타 (비정규화 차원)', 1: '스노우플레이크 (3NF 체인)', 2: '하이브리드 아웃리거' },
      },
      snowflakeDepth: { label: '정규화 깊이' },
      useSurrogateKeys: {
        label: '키 전략',
        options: { 0: '자연 복합 키', 1: 'INT64 대리 키' },
      },
      factMillions: { label: '팩트 행 수 (M)' },
      dimScale: { label: '차원 카디널리티' },
    },
    architecture: {
      title: '스타 vs. 스노우플레이크 OLAP 쿼리 파이프라인',
      nodes: {
        'dim-filter': { label: '차원 필터', role: '속성에 BI 조건 적용' },
        'dim-chains': { label: '계층 순회', role: '추가 0홉(스타) vs N홉 3NF 조인' },
        'key-bridge': { label: '대리 키 해시', role: '경량 INT64 Bloom/Hash 프로브' },
        'fact-core': { label: '중앙 팩트 코어', role: 'fact_sales 컬럼형 스캔' },
        'bi-serve': { label: 'BI 시맨틱 롤업', role: '저지연 GROUP BY 서빙 계층' },
      },
    },
    tiers: {
      basic: {
        summary:
          '스타 스키마는 계층 속성을 넓은 차원 테이블에 비정규화하여 분석 쿼리가 중앙 팩트 테이블과 단일 홉으로 조인되도록 합니다.',
        codeLines: [
          '-- 스타 스키마: 중앙 fact_sales에서 단일 홉 조인',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            '현대 컬럼형 데이터 웨어하우스(BigQuery, Snowflake, DuckDB)가 BI 마트에서 깊은 3NF 스노우플레이크보다 스타 스키마를 선호하는 이유는?',
          choices: {
            joins: '비정규화 차원으로 다단계 조인 체인을 없애면서 딕셔너리 인코딩이 중복 문자열을 매우 저렴하게 압축하기 때문',
            nosql: '컬럼형 웨어하우스는 2개 초과의 JOIN을 실행할 수 없기 때문',
            smaller: '스타 스키마가 압축 전에 모든 중복 문자열을 제거하기 때문',
          },
          successFeedback: '정확합니다! 차원은 팩트에 비해 작고 RLE/딕셔너리 압축 덕분에 비정규화 비용이 거의 없습니다.',
          hintFeedback: '스타와 깊이 3 스노우플레이크의 Query ms 및 Join Hops를 비교해 보세요.',
        },
      },
      intermediate: {
        summary:
          '정수 대리 키는 웨어하우스 조인을 변경 가능한 소스 키로부터 분리하고, 팩트 크기를 줄이며 벡터화 해시 프로브를 가속합니다.',
        codeLines: [
          '-- 스노우플레이크는 추가 3NF 차원 조인을 요구',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            '마트 복구: 깊은 스노우플레이크 + 자연 키로 지연이 180 ms를 넘었습니다! 팩트 80M+ 상태에서 Join Hops = 4, Query ms < 75 ms로 줄이세요.',
          successFeedback: '마트 최적화 완료! 스타 구조 + INT64 대리 키가 연쇄 조인을 없애고 지연을 절반 이하로 낮췄습니다.',
          hintFeedback: '스타 (비정규화 차원)와 INT64 대리 키를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '1억 행 이상의 팩트에서는 외래 키 1바이트 증가가 저장소와 메모리 대역폭을 크게 늘립니다. 하이브리드 아웃리거는 초대형 공유 하위 차원에만 제한합니다.',
        codeLines: [
          '-- INT64 대리 키 기반 Star-Join Bloom 푸시다운',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- 정수 대리 키가 벡터화 조인 필터 푸시다운을 가속',
        ],
        challenge: {
          prompt:
            '스태프 모델링 과제: 팩트 120M+ 및 차원 카디널리티 >= 4에서 BI Score = 100, Join Hops = 4, Query ms <= 105 ms를 달성하세요.',
          successFeedback: '모범적인 Kimball 설계! 1.2억 행 이상에서도 BI Score 100/100과 105 ms 이하 스캔을 달성했습니다.',
          hintFeedback: '팩트 >= 120, 카디널리티 >= 4를 유지하고 스타 + INT64 대리 키를 적용하세요.',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: '서서히 변하는 차원 (SCD 1–6)',
    summary:
      'SCD 유형 1, 2, 3, 4, 6의 시간 버전 관리를 3D로 시각화하고, 미래 상태 누수를 포착하며 유형 4 미니 차원의 절감 효과를 검증합니다.',
    params: {
      scdType: {
        label: 'SCD 전략',
        options: {
          0: 'Type 1 (덮어쓰기)',
          1: 'Type 2 (유효기간 행)',
          2: 'Type 3 (이전 값 열)',
          3: 'Type 4 (미니 차원)',
          4: 'Type 6 (하이브리드 1+2+3)',
        },
      },
      pitJoinEnabled: {
        label: '팩트 조인 모드',
        options: { 0: '최신 행만 조인 (버그!)', 1: '시점 조인 BETWEEN' },
      },
      historyChanges: { label: '상태 변경 수' },
      rapidAttrChurn: { label: '고빈도 속성 변동' },
    },
    architecture: {
      title: 'SCD 시간 버전 관리 및 시점 조인 파이프라인',
      nodes: {
        'cdc-diff': { label: 'CDC 해시 비교', role: '추적 속성 변경 감지' },
        'scd-merge': { label: 'SCD 병합 엔진', role: '이전 구간 종료 + 새 SK 삽입' },
        'dim-table': { label: '버전 차원 테이블', role: '[valid_from, valid_to) + 미니 차원' },
        'pit-join': { label: 'As-Of 팩트 조인', role: 'order_ts를 유효 구간에 매칭' },
        'bi-view': { label: 'As-Was & As-Is 마트', role: '이력 감사 및 현재 집계 뷰' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Type 1은 이력을 덮어쓰지만, Type 2는 반열린 구간 [valid_from, valid_to)을 가진 새 행을 추가해 과거 주문 당시의 정확한 상태를 보존합니다.',
        codeLines: [
          '-- SCD Type 2 시점 조인 (반열린 구간)',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            'Basic 고객이 Enterprise로 업그레이드할 때 SCD Type 1을 쓰는 웨어하우스의 과거 등급별 매출 리포트에는 어떤 일이 생기나요?',
          choices: {
            rewrite: '과거의 모든 Basic 주문이 소급해 Enterprise로 바뀌어 코호트 분석이 왜곡된다',
            preserve: 'SQL 캐시가 과거 주문의 Basic 등급을 자동 유지한다',
            error: '이력 외래 키 잠금 때문에 UPDATE가 거부된다',
          },
          successFeedback: '정확합니다! Type 1은 이력을 지우므로 재무·감사·ML 피처에는 Type 2, 4, 6이 필수입니다.',
          hintFeedback: 'Type 1로 전환해 PIT Acc 하락과 Leaked Facts 증가를 확인하세요.',
        },
      },
      intermediate: {
        summary:
          'Type 2 테이블이 있어도 is_current = TRUE로만 조인하면 미래 상태가 누수됩니다. 항상 [valid_from, valid_to) 또는 팩트에 저장된 SK로 조인하세요.',
        codeLines: [
          '-- 기존 SCD2 행을 닫고 새 버전을 추가하는 원자적 MERGE',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- 이어서 새 [eff_ts, 9999-12-31) 버전 행 INSERT',
        ],
        challenge: {
          prompt:
            '누수 버그 수정: 3개 과거 팩트가 최신 Enterprise로 새고 있습니다! PIT Acc 100%, Leaked 0, 기본 As-Is 뷰 지원(Type 6)을 달성하세요.',
          successFeedback: '누수 제로 + As-Was/As-Is 동시 지원! Type 6는 Type 2 이력 행에 동기화된 Type 1 현재 열을 결합합니다.',
          hintFeedback: 'Type 6 (하이브리드 1+2+3)와 시점 조인 BETWEEN을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '5천만 고객 테이블에서 일부 속성이 매일 바뀌면 순수 Type 2는 행 폭발을 일으킵니다. SCD Type 4는 고빈도 속성을 미니 차원으로 분리합니다.',
        codeLines: [
          '-- SCD Type 4: 고빈도 변동 속성을 dim_customer_mini로 분리',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- 50M 기본 차원 테이블의 주간 행 폭발을 방지',
        ],
        challenge: {
          prompt:
            '스태프 아키텍처 과제: 상태 변경 = 4, 고빈도 변동 = 4에서 PIT Acc 100% (Leaked 0)와 저장소 <= 1.5x를 동시에 달성하세요!',
          successFeedback: '훌륭합니다! Type 4 미니 차원으로 100% 시점 정확도를 유지하며 저장소를 1.28x로 억제했습니다.',
          hintFeedback: 'Type 4 (미니 차원)와 시점 조인 BETWEEN을 활성화하세요.',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: '팩트 입도 및 일관 차원',
    summary:
      '트랜잭션·주기 스냅샷·누적 스냅샷 팩트를 3D로 분석하고, M:N 팬아웃 함정과 반가산 잔액 집계를 일관 차원으로 해결합니다.',
    params: {
      factType: {
        label: '팩트 유형',
        options: { 0: '트랜잭션 팩트', 1: '주기 스냅샷', 2: '누적 스냅샷' },
      },
      grainMatch: {
        label: '다중 팩트 전략',
        options: { 0: '직접 조인 (팬아웃!)', 1: '일관 차원 Drill-Across' },
      },
      semiAdditiveSafe: {
        label: '잔액 집계 방식',
        options: { 0: '시간축 단순 SUM()', 1: '기말 / 일평균 안전 집계' },
      },
      linesPerOrder: { label: '주문당 품목 수' },
      snapshotDays: { label: '스냅샷 일수' },
    },
    architecture: {
      title: 'Kimball 버스 매트릭스 및 다중 팩트 Drill-Across',
      nodes: {
        'grain-spec': { label: '입도 계약', role: '트랜잭션 / 주기 / 누적 스냅샷' },
        'conformed-dim': { label: '일관 차원', role: '공유 dim_date & dim_customer 키' },
        additivity: { label: '가산성 가드', role: '가산 SUM vs 반가산 LAST' },
        'bus-matrix': { label: 'Drill-Across CTE 조인', role: '결합 전 각 팩트 사전 집계' },
        'kpi-layer': { label: '시맨틱 KPI 계층', role: '팬아웃 없는 경영 지표' },
      },
    },
    tiers: {
      basic: {
        summary:
          '모든 팩트 테이블은 단일 원자 입도를 먼저 선언해야 합니다. 주문 헤더와 품목 팩트를 직접 조인하면 헤더 금액이 품목 수만큼 부풀려집니다.',
        codeLines: [
          '-- 안전한 Drill-Across: 각 팩트를 공통 dim_date로 사전 집계',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            '배송비 $20 주문에 품목이 5개 있을 때, 헤더와 품목 팩트를 직접 JOIN하고 SUM(shipping_usd)을 실행하면?',
          choices: {
            fanout: '1:N 입도 팬아웃 함정으로 배송비가 5배($100)로 중복 집계된다',
            dedup: 'SQL이 기본 키로 헤더 측정값을 자동 중복 제거한다',
            null: '입도가 달라 SUM(shipping_usd)이 NULL을 반환한다',
          },
          successFeedback: '정답입니다! 다중 팩트는 반드시 공유 일관 차원으로 각각 사전 집계한 뒤 결합해야 합니다.',
          hintFeedback: '직접 조인 (팬아웃!)과 주문당 품목 5를 설정하고 Rev Error를 보세요.',
        },
      },
      intermediate: {
        summary:
          '일관 차원은 전사 버스 매트릭스의 토대입니다. 영업·재고·청구가 동일한 키와 정의를 공유하면 안전하게 프로세스를 횡단 분석할 수 있습니다.',
        codeLines: [
          '-- 누적 스냅샷으로 주문 수명주기 단계별 소요 시간 추적',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            '캐즘 함정 복구: 직접 조인이 매출을 +400% 부풀렸습니다! 품목 수 >= 5를 유지하며 Drill-Across = SAFE, Rev Error = 0%로 복구하세요.',
          successFeedback: '팬아웃 제거 완료! 일관 차원 사전 집계로 매출 오차를 0%로 되돌렸습니다.',
          hintFeedback: '품목 수 >= 5를 유지하고 일관 차원 Drill-Across로 전환하세요.',
        },
      },
      advanced: {
        summary:
          '주기 스냅샷(일별 계좌 잔액, 재고)은 반가산입니다. 하루 내 계좌 간 합산은 가능하지만 여러 날짜에 걸친 SUM은 금지됩니다.',
        codeLines: [
          '-- 반가산 주기 스냅샷: 계좌 간 SUM, 시간축은 AVG/LAST',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            '스태프 시맨틱 과제: 7일 이상 주기 스냅샷에서 입도 팬아웃과 반가산 잔액 팽창을 모두 0%(SAFE)로 만드세요.',
          successFeedback: '인증된 시맨틱 계층 완성! 팬아웃과 반가산 시간 집계를 모두 방어했습니다.',
          hintFeedback: '주기 스냅샷과 7일 이상을 유지하고 일관 차원 Drill-Across와 기말/일평균 안전 집계를 켜세요.',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: '메달리온 레이크하우스 아키텍처',
    summary:
      '3D Bronze·Silver·Gold 레이크하우스 흐름을 추적하고, 불량 레코드를 데드레터 격리함으로 우회하며 소형 파일 폭풍을 압축으로 해결합니다.',
    params: {
      incrementalMode: {
        label: '처리 모드',
        options: { 0: '전체 테이블 재계산', 1: '증분 MERGE' },
      },
      quarantineGate: {
        label: '품질 게이트',
        options: { 0: '불량 통과 (위험)', 1: '데드레터 격리함' },
      },
      compactionOn: {
        label: '파일 압축',
        options: { 0: '미압축 소형 파일', 1: 'OPTIMIZE 빈패킹' },
      },
      badRecordPct: { label: '손상 입력 비율 %' },
      numSources: { label: '업스트림 소스 수' },
    },
    architecture: {
      title: 'Bronze → Silver → Gold 메달리온 파이프라인',
      nodes: {
        bronze: { label: 'Bronze 원시 영역', role: '재처리 가능한 불변 추가 전용 로그' },
        quarantine: { label: '데드레터 격리함', role: '스키마 오류·NULL 페이로드 격리' },
        silver: { label: 'Silver 정제 영역', role: '중복 제거·타입 정합·압축 Parquet' },
        gold: { label: 'Gold 서빙 마트', role: '스타 마트 및 ML 피처 테이블' },
      },
    },
    tiers: {
      basic: {
        summary:
          '메달리온 아키텍처는 객체 스토리지를 3단계 신뢰 계층으로 나눕니다: Bronze 불변 원시 보관, Silver 정제·중복 제거, Gold BI/AI 서빙.',
        codeLines: [
          '-- Silver 계층: Bronze에서 중복 제거 및 NULL 키 필터링',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            '수집 시점에 불량 행을 즉시 삭제하지 않고 Bronze 계층을 불변 추가 전용으로 유지하는 이유는?',
          choices: {
            replay: '원시 페이로드를 보존하면 파서 버그 수정 후 데이터 손실 없이 Silver/Gold를 결정론적으로 재처리할 수 있기 때문',
            faster: '객체 스토리지는 Silver에서 파일을 삭제할 수 없기 때문',
            bi: 'BI 대시보드가 Bronze 원시 JSON을 직접 쿼리해야 하기 때문',
          },
          successFeedback: '정확합니다! 불변 Bronze는 변환 버그 발생 시 과거를 복구하는 타임머신 안전망입니다.',
          hintFeedback: 'Silver 변환 버그로 이틀 동안 정상 주문이 누락된 상황을 떠올려 보세요.',
        },
      },
      intermediate: {
        summary:
          '불량 이벤트 하나 때문에 파이프라인을 중단하는 대신 데드레터 격리함으로 분기하고, 증분 MERGE로 컴퓨팅 비용과 SLA를 지킵니다.',
        codeLines: [
          '-- 불량 행을 격리하며 실행하는 증분 Silver MERGE',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            '파이프라인 복구: 12% 손상 입력이 Gold 순도를 88%로 떨어뜨리고 전체 재계산이 60초 SLA를 초과했습니다! 순도 100%, 신선도 <= 60s로 복구하세요.',
          successFeedback: '레이크하우스 정상화! 격리함이 100% 순도를 보장하고 증분 MERGE가 SLA를 충족합니다.',
          hintFeedback: '데드레터 격리함과 증분 MERGE를 활성화하세요.',
        },
      },
      advanced: {
        summary:
          '스트리밍 수집은 수천 개의 작은 Parquet 파일을 만듭니다. 정기적인 OPTIMIZE 빈패킹과 Z-Order로 스캔 속도와 메타데이터 효율을 되찾습니다.',
        codeLines: [
          '-- 소형 Parquet 조각 압축 및 만료 스냅샷 정리',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            '스태프 운영 과제: 소스 >= 5, 손상 >= 14%에서 SLA = MET (순도 100%, Silver 파일 <= 12, 신선도 <= 55s, 비용 <= $25)를 달성하세요.',
          successFeedback: '프로덕션급 레이크하우스 완성! 증분 MERGE + 격리함 + OPTIMIZE로 모든 목표를 충족했습니다.',
          hintFeedback: '증분 MERGE, 데드레터 격리함, OPTIMIZE 빈패킹을 모두 활성화하세요.',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Iceberg & Delta 테이블 스냅샷',
    summary:
      '불변 메타데이터 스냅샷 트리를 3D로 탐색하고 Copy-on-Write vs Merge-on-Read 삭제 벡터, OCC 경합 및 타임 트래블을 실험합니다.',
    params: {
      writeMode: {
        label: '행 단위 전략',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: '갱신 행 비율 %' },
      concurrentWriters: { label: '동시 라이터 수' },
      compactionLag: { label: '미압축 델타 수' },
      timeTravelSnap: { label: '타임 트래블 스냅샷' },
    },
    architecture: {
      title: '오픈 테이블 포맷 불변 스냅샷 및 ACID 커밋 트리',
      nodes: {
        catalog: { label: '카탈로그 루트 포인터', role: '최신 metadata.json 원자적 CAS' },
        manifests: { label: '매니페스트 트리', role: '파티션 범위 및 파일 통계' },
        storage: { label: 'Parquet + 삭제 벡터', role: '불변 데이터 블록 및 MoR 삭제' },
        occ: { label: 'OCC 충돌 검증기', role: '겹치는 파일 커밋 충돌 확인' },
        reader: { label: '타임 트래블 리더', role: '무잠금 스냅샷 격리 스캔' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Iceberg와 Delta는 새 Parquet 파일을 먼저 기록하고 카탈로그 포인터를 원자적으로 교체하여 객체 스토리지에 ACID와 타임 트래블을 제공합니다.',
        codeLines: [
          '-- 감사/롤백을 위해 불변 과거 Iceberg 스냅샷 조회',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- S4 동시 쓰기 중에도 리더는 일관된 S2를 조회',
        ],
        challenge: {
          prompt:
            '동시 라이터가 S4를 커밋하는 동안 리더가 잠금 없이 스냅샷 S2를 조회할 수 있는 원리는?',
          choices: {
            immutable: 'Parquet 파일과 매니페스트 트리가 불변이며 각 스냅샷이 expire_snapshots() 전까지 고유 파일 집합을 가리키기 때문',
            lock: '객체 스토리지가 읽기 중 POSIX 행 잠금으로 쓰기를 멈추기 때문',
            copy: '커밋마다 전체 파일의 100%를 새 버킷에 복제하기 때문',
          },
          successFeedback: '정확합니다! 불변 Parquet 블록의 구조 공유가 무잠금 스냅샷 격리를 가능하게 합니다.',
          hintFeedback: '타임 트래블 스냅샷을 S4에서 S2로 옮기며 공유 Parquet 블록을 확인하세요.',
        },
      },
      intermediate: {
        summary:
          'CoW는 읽기 오버헤드가 없지만 소규모 CDC 업데이트에서 쓰기 증폭이 큽니다. MoR은 작은 위치 삭제 벡터를 추가해 고속 업서트를 제공합니다.',
        codeLines: [
          '-- 고빈도 CDC 업서트 테이블에 Merge-on-Read 적용',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            '쓰기 증폭 해결: 4% CDC와 4 라이터에서 Write Amp 10.5x, OCC 5+ 재시도 발생! Write Amp < 2.0x 및 OCC <= 2로 낮추세요.',
          successFeedback: 'CDC 파이프라인 안정화! MoR이 전체 파일 재작성을 제거해 Write Amp와 OCC 충돌을 대폭 줄였습니다.',
          hintFeedback: '갱신 <= 6%, 동시 라이터 >= 4를 유지하고 Merge-on-Read (MoR)로 전환하세요.',
        },
      },
      advanced: {
        summary:
          'MoR은 비용을 읽기 시점으로 옮깁니다. 압축이 지연되면 누적 삭제 벡터가 BI를 늦추므로 주기적 rewrite_data_files()가 필수입니다.',
        codeLines: [
          '-- 누적된 MoR 삭제 벡터를 깔끔한 Parquet으로 재압축',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- MoR 쓰기 속도를 유지하며 읽기 병합 부담 < 10% 유지',
        ],
        challenge: {
          prompt:
            '스태프 유지보수: MoR, 라이터 >= 4, 스냅샷 = S2를 유지하면서 미압축 델타를 정리해 Read Merge <= +8%, Write Amp <= 1.5x를 달성하세요.',
          successFeedback: '균형 잡힌 테이블 유지보수! 미압축 델타 0으로 고속 쓰기와 +7% 읽기 부담을 달성했습니다.',
          hintFeedback: 'MoR, 라이터 >= 4, 스냅샷 = 2 상태에서 미압축 델타 수를 0으로 줄이세요.',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault & 정규화 트레이드오프',
    summary:
      '3D Hub–Link–Satellite 별자리를 탐험하고 Raw Vault 직접 BI의 조인 폭발을 확인한 뒤 PIT/Bridge 정보 마트로 감사와 속도를 모두 잡습니다.',
    params: {
      vaultPattern: {
        label: '아키텍처 패턴',
        options: { 0: 'Raw Vault 단독 (BI 직결)', 1: 'Vault + PIT/Bridge 마트', 2: '직접 스타 마트' },
      },
      sourceSystems: { label: '소스 시스템 수' },
      schemaDriftFreq: { label: '스키마 드리프트 빈도' },
      auditRequired: {
        label: '규제 감사 요건',
        options: { 0: '선택', 1: '엄격한 불변 감사' },
      },
    },
    architecture: {
      title: 'Data Vault 2.0 수집 및 PIT 정보 마트 파이프라인',
      nodes: {
        hubs: { label: 'Hub (비즈니스 키)', role: '해시 키 기반 불변 핵심 엔티티' },
        links: { label: 'Link (M:N 관계)', role: '입도 독립적 엔티티 연결' },
        satellites: { label: 'Satellite (속성 문맥)', role: '소스별 추가 전용 시계열 이력' },
        'pit-bridge': { label: 'PIT & Bridge 테이블', role: '다중 Satellite 유효 시각 사전 정렬' },
        'info-mart': { label: '스타 정보 마트', role: '빠른 4-조인 차원 BI 계층' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0은 엔티티를 추가 전용 3요소로 분해합니다: Hub(비즈니스 키), Link(다대다 관계), Satellite(소스별 시계열 속성).',
        codeLines: [
          '-- Data Vault 2.0 핵심 테이블: Hub + Satellite (추가 전용)',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            'Raw Data Vault를 셀프서비스 BI 도구에 직접 노출하는 것이 안티패턴인 이유는?',
          choices: {
            joins: 'PIT/Bridge 마트 없이는 단일 엔티티 재구성에도 Hub·Link·소스별 Satellite 간 수십 번의 시간 범위 조인이 필요하기 때문',
            nomath: 'Data Vault 테이블에는 숫자 측정값 컬럼을 저장할 수 없기 때문',
            nosql: 'SQL 엔진은 해시 키로 Hub와 Satellite를 조인할 수 없기 때문',
          },
          successFeedback: '정확합니다! Data Vault는 수집 민첩성과 감사에 최적화되고, PIT/Bridge 정보 마트가 분석 읽기를 담당합니다.',
          hintFeedback: 'Raw Vault 단독과 Vault + PIT/Bridge 마트의 BI Joins 및 지연 시간을 비교해 보세요.',
        },
      },
      intermediate: {
        summary:
          'Point-in-Time(PIT) 테이블은 기준일마다 여러 Satellite의 유효 load_ts를 미리 정렬하여 무거운 범위 조인을 단순 동등 조인으로 바꿉니다.',
        codeLines: [
          '-- PIT 테이블로 여러 Satellite을 하나의 스타 차원 뷰로 정렬',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            'BI 병목 해결: 5개 소스에서 Raw Vault 직접 조회 시 15개 조인(~485 ms)! 100% 감사를 유지하며 BI Joins <= 4, 지연 < 80 ms로 개선하세요.',
          successFeedback: '두 마리 토끼를 다 잡았습니다! PIT & Bridge로 100% 감사와 빠른 4-조인 스타 성능을 확보했습니다.',
          hintFeedback: '소스 시스템 >= 5를 유지하고 Vault + PIT/Bridge 마트로 전환하세요.',
        },
      },
      advanced: {
        summary:
          '직접 스타와 Data Vault + PIT는 명확한 엔지니어링 트레이드오프입니다. 1~2개 안정 소스는 스타가 유리하고, 6개 이상 변동·규제 소스는 Vault가 빛납니다.',
        codeLines: [
          '-- 6번째 드리프트 소스 추가 = 독립 Satellite 1개 추가 (기존 무영향)',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- 기존 CRM/청구 Satellite 및 하위 PIT 뷰는 그대로 유지',
        ],
        challenge: {
          prompt:
            '스태프 트레이드오프: 소스 >= 6, 드리프트 = 5, 엄격 감사 조건에서 Drift Cost < 12h, 감사 100%, BI 지연 <= 75 ms를 달성하세요.',
          successFeedback: '스태프급 판단! Vault + PIT/Bridge로 드리프트 수정 공수를 96h에서 8h로 줄이고 완전한 감사를 달성했습니다.',
          hintFeedback: '소스 >= 6, 드리프트 = 5, 엄격 감사 상태에서 Vault + PIT/Bridge 마트를 선택하세요.',
        },
      },
    },
  },
};
