export default {
  'kafka-partitions-offsets': {
    title: 'Kafka トピック・パーティション・オフセット',
    summary:
      '単調増加オフセットを持つ3D追記専用コミットログを探索し、Key-HashとRound-Robinの順序差やacks=all ISR耐障害性を検証します。',
    params: {
      partitionStrategy: {
        label: 'パーティショナ',
        options: { 0: 'Round-Robin（キーなし）', 1: 'Key-Hash hash(k) % P' },
      },
      acksMode: {
        label: 'Producer耐久性',
        options: { 0: 'acks=0（応答待ちなし）', 1: 'acks=1（リーダーのみ）', 2: 'acks=all（ISR耐久）' },
      },
      numPartitions: { label: 'パーティション数' },
      brokerFail: {
        label: 'ブローカー障害',
        options: { 0: '正常ブローカー', 1: 'リーダー墜落を再現' },
      },
      eventsKps: { label: 'トラフィック (k/s)' },
    },
    architecture: {
      title: 'Kafka 追記専用コミットログ & ISRレプリケーション構造',
      nodes: {
        producer: { label: 'Kafka Producer', role: 'バッチ送信＋acks=all設定' },
        partitioner: { label: 'Key-Hashルータ', role: '決定的 hash(key) % P 順序保証' },
        'broker-log': { label: 'パーティションログ', role: '不変の連番オフセットセグメント' },
        isr: { label: 'In-Syncレプリカ', role: 'データ消失ゼロのクォーラム複製' },
        consumers: { label: 'オフセット読取群', role: '独立してリプレイ可能な読取位置' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Kafkaトピックは不変の追記専用パーティションに分割されます。順序は単一パーティション内でのみ保証されるため、エンティティIDをキーに指定します。',
        codeLines: [
          '# 厳密なFIFO順序のため key=order_id を付けて送信',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # order_42を同一パーティションへ',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # 対象パーティション内で単調増加オフセットが割り当てられる',
        ],
        challenge: {
          prompt:
            'order_42のOrderCreatedとOrderCancelledをkey=None（Round-Robin）で4パーティションへ送ると何が起き得ますか？',
          choices: {
            order: '2つのイベントが別パーティションへ分散し、OrderCancelledがOrderCreatedより先に処理される恐れがある',
            reject: 'Kafkaはキーのないメッセージを拒否する',
            slow: '全イベントが自動的にPartition 0へ統合される',
          },
          successFeedback: '正解！エンティティ単位の順序が必要な場合は必ずエンティティIDをキーにします。',
          hintFeedback: 'パーティショナをRound-Robinへ変えてKey OrderがBROKENになるのを確認してください。',
        },
      },
      intermediate: {
        summary:
          'acks=1はリーダーのページキャッシュ書込直後にACKを返すため、フォロワー複製前にリーダーが落ちるとACK済みデータが失われます。',
        codeLines: [
          '# データ欠損ゼロの本番Producer設定',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # 全ISRの書込完了を待機',
          '    "enable.idempotence": True,    # 順序保証＋重複排除',
          '}  # ブローカー側 min.insync.replicas = 2 と併用',
        ],
        challenge: {
          prompt:
            '順序＆欠損修復: リーダー墜落下でRound-Robin＋acks=1は18件欠損＆順序崩壊！STRICTかつLost Events=0を達成してください。',
          successFeedback: '欠損ゼロ＆厳密順序！Key-Hash＋acks=allでリーダー障害を無傷で乗り切りました。',
          hintFeedback: 'リーダー墜落を保ち、Key-Hashとacks=all（ISR耐久）へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          '後からパーティション数を増やすとhash(key) % Pの割当先がずれるため、acks=all時のピーク流量に合わせ事前サイジングします。',
        codeLines: [
          '# acks=all時のピーク耐力に合わせて事前にパーティション設計',
          '# 90k events/s / ~19k per partition => >= 5 パーティション',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # 飽和を防ぎつつ安定したキーハッシュを維持',
        ],
        challenge: {
          prompt:
            'Staff容量計画: 90k/s＋リーダー墜落下でDurability=SAFE（STRICT・0 Lost・Cap>=90k/s・Ack<10ms）を達成してください。',
          successFeedback: '本番強度トピック完成！5〜6パーティション＋Key-Hash＋acks=allで90k/sを無欠損処理。',
          hintFeedback: '90k/s＋リーダー墜落のままKey-Hash・acks=all・パーティション5〜6へ設定してください。',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: 'Consumer Group とリバランス',
    summary:
      'パーティション独占所有を3Dで可視化し、パーティション超の増設による遊休PodとCooperative Stickyの無停止切替を体感します。',
    params: {
      rebalanceProto: {
        label: 'リバランス方式',
        options: { 0: 'Eager（全停止）', 1: 'Cooperative Sticky' },
      },
      numPartitions: { label: 'パーティション数' },
      numConsumers: { label: 'Consumer数' },
      incomingKps: { label: '流入レート (k/s)' },
      perConsumerKps: { label: 'Consumer能力 (k/s)' },
    },
    architecture: {
      title: 'Group Coordinator & Cooperative Sticky 割当構成',
      nodes: {
        coordinator: { label: 'Group Coordinator', role: 'ハートビートと世代管理' },
        rebalance: { label: 'Sticky Assignor', role: '段階的・協調的な所有権移行' },
        workers: { label: 'Consumer群', role: '1パーティション最大1Consumerの排他権' },
        'lag-mon': { label: 'ラグ & 背圧監視', role: 'latest_offset − committed_offset 監視' },
        offsets: { label: '__consumer_offsets', role: '永続グループチェックポイント' },
      },
    },
    tiers: {
      basic: {
        summary:
          '1つのConsumer Group内で各パーティションは最大1台のConsumerしか読めません。パーティション数より多いConsumerは完全に遊休します。',
        codeLines: [
          '# Cooperative StickyリバランスでConsumer Groupに参加',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # 処理完了後に明示コミット',
          '})',
        ],
        challenge: {
          prompt:
            '4パーティションのトピックでラグが発生中。KubernetesのConsumerを4台から8台へ増やすとスループットはどれだけ増えますか？',
          choices: {
            none: '増加ゼロ — グループ内1パーティション1Consumer上限により追加4台は完全遊休する',
            double: 'Kafkaが各パーティションを半分に分割し即2倍になる',
            crash: 'パーティションロック例外でクラッシュする',
          },
          successFeedback: '正解！パーティション数がConsumer Group並列度の絶対上限です。',
          hintFeedback: 'パーティション4・Consumer 8にしてActive/Idleを確認してください。',
        },
      },
      intermediate: {
        summary:
          '従来のEagerリバランスは再起動時に全パーティションを一斉剥奪し全停止させます。Cooperative Stickyは影響分だけを無停止移行します。',
        codeLines: [
          '# Cooperative Stickyでデプロイ時の全停止ラグを排除',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # 静的メンバー',
          'conf["session.timeout.ms"] = 45000  # ローリング再起動を吸収',
          '# 影響のないパーティションは0ms停止で処理継続',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            '遊休＆停止解消: 4パーティションに8 Consumerで4台無駄＋Eagerで1,180ms停止！Idle=0・Pause=0ms・Lag=0を達成してください。',
          successFeedback: 'クリーンなスケール！Cooperative Stickyで停止ゼロ、4:4で無駄Podを撤廃しました。',
          hintFeedback: 'Cooperative Stickyへ切替えConsumer数をパーティション数（4と4）に揃えてください。',
        },
      },
      advanced: {
        summary:
          '流入100k/s・1台15k/sの負荷には、Cooperative Stickyのもとでパーティション（>=7）とConsumer（>=7）を同時スケールします。',
        codeLines: [
          '# 100k/sを無ラグ・無遊休で捌くための同時スケーリング',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) トピックを >= 7 パーティションへ拡張',
          '# 2) K8s HPAをちょうど7レプリカへ調整（遊休ゼロ）',
          '# 3) cooperative-sticky で 0 ms 移行を維持',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            'Staff自動スケール: 流入100k/s・能力15k/sでHealth=OPTIMAL（Lag=0・Idle=0・Pause=0ms）を達成してください。',
          successFeedback: 'ラグゼロ・無駄ゼロ・停止ゼロ！7〜8パーティション＆Consumerで100k/sを余裕処理。',
          hintFeedback: 'Cooperative Stickyを有効にし、パーティションとConsumerの両方を7または8にしてください。',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: 'イベント時刻とウォーターマーク',
    summary:
      '順序乱れイベントを掃く3Dウォーターマーク硝子壁を観察し、網羅性vs遅延の最適点とアイドルパーティション停止解除を学びます。',
    params: {
      clockMode: {
        label: '時刻セマンティクス',
        options: { 0: '処理時刻（サーバー時計）', 1: 'イベント時刻 + Watermark' },
      },
      watermarkDelaySec: { label: 'Watermark猶予 (s)' },
      networkJitterSec: { label: 'ネットワーク揺らぎ (s)' },
      idlePartition: {
        label: '無通信パーティション',
        options: { 0: 'すべて稼働', 1: '1パーティション無通信' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: '無効（停止リスク！）', 1: '有効（無通信除外）' },
      },
    },
    architecture: {
      title: 'イベント時刻Watermark生成 & 複数パーティションMin統合',
      nodes: {
        extractor: { label: '時刻抽出器', role: 'ペイロードからevent_tsを取得' },
        'watermark-gen': { label: 'Watermark生成器', role: 'W(t) = max_event_ts − 猶予' },
        'idle-guard': { label: 'アイドル検知器', role: '無通信パーティションをmin()から除外' },
        'window-op': { label: 'Event-Time演算子', role: '順不同到着を安全にバッファ' },
        sink: { label: 'ウィンドウ発火出力', role: '決定論的に閉じた集計を出力' },
      },
    },
    tiers: {
      basic: {
        summary:
          '処理時刻は到着時の時計に依存しリプレイで値が狂います。イベント時刻＋ウォーターマークなら発生時刻基準で再現性が保たれます。',
        codeLines: [
          '# PySpark Structured Streaming: Event Time + 10秒Watermark',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# 昨日のKafkaログを再読込しても厳密に同じ結果！',
        ],
        challenge: {
          prompt:
            'Watermark猶予を2秒から10秒へ増やすと網羅性（Accuracy）が上がる一方で出力遅延が増える理由は？',
          choices: {
            tradeoff: 'ウィンドウを閉じて出力する前に、順不同で遅れて届くイベントをより長く待機するため',
            cpu: '長いWatermarkが並列パーティションを無効化するため',
            drop: '長いWatermarkが自動でより多くのイベントを捨てるため',
          },
          successFeedback: '正解！Watermark猶予はストリーム処理の根本トレードオフ（網羅性 vs 遅延）を司ります。',
          hintFeedback: 'Watermark猶予を2s→10sへ動かしAccuracy %とEmit Delayを見てみましょう。',
        },
      },
      intermediate: {
        summary:
          '処理時刻は遅延モバイルイベントを誤った時間帯へ計上します。P99揺らぎに合わせたEvent Time＋Watermarkで100%精度を取り戻します。',
        codeLines: [
          '# Flink 有界順不同 WatermarkStrategy',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# max_event_tsから10秒遅れまでのイベントを正確に捕捉',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            '順不同バグ修正: 10s揺らぎ下で処理時刻が40%誤集計！Event Timeへ切替えAccuracy 100%かつEmit Delay <= 11sにしてください。',
          successFeedback: '100%決定論的精度！8〜10s猶予で全揺らぎを吸収し11s以内に発火しました。',
          hintFeedback: 'Event Time + Watermarkへ切替えWatermark猶予を8〜10sに設定してください。',
        },
      },
      advanced: {
        summary:
          'グローバルWatermarkは全パーティションのmin()で決まるため、1つでも無通信パーティションがあるとwithIdleness()なしでは全ウィンドウが永久停止します。',
        codeLines: [
          '# 無通信パーティションによるグローバルWatermark凍結を防止！',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # 本番必須！',
          '# 無通信パーティションをアイドル扱いにしmin()を前進させる',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            '本番ストール解除: 無通信パーティションでEmit DelayがSTALLED！12s揺らぎ＆無通信のまま100% Accuracy・<= 12sへ復旧してください。',
          successFeedback: 'ストール解除！withIdleness()＋10〜11s猶予で100%精度かつ<=12s発火を達成。',
          hintFeedback: '1パーティション無通信＆12s揺らぎのままwithIdleness()を有効化し猶予を10〜11sにしてください。',
        },
      },
    },
  },
  'windows-late-data': {
    title: 'ウィンドウ処理と遅延データ対策',
    summary:
      'Tumbling・Sliding・Sessionの3DウィンドウとAllowed Lateness猶予ハローを切り替え、RocksDB状態量とSide Output退避を最適化します。',
    params: {
      windowType: {
        label: 'ウィンドウ種別',
        options: { 0: 'Tumbling（固定非重複）', 1: 'Sliding（重複移動）', 2: 'Session（無活動区切）' },
      },
      lateHandling: {
        label: '極遅延ポリシー',
        options: { 0: '無言ドロップ（欠損！）', 1: '訂正 + Side Output' },
      },
      allowedLatenessSec: { label: 'Allowed Lateness (s)' },
      lateEventDelaySec: { label: '遅延到着 (s)' },
      windowSizeSec: { label: 'ウィンドウ幅 / ギャップ (s)' },
    },
    architecture: {
      title: 'ステートフル・ウィンドウ、Allowed Lateness & Side-Output',
      nodes: {
        assigner: { label: 'ウィンドウ割当器', role: 'Tumbling / Sliding / Session 区分' },
        'state-store': { label: 'RocksDB状態ストア', role: 'Watermark＋猶予までペイン保持' },
        'late-router': { label: '遅延ルータ', role: '猶予内は訂正、超過はSide-Outへ' },
        sinks: { label: 'Upsert + Side出力', role: '冪等Upsertと非同期補完バケット' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tumblingは固定非重複、Slidingは移動集計用に重複し、Sessionは無活動ギャップを境にユーザー行動の塊を動的にまとめます。',
        codeLines: [
          '# Allowed Lateness + Side Output タグ付き Flink/Beam ウィンドウ',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            '20秒以内の連続クリックを1セッションとし、20秒無操作で閉じる行動集計に最適なウィンドウ種別は？',
          choices: {
            session: 'Session Window — 近接イベントを動的結合し無活動ギャップ満了で閉じる',
            tumbling: 'Tumbling Window — 時計の20秒境界で機械的に切断する',
            global: 'トリガーなしのGlobal Window',
          },
          successFeedback: '正解！Sessionウィンドウは時計の区切りでアクティブ行動を分断せず実態に沿います。',
          hintFeedback: 'ウィンドウ種別をSessionへ切替えて可変幅3Dドームを確認してください。',
        },
      },
      intermediate: {
        summary:
          '既定ではWatermark＋Allowed Lateness後の到着は黙って捨てられます。Side Outputへ逃がせばRocksDBを肥大させず100%網羅できます。',
        codeLines: [
          '# 無言ドロップを防ぎ極遅延データをSide Outputで保護',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# 本線は低遅延を維持、Side Outputが非同期補完を担当',
          'agg.sink_to(postgres_upsert_sink)  # 訂正更新を冪等反映',
          '# 欠損ゼロとRocksDBメモリ上限を両立！',
        ],
        challenge: {
          prompt:
            '無言欠損を停止: +18s遅延が5s猶予を超え10%欠損中！State MB <= 180 MBのままComplete 100%（Lost 0%）を達成してください。',
          successFeedback: '軽量ステートで100%網羅！訂正＋Side Outputが極遅延イベントを全捕捉します。',
          hintFeedback: '極遅延ポリシーを訂正 + Side Outputへ切り替えてください。',
        },
      },
      advanced: {
        summary:
          'Slidingウィンドウは重複倍率分だけ状態RAMを増幅します。Allowed Latenessを短く抑え、極遅延はSide Outputへ委ねるのが定石です。',
        codeLines: [
          '# 短いAllowed LatenessでSlidingウィンドウのRocksDB容量を抑制',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # RocksDBをスリム化',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# メモリ爆発なしで100%データ完全性を確保',
        ],
        challenge: {
          prompt:
            'Staff状態チューニング: Sliding(>=40s)＋30s猶予でState > 1,100 MB！+28s遅延で100% CompleteかつState MB <= 550 MBへ。',
          successFeedback: '引き締まったRocksDB！猶予0〜5s＋Side Outputでメモリを55%超削減し100%網羅。',
          hintFeedback: 'Sliding・>=40s・+28s遅延のまま訂正＋Side Outputを有効化しAllowed Latenessを0〜5sへ下げてください。',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: 'Exactly-Once と冪等Producer',
    summary:
      '3Dリトライ嵐をトランザクションパイプラインへ流し、PID+Seq・2PC・read_committed・冪等Sink UPSERTで重複ゼロを実現します。',
    params: {
      idempotentProducer: {
        label: 'Producer PID+Seq',
        options: { 0: '無効（リトライ重複）', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: '2PCトランザクション',
        options: { 0: '無効', 1: '2PC有効' },
      },
      readCommitted: {
        label: 'Consumer分離レベル',
        options: { 0: 'read_uncommitted（汚読！）', 1: 'read_committed（安全）' },
      },
      idempotentSink: {
        label: '外部Sink書込',
        options: { 0: '単純INSERT（二重計上！）', 1: '冪等UPSERTキー' },
      },
      retryStorm: {
        label: 'ネットワーク障害',
        options: { 0: '平穏ネットワーク', 1: 'リトライ嵐発生中' },
      },
    },
    architecture: {
      title: 'エンドツーエンド Exactly-Once (PID+Seq + 2PC + 冪等Sink)',
      nodes: {
        producer: { label: '冪等Producer', role: '(PID, Seq#)単調連番の重複防御盾' },
        'tx-coord': { label: '2PC調整器', role: '出力＋オフセットのアトミック確定' },
        consumer: { label: 'Read-Committed読取', role: 'アボート済みバッチを除外' },
        sink: { label: '冪等Sink DB', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          '分散ストリームの「実質1回処理」は、冪等リトライ・2PCトランザクション・重複排除Sinkの3層防御で成立します。',
        codeLines: [
          '# 冪等＋トランザクション Produce-Transform-Consume ループ',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # 出力とオフセットを原子確定！',
          '# Consumer側は isolation.level = "read_committed" を指定',
        ],
        challenge: {
          prompt:
            'ACK紛失後のProducer再送に対し、enable.idempotence=Trueが重複記録を防ぐ仕組みは？',
          choices: {
            seq: 'ブローカーがパーティション毎に(PID, SequenceNumber)を追跡し、確定済み連番の再送をO(1)で破棄するため',
            hash: 'Kafkaが7日分のログ全体をSHA-256照合するため',
            tcp: 'TCPがブローカー再起動を跨いで再送を禁止するため',
          },
          successFeedback: '正解！数バイトの(PID, Seq#)状態だけでProducer再送をO(1)冪等化できます。',
          hintFeedback: 'リトライ嵐中にProducer PID+Seqを切替えてDuplicatesが14→0へ下がる様子を見てください。',
        },
      },
      intermediate: {
        summary:
          '2PCトランザクションは出力メッセージと消費オフセットを単一コミットで結び付け、障害時の二重出力を防ぎます。',
        codeLines: [
          '# 冪等性とtransactional.idの両方を有効化',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            'リトライ重複解消: 14件の重複がブローカーへ侵入！PID+Seqと2PCを有効化しEnd-to-End=EXACT（重複0・汚読0）にしてください。',
          successFeedback: '嵐の中でも重複ゼロ！PID+Seq＋2PCがストリーム基盤を確実に保護します。',
          hintFeedback: 'リトライ嵐を維持し、Producer PID+Seqと2PCトランザクションを有効化してください。',
        },
      },
      advanced: {
        summary:
          'Kafka EOSはKafka境界で終わります。read_committed忘れは汚読を招き、外部DBへの単純INSERTは再起動時に二重課金します。',
        codeLines: [
          '# Kafka -> 外部DB Sink を貫く完全E2E-EOS',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# 外部Sink SQL (Postgres / Iceberg / Snowflake MERGE):',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- 冪等Sink防御！',
        ],
        challenge: {
          prompt:
            'Staff E2E監査: 汚読6件とSink二重計上9件が残存！Guarantee=E2E-EOS（重複0・汚読0・EXACT）を達成してください。',
          successFeedback: '完全E2E-EOS達成！read_committed＋冪等UPSERTでConsumerと外部DBの両境界を封鎖しました。',
          hintFeedback: 'リトライ嵐のままread_committedと冪等UPSERTキーを有効にしてください。',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: 'Change Data Capture と Outbox',
    summary:
      '3D OLTP＋Outbox＋WALテープ（Debezium）を観察し、Dual-Write分断を解消、3% DB負荷でHard DELETEまで完全同期します。',
    params: {
      cdcPattern: {
        label: 'キャプチャ構成',
        options: {
          0: 'アプリ Dual-Write（危険！）',
          1: 'updated_at ポーリングCDC',
          2: 'Outbox + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: 'クラッシュ窓 %' },
      deleteOpsPct: { label: '物理DELETE比率 %' },
      txPerSec: { label: 'OLTP書込 tx/s' },
    },
    architecture: {
      title: 'Transactional Outbox & WALログ型CDC (Debezium)',
      nodes: {
        'oltp-db': { label: '主OLTP + Outbox', role: '単一ACID確定（orders + outbox）' },
        'wal-cdc': { label: 'WAL / Debezium読取', role: 'テーブル走査ゼロの連続ログ購読' },
        'kafka-bus': { label: 'Kafkaイベントバス', role: '順序保証ドメインイベント＋墓標' },
        'mat-views': { label: 'マテリアライズドビュー', role: 'レイクハウス・検索・特徴量同期' },
      },
    },
    tiers: {
      basic: {
        summary:
          'アプリからPostgres書込後にkafka.send()するDual-Writeは、間のクラッシュでDBとイベントバスが永久に乖離する重大バグです。',
        codeLines: [
          '-- Transactional Outbox: 注文とイベントを単一ACIDで確定！',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- DebeziumがPostgres WALからKafkaへ原子配信！',
        ],
        challenge: {
          prompt:
            'Transactional Outboxが遅い分散XA 2PCなしでDual-Write問題を解決できる理由は？',
          choices: {
            atomic: '業務行とOutboxイベントが単一PostgresのローカルACID内で同時確定し、WAL CDCが確定行を確実にKafkaへ流すため',
            retry: 'Kafkaが確定済みPostgresトランザクションを自動ロールバックするため',
            poll: 'OutboxがPostgresのACID耐久性を無効化するため',
          },
          successFeedback: '正解！ローカル単一DB ACID＋非同期WALテイリングがイベント配信の黄金則です。',
          hintFeedback: 'App Dual-WriteとOutbox + WAL CDCでLost/Ghostを比較してください。',
        },
      },
      intermediate: {
        summary:
          'Dual-Writeは墜落で欠損し、ポーリングは物理DELETEを取り逃してOLTPを圧迫します。WAL CDCは両方を3%負荷で解決します。',
        codeLines: [
          '-- Debezium WAL CDC用 Postgres論理レプリケーション設定',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- DebeziumがWALを連続読取（負荷~3%・遅延<100ms）',
          '-- 物理DELETEはKafkaトゥームストーン(key, value=NULL)を送信',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            'スプリットブレイン解消: 9%クラッシュ×2,500 tx/sで22件/s消失！Sync=ATOMIC（欠損0・DELETE漏れ0・DB Load<=5%）へ。',
          successFeedback: '分断解消！Outbox＋WAL CDCで消失ゼロ・DB負荷3%を達成しました。',
          hintFeedback: 'Crash>=9%・tx/s>=2500のままOutbox + WAL CDC (Debezium) へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          '4,500+ tx/s＆20%物理DELETE環境ではポーリングがDB負荷65%超を招き削除も欠落します。WAL CDCなら100ms未満でc/u/d完全同期します。',
        codeLines: [
          '-- WAL CDCオペコード(c/u/d)を反映する下流レイクハウスMERGE',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- 物理削除を厳密同期',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- 3% OLTP負荷でサブ秒鮮度を実現',
        ],
        challenge: {
          prompt:
            'Staff CDC移行: 4,500 tx/s＆20% DELETEのポーリングが68%負荷・90件削除漏れ！ATOMIC・Load<=5%・遅延<150msへ移行してください。',
          successFeedback: 'ゼロドリフトWAL CDC稼働！DB負荷68%→3%、遅延15s→85msへ劇的改善しました。',
          hintFeedback: 'tx/s>=4500＆DELETE>=20%を保ちOutbox + WAL CDC (Debezium) へ移行してください。',
        },
      },
    },
  },
};
