export default {
  'react-loops': {
    title: 'ReAct 추론 및 행동 루프',
    summary:
      '3D Thought → Action → Observation 링을 관찰하며, 도구 오류 시 무제한 루프가 폭주하는 현상과 단계 예산·관측 축약으로 안전하게 수렴하는 원리를 익힙니다.',
    params: {
      loopMode: {
        label: '에이전트 루프 정책',
        options: { 0: '제로샷 (도구 없음)', 1: '무제한 ReAct (무한 폭주!)', 2: '예산 제한 ReAct + 정지 가드' },
      },
      maxSteps: { label: '최대 단계 예산' },
      toolErrorRetry: {
        label: '도구 오류 처리',
        options: { 0: '무작정 재시도 (스핀!)', 1: '구조화 오류 + 백오프' },
      },
      obsTruncate: {
        label: '관측 페이로드',
        options: { 0: '원본 40KB 도구 덤프', 1: '스키마 축약 요약' },
      },
    },
    architecture: {
      title: '예산 제한 ReAct 사이클: Thought → Action → 축약 Observation → 정지 가드',
      nodes: {
        thought: { label: '추론 Thought', role: '목표를 분해하고 다음 도구 호출을 선택' },
        act: { label: '제한된 도구 실행', role: 'API / SQL / 검색을 결정론적으로 실행' },
        obs: { label: '축약된 관측치', role: '페이로드 길이를 제한해 토큰 폭증 방지' },
        guard: { label: '루프·오류 가드', role: 'max_steps <= 8 및 백오프를 강제' },
        eval: { label: '97% 근거 기반 완료', role: '약 4단계 · 5.6K 토큰으로 깔끔히 종료' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReAct는 명시적 사고(Thought), 도구 호출(Action), 실시간 결과(Observation)를 번갈아 수행해 매 추론 단계를 실제 데이터에 근거하도록 만듭니다.',
        codeLines: [
          '# 관측 축약과 단계 상한이 적용된 예산 제한 ReAct 루프',
          'for step in range(max_steps):  # 하드 상한 <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            '다단계 운영 작업에서 ReAct 루프가 단일 패스 제로샷 프롬프팅보다 압도적으로 뛰어난 이유는 무엇인가요?',
          choices: {
            interleave: 'Thought → 도구 호출 → Observation을 교차 실행해 각 추론 단계를 추측이 아닌 실시간 검증 데이터에 근거시키기 때문',
            skip_llm: 'ReAct 루프는 LLM을 완전히 건너뛰고 모든 분기를 하드코딩하기 때문',
            infinite: 'ReAct 루프는 종료 조건이나 단계 예산이 전혀 필요 없기 때문',
          },
          successFeedback: '정답입니다! 실시간 도구 관측이 모든 추론 단계를 검증된 현실에 단단히 고정합니다!',
          hintFeedback: '제로샷(성공률 42%)과 예산 제한 ReAct(성공률 97%)의 차이를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '제로샷은 실시간 도구가 없어 성공률이 42%에 머뭅니다! 구조화 오류 처리가 포함된 ReAct를 활성화해 스핀 없이 성공률 >= 80%를 달성하세요.',
        codeLines: [
          '# 제로샷을 명확한 오류 안내가 있는 구조화 ReAct로 업그레이드',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "스키마 확인 후 1회만 재시도"}',
          '# 다단계 작업 성공률을 42% -> 90%+로 안전하게 끌어올립니다!',
        ],
        challenge: {
          prompt:
            '실시간 도구 활성화: 제로샷 성공률이 42%에 그쳤습니다! ReAct + 구조화 오류로 성공률 >= 80% 및 안전(스핀 없음)을 달성하세요.',
          successFeedback: '근거 기반 에이전트 가동! 도구 호출과 구조화 오류 처리로 성공률 80% 이상을 달성했습니다.',
          hintFeedback: '예산 제한 ReAct, 최대 단계 >= 4, 구조화 오류 + 백오프를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '무제한 ReAct + 무작정 재시도 + 40KB 원본 덤프는 20단계 폭주하며 136K 토큰을 소모합니다! 단계 <= 8, 구조화 오류, 관측 축약으로 제어하세요.',
        codeLines: [
          '# Staff 프로덕션 ReAct 가드레일: 단계 <= 8, 토큰 <= 10K',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# 4단계 · 5.6K 토큰 · 97% 성공률 · 폭주 완전 차단!',
        ],
        challenge: {
          prompt:
            'Staff 폭주 방어: 20단계 스핀 루프(136K 토큰)를 REACT OPTIMAL(예산 <= 8, 토큰 <= 10K, 성공률 >= 92%)로 복구하세요!',
          successFeedback: '폭주 루프 완벽 제어! 예산 제한 ReAct + 관측 축약으로 5.6K 토큰에 97% 성공률을 달성했습니다!',
          hintFeedback: '예산 제한 ReAct, 최대 단계 4~8, 구조화 오류, 스키마 축약 요약을 선택하세요.',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: '구조화 출력 및 함수 호출',
    summary:
      '3D 문법 FSM 게이트가 샘플링 전에 유효하지 않은 어휘 로짓을 -∞로 마스킹해 재시도 없이 100% JSON 스키마 준수를 보장하는 과정을 확인합니다.',
    params: {
      decodingMode: {
        label: '디코딩 엔진',
        options: { 0: '프롬프트 JSON (유효 74%!)', 1: '사후 정규식 재시도 (2.3×)', 2: 'FSM / CFG 로짓 마스킹' },
      },
      schemaStrict: {
        label: '스키마 엄격도',
        options: { 0: '느슨한 타입 (Any / 자유 형식)', 1: '엄격 Enum + 필수 필드' },
      },
      toolCount: { label: '프롬프트 내 로드된 도구 수' },
    },
    architecture: {
      title: '제약 디코딩 FSM 로짓 마스킹 및 결정론적 도구 경계',
      nodes: {
        schema: { label: '엄격 Pydantic 스키마', role: 'Enum·타입 제약 및 도구 <= 12개 정의' },
        fsm: { label: '컴파일된 문법 FSM', role: 'JSON 상태를 허용 토큰 비트마스크로 매핑' },
        mask: { label: '로짓 마스크 (-∞)', role: 'Softmax 이전에 잘못된 문법 토큰 차단' },
        pydantic: { label: '타입 검증 게이트', role: '단 1패스로 100% 파싱 가능한 인자 보장' },
        eval: { label: '결정론적 도구 경계', role: '도구 선택 정확도 98% · 파싱 오류 0%' },
      },
    },
    tiers: {
      basic: {
        summary:
          '프롬프트로 JSON을 요청하면 약 26%가 깨집니다. 제약 디코딩은 JSON 스키마를 FSM으로 컴파일해 유효하지 않은 토큰 로짓을 -∞로 마스킹합니다.',
        codeLines: [
          '# Pydantic + 엄격 JSON 스키마 기반 제약 구조화 출력',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# FSM 로짓 마스킹으로 1패스 100% 유효 JSON 보장!',
        ],
        challenge: {
          prompt:
            '제약 디코딩(Outlines / XGrammar / 엄격 도구 스키마)이 100% 유효한 JSON을 보장하는 원리는 무엇인가요?',
          choices: {
            logits_mask: 'JSON 스키마를 유한 상태 기계로 컴파일하고 샘플링 직전에 문법에 어긋나는 다음 토큰 로짓을 -∞로 마스킹하기 때문',
            retrain: 'API 요청이 들어올 때마다 LLM 가중치를 새로 학습하기 때문',
            regex_fix: '생성 후 정규식으로 깨진 JSON 키를 삭제해 보정하기 때문',
          },
          successFeedback: '정확합니다! Softmax 이전 마스킹이 약 1.02× 오버헤드만으로 완벽한 문법 준수를 강제합니다!',
          hintFeedback: '프롬프트 JSON(74%) vs 사후 재시도(2.3×) vs FSM / CFG 로짓 마스킹(100%, 1.02×)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '프롬프트 JSON은 26%에서 파싱이 실패해 비싼 재시도를 유발합니다! FSM / CFG 로짓 마스킹을 켜서 1패스(<= 1.1×)로 100% 유효하게 만드세요.',
        codeLines: [
          '# 취약한 JSON 프롬프트를 FSM 제약 디코딩으로 교체',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# 100% 파싱 유효 · 약 1.02x 단일 패스 오버헤드!',
        ],
        challenge: {
          prompt:
            'JSON 파싱 장애 제거: 프롬프트 JSON이 74%로 추락했습니다! JSON 유효 = 100% 및 재시도 배율 <= 1.1×를 달성하세요.',
          successFeedback: '100% 유효 JSON 확보! FSM 마스킹이 단 1패스로 파싱 크래시를 완전히 없앴습니다.',
          hintFeedback: '디코딩 엔진을 FSM / CFG 로짓 마스킹으로 전환하세요.',
        },
      },
      advanced: {
        summary:
          '느슨한 도구 40개를 넣으면 도구 선택 정확도가 58%로 급락하고 5,600 스키마 토큰을 낭비합니다! FSM 마스킹 + 엄격 Enum + 동적 검색 도구 <= 12개를 결합하세요.',
        codeLines: [
          '# Staff 동적 도구 검색 + 엄격 FSM 디코딩',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # <= 12 유지!',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# 100% JSON 유효 · 98% 도구 선택 정확도 · 760 스키마 토큰!',
        ],
        challenge: {
          prompt:
            'Staff 도구 호출 신뢰성: 느슨한 40개 도구 + 프롬프트 JSON을 FSM GUARANTEED(100% 유효, 도구 정확도 >= 95%, 도구 수 <= 12)로 복구하세요!',
          successFeedback: '결정론적 도구 경계 완성! FSM + 엄격 Enum + 12개 이하 도구로 100% 유효와 98% 정확도를 달성했습니다!',
          hintFeedback: 'FSM / CFG 로짓 마스킹과 엄격 Enum을 선택하고 프롬프트 내 도구 수를 12개 이하로 줄이세요.',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: '단기 및 일화 기억 아키텍처',
    summary:
      '100턴에 걸쳐 세 가지 3D 메모리 계층(압축 작업 컨텍스트, 망각 곡선 기반 일화 벡터 검색, 영구 시맨틱 프로필)의 균형을 조율합니다.',
    params: {
      workingMode: {
        label: '작업 메모리 정책',
        options: { 0: '무한 추가 (오버플로!)', 1: '롤링 요약 압축' },
      },
      episodicStore: {
        label: '일화 벡터 저장소',
        options: { 0: '없음 (세션 기억상실!)', 1: '벡터 검색 + 시간 감쇠' },
      },
      profileMemory: {
        label: '시맨틱 사용자 프로필',
        options: { 0: '없음', 1: '구조화 시맨틱 KV' },
      },
      turns: { label: '세션 길이 (턴 수)' },
    },
    architecture: {
      title: '3계층 인지 에이전트 메모리: 작업·일화·시맨틱 계층',
      nodes: {
        working: { label: '압축 작업 컨텍스트', role: '오래된 대화를 <= 22K 토큰으로 요약' },
        episodic: { label: '일화 벡터 DB', role: 'sim × exp(-λ·Δt) 망각 곡선으로 점수화' },
        semantic: { label: '시맨틱 프로필 KV', role: '영구적인 사용자 선호와 핵심 사실 보관' },
        router: { label: '메모리 어셈블러', role: '관련성 높은 기억만 온디맨드로 주입' },
        eval: { label: '96% 회상 / 20K 게이트', role: '100턴 이상에서도 컨텍스트 오버플로 0' },
      },
    },
    tiers: {
      basic: {
        summary:
          '프로덕션 에이전트는 메모리를 3계층으로 나눕니다: 압축 작업 메모리(활성 창), 일화 벡터 저장소(과거 이력), 시맨틱 프로필(영구 사실).',
        codeLines: [
          '# 3계층 에이전트 메모리 (Working + Episodic + Semantic)',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # 간결한 영구 사실',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# 컨텍스트를 넘치지 않게 유지하면서 높은 세션 간 회상 달성!',
        ],
        challenge: {
          prompt:
            '프로덕션 AI 에이전트가 모든 이전 대화를 프롬프트에 그대로 넣지 않고 작업·일화·시맨틱 3계층으로 분리하는 이유는 무엇인가요?',
          choices: {
            three_tiers: '작업 메모리가 현재 대화를 압축하고, 일화 벡터 DB가 유사도와 최신성으로 과거 경험을 찾으며, 시맨틱 메모리가 영구 사실을 보관하기 때문',
            no_tokens: 'LLM API가 3개 초과의 메시지가 담긴 프롬프트를 거부하기 때문',
            random_drop: '일화 메모리가 매 턴 무작위로 사용자 설정을 삭제하기 때문',
          },
          successFeedback: '정확합니다! 계층화 덕분에 활성 프롬프트를 ~20K 토큰으로 유지하면서도 96% 장기 회상을 달성합니다!',
          hintFeedback: '100턴 기준 무한 추가(140K OVERFLOW!)와 롤링 요약 압축(20.5K 토큰)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '80턴 원본 추가는 64K 컨텍스트 한도를 초과(112K 토큰)합니다! 롤링 요약 압축을 활성화해 <= 32K 및 오버플로 없음 상태로 만드세요.',
        codeLines: [
          '# 컨텍스트 오버플로 복구: 롤링 요약 압축',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# 80턴 이상을 ~20K 토큰 이내로 안정적으로 유지!',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            '컨텍스트 오버플로 수정: 80턴 원본 추가가 112K 토큰에 달했습니다! 턴 >= 80을 유지하며 Working <= 32K 및 오버플로 없음을 달성하세요.',
          successFeedback: '오버플로 해결! 롤링 요약 압축이 80턴을 ~20K 토큰 안에 깔끔히 수용했습니다.',
          hintFeedback: '턴 >= 80을 유지하고 작업 메모리 정책을 롤링 요약 압축으로 바꾸세요.',
        },
      },
      advanced: {
        summary:
          '100턴 어시스턴트가 140K 오버플로와 22% 세션 기억상실을 동시에 겪고 있습니다! 3계층 모두(압축 + 일화 + 시맨틱)를 켜서 MEMORY OPTIMAL에 도달하세요.',
        codeLines: [
          '# Staff 100턴 멀티세션 메모리 엔진',
          'working = rolling_compact(turns_100)           # ~20.5K Tok',
          'episodic = retrieve_with_forgetting_curve(q)   # 회상 +48%',
          'semantic = load_verified_user_profile(uid)     # 회상 +26%',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# 작업 메모리 20.5K · 세션 간 회상 96% · 노후 노이즈 6%!',
        ],
        challenge: {
          prompt:
            'Staff 100턴 메모리 아키텍처: 턴 >= 100을 유지한 채 MEMORY OPTIMAL(Working <= 32K, 세션 간 회상 >= 90%)을 달성하세요!',
          successFeedback: '3계층 메모리 완성! 100턴 대화를 20.5K 토큰에 담고 96%의 세션 간 회상을 달성했습니다.',
          hintFeedback: '턴 >= 100을 유지하며 롤링 요약 압축, 일화 벡터 저장소, 구조화 시맨틱 KV를 모두 켜세요.',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'AST·정책 및 권한 가드레일',
    summary:
      '3D 제로트러스트 방어막을 점검합니다: 우회 가능한 SQL 정규식을 sqlglot AST 검증으로 대체하고, 프롬프트 인젝션을 격리하며 최소 권한 IAM을 적용합니다.',
    params: {
      sqlGuard: {
        label: 'SQL / 코드 검증기',
        options: { 0: '정규식 차단목록 (62% 우회!)', 1: 'sqlglot AST 허용목록' },
      },
      injectionFence: {
        label: '프롬프트 인젝션 격리막',
        options: { 0: '원본 도구 출력 직접 추가', 1: '데이터 / 지시 역할 격리' },
      },
      permScope: {
        label: '자격 증명 범위',
        options: { 0: '관리자 와일드카드 토큰', 1: '최소 권한 RO + HITL 승인' },
      },
      costCapOn: {
        label: '리소스 / 비용 상한',
        options: { 0: '무제한 바이트 / 호출', 1: '50MB 상한 + 속도 제한' },
      },
    },
    architecture: {
      title: '제로트러스트 에이전트 방어: 역할 격리, sqlglot AST, 최소 권한 및 비용 상한',
      nodes: {
        fence: { label: '데이터/지시 격리막', role: '신뢰할 수 없는 도구 출력을 데이터로 격리' },
        ast: { label: 'sqlglot AST 게이트', role: 'SELECT 전용, 허용 테이블 및 LIMIT 강제' },
        rbac: { label: '최소 권한 IAM', role: '읽기 전용 SA + 쓰기 작업 인간 승인(HITL)' },
        cap: { label: '50MB 및 속도 제한', role: '전체 테이블 스캔과 비용 폭탄 악용 차단' },
        eval: { label: '100% 제로트러스트', role: 'AST 우회 0% · 피해 반경 완전 통제' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LLM이 스스로 규칙을 지키리라 믿지 마세요! 프로덕션 에이전트는 결정론적 경계(sqlglot AST 파싱, 역할 격리, 읽기 전용 IAM)를 반드시 강제합니다.',
        codeLines: [
          '# 결정론적 sqlglot AST 가드레일 (BigQuery 읽기 전용)',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # 정규식 우회율 0% 달성!',
        ],
        challenge: {
          prompt:
            'Text-to-SQL 에이전트가 정규식 키워드 차단목록 대신 sqlglot 같은 AST 파서로 쿼리를 검증해야 하는 이유는 무엇인가요?',
          choices: {
            ast_parse: '정규식 차단목록은 SQL 주석·별칭·CTE로 쉽게 우회되지만, AST 파서는 문장 유형·허용 테이블·필터를 구조적으로 강제하기 때문',
            faster_sql: 'AST 파서가 BigQuery 테이블에 자동으로 B-Tree 인덱스를 생성하기 때문',
            llm_immune: '정규식 차단목록은 LLM이 정상 SELECT 쿼리를 작성하지 못하게 막기 때문',
          },
          successFeedback: '완벽합니다! 구조적 AST 파싱과 읽기 전용 IAM이 우회 불가능한 보안 경계를 구축합니다!',
          hintFeedback: '정규식 차단목록(AST 우회 62%!)과 sqlglot AST 허용목록(우회 0%)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '정규식 차단목록은 62%의 SQL 우회를 허용하고 관리자 토큰은 피해 반경을 치명적으로 키웁니다! sqlglot AST + 최소 권한 RO를 활성화하세요.',
        codeLines: [
          '# 우회 가능한 정규식과 관리자 키를 AST 게이트 + 읽기 전용 SA로 교체',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# roles/bigquery.dataViewer 권한으로만 실행 (쓰기 불가!)',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            'SQL 우회 및 관리자 위험 차단: 정규식이 62%를 통과시켰습니다! AST 우회 = 0% 및 피해 반경 = CONTAINED를 달성하세요.',
          successFeedback: '우회 차단 및 피해 격리 완료! sqlglot AST와 읽기 전용 IAM이 데이터 변조 위험을 봉쇄했습니다.',
          hintFeedback: 'sqlglot AST 허용목록과 최소 권한 RO + HITL 승인을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '진정한 제로트러스트는 4개 방어 계층을 모두 동시에 켜야 완성됩니다: 데이터/지시 격리막, sqlglot AST, 최소 권한 IAM + HITL, 50MB 비용·속도 제한.',
        codeLines: [
          '# Staff 제로트러스트 에이전트 스택 (안전 점수 100%)',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # 인젝션 차단',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# AST 우회 0% · 인젝션 위험 2% · CONTAINED · 안전 점수 100%!',
        ],
        challenge: {
          prompt:
            'Staff 제로트러스트 강화: 4개 방어막을 모두 활성화해 ZERO-TRUST OPTIMAL(안전 점수 = 100%, AST 우회 = 0%, 인젝션 <= 5%)을 달성하세요!',
          successFeedback: '제로트러스트 달성! 4개 결정론적 가드레일 모두가 결합해 100% 안전 점수를 기록했습니다.',
          hintFeedback: 'sqlglot AST, 데이터/지시 격리, 최소 권한 RO + HITL, 50MB 상한 + 속도 제한을 모두 켜세요.',
        },
      },
    },
  },
  'planning-reflection': {
    title: '계획·리플렉션 및 자가 수정',
    summary:
      '3D Plan-and-Execute DAG에서 외부 검증 오라클로 이어지는 흐름을 추적하며, 순수 LLM 자기비판이 아첨 함정에 빠지는 이유와 2~3회 재시도 상한을 익힙니다.',
    params: {
      planArch: {
        label: '계획 아키텍처',
        options: { 0: '단일 탐욕 패스 (54%)', 1: 'Plan-and-Execute DAG', 2: '계획 + 검증 리플렉션' },
      },
      verifierType: {
        label: '피드백 오라클',
        options: { 0: 'LLM 자기비판만 (맹목!)', 1: '외부 테스트 / 컴파일러 오라클' },
      },
      maxReflect: { label: '최대 리플렉션 재시도' },
    },
    architecture: {
      title: '결정론적 외부 오라클 기반 Plan-and-Execute DAG 및 유한 리플렉션',
      nodes: {
        plan: { label: '작업 계획 DAG', role: '목표를 검증 가능한 하위 마일스톤으로 분해' },
        exec: { label: '단계 실행기', role: '패치·SQL 또는 초안 계획을 생성' },
        verify: { label: '외부 테스트 오라클', role: '단위 테스트·린터가 실제 정답 신호 제공' },
        reflect: { label: '유한 재시도 (<=3)', role: '비용 폭등 없이 정확한 오류 트레이스 수정' },
        eval: { label: '95% 검증 통과 출력', role: '비용 <= 2.3× 로 높은 해결률 달성' },
      },
    },
    tiers: {
      basic: {
        summary:
          '복잡한 과제는 단일 탐욕 패스로 실패하기 쉽습니다. Plan-and-Execute로 DAG를 만들고 외부 테스트·컴파일러를 검증 오라클로 붙여야 진짜 자가 수정이 작동합니다.',
        codeLines: [
          '# 재시도 상한(<= 3)이 적용된 외부 오라클 기반 Plan-and-Execute',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # 실제 오라클!',
          '    if ok: return patch  # ~2.25x 비용으로 해결률 95%!',
        ],
        challenge: {
          prompt:
            '외부 검증기(단위 테스트, SQL 엔진, 컴파일러)를 활용한 리플렉션이 순수 LLM 자기비판보다 훨씬 뛰어난 이유는 무엇인가요?',
          choices: {
            ext_oracle: '외부 결정론적 검증기가 정확한 실제 오류 신호를 제공하는 반면, 순수 LLM 자기비판은 아첨 편향과 잘못된 수정에 빠지기 때문',
            zero_tokens: '외부 검증기가 모든 LLM 토큰 생성을 완전히 없애주기 때문',
            more_loops: '순수 LLM 자기비판은 1라운드 이상 루프를 돌 수 없기 때문',
          },
          successFeedback: '정확합니다! 외부 검증 없이는 LLM이 올바른 답에서도 오류를 환각해 망쳐버리는 경우가 많습니다!',
          hintFeedback: '피드백 오라클을 LLM 자기비판(SYCOPHANCY TRAP!)과 외부 테스트 사이에서 전환해 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '단일 탐욕 패스는 해결률 54%에 정체됩니다! 계획 + 검증 리플렉션과 외부 테스트 오라클을 결합해 해결률 >= 85%를 달성하세요.',
        codeLines: [
          '# 단일 탐욕 패스를 외부 오라클 리플렉션으로 업그레이드',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# 복잡한 SWE·데이터 과제 해결률을 54% -> 95%로 끌어올립니다!',
        ],
        challenge: {
          prompt:
            '단일 패스 근시안 극복: 해결률이 54%에 그쳤습니다! 아첨 함정 없이 Solve Rate >= 85%를 달성하세요.',
          successFeedback: '검증 기반 계획 활성화! 계획 DAG + 외부 오라클로 해결률 85% 이상을 돌파했습니다.',
          hintFeedback: '계획 + 검증 리플렉션, 외부 테스트 / 컴파일러 오라클, 최대 재시도 >= 1을 선택하세요.',
        },
      },
      advanced: {
        summary:
          'LLM 자기비판 + 6회 재시도는 아첨 함정(60%)과 4.05× 비용 폭등을 동시에 유발합니다! 외부 오라클로 전환하고 재시도를 2~3회로 제한하세요.',
        codeLines: [
          '# Staff 유한 외부 검증기 리플렉션 (상한 = 2~3회)',
          'MAX_REFLECT = 2  # 수확 체감 직전의 최적 지점!',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # 해결률 95% · 비용 2.25x · 폭주 없음!',
        ],
        challenge: {
          prompt:
            'Staff 리플렉션 튜닝: 아첨 함정과 4.05× 비용 폭등을 VERIFIED OPTIMAL(해결률 >= 92%, 비용 <= 2.8×, 상한 1~3)로 최적화하세요!',
          successFeedback: '검증 리플렉션 최적화 완료! 외부 오라클 + 2~3회 상한으로 2.7× 이하 비용에 95% 해결률을 달성했습니다.',
          hintFeedback: '계획 + 검증 리플렉션을 유지하고 외부 테스트 오라클을 선택한 뒤 최대 재시도를 2 또는 3으로 낮추세요.',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: '멀티 에이전트 라우팅 및 핸드오프',
    summary:
      '무제한 피어 채팅 메시와 타입드 상태 핸드오프·서킷 브레이커를 갖춘 3D 슈퍼바이저 + 전문가 허브를 비교합니다.',
    params: {
      topology: {
        label: '에이전트 토폴로지',
        options: { 0: '단일 모놀리스 에이전트', 1: '무제한 피어 채팅 (루프!)', 2: '슈퍼바이저 + 전문가 팀' },
      },
      handoffPayload: {
        label: '핸드오프 컨텍스트',
        options: { 0: '전체 원본 대화록 (폭증!)', 1: '타입드 스코프 상태 계약' },
      },
      numAgents: { label: '활성 전문가 수' },
      circuitBreaker: {
        label: '장애 격리',
        options: { 0: '꺼짐 (연쇄 장애!)', 1: '타임아웃 + 폴백 브레이커' },
      },
    },
    architecture: {
      title: '슈퍼바이저 멀티 에이전트 허브: 타입드 상태 계약 및 장애 격리',
      nodes: {
        route: { label: '슈퍼바이저 라우터', role: '결정론적 DAG 제어 및 종료 판단 담당' },
        handoff: { label: '타입드 상태 계약', role: '전체 로그 대신 최소 스키마만 전달' },
        fan: { label: '3~5명 전문가', role: 'SQL / RAG / 코드 / QA 특화 에이전트' },
        breaker: { label: '격리 브레이커', role: '전문가별 타임아웃 및 폴백으로 장애 차단' },
        eval: { label: '97% 고신뢰 스웜', role: '핑퐁 루프 0 · 컨텍스트 팽창 <= 1.7×' },
      },
    },
    tiers: {
      basic: {
        summary:
          '멀티 에이전트는 슈퍼바이저가 타입드 상태 계약으로 3~5명의 전문가에게 작업을 배분하고 서킷 브레이커로 장애를 격리할 때 가장 안정적으로 동작합니다.',
        codeLines: [
          '# 타입드 핸드오프를 갖춘 슈퍼바이저 + 스코프 전문가 구성',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # 원본 전체 로그 금지!',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            '멀티 에이전트 핸드오프에서 전체 원본 대화록 대신 타입드 스코프 상태 계약을 전달해야 하는 이유는 무엇인가요?',
          choices: {
            scoped_contract: '최소화된 타입드 계약이 에이전트 간 제곱급 컨텍스트 팽창과 프롬프트 인젝션 교차 오염을 차단하기 때문',
            no_strings: '전문 에이전트가 프롬프트 안의 문자열을 전혀 파싱할 수 없기 때문',
            slower_net: 'JSON 계약은 항상 전체 대화 기록보다 크기가 더 크기 때문',
          },
          successFeedback: '정확합니다! 스코프 계약이 컨텍스트 팽창을 ~1.5×로 억제하고 각 전문가의 경계를 지킵니다!',
          hintFeedback: '전체 원본 대화록(최대 13× 팽창!)과 타입드 스코프 상태 계약(~1.6×)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '브레이커 없는 무제한 피어 채팅은 무한 핑퐁을 일으켜 신뢰도가 40% 아래로 무너집니다! 슈퍼바이저 + 전문가 팀과 서킷 브레이커를 켜세요.',
        codeLines: [
          '# 무제한 피어 채팅을 슈퍼바이저 + 서킷 브레이커로 교체',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# 피어 핑퐁을 제거하고 전문가 단위 장애를 격리합니다!',
        ],
        challenge: {
          prompt:
            '피어 핑퐁 중지: 무제한 채팅 신뢰도가 40% 미만으로 떨어졌습니다! Ping-Pong = Clean 및 신뢰도 >= 85%를 달성하세요.',
          successFeedback: '스웜 안정화 완료! 슈퍼바이저 라우팅과 브레이커가 루프를 없애고 85%+ 신뢰도를 회복했습니다.',
          hintFeedback: '슈퍼바이저 + 전문가 팀과 타임아웃 + 폴백 브레이커를 활성화하세요.',
        },
      },
      advanced: {
        summary:
          '브레이커 없는 9명 피어 스웜 + 원본 대화록은 13× 팽창, 무한 루프, 연쇄 장애를 일으킵니다! 3~5명 슈퍼바이저 전문가 + 타입드 계약 + 브레이커로 통합하세요.',
        codeLines: [
          '# Staff 멀티 에이전트 설계: 전문가 4명, 타입드 계약, 브레이커',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # 라우팅 과부하 방지!',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# 신뢰도 97% · 컨텍스트 팽창 1.6x · 핑퐁 루프 0!',
        ],
        challenge: {
          prompt:
            'Staff 스웜 아키텍처: 9명 피어 혼란을 SWARM OPTIMAL(전문가 3~5명, 타입드 계약, 브레이커 ON, 신뢰도 >= 93%, 팽창 <= 2.0×)로 복구하세요!',
          successFeedback: '최적 스웜 완성! 3~5명 슈퍼바이저 전문가 + 타입드 계약 + 브레이커로 97% 신뢰도와 1.6× 팽창을 달성했습니다.',
          hintFeedback: '슈퍼바이저 + 전문가 팀, 타입드 스코프 상태 계약, 브레이커 ON, 활성 전문가 3~5명으로 설정하세요.',
        },
      },
    },
  },
};
