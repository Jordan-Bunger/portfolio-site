export default {
  'kafka-partitions-offsets': {
    title: 'Kafka-Topics, Partitionen & Offsets',
    summary:
      'Erkunde parallele 3D Append-Only Commit-Logs mit monotonen Offsets, vergleiche Key-Hash vs. Round-Robin und überstehe Broker-Ausfälle mit acks=all.',
    params: {
      partitionStrategy: {
        label: 'Partitionierer',
        options: { 0: 'Round-Robin (Kein Schlüssel)', 1: 'Key-Hash hash(k) % P' },
      },
      acksMode: {
        label: 'Producer-Haltbarkeit',
        options: { 0: 'acks=0 (Fire & Forget)', 1: 'acks=1 (Nur Leader)', 2: 'acks=all (ISR-sicher)' },
      },
      numPartitions: { label: 'Topic-Partitionen' },
      brokerFail: {
        label: 'Broker-Störung',
        options: { 0: 'Gesunde Broker', 1: 'Leader-Absturz simulieren' },
      },
      eventsKps: { label: 'Traffic (k/s)' },
    },
    architecture: {
      title: 'Kafka Append-Only Commit-Log & ISR-Architektur',
      nodes: {
        producer: { label: 'Kafka-Producer', role: 'Batching + acks=all Konfiguration' },
        partitioner: { label: 'Key-Hash-Router', role: 'Deterministische hash(key) % P Ordnung' },
        'broker-log': { label: 'Partitions-Logs', role: 'Unveränderliche sequenzielle Offset-Segmente' },
        isr: { label: 'In-Sync-Replikate', role: 'Quorum-Replikation ohne Datenverlust' },
        consumers: { label: 'Offset-Leser', role: 'Unabhängige, wiederholbare Lesecursor' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein Kafka-Topic besteht aus unveränderlichen Append-Only-Partitionen. Reihenfolge gilt nur innerhalb einer Partition — deshalb nutzt man hash(key) % P.',
        codeLines: [
          '# Lebenszyklus-Events mit key=order_id für strikte FIFO-Reihenfolge senden',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # routet order_42 in dieselbe Partition',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # Monotoner Offset sequenziell in der Zielpartition vergeben',
        ],
        challenge: {
          prompt:
            'Du sendest OrderCreated und OrderCancelled für order_42 mit key=None (Round-Robin) an 4 Partitionen. Was kann passieren?',
          choices: {
            order: 'Beide Events landen in verschiedenen Partitionen, sodass ein Consumer OrderCancelled VOR OrderCreated verarbeiten kann',
            reject: 'Kafka lehnt Nachrichten ohne Schlüssel ab',
            slow: 'Alle Events werden automatisch in Partition 0 zusammengeführt',
          },
          successFeedback: 'Genau! Übergib immer die Entitäts-ID als Partitionsschlüssel, sobald Reihenfolge pro Entität zählt.',
          hintFeedback: 'Schalte Partitionierer auf Round-Robin (Kein Schlüssel) und beobachte Key Order.',
        },
      },
      intermediate: {
        summary:
          'Bei acks=1 bestätigt der Leader sofort aus dem Page Cache — stürzt er vor Replikation ab, gehen bestätigte Events verloren.',
        codeLines: [
          '# Haltbaren Produktions-Producer konfigurieren (kein Verlust)',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # auf alle In-Sync-Replikate warten',
          '    "enable.idempotence": True,    # strikte Ordnung + keine Duplikate',
          '}  # Kombiniere mit Broker min.insync.replicas = 2',
        ],
        challenge: {
          prompt:
            'Ordnung & Verlust beheben: Bei Leader-Absturz verliert Round-Robin + acks=1 18 Events und bricht Ordnung! Erreiche STRICT und 0 Lost Events.',
          successFeedback: 'Kein Verlust + strikte Ordnung! Key-Hash + acks=all überstehen Leader-Ausfälle sauber.',
          hintFeedback: 'Behalte Leader-Absturz aktiv, wähle Key-Hash und acks=all (ISR-sicher).',
        },
      },
      advanced: {
        summary:
          'Dimensioniere Topic-Partitionen vorab für Spitzenlast mit acks=all, da nachträgliche Änderungen die hash(key) % P Zuordnung verschieben.',
        codeLines: [
          '# Partitionen für dauerhafte acks=all Spitzenlast vorab auslegen',
          '# 90k Events/s / ~19k pro Partition => >= 5 Partitionen!',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # Vermeidet Sättigung bei stabiler Key-Hash-Zuordnung',
        ],
        challenge: {
          prompt:
            'Staff-Kapazität: Erreiche bei 90k/s Traffic MIT Leader-Absturz Durability = SAFE (STRICT, 0 Lost, Cap >= 90k/s, Ack < 10 ms)!',
          successFeedback: 'Produktionsreif! 5–6 Partitionen + Key-Hash + acks=all schlucken 90k/s verlustfrei.',
          hintFeedback: 'Behalte Traffic >= 90k/s und Leader-Absturz, wähle Key-Hash, acks=all und 5–6 Partitionen.',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: 'Consumer Groups & Rebalancing',
    summary:
      'Ordne Partitionen in 3D exklusiven Consumern zu, erkenne Leerlauf-Pods oberhalb der Partitionszahl und beseitige Pausen mit Cooperative Sticky.',
    params: {
      rebalanceProto: {
        label: 'Rebalance-Protokoll',
        options: { 0: 'Eager (Stop-the-World)', 1: 'Cooperative Sticky' },
      },
      numPartitions: { label: 'Topic-Partitionen' },
      numConsumers: { label: 'Group-Consumer' },
      incomingKps: { label: 'Eingangsrate (k/s)' },
      perConsumerKps: { label: 'Consumer-Kapazität (k/s)' },
    },
    architecture: {
      title: 'Kafka Group Coordinator & Cooperative Sticky Zuweisung',
      nodes: {
        coordinator: { label: 'Group Coordinator', role: 'Heartbeats & Member-Generationen' },
        rebalance: { label: 'Sticky Assignor', role: 'Inkrementelle kooperative Übergabe' },
        workers: { label: 'Consumer-Instanzen', role: 'Exklusive 1-Consumer-je-Partition-Sperre' },
        'lag-mon': { label: 'Lag & Backpressure', role: 'Überwacht latest_offset − committed_offset' },
        offsets: { label: '__consumer_offsets', role: 'Haltbares Gruppen-Checkpoint-Topic' },
      },
    },
    tiers: {
      basic: {
        summary:
          'In einer Consumer Group besitzt höchstens EIN Consumer eine Partition zugleich. Mehr Consumer als Partitionen lassen zusätzliche Pods komplett untätig.',
        codeLines: [
          '# Consumer Group mit Cooperative Sticky Rebalancing beitreten',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # erst nach Verarbeitung committen',
          '})',
        ],
        challenge: {
          prompt:
            'Dein Topic hat 4 Partitionen und hinkt hinterher. Du skalierst die Consumer Group von 4 auf 8 Pods. Wie viel mehr Durchsatz erhältst du?',
          choices: {
            none: 'Null Extra-Durchsatz — die 4 zusätzlichen Consumer bleiben komplett untätig, da Kafka max. 1 Consumer je Partition erlaubt',
            double: 'Der Durchsatz verdoppelt sich sofort, weil Kafka jede Partition halbiert',
            crash: 'Die Consumer Group stürzt mit einer Lock-Exception ab',
          },
          successFeedback: 'Genau! Die Partitionsanzahl ist die harte Obergrenze der Parallelität einer Consumer Group.',
          hintFeedback: 'Stelle 4 Partitionen und 8 Consumer ein und prüfe Active/Idle.',
        },
      },
      intermediate: {
        summary:
          'Eager-Rebalancing entzieht bei einem Pod-Restart ALLEN Consumern gleichzeitig alle Partitionen. Cooperative Sticky verschiebt nur minimal betroffene Partitionen.',
        codeLines: [
          '# Cooperative Sticky verhindert globale Stop-the-World-Pausen',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # statisches Mitglied!',
          'conf["session.timeout.ms"] = 45000  # überbrückt Rolling Restarts',
          '# Unbetroffene Partitionen laufen ohne globale Pause weiter',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            'Leerlauf & Pausen beheben: 8 Consumer auf 4 Partitionen verschwenden 4 Pods und Eager stoppt ~1.180 ms! Erreiche 0 Idle, 0 ms Pause, 0 Lag.',
          successFeedback: 'Saubere Skalierung! Cooperative Sticky beseitigt die Pause und 4:4 eliminiert 4 Leerlauf-Pods.',
          hintFeedback: 'Wechsle zu Cooperative Sticky und passe Group-Consumer an Topic-Partitionen (4 & 4) an.',
        },
      },
      advanced: {
        summary:
          'Bei 100k/s Traffic und 15k/s je Consumer müssen Partitionen (>= 7) UND Consumer (>= 7) gemeinsam unter Cooperative Sticky skaliert werden.',
        codeLines: [
          '# Partitionen + Consumer gemeinsam für 100k/s ohne Lag & Leerlauf skalieren',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) Topic auf >= 7 Partitionen erweitern',
          '# 2) K8s HPA exakt auf 7 Consumer skalieren (0 Idle-Pods)',
          '# 3) cooperative-sticky für 0 ms Deploy-Pausen aktivieren',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            'Staff-Autoscaling: Erreiche bei 100k/s Eingangsrate und 15k/s Kapazität Health = OPTIMAL (0 Lag, 0 Idle, 0 ms Pause)!',
          successFeedback: 'Kein Lag, kein Leerlauf, keine Pause! 7–8 Partitionen + 7–8 Consumer mit Cooperative Sticky.',
          hintFeedback: 'Aktiviere Cooperative Sticky und setze BEIDE (Partitionen & Consumer) auf 7 oder 8.',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: 'Event Time & Watermarks',
    summary:
      'Sieh eine vorrückende 3D Watermark-Glaswand über verzögerte Events fegen, steuere Vollständigkeit vs. Latenz und löse Idle-Partition-Stalls.',
    params: {
      clockMode: {
        label: 'Zeitsemantik',
        options: { 0: 'Processing Time (Systemuhr)', 1: 'Event Time + Watermark' },
      },
      watermarkDelaySec: { label: 'Watermark-Verzug (s)' },
      networkJitterSec: { label: 'Netzwerk-Jitter (s)' },
      idlePartition: {
        label: 'Stille Partition',
        options: { 0: 'Alle aktiv', 1: '1 Partition still' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: 'Aus (Stall-Gefahr!)', 1: 'An (Stille umgehen)' },
      },
    },
    architecture: {
      title: 'Event-Time Watermark-Erzeugung & Multi-Partition Min-Merge',
      nodes: {
        extractor: { label: 'Zeitstempel-Extraktor', role: 'Liest event_ts aus dem Payload' },
        'watermark-gen': { label: 'Watermark-Generator', role: 'W(t) = max_event_ts − Verzug' },
        'idle-guard': { label: 'Idleness-Wächter', role: 'Nimmt stille Partitionen aus min() heraus' },
        'window-op': { label: 'Event-Time-Operator', role: 'Puffert verspätete Ankünfte sauber' },
        sink: { label: 'Window-Trigger-Senke', role: 'Feuert deterministisch geschlossene Fenster' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Processing Time nutzt die Serveruhr bei Ankunft und verfälscht Replays. Event Time + Watermarks richten Fenster nach dem wahren Entstehungszeitpunkt aus.',
        codeLines: [
          '# PySpark Structured Streaming: Event Time + 10s Watermark',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# Deterministische Ergebnisse selbst beim Replay von gestern!',
        ],
        challenge: {
          prompt:
            'Warum erhöht ein größerer Watermark-Verzug (2s → 10s) die Vollständigkeit, steigert aber die Ausgabelatenz?',
          choices: {
            tradeoff: 'Der Stream wartet länger auf verspätete Out-of-Order-Events, bevor er ein Fenster schließt und ausgibt',
            cpu: 'Längere Watermarks deaktivieren parallele Partitionen',
            drop: 'Längere Watermarks verwerfen automatisch mehr Events',
          },
          successFeedback: 'Genau! Der Watermark-Verzug regelt den fundamentalen Tradeoff zwischen Vollständigkeit und Latenz.',
          hintFeedback: 'Ziehe Watermark-Verzug von 2s auf 10s und beobachte Accuracy % und Emit Delay.',
        },
      },
      intermediate: {
        summary:
          'Processing Time ordnet verzögerte Mobile-Events falschen Minuten zu. Event Time mit passendem Watermark-Verzug erzielt 100% deterministische Genauigkeit.',
        codeLines: [
          '# Flink WatermarkStrategy für begrenzte Out-of-Orderness',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# Fängt verspätete Events bis 10s hinter max_event_ts auf',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Out-of-Order beheben: Processing Time bei 10s Jitter sortiert 40% falsch ein! Wechsle zu Event Time für 100% Accuracy bei Emit Delay <= 11s.',
          successFeedback: '100% deterministische Genauigkeit! 8–10s Watermark absorbiert den Jitter bei <= 11s Ausgabe.',
          hintFeedback: 'Wähle Event Time + Watermark und stelle Watermark-Verzug auf 8–10s.',
        },
      },
      advanced: {
        summary:
          'Da der globale Watermark min(Partitions-Watermarks) ist, friert eine einzige stille Partition ALLE Fenster ein, wenn withIdleness() fehlt!',
        codeLines: [
          '# Schutz gegen stille Kafka-Partitionen, die Watermarks einfrieren!',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # Kritisch in Prod!',
          '# Markiert ruhige Partitionen als idle damit min() vorrückt',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Staff-Stall lösen: 1 stille Partition friert Emit Delay ein! Löse den Stall bei 12s Jitter & 1 stillen Partition für 100% Accuracy und <= 12s.',
          successFeedback: 'Stall gelöst! withIdleness() + 10–11s Watermark erzielen 100% Genauigkeit bei <= 12s.',
          hintFeedback: 'Behalte 1 Partition still & 12s Jitter, aktiviere withIdleness() und setze Verzug auf 10–11s.',
        },
      },
    },
  },
  'windows-late-data': {
    title: 'Fenster & Late-Data-Behandlung',
    summary:
      'Verwandle 3D Tumbling-, Sliding- und Session-Fenster samt Allowed-Lateness-Halo, miss RocksDB-State-RAM und leite Ultra-Late-Events in Side Outputs.',
    params: {
      windowType: {
        label: 'Fensterart',
        options: { 0: 'Tumbling (Fix)', 1: 'Sliding (Überlappend)', 2: 'Session (Aktivitätspause)' },
      },
      lateHandling: {
        label: 'Ultra-Late-Strategie',
        options: { 0: 'Still verwerfen (Verlust!)', 1: 'Retract + Side Output' },
      },
      allowedLatenessSec: { label: 'Allowed Lateness (s)' },
      lateEventDelaySec: { label: 'Späte Ankunft (s)' },
      windowSizeSec: { label: 'Fenstergröße / Gap (s)' },
    },
    architecture: {
      title: 'Stateful Stream-Windowing, Allowed Lateness & Side-Output',
      nodes: {
        assigner: { label: 'Fenster-Zuweiser', role: 'Tumbling / Sliding / Session-Buckets' },
        'state-store': { label: 'RocksDB State-Store', role: 'Hält Panes bis Watermark + Grace' },
        'late-router': { label: 'Late-Data-Wächter', role: 'Retract in Grace; Side-Out danach' },
        sinks: { label: 'Upsert + Side-Senken', role: 'Idempotentes Upsert + Replay-Spur' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tumbling-Fenster sind disjunkt, Sliding-Fenster überlappen für rollierende Metriken, und Session-Fenster fassen Aktivitätsschübe bis zur Inaktivitätspause zusammen.',
        codeLines: [
          '# Flink / Beam Windowing mit Allowed Lateness + Side-Output-Tag',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            'Du möchtest Klick-Sessions messen, die offen bleiben solange Klicks innerhalb von 20s folgen und nach 20s Stille schließen. Welcher Fenstertyp passt?',
          choices: {
            session: 'Session-Fenster — vereint nahe Events dynamisch und schließt nach Ablauf der Inaktivitätspause',
            tumbling: 'Tumbling-Fenster — zerschneidet stur alle 20s an der Uhr',
            global: 'Globales Fenster ohne Trigger',
          },
          successFeedback: 'Genau! Session-Fenster passen sich echtem Nutzerverhalten an statt aktive Sitzungen zu zerschneiden.',
          hintFeedback: 'Wähle Session (Aktivitätspause) und betrachte die variabel breiten 3D-Kuppeln.',
        },
      },
      intermediate: {
        summary:
          'Events nach Watermark + Allowed Lateness werden standardmäßig still verworfen! Ein Side Output sichert 100% Vollständigkeit ohne State-Explosion.',
        codeLines: [
          '# Ultra-Late-Events sauber auffangen statt stillem Datenverlust',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# Hauptstrom bleibt schnell; Side Output speist Async-Backfill',
          'agg.sink_to(postgres_upsert_sink)  # verarbeitet Retraction-Updates',
          '# Null stillem Verlust + begrenzter RocksDB-Speicher!',
        ],
        challenge: {
          prompt:
            'Stillen Verlust stoppen: +18s verspätete Events fallen aus dem 5s-Grace-Fenster (10% Verlust)! Erreiche 100% Complete bei State MB <= 180 MB.',
          successFeedback: '100% Vollständigkeit bei schlankem State! Retract + Side Output fängt jedes Ultra-Late-Event auf.',
          hintFeedback: 'Stelle Ultra-Late-Strategie auf Retract + Side Output.',
        },
      },
      advanced: {
        summary:
          'Sliding-Fenster vervielfachen den State-Speicher um den Überlappungsfaktor. Begrenze Allowed Lateness eng und delegiere Nachzügler an Side Outputs.',
        codeLines: [
          '# RocksDB-RAM bei Sliding-Fenstern über kurze Grace-Frist begrenzen',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # hält RocksDB schlank!',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# 100% Vollständigkeit ohne Multi-GB-State-Explosion',
        ],
        challenge: {
          prompt:
            'Staff State-Tuning: Sliding (>= 40s) + 30s Grace sprengt State > 1.100 MB! Erreiche 100% Complete (0% Lost) UND State MB <= 550 MB bei +28s Late.',
          successFeedback: 'Schlankes RocksDB! 0–5s Grace + Side Output halbiert den State bei 100% Vollständigkeit.',
          hintFeedback: 'Behalte Sliding, >= 40s & +28s Late; aktiviere Retract + Side Output und senke Allowed Lateness auf 0–5s.',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: 'Exactly-Once & Idempotente Producer',
    summary:
      'Schicke einen 3D Retry-Sturm durch eine Transaktions-Pipeline und aktiviere PID+Seq, 2PC, read_committed sowie idempotente Sink-UPSERTs.',
    params: {
      idempotentProducer: {
        label: 'Producer PID+Seq',
        options: { 0: 'Aus (Retry-Duplikate)', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: '2PC-Transaktionen',
        options: { 0: 'Aus', 1: 'Transaktionales 2PC' },
      },
      readCommitted: {
        label: 'Consumer-Isolation',
        options: { 0: 'read_uncommitted (Dirty!)', 1: 'read_committed (Sicher)' },
      },
      idempotentSink: {
        label: 'Externer Sink-Write',
        options: { 0: 'Blindes INSERT (Duplikate!)', 1: 'Idempotenter UPSERT-Key' },
      },
      retryStorm: {
        label: 'Netzwerkstörung',
        options: { 0: 'Ruhiges Netz', 1: 'Aktiver Retry-Sturm' },
      },
    },
    architecture: {
      title: 'End-to-End Exactly-Once (PID+Seq + 2PC + Idempotente Senke)',
      nodes: {
        producer: { label: 'Idempotenter Producer', role: 'Monotoner (PID, Seq#)-Dedupe-Schild' },
        'tx-coord': { label: '2PC TX-Koordinator', role: 'Atomarer Output- & Offset-Commit' },
        consumer: { label: 'Read-Committed-Leser', role: 'Filtert abgebrochene Transaktionen' },
        sink: { label: 'Idempotente Sink-DB', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Verteilte Systeme erzielen effektives Exactly-Once durch Kombination aus idempotenten Producer-Retries, atomaren 2PC-Transaktionen und deduplizierenden Sinks.',
        codeLines: [
          '# Kafka Idempotent + Transactional Produce-Transform-Consume',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # Atomarer Output + Offset!',
          '# Consumer setzt isolation.level = "read_committed"',
        ],
        challenge: {
          prompt:
            'Wie verhindert enable.idempotence=True Duplikate im Broker, wenn ein Producer nach verlorenem ACK erneut sendet?',
          choices: {
            seq: 'Der Broker verfolgt (PID, SequenceNumber) je Partition und verwirft bereits committete Sequenznummern in O(1)',
            hash: 'Kafka durchsucht das gesamte 7-Tage-Log nach SHA-256-Hashes',
            tcp: 'TCP garantiert, dass Pakete bei Broker-Restarts nie doppelt gesendet werden',
          },
          successFeedback: 'Genau! (PID, Seq#) kostet nur wenige Bytes RAM pro Partition und macht Retries O(1)-idempotent.',
          hintFeedback: 'Schalte Producer PID+Seq im Retry-Sturm um und sieh Duplikate von 14 auf 0 fallen.',
        },
      },
      intermediate: {
        summary:
          '2PC-Transaktionen verknüpfen erzeugte Ausgaben und konsumierte Offsets atomar, sodass Abstürze keine bereits gesendeten Ergebnisse wiederholen.',
        codeLines: [
          '# Idempotenz UND transactional.id für atomare Stream-Apps',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            'Retry-Duplikate stoppen: 14 Duplikate landeten im Broker! Aktiviere PID+Seq und 2PC für End-to-End = EXACT (0 Duplicates, 0 Dirty Reads).',
          successFeedback: 'Null Duplikate trotz Sturm! PID+Seq + 2PC sichern das Streaming-Backbone sauber ab.',
          hintFeedback: 'Lass Retry-Sturm AN und aktiviere Producer PID+Seq + Transaktionales 2PC.',
        },
      },
      advanced: {
        summary:
          'Kafka-EOS endet an der Kafka-Grenze! Ohne read_committed treten Dirty Reads auf, und blinde INSERTs in externe DBs erzeugen weiter Doppelbuchungen.',
        codeLines: [
          '# Vollständiges End-to-End EOS über Kafka -> externe DB-Senke',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# Externes Sink-SQL (Postgres / Iceberg / Snowflake MERGE):',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- Idempotenter Schutz!',
        ],
        challenge: {
          prompt:
            'Staff E2E-Audit: Trotz Kafka-EOS gibt es 6 Dirty Reads UND 9 Sink-Duplikate! Erreiche E2E-EOS (0 Duplicates, 0 Dirty Reads, EXACT).',
          successFeedback: 'Vollständiges E2E-EOS! read_committed + Idempotenter UPSERT dichten beide Grenzen ab.',
          hintFeedback: 'Aktiviere read_committed und Idempotenter UPSERT-Key bei aktivem Retry-Sturm.',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: 'Change Data Capture & Outbox',
    summary:
      'Inspiziere 3D OLTP + Transactional Outbox + WAL-Band (Debezium), entlarve Dual-Write-Split-Brain und erfasse Hard-DELETEs bei 3% DB-Last.',
    params: {
      cdcPattern: {
        label: 'Erfassungsarchitektur',
        options: {
          0: 'App Dual-Write (Unsicher!)',
          1: 'Polling updated_at CDC',
          2: 'Outbox + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: 'App-Absturzfenster %' },
      deleteOpsPct: { label: 'Hard DELETE %' },
      txPerSec: { label: 'OLTP-Schreiblast tx/s' },
    },
    architecture: {
      title: 'Transactional Outbox & WAL Log-Based CDC (Debezium)',
      nodes: {
        'oltp-db': { label: 'Primär-OLTP + Outbox', role: 'Ein atomarer ACID-Commit (orders + outbox)' },
        'wal-cdc': { label: 'WAL / Debezium-Tailer', role: 'Sequenzielles Log-Lesen ohne Tabellen-Scan' },
        'kafka-bus': { label: 'Kafka Event-Bus', role: 'Geordnete Domain-Events + Tombstones' },
        'mat-views': { label: 'Materialisierte Sichten', role: 'Lakehouse-, Such- & Feature-Sync' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Erst in Postgres schreiben und dann kafka.send() im App-Code aufrufen ist ein Dual-Write-Bug: Ein Crash dazwischen entzweit DB und Event-Bus dauerhaft.',
        codeLines: [
          '-- Transactional Outbox: Auftrag + Event in EINER ACID-Transaktion!',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- Debezium liest Postgres-WAL -> Kafka atomar!',
        ],
        challenge: {
          prompt:
            'Warum löst das Transactional-Outbox-Muster das Dual-Write-Problem ohne langsames verteiltes XA-2PC zwischen Postgres und Kafka?',
          choices: {
            atomic: 'Geschäftszeile und Outbox-Event committen in EINER lokalen Postgres-ACID-Transaktion, und WAL-CDC streamt committete Zeilen zuverlässig an Kafka',
            retry: 'Kafka rollt committete Postgres-Transaktionen automatisch zurück',
            poll: 'Outbox schaltet ACID-Haltbarkeit in Postgres ab',
          },
          successFeedback: 'Genau! Lokales Single-DB-ACID plus asynchrones WAL-Tailing ist der Goldstandard für Event-Publishing.',
          hintFeedback: 'Vergleiche Lost/Ghost-Events zwischen App Dual-Write und Outbox + WAL CDC.',
        },
      },
      intermediate: {
        summary:
          'Dual-Writes verlieren Events bei Crashes; Polling verpasst Hard-DELETEs und belastet OLTP-CPUs. WAL-CDC löst beides elegant.',
        codeLines: [
          '-- Postgres Logical Replication Slot für Debezium WAL-CDC aktivieren',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- Debezium liest WAL sequenziell (~3% Last, <100ms Latenz)',
          '-- Hard DELETEs senden Kafka-Tombstones (key, value=NULL)',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            'Split-Brain beheben: 9% Absturzfenster bei 2.500 tx/s verliert 22 Events/s! Erreiche Sync = ATOMIC (0 Lost, 0 Miss Deletes, DB Load <= 5%).',
          successFeedback: 'Split-Brain beseitigt! Outbox + WAL CDC erzielt 0 Verlust, 0 verpasste Deletes und 3% DB-Last.',
          hintFeedback: 'Wechsle zu Outbox + WAL CDC (Debezium) bei >= 9% Crash und >= 2500 tx/s.',
        },
      },
      advanced: {
        summary:
          'Bei 4.500+ tx/s und 20% Hard-DELETEs treibt Polling die DB-Last über 65% und verliert Löschungen — WAL-CDC erfasst INSERT/UPDATE/DELETE in <100 ms.',
        codeLines: [
          '-- Downstream-Lakehouse-MERGE verarbeitet WAL-Op-Codes (c/u/d)',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- exakter Hard-Delete!',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- Sub-Sekunden-WAL-Frische bei 3% OLTP-Overhead',
        ],
        challenge: {
          prompt:
            'Staff CDC-Migration: Polling bei 4.500 tx/s & 20% DELETEs überlastet OLTP (68%) und verpasst 90 Deletes! Erreiche ATOMIC, Load <= 5%, Latenz < 150 ms.',
          successFeedback: 'Drift-freies WAL-CDC live! DB-Last sank von 68% auf 3%, Latenz von 15s auf 85 ms.',
          hintFeedback: 'Behalte tx/s >= 4500 & DELETE >= 20% und wechsle zu Outbox + WAL CDC (Debezium).',
        },
      },
    },
  },
};
