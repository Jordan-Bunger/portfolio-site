export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'Planificación DAG y Tareas Dinámicas',
    summary:
      'Visualiza fan-out/fan-in topológico en 3D, libera slots bloqueados con Sensores Deferrable y doma tormentas 429 con Backoff Exponencial.',
    params: {
      sensorMode: {
        label: 'Arquitectura Sensor',
        options: { 0: 'Blocking Poke (¡Bloquea slots!)', 1: 'Deferrable Async Triggerer' },
      },
      retryBackoff: {
        label: 'Política de reintentos',
        options: { 0: 'Reintento inmediato (Tormenta)', 1: 'Backoff Exponencial + Jitter' },
      },
      dynamicTasks: { label: 'Tareas dinámicas' },
      workerSlots: { label: 'Slots del pool' },
      transientFail: {
        label: 'Prueba fallo API',
        options: { 0: 'Upstream sano', 1: 'Simular límite 429' },
      },
    },
    architecture: {
      title: 'Planificador DAG, Triggerer Deferrable y Fan-Out Dinámico',
      nodes: {
        sensor: { label: 'Sensor Deferrable', role: 'Triggerer asíncrono con 0 slots bloqueados' },
        mapper: { label: 'Mapeador Dinámico', role: 'expand() en ejecución sobre archivos' },
        workers: { label: 'Pool de Workers', role: 'Ejecución paralela en oleadas acotadas' },
        retries: { label: 'Controlador Backoff', role: 'Reintento exponencial + jitter en 429' },
        fanin: { label: 'Agregador Fan-In', role: 'Unión topológica tras todas las tareas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un DAG garantiza orden topológico. El mapeo dinámico descubre particiones en ejecución y despliega N tareas paralelas sin código rígido.',
        codeLines: [
          '# Airflow 2+ Dynamic Task Mapping con Sensor Deferrable',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # ¡Fan-Out dinámico!',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            '¿Qué ocurre si 16 ejecuciones arrancan sensores Blocking Poke simultáneamente en un clúster con solo 16 slots de worker?',
          choices: {
            deadlock: 'Los 16 slots quedan acaparados por sensores en espera provocando deadlock total del clúster',
            autoscale: 'Los sensores poke liberan su slot automáticamente entre chequeos',
            skip: 'El planificador omite sensores y corre las tareas aguas abajo',
          },
          successFeedback: '¡Exacto! Usa siempre deferrable=True o mode="reschedule" para no ahogar el pool.',
          hintFeedback: 'Cambia a Blocking Poke y revisa Blocked Slots y Deadlock.',
        },
      },
      intermediate: {
        summary:
          'Los sensores Deferrable suspenden la espera en un bucle asyncio ligero y dejan 100% de slots libres para las oleadas paralelas.',
        codeLines: [
          '# Reemplazar sensores poke bloqueantes por triggers deferrable',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # ¡libera el slot al instante!',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            'Rompe el deadlock: Blocking Poke retuvo 3 de 4 slots extendiendo 8 tareas a 64s. Logra Deadlock = NONE, Blocked = 0/4 y Makespan <= 20s.',
          successFeedback: '¡Deadlock eliminado! Deferrable Async libera los 4 slots y termina en 19s.',
          hintFeedback: 'Cambia a Deferrable Async Triggerer manteniendo Tareas >= 8.',
        },
      },
      advanced: {
        summary:
          'Cuando 10 tareas golpean un API con límite 429, los reintentos inmediatos causan estampida. Combina Deferrable + Backoff Exponencial.',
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
            'Incidente Staff: Con límite 429, >= 10 tareas y 6 slots, logra DAG Health = HEALTHY (0 Blocked, NONE, <= 24s).',
          successFeedback: '¡DAG resiliente! Deferrable Async + Backoff absorben el 429 en 23s.',
          hintFeedback: 'Mantén 429 y >= 10 tareas; activa Deferrable Async y Backoff Exponencial + Jitter.',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: 'Idempotencia y Swaps Atómicos (WAP)',
    summary:
      'Compara duplicación por Blind APPEND, ventanas vacías de TRUNCATE+INSERT y Write-Audit-Publish (WAP) atómico sin downtime en 3D.',
    params: {
      writePattern: {
        label: 'Patrón de publicación',
        options: {
          0: 'Blind APPEND (¡Duplicados!)',
          1: 'TRUNCATE + INSERT (¡Vacío!)',
          2: 'Write-Audit-Publish (Atómico)',
        },
      },
      auditGate: {
        label: 'Auditoría previa',
        options: { 0: 'Omitir auditoría (Riesgo)', 1: 'Exigir compuerta de calidad' },
      },
      rerunCount: { label: 'Reejecuciones' },
      badBatch: {
        label: 'Inyectar lote malo',
        options: { 0: 'Datos válidos', 1: 'Lote nulo corrupto' },
      },
    },
    architecture: {
      title: 'Rama Write-Audit-Publish (WAP) y Swap Atómico',
      nodes: {
        stage: { label: 'Rama WAP Aislada', role: 'Escribe partición invisible a BI' },
        audit: { label: 'Compuerta Auditoría', role: 'Verifica nulos, PK y conteos' },
        swap: { label: 'Swap Atómico Catálogo', role: 'Fast-forward de metadatos (0s hueco)' },
        prod: { label: 'Tabla Producción', role: '1.0x idempotente sin tiempo vacío' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un pipeline idempotente cumple f(f(x)) = f(x): reejecutar un día 3 veces produce exactamente 1× filas, nunca 3× ingresos duplicados.',
        codeLines: [
          '-- Sobrescritura atómica de partición (DuckDB / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- Reejecutar 3x devuelve exacto 1.0x',
        ],
        challenge: {
          prompt:
            '¿Por qué TRUNCATE TABLE + INSERT es arriesgado para dashboards BI frente a un Swap Atómico de partición?',
          choices: {
            empty: 'Cualquier consulta entre TRUNCATE e INSERT ve 0 filas y reporta $0 de ingresos',
            dupes: 'TRUNCATE duplica cada fila de la tabla',
            slow: 'SQL impide ejecutar INSERT tras TRUNCATE',
          },
          successFeedback: '¡Exacto! Construye siempre en staging y cambia el puntero atómicamente.',
          hintFeedback: 'Prueba TRUNCATE + INSERT y mira Empty Win subir a 45s.',
        },
      },
      intermediate: {
        summary:
          'Blind APPEND infla ingresos 2×–3× cada vez que alguien reintenta en Airflow. Usa WAP para reintentos siempre seguros.',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) sobre rama aislada',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- Tras aprobar auditoría, promover main atómicamente:',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            'Corrige reintentos duplicados: 3 reejecuciones en Blind APPEND multiplican 3×. Logra Row Mult = 1x, Empty = 0s y WAP SAFE.',
          successFeedback: '¡Idempotencia total! WAP asegura exacto 1× y 0s de downtime en cada reintento.',
          hintFeedback: 'Cambia a Write-Audit-Publish (Atómico) manteniendo >= 3 reejecuciones.',
        },
      },
      advanced: {
        summary:
          'WAP une idempotencia con cortafuegos de calidad: un lote corrupto queda atrapado en staging y nunca contamina Producción.',
        codeLines: [
          '-- Compuerta WAP: validar cero nulos y volumen antes del swap',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- Promover main solo si la auditoría devuelve PASS',
          '-- El lote corrupto se queda aislado; Prod sigue 100% limpio',
        ],
        challenge: {
          prompt:
            'Defensa WAP Staff: Llegó un lote nulo corrupto en 4 reejecuciones. Logra 0s Empty, 1x filas y Prod Clean = CLEAN (WAP SAFE).',
          successFeedback: '¡Producción protegida! WAP + Auditoría frenaron el lote corrupto sin downtime.',
          hintFeedback: 'Mantén Lote corrupto y 4 reruns; elige Write-Audit-Publish (Atómico) y Exigir compuerta.',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: 'Backfills y Reejecución de Particiones',
    summary:
      'Recorre un calendario 3D de particiones, parametriza con {{ ds }} determinista y aísla pools de backfill para proteger SLAs productivos.',
    params: {
      logicalDateSafe: {
        label: 'Enlace de fecha',
        options: { 0: 'CURRENT_DATE() (¡Corrompe!)', 1: 'Parámetro lógico {{ ds }}' },
      },
      poolIsolation: {
        label: 'Aislamiento cómputo',
        options: { 0: 'Pool Prod compartido (Riesgo)', 1: 'Pool Backfill dedicado' },
      },
      backfillDays: { label: 'Días de backfill' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: 'Slots Warehouse' },
    },
    architecture: {
      title: 'Backfill Determinista y Pool de Cómputo Aislado',
      nodes: {
        calendar: { label: 'Calendario Particiones', role: 'Enumera fechas faltantes o corregidas' },
        'date-bind': { label: 'Enlace {{ ds }}', role: 'Inyecta fecha de partición inmutable' },
        pools: { label: 'Pool Backfill Dedicado', role: 'Limita concurrencia y protege prod' },
        warehouse: { label: 'Lakehouse Particionado', role: 'Sobrescritura atómica por día' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un backfill recalcula particiones históricas tras una corrección. Usa siempre {{ ds }} — ¡nunca CURRENT_DATE()!',
        codeLines: [
          '# BIEN: Parametrización determinista de partición con {{ ds }}',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # NUNCA uses CURRENT_DATE() ni NOW() en SQL de backfill',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            'Lanzas el 1 de abril un backfill de 30 días de enero, pero el SQL usa CURRENT_DATE() en vez de {{ ds }}. ¿Qué sucede?',
          choices: {
            corrupt: 'Las 30 particiones de enero se sobrescriben con datos del 1 de abril corrompiendo todo un mes',
            override: 'Airflow reescribe CURRENT_DATE() automáticamente dentro del SQL',
            noop: 'El warehouse ignora particiones pasadas',
          },
          successFeedback: '¡Exacto! Parametrizar con {{ ds }} es la regla #1 de la ingeniería de datos.',
          hintFeedback: 'Cambia Enlace de fecha a CURRENT_DATE() y revisa History.',
        },
      },
      intermediate: {
        summary:
          '16 ejecuciones simultáneas en el pool compartido agotan slots y paralizan dashboards en vivo. Aísla siempre en un pool dedicado.',
        codeLines: [
          '# Aislar backfills en un pool de Airflow dedicado y limitado',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # Protege los SLAs de BI en producción',
        ],
        challenge: {
          prompt:
            'Frena la tormenta de cuota: CURRENT_DATE() + 16 corridas compartidas corrompieron historia y ahogaron Prod. Logra EXACT, PROTECTED y <= 2.0h.',
          successFeedback: '¡Backfill limpio! {{ ds }} + Pool dedicado terminan 30 días en ~1.1h sin tocar Prod.',
          hintFeedback: 'Activa Parámetro lógico {{ ds }} y Pool Backfill dedicado con max_active_runs >= 4.',
        },
      },
      advanced: {
        summary:
          'Para backfills de 60–90 días, reserva 50% de slots en un pool dedicado para completar el catchup en un turno sin afectar producción.',
        codeLines: [
          '# Backfill de 60 días por CLI en pool aislado',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60 días / 6 slots aislados = 10 olas (~1.3h, 0 impacto prod)")',
          '# {{ ds }} idempotente + pool aislado = puesta al día sin drama',
        ],
        challenge: {
          prompt:
            'Catchup 60 días Staff: En >= 60 días y <= 12 slots, logra Status = SAFE & FAST (EXACT, PROTECTED, <= 1.5h).',
          successFeedback: '¡Puesta al día sin drama! 6 slots aislados completan 60 días en 1.3h con Prod intacto.',
          hintFeedback: 'Mantén >= 60 días y 12 slots; activa {{ ds }}, Pool dedicado y max_active_runs >= 6.',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: 'Contratos de Datos y Evolución de Esquemas',
    summary:
      'Pasa mutaciones de esquema por un retículo 3D y compuerta CI para ver cómo BACKWARD/FULL_TRANSITIVE bloquean cambios disruptivos antes del merge.',
    params: {
      changeType: {
        label: 'Mutación de esquema',
        options: {
          0: 'Campo opcional + default (Seguro)',
          1: 'Eliminar / renombrar columna',
          2: 'Cambiar tipo INT → STRING',
        },
      },
      compatMode: {
        label: 'Modo Registry',
        options: { 0: 'NONE (Sin control)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'Compuerta CI',
        options: { 0: 'Desactivada (A ciegas)', 1: 'Activada (Fallar PR)' },
      },
      numConsumers: { label: 'Jobs aguas abajo' },
    },
    architecture: {
      title: 'Registro Shift-Left de Contratos y Compuerta CI',
      nodes: {
        producer: { label: 'PR Servicio Origen', role: 'Mantiene contrato Avro/Protobuf' },
        registry: { label: 'Schema Registry', role: 'Aplica BACKWARD / FULL_TRANSITIVE' },
        'ci-gate': { label: 'Compuerta CI', role: 'Rechaza PRs incompatibles antes del merge' },
        consumers: { label: 'Consumidores Finales', role: 'Marts BI, streams y ML protegidos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un Data Contract aplica garantías en el productor. Añadir campos opcionales con default es compatible; borrar o re-tipar rompe consumidores.',
        codeLines: [
          '# Evolución aditiva segura bajo FULL_TRANSITIVE',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            'Bajo FULL_TRANSITIVE, ¿qué cambio puede desplegarse sin coordinar productores y consumidores a la vez?',
          choices: {
            optional: 'Agregar un campo opcional con valor por defecto explícito',
            retype: 'Cambiar amount_cents de INT a STRING en el sitio',
            drop: 'Renombrar customer_id a cust_id de inmediato',
          },
          successFeedback: '¡Exacto! Campos opcionales con default funcionan hacia adelante y hacia atrás.',
          hintFeedback: 'Prueba cada mutación bajo FULL_TRANSITIVE y revisa CI Gate y Outcome.',
        },
      },
      intermediate: {
        summary:
          'Sin compuerta CI conectada al Registry, renombrar columnas en un PR rompe 5 pipelines de BI y ML durante la madrugada.',
        codeLines: [
          '# Paso CI de GitHub Actions contra Schema Registry',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            'Evita la caída nocturna: borrar una columna tumbó 5 jobs. Configura Registry + CI para BLOCKED IN CI y 0 Broken Jobs.',
          successFeedback: '¡Defensa shift-left activa! La compuerta CI rechazó el cambio antes del merge.',
          hintFeedback: 'Mantén Eliminar columna y 5+ jobs; activa BACKWARD/FULL_TRANSITIVE y Compuerta CI.',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVE asegura compatibilidad entre TODAS las versiones históricas para replays de meses y despliegues sin downtime.',
        codeLines: [
          '# Exigir FULL_TRANSITIVE en todo el historial + bloqueo CI',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# Para migrar INT -> STRING: Expand-Contract',
          '# 1) Añadir amount_str opcional 2) Migrar lectores',
          '# 3) Deprecar INT solo cuando queden 0 consumidores activos',
        ],
        challenge: {
          prompt:
            'Gobernanza Staff: INT → STRING amenaza 6 jobs. Exige FULL_TRANSITIVE + CI para BLOCKED IN CI y 0 Broken Jobs.',
          successFeedback: '¡Gobernanza empresarial! FULL_TRANSITIVE + CI detuvieron la mutación sin incidentes.',
          hintFeedback: 'Mantén INT → STRING y 6 jobs; selecciona FULL_TRANSITIVE y activa Compuerta CI.',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: 'Linaje a Nivel de Columna e Impacto',
    summary:
      'Traza procedencia SQL AST en 4 capas 3D, elimina falsas alarmas de tabla y ejecuta migraciones sin cortes con Expand-Contract.',
    params: {
      targetColIdx: {
        label: 'Columna modificada',
        options: {
          0: 'orders.amount_usd (KPI Core)',
          1: 'orders.internal_note (Sin uso)',
          2: 'customers.tier (Feature ML)',
        },
      },
      astColumnLineage: {
        label: 'Resolución linaje',
        options: { 0: 'Solo tabla (Ruidoso)', 1: 'Columna SQL AST' },
      },
      expandContract: {
        label: 'Estrategia migración',
        options: { 0: 'Renombre duro (¡Rompe!)', 1: 'Alias Expand-Contract' },
      },
      hopDepth: { label: 'Saltos del grafo' },
    },
    architecture: {
      title: 'Grafo de Procedencia SQL AST y Radio de Impacto',
      nodes: {
        'ast-parser': { label: 'Parser SQL AST', role: 'Extracción de columnas SQLGlot/OpenLineage' },
        'lineage-graph': { label: 'Almacén DAG Columnas', role: 'Aristas finas col → col' },
        'blast-calc': { label: 'Motor Blast-Radius', role: 'Lista exacta de BI y ML afectados' },
        migrate: { label: 'Vista Expand-Contract', role: 'Alias dual sin romper consumidores' },
      },
    },
    tiers: {
      basic: {
        summary:
          'El linaje de tabla solo indica dependencias gruesas; el linaje de columna por AST sigue cada expresión hasta tableros y modelos ML exactos.',
        codeLines: [
          '-- SQL AST rastrea derivaciones exactas entre CTEs y vistas',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- linaje: raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- internal_note NO referenciada',
        ],
        challenge: {
          prompt:
            'Vas a borrar orders.internal_note, leída solo por 1 de 7 tablas derivadas. ¿Por qué el linaje de columna por AST supera al de tabla?',
          choices: {
            precision: 'Señala exactamente la única vista afectada en lugar de disparar 6 falsas alarmas a dashboards y ML',
            faster_sql: 'El linaje de columna acelera consultas ORDER BY',
            auto_fix: 'El linaje de columna borra automáticamente columnas sin uso',
          },
          successFeedback: '¡Exacto! Alta precisión acaba con la fatiga de alertas y permite limpiar esquemas con confianza.',
          hintFeedback: 'Elige orders.internal_note y alterna Solo tabla vs Columna SQL AST.',
        },
      },
      intermediate: {
        summary:
          'Los bots ruidosos a nivel de tabla provocan fatiga de alertas. Pasar a AST SQLGlot/OpenLineage devuelve 100% de precisión.',
        codeLines: [
          '-- Consultar grafo recursivo de procedencia de columnas',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            'Elimina fatiga de alertas: orders.internal_note generó 6 falsas alarmas (14% Precisión). Logra 100% Precision (0 False Alarms, SAFE).',
          successFeedback: '¡100% precisión quirúrgica! El AST aisló el único modelo afectado.',
          hintFeedback: 'Mantén orders.internal_note y elige Columna SQL AST.',
        },
      },
      advanced: {
        summary:
          'Para refactorizar una columna clave como orders.amount_usd, combina linaje AST con alias Expand-Contract para cero rupturas.',
        codeLines: [
          '-- Expand-Contract: exponer ambos nombres durante la transición',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- alias temporal hasta 0 lectores',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            'Refactor sin cortes Staff: renombrar orders.amount_usd (4 saltos) rompe 5 modelos. Logra 100% Precision, 0 Broken Jobs y SAFE.',
          successFeedback: '¡Refactor sin rupturas! SQL AST + Expand-Contract logran 100% precisión y 0 caídas.',
          hintFeedback: 'Mantén orders.amount_usd y 4 saltos; activa Columna SQL AST y Alias Expand-Contract.',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: 'SLAs de Frescura y Circuit Breakers',
    summary:
      'Observa medidores 3D disparar un Circuit Breaker de alto voltaje y desviar el serving ML a un Snapshot Last-Known-Good verificado.',
    params: {
      circuitBreakerOn: {
        label: 'Circuit Breaker',
        options: { 0: 'Desactivado (Solo alerta)', 1: 'Activado (Detener lote malo)' },
      },
      fallbackSnapshotOn: {
        label: 'Fallback LKG Snapshot',
        options: { 0: 'Ninguno (Caída dura)', 1: 'Fijar Last-Known-Good' },
      },
      nullRatePct: { label: '% Nulos (Máx 5%)' },
      rowDropPct: { label: '% Caída filas (Máx 20%)' },
      delayMins: { label: 'Retraso frescura (min)' },
    },
    architecture: {
      title: 'Observabilidad de Datos, SLAs y Circuit Breaker ML',
      nodes: {
        observer: { label: 'Telemetría de Lote', role: 'Mide nulos, volumen y frescura' },
        rules: { label: 'Umbrales Anomalía', role: 'Nulos <= 5% · Caída <= 20% · SLA <= 45m' },
        breaker: { label: 'Interruptor Breaker', role: 'Frena publicación antes de envenenar ML' },
        fallback: { label: 'Bypass LKG Snapshot', role: 'Mantiene 99.9% uptime con copia limpia' },
        serving: { label: 'Serving BI y ML', role: 'Predicciones online y KPIs protegidos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Alertar después de publicar datos malos llega tarde. Un Circuit Breaker evalúa calidad ANTES de promover y bloquea lotes dañinos.',
        codeLines: [
          '# Data Circuit Breaker protegiendo la promoción de features ML',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # ¡NO sobrescribir prod!',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            '¿Por qué combinar un Circuit Breaker con Last-Known-Good (LKG) supera a detener el pipeline sin fallback?',
          choices: {
            both: 'Evita envenenar predicciones ML y mantiene el servicio vivo al 99.9% con el último snapshot verificado',
            fix: 'LKG repara automáticamente bugs de esquema aguas arriba',
            faster: 'LKG hace innecesario monitorear la frescura',
          },
          successFeedback: '¡Exacto! Features verificados ligeramente antiguos vencen siempre a NaN corruptos o caídas 500.',
          hintFeedback: 'Compara Serving con Circuit Breaker ON alternando Fallback LKG OFF vs ON.',
        },
      },
      intermediate: {
        summary:
          'Las alertas pasivas dejan que 15% de nulos y 40% menos filas envenenen el modelo ML. Activa el Circuit Breaker para detener el lote.',
        codeLines: [
          '# Compuerta activa de calidad (Great Expectations / Soda / dbt)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# En error: mantener alias apuntando al snapshot Iceberg previo',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            'Frena el envenenamiento ML: 15% nulos y 40% caída dañaron el modelo. Activa el Breaker para PROTECTED y SAFE FALLBACK.',
          successFeedback: '¡Modelo ML protegido! El Breaker detuvo la anomalía y activó el snapshot LKG.',
          hintFeedback: 'Mantén Nulos >= 15% y Caída >= 40%; activa Circuit Breaker (Detener lote malo).',
        },
      },
      advanced: {
        summary:
          'Ante un triple incidente (20% nulos + 50% caída + 60m retraso), Breaker y Fallback LKG deben operar juntos para 99.9% uptime limpio.',
        codeLines: [
          '# Guardia integral de incidentes (Breaker + Alias LKG)',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            'Defensa Triple Incidente Staff: Bajo 20% nulos, 50% caída y 60m retraso, evita ML Poisoned Y Hard Outage (SAFE FALLBACK, Uptime >= 99%).',
          successFeedback: '¡Degradación elegante! Breaker + LKG mantuvieron ML protegido con 99.9% de uptime.',
          hintFeedback: 'Mantén 20% nulos, 50% caída y 60m; activa AMBOS: Circuit Breaker y Fijar Last-Known-Good.',
        },
      },
    },
  },
};
