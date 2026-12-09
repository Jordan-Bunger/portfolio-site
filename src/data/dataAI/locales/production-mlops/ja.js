export default {
  'eval-harnesses': {
    title: 'オフライン＆オンライン評価ハーネス',
    summary:
      '3Dで回帰防止シールドを構築：バージョン管理されたゴールデンセット、決定論的アサーション、シンプソンのパラドックスを防ぐスライス下限、およびブロック型CIゲート。',
    params: {
      evalMode: {
        label: '評価カバレッジ',
        options: { 0: 'アドホック目視確認（盲目！）', 1: '全体平均のみ（スライス不具合！）', 2: 'ゴールデンスイート＋スライス下限' },
      },
      ciGate: {
        label: 'CIリリースゲート',
        options: { 0: '参考表示のみ（非ブロック）', 1: 'ブロック型PRゲート' },
      },
      onlineSamplePct: { label: 'オンライン抽出 → ゴールデン (%)' },
      determChecks: {
        label: '決定論的アサーション',
        options: { 0: 'オフ（曖昧スコアのみ）', 1: 'JSON/SQL/引用の厳密検証' },
      },
    },
    architecture: {
      title: '評価フライホイール：ゴールデンスイート → 決定論チェック → スライス下限 → CIゲート → オンライン還流',
      nodes: {
        golden: { label: 'ゴールデンセット', role: 'スライス別のバージョン管理済み回帰例' },
        assert: { label: 'コード検証', role: 'JSONスキーマ・SQL AST・厳密引用チェック' },
        slice: { label: 'スライス下限', role: 'シンプソンのパラドックスによる劣化を遮断' },
        ci: { label: 'ブロックCI', role: '破損プロンプトのマージを自動阻止' },
        online: { label: 'オンライン還流', role: '本番失敗例をゴールデンセットへ昇格' },
      },
    },
    tiers: {
      basic: {
        summary:
          '全体平均が91%でも、SQLツールや非英語クエリなど重要スライスで34%まで暴落するシンプソンのパラドックスが頻発します。スライス単位の下限検証が不可欠です。',
        codeLines: [
          '# シンプソンのパラドックスを防ぐスライス別評価ハーネス',
          'overall = mean(scores)                    # 全体91%は一見良好...',
          'by_slice = group_by_slice(scores)         # SQLスライスは34%に暴落！',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# ブロック型CIゲートがマージ前に回帰を確実に遮断します！',
        ],
        challenge: {
          prompt:
            'オフラインベンチマークの全体平均が高いだけでは、プロンプト更新を安全に本番公開できないのはなぜですか？',
          choices: {
            slice_gate: '全体平均は重要スライスでの急落（シンプソンのパラドックス）を隠すため、スライス別下限・決定論チェック・ブロック型CIゲートが必要だから',
            vibe_only: '手動のアドホック目視チェックの方が自動回帰スイートよりあらゆる劣化を速く見つけられるから',
            skip_ci: 'CI品質ゲートは全ユーザーへ100%公開した後にのみ実行すべきだから',
          },
          successFeedback: '正解です！スライス下限＋決定論チェック＋ブロック型CIゲートが静かな回帰を未然に防ぎます！',
          hintFeedback: '3D画面で「全体平均のみ」と「ゴールデンスイート＋スライス下限」の柱の高さを比較しましょう！',
        },
      },
      intermediate: {
        summary:
          'CIゲートなしの全体平均評価では42%もの回帰が本番へ流出しました！スライス別下限・決定論的アサーション・ブロック型PRゲートを有効化してください。',
        codeLines: [
          '# スライス下限と決定論的アサーションを有効化',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            '静かなスライス劣化を遮断：ゴールデンスイート＋スライス下限、決定論チェック、ブロックCIを有効化（捕捉率 >= 90%）。',
          successFeedback: 'CIシールド起動！決定論チェックとスライス下限で90%以上の回帰を捕捉しました。',
          hintFeedback: '評価カバレッジをゴールデンスイート＋スライス下限にし、決定論的アサーションとブロック型PRゲートをオンにしてください。',
        },
      },
      advanced: {
        summary:
          '完全なフライホイールを構築：ゴールデンスイート＋スライス下限、決定論チェック、ブロック型CIゲート、さらに4%以上のオンライン抽出を組み合わせましょう（EVAL OPTIMAL）。',
        codeLines: [
          '# Staff オフライン＋オンライン評価フライホイール',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# わずか3.8分のPRチェックで99%の回帰捕捉率を達成！',
        ],
        challenge: {
          prompt:
            'Staff評価フライホイール：EVAL OPTIMAL（捕捉率 >= 95%、オンライン抽出 >= 4%、スライス劣化ゼロ）を達成してください！',
          successFeedback: '完璧な評価フライホイールです！オフラインスライス・決定論検証・CIゲート・オンライン還流が連携しました！',
          hintFeedback: 'ゴールデンスイート＋スライス下限、決定論的アサーション、ブロック型PRゲート、オンライン抽出 >= 4%を設定してください。',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM-as-a-Judgeとルーブリック較正',
    summary:
      '3D天秤でLLM審査員のバイアスを除去：基準明示の0/1/2ルーブリック、A/B順序入替、判定前CoT批評、および人間専門家200件とのCohen κ較正。',
    params: {
      rubricDesign: {
        label: 'ルーブリック設計',
        options: { 0: '曖昧な1〜10点（高ノイズ！）', 1: '明示基準0/1/2 Pass/Failルーブリック' },
      },
      posSwap: {
        label: 'A/B位置スワップ',
        options: { 0: 'オフ（34%位置バイアス！）', 1: 'オン（(A,B)と(B,A)を照合）' },
      },
      cotFirst: {
        label: '判定前CoT批評',
        options: { 0: 'スコア先出し（後付け正当化！）', 1: '根拠批評 → 最終判定の順' },
      },
      humanCalib: {
        label: '人間専門家較正',
        options: { 0: '未較正', 1: '専門家200件でCohen κ検証' },
      },
    },
    architecture: {
      title: '較正済みLLM審査員：明示ルーブリック → (A,B)/(B,A)スワップ → CoT批評 → Cohen κゲート',
      nodes: {
        rubric: { label: '0/1/2基準', role: '冗長バイアスを抑える具体的採点規準' },
        swap: { label: '位置スワップ', role: '34%の初頭位置バイアスを打ち消す' },
        cot: { label: 'CoT批評先行', role: '判定トークン出力前に証拠を抽出' },
        calib: { label: 'Cohen κ較正', role: 'ドメイン専門家との一致度を検証' },
        eval: { label: '審査判定', role: 'κ >= 0.85・位置バイアス <= 2%' },
      },
    },
    tiers: {
      basic: {
        summary:
          '素朴なLLM審査員は先頭回答Aを34%有利にし（位置バイアス）、長文回答を+29%過大評価します（冗長バイアス）。位置入替とCohen κ測定が必須です。',
        codeLines: [
          '# 位置スワップ＆CoT先行でバイアスを除去したLLM-as-a-Judge',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # 位置バイアスを無効化！',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # 人間専門家との高い一致度を実証！',
        ],
        challenge: {
          prompt:
            'LLM-as-a-Judgeの位置バイアス・冗長バイアス・静かなズレを確実に防ぐ構成はどれですか？',
          choices: {
            debias_kappa: '明示基準0/1/2ルーブリック、(A,B)/(B,A)位置スワップ、判定前CoT批評、および専門家ラベルに対するCohen κ較正の組み合わせ',
            scale_100: '根拠出力なしの1〜100点自由採点と固定順序(A, B)での1回判定',
            same_model: '人間参照なしで同一モデルに自身の回答を自己採点させる方式',
          },
          successFeedback: '大正解！スワップ＋明示基準＋CoT先行＋Cohen κで信頼できる自動審査員が完成します！',
          hintFeedback: '位置スワップをオフにしたときの3D天秤の傾きを確認しましょう！',
        },
      },
      intermediate: {
        summary:
          '曖昧な1〜10点と固定順序ではCohen κが0.24へ低下し34%の位置バイアスが発生！明示基準0/1/2ルーブリックとA/B位置スワップを有効化してください。',
        codeLines: [
          '# 位置バイアスと採点ノイズを削減',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# 天秤が水平に安定し、位置バイアスが34%→2%へ激減！',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            '天秤を水平化：位置バイアスを <= 5% に抑え、Cohen κ >= 0.60 を達成してください。',
          successFeedback: '素晴らしい！明示ルーブリックと位置スワップで天秤が均衡を取り戻しました。',
          hintFeedback: '明示基準0/1/2 Pass/FailルーブリックとA/B位置スワップをオンにしてください。',
        },
      },
      advanced: {
        summary:
          '本番LLM審査員を完全較正：明示ルーブリック・A/Bスワップ・判定前CoT批評・専門家200件Cohen κ較正をすべて有効化してください（JUDGE CALIBRATED）。',
        codeLines: [
          '# Staff 完全較正LLM-as-a-Judge (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# κ = 0.91 の高精度・低バイアス自動審査を実現！',
        ],
        challenge: {
          prompt:
            'Staff審査員較正：JUDGE CALIBRATED（Cohen κ >= 0.85、位置バイアス <= 5%、冗長バイアス <= 6%）を達成してください！',
          successFeedback: '完全較正達成！Cohen κ = 0.91・位置バイアス2%で大規模AI評価に耐える審査員です！',
          hintFeedback: '明示ルーブリック、A/B位置スワップ、判定前CoT批評、人間専門家較正の4つすべてを有効化してください。',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: '特徴量ストア＆Point-in-Time結合',
    summary:
      '3D因果バリアで未来リークを遮断：ASOF Point-in-Time結合（`feature_ts <= label_ts`）、オフライン／オンライン統一レジストリ、および24時間TTL鮮度ガード。',
    params: {
      joinType: {
        label: '履歴結合タイプ',
        options: { 0: '最新値JOIN（41%未来リーク！）', 1: 'ASOF Point-in-Time JOIN（リーク0%）' },
      },
      onlineOfflineSync: {
        label: '特徴量レジストリ',
        options: { 0: '学習／推論で別実装（スキュー！）', 1: '統一特徴量ストア（Redis＋WH）' },
      },
      ttlGuard: {
        label: 'オンライン鮮度TTL',
        options: { 0: '無期限（古いゾンビ特徴量！）', 1: '24時間TTL鮮度ガード' },
      },
    },
    architecture: {
      title: '特徴量パリティ：イベントログ → ASOF PIT結合 → 統一レジストリ → オンラインRedis KV',
      nodes: {
        source: { label: 'イベントログ', role: 'event_ts付きエンティティ履歴' },
        asof: { label: 'ASOF PIT結合', role: 'feature_ts <= label_tsを強制（リーク0%）' },
        reg: { label: '統一レジストリ', role: '学習と推論で同一変換ロジックを共有' },
        online: { label: 'オンラインRedis', role: '24h TTL付きで6.5 ms P99応答' },
        eval: { label: 'パリティ関門', role: 'オフラインAUC 0.89 ≈ 本番AUC 0.89' },
      },
    },
    tiers: {
      basic: {
        summary:
          '最新の可変テーブルをそのまま結合すると未来の行動が学習データへ漏れ、オフラインAUC 0.98の幻想を生みます。ASOF PIT結合は `feature_ts <= label_ts` を厳守します。',
        codeLines: [
          '-- ASOF Point-in-Time JOINでタイムトラベル漏洩を防止',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- 未来リーク0%を保証：オフラインAUCが本番と一致！',
        ],
        challenge: {
          prompt:
            '過去ラベルに最新の可変特徴量テーブルを通常結合すると、オフラインAUCが0.98と異常に高いのに本番で崩壊するのはなぜですか？',
          choices: {
            asof_pit: 'label_ts以降の未来イベントが学習に漏洩するため。ASOF Point-in-Time結合（feature_ts <= label_ts）と統一特徴量ストアで本番一致を保つ必要がある',
            latest_join: 'SQLエンジンが通常結合時に数値カラムをランダムに丸めてしまうから',
            drop_timestamps: '学習前にすべてのタイムスタンプ列を削除すべきだから',
          },
          successFeedback: '正解！因果バリア `feature_ts <= label_ts` が未来リークを100%遮断します！',
          hintFeedback: '最新値JOIN時に3D時間バリアを逆流する赤いリーク線に注目してください！',
        },
      },
      intermediate: {
        summary:
          '最新値JOINは41%の未来データを漏洩し、別実装の推論コードが本番AUCを0.56へ落としました！ASOF PIT結合と統一特徴量ストアを有効化してください。',
        codeLines: [
          '-- 未来リークと学習／推論スキューを解消',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- 学習はASOF結合＋同一定義をオンラインRedisへ同期：',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            'リークとスキューを解消：未来リーク0%、オンラインP99 <= 10 msを達成してください。',
          successFeedback: '完璧です！ASOF PITでリークをゼロにし、統一ストアでオンラインP99を6.5 msへ短縮しました。',
          hintFeedback: 'ASOF Point-in-Time JOINと統一特徴量ストア（Redis＋WH）を選択してください。',
        },
      },
      advanced: {
        summary:
          '鮮度保証まで含めた完全パリティを実現：ASOF PIT結合、統一特徴量ストア、24時間TTL鮮度ガードをすべて有効化してください（PIT PARITY OPTIMAL、本番AUC 0.89）。',
        codeLines: [
          '-- Staff 特徴量ストア：ASOF PIT＋二重マテリアライズ＋24h TTL',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- 結果：リーク0%・スキュー0.4%・P99 6.5 ms・本番AUC 0.89！',
        ],
        challenge: {
          prompt:
            'Staff特徴量パリティ：PIT PARITY OPTIMAL（未来リーク0%、本番AUC >= 0.88、P99 <= 10 ms）を達成してください！',
          successFeedback: '完全な学習／推論パリティ達成！ゼロリーク・6.5 ms Redis・24時間鮮度保証です！',
          hintFeedback: 'ASOF Point-in-Time JOIN、統一特徴量ストア、24時間TTL鮮度ガードを有効化してください。',
        },
      },
    },
  },
  'drift-detection': {
    title: 'データ・コンセプト＆埋め込みドリフト',
    summary:
      '3D空間で静かなモデル劣化を検知：学習多様体と本番埋め込み群のズレを比較し、アラート疲れなくPSI閾値を較正してクローズドループ再学習を起動。',
    params: {
      driftMonitor: {
        label: 'ドリフト監視方式',
        options: { 0: 'オフ（30日間無検知！）', 1: 'テーブルPSIのみ', 2: 'テーブルPSI＋埋め込みシフト' },
      },
      retrainPolicy: {
        label: '再学習ポリシー',
        options: { 0: '固定90日Cron（手動）', 1: 'ドリフト連動クローズドループ' },
      },
      psiThreshold: { label: 'PSI警告閾値' },
      shiftSeverity: {
        label: '本番トラフィック変動',
        options: { 0: '軽微な季節変動', 1: '深刻なコンセプト＆プロンプト変動' },
      },
    },
    architecture: {
      title: 'ドリフト防御：本番流 → テーブルPSI → 埋め込み重心Δ → トリガー → クローズドループ再学習',
      nodes: {
        stream: { label: '本番流量', role: 'リアルタイムのテーブル＆プロンプト入力' },
        psi: { label: 'テーブルPSI', role: '閾値0.20で共変量シフトを検出' },
        embed: { label: '埋め込みシフト', role: 'ラベル到着前にコサイン距離を検知（0.5h）' },
        trigger: { label: '自動トリガー', role: '誤警報なしでラベル付け＋再学習を起動' },
        retrain: { label: '再学習ゲート', role: 'CI検証経由で精度95%以上へ回復' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ユーザー行動やプロンプトが変化するとモデル精度は静かに劣化します。テーブルPSIと埋め込み重心シフトを組み合わせれば、正解ラベル到着前にドリフトを検知できます。',
        codeLines: [
          '# テーブルPSI＋埋め込み重心コサイン距離によるドリフト検知',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # 30日→0.5時間で検知！',
          '# アラート疲れを避けつつ静かな精度崩壊を未然に防止！',
        ],
        challenge: {
          prompt:
            '正解ラベルが数週間後まで得られない本番LLMで、急激なプロンプト傾向の変化（ドリフト）を数十分以内に検知するにはどうすべきですか？',
          choices: {
            psi_embed: '較正済みテーブルPSI（約0.20）、教師なしの埋め込み重心シフト監視、および自動クローズドループ再学習を組み合わせる',
            wait_tickets: '顧客からの問い合わせ急増と90日ごとの定期カレンダー再学習を待つ',
            random_retrain: '検証ゲートなしで毎日無作為な本番ログへ上書き再学習する',
          },
          successFeedback: '正解です！埋め込み重心シフトによりラベル不要で0.5時間MTTDの即時検知が可能です！',
          hintFeedback: '3D画面で青い学習球から本番埋め込みクラスタが離れていく様子を見てください！',
        },
      },
      intermediate: {
        summary:
          '高すぎるPSI閾値（0.50）と埋め込み監視オフにより深刻なシフトを見逃しました（MTTD 720h、精度54%）！閾値を0.20へ調整しPSI＋埋め込み監視を有効化してください。',
        codeLines: [
          '# 盲目も誤報疲れも防ぐ監視閾値の較正',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# コンセプト＆プロンプトシフトを0.5時間で検知！',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            '静かな劣化を検知：アラート疲れなし（PSI閾値 0.15〜0.25）で MTTD <= 1.0時間を達成してください。',
          successFeedback: '見事です！PSI＋埋め込み監視（閾値0.20）でMTTDを0.5時間へ短縮しました！',
          hintFeedback: 'テーブルPSI＋埋め込みシフトを選び、PSI警告閾値を0.15〜0.25に設定してください。',
        },
      },
      advanced: {
        summary:
          '深刻なシフト下で完全防御ループを構築：PSI＋埋め込み監視、PSI閾値0.15〜0.25、ドリフト連動クローズドループ再学習を有効化してください（DRIFT GUARDED、精度95%）。',
        codeLines: [
          '# Staff 深刻シフト下でのクローズドループ防御',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# 0.5h MTTD・精度95%回復・誤報疲れゼロを達成！',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Staffドリフト防御：深刻なシフトを維持したまま DRIFT GUARDED（MTTD <= 1h、精度 >= 94%）を達成してください！',
          successFeedback: '完璧な防御ループです！30分でドリフトを捉え精度95%へ自動復旧しました！',
          hintFeedback: '深刻なシフトを維持し、PSI＋埋め込みシフト、クローズドループ再学習、PSI閾値0.15〜0.25を設定してください。',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: 'シャドウ・カナリア＆A/Bロールアウト',
    summary:
      '3Dトラフィック分岐器で安全なリリースを制御：影響0%のシャドウミラー、狭域カナリア段階展開、CUPED分散削減、および45秒自動ロールバック。',
    params: {
      rolloutStrategy: {
        label: 'ロールアウト戦略',
        options: { 0: 'ビッグバン100%一斉切替！', 1: 'シャドウミラー → 段階カナリア' },
      },
      autoRollback: {
        label: '自動ロールバック保護',
        options: { 0: '手動対応（40分障害！）', 1: '45秒自動ロールバック' },
      },
      cupedVariance: {
        label: 'A/B統計手法（CUPED）',
        options: { 0: '素の平均差（14日間）', 1: 'CUPED共変量調整（5日間・約3倍高速！）' },
      },
      canaryPct: { label: '初期カナリア比率 (%)' },
    },
    architecture: {
      title: '安全リリース経路：シャドウミラー → 5%カナリア → CUPED検定 → 45秒ロールバック → 昇格',
      nodes: {
        shadow: { label: 'シャドウミラー', role: 'ユーザー影響0%で実遅延と出力を検証' },
        canary: { label: '5%カナリア', role: '障害影響範囲を最小限に封じ込める' },
        cuped: { label: 'CUPED調整', role: '分散を約60%削減し検定を約3倍高速化' },
        guard: { label: '45秒ロールバック', role: '遅延・エラー悪化を自動で即時切り戻し' },
        promote: { label: '昇格ゲート', role: '統計的確証を得て100%へ安全拡大' },
      },
    },
    tiers: {
      basic: {
        summary:
          '100%ビッグバン切替は全ユーザーを即座にリスクへ晒します。シャドウミラーで実負荷を0%リスク検証し、狭域カナリア＋CUPED＋45秒自動ロールバックで段階展開しましょう。',
        codeLines: [
          '# シャドウ -> 5%カナリア -> CUPED A/B -> 45秒自動ロールバック',
          'router.mirror_shadow(candidate_v2)          # 影響範囲0%！',
          'router.set_canary_weight(0.05)              # 最大5%に限定',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # 3倍速く有意差判定！',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# 最小リスクと最高開発速度を両立する本番リリース！',
        ],
        challenge: {
          prompt:
            '成熟したMLチームが100%公開前にシャドウミラー・狭域カナリア・CUPED・自動ロールバックを組み合わせるのはなぜですか？',
          choices: {
            shadow_canary: 'シャドウが0%リスクで実負荷を検証し、狭域カナリア＋45秒ロールバックが影響範囲を抑え、CUPEDがA/B検定を約3倍高速化するから',
            big_bang: '100%ビッグバン展開は計測不要でモデル不具合を自動修復できるから',
            skip_metrics: 'オフライン評価指標だけで本番レイテンシとユーザー行動を100%予測できるから',
          },
          successFeedback: '正解！シャドウ＋5%カナリア＋CUPED＋45秒ロールバックが速度と安全を両立させます！',
          hintFeedback: '3D画面でビッグバン100%とシャドウ／カナリア3分岐パイプの違いを確認しましょう！',
        },
      },
      intermediate: {
        summary:
          '自動ロールバックなしのビッグバン切替は影響範囲100%・復旧40分です！シャドウ → カナリア <= 10% と45秒自動ロールバックへ切り替えましょう。',
        codeLines: [
          '# 影響範囲を100%から10%以下へ圧縮',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# 45秒自動ガードレールがユーザーを常時保護！',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            '影響範囲を制御：ブラスト半径 <= 10%、ロールバック時間 <= 60秒を達成してください。',
          successFeedback: '安全網完成！シャドウ＋10%以下カナリア＋45秒自動ロールバックで障害を封じ込めました。',
          hintFeedback: 'シャドウミラー→段階カナリア、45秒自動ロールバックを有効にし、カナリアを10%以下にしてください。',
        },
      },
      advanced: {
        summary:
          '安全性と実験速度を同時最適化：シャドウ → カナリア <= 10%、45秒自動ロールバック、さらにCUPED分散削減（14日→5日）を有効化してください（ROLLOUT OPTIMAL）。',
        codeLines: [
          '# Staff リリース基盤：シャドウ＋5%カナリア＋CUPED＋45秒復旧',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# 影響5%・45秒MTTR・A/B検出力3倍高速化を達成！',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Staffリリース工学：ROLLOUT OPTIMAL（影響 <= 10%、ロールバック <= 60秒、A/B日数 <= 6日）を達成してください！',
          successFeedback: '圧巻のリリース基盤です！新モデルを3倍速く、20倍安全に展開できます！',
          hintFeedback: 'シャドウ→カナリア、45秒自動ロールバック、CUPEDを有効にし、カナリア比率 <= 10%に設定してください。',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: 'トークン予算・キャッシュ＆コスト上限',
    summary:
      '3D FinOpsシールドで50倍Denial-of-Wallet攻撃を撃退：IP別・全体クォータ、入力ターン＆出力トークン上限、さらにプレフィックスキャッシュ＋優雅な記号フォールバック。',
    params: {
      rateLimit: {
        label: 'エッジクォータ防御',
        options: { 0: '無制限公開（DoW危険！）', 1: '15回/分 IP別＋250回/日 全体上限' },
      },
      tokenBudget: {
        label: 'トークン予算制限',
        options: { 0: '履歴・出力トークン無制限', 1: '6ターン＋最大出力＋思考予算上限' },
      },
      cacheFallback: {
        label: 'キャッシュ＆代替応答',
        options: { 0: '上限到達で即HTTP 500停止', 1: 'プレフィックスキャッシュ＋記号フォールバック' },
      },
      attackSpikeX: { label: 'トラフィック／ボット急増 (倍)' },
    },
    architecture: {
      title: 'FinOps多層防御：IP/全体上限 → トークン予算 → プレフィックスキャッシュ → 記号フォールバック',
      nodes: {
        edge: { label: 'エッジ制限', role: '50倍ボット波をLLM到達前に遮断' },
        budget: { label: 'トークン予算', role: '会話ターン数と最大出力トークンを制限' },
        cache: { label: 'プレフィックス層', role: '重複クエリをほぼゼロコストで返却' },
        fallback: { label: '優雅な代替', role: '日次上限到達後も99.9%稼働を維持' },
        eval: { label: 'FinOps関門', role: '$25上限下で$4.2/日・DoW完全防御' },
      },
    },
    tiers: {
      basic: {
        summary:
          '無制限の公開LLMエンドポイントは50倍ボット攻撃で一晩に$1,900を浪費します（Denial-of-Wallet）。多層クォータ・トークン上限・記号フォールバックで費用と稼働率を守ります。',
        codeLines: [
          '# Denial-of-Wallet (DoW) を防ぐ多層FinOpsシールド',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# 50倍ボット急増下でも$4.2/日・稼働率99.9%を維持！',
        ],
        challenge: {
          prompt:
            '公開AIエンドポイントで$1,900のDenial-of-Wallet請求を防ぎつつ、上限到達時のHTTP 500停止も回避する最善策はどれですか？',
          choices: {
            layered_caps: 'エッジのIP別／全体レート制限、会話・出力トークン予算上限、プレフィックスキャッシュと優雅なオフライン記号フォールバックの組み合わせ',
            infinite_retry: 'レート制限なしでクライアント無限リトライと無制限の会話履歴を許可する構成',
            open_key: '日次上限なしでAPIキーをブラウザフロントエンドに直接埋め込む構成',
          },
          successFeedback: '大正解！多層上限＋トークン制限＋フォールバックがコストと99.9%稼働を同時に守ります！',
          hintFeedback: '無制限公開時に赤いコスト柱が金色の$25天井を突き破る様子を確認しましょう！',
        },
      },
      intermediate: {
        summary:
          '50倍ボット急増で日次費用が$1,900へ暴騰しました！エッジクォータ防御とトークン予算制限を有効化して$25上限内に抑え込んでください。',
        codeLines: [
          '# Denial-of-Walletを即座に遮断',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# 50倍急増下でも日次費用が$1,900→$4.2へ劇的に低下！',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'DoW防御：50倍攻撃を遮断し、DoW露出なし＆日次コスト <= $25 を達成してください。',
          successFeedback: '出血停止！エッジ制限とトークン予算で日次コストを$4.2へ抑え込みました。',
          hintFeedback: '15回/分 IP別＋250回/日 全体上限と6ターン＋最大出力＋思考予算上限を有効化してください。',
        },
      },
      advanced: {
        summary:
          '50倍ボット急増を維持したまま、プレフィックスキャッシュ＋記号フォールバックを加えて稼働率99.9%・$4.2/日の完全防御を達成してください（FINOPS OPTIMAL）。',
        codeLines: [
          '# Staff 50倍ボット攻撃下の完全FinOpsシールド',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# $4.2/日・稼働率99.9%・DoWリスク完全ゼロ！',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Staff FinOps強化：急増 >= 50倍を維持して FINOPS OPTIMAL（日次コスト <= $10、稼働率 >= 99.5%）を達成してください！',
          successFeedback: '完璧なFinOps防御です！50倍のボット波も$4.2/日・稼働率99.9%で完全に受け流しました！',
          hintFeedback: '急増50倍を維持し、エッジクォータ防御、トークン予算制限、キャッシュ＋記号フォールバックを有効化してください。',
        },
      },
    },
  },
};
