export default {
  'joins-execution-plans': {
    title: 'SQL 結合と実行計画',
    summary:
      'Nested-Loop・Hash・Sort-Merge 結合を 3D でステップ実行し、低 work_mem 時のディスクスピルと物理クエリ実行計画を検証します。',
    params: {
      joinAlgo: {
        label: '結合オペレータ',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: '左テーブル行数 (orders)' },
      rightRows: { label: '右テーブル行数 (customers)' },
      selectivity: { label: 'キー選択率' },
      workMemMb: { label: 'work_mem (MB)' },
    },
    architecture: {
      title: '物理クエリ実行パイプライン',
      nodes: {
        parser: { label: 'SQL パーサ & バインダ', role: 'AST 生成とカタログ解決' },
        planner: { label: 'コストベース最適化', role: 'ヒストグラムと結合順 DP' },
        operator: { label: '物理結合オペレータ', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: '述語フィルタ & 射影', role: '残余条件フィルタと列削減' },
        output: { label: 'タプル具象化', role: 'ベクトル化結果ストリーム' },
      },
    },
    tiers: {
      basic: {
        summary:
          '関係結合は共通キーの行を突き合わせます。Nested-Loop は O(N·M) の全ペア比較、Hash Join は小さい側をハッシュ化し O(N+M) で探索します。',
        codeLines: [
          '-- orders と customers の基本 INNER JOIN',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Build 側 (小さいテーブル)',
          'INNER JOIN customers AS c     -- Probe 側',
          '  ON o.customer_id = c.id     -- 等価結合キー',
          'WHERE o.status = \'settled\';   -- 一致タプルを出力',
        ],
        challenge: {
          prompt:
            '十分な RAM がある環境で、未インデックスの等価キーにより 20×20 行を結合するとき最も比較回数が少ない方式は？',
          choices: {
            nested: 'Nested Loop — O(N·M) の全ペア走査',
            hash: 'Hash Join — O(N+M) のバケット構築＆探索',
            cross: '直積 Cross Join の後にフィルタ',
          },
          successFeedback:
            '正解！Hash Join は Build 側の O(1) バケット参照により二乗オーダーの比較を回避します。',
          hintFeedback:
            'スライダーで Nested Loop と Hash Join を切り替えて Comparisons 指標を比較してみてください。',
        },
      },
      intermediate: {
        summary:
          'コスト最適化器は Hash Join（メモリ高速）、Sort-Merge Join（整列済ストリームに最適）、Nested Loop（小規模外部表＋索引）を使い分けます。',
        codeLines: [
          '-- 物理オペレータと実測行数を検証',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'パイプライン修正：左 20 行・work_mem 12 MB では DISK SPILL が発生しています。スピルを解消しつつ Est. Cost を 32 未満に抑えてください！',
          successFeedback:
            '修正完了！work_mem の調整によりディスクスピルを解消し、低コストな物理計画を達成しました。',
          hintFeedback:
            'work_mem をハッシュ構築サイズ（左行数×約 1.15 MB）以上に引き上げ、Est. Cost < 32 を満たしましょう。',
        },
      },
      advanced: {
        summary:
          'ハッシュ表が work_mem を超えると PostgreSQL/Spark/BigQuery は Grace Hash Join へ移行し、一時パーティションをディスクへ書き出すため I/O が急増します。',
        codeLines: [
          '-- Grace Hash Join のスピルを防ぐ work_mem チューニング',
          'SET LOCAL work_mem = \'32MB\';',
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
          'WITH filtered_orders AS MATERIALIZED (',
          '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
          ') SELECT f.customer_id, c.segment, f.amount',
          'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
        ],
        challenge: {
          prompt:
            'シニア最適化課題：Left Rows >= 20 かつ Right Rows >= 20 の条件で、ディスクスピル 0 かつ Comparisons < 80 を達成してください。',
          successFeedback:
            '最適な物理計画！十分な work_mem の Hash Join により 20×20 結合を 80 回未満の比較で完結できました。',
          hintFeedback:
            'Left/Right を 20 以上、Hash Join を選択し、work_mem を 24 MB 以上に設定しましょう。',
        },
      },
    },
  },
  'window-functions-frames': {
    title: 'ウィンドウ関数とフレーム',
    summary: 'パーティション分割された 3D レーン上で ROWS 対 RANGE フレーム、同順位ピア拡張、行を潰さない移動集計を可視化します。',
    params: {
      frameMode: { label: 'フレーム単位', options: { 0: 'ROWS（物理オフセット）', 1: 'RANGE（論理ピア値）' } },
      aggFn: { label: 'ウィンドウ関数', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'PRECEDING 幅' },
      following: { label: 'FOLLOWING 幅' },
      numPartitions: { label: 'パーティション数' },
    },
    architecture: {
      title: 'ウィンドウ演算子パイプライン',
      nodes: {
        scan: { label: 'テーブルスキャン', role: 'GROUP BY せず全行を供給' },
        partition: { label: 'ハッシュ分割', role: 'PARTITION BY レーンへ分離' },
        sort: { label: 'ソートバッファ', role: 'レーン毎の整列と同値ピア検出' },
        frame: { label: 'スライドフレーム処理', role: 'ROWS / RANGE 境界の差分計算' },
        output: { label: '拡張ストリーム出力', role: '1:1 行数を維持して列を付加' },
      },
    },
    tiers: {
      basic: {
        summary: 'ウィンドウ関数は入力行数を 1:1 で保持したまま、関連する前後の行範囲に対して集計を行います。',
        codeLines: [
          '-- 行を潰さずに地域ごとの移動合計を計算',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: '2 行が同じ ORDER BY タイムスタンプ (ts = 2) を持つとき、RANGE と ROWS の違いは？',
          choices: {
            peers: 'RANGE は ts = 2 の同値ピアをすべてフレームに含め、ROWS は現在行で厳密に打ち切る',
            drops: 'RANGE は重複タイムスタンプの行を削除する',
            identical: 'ROWS と RANGE は常に同じ合計になる',
          },
          successFeedback: '正解！物理行数で厳密に制御したい場合は必ず ROWS を明示しましょう。',
          hintFeedback: 'PRECEDING=0 で ROWS と RANGE を切り替え、Peer Ties と E3 SUM の変化を見てみましょう。',
        },
      },
      intermediate: {
        summary: 'PARTITION BY・ORDER BY・明示的フレーム句の組み合わせで移動集計やグループ内 Top-N を 1 回のソートで処理できます。',
        codeLines: [
          '-- 論理 RANGE のピア拡張と物理 ROWS の挙動を比較',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: 'パイプライン修正：RANGE でピア拡張が起きています！物理 ROWS に切り替え、Max Frame = 2・Peer Ties = 0 にしてください。',
          successFeedback: '決定的なウィンドウ！ROWS (1 PRECEDING .. CURRENT ROW) で最大 2 行に固定できました。',
          hintFeedback: 'ROWS を選び、PRECEDING = 1、FOLLOWING = 0 に設定してください。',
        },
      },
      advanced: {
        summary: 'エンジンは互換性のあるウィンドウ間でソートバッファを共有し、可逆集計を O(1) でスライド更新します。',
        codeLines: [
          '-- 全 3 パーティションで前後 1 行の中心移動平均を計算',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: 'シニア課題：3 パーティション（Out Rows = 12）で中心 3 行の物理 ROWS AVG() を構成し、Max Frame = 3・Peer Ties = 0 を達成してください。',
          successFeedback: '全 3 パーティションで歪みのない正確な 3 行中心移動平均を達成しました！',
          hintFeedback: 'ROWS・AVG()・PRECEDING = 1・FOLLOWING = 1・Partitions = 3 に設定しましょう。',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: '再帰 CTE とサブクエリ非相関化',
    summary: 'アンカーから作業テーブルへの 3D BFS 展開を追い、UNION ALL の循環リスク防止と相関サブクエリのセミ結合化を検証します。',
    params: {
      maxDepth: { label: '最大深さ' },
      unionMode: { label: '集合演算子', options: { 0: 'UNION ALL（重複保持）', 1: 'UNION（重複排除）' } },
      hasCycle: { label: '循環エッジ注入 (N6→N1)', options: { 0: '非巡回 DAG', 1: '循環グラフ' } },
      unnestSubquery: { label: 'サブクエリ最適化', options: { 0: '相関 O(N·M)', 1: '非相関セミ結合' } },
    },
    architecture: {
      title: '再帰不動点＆非相関化エンジン',
      nodes: {
        anchor: { label: 'アンカー初期シード', role: '基底関係 W₀ を評価' },
        working: { label: '作業テーブル反復', role: 'W_k と辺を結合し W_{k+1} 生成' },
        dedup: { label: 'UNION / 循環ガード', role: '訪問済み集合と深さ上限' },
        unnest: { label: 'サブクエリ非相関化', role: 'EXISTS → Hash Semi-Join 変換' },
        output: { label: '不動点出力', role: '完全なリネージ閉包を返却' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE はアンカー SELECT で作業テーブルを初期化し、新しい行が増えなくなるまで反復結合します。',
        codeLines: [
          '-- ルート N0 から依存グラフを探索',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- アンカー項',
          '  UNION                              -- ダイヤモンド経路の重複排除',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: 'ダイヤモンド DAG や循環グラフで UNION ALL を使うと行数が爆発する理由は？',
          choices: {
            revisit: 'UNION ALL は訪問済みノードを重複排除しないため、別経路や循環のたびに同じ部分木を再生成するため',
            sort: 'UNION ALL が毎ホップ全表ソートを行うため',
            null: 'UNION ALL が深さ 1 でアンカー行を消すため',
          },
          successFeedback: '正解！UNION や明示的な CYCLE / 経路配列チェックで重複爆発と無限ループを防ぎます。',
          hintFeedback: '循環グラフ ON で UNION と UNION ALL を切り替え Total Rows を比較しましょう。',
        },
      },
      intermediate: {
        summary: '本番の SQL グラフ探索では UNION 重複排除またはパス配列＋深さ上限で循環データに備えます。',
        codeLines: [
          '-- 訪問集合重複排除による循環安全な探索',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: 'パイプライン修正：循環 N6→N1 × UNION ALL で LOOP RISK 発生！循環 ON・深さ >= 5 を維持しつつ LOOP RISK を消し全 8 ノードに到達させてください。',
          successFeedback: '循環を安全に停止！UNION により全 8 ノードへ重複なく到達しました。',
          hintFeedback: '循環グラフ ON・最大深さ >= 5 のまま集合演算子を UNION に切り替えてください。',
        },
      },
      advanced: {
        summary: '最新最適化器は相関 EXISTS を Hash Semi-Join へ非相関化し、O(N·M) を O(N+M) へ圧縮します。',
        codeLines: [
          '-- 相関 EXISTS を O(N+M) Hash Semi-Join へ非相関化',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- 非相関化！',
        ],
        challenge: {
          prompt: 'シニア課題：循環 ON・最大深さ = 6 のまま LOOP RISK を解消し、Subquery Ops を 35 以下にしてください！',
          successFeedback: '二重ボトルネック解消！UNION と非相関セミ結合で 216 ops を 30 ops へ削減しました。',
          hintFeedback: 'UNION と非相関セミ結合を有効にしてください。',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'B-Tree・LSM・列指向インデックス',
    summary: 'B+Tree ピラミッド、Bloom フィルタ付き LSM カスケード、Parquet 列ストライドを 3D で切り替え、読込/書込/分析増幅を体感します。',
    params: {
      engineType: { label: 'ストレージ方式', options: { 0: 'B+Tree（OLTP 行指向）', 1: 'LSM-Tree（RocksDB）', 2: '列指向（Parquet）' } },
      workload: { label: 'ワークロード', options: { 0: 'ポイント検索', 1: '高頻度書き込み', 2: '分析スキャン' } },
      colsProjected: { label: '射影列数（全 16 列中）' },
      bloomEnabled: { label: 'LSM Bloom フィルタ', options: { 1: '有効', 0: '無効' } },
    },
    architecture: {
      title: 'ストレージエンジン＆アクセス経路',
      nodes: {
        router: { label: 'アクセスプランナ', role: 'ポイント探索と列スキャンを選択' },
        index: { label: 'B+Tree / Bloom / フッタ', role: 'O(log N) 探索または列メタ情報' },
        storage: { label: 'ページ / SST / 行グループ', role: '物理ブロックとコンパクション' },
        decode: { label: 'タプル / RLE デコーダ', role: '列プルーニングとベクトル展開' },
        output: { label: '実行バッファ', role: '一致行・ベクトルを出力' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Tree は点検索、LSM-Tree は高速追記、列指向 Parquet は広幅テーブルの分析集計にそれぞれ強みを持ちます。',
        codeLines: [
          '-- OLTP 点検索 vs 広幅 OLAP 列射影の比較',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- 全 16 列中 2 列のみ読む分析スキャン:',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- 列指向は 14 列をスキップ＋約 3.5 倍圧縮！',
        ],
        challenge: {
          prompt: '16 列テーブルの `SELECT region, SUM(revenue)` で Parquet/BigQuery が B+Tree 行指向より圧倒的に高速な理由は？',
          choices: {
            prune: '列指向は参照された 2 列だけを読み込んで解凍し、残り 14 列の I/O を完全に省くため',
            memory: '列指向テーブルはディスクに書き込まないため',
            hash: 'B+Tree は数値列を格納できないため',
          },
          successFeedback: '正解！列プルーニングと RLE/辞書圧縮で分析 I/O を 10〜30 倍削減できます。',
          hintFeedback: 'ワークロードを分析スキャンにして B+Tree と列指向の MB Scanned を比較しましょう。',
        },
      },
      intermediate: {
        summary: 'LSM-Tree は MemTable＋SSTable で書き込みを高速化し、点検索では Bloom フィルタで不要な SSTable を除外します。',
        codeLines: [
          '-- MemTable + L0/L1/L2 SSTable を跨ぐ LSM 点検索',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- 偽陽性率 約1%',
          'GET key = "user:9821";              -- まず MemTable を確認',
          '-- Bloom フィルタがキー未収録の SSTable を即座に除外',
          '-- コンパクションが Read Amplification を抑制',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: 'パイプライン修正：Bloom フィルタ無効のため LSM 点検索が 14.8 ms かかっています！p95 Lat を 4 ms 未満に改善してください。',
          successFeedback: '14.8 ms → 3.2 ms へ劇的に短縮！Bloom フィルタが不要な SSTable 読込を遮断しました。',
          hintFeedback: 'LSM-Tree＋ポイント検索のまま LSM Bloom フィルタを有効にしてください。',
        },
      },
      advanced: {
        summary: 'アクセス特性に合わせてストレージを選定します。分析クエリでの SELECT * は列プルーニングを台無しにします。',
        codeLines: [
          '-- 16 列ファクト表（480 MB）の分析スキャン',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- 目標: スキャン量 <= 20 MB かつ p95 <= 25 ms',
          '-- アンチパターン: SELECT * は列プルーニングを無効化！',
        ],
        challenge: {
          prompt: 'DWH チューニング課題：分析スキャンでストレージ方式と射影列数 (<= 2) を設定し、MB Scanned <= 20 MB・p95 Lat <= 25 ms を達成してください！',
          successFeedback: '最適なレイクハウス設計！列指向＋2 列以下射影で 480 MB を 16.8 MB 以下に圧縮しました。',
          hintFeedback: '列指向（Parquet）を選び、射影列数を 1〜2 に絞ってください。',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: 'パーティショニング・クラスタリング＆プッシュダウン',
    summary: '24 個の 3D マイクロパーティションがメタデータと Min/Max ゾーンマップで刈り込まれる様子と Z-Order の効果を比較します。',
    params: {
      partitionPrune: { label: 'パーティション刈り込み', options: { 1: '有効（Sargable）', 0: '無効（関数ラップ）' } },
      clusterMode: { label: 'クラスタリング配置', options: { 0: '未整列ヒープ', 1: '線形クラスタ', 2: 'Z-Order（多次元）' } },
      predicatePushdown: { label: 'ゾーンマップ適用', options: { 1: '有効', 0: '無効' } },
      rangeDays: { label: '検索日数' },
    },
    architecture: {
      title: 'レイクハウス刈り込み＆ゾーンマップ基盤',
      nodes: {
        predicates: { label: 'Sargable 条件抽出', role: 'WHERE 範囲をメタデータへ押下' },
        catalog: { label: 'パーティション目録', role: '対象外の日付群を丸ごと除外' },
        zonemap: { label: 'Min/Max ゾーンマップ', role: '範囲外クラスタブロックをスキップ' },
        storage: { label: 'オブジェクト読取', role: '生存 Parquet ファイルのみ読込' },
        output: { label: 'フィルタ済結果', role: '低コスト・サブ秒分析' },
      },
    },
    tiers: {
      basic: {
        summary: 'パーティションは日付など粗い単位で区切り、クラスタリングは内部を整列して Min/Max ゾーンマップの精度を高めます。',
        codeLines: [
          '-- BigQuery / Iceberg のパーティション＋クラスタ DDL',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- 日付単位の粗い刈り込み',
          'CLUSTER BY tenant_id, scene_name;      -- 密な Min/Max ゾーンマップ',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: '`WHERE DATE_TRUNC(\'day\', event_date) = ...` のように列を関数で包むとフルスキャンになりやすい理由は？',
          choices: {
            sargable: 'パーティション列を関数で包むと非 Sargable になり、メタデータ刈り込みが効かなくなるため',
            syntax: 'SQL の WHERE 句で関数が禁止されているため',
            cache: 'クエリキャッシュだけが無効になるため',
          },
          successFeedback: '正解！パーティション列は加工せず比較演算子の片側に素のまま置きましょう。',
          hintFeedback: 'パーティション刈り込みの有効/無効を切り替え GB Scanned を比較してください。',
        },
      },
      intermediate: {
        summary: 'Min/Max ゾーンマップは物理クラスタリングされて初めて機能します。未整列だと全ブロックに全キーが散らばります。',
        codeLines: [
          '-- 未整列 vs 線形 vs Z-Order の刈り込み効果比較',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- 3/4 日分を除外',
          '  AND tenant_id = 42 AND region = \'US\' -- ゾーンマップ適用',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: 'パイプライン修正：全 24 ブロック (60 GB) を読んでいます！1 日クエリで Pruned % >= 85%（3 ブロック以下）を達成してください。',
          successFeedback: '88〜92% の I/O を削減！パーティション＋クラスタリングで大幅に軽量化しました。',
          hintFeedback: '1 日範囲でパーティション刈り込み・ゾーンマップ・線形または Z-Order を有効にしてください。',
        },
      },
      advanced: {
        summary: '複数列フィルタでは Z-Order / ヒルベルト曲線が多次元局所性を保ち、複合条件のスキップ率を最大化します。',
        codeLines: [
          '-- 多次元 Z-Order クラスタリング＋厳格なスキャン上限',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- 目標: 2 日間で 4 ブロック (10 GB) 以下！',
        ],
        challenge: {
          prompt: 'ペタバイト課題：検索日数 = 2 日のまま Pruned % >= 80% かつ GB Scanned <= 10.0 GB を同時達成してください！',
          successFeedback: '最適な Z-Order 配置！2 日間でも 83% をスキップし 10.0 GB 以下に抑えました。',
          hintFeedback: '検索日数 = 2、刈り込み＆ゾーンマップ有効、Z-Order（多次元）を選択してください。',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: 'コストモデルとカーディナリティ推定',
    summary: '3D ヒストグラム・HyperLogLog NDV・結合順 DP 木を観察し、統計劣化や列相関による Q-Error 計画退行を防ぎます。',
    params: {
      statsFresh: { label: 'カタログ統計', options: { 1: '最新（ANALYZE 済）', 0: '古い（取込前）' } },
      correlatedCols: { label: '列相関', options: { 0: '独立', 1: '相関あり (city+state)' } },
      extStats: { label: '拡張多列統計', options: { 0: '無効（単列のみ）', 1: '有効（MCV＋従属）' } },
      numTables: { label: 'Join DP テーブル数' },
    },
    architecture: {
      title: 'コストベース最適化 (CBO) ＆ Join-Order DP',
      nodes: {
        stats: { label: 'ヒストグラム & HLL', role: '単列ビン＋HyperLogLog NDV' },
        estimator: { label: '行数推定器', role: '選択率合成＋MCV 統計' },
        dp: { label: '結合順 DP 探索', role: 'O(n·2^n) 結合木を探索' },
        selector: { label: '物理コスト比較', role: 'CPU・I/O・メモリを比較' },
        output: { label: 'コンパイル済実行計画', role: '最適オペレータ DAG を実行' },
      },
    },
    tiers: {
      basic: {
        summary: 'CBO はヒストグラムと HyperLogLog で出力行数を予測し、最も低コストな物理計画を選択します。',
        codeLines: [
          '-- カタログのヒストグラムと HyperLogLog を更新',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- 予測行数と実測行数の比 (Q-Error) を確認',
        ],
        challenge: {
          prompt: 'カーディナリティの大幅な過小評価（実測 12,000 行を 400 行と誤認）が危険な理由は？',
          choices: {
            nl: '最適化器が Nested-Loop 結合や極小メモリ割当を誤選択し、深刻な遅延悪化を引き起こすため',
            wrong: 'SQL が誤った結果行を返すため',
            syntax: 'SQL パーサが構文エラーを出すため',
          },
          successFeedback: '正解！20 倍の過小評価は 50 ms の Hash Join を 1.5 秒の Nested Loop へ変えてしまいます。',
          hintFeedback: 'カタログ統計を「古い」に切り替えて NL TRAP の発生を確認しましょう。',
        },
      },
      intermediate: {
        summary: '大量ロード後は統計が古くなり Q-Error が急増します。ANALYZE でヒストグラムと HLL を最新化します。',
        codeLines: [
          '-- 古い統計による計画退行を EXPLAIN ANALYZE で診断',
          'ANALYZE VERBOSE customers; -- ヒストグラムと HLL 再構築',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error 28.6x -> 1.05x へ改善！',
        ],
        challenge: {
          prompt: 'パイプライン修正：古い統計により Q-Error 28.6×・NL TRAP が発生！Q-Error < 1.2× かつ Actual ms < 70 ms にしてください。',
          successFeedback: '計画退行を解消！最新統計により Hash Join へ復帰しました。',
          hintFeedback: 'カタログ統計を「最新（ANALYZE 済）」に切り替えてください。',
        },
      },
      advanced: {
        summary: '最新統計でも相関列（`city` と `state`）では独立仮定が崩れます。拡張多列統計（MCV・関数従属）が不可欠です。',
        codeLines: [
          '-- 拡張多列統計で相関列の独立仮定トラップを解消',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17.6x -> 1.08x！',
        ],
        challenge: {
          prompt: 'シニア CBO 課題：列相関 ON・テーブル数 >= 5 の条件で NL TRAP を解消し、Q-Error <= 1.2×・Actual ms <= 75 ms を達成してください！',
          successFeedback: '高度な CBO チューニング完了！多列 MCV 統計により相関誤差を一掃しました。',
          hintFeedback: '最新統計＋拡張多列統計を有効にしてください。',
        },
      },
    },
  },
};
