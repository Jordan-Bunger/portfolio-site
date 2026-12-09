export default {
  'joins-execution-plans': {
    title: 'Joins e Planos de Execução',
    summary:
      'Acompanhe operadores Nested-Loop, Hash e Sort-Merge em 3D, observe spills em disco com work_mem baixo e inspecione o plano físico.',
    params: {
      joinAlgo: {
        label: 'Operador de Join',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: 'Linhas Esq. (orders)' },
      rightRows: { label: 'Linhas Dir. (customers)' },
      selectivity: { label: 'Seletividade da Chave' },
      workMemMb: { label: 'work_mem (MB)' },
    },
    architecture: {
      title: 'Pipeline Físico de Execução de Consultas',
      nodes: {
        parser: { label: 'Parser SQL e Binder', role: 'AST e resolução de esquema' },
        planner: { label: 'Otimizador de Custos', role: 'Histogramas + ordem de joins DP' },
        operator: { label: 'Operador Join Físico', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: 'Predicado e Projeção', role: 'Filtro residual + poda de colunas' },
        output: { label: 'Materializador de Tuplas', role: 'Fluxo vetorizado de resultados' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um join relacional combina linhas por chave comum. Nested-Loop compara cada par em O(N·M), enquanto Hash Join indexa a tabela menor em buckets para O(N+M).',
        codeLines: [
          '-- INNER JOIN básico entre orders e customers',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Lado Build (tabela menor)',
          'INNER JOIN customers AS c     -- Lado Probe',
          '  ON o.customer_id = c.id     -- Chave de equi-join',
          'WHERE o.status = \'settled\';   -- Emitir tuplas combinadas',
        ],
        challenge: {
          prompt:
            'Ao unir 20×20 linhas por igualdade sem índice com RAM suficiente, qual operador realiza menos comparações?',
          choices: {
            nested: 'Nested Loop — varredura quadrática O(N·M)',
            hash: 'Hash Join — build e probe em O(N+M)',
            cross: 'Cross Join cartesiano + filtro posterior',
          },
          successFeedback:
            'Correto! Hash Join evita comparações quadráticas usando buckets O(1) no lado Build.',
          hintFeedback:
            'Compare a métrica Comparisons alternando Nested Loop e Hash Join nos controles.',
        },
      },
      intermediate: {
        summary:
          'Otimizadores escolhem entre Hash Join (rápido em RAM), Sort-Merge Join (fluxos ordenados) e Nested Loop (tabela externa pequena + índice).',
        codeLines: [
          '-- Inspecionar operador físico e contagens reais',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Corrija o Pipeline: work_mem = 12 MB em 20 linhas à esquerda causa DISK SPILL. Elimine o spill mantendo Est. Cost < 32!',
          successFeedback:
            'Pipeline corrigido! Ajustar work_mem eliminou o spill em disco mantendo o plano eficiente.',
          hintFeedback:
            'Aumente work_mem acima do tamanho da tabela hash (~1,15 MB × linhas esq.) com Est. Cost < 32.',
        },
      },
      advanced: {
        summary:
          'Quando a tabela hash excede work_mem, PostgreSQL/Spark/BigQuery executam Grace Hash Join gravando partições temporárias em disco e multiplicando o I/O.',
        codeLines: [
          '-- Ajustar work_mem para evitar spills de Grace Hash Join',
          'SET LOCAL work_mem = \'32MB\';',
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
          'WITH filtered_orders AS MATERIALIZED (',
          '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
          ') SELECT f.customer_id, c.segment, f.amount',
          'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
        ],
        challenge: {
          prompt:
            'Desafio Sênior: Com Left Rows >= 20 e Right Rows >= 20, configure operador e work_mem para ZERO spill em disco e menos de 80 comparações.',
          successFeedback:
            'Plano físico ótimo! Hash Join com work_mem adequado mantém 20×20 em RAM abaixo de 80 ops.',
          hintFeedback:
            'Defina Left Rows >= 20, Right Rows >= 20, escolha Hash Join e eleve work_mem >= 24 MB.',
        },
      },
    },
  },
  'window-functions-frames': {
    title: 'Funções de Janela e Quadros',
    summary: 'Veja faixas 3D particionadas com quadros ROWS vs RANGE, expansão por empates de pares e somas acumuladas sem colapsar linhas.',
    params: {
      frameMode: { label: 'Unidade do Quadro', options: { 0: 'ROWS (Deslocamento Físico)', 1: 'RANGE (Pares Lógicos)' } },
      aggFn: { label: 'Função de Janela', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'Limite PRECEDING' },
      following: { label: 'Limite FOLLOWING' },
      numPartitions: { label: 'Partições' },
    },
    architecture: {
      title: 'Pipeline do Operador de Janela',
      nodes: {
        scan: { label: 'Varredura da Tabela', role: 'Envia linhas sem colapso GROUP BY' },
        partition: { label: 'Particionador Hash', role: 'Isola faixas PARTITION BY' },
        sort: { label: 'Buffer de Ordenação', role: 'Ordena e detecta empates de pares' },
        frame: { label: 'Motor de Quadro Deslizante', role: 'Limites ROWS / RANGE incrementais' },
        output: { label: 'Fluxo Enriquecido', role: 'Cardinalidade 1:1 + colunas janela' },
      },
    },
    tiers: {
      basic: {
        summary: 'Funções de janela calculam agregações em linhas relacionadas preservando cada linha individual de entrada.',
        codeLines: [
          '-- Total móvel por região sem colapsar linhas',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: 'Como RANGE se comporta em relação a ROWS quando duas linhas compartilham o mesmo timestamp ORDER BY (ts = 2)?',
          choices: {
            peers: 'RANGE inclui todos os pares empatados em ts = 2 juntos; ROWS para exatamente na linha física atual',
            drops: 'RANGE descarta timestamps duplicados',
            identical: 'ROWS e RANGE produzem sempre somas iguais',
          },
          successFeedback: 'Correto! Use ROWS explicitamente quando precisar de contagens físicas determinísticas.',
          hintFeedback: 'Alterne ROWS e RANGE com PRECEDING=0 e observe Peer Ties e E3 SUM.',
        },
      },
      intermediate: {
        summary: 'PARTITION BY, ORDER BY e cláusulas de quadro calculam métricas móveis e Top-N em uma única ordenação.',
        codeLines: [
          '-- Comparar expansão lógica RANGE versus ROWS físico',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: 'Corrija o Pipeline: RANGE causa expansão de empates! Troque para ROWS com Max Frame = 2 e 0 Peer Ties.',
          successFeedback: 'Janela determinística! ROWS com 1 PRECEDING e 0 FOLLOWING mantém o quadro em 2 linhas.',
          hintFeedback: 'Escolha ROWS, PRECEDING = 1 e FOLLOWING = 0.',
        },
      },
      advanced: {
        summary: 'Motores SQL compartilham buffers de ordenação para prefixos compatíveis e mantêm somas em O(1).',
        codeLines: [
          '-- Média móvel centralizada de 3 linhas nas 3 partições',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: 'Desafio Sênior: Configure um AVG() centralizado em ROWS nas 3 partições (Out Rows = 12), Max Frame = 3 e 0 Peer Ties.',
          successFeedback: 'Média móvel centralizada exata nas 3 partições sem distorção de empates!',
          hintFeedback: 'Defina ROWS, AVG(), PRECEDING = 1, FOLLOWING = 1 e Partições = 3.',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: 'CTEs Recursivas e Desaninhamento',
    summary: 'Acompanhe a expansão BFS em 3D a partir da âncora, evite loops infinitos com UNION ALL e compare subqueries correlacionadas vs semi-joins.',
    params: {
      maxDepth: { label: 'Profundidade Máx.' },
      unionMode: { label: 'Operador de Conjunto', options: { 0: 'UNION ALL (Duplicatas)', 1: 'UNION (Deduplicar)' } },
      hasCycle: { label: 'Injetar Ciclo (N6→N1)', options: { 0: 'DAG Acíclico', 1: 'Grafo Cíclico' } },
      unnestSubquery: { label: 'Desaninhamento', options: { 0: 'Correlacionada O(N·M)', 1: 'Semi-Join Decorrelacionado' } },
    },
    architecture: {
      title: 'Motor de Ponto Fixo Recursivo e Desaninhamento',
      nodes: {
        anchor: { label: 'Semente Âncora', role: 'Avalia a relação base W₀' },
        working: { label: 'Loop Tabela de Trabalho', role: 'Une W_k com arestas → W_{k+1}' },
        dedup: { label: 'UNION / Guarda Ciclo', role: 'Conjunto visitado e limite' },
        unnest: { label: 'Desaninhador Subquery', role: 'Reescreve EXISTS → Hash Semi-Join' },
        output: { label: 'Saída Ponto Fixo', role: 'Emite fechamento de linhagem' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE inicia uma tabela de trabalho na âncora e a une repetidamente até não surgir nenhuma nova linha.',
        codeLines: [
          '-- Percorrer grafo de dependências a partir de N0',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- Membro âncora',
          '  UNION                              -- Deduplicar caminhos diamante',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: 'Por que um DAG diamante ou ciclo faz a contagem de linhas explodir sob UNION ALL?',
          choices: {
            revisit: 'UNION ALL nunca deduplica nós visitados, reemitindo a mesma subárvore por cada caminho ou ciclo',
            sort: 'UNION ALL ordena a tabela toda em cada salto',
            null: 'UNION ALL descarta a âncora após profundidade 1',
          },
          successFeedback: 'Exato! UNION ou verificações de ciclo evitam explosões de caminhos e loops infinitos.',
          hintFeedback: 'Alterne UNION vs UNION ALL com Grafo Cíclico ativo e observe Total Rows.',
        },
      },
      intermediate: {
        summary: 'Consultas de grafos em produção protegem contra ciclos com UNION ou vetores de caminho e teto de profundidade.',
        codeLines: [
          '-- Travessia segura contra ciclos por deduplicação',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: 'Corrija o Pipeline: O ciclo N6→N1 sob UNION ALL disparou LOOP RISK! Mantenha Ciclo ON e Profundidade >= 5, elimine LOOP RISK e alcance 8 nós.',
          successFeedback: 'Ciclo neutralizado! UNION garante término alcançando todos os 8 nós únicos.',
          hintFeedback: 'Mantenha Grafo Cíclico ON e Profundidade >= 5, então escolha UNION (Deduplicar).',
        },
      },
      advanced: {
        summary: 'Otimizadores modernos decorrelacionam subqueries EXISTS em Hash Semi-Joins, caindo de O(N·M) para O(N+M).',
        codeLines: [
          '-- Decorrelacionar EXISTS em Hash Semi-Join O(N+M)',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- Desaninhado!',
        ],
        challenge: {
          prompt: 'Desafio Sênior: Com Ciclo ON e Profundidade = 6, elimine LOOP RISK E reduza Subquery Ops para <= 35!',
          successFeedback: 'Ambos os riscos resolvidos! UNION conteve o ciclo e o Semi-Join reduziu 216 ops para 30.',
          hintFeedback: 'Escolha UNION e Semi-Join Decorrelacionado.',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'Índices B-Tree, LSM e Colunares',
    summary: 'Alterne o layout 3D entre pirâmide B+Tree, cascata LSM com filtros Bloom e faixas Parquet para medir amplificação de leitura/escrita.',
    params: {
      engineType: { label: 'Motor de Armazenamento', options: { 0: 'B+Tree (OLTP Linha)', 1: 'LSM-Tree (RocksDB)', 2: 'Colunar (Parquet)' } },
      workload: { label: 'Padrão de Carga', options: { 0: 'Busca Pontual', 1: 'Escrita Intensa', 2: 'Varredura Analítica' } },
      colsProjected: { label: 'Colunas Projetadas (de 16)' },
      bloomEnabled: { label: 'Filtros Bloom LSM', options: { 1: 'Ativados', 0: 'Desativados' } },
    },
    architecture: {
      title: 'Motor de Armazenamento e Caminho de Acesso',
      nodes: {
        router: { label: 'Planejador de Acesso', role: 'Escolhe seek pontual ou scan colunar' },
        index: { label: 'B+Tree / Bloom / Footer', role: 'Lookup O(log N) ou mapa de colunas' },
        storage: { label: 'Páginas / SST / Row-Group', role: 'Blocos físicos e compactação' },
        decode: { label: 'Decodificador Tupla/RLE', role: 'Poda de colunas e desempacotamento' },
        output: { label: 'Buffer de Execução', role: 'Entrega linhas ou vetores' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Tree domina buscas pontuais, LSM-Tree escritas sequenciais e Parquet varreduras analíticas largas.',
        codeLines: [
          '-- Comparar busca OLTP vs projeção OLAP larga',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- vs Varredura analítica projetando 2 de 16 colunas:',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- Colunar ignora 14 colunas + comprime ~3,5x!',
        ],
        challenge: {
          prompt: 'Por que Parquet/BigQuery vence de longe um B+Tree por linhas em `SELECT region, SUM(revenue)` com 16 colunas?',
          choices: {
            prune: 'O formato colunar lê e descomprime apenas as 2 colunas usadas em vez de todas as 16 por linha',
            memory: 'Tabelas colunares nunca gravam em disco',
            hash: 'B+Trees não suportam números',
          },
          successFeedback: 'Correto! Poda de colunas + compressão RLE/dicionário corta o I/O em 10–30×.',
          hintFeedback: 'Escolha Varredura Analítica e compare MB Scanned entre B+Tree e Colunar.',
        },
      },
      intermediate: {
        summary: 'LSM-Tree entrega alta taxa de escrita via MemTable + SSTables e usa filtros Bloom para pular SSTables ausentes.',
        codeLines: [
          '-- Busca pontual LSM em MemTable + L0/L1/L2 SSTables',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% falsos positivos',
          'GET key = "user:9821";              -- Checar MemTable primeiro',
          '-- Filtros Bloom descartam SSTables sem a chave',
          '-- Compactação em segundo plano limita Read Amplification',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: 'Corrija o Pipeline: LSM-Tree em Busca Pontual está em 14,8 ms sem filtros Bloom! Reduza p95 Lat para < 4 ms.',
          successFeedback: 'Latência caiu de 14,8 ms para 3,2 ms com filtros Bloom!',
          hintFeedback: 'Mantenha LSM-Tree + Busca Pontual e ative Filtros Bloom LSM.',
        },
      },
      advanced: {
        summary: 'Combine o motor de armazenamento ao padrão de acesso: SELECT * destrói a poda de colunas.',
        codeLines: [
          '-- Varredura analítica em tabela fato de 16 colunas (480 MB)',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- Meta: <= 20 MB lidos e p95 <= 25 ms',
          '-- Antipadrão: SELECT * anula a poda de colunas!',
        ],
        challenge: {
          prompt: 'Desafio Warehouse: Em Varredura Analítica, ajuste Motor e Colunas (<= 2) para MB Scanned <= 20 MB E p95 Lat <= 25 ms!',
          successFeedback: 'Scan lakehouse ótimo! Colunar + <= 2 colunas reduziram 480 MB para <= 16,8 MB.',
          hintFeedback: 'Escolha Colunar (Parquet) e projete 1–2 colunas.',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: 'Particionamento, Clustering e Pushdown',
    summary: 'Veja 24 micropartições 3D podadas pelo catálogo e Zone Maps Min/Max, comparando Sem Ordem, Linear e Z-Order.',
    params: {
      partitionPrune: { label: 'Poda de Partições', options: { 1: 'Ativa (Sargable)', 0: 'Desativada (Col envolvida)' } },
      clusterMode: { label: 'Layout Clustering', options: { 0: 'Sem Ordem', 1: 'Linear', 2: 'Z-Order (Multi-Dim)' } },
      predicatePushdown: { label: 'Pushdown Zone-Map', options: { 1: 'Ativado', 0: 'Desativado' } },
      rangeDays: { label: 'Intervalo (Dias)' },
    },
    architecture: {
      title: 'Pipeline de Poda por Partição e Zone-Map',
      nodes: {
        predicates: { label: 'Extrator Sargable', role: 'Empurra WHERE aos metadados' },
        catalog: { label: 'Catálogo de Partições', role: 'Descarta datas fora do intervalo' },
        zonemap: { label: 'Filtro Min/Max Zone-Map', role: 'Pula blocos disjuntos' },
        storage: { label: 'Leitor Object Storage', role: 'Lê apenas Parquets sobreviventes' },
        output: { label: 'Lote Filtrado', role: 'Analítica sub-segundo econômica' },
      },
    },
    tiers: {
      basic: {
        summary: 'Particionamento divide em fatias grossas (data) e clustering ordena blocos para Zone Maps Min/Max precisos.',
        codeLines: [
          '-- DDL BigQuery / Iceberg particionada + clusterizada',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- Poda grossa por data',
          'CLUSTER BY tenant_id, scene_name;      -- Zone Maps Min/Max estreitos',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: 'Por que `WHERE DATE_TRUNC(\'day\', event_date) = ...` costuma disparar um caro full table scan?',
          choices: {
            sargable: 'Aplicar função na coluna particionada torna o predicado não-sargable, desativando a poda de metadados',
            syntax: 'SQL proíbe funções dentro de WHERE',
            cache: 'Funções apenas desabilitam cache',
          },
          successFeedback: 'Correto! Mantenha a coluna particionada livre de funções para preservar a poda.',
          hintFeedback: 'Alterne Poda de Partições e compare GB Scanned.',
        },
      },
      intermediate: {
        summary: 'Zone Maps Min/Max só podam bem quando os dados estão fisicamente clusterizados nas colunas filtradas.',
        codeLines: [
          '-- Comparar Sem Ordem vs Linear vs Z-Order',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- Poda 3/4 partições',
          '  AND tenant_id = 42 AND region = \'US\' -- Pushdown Zone-Map',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: 'Corrija o Pipeline: Lendo todos os 24 blocos (60 GB)! Atingir Pruned % >= 85% (<= 3 blocos) em consulta de 1 dia.',
          successFeedback: 'Economia de 88–92% de I/O com poda de partições + clustering!',
          hintFeedback: 'Ative Poda de Partições, Pushdown Zone-Map e Clustering Linear ou Z-Order com 1 dia.',
        },
      },
      advanced: {
        summary: 'Em filtros multidimensionais, curvas Z-Order / Hilbert preservam localidade simultânea em múltiplas colunas.',
        codeLines: [
          '-- Clustering Z-Order multidimensional sob limite de GB',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- Meta: <= 4 blocos (10 GB) em 2 dias!',
        ],
        challenge: {
          prompt: 'Desafio Petabyte: Em consulta de 2 dias, alcance Pruned % >= 80% E GB Scanned <= 10.0 GB!',
          successFeedback: 'Layout Z-Order ótimo! 83% dos blocos podados em 2 dias.',
          hintFeedback: 'Mantenha 2 dias, ative Poda + Pushdown e escolha Z-Order (Multi-Dim).',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: 'Modelos de Custo e Cardinalidade',
    summary: 'Inspecione histogramas 3D, sketches HyperLogLog e árvores DP de ordem de join para evitar regressões por Q-Error.',
    params: {
      statsFresh: { label: 'Estatísticas Catálogo', options: { 1: 'Atualizadas (ANALYZE)', 0: 'Obsoletas' } },
      correlatedCols: { label: 'Predicados Correlacionados', options: { 0: 'Independentes', 1: 'Correlacionados (city+state)' } },
      extStats: { label: 'Stats Multicoluna', options: { 0: 'Desativadas', 1: 'Ativadas (MCV)' } },
      numTables: { label: 'Tabelas no Join DP' },
    },
    architecture: {
      title: 'Otimizador Baseado em Custos (CBO) e Join DP',
      nodes: {
        stats: { label: 'Histogramas e HLL', role: 'Faixas + HyperLogLog NDV' },
        estimator: { label: 'Estimador Cardinalidade', role: 'Seletividade + MCV' },
        dp: { label: 'Busca Join-Order DP', role: 'Explora árvores O(n·2^n)' },
        selector: { label: 'Comparador de Custo', role: 'Pontua CPU, I/O e memória' },
        output: { label: 'Plano Físico Compilado', role: 'Executa DAG ótimo' },
      },
    },
    tiers: {
      basic: {
        summary: 'O CBO estima linhas via histogramas e HyperLogLog para escolher o plano físico de menor custo.',
        codeLines: [
          '-- Atualizar histogramas e contagens HyperLogLog',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- Comparar Linhas Estimadas vs Reais (Q-Error)',
        ],
        challenge: {
          prompt: 'Por que subestimar severamente a cardinalidade (400 estimadas vs 12.000 reais) é um bug tão perigoso?',
          choices: {
            nl: 'Induz o otimizador a escolher Nested-Loop ou pouca RAM, gerando saltos drásticos de latência',
            wrong: 'Faz o SQL retornar linhas erradas',
            syntax: 'Impede o parser de compilar a consulta',
          },
          successFeedback: 'Exato! Uma subestimativa de 20× transforma um Hash Join de 50 ms em Nested Loop de 1,5 s.',
          hintFeedback: 'Selecione Estatísticas Obsoletas e observe NL TRAP.',
        },
      },
      intermediate: {
        summary: 'Após cargas em lote, estatísticas obsoletas elevam o Q-Error. ANALYZE restaura a precisão imediatamente.',
        codeLines: [
          '-- Diagnosticar regressão por estatísticas obsoletas',
          'ANALYZE VERBOSE customers; -- Reconstruir histogramas e HLL',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error cai de 28.6x -> 1.05x!',
        ],
        challenge: {
          prompt: 'Corrija o Pipeline: Estatísticas obsoletas geraram Q-Error 28,6× e NL TRAP! Traga Q-Error < 1,2× e Actual ms < 70 ms.',
          successFeedback: 'Regressão eliminada! Estatísticas atualizadas devolveram o plano ao Hash Join.',
          hintFeedback: 'Mude Estatísticas Catálogo para Atualizadas (ANALYZE).',
        },
      },
      advanced: {
        summary: 'Mesmo com estatísticas atuais, colunas correlacionadas (`city` + `state`) exigem Estatísticas Estendidas Multicoluna.',
        codeLines: [
          '-- Corrigir armadilha de independência com Stats Estendidas',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17.6x -> 1.08x!',
        ],
        challenge: {
          prompt: 'Desafio CBO Sênior: Mantenha Correlacionados ON e Tabelas >= 5, eliminando NL TRAP com Q-Error <= 1,2× e Actual ms <= 75 ms!',
          successFeedback: 'Correção de mestre! Estatísticas MCV multicoluna curaram o erro de independência.',
          hintFeedback: 'Ative Stats Multicoluna (MCV) com estatísticas atualizadas e >= 5 tabelas.',
        },
      },
    },
  },
};
