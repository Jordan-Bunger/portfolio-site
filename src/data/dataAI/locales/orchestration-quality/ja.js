export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'DAGスケジューリングと動的タスク',
    summary:
      '3Dでトポロジカルなファンアウト／ファンインを可視化し、Deferrable Async Sensorでワーカー枠の枯渇を解消、指数バックオフで429嵐を制御します。',
    params: {
      sensorMode: {
        label: 'センサーアーキテクチャ',
        options: { 0: 'Blocking Poke (スロット占有!)', 1: 'Deferrable Async Triggerer' },
      },
      retryBackoff: {
        label: 'リトライ戦略',
        options: { 0: '即時リトライ (集中嵐)', 1: '指数バックオフ + ジッター' },
      },
      dynamicTasks: { label: '動的タスク数' },
      workerSlots: { label: 'ワーカースロット数' },
      transientFail: {
        label: 'API障害テスト',
        options: { 0: '正常な上流API', 1: '429レート制限を発生' },
      },
    },
    architecture: {
      title: 'オーケストレーターDAGスケジューラ・Deferrable Triggerer・動的ファンアウト',
      nodes: {
        sensor: { label: 'Deferrableセンサー', role: 'ワーカー枠0占有の非同期トリガ待機' },
        mapper: { label: '動的タスクマッパー', role: '検出ファイル数に応じた実行時expand()' },
        workers: { label: 'ワーカープール枠', role: '並列上限を制御したウェーブ実行' },
        retries: { label: 'バックオフ制御器', role: '429発生時の指数リトライ＋ジッター' },
        fanin: { label: 'ファンイン集約器', role: '全動的タスク完了後のトポロジ合流' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DAGはタスク間のトポロジカル順序を保証します。Dynamic Task Mappingにより実行時にパーティションを検出し、コード変更なしでN個へ並列展開できます。',
        codeLines: [
          '# Airflow 2+ 動的タスクマッピング＋Deferrableセンサー',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # 実行時ファンアウト！',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            'ワーカー枠が16しかないクラスタで、16個のDAG実行が同時にBlocking Pokeセンサーを起動すると何が起こりますか？',
          choices: {
            deadlock: '全16個のワーカー枠が待機中センサーに占有され、クラスタがデッドロックして実タスクが一切進まない',
            autoscale: 'Pokeセンサーはチェック間隔ごとに自動でワーカー枠を解放して他タスクへ譲る',
            skip: 'スケジューラが待機センサーを自動的にスキップして下流タスクを即時実行する',
          },
          successFeedback: '正解です！待機センサーには必ずdeferrable=Trueまたはmode="reschedule"を使い枠の占有を防ぎます。',
          hintFeedback: 'センサーアーキテクチャをBlocking Pokeに切り替えてBlocked SlotsとDeadlockを確認しましょう。',
        },
      },
      intermediate: {
        summary:
          'Deferrableセンサーは待機処理を軽量な非同期Triggererループへ委譲し、100%のワーカースロットを並列計算ウェーブへ解放します。',
        codeLines: [
          '# ブロッキングPokeを軽量なDeferrableトリガへ置換',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # 待機中はワーカースロットを即座に解放！',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            'デッドロック解消：Blocking Pokeが4枠中3枠を占有し8タスクに64秒かかっています！Deadlock = NONE、Blocked = 0/4、Makespan <= 20sを達成してください。',
          successFeedback: 'デッドロックを解消しました！Deferrable Asyncが全4枠を解放し完了時間を19秒へ短縮しました。',
          hintFeedback: 'タスク数8以上のまま、センサーアーキテクチャをDeferrable Async Triggererへ変更してください。',
        },
      },
      advanced: {
        summary:
          '10個の動的タスクが同時に429レート制限へ衝突すると即時リトライがサンダリングハードを引き起こします。Deferrableと指数バックオフ＋ジッターを組み合わせます。',
        codeLines: [
          '# 耐障害ファンアウト：Deferrableセンサー＋指数バックオフ',
          '@task(retries=4, retry_delay=timedelta(seconds=5),',
          '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
          'def fetch_partner_shard(shard_id: int):',
          '    return call_rate_limited_api(shard_id)',
          'fetch_partner_shard.expand(shard_id=range(10))',
        ],
        challenge: {
          prompt:
            'スタッフ障害対応：429発生中・10タスク以上・6枠でDAG Health = HEALTHY（Blocked 0、Deadlock = NONE、Makespan <= 24s）を達成してください！',
          successFeedback: '高耐久DAGへ復旧しました！Deferrable Async＋指数バックオフで429嵐を23秒で突破しました。',
          hintFeedback: '429障害と10タスク以上を維持し、Deferrable Asyncと指数バックオフ＋ジッターを有効にしてください。',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: '冪等性とアトミックパーティションスワップ (WAP)',
    summary:
      '盲目APPENDによる重複、TRUNCATEによるゼロ行ダウンタイム、そして無停止Write-Audit-Publish (WAP) アトミックスワップを3D比較します。',
    params: {
      writePattern: {
        label: 'パブリッシュ方式',
        options: {
          0: '盲目APPEND (重複発生!)',
          1: 'TRUNCATE + INSERT (空白時間!)',
          2: 'Write-Audit-Publish (アトミック)',
        },
      },
      auditGate: {
        label: '公開前監査ゲート',
        options: { 0: '監査スキップ (危険)', 1: '品質ゲートを強制' },
      },
      rerunCount: { label: 'パイプライン再実行回数' },
      badBatch: {
        label: '破損バッチ注入',
        options: { 0: '正常データバッチ', 1: '破損Nullバッチを注入' },
      },
    },
    architecture: {
      title: 'Write-Audit-Publish (WAP) 分離ブランチ＆アトミックスワップ',
      nodes: {
        stage: { label: '隔離WAPブランチ', role: '本番から不可視の領域へパーティション書込' },
        audit: { label: '公開前監査ゲート', role: 'Null率・主キー一意性・件数を厳密検証' },
        swap: { label: 'アトミックカタログ切替', role: 'メタデータfast-forwardによる0秒切替' },
        prod: { label: '本番テーブル', role: '1.0倍冪等・ゼロ行空白なしの安定提供' },
      },
    },
    tiers: {
      basic: {
        summary:
          '冪等パイプラインは f(f(x)) = f(x) を満たします。同日の再実行を3回行っても売上行は3倍にならず常に厳密な1.0倍を維持します。',
        codeLines: [
          '-- アトミック・パーティション上書き (DuckDB / BigQuery / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- 3回再実行しても厳密に1.0倍行を保証！',
        ],
        challenge: {
          prompt:
            'BIダッシュボードに対して、アトミックパーティションスワップではなくTRUNCATE TABLE + INSERTを使うことが危険な理由は何ですか？',
          choices: {
            empty: 'TRUNCATEからINSERT完了までの空白時間にクエリが実行されると0行が返り売上$0と誤表示される',
            dupes: 'TRUNCATEを実行するとテーブル内の既存全行が自動的に2倍へ重複してしまう',
            slow: '標準SQLではTRUNCATE直後にINSERT文を実行することが文法上禁止されている',
          },
          successFeedback: '正解です！必ずステージングブランチへ書き込み、メタデータのアトミック切替で本番へ反映します。',
          hintFeedback: 'パブリッシュ方式をTRUNCATE + INSERTにしてEmpty Winが45秒になる様子を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '盲目APPENDは障害時の再実行のたびに指標を2倍・3倍へ膨張させます。WAPアトミックスワップなら何度再実行しても安全です。',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) 隔離ブランチ切替',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- 品質監査に合格した後にのみmainへアトミック切替：',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            '重複防止：盲目APPENDでの3回再実行により行数が3倍に膨張しました！3回以上の再実行でRow Mult = 1x、Empty Win = 0s、WAP SAFEを達成してください。',
          successFeedback: '完全な冪等性を実現しました！WAPにより常に1.0倍行・空白時間0秒を保証できます。',
          hintFeedback: '再実行回数3以上のまま、パブリッシュ方式をWrite-Audit-Publish (アトミック)へ変更してください。',
        },
      },
      advanced: {
        summary:
          'WAPは冪等性と品質ファイアウォールを統合します。破損Nullバッチは不可視ブランチ上で監査ゲートに遮断され本番汚染を防ぎます。',
        codeLines: [
          '-- WAP監査ゲート：スワップ前にNullと0件を強制検証',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- PASS時のみfast_forward(\'main\')を実行！',
          '-- 破損バッチは隔離ブランチに留まり本番テーブルは100%無傷',
        ],
        challenge: {
          prompt:
            'スタッフWAP防御：4回再実行中に破損Nullバッチが到達しました！空白0秒・1倍行・Prod Clean = CLEAN (WAP SAFE) を維持してください。',
          successFeedback: '本番テーブルを守り抜きました！WAP＋品質ゲートが破損バッチをゼロ停止で遮断しました。',
          hintFeedback: '破損Nullバッチ注入と再実行4回を維持し、WAPアトミックと品質ゲート強制を有効にしてください。',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: 'バックフィルとパーティション再計算',
    summary:
      '3Dパーティションカレンダーを操作し、決定的な{{ ds }}論理日付バインディングと隔離バックフィルプールで本番枯渇を防ぎます。',
    params: {
      logicalDateSafe: {
        label: '日付バインディング',
        options: { 0: 'CURRENT_DATE() (履歴破壊!)', 1: '論理日付 {{ ds }} パラメータ' },
      },
      poolIsolation: {
        label: '計算リソース隔離',
        options: { 0: '本番共有プール (危険)', 1: '専用バックフィルプール' },
      },
      backfillDays: { label: 'バックフィル日数' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: 'ウェアハウス枠数' },
    },
    architecture: {
      title: '決定的パーティション・バックフィル＆専用計算プール隔離',
      nodes: {
        calendar: { label: 'パーティション暦', role: '欠損・再計算対象の日付一覧を管理' },
        'date-bind': { label: '論理日付 {{ ds }}', role: '不変の実行対象日パラメータを注入' },
        pools: { label: '専用バックフィルプール', role: '並列上限を制御し本番BIを保護' },
        warehouse: { label: 'パーティション表', role: '日別アトミック上書きで履歴再構築' },
      },
    },
    tiers: {
      basic: {
        summary:
          'バックフィルは過去のパーティションを再計算します。すべてのパイプラインは必ず論理日付{{ ds }}でパラメータ化し、CURRENT_DATE()を使ってはいけません。',
        codeLines: [
          '# 推奨：決定的な {{ ds }} 論理日付パラメータ化',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # バックフィルSQLにCURRENT_DATE()やNOW()は絶対禁止！',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            '4月1日に1月分30日間のバックフィルを実行した際、SQLが{{ ds }}ではなくCURRENT_DATE()を参照していると何が起こりますか？',
          choices: {
            corrupt: '1月の30パーティションすべてが4月1日のデータで静かに上書きされ1か月分の履歴が破壊される',
            override: 'AirflowがSQL文字列内のCURRENT_DATE()を自動で対象日付へ書き換えてくれる',
            noop: 'データウェアハウスが過去パーティションへの書き込みを自動的にスキップする',
          },
          successFeedback: '正解です！明示的な{{ ds }}パラメータ化こそ安全なバックフィルの第一原則です。',
          hintFeedback: '日付バインディングをCURRENT_DATE()にしてHistory指標を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '本番共有プールで16並列バックフィルを無制限に流すと全枠を食い潰し本番BIが停止します。必ず専用バックフィルプールへ隔離します。',
        codeLines: [
          '# 並列制御した専用Airflowプールへバックフィルを隔離',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # 本番BIのSLAを確実に保護！',
        ],
        challenge: {
          prompt:
            'リソース枯渇を修復：CURRENT_DATE()＋共有16並列で履歴破壊と本番飢餓が発生！EXACT、PROTECTED、Duration <= 2.0hを達成してください。',
          successFeedback: '安全なバックフィルへ移行しました！{{ ds }}＋専用プールで本番を守りつつ30日分を約1.1時間で完了します。',
          hintFeedback: '論理日付{{ ds }}と専用バックフィルプールを有効にし、max_active_runs >= 4を設定してください。',
        },
      },
      advanced: {
        summary:
          '60〜90日規模のバックフィルではクラスタ枠の50%を専用プールへ割り当て、本番SLAを傷つけず1シフト内で高速キャッチアップします。',
        codeLines: [
          '# 隔離プールで並列制御した60日間CLIバックフィル',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60日 / 6隔離枠 = 10ウェーブ (約1.3時間、本番影響ゼロ)")',
          '# 冪等{{ ds }}＋隔離プール＝安全な大規模再計算',
        ],
        challenge: {
          prompt:
            'スタッフ60日キャッチアップ：60日以上・12枠以下でStatus = SAFE & FAST（EXACT、PROTECTED、Duration <= 1.5h）を達成してください！',
          successFeedback: '大規模60日バックフィルを最適設計しました！6隔離並列で本番影響ゼロのまま1.3時間で完了します。',
          hintFeedback: '60日以上・12枠を維持し、{{ ds }}＋専用プール＋max_active_runs >= 6に設定してください。',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: 'データコントラクトとスキーマ進化',
    summary:
      '3D互換性グリッドとCIゲートでスキーマ変更を検証し、BACKWARD／FULL_TRANSITIVEルールが破壊的変更をマージ前に阻止する仕組みを体験します。',
    params: {
      changeType: {
        label: 'スキーマ変更内容',
        options: {
          0: 'デフォルト付き任意列追加 (安全)',
          1: '必須列の削除／リネーム',
          2: '型変更 INT → STRING',
        },
      },
      compatMode: {
        label: 'レジストリ互換モード',
        options: { 0: 'NONE (未検証)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'CIコントラクトゲート',
        options: { 0: '無効 (盲目デプロイ)', 1: '有効 (PRビルド阻止)' },
      },
      numConsumers: { label: '下流ジョブ数' },
    },
    architecture: {
      title: 'シフトレフト・データコントラクトレジストリ＆CI互換性ゲート',
      nodes: {
        producer: { label: '上流サービスPR', role: 'バージョン管理されたAvro/Proto契約を提出' },
        registry: { label: 'スキーマレジストリ', role: 'BACKWARD／FULL_TRANSITIVE互換を検証' },
        'ci-gate': { label: 'CI破壊変更ゲート', role: '非互換PRをマージ前に自動却下' },
        consumers: { label: '下流コンシューマ群', role: 'BIマート・ストリーム・ML特徴量を保護' },
      },
    },
    tiers: {
      basic: {
        summary:
          'データコントラクトは生成元でスキーマとSLAを強制します。デフォルト値付きの任意列追加は安全ですが、列削除や型変更は下流を破壊します。',
        codeLines: [
          '# FULL_TRANSITIVE下で安全なAvro/Protobuf追加進化',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            'FULL_TRANSITIVE互換モード下で、生産者と消費者を同時デプロイせず安全に適用できるスキーマ変更はどれですか？',
          choices: {
            optional: '明示的なデフォルト値を持つ任意フィールドを新しく追加する変更',
            retype: '既存フィールドamount_centsの型をINTからSTRINGへ直接変更する',
            drop: '既存フィールドcustomer_idをcust_idへ即座にリネームする変更',
          },
          successFeedback: '正解です！デフォルト値付きの任意フィールドは前方・後方どちらの互換性も保ちます。',
          hintFeedback: 'FULL_TRANSITIVE下で3種類のスキーマ変更を切り替え、CI GateとOutcomeを比べてみましょう。',
        },
      },
      intermediate: {
        summary:
          'スキーマレジストリへ接続したCIゲートがないと、上流の何気ない列リネームが深夜に5つのウェアハウス・MLジョブを停止させます。',
        codeLines: [
          '# GitHub ActionsからSchema Registry互換性APIを検査',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            '深夜障害を阻止：列削除が5ジョブを破壊しています！レジストリとCIゲートを設定しBLOCKED IN CI・Broken Jobs = 0を達成してください。',
          successFeedback: 'シフトレフト防御成功！CIゲートが破壊的PRをマージ前に阻止しました。',
          hintFeedback: '必須列削除・5ジョブ以上のまま、BACKWARDまたはFULL_TRANSITIVEとCIゲート有効を設定してください。',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVEは過去の全バージョンに対する互換性を保証し、数か月分の履歴リプレイや無停止ローリング更新を可能にします。',
        codeLines: [
          '# 全履歴バージョンに対してFULL_TRANSITIVE互換とCI阻止を強制',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# INT -> STRINGの安全な移行にはExpand-Contractを使用：',
          '# 1) 任意列amount_strを追加  2) 全リーダーを移行',
          '# 3) 旧INT列の読取ゼロを確認後に削除',
        ],
        challenge: {
          prompt:
            'スタッフ・ガバナンス：INT → STRING変更が6ジョブを脅かしています！FULL_TRANSITIVE＋CIゲートでBLOCKED IN CI・Broken Jobs = 0を達成してください。',
          successFeedback: 'エンタープライズ品質の防御です！FULL_TRANSITIVE＋CIゲートが型破壊を障害ゼロで遮断しました。',
          hintFeedback: '型変更INT → STRINGと6ジョブを維持し、FULL_TRANSITIVEとCIコントラクトゲートを有効にしてください。',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: 'カラムリネージと影響範囲分析',
    summary:
      '4層の3DグラフでSQL-ASTカラム系譜を追跡し、テーブル粒度の誤警報を一掃、Expand-Contractで無停止リファクタリングを実現します。',
    params: {
      targetColIdx: {
        label: '変更対象カラム',
        options: {
          0: 'orders.amount_usd (中核KPI)',
          1: 'orders.internal_note (未使用)',
          2: 'customers.tier (ML特徴量)',
        },
      },
      astColumnLineage: {
        label: 'リネージ粒度',
        options: { 0: 'テーブル粒度のみ (誤報多)', 1: 'カラム粒度 SQL-AST' },
      },
      expandContract: {
        label: '移行戦略',
        options: { 0: '直接リネーム (下流破壊!)', 1: 'Expand-Contract エイリアス' },
      },
      hopDepth: { label: '探索ホップ数' },
    },
    architecture: {
      title: 'SQL-AST カラム系譜グラフ＆ブラストラディウス計算基盤',
      nodes: {
        'ast-parser': { label: 'SQL-ASTパーサ', role: 'SQLGlot / OpenLineageによる列参照抽出' },
        'lineage-graph': { label: 'カラムDAGストア', role: 'きめ細かい列→列の依存エッジ管理' },
        'blast-calc': { label: '影響範囲エンジン', role: '実際に壊れるBI・ML資産のみ特定' },
        migrate: { label: 'Expand-Contractビュー', role: '旧名エイリアス併存による無停止移行' },
      },
    },
    tiers: {
      basic: {
        summary:
          'テーブルリネージは粗い依存関係しか見えませんが、SQL-ASTカラムリネージは式を解析して正確なBIダッシュボードやML特徴量を特定します。',
        codeLines: [
          '-- SQL-ASTがCTEやビューを跨ぐ正確な列由来を追跡',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- 系譜: raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- internal_noteは未参照！',
        ],
        challenge: {
          prompt:
            '下流7テーブルのうち1つしか読んでいないorders.internal_noteを削除します。カラムASTリネージがテーブルリネージより遥かに優れる理由は？',
          choices: {
            precision: '実際に影響する1ビューだけを正確に特定し、売上BIやMLチームへの6件の誤警報を防げるため',
            faster_sql: 'カラムリネージを使うとORDER BYクエリの実行速度が自動的に高速化されるため',
            auto_fix: 'カラムリネージが本番ウェアハウスから未使用カラムを自動で削除してくれるため',
          },
          successFeedback: '正解です！高精度な影響範囲分析がアラート疲れを解消し、安全な技術負債解消を後押しします。',
          hintFeedback: 'orders.internal_noteを選び、テーブル粒度とカラム粒度SQL-ASTのFalse Alarmsを比較しましょう。',
        },
      },
      intermediate: {
        summary:
          '誤報だらけのテーブル通知ボットはアラート疲れを招きます。SQLGlot／OpenLineageのAST解析なら誤警報ゼロ・適合率100%を達成します。',
        codeLines: [
          '-- OpenLineage / dbt系譜グラフを再帰クエリで探索',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            'アラート疲れ解消：orders.internal_note変更で6件の誤警報（適合率14%）が発生！100% Precision（False Alarms = 0、SAFE）を達成してください。',
          successFeedback: '100%の外科的精度を達成しました！カラムASTが唯一の影響モデルを誤報ゼロで抽出しました。',
          hintFeedback: 'orders.internal_noteを維持し、リネージ粒度をカラム粒度SQL-ASTへ切り替えてください。',
        },
      },
      advanced: {
        summary:
          'orders.amount_usdのような中核列を変更する際は、SQL-ASTリネージで全影響先を把握し、Expand-Contractエイリアスで下流破壊ゼロで移行します。',
        codeLines: [
          '-- Expand-Contract：旧列名と新列名を移行期間中だけ同時提供！',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- 読取ゼロまで旧エイリアス維持！',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            'スタッフ無停止移行：orders.amount_usd（4ホップ）のリネームが5モデルを破壊！100% Precision、0 Broken Jobs、SAFEを達成してください。',
          successFeedback: '無停止リファクタリング完了！SQL-AST＋Expand-Contractで適合率100%・障害ゼロを実現しました。',
          hintFeedback: 'orders.amount_usd・4ホップを維持し、カラム粒度SQL-ASTとExpand-Contractエイリアスを有効にしてください。',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: '鮮度SLAとサーキットブレーカー',
    summary:
      '3Dテレメトリ計器が高圧サーキットブレーカーを遮断し、ML推論をLast-Known-Goodスナップショットへ安全退避させる流れを可視化します。',
    params: {
      circuitBreakerOn: {
        label: 'サーキットブレーカー',
        options: { 0: 'オフ (通知のみ)', 1: 'オン (不良公開を遮断)' },
      },
      fallbackSnapshotOn: {
        label: 'LKGスナップショット退避',
        options: { 0: 'なし (完全停止)', 1: '直近正常版(LKG)へ固定' },
      },
      nullRatePct: { label: 'Null率 % (上限 5%)' },
      rowDropPct: { label: '行数急減 % (上限 20%)' },
      delayMins: { label: '鮮度遅延 (分)' },
    },
    architecture: {
      title: 'データ可観測性・鮮度SLA＆MLサーキットブレーカー',
      nodes: {
        observer: { label: 'バッチ計測器', role: 'Null率・件数変動・鮮度ラグを監視' },
        rules: { label: '異常しきい値', role: 'Null <= 5% ・ 減少 <= 20% ・ SLA <= 45分' },
        breaker: { label: '遮断ブレーカー', role: 'ML汚染前に異常バッチの昇格を停止' },
        fallback: { label: 'LKG退避バイパス', role: '99.9%稼働の正常特徴量を提供継続' },
        serving: { label: 'BI & ML推論基盤', role: '保護されたオンライン推論とKPI出力' },
      },
    },
    tiers: {
      basic: {
        summary:
          '公開後のアラートでは手遅れです。データサーキットブレーカーは公開前に品質しきい値を検査し、異常バッチの昇格を自動遮断します。',
        codeLines: [
          '# ML特徴量昇格前のデータサーキットブレーカー',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # 本番特徴量を決して上書きしない！',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            '異常バッチを止めるだけのハード停止と比べて、サーキットブレーカー＋直近正常版(LKG)フォールバックが優れている理由は？',
          choices: {
            both: '汚染されたML推論を防ぎつつ、直近検証済みスナップショットで99.9%稼働を維持できるため',
            fix: 'LKGフォールバックが上流サービスのスキーマバグを自動的にコード修正してくれるため',
            faster: 'LKGフォールバックを有効にすれば鮮度SLAの監視自体が不要になるため',
          },
          successFeedback: '正解です！少し古い正常特徴量は、NaN推論汚染や500エラー完全停止より遥かに安全です。',
          hintFeedback: 'ブレーカーON時にLKGスナップショット退避のOFFとONを切り替えてServing状態を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '通知のみではNull率15%・件数40%減の異常バッチがMLモデルを汚染します。能動的サーキットブレーカーで本番昇格を食い止めます。',
        codeLines: [
          '# 能動的品質ゲート (Great Expectations / Soda / dbt tests)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# 失敗時は直前のIcebergスナップショットへ推論エイリアスを固定',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            'ML汚染を阻止：Null率15%・件数40%減がモデルを汚染中です！ブレーカーを作動させPROTECTED・SAFE FALLBACKを達成してください。',
          successFeedback: 'MLモデルを保護しました！サーキットブレーカーが破損バッチを遮断しLKGへ安全切替しました。',
          hintFeedback: 'Null率15%以上・件数減少40%以上を維持し、サーキットブレーカーをオンにしてください。',
        },
      },
      advanced: {
        summary:
          '三重障害（Null20%・件数50%減・遅延60分）ではサーキットブレーカーとLKGスナップショット退避の両輪で99.9%正常稼働を守ります。',
        codeLines: [
          '# エンドツーエンド障害ガードレール（ブレーカー＋LKGエイリアス）',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            'スタッフ三重障害：Null20%・件数50%減・遅延60分の状況でML汚染と完全停止の双方を防いでください（SAFE FALLBACK、Uptime >= 99%）！',
          successFeedback: '優雅な縮退運用を達成しました！ブレーカー＋LKGスナップショットで三重障害下も99.9%稼働を維持しました。',
          hintFeedback: 'Null20%・減少50%・遅延60分を維持し、サーキットブレーカーON＋LKGスナップショット固定を有効にしてください。',
        },
      },
    },
  },
};
