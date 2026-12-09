export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'Agendamento DAG & Tarefas Dinâmicas',
    summary:
      'Visualize fan-out/fan-in topológico em 3D, libere slots travados com Sensores Deferrable e controle picos 429 com Backoff Exponencial.',
    params: {
      sensorMode: {
        label: 'Arquitetura Sensor',
        options: { 0: 'Blocking Poke (Trava slots!)', 1: 'Deferrable Async Triggerer' },
      },
      retryBackoff: {
        label: 'Política de retry',
        options: { 0: 'Retry imediato (Tempestade)', 1: 'Backoff Exponencial + Jitter' },
      },
      dynamicTasks: { label: 'Tarefas dinâmicas' },
      workerSlots: { label: 'Slots do pool' },
      transientFail: {
        label: 'Teste falha API',
        options: { 0: 'Upstream saudável', 1: 'Simular limite 429' },
      },
    },
    architecture: {
      title: 'Agendador DAG, Triggerer Deferrable & Fan-Out Dinâmico',
      nodes: {
        sensor: { label: 'Sensor Deferrable', role: 'Triggerer assíncrono com 0 slot ocupado' },
        mapper: { label: 'Mapeador Dinâmico', role: 'expand() em runtime sobre arquivos' },
        workers: { label: 'Pool de Workers', role: 'Execução paralela em ondas limitadas' },
        retries: { label: 'Controlador Backoff', role: 'Retry exponencial + jitter em 429' },
        fanin: { label: 'Agregador Fan-In', role: 'Junção topológica após todas as tarefas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um DAG assegura ordem topológica. O Dynamic Task Mapping descobre partições em runtime e expande N tarefas paralelas sem código engessado.',
        codeLines: [
          '# Airflow 2+ Dynamic Task Mapping com Sensor Deferrable',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # Fan-Out dinâmico!',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            'O que acontece se 16 runs iniciarem sensores Blocking Poke simultaneamente num cluster com apenas 16 slots de worker?',
          choices: {
            deadlock: 'Todos os 16 slots ficam presos nos sensores em espera causando deadlock total do cluster',
            autoscale: 'Sensores poke liberam seu slot automaticamente entre checagens',
            skip: 'O scheduler pula sensores e executa as tarefas seguintes',
          },
          successFeedback: 'Certo! Use sempre deferrable=True ou mode="reschedule" para não travar os workers.',
          hintFeedback: 'Mude para Blocking Poke e veja Blocked Slots e Deadlock.',
        },
      },
      intermediate: {
        summary:
          'Sensores Deferrable suspendem a espera num loop asyncio leve, deixando 100% dos slots livres para as ondas dinâmicas.',
        codeLines: [
          '# Trocar sensores poke bloqueantes por triggers deferrable',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # libera o slot imediatamente!',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            'Quebre o deadlock: Blocking Poke reteve 3 de 4 slots esticando 8 tarefas para 64s! Alcance Deadlock = NONE, Blocked = 0/4 e <= 20s.',
          successFeedback: 'Deadlock quebrado! Deferrable Async libera os 4 slots e fecha em 19s.',
          hintFeedback: 'Selecione Deferrable Async Triggerer mantendo Tarefas >= 8.',
        },
      },
      advanced: {
        summary:
          'Quando 10 tarefas atingem uma API com 429, retries imediatos geram efeito manada. Combine Deferrable + Backoff Exponencial + Jitter.',
        codeLines: [
          '# Fan-out resiliente: Sensor Deferrable + Backoff Exponencial',
          '@task(retries=4, retry_delay=timedelta(seconds=5),',
          '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
          'def fetch_partner_shard(shard_id: int):',
          '    return call_rate_limited_api(shard_id)',
          'fetch_partner_shard.expand(shard_id=range(10))',
        ],
        challenge: {
          prompt:
            'Incidente Staff: Com 429 ativo, >= 10 tarefas e 6 slots, alcance DAG Health = HEALTHY (0 Blocked, NONE, <= 24s).',
          successFeedback: 'DAG resiliente! Deferrable Async + Backoff absorvem o 429 em 23s.',
          hintFeedback: 'Mantenha 429 & >= 10 tarefas; habilite Deferrable Async e Backoff Exponencial + Jitter.',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: 'Idempotência & Swaps Atômicos (WAP)',
    summary:
      'Compare duplicação Blind APPEND, janelas vazias TRUNCATE+INSERT e Write-Audit-Publish (WAP) atômico sem downtime em 3D.',
    params: {
      writePattern: {
        label: 'Padrão de publicação',
        options: {
          0: 'Blind APPEND (Duplicatas!)',
          1: 'TRUNCATE + INSERT (Vazio!)',
          2: 'Write-Audit-Publish (Atômico)',
        },
      },
      auditGate: {
        label: 'Auditoria pré-publish',
        options: { 0: 'Pular auditoria (Arriscado)', 1: 'Exigir portão de qualidade' },
      },
      rerunCount: { label: 'Reexecuções' },
      badBatch: {
        label: 'Injetar lote ruim',
        options: { 0: 'Dados válidos', 1: 'Lote nulo corrompido' },
      },
    },
    architecture: {
      title: 'Branch Write-Audit-Publish (WAP) & Swap Atômico',
      nodes: {
        stage: { label: 'Branch WAP Isolada', role: 'Grava partição invisível ao BI' },
        audit: { label: 'Portão Auditoria', role: 'Valida nulos, PK e volumetria' },
        swap: { label: 'Swap Atômico Catálogo', role: 'Fast-forward de metadados (0s vazio)' },
        prod: { label: 'Tabela Produção', role: '1.0x idempotente sem indisponibilidade' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um pipeline idempotente cumpre f(f(x)) = f(x): reexecutar um dia 3 vezes produz exatamente 1× linhas, nunca 3× receita duplicada.',
        codeLines: [
          '-- Sobrescrita atômica de partição (DuckDB / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- 3 reexecuções geram exato 1.0x linhas',
        ],
        challenge: {
          prompt:
            'Por que TRUNCATE TABLE + INSERT é arriscado para dashboards de BI comparado a um Swap Atômico de partição?',
          choices: {
            empty: 'Qualquer consulta entre TRUNCATE e INSERT lê 0 linhas e reporta $0 de receita',
            dupes: 'TRUNCATE duplica todas as linhas da tabela',
            slow: 'SQL impede INSERT após TRUNCATE',
          },
          successFeedback: 'Certo! Escreva sempre em staging e troque o ponteiro atomicamente.',
          hintFeedback: 'Experimente TRUNCATE + INSERT e veja Empty Win subir para 45s.',
        },
      },
      intermediate: {
        summary:
          'Blind APPEND infla receita a cada retry no Airflow. Use WAP para que toda reexecução seja segura.',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) em branch isolada',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- Após auditoria aprovada, promover main atomicamente:',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            'Corrija retries duplicados: 3 reruns no Blind APPEND triplicam linhas! Alcance Row Mult = 1x, Empty = 0s e WAP SAFE.',
          successFeedback: 'Idempotência perfeita! WAP garante 1× linhas e 0s vazio em qualquer retry.',
          hintFeedback: 'Troque para Write-Audit-Publish (Atômico) mantendo >= 3 reexecuções.',
        },
      },
      advanced: {
        summary:
          'WAP une idempotência e firewall de qualidade: lotes corrompidos ficam retidos na branch invisível sem contaminar Produção.',
        codeLines: [
          '-- Portão WAP: exigir zero nulos e volume antes do swap',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- Só chamar fast_forward(\'main\') se auditoria retornar PASS',
          '-- Lote ruim isolado; Prod segue 100% íntegra',
        ],
        challenge: {
          prompt:
            'Defesa WAP Staff: Lote nulo corrompido chegou em 4 reruns! Alcance 0s Empty, 1x linhas e Prod Clean = CLEAN (WAP SAFE).',
          successFeedback: 'Produção blindada! WAP + Auditoria barraram o lote corrompido com 0s de downtime.',
          hintFeedback: 'Mantenha Lote corrompido & 4 reruns; escolha Write-Audit-Publish (Atômico) e Exigir portão.',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: 'Backfills & Reexecução de Partições',
    summary:
      'Varra um calendário 3D de partições, vincule a data lógica {{ ds }} e isole pools de backfill para proteger SLAs de produção.',
    params: {
      logicalDateSafe: {
        label: 'Vínculo de data',
        options: { 0: 'CURRENT_DATE() (Corrompe!)', 1: 'Parâmetro lógico {{ ds }}' },
      },
      poolIsolation: {
        label: 'Isolamento compute',
        options: { 0: 'Pool Prod compartilhado (Risco)', 1: 'Pool Backfill dedicado' },
      },
      backfillDays: { label: 'Dias de backfill' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: 'Slots Warehouse' },
    },
    architecture: {
      title: 'Backfill Determinístico & Pool de Cómputo Isolado',
      nodes: {
        calendar: { label: 'Calendário Partições', role: 'Enumera datas faltantes ou corrigidas' },
        'date-bind': { label: 'Vínculo {{ ds }}', role: 'Injeta data lógica imutável' },
        pools: { label: 'Pool Backfill Dedicado', role: 'Limita concorrência e protege prod' },
        warehouse: { label: 'Lakehouse Particionado', role: 'Sobrescrita atômica diária' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um backfill reprocessa partições passadas após correções. Sempre parametrize com {{ ds }} — nunca CURRENT_DATE()!',
        codeLines: [
          '# BOM: Parametrização determinística de partição com {{ ds }}',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # NUNCA use CURRENT_DATE() nem NOW() em SQL de backfill!',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            'Em 1º de abril você dispara um backfill de 30 dias de janeiro, mas o SQL usa CURRENT_DATE() em vez de {{ ds }}. O que acontece?',
          choices: {
            corrupt: 'Todas as 30 partições de janeiro são sobrescritas com dados de 1º de abril, corrompendo o mês inteiro',
            override: 'O Airflow reescreve CURRENT_DATE() automaticamente no SQL',
            noop: 'O warehouse ignora partições antigas',
          },
          successFeedback: 'Certo! Parametrizar explicitamente por {{ ds }} é a regra nº 1 de backfills seguros.',
          hintFeedback: 'Troque Vínculo de data para CURRENT_DATE() e observe History.',
        },
      },
      intermediate: {
        summary:
          '16 execuções simultâneas no pool compartilhado drenam slots e travam dashboards ao vivo. Isole sempre num pool dedicado.',
        codeLines: [
          '# Isolar backfills num pool Airflow dedicado e limitado',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # Protege os SLAs de BI em produção',
        ],
        challenge: {
          prompt:
            'Contenha a tempestade: CURRENT_DATE() + 16 runs compartilhados corromperam história e sufocaram Prod! Logre EXACT, PROTECTED e <= 2.0h.',
          successFeedback: 'Backfill limpo! {{ ds }} + Pool dedicado fecham 30 dias em ~1.1h com Prod intacto.',
          hintFeedback: 'Habilite Parâmetro lógico {{ ds }} e Pool Backfill dedicado com max_active_runs >= 4.',
        },
      },
      advanced: {
        summary:
          'Em backfills de 60–90 dias, reserve 50% dos slots num pool dedicado para concluir num turno sem afetar produção.',
        codeLines: [
          '# Backfill CLI de 60 dias roteado para pool isolado',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60 dias / 6 slots isolados = 10 ondas (~1.3h, 0 impacto prod)")',
          '# {{ ds }} idempotente + pool isolado = catchup sem estresse',
        ],
        challenge: {
          prompt:
            'Catchup 60d Staff: Em >= 60 dias e <= 12 slots, atinja SAFE & FAST (EXACT, PROTECTED, <= 1.5h)!',
          successFeedback: 'Catchup tranquilo! 6 slots isolados finalizam 60 dias em 1.3h sem impacto em Prod.',
          hintFeedback: 'Mantenha >= 60 dias e 12 slots; ative {{ ds }}, Pool dedicado e max_active_runs >= 6.',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: 'Contratos de Dados & Evolução de Esquema',
    summary:
      'Envie mutações de esquema por uma malha 3D + portão CI para ver BACKWARD/FULL_TRANSITIVE barrando quebras antes do merge.',
    params: {
      changeType: {
        label: 'Mutação de esquema',
        options: {
          0: 'Campo opcional + default (Seguro)',
          1: 'Remover / renomear coluna',
          2: 'Alterar tipo INT → STRING',
        },
      },
      compatMode: {
        label: 'Modo Registry',
        options: { 0: 'NONE (Sem checagem)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'Portão CI',
        options: { 0: 'Desligado (Às cegas)', 1: 'Ligado (Barrar PR)' },
      },
      numConsumers: { label: 'Jobs downstream' },
    },
    architecture: {
      title: 'Registro Shift-Left de Contratos & Portão CI',
      nodes: {
        producer: { label: 'PR Serviço Origem', role: 'Mantém contrato Avro/Protobuf' },
        registry: { label: 'Schema Registry', role: 'Impõe BACKWARD / FULL_TRANSITIVE' },
        'ci-gate': { label: 'Portão CI Quebra', role: 'Rejeita PRs incompatíveis antes do merge' },
        consumers: { label: 'Consumidores Finais', role: 'Marts BI, streams e ML protegidos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um Data Contract valida esquema e SLA no produtor. Campos opcionais com default são compatíveis; remover ou mudar tipo quebra consumidores.',
        codeLines: [
          '# Evolução aditiva segura sob FULL_TRANSITIVE',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            'Sob FULL_TRANSITIVE, qual mudança pode ir a produção sem coordenar deploy simultâneo de produtores e consumidores?',
          choices: {
            optional: 'Adicionar campo opcional com valor padrão explícito',
            retype: 'Mudar amount_cents de INT para STRING direto',
            drop: 'Renomear customer_id para cust_id de imediato',
          },
          successFeedback: 'Certo! Campos opcionais com default garantem compatibilidade para frente e para trás.',
          hintFeedback: 'Teste cada mutação sob FULL_TRANSITIVE e observe CI Gate e Outcome.',
        },
      },
      intermediate: {
        summary:
          'Sem portão CI ligado ao Registry, renomear colunas num PR derruba 5 pipelines de BI e ML de madrugada.',
        codeLines: [
          '# Etapa CI do GitHub Actions validando contra Schema Registry',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            'Evite queda noturna: remover coluna quebrou 5 jobs! Configure Registry + CI para BLOCKED IN CI e 0 Broken Jobs.',
          successFeedback: 'Defesa shift-left ativa! O portão CI rejeitou a PR antes do merge.',
          hintFeedback: 'Mantenha Remover coluna e 5+ jobs; ative BACKWARD/FULL_TRANSITIVE e Portão CI.',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVE garante compatibilidade com TODO o histórico, viabilizando replays de meses e upgrades sem downtime.',
        codeLines: [
          '# Exigir FULL_TRANSITIVE em todo histórico + bloqueio CI',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# Para migrar INT -> STRING com segurança: Expand-Contract!',
          '# 1) Adicionar amount_str opcional 2) Migrar leitores',
          '# 3) Depreciar INT só quando houver 0 consumidores ativos',
        ],
        challenge: {
          prompt:
            'Governança Staff: INT → STRING ameaça 6 jobs! Imponha FULL_TRANSITIVE + CI para BLOCKED IN CI e 0 Broken Jobs.',
          successFeedback: 'Governança enterprise! FULL_TRANSITIVE + CI barraram a quebra sem incidentes.',
          hintFeedback: 'Mantenha INT → STRING & 6 jobs; selecione FULL_TRANSITIVE e ligue Portão CI.',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: 'Linhagem em Nível de Coluna & Impacto',
    summary:
      'Rastreie proveniência SQL AST em 4 camadas 3D, elimine falsos alarmes de tabela e migre sem quebras via Expand-Contract.',
    params: {
      targetColIdx: {
        label: 'Coluna alterada',
        options: {
          0: 'orders.amount_usd (KPI Core)',
          1: 'orders.internal_note (Sem uso)',
          2: 'customers.tier (Feature ML)',
        },
      },
      astColumnLineage: {
        label: 'Resolução linhagem',
        options: { 0: 'Só tabela (Ruidoso)', 1: 'Coluna SQL AST' },
      },
      expandContract: {
        label: 'Estratégia migração',
        options: { 0: 'Renome direto (Quebra!)', 1: 'Alias Expand-Contract' },
      },
      hopDepth: { label: 'Saltos do grafo' },
    },
    architecture: {
      title: 'Grafo de Proveniência SQL AST & Blast-Radius',
      nodes: {
        'ast-parser': { label: 'Parser SQL AST', role: 'Extração de colunas SQLGlot/OpenLineage' },
        'lineage-graph': { label: 'DAG de Colunas', role: 'Arestas finas col → col' },
        'blast-calc': { label: 'Motor Blast-Radius', role: 'Lista exata de BI & ML afetados' },
        migrate: { label: 'View Expand-Contract', role: 'Alias duplo sem quebrar jobs' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Linhagem de tabela mostra apenas vínculos grossos; linhagem de coluna via AST segue cada expressão até painéis e modelos ML exatos.',
        codeLines: [
          '-- SQL AST rastreia derivações exatas em CTEs e views',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- linhagem: raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- internal_note NÃO referenciada',
        ],
        challenge: {
          prompt:
            'Você vai remover orders.internal_note, lida só por 1 de 7 tabelas filhas. Por que linhagem de coluna AST supera a de tabela?',
          choices: {
            precision: 'Aponta exatamente a 1 view afetada em vez de disparar 6 falsos alarmes para BI e ML',
            faster_sql: 'Linhagem de coluna acelera consultas ORDER BY',
            auto_fix: 'Linhagem de coluna apaga colunas sem uso sozinha',
          },
          successFeedback: 'Certo! Precisão cirúrgica acaba com fadiga de alertas e libera limpeza segura.',
          hintFeedback: 'Escolha orders.internal_note e compare Só tabela vs Coluna SQL AST.',
        },
      },
      intermediate: {
        summary:
          'Bots ruidosos em nível de tabela geram fadiga de alertas. Adotar AST SQLGlot/OpenLineage recupera 100% de precisão.',
        codeLines: [
          '-- Consultar grafo recursivo de proveniência de colunas',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            'Acabe com falsos alarmes: orders.internal_note gerou 6 falsos positivos (14% Precisão)! Alcance 100% Precision (0 False Alarms, SAFE).',
          successFeedback: '100% precisão cirúrgica! O AST isolou o único modelo impactado.',
          hintFeedback: 'Mantenha orders.internal_note e troque para Coluna SQL AST.',
        },
      },
      advanced: {
        summary:
          'Ao refatorar uma coluna crítica como orders.amount_usd, combine AST com alias Expand-Contract para zero quebras.',
        codeLines: [
          '-- Expand-Contract: expor nome antigo e novo durante a transição',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- alias até zerar leitores',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            'Refactor sem quebra Staff: renomear orders.amount_usd (4 saltos) quebra 5 modelos! Atinja 100% Precision, 0 Broken Jobs e SAFE.',
          successFeedback: 'Refatoração limpa! SQL AST + Expand-Contract garantem 100% precisão e 0 quebras.',
          hintFeedback: 'Mantenha orders.amount_usd & 4 saltos; ative Coluna SQL AST e Alias Expand-Contract.',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: 'SLAs de Frescor & Circuit Breakers',
    summary:
      'Veja medidores 3D dispararem um Circuit Breaker de alta tensão desviando o serving ML para um Snapshot Last-Known-Good verificado.',
    params: {
      circuitBreakerOn: {
        label: 'Circuit Breaker',
        options: { 0: 'Desligado (Só alerta)', 1: 'Ligado (Barrar lote ruim)' },
      },
      fallbackSnapshotOn: {
        label: 'Fallback LKG Snapshot',
        options: { 0: 'Nenhum (Queda total)', 1: 'Fixar Last-Known-Good' },
      },
      nullRatePct: { label: '% Nulos (Máx 5%)' },
      rowDropPct: { label: '% Queda linhas (Máx 20%)' },
      delayMins: { label: 'Atraso frescor (min)' },
    },
    architecture: {
      title: 'Observabilidade de Dados, SLAs & Circuit Breaker ML',
      nodes: {
        observer: { label: 'Telemetria Lote', role: 'Mede nulos, volume e atraso' },
        rules: { label: 'Limites Anomalia', role: 'Nulos <= 5% · Queda <= 20% · SLA <= 45m' },
        breaker: { label: 'Chave Breaker', role: 'Interrompe publicação antes de envenenar ML' },
        fallback: { label: 'Bypass LKG Snapshot', role: 'Mantém 99.9% uptime na versão limpa' },
        serving: { label: 'Serving BI & ML', role: 'Previsões online e KPIs protegidos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Alertar após publicar dados ruins chega tarde. Um Data Circuit Breaker testa qualidade ANTES de promover e barra lotes ruins.',
        codeLines: [
          '# Data Circuit Breaker protegendo promoção de features ML',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # NÃO sobrescrever prod!',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            'Por que combinar Circuit Breaker com Last-Known-Good (LKG) supera apenas pausar o pipeline sem fallback?',
          choices: {
            both: 'Impede envenenar previsões ML enquanto mantém o serviço no ar com 99.9% uptime no último snapshot validado',
            fix: 'LKG corrige automaticamente bugs de esquema na origem',
            faster: 'LKG dispensa monitoramento de frescor',
          },
          successFeedback: 'Certo! Features válidas ligeiramente antigas superam NaNs corrompidos ou erro 500.',
          hintFeedback: 'Compare Serving com Breaker ON alternando Fallback LKG OFF vs ON.',
        },
      },
      intermediate: {
        summary:
          'Alertas passivos deixam 15% de nulos e 40% de queda envenenarem o ML. Ligue o Circuit Breaker para proteger o modelo.',
        codeLines: [
          '# Portão ativo de qualidade (Great Expectations / Soda / dbt)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# Em erro: manter alias fixado no snapshot Iceberg anterior',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            'Pare o envenenamento ML: 15% nulos e 40% queda contaminaram o modelo! Acione o Breaker para PROTECTED e SAFE FALLBACK.',
          successFeedback: 'Modelo ML protegido! O Breaker reteve a anomalia e manteve o snapshot LKG.',
          hintFeedback: 'Mantenha Nulos >= 15% & Queda >= 40%; ligue Circuit Breaker.',
        },
      },
      advanced: {
        summary:
          'Em incidente triplo (20% nulos + 50% queda + 60m atraso), Breaker + LKG juntos evitam tanto envenenamento quanto indisponibilidade.',
        codeLines: [
          '# Proteção ponta-a-ponta de incidente (Breaker + Alias LKG)',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            'Defesa Triplo Incidente Staff: Com 20% nulos, 50% queda & 60m, evite ML Poisoned E Hard Outage (SAFE FALLBACK, Uptime >= 99%)!',
          successFeedback: 'Degradação elegante! Breaker + LKG mantiveram o ML protegido com 99.9% de uptime.',
          hintFeedback: 'Mantenha 20% nulos, 50% queda & 60m; ligue Circuit Breaker E Fixar Last-Known-Good.',
        },
      },
    },
  },
};
