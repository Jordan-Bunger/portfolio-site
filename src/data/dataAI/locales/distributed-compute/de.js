export default {
  'mapreduce-combiner-mechanics': {
    title: 'MapReduce & Combiner-Mechanik',
    summary:
      'Verfolge parallele Map-Splits, lokale Combiner-Trichter und bipartite Shuffle-Netze in 3D — und erkenne den nicht-assoziativen AVG-Combiner-Bug.',
    params: {
      combinerOn: {
        label: 'Lokaler Combiner',
        options: { 0: 'Aus (Roh-Shuffle)', 1: 'An (Map-Voraggregation)' },
      },
      aggOp: {
        label: 'Aggregationsalgebra',
        options: { 0: 'SUM / COUNT (Sicherer Monoid)', 1: 'Rohes AVG (Unsicher!)' },
      },
      numMappers: { label: 'Parallele Mapper' },
      numReducers: { label: 'Parallele Reducer' },
      uniqueKeys: { label: 'Eindeutige Schlüssel' },
    },
    architecture: {
      title: 'MapReduce Split-, Combiner- & Shuffle-Architektur',
      nodes: {
        mappers: { label: 'Map-Split-Worker', role: 'Parallele Schlüssel-Wert-Ausgabe' },
        combiner: { label: 'Map-Side-Combiner', role: 'Assoziative lokale Voraggregation' },
        partitioner: { label: 'Hash-Partitionierer', role: 'Deterministisches hash(key) % R' },
        shuffle: { label: 'Bipartites Shuffle-Netz', role: 'Sortierung & Transfer über Knoten' },
        reducers: { label: 'Reducer-Worker', role: 'Endgültiges Merge & verteilte Ausgabe' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MapReduce verteilt Datensätze auf parallele Mapper, lenkt gleiche Schlüssel per hash(key) % R an denselben Reducer und spart mit lokalen Combinern Netzwerklast.',
        codeLines: [
          '# Map + assoziativer Combiner (Wort-/Umsatzzählung)',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # läuft lokal auf dem Mapper-Knoten',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            'Wann erzielt ein Map-Side-Combiner die größte Einsparung an Netzwerk-Shuffle-Bytes?',
          choices: {
            lowcard: 'Wenn viele Zeilen je Mapper dieselben Schlüssel geringer Kardinalität teilen (z. B. 8 Regionen über 4.800 Zeilen)',
            unique: 'Wenn jede einzelne Eingabezeile eine weltweit eindeutige UUID besitzt',
            sort: 'Nur wenn genau 1 Reducer verwendet wird',
          },
          successFeedback: 'Genau richtig! Hohe Schlüsselwiederholung verdichtet tausende Zeilen lokal vor dem Netzwerktransfer.',
          hintFeedback: 'Vergleiche Net Saved % bei 8 vs. 32 eindeutigen Schlüsseln mit aktiviertem Combiner.',
        },
      },
      intermediate: {
        summary:
          'Ohne Combiner wandert jedes ausgegebene Paar über das Netzwerk. Lokale Voraggregation komprimiert Gigabytes Rohdaten in kompakte Teilsummen.',
        codeLines: [
          '# PySpark reduceByKey injiziert automatisch einen Map-Side-Combiner!',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# SCHLECHT: rdd.groupByKey().mapValues(sum)   # shuffelt ALLE Rohzeilen',
          '# GUT:      rdd.reduceByKey(lambda a, b: a + b) # Voraggregation',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            'Shuffle-Engpass beheben: Roh-Shuffle sendet 375 KB über 5 Mapper! Erreiche >= 95% Net Saved und Total ms < 130 ms bei EXAKTEM Ergebnis.',
          successFeedback: 'Netzwerkengpass beseitigt! Der Combiner spart 99% Shuffle-Bytes und drückt die Latenz unter 130 ms.',
          hintFeedback: 'Aktiviere Lokaler Combiner (Map-Voraggregation) bei SUM / COUNT und >= 5 Mappern.',
        },
      },
      advanced: {
        summary:
          'Ein Combiner ist nur für kommutative und assoziative Monoide gültig. Rohes AVG() verfälscht gewichtete Mittel — kombiniere stattdessen (sum, count)-Tupel.',
        codeLines: [
          '# SICHERES verteiltes AVG: (sum, count)-Monoid-Tupel kombinieren!',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# Exaktes gewichtetes Mittel mit 99% weniger Shuffle!',
        ],
        challenge: {
          prompt:
            'Staff-Korrektheit: Rohes AVG verfälscht das Ergebnis über 6 Mapper & 4 Reducer! Wechsle zu einem sicheren Monoid (EXACT & >= 98% Net Saved).',
          successFeedback: 'Algebraisch exakt! Ein (sum, count)-Monoid liefert 99% Shuffle-Ersparnis ohne Rechenfehler.',
          hintFeedback: 'Stelle Aggregationsalgebra auf SUM / COUNT (Sicherer Monoid) bei Combiner AN, 6 Mappern und 4 Reducern.',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'Spark Logische → Physische DAGs',
    summary:
      'Beobachte Catalyst-Pushdown, verschmolzene 3D Whole-Stage-CodeGen-Kapseln, Shuffle-Stage-Grenzen und Lineage-Fehlerwiederherstellung.',
    params: {
      predicatePushdown: {
        label: 'Catalyst-Pushdown',
        options: { 0: 'Aus (Später Filter)', 1: 'An (Pushdown + Pruning)' },
      },
      wholeStageCodegen: {
        label: 'Ausführungs-Engine',
        options: { 0: 'Volcano-Iterator (Unverschmolzen)', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: 'Wide-Exchanges' },
      executorLoss: {
        label: 'Knotenausfall-Test',
        options: { 0: 'Gesunder Cluster', 1: 'Executor-Ausfall simulieren' },
      },
      inputGb: { label: 'Datensatzgröße (GB)' },
    },
    architecture: {
      title: 'Spark Catalyst-Optimierer & Tungsten-DAG-Engine',
      nodes: {
        'catalyst-parse': { label: 'Logischer Analyzer', role: 'AST-Spalten im Katalog auflösen' },
        'catalyst-opt': { label: 'Catalyst-Optimierer', role: 'Predicate-Pushdown & Spalten-Pruning' },
        'dag-sched': { label: 'DAGScheduler', role: 'Trennt ShuffleStages an Wide-Exchanges' },
        codegen: { label: 'Whole-Stage CodeGen', role: 'Verschmilzt Stage-Ops in 1 enge Schleife' },
        executors: { label: 'TaskSet & Lineage', role: 'Tasks + deterministisches Fault-Replay' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark-Transformationen sind lazy und bauen erst einen logischen DAG, bis eine Action Catalyst-Optimierung und physische Ausführung auslöst.',
        codeLines: [
          '# Lazy-Transformationen bauen den Plan; .explain() zeigt den DAG',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # Logischen -> Physischen DAG prüfen',
        ],
        challenge: {
          prompt:
            'Warum wertet Spark DataFrame-Transformationen lazy aus, statt .filter() und .select() sofort Zeile für Zeile auszuführen?',
          choices: {
            holistic: 'Lazy Evaluation erlaubt Catalyst, Filter in Parquet-Scans zu drücken, Spalten zu beschneiden und Schleifen zu verschmelzen, bevor ein Byte gelesen wird',
            memory: 'Python kann Funktionen erst bei collect() ausführen',
            shuffle: 'Lazy Evaluation verhindert grundsätzlich jeden Shuffle',
          },
          successFeedback: 'Genau! Die Gesamtsicht reduziert 100 GB auf 22 GB und verschmilzt Operatoren in eine Bytecode-Schleife.',
          hintFeedback: 'Schalte Catalyst-Pushdown und Whole-Stage CodeGen um und vergleiche Scan GB und Runtime.',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGen ersetzt virtuelle Volcano-Aufrufe durch eine generierte enge Schleife, die Zwischenwerte direkt in CPU-Registern hält.',
        codeLines: [
          '# *(1) / *(2) Whole-Stage CodeGen-Marker im EXPLAIN prüfen',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- Stage-Grenze!',
          '#    +- *(1) HashAggregate(partial_sum)        # Verschmolzen',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            'Plan beschleunigen: Volcano + später Filter auf 100 GB dauert 87s! Aktiviere Pushdown + CodeGen für Runtime < 22s.',
          successFeedback: 'Turboschneller Plan! Pushdown drückt I/O auf 22 GB und CodeGen fusioniert 4 Operatoren.',
          hintFeedback: 'Aktiviere Catalyst-Pushdown und Whole-Stage CodeGen (JIT).',
        },
      },
      advanced: {
        summary:
          'Dank deterministischer Lineage startet ein Executor-Ausfall nicht den gesamten Job neu — Spark berechnet gezielt nur die verlorene Partition neu.',
        codeLines: [
          '# Fehlertolerante Ausführung mit minimalen Shuffle-Stages',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# Redundante Wide-Exchanges entfernen -> Stages 3 -> 2',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            'Staff-Resilienz: Halte TROTZ simuliertem Executor-Ausfall auf 120 GB die Gesamt-Runtime inkl. Replay <= 20s (1 Wide-Exchange, Pushdown, CodeGen)!',
          successFeedback: 'Schnell & robust! Selbst mit Knotenausfall bleibt die Gesamtlaufzeit unter 20s.',
          hintFeedback: 'Behalte Executor-Ausfall & >= 120 GB bei, setze Wide-Exchanges = 1 und aktiviere Pushdown + CodeGen.',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: 'Narrow vs. Wide Shuffle-Stages',
    summary:
      'Vergleiche 1:1-Narrow-Pipelines mit All-to-All-Wide-Shuffle-Gittern in 3D, coalesce() vs. repartition() und die 128-MB-Partitionsregel.',
    params: {
      opMode: {
        label: 'Transformation',
        options: { 0: 'Narrow (filter / coalesce)', 1: 'Wide (groupBy / join)', 2: 'Wide (repartition voll)' },
      },
      inputPartitions: { label: 'Eingabe-Partitionen' },
      shufflePartitions: { label: 'Ziel-Partitionen' },
      dataGb: { label: 'Datenvolumen (GB)' },
    },
    architecture: {
      title: 'Narrow-Pipeline vs. Wide All-to-All Shuffle-Topologie',
      nodes: {
        'input-parts': { label: 'Eingabe-Partitionen', role: 'Parallele Daten-Splits' },
        'dep-graph': { label: 'Abhängigkeitsprüfer', role: '1:1 Narrow vs. M:N Wide-Grenze' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: 'Disk-Spill + Netzwerk-Fetch' },
        'output-parts': { label: 'Ziel-Partitionen', role: 'Ausgewogene 128–256-MB-Buckets' },
        sink: { label: 'Stage-Senke', role: 'Folge-Stage oder Parquet-Write' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Narrow-Ops (map, filter, coalesce) laufen ohne Netzwerkverkehr lokal. Wide-Ops (groupBy, join, repartition) erzwingen einen All-to-All-Shuffle.',
        codeLines: [
          '# Narrow bleibt in Stage 1; groupBy startet einen Wide-Shuffle!',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# 16 -> 8 Partitionen OHNE Shuffle verkleinern: coalesce(8)!',
          'shrunk = narrow.coalesce(8)            # Narrow (0 GB Shuffle)',
          'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            'Warum ist coalesce(8) beim Reduzieren von 16 auf 8 Partitionen dramatisch schneller als repartition(8)?',
          choices: {
            noshuffle: 'coalesce() fasst lokale Partitionen per Narrow-Abhängigkeit zusammen (0 GB Shuffle), während repartition() voll über das Netzwerk shuffelt',
            compress: 'coalesce() schaltet Parquet-Kompression aus',
            driver: 'repartition() kopiert alle Daten über den Driver',
          },
          successFeedback: 'Volltreffer! Nutze coalesce() zum Verkleinern und repartition() nur zum Vergrößern oder Neuverteilen von Skew.',
          hintFeedback: 'Wechsle zwischen Narrow (filter / coalesce) und Wide (repartition voll) und prüfe Shuffle GB.',
        },
      },
      intermediate: {
        summary:
          'Unnötige repartition()-Aufrufe zählen zu den größten Cloud-Kostentreibern in Spark-Jobs, wenn ein lokales coalesce() genügt hätte.',
        codeLines: [
          '# Teures repartition() beim Verkleinern ersetzen',
          '# VORHER: df.repartition(8).write.parquet(path)  # 8 GB Shuffle!',
          '# DANACH: df.coalesce(8).write.parquet(path)     # 0 GB Shuffle!',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# Senkt Stages von 2 -> 1 und spart 100% Netzwerk-I/O',
        ],
        challenge: {
          prompt:
            'Cloud-Leck schließen: repartition(8) auf 8 GB shuffelt 8 GB über 128 Kanten! Senke Shuffle GB auf 0 GB und Stages auf 1 bei >= 8 GB.',
          successFeedback: 'Null Shuffle! Narrow coalesce() eliminiert 8 GB Netzwerklast in einer einzigen Stage.',
          hintFeedback: 'Wähle Narrow (filter / coalesce) bei Datenvolumen >= 8 GB.',
        },
      },
      advanced: {
        summary:
          'Sparks Standardwert 200 Shuffle-Partitionen ist für 4 GB viel zu kleinteilig und für 1 TB zu grob. Zielgröße: 128–256 MB je Partition.',
        codeLines: [
          '# Shuffle-Partitionen auf den 128–256-MB-Sweet-Spot abstimmen',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# Vermeidet 64+ Mini-Tasks oder 1-GB+-Spills',
        ],
        challenge: {
          prompt:
            'Staff-Tuning: Auf einem 4-GB-Wide-groupBy erzeugen 64 Ziel-Partitionen zu winzige 64-MB-Tasks! Erreiche OPTIMAL (128–256 MB) und Runtime < 6.0s.',
          successFeedback: 'Sweet Spot getroffen! 16–32 Partitionen ergeben ausgewogene 128–256-MB-Tasks mit geringer Latenz.',
          hintFeedback: 'Behalte Wide (groupBy / join) & 4 GB bei und senke Ziel-Partitionen auf 16, 24 oder 32.',
        },
      },
    },
  },
  'data-skew-salting': {
    title: 'Data Skew & Salting-Strategien',
    summary:
      'Sieh wie ein Hot Key auf 8 3D-Executor-Bahnen einen Straggler-Turm auftürmt und zerschlage die Tail-Latenz per Key-Salting oder AQE Skew Split.',
    params: {
      skewPct: { label: 'Hot-Key-Anteil %' },
      saltFactor: { label: 'Salt-Buckets' },
      aqeSkewSplit: {
        label: 'AQE Skew Split',
        options: { 0: 'Aus', 1: 'An (Auto-Split)' },
      },
      totalRowsM: { label: 'Gesamtzeilen (Mio.)' },
    },
    architecture: {
      title: 'Hot-Key-Erkennung, Salting & AQE-Split-Pipeline',
      nodes: {
        sampler: { label: 'Key-Skew-Profiler', role: 'Erkennt Zipfian-Whale/NULL-Schlüssel' },
        salter: { label: 'Salt / AQE-Splitter', role: 'Hängt rand(0..K-1) an oder teilt Sub-Tasks' },
        executors: { label: '8-Spur-Executor-Pool', role: 'Ausgewogene parallele Ausführung' },
        desalt: { label: 'Stage-2 De-Salter', role: 'Entfernt Salt & summiert Teilergebnisse' },
        output: { label: 'Ausgewogenes Ergebnis', role: 'Beendet 99%-Fortschritts-Hänger' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Eine verteilte Stage ist nur so schnell wie ihr langsamster Task. Bei 75% Hot-Key-Anteil hängt ein Executor fest, während 7 andere bei 99% warten.',
        codeLines: [
          '# Klassischer 99%-Spark-Hänger durch NULL/Whale-Hot-Key',
          'from pyspark.sql import functions as F',
          '# Schritt 1: Zufälliges Salt (0..7) für parallele Teilsumme',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            'Warum wird ein bei „199 / 200 Tasks“ hängender Spark-Job fast nie schneller, wenn man einfach mehr Executor-Knoten hinzufügt?',
          choices: {
            single: 'Alle Zeilen des Hot Keys landen in EINER Partition auf EINEM Task — zusätzliche Knoten bleiben untätig bis die Partition gesaltet oder geteilt wird',
            driver: 'Mehr Executoren deaktivieren Catalyst',
            network: 'Spark nutzt für die letzten 10% immer nur 1 Executor',
          },
          successFeedback: 'Genau! Mehr Hardware kauft bei Skew nur mehr Leerlauf — spalte die Hot-Partition per Salting oder AQE.',
          hintFeedback: 'Beobachte Cluster Idle % und Task #0 bei 75% Hot Key und Salt-Buckets = 1.',
        },
      },
      intermediate: {
        summary:
          'Composite Key Salting verteilt den Hot Key in Stage 1 auf K Buckets und entfernt das Salt in einem winzigen Stage-2-Roll-Up.',
        codeLines: [
          '# Salted Join: Hot-Fakten salten (0..7) UND kleine Dim 8x explodieren',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# Jede Hot-Partition schrumpft um 8x ohne OOM oder Straggler!',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Straggler zerschlagen: 80% Hot Key verursacht > 32x Skew und 85% Leerlauf! Erreiche mit Salt-Buckets (AQE AUS) BALANCED (Skew <= 1.2x, <= 12s).',
          successFeedback: 'Straggler zerschlagen! 8 Salt-Buckets senken die Stage-Zeit von ~48s auf ~9s.',
          hintFeedback: 'Belasse Hot Key >= 80% und AQE AUS, stelle Salt-Buckets auf 8.',
        },
      },
      advanced: {
        summary:
          'Spark 3+ AQE erkennt schiefe Shuffle-Partitionen zur Laufzeit und zerlegt sie automatisch in ausgewogene Sub-Tasks ohne manuellen Salting-Code.',
        codeLines: [
          '# Automatisches Laufzeit-Skew-Splitting in Spark 3+ AQE aktivieren',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# Spaltet Whale-Partitionen ohne SQL-Umbau zur Laufzeit',
        ],
        challenge: {
          prompt:
            'Staff Skew-Abwehr: Erreiche bei 85% Hot Key und 60M Zeilen BALANCED (Skew <= 1.2x, Idle <= 5%) und Stage Sec <= 15s.',
          successFeedback: 'Perfekt balancierte 8 Bahnen! 0% Leerlauf selbst bei extremem 85%-Skew.',
          hintFeedback: 'Stelle Salt-Buckets = 8 (und/oder AQE Skew Split) bei >= 85% Hot Key und >= 60M Zeilen ein.',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: 'Broadcast vs. Sort-Merge Joins',
    summary:
      'Sieh wie ein 3D-Driver-Beacon eine Hash-Tabelle ohne Fakten-Shuffle an Executoren sendet (BHJ), erkenne Driver-OOM-Grenzen und vergleiche SMJ.',
    params: {
      joinStrategy: {
        label: 'Join-Strategie',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: 'Kleine Tabelle (MB)' },
      largeTableGb: { label: 'Große Fakten (GB)' },
      numExecutors: { label: 'Executoren' },
      driverMemMb: { label: 'Driver-RAM (MB)' },
    },
    architecture: {
      title: 'Verteilte Broadcast-Hash- vs. Sort-Merge-Join-Architektur',
      nodes: {
        planner: { label: 'Join-Planer', role: 'Vergleicht Größe mit Broadcast-Schwelle' },
        driver: { label: 'Driver-Broadcast', role: 'Sammelt & verteilt Read-Only-Hash-Map' },
        shuffle: { label: 'All-to-All Shuffle', role: 'Hash-partitioniert beide Tabellen (SMJ)' },
        executors: { label: 'Executor-Pool', role: 'Lokaler Hash-Probe ODER External Sort-Merge' },
        output: { label: 'Join-Strom', role: 'Shuffle-freier BHJ oder Petabyte-SMJ' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Join sendet eine kleine Dimension (< 10–100 MB) an jeden Executor, sodass die große Faktentabelle niemals über das Netzwerk shuffelt.',
        codeLines: [
          '# Expliziter Broadcast-Hint vermeidet 120-GB-Fakten-Shuffle',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25-MB-Dim an alle Executoren',
          '    on="product_sk", how="inner"',
          ')  # 0 GB Faktentabellen-Shuffle!',
        ],
        challenge: {
          prompt:
            'Warum ist Broadcast Hash Join beim Join von 80 GB Fakten und 25 MB Dimension ~4× schneller als Sort-Merge Join?',
          choices: {
            noshuffle: 'BHJ vermeidet Shuffle und Sortierung der 80-GB-Faktentabelle komplett; jeder Executor prüft lokal gegen die 25-MB-Kopie im RAM',
            skip: 'BHJ überspringt Zeilen in der 80-GB-Faktentabelle',
            gpu: 'BHJ läuft ausschließlich auf GPU-Kernen',
          },
          successFeedback: 'Genau! Das Einsparen eines 80-GB-Shuffles ist die wirksamste verteilte Join-Optimierung.',
          hintFeedback: 'Vergleiche Net Transfer und Runtime zwischen BHJ und SMJ bei 25 MB.',
        },
      },
      intermediate: {
        summary:
          'Fehlen Tabellenstatistiken, wählt Spark selbst für 30-MB-Dimensionen einen Sort-Merge Join und shuffelt unnötig 120 GB Fakten.',
        codeLines: [
          '# autoBroadcastJoinThreshold anheben oder F.broadcast() setzen',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# Netzwerktransfer sinkt von 120 GB -> 0.23 GB!',
          'result.show()',
        ],
        challenge: {
          prompt:
            'Unnötigen Shuffle stoppen: 30-MB-Dim löst 120-GB-SMJ (~79s) aus! Senke Net Transfer < 1 GB und Runtime < 22s ohne OOM.',
          successFeedback: '120-GB-Shuffle eliminiert! BHJ läuft in ~19.8s mit nur 0.23 GB Transfer.',
          hintFeedback: 'Wechsle zu Broadcast Hash (BHJ) bei >= 120 GB Fakten und 30 MB kleiner Tabelle.',
        },
      },
      advanced: {
        summary:
          'Blindes F.broadcast() auf eine 260-MB-Tabelle (~650 MB JVM-HashMap) sprengt einen 512-MB-Driver per OOM! Nutze SMJ oder skaliere den Driver-RAM.',
        codeLines: [
          '# Schutz vor Driver-OOM bei erzwungenem Broadcast großer Tabellen',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB Driver-RAM!',
          '# Option A: Hint entfernen -> skalierbarer Sort-Merge Join (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# Option B: Driver-RAM >= 1024 MB vor dem Broadcast skalieren',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Staff-Incident: Erzwungener BHJ auf 260 MB crasht den 512-MB-Driver! Erreiche SAFE und Optimal = YES bei >= 260 MB und >= 100 GB.',
          successFeedback: 'Incident gelöst! SMJ (auf 512 MB Driver) oder 1024 MB Driver-RAM stellt sicheren, optimalen Betrieb her.',
          hintFeedback: 'Wechsle zu Sort-Merge Join (SMJ) ODER erhöhe Driver-RAM auf 1024 MB.',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: 'Disk-Spill, Unified Memory & AQE',
    summary:
      'Erkunde Sparks 3D Unified-Memory-Tank, beobachte NVMe-Spill-Überläufe und aktiviere Adaptive Query Execution für Laufzeit-Coalescing & Dynamic BHJ.',
    params: {
      executorHeapGb: { label: 'Executor-Heap (GB)' },
      storageCachePct: { label: 'Gepinnter Cache %' },
      shuffleDataGb: { label: 'Shuffle-Volumen (GB)' },
      aqeCoalesce: {
        label: 'AQE Coalesce',
        options: { 0: 'Aus (200 statisch)', 1: 'An (Laufzeitgröße)' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE Dynamic BHJ',
        options: { 0: 'Statischer SMJ-Plan', 1: 'Laufzeit SMJ → BHJ' },
      },
    },
    architecture: {
      title: 'Unified Memory Manager, External Disk Spill & AQE-Schleife',
      nodes: {
        'unified-mem': { label: 'Unified-Memory-Pool', role: 'Dynamische Execution ↔ Storage-Grenze' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Sort/Agg-Puffer im Execution-RAM' },
        'spill-disk': { label: 'NVMe-Spill-Platte', role: 'Externes Sort-Merge bei Überlauf' },
        'aqe-ctrl': { label: 'AQE-Laufzeitplaner', role: 'Coalesce & dynamischer SMJ → BHJ' },
        output: { label: 'Stage-Ausgabe', role: 'Spill-freier, GC-armer Abschluss' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark teilt einen Unified Memory Pool zwischen Execution (Shuffles/Sorts) und Storage (.cache()). Bei Überlauf lagert Spark sortierte Runs auf Disk aus.',
        codeLines: [
          '# Unnötige Caches freigeben für vollen Execution-Speicher!',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # belegt Storage-RAM',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # gibt RAM an Execution zurück',
          '# Vermeidet unnötige UnsafeExternalSorter-Disk-Spills',
        ],
        challenge: {
          prompt:
            'Warum kann übermäßiges .cache() auf Zwischen-DataFrames einen Spark-Join sogar LANGSAMER machen?',
          choices: {
            starve: 'Gepinnter Storage-Cache verkleinert den Execution-RAM im Unified Pool, erzwingt Disk-Spills und erhöht GC-Pausen',
            disk: '.cache() deaktiviert spaltenweises Parquet-Lesen',
            single: '.cache() zwingt Folge-Stages auf 1 Thread',
          },
          successFeedback: 'Genau! Cache nur mehrfach genutzte DataFrames und rufe rechtzeitig .unpersist() auf.',
          hintFeedback: 'Erhöhe Gepinnter Cache % von 10% auf 70% und sieh wie Disk Spill hochschnellt.',
        },
      },
      intermediate: {
        summary:
          'Adaptive Query Execution (AQE) optimiert physische Pläne anhand realer Shuffle-Statistiken zur Laufzeit neu — inklusive Coalescing und Dynamic BHJ.',
        codeLines: [
          '# Volles Spark 3+ Adaptive Query Execution (AQE) aktivieren',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# Beendet manuelles Raten von Partitionen & Laufzeit-Spills',
        ],
        challenge: {
          prompt:
            'Spilling beheben: 60% Cache + statischer SMJ auf 12 GB Heap spillen 8.9 GB! Erreiche 0 GB Disk Spill und OPTIMAL (Shuffle >= 16 GB, Heap <= 16 GB).',
          successFeedback: 'Spill-frei & OPTIMAL! Cache senken + AQE Coalesce & Dynamic BHJ beseitigen 8.9 GB Spill.',
          hintFeedback: 'Senke Gepinnter Cache % auf 10–20% und aktiviere AQE Coalesce + AQE Dynamic BHJ.',
        },
      },
      advanced: {
        summary:
          'Bei 24+ GB Shuffles verhindert die Kombination aus schlankem Heap, unpersist() und AQE Dynamic Broadcast minutenlange External-Sort-Spills.',
        codeLines: [
          '# Produktions-Memory- & AQE-Tuning für schwere 24-GB+-Shuffles',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# 0 GB Spill + gebündelte Partitionen + Laufzeit unter 10s',
        ],
        challenge: {
          prompt:
            'Staff-Tuning: Erreiche bei Shuffle >= 24 GB und Heap <= 20 GB genau 0 GB Disk Spill, Status = OPTIMAL und Runtime <= 8.0s!',
          successFeedback: 'Staff-Tuning auf den Punkt! 0 GB Spill und ~6.7s Laufzeit auf schlankem 20-GB-Heap.',
          hintFeedback: 'Setze Heap = 20 GB, Cache = 10%, aktiviere AQE Coalesce & AQE Dynamic BHJ bei >= 24 GB Shuffle.',
        },
      },
    },
  },
};
