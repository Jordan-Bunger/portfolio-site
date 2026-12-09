export default {
  'joins-execution-plans': {
    title: 'Jointures & Plans d’Exécution',
    summary:
      'Parcourez Nested-Loop, Hash et Sort-Merge en 3D, observez les débordements disque sous faible work_mem et explorez le plan physique.',
    params: {
      joinAlgo: {
        label: 'Opérateur de Jointure',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: 'Lignes Gauche (orders)' },
      rightRows: { label: 'Lignes Droite (customers)' },
      selectivity: { label: 'Sélectivité de Clé' },
      workMemMb: { label: 'work_mem (Mo)' },
    },
    architecture: {
      title: 'Pipeline Physique d’Exécution SQL',
      nodes: {
        parser: { label: 'Parseur SQL & Binder', role: 'AST et résolution du schéma' },
        planner: { label: 'Optimiseur de Coût', role: 'Histogrammes + ordre de jointure DP' },
        operator: { label: 'Opérateur Join Physique', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: 'Prédicat & Projection', role: 'Filtre résiduel + élagage de colonnes' },
        output: { label: 'Matérialiseur de Tuples', role: 'Flux vectorisé de résultats' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Une jointure associe les lignes partageant une clé. Nested-Loop teste chaque paire en O(N·M), tandis que Hash Join hache la plus petite table pour sonder en O(N+M).',
        codeLines: [
          '-- INNER JOIN basique entre orders et customers',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Côté Build (petite table)',
          'INNER JOIN customers AS c     -- Côté Probe',
          '  ON o.customer_id = c.id     -- Clé d’équi-jointure',
          'WHERE o.status = \'settled\';   -- Flux des tuples appariés',
        ],
        challenge: {
          prompt:
            'Pour joindre 20×20 lignes sur une clé d’égalité non indexée avec assez de RAM, quel opérateur fait le moins de comparaisons ?',
          choices: {
            nested: 'Nested Loop — balayage quadratique O(N·M)',
            hash: 'Hash Join — construction et sonde O(N+M)',
            cross: 'Produit cartésien Cross Join + filtre',
          },
          successFeedback:
            'Exact ! Hash Join évite les comparaisons quadratiques grâce aux compartiments O(1).',
          hintFeedback:
            'Observez la métrique Comparisons en basculant entre Nested Loop et Hash Join.',
        },
      },
      intermediate: {
        summary:
          'Les optimiseurs choisissent entre Hash Join (rapide en RAM), Sort-Merge Join (flux déjà triés) et Nested Loop (petite table externe + index).',
        codeLines: [
          '-- Inspecter l’opérateur physique et les comptes réels',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Réparez le Pipeline : work_mem = 12 Mo sur 20 lignes gauche déclenche un DISK SPILL. Supprimez le spill en gardant Est. Cost < 32 !',
          successFeedback:
            'Pipeline réparé ! L’augmentation de work_mem élimine le débordement disque proprement.',
          hintFeedback:
            'Montez work_mem au-dessus de la taille de table de hachage (~1,15 Mo × Lignes Gauche) avec Est. Cost < 32.',
        },
      },
      advanced: {
        summary:
          'Lorsque la table de hachage dépasse work_mem, PostgreSQL/Spark/BigQuery passent en Grace Hash Join et écrivent des partitions temporaires sur disque.',
        codeLines: [
          '-- Ajuster work_mem pour éviter les spills Grace Hash Join',
          'SET LOCAL work_mem = \'32MB\';',
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
          'WITH filtered_orders AS MATERIALIZED (',
          '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
          ') SELECT f.customer_id, c.segment, f.amount',
          'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
        ],
        challenge: {
          prompt:
            'Défi Senior : Avec Left Rows >= 20 et Right Rows >= 20, configurez l’opérateur et work_mem pour ZÉRO spill disque et < 80 comparaisons.',
          successFeedback:
            'Plan physique optimal ! Hash Join avec work_mem adapté reste en RAM sous 80 opérations.',
          hintFeedback:
            'Réglez Left Rows >= 20, Right Rows >= 20, choisissez Hash Join et work_mem >= 24 Mo.',
        },
      },
    },
  },
  'window-functions-frames': {
    title: 'Fonctions de Fenêtrage & Cadres',
    summary: 'Observez des voies 3D partitionnées avec cadres ROWS vs RANGE, expansion des ex æquo et agrégats cumulés sans réduire les lignes.',
    params: {
      frameMode: { label: 'Unité de Cadre', options: { 0: 'ROWS (Décalage Physique)', 1: 'RANGE (Pairs Logiques)' } },
      aggFn: { label: 'Fonction Fenêtre', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'Borne PRECEDING' },
      following: { label: 'Borne FOLLOWING' },
      numPartitions: { label: 'Partitions' },
    },
    architecture: {
      title: 'Pipeline d’Opérateur de Fenêtrage',
      nodes: {
        scan: { label: 'Scan de Relation', role: 'Diffuse toutes les lignes sans GROUP BY' },
        partition: { label: 'Partitionneur Hash', role: 'Isole les voies PARTITION BY' },
        sort: { label: 'Tampon de Tri', role: 'Trie par voie + détecte les ex æquo' },
        frame: { label: 'Moteur de Cadre Glissant', role: 'Bornes ROWS / RANGE incrémentales' },
        output: { label: 'Flux Enrichi', role: 'Cardinalité 1:1 + colonnes fenêtre' },
      },
    },
    tiers: {
      basic: {
        summary: 'Les fonctions de fenêtrage calculent des agrégats sur des lignes voisines tout en conservant chaque ligne d’entrée.',
        codeLines: [
          '-- Somme glissante par région sans fusionner les lignes',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: 'Comment RANGE diffère-t-il de ROWS lorsque deux lignes partagent le même horodatage ORDER BY (ts = 2) ?',
          choices: {
            peers: 'RANGE inclut tous les pairs à égalité ts = 2 ensemble ; ROWS s’arrête strictement à la ligne physique courante',
            drops: 'RANGE supprime les horodatages dupliqués',
            identical: 'ROWS et RANGE donnent toujours des sommes identiques',
          },
          successFeedback: 'Exact ! Spécifiez toujours ROWS lorsque vous voulez une taille de fenêtre physique déterministe.',
          hintFeedback: 'Basculez ROWS vs RANGE avec PRECEDING=0 et observez Peer Ties et E3 SUM.',
        },
      },
      intermediate: {
        summary: 'PARTITION BY, ORDER BY et des cadres explicites calculent des métriques glissantes et Top-N en un seul tri.',
        codeLines: [
          '-- Comparer l’expansion logique RANGE au mode physique ROWS',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: 'Réparez le Pipeline : RANGE étend les égalités ! Passez en ROWS avec Max Frame = 2 et 0 Peer Ties.',
          successFeedback: 'Fenêtre déterministe ! ROWS avec 1 PRECEDING et 0 FOLLOWING borne chaque cadre à 2 lignes.',
          hintFeedback: 'Choisissez ROWS, PRECEDING = 1 et FOLLOWING = 0.',
        },
      },
      advanced: {
        summary: 'Les moteurs partagent un tampon de tri pour les préfixes compatibles et maintiennent les sommes en O(1).',
        codeLines: [
          '-- Moyenne mobile centrée sur 3 lignes sur 3 partitions',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: 'Défi Senior : Configurez un AVG() centré en ROWS sur 3 partitions (Out Rows = 12), Max Frame = 3 et 0 Peer Ties.',
          successFeedback: 'Moyenne mobile centrée exacte sur les 3 partitions sans distorsion d’ex æquo !',
          hintFeedback: 'Choisissez ROWS, AVG(), PRECEDING = 1, FOLLOWING = 1 et Partitions = 3.',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: 'CTE Récursifs & Décorrélation',
    summary: 'Tracez l’expansion BFS en 3D depuis l’ancre, protégez contre les boucles infinies UNION ALL et comparez sous-requêtes corrélées et semi-jointures.',
    params: {
      maxDepth: { label: 'Profondeur Max' },
      unionMode: { label: 'Opérateur Ensembliste', options: { 0: 'UNION ALL (Doublons)', 1: 'UNION (Dédupliquer)' } },
      hasCycle: { label: 'Injecter Cycle (N6→N1)', options: { 0: 'DAG Acyclique', 1: 'Graphe Cyclique' } },
      unnestSubquery: { label: 'Décorrélation', options: { 0: 'Corrélée O(N·M)', 1: 'Hash Semi-Join Décorrélé' } },
    },
    architecture: {
      title: 'Moteur de Point Fixe Récursif & Décorrélation',
      nodes: {
        anchor: { label: 'Graine Ancre', role: 'Évalue la relation de base W₀' },
        working: { label: 'Boucle Table de Travail', role: 'Joint W_k aux arêtes → W_{k+1}' },
        dedup: { label: 'UNION / Garde-Cycle', role: 'Ensemble visité et limite de profondeur' },
        unnest: { label: 'Décorrélateur', role: 'Réécrit EXISTS → Hash Semi-Join' },
        output: { label: 'Sortie Point Fixe', role: 'Émet la fermeture de lignage' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE amorce une table de travail depuis une ancre et la joint jusqu’à ce qu’aucune nouvelle ligne n’apparaisse.',
        codeLines: [
          '-- Parcourir le graphe de dépendances depuis N0',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- Membre ancre',
          '  UNION                              -- Dédupliquer chemins diamant',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: 'Pourquoi un DAG en diamant ou un cycle fait-il exploser le nombre de lignes avec UNION ALL ?',
          choices: {
            revisit: 'UNION ALL ne déduplique jamais les nœuds visités et réémet le même sous-arbre pour chaque chemin ou cycle',
            sort: 'UNION ALL trie toute la table à chaque étape',
            null: 'UNION ALL efface la ligne ancre après la profondeur 1',
          },
          successFeedback: 'Exact ! UNION ou une garde de cycle évite l’explosion combinatoire et les boucles infinies.',
          hintFeedback: 'Basculez UNION vs UNION ALL avec Graphe Cyclique actif et observez Total Rows.',
        },
      },
      intermediate: {
        summary: 'En production, les requêtes de graphes SQL utilisent UNION ou des tableaux de chemin avec plafond de profondeur.',
        codeLines: [
          '-- Traversée protégée contre les cycles par déduplication',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: 'Réparez le Pipeline : Le cycle N6→N1 sous UNION ALL crée LOOP RISK ! Gardez Cycle ON et Profondeur >= 5, supprimez LOOP RISK et atteignez 8 nœuds.',
          successFeedback: 'Cycle neutralisé ! UNION garantit la terminaison sur les 8 nœuds uniques.',
          hintFeedback: 'Gardez Graphe Cyclique ON et Profondeur >= 5, puis passez à UNION (Dédupliquer).',
        },
      },
      advanced: {
        summary: 'Les optimiseurs modernes transforment les EXISTS corrélés en Hash Semi-Joins, passant de O(N·M) à O(N+M).',
        codeLines: [
          '-- Décorréler EXISTS en Hash Semi-Join O(N+M)',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- Décorrélé !',
        ],
        challenge: {
          prompt: 'Défi Senior : Avec Cycle ON et Profondeur = 6, supprimez LOOP RISK ET baissez Subquery Ops <= 35 !',
          successFeedback: 'Deux risques éliminés ! UNION stoppe le cycle et le Semi-Join ramène 216 ops à 30.',
          hintFeedback: 'Choisissez UNION et Hash Semi-Join Décorrélé.',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'Index B-Tree, LSM & Colonnaires',
    summary: 'Transformez le stockage 3D entre pyramide B+Tree, cascade LSM avec filtres Bloom et bandes Parquet pour analyser l’amplification lecture/écriture.',
    params: {
      engineType: { label: 'Moteur de Stockage', options: { 0: 'B+Tree (OLTP Ligne)', 1: 'LSM-Tree (RocksDB)', 2: 'Colonnaire (Parquet)' } },
      workload: { label: 'Profil de Charge', options: { 0: 'Lookup Ponctuel', 1: 'Écriture Intensive', 2: 'Scan Analytique' } },
      colsProjected: { label: 'Colonnes Projetées (sur 16)' },
      bloomEnabled: { label: 'Filtres Bloom LSM', options: { 1: 'Activés', 0: 'Désactivés' } },
    },
    architecture: {
      title: 'Moteur de Stockage & Chemin d’Accès',
      nodes: {
        router: { label: 'Planificateur d’Accès', role: 'Choisit seek ponctuel ou scan colonne' },
        index: { label: 'B+Tree / Bloom / Footer', role: 'Lookup O(log N) ou carte colonnes' },
        storage: { label: 'Pages / SST / Row-Group', role: 'Blocs disque et compaction' },
        decode: { label: 'Décodeur Tuples/RLE', role: 'Élagage de colonnes & vectorisation' },
        output: { label: 'Tampon d’Exécution', role: 'Délivre les lignes/vecteurs' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Tree excelle sur les lookups ponctuels, LSM-Tree sur les écritures séquentielles et Parquet sur les scans analytiques larges.',
        codeLines: [
          '-- Comparer lookup OLTP et projection OLAP large',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- vs Scan analytique projetant 2 colonnes sur 16 :',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- Le colonnaire ignore 14 colonnes + compresse ~3,5x !',
        ],
        challenge: {
          prompt: 'Pourquoi Parquet/BigQuery bat-il largement un B+Tree en lignes pour `SELECT region, SUM(revenue)` sur 16 colonnes ?',
          choices: {
            prune: 'Le format colonnaire ne lit et décompresse que les 2 colonnes utiles au lieu des 16 par ligne',
            memory: 'Les tables colonnaires n’écrivent jamais sur disque',
            hash: 'Les B+Tree ne stockent pas de nombres',
          },
          successFeedback: 'Exact ! L’élagage de colonnes + compression RLE/dictionnaire divise l’I/O par 10 à 30.',
          hintFeedback: 'Passez en Scan Analytique et comparez MB Scanned entre B+Tree et Colonnaire.',
        },
      },
      intermediate: {
        summary: 'LSM-Tree assure un débit d’écriture massif via MemTable + SSTables et utilise des filtres Bloom pour sauter les niveaux absents.',
        codeLines: [
          '-- Lookup ponctuel LSM sur MemTable + L0/L1/L2 SSTables',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% faux positifs',
          'GET key = "user:9821";              -- Vérifier MemTable d’abord',
          '-- Les filtres Bloom écartent les SSTables sans la clé',
          '-- La compaction limite la Read Amplification',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: 'Réparez le Pipeline : LSM-Tree en Lookup Ponctuel monte à 14,8 ms sans filtres Bloom ! Passez p95 Lat < 4 ms.',
          successFeedback: 'Latence réduite de 14,8 ms à 3,2 ms grâce aux filtres Bloom !',
          hintFeedback: 'Gardez LSM-Tree + Lookup Ponctuel et activez les Filtres Bloom LSM.',
        },
      },
      advanced: {
        summary: 'Adaptez le moteur de stockage au profil d’accès : SELECT * annule l’élagage de colonnes.',
        codeLines: [
          '-- Scan analytique sur table de faits 16 colonnes (480 Mo)',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- Cible : <= 20 Mo lus & p95 <= 25 ms',
          '-- Anti-pattern : SELECT * annule l’élagage de colonnes !',
        ],
        challenge: {
          prompt: 'Défi Entrepôt : En Scan Analytique, réglez Moteur et Colonnes (<= 2) pour MB Scanned <= 20 MB ET p95 Lat <= 25 ms !',
          successFeedback: 'Scan lakehouse optimal ! Colonnaire + <= 2 colonnes ramènent 480 Mo à <= 16,8 Mo.',
          hintFeedback: 'Choisissez Colonnaire (Parquet) et projetez 1–2 colonnes.',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: 'Partitionnement, Clustering & Pushdown',
    summary: 'Voyez 24 micro-partitions 3D élaguées par catalogue et Zone Maps Min/Max, et comparez Non Trié, Linéaire et Z-Order.',
    params: {
      partitionPrune: { label: 'Élagage Partitions', options: { 1: 'Actif (Sargable)', 0: 'Désactivé (Col transformée)' } },
      clusterMode: { label: 'Clustering', options: { 0: 'Tas Non Trié', 1: 'Linéaire', 2: 'Z-Order (Multi-Dim)' } },
      predicatePushdown: { label: 'Pushdown Zone-Map', options: { 1: 'Activé', 0: 'Désactivé' } },
      rangeDays: { label: 'Plage de Jours' },
    },
    architecture: {
      title: 'Pipeline d’Élagage par Partition & Zone-Map',
      nodes: {
        predicates: { label: 'Extracteur Sargable', role: 'Pousse WHERE dans les métadonnées' },
        catalog: { label: 'Catalogue de Partitions', role: 'Écarte les dates hors plage' },
        zonemap: { label: 'Filtre Zone-Map Min/Max', role: 'Saute les blocs disjoints' },
        storage: { label: 'Lecteur Object Storage', role: 'Lit uniquement les fichiers retenus' },
        output: { label: 'Lot Filtré', role: 'Analytique rapide à faible coût' },
      },
    },
    tiers: {
      basic: {
        summary: 'Le partitionnement découpe grossièrement par date et le clustering trie les blocs pour resserrer les Zone Maps Min/Max.',
        codeLines: [
          '-- DDL BigQuery / Iceberg partitionnée + clusterisée',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- Élagage par date',
          'CLUSTER BY tenant_id, scene_name;      -- Zone Maps Min/Max serrés',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: 'Pourquoi `WHERE DATE_TRUNC(\'day\', event_date) = ...` provoque-t-il souvent un scan complet coûteux ?',
          choices: {
            sargable: 'Appliquer une fonction sur la colonne partitionnée la rend non-sargable et bloque l’élagage par métadonnées',
            syntax: 'SQL interdit les fonctions dans WHERE',
            cache: 'Les fonctions désactivent seulement le cache',
          },
          successFeedback: 'Exact ! Gardez la colonne de partition intacte d’un côté du prédicat.',
          hintFeedback: 'Basculez Élagage Partitions et comparez GB Scanned.',
        },
      },
      intermediate: {
        summary: 'Les Zone Maps Min/Max n’élaguent efficacement que lorsque les données sont physiquement clusterisées.',
        codeLines: [
          '-- Comparer Non Trié vs Linéaire vs Z-Order',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- Écarte 3/4 partitions',
          '  AND tenant_id = 42 AND region = \'US\' -- Pushdown Zone-Map',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: 'Réparez le Pipeline : 24 blocs (60 Go) scannés ! Atteignez Pruned % >= 85% (<= 3 blocs) sur 1 jour.',
          successFeedback: '88–92 % d’I/O économisés grâce à l’élagage + clustering !',
          hintFeedback: 'Activez Élagage Partitions, Pushdown Zone-Map et Clustering Linéaire ou Z-Order sur 1 jour.',
        },
      },
      advanced: {
        summary: 'Sur des filtres multi-colonnes, les courbes Z-Order / Hilbert préservent la localité dans plusieurs dimensions à la fois.',
        codeLines: [
          '-- Clustering Z-Order multi-dimensionnel sous budget Go',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- Cible : <= 4 blocs (10 Go) sur 2 jours !',
        ],
        challenge: {
          prompt: 'Défi Pétaoctet : Sur une plage de 2 jours, atteignez Pruned % >= 80% ET GB Scanned <= 10.0 GB !',
          successFeedback: 'Layout Z-Order optimal ! 83 % élagués sur 2 jours.',
          hintFeedback: 'Gardez 2 jours, activez Élagage + Pushdown et choisissez Z-Order (Multi-Dim).',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: 'Modèles de Coût & Cardinalité',
    summary: 'Inspectez histogrammes 3D, HyperLogLog NDV et arbres DP d’ordre de jointure pour éviter les régressions dues au Q-Error.',
    params: {
      statsFresh: { label: 'Statistiques Catalogue', options: { 1: 'Fraîches (ANALYZE)', 0: 'Obsolètes' } },
      correlatedCols: { label: 'Prédicats Corrélés', options: { 0: 'Indépendants', 1: 'Corrélés (city+state)' } },
      extStats: { label: 'Stats Multi-Colonnes', options: { 0: 'Désactivées', 1: 'Activées (MCV)' } },
      numTables: { label: 'Tables en Join DP' },
    },
    architecture: {
      title: 'Optimiseur de Coût (CBO) & Join-Order DP',
      nodes: {
        stats: { label: 'Histogrammes & HLL', role: 'Classes + HyperLogLog NDV' },
        estimator: { label: 'Estimateur Cardinalité', role: 'Sélectivités + MCV' },
        dp: { label: 'Recherche Join-Order DP', role: 'Explore O(n·2^n) arbres' },
        selector: { label: 'Comparateur de Coût', role: 'Score CPU, I/O et mémoire' },
        output: { label: 'Plan Physique Compilé', role: 'Exécute le DAG optimal' },
      },
    },
    tiers: {
      basic: {
        summary: 'Le CBO estime les cardinalités via histogrammes et HyperLogLog afin de sélectionner le plan physique le moins coûteux.',
        codeLines: [
          '-- Rafraîchir histogrammes et comptes HyperLogLog',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- Comparer Estimé vs Réel (Q-Error)',
        ],
        challenge: {
          prompt: 'Pourquoi une forte SOUS-ESTIMATION de cardinalité (400 estimées pour 12 000 réelles) est-elle si risquée en production ?',
          choices: {
            nl: 'Elle piège l’optimiseur vers un Nested-Loop ou une mémoire trop faible, causant un effondrement de latence',
            wrong: 'SQL renvoie des lignes fausses',
            syntax: 'Le parseur SQL rejette la requête',
          },
          successFeedback: 'Exact ! Une sous-estimation 20× transforme un Hash Join de 50 ms en Nested Loop de 1,5 s.',
          hintFeedback: 'Passez les Statistiques en Obsolètes et observez NL TRAP.',
        },
      },
      intermediate: {
        summary: 'Après un chargement massif, les stats obsolètes font grimper le Q-Error. ANALYZE rétablit la précision immédiatement.',
        codeLines: [
          '-- Diagnostiquer une régression de plan par stats obsolètes',
          'ANALYZE VERBOSE customers; -- Reconstruire histogrammes & HLL',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error passe de 28,6x -> 1,05x !',
        ],
        challenge: {
          prompt: 'Réparez le Pipeline : Stats obsolètes -> Q-Error 28,6× et NL TRAP ! Ramenez Q-Error < 1,2× et Actual ms < 70 ms.',
          successFeedback: 'Régression corrigée ! Des stats fraîches rétablissent le Hash Join.',
          hintFeedback: 'Passez Statistiques Catalogue à Fraîches (ANALYZE).',
        },
      },
      advanced: {
        summary: 'Même avec des stats fraîches, les colonnes corrélées (`city` + `state`) nécessitent des Statistiques Étendues Multi-Colonnes.',
        codeLines: [
          '-- Corriger l’hypothèse d’indépendance par Stats Étendues',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17,6x -> 1,08x !',
        ],
        challenge: {
          prompt: 'Défi CBO Senior : Gardez Corrélés ON et Tables >= 5, supprimez NL TRAP avec Q-Error <= 1,2× et Actual ms <= 75 ms !',
          successFeedback: 'Optimisation CBO maîtrisée ! Les stats MCV multi-colonnes éliminent le Q-Error.',
          hintFeedback: 'Activez Stats Multi-Colonnes (MCV) avec stats fraîches et >= 5 tables.',
        },
      },
    },
  },
};
