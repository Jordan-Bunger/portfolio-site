export default {
  'react-loops': {
    title: 'ReAct推論・アクションループ',
    summary:
      '3DのThought → Action → Observationリングを観察し、ツールエラー時に無制限ループが暴走する様子と、ステップ予算＋観測トリミングによる安全な収束を学びます。',
    params: {
      loopMode: {
        label: 'エージェントループ方針',
        options: { 0: 'ゼロショット（ツールなし）', 1: '無制限ReAct（暴走危険！）', 2: '予算付きReAct + 停止ガード' },
      },
      maxSteps: { label: '最大ステップ予算' },
      toolErrorRetry: {
        label: 'ツールエラー処理',
        options: { 0: '盲目的リトライ（スピン！）', 1: '構造化エラー + バックオフ' },
      },
      obsTruncate: {
        label: '観測ペイロード',
        options: { 0: '生の40KBツールダンプ', 1: 'スキーマ要約トリミング' },
      },
    },
    architecture: {
      title: '予算付きReActサイクル：Thought → Action → 観測トリム → 停止ガード',
      nodes: {
        thought: { label: '推論Thought', role: '目標を分解し次のツール呼び出しを選択' },
        act: { label: '境界付きツール実行', role: 'API / SQL / 検索を決定論的に実行' },
        obs: { label: 'トリミング済み観測', role: 'ペイロード長を制限しトークン膨張を防止' },
        guard: { label: 'ループ・エラーガード', role: 'max_steps <= 8 とバックオフを強制' },
        eval: { label: '97%根拠付き完了', role: '約4ステップ・5.6Kトークンで正常終了' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReActは明示的な思考（Thought）、ツール実行（Action）、ライブ結果（Observation）を交互に織り交ぜ、各推論ステップを実データに根拠づけます。',
        codeLines: [
          '# 観測トリミング付きの予算制限ReActエージェントループ',
          'for step in range(max_steps):  # ハード上限 <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            '多段階の運用タスクにおいて、ReActループが単発のゼロショットプロンプトを大きく上回る理由は何ですか？',
          choices: {
            interleave: 'Thought → ツール実行 → Observationを交互に行うことで、各推論を記憶任せではなく最新の事実データに根拠づけられるから',
            skip_llm: 'ReActループはLLMを完全にバイパスし、すべての分岐をハードコードするから',
            infinite: 'ReActループは停止条件やステップ予算を一切必要としないから',
          },
          successFeedback: '正解です！ライブのツール観測が各推論ステップを検証済みの事実に結びつけます！',
          hintFeedback: 'ゼロショット（成功率42%）と予算付きReAct（成功率97%）を比較してみてください！',
        },
      },
      intermediate: {
        summary:
          'ゼロショットはライブツールがないため42%で頭打ちになります！構造化エラー処理付きのReActを有効にし、スピンなしで80%以上の成功率を達成しましょう。',
        codeLines: [
          '# ゼロショットから明確なエラー付き構造化ReActへ移行',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "スキーマ確認後1回だけ再試行"}',
          '# 多段階タスク成功率を42% -> 90%+へ安全に引き上げます！',
        ],
        challenge: {
          prompt:
            'ライブツールを有効化：ゼロショットは42%止まりです！ReAct＋構造化エラーで成功率 >= 80% かつ安全（スピンなし）にしてください。',
          successFeedback: '根拠付きエージェント稼働！ツール実行＋構造化エラーで成功率80%超を達成しました。',
          hintFeedback: '予算付きReAct、最大ステップ >= 4、構造化エラー + バックオフを選択してください。',
        },
      },
      advanced: {
        summary:
          '無制限ReAct＋盲目リトライ＋40KB生ダンプは20ステップ暴走し136Kトークンを消費します！予算 <= 8、構造化エラー、観測トリミングで制御しましょう。',
        codeLines: [
          '# Staff本番ReActガードレール：予算 <= 8、観測 <= 10Kトークン',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# 4ステップ・5.6Kトークン・成功率97%・暴走ゼロ！',
        ],
        challenge: {
          prompt:
            'Staff暴走対策：20ステップ暴走ループ（136K Tok）をREACT OPTIMAL（予算 <= 8、トークン <= 10K、成功率 >= 92%）へ修正してください！',
          successFeedback: '暴走ループを完全制御！予算付きReAct＋観測トリミングで5.6Kトークン・成功率97%を達成！',
          hintFeedback: '予算付きReAct、最大ステップ4〜8、構造化エラー、スキーマ要約トリミングを選択してください。',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: '構造化出力とFunction Calling',
    summary:
      '3D文法FSMゲートがサンプリング前に不正な語彙ロジットを-∞へマスクし、リトライなしで100%のJSONスキーマ準拠を保証する仕組みを可視化します。',
    params: {
      decodingMode: {
        label: 'デコーディングエンジン',
        options: { 0: 'プロンプトJSON（有効74%！）', 1: '事後Regexリトライ（2.3×）', 2: 'FSM / CFGロジットマスク' },
      },
      schemaStrict: {
        label: 'スキーマ厳格度',
        options: { 0: '緩い型（Any / 自由記述）', 1: '厳格Enum + 必須フィールド' },
      },
      toolCount: { label: 'プロンプト内ツール数' },
    },
    architecture: {
      title: '制約付きデコーディングFSMロジットマスクと決定論的ツール境界',
      nodes: {
        schema: { label: '厳格Pydanticスキーマ', role: 'Enum・型制約・ツール数 <= 12 を定義' },
        fsm: { label: 'コンパイル済み文法FSM', role: 'JSON状態を許可トークンビットマスクへ写像' },
        mask: { label: 'ロジットマスク (-∞)', role: 'Softmax前に不正構文トークンを遮断' },
        pydantic: { label: '型付き検証ゲート', role: '1パスで100%パース可能な引数を保証' },
        eval: { label: '決定論的ツール境界', role: 'ツール選択精度98%・パース失敗0%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'プロンプトでJSONを頼むだけでは約26%が破損します。制約付きデコーディングはJSONスキーマをFSMにコンパイルし、不正なトークンロジットを-∞にマスクします。',
        codeLines: [
          '# Pydantic + 厳格JSONスキーマによる制約付き構造化出力',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# FSMロジットマスクが1パスで100%有効JSONを保証！',
        ],
        challenge: {
          prompt:
            '制約付きデコーディング（Outlines / XGrammar / 厳格ツールスキーマ）が100%有効なJSONを保証できるのはなぜですか？',
          choices: {
            logits_mask: 'JSONスキーマを有限状態機械にコンパイルし、サンプリング前に不正な次トークンのロジットを-∞へマスクするから',
            retrain: 'APIリクエストのたびにLLMの重みを再学習するから',
            regex_fix: '生成後に正規表現で壊れたキーを削除して修復するから',
          },
          successFeedback: '大正解！Softmax前のマスク処理により約1.02×の低オーバーヘッドで文法完全性を強制できます！',
          hintFeedback: 'プロンプトJSON（74%）vs 事後リトライ（2.3×）vs FSM / CFGロジットマスク（100%, 1.02×）を比較してください！',
        },
      },
      intermediate: {
        summary:
          'プロンプトJSONは26%でパースに失敗し高コストなリトライを招きます！FSM / CFGロジットマスクを有効にして1パス（<= 1.1×）で100%有効化しましょう。',
        codeLines: [
          '# 壊れやすいJSONプロンプトをFSM制約デコーディングへ置換',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# 100%パース有効・約1.02xの単発オーバーヘッド！',
        ],
        challenge: {
          prompt:
            'JSONパース障害を根絶：プロンプトJSONは74%まで低下しました！JSON有効性 = 100% かつ リトライ倍率 <= 1.1× を達成してください。',
          successFeedback: '100%有効なJSONを保証！FSMマスクが1パスでパースクラッシュを解消しました。',
          hintFeedback: 'デコーディングエンジンを FSM / CFGロジットマスク に切り替えてください。',
        },
      },
      advanced: {
        summary:
          '緩い40ツールを詰め込むとツール選択精度が58%に急落し5,600スキーマトークンを浪費します！FSMマスク＋厳格Enum＋動的検索された12個以下のツールを組み合わせましょう。',
        codeLines: [
          '# Staff 動的ツール検索 + 厳格FSMデコーディング',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # <= 12を維持！',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# 100% JSON有効・98% ツール選択精度・760スキーマトークン！',
        ],
        challenge: {
          prompt:
            'Staffツール呼び出し信頼性：緩い40ツール＋プロンプトJSONを FSM GUARANTEED（有効100%、ツール精度 >= 95%、ツール数 <= 12）へ修復してください！',
          successFeedback: '決定論的ツール境界を習得！FSM＋厳格Enum＋12個以下のツールで100%有効・98%精度を達成！',
          hintFeedback: 'FSM / CFGロジットマスク、厳格Enumを選び、プロンプト内ツール数を12以下に絞ってください。',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: '短期・エピソード記憶アーキテクチャ',
    summary:
      '100ターンにわたり、3D記憶の3階層（圧縮ワーキングメモリ、忘却曲線付きエピソード検索、セマンティックプロフィール）をバランス調整します。',
    params: {
      workingMode: {
        label: 'ワーキングメモリ方針',
        options: { 0: '無限追記（オーバーフロー！）', 1: 'ローリング圧縮要約' },
      },
      episodicStore: {
        label: 'エピソードベクトルDB',
        options: { 0: 'なし（セッション健忘！）', 1: 'ベクトル検索 + 時間減衰' },
      },
      profileMemory: {
        label: 'セマンティックプロフィール',
        options: { 0: 'なし', 1: '構造化セマンティックKV' },
      },
      turns: { label: 'セッション長（ターン数）' },
    },
    architecture: {
      title: '3層認知エージェント記憶：ワーキング・エピソード・セマンティック',
      nodes: {
        working: { label: '圧縮コンテキスト', role: '古いターンを <= 22K トークンへ要約' },
        episodic: { label: 'エピソードベクトルDB', role: 'sim × exp(-λ·Δt) の忘却曲線で採点' },
        semantic: { label: 'セマンティックKV', role: '永続的なユーザー嗜好と事実を保持' },
        router: { label: 'メモリアセンブラ', role: '関連度の高い記憶だけをオンデマンド注入' },
        eval: { label: '96%想起 / 20Kゲート', role: '100ターン超でもオーバーフローゼロ' },
      },
    },
    tiers: {
      basic: {
        summary:
          '本番エージェントは記憶を3層に分離します：圧縮ワーキングメモリ（直近窓）、エピソードベクトルDB（過去の軌跡）、セマンティックプロフィール（永続事実）。',
        codeLines: [
          '# 3層エージェント記憶（Working + Episodic + Semantic）',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # コンパクトな永続事実',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# コンテキストを溢れさせずに高いクロスセッション想起を実現！',
        ],
        challenge: {
          prompt:
            '本番AIエージェントが全会話ログをプロンプトに詰め込む代わりに、ワーキング・エピソード・セマンティックの3層へ分ける理由は何ですか？',
          choices: {
            three_tiers: 'ワーキング記憶が直近対話を圧縮し、エピソード検索が類似度×鮮度で過去経験を取り出し、セマンティック記憶が永続事実を保持するから',
            no_tokens: 'LLM APIは3件を超えるメッセージのプロンプトを拒否するから',
            random_drop: 'エピソード記憶は毎ターンランダムにユーザー設定を削除するから',
          },
          successFeedback: 'その通りです！階層化により約20Kトークンの軽量プロンプトで96%の長期想起を維持できます！',
          hintFeedback: '100ターン時の無限追記（140K OVERFLOW!）とローリング圧縮要約（20.5K Tok）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '80ターンの生追記は64Kコンテキスト上限を突破（112Kトークン）します！ローリング圧縮要約を有効にして <= 32K・オーバーフローなしに抑えましょう。',
        codeLines: [
          '# コンテキストオーバーフロー修復：ローリング要約圧縮',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# 80ターン以上を約20Kトークン以内に安定保持！',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            'オーバーフロー修復：80ターン生追記が112Kトークンに到達！ターン数 >= 80 を維持したまま Working <= 32K かつオーバーフローなしにしてください。',
          successFeedback: 'オーバーフロー解消！ローリング圧縮が80ターンを約20Kトークンへ綺麗に収めました。',
          hintFeedback: 'ターン数 >= 80 を維持し、ワーキングメモリ方針を ローリング圧縮要約 に変更してください。',
        },
      },
      advanced: {
        summary:
          '100ターンアシスタントが140Kオーバーフローと22%のセッション健忘に陥っています！3層すべて（圧縮＋エピソード＋セマンティック）を有効にして MEMORY OPTIMAL にしましょう。',
        codeLines: [
          '# Staff 100ターン マルチセッション記憶エンジン',
          'working = rolling_compact(turns_100)           # 約20.5K Tok',
          'episodic = retrieve_with_forgetting_curve(q)   # 想起 +48%',
          'semantic = load_verified_user_profile(uid)     # 想起 +26%',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# Working 20.5K Tok・クロスセッション想起96%・陳腐ノイズ6%！',
        ],
        challenge: {
          prompt:
            'Staff 100ターン記憶設計：ターン数 >= 100 を維持したまま MEMORY OPTIMAL（Working <= 32K、クロスセッション想起 >= 90%）を達成してください！',
          successFeedback: '3層記憶アーキテクチャ達成！100ターンを20.5Kトークンに収めつつ96%の長期想起を実現しました。',
          hintFeedback: 'ターン数 >= 100 のまま、ローリング圧縮、エピソードベクトルDB、セマンティックKVをすべて有効にしてください。',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'AST・ポリシー・権限ガードレール',
    summary:
      '3Dゼロトラスト防御シールドを検証：突破されるSQL正規表現をsqlglot AST検証へ置き換え、プロンプトインジェクションを隔離し、最小権限IAMを強制します。',
    params: {
      sqlGuard: {
        label: 'SQL / コード検証器',
        options: { 0: 'Regexブロックリスト（62%突破！）', 1: 'sqlglot AST許可リスト' },
      },
      injectionFence: {
        label: 'インジェクション隔離柵',
        options: { 0: '生ツール出力を直接追記', 1: 'データ / 命令ロール隔離' },
      },
      permScope: {
        label: '認証スコープ',
        options: { 0: '管理者ワイルドカードトークン', 1: '最小権限RO + HITL承認' },
      },
      costCapOn: {
        label: '資源・コスト上限',
        options: { 0: '無制限バイト / 呼び出し', 1: '50MB上限 + レート制限' },
      },
    },
    architecture: {
      title: 'ゼロトラストエージェント防御：ロール隔離・sqlglot AST・最小権限・コスト上限',
      nodes: {
        fence: { label: 'データ/命令隔離柵', role: '非信頼ツール出力をデータ枠に隔離' },
        ast: { label: 'sqlglot ASTゲート', role: 'SELECT限定・許可テーブル・LIMIT強制' },
        rbac: { label: '最小権限IAM', role: '読取専用SA + 書込時は人間承認(HITL)' },
        cap: { label: '50MB & レート上限', role: '全表スキャンやDoW悪用を遮断' },
        eval: { label: '100%ゼロトラスト', role: 'AST突破率0%・影響範囲を完全封じ込め' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LLM自身の善意に安全を委ねてはいけません！本番エージェントは決定論的な境界（sqlglot AST解析、データ/命令隔離、読取専用IAM）を必ず強制します。',
        codeLines: [
          '# 決定論的 sqlglot ASTガードレール（BigQuery読取専用）',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # 正規表現突破を0%に根絶！',
        ],
        challenge: {
          prompt:
            'Text-to-SQLエージェントが正規表現キーワードブロックリストではなく、sqlglotのようなASTパーサでクエリを検証すべき理由は何ですか？',
          choices: {
            ast_parse: '正規表現はSQLコメント・別名・CTEで容易に回避される一方、ASTパーサは文種別・許可テーブル・フィルタを構造的に強制できるから',
            faster_sql: 'ASTパーサがBigQueryテーブルへ自動でB-Treeインデックスを作成するから',
            llm_immune: '正規表現ブロックリストを使うとLLMがSELECT文を書けなくなるから',
          },
          successFeedback: '完璧です！構造的AST解析＋読取専用IAMが回避不能な防御壁を作ります！',
          hintFeedback: 'Regexブロックリスト（AST突破62%！）と sqlglot AST許可リスト（突破0%）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          'Regexブロックリストは62%のSQL突破を許し、管理者トークンは被害半径を致命的に広げます！sqlglot AST＋最小権限ROを有効にしましょう。',
        codeLines: [
          '# 回避されるRegexと管理者鍵を ASTゲート + 読取専用SAへ置換',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# roles/bigquery.dataViewer 下でのみ実行（書き込み不能！）',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            'SQL突破と管理者リスクを封鎖：Regexが62%を通過させました！AST突破 = 0% かつ 被害半径 = CONTAINED にしてください。',
          successFeedback: '突破口を封鎖し影響範囲を隔離！sqlglot AST＋読取専用IAMが破壊操作を完全に防ぎました。',
          hintFeedback: 'sqlglot AST許可リスト と 最小権限RO + HITL承認 を選択してください。',
        },
      },
      advanced: {
        summary:
          '真のゼロトラストには4層すべての同時有効化が必要です：データ/命令隔離柵、sqlglot AST、最小権限IAM + HITL、50MBコスト＆レート制限。',
        codeLines: [
          '# Staff ゼロトラスト・エージェントスタック（安全性100%）',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # インジェクション遮断',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# AST突破0%・インジェクション2%・CONTAINED・安全性100%！',
        ],
        challenge: {
          prompt:
            'Staffゼロトラスト強化：4つの防御層をすべて有効化し、ZERO-TRUST OPTIMAL（安全性 = 100%、AST突破 = 0%、注入リスク <= 5%）を達成してください！',
          successFeedback: 'ゼロトラスト完成！4つの決定論的ガードレールすべてが100%の安全スコアを達成しました。',
          hintFeedback: 'sqlglot AST、データ/命令隔離、最小権限RO + HITL、50MB上限 + レート制限をすべて有効にしてください。',
        },
      },
    },
  },
  'planning-reflection': {
    title: '計画・リフレクションと自己修正',
    summary:
      '3DのPlan-and-Execute DAGから外部検証オラクルへの流れを追い、純粋なLLM自己批評が迎合バイアスで破綻する理由と2〜3回の最適リトライ上限を学びます。',
    params: {
      planArch: {
        label: '計画アーキテクチャ',
        options: { 0: '単発貪欲実行（54%）', 1: 'Plan-and-Execute DAG', 2: '計画 + 検証リフレクション' },
      },
      verifierType: {
        label: 'フィードバックオラクル',
        options: { 0: 'LLM自己批評のみ（盲目！）', 1: '外部テスト / コンパイラオラクル' },
      },
      maxReflect: { label: '最大リフレクション回数' },
    },
    architecture: {
      title: '決定論的外部オラクル駆動のPlan-and-Execute DAGと有界リフレクション',
      nodes: {
        plan: { label: 'タスク計画DAG', role: '目標を検証可能な小タスクへ分解' },
        exec: { label: 'ステップ実行器', role: 'パッチ・SQL・計画案を生成' },
        verify: { label: '外部テストオラクル', role: '単体テストやリンタが正解シグナルを返却' },
        reflect: { label: '有界リトライ (<=3)', role: 'コスト暴騰を抑えつつ正確なトレースを修正' },
        eval: { label: '95%検証済み出力', role: 'コスト <= 2.3× で高い解決率を実現' },
      },
    },
    tiers: {
      basic: {
        summary:
          '複雑タスクは単発実行では破綻します。Plan-and-ExecuteでDAGを組み立て、外部テストやコンパイラを検証オラクルに据えることで本物の自己修正が可能になります。',
        codeLines: [
          '# リトライ上限付き（<= 3）の外部オラクル駆動Plan-and-Execute',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # 真のオラクル！',
          '    if ok: return patch  # 約2.25xコストで解決率95%！',
        ],
        challenge: {
          prompt:
            '外部検証器（単体テスト・SQLエンジン・コンパイラ）付きのリフレクションが、純粋なLLM自己批評を大きく上回る理由は何ですか？',
          choices: {
            ext_oracle: '外部の決定論的検証器が正確な正解エラー信号を返す一方、純粋なLLM自己批評は迎合バイアスや誤った書き換えに陥りやすいから',
            zero_tokens: '外部検証器を使うとLLMのトークン生成が完全に不要になるから',
            more_loops: '純粋なLLM自己批評は1回より多くループできないから',
          },
          successFeedback: '正解です！外部接地がなければLLMは正しい解答まで「間違い」と幻覚して壊してしまいます！',
          hintFeedback: 'フィードバックオラクルを LLM自己批評（SYCOPHANCY TRAP!）と外部テストで切り替えて比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '単発貪欲実行は解決率54%で頭打ちです！計画 + 検証リフレクションと外部テストオラクルを組み合わせて >= 85% へ引き上げましょう。',
        codeLines: [
          '# 単発貪欲実行を外部オラクル付きリフレクションへアップグレード',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# 複雑なSWE/データ課題の解決率を54% -> 95%へ飛躍！',
        ],
        challenge: {
          prompt:
            '単発実行の近視眼を解消：解決率54%から、迎合罠なしで Solve Rate >= 85% を達成してください。',
          successFeedback: '検証付き計画が稼働！計画DAG＋外部オラクルで解決率85%超を達成しました。',
          hintFeedback: '計画 + 検証リフレクション、外部テスト / コンパイラオラクル、最大リフレクション >= 1 を選択してください。',
        },
      },
      advanced: {
        summary:
          'LLM自己批評＋6回リトライは迎合罠（60%）とコスト暴騰（4.05×）の両方を引き起こします！外部オラクルへ切り替え、上限を2〜3回に制限しましょう。',
        codeLines: [
          '# Staff 有界外部オラクル・リフレクション（上限 = 2〜3回）',
          'MAX_REFLECT = 2  # 収穫逓減の手前にあるスイートスポット！',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # 解決率95%・コスト2.25x・暴走なし！',
        ],
        challenge: {
          prompt:
            'Staffリフレクション調整：迎合罠と4.05×コスト暴騰を VERIFIED OPTIMAL（解決率 >= 92%、コスト <= 2.8×、上限1〜3）へ改善してください！',
          successFeedback: '検証リフレクション最適化完了！外部オラクル＋2〜3回上限でコスト2.7×以下・解決率95%を達成しました。',
          hintFeedback: '計画 + 検証リフレクションを維持し、外部テストオラクルを選び、最大リフレクションを2または3に下げてください。',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: 'マルチエージェントルーティングとハンドオフ',
    summary:
      '無制限のピアチャット網と、型付き状態ハンドオフ＋サーキットブレーカーを備えた3Dスーパーバイザー＆専門エージェントハブを比較します。',
    params: {
      topology: {
        label: 'エージェント構成',
        options: { 0: '単一モノリスエージェント', 1: '無制限ピアチャット（ループ！）', 2: 'スーパーバイザー + 専門家群' },
      },
      handoffPayload: {
        label: 'ハンドオフ文脈',
        options: { 0: '生の全会話ログ（膨張！）', 1: '型付きスコープ状態契約' },
      },
      numAgents: { label: '稼働専門エージェント数' },
      circuitBreaker: {
        label: '障害封じ込め',
        options: { 0: 'オフ（連鎖障害！）', 1: 'タイムアウト + フォールバック' },
      },
    },
    architecture: {
      title: 'スーパーバイザー型マルチエージェントハブ：型付き契約と障害分離',
      nodes: {
        route: { label: 'スーパーバイザー', role: '決定論的なDAG遷移と終了判定を統括' },
        handoff: { label: '型付き状態契約', role: '全ログではなく最小スキーマのみ受け渡し' },
        fan: { label: '3〜5名の専門家', role: 'SQL / RAG / Code / QA の特化エージェント' },
        breaker: { label: '分離ブレーカー', role: '各専門家にタイムアウトとフォールバック設定' },
        eval: { label: '97%高信頼スウォーム', role: 'ピンポンゼロ・コンテキスト膨張 <= 1.7×' },
      },
    },
    tiers: {
      basic: {
        summary:
          'マルチエージェントは、スーパーバイザーが型付き状態契約で3〜5名の専門家へ割り振り、サーキットブレーカーで障害を分離するとき最も高い信頼性を発揮します。',
        codeLines: [
          '# 型付きハンドオフを備えたスーパーバイザー + 専門エージェント構成',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # 生の全ログは渡さない！',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            'マルチエージェントのハンドオフで、生の全会話ログではなく型付きスコープ状態契約を渡すべき理由は何ですか？',
          choices: {
            scoped_contract: '最小限の型付き契約により、エージェント間の二乗的なコンテキスト膨張とプロンプトインジェクションの汚染拡大を防げるから',
            no_strings: '専門エージェントはプロンプト内の文字列を一切パースできないから',
            slower_net: 'JSON契約は必ず全会話ログよりもサイズが大きくなるから',
          },
          successFeedback: '大正解！スコープ契約が文脈膨張を約1.5×に抑え、各専門家の安全境界を守ります！',
          hintFeedback: '生の全会話ログ（最大13×膨張！）と型付きスコープ状態契約（約1.6×）を比較してみてください！',
        },
      },
      intermediate: {
        summary:
          'ブレーカーなしの無制限ピアチャットは無限ピンポンを起こし信頼性が40%未満に墜落します！スーパーバイザー＋専門家群とサーキットブレーカーを有効にしましょう。',
        codeLines: [
          '# 無制限ピアチャットをスーパーバイザー + ブレーカーへ置換',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# ピア間ピンポンを根絶し専門家の障害を局所化！',
        ],
        challenge: {
          prompt:
            'ピアピンポン停止：無制限チャットが信頼性40%未満に低下！Ping-Pong = Clean かつ 信頼性 >= 85% を達成してください。',
          successFeedback: 'スウォーム安定化！スーパーバイザー制御＋ブレーカーがループを解消し信頼性85%超を達成しました。',
          hintFeedback: 'スーパーバイザー + 専門家群 と タイムアウト + フォールバック を有効にしてください。',
        },
      },
      advanced: {
        summary:
          'ブレーカーなしの9エージェント・生ログ・ピア網は13×膨張、無限ループ、連鎖障害を引き起こします！3〜5名のスーパーバイザー専門家＋型付き契約＋ブレーカーへ統合しましょう。',
        codeLines: [
          '# Staff マルチエージェント構成：専門家4名・型付き契約・ブレーカー',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # ルーティング過密を防止！',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# 信頼性97%・コンテキスト膨張1.6x・ピンポンゼロ！',
        ],
        challenge: {
          prompt:
            'Staffスウォーム設計：9体ピア混乱を SWARM OPTIMAL（専門家3〜5名、型付き契約、ブレーカーON、信頼性 >= 93%、膨張 <= 2.0×）へ修正してください！',
          successFeedback: '最適スウォーム達成！3〜5名のスーパーバイザー構成＋型付き契約＋ブレーカーで97%信頼性・1.6×膨張を実現！',
          hintFeedback: 'スーパーバイザー + 専門家群、型付きスコープ状態契約、ブレーカーON、稼働専門家3〜5名に設定してください。',
        },
      },
    },
  },
};
