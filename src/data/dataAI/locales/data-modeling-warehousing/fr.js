export default {
  'star-vs-snowflake-schemas': {
    title: 'Schémas en Étoile vs. Flocon',
    summary:
      'Comparez les schémas en Étoile (1 saut) aux chaînes Flocon 3NF en 3D et mesurez l’impact des clés de substitution sur la latence OLAP.',
    params: {
      schemaType: {
        label: 'Topologie du schéma',
        options: { 0: 'Étoile (Dénormalisé)', 1: 'Flocon (Chaînes 3NF)', 2: 'Outrigger Hybride' },
      },
      snowflakeDepth: { label: 'Profondeur 3NF' },
      useSurrogateKeys: {
        label: 'Stratégie de clés',
        options: { 0: 'Clés naturelles composées', 1: 'Clés de substitution INT64' },
      },
      factMillions: { label: 'Lignes de faits (M)' },
      dimScale: { label: 'Cardinalité Dim' },
    },
    architecture: {
      title: 'Pipeline de Requête Étoile vs. Flocon',
      nodes: {
        'dim-filter': { label: 'Filtres de dimensions', role: 'Appliquer les prédicats BI' },
        'dim-chains': { label: 'Traversée hiérarchique', role: '0 saut extra (Étoile) vs N sauts 3NF' },
        'key-bridge': { label: 'Hachage clé INT64', role: 'Sondes Bloom/Hash compactes' },
        'fact-core': { label: 'Noyau de faits', role: 'Scan colonnaire de fact_sales' },
        'bi-serve': { label: 'Roll-Up sémantique BI', role: 'Agrégation GROUP BY basse latence' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un schéma en Étoile garde les hiérarchies dénormalisées dans de larges dimensions afin de joindre la table de faits centrale en un seul saut.',
        codeLines: [
          '-- Schéma en Étoile : jointures en 1 saut depuis fact_sales',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Pourquoi les entrepôts colonnaires modernes (BigQuery, Snowflake, DuckDB) privilégient-ils l’Étoile au Flocon 3NF pour la BI ?',
          choices: {
            joins: 'Les dimensions dénormalisées suppriment les chaînes de jointures et le dictionnaire colonnaire compresse les chaînes répétées à coût quasi nul',
            nosql: 'Les moteurs colonnaires ne supportent pas plus de deux JOIN',
            smaller: 'L’Étoile supprime toutes les chaînes dupliquées avant compression',
          },
          successFeedback: 'Exact ! Les dimensions sont petites face aux faits et la compression par dictionnaire rend la dénormalisation quasi gratuite.',
          hintFeedback: 'Comparez Query ms et Join Hops entre Étoile et Flocon (Profondeur 3).',
        },
      },
      intermediate: {
        summary:
          'Les clés de substitution entières découplent l’entrepôt des clés métier mutables, réduisent la taille des faits et accélèrent les tables de hachage.',
        codeLines: [
          '-- Le schéma Flocon impose des jointures 3NF en cascade',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            'Réparez le Mart : Flocon + clés naturelles dépassent 180 ms. Réduisez Join Hops à 4 et Query ms sous 75 ms avec >= 80M lignes de faits.',
          successFeedback: 'Mart optimisé ! Étoile + clés INT64 suppriment les jointures en cascade et divisent la latence par deux.',
          hintFeedback: 'Choisissez Étoile (Dénormalisé) et Clés de substitution INT64.',
        },
      },
      advanced: {
        summary:
          'Au-delà de 100M de faits, chaque octet supplémentaire de clé étrangère alourdit mémoire et stockage ; les outriggers restent réservés aux sous-dimensions géantes.',
        codeLines: [
          '-- Star-Join Bloom Pushdown avec clés de substitution INT64',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- Les clés entières accélèrent le filtrage vectorisé',
        ],
        challenge: {
          prompt:
            'Défi Staff : À >= 120M lignes et Cardinalité Dim >= 4, atteignez BI Score = 100, Join Hops = 4 et Query ms <= 105 ms.',
          successFeedback: 'Design Kimball exemplaire ! Étoile + INT64 obtient 100/100 BI Score sous 105 ms.',
          hintFeedback: 'Activez Étoile + Clés INT64 en gardant Lignes >= 120 et Cardinalité >= 4.',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: 'Dimensions à Évolution Lente (SCD 1–6)',
    summary:
      'Visualisez le versionnage temporel SCD Types 1, 2, 3, 4 et 6 en 3D, détectez les fuites temporelles et évaluez les mini-dimensions Type 4.',
    params: {
      scdType: {
        label: 'Stratégie SCD',
        options: {
          0: 'Type 1 (Écrasement)',
          1: 'Type 2 (Lignes datées)',
          2: 'Type 3 (Colonne préc.)',
          3: 'Type 4 (Mini-Dimension)',
          4: 'Type 6 (Hybride 1+2+3)',
        },
      },
      pitJoinEnabled: {
        label: 'Mode de jointure faits',
        options: { 0: 'Dernière ligne seule (Bug !)', 1: 'Point-in-Time BETWEEN' },
      },
      historyChanges: { label: 'Changements d’état' },
      rapidAttrChurn: { label: 'Rotation rapide' },
    },
    architecture: {
      title: 'Pipeline Temporel SCD & Jointure Point-in-Time',
      nodes: {
        'cdc-diff': { label: 'Diff Hash CDC', role: 'Détecter les changements d’attributs' },
        'scd-merge': { label: 'Moteur MERGE SCD', role: 'Clore l’intervalle + insérer nouveau SK' },
        'dim-table': { label: 'Dimension versionnée', role: '[valid_from, valid_to) + mini-dim' },
        'pit-join': { label: 'Jointure As-Of', role: 'Associer order_ts à la fenêtre active' },
        'bi-view': { label: 'Mart As-Was & As-Is', role: 'Audit historique + vue courante' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Type 1 écrase l’historique sur place, tandis que Type 2 ajoute une ligne avec intervalles [valid_from, valid_to) pour préserver l’état passé exact.',
        codeLines: [
          '-- Jointure point-in-time SCD Type 2 (intervalle semi-ouvert)',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            'Qu’advient-il des revenus historiques par offre si l’entrepôt utilise SCD Type 1 quand un client Basic passe en Enterprise ?',
          choices: {
            rewrite: 'Toutes les commandes Basic passées sont réécrites rétroactivement en Enterprise, faussant les cohortes',
            preserve: 'Les commandes passées gardent Basic via le cache SQL',
            error: 'La base rejette l’UPDATE par verrou de clé étrangère',
          },
          successFeedback: 'Parfait ! Type 1 efface l’histoire ; finance, conformité et ML exigent Type 2, 4 ou 6.',
          hintFeedback: 'Passez en Type 1 et observez PIT Acc chuter.',
        },
      },
      intermediate: {
        summary:
          'Même en Type 2, joindre uniquement sur is_current = TRUE provoque une fuite temporelle. Joignez toujours sur [valid_from, valid_to) ou le SK historique.',
        codeLines: [
          '-- MERGE atomique fermant la version SCD2 précédente et insérant la nouvelle',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- Suivi de l’INSERT de la version [eff_ts, 9999-12-31)',
        ],
        challenge: {
          prompt:
            'Corrigez la fuite : 3 faits historiques fuient vers Enterprise ! Atteignez 100% PIT Acc, 0 Leaked et vue As-Is native (Type 6 Hybride).',
          successFeedback: 'Zéro fuite + double lecture As-Was/As-Is ! Type 6 réunit lignes Type 2 et colonne courante Type 1.',
          hintFeedback: 'Choisissez Type 6 (Hybride 1+2+3) et Point-in-Time BETWEEN.',
        },
      },
      advanced: {
        summary:
          'Si quelques attributs varient chaque jour sur 50M de clients, Type 2 pur explose en volume. SCD Type 4 isole ces attributs dans une Mini-Dimension compacte.',
        codeLines: [
          '-- SCD Type 4 : isoler les attributs très volatils dans dim_customer_mini',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- Empêche la multiplication de la dimension de base 50M',
        ],
        challenge: {
          prompt:
            'Défi Staff : Avec 4 changements et Rotation = 4, maintenez 100% PIT Acc (0 Leaked) avec Stockage <= 1.5x.',
          successFeedback: 'Excellent ! Type 4 isole le churn dans une Mini-Dimension (1.28x au lieu de 3.9x+).',
          hintFeedback: 'Sélectionnez Type 4 (Mini-Dimension) avec Point-in-Time BETWEEN.',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: 'Granularité des Faits & Dims Conformées',
    summary:
      'Examinez les faits Transaction, Snapshot Périodique et Accumulatif en 3D, déjouez les pièges fan-out et sécurisez les soldes semi-additifs.',
    params: {
      factType: {
        label: 'Archétype de fait',
        options: { 0: 'Fait transactionnel', 1: 'Snapshot périodique', 2: 'Snapshot accumulatif' },
      },
      grainMatch: {
        label: 'Stratégie multi-faits',
        options: { 0: 'Jointure directe (Fan-Out !)', 1: 'Drill-Across conformé' },
      },
      semiAdditiveSafe: {
        label: 'Agrégation de solde',
        options: { 0: 'SUM() naïf dans le temps', 1: 'Fin de période / AVG sûr' },
      },
      linesPerOrder: { label: 'Lignes par commande' },
      snapshotDays: { label: 'Jours de snapshot' },
    },
    architecture: {
      title: 'Matrice Bus Kimball & Drill-Across Multi-Faits',
      nodes: {
        'grain-spec': { label: 'Contrat de grain', role: 'Transaction / Périodique / Accumulatif' },
        'conformed-dim': { label: 'Dims conformées', role: 'Clés partagées dim_date & dim_customer' },
        additivity: { label: 'Garde d’additivité', role: 'SUM additif vs LAST semi-additif' },
        'bus-matrix': { label: 'Jointure CTE Drill-Across', role: 'Pré-agréger chaque fait avant jointure' },
        'kpi-layer': { label: 'Couche sémantique KPI', role: 'Indicateurs garantis sans fan-out' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Chaque table de faits doit déclarer un grain atomique unique. Joindre directement en-têtes et lignes de commande multiplie les montants d’en-tête.',
        codeLines: [
          '-- Drill-Across sûr : pré-agréger chaque fait sur dim_date',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            'Une commande avec 20 $ de port a 5 lignes. Que donne un JOIN direct en-tête ↔ lignes suivi de SUM(shipping_usd) ?',
          choices: {
            fanout: 'Le port est compté 5× (100 $ au lieu de 20 $) par effet fan-out 1:N',
            dedup: 'SQL déduplique automatiquement les mesures d’en-tête par clé primaire',
            null: 'SUM(shipping_usd) renvoie NULL en cas de grains mixtes',
          },
          successFeedback: 'Bien vu ! Pré-agrégez chaque fait séparément sur les Dimensions Conformées.',
          hintFeedback: 'Essayez Jointure directe (Fan-Out !) avec 5 lignes et vérifiez Rev Error.',
        },
      },
      intermediate: {
        summary:
          'Les Dimensions Conformées forment la matrice bus d’entreprise : des clés identiques entre Ventes, Stock et Facturation sécurisent le Drill-Across.',
        codeLines: [
          '-- Snapshot accumulatif mesurant les jalons d’une commande',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            'Corrigez le piège Chasm : la jointure directe gonfle le revenu de +400% (5×). Rétablissez Drill-Across = SAFE et 0% Rev Error avec >= 5 lignes.',
          successFeedback: 'Fan-out éliminé ! La pré-agrégation sur Dimensions Conformées ramène l’erreur à 0%.',
          hintFeedback: 'Passez en Drill-Across conformé en gardant Lignes >= 5.',
        },
      },
      advanced: {
        summary:
          'Les Snapshots Périodiques (soldes, stocks) sont semi-additifs : sommables entre comptes un même jour, mais jamais sur plusieurs jours.',
        codeLines: [
          '-- Snapshot semi-additif : SUM sur les comptes, LAST dans le temps',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            'Défi Staff : Sur un Snapshot périodique >= 7 jours, supprimez fan-out ET inflation de solde (Rev +0%, Bal +0%, SAFE).',
          successFeedback: 'Couche sémantique certifiée ! Fan-out et semi-additivité sont parfaitement maîtrisés.',
          hintFeedback: 'Gardez Snapshot périodique & Jours >= 7, puis activez Drill-Across conformé et Fin de période / AVG sûr.',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: 'Architecture Lakehouse Médaillon',
    summary:
      'Suivez les flux 3D Bronze, Silver et Gold, déviez les lignes corrompues en Quarantaine et compactez les petits fichiers Parquet.',
    params: {
      incrementalMode: {
        label: 'Mode de traitement',
        options: { 0: 'Recalcul complet', 1: 'MERGE incrémental' },
      },
      quarantineGate: {
        label: 'Sas de qualité',
        options: { 0: 'Laisser passer (Risqué)', 1: 'Quarantaine Dead-Letter' },
      },
      compactionOn: {
        label: 'Compactage',
        options: { 0: 'Petits fichiers dispersés', 1: 'OPTIMIZE Bin-Pack' },
      },
      badRecordPct: { label: '% Entrées invalides' },
      numSources: { label: 'Sources amont' },
    },
    architecture: {
      title: 'Pipeline Lakehouse Bronze → Silver → Gold',
      nodes: {
        bronze: { label: 'Zone Bronze Brute', role: 'Journal immuable append-only rejouable' },
        quarantine: { label: 'Coffre Dead-Letter', role: 'Isole les payloads invalides' },
        silver: { label: 'Silver Conformé', role: 'Parquet dédupliqué, typé & compacté' },
        gold: { label: 'Marts Gold', role: 'Marts en étoile & tables de features ML' },
      },
    },
    tiers: {
      basic: {
        summary:
          'L’architecture Médaillon organise le stockage objet en trois niveaux de confiance : Bronze brut immuable, Silver nettoyé/dédupliqué et Gold prêt pour la BI/IA.',
        codeLines: [
          '-- Couche Silver : dédupliquer et filtrer les clés nulles depuis Bronze',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            'Pourquoi Bronze doit-il rester immuable (append-only) plutôt que de supprimer immédiatement les lignes malformées ?',
          choices: {
            replay: 'Conserver les bruts permet de corriger un bug de parsing et de rejouer Silver/Gold de façon déterministe sans perte',
            faster: 'Le stockage objet ne peut pas effacer de fichiers en Silver',
            bi: 'Les tableaux de bord BI doivent requêter directement le JSON brut Bronze',
          },
          successFeedback: 'Exact ! Bronze immuable est votre filet de sécurité pour tout rejeu historique.',
          hintFeedback: 'Imaginez un bug Silver supprimant des commandes valides pendant deux jours.',
        },
      },
      intermediate: {
        summary:
          'Au lieu de faire échouer tout le batch sur un événement invalide, Silver route les erreurs en Quarantaine tandis que le MERGE incrémental tient le SLA.',
        codeLines: [
          '-- MERGE Silver incrémental avec quarantaine des lignes invalides',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            'Réparez le pipeline : 12% d’erreurs polluent Gold (88%) et le recalcul dépasse 60s. Rétablissez 100% Pureté et Freshness <= 60s.',
          successFeedback: 'Lakehouse sain ! La Quarantaine protège Gold à 100% et le MERGE tient le SLA.',
          hintFeedback: 'Activez Quarantaine Dead-Letter et MERGE incrémental.',
        },
      },
      advanced: {
        summary:
          'L’ingestion streaming génère des milliers de petits Parquet. OPTIMIZE bin-packing + Z-Order restaure les performances de scan et réduit le coût métadonnées.',
        codeLines: [
          '-- Compacter les petits fichiers Parquet et purger les anciens snapshots',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            'Ops Lakehouse Staff : Avec >= 5 sources et >= 14% d’erreurs, atteignez SLA = MET (100% Pureté, Silver Files <= 12, Freshness <= 55s, Coût <= $25).',
          successFeedback: 'Lakehouse prêt pour la production ! MERGE + Quarantaine + OPTIMIZE respectent tous les objectifs.',
          hintFeedback: 'Activez MERGE incrémental, Quarantaine Dead-Letter et OPTIMIZE Bin-Pack.',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Snapshots de Tables Iceberg & Delta',
    summary:
      'Inspectez les arbres de snapshots Iceberg/Delta en 3D, comparez Copy-on-Write vs Merge-on-Read, conflits OCC et Time Travel.',
    params: {
      writeMode: {
        label: 'Stratégie ligne',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: '% Lignes modifiées' },
      concurrentWriters: { label: 'Écrivains concurrents' },
      compactionLag: { label: 'Deltas non compactés' },
      timeTravelSnap: { label: 'Snap Time-Travel' },
    },
    architecture: {
      title: 'Arbre Immuable de Snapshots & Commits ACID',
      nodes: {
        catalog: { label: 'Pointeur Catalogue', role: 'CAS atomique vers dernier metadata.json' },
        manifests: { label: 'Arbre de Manifestes', role: 'Bornes de partitions et statistiques' },
        storage: { label: 'Parquet + Delete Vecs', role: 'Blocs immuables & deletes MoR' },
        occ: { label: 'Validateur OCC', role: 'Détecte les commits concurrents en conflit' },
        reader: { label: 'Lecteur Time-Travel', role: 'Snapshot Isolation sans verrou' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Iceberg et Delta apportent ACID et time travel au stockage objet en écrivant de nouveaux Parquet puis en basculant atomiquement un pointeur catalogue.',
        codeLines: [
          '-- Interroger un snapshot Iceberg historique pour audit/rollback',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- Les lecteurs voient S2 stable pendant les commits S4',
        ],
        challenge: {
          prompt:
            'Comment Iceberg et Delta permettent-ils de lire S2 sans verrou pendant que des écrivains publient S4 sur S3/GCS ?',
          choices: {
            immutable: 'Les fichiers Parquet et manifestes sont immuables ; chaque snapshot pointe vers son jeu exact de fichiers jusqu’à expire_snapshots()',
            lock: 'Le stockage objet bloque les écrivains via verrous POSIX',
            copy: 'Chaque commit duplique 100% des fichiers dans un autre bucket',
          },
          successFeedback: 'Exact ! Le partage structurel de fichiers Parquet immuables offre une Snapshot Isolation sans verrou.',
          hintFeedback: 'Déplacez Snap Time-Travel de S4 à S2 et observez les blocs Parquet partagés.',
        },
      },
      intermediate: {
        summary:
          'Copy-on-Write offre des lectures rapides mais amplifie l’écriture sur les petits upserts CDC ; Merge-on-Read ajoute de légers vecteurs de suppression.',
        codeLines: [
          '-- Activer Merge-on-Read pour les tables CDC à forts upserts',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            'Corrigez l’amplification d’écriture : 4% CDC avec 4 écrivains montent Write Amp à 10.5x et 5+ OCC Retries. Descendez Write Amp < 2.0x et OCC <= 2.',
          successFeedback: 'CDC maîtrisé ! Merge-on-Read supprime les réécritures complètes et réduit les conflits OCC.',
          hintFeedback: 'Passez en Merge-on-Read (MoR) avec <= 6% Updates et >= 4 écrivains.',
        },
      },
      advanced: {
        summary:
          'Merge-on-Read reporte le coût sur la lecture ; sans compactage régulier, les delete vectors ralentissent la BI. Planifiez rewrite_data_files().',
        codeLines: [
          '-- Compacter les delete vectors MoR en Parquet propre',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- Garde la vitesse MoR tout en limitant le surcoût lecture < 10%',
        ],
        challenge: {
          prompt:
            'Maintenance Staff : Gardez MoR, >= 4 écrivains et Time-Travel = S2, mais compactez pour Read Merge <= +8% et Write Amp <= 1.5x.',
          successFeedback: 'Maintenance équilibrée ! 0 delta en attente maintient des écritures rapides et +7% en lecture.',
          hintFeedback: 'Réduisez Deltas non compactés à 0 avec MoR, >= 4 écrivains et Snap = 2.',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault & Compromis de Normalisation',
    summary:
      'Explorez une constellation 3D Hub–Link–Satellite, voyez l’explosion de jointures sur Raw Vault et ajoutez des Information Marts PIT/Bridge.',
    params: {
      vaultPattern: {
        label: 'Modèle d’architecture',
        options: { 0: 'Raw Vault seul (BI direct)', 1: 'Vault + Marts PIT/Bridge', 2: 'Mart Étoile direct' },
      },
      sourceSystems: { label: 'Systèmes sources' },
      schemaDriftFreq: { label: 'Taux de dérive' },
      auditRequired: {
        label: 'Audit réglementaire',
        options: { 0: 'Optionnel', 1: 'Audit immuable strict' },
      },
    },
    architecture: {
      title: 'Pipeline Data Vault 2.0 & Information Marts PIT',
      nodes: {
        hubs: { label: 'Hubs (Clés métier)', role: 'Entités immuables indexées par hash' },
        links: { label: 'Links (Relations M:N)', role: 'Associations indépendantes du grain' },
        satellites: { label: 'Satellites (Contexte)', role: 'Historique insert-only par source' },
        'pit-bridge': { label: 'Tables PIT & Bridge', role: 'Pré-alignent les dates des Satellites' },
        'info-mart': { label: 'Information Mart Star', role: 'Couche BI rapide en 4 jointures' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0 découpe les entités en trois briques insert-only : Hubs (clés métier), Links (relations M:N) et Satellites (contexte historisé par source).',
        codeLines: [
          '-- Tables cœur Data Vault 2.0 : Hub + Satellite (insert-only)',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            'Pourquoi exposer un Raw Data Vault directement aux outils BI libre-service est-il un anti-pattern ?',
          choices: {
            joins: 'Reconstruire une entité à travers Hubs, Links et Satellites par source impose des dizaines de jointures temporelles sans Marts PIT/Bridge',
            nomath: 'Les tables Data Vault ne stockent pas de mesures numériques',
            nosql: 'SQL ne sait pas joindre Hubs et Satellites par clé de hachage',
          },
          successFeedback: 'Exact ! Data Vault optimise l’agilité d’ingestion et l’audit ; les Marts PIT/Bridge optimisent la lecture BI.',
          hintFeedback: 'Comparez BI Joins et BI Latency entre Raw Vault seul et Vault + Marts PIT/Bridge.',
        },
      },
      intermediate: {
        summary:
          'Les tables Point-in-Time (PIT) pré-alignent le load_ts actif de plusieurs Satellites par date, changeant des jointures d’intervalle en simples équi-jointures.',
        codeLines: [
          '-- Table PIT alignant plusieurs Satellites en dimension Étoile',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            'Débloquez la BI : Raw Vault direct sur 5 sources impose 15 jointures (~485 ms). Gardez 100% Audit avec <= 4 BI Joins et < 80 ms.',
          successFeedback: 'Le meilleur des deux mondes ! PIT & Bridge gardent 100% d’audit avec 4 jointures BI rapides.',
          hintFeedback: 'Choisissez Vault + Marts PIT/Bridge avec >= 5 systèmes sources.',
        },
      },
      advanced: {
        summary:
          'Étoile directe vs Data Vault + PIT est un arbitrage assumé : 1–2 sources stables favorisent l’Étoile, tandis que 6+ sources régulées et mouvantes rentabilisent Vault.',
        codeLines: [
          '-- 6e source instable en Data Vault = 1 Satellite isolé (0 casse Hub)',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- Les autres Satellites et vues PIT restent intacts',
        ],
        challenge: {
          prompt:
            'Arbitrage Staff : Avec >= 6 sources, Dérive = 5 et Audit strict, abaissez Drift Cost < 12h avec 100% Audit et BI Latency <= 75 ms.',
          successFeedback: 'Excellent arbitrage Staff ! Vault + PIT/Bridge réduit le refactoring de 96h à 8h avec audit complet.',
          hintFeedback: 'Activez Vault + Marts PIT/Bridge en conservant >= 6 sources, Dérive = 5 et Audit strict.',
        },
      },
    },
  },
};
