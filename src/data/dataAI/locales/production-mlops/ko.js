export default {
  'eval-harnesses': {
    title: '오프라인·온라인 평가 하네스',
    summary:
      '3D로 회귀 방어막을 구축하세요: 버전 관리된 골든 세트, 결정론적 코드 단언, 심슨의 역설을 막는 슬라이스 하한선, 그리고 차단형 CI 릴리스 게이트.',
    params: {
      evalMode: {
        label: '평가 커버리지',
        options: { 0: '즉흥적 감각 체크(맹점!)', 1: '전체 평균만 확인(슬라이스 버그!)', 2: '골든 스위트 + 슬라이스 하한선' },
      },
      ciGate: {
        label: 'CI 릴리스 게이트',
        options: { 0: '참고용 표시(비차단)', 1: '차단형 PR 게이트' },
      },
      onlineSamplePct: { label: '온라인 샘플링 → 골든 (%)' },
      determChecks: {
        label: '결정론적 단언 검사',
        options: { 0: '꺼짐(모호한 점수만)', 1: 'JSON/SQL/인용 정확성 검증' },
      },
    },
    architecture: {
      title: '평가 플라이휠: 골든 스위트 → 결정론 단언 → 슬라이스 하한 → 차단형 CI → 온라인 환류',
      nodes: {
        golden: { label: '골든 스위트', role: '슬라이스별로 층화된 버전 관리 회귀 세트' },
        assert: { label: '코드 단언', role: 'JSON 스키마·SQL AST·인용 정확성 검사' },
        slice: { label: '슬라이스 하한', role: '심슨의 역설로 숨은 부분 회귀 차단' },
        ci: { label: '차단형 CI', role: '깨진 프롬프트의 머지를 자동 차단' },
        online: { label: '온라인 플라이휠', role: '실제 장애 사례를 골든 세트로 승격' },
      },
    },
    tiers: {
      basic: {
        summary:
          '전체 평균이 91%라도 SQL 도구나 비영어 쿼리 슬라이스가 34%로 급락하는 심슨의 역설이 흔히 발생합니다. 핵심 슬라이스별 하한선과 차단형 CI가 필수입니다.',
        codeLines: [
          '# 심슨의 역설을 차단하는 슬라이스별 평가 하네스',
          'overall = mean(scores)                    # 전체 91%는 좋아 보이지만...',
          'by_slice = group_by_slice(scores)         # SQL 슬라이스는 34%로 추락!',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# 차단형 CI 게이트가 머지 전에 회귀 배포를 원천 봉쇄합니다!',
        ],
        challenge: {
          prompt:
            '오프라인 벤치마크의 높은 전체 평균만으로 프롬프트 변경을 안전하게 프로덕션에 배포할 수 없는 이유는 무엇인가요?',
          choices: {
            slice_gate: '전체 평균이 핵심 소수 슬라이스의 심각한 저하(심슨의 역설)를 가리기 때문에 슬라이스별 하한선, 결정론적 단언, 차단형 CI 게이트가 필요하다',
            vibe_only: '수동 즉흥 감각 체크가 자동화 회귀 스위트보다 모든 버그를 더 빠르게 찾아내기 때문이다',
            skip_ci: 'CI 품질 게이트는 전체 사용자 100%에게 배포한 뒤에만 실행해야 하기 때문이다',
          },
          successFeedback: '정확합니다! 슬라이스 하한선 + 결정론적 단언 + 차단형 CI가 조용한 회귀를 막아냅니다!',
          hintFeedback: '3D 기둥에서 전체 평균만 확인 vs 골든 스위트 + 슬라이스 하한선의 차이를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          'CI 게이트 없는 전체 평균 평가는 회귀의 42%를 놓쳤습니다! 골든 스위트 + 슬라이스 하한선, 결정론적 단언, 차단형 PR 게이트를 켜세요.',
        codeLines: [
          '# 슬라이스 하한선과 결정론적 단언 활성화',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            '조용한 슬라이스 버그 차단: 골든 스위트 + 슬라이스 하한선, 결정론적 단언, 차단형 CI를 켜세요(포착률 >= 90%).',
          successFeedback: 'CI 방패 가동! 코드 단언과 슬라이스 하한선으로 90% 이상의 회귀를 잡아냈습니다.',
          hintFeedback: '골든 스위트 + 슬라이스 하한선, 결정론적 단언 검사, 차단형 PR 게이트를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '완전한 피드백 루프를 닫으세요: 골든 스위트 + 슬라이스 하한선, 결정론적 단언, 차단형 CI 게이트에 온라인 샘플링 >= 4%를 결합하세요(EVAL OPTIMAL).',
        codeLines: [
          '# Staff 오프라인 + 온라인 평가 플라이휠',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# 단 3.8분 PR 검사로 99% 회귀 포착률 달성!',
        ],
        challenge: {
          prompt:
            'Staff 평가 플라이휠: EVAL OPTIMAL(포착률 >= 95%, 온라인 샘플링 >= 4%, 슬라이스 누락 0건)을 달성하세요!',
          successFeedback: '완벽한 평가 플라이휠! 오프라인 슬라이스, 코드 단언, 차단형 CI, 온라인 샘플링이 유기적으로 맞물렸습니다!',
          hintFeedback: '골든 스위트 + 슬라이스 하한선, 결정론적 단언, 차단형 PR 게이트, 온라인 샘플링 >= 4%를 설정하세요.',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM-as-a-Judge와 루브릭 보정',
    summary:
      '3D 저울로 LLM 심사위원의 편향을 제거하세요: 기준 명시 0/1/2 루브릭, A/B 위치 교환, 판정 전 CoT 비평, 그리고 전문가 200건 대비 Cohen κ 보정.',
    params: {
      rubricDesign: {
        label: '루브릭 설계',
        options: { 0: '모호한 1–10점 척도(고잡음!)', 1: '기준 명시 0/1/2 Pass/Fail 루브릭' },
      },
      posSwap: {
        label: 'A/B 위치 교환',
        options: { 0: '꺼짐(34% 위치 편향!)', 1: '켜짐((A,B) 및 (B,A) 교차 검증)' },
      },
      cotFirst: {
        label: '판정 전 CoT 비평',
        options: { 0: '점수 먼저 출력(사후 합리화!)', 1: '근거 비평 먼저 → 최종 판정' },
      },
      humanCalib: {
        label: '전문가 보정',
        options: { 0: '미보정', 1: '전문가 라벨 200건 Cohen κ 검증' },
      },
    },
    architecture: {
      title: '보정된 LLM 심사위원: 기준 루브릭 → (A,B)/(B,A) 교환 → CoT 비평 → Cohen κ 게이트',
      nodes: {
        rubric: { label: '0/1/2 루브릭', role: '장황함 편향을 억제하는 명확한 채점 기준' },
        swap: { label: '위치 교환', role: '34%의 첫 번째 위치 편향을 중화' },
        cot: { label: 'CoT 선행', role: '판정 토큰 전에 근거를 먼저 추출' },
        calib: { label: 'Cohen κ 점검', role: '도메인 전문가와의 일치도를 증명' },
        eval: { label: '심사 판정', role: 'κ >= 0.85 · 위치 편향 <= 2%' },
      },
    },
    tiers: {
      basic: {
        summary:
          '보정 없는 LLM 심사위원은 첫 번째 응답 A를 34% 편애하고(위치 편향) 긴 답변에 +29% 가점을 줍니다(장황함 편향). 위치 교환과 Cohen κ 측정이 필수입니다.',
        codeLines: [
          '# 위치 교환과 CoT 선행으로 편향을 제거한 LLM-as-a-Judge',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # 위치 편향 제거!',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # 인간 전문가와의 높은 일치도 입증!',
        ],
        challenge: {
          prompt:
            'LLM-as-a-Judge의 위치 편향, 장황함 편향, 조용한 기준 이탈을 안정적으로 막는 조합은 무엇인가요?',
          choices: {
            debias_kappa: '기준 명시 0/1/2 루브릭, (A,B)/(B,A) 위치 교환, 판정 전 CoT 비평, 그리고 전문가 라벨 대비 Cohen κ 보정',
            scale_100: '근거 설명 없는 1–100점 자유 채점과 고정된 (A, B) 순서',
            same_model: '사람 기준 없이 같은 모델이 자신의 출력을 스스로 채점하게 두는 방식',
          },
          successFeedback: '정답입니다! 위치 교환 + 명시 루브릭 + CoT 선행 + Cohen κ가 신뢰할 수 있는 자동 심사위원을 만듭니다!',
          hintFeedback: '위치 교환이 꺼졌을 때 3D 저울이 A쪽으로 크게 기우는 모습을 확인해 보세요!',
        },
      },
      intermediate: {
        summary:
          '모호한 1–10점 척도와 위치 고정은 Cohen κ를 0.24로 떨어뜨리고 34% 위치 편향을 만듭니다! 기준 명시 루브릭과 A/B 위치 교환을 켜세요.',
        codeLines: [
          '# 위치 편향과 채점 잡음 제거',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# 저울이 수평을 되찾고 위치 편향이 34%에서 2%로 감소!',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            '저울 수평 맞추기: 위치 편향을 <= 5%로 낮추고 Cohen κ >= 0.60을 달성하세요.',
          successFeedback: '훌륭합니다! 기준 명시 루브릭과 위치 교환으로 저울의 균형을 회복했습니다.',
          hintFeedback: '기준 명시 0/1/2 Pass/Fail 루브릭과 A/B 위치 교환을 켜세요.',
        },
      },
      advanced: {
        summary:
          '프로덕션 심사위원을 완벽히 보정하세요: 기준 명시 루브릭, A/B 위치 교환, 판정 전 CoT 비평, 전문가 200건 Cohen κ 보정을 모두 켜세요(JUDGE CALIBRATED).',
        codeLines: [
          '# Staff 완전 보정 LLM-as-a-Judge (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# κ = 0.91 · 위치 편향 2%의 신뢰도 높은 자동 심사!',
        ],
        challenge: {
          prompt:
            'Staff 심사위원 보정: JUDGE CALIBRATED(Cohen κ >= 0.85, 위치 편향 <= 5%, 장황함 <= 6%)를 달성하세요!',
          successFeedback: '완전 보정 성공! Cohen κ = 0.91, 위치 편향 2%로 대규모 AI 평가에 즉시 투입 가능합니다!',
          hintFeedback: '루브릭 설계, A/B 위치 교환, 판정 전 CoT 비평, 전문가 보정 4가지를 모두 켜세요.',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: '피처 스토어와 Point-in-Time 조인',
    summary:
      '3D 인과 시간 장벽으로 미래 누출을 차단하세요: ASOF Point-in-Time 조인(`feature_ts <= label_ts`), 오프라인/온라인 통합 레지스트리, 24시간 TTL 신선도 가드.',
    params: {
      joinType: {
        label: '이력 조인 방식',
        options: { 0: '최신값 JOIN(41% 미래 누출!)', 1: 'ASOF Point-in-Time JOIN(누출 0%)' },
      },
      onlineOfflineSync: {
        label: '피처 레지스트리',
        options: { 0: '학습/서빙 코드 분리(스큐!)', 1: '통합 피처 스토어(Redis + WH)' },
      },
      ttlGuard: {
        label: '온라인 신선도 TTL',
        options: { 0: '무제한(오래된 좀비 피처!)', 1: '24시간 TTL 신선도 가드' },
      },
    },
    architecture: {
      title: '피처 스토어 일관성: 이벤트 로그 → ASOF PIT 조인 → 통합 레지스트리 → 온라인 Redis KV',
      nodes: {
        source: { label: '이벤트·라벨 로그', role: 'event_ts 타임스탬프 기반 엔티티 이력' },
        asof: { label: 'ASOF PIT 조인', role: 'feature_ts <= label_ts 강제(누출 0%)' },
        reg: { label: '통합 레지스트리', role: '오프라인과 온라인에 동일 정의 적용' },
        online: { label: '온라인 Redis KV', role: '24h TTL 보호 아래 6.5 ms P99 응답' },
        eval: { label: '일관성 게이트', role: '오프라인 AUC 0.89 ≈ 프로덕션 0.89' },
      },
    },
    tiers: {
      basic: {
        summary:
          '최신 가변 테이블을 그대로 조인하면 미래 사건이 학습에 섞여 0.98의 가짜 오프라인 AUC를 만들고 실서비스에서 무너집니다. ASOF PIT 조인은 `feature_ts <= label_ts`를 강제합니다.',
        codeLines: [
          '-- ASOF Point-in-Time JOIN으로 시간 역행 누출 차단',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- 미래 누출 0% 보장: 오프라인 AUC가 실서비스와 일치!',
        ],
        challenge: {
          prompt:
            '과거 라벨을 최신 가변 피처 테이블과 일반 조인하면 오프라인 AUC는 0.98로 치솟는데 프로덕션에서 급락하는 이유는 무엇인가요?',
          choices: {
            asof_pit: 'label_ts 이후의 미래 정보가 학습에 누출되기 때문이며, ASOF Point-in-Time 조인(feature_ts <= label_ts)과 통합 피처 스토어로 일관성을 지켜야 한다',
            latest_join: 'SQL 데이터베이스가 일반 조인 시 숫자 컬럼을 무작위로 반올림하기 때문이다',
            drop_timestamps: '학습 전에 모든 타임스탬프 컬럼을 제거해야 하기 때문이다',
          },
          successFeedback: '정확합니다! 인과 장벽 `feature_ts <= label_ts`가 미래 누출을 100% 막아줍니다!',
          hintFeedback: '최신값 JOIN 선택 시 3D 시간 장벽을 거슬러 들어오는 빨간 누출 선을 보세요!',
        },
      },
      intermediate: {
        summary:
          '최신값 JOIN은 41%의 미래 데이터를 누출하고 분리된 서빙 코드는 프로덕션 AUC를 0.56으로 떨어뜨렸습니다! ASOF PIT 조인과 통합 피처 스토어를 활성화하세요.',
        codeLines: [
          '-- 미래 누출과 학습/서빙 스큐 제거',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- 학습용 ASOF 조인 + 동일 정의를 온라인 Redis에 동기화:',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            '누출과 스큐 해결: 미래 누출 0%, 온라인 P99 <= 10 ms를 달성하세요.',
          successFeedback: '멋집니다! ASOF PIT가 누출을 0%로 만들었고 통합 레지스트리가 온라인 P99를 6.5 ms로 낮췄습니다.',
          hintFeedback: 'ASOF Point-in-Time JOIN과 통합 피처 스토어(Redis + WH)를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '신선도 보장까지 포함한 완전한 학습/서빙 일관성을 구축하세요: ASOF PIT 조인, 통합 피처 스토어, 24시간 TTL 가드를 모두 켜세요(PIT PARITY OPTIMAL, Prod AUC 0.89).',
        codeLines: [
          '-- Staff 피처 스토어: ASOF PIT + 이중 구체화 + 24h TTL',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- 결과: 누출 0% · 스큐 0.4% · P99 6.5 ms · Prod AUC 0.89!',
        ],
        challenge: {
          prompt:
            'Staff 피처 일관성: PIT PARITY OPTIMAL(누출 0%, Prod AUC >= 0.88, P99 <= 10 ms)을 달성하세요!',
          successFeedback: '완벽한 학습/서빙 일관성 달성! 누출 0%, 6.5 ms Redis, 24시간 신선도 보장!',
          hintFeedback: 'ASOF Point-in-Time JOIN, 통합 피처 스토어, 24시간 TTL 신선도 가드를 모두 켜세요.',
        },
      },
    },
  },
  'drift-detection': {
    title: '데이터·개념·임베딩 드리프트',
    summary:
      '3D 공간에서 조용한 모델 노화를 포착하세요: 학습 기준구와 실시간 임베딩 군집을 비교하고 경보 피로 없이 PSI 임계값을 보정해 폐루프 재학습을 자동화합니다.',
    params: {
      driftMonitor: {
        label: '드리프트 모니터',
        options: { 0: '꺼짐(30일간 무방비!)', 1: '테이블 PSI만', 2: '테이블 PSI + 임베딩 이동' },
      },
      retrainPolicy: {
        label: '재학습 정책',
        options: { 0: '고정 90일 Cron(수동)', 1: '드리프트 트리거 폐루프' },
      },
      psiThreshold: { label: 'PSI 경보 임계값' },
      shiftSeverity: {
        label: '실시간 트래픽 변화',
        options: { 0: '경미한 계절 변화', 1: '심각한 개념·프롬프트 드리프트' },
      },
    },
    architecture: {
      title: '드리프트 방어: 실시간 트래픽 → 테이블 PSI → 임베딩 중심 Δ → 트리거 → 폐루프 재학습',
      nodes: {
        stream: { label: '프로덕션 트래픽', role: '실시간 정형 데이터 및 프롬프트 유입' },
        psi: { label: '테이블 PSI', role: '임계값 0.20에서 공변량 변화 감지' },
        embed: { label: '임베딩 이동', role: '정답 라벨 전에 코사인 거리 측정(0.5h)' },
        trigger: { label: '자동 트리거', role: '경보 피로 없이 라벨링+재학습 기동' },
        retrain: { label: '폐루프 게이트', role: 'CI 검증을 거쳐 정확도 95%+ 회복' },
      },
    },
    tiers: {
      basic: {
        summary:
          '사용자 행동과 프롬프트가 바뀌면 모델은 조용히 열화됩니다. 테이블 PSI와 임베딩 중심 코사인 이동을 결합하면 정답 라벨이 오기 전에 드리프트를 감지할 수 있습니다.',
        codeLines: [
          '# 테이블 PSI + 임베딩 중심 코사인 드리프트 감시',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # 30일 → 0.5시간 단축!',
          '# 경보 피로 없이 조용한 모델 성능 붕괴를 방지합니다!',
        ],
        challenge: {
          prompt:
            '정답 라벨이 몇 주 뒤에야 들어오는 LLM 서비스에서 갑작스러운 프롬프트 주제 변화(드리프트)를 수십 분 내에 감지하려면 어떻게 해야 하나요?',
          choices: {
            psi_embed: '보정된 테이블 PSI(~0.20), 비지도 임베딩 중심 이동 감시, 그리고 자동 폐루프 재학습을 결합한다',
            wait_tickets: '고객 문의 폭주와 90일 고정 캘린더 재학습 일정을 기다린다',
            random_retrain: '평가 검증 없이 매일 미검증 실시간 로그로 덮어쓰기 재학습을 수행한다',
          },
          successFeedback: '정답입니다! 임베딩 중심 이동은 라벨 없이도 0.5시간 MTTD의 즉각적인 신호를 제공합니다!',
          hintFeedback: '3D에서 파란 학습 기준구로부터 실시간 임베딩 군집이 벗어나는 모습을 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '너무 높은 PSI 임계값(0.50)과 임베딩 감시 해제로 심각한 변화를 놓쳤습니다(MTTD 720h, 정확도 54%)! 임계값을 0.20으로 낮추고 PSI + 임베딩 감시를 켜세요.',
        codeLines: [
          '# 맹점과 경보 피로를 모두 피하는 임계값 보정',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# 개념 및 프롬프트 드리프트를 0.5시간 만에 감지!',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            '조용한 열화 차단: 경보 피로 없이(PSI 임계값 0.15–0.25) MTTD <= 1.0시간을 달성하세요.',
          successFeedback: '훌륭합니다! PSI + 임베딩 감시(임계값 0.20)가 MTTD를 0.5시간으로 줄였습니다!',
          hintFeedback: '테이블 PSI + 임베딩 이동을 선택하고 PSI 경보 임계값을 0.15~0.25 사이로 맞추세요.',
        },
      },
      advanced: {
        summary:
          '심각한 드리프트 상황에서 폐루프 방어를 완성하세요: PSI + 임베딩 감시, PSI 임계값 0.15–0.25, 드리프트 트리거 폐루프 재학습을 활성화하세요(DRIFT GUARDED, 정확도 95%).',
        codeLines: [
          '# Staff 심각한 드리프트 하의 폐루프 방어',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# 0.5h MTTD · 정확도 95% 회복 · 경보 피로 0!',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Staff 드리프트 방어: 심각한 드리프트를 유지하며 DRIFT GUARDED(MTTD <= 1h, 정확도 >= 94%)를 달성하세요!',
          successFeedback: '완벽한 방어 체계입니다! 30분 만에 드리프트를 포착해 정확도 95%로 자동 복구했습니다!',
          hintFeedback: '심각한 드리프트를 유지하고 PSI + 임베딩 이동, 폐루프 재학습, PSI 임계값 0.15–0.25를 설정하세요.',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: '섀도우·카나리·A/B 롤아웃',
    summary:
      '3D 트래픽 분배기로 안전한 모델 배포를 지휘하세요: 영향 0% 섀도우 미러링, 제한된 카나리 램프, CUPED 분산 축소, 45초 자동 롤백.',
    params: {
      rolloutStrategy: {
        label: '롤아웃 전략',
        options: { 0: '빅뱅 100% 일괄 전환!', 1: '섀도우 미러 → 점진적 카나리' },
      },
      autoRollback: {
        label: '자동 롤백 가드레일',
        options: { 0: '수동 롤백(40분 장애!)', 1: '45초 자동 롤백' },
      },
      cupedVariance: {
        label: 'A/B 통계(CUPED)',
        options: { 0: '단순 평균 차이(14일)', 1: 'CUPED 공변량 보정(5일 · 3배 빠름!)' },
      },
      canaryPct: { label: '초기 카나리 비율 (%)' },
    },
    architecture: {
      title: '안전 릴리스 그래프: 섀도우 미러 → 5% 카나리 → CUPED 검정 → 45초 롤백 → 승격',
      nodes: {
        shadow: { label: '섀도우 미러', role: '사용자 영향 0%로 실제 지연·출력 검증' },
        canary: { label: '5% 카나리', role: '장애 피해 반경을 최소로 제한' },
        cuped: { label: 'CUPED 보정', role: '분산을 ~60% 줄여 A/B 기간 3배 단축' },
        guard: { label: '45초 롤백', role: '지연·오류 급증 시 45초 내 자동 복구' },
        promote: { label: '승격 게이트', role: '통계적 확신 확보 후 100% 안전 확대' },
      },
    },
    tiers: {
      basic: {
        summary:
          '100% 빅뱅 전환은 모든 사용자를 즉시 장애 위험에 노출합니다. 섀도우 미러링으로 0% 위험 검증 후 좁은 카나리 + CUPED + 45초 자동 롤백으로 확장하세요.',
        codeLines: [
          '# 섀도우 -> 5% 카나리 -> CUPED A/B -> 45초 자동 롤백',
          'router.mirror_shadow(candidate_v2)          # 피해 반경 0%!',
          'router.set_canary_weight(0.05)              # 최대 5% 트래픽 제한',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # 3배 빠른 검정력!',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# 최소 장애 위험과 최고 배포 속도의 완벽한 균형!',
        ],
        challenge: {
          prompt:
            '성숙한 ML 팀들이 100% 배포 전에 섀도우 미러링, 좁은 카나리, CUPED, 자동 롤백을 결합하는 이유는 무엇인가요?',
          choices: {
            shadow_canary: '섀도우가 0% 위험으로 실트래픽을 검증하고, 카나리 + 45초 롤백이 피해 반경을 제한하며, CUPED가 A/B 검정을 약 3배 앞당기기 때문',
            big_bang: '빅뱅 100% 배포는 텔레메트리가 필요 없고 오류를 자동으로 고치기 때문이다',
            skip_metrics: '오프라인 벤치마크만으로 프로덕션 지연과 사용자 행동을 100% 예측할 수 있기 때문이다',
          },
          successFeedback: '정답! 섀도우 + 5% 카나리 + CUPED + 45초 롤백이 속도와 안정성을 모두 지킵니다!',
          hintFeedback: '3D 분배기에서 빅뱅 100%와 3갈래 섀도우/카나리 파이프의 차이를 비교하세요!',
        },
      },
      intermediate: {
        summary:
          '자동 롤백 없는 빅뱅 전환은 피해 반경 100%와 40분 장애를 초래합니다! 섀도우 → 카나리 <= 10%와 45초 자동 롤백으로 전환하세요.',
        codeLines: [
          '# 피해 반경을 100%에서 10% 이하로 축소',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# 45초 자동 가드레일이 사용자를 상시 보호합니다!',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            '피해 반경 통제: 피해 반경 <= 10%, 롤백 시간 <= 60초를 달성하세요.',
          successFeedback: '안전망 구축 완료! 섀도우 + 10% 이하 카나리 + 45초 롤백이 릴리스를 지킵니다.',
          hintFeedback: '섀도우 미러 → 점진적 카나리, 45초 자동 롤백을 켜고 카나리 비율을 <= 10%로 맞추세요.',
        },
      },
      advanced: {
        summary:
          '안전성과 실험 속도를 동시에 최적화하세요: 섀도우 → 카나리 <= 10%, 45초 자동 롤백, CUPED 분산 축소(14일 → 5일)를 모두 활성화하세요(ROLLOUT OPTIMAL).',
        codeLines: [
          '# Staff 릴리스 엔진: 섀도우 + 5% 카나리 + CUPED + 45초 롤백',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# 5% 피해 반경 · 45초 MTTR · 3배 빠른 A/B 유의성!',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Staff 릴리스 엔지니어링: ROLLOUT OPTIMAL(피해 <= 10%, 롤백 <= 60초, A/B 기간 <= 6일)을 달성하세요!',
          successFeedback: '최상급 릴리스 체계! 모델을 3배 더 빠르게, 20배 더 안전하게 배포합니다!',
          hintFeedback: '섀도우 → 카나리, 45초 자동 롤백, CUPED를 켜고 초기 카나리를 <= 10%로 설정하세요.',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: '토큰 예산·캐싱·비용 상한선',
    summary:
      '3D FinOps 방패로 50배 Denial-of-Wallet 공격을 격퇴하세요: IP별·전역 쿼터, 컨텍스트/출력 토큰 상한, 프리픽스 캐시와 우아한 오프라인 기호 폴백.',
    params: {
      rateLimit: {
        label: '엣지 쿼터 방패',
        options: { 0: '무제한 공개(DoW 위험!)', 1: '분당 15회 IP별 + 일 250회 전역 상한' },
      },
      tokenBudget: {
        label: '토큰 예산 상한',
        options: { 0: '대화 기록·출력 토큰 무제한', 1: '6턴 + 최대 출력 + 사고 토큰 제한' },
      },
      cacheFallback: {
        label: '캐시 및 폴백',
        options: { 0: '상한 도달 시 즉시 HTTP 500 오류', 1: '프리픽스 캐시 + 기호 폴백' },
      },
      attackSpikeX: { label: '트래픽/봇 급증 배수 (×)' },
    },
    architecture: {
      title: 'FinOps 다층 방어: IP/전역 제한 → 토큰 예산 → 프리픽스 캐시 → 기호 폴백',
      nodes: {
        edge: { label: '엣지 레이트 리밋', role: '50배 봇 파도를 LLM 앞에서 차단' },
        budget: { label: '토큰 상한', role: '대화 턴 수와 최대 출력 토큰을 제한' },
        cache: { label: '프리픽스 캐시', role: '반복 요청을 거의 0비용으로 응답' },
        fallback: { label: '우아한 폴백', role: '일일 한도 도달 시에도 99.9% 가동 유지' },
        eval: { label: 'FinOps 게이트', role: '$25 한도 내 $4.2/일 · DoW 0건' },
      },
    },
    tiers: {
      basic: {
        summary:
          '상한 없는 공개 LLM 엔드포인트는 50배 봇 급증으로 하룻밤에 $1,900를 소진합니다(Denial-of-Wallet). 다층 쿼터, 토큰 제한, 우아한 폴백이 비용과 가동률을 지킵니다.',
        codeLines: [
          '# Denial-of-Wallet (DoW) 방어를 위한 다층 FinOps 방패',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# 50배 봇 급증에도 $4.2/일·가동률 99.9%를 유지합니다!',
        ],
        challenge: {
          prompt:
            '공개 AI 엔드포인트에서 $1,900 규모의 Denial-of-Wallet 요금 폭탄을 막으면서도 한도 도달 시 HTTP 500 중단을 피하는 최선의 방법은 무엇인가요?',
          choices: {
            layered_caps: '엣지 IP별/전역 레이트 리밋, 컨텍스트·출력 토큰 예산 제한, 프리픽스 캐시 및 우아한 오프라인 기호 폴백 결합',
            infinite_retry: '레이트 리밋 없이 클라이언트 무한 재시도와 무제한 대화 기록을 허용하는 방식',
            open_key: '일일 한도 없이 API 키를 브라우저 프런트엔드 코드에 직접 넣는 방식',
          },
          successFeedback: '정확합니다! 다층 쿼터 + 토큰 상한 + 우아한 폴백이 비용과 99.9% 가동률을 모두 지킵니다!',
          hintFeedback: '무제한 공개 시 빨간 비용 막대가 금색 $25 천장을 뚫고 치솟는 모습을 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '50배 급증으로 무제한 엔드포인트의 일일 비용이 $1,900까지 폭등했습니다! 엣지 쿼터 방패와 토큰 예산 상한을 켜서 $25 한도 아래로 낮추세요.',
        codeLines: [
          '# Denial-of-Wallet 즉시 차단',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# 50배 급증 속에서도 일일 비용이 $1,900 → $4.2로 급감!',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'DoW 방어: 50배 공격을 차단하고 DoW 노출 없음 및 일일 비용 <= $25를 달성하세요.',
          successFeedback: '출혈 차단 성공! 엣지 제한과 토큰 상한으로 일일 비용을 $4.2까지 낮췄습니다.',
          hintFeedback: '분당 15회 IP별 + 일 250회 전역 상한과 6턴 + 최대 출력 + 사고 토큰 제한을 켜세요.',
        },
      },
      advanced: {
        summary:
          '50배 봇 급증을 유지한 채 프리픽스 캐시 + 기호 폴백까지 더해 가동률 99.9%·$4.2/일의 완전한 FinOps 방패를 완성하세요(FINOPS OPTIMAL).',
        codeLines: [
          '# Staff 50배 봇 홍수 속 프로덕션 FinOps 방패',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# $4.2/일 · 가동률 99.9% · DoW 위험 0!',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Staff FinOps 강화: 급증 >= 50배를 유지하고 FINOPS OPTIMAL(일일 비용 <= $10, 가동률 >= 99.5%)을 달성하세요!',
          successFeedback: '완벽한 FinOps 방패! 50배 봇 파도도 $4.2/일·가동률 99.9%로 완벽히 방어했습니다!',
          hintFeedback: '50배 급증을 유지한 상태에서 엣지 쿼터 방패, 토큰 예산 상한, 프리픽스 캐시 + 기호 폴백을 켜세요.',
        },
      },
    },
  },
};
