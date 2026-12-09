export default {
  'kafka-partitions-offsets': {
    title: 'Topics, Particiones y Offsets en Kafka',
    summary:
      'Inspecciona logs append-only 3D con offsets monótonos, compara Key-Hash vs. Round-Robin y sobrevive caídas de líder con acks=all.',
    params: {
      partitionStrategy: {
        label: 'Particionador',
        options: { 0: 'Round-Robin (Sin clave)', 1: 'Key-Hash hash(k) % P' },
      },
      acksMode: {
        label: 'Durabilidad Producer',
        options: { 0: 'acks=0 (Sin espera)', 1: 'acks=1 (Solo líder)', 2: 'acks=all (ISR durable)' },
      },
      numPartitions: { label: 'Particiones del Topic' },
      brokerFail: {
        label: 'Fallo de Broker',
        options: { 0: 'Brokers sanos', 1: 'Simular caída de líder' },
      },
      eventsKps: { label: 'Tráfico (k/s)' },
    },
    architecture: {
      title: 'Log Append-Only Particionado y Replicación ISR en Kafka',
      nodes: {
        producer: { label: 'Kafka Producer', role: 'Lotes + configuración acks=all' },
        partitioner: { label: 'Router Key-Hash', role: 'Orden determinista hash(key) % P' },
        'broker-log': { label: 'Logs de Partición', role: 'Segmentos inmutables con offset secuencial' },
        isr: { label: 'Réplicas In-Sync', role: 'Replicación con quórum sin pérdida' },
        consumers: { label: 'Lectores Offset', role: 'Cursores independientes y reproducibles' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un topic Kafka se divide en particiones inmutables append-only. El orden solo se garantiza dentro de una partición mediante hash(key) % P.',
        codeLines: [
          '# Enviar eventos de pedido con key=order_id para orden FIFO estricto',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # envía order_42 a la misma partición',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # Offset monótono asignado secuencialmente en la partición destino',
        ],
        challenge: {
          prompt:
            'Publicas OrderCreated y OrderCancelled para order_42 con key=None (Round-Robin) en 4 particiones. ¿Qué puede salir mal?',
          choices: {
            order: 'Ambos eventos caen en particiones distintas y un consumidor puede procesar OrderCancelled ANTES que OrderCreated',
            reject: 'Kafka rechaza mensajes sin clave',
            slow: 'Todos los eventos se mezclan en la Partición 0',
          },
          successFeedback: '¡Exacto! Usa siempre el ID de entidad como clave de partición cuando el orden por entidad importa.',
          hintFeedback: 'Cambia Particionador a Round-Robin y observa Key Order pasar a BROKEN.',
        },
      },
      intermediate: {
        summary:
          'Con acks=1 el líder confirma desde memoria antes de replicar; si cae antes de sincronizar seguidores, los eventos confirmados se pierden.',
        codeLines: [
          '# Configurar Producer durable en producción (cero pérdidas)',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # esperar a todas las ISR',
          '    "enable.idempotence": True,    # orden estricto + sin duplicados',
          '}  # Combinar con min.insync.replicas = 2 en el broker',
        ],
        challenge: {
          prompt:
            'Corrige orden y pérdida: con caída de líder, Round-Robin + acks=1 pierde 18 eventos y rompe el orden. Logra STRICT y 0 Lost Events.',
          successFeedback: '¡Cero pérdida y orden estricto! Key-Hash + acks=all sobreviven caídas de líder.',
          hintFeedback: 'Mantén caída de líder activa, elige Key-Hash y acks=all (ISR durable).',
        },
      },
      advanced: {
        summary:
          'Dimensiona particiones antes de lanzar para tráfico pico con acks=all, pues aumentarlas después cambia el mapeo hash(key) % P.',
        codeLines: [
          '# Dimensionar particiones para tráfico pico durable acks=all',
          '# 90k eventos/s / ~19k por partición => >= 5 particiones',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # Evita saturación preservando estabilidad de hash(key)',
        ],
        challenge: {
          prompt:
            'Capacidad Staff: Con 90k/s y caída de líder activa, logra Durability = SAFE (STRICT, 0 Lost, Cap >= 90k/s, Ack < 10 ms).',
          successFeedback: '¡Topic blindado! 5–6 particiones + Key-Hash + acks=all absorben 90k/s sin pérdidas.',
          hintFeedback: 'Mantén 90k/s y caída de líder, elige Key-Hash, acks=all y sube particiones a 5 o 6.',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: 'Consumer Groups y Rebalanceo',
    summary:
      'Asigna propiedad exclusiva de particiones en 3D, detecta pods ociosos sobre el límite de particiones y elimina pausas con Cooperative Sticky.',
    params: {
      rebalanceProto: {
        label: 'Protocolo Rebalanceo',
        options: { 0: 'Eager (Stop-the-World)', 1: 'Cooperative Sticky' },
      },
      numPartitions: { label: 'Particiones del Topic' },
      numConsumers: { label: 'Consumers del Grupo' },
      incomingKps: { label: 'Tasa entrada (k/s)' },
      perConsumerKps: { label: 'Cap. Consumer (k/s)' },
    },
    architecture: {
      title: 'Group Coordinator y Asignación Cooperative Sticky',
      nodes: {
        coordinator: { label: 'Group Coordinator', role: 'Heartbeats y épocas de membresía' },
        rebalance: { label: 'Sticky Assignor', role: 'Transferencia incremental cooperativa' },
        workers: { label: 'Instancias Consumer', role: 'Bloqueo exclusivo 1 consumer por partición' },
        'lag-mon': { label: 'Lag y Backpressure', role: 'Controla latest_offset − committed_offset' },
        offsets: { label: '__consumer_offsets', role: 'Topic durable de checkpoints' },
      },
    },
    tiers: {
      basic: {
        summary:
          'En un Consumer Group cada partición pertenece a lo sumo a UN consumer. Escalar más consumers que particiones deja los extras inactivos.',
        codeLines: [
          '# Unirse a un Consumer Group con Cooperative Sticky',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # commitear tras procesar',
          '})',
        ],
        challenge: {
          prompt:
            'Tu topic tiene 4 particiones con lag. Escalas el Consumer Group de 4 a 8 pods en Kubernetes. ¿Cuánto rendimiento ganas?',
          choices: {
            none: 'Cero rendimiento extra — los 4 consumers adicionales quedan ociosos porque Kafka permite máx. 1 consumer por partición',
            double: 'El rendimiento se duplica porque Kafka divide cada partición en dos',
            crash: 'El grupo falla con una excepción de bloqueo',
          },
          successFeedback: '¡Exacto! El número de particiones es el techo estricto del paralelismo por grupo.',
          hintFeedback: 'Pon 4 Particiones y 8 Consumers y revisa Active/Idle en el HUD.',
        },
      },
      intermediate: {
        summary:
          'El rebalanceo Eager revoca todas las particiones a la vez causando pausas globales. Cooperative Sticky migra solo las estrictamente necesarias.',
        codeLines: [
          '# Cooperative Sticky elimina pausas globales en despliegues',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # membresía estática',
          'conf["session.timeout.ms"] = 45000  # absorbe reinicios rápidos',
          '# Particiones no afectadas siguen consumiendo sin pausa',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            'Corrige pods ociosos y pausas: 8 consumers en 4 particiones desperdician 4 pods y Eager pausa ~1,180 ms. Logra 0 Idle, 0 ms Pause, 0 Lag.',
          successFeedback: '¡Grupo limpio! Cooperative Sticky elimina la pausa y emparejar 4:4 ahorra 4 pods.',
          hintFeedback: 'Activa Cooperative Sticky y ajusta Consumers = Particiones (4 y 4).',
        },
      },
      advanced: {
        summary:
          'Con 100k/s y 15k/s por consumer debes co-escalar Particiones (>= 7) y Consumers (>= 7) juntos bajo Cooperative Sticky.',
        codeLines: [
          '# Co-escalar particiones + consumers para 100k/s sin lag ni desperdicio',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) Ampliar topic a >= 7 particiones',
          '# 2) Escalar réplicas K8s HPA a 7 exactos (0 pods ociosos)',
          '# 3) Activar cooperative-sticky para 0 ms de pausa',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            'Autoescalado Staff: Con 100k/s y 15k/s por consumer, logra Health = OPTIMAL (0 Lag, 0 Idle, 0 ms Pause).',
          successFeedback: '¡Cero lag, cero ocio, cero pausa! 7–8 particiones y 7–8 consumers absorben 100k/s.',
          hintFeedback: 'Activa Cooperative Sticky y sube AMBOS (Particiones y Consumers) a 7 u 8.',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: 'Event Time y Watermarks',
    summary:
      'Observa el muro de cristal Watermark 3D avanzar sobre eventos desordenados, equilibra completitud vs. latencia y desbloquea particiones inactivas.',
    params: {
      clockMode: {
        label: 'Semántica temporal',
        options: { 0: 'Processing Time (Reloj local)', 1: 'Event Time + Watermark' },
      },
      watermarkDelaySec: { label: 'Retraso Watermark (s)' },
      networkJitterSec: { label: 'Jitter de red (s)' },
      idlePartition: {
        label: 'Partición silenciosa',
        options: { 0: 'Todas activas', 1: '1 Partición inactiva' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: 'Desactivado (¡Bloqueo!)', 1: 'Activado (Saltar inactiva)' },
      },
    },
    architecture: {
      title: 'Generación de Watermarks y Min-Merge Multi-Partición',
      nodes: {
        extractor: { label: 'Extractor Timestamp', role: 'Lee event_ts del encabezado' },
        'watermark-gen': { label: 'Generador Watermark', role: 'W(t) = max_event_ts − retraso' },
        'idle-guard': { label: 'Detector Idleness', role: 'Excluye particiones silenciosas de min()' },
        'window-op': { label: 'Operador Event-Time', role: 'Amortigua llegadas desordenadas' },
        sink: { label: 'Disparador de Ventanas', role: 'Emite ventanas cerradas deterministas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Processing Time usa el reloj del servidor y falla en replays. Event Time + Watermarks miden cuándo ocurrió realmente cada evento.',
        codeLines: [
          '# PySpark Structured Streaming: Event Time + Watermark de 10s',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# Resultados deterministas incluso releyendo logs de ayer',
        ],
        challenge: {
          prompt:
            '¿Por qué subir el Retraso Watermark de 2s a 10s aumenta la completitud pero también la latencia de salida?',
          choices: {
            tradeoff: 'El stream espera más tiempo a eventos desordenados antes de cerrar la ventana y emitir su resultado',
            cpu: 'Watermarks largos desactivan particiones paralelas',
            drop: 'Watermarks largos descartan automáticamente más eventos',
          },
          successFeedback: '¡Exacto! El retraso del watermark gobierna el equilibrio fundamental Completitud vs. Latencia.',
          hintFeedback: 'Mueve Retraso Watermark de 2s a 10s y observa Accuracy % y Emit Delay.',
        },
      },
      intermediate: {
        summary:
          'Processing Time asigna eventos móviles retrasados a minutos erróneos. Event Time ajustado al jitter P99 recupera el 100% de exactitud.',
        codeLines: [
          '# Flink WatermarkStrategy con desorden acotado',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# Captura eventos retrasados hasta 10s tras max_event_ts',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Corrige desorden: Processing Time con 10s de Jitter falla en 40% de eventos. Cambia a Event Time para 100% Accuracy con Emit Delay <= 11s.',
          successFeedback: '¡100% exactitud determinista! Un watermark de 8–10s absorbe el jitter bajo 11s.',
          hintFeedback: 'Elige Event Time + Watermark y ajusta Retraso Watermark a 8–10s.',
        },
      },
      advanced: {
        summary:
          'Como el watermark global es min(watermarks de partición), una sola partición silenciosa congela TODAS las ventanas si falta withIdleness().',
        codeLines: [
          '# Evitar que una partición silenciosa congele el watermark global',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # Crítico en prod',
          '# Marca inactivas las particiones mudas para que avance min()',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Bloqueo en Prod: 1 partición inactiva congeló Emit Delay en STALLED. Con 12s Jitter e inactiva, desbloquea y logra 100% Accuracy con <= 12s.',
          successFeedback: '¡Bloqueo resuelto! withIdleness() + watermark 10–11s logran 100% exactitud en <= 12s.',
          hintFeedback: 'Mantén 1 Partición inactiva y 12s Jitter; activa withIdleness() y pon Retraso en 10–11s.',
        },
      },
    },
  },
  'windows-late-data': {
    title: 'Ventanas y Datos Tardíos',
    summary:
      'Transforma ventanas 3D Tumbling, Sliding y Session con halo de Allowed Lateness, mide RAM de RocksDB y enruta ultra-tardíos a Side Output.',
    params: {
      windowType: {
        label: 'Tipo de ventana',
        options: { 0: 'Tumbling (Fija)', 1: 'Sliding (Solapada)', 2: 'Session (Brecha)' },
      },
      lateHandling: {
        label: 'Política ultra-tardíos',
        options: { 0: 'Descartar en silencio (¡Pérdida!)', 1: 'Retract + Side Output' },
      },
      allowedLatenessSec: { label: 'Allowed Lateness (s)' },
      lateEventDelaySec: { label: 'Retraso llegada tardía (s)' },
      windowSizeSec: { label: 'Tamaño / Brecha (s)' },
    },
    architecture: {
      title: 'Ventanas con Estado, Allowed Lateness y Side-Output',
      nodes: {
        assigner: { label: 'Asignador Ventanas', role: 'Panes Tumbling / Sliding / Session' },
        'state-store': { label: 'Estado RocksDB', role: 'Retiene panes hasta watermark + gracia' },
        'late-router': { label: 'Guarda de Tardíos', role: 'Retract en gracia; Side-Out después' },
        sinks: { label: 'Sinks Upsert + Side', role: 'Upsert idempotente + backfill' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tumbling divide en bloques disjuntos, Sliding se solapa para métricas móviles y Session agrupa ráfagas de actividad separadas por silencio.',
        codeLines: [
          '# Ventanas Flink / Beam con Allowed Lateness + Side Output',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            'Quieres medir sesiones de clics abiertas mientras lleguen clics en <= 20s y cerradas tras 20s de silencio. ¿Qué ventana eliges?',
          choices: {
            session: 'Session Window — fusiona eventos cercanos y cierra al vencer la brecha de inactividad',
            tumbling: 'Tumbling Window — corta cada 20s exactos del reloj',
            global: 'Global Window sin disparador',
          },
          successFeedback: '¡Exacto! Las ventanas Session se adaptan a la actividad real sin cortar sesiones activas.',
          hintFeedback: 'Cambia Tipo de ventana a Session (Brecha) y observa las cúpulas 3D.',
        },
      },
      intermediate: {
        summary:
          'Los eventos posteriores a watermark + allowedLateness se descartan en silencio por defecto. Side Output garantiza 100% completitud sin inflar RAM.',
        codeLines: [
          '# Capturar registros ultra-tardíos sin pérdida silenciosa',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# Flujo principal rápido; side output alimenta reconciliación',
          'agg.sink_to(postgres_upsert_sink)  # soporta retracciones',
          '# Cero descartes silenciosos y estado RocksDB acotado',
        ],
        challenge: {
          prompt:
            'Detén pérdida silenciosa: tardíos (+18s) exceden 5s de gracia (10% perdidos). Logra 100% Complete (0% Lost) con State MB <= 180 MB.',
          successFeedback: '¡100% completitud y estado ligero! Retract + Side Output captura todo sin inflar RocksDB.',
          hintFeedback: 'Cambia Política ultra-tardíos a Retract + Side Output.',
        },
      },
      advanced: {
        summary:
          'Las ventanas Sliding multiplican el estado por el factor de solapamiento. Acota Allowed Lateness y delega rezagados a Side Outputs.',
        codeLines: [
          '# Acotar RAM RocksDB en Sliding reduciendo Allowed Lateness',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # mantiene RocksDB ligero',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# 100% completitud sin explosión de memoria',
        ],
        challenge: {
          prompt:
            'Tuning Estado Staff: Sliding (>= 40s) + 30s de gracia disparó State > 1,100 MB. Logra 100% Complete y State MB <= 550 MB con +28s tardíos.',
          successFeedback: '¡RocksDB optimizado! Gracia 0–5s + Side Output recortan >55% de RAM con 100% completitud.',
          hintFeedback: 'Mantén Sliding, >= 40s y +28s tardíos; activa Retract + Side Output y baja Allowed Lateness a 0–5s.',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: 'Exactly-Once y Producers Idempotentes',
    summary:
      'Lanza una tormenta de reintentos 3D por un pipeline transaccional y activa PID+Seq, 2PC, read_committed y UPSERT idempotente en el sink.',
    params: {
      idempotentProducer: {
        label: 'Producer PID+Seq',
        options: { 0: 'Desactivado (Duplicados)', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: 'Transacciones 2PC',
        options: { 0: 'Desactivado', 1: '2PC Transaccional' },
      },
      readCommitted: {
        label: 'Aislamiento Consumer',
        options: { 0: 'read_uncommitted (Sucio!)', 1: 'read_committed (Seguro)' },
      },
      idempotentSink: {
        label: 'Escritura Sink externo',
        options: { 0: 'INSERT ciego (¡Duplicados!)', 1: 'Clave UPSERT idempotente' },
      },
      retryStorm: {
        label: 'Fallo de red',
        options: { 0: 'Red estable', 1: 'Tormenta de reintentos' },
      },
    },
    architecture: {
      title: 'Exactly-Once Extremo a Extremo (PID+Seq + 2PC + Sink Idempotente)',
      nodes: {
        producer: { label: 'Producer Idempotente', role: 'Escudo dedupe (PID, Seq#)' },
        'tx-coord': { label: 'Coordinador TX 2PC', role: 'Commit atómico de salida + offsets' },
        consumer: { label: 'Lector Read-Committed', role: 'Filtra lotes transaccionales abortados' },
        sink: { label: 'DB Sink Idempotente', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los sistemas distribuidos logran procesamiento efectivamente-una-vez combinando reintentos idempotentes, transacciones 2PC y sinks deduplicadores.',
        codeLines: [
          '# Bucle Produce-Transform-Consume idempotente y transaccional',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # Salida + offset atómicos',
          '# El Consumer configura isolation.level = "read_committed"',
        ],
        challenge: {
          prompt:
            '¿Cómo evita enable.idempotence=True duplicados en el broker cuando un producer reintenta tras perder un ACK?',
          choices: {
            seq: 'El broker rastrea (PID, SequenceNumber) por partición y descarta en O(1) cualquier reintento con secuencia ya confirmada',
            hash: 'Kafka escanea 7 días de log comparando hashes SHA-256',
            tcp: 'TCP garantiza que los paquetes nunca se reenvíen tras reinicios',
          },
          successFeedback: '¡Exacto! (PID, Seq#) ocupa pocos bytes en memoria y hace cada reintento idempotente en O(1).',
          hintFeedback: 'Activa Producer PID+Seq durante la tormenta y mira caer Duplicates de 14 a 0.',
        },
      },
      intermediate: {
        summary:
          'Las transacciones 2PC vinculan atómicamente los registros producidos y los offsets consumidos para evitar reproducciones tras caídas.',
        codeLines: [
          '# Activar idempotencia Y transactional.id para apps atómicas',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            'Corrige duplicados de tormenta: entraron 14 duplicados al broker. Activa PID+Seq y 2PC para End-to-End = EXACT (0 Duplicates, 0 Dirty).',
          successFeedback: '¡Cero duplicados bajo tormenta! PID+Seq + 2PC blindan la columna vertebral de streaming.',
          hintFeedback: 'Mantén Tormenta activa y habilita Producer PID+Seq + 2PC Transaccional.',
        },
      },
      advanced: {
        summary:
          'Kafka EOS termina en la frontera de Kafka: sin read_committed hay lecturas sucias, y un INSERT ciego en BD externa sigue cobrando doble.',
        codeLines: [
          '# EOS completo de extremo a extremo Kafka -> Sink externo',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# SQL de Sink externo (Postgres / Iceberg / Snowflake MERGE):',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- Guardia idempotente',
        ],
        challenge: {
          prompt:
            'Auditoría E2E Staff: Aún hay 6 Dirty Reads y 9 doble-cobros en el sink. Logra E2E-EOS (0 Duplicates, 0 Dirty Reads, EXACT).',
          successFeedback: '¡E2E-EOS verificado! read_committed + UPSERT idempotente sellan ambas fronteras.',
          hintFeedback: 'Mantén Tormenta activa, selecciona read_committed y Clave UPSERT idempotente.',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: 'Change Data Capture y Outbox',
    summary:
      'Explora 3D OLTP + Outbox Transaccional + cinta WAL (Debezium), expón fallos Dual-Write y captura DELETEs duros con solo 3% de carga DB.',
    params: {
      cdcPattern: {
        label: 'Arquitectura de captura',
        options: {
          0: 'App Dual-Write (¡Inseguro!)',
          1: 'Polling updated_at CDC',
          2: 'Outbox + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: '% Ventana de caída' },
      deleteOpsPct: { label: '% Hard DELETE' },
      txPerSec: { label: 'Escritura OLTP tx/s' },
    },
    architecture: {
      title: 'Outbox Transaccional y CDC Basado en WAL (Debezium)',
      nodes: {
        'oltp-db': { label: 'OLTP + Outbox', role: 'Un único commit ACID (orders + outbox)' },
        'wal-cdc': { label: 'Lector WAL / Debezium', role: 'Lectura secuencial sin consultas pesadas' },
        'kafka-bus': { label: 'Bus Kafka', role: 'Eventos de dominio ordenados + tombstones' },
        'mat-views': { label: 'Vistas Materializadas', role: 'Sincronía Lakehouse, Search y Features' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Escribir en Postgres y luego llamar kafka.send() desde la app es un Dual-Write inseguro: un fallo intermedio desincroniza BD y bus.',
        codeLines: [
          '-- Outbox Transaccional: pedido + evento en UNA transacción ACID',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- Debezium lee el WAL de Postgres -> Kafka atómicamente',
        ],
        challenge: {
          prompt:
            '¿Por qué el patrón Outbox elimina el Dual-Write sin necesidad de lento XA 2PC distribuido entre Postgres y Kafka?',
          choices: {
            atomic: 'La fila de negocio y el evento outbox confirman en UNA transacción ACID local y WAL CDC los transmite de forma fiable a Kafka',
            retry: 'Kafka revierte automáticamente transacciones de Postgres confirmadas',
            poll: 'Outbox desactiva la durabilidad ACID en Postgres',
          },
          successFeedback: '¡Exacto! ACID local en una sola BD + lectura asíncrona del WAL es el estándar de oro.',
          hintFeedback: 'Compara Lost/Ghost entre App Dual-Write y Outbox + WAL CDC.',
        },
      },
      intermediate: {
        summary:
          'Dual-Write pierde eventos ante caídas; Polling omite DELETEs duros y satura OLTP. WAL CDC resuelve ambos problemas con 3% de carga.',
        codeLines: [
          '-- Activar slot de replicación lógica en Postgres para Debezium',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- Debezium lee WAL secuencialmente (~3% carga, <100ms latencia)',
          '-- Hard DELETEs emiten tombstones Kafka (key, value=NULL)',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            'Corrige Split-Brain: 9% caída a 2,500 tx/s pierde 22 eventos/s. Logra Sync = ATOMIC (0 Lost, 0 Miss Deletes, DB Load <= 5%).',
          successFeedback: '¡Split-brain eliminado! Outbox + WAL CDC entrega 0 pérdidas y 3% de carga DB.',
          hintFeedback: 'Cambia a Outbox + WAL CDC (Debezium) manteniendo Crash >= 9% y tx/s >= 2500.',
        },
      },
      advanced: {
        summary:
          'A 4,500+ tx/s con 20% DELETEs, el polling dispara la carga OLTP sobre 65% y omite borrados; WAL CDC sincroniza c/u/d en <100 ms.',
        codeLines: [
          '-- MERGE en Lakehouse consumiendo códigos WAL CDC (c/u/d)',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- sincronía exacta',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- Frescura sub-segundo con 3% de impacto OLTP',
        ],
        challenge: {
          prompt:
            'Migración Staff CDC: Polling a 4,500 tx/s y 20% DELETEs carga OLTP al 68% y pierde 90 borrados. Logra ATOMIC, Load <= 5% y Latencia < 150 ms.',
          successFeedback: '¡WAL CDC sin deriva en vivo! Carga DB bajó de 68% a 3% y latencia de 15s a 85 ms.',
          hintFeedback: 'Mantén tx/s >= 4500 y DELETE >= 20%, cambia a Outbox + WAL CDC (Debezium).',
        },
      },
    },
  },
};
