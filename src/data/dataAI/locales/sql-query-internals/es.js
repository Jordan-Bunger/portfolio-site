export default {
  'joins-execution-plans': {
    title: 'Joins y Planes de Ejecución',
    summary:
      'Recorre operadores Nested-Loop, Hash y Sort-Merge en 3D, observa spills a disco bajo work_mem reducido e inspecciona el plan físico.',
    params: {
      joinAlgo: {
        label: 'Operador Join',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: 'Filas Izq. (orders)' },
      rightRows: { label: 'Filas Der. (customers)' },
      selectivity: { label: 'Selectividad de Clave' },
      workMemMb: { label: 'work_mem (MB)' },
    },
    architecture: {
      title: 'Pipeline Físico de Ejecución de Consultas',
      nodes: {
        parser: { label: 'Parser SQL y Binder', role: 'AST y resolución de esquema' },
        planner: { label: 'Optimizador de Costos', role: 'Histogramas + orden de joins DP' },
        operator: { label: 'Operador Join Físico', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: 'Predicado y Proyección', role: 'Filtro residual + poda de columnas' },
        output: { label: 'Materializador de Tuplas', role: 'Flujo vectorizado de resultados' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un join relacional empareja filas por clave compartida. Nested-Loop revisa cada par en O(N·M), mientras Hash Join construye buckets para sondeos O(N+M).',
        codeLines: [
          '-- INNER JOIN básico entre orders y customers',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Lado Build (tabla menor)',
          'INNER JOIN customers AS c     -- Lado Probe',
          '  ON o.customer_id = c.id     -- Clave de equi-join',
          'WHERE o.status = \'settled\';   -- Emitir tuplas coincidentes',
        ],
        challenge: {
          prompt:
            'Al unir 20×20 filas por una clave de igualdad sin índice con suficiente RAM, ¿qué operador ejecuta menos comparaciones?',
          choices: {
            nested: 'Nested Loop — escaneo cuadrático O(N·M)',
            hash: 'Hash Join — construcción y sondeo O(N+M)',
            cross: 'Cross Join cartesiano + filtro posterior',
          },
          successFeedback:
            '¡Correcto! Hash Join evita comparaciones cuadráticas usando buckets O(1) en el lado Build.',
          hintFeedback:
            'Compara la métrica Comparisons al alternar Nested Loop frente a Hash Join en los controles.',
        },
      },
      intermediate: {
        summary:
          'Los optimizadores eligen entre Hash Join (veloz en RAM), Sort-Merge Join (ideal en flujos ordenados) y Nested Loop (tabla externa pequeña + índice).',
        codeLines: [
          '-- Inspeccionar operador físico y conteos reales',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Repara el Pipeline: work_mem = 12 MB con 20 filas izquierdas dispara un DISK SPILL en Hash Join. Elimina el spill manteniendo Est. Cost < 32.',
          successFeedback:
            '¡Pipeline reparado! Aumentar work_mem eliminó el derrame a disco y mantuvo el costo bajo.',
          hintFeedback:
            'Sube work_mem por encima del tamaño de la tabla hash (~1.15 MB × filas izq.) manteniendo Est. Cost < 32.',
        },
      },
      advanced: {
        summary:
          'Cuando la tabla hash supera work_mem, PostgreSQL/Spark/BigQuery ejecutan un Grace Hash Join que particiona ambos lados a disco temporal, multiplicando el I/O.',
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
            'Reto Senior: Con Left Rows >= 20 y Right Rows >= 20, configura operador y work_mem para CERO spill a disco y menos de 80 comparaciones.',
          successFeedback:
            '¡Plan físico óptimo! Hash Join con suficiente work_mem mantiene 20×20 en RAM por debajo de 80 ops.',
          hintFeedback:
            'Ajusta Left Rows >= 20, Right Rows >= 20, elige Hash Join y sube work_mem >= 24 MB.',
        },
      },
    },
  },
  'window-functions-frames': {
    title: 'Funciones de Ventana y Marcos',
    summary: 'Observa carriles 3D particionados con marcos ROWS vs RANGE, expansión por empates de pares y agregados acumulados sin colapsar filas.',
    params: {
      frameMode: { label: 'Unidad del Marco', options: { 0: 'ROWS (Desplazamiento Físico)', 1: 'RANGE (Pares Lógicos)' } },
      aggFn: { label: 'Función Ventana', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'Límite PRECEDING' },
      following: { label: 'Límite FOLLOWING' },
      numPartitions: { label: 'Particiones' },
    },
    architecture: {
      title: 'Pipeline de Operador de Ventana',
      nodes: {
        scan: { label: 'Escaneo de Tabla', role: 'Transmite filas sin colapso GROUP BY' },
        partition: { label: 'Particionador Hash', role: 'Aísla carriles PARTITION BY' },
        sort: { label: 'Búfer de Ordenación', role: 'Ordena y detecta empates de pares' },
        frame: { label: 'Motor de Marco Deslizante', role: 'Límites ROWS / RANGE incrementales' },
        output: { label: 'Flujo Enriquecido', role: 'Cardinalidad 1:1 + columnas ventana' },
      },
    },
    tiers: {
      basic: {
        summary: 'Las funciones de ventana calculan agregados sobre filas relacionadas preservando cada fila de entrada.',
        codeLines: [
          '-- Suma móvil por región sin colapsar filas',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: '¿Cómo se comporta RANGE frente a ROWS cuando dos filas comparten la misma marca temporal (ts = 2)?',
          choices: {
            peers: 'RANGE incluye juntos a todos los pares empatados en ts = 2; ROWS se detiene exactamente en la fila física actual',
            drops: 'RANGE descarta filas con marcas temporales duplicadas',
            identical: 'ROWS y RANGE siempre dan la misma suma',
          },
          successFeedback: '¡Exacto! Especifica ROWS cuando necesites conteos físicos deterministas.',
          hintFeedback: 'Alterna ROWS y RANGE con PRECEDING=0 y observa Peer Ties y E3 SUM.',
        },
      },
      intermediate: {
        summary: 'Combinar PARTITION BY, ORDER BY y cláusulas de marco resuelve métricas móviles y Top-N en una sola ordenación.',
        codeLines: [
          '-- Comparar expansión lógica RANGE frente a ROWS físico',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: 'Repara el Pipeline: RANGE causa expansiones por empate! Cambia a ROWS físico con Max Frame = 2 y 0 Peer Ties.',
          successFeedback: '¡Ventana determinista! ROWS con 1 PRECEDING y 0 FOLLOWING limita el marco a 2 filas.',
          hintFeedback: 'Selecciona ROWS, PRECEDING = 1 y FOLLOWING = 0.',
        },
      },
      advanced: {
        summary: 'Los motores reutilizan un único búfer de ordenación cuando las ventanas comparten prefijos y mantienen sumas O(1).',
        codeLines: [
          '-- Media móvil centrada de 3 filas en las 3 particiones',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: 'Reto Senior: Configura un AVG() centrado con ROWS en las 3 particiones (Out Rows = 12), Max Frame = 3 y 0 Peer Ties.',
          successFeedback: '¡Media móvil centrada exacta de 3 filas en las 3 particiones!',
          hintFeedback: 'Usa ROWS, AVG(), PRECEDING = 1, FOLLOWING = 1 y Particiones = 3.',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: 'CTEs Recursivos y Desanidación',
    summary: 'Recorre la expansión BFS en 3D desde el ancla, evita bucles infinitos con UNION ALL y compara subconsultas correlacionadas frente a semi-joins.',
    params: {
      maxDepth: { label: 'Profundidad Máx.' },
      unionMode: { label: 'Operador de Conjunto', options: { 0: 'UNION ALL (Duplicados)', 1: 'UNION (Deduplicar)' } },
      hasCycle: { label: 'Inyectar Ciclo (N6→N1)', options: { 0: 'DAG Acíclico', 1: 'Grafo Cíclico' } },
      unnestSubquery: { label: 'Desanidación', options: { 0: 'Correlacionada O(N·M)', 1: 'Semi-Join Decorrelacionado' } },
    },
    architecture: {
      title: 'Motor de Punto Fijo Recursivo y Desanidación',
      nodes: {
        anchor: { label: 'Semilla Ancla', role: 'Evalúa la relación base W₀' },
        working: { label: 'Bucle Tabla de Trabajo', role: 'Une W_k con aristas → W_{k+1}' },
        dedup: { label: 'UNION / Guardia Ciclo', role: 'Conjunto visitado y tope de profundidad' },
        unnest: { label: 'Desanidador Subconsultas', role: 'Reescribe EXISTS → Hash Semi-Join' },
        output: { label: 'Salida Punto Fijo', role: 'Emite clausura de linaje completa' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE siembra una tabla de trabajo con un SELECT ancla y la une iterativamente hasta no hallar nuevas filas.',
        codeLines: [
          '-- Recorrer grafo de dependencias desde N0',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- Miembro ancla',
          '  UNION                              -- Deduplicar caminos diamante',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: '¿Por qué un DAG diamante o un ciclo dispara el conteo de filas bajo UNION ALL?',
          choices: {
            revisit: 'UNION ALL nunca deduplica nodos visitados, reemitiendo el mismo subárbol por cada ruta o ciclo',
            sort: 'UNION ALL ordena toda la tabla en cada salto',
            null: 'UNION ALL elimina la fila ancla tras profundidad 1',
          },
          successFeedback: '¡Exacto! UNION o controles de ciclo evitan explosiones de rutas y bucles infinitos.',
          hintFeedback: 'Alterna UNION y UNION ALL con Grafo Cíclico activo y observa Total Rows.',
        },
      },
      intermediate: {
        summary: 'Las consultas de grafos en producción defienden contra ciclos mediante UNION o arreglos de ruta con límite de profundidad.',
        codeLines: [
          '-- Recorrido seguro contra ciclos con deduplicación',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: 'Repara el Pipeline: El ciclo N6→N1 bajo UNION ALL activó LOOP RISK. Mantén Ciclo ON y Profundidad >= 5, elimina LOOP RISK y alcanza los 8 nodos.',
          successFeedback: '¡Ciclo neutralizado! UNION garantiza terminación alcanzando los 8 nodos únicos.',
          hintFeedback: 'Mantén Grafo Cíclico ON y Profundidad >= 5, luego cambia a UNION (Deduplicar).',
        },
      },
      advanced: {
        summary: 'Los optimizadores modernos desanidan subconsultas EXISTS correlacionadas en Hash Semi-Joins, bajando de O(N·M) a O(N+M).',
        codeLines: [
          '-- Decorrelacionar EXISTS en Hash Semi-Join O(N+M)',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- ¡Desanidado!',
        ],
        challenge: {
          prompt: 'Reto Senior: Con Ciclo ON y Profundidad = 6, elimina LOOP RISK y reduce Subquery Ops a <= 35.',
          successFeedback: '¡Ambos riesgos resueltos! UNION detuvo el ciclo y el Semi-Join bajó 216 ops a 30.',
          hintFeedback: 'Activa UNION y Semi-Join Decorrelacionado.',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'Índices B-Tree, LSM y Columnares',
    summary: 'Transforma estructuras 3D entre pirámides B+Tree, cascadas LSM con filtros Bloom y franjas Parquet para medir amplificación de lectura/escritura.',
    params: {
      engineType: { label: 'Motor de Almacenamiento', options: { 0: 'B+Tree (OLTP Fila)', 1: 'LSM-Tree (RocksDB)', 2: 'Columnar (Parquet)' } },
      workload: { label: 'Patrón de Carga', options: { 0: 'Búsqueda Puntual', 1: 'Ingesta Masiva', 2: 'Escaneo Analítico' } },
      colsProjected: { label: 'Columnas Proyectadas (de 16)' },
      bloomEnabled: { label: 'Filtros Bloom LSM', options: { 1: 'Activados', 0: 'Desactivados' } },
    },
    architecture: {
      title: 'Motor de Almacenamiento y Ruta de Acceso',
      nodes: {
        router: { label: 'Planificador de Acceso', role: 'Elige seek puntual o escaneo columnar' },
        index: { label: 'B+Tree / Bloom / Footer', role: 'Lookup O(log N) o mapa de columnas' },
        storage: { label: 'Páginas / SST / Row-Group', role: 'Bloques físicos y compactación' },
        decode: { label: 'Decodificador Tupla/RLE', role: 'Poda de columnas y desempaquetado' },
        output: { label: 'Búfer de Ejecución', role: 'Entrega filas o vectores' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Tree brilla en búsquedas puntuales, LSM-Tree en escrituras secuenciales y Parquet en escaneos analíticos anchos.',
        codeLines: [
          '-- Comparar búsqueda OLTP frente a proyección OLAP ancha',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- vs Escaneo analítico proyectando 2 de 16 columnas:',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- ¡Columnar omite 14 columnas + comprime ~3.5x!',
        ],
        challenge: {
          prompt: '¿Por qué Parquet/BigQuery supera ampliamente a un B+Tree por filas en `SELECT region, SUM(revenue)` sobre 16 columnas?',
          choices: {
            prune: 'El formato columnar lee y descomprime solo las 2 columnas referenciadas en vez de las 16 por fila',
            memory: 'Las tablas columnares nunca escriben en disco',
            hash: 'Los B+Tree no guardan columnas numéricas',
          },
          successFeedback: '¡Correcto! La poda de columnas más compresión RLE/diccionario recorta el I/O 10–30×.',
          hintFeedback: 'Elige Escaneo Analítico y compara MB Scanned entre B+Tree y Columnar.',
        },
      },
      intermediate: {
        summary: 'LSM-Tree logra enorme escritura vía MemTable + SSTables y usa filtros Bloom para saltar niveles en lecturas puntuales.',
        codeLines: [
          '-- Búsqueda puntual LSM sobre MemTable + L0/L1/L2 SSTables',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% falsos positivos',
          'GET key = "user:9821";              -- Revisar MemTable primero',
          '-- Los filtros Bloom descartan SSTables que no contienen la clave',
          '-- La compactación en segundo plano acota Read Amplification',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: 'Repara el Pipeline: LSM-Tree en Búsqueda Puntual tarda 14.8 ms sin filtros Bloom. Baja p95 Lat a < 4 ms.',
          successFeedback: '¡Latencia reducida de 14.8 ms a 3.2 ms con filtros Bloom!',
          hintFeedback: 'Mantén LSM-Tree + Búsqueda Puntual y activa Filtros Bloom LSM.',
        },
      },
      advanced: {
        summary: 'Alinea el motor de almacenamiento con el patrón de acceso: SELECT * destruye la poda de columnas en Lakehouses.',
        codeLines: [
          '-- Escaneo analítico en tabla de hechos de 16 columnas (480 MB)',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- Objetivo: <= 20 MB escaneados y p95 <= 25 ms',
          '-- Antipatrón: ¡SELECT * anula la poda de columnas!',
        ],
        challenge: {
          prompt: 'Reto Warehouse: En Escaneo Analítico, configura Motor y Columnas (<= 2) para MB Scanned <= 20 MB y p95 Lat <= 25 ms.',
          successFeedback: '¡Escaneo óptimo! Formato columnar + <= 2 columnas redujo 480 MB a <= 16.8 MB.',
          hintFeedback: 'Cambia Motor a Columnar (Parquet) y proyecta 1–2 columnas.',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: 'Particionamiento, Clustering y Pushdown',
    summary: 'Observa 24 microparticiones 3D podadas por catálogo y Zone Maps Min/Max, comparando Sin Orden, Lineal y Z-Order.',
    params: {
      partitionPrune: { label: 'Poda de Particiones', options: { 1: 'Activa (Sargable)', 0: 'Desactivada (Col envuelta)' } },
      clusterMode: { label: 'Diseño Clustering', options: { 0: 'Sin Ordenar', 1: 'Lineal', 2: 'Z-Order (Multi-Dim)' } },
      predicatePushdown: { label: 'Pushdown Zone-Map', options: { 1: 'Activado', 0: 'Desactivado' } },
      rangeDays: { label: 'Rango de Días' },
    },
    architecture: {
      title: 'Pipeline de Poda por Partición y Zone-Map',
      nodes: {
        predicates: { label: 'Extractor Sargable', role: 'Empuja WHERE hacia metadatos' },
        catalog: { label: 'Árbol de Particiones', role: 'Descarta fechas fuera de rango' },
        zonemap: { label: 'Filtro Min/Max Zone-Map', role: 'Omite bloques disjuntos' },
        storage: { label: 'Lector Object Storage', role: 'Lee solo archivos Parquet vivos' },
        output: { label: 'Lote Filtrado', role: 'Analítica sub-segundo de bajo costo' },
      },
    },
    tiers: {
      basic: {
        summary: 'El particionamiento divide por directorios gruesos (fecha) y el clustering ordena bloques para Zone Maps Min/Max precisos.',
        codeLines: [
          '-- DDL particionada + clusterizada en BigQuery / Iceberg',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- Poda gruesa por fecha',
          'CLUSTER BY tenant_id, scene_name;      -- Zone Maps Min/Max ajustados',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: '¿Por qué `WHERE DATE_TRUNC(\'day\', event_date) = ...` suele provocar un costoso escaneo completo?',
          choices: {
            sargable: 'Aplicar una función a la columna particionada la vuelve no-sargable, anulando la poda de metadatos',
            syntax: 'SQL prohíbe funciones dentro de WHERE',
            cache: 'Las funciones solo desactivan caché',
          },
          successFeedback: '¡Correcto! Mantén la columna particionada limpia de un lado del filtro.',
          hintFeedback: 'Alterna Poda de Particiones y compara GB Scanned.',
        },
      },
      intermediate: {
        summary: 'Los Zone Maps Min/Max solo podan bien si los datos están clusterizados físicamente por las columnas de filtro.',
        codeLines: [
          '-- Comparar sin orden vs lineal vs Z-Order',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- Poda 3/4 particiones',
          '  AND tenant_id = 42 AND region = \'US\' -- Pushdown Zone-Map',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: 'Repara el Pipeline: ¡Escaneando los 24 bloques (60 GB)! Logra Pruned % >= 85% (<= 3 bloques) en consulta de 1 día.',
          successFeedback: '¡Reducción del 88–92% de I/O lograda!',
          hintFeedback: 'Activa Poda de Particiones, Pushdown Zone-Map y Clustering Lineal o Z-Order con 1 día.',
        },
      },
      advanced: {
        summary: 'En filtros multidimensionales, las curvas Z-Order / Hilbert preservan localidad simultánea en varias columnas.',
        codeLines: [
          '-- Clustering Z-Order multidimensional bajo límite de GB',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- Objetivo: <= 4 bloques (10 GB) en 2 días',
        ],
        challenge: {
          prompt: 'Reto Petabyte: En rango de 2 días, logra Pruned % >= 80% Y GB Scanned <= 10.0 GB.',
          successFeedback: '¡Diseño Z-Order óptimo! 83% podado en 2 días.',
          hintFeedback: 'Mantén 2 días, activa Poda + Pushdown y elige Z-Order (Multi-Dim).',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: 'Modelos de Costo y Cardinalidad',
    summary: 'Inspecciona histogramas 3D, sketches HyperLogLog y árboles DP de orden de join para evitar regresiones por Q-Error.',
    params: {
      statsFresh: { label: 'Estadísticas de Catálogo', options: { 1: 'Frescas (ANALYZE)', 0: 'Obsoletas' } },
      correlatedCols: { label: 'Predicados Correlacionados', options: { 0: 'Independientes', 1: 'Correlacionados (city+state)' } },
      extStats: { label: 'Estadísticas Multicolumna', options: { 0: 'Desactivadas', 1: 'Activadas (MCV)' } },
      numTables: { label: 'Tablas en Join DP' },
    },
    architecture: {
      title: 'Optimizador Basado en Costos (CBO) y Join DP',
      nodes: {
        stats: { label: 'Histogramas y HLL', role: 'Bins + HyperLogLog NDV' },
        estimator: { label: 'Estimador Cardinalidad', role: 'Selectividad + estadísticas MCV' },
        dp: { label: 'Búsqueda Join-Order DP', role: 'Explora árboles O(n·2^n)' },
        selector: { label: 'Comparador de Costo', role: 'Evalúa CPU, I/O y memoria' },
        output: { label: 'Plan Físico Compilado', role: 'Ejecuta DAG óptimo' },
      },
    },
    tiers: {
      basic: {
        summary: 'El CBO estima filas con histogramas y HyperLogLog para elegir el plan físico de menor costo.',
        codeLines: [
          '-- Refrescar histogramas y conteos HyperLogLog',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- Comparar Filas Estimadas vs Reales (Q-Error)',
        ],
        challenge: {
          prompt: '¿Por qué subestimar gravemente la cardinalidad (400 estimadas vs 12,000 reales) es tan peligroso en producción?',
          choices: {
            nl: 'Engaña al optimizador para elegir Nested-Loop o poca RAM, provocando caídas severas de latencia',
            wrong: 'Hace que SQL devuelva filas incorrectas',
            syntax: 'Impide que el parser compile el SQL',
          },
          successFeedback: '¡Exacto! Una subestimación de 20× convierte un Hash Join de 50 ms en un Nested Loop de 1.5 s.',
          hintFeedback: 'Pon Estadísticas Obsoletas y observa NL TRAP.',
        },
      },
      intermediate: {
        summary: 'Tras cargas masivas, las estadísticas obsoletas disparan el Q-Error. ANALYZE restaura estimaciones precisas.',
        codeLines: [
          '-- Diagnosticar regresión por estadísticas obsoletas',
          'ANALYZE VERBOSE customers; -- Reconstruir histogramas y HLL',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error baja de 28.6x -> 1.05x',
        ],
        challenge: {
          prompt: 'Repara el Pipeline: Estadísticas obsoletas causan Q-Error 28.6× y NL TRAP. Logra Q-Error < 1.2× y Actual ms < 70 ms.',
          successFeedback: '¡Regresión resuelta! Estadísticas frescas devolvieron al planificador a Hash Join.',
          hintFeedback: 'Cambia Estadísticas de Catálogo a Frescas (ANALYZE).',
        },
      },
      advanced: {
        summary: 'Incluso con estadísticas frescas, columnas correlacionadas (`city` + `state`) requieren Estadísticas Extendidas Multicolumna.',
        codeLines: [
          '-- Resolver trampa de independencia con Estadísticas Extendidas',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17.6x -> 1.08x',
        ],
        challenge: {
          prompt: 'Reto CBO Senior: Mantén Correlacionados ON y Tablas >= 5, eliminando NL TRAP con Q-Error <= 1.2× y Actual ms <= 75 ms.',
          successFeedback: '¡Corrección magistral! Estadísticas MCV multicolumna eliminaron el Q-Error.',
          hintFeedback: 'Activa Estadísticas Multicolumna (MCV) con estadísticas frescas y >= 5 tablas.',
        },
      },
    },
  },
};
