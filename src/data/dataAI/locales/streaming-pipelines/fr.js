export default {
  'kafka-partitions-offsets': {
    title: 'Topics, Partitions & Offsets Kafka',
    summary:
      'Inspectez des journaux append-only 3D à offsets monotones, comparez Key-Hash vs Round-Robin et survivez aux pannes leader avec acks=all.',
    params: {
      partitionStrategy: {
        label: 'Partitionneur',
        options: { 0: 'Round-Robin (Sans clé)', 1: 'Key-Hash hash(k) % P' },
      },
      acksMode: {
        label: 'Durabilité Producer',
        options: { 0: 'acks=0 (Sans attente)', 1: 'acks=1 (Leader seul)', 2: 'acks=all (ISR durable)' },
      },
      numPartitions: { label: 'Partitions du Topic' },
      brokerFail: {
        label: 'Panne Broker',
        options: { 0: 'Brokers sains', 1: 'Simuler crash Leader' },
      },
      eventsKps: { label: 'Trafic (k/s)' },
    },
    architecture: {
      title: 'Journal Partitionné Append-Only Kafka & Réplication ISR',
      nodes: {
        producer: { label: 'Kafka Producer', role: 'Batching + configuration acks=all' },
        partitioner: { label: 'Routeur Key-Hash', role: 'Ordre déterministe hash(key) % P' },
        'broker-log': { label: 'Journaux Partition', role: 'Segments immuables à offsets séquentiels' },
        isr: { label: 'Réplicas In-Sync', role: 'Réplication quorum sans perte' },
        consumers: { label: 'Lecteurs Offset', role: 'Curseurs indépendants et rejouables' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un topic Kafka se découpe en partitions immuables append-only. L’ordre n’est garanti qu’au sein d’une partition via hash(key) % P.',
        codeLines: [
          '# Envoyer les événements avec key=order_id pour un ordre FIFO strict',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # route order_42 dans la même partition',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # Offset monotone attribué séquentiellement dans la partition cible',
        ],
        challenge: {
          prompt:
            'Vous publiez OrderCreated puis OrderCancelled pour order_42 avec key=None (Round-Robin) sur 4 partitions. Que risque-t-il d’arriver ?',
          choices: {
            order: 'Les deux événements atterrissent sur des partitions différentes et OrderCancelled peut être traité AVANT OrderCreated',
            reject: 'Kafka rejette tout message sans clé',
            slow: 'Tous les messages fusionnent automatiquement dans la Partition 0',
          },
          successFeedback: 'Exact ! Utilisez toujours l’ID d’entité comme clé dès que l’ordre par entité importe.',
          hintFeedback: 'Passez en Round-Robin et regardez Key Order passer à BROKEN.',
        },
      },
      intermediate: {
        summary:
          'Avec acks=1, le leader acquitte dès le page cache : s’il tombe avant réplication, des événements acquittés sont définitivement perdus.',
        codeLines: [
          '# Configurer un Producer durable en production (zéro perte)',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # attendre tous les ISR',
          '    "enable.idempotence": True,    # ordre strict + zéro doublon',
          '}  # Associer à min.insync.replicas = 2 côté broker',
        ],
        challenge: {
          prompt:
            'Corrigez ordre et pertes : en crash Leader, Round-Robin + acks=1 perd 18 événements et brise l’ordre. Obtenez STRICT et 0 Lost Events.',
          successFeedback: 'Zéro perte + ordre strict ! Key-Hash + acks=all résistent aux pannes leader.',
          hintFeedback: 'Gardez Crash Leader actif, choisissez Key-Hash et acks=all (ISR durable).',
        },
      },
      advanced: {
        summary:
          'Dimensionnez les partitions avant le lancement pour le pic acks=all, car changer leur nombre ensuite décale le routage hash(key) % P.',
        codeLines: [
          '# Dimensionner les partitions pour un pic durable acks=all',
          '# 90k events/s / ~19k par partition => >= 5 partitions',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # Évite la saturation tout en gardant un hash stable',
        ],
        challenge: {
          prompt:
            'Capacité Staff : À 90k/s AVEC Crash Leader actif, obtenez Durability = SAFE (STRICT, 0 Lost, Cap >= 90k/s, Ack < 10 ms).',
          successFeedback: 'Topic blindé ! 5–6 partitions + Key-Hash + acks=all encaissent 90k/s sans perte.',
          hintFeedback: 'Gardez 90k/s et Crash Leader, mettez Key-Hash, acks=all et 5 ou 6 partitions.',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: 'Consumer Groups & Rééquilibrage',
    summary:
      'Associez les partitions à des workers en 3D, repérez les pods inactifs au-delà des partitions et supprimez les pauses avec Cooperative Sticky.',
    params: {
      rebalanceProto: {
        label: 'Protocole Rebalance',
        options: { 0: 'Eager (Stop-the-World)', 1: 'Cooperative Sticky' },
      },
      numPartitions: { label: 'Partitions du Topic' },
      numConsumers: { label: 'Consumers du Groupe' },
      incomingKps: { label: 'Débit entrant (k/s)' },
      perConsumerKps: { label: 'Cap. Consumer (k/s)' },
    },
    architecture: {
      title: 'Group Coordinator & Assignation Cooperative Sticky',
      nodes: {
        coordinator: { label: 'Group Coordinator', role: 'Heartbeats et époques membres' },
        rebalance: { label: 'Sticky Assignor', role: 'Transfert incrémental coopératif' },
        workers: { label: 'Instances Consumer', role: 'Verrou exclusif 1 consumer/partition' },
        'lag-mon': { label: 'Lag & Backpressure', role: 'Suivi latest_offset − committed_offset' },
        offsets: { label: '__consumer_offsets', role: 'Topic durable de checkpoints' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Dans un Consumer Group, chaque partition appartient à UN seul consumer au plus. Dépasser le nombre de partitions laisse les extras inactifs.',
        codeLines: [
          '# Rejoindre un Consumer Group en mode Cooperative Sticky',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # committer après traitement',
          '})',
        ],
        challenge: {
          prompt:
            'Votre topic a 4 partitions et accumule du lag. Vous passez le Consumer Group de 4 à 8 pods Kubernetes. Quel gain obtenez-vous ?',
          choices: {
            none: 'Zéro gain — les 4 consumers supplémentaires restent totalement inactifs car Kafka limite à 1 consumer par partition',
            double: 'Le débit double immédiatement car Kafka scinde chaque partition',
            crash: 'Le groupe plante avec une exception de verrou',
          },
          successFeedback: 'Exact ! Le nombre de partitions est le plafond strict de parallélisme d’un groupe.',
          hintFeedback: 'Réglez 4 Partitions et 8 Consumers puis vérifiez Active/Idle.',
        },
      },
      intermediate: {
        summary:
          'Le rééquilibrage Eager révoque toutes les partitions en bloc lors d’un redémarrage. Cooperative Sticky ne migre que le strict nécessaire.',
        codeLines: [
          '# Cooperative Sticky supprime les pauses globales en déploiement',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # membre statique',
          'conf["session.timeout.ms"] = 45000  # absorbe les redémarrages',
          '# Les autres partitions continuent à consommer sans pause',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            'Supprimez gaspillage et pauses : 8 consumers sur 4 partitions gâchent 4 pods et Eager bloque ~1 180 ms. Obtenez 0 Idle, 0 ms Pause, 0 Lag.',
          successFeedback: 'Groupe optimal ! Cooperative Sticky supprime la pause et 4:4 élimine 4 pods oisifs.',
          hintFeedback: 'Activez Cooperative Sticky et alignez Consumers sur Partitions (4 et 4).',
        },
      },
      advanced: {
        summary:
          'À 100k/s et 15k/s par consumer, il faut co-scaler Partitions (>= 7) et Consumers (>= 7) ensemble sous Cooperative Sticky.',
        codeLines: [
          '# Co-scaler partitions + consumers pour 100k/s sans lag ni gâchis',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) Étendre le topic à >= 7 partitions',
          '# 2) Ajuster K8s HPA à 7 réplicas exacts (0 pod inactif)',
          '# 3) Activer cooperative-sticky pour 0 ms de pause',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            'Autoscaling Staff : À 100k/s et 15k/s par consumer, atteignez Health = OPTIMAL (0 Lag, 0 Idle, 0 ms Pause).',
          successFeedback: 'Zéro lag, zéro gaspillage, zéro pause ! 7–8 partitions et consumers absorbent 100k/s.',
          hintFeedback: 'Activez Cooperative Sticky et réglez Partitions ET Consumers sur 7 ou 8.',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: 'Event Time & Watermarks',
    summary:
      'Observez le mur de verre Watermark 3D balayer les événements désordonnés, réglez complétude vs latence et débloquez les partitions muettes.',
    params: {
      clockMode: {
        label: 'Sémantique temps',
        options: { 0: 'Processing Time (Horloge locale)', 1: 'Event Time + Watermark' },
      },
      watermarkDelaySec: { label: 'Délai Watermark (s)' },
      networkJitterSec: { label: 'Gigue réseau (s)' },
      idlePartition: {
        label: 'Partition silencieuse',
        options: { 0: 'Toutes actives', 1: '1 Partition inactive' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: 'Désactivé (Blocage !)', 1: 'Activé (Ignorer muette)' },
      },
    },
    architecture: {
      title: 'Génération Watermark & Min-Merge Multi-Partitions',
      nodes: {
        extractor: { label: 'Extracteur Timestamp', role: 'Lit event_ts depuis le message' },
        'watermark-gen': { label: 'Générateur Watermark', role: 'W(t) = max_event_ts − borne' },
        'idle-guard': { label: 'Détecteur Idleness', role: 'Exclut les partitions muettes de min()' },
        'window-op': { label: 'Opérateur Event-Time', role: 'Tamponne les arrivées désordonnées' },
        sink: { label: 'Déclencheur Fenêtres', role: 'Émet des fenêtres fermées déterministes' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Processing Time dépend de l’horloge serveur et fausse les replays. Event Time + Watermarks suivent la date réelle de chaque événement.',
        codeLines: [
          '# PySpark Structured Streaming : Event Time + Watermark 10s',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# Résultats déterministes même lors d’un replay d’hier',
        ],
        challenge: {
          prompt:
            'Pourquoi augmenter le Délai Watermark de 2s à 10s améliore-t-il la complétude mais accroît la latence de sortie ?',
          choices: {
            tradeoff: 'Le moteur attend plus longtemps les événements en retard avant de clore et d’émettre la fenêtre',
            cpu: 'Les watermarks longs désactivent le parallélisme',
            drop: 'Les watermarks longs rejettent davantage d’événements',
          },
          successFeedback: 'Exact ! Le délai watermark arbitre le compromis fondamental Complétude vs Latence.',
          hintFeedback: 'Faites varier Délai Watermark de 2s à 10s et observez Accuracy % et Emit Delay.',
        },
      },
      intermediate: {
        summary:
          'Processing Time classe mal les événements mobiles retardés. Event Time calibré sur la gigue P99 rétablit 100% d’exactitude.',
        codeLines: [
          '# Flink WatermarkStrategy avec désordre borné',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# Capture les retards jusqu’à 10s derrière max_event_ts',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Corrigez le désordre : Processing Time sur 10s de gigue fausse 40% des événements. Passez en Event Time pour 100% Accuracy sous <= 11s.',
          successFeedback: '100% d’exactitude déterministe ! Un watermark 8–10s absorbe la gigue sous 11s.',
          hintFeedback: 'Choisissez Event Time + Watermark et réglez Délai Watermark entre 8 et 10s.',
        },
      },
      advanced: {
        summary:
          'Puisque le watermark global vaut min(watermarks de partition), une seule partition muette fige TOUTES les fenêtres sans withIdleness().',
        codeLines: [
          '# Empêcher une partition silencieuse de figer le watermark global',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # Vital en prod',
          '# Marque les partitions muettes inactives pour faire avancer min()',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Blocage Prod : 1 partition muette a figé Emit Delay sur STALLED ! À 12s de gigue, débloquez et atteignez 100% Accuracy sous <= 12s.',
          successFeedback: 'Blocage levé ! withIdleness() + watermark 10–11s donnent 100% d’exactitude sous 12s.',
          hintFeedback: 'Gardez 1 Partition inactive et 12s gigue ; activez withIdleness() et réglez Délai à 10–11s.',
        },
      },
    },
  },
  'windows-late-data': {
    title: 'Fenêtres & Données Tardives',
    summary:
      'Explorez en 3D les fenêtres Tumbling, Sliding et Session avec halo Allowed Lateness, RAM RocksDB et routage Side Output.',
    params: {
      windowType: {
        label: 'Type de fenêtre',
        options: { 0: 'Tumbling (Fixe)', 1: 'Sliding (Chevauchante)', 2: 'Session (Inactivité)' },
      },
      lateHandling: {
        label: 'Politique ultra-tardifs',
        options: { 0: 'Ignorer en silence (Perte !)', 1: 'Retract + Side Output' },
      },
      allowedLatenessSec: { label: 'Allowed Lateness (s)' },
      lateEventDelaySec: { label: 'Retard arrivée (s)' },
      windowSizeSec: { label: 'Taille / Écart (s)' },
    },
    architecture: {
      title: 'Fenêtrage à État, Allowed Lateness & Side-Output',
      nodes: {
        assigner: { label: 'Assignateur Fenêtres', role: 'Panes Tumbling / Sliding / Session' },
        'state-store': { label: 'État RocksDB', role: 'Conserve les panes jusqu’à watermark + grâce' },
        'late-router': { label: 'Garde Tardifs', role: 'Retract en grâce ; Side-Out au-delà' },
        sinks: { label: 'Sinks Upsert + Side', role: 'Upsert idempotent + rattrapage' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tumbling découpe en blocs disjoints, Sliding chevauche pour les moyennes mobiles et Session regroupe l’activité séparée par un silence.',
        codeLines: [
          '# Fenêtrage Flink / Beam avec Allowed Lateness + Side Output',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            'Vous mesurez des sessions de clics ouvertes tant que les clics arrivent à <= 20s d’écart et closes après 20s de silence. Quelle fenêtre choisir ?',
          choices: {
            session: 'Session Window — fusionne les événements proches et clôt à expiration du délai d’inactivité',
            tumbling: 'Tumbling Window — tranche toutes les 20s fixes',
            global: 'Global Window sans déclencheur',
          },
          successFeedback: 'Exact ! Les fenêtres Session suivent l’activité réelle sans couper une session active.',
          hintFeedback: 'Passez en Session (Inactivité) et observez les dômes 3D variables.',
        },
      },
      intermediate: {
        summary:
          'Par défaut, les événements arrivant après watermark + allowedLateness sont perdus silencieusement. Side Output préserve 100% sans alourdir RocksDB.',
        codeLines: [
          '# Capturer les retardataires extrêmes sans perte silencieuse',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# Flux principal rapide ; side output pour réconciliation async',
          'agg.sink_to(postgres_upsert_sink)  # gère les rétractations',
          '# Zéro perte silencieuse et état RocksDB borné',
        ],
        challenge: {
          prompt:
            'Stoppez la perte silencieuse : +18s dépassent 5s de grâce (10% perdus) ! Obtenez 100% Complete (0% Lost) avec State MB <= 180 MB.',
          successFeedback: '100% de complétude avec état léger ! Retract + Side Output sauve chaque retardataire.',
          hintFeedback: 'Choisissez Retract + Side Output.',
        },
      },
      advanced: {
        summary:
          'Les fenêtres Sliding multiplient la mémoire par le chevauchement. Bornez Allowed Lateness et confiez les grands retards au Side Output.',
        codeLines: [
          '# Borner la RAM RocksDB en Sliding via une grâce courte',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # garde RocksDB léger',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# 100% complétude sans explosion mémoire',
        ],
        challenge: {
          prompt:
            'Tuning État Staff : Sliding (>= 40s) + 30s de grâce monte State > 1 100 MB ! Obtenez 100% Complete et State MB <= 550 MB à +28s de retard.',
          successFeedback: 'Empreinte RocksDB maîtrisée ! Grâce 0–5s + Side Output coupent >55% de RAM à 100% complétude.',
          hintFeedback: 'Gardez Sliding, >= 40s & +28s ; activez Retract + Side Output et baissez Allowed Lateness à 0–5s.',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: 'Exactly-Once & Producers Idempotents',
    summary:
      'Lancez une tempête de retries 3D dans un pipeline transactionnel et activez PID+Seq, 2PC, read_committed et UPSERT idempotent.',
    params: {
      idempotentProducer: {
        label: 'Producer PID+Seq',
        options: { 0: 'Désactivé (Doublons)', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: 'Transactions 2PC',
        options: { 0: 'Désactivé', 1: '2PC Transactionnel' },
      },
      readCommitted: {
        label: 'Isolation Consumer',
        options: { 0: 'read_uncommitted (Sale !)', 1: 'read_committed (Sûr)' },
      },
      idempotentSink: {
        label: 'Écriture Sink externe',
        options: { 0: 'INSERT aveugle (Doublons !)', 1: 'Clé UPSERT idempotente' },
      },
      retryStorm: {
        label: 'Panne réseau',
        options: { 0: 'Réseau calme', 1: 'Tempête de retries' },
      },
    },
    architecture: {
      title: 'Exactly-Once Bout-en-Bout (PID+Seq + 2PC + Sink Idempotent)',
      nodes: {
        producer: { label: 'Producer Idempotent', role: 'Bouclier dédup (PID, Seq#)' },
        'tx-coord': { label: 'Coordinateur TX 2PC', role: 'Commit atomique sorties + offsets' },
        consumer: { label: 'Lecteur Read-Committed', role: 'Filtre les lots annulés' },
        sink: { label: 'DB Sink Idempotente', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les systèmes distribués obtiennent un traitement effectivement-une-fois en combinant retries idempotents, transactions 2PC et sinks dédupliqués.',
        codeLines: [
          '# Boucle Produce-Transform-Consume idempotente et transactionnelle',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # Sortie + offset atomiques',
          '# Le Consumer définit isolation.level = "read_committed"',
        ],
        challenge: {
          prompt:
            'Comment enable.idempotence=True empêche-t-il le broker d’enregistrer des doublons quand un producer réessaie après perte d’ACK ?',
          choices: {
            seq: 'Le broker suit (PID, SequenceNumber) par partition et ignore en O(1) toute séquence déjà validée',
            hash: 'Kafka parcourt 7 jours de log pour comparer des hashes SHA-256',
            tcp: 'TCP empêche tout renvoi après redémarrage broker',
          },
          successFeedback: 'Exact ! (PID, Seq#) ne consomme que quelques octets et rend chaque retry idempotent en O(1).',
          hintFeedback: 'Activez Producer PID+Seq durant la tempête et regardez Duplicates tomber de 14 à 0.',
        },
      },
      intermediate: {
        summary:
          'Les transactions 2PC lient atomiquement messages produits et offsets consommés pour éviter tout rejeu de sorties déjà émises.',
        codeLines: [
          '# Activer idempotence ET transactional.id pour apps atomiques',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            'Éliminez les doublons : 14 doublons ont atteint le broker ! Activez PID+Seq et 2PC pour End-to-End = EXACT (0 Duplicates, 0 Dirty).',
          successFeedback: 'Zéro doublon sous tempête ! PID+Seq + 2PC verrouillent le cœur streaming.',
          hintFeedback: 'Gardez Tempête active et activez Producer PID+Seq + 2PC Transactionnel.',
        },
      },
      advanced: {
        summary:
          'Kafka EOS s’arrête aux frontières de Kafka : sans read_committed les lectures sales passent, et un INSERT aveugle double-facture en DB externe.',
        codeLines: [
          '# EOS complet bout-en-bout Kafka -> Sink DB externe',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# SQL Sink externe (Postgres / Iceberg / Snowflake MERGE) :',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- Garde idempotente',
        ],
        challenge: {
          prompt:
            'Audit E2E Staff : Il reste 6 Dirty Reads et 9 doublons dans le sink ! Atteignez E2E-EOS (0 Duplicates, 0 Dirty Reads, EXACT).',
          successFeedback: 'E2E-EOS complet ! read_committed + UPSERT idempotent scellent toutes les frontières.',
          hintFeedback: 'Gardez Tempête active, passez en read_committed et Clé UPSERT idempotente.',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: 'Change Data Capture & Outbox',
    summary:
      'Explorez 3D OLTP + Outbox Transactionnel + bande WAL (Debezium), démasquez le split-brain Dual-Write et capturez les DELETEs à 3% de charge.',
    params: {
      cdcPattern: {
        label: 'Architecture capture',
        options: {
          0: 'App Dual-Write (Dangereux !)',
          1: 'Polling updated_at CDC',
          2: 'Outbox + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: '% Fenêtre de crash' },
      deleteOpsPct: { label: '% Hard DELETE' },
      txPerSec: { label: 'Écriture OLTP tx/s' },
    },
    architecture: {
      title: 'Outbox Transactionnel & CDC sur WAL (Debezium)',
      nodes: {
        'oltp-db': { label: 'OLTP + Outbox', role: 'Un seul commit ACID (orders + outbox)' },
        'wal-cdc': { label: 'Lecteur WAL / Debezium', role: 'Lecture séquentielle sans scan table' },
        'kafka-bus': { label: 'Bus Kafka', role: 'Événements ordonnés + tombstones' },
        'mat-views': { label: 'Vues Matérialisées', role: 'Synchro Lakehouse, Search & Features' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Écrire dans Postgres puis appeler kafka.send() en code applicatif est un bug Dual-Write : un crash entre les deux fait diverger DB et bus.',
        codeLines: [
          '-- Outbox Transactionnel : commande + événement en UNE tx ACID',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- Debezium lit le WAL Postgres -> Kafka atomiquement',
        ],
        challenge: {
          prompt:
            'Pourquoi le motif Outbox supprime-t-il le Dual-Write sans recourir à un XA 2PC distribué lent entre Postgres et Kafka ?',
          choices: {
            atomic: 'La ligne métier et l’événement outbox valident dans UNE transaction ACID locale et WAL CDC diffuse fidèlement vers Kafka',
            retry: 'Kafka annule automatiquement les transactions Postgres validées',
            poll: 'Outbox désactive la durabilité ACID de Postgres',
          },
          successFeedback: 'Exact ! ACID local mono-base + lecture asynchrone du WAL est la référence absolue.',
          hintFeedback: 'Comparez Lost/Ghost entre App Dual-Write et Outbox + WAL CDC.',
        },
      },
      intermediate: {
        summary:
          'Dual-Write perd des événements en cas de crash ; le Polling manque les DELETEs et surcharge l’OLTP. WAL CDC règle les deux à 3% de charge.',
        codeLines: [
          '-- Activer le slot de réplication logique Postgres pour Debezium',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- Debezium lit le WAL séquentiellement (~3% charge, <100ms)',
          '-- Les Hard DELETE émettent des tombstones Kafka (key, value=NULL)',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            'Stoppez le Split-Brain : 9% de crash à 2 500 tx/s perdent 22 événements/s ! Obtenez Sync = ATOMIC (0 Lost, 0 Miss Deletes, Load <= 5%).',
          successFeedback: 'Split-brain éliminé ! Outbox + WAL CDC atteint 0 perte et 3% de charge DB.',
          hintFeedback: 'Passez en Outbox + WAL CDC (Debezium) en gardant Crash >= 9% et tx/s >= 2500.',
        },
      },
      advanced: {
        summary:
          'À 4 500+ tx/s et 20% de DELETEs, le polling sature l’OLTP (> 65%) et manque les suppressions ; WAL CDC réplique c/u/d en <100 ms.',
        codeLines: [
          '-- MERGE Lakehouse aval consommant les codes WAL CDC (c/u/d)',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- synchro exacte',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- Fraîcheur sous la seconde avec 3% d’impact OLTP',
        ],
        challenge: {
          prompt:
            'Migration Staff CDC : Polling à 4 500 tx/s et 20% DELETEs charge l’OLTP à 68% et manque 90 DELETEs ! Passez à ATOMIC, Load <= 5%, Latence < 150 ms.',
          successFeedback: 'WAL CDC sans dérive ! Charge DB chutée de 68% à 3% et latence de 15s à 85 ms.',
          hintFeedback: 'Gardez tx/s >= 4500 & DELETE >= 20% et choisissez Outbox + WAL CDC (Debezium).',
        },
      },
    },
  },
};
