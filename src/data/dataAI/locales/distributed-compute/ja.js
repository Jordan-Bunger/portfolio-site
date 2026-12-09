export default {
  'mapreduce-combiner-mechanics': {
    title: 'MapReduce と Combiner の仕組み',
    summary:
      '並列Mapスプリット・ローカルCombiner漏斗・二部グラフのシャッフル網を3Dで追跡し、非結合的なAVG Combinerバグを検知します。',
    params: {
      combinerOn: {
        label: 'ローカルCombiner',
        options: { 0: '無効（生シャッフル）', 1: '有効（Map側事前集約）' },
      },
      aggOp: {
        label: '集約代数',
        options: { 0: 'SUM / COUNT（安全なモノイド）', 1: '生AVG（危険！）' },
      },
      numMappers: { label: '並列Mapper数' },
      numReducers: { label: '並列Reducer数' },
      uniqueKeys: { label: '一意キー数' },
    },
    architecture: {
      title: 'MapReduce スプリット・Combiner・シャッフル構成',
      nodes: {
        mappers: { label: 'Mapワーカー', role: '並列キー・値出力' },
        combiner: { label: 'Map側Combiner', role: '結合的なローカル事前集約' },
        partitioner: { label: 'ハッシュ分割器', role: '決定的 hash(key) % R 振分' },
        shuffle: { label: '二部シャッフル網', role: 'ノード間ソート＆転送' },
        reducers: { label: 'Reduceワーカー', role: '最終マージ＆分散出力' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MapReduceはデータを並列Mapperへ分割し、hash(key) % Rで同一キーを同じReducerへ送ります。ローカルCombinerが通信量を大幅に削減します。',
        codeLines: [
          '# Map + 結合的Combiner（地域別売上集計）',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # Mapperノード上でローカル実行',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            'Map側Combinerがネットワーク・シャッフル容量を最も大きく削減できるのはどんな場合ですか？',
          choices: {
            lowcard: '各Mapper上で多数のレコードが低カーディナリティの同一キーを共有する場合（例：4,800行に対し8地域）',
            unique: 'すべての入力行がグローバルに一意なUUIDをキーに持つ場合',
            sort: 'Reducer数が1のときに限る',
          },
          successFeedback: '正解！キーの重複が多いほどネットワーク転送前に数千行を数件の部分和へ圧縮できます。',
          hintFeedback: 'Combiner有効時に一意キー数8と32のNet Saved %を比較してください。',
        },
      },
      intermediate: {
        summary:
          'Combinerなしでは出力された全ペアがクラスタ網を流れます。Map側事前集約で生データをコンパクトな部分和へ圧縮できます。',
        codeLines: [
          '# PySparkのreduceByKeyは自動でMap側Combinerを注入！',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# NG: rdd.groupByKey().mapValues(sum)   # 全生行をシャッフル',
          '# OK: rdd.reduceByKey(lambda a, b: a + b) # Map側で事前集約',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            '通信ボトルネック解消: 5 Mapperの生シャッフル375 KBを改善し、EXACT結果でNet Saved >= 95%・Total ms < 130msを達成してください。',
          successFeedback: 'ボトルネック解消！Combinerが通信量を99%削減し130ms未満へ短縮しました。',
          hintFeedback: 'SUM / COUNTとMapper>=5のままローカルCombinerを有効にしてください。',
        },
      },
      advanced: {
        summary:
          'Combinerが数学的に成立するのは可換結合的モノイドのみです。生AVG()は重み付き平均を破壊するため必ず(sum, count)組で結合します。',
        codeLines: [
          '# 安全な分散AVG: (sum, count)モノイド組を結合する！',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# 99%シャッフル削減と厳密な加重平均を両立！',
        ],
        challenge: {
          prompt:
            'Staff正確性修正: 6 Mapper×4 Reducerで生AVGが結果を破壊中！安全なモノイドへ切替えEXACT＆Net Saved >= 98%にしてください。',
          successFeedback: '代数的に厳密！モノイド(sum, count)で誤差ゼロと99%通信削減を両立しました。',
          hintFeedback: 'Combiner有効・6 Mapper・4 Reducerのまま集約代数をSUM / COUNTへ切り替えてください。',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'Spark 論理 → 物理 DAG',
    summary:
      'Catalystのプッシュダウン、3D Whole-Stage CodeGenカプセル融合、ステージ境界、リネージ障害復旧を視覚化します。',
    params: {
      predicatePushdown: {
        label: 'Catalystプッシュダウン',
        options: { 0: '無効（遅延フィルタ）', 1: '有効（プッシュダウン＋列刈込）' },
      },
      wholeStageCodegen: {
        label: '実行エンジン',
        options: { 0: 'Volcanoイテレータ（非融合）', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: 'Wide Exchange数' },
      executorLoss: {
        label: 'ノード障害テスト',
        options: { 0: '正常クラスタ', 1: 'Executor喪失を再現' },
      },
      inputGb: { label: 'データ規模 (GB)' },
    },
    architecture: {
      title: 'Spark Catalyst最適化 & Tungsten DAG実行エンジン',
      nodes: {
        'catalyst-parse': { label: '論理アナライザ', role: 'カタログでAST列と型を解決' },
        'catalyst-opt': { label: 'Catalyst最適化', role: '述語プッシュダウン＆列プルーニング' },
        'dag-sched': { label: 'DAGScheduler', role: 'Wide Exchange境界でステージ分割' },
        codegen: { label: 'Whole-Stage CodeGen', role: 'ステージ演算子を1ループへ融合' },
        executors: { label: 'TaskSet & リネージ', role: '実行＋決定的パーティション再計算' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sparkの変換は遅延評価され、Actionが呼ばれるまで論理DAGのみを構築してCatalystによる全体最適化を可能にします。',
        codeLines: [
          '# 遅延変換で論理計画を構築し、Actionで物理実行',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # 論理 -> 物理DAGを確認',
        ],
        challenge: {
          prompt:
            'Sparkが.filter()や.select()を1行ずつ即実行せず遅延評価する理由は？',
          choices: {
            holistic: 'Catalystがクエリ木全体を見てParquetへのフィルタ押込み・列刈込・ループ融合を行ってから読込を開始できるため',
            memory: 'Pythonがcollect()まで関数を実行できないため',
            shuffle: '遅延評価によりシャッフルが一切不要になるため',
          },
          successFeedback: '正解！全体最適化により100 GB走査を22 GB＋単一JITループへ劇的に圧縮します。',
          hintFeedback: 'プッシュダウンとWhole-Stage CodeGenを切り替えてScan GBとRuntimeを比較してください。',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGenはVolcano方式の膨大な仮想関数呼び出しを単一のタイトな生成ループへ置き換え、データをCPUレジスタに保ちます。',
        codeLines: [
          '# EXPLAIN内の *(1) / *(2) Whole-Stage CodeGen 融合印を確認',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- ステージ境界',
          '#    +- *(1) HashAggregate(partial_sum)        # Stage 1 融合',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            '低速プラン修正: 100 GBでVolcano＋遅延フィルタが87秒！PushdownとCodeGenを有効化しRuntime < 22sにしてください。',
          successFeedback: '高速物理計画を達成！I/Oを22 GBへ削減し4演算子を1ループへ融合しました。',
          hintFeedback: 'CatalystプッシュダウンとWhole-Stage CodeGen (JIT) を有効にしてください。',
        },
      },
      advanced: {
        summary:
          '各ステージが決定的リネージを保持するため、Executor喪失時もジョブ全体を再実行せず欠損パーティションのみ再計算します。',
        codeLines: [
          '# 最小シャッフルステージによる耐障害実行',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# 冗長なWide Exchangeを削減しステージを 3 -> 2 へ',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            'Staff耐障害調整: 120 GBでExecutor喪失を再現したまま、DAG最適化（Exchange=1・Pushdown・CodeGen）で合計Runtime <= 20sにしてください。',
          successFeedback: '高速かつ堅牢！実行中のノード喪失を含めても20秒以内に完了しました。',
          hintFeedback: 'Executor喪失と120 GB以上を保ち、Wide Exchange=1＋Pushdown＋CodeGenを設定してください。',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: 'Narrow vs. Wide シャッフルステージ',
    summary:
      '1:1のNarrowパイプラインと全対全Wideシャッフル格子を3Dで対比し、coalesce() vs repartition()と128 MB設計則を体感します。',
    params: {
      opMode: {
        label: '変換種別',
        options: { 0: 'Narrow (filter / coalesce)', 1: 'Wide (groupBy / join)', 2: 'Wide (全面 repartition)' },
      },
      inputPartitions: { label: '入力パーティション数' },
      shufflePartitions: { label: '出力パーティション数' },
      dataGb: { label: 'データ量 (GB)' },
    },
    architecture: {
      title: 'Narrowパイプライン vs. Wide全対全シャッフル構造',
      nodes: {
        'input-parts': { label: '入力パーティション', role: '並列データスプリット' },
        'dep-graph': { label: '依存判定', role: '1:1 Narrow vs M:N Wide 境界' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: 'ディスク書出＆ノード間TCP転送' },
        'output-parts': { label: '出力パーティション', role: '128–256 MB 最適タスクサイズ' },
        sink: { label: 'ステージ出力', role: '次ステージまたはParquet書出' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Narrow変換（map/filter/coalesce）は通信ゼロでローカル実行され、Wide変換（groupBy/join/repartition）は全対全シャッフルを伴います。',
        codeLines: [
          '# NarrowはStage 1完結、groupByがWideシャッフルを発生！',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# 16 -> 8へ通信ゼロで縮小: coalesce(8) を使用',
          'shrunk = narrow.coalesce(8)            # Narrow (0 GB通信)',
          'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            '16パーティションを8へ減らす際、coalesce(8)がrepartition(8)より圧倒的に速い理由は？',
          choices: {
            noshuffle: 'coalesce()はNarrow依存でローカル結合し通信0 GBなのに対し、repartition()は全対全のWideシャッフルを実行するため',
            compress: 'coalesce()がParquet圧縮を無効化するため',
            driver: 'repartition()が全データをDriverへ集めるため',
          },
          successFeedback: '正解！縮小にはcoalesce()、増加や偏り解消にはrepartition()を使い分けます。',
          hintFeedback: 'NarrowとWide（全面repartition）でShuffle GBを見比べてください。',
        },
      },
      intermediate: {
        summary:
          '不要なrepartition()はクラウド課金急増の典型要因です。縮小のみならNarrowなcoalesce()で100%の通信を削減できます。',
        codeLines: [
          '# 縮小時の高コストなrepartition()を置換',
          '# 修正前: df.repartition(8).write.parquet(path)  # 8 GB通信！',
          '# 修正後: df.coalesce(8).write.parquet(path)     # 0 GB通信！',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# ステージを 2 -> 1 へ削減しネットワークI/Oをゼロ化',
        ],
        challenge: {
          prompt:
            'クラウド課金漏れ修正: 8 GBへのrepartition(8)が128辺へ通信！8 GB以上のままShuffle GB=0・Stages=1にしてください。',
          successFeedback: 'シャッフルゼロ達成！Narrow coalesce()で8 GB通信を完全排除しました。',
          hintFeedback: 'データ量>=8 GBのまま変換種別をNarrow (filter / coalesce) にしてください。',
        },
      },
      advanced: {
        summary:
          'Spark既定の200シャッフル分割は4 GBには細かすぎ1 TBには粗すぎます。1パーティション128〜256 MBが黄金比です。',
        codeLines: [
          '# 128–256 MB の最適帯へシャッフルパーティション数を調整',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# 64個超の極小タスクや1 GB超スピルを防止',
        ],
        challenge: {
          prompt:
            'Staff最適化: 4 GBのWide groupByで64分割はTOO TINY！Sizing=OPTIMAL（128–256 MB）かつRuntime < 6.0sに調整してください。',
          successFeedback: '最適サイズ達成！16〜32分割で低オーバーヘッドかつ高速に完了しました。',
          hintFeedback: 'Wide (groupBy / join) & 4 GBのまま出力パーティション数を16・24・32のいずれかへ下げてください。',
        },
      },
    },
  },
  'data-skew-salting': {
    title: 'データスキューとソルティング戦略',
    summary:
      '8レーン3Dタスク群でホットキーが赤い遅延スパイクを生む様子を観察し、キー・ソルティングまたはAQE Skew Splitで平準化します。',
    params: {
      skewPct: { label: 'ホットキー占有 %' },
      saltFactor: { label: 'Saltバケット数' },
      aqeSkewSplit: {
        label: 'AQE Skew Split',
        options: { 0: '無効', 1: '有効（自動分割）' },
      },
      totalRowsM: { label: '総行数 (M)' },
    },
    architecture: {
      title: 'ホットキー検知・複合ソルティング & AQE自動分割',
      nodes: {
        sampler: { label: 'スキュー分析器', role: 'Zipfian巨大キー / NULLを検知' },
        salter: { label: 'Salt / AQE分割器', role: 'rand(0..K-1)付与またはサブタスク分割' },
        executors: { label: '8レーンExecutor群', role: '均等な並列タスク実行' },
        desalt: { label: 'Stage-2 脱ソルト', role: 'ソルトを除去し部分和を統合' },
        output: { label: '均等化出力', role: '99%完了ハングを解消' },
      },
    },
    tiers: {
      basic: {
        summary:
          '分散ステージは最も遅い1タスクに律速されます。75%が単一ホットキーだと1台が詰まり残り7台が99%で遊休します。',
        codeLines: [
          '# NULL/巨大キーによる典型的な99%完了ハング対策',
          'from pyspark.sql import functions as F',
          '# Step 1: ランダムソルト (0..7) を付与し並列部分集計',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            '「199 / 200 タスク完了」で止まったSparkジョブにExecutorノードを増設してもほぼ速くならない理由は？',
          choices: {
            single: 'ホットキー全行が1パーティション＝1タスクへ集中するため、ソルトや分割なしでは増設ノードが遊休するだけだから',
            driver: 'Executor追加でCatalystが無効化されるため',
            network: 'Sparkは最後の10%で常に1台しか使わないため',
          },
          successFeedback: '正解！スキューにハード増設は無力です。ソルティングまたはAQEでホット分割を砕く必要があります。',
          hintFeedback: 'ホットキー75%・Salt=1でCluster Idle %とTask #0の高さを観察してください。',
        },
      },
      intermediate: {
        summary:
          '複合ソルティングはStage 1でホットキーをK個へ分散し、軽量なStage 2でソルトを外して最終集計します。',
        codeLines: [
          '# Salted Join: ファクトへsalt付与(0..7)＋小Dimを8倍展開',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# 各ホットパーティションを1/8へ縮小しOOM/遅延を解消',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            '遅延スパイク撃破: 80%ホットキーで32倍スキュー・85%遊休！AQE無効のままSaltバケットでBALANCED（Skew<=1.2x, <=12s）にしてください。',
          successFeedback: 'スパイク粉砕！8ソルトバケットで48秒から約9秒へ劇的に短縮しました。',
          hintFeedback: 'ホットキー>=80%・AQE無効のままSaltバケット数を8へ引き上げてください。',
        },
      },
      advanced: {
        summary:
          'Spark 3+ AQEは実行時のシャッフル統計から肥大パーティションを自動検知・分割し、手動ソルトなしでスキューを解消します。',
        codeLines: [
          '# Spark 3+ AQE の自動スキュー分割を有効化',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# SQL改変ゼロで実行時に巨大パーティションを自動分割',
        ],
        challenge: {
          prompt:
            'Staffスキュー対策: 85%ホットキー・60M行でBALANCED（Skew<=1.2x・Idle<=5%）かつStage Sec <= 15sを達成してください。',
          successFeedback: '完璧な8レーン均等化！85%極端スキューでも遊休0%・12.7秒を達成しました。',
          hintFeedback: 'ホットキー>=85%・総行数>=60MのままSalt=8（およびAQE Skew Split）を設定してください。',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: 'Broadcast vs. Sort-Merge Join',
    summary:
      '3D Driverビーコンがファクト無シャッフルでハッシュ表を配布するBHJ、Driver OOM境界、大規模Sort-Merge Joinを比較します。',
    params: {
      joinStrategy: {
        label: '結合戦略',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: '小テーブル (MB)' },
      largeTableGb: { label: '大ファクト (GB)' },
      numExecutors: { label: 'Executor数' },
      driverMemMb: { label: 'Driver RAM (MB)' },
    },
    architecture: {
      title: '分散 Broadcast Hash vs. Sort-Merge Join 構造',
      nodes: {
        planner: { label: '結合プランナ', role: '閾値とテーブルサイズを比較' },
        driver: { label: 'Driverブロードキャスト', role: '読取専用ハッシュ表を集約・配布' },
        shuffle: { label: '全対全シャッフル', role: '両テーブルをハッシュ分割 (SMJ)' },
        executors: { label: 'Executor群', role: 'ローカル照合または外部ソートマージ' },
        output: { label: '結合ストリーム', role: '無シャッフルBHJまたはPB級SMJ' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Joinは小さなディメンション（10〜100 MB）を全Executorへ配ることで、巨大なファクト表の通信シャッフルを完全に省きます。',
        codeLines: [
          '# 明示的broadcastヒントで120 GBファクトのシャッフルを排除',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25 MBを全Executorへ配布',
          '    on="product_sk", how="inner"',
          ')  # ファクト側シャッフル 0 GB！',
        ],
        challenge: {
          prompt:
            '80 GBファクトと25 MBディメンションの結合で、Broadcast Hash JoinがSort-Merge Joinより約4倍速い理由は？',
          choices: {
            noshuffle: 'BHJは80 GBファクトのネットワーク転送とソートを完全回避し、各Executorがローカルメモリ上の25 MBコピーへ照合するため',
            skip: 'BHJが80 GBファクトの読込行を省略するため',
            gpu: 'BHJがGPUコアのみで動作するため',
          },
          successFeedback: '正解！80 GBのシャッフル＋ソート回避は分散SQLで最も効果の高い最適化です。',
          hintFeedback: '25 MB設定でBHJとSMJのNet TransferとRuntimeを比較してください。',
        },
      },
      intermediate: {
        summary:
          '統計情報欠落時は30 MBの次元表でもSort-Merge Joinへフォールバックし、120 GBのファクトを無駄にシャッフルしてしまいます。',
        codeLines: [
          '# autoBroadcastJoinThreshold調整またはF.broadcast()指定',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# 転送量が 120 GB -> 0.23 GB へ激減！',
          'result.show()',
        ],
        challenge: {
          prompt:
            '無駄なシャッフル排除: 30 MB次元が120 GB SMJ（約79秒）を誘発！Net Transfer < 1 GB・Runtime < 22s・OOM回避を達成してください。',
          successFeedback: '120 GBシャッフル排除完了！BHJでわずか0.23 GB転送・約19.8秒へ短縮しました。',
          hintFeedback: '大ファクト>=120 GB・小テーブル30 MBのままBroadcast Hash (BHJ) へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          '260 MB表（JVMヒープ上で約650 MBへ膨張）へ強制broadcastすると512 MB DriverがOOM墜落します。SMJへ戻すかDriver RAMを増強します。',
        codeLines: [
          '# 強制broadcastによるDriver OOM墜落を防止',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB Driver RAM！',
          '# 案A: ヒント解除 -> スケーラブルなSort-Merge Join (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# 案B: Driver RAM >= 1024 MB へ増強してからbroadcast',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Staff障害対応: 260 MBへの強制BHJが512 MB DriverをOOM墜落！260 MB+＆100 GB+のままSAFEかつOptimal=YESにしてください。',
          successFeedback: '障害解消！SMJ切替または1024 MB Driver増強で安全かつ最適な実行へ復旧しました。',
          hintFeedback: 'Sort-Merge Join (SMJ) へ切り替えるか、Driver RAMを1024 MBへ引き上げてください。',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: 'ディスクスピル・統合メモリ & AQE',
    summary:
      'Spark統合メモリタンクを3Dで覗き、NVMeスピル溢れとAQEによる実行時パーティション統合・動的BHJ切替を体験します。',
    params: {
      executorHeapGb: { label: 'Executorヒープ (GB)' },
      storageCachePct: { label: '固定キャッシュ %' },
      shuffleDataGb: { label: 'シャッフル量 (GB)' },
      aqeCoalesce: {
        label: 'AQE Coalesce',
        options: { 0: '無効（200固定）', 1: '有効（実行時調整）' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE Dynamic BHJ',
        options: { 0: '静的SMJ計画', 1: '実行時 SMJ → BHJ' },
      },
    },
    architecture: {
      title: '統合メモリ管理・外部ディスクスピル & AQE実行ループ',
      nodes: {
        'unified-mem': { label: '統合メモリプール', role: 'Execution ↔ Storage 動的境界' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Execution RAM内のソートバッファ' },
        'spill-disk': { label: 'NVMeスピル円盤', role: '溢れ時の外部マージソート退避先' },
        'aqe-ctrl': { label: 'AQE実行時プランナ', role: 'パーティション統合＆SMJ→BHJ切替' },
        output: { label: '均等ステージ出力', role: 'ゼロスピル・低GC完了' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sparkは1つの統合メモリプールをExecution（シャッフル/ソート）とStorage（.cache()）で共有し、不足時はクラッシュせずディスクへスピルします。',
        codeLines: [
          '# 不要キャッシュを解放してExecutionへ十分なRAMを確保！',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # Storageメモリを消費',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # ExecutionへRAMを返還',
          '# 回避可能なUnsafeExternalSorterディスクスピルを防止',
        ],
        challenge: {
          prompt:
            '中間DataFrameへ過剰に.cache()すると逆にSpark結合が遅くなる理由は？',
          choices: {
            starve: '固定Storageキャッシュが統合プール内のExecutionメモリを圧迫し、ディスクスピルとGC停止を招くため',
            disk: '.cache()がParquet列指向読込を無効化するため',
            single: '.cache()が後続ステージを1スレッドに制限するため',
          },
          successFeedback: '正解！複数回再利用するDataFrameのみキャッシュし、使い終わったら即unpersist()します。',
          hintFeedback: '固定キャッシュ%を10%から70%へ上げ、Disk Spill急増を観察してください。',
        },
      },
      intermediate: {
        summary:
          'AQEはステージ間の実測バイト数に基づき物理計画を再最適化し、200個の小パーティション統合や過大見積もりSMJのBHJ降格を行います。',
        codeLines: [
          '# Spark 3+ Adaptive Query Execution (AQE) を全面有効化',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# 手動パーティション推測と実行時スピルを解消',
        ],
        challenge: {
          prompt:
            'スピル停止: 60%キャッシュ＋静的SMJ（12 GBヒープ）で8.9 GBスピル！Shuffle>=16 GB・Heap<=16 GBのままSpill=0 GB・OPTIMALへ。',
          successFeedback: 'ゼロスピルOPTIMAL達成！キャッシュ削減＋AQEで8.9 GBスピルを完全排除しました。',
          hintFeedback: '固定キャッシュを10〜20%へ下げ、AQE CoalesceとAQE Dynamic BHJを有効にしてください。',
        },
      },
      advanced: {
        summary:
          '24 GB超のシャッフルではヒープサイズ・unpersist()・AQE Dynamic Broadcastの三位一体調整が数分間の外部ソートを回避します。',
        codeLines: [
          '# 24 GB+重シャッフル向け本番メモリ＋AQEチューニング',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# ゼロスピル＋最適化パーティション＋10秒未満実行',
        ],
        challenge: {
          prompt:
            'Staff性能調整: Shuffle >= 24 GB・Heap <= 20 GBでDisk Spill=0 GB・OPTIMAL・Runtime <= 8.0sを達成してください。',
          successFeedback: '熟練のSparkチューニング！20 GBヒープで0 GBスピル・約6.7秒を実現しました。',
          hintFeedback: 'Heap=20 GB・キャッシュ=10%にし、AQE CoalesceとAQE Dynamic BHJを有効にしてください。',
        },
      },
    },
  },
};
