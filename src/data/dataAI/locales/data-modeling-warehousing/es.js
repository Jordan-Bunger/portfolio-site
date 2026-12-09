export default {
  'star-vs-snowflake-schemas': {
    title: 'Esquemas Estrella vs. Copo de Nieve',
    summary:
      'Compara esquemas Estrella de 1 salto frente a cadenas Copo de Nieve 3NF en 3D y cuantifica el impacto de claves sustitutas en latencia OLAP.',
    params: {
      schemaType: {
        label: 'Topología de esquema',
        options: { 0: 'Estrella (Desnormalizado)', 1: 'Copo de Nieve (3NF)', 2: 'Outrigger Híbrido' },
      },
      snowflakeDepth: { label: 'Profundidad 3NF' },
      useSurrogateKeys: {
        label: 'Estrategia de claves',
        options: { 0: 'Claves naturales compuestas', 1: 'Claves sustitutas INT64' },
      },
      factMillions: { label: 'Filas de hechos (M)' },
      dimScale: { label: 'Cardinalidad Dim' },
    },
    architecture: {
      title: 'Pipeline OLAP Estrella vs. Copo de Nieve',
      nodes: {
        'dim-filter': { label: 'Filtros de dimensión', role: 'Aplicar predicados BI sobre atributos' },
        'dim-chains': { label: 'Recorrido jerárquico', role: '0 saltos extra (Estrella) vs. N saltos 3NF' },
        'key-bridge': { label: 'Hash de clave sustituta', role: 'Probes compactos INT64 Bloom/Hash' },
        'fact-core': { label: 'Núcleo de hechos', role: 'Escaneo columnar de métricas fact_sales' },
        'bi-serve': { label: 'Roll-Up semántico BI', role: 'Capa GROUP BY de baja latencia' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un esquema Estrella mantiene jerarquías desnormalizadas en dimensiones amplias para unir la tabla de hechos central en un solo salto.',
        codeLines: [
          '-- Esquema Estrella: joins de 1 salto desde fact_sales',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            '¿Por qué los almacenes columnares modernos (BigQuery, Snowflake, DuckDB) prefieren Estrella frente a Copo de Nieve 3NF para BI?',
          choices: {
            joins: 'Las dimensiones desnormalizadas eliminan cadenas de joins mientras la codificación por diccionario comprime cadenas repetidas a bajo costo',
            nosql: 'Los almacenes columnares no pueden ejecutar más de dos JOIN',
            smaller: 'Estrella siempre elimina todos los valores duplicados antes de comprimir',
          },
          successFeedback: '¡Exacto! Las dimensiones son pequeñas frente a los hechos y la compresión columnar hace la desnormalización casi gratuita.',
          hintFeedback: 'Compara Query ms y Join Hops entre Estrella y Copo de Nieve (Profundidad 3).',
        },
      },
      intermediate: {
        summary:
          'Las claves sustitutas enteras desacoplan joins de claves de negocio mutables, reducen el tamaño de hechos y aceleran hash probes.',
        codeLines: [
          '-- Copo de Nieve exige saltos adicionales en dimensiones 3NF',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            'Corrige el Mart: Copo de Nieve + claves naturales superan 180 ms. Reduce Join Hops a 4 y Query ms por debajo de 75 ms con >= 80M filas de hechos.',
          successFeedback: '¡Mart optimizado! Estrella + claves sustitutas INT64 eliminan joins en cascada y recortan la latencia a la mitad.',
          hintFeedback: 'Elige Estrella (Desnormalizado) y Claves sustitutas INT64.',
        },
      },
      advanced: {
        summary:
          'Con 100M+ filas de hechos, cada byte extra en claves foráneas multiplica almacenamiento y ancho de banda; usa outriggers solo para subdimensiones masivas.',
        codeLines: [
          '-- Star-Join Bloom Pushdown con claves sustitutas INT64',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- Claves sustitutas habilitan pushdown vectorizado rápido',
        ],
        challenge: {
          prompt:
            'Reto Staff: Con >= 120M filas y Cardinalidad Dim >= 4, logra BI Score = 100, Join Hops = 4 y Query ms <= 105 ms.',
          successFeedback: '¡Diseño Kimball impecable! Estrella + INT64 alcanza 100/100 BI Score bajo 105 ms con 120M+ filas.',
          hintFeedback: 'Usa Estrella + Claves sustitutas INT64 manteniendo Filas >= 120 y Cardinalidad >= 4.',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: 'Dimensiones Lentamente Cambiantes (SCD 1–6)',
    summary:
      'Visualiza versionado temporal SCD Tipos 1, 2, 3, 4 y 6 en 3D, detecta fugas temporales y mide el ahorro de mini-dimensiones Tipo 4.',
    params: {
      scdType: {
        label: 'Estrategia SCD',
        options: {
          0: 'Tipo 1 (Sobrescribir)',
          1: 'Tipo 2 (Ventanas temporales)',
          2: 'Tipo 3 (Columna previa)',
          3: 'Tipo 4 (Mini-Dimensión)',
          4: 'Tipo 6 (Híbrido 1+2+3)',
        },
      },
      pitJoinEnabled: {
        label: 'Modo de Join de hechos',
        options: { 0: 'Solo última fila (¡Error!)', 1: 'Point-in-Time BETWEEN' },
      },
      historyChanges: { label: 'Cambios de estado' },
      rapidAttrChurn: { label: 'Rotación rápida' },
    },
    architecture: {
      title: 'Pipeline Temporal SCD y Join Point-in-Time',
      nodes: {
        'cdc-diff': { label: 'Diff Hash CDC', role: 'Detectar cambios en atributos rastreados' },
        'scd-merge': { label: 'Motor MERGE SCD', role: 'Cerrar ventana previa + insertar nuevo SK' },
        'dim-table': { label: 'Dimensión versionada', role: '[valid_from, valid_to) + mini-dim' },
        'pit-join': { label: 'Join As-Of', role: 'Emparejar order_ts en su ventana activa' },
        'bi-view': { label: 'Mart As-Was y As-Is', role: 'Auditoría histórica + vista actual' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Tipo 1 sobrescribe el historial, mientras Tipo 2 agrega una fila nueva con intervalos [valid_from, valid_to) para preservar el estado histórico exacto.',
        codeLines: [
          '-- Join point-in-time SCD Tipo 2 (intervalo semiabierto)',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            '¿Qué ocurre con ingresos históricos por plan si un almacén usa SCD Tipo 1 y un cliente Basic asciende a Enterprise?',
          choices: {
            rewrite: 'Todos los pedidos Basic pasados se reescriben retroactivamente como Enterprise, corrompiendo cohortes históricas',
            preserve: 'Los pedidos pasados conservan Basic automáticamente por caché SQL',
            error: 'La base rechaza el UPDATE por bloqueos de clave foránea',
          },
          successFeedback: '¡Exacto! Tipo 1 borra la historia; finanzas, auditoría y ML requieren Tipo 2, 4 o 6.',
          hintFeedback: 'Cambia a Tipo 1 y observa caer PIT Acc mientras suben Leaked Facts.',
        },
      },
      intermediate: {
        summary:
          'Incluso con Tipo 2, unir solo por is_current = TRUE produce fuga de estado futuro. Usa siempre intervalos [valid_from, valid_to) o el SK exacto.',
        codeLines: [
          '-- MERGE atómico que cierra la fila SCD2 anterior e inserta nueva versión',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- Seguido del INSERT de la nueva versión [eff_ts, 9999-12-31)',
        ],
        challenge: {
          prompt:
            'Corrige la fuga temporal: 3 hechos históricos filtran al plan Enterprise! Logra 100% PIT Acc, 0 Leaked y vista As-Is nativa (Tipo 6 Híbrido).',
          successFeedback: '¡Cero fugas y vista dual As-Was/As-Is! Tipo 6 combina filas Tipo 2 con una columna Tipo 1 sincronizada.',
          hintFeedback: 'Elige Tipo 6 (Híbrido 1+2+3) y Point-in-Time BETWEEN.',
        },
      },
      advanced: {
        summary:
          'Si ciertos atributos cambian a diario en 50M de clientes, Tipo 2 puro explota en filas. SCD Tipo 4 aísla esos atributos en una Mini-Dimensión compacta.',
        codeLines: [
          '-- SCD Tipo 4: separa atributos de alta rotación en dim_customer_mini',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- Evita que la dimensión base de 50M se multiplique cada semana',
        ],
        challenge: {
          prompt:
            'Reto Staff: Con 4 cambios y Rotación = 4, conserva 100% PIT Acc (0 Leaked) manteniendo Almacenamiento <= 1.5x.',
          successFeedback: '¡Brillante! SCD Tipo 4 aísla el churn en una Mini-Dimensión (1.28x frente a 3.9x+ de espacio).',
          hintFeedback: 'Elige Tipo 4 (Mini-Dimensión) con Point-in-Time BETWEEN.',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: 'Granularidad de Hechos y Dims Conformadas',
    summary:
      'Inspecciona hechos de Transacción, Snapshot Periódico y Acumulativo en 3D, expón trampas fan-out y corrige saldos semi-aditivos.',
    params: {
      factType: {
        label: 'Arquetipo de hecho',
        options: { 0: 'Hecho transaccional', 1: 'Snapshot periódico', 2: 'Snapshot acumulativo' },
      },
      grainMatch: {
        label: 'Estrategia multi-hecho',
        options: { 0: 'Join directo (¡Fan-Out!)', 1: 'Drill-Across conformado' },
      },
      semiAdditiveSafe: {
        label: 'Agregación de saldos',
        options: { 0: 'SUM() ingenuo en el tiempo', 1: 'Cierre de periodo / AVG seguro' },
      },
      linesPerOrder: { label: 'Líneas por pedido' },
      snapshotDays: { label: 'Días de snapshot' },
    },
    architecture: {
      title: 'Matriz Bus Kimball y Drill-Across Multi-Hecho',
      nodes: {
        'grain-spec': { label: 'Contrato de grano', role: 'Transacción / Periódico / Acumulativo' },
        'conformed-dim': { label: 'Dims conformadas', role: 'Claves compartidas dim_date y dim_customer' },
        additivity: { label: 'Guardia de aditividad', role: 'SUM aditivo vs. LAST semi-aditivo' },
        'bus-matrix': { label: 'Join CTE Drill-Across', role: 'Pre-agregar cada hecho antes de unir' },
        'kpi-layer': { label: 'Capa semántica KPI', role: 'Métricas ejecutivas sin fan-out' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Cada tabla de hechos declara un grano atómico único. Unir encabezados de pedido directo con líneas multiplica los totales del encabezado.',
        codeLines: [
          '-- Drill-Across seguro: pre-agregar cada hecho a dim_date',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            'Un pedido con $20 de envío tiene 5 líneas. ¿Qué ocurre si haces JOIN directo entre encabezado y líneas y calculas SUM(shipping_usd)?',
          choices: {
            fanout: 'El envío se cuenta 5× ($100 en lugar de $20) por una trampa fan-out 1:N',
            dedup: 'SQL deduplica automáticamente medidas del encabezado por clave primaria',
            null: 'SUM(shipping_usd) devuelve NULL con granos mezclados',
          },
          successFeedback: '¡Exacto! Pre-agrega cada hecho de forma independiente sobre dimensiones conformadas.',
          hintFeedback: 'Activa Join directo (¡Fan-Out!) con 5 líneas y observa Rev Error.',
        },
      },
      intermediate: {
        summary:
          'Las Dimensiones Conformadas forman la matriz bus empresarial: claves idénticas entre Ventas, Inventario y Facturación permiten cruzar métricas sin riesgo.',
        codeLines: [
          '-- Snapshot acumulativo mide hitos del ciclo de vida del pedido',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            'Corrige la trampa Chasm: el join directo infló ingresos +400% (5× Fan-Out). Restaura Drill-Across = SAFE y 0% Rev Error con >= 5 líneas.',
          successFeedback: '¡Fan-out eliminado! Pre-agregar a dimensiones conformadas devuelve Rev Error a 0%.',
          hintFeedback: 'Cambia Estrategia multi-hecho a Drill-Across conformado manteniendo Líneas >= 5.',
        },
      },
      advanced: {
        summary:
          'Los Snapshots Periódicos (saldos bancarios, inventario) son semi-aditivos: puedes sumar entre cuentas el mismo día, pero nunca a lo largo de varios días.',
        codeLines: [
          '-- Snapshot periódico semi-aditivo: suma por cuenta, LAST en el tiempo',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            'Reto Semántico Staff: En Snapshot periódico con >= 7 días, elimina fan-out E inflación de saldos (Rev +0%, Bal +0%, SAFE).',
          successFeedback: '¡Capa semántica certificada! Fan-out y agregación semi-aditiva quedan protegidos.',
          hintFeedback: 'Mantén Snapshot periódico y Días >= 7; activa Drill-Across conformado y Cierre / AVG seguro.',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: 'Arquitectura Lakehouse Medallion',
    summary:
      'Traza datos por etapas 3D Bronze, Silver y Gold, desvía filas corruptas a Cuarentena y domina tormentas de archivos pequeños con compactación.',
    params: {
      incrementalMode: {
        label: 'Modo de proceso',
        options: { 0: 'Recálculo completo', 1: 'MERGE incremental' },
      },
      quarantineGate: {
        label: 'Compuerta de calidad',
        options: { 0: 'Dejar pasar errores (Riesgo)', 1: 'Cuarentena Dead-Letter' },
      },
      compactionOn: {
        label: 'Compactación',
        options: { 0: 'Archivos pequeños sin compactar', 1: 'OPTIMIZE Bin-Pack' },
      },
      badRecordPct: { label: '% Entrada corrupta' },
      numSources: { label: 'Fuentes upstream' },
    },
    architecture: {
      title: 'Pipeline Lakehouse Bronze → Silver → Gold',
      nodes: {
        bronze: { label: 'Zona Bronze Cruda', role: 'Log inmutable append-only para replay' },
        quarantine: { label: 'Bóveda Dead-Letter', role: 'Aísla payloads con esquema inválido' },
        silver: { label: 'Silver Conformado', role: 'Parquet deduplicado, tipado y compactado' },
        gold: { label: 'Marts Gold', role: 'Marts estrella y tablas de features ML' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Medallion separa el almacenamiento de objetos en tres capas: Bronze conserva crudos intactos, Silver limpia y deduplica, Gold sirve BI e IA.',
        codeLines: [
          '-- Capa Silver: deduplicar y validar claves no nulas desde Bronze',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            '¿Por qué Bronze debe permanecer inmutable y append-only en lugar de descartar filas malformadas al ingerir?',
          choices: {
            replay: 'Conservar el crudo permite corregir errores de parseo y reejecutar Silver/Gold de forma determinista sin perder datos',
            faster: 'El almacenamiento de objetos no permite borrar archivos en Silver',
            bi: 'Los paneles BI deben consultar directamente el JSON crudo de Bronze',
          },
          successFeedback: '¡Exacto! Bronze inmutable es tu red de seguridad para reejecuciones sin pérdida de datos.',
          hintFeedback: 'Piensa qué pasa si un bug en Silver descarta registros válidos durante dos días.',
        },
      },
      intermediate: {
        summary:
          'En lugar de tumbar el pipeline por un evento inválido, Silver desvía registros corruptos a Cuarentena mientras MERGE incremental controla costo y SLA.',
        codeLines: [
          '-- MERGE incremental en Silver aislando registros inválidos',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            'Repara el pipeline: 12% de entrada corrupta contamina Gold (88%) y el recálculo viola el SLA de 60s. Logra 100% Pureza y Freshness <= 60s.',
          successFeedback: '¡Lakehouse sano! Cuarentena mantiene 100% de pureza y MERGE incremental cumple el SLA.',
          hintFeedback: 'Activa Cuarentena Dead-Letter y MERGE incremental.',
        },
      },
      advanced: {
        summary:
          'La ingesta en micro-lotes crea miles de archivos Parquet diminutos. OPTIMIZE bin-packing + Z-Order restaura lecturas rápidas y reduce costos de metadatos.',
        codeLines: [
          '-- Compactar fragmentos pequeños de Parquet y limpiar snapshots',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            'Ops Lakehouse Staff: Con >= 5 fuentes y >= 14% corruptos, logra SLA = MET (100% Pureza, Silver Files <= 12, Freshness <= 55s, Costo <= $25).',
          successFeedback: '¡Lakehouse de producción! MERGE + Cuarentena + OPTIMIZE cumplen todas las metas de SLA y costo.',
          hintFeedback: 'Activa MERGE incremental, Cuarentena Dead-Letter y OPTIMIZE Bin-Pack.',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Snapshots de Tablas Iceberg y Delta',
    summary:
      'Explora árboles inmutables de snapshots Iceberg/Delta en 3D, compara Copy-on-Write vs. Merge-on-Read, contención OCC y Time Travel.',
    params: {
      writeMode: {
        label: 'Estrategia por fila',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: '% Filas actualizadas' },
      concurrentWriters: { label: 'Escritores concurrentes' },
      compactionLag: { label: 'Deltas sin compactar' },
      timeTravelSnap: { label: 'Snap Time-Travel' },
    },
    architecture: {
      title: 'Árbol Inmutable de Snapshots y Commits ACID',
      nodes: {
        catalog: { label: 'Puntero de catálogo', role: 'CAS atómico hacia último metadata.json' },
        manifests: { label: 'Árbol de manifiestos', role: 'Límites de partición y estadísticas' },
        storage: { label: 'Parquet + Delete Vecs', role: 'Bloques inmutables y deletes MoR' },
        occ: { label: 'Validador OCC', role: 'Detecta solapamientos entre commits' },
        reader: { label: 'Lector Time-Travel', role: 'Snapshot Isolation sin bloqueos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Iceberg y Delta llevan ACID y time travel al almacenamiento de objetos escribiendo nuevos Parquet y cambiando atómicamente un puntero de catálogo.',
        codeLines: [
          '-- Consultar un snapshot histórico inmutable en Iceberg',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- Lectores ven S2 consistente mientras S4 escribe en vivo',
        ],
        challenge: {
          prompt:
            '¿Cómo permiten Iceberg y Delta leer Snapshot S2 sin bloqueos mientras escritores concurrentes confirman Snapshot S4?',
          choices: {
            immutable: 'Los archivos Parquet y manifiestos son inmutables; cada snapshot apunta a su conjunto exacto de archivos hasta expire_snapshots()',
            lock: 'Object storage pausa escritores con bloqueos POSIX por fila',
            copy: 'Cada commit duplica el 100% de los archivos en otro bucket',
          },
          successFeedback: '¡Exacto! Compartir bloques Parquet inmutables entre snapshots brinda Snapshot Isolation sin bloqueos.',
          hintFeedback: 'Mueve Snap Time-Travel de S4 a S2 y observa los bloques Parquet compartidos.',
        },
      },
      intermediate: {
        summary:
          'Copy-on-Write ofrece lectura sin sobrecarga pero sufre alta amplificación de escritura en CDC; Merge-on-Read añade pequeños vectores de borrado.',
        codeLines: [
          '-- Configurar Merge-on-Read para tablas CDC con upserts frecuentes',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            'Corrige la amplificación de escritura: 4% CDC con 4 escritores dispara Write Amp a 10.5x y 5+ OCC Retries. Baja Write Amp < 2.0x y OCC <= 2.',
          successFeedback: '¡CDC bajo control! Merge-on-Read evita reescrituras completas y recorta conflictos OCC.',
          hintFeedback: 'Cambia a Merge-on-Read (MoR) manteniendo <= 6% Updates y >= 4 escritores.',
        },
      },
      advanced: {
        summary:
          'Merge-on-Read traslada costo a la lectura; si la compactación se atrasa, acumula vectores de borrado. Programa rewrite_data_files() periódicamente.',
        codeLines: [
          '-- Compactar vectores de borrado MoR hacia Parquet limpio',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- Mantiene escritura rápida MoR y penalización de lectura < 10%',
        ],
        challenge: {
          prompt:
            'Mantenimiento Staff: Con MoR, >= 4 escritores y Time-Travel = S2, compacta deltas para bajar Read Merge <= +8% y Write Amp <= 1.5x.',
          successFeedback: '¡Mantenimiento equilibrado! Con 0 deltas pendientes, MoR escribe rápido y lee con solo +7%.',
          hintFeedback: 'Baja Deltas sin compactar a 0 manteniendo MoR, >= 4 escritores y Snap = 2.',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault y Tradeoffs de Normalización',
    summary:
      'Explora una constelación 3D Hub–Link–Satellite, comprueba por qué consultar Raw Vault dispara joins BI y añade Information Marts PIT/Bridge.',
    params: {
      vaultPattern: {
        label: 'Patrón arquitectónico',
        options: { 0: 'Solo Raw Vault (BI directo)', 1: 'Vault + Marts PIT/Bridge', 2: 'Mart Estrella directo' },
      },
      sourceSystems: { label: 'Sistemas fuente' },
      schemaDriftFreq: { label: 'Tasa de drift' },
      auditRequired: {
        label: 'Auditoría regulatoria',
        options: { 0: 'Opcional', 1: 'Auditoría inmutable estricta' },
      },
    },
    architecture: {
      title: 'Pipeline Data Vault 2.0 e Information Marts PIT',
      nodes: {
        hubs: { label: 'Hubs (Claves negocio)', role: 'Entidades centrales inmutables por hash' },
        links: { label: 'Links (Relaciones M:N)', role: 'Asociaciones independientes del grano' },
        satellites: { label: 'Satellites (Contexto)', role: 'Historial insert-only por sistema fuente' },
        'pit-bridge': { label: 'Tablas PIT y Bridge', role: 'Pre-unen fechas efectivas de Satellites' },
        'info-mart': { label: 'Information Mart Star', role: 'Capa BI rápida de 4 joins' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0 divide entidades en bloques insert-only: Hubs (claves de negocio), Links (relaciones M:N) y Satellites (atributos temporales por fuente).',
        codeLines: [
          '-- Tablas núcleo Data Vault 2.0: Hub + Satellite (insert-only)',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            '¿Por qué exponer un Raw Data Vault directamente a herramientas BI de autoservicio es un antipatrón?',
          choices: {
            joins: 'Reconstruir una entidad desde Hubs, Links y Satellites por fuente exige decenas de joins temporales si no se proyecta mediante Marts PIT/Bridge',
            nomath: 'Las tablas Data Vault no pueden guardar columnas numéricas',
            nosql: 'Los motores SQL no pueden unir Hubs y Satellites por hash key',
          },
          successFeedback: '¡Correcto! Data Vault optimiza agilidad de ingesta y auditoría; los Marts PIT/Bridge optimizan consultas analíticas.',
          hintFeedback: 'Compara BI Joins y BI Latency entre Solo Raw Vault y Vault + Marts PIT/Bridge.',
        },
      },
      intermediate: {
        summary:
          'Las tablas Point-in-Time (PIT) pre-alinean el load_ts activo de múltiples Satellites por fecha, convirtiendo joins de rango en simples equi-joins.',
        codeLines: [
          '-- Tabla PIT alinea varios Satellites en una dimensión Estrella',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            'Corrige el cuello de botella BI: Raw Vault directo con 5 fuentes fuerza 15 joins (~485 ms). Mantén 100% Auditoría con <= 4 BI Joins y < 80 ms.',
          successFeedback: '¡Lo mejor de ambos mundos! PIT y Bridge preservan 100% auditoría con 4 joins rápidos para BI.',
          hintFeedback: 'Selecciona Vault + Marts PIT/Bridge manteniendo >= 5 sistemas fuente.',
        },
      },
      advanced: {
        summary:
          'Elegir Estrella directo vs. Data Vault + PIT es una decisión explícita: equipos con 1–2 fuentes estables brillan con Estrella; empresas reguladas con 6+ fuentes amortizan Vault.',
        codeLines: [
          '-- Añadir una 6.ª fuente con drift = 1 Satellite aislado (sin romper Hubs)',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- Los Satellites existentes y vistas PIT siguen intactos',
        ],
        challenge: {
          prompt:
            'Tradeoff Staff: Con >= 6 fuentes, Drift = 5 y Auditoría estricta, reduce Drift Cost < 12h con 100% Auditoría y BI Latency <= 75 ms.',
          successFeedback: '¡Criterio Staff! Vault + PIT/Bridge baja el costo de drift de 96h a 8h con auditoría completa.',
          hintFeedback: 'Elige Vault + Marts PIT/Bridge manteniendo >= 6 fuentes, Drift = 5 y Auditoría estricta.',
        },
      },
    },
  },
};
