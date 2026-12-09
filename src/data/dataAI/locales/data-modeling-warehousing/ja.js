export default {
  'star-vs-snowflake-schemas': {
    title: 'スター vs. スノーフレークスキーマ',
    summary:
      '1ホップのスタースキーマと多段3NFスノーフレーク連鎖を3Dで比較し、サロゲートキーがOLAP遅延に与える影響を定量化します。',
    params: {
      schemaType: {
        label: 'スキーマ構成',
        options: { 0: 'スター（非正規化）', 1: 'スノーフレーク（3NF連鎖）', 2: 'ハイブリッド・アウトリガー' },
      },
      snowflakeDepth: { label: '正規化階層' },
      useSurrogateKeys: {
        label: 'キー戦略',
        options: { 0: '自然複合キー', 1: 'INT64 サロゲートキー' },
      },
      factMillions: { label: 'ファクト行数 (M)' },
      dimScale: { label: 'ディメンション規模' },
    },
    architecture: {
      title: 'スター vs. スノーフレーク OLAPクエリパイプライン',
      nodes: {
        'dim-filter': { label: 'ディメンションフィルタ', role: '属性に対するBI条件を適用' },
        'dim-chains': { label: '階層トラバーサル', role: '追加0ホップ（スター）vs N段3NF結合' },
        'key-bridge': { label: 'サロゲートキーハッシュ', role: '軽量INT64 Bloom/Hashプローブ' },
        'fact-core': { label: '中央ファクトコア', role: 'fact_salesのカラムナ走査' },
        'bi-serve': { label: 'BIセマンティック集計', role: '低遅延GROUP BY配信層' },
      },
    },
    tiers: {
      basic: {
        summary:
          'スタースキーマは階層属性を幅広ディメンションに非正規化し、中央のファクトテーブルへ1ホップで結合できるようにします。',
        codeLines: [
          '-- スタースキーマ: 中央fact_salesからの1ホップ結合',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'BigQueryやSnowflake、DuckDBなどの現代的なカラムナDWHがBIマートでスタースキーマを好む理由は？',
          choices: {
            joins: '非正規化ディメンションで多段JOINを省きつつ、辞書圧縮により重複文字列を低コストで圧縮できるため',
            nosql: 'カラムナDWHは3つ以上のJOINを実行できないため',
            smaller: 'スタースキーマは圧縮前にすべての重複文字列を削除するため',
          },
          successFeedback: '正解です！ディメンションはファクトに比べ極めて小さく、辞書/RLE圧縮により非正規化コストはほぼゼロです。',
          hintFeedback: 'スターとスノーフレーク（階層3）のQuery msとJoin Hopsを比較してください。',
        },
      },
      intermediate: {
        summary:
          '整数サロゲートキーはソース側の可変ビジネスキーからDWHを分離し、ファクト容量を削減してハッシュプローブを高速化します。',
        codeLines: [
          '-- スノーフレークは追加の3NFディメンション結合を要求',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            'マート修復: 深いスノーフレーク＋自然キーで遅延が180ms超！ファクト80M行以上のままJoin Hops=4、Query ms < 75msにしてください。',
          successFeedback: 'マート最適化完了！スター構成＋INT64サロゲートキーで連鎖JOINを解消し遅延を半減しました。',
          hintFeedback: 'スキーマ構成をスター、キー戦略をINT64サロゲートキーに切り替えてください。',
        },
      },
      advanced: {
        summary:
          '1億行超のファクトでは外部キー1バイトの増加が帯域と容量に直結します。ハイブリッド・アウトリガーは巨大な共有サブディメンションのみに限定します。',
        codeLines: [
          '-- INT64サロゲートキーによるStar-Join Bloomプッシュダウン',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- 整数キーがベクトル化フィルタプッシュダウンを加速',
        ],
        challenge: {
          prompt:
            'Staff設計課題: ファクト120M行以上・ディメンション規模4以上で、BI Score=100・Join Hops=4・Query ms <= 105msを達成してください。',
          successFeedback: '模範的なKimball設計！120M行超でもBI Score 100/100・105ms以下を達成しました。',
          hintFeedback: 'ファクト120M以上・規模4以上を保ったままスター＋INT64キーを設定してください。',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: '緩やかに変化するディメンション (SCD 1–6)',
    summary:
      'SCDタイプ1〜6の時間軸バージョン管理を3Dで可視化し、未来リークを検出してタイプ4ミニディメンションの容量削減を確認します。',
    params: {
      scdType: {
        label: 'SCD戦略',
        options: {
          0: 'Type 1（上書き）',
          1: 'Type 2（有効期間行）',
          2: 'Type 3（前回値列）',
          3: 'Type 4（ミニディメンション）',
          4: 'Type 6（ハイブリッド 1+2+3）',
        },
      },
      pitJoinEnabled: {
        label: 'ファクト結合方式',
        options: { 0: '最新行のみ結合（バグ！）', 1: '時点結合 BETWEEN' },
      },
      historyChanges: { label: '状態変化回数' },
      rapidAttrChurn: { label: '高頻度属性変化' },
    },
    architecture: {
      title: 'SCD時間バージョン管理 & 時点結合パイプライン',
      nodes: {
        'cdc-diff': { label: 'CDCハッシュ差分', role: '追跡属性の変更を検知' },
        'scd-merge': { label: 'SCDマージエンジン', role: '旧期間を閉じて新SKを挿入' },
        'dim-table': { label: '履歴ディメンション', role: '[valid_from, valid_to) + ミニDim' },
        'pit-join': { label: 'As-Ofファクト結合', role: 'order_tsを有効期間へ照合' },
        'bi-view': { label: 'As-Was & As-Isマート', role: '履歴監査と現在値集計' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Type 1は履歴を上書きしますが、Type 2は半開区間[valid_from, valid_to)を持つ新行を追加し過去の注文当時の属性を正確に保持します。',
        codeLines: [
          '-- SCD Type 2 時点結合（半開区間）',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            'Basic顧客がEnterpriseに昇格した際、SCD Type 1を使うDWHでは過去のプラン別売上レポートに何が起きますか？',
          choices: {
            rewrite: '過去のBasic注文も遡及的にEnterpriseへ書き換わり、コホート分析が破損する',
            preserve: 'SQLキャッシュにより過去の注文は自動的にBasicを保持する',
            error: '履歴外部キーロックによりUPDATEが拒否される',
          },
          successFeedback: '正解！Type 1は履歴を消去するため、会計・監査・ML特徴量ではType 2/4/6が必須です。',
          hintFeedback: 'SCD戦略をType 1に変えてPIT AccとLeakedの変化を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          'Type 2でもis_current = TRUEだけで結合すると未来リークが発生します。常に[valid_from, valid_to)または履歴SKで結合してください。',
        codeLines: [
          '-- 旧SCD2行を終了し新バージョンを挿入するアトミックMERGE',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- 続けて新バージョン [eff_ts, 9999-12-31) をINSERT',
        ],
        challenge: {
          prompt:
            'リーク修復: 3件の過去ファクトが最新Enterpriseへ漏洩中！PIT Acc=100%・Leaked=0・ネイティブAs-Is両立（Type 6）を実現してください。',
          successFeedback: 'リークゼロ＆As-Was/As-Is両立！Type 6はType 2行と同期済みType 1最新列を組み合わせます。',
          hintFeedback: 'Type 6（ハイブリッド 1+2+3）と時点結合 BETWEEN を選択してください。',
        },
      },
      advanced: {
        summary:
          '5,000万行の顧客表で一部属性が毎日変化すると純粋なType 2は行爆発を起こします。SCD Type 4は高頻度属性をミニディメンションへ分離します。',
        codeLines: [
          '-- SCD Type 4: 高頻度変動属性をdim_customer_miniへ分離',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- 50M行の基底ディメンション膨張を防止',
        ],
        challenge: {
          prompt:
            'Staff設計課題: 変化回数=4・高頻度変化=4のまま、PIT Acc=100%（Leaked=0）かつStorage <= 1.5xを達成してください。',
          successFeedback: '見事です！Type 4ミニディメンションで容量を3.9x+から1.28xへ抑えつつ100%時点精度を維持しました。',
          hintFeedback: 'Type 4（ミニディメンション）と時点結合 BETWEEN を有効にしてください。',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: 'ファクト粒度とコンフォームド次元',
    summary:
      'トランザクション／定期スナップショット／累積スナップショットを3Dで比較し、ファンアウト罠と準加法残高バグを解消します。',
    params: {
      factType: {
        label: 'ファクト種別',
        options: { 0: 'トランザクション', 1: '定期スナップショット', 2: '累積スナップショット' },
      },
      grainMatch: {
        label: '複数ファクト戦略',
        options: { 0: '直接JOIN（ファンアウト！）', 1: 'コンフォームド Drill-Across' },
      },
      semiAdditiveSafe: {
        label: '残高集計方式',
        options: { 0: '時間軸へ単純SUM()', 1: '期末値 / 日次AVG（安全）' },
      },
      linesPerOrder: { label: '注文あたり明細数' },
      snapshotDays: { label: 'スナップショット日数' },
    },
    architecture: {
      title: 'Kimballバスマトリクス & 複数ファクト Drill-Across',
      nodes: {
        'grain-spec': { label: '粒度コントラクト', role: 'トランザクション / 定期 / 累積' },
        'conformed-dim': { label: 'コンフォームド次元', role: '共通dim_date・dim_customerキー' },
        additivity: { label: '加法性ガード', role: '加法SUM vs 準加法LAST' },
        'bus-matrix': { label: 'Drill-Across CTE結合', role: '結合前に各ファクトを事前集計' },
        'kpi-layer': { label: 'セマンティックKPI層', role: 'ファンアウト皆無の経営指標' },
      },
    },
    tiers: {
      basic: {
        summary:
          'すべてのファクトは単一の原子粒度を宣言する必要があります。注文ヘッダと明細を直接JOINするとヘッダ金額が明細数倍に膨張します。',
        codeLines: [
          '-- 安全なDrill-Across: 各ファクトを共通dim_dateへ事前集計',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            '送料$20の注文に明細が5行ある場合、ヘッダと明細を直接JOINしてSUM(shipping_usd)すると何が起きますか？',
          choices: {
            fanout: '1:N粒度ファンアウトにより送料が5倍（$100）に二重計上される',
            dedup: 'SQLが主キーでヘッダ金額を自動重複排除する',
            null: '粒度が異なるためSUM(shipping_usd)はNULLを返す',
          },
          successFeedback: '正解！複数ファクトは必ずコンフォームド次元へ独立して事前集計してから結合します。',
          hintFeedback: '直接JOIN（ファンアウト！）＋明細数5にしてRev Errorを確認しましょう。',
        },
      },
      intermediate: {
        summary:
          'コンフォームド次元は企業全体のバスマトリクスとなり、販売・在庫・請求の複数プロセスを安全に横断分析できます。',
        codeLines: [
          '-- 累積スナップショットで注文ライフサイクルの各所要時間を追跡',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            'キャズム罠修復: 直接結合で売上が+400%膨張中！明細数5以上のままDrill-Across=SAFE・Rev Error=0%へ復旧してください。',
          successFeedback: 'ファンアウト解消！コンフォームド次元への事前集計で誤差0%を達成しました。',
          hintFeedback: '明細数5以上を保ち、コンフォームド Drill-Across へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          '定期スナップショット（口座残高・在庫数）は準加法です。同日の口座間ではSUM可能ですが、複数日に渡るSUMは厳禁です。',
        codeLines: [
          '-- 準加法定期スナップショット: 口座間はSUM、時間軸はLAST/AVG',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            'Staffセマンティック課題: 定期スナップショット7日以上で、ファンアウトと残高膨張の両方を0%（SAFE）にしてください。',
          successFeedback: '認定セマンティック層完成！複数ファクトと準加法集計の両方を保護しました。',
          hintFeedback: '定期スナップショット＆日数7以上のまま、コンフォームド Drill-Across と期末値/AVG安全を有効にしてください。',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: 'メダリオン・レイクハウス構造',
    summary:
      '3DのBronze・Silver・Gold各層を流れるデータを追跡し、不正行を検疫（Quarantine）へ隔離、小ファイル群をコンパクションします。',
    params: {
      incrementalMode: {
        label: '処理モード',
        options: { 0: '全件再計算', 1: '増分MERGE' },
      },
      quarantineGate: {
        label: '品質ゲート',
        options: { 0: '不正行を通過（危険）', 1: 'デッドレター検疫' },
      },
      compactionOn: {
        label: 'ファイル最適化',
        options: { 0: '小ファイル乱立', 1: 'OPTIMIZE ビンパッキング' },
      },
      badRecordPct: { label: '不正入力率 %' },
      numSources: { label: '上流ソース数' },
    },
    architecture: {
      title: 'Bronze → Silver → Gold メダリオンパイプライン',
      nodes: {
        bronze: { label: 'Bronze生データ層', role: '追記専用イミュータブル履歴ログ' },
        quarantine: { label: 'デッドレター検疫庫', role: 'スキーマ不正・NULL行を隔離' },
        silver: { label: 'Silver準拠層', role: '重複排除・型変換・最適化済みParquet' },
        gold: { label: 'Gold配信マート', role: 'スターマート & ML特徴量テーブル' },
      },
    },
    tiers: {
      basic: {
        summary:
          'メダリオン構成はオブジェクトストレージをBronze（生履歴保持）・Silver（クレンジング＆重複排除）・Gold（BI/AI配信）の3段階に分離します。',
        codeLines: [
          '-- Silver層: Bronzeから重複排除とNULLキー除外を実行',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            '取り込み時に不正行を即削除せず、Bronze層をイミュータブルな追記専用として残すべき理由は？',
          choices: {
            replay: '生データを残せばパーサーのバグ修正後にSilver/Goldを決定論的に再実行でき、データ欠損を防げるため',
            faster: 'オブジェクトストレージではSilverのファイルを削除できないため',
            bi: 'BIダッシュボードはBronzeの生JSONを直接クエリすべきだから',
          },
          successFeedback: '正解！イミュータブルなBronzeはロジック修正時に過去を復元するタイムマシンです。',
          hintFeedback: 'Silverの変換バグで2日間正常データを誤削除した場合を想像してください。',
        },
      },
      intermediate: {
        summary:
          '1件の破損レコードでジョブ全体を停止させる代わりにデッドレター検疫へ分岐し、増分MERGEで計算コストとSLAを制御します。',
        codeLines: [
          '-- 不正行を検疫しつつ実行するSilver増分MERGE',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            'パイプライン修復: 12%の不正入力がGold純度を88%へ下げ、全件再計算が60秒SLAを超過中！純度100%・鮮度<=60sにしてください。',
          successFeedback: 'レイクハウス復旧！検疫でGold純度100%、増分MERGEでSLAを達成しました。',
          hintFeedback: 'デッドレター検疫と増分MERGEを有効にしてください。',
        },
      },
      advanced: {
        summary:
          'ストリーミング取込は数千の小Parquetファイルを生成します。定期的なOPTIMIZE＋Z-Orderで走査速度とメタデータ効率を回復します。',
        codeLines: [
          '-- 小Parquetファイルを最適化し期限切れスナップショットを整理',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            'Staff運用課題: ソース5以上・不正率14%以上で、SLA=MET（純度100%・Silverファイル<=12・鮮度<=55s・コスト<=$25）を達成してください。',
          successFeedback: '本番品質のレイクハウス！増分MERGE＋検疫＋OPTIMIZEで全SLA指標を達成しました。',
          hintFeedback: '増分MERGE・デッドレター検疫・OPTIMIZEビンパッキングをすべて有効にしてください。',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Iceberg & Delta テーブルスナップショット',
    summary:
      'Apache Iceberg / Delta Lakeの不変スナップショット木を3Dで探索し、CoW vs MoR削除ベクトル・OCC競合・タイムトラベルを検証します。',
    params: {
      writeMode: {
        label: '行更新方式',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: '更新行比率 %' },
      concurrentWriters: { label: '同時ライター数' },
      compactionLag: { label: '未最適化デルタ数' },
      timeTravelSnap: { label: 'タイムトラベル版' },
    },
    architecture: {
      title: 'オープンテーブル形式 スナップショット & ACIDコミット木',
      nodes: {
        catalog: { label: 'カタログポインタ', role: '最新metadata.jsonへのアトミックCAS' },
        manifests: { label: 'マニフェスト木', role: 'パーティション境界とファイル統計' },
        storage: { label: 'Parquet + 削除ベクトル', role: '不変データブロック & MoR削除' },
        occ: { label: 'OCC競合検証', role: '重複ファイルコミットの衝突検知' },
        reader: { label: 'タイムトラベル読取', role: 'ロック不要のスナップショット分離' },
      },
    },
    tiers: {
      basic: {
        summary:
          'IcebergとDeltaは新Parquetファイルを書き終えた後にカタログポインタをアトミック切替することで、オブジェクトストレージ上でACIDとタイムトラベルを実現します。',
        codeLines: [
          '-- 監査・ロールバック用に不変の過去スナップショットを参照',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- S4書込中でも読取側は整合的なS2を参照可能',
        ],
        challenge: {
          prompt:
            'S4が同時コミットされている最中に、ロックなしでS2を安全に読み取れる仕組みは？',
          choices: {
            immutable: 'Parquetとマニフェストが不変であり、各スナップショットがexpire_snapshots()まで固有ファイル集合を指すため',
            lock: 'オブジェクトストレージが読取中にPOSIX行ロックで書込を停止するため',
            copy: 'コミットごとに全ファイルの100%を別バケットへ複製するため',
          },
          successFeedback: '正解！不変ファイルの構造共有がロックレスなスナップショット分離を支えています。',
          hintFeedback: 'タイムトラベル版をS4からS2へ動かし共有Parquetブロックを観察しましょう。',
        },
      },
      intermediate: {
        summary:
          'CoWは読取負荷ゼロですが小さなCDC更新で書込増幅が激増します。MoRは軽量な位置削除ベクトルを追記し高速アップサートを実現します。',
        codeLines: [
          '-- 高頻度CDCテーブルにMerge-on-Readを設定',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            '書込増幅を解消: 4%更新×4ライターでWrite Amp 10.5x・OCC 5+回！Write Amp < 2.0xかつOCC <= 2へ改善してください。',
          successFeedback: 'CDC最適化完了！MoRによりファイル全再書込を回避しOCC競合を激減させました。',
          hintFeedback: '更新率<=6%・同時ライター>=4のままMerge-on-Read (MoR)へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          'MoRはコストを読取時へ移すため、コンパクション遅延で削除ベクトルが溜まるとBIが遅くなります。定期的なrewrite_data_files()が不可欠です。',
        codeLines: [
          '-- 蓄積したMoR削除ベクトルを綺麗なParquetへ再統合',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- MoRの高速書込を保ちつつ読取マージ負荷を10%未満に抑制',
        ],
        challenge: {
          prompt:
            'Staff保守課題: MoR・ライター4以上・版=S2のまま未最適化デルタを解消し、Read Merge <= +8%・Write Amp <= 1.5xを達成してください。',
          successFeedback: '理想的な保守バランス！未最適化デルタ0で書込高速かつ読取負荷+7%に抑えました。',
          hintFeedback: 'MoR・ライター>=4・版=2を保ち、未最適化デルタ数を0にしてください。',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault と正規化トレードオフ',
    summary:
      '3DのHub–Link–Satellite星座を探索し、Raw Vault直接BIの結合爆発を確認、PIT/Bridgeマートで監査性と速度を両立します。',
    params: {
      vaultPattern: {
        label: 'アーキテクチャ構成',
        options: { 0: 'Raw Vault直接BI', 1: 'Vault + PIT/Bridgeマート', 2: '直接スターマート' },
      },
      sourceSystems: { label: 'ソースシステム数' },
      schemaDriftFreq: { label: 'スキーマ変動頻度' },
      auditRequired: {
        label: '監査要件',
        options: { 0: '任意', 1: '厳格な不変監査' },
      },
    },
    architecture: {
      title: 'Data Vault 2.0 取込 & PITインフォメーションマート',
      nodes: {
        hubs: { label: 'Hub（ビジネスキー）', role: 'ハッシュ化された不変コア実体' },
        links: { label: 'Link（M:N関連）', role: '粒度に依存しないエンティティ結合' },
        satellites: { label: 'Satellite（文脈属性）', role: 'ソース別追記専用履歴テーブル' },
        'pit-bridge': { label: 'PIT & Bridge表', role: '複数Satelliteの時点タイムスタンプ事前整列' },
        'info-mart': { label: 'スター情報マート', role: '高速4結合BI提供層' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0は実体を追記専用の3要素へ分解します：Hub（ビジネスキー）、Link（多対多関連）、Satellite（ソース別の時間履歴属性）。',
        codeLines: [
          '-- Data Vault 2.0 コアテーブル: Hub + Satellite（追記専用）',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            'Raw Data VaultをセルフサービスBIツールへ直接公開するのがアンチパターンとされる理由は？',
          choices: {
            joins: 'PIT/Bridgeマートなしでは1つの実体復元だけでもHub・Link・複数Satellite間の膨大な時間軸JOINが必要になるため',
            nomath: 'Data Vaultテーブルには数値カラムを格納できないため',
            nosql: 'SQLエンジンはハッシュキーでHubとSatelliteを結合できないため',
          },
          successFeedback: '正解！Data Vaultは書込俊敏性と監査に最適化され、BI読取はPIT/Bridgeスターマートが担います。',
          hintFeedback: 'Raw Vault直接BIとVault + PIT/BridgeマートのBI JoinsとBI Latencyを比較してください。',
        },
      },
      intermediate: {
        summary:
          'Point-in-Time (PIT) テーブルは基準日ごとの各Satellite最新load_tsを事前整列し、重い範囲JOINを高速な等価JOINへ変換します。',
        codeLines: [
          '-- PITテーブルで複数Satelliteをスターディメンションへ統合',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            'BIボトルネック解消: 5ソースのRaw Vault直接クエリが15結合・485ms！監査100%のままBI Joins <= 4・遅延 < 80msにしてください。',
          successFeedback: '両立成功！PIT/Bridgeにより100%監査と高速4結合スター読取を実現しました。',
          hintFeedback: 'ソース5以上を保ち、Vault + PIT/Bridgeマートへ切り替えてください。',
        },
      },
      advanced: {
        summary:
          '直接スターとData Vault + PITは明確なトレードオフです。1〜2個の安定ソースなら直接スター、6以上の変動する規制ソースではVaultが威力を発揮します。',
        codeLines: [
          '-- 6番目の変動ソース追加 = 独立したSatelliteを1つ追加（既存無影響）',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- 既存CRM/課金SatelliteとPITビューは変更不要',
        ],
        challenge: {
          prompt:
            'Staff判断課題: ソース6以上・変動頻度5・厳格監査の条件で、Drift Cost < 12h・監査100%・BI遅延 <= 75msを達成してください。',
          successFeedback: '的確なアーキテクチャ選定！Vault + PIT/Bridgeで改修工数を96hから8hへ圧縮しました。',
          hintFeedback: 'ソース>=6・変動=5・厳格監査のままVault + PIT/Bridgeマートを選択してください。',
        },
      },
    },
  },
};
