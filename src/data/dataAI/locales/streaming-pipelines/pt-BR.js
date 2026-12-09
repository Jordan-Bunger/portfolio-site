export default {
  'kafka-partitions-offsets': {
    title: 'Tópicos, Partições & Offsets no Kafka',
    summary:
      'Inspecione logs append-only 3D com offsets monotônicos, compare Key-Hash vs Round-Robin e resista a quedas do líder com acks=all.',
    params: {
      partitionStrategy: {
        label: 'Particionador',
        options: { 0: 'Round-Robin (Sem chave)', 1: 'Key-Hash hash(k) % P' },
      },
      acksMode: {
        label: 'Durabilidade Producer',
        options: { 0: 'acks=0 (Sem espera)', 1: 'acks=1 (Só líder)', 2: 'acks=all (ISR durável)' },
      },
      numPartitions: { label: 'Partições do Tópico' },
      brokerFail: {
        label: 'Falha de Broker',
        options: { 0: 'Brokers saudáveis', 1: 'Simular queda do líder' },
      },
      eventsKps: { label: 'Tráfego (k/s)' },
    },
    architecture: {
      title: 'Log Append-Only Particionado & Replicação ISR no Kafka',
      nodes: {
        producer: { label: 'Kafka Producer', role: 'Lotes + configuração acks=all' },
        partitioner: { label: 'Roteador Key-Hash', role: 'Ordem determinística hash(key) % P' },
        'broker-log': { label: 'Logs de Partição', role: 'Segmentos imutáveis com offset sequencial' },
        isr: { label: 'Réplicas In-Sync', role: 'Replicação quórum sem perda de dados' },
        consumers: { label: 'Leitores Offset', role: 'Cursores independentes e reexecutáveis' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um tópico Kafka divide-se em partições imutáveis append-only. A ordem só é garantida dentro de uma partição via hash(key) % P.',
        codeLines: [
          '# Enviar eventos do pedido com key=order_id para ordem FIFO estrita',
          'producer.produce(',
          '    topic="orders.events",',
          '    key=order_id.encode("utf-8"),  # envia order_42 à mesma partição',
          '    value=json.dumps(payload).encode("utf-8"),',
          ')  # Offset monotônico atribuído sequencialmente na partição',
        ],
        challenge: {
          prompt:
            'Você publica OrderCreated e OrderCancelled para order_42 com key=None (Round-Robin) em 4 partições. O que pode ocorrer?',
          choices: {
            order: 'Os dois eventos caem em partições diferentes e um consumidor pode processar OrderCancelled ANTES de OrderCreated',
            reject: 'O Kafka rejeita mensagens sem chave',
            slow: 'Todos os eventos vão automaticamente para a Partição 0',
          },
          successFeedback: 'Certo! Use sempre o ID da entidade como chave quando a ordenação por entidade importar.',
          hintFeedback: 'Troque Particionador para Round-Robin e veja Key Order virar BROKEN.',
        },
      },
      intermediate: {
        summary:
          'Com acks=1 o líder confirma do page cache antes de replicar; se cair antes dos seguidores sincronizarem, eventos confirmados se perdem.',
        codeLines: [
          '# Configurar Producer durável de produção (zero perda)',
          'conf = {',
          '    "bootstrap.servers": "kafka:9092",',
          '    "acks": "all",                 # aguardar todas as ISR',
          '    "enable.idempotence": True,    # ordem estrita + sem duplicatas',
          '}  # Combine com min.insync.replicas = 2 no broker',
        ],
        challenge: {
          prompt:
            'Corrija ordem e perdas: com queda do líder, Round-Robin + acks=1 perde 18 eventos e quebra a ordem! Alcance STRICT e 0 Lost Events.',
          successFeedback: 'Zero perda e ordem estrita! Key-Hash + acks=all sobrevivem a quedas do líder.',
          hintFeedback: 'Mantenha queda do líder ativa, selecione Key-Hash e acks=all (ISR durável).',
        },
      },
      advanced: {
        summary:
          'Dimensione partições antes do lançamento para pico com acks=all, pois alterá-las depois muda o mapeamento hash(key) % P.',
        codeLines: [
          '# Dimensionar partições para pico durável acks=all',
          '# 90k eventos/s / ~19k por partição => >= 5 partições',
          'admin.create_topics([NewTopic(',
          '    topic="orders.events", num_partitions=5, replication_factor=3,',
          '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
          ')])  # Evita saturação preservando hash estável',
        ],
        challenge: {
          prompt:
            'Capacidade Staff: Em 90k/s COM queda do líder ativa, atinja Durability = SAFE (STRICT, 0 Lost, Cap >= 90k/s, Ack < 10 ms).',
          successFeedback: 'Tópico blindado! 5–6 partições + Key-Hash + acks=all absorvem 90k/s sem perdas.',
          hintFeedback: 'Mantenha 90k/s e queda do líder, escolha Key-Hash, acks=all e 5–6 partições.',
        },
      },
    },
  },
  'consumer-groups-rebalancing': {
    title: 'Consumer Groups & Rebalanceamento',
    summary:
      'Mapeie posse exclusiva de partições em 3D, detecte pods ociosos acima das partições e zere pausas com Cooperative Sticky.',
    params: {
      rebalanceProto: {
        label: 'Protocolo Rebalance',
        options: { 0: 'Eager (Stop-the-World)', 1: 'Cooperative Sticky' },
      },
      numPartitions: { label: 'Partições do Tópico' },
      numConsumers: { label: 'Consumers do Grupo' },
      incomingKps: { label: 'Taxa entrada (k/s)' },
      perConsumerKps: { label: 'Cap. Consumer (k/s)' },
    },
    architecture: {
      title: 'Group Coordinator & Atribuição Cooperative Sticky',
      nodes: {
        coordinator: { label: 'Group Coordinator', role: 'Heartbeats e gerações de membros' },
        rebalance: { label: 'Sticky Assignor', role: 'Migração incremental cooperativa' },
        workers: { label: 'Instâncias Consumer', role: 'Trava exclusiva 1 consumer por partição' },
        'lag-mon': { label: 'Lag & Backpressure', role: 'Acompanha latest_offset − committed_offset' },
        offsets: { label: '__consumer_offsets', role: 'Tópico durável de checkpoints' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Num Consumer Group cada partição pertence a no máximo UM consumer. Escalar mais consumers que partições deixa excedentes ociosos.',
        codeLines: [
          '# Entrar no Consumer Group com Cooperative Sticky',
          'consumer = Consumer({',
          '    "group.id": "fraud-scorer-v2",',
          '    "partition.assignment.strategy": "cooperative-sticky",',
          '    "enable.auto.commit": False,  # commitar após processar',
          '})',
        ],
        challenge: {
          prompt:
            'Seu tópico tem 4 partições e lag crescente. Você escala o Consumer Group de 4 para 8 pods. Quanto throughput você ganha?',
          choices: {
            none: 'Zero throughput extra — os 4 consumers extras ficam ociosos pois o Kafka impõe máx. 1 consumer por partição',
            double: 'O throughput dobra porque o Kafka divide cada partição ao meio',
            crash: 'O grupo cai com exceção de trava de partição',
          },
          successFeedback: 'Certo! O número de partições é o teto rígido de paralelismo por Consumer Group.',
          hintFeedback: 'Ajuste 4 Partições e 8 Consumers e confira Active/Idle.',
        },
      },
      intermediate: {
        summary:
          'Rebalanceamento Eager revoga todas as partições juntas num restart. Cooperative Sticky move apenas as partições estritamente afetadas.',
        codeLines: [
          '# Cooperative Sticky elimina pausas globais em deploys',
          'conf["partition.assignment.strategy"] = "cooperative-sticky"',
          'conf["group.instance.id"] = f"pod-{hostname}"  # membro estático',
          'conf["session.timeout.ms"] = 45000  # absorve restarts rápidos',
          '# Partições não afetadas seguem fluindo sem pausa',
          'consumer.subscribe(["payments.events"])',
        ],
        challenge: {
          prompt:
            'Elimine pods ociosos e pausas: 8 consumers em 4 partições desperdiçam 4 pods e Eager pausa ~1.180 ms! Zere Idle, Pause e Lag.',
          successFeedback: 'Escala limpa! Cooperative Sticky zera a pausa e 4:4 elimina 4 pods ociosos.',
          hintFeedback: 'Ative Cooperative Sticky e iguale Consumers a Partições (4 e 4).',
        },
      },
      advanced: {
        summary:
          'Com 100k/s e 15k/s por consumer, co-escale Partições (>= 7) e Consumers (>= 7) juntos sob Cooperative Sticky.',
        codeLines: [
          '# Co-escalar partições + consumers para 100k/s sem lag nem desperdício',
          'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
          '# 1) Expandir tópico para >= 7 partições',
          '# 2) Escalar K8s HPA para 7 réplicas exatas (0 pod ocioso)',
          '# 3) Ativar cooperative-sticky para 0 ms de pausa',
          'print(f"Target partitions=consumers={required_workers}")',
        ],
        challenge: {
          prompt:
            'Autoescala Staff: Em 100k/s e 15k/s por consumer, alcance Health = OPTIMAL (0 Lag, 0 Idle, 0 ms Pause)!',
          successFeedback: 'Zero lag, zero desperdício, zero pausa! 7–8 partições e consumers absorvem 100k/s.',
          hintFeedback: 'Ative Cooperative Sticky e coloque AMBOS (Partições e Consumers) em 7 ou 8.',
        },
      },
    },
  },
  'event-time-watermarks': {
    title: 'Event Time & Watermarks',
    summary:
      'Veja a parede de vidro Watermark 3D varrer eventos fora de ordem, calibre completude vs latência e destrave partições inativas.',
    params: {
      clockMode: {
        label: 'Semântica temporal',
        options: { 0: 'Processing Time (Relógio local)', 1: 'Event Time + Watermark' },
      },
      watermarkDelaySec: { label: 'Atraso Watermark (s)' },
      networkJitterSec: { label: 'Jitter de rede (s)' },
      idlePartition: {
        label: 'Partição silenciosa',
        options: { 0: 'Todas ativas', 1: '1 Partição ociosa' },
      },
      idleTimeoutEnabled: {
        label: 'withIdleness()',
        options: { 0: 'Desligado (Pode travar!)', 1: 'Ligado (Ignorar ociosa)' },
      },
    },
    architecture: {
      title: 'Geração de Watermarks & Min-Merge Multi-Partição',
      nodes: {
        extractor: { label: 'Extrator Timestamp', role: 'Lê event_ts do cabeçalho' },
        'watermark-gen': { label: 'Gerador Watermark', role: 'W(t) = max_event_ts − atraso' },
        'idle-guard': { label: 'Detector Idleness', role: 'Exclui partições mudas do min()' },
        'window-op': { label: 'Operador Event-Time', role: 'Armazena chegadas fora de ordem' },
        sink: { label: 'Disparo de Janelas', role: 'Emite janelas fechadas determinísticas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Processing Time usa o relógio do servidor e falha em replays. Event Time + Watermarks registram o instante real do evento.',
        codeLines: [
          '# PySpark Structured Streaming: Event Time + Watermark 10s',
          'windowed = (events_stream',
          '    .withWatermark("event_ts", "10 seconds")',
          '    .groupBy(F.window("event_ts", "1 minute"), "region")',
          '    .agg(F.sum("amount").alias("rev")))',
          '# Resultados determinísticos mesmo reprocessando ontem',
        ],
        challenge: {
          prompt:
            'Por que elevar o Atraso Watermark de 2s para 10s melhora a completude mas aumenta a latência de saída?',
          choices: {
            tradeoff: 'O motor aguarda mais tempo por eventos atrasados antes de fechar e emitir a janela',
            cpu: 'Watermarks longos desativam partições paralelas',
            drop: 'Watermarks longos descartam mais eventos automaticamente',
          },
          successFeedback: 'Certo! O atraso do watermark controla o tradeoff fundamental Completude vs Latência.',
          hintFeedback: 'Deslize Atraso Watermark de 2s para 10s e acompanhe Accuracy % e Emit Delay.',
        },
      },
      intermediate: {
        summary:
          'Processing Time aloca eventos móveis atrasados em minutos errados. Event Time alinhado ao jitter P99 devolve 100% de precisão.',
        codeLines: [
          '# Flink WatermarkStrategy com desordem limitada',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
          '# Captura atrasos de até 10s atrás de max_event_ts',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Corrija fora-de-ordem: Processing Time com 10s de jitter erra 40% dos eventos! Mude para Event Time com 100% Accuracy e Emit Delay <= 11s.',
          successFeedback: '100% precisão determinística! Watermark de 8–10s absorve o jitter abaixo de 11s.',
          hintFeedback: 'Selecione Event Time + Watermark e ajuste Atraso Watermark para 8–10s.',
        },
      },
      advanced: {
        summary:
          'Como o watermark global é min(watermarks das partições), uma partição silenciosa congela TODAS as janelas sem withIdleness().',
        codeLines: [
          '# Impedir que uma partição silenciosa trave o watermark global',
          'strategy = (WatermarkStrategy',
          '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
          '    .with_idleness(Duration.of_seconds(30)))  # Crítico em prod',
          '# Marca partições mudas como ociosas para o min() avançar',
          'stream.assign_timestamps_and_watermarks(strategy)',
        ],
        challenge: {
          prompt:
            'Trava em Prod: 1 partição ociosa congelou Emit Delay em STALLED! Com 12s jitter, destrave e alcance 100% Accuracy em <= 12s.',
          successFeedback: 'Trava removida! withIdleness() + watermark 10–11s entregam 100% precisão em <= 12s.',
          hintFeedback: 'Mantenha 1 Partição ociosa e 12s jitter; habilite withIdleness() e ponha Atraso em 10–11s.',
        },
      },
    },
  },
  'windows-late-data': {
    title: 'Janelas & Dados Tardios',
    summary:
      'Transforme janelas 3D Tumbling, Sliding e Session com halo Allowed Lateness, monitore RAM RocksDB e envie ultra-tardios ao Side Output.',
    params: {
      windowType: {
        label: 'Tipo de janela',
        options: { 0: 'Tumbling (Fixa)', 1: 'Sliding (Sobreposta)', 2: 'Session (Inatividade)' },
      },
      lateHandling: {
        label: 'Política ultra-tardios',
        options: { 0: 'Descartar em silêncio (Perda!)', 1: 'Retract + Side Output' },
      },
      allowedLatenessSec: { label: 'Allowed Lateness (s)' },
      lateEventDelaySec: { label: 'Atraso chegada (s)' },
      windowSizeSec: { label: 'Tamanho / Gap (s)' },
    },
    architecture: {
      title: 'Janelamento Stateful, Allowed Lateness & Side-Output',
      nodes: {
        assigner: { label: 'Atribuidor Janelas', role: 'Panes Tumbling / Sliding / Session' },
        'state-store': { label: 'Estado RocksDB', role: 'Retém panes até watermark + carência' },
        'late-router': { label: 'Guarda de Tardios', role: 'Retract na carência; Side-Out depois' },
        sinks: { label: 'Sinks Upsert + Side', role: 'Upsert idempotente + backfill' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tumbling cria blocos disjuntos, Sliding sobrepõe janelas móveis e Session agrupa rajadas de cliques separadas por inatividade.',
        codeLines: [
          '# Janelamento Flink / Beam com Allowed Lateness + Side Output',
          'late_tag = OutputTag("late-events")',
          'agg = (keyed_stream',
          '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
          '    .allowed_lateness(Time.seconds(10))',
          '    .side_output_late_data(late_tag).sum("amount"))',
        ],
        challenge: {
          prompt:
            'Você quer medir sessões de clique abertas enquanto houver cliques em <= 20s e fechadas após 20s de silêncio. Qual janela usar?',
          choices: {
            session: 'Session Window — mescla eventos próximos e fecha ao expirar o gap de inatividade',
            tumbling: 'Tumbling Window — corta a cada 20s fixos no relógio',
            global: 'Global Window sem gatilho',
          },
          successFeedback: 'Certo! Janelas Session acompanham o comportamento real sem fatiar sessões ativas.',
          hintFeedback: 'Selecione Session (Inatividade) e veja os domos 3D de largura variável.',
        },
      },
      intermediate: {
        summary:
          'Por padrão, eventos após watermark + allowedLateness somem em silêncio. Side Output garante 100% completude sem inflar RocksDB.',
        codeLines: [
          '# Capturar registros ultra-tardios sem perda silenciosa',
          'late_stream = agg.get_side_output(late_tag)',
          'late_stream.sink_to(s3_late_reconciliation_bucket)',
          '# Fluxo principal rápido; side output alimenta conciliação',
          'agg.sink_to(postgres_upsert_sink)  # trata retrações',
          '# Zero perda silenciosa e estado RocksDB controlado',
        ],
        challenge: {
          prompt:
            'Pare a perda silenciosa: +18s excedem 5s de carência (10% perdidos)! Alcance 100% Complete (0% Lost) com State MB <= 180 MB.',
          successFeedback: '100% completude com estado enxuto! Retract + Side Output salva todos os ultra-tardios.',
          hintFeedback: 'Mude Política ultra-tardios para Retract + Side Output.',
        },
      },
      advanced: {
        summary:
          'Janelas Sliding multiplicam RAM pelo fator de sobreposição. Mantenha Allowed Lateness curto e delegue atrasos extremos ao Side Output.',
        codeLines: [
          '# Limitar RAM RocksDB em Sliding reduzindo Allowed Lateness',
          'agg = (keyed_stream',
          '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
          '    .allowed_lateness(Time.seconds(5))       # mantém RocksDB leve',
          '    .side_output_late_data(late_tag).sum("amount"))',
          '# 100% completude sem explosão de memória',
        ],
        challenge: {
          prompt:
            'Tuning Estado Staff: Sliding (>= 40s) + 30s carência estourou State > 1.100 MB! Alcance 100% Complete e State MB <= 550 MB com +28s tardios.',
          successFeedback: 'RocksDB enxuto! Carência 0–5s + Side Output cortam >55% de RAM mantendo 100%.',
          hintFeedback: 'Mantenha Sliding, >= 40s e +28s; ative Retract + Side Output e reduza Allowed Lateness para 0–5s.',
        },
      },
    },
  },
  'exactly-once-idempotence': {
    title: 'Exactly-Once & Producers Idempotentes',
    summary:
      'Dispare uma tempestade de retries 3D num pipeline transacional e ative PID+Seq, 2PC, read_committed e UPSERT idempotente.',
    params: {
      idempotentProducer: {
        label: 'Producer PID+Seq',
        options: { 0: 'Desligado (Duplicatas)', 1: 'enable.idempotence=True' },
      },
      transactionsOn: {
        label: 'Transações 2PC',
        options: { 0: 'Desligado', 1: '2PC Transacional' },
      },
      readCommitted: {
        label: 'Isolamento Consumer',
        options: { 0: 'read_uncommitted (Sujo!)', 1: 'read_committed (Seguro)' },
      },
      idempotentSink: {
        label: 'Escrita Sink externo',
        options: { 0: 'INSERT cego (Duplicatas!)', 1: 'Chave UPSERT idempotente' },
      },
      retryStorm: {
        label: 'Falha de rede',
        options: { 0: 'Rede calma', 1: 'Tempestade de retries' },
      },
    },
    architecture: {
      title: 'Exactly-Once Ponta-a-Ponta (PID+Seq + 2PC + Sink Idempotente)',
      nodes: {
        producer: { label: 'Producer Idempotente', role: 'Escudo dedupe (PID, Seq#)' },
        'tx-coord': { label: 'Coordenador TX 2PC', role: 'Commit atômico saída + offsets' },
        consumer: { label: 'Leitor Read-Committed', role: 'Descarta lotes abortados' },
        sink: { label: 'DB Sink Idempotente', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sistemas distribuídos atingem processamento efetivamente-uma-vez combinando retries idempotentes, transações 2PC e sinks deduplicadores.',
        codeLines: [
          '# Loop Produce-Transform-Consume idempotente e transacional',
          'producer.begin_transaction()',
          'producer.produce("ledger.out", key=k, value=v)',
          'producer.send_offsets_to_transaction(offsets, group_metadata)',
          'producer.commit_transaction()  # Saída + offset atômicos',
          '# Consumer define isolation.level = "read_committed"',
        ],
        challenge: {
          prompt:
            'Como enable.idempotence=True impede o broker de gravar duplicatas quando o producer reenvia após perder um ACK?',
          choices: {
            seq: 'O broker acompanha (PID, SequenceNumber) por partição e descarta em O(1) sequências já confirmadas',
            hash: 'O Kafka varre 7 dias de log comparando hashes SHA-256',
            tcp: 'TCP garante que pacotes nunca sejam reenviados após quedas',
          },
          successFeedback: 'Certo! (PID, Seq#) gasta poucos bytes em RAM e torna retries idempotentes em O(1).',
          hintFeedback: 'Ative Producer PID+Seq durante a tempestade e veja Duplicates cair de 14 para 0.',
        },
      },
      intermediate: {
        summary:
          'Transações 2PC amarram atomicamente registros produzidos e offsets consumidos para evitar reenvios em quedas.',
        codeLines: [
          '# Habilitar idempotência E transactional.id para apps atômicos',
          'producer = Producer({',
          '    "transactional.id": "payments-enricher-p0",',
          '    "enable.idempotence": True,',
          '    "acks": "all",',
          '})',
        ],
        challenge: {
          prompt:
            'Pare as duplicatas: 14 duplicatas entraram no broker! Ative PID+Seq e 2PC para End-to-End = EXACT (0 Duplicates, 0 Dirty).',
          successFeedback: 'Zero duplicatas sob tempestade! PID+Seq + 2PC blindam o núcleo streaming.',
          hintFeedback: 'Mantenha Tempestade ativa e ligue Producer PID+Seq + 2PC Transacional.',
        },
      },
      advanced: {
        summary:
          'Kafka EOS para na fronteira do Kafka: sem read_committed há leituras sujas, e INSERT cego em BD externo continua cobrando em dobro.',
        codeLines: [
          '# EOS completo ponta-a-ponta Kafka -> Sink DB externo',
          'consumer_conf["isolation.level"] = "read_committed"',
          '# SQL de Sink externo (Postgres / Iceberg / Snowflake MERGE):',
          'INSERT INTO ledger(event_id, account_id, delta_usd)',
          'VALUES (%s, %s, %s)',
          'ON CONFLICT (event_id) DO NOTHING;  -- Proteção idempotente',
        ],
        challenge: {
          prompt:
            'Auditoria E2E Staff: Restam 6 Dirty Reads e 9 cobranças duplas no sink! Atinga E2E-EOS (0 Duplicates, 0 Dirty Reads, EXACT).',
          successFeedback: 'E2E-EOS completo! read_committed + UPSERT idempotente fecham todas as brechas.',
          hintFeedback: 'Mantenha Tempestade ativa, escolha read_committed e Chave UPSERT idempotente.',
        },
      },
    },
  },
  'cdc-outbox-pattern': {
    title: 'Change Data Capture & Outbox',
    summary:
      'Inspecione 3D OLTP + Outbox Transacional + fita WAL (Debezium), exponha split-brain Dual-Write e capture DELETEs a 3% de carga DB.',
    params: {
      cdcPattern: {
        label: 'Arquitetura captura',
        options: {
          0: 'App Dual-Write (Inseguro!)',
          1: 'Polling updated_at CDC',
          2: 'Outbox + WAL CDC (Debezium)',
        },
      },
      appCrashPct: { label: '% Janela de crash' },
      deleteOpsPct: { label: '% Hard DELETE' },
      txPerSec: { label: 'Escrita OLTP tx/s' },
    },
    architecture: {
      title: 'Outbox Transacional & CDC via WAL (Debezium)',
      nodes: {
        'oltp-db': { label: 'OLTP + Outbox', role: 'Um único commit ACID (orders + outbox)' },
        'wal-cdc': { label: 'Leitor WAL / Debezium', role: 'Leitura sequencial sem scan de tabela' },
        'kafka-bus': { label: 'Barramento Kafka', role: 'Eventos ordenados + tombstones' },
        'mat-views': { label: 'Views Materializadas', role: 'Sincronia Lakehouse, Busca e Features' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Gravar no Postgres e chamar kafka.send() no código é um bug Dual-Write: um crash no meio faz banco e barramento divergirem.',
        codeLines: [
          '-- Outbox Transacional: pedido + evento em UMA transação ACID',
          'BEGIN;',
          '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
          '  INSERT INTO outbox_events(agg_id, event_type, payload)',
          '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
          'COMMIT;  -- Debezium lê WAL do Postgres -> Kafka atomicamente',
        ],
        challenge: {
          prompt:
            'Por que o padrão Outbox elimina o Dual-Write sem precisar de XA 2PC distribuído lento entre Postgres e Kafka?',
          choices: {
            atomic: 'A linha de negócio e o evento outbox confirmam na MESMA transação ACID local e o WAL CDC transmite com segurança ao Kafka',
            retry: 'O Kafka desfaz automaticamente transações Postgres confirmadas',
            poll: 'Outbox desliga durabilidade ACID no Postgres',
          },
          successFeedback: 'Certo! ACID local em um único banco + leitura assíncrona do WAL é o padrão ouro.',
          hintFeedback: 'Compare Lost/Ghost entre App Dual-Write e Outbox + WAL CDC.',
        },
      },
      intermediate: {
        summary:
          'Dual-Write perde eventos em crashes; Polling perde DELETEs duros e sobrecarrega OLTP. WAL CDC resolve ambos com 3% de carga.',
        codeLines: [
          '-- Habilitar slot de replicação lógica no Postgres para Debezium',
          'ALTER SYSTEM SET wal_level = logical;',
          'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
          '-- Debezium lê WAL sequencialmente (~3% carga, <100ms)',
          '-- Hard DELETEs emitem tombstones Kafka (key, value=NULL)',
          'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
        ],
        challenge: {
          prompt:
            'Corrija Split-Brain: 9% de crash a 2.500 tx/s perde 22 eventos/s! Alcance Sync = ATOMIC (0 Lost, 0 Miss Deletes, Load <= 5%).',
          successFeedback: 'Split-brain resolvido! Outbox + WAL CDC entrega 0 perdas e 3% de carga DB.',
          hintFeedback: 'Troque para Outbox + WAL CDC (Debezium) mantendo Crash >= 9% e tx/s >= 2500.',
        },
      },
      advanced: {
        summary:
          'A 4.500+ tx/s e 20% DELETEs, polling joga a carga OLTP acima de 65% e ignora exclusões; WAL CDC replica c/u/d em <100 ms.',
        codeLines: [
          '-- MERGE Lakehouse consumindo códigos WAL CDC (c/u/d)',
          'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
          'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- sincronia exata',
          'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
          'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
          '-- Frescor sub-segundo com 3% de overhead OLTP',
        ],
        challenge: {
          prompt:
            'Migração Staff CDC: Polling a 4.500 tx/s e 20% DELETEs lota OLTP (68%) e perde 90 DELETEs! Migre para ATOMIC, Load <= 5%, Latência < 150 ms.',
          successFeedback: 'WAL CDC sem deriva! Carga DB caiu de 68% para 3% e latência de 15s para 85 ms.',
          hintFeedback: 'Mantenha tx/s >= 4500 e DELETE >= 20%; escolha Outbox + WAL CDC (Debezium).',
        },
      },
    },
  },
};
