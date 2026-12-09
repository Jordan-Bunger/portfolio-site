export default {
  'mapreduce-combiner-mechanics': {
    title: 'Mecánica de MapReduce y Combiner',
    summary:
      'Traza splits paralelos de Map, embudos Combiner locales y mallas bipartitas de shuffle en 3D — y detecta el clásico error de AVG no asociativo.',
    params: {
      combinerOn: {
        label: 'Combiner local',
        options: { 0: 'Desactivado (Shuffle crudo)', 1: 'Activado (Pre-agregación Map)' },
      },
      aggOp: {
        label: 'Álgebra de agregación',
        options: { 0: 'SUM / COUNT (Monoide seguro)', 1: 'AVG directo (¡Inseguro!)' },
      },
      numMappers: { label: 'Mappers paralelos' },
      numReducers: { label: 'Reducers paralelos' },
      uniqueKeys: { label: 'Claves distintas' },
    },
    architecture: {
      title: 'Arquitectura MapReduce de Splits, Combiner y Shuffle',
      nodes: {
        mappers: { label: 'Workers Map', role: 'Emisión paralela clave-valor' },
        combiner: { label: 'Combiner en Map', role: 'Pre-agregación local asociativa' },
        partitioner: { label: 'Particionador Hash', role: 'Ruteo determinista hash(key) % R' },
        shuffle: { label: 'Malla Shuffle Bipartita', role: 'Ordenamiento y transferencia en red' },
        reducers: { label: 'Workers Reduce', role: 'Fusión final y salida distribuida' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MapReduce reparte datos en Mappers paralelos, envía claves iguales al mismo Reducer vía hash(key) % R y usa Combiners locales para ahorrar red.',
        codeLines: [
          '# Map + Combiner asociativo (conteo / suma por región)',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # corre localmente en el nodo mapper',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            '¿Cuándo logra un Combiner en el lado Map la mayor reducción de bytes de shuffle en red?',
          choices: {
            lowcard: 'Cuando muchos registros por mapper comparten las mismas claves de baja cardinalidad (ej. 8 regiones en 4,800 filas)',
            unique: 'Cuando cada fila de entrada tiene un UUID globalmente único',
            sort: 'Solo cuando el número de reducers es igual a 1',
          },
          successFeedback: '¡Exacto! La alta repetición de claves colapsa miles de registros localmente antes de tocar la red.',
          hintFeedback: 'Compara Net Saved % con 8 frente a 32 claves distintas con el Combiner activado.',
        },
      },
      intermediate: {
        summary:
          'Sin Combiner cada par emitido cruza la red del clúster. La pre-agregación local reduce gigabytes crudos a compactos parciales.',
        codeLines: [
          '# reduceByKey en PySpark inyecta un Combiner local automáticamente',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# MAL:  rdd.groupByKey().mapValues(sum)   # mueve TODAS las filas',
          '# BIEN: rdd.reduceByKey(lambda a, b: a + b) # pre-agrega en Map',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            'Elimina el cuello de red: el shuffle crudo envía 375 KB desde 5 mappers. Logra >= 95% Net Saved y Total ms < 130 ms con resultado EXACT.',
          successFeedback: '¡Cuello de red resuelto! El Combiner ahorra 99% del tráfico y baja la latencia bajo 130 ms.',
          hintFeedback: 'Activa Combiner local manteniendo SUM / COUNT y >= 5 Mappers.',
        },
      },
      advanced: {
        summary:
          'Un Combiner solo es válido para monoides conmutativos y asociativos. Aplicar AVG() crudo corrompe medias ponderadas: combina tuplas (sum, count).',
        codeLines: [
          '# AVG distribuido SEGURO: combinar tuplas monoide (sum, count)',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# Media ponderada exacta con 99% menos tráfico de shuffle',
        ],
        challenge: {
          prompt:
            'Corrección Staff: AVG crudo está CORROMPIENDO la salida con 6 Mappers y 4 Reducers. Cambia a monoide seguro (EXACT y >= 98% Net Saved).',
          successFeedback: '¡Exactitud algebraica! El monoide (sum, count) combina 99% de ahorro en red con cero error matemático.',
          hintFeedback: 'Cambia Álgebra a SUM / COUNT (Monoide seguro) con Combiner activo, 6 Mappers y 4 Reducers.',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'DAGs Lógicos → Físicos en Spark',
    summary:
      'Observa Catalyst aplicar pushdown, fusionar operadores en una cápsula 3D Whole-Stage CodeGen, dividir stages y recuperar particiones por linaje.',
    params: {
      predicatePushdown: {
        label: 'Pushdown Catalyst',
        options: { 0: 'Desactivado (Filtro tardío)', 1: 'Activado (Pushdown + Poda)' },
      },
      wholeStageCodegen: {
        label: 'Motor de ejecución',
        options: { 0: 'Iterador Volcano (Sin fusión)', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: 'Exchanges anchos' },
      executorLoss: {
        label: 'Prueba de fallo',
        options: { 0: 'Clúster sano', 1: 'Simular caída de Executor' },
      },
      inputGb: { label: 'Tamaño dataset (GB)' },
    },
    architecture: {
      title: 'Optimizador Spark Catalyst y Motor DAG Tungsten',
      nodes: {
        'catalyst-parse': { label: 'Analizador Lógico', role: 'Resuelve columnas AST en Catálogo' },
        'catalyst-opt': { label: 'Optimizador Catalyst', role: 'Pushdown de predicados y poda' },
        'dag-sched': { label: 'DAGScheduler', role: 'Corta ShuffleStages en Exchanges' },
        codegen: { label: 'Whole-Stage CodeGen', role: 'Fusiona operadores en 1 bucle JIT' },
        executors: { label: 'TaskSet y Linaje', role: 'Ejecución + reintento determinista' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Las transformaciones de Spark son perezosas: construyen un DAG lógico hasta que una Acción dispara Catalyst y la ejecución física.',
        codeLines: [
          '# Transformaciones lazy construyen el DAG; .explain() inspecciona',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # Plan lógico -> físico',
        ],
        challenge: {
          prompt:
            '¿Por qué Spark evalúa las transformaciones de DataFrame de forma perezosa en vez de ejecutar .filter() y .select() inmediatamente?',
          choices: {
            holistic: 'Permite a Catalyst inspeccionar todo el árbol para empujar filtros a Parquet, podar columnas y fusionar bucles antes de leer un solo byte',
            memory: 'Python no puede ejecutar funciones hasta llamar collect()',
            shuffle: 'La evaluación perezosa impide que exista cualquier shuffle',
          },
          successFeedback: '¡Exacto! Ver el plan completo reduce 100 GB a 22 GB dentro de un único bucle JIT.',
          hintFeedback: 'Alterna Pushdown Catalyst y Whole-Stage CodeGen y compara Scan GB y Runtime.',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGen reemplaza millones de llamadas virtuales del iterador Volcano por un bucle compilado que mantiene registros en CPU.',
        codeLines: [
          '# Inspeccionar marcadores *(1) / *(2) de Whole-Stage CodeGen',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- Límite Stage',
          '#    +- *(1) HashAggregate(partial_sum)        # Fusionado',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            'Acelera el plan: Volcano + filtro tardío sobre 100 GB tarda 87s. Activa Pushdown + CodeGen para bajar Runtime < 22s.',
          successFeedback: '¡Plan optimizado! Pushdown recortó I/O a 22 GB y CodeGen fusionó 4 operadores en un bucle.',
          hintFeedback: 'Activa Pushdown Catalyst y Whole-Stage CodeGen (JIT).',
        },
      },
      advanced: {
        summary:
          'Como cada stage conserva su linaje determinista, perder un executor no reinicia el trabajo: Spark recalcula únicamente la partición perdida.',
        codeLines: [
          '# Ejecución tolerante a fallos con mínimos shuffle stages',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# Eliminar Exchanges redundantes reduce stages de 3 -> 2',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            'Resiliencia Staff: Incluso CON caída de Executor en 120 GB, optimiza el DAG (1 Exchange, Pushdown, CodeGen) para Runtime <= 20s.',
          successFeedback: '¡Resiliente y veloz! Incluso con caída a mitad de stage, el tiempo total queda bajo 20s.',
          hintFeedback: 'Mantén caída de Executor y >= 120 GB, pon Exchanges = 1 y activa Pushdown + CodeGen.',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: 'Stages Narrow vs. Wide Shuffle',
    summary:
      'Contrasta pipelines Narrow 1:1 con mallas Wide todos-a-todos en 3D, coalesce() vs. repartition() y la regla de 128 MB por partición.',
    params: {
      opMode: {
        label: 'Transformación',
        options: { 0: 'Narrow (filter / coalesce)', 1: 'Wide (groupBy / join)', 2: 'Wide (repartition total)' },
      },
      inputPartitions: { label: 'Particiones entrada' },
      shufflePartitions: { label: 'Particiones destino' },
      dataGb: { label: 'Volumen datos (GB)' },
    },
    architecture: {
      title: 'Topología Pipeline Narrow vs. Shuffle Wide',
      nodes: {
        'input-parts': { label: 'Particiones entrada', role: 'Splits paralelos iniciales' },
        'dep-graph': { label: 'Clasificador dep.', role: '1:1 Narrow vs M:N Wide' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: 'Spill a disco y fetch TCP' },
        'output-parts': { label: 'Particiones destino', role: 'Buckets equilibrados 128–256 MB' },
        sink: { label: 'Salida de Stage', role: 'Siguiente stage o escritura Parquet' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Las transformaciones Narrow (map, filter, coalesce) operan localmente con cero red; las Wide (groupBy, join, repartition) exigen shuffle total.',
        codeLines: [
          '# Narrow queda en Stage 1; groupBy dispara un Shuffle Wide',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# Reducir 16 -> 8 particiones SIN shuffle: usa coalesce(8)',
          'shrunk = narrow.coalesce(8)            # Narrow (0 GB shuffle)',
          'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            '¿Por qué coalesce(8) es mucho más rápido que repartition(8) al bajar de 16 a 8 particiones?',
          choices: {
            noshuffle: 'coalesce() fusiona particiones locales por dependencia Narrow (0 GB shuffle), mientras repartition() ejecuta un shuffle Wide completo',
            compress: 'coalesce() desactiva la compresión Parquet',
            driver: 'repartition() pasa todo el dataset por la JVM del driver',
          },
          successFeedback: '¡Exacto! Usa coalesce() para reducir particiones y repartition() solo para aumentar o rebalancear sesgo.',
          hintFeedback: 'Alterna entre Narrow y Wide (repartition total) y observa Shuffle GB.',
        },
      },
      intermediate: {
        summary:
          'Llamar repartition() innecesariamente es una causa frecuente de facturas cloud elevadas cuando bastaba un coalesce() local.',
        codeLines: [
          '# Sustituir repartition() costoso al reducir particiones',
          '# ANTES:   df.repartition(8).write.parquet(path)  # ¡8 GB shuffle!',
          '# DESPUÉS: df.coalesce(8).write.parquet(path)     # ¡0 GB shuffle!',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# Reduce stages de 2 -> 1 y elimina 100% de tráfico en red',
        ],
        challenge: {
          prompt:
            'Fuga de factura cloud: repartition(8) mueve 8 GB por 128 aristas. Baja Shuffle GB a 0 GB y Stages a 1 con Volumen >= 8 GB.',
          successFeedback: '¡Cero shuffle! Narrow coalesce() elimina 8 GB de red en una sola stage.',
          hintFeedback: 'Cambia Transformación a Narrow (filter / coalesce) con Volumen >= 8 GB.',
        },
      },
      advanced: {
        summary:
          'El valor por defecto 200 de Spark genera demasiadas tareas diminutas para 4 GB y muy pocas para 1 TB. Apunta a 128–256 MB por partición.',
        codeLines: [
          '# Ajustar particiones de shuffle al punto dulce 128–256 MB',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# Evita 64+ micro-tareas o particiones gigantes con spill',
        ],
        challenge: {
          prompt:
            'Ajuste Staff: En Wide groupBy de 4 GB, 64 particiones crean fragmentos TOO TINY. Logra Sizing = OPTIMAL (128–256 MB) y Runtime < 6.0s.',
          successFeedback: '¡Punto dulce logrado! 16–32 particiones dan tareas balanceadas de 128–256 MB.',
          hintFeedback: 'Mantén Wide (groupBy / join) y 4 GB; ajusta Particiones destino a 16, 24 o 32.',
        },
      },
    },
  },
  'data-skew-salting': {
    title: 'Sesgo de Datos (Skew) y Salting',
    summary:
      'Observa cómo una clave caliente crea un pico straggler en 8 carriles 3D y elimina la latencia de cola con Salting o AQE Skew Split.',
    params: {
      skewPct: { label: '% Clave caliente' },
      saltFactor: { label: 'Buckets de Salt' },
      aqeSkewSplit: {
        label: 'AQE Skew Split',
        options: { 0: 'Desactivado', 1: 'Activado (Auto-Split)' },
      },
      totalRowsM: { label: 'Filas totales (M)' },
    },
    architecture: {
      title: 'Detección de Skew, Salting Compuesto y AQE Split',
      nodes: {
        sampler: { label: 'Perfilador de Skew', role: 'Detecta claves ballena / NULL' },
        salter: { label: 'Salt / Divisor AQE', role: 'Añade rand(0..K-1) o divide sub-tareas' },
        executors: { label: 'Pool 8 Carriles', role: 'Ejecución paralela balanceada' },
        desalt: { label: 'De-Salter Stage 2', role: 'Quita salt y consolida totales' },
        output: { label: 'Salida Balanceada', role: 'Elimina bloqueos al 99%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Una stage es tan lenta como su tarea más lenta. Si el 75% de filas comparte una clave caliente, un executor se ahoga mientras 7 quedan ociosos.',
        codeLines: [
          '# Clásico atasco al 99% causado por clave caliente NULL/bot',
          'from pyspark.sql import functions as F',
          '# Paso 1: añadir salt aleatorio (0..7) para suma parcial paralela',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            '¿Por qué un trabajo Spark atascado en "199 / 200 tareas" casi nunca acelera al añadir más executors al clúster?',
          choices: {
            single: 'Todas las filas de la clave caliente caen en UNA sola partición atendida por UNA tarea; los nodos extra quedan ociosos hasta aplicar salting o split',
            driver: 'Añadir executors desactiva Catalyst',
            network: 'Spark solo usa 1 executor en el último 10% del trabajo',
          },
          successFeedback: '¡Exacto! Más hardware ante skew solo compra CPU ociosa; debes dividir la partición caliente.',
          hintFeedback: 'Observa Cluster Idle % y Task #0 con 75% clave caliente y Salt = 1.',
        },
      },
      intermediate: {
        summary:
          'El salting compuesto reparte la clave caliente en K buckets en Stage 1 y consolida los K parciales en una tiny Stage 2.',
        codeLines: [
          '# Salted Join: saltear hechos (0..7) Y explotar dimensión 8x',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# Cada partición caliente encoge 8x sin OOM ni straggler',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Destruye el straggler: 80% clave caliente genera > 32x Skew y 85% Idle. Logra con Salt Buckets (AQE OFF) BALANCED (Skew <= 1.2x, <= 12s).',
          successFeedback: '¡Straggler demolido! 8 buckets de salt bajan la stage de ~48s a ~9s.',
          hintFeedback: 'Mantén Clave caliente >= 80% y AQE OFF; sube Buckets de Salt a 8.',
        },
      },
      advanced: {
        summary:
          'Spark 3+ AQE analiza estadísticas reales de shuffle en ejecución y divide automáticamente particiones sesgadas sin reescribir SQL.',
        codeLines: [
          '# Activar división automática de skew en tiempo de ejecución (AQE)',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# Divide particiones ballena en vivo sin código de salting',
        ],
        challenge: {
          prompt:
            'Mitigación Staff: Con 85% clave caliente y 60M filas, logra BALANCED (Skew <= 1.2x, Idle <= 5%) y Stage Sec <= 15s.',
          successFeedback: '¡Clúster de 8 carriles equilibrado! 0% ocio incluso bajo 85% de sesgo.',
          hintFeedback: 'Pon Buckets de Salt = 8 (y/o AQE Skew Split) con Clave >= 85% y Filas >= 60M.',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: 'Broadcast vs. Sort-Merge Joins',
    summary:
      'Observa un Driver Beacon 3D emitir tablas hash sin shuffle de hechos (BHJ), detecta límites OOM del Driver y compara con Sort-Merge Join.',
    params: {
      joinStrategy: {
        label: 'Estrategia Join',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: 'Tabla pequeña (MB)' },
      largeTableGb: { label: 'Hechos grandes (GB)' },
      numExecutors: { label: 'Executors' },
      driverMemMb: { label: 'RAM Driver (MB)' },
    },
    architecture: {
      title: 'Arquitectura Distribuida Broadcast Hash vs. Sort-Merge',
      nodes: {
        planner: { label: 'Planificador Join', role: 'Compara tamaño vs umbral broadcast' },
        driver: { label: 'Broadcast Driver', role: 'Recolecta y distribuye hash map' },
        shuffle: { label: 'Shuffle Todos-a-Todos', role: 'Particiona ambas tablas (SMJ)' },
        executors: { label: 'Pool Executors', role: 'Probe local O sort-merge externo' },
        output: { label: 'Flujo Unido', role: 'BHJ sin shuffle o SMJ petabyte' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Join envía una dimensión pequeña (< 10–100 MB) a cada executor para evitar mover la enorme tabla de hechos por la red.',
        codeLines: [
          '# Hint broadcast evita mover 120 GB de hechos por la red',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25 MB enviados a executors',
          '    on="product_sk", how="inner"',
          ')  # ¡0 GB de shuffle de hechos!',
        ],
        challenge: {
          prompt:
            'Al unir 80 GB de hechos con 25 MB de dimensión, ¿por qué Broadcast Hash Join es ~4× más rápido que Sort-Merge Join?',
          choices: {
            noshuffle: 'BHJ evita totalmente el shuffle y ordenamiento de los 80 GB; cada executor consulta una copia local en memoria de los 25 MB',
            skip: 'BHJ omite leer filas de los 80 GB de hechos',
            gpu: 'BHJ corre exclusivamente en GPU',
          },
          successFeedback: '¡Exacto! Evitar un shuffle + sort de 80 GB es la mayor palanca de optimización en SQL distribuido.',
          hintFeedback: 'Compara Net Transfer y Runtime entre BHJ y SMJ con 25 MB.',
        },
      },
      intermediate: {
        summary:
          'Sin estadísticas actualizadas, Spark recurre a Sort-Merge Join incluso con 30 MB, moviendo 120 GB innecesariamente.',
        codeLines: [
          '# Ajustar autoBroadcastJoinThreshold o usar F.broadcast()',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# El tráfico de red cae de 120 GB -> 0.23 GB',
          'result.show()',
        ],
        challenge: {
          prompt:
            'Elimina el shuffle innecesario: 30 MB disparó un SMJ de 120 GB (~79s). Baja Net Transfer < 1 GB y Runtime < 22s sin OOM.',
          successFeedback: '¡120 GB de shuffle eliminados! BHJ termina en ~19.8s con solo 0.23 GB.',
          hintFeedback: 'Cambia a Broadcast Hash (BHJ) manteniendo Hechos >= 120 GB y Tabla pequeña = 30 MB.',
        },
      },
      advanced: {
        summary:
          'Forzar F.broadcast() sobre 260 MB (~650 MB en heap JVM) tumba un Driver de 512 MB con OOM. Usa SMJ o escala la RAM del Driver.',
        codeLines: [
          '# Evitar OOM del Driver al forzar broadcast en tablas grandes',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB RAM en Driver',
          '# Opción A: quitar hint -> Sort-Merge Join escalable (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# Opción B: escalar RAM del Driver >= 1024 MB',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Incidente Staff: BHJ forzado en 260 MB tumbó el Driver de 512 MB. Logra SAFE y Optimal = YES con >= 260 MB y >= 100 GB.',
          successFeedback: '¡Incidente resuelto! Cambiar a SMJ o subir el Driver a 1024 MB restaura ejecución óptima y segura.',
          hintFeedback: 'Cambia a Sort-Merge Join (SMJ) O sube RAM Driver a 1024 MB.',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: 'Spill a Disco, Memoria Unificada y AQE',
    summary:
      'Inspecciona el Tanque de Memoria Unificada 3D, observa derrames a NVMe y activa Adaptive Query Execution para fusionar particiones y cambiar joins en vivo.',
    params: {
      executorHeapGb: { label: 'Heap Executor (GB)' },
      storageCachePct: { label: '% Caché fija' },
      shuffleDataGb: { label: 'Volumen Shuffle (GB)' },
      aqeCoalesce: {
        label: 'AQE Coalesce',
        options: { 0: 'Desactivado (200 fijas)', 1: 'Activado (Tamaño en vivo)' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE Dynamic BHJ',
        options: { 0: 'Plan SMJ estático', 1: 'En vivo SMJ → BHJ' },
      },
    },
    architecture: {
      title: 'Memoria Unificada, Spill Externo y Bucle AQE',
      nodes: {
        'unified-mem': { label: 'Pool Memoria Unificada', role: 'Frontera dinámica Ejecución ↔ Caché' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Búfers de orden/agregación en RAM' },
        'spill-disk': { label: 'Disco Spill NVMe', role: 'Ordenamiento externo ante desborde' },
        'aqe-ctrl': { label: 'Planificador AQE', role: 'Coalesce y cambio SMJ → BHJ' },
        output: { label: 'Salida Equilibrada', role: 'Cero spill y bajo GC' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark comparte un Pool Unificado entre Ejecución (shuffles/sorts) y Almacenamiento (.cache()). Si Ejecución rebosa, derrama corridas ordenadas a disco.',
        codeLines: [
          '# Libera cachés innecesarias para dar RAM plena a Ejecución',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # consume memoria de Storage',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # devuelve RAM a Ejecución',
          '# Previene spills evitables en UnsafeExternalSorter',
        ],
        challenge: {
          prompt:
            '¿Por qué abusar de .cache() en DataFrames intermedios puede volver MÁS LENTO un join de Spark?',
          choices: {
            starve: 'La caché fija reduce la memoria de Ejecución en el Pool Unificado, obligando a shuffles y sorts a derramar a disco y disparando pausas GC',
            disk: '.cache() desactiva la lectura columnar Parquet',
            single: '.cache() limita las siguientes stages a 1 hilo',
          },
          successFeedback: '¡Exacto! Cachea solo DataFrames reutilizados varias veces y llama .unpersist() apenas termines.',
          hintFeedback: 'Sube % Caché fija de 10% a 70% y observa dispararse Disk Spill.',
        },
      },
      intermediate: {
        summary:
          'Adaptive Query Execution (AQE) reoptimiza planes entre stages con bytes reales, fusionando 200 tareas diminutas y bajando SMJ a BHJ.',
        codeLines: [
          '# Activar Spark 3+ Adaptive Query Execution (AQE) completo',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# Elimina adivinanzas manuales de particiones y spills',
        ],
        challenge: {
          prompt:
            'Detén el Spill: 60% caché + SMJ estático en 12 GB derraman 8.9 GB. Logra Disk Spill = 0 GB y OPTIMAL (Shuffle >= 16 GB, Heap <= 16 GB).',
          successFeedback: '¡Stage OPTIMAL sin spill! Liberar caché y activar AQE eliminaron los 8.9 GB de NVMe.',
          hintFeedback: 'Baja % Caché fija a 10–20% y activa AQE Coalesce + AQE Dynamic BHJ.',
        },
      },
      advanced: {
        summary:
          'Con shuffles de 24+ GB, equilibrar Heap, unpersist() y AQE Dynamic Broadcast evita derrames de minutos manteniendo bajo costo.',
        codeLines: [
          '# Ajuste de memoria + AQE para shuffles pesados de 24 GB+',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# 0 GB spill + particiones coalescidas + tiempo < 10s',
        ],
        challenge: {
          prompt:
            'Tuning Staff: Con Shuffle >= 24 GB y Heap <= 20 GB, logra Disk Spill = 0 GB, OPTIMAL y Runtime <= 8.0s.',
          successFeedback: '¡Ajuste Staff impecable! 0 GB spill y ~6.7s sobre un heap eficiente de 20 GB.',
          hintFeedback: 'Configura Heap = 20 GB, Caché = 10% y activa AQE Coalesce + AQE Dynamic BHJ con Shuffle >= 24 GB.',
        },
      },
    },
  },
};
