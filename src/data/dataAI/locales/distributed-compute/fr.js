export default {
  'mapreduce-combiner-mechanics': {
    title: 'Mécanique MapReduce & Combiner',
    summary:
      'Suivez les splits Map parallèles, les entonnoirs Combiner locaux et la toile Shuffle bipartite en 3D — et repérez le bug AVG non associatif.',
    params: {
      combinerOn: {
        label: 'Combiner local',
        options: { 0: 'Désactivé (Shuffle brut)', 1: 'Activé (Pré-agrégation Map)' },
      },
      aggOp: {
        label: 'Algèbre d’agrégation',
        options: { 0: 'SUM / COUNT (Monoïde sûr)', 1: 'AVG brut (Dangereux !)' },
      },
      numMappers: { label: 'Mappers parallèles' },
      numReducers: { label: 'Reducers parallèles' },
      uniqueKeys: { label: 'Clés distinctes' },
    },
    architecture: {
      title: 'Architecture MapReduce Splits, Combiner & Shuffle',
      nodes: {
        mappers: { label: 'Workers Map', role: 'Émission parallèle clé-valeur' },
        combiner: { label: 'Combiner Map-Side', role: 'Pré-agrégation locale associative' },
        partitioner: { label: 'Partitionneur Hash', role: 'Routage déterministe hash(key) % R' },
        shuffle: { label: 'Toile Shuffle Bipartite', role: 'Tri et transfert réseau' },
        reducers: { label: 'Workers Reduce', role: 'Fusion finale et sortie distribuée' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MapReduce répartit les données sur des Mappers parallèles, route chaque clé par hash(key) % R vers son Reducer et économise le réseau via un Combiner local.',
        codeLines: [
          '# Map + Combiner associatif (somme par région)',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # exécuté localement sur le mapper',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            'Quand un Combiner côté Map réduit-il le plus drastiquement les octets de shuffle réseau ?',
          choices: {
            lowcard: 'Quand de nombreuses lignes par mapper partagent les mêmes clés de faible cardinalité (ex. 8 régions sur 4 800 lignes)',
            unique: 'Quand chaque ligne d’entrée possède un UUID globalement unique',
            sort: 'Uniquement lorsqu’il n’y a qu’un seul Reducer',
          },
          successFeedback: 'Exact ! Une forte répétition de clés permet d’agréger localement des milliers de lignes avant le réseau.',
          hintFeedback: 'Comparez Net Saved % à 8 vs 32 clés distinctes avec Combiner activé.',
        },
      },
      intermediate: {
        summary:
          'Sans Combiner, chaque paire émise traverse le réseau. La pré-agrégation locale compresse des gigaoctets bruts en sommes partielles.',
        codeLines: [
          '# reduceByKey en PySpark injecte automatiquement un Combiner local',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# MAUVAIS : rdd.groupByKey().mapValues(sum)   # shuffle TOUT',
          '# BON :     rdd.reduceByKey(lambda a, b: a + b) # pré-agrège',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            'Débloquez le réseau : le shuffle brut envoie 375 KB sur 5 mappers. Atteignez >= 95% Net Saved et Total ms < 130 ms (EXACT).',
          successFeedback: 'Goulot réseau éliminé ! Le Combiner économise 99% du trafic et passe sous 130 ms.',
          hintFeedback: 'Activez Combiner local avec SUM / COUNT et >= 5 Mappers.',
        },
      },
      advanced: {
        summary:
          'Un Combiner n’est valide que pour un monoïde commutatif et associatif. Un AVG() brut fausse les moyennes pondérées : combinez des tuples (sum, count).',
        codeLines: [
          '# AVG distribué SÛR : combiner des tuples monoïdes (sum, count)',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# Moyenne exacte avec 99% d’économie de shuffle !',
        ],
        challenge: {
          prompt:
            'Correction Staff : AVG brut CORROMPT la sortie sur 6 Mappers et 4 Reducers. Passez à un monoïde sûr (EXACT et >= 98% Net Saved).',
          successFeedback: 'Exactitude algébrique ! Le monoïde (sum, count) assure 99% de gain réseau sans erreur.',
          hintFeedback: 'Choisissez SUM / COUNT (Monoïde sûr) avec Combiner actif, 6 Mappers et 4 Reducers.',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'DAGs Logiques → Physiques Spark',
    summary:
      'Observez Catalyst pousser les filtres, fusionner les opérateurs dans une capsule 3D Whole-Stage CodeGen et rejouer une partition perdue par lignage.',
    params: {
      predicatePushdown: {
        label: 'Pushdown Catalyst',
        options: { 0: 'Désactivé (Filtre tardif)', 1: 'Activé (Pushdown + Élagage)' },
      },
      wholeStageCodegen: {
        label: 'Moteur d’exécution',
        options: { 0: 'Itérateur Volcano (Non fusionné)', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: 'Exchanges larges' },
      executorLoss: {
        label: 'Test de panne',
        options: { 0: 'Cluster sain', 1: 'Simuler perte Executor' },
      },
      inputGb: { label: 'Volume données (GB)' },
    },
    architecture: {
      title: 'Optimiseur Spark Catalyst & Moteur DAG Tungsten',
      nodes: {
        'catalyst-parse': { label: 'Analyseur Logique', role: 'Résout les colonnes AST via Catalogue' },
        'catalyst-opt': { label: 'Optimiseur Catalyst', role: 'Pushdown de prédicats & élagage' },
        'dag-sched': { label: 'DAGScheduler', role: 'Découpe les ShuffleStages aux Exchanges' },
        codegen: { label: 'Whole-Stage CodeGen', role: 'Fusionne les ops en 1 boucle JIT' },
        executors: { label: 'TaskSet & Lignage', role: 'Exécution + rejeu déterministe' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les transformations Spark sont paresseuses : elles bâtissent un DAG logique jusqu’à ce qu’une Action lance Catalyst et l’exécution physique.',
        codeLines: [
          '# Transformations paresseuses : .explain() affiche le DAG',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # Plan logique -> physique',
        ],
        challenge: {
          prompt:
            'Pourquoi Spark évalue-t-il les transformations DataFrame paresseusement plutôt que ligne par ligne ?',
          choices: {
            holistic: 'Catalyst voit tout l’arbre pour pousser les filtres dans Parquet, élaguer les colonnes et fusionner les boucles avant de lire un octet',
            memory: 'Python ne peut pas exécuter de fonctions avant collect()',
            shuffle: 'L’évaluation paresseuse supprime tout shuffle',
          },
          successFeedback: 'Exact ! La vue globale réduit 100 GB à 22 GB exécutés dans une seule boucle JIT.',
          hintFeedback: 'Activez/désactivez Pushdown et CodeGen et comparez Scan GB et Runtime.',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGen remplace des millions d’appels virtuels Volcano par une boucle serrée gardant les valeurs dans les registres CPU.',
        codeLines: [
          '# Vérifier les marqueurs *(1) / *(2) de Whole-Stage CodeGen',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- Frontière Stage',
          '#    +- *(1) HashAggregate(partial_sum)        # Fusionné',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            'Accélérez le plan : Volcano + filtre tardif sur 100 GB prend 87s ! Activez Pushdown + CodeGen pour passer sous 22s.',
          successFeedback: 'Plan ultra-rapide ! Le pushdown coupe les I/O à 22 GB et CodeGen fusionne 4 opérateurs.',
          hintFeedback: 'Activez Pushdown Catalyst et Whole-Stage CodeGen (JIT).',
        },
      },
      advanced: {
        summary:
          'Grâce au lignage immuable, la perte d’un executor ne relance pas tout le job : Spark recalcule uniquement la partition manquante.',
        codeLines: [
          '# Exécution résiliente avec nombre minimal de stages',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# Supprimer les Exchanges redondants passe de 3 -> 2 stages',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            'Résilience Staff : Même AVEC perte d’Executor sur 120 GB, optimisez le DAG (1 Exchange, Pushdown, CodeGen) sous <= 20s.',
          successFeedback: 'Rapide et résilient ! Même avec une panne en cours de stage, le temps total reste sous 20s.',
          hintFeedback: 'Gardez perte d’Executor et >= 120 GB, réglez Exchanges = 1 et activez Pushdown + CodeGen.',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: 'Stages Narrow vs. Wide Shuffle',
    summary:
      'Comparez les pipelines Narrow 1:1 au treillis Shuffle Wide en 3D, coalesce() vs repartition() et la cible 128 MB par partition.',
    params: {
      opMode: {
        label: 'Transformation',
        options: { 0: 'Narrow (filter / coalesce)', 1: 'Wide (groupBy / join)', 2: 'Wide (repartition complet)' },
      },
      inputPartitions: { label: 'Partitions entrée' },
      shufflePartitions: { label: 'Partitions cible' },
      dataGb: { label: 'Volume données (GB)' },
    },
    architecture: {
      title: 'Topologie Pipeline Narrow vs. Shuffle Wide',
      nodes: {
        'input-parts': { label: 'Partitions entrée', role: 'Splits parallèles amont' },
        'dep-graph': { label: 'Classifieur dép.', role: 'Frontière 1:1 Narrow vs M:N Wide' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: 'Spill disque & transfert TCP' },
        'output-parts': { label: 'Partitions cible', role: 'Tâches équilibrées 128–256 MB' },
        sink: { label: 'Sortie Stage', role: 'Stage aval ou écriture Parquet' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les opérations Narrow (map, filter, coalesce) restent locales sans réseau ; les Wide (groupBy, join, repartition) imposent un shuffle complet.',
        codeLines: [
          '# Narrow reste en Stage 1 ; groupBy déclenche un Shuffle Wide',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# Réduire 16 -> 8 partitions SANS shuffle : coalesce(8)',
          'shrunk = narrow.coalesce(8)            # Narrow (0 GB shuffle)',
          'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            'Pourquoi coalesce(8) est-il bien plus rapide que repartition(8) pour réduire 16 partitions à 8 ?',
          choices: {
            noshuffle: 'coalesce() fusionne localement via une dépendance Narrow (0 GB shuffle), tandis que repartition() lance un shuffle Wide complet',
            compress: 'coalesce() désactive la compression Parquet',
            driver: 'repartition() rapatrie tout sur le Driver',
          },
          successFeedback: 'Exact ! Utilisez coalesce() pour réduire et réservez repartition() pour augmenter ou corriger le skew.',
          hintFeedback: 'Comparez Narrow et Wide (repartition complet) sur Shuffle GB.',
        },
      },
      intermediate: {
        summary:
          'Les repartition() superflus explosent les factures cloud en déplaçant des téraoctets alors qu’un simple coalesce() suffisait.',
        codeLines: [
          '# Remplacer repartition() coûteux lors d’une réduction',
          '# AVANT : df.repartition(8).write.parquet(path)  # 8 GB shuffle !',
          '# APRÈS : df.coalesce(8).write.parquet(path)     # 0 GB shuffle !',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# Passe de 2 -> 1 stage et élimine 100% des I/O réseau',
        ],
        challenge: {
          prompt:
            'Stoppez la fuite cloud : repartition(8) brasse 8 GB sur 128 liens ! Ramenez Shuffle GB à 0 et Stages à 1 avec >= 8 GB.',
          successFeedback: 'Zéro shuffle ! Narrow coalesce() supprime 8 GB de réseau en une seule stage.',
          hintFeedback: 'Passez en Narrow (filter / coalesce) avec Volume >= 8 GB.',
        },
      },
      advanced: {
        summary:
          'Les 200 partitions par défaut de Spark fragmentent un shuffle de 4 GB et saturent sur 1 TB. Visez 128–256 MB par partition.',
        codeLines: [
          '# Régler les partitions shuffle sur la cible 128–256 MB',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# Évite 64+ micro-tâches ou des partitions géantes à spill',
        ],
        challenge: {
          prompt:
            'Tuning Staff : Sur un Wide groupBy de 4 GB, 64 partitions créent des tâches TOO TINY ! Visez OPTIMAL (128–256 MB) et Runtime < 6.0s.',
          successFeedback: 'Zone idéale atteinte ! 16–32 partitions offrent des tâches équilibrées de 128–256 MB.',
          hintFeedback: 'Gardez Wide (groupBy / join) & 4 GB et réglez Partitions cible à 16, 24 ou 32.',
        },
      },
    },
  },
  'data-skew-salting': {
    title: 'Biais de Données (Skew) & Salting',
    summary:
      'Observez une clé chaude dresser un pic straggler sur 8 voies 3D puis écrasez la latence de queue par Salting ou AQE Skew Split.',
    params: {
      skewPct: { label: '% Clé chaude' },
      saltFactor: { label: 'Buckets Salt' },
      aqeSkewSplit: {
        label: 'AQE Skew Split',
        options: { 0: 'Désactivé', 1: 'Activé (Auto-Split)' },
      },
      totalRowsM: { label: 'Lignes totales (M)' },
    },
    architecture: {
      title: 'Détection de Skew, Salting Composé & AQE Split',
      nodes: {
        sampler: { label: 'Profileur Skew', role: 'Détecte les clés baleines / NULL' },
        salter: { label: 'Salt / Diviseur AQE', role: 'Ajoute rand(0..K-1) ou sous-tâches' },
        executors: { label: 'Pool 8 Voies', role: 'Exécution parallèle équilibrée' },
        desalt: { label: 'De-Salter Stage 2', role: 'Retire le salt et agrège le total' },
        output: { label: 'Résultat Équilibré', role: 'Supprime les blocages à 99%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Une stage est limitée par sa tâche la plus lente. Si 75% des lignes partagent une clé chaude, un executor s’asphyxie pendant que 7 attendent à 99%.',
        codeLines: [
          '# Blocage classique à 99% dû à une clé chaude NULL/bot',
          'from pyspark.sql import functions as F',
          '# Étape 1 : ajouter un salt aléatoire (0..7) pour somme partielle',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            'Pourquoi un job Spark bloqué à « 199 / 200 tâches » n’accélère-t-il presque jamais en ajoutant plus d’executors ?',
          choices: {
            single: 'Toutes les lignes de la clé chaude vont dans UNE seule partition traitée par UNE tâche ; les nœuds ajoutés restent oisifs sans salting ni split',
            driver: 'Ajouter des executors désactive Catalyst',
            network: 'Spark n’utilise qu’un executor sur les 10% finaux',
          },
          successFeedback: 'Exact ! Plus de machines n’achète que du temps inactif face au skew : il faut fractionner la partition chaude.',
          hintFeedback: 'Regardez Cluster Idle % et Task #0 à 75% de clé chaude et Salt = 1.',
        },
      },
      intermediate: {
        summary:
          'Le salting composé répartit la clé chaude sur K buckets en Stage 1 puis retire le salt lors d’une minuscule Stage 2.',
        codeLines: [
          '# Salted Join : salter les faits (0..7) ET exploser la dim 8x',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# Chaque partition chaude rétrécit 8x sans OOM ni straggler',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Brisez le straggler : 80% de clé chaude provoque > 32x Skew et 85% d’inactivité ! Atteignez BALANCED (Skew <= 1.2x, <= 12s) par Salt (AQE OFF).',
          successFeedback: 'Straggler pulvérisé ! 8 buckets ramènent la stage de ~48s à ~9s.',
          hintFeedback: 'Gardez Clé chaude >= 80% et AQE OFF, puis montez Buckets Salt à 8.',
        },
      },
      advanced: {
        summary:
          'Spark 3+ AQE détecte à l’exécution les partitions déséquilibrées et les scinde automatiquement sans code manuel de salting.',
        codeLines: [
          '# Activer le découpage automatique du skew dans Spark 3+ AQE',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# Fractionne les partitions géantes en direct sans réécrire le SQL',
        ],
        challenge: {
          prompt:
            'Mitigation Staff : À 85% de clé chaude et 60M lignes, atteignez BALANCED (Skew <= 1.2x, Idle <= 5%) et Stage Sec <= 15s.',
          successFeedback: 'Cluster 8 voies équilibré ! 0% de gaspillage même sous 85% de biais.',
          hintFeedback: 'Réglez Buckets Salt = 8 (et/ou AQE Skew Split) avec Clé >= 85% et Lignes >= 60M.',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: 'Broadcast vs. Sort-Merge Joins',
    summary:
      'Regardez un Driver Beacon 3D diffuser une table de hachage sans shuffle de faits (BHJ), repérez les limites OOM et comparez au SMJ.',
    params: {
      joinStrategy: {
        label: 'Stratégie Join',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: 'Petite table (MB)' },
      largeTableGb: { label: 'Grands faits (GB)' },
      numExecutors: { label: 'Executors' },
      driverMemMb: { label: 'RAM Driver (MB)' },
    },
    architecture: {
      title: 'Architecture Distribuée Broadcast Hash vs. Sort-Merge',
      nodes: {
        planner: { label: 'Planificateur Join', role: 'Compare taille vs seuil broadcast' },
        driver: { label: 'Broadcast Driver', role: 'Collecte et diffuse la table hash' },
        shuffle: { label: 'Shuffle Complet', role: 'Partitionne les deux tables (SMJ)' },
        executors: { label: 'Pool Executors', role: 'Probe local OU sort-merge externe' },
        output: { label: 'Flux Joint', role: 'BHJ sans shuffle ou SMJ pétaoctet' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Join envoie une petite dimension (< 10–100 MB) à chaque executor afin que la grande table de faits ne traverse jamais le réseau.',
        codeLines: [
          '# Indice broadcast évitant le shuffle de 120 GB de faits',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25 MB envoyés aux executors',
          '    on="product_sk", how="inner"',
          ')  # 0 GB de shuffle sur les faits !',
        ],
        challenge: {
          prompt:
            'En joignant 80 GB de faits et 25 MB de dimension, pourquoi Broadcast Hash Join est-il ~4× plus rapide que Sort-Merge Join ?',
          choices: {
            noshuffle: 'BHJ supprime tout shuffle et tri des 80 GB ; chaque executor sonde localement en mémoire une copie des 25 MB',
            skip: 'BHJ saute la lecture de la table de 80 GB',
            gpu: 'BHJ s’exécute uniquement sur GPU',
          },
          successFeedback: 'Exact ! Éviter un shuffle + tri de 80 GB est l’optimisation distribuée la plus rentable.',
          hintFeedback: 'Comparez Net Transfer et Runtime entre BHJ et SMJ à 25 MB.',
        },
      },
      intermediate: {
        summary:
          'Sans statistiques à jour, Spark bascule en Sort-Merge Join même pour 30 MB et brasse inutilement 120 GB de faits.',
        codeLines: [
          '# Relever autoBroadcastJoinThreshold ou utiliser F.broadcast()',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# Le transfert réseau chute de 120 GB -> 0.23 GB',
          'result.show()',
        ],
        challenge: {
          prompt:
            'Supprimez le shuffle inutile : 30 MB provoque un SMJ de 120 GB (~79s) ! Passez sous 1 GB transféré et < 22s sans OOM.',
          successFeedback: '120 GB de shuffle éliminés ! BHJ boucle en ~19.8s avec 0.23 GB.',
          hintFeedback: 'Passez en Broadcast Hash (BHJ) avec Faits >= 120 GB et Petite table = 30 MB.',
        },
      },
      advanced: {
        summary:
          'Forcer F.broadcast() sur 260 MB (~650 MB en RAM JVM) provoque un OOM sur un Driver de 512 MB. Optez pour SMJ ou augmentez la RAM Driver.',
        codeLines: [
          '# Éviter le Driver OOM lors d’un broadcast forcé',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB RAM Driver',
          '# Option A : retirer le hint -> Sort-Merge Join (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# Option B : dimensionner Driver RAM >= 1024 MB',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Incident Staff : BHJ forcé sur 260 MB a fait planter le Driver 512 MB ! Obtenez SAFE et Optimal = YES avec >= 260 MB et >= 100 GB.',
          successFeedback: 'Incident résolu ! SMJ ou Driver 1024 MB rétablit un plan sûr et optimal.',
          hintFeedback: 'Passez en Sort-Merge Join (SMJ) OU montez RAM Driver à 1024 MB.',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: 'Spill Disque, Mémoire Unifiée & AQE',
    summary:
      'Explorez le réservoir 3D de Mémoire Unifiée Spark, observez le spill NVMe et activez AQE pour fusionner les partitions et basculer les joins en direct.',
    params: {
      executorHeapGb: { label: 'Heap Executor (GB)' },
      storageCachePct: { label: '% Cache épinglé' },
      shuffleDataGb: { label: 'Volume Shuffle (GB)' },
      aqeCoalesce: {
        label: 'AQE Coalesce',
        options: { 0: 'Désactivé (200 fixes)', 1: 'Activé (Dynamique)' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE Dynamic BHJ',
        options: { 0: 'Plan SMJ statique', 1: 'Temps réel SMJ → BHJ' },
      },
    },
    architecture: {
      title: 'Mémoire Unifiée, Spill Externe & Boucle AQE',
      nodes: {
        'unified-mem': { label: 'Pool Mémoire Unifiée', role: 'Frontière dynamique Exécution ↔ Cache' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Tampons tri/agrégat en RAM' },
        'spill-disk': { label: 'Disque Spill NVMe', role: 'Tri externe en cas de débordement' },
        'aqe-ctrl': { label: 'Planificateur AQE', role: 'Coalesce & bascule SMJ → BHJ' },
        output: { label: 'Sortie Équilibrée', role: 'Zéro spill et GC réduit' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Spark partage un Pool Unifié entre Exécution (shuffles/tris) et Stockage (.cache()). En cas de saturation, les tampons débordent sur disque.',
        codeLines: [
          '# Libérer les caches superflus pour maximiser la RAM d’Exécution',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # occupe la mémoire Stockage',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # rend la RAM à l’Exécution',
          '# Évite les spills disque inutiles d’UnsafeExternalSorter',
        ],
        challenge: {
          prompt:
            'Pourquoi abuser de .cache() sur des DataFrames intermédiaires peut-il RALENTIR une jointure Spark ?',
          choices: {
            starve: 'Le cache épinglé réduit la mémoire d’Exécution du Pool Unifié, forçant des spills disque et rallongeant les pauses GC',
            disk: '.cache() désactive la lecture colonnaire Parquet',
            single: '.cache() bride les stages suivantes à 1 thread',
          },
          successFeedback: 'Exact ! Ne mettez en cache que les DataFrames réutilisés et appelez .unpersist() dès que possible.',
          hintFeedback: 'Montez % Cache épinglé de 10% à 70% et regardez Disk Spill grimper.',
        },
      },
      intermediate: {
        summary:
          'Adaptive Query Execution (AQE) réoptimise les plans entre stages à partir des octets réels : fusion des 200 tâches et passage SMJ → BHJ.',
        codeLines: [
          '# Activer Spark 3+ Adaptive Query Execution (AQE) complet',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# Supprime le réglage manuel des partitions et les spills',
        ],
        challenge: {
          prompt:
            'Stoppez le Spill : 60% cache + SMJ statique sur 12 GB débordent de 8.9 GB ! Atteignez 0 GB Spill et OPTIMAL (Shuffle >= 16 GB, Heap <= 16 GB).',
          successFeedback: 'Stage OPTIMAL sans spill ! Libérer le cache et activer AQE suppriment les 8.9 GB sur NVMe.',
          hintFeedback: 'Baissez % Cache épinglé à 10–20% et activez AQE Coalesce + AQE Dynamic BHJ.',
        },
      },
      advanced: {
        summary:
          'À 24+ GB de shuffle, l’équilibre Heap + unpersist() + AQE Dynamic Broadcast évite des minutes de spill externe à coût maîtrisé.',
        codeLines: [
          '# Réglage production mémoire + AQE pour shuffles lourds 24 GB+',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# 0 GB spill + partitions fusionnées + runtime < 10s',
        ],
        challenge: {
          prompt:
            'Tuning Staff : Avec Shuffle >= 24 GB et Heap <= 20 GB, obtenez 0 GB Disk Spill, OPTIMAL et Runtime <= 8.0s.',
          successFeedback: 'Tuning Staff exemplaire ! 0 GB spill et ~6.7s sur un heap sobre de 20 GB.',
          hintFeedback: 'Réglez Heap = 20 GB, Cache = 10% et activez AQE Coalesce + AQE Dynamic BHJ avec Shuffle >= 24 GB.',
        },
      },
    },
  },
};
