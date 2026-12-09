export default {
  'star-vs-snowflake-schemas': {
    title: 'Esquemas Estrela vs. Floco de Neve',
    summary:
      'Compare esquemas Estrela de 1 salto com cadeias Floco de Neve 3NF em 3D e quantifique o impacto de chaves substitutas na latência OLAP.',
    params: {
      schemaType: {
        label: 'Topologia do esquema',
        options: { 0: 'Estrela (Desnormalizado)', 1: 'Floco de Neve (3NF)', 2: 'Outrigger Híbrido' },
      },
      snowflakeDepth: { label: 'Profundidade 3NF' },
      useSurrogateKeys: {
        label: 'Estratégia de chaves',
        options: { 0: 'Chaves naturais compostas', 1: 'Chaves substitutas INT64' },
      },
      factMillions: { label: 'Linhas de fatos (M)' },
      dimScale: { label: 'Cardinalidade Dim' },
    },
    architecture: {
      title: 'Pipeline OLAP Estrela vs. Floco de Neve',
      nodes: {
        'dim-filter': { label: 'Filtros de dimensão', role: 'Aplicar predicados BI em atributos' },
        'dim-chains': { label: 'Travessia hierárquica', role: '0 saltos extra (Estrela) vs N saltos 3NF' },
        'key-bridge': { label: 'Hash de chave substituta', role: 'Sondas INT64 Bloom/Hash compactas' },
        'fact-core': { label: 'Núcleo de fatos', role: 'Varredura colunar de fact_sales' },
        'bi-serve': { label: 'Roll-Up semântico BI', role: 'Camada GROUP BY de baixa latência' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um esquema Estrela mantém hierarquias desnormalizadas em dimensões largas para unir a tabela fato central em apenas um salto.',
        codeLines: [
          '-- Esquema Estrela: joins de 1 salto a partir de fact_sales',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Por que data warehouses colunares modernos (BigQuery, Snowflake, DuckDB) preferem Estrela a Floco de Neve 3NF em marts de BI?',
          choices: {
            joins: 'Dimensões desnormalizadas eliminam cadeias de joins e a codificação por dicionário comprime strings repetidas com custo mínimo',
            nosql: 'Warehouses colunares não suportam mais de dois JOINs',
            smaller: 'O esquema Estrela remove todas as strings duplicadas antes da compressão',
          },
          successFeedback: 'Exato! Dimensões são pequenas comparadas aos fatos e a compressão colunar torna a desnormalização quase gratuita.',
          hintFeedback: 'Compare Query ms e Join Hops entre Estrela e Floco de Neve (Profundidade 3).',
        },
      },
      intermediate: {
        summary:
          'Chaves substitutas inteiras desacoplam joins de chaves de negócio mutáveis, encolhem a tabela fato e aceleram hash probes.',
        codeLines: [
          '-- Floco de Neve exige saltos extras em dimensões 3NF',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            'Corrija o Mart: Floco de Neve + chaves naturais passaram de 180 ms. Reduza Join Hops para 4 e Query ms abaixo de 75 ms com >= 80M linhas.',
          successFeedback: 'Mart otimizado! Estrela + chaves substitutas INT64 cortam joins em cascata e reduzem a latência pela metade.',
          hintFeedback: 'Escolha Estrela (Desnormalizado) e Chaves substitutas INT64.',
        },
      },
      advanced: {
        summary:
          'Acima de 100M linhas de fatos, cada byte extra em chaves estrangeiras multiplica armazenamento e banda; use outriggers só em subdimensões enormes.',
        codeLines: [
          '-- Star-Join Bloom Pushdown com chaves substitutas INT64',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- Chaves substitutas aceleram pushdown vetorizado',
        ],
        challenge: {
          prompt:
            'Desafio Staff: Com >= 120M linhas e Cardinalidade Dim >= 4, atinja BI Score = 100, Join Hops = 4 e Query ms <= 105 ms.',
          successFeedback: 'Modelagem Kimball exemplar! Estrela + INT64 atinge 100/100 BI Score abaixo de 105 ms.',
          hintFeedback: 'Use Estrela + INT64 mantendo Linhas >= 120 e Cardinalidade >= 4.',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: 'Dimensões Lentamente Variáveis (SCD 1–6)',
    summary:
      'Visualize versionamento temporal SCD Tipos 1, 2, 3, 4 e 6 em 3D, detecte vazamento temporal e avalie mini-dimensões Tipo 4.',
    params: {
      scdType: {
        label: 'Estratégia SCD',
        options: {
          0: 'Tipo 1 (Sobrescrever)',
          1: 'Tipo 2 (Janelas válidas)',
          2: 'Tipo 3 (Coluna anterior)',
          3: 'Tipo 4 (Mini-Dimensão)',
          4: 'Tipo 6 (Híbrido 1+2+3)',
        },
      },
      pitJoinEnabled: {
        label: 'Modo de Join de fatos',
        options: { 0: 'Só linha atual (Bug!)', 1: 'Point-in-Time BETWEEN' },
      },
      historyChanges: { label: 'Mudanças de estado' },
      rapidAttrChurn: { label: 'Rotatividade rápida' },
    },
    architecture: {
      title: 'Pipeline Temporal SCD & Join Point-in-Time',
      nodes: {
        'cdc-diff': { label: 'Diff Hash CDC', role: 'Detectar mudanças nos atributos rastreados' },
        'scd-merge': { label: 'Motor MERGE SCD', role: 'Fechar janela antiga + inserir novo SK' },
        'dim-table': { label: 'Dimensão versionada', role: '[valid_from, valid_to) + mini-dim' },
        'pit-join': { label: 'Join As-Of', role: 'Casar order_ts na janela ativa' },
        'bi-view': { label: 'Mart As-Was & As-Is', role: 'Auditoria histórica + visão atual' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Tipo 1 sobrescreve o histórico no lugar, enquanto Tipo 2 adiciona novas linhas com intervalos [valid_from, valid_to) preservando o passado.',
        codeLines: [
          '-- Join point-in-time SCD Tipo 2 (intervalo semiaberto)',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            'O que acontece com relatórios históricos de receita por plano se o warehouse usa SCD Tipo 1 quando um cliente Basic vira Enterprise?',
          choices: {
            rewrite: 'Todos os pedidos Basic antigos são reescritos retroativamente como Enterprise, corrompendo coortes históricas',
            preserve: 'Pedidos passados mantêm Basic automaticamente pelo cache SQL',
            error: 'O banco rejeita o UPDATE por bloqueios de chave estrangeira',
          },
          successFeedback: 'Certo! Tipo 1 apaga o histórico; finanças, auditoria e ML exigem Tipo 2, 4 ou 6.',
          hintFeedback: 'Mude para Tipo 1 e veja PIT Acc cair e Leaked Facts subir.',
        },
      },
      intermediate: {
        summary:
          'Mesmo no Tipo 2, fazer join apenas com is_current = TRUE vaza estado futuro. Sempre use [valid_from, valid_to) ou o SK gravado no fato.',
        codeLines: [
          '-- MERGE atômico fechando linha SCD2 anterior e inserindo nova versão',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- Seguido do INSERT da nova versão [eff_ts, 9999-12-31)',
        ],
        challenge: {
          prompt:
            'Corrija o vazamento: 3 fatos históricos vazaram para Enterprise! Atinja 100% PIT Acc, 0 Leaked e visão As-Is nativa (Tipo 6 Híbrido).',
          successFeedback: 'Zero vazamento + visão dupla As-Was/As-Is! Tipo 6 combina linhas Tipo 2 com coluna atual Tipo 1.',
          hintFeedback: 'Escolha Tipo 6 (Híbrido 1+2+3) e Point-in-Time BETWEEN.',
        },
      },
      advanced: {
        summary:
          'Quando atributos mudam diariamente em 50M de clientes, Tipo 2 puro explode em linhas. SCD Tipo 4 separa atributos voláteis em uma Mini-Dimensão.',
        codeLines: [
          '-- SCD Tipo 4: isola atributos de alta rotatividade em dim_customer_mini',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- Evita explosão da dimensão base de 50M toda semana',
        ],
        challenge: {
          prompt:
            'Desafio Staff: Com 4 mudanças e Rotatividade = 4, mantenha 100% PIT Acc (0 Leaked) com Armazenamento <= 1.5x.',
          successFeedback: 'Brilhante! Tipo 4 isola o churn na Mini-Dimensão (1.28x em vez de 3.9x+).',
          hintFeedback: 'Selecione Tipo 4 (Mini-Dimensão) com Point-in-Time BETWEEN.',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: 'Granularidade de Fatos & Dims Conformadas',
    summary:
      'Inspecione fatos de Transação, Snapshot Periódico e Acumulativo em 3D, exponha armadilhas fan-out e proteja saldos semi-aditivos.',
    params: {
      factType: {
        label: 'Arquétipo de fato',
        options: { 0: 'Fato transacional', 1: 'Snapshot periódico', 2: 'Snapshot acumulativo' },
      },
      grainMatch: {
        label: 'Estratégia multi-fato',
        options: { 0: 'Join direto (Fan-Out!)', 1: 'Drill-Across conformado' },
      },
      semiAdditiveSafe: {
        label: 'Agregação de saldo',
        options: { 0: 'SUM() ingênuo no tempo', 1: 'Fechamento / AVG seguro' },
      },
      linesPerOrder: { label: 'Itens por pedido' },
      snapshotDays: { label: 'Dias de snapshot' },
    },
    architecture: {
      title: 'Matriz Bus Kimball & Drill-Across Multi-Fato',
      nodes: {
        'grain-spec': { label: 'Contrato de grão', role: 'Transação / Periódico / Acumulativo' },
        'conformed-dim': { label: 'Dims conformadas', role: 'Chaves compartilhadas dim_date e dim_customer' },
        additivity: { label: 'Guarda de aditividade', role: 'SUM aditivo vs LAST semi-aditivo' },
        'bus-matrix': { label: 'Join CTE Drill-Across', role: 'Pré-agregar cada fato antes do join' },
        'kpi-layer': { label: 'Camada semântica KPI', role: 'Métricas livres de fan-out' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Toda tabela fato declara um grão atômico único. Unir cabeçalho de pedido direto aos itens multiplica as métricas do cabeçalho.',
        codeLines: [
          '-- Drill-Across seguro: pré-agregue cada fato em dim_date',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            'Um pedido com $20 de frete tem 5 itens. O que acontece ao fazer JOIN direto cabeçalho ↔ itens e executar SUM(shipping_usd)?',
          choices: {
            fanout: 'O frete é somado 5× ($100 em vez de $20) devido a uma armadilha fan-out 1:N',
            dedup: 'O SQL deduplica automaticamente métricas de cabeçalho pela chave primária',
            null: 'SUM(shipping_usd) retorna NULL entre grãos diferentes',
          },
          successFeedback: 'Acertou! Pré-agregue cada fato separadamente sobre Dimensões Conformadas.',
          hintFeedback: 'Ative Join direto (Fan-Out!) com 5 itens e veja Rev Error.',
        },
      },
      intermediate: {
        summary:
          'Dimensões Conformadas formam a matriz bus corporativa: chaves idênticas entre Vendas, Estoque e Faturamento permitem Drill-Across seguro.',
        codeLines: [
          '-- Snapshot acumulativo mede marcos do ciclo do pedido',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            'Corrija o Chasm Trap: join direto inflou receita em +400% (5× Fan-Out)! Restaure Drill-Across = SAFE e 0% Rev Error com >= 5 itens.',
          successFeedback: 'Fan-out eliminado! Pré-agregar em Dimensões Conformadas zera o erro de receita.',
          hintFeedback: 'Mude para Drill-Across conformado mantendo Itens >= 5.',
        },
      },
      advanced: {
        summary:
          'Snapshots Periódicos (saldos, estoques) são semi-aditivos: podem ser somados entre contas no mesmo dia, mas nunca ao longo de vários dias.',
        codeLines: [
          '-- Snapshot semi-aditivo: soma entre contas, LAST no tempo',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            'Desafio Semântico Staff: No Snapshot periódico >= 7 dias, zere fan-out E inflação de saldo (Rev +0%, Bal +0%, SAFE).',
          successFeedback: 'Camada semântica certificada! Fan-out e agregação semi-aditiva protegidos.',
          hintFeedback: 'Mantenha Snapshot periódico e Dias >= 7; habilite Drill-Across conformado e Fechamento / AVG seguro.',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: 'Arquitetura Lakehouse Medallion',
    summary:
      'Acompanhe dados nas camadas 3D Bronze, Silver e Gold, desvie registros inválidos para Quarentena e compacte arquivos pequenos.',
    params: {
      incrementalMode: {
        label: 'Modo de carga',
        options: { 0: 'Reprocessamento total', 1: 'MERGE incremental' },
      },
      quarantineGate: {
        label: 'Portão de qualidade',
        options: { 0: 'Passar ruins (Arriscado)', 1: 'Quarentena Dead-Letter' },
      },
      compactionOn: {
        label: 'Compactação',
        options: { 0: 'Arquivos pequenos soltos', 1: 'OPTIMIZE Bin-Pack' },
      },
      badRecordPct: { label: '% Entrada corrompida' },
      numSources: { label: 'Fontes upstream' },
    },
    architecture: {
      title: 'Pipeline Lakehouse Bronze → Silver → Gold',
      nodes: {
        bronze: { label: 'Zona Bronze Bruta', role: 'Log imutável append-only para replay' },
        quarantine: { label: 'Cofre Dead-Letter', role: 'Isola payloads fora do contrato' },
        silver: { label: 'Silver Conformado', role: 'Parquet deduplicado, tipado e compactado' },
        gold: { label: 'Marts Gold', role: 'Marts estrela e tabelas de features ML' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A arquitetura Medallion divide o object storage em três camadas de confiança: Bronze bruto imutável, Silver limpo/deduplicado e Gold para BI/IA.',
        codeLines: [
          '-- Camada Silver: deduplicar e validar chaves não nulas do Bronze',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            'Por que a camada Bronze deve ser imutável e append-only em vez de descartar linhas ruins já na ingestão?',
          choices: {
            replay: 'Manter payloads brutos permite corrigir bugs de parser e reprocessar Silver/Gold de forma determinística sem perder dados',
            faster: 'Object storage não consegue deletar arquivos na Silver',
            bi: 'Dashboards de BI devem consultar diretamente o JSON bruto da Bronze',
          },
          successFeedback: 'Exato! Bronze imutável é sua rede de segurança para reprocessamentos sem perda.',
          hintFeedback: 'Pense no que ocorre se um bug na Silver descartar registros válidos por dois dias.',
        },
      },
      intermediate: {
        summary:
          'Em vez de quebrar o job por um evento inválido, a Silver redireciona linhas ruins à Quarentena enquanto MERGE incremental mantém custo e SLA.',
        codeLines: [
          '-- MERGE incremental na Silver desviando linhas inválidas',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            'Conserte o pipeline: 12% de dados ruins contaminam Gold (88%) e o full recompute violou 60s. Restaure 100% Pureza e Freshness <= 60s.',
          successFeedback: 'Lakehouse saudável! Quarentena garante 100% pureza e MERGE cumpre o SLA.',
          hintFeedback: 'Habilite Quarentena Dead-Letter e MERGE incremental.',
        },
      },
      advanced: {
        summary:
          'Ingestão streaming cria milhares de arquivos Parquet minúsculos. OPTIMIZE bin-packing + Z-Order restaura velocidade de leitura e corta custos.',
        codeLines: [
          '-- Compactar pequenos arquivos Parquet e limpar snapshots antigos',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            'Ops Lakehouse Staff: Com >= 5 fontes e >= 14% ruins, atinja SLA = MET (100% Pureza, Silver Files <= 12, Freshness <= 55s, Custo <= $25).',
          successFeedback: 'Lakehouse de produção! MERGE + Quarentena + OPTIMIZE batem todas as metas.',
          hintFeedback: 'Habilite MERGE incremental, Quarentena Dead-Letter e OPTIMIZE Bin-Pack.',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Snapshots de Tabelas Iceberg & Delta',
    summary:
      'Explore árvores imutáveis de snapshots Iceberg/Delta em 3D, compare Copy-on-Write vs Merge-on-Read, conflitos OCC e Time Travel.',
    params: {
      writeMode: {
        label: 'Estratégia por linha',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: '% Linhas atualizadas' },
      concurrentWriters: { label: 'Escritores concorrentes' },
      compactionLag: { label: 'Deltas sem compactar' },
      timeTravelSnap: { label: 'Snap Time-Travel' },
    },
    architecture: {
      title: 'Árvore Imutável de Snapshots & Commits ACID',
      nodes: {
        catalog: { label: 'Ponteiro do Catálogo', role: 'CAS atômico para último metadata.json' },
        manifests: { label: 'Árvore de Manifestos', role: 'Limites de partição e estatísticas' },
        storage: { label: 'Parquet + Delete Vecs', role: 'Blocos imutáveis & deletes MoR' },
        occ: { label: 'Validador OCC', role: 'Checa sobreposição de commits' },
        reader: { label: 'Leitor Time-Travel', role: 'Snapshot Isolation sem travas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Iceberg e Delta trazem ACID e time travel ao object storage gravando novos Parquet e trocando atomicamente o ponteiro do catálogo.',
        codeLines: [
          '-- Consultar snapshot histórico imutável no Iceberg',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- Leitores veem S2 consistente enquanto S4 comita ao vivo',
        ],
        challenge: {
          prompt:
            'Como Iceberg e Delta permitem ler Snapshot S2 sem bloqueio enquanto escritores concorrentes gravam S4 no S3/GCS?',
          choices: {
            immutable: 'Arquivos Parquet e manifestos são imutáveis; cada snapshot aponta para seu conjunto exato até expire_snapshots()',
            lock: 'Object storage pausa escritores com bloqueios POSIX por linha',
            copy: 'A tabela duplica 100% dos arquivos em outro bucket a cada commit',
          },
          successFeedback: 'Exato! Compartilhamento estrutural de arquivos Parquet imutáveis dá Snapshot Isolation sem travas.',
          hintFeedback: 'Mova Snap Time-Travel de S4 para S2 e observe os blocos Parquet compartilhados.',
        },
      },
      intermediate: {
        summary:
          'Copy-on-Write evita custo de leitura mas amplifica escritas em CDC; Merge-on-Read grava vetores de exclusão compactos para upserts rápidos.',
        codeLines: [
          '-- Ativar Merge-on-Read para tabelas CDC de alta frequência',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            'Corrija a amplificação de escrita: 4% CDC com 4 escritores geram 10.5x Write Amp e 5+ OCC Retries. Reduza Write Amp < 2.0x e OCC <= 2.',
          successFeedback: 'CDC sob controle! Merge-on-Read elimina reescritas completas e reduz conflitos OCC.',
          hintFeedback: 'Troque para Merge-on-Read (MoR) com <= 6% Updates e >= 4 escritores.',
        },
      },
      advanced: {
        summary:
          'Merge-on-Read transfere trabalho para a leitura; sem compactação contínua, vetores de delete acumulam e travam BI. Agende rewrite_data_files().',
        codeLines: [
          '-- Compactar vetores de delete MoR de volta em Parquet limpo',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- Mantém escritas rápidas MoR com penalidade de leitura < 10%',
        ],
        challenge: {
          prompt:
            'Manutenção Staff: Mantenha MoR, >= 4 escritores e Time-Travel = S2, compactando deltas para Read Merge <= +8% e Write Amp <= 1.5x.',
          successFeedback: 'Manutenção equilibrada! 0 delta pendente mantém MoR rápido na escrita e +7% na leitura.',
          hintFeedback: 'Zere Deltas sem compactar mantendo MoR, >= 4 escritores e Snap = 2.',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault & Tradeoffs de Normalização',
    summary:
      'Explore uma constelação 3D Hub–Link–Satellite, veja por que consultar Raw Vault explode joins de BI e adicione Marts PIT/Bridge.',
    params: {
      vaultPattern: {
        label: 'Padrão arquitetural',
        options: { 0: 'Só Raw Vault (BI direto)', 1: 'Vault + Marts PIT/Bridge', 2: 'Mart Estrela direto' },
      },
      sourceSystems: { label: 'Sistemas fonte' },
      schemaDriftFreq: { label: 'Taxa de drift' },
      auditRequired: {
        label: 'Auditoria regulatória',
        options: { 0: 'Opcional', 1: 'Auditoria imutável estrita' },
      },
    },
    architecture: {
      title: 'Pipeline Data Vault 2.0 & Information Marts PIT',
      nodes: {
        hubs: { label: 'Hubs (Chaves negócio)', role: 'Entidades imutáveis com hash key' },
        links: { label: 'Links (Relações M:N)', role: 'Associações independentes de grão' },
        satellites: { label: 'Satellites (Contexto)', role: 'Histórico insert-only por fonte' },
        'pit-bridge': { label: 'Tabelas PIT & Bridge', role: 'Pré-alinham datas dos Satellites' },
        'info-mart': { label: 'Information Mart Star', role: 'Camada BI rápida de 4 joins' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0 separa entidades em três blocos insert-only: Hubs (chaves de negócio), Links (relações M:N) e Satellites (atributos temporais por fonte).',
        codeLines: [
          '-- Tabelas núcleo Data Vault 2.0: Hub + Satellite (insert-only)',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            'Por que expor um Raw Data Vault diretamente para ferramentas de BI self-service é um antipadrão?',
          choices: {
            joins: 'Reconstruir uma entidade a partir de Hubs, Links e Satellites por fonte exige dezenas de joins temporais sem Marts PIT/Bridge',
            nomath: 'Tabelas Data Vault não podem armazenar colunas numéricas',
            nosql: 'Motores SQL não conseguem unir Hubs e Satellites por hash key',
          },
          successFeedback: 'Certo! Data Vault otimiza agilidade de ingestão e auditoria; Marts PIT/Bridge otimizam leitura analítica.',
          hintFeedback: 'Compare BI Joins e BI Latency entre Só Raw Vault e Vault + Marts PIT/Bridge.',
        },
      },
      intermediate: {
        summary:
          'Tabelas Point-in-Time (PIT) pré-alinham o load_ts ativo de vários Satellites por data, transformando range joins caros em equi-joins simples.',
        codeLines: [
          '-- Tabela PIT alinha múltiplos Satellites numa dimensão Estrela',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            'Corrija o gargalo de BI: Raw Vault direto em 5 fontes gera 15 joins (~485 ms). Mantenha 100% Auditoria com <= 4 BI Joins e < 80 ms.',
          successFeedback: 'O melhor dos dois mundos! PIT & Bridge preservam 100% auditoria com 4 joins rápidos de BI.',
          hintFeedback: 'Escolha Vault + Marts PIT/Bridge mantendo >= 5 sistemas fonte.',
        },
      },
      advanced: {
        summary:
          'Estrela direto vs Data Vault + PIT é um tradeoff explícito: 1–2 fontes estáveis rendem mais em Estrela; ambientes regulados com 6+ fontes amortizam Vault.',
        codeLines: [
          '-- 6ª fonte mutável no Data Vault = 1 Satellite isolado (sem quebrar Hubs)',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- Satellites existentes e views PIT continuam intactos',
        ],
        challenge: {
          prompt:
            'Tradeoff Staff: Com >= 6 fontes, Drift = 5 e Auditoria estrita, reduza Drift Cost < 12h com 100% Auditoria e BI Latency <= 75 ms.',
          successFeedback: 'Julgamento Staff! Vault + PIT/Bridge reduz refatoração de 96h para 8h com auditoria total.',
          hintFeedback: 'Selecione Vault + Marts PIT/Bridge com >= 6 fontes, Drift = 5 e Auditoria estrita.',
        },
      },
    },
  },
};
