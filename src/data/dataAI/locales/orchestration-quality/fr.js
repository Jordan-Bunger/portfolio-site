export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'Ordonnancement DAG & Tâches Dynamiques',
    summary:
      'Visualisez le fan-out/fan-in topologique en 3D, libérez les slots bloqués via capteurs Deferrable et maîtrisez les pics 429 par Backoff Exponentiel.',
    params: {
      sensorMode: {
        label: 'Architecture Capteur',
        options: { 0: 'Blocking Poke (Bloque slots !)', 1: 'Deferrable Async Triggerer' },
      },
      retryBackoff: {
        label: 'Politique de retry',
        options: { 0: 'Retry immédiat (Tempête)', 1: 'Backoff Exponentiel + Jitter' },
      },
      dynamicTasks: { label: 'Tâches dynamiques' },
      workerSlots: { label: 'Slots du pool' },
      transientFail: {
        label: 'Test panne API',
        options: { 0: 'Amont sain', 1: 'Simuler limite 429' },
      },
    },
    architecture: {
      title: 'Ordonnanceur DAG, Triggerer Deferrable & Fan-Out Dynamique',
      nodes: {
        sensor: { label: 'Capteur Deferrable', role: 'Triggerer async occupant 0 slot worker' },
        mapper: { label: 'Mappeur Dynamique', role: 'expand() dynamique sur fichiers découverts' },
        workers: { label: 'Pool de Workers', role: 'Exécution parallèle par vagues bornées' },
        retries: { label: 'Contrôleur Backoff', role: 'Retry exponentiel + jitter sur 429' },
        fanin: { label: 'Agrégateur Fan-In', role: 'Jointure topologique finale' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un DAG impose l’ordre topologique. Le Dynamic Task Mapping découvre les partitions à l’exécution et déploie N tâches parallèles sans code rigide.',
        codeLines: [
          '# Airflow 2+ Dynamic Task Mapping avec capteur Deferrable',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # Fan-Out dynamique !',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            'Que se passe-t-il si 16 runs démarrent des capteurs Blocking Poke simultanément sur un cluster n’ayant que 16 slots worker ?',
          choices: {
            deadlock: 'Les 16 slots sont accaparés par les capteurs en attente, provoquant un interblocage total du cluster',
            autoscale: 'Les capteurs poke libèrent leur slot entre deux vérifications',
            skip: 'L’ordonnanceur saute les capteurs et lance l’aval immédiatement',
          },
          successFeedback: 'Exact ! Utilisez toujours deferrable=True ou mode="reschedule" pour ne jamais saturer le pool.',
          hintFeedback: 'Passez en Blocking Poke et observez Blocked Slots et Deadlock.',
        },
      },
      intermediate: {
        summary:
          'Les capteurs Deferrable délèguent l’attente à une boucle asyncio légère et libèrent 100% des slots worker pour les vagues parallèles.',
        codeLines: [
          '# Remplacer les capteurs poke bloquants par des triggers deferrable',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # libère le slot immédiatement !',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            'Brisez le deadlock : Blocking Poke bloque 3 slots sur 4 et allonge 8 tâches à 64s ! Obtenez Deadlock = NONE, Blocked = 0/4 et <= 20s.',
          successFeedback: 'Deadlock levé ! Deferrable Async libère les 4 slots et conclut en 19s.',
          hintFeedback: 'Passez en Deferrable Async Triggerer en gardant Tâches >= 8.',
        },
      },
      advanced: {
        summary:
          'Lorsque 10 tâches heurtent une API 429, les retries immédiats créent une tempête. Associez Deferrable + Backoff Exponentiel + Jitter.',
        codeLines: [
          '# Fan-out résilient : Capteur Deferrable + Backoff Exponentiel',
          '@task(retries=4, retry_delay=timedelta(seconds=5),',
          '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
          'def fetch_partner_shard(shard_id: int):',
          '    return call_rate_limited_api(shard_id)',
          'fetch_partner_shard.expand(shard_id=range(10))',
        ],
        challenge: {
          prompt:
            'Incident Staff : Sous 429 avec >= 10 tâches et 6 slots, atteignez DAG Health = HEALTHY (0 Blocked, NONE, <= 24s).',
          successFeedback: 'DAG résilient ! Deferrable Async + Backoff absorbent le 429 en 23s.',
          hintFeedback: 'Gardez 429 & >= 10 tâches ; activez Deferrable Async et Backoff Exponentiel + Jitter.',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: 'Idempotence & Swaps Atomiques (WAP)',
    summary:
      'Comparez doublons Blind APPEND, fenêtres vides TRUNCATE+INSERT et Write-Audit-Publish (WAP) atomique sans interruption en 3D.',
    params: {
      writePattern: {
        label: 'Modèle de publication',
        options: {
          0: 'Blind APPEND (Doublons !)',
          1: 'TRUNCATE + INSERT (Vide !)',
          2: 'Write-Audit-Publish (Atomique)',
        },
      },
      auditGate: {
        label: 'Audit pré-publication',
        options: { 0: 'Ignorer audit (Risqué)', 1: 'Exiger sas qualité' },
      },
      rerunCount: { label: 'Relances pipeline' },
      badBatch: {
        label: 'Injecter lot corrompu',
        options: { 0: 'Données valides', 1: 'Lot nul corrompu' },
      },
    },
    architecture: {
      title: 'Branche Write-Audit-Publish (WAP) & Swap Atomique',
      nodes: {
        stage: { label: 'Branche WAP Isolée', role: 'Écrit la partition invisible à la BI' },
        audit: { label: 'Sas Audit Qualité', role: 'Vérifie nulls, unicité PK & volumes' },
        swap: { label: 'Swap Catalogue Atomique', role: 'Fast-forward métadonnées (0s vide)' },
        prod: { label: 'Table Production', role: '1.0x idempotente sans interruption' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un pipeline idempotent vérifie f(f(x)) = f(x) : relancer une journée 3 fois produit exactement 1× lignes, jamais 3× revenus dupliqués.',
        codeLines: [
          '-- Remplacement atomique de partition (DuckDB / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- 3 relances donnent exactement 1.0x lignes',
        ],
        challenge: {
          prompt:
            'Pourquoi TRUNCATE TABLE + INSERT est-il risqué pour la BI par rapport à un Swap Atomique de partition ?',
          choices: {
            empty: 'Toute requête entre TRUNCATE et INSERT lit 0 ligne et affiche 0 $ de chiffre d’affaires',
            dupes: 'TRUNCATE double toutes les lignes',
            slow: 'SQL interdit INSERT après TRUNCATE',
          },
          successFeedback: 'Exact ! Écrivez toujours en staging puis basculez le pointeur atomiquement.',
          hintFeedback: 'Testez TRUNCATE + INSERT et regardez Empty Win grimper à 45s.',
        },
      },
      intermediate: {
        summary:
          'Blind APPEND gonfle les métriques à chaque relance Airflow. Adoptez WAP pour des relances toujours sûres.',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) sur branche isolée',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- Après validation audit, promouvoir main atomiquement :',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            'Stoppez les doublons : 3 relances en Blind APPEND triplent les lignes ! Obtenez Row Mult = 1x, Empty = 0s et WAP SAFE.',
          successFeedback: 'Idempotence parfaite ! WAP garantit 1× lignes et 0s de vide.',
          hintFeedback: 'Passez en Write-Audit-Publish (Atomique) avec >= 3 relances.',
        },
      },
      advanced: {
        summary:
          'WAP couple idempotence et pare-feu qualité : un lot corrompu est bloqué dans la branche invisible sans jamais toucher la Production.',
        codeLines: [
          '-- Sas WAP : vérifier zéro null & volume avant bascule',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- Appeler fast_forward(\'main\') uniquement sur PASS',
          '-- Lot corrompu isolé ; Prod reste 100% propre',
        ],
        challenge: {
          prompt:
            'Défense WAP Staff : Un lot nul corrompu arrive sur 4 relances ! Obtenez 0s Empty, 1x lignes et Prod Clean = CLEAN (WAP SAFE).',
          successFeedback: 'Production protégée ! WAP + Audit ont bloqué le lot corrompu sans coupure.',
          hintFeedback: 'Gardez Lot corrompu & 4 relances ; activez Write-Audit-Publish (Atomique) et Exiger sas qualité.',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: 'Backfills & Relances de Partitions',
    summary:
      'Pilotez un calendrier 3D de partitions, liez la date logique {{ ds }} et isolez le pool backfill pour protéger les SLAs de prod.',
    params: {
      logicalDateSafe: {
        label: 'Liaison de date',
        options: { 0: 'CURRENT_DATE() (Corrompt !)', 1: 'Paramètre logique {{ ds }}' },
      },
      poolIsolation: {
        label: 'Isolation compute',
        options: { 0: 'Pool Prod partagé (Risqué)', 1: 'Pool Backfill dédié' },
      },
      backfillDays: { label: 'Jours de backfill' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: 'Slots Warehouse' },
    },
    architecture: {
      title: 'Backfill Déterministe & Pool de Calcul Isolé',
      nodes: {
        calendar: { label: 'Calendrier Partitions', role: 'Liste les jours à rattraper' },
        'date-bind': { label: 'Liaison {{ ds }}', role: 'Injecte la date logique immuable' },
        pools: { label: 'Pool Backfill Dédié', role: 'Plafonne la concurrence et protège prod' },
        warehouse: { label: 'Lakehouse Partitionné', role: 'Écrasement atomique journalier' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un backfill recalcule des partitions passées après un correctif. Paramétrez toujours sur {{ ds }} — jamais CURRENT_DATE() !',
        codeLines: [
          '# BON : Paramétrage déterministe de partition avec {{ ds }}',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # JAMAIS CURRENT_DATE() ni NOW() dans un SQL backfill !',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            'Le 1er avril vous lancez un backfill de 30 jours de janvier mais le SQL utilise CURRENT_DATE() au lieu de {{ ds }}. Que se passe-t-il ?',
          choices: {
            corrupt: 'Les 30 partitions de janvier sont écrasées par les données du 1er avril, corrompant tout un mois',
            override: 'Airflow réécrit automatiquement CURRENT_DATE() dans le SQL',
            noop: 'L’entrepôt ignore les partitions passées',
          },
          successFeedback: 'Exact ! Paramétrer explicitement par {{ ds }} est la règle n°1 d’un backfill fiable.',
          hintFeedback: 'Mettez Liaison de date sur CURRENT_DATE() et regardez History.',
        },
      },
      intermediate: {
        summary:
          '16 runs simultanés sur le pool partagé épuisent les slots et affament la BI en direct. Isolez toujours dans un pool dédié.',
        codeLines: [
          '# Isoler les backfills dans un pool Airflow dédié et plafonné',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # Protège les SLAs BI de production',
        ],
        challenge: {
          prompt:
            'Stoppez la tempête : CURRENT_DATE() + 16 runs partagés ont corrompu l’historique et affamé Prod ! Obtenez EXACT, PROTECTED, <= 2.0h.',
          successFeedback: 'Backfill propre ! {{ ds }} + Pool dédié boucle 30 jours en ~1.1h sans toucher Prod.',
          hintFeedback: 'Activez Paramètre logique {{ ds }} et Pool Backfill dédié avec max_active_runs >= 4.',
        },
      },
      advanced: {
        summary:
          'Pour 60–90 jours de backfill, allouez 50% des slots à un pool dédié pour rattraper en un shift sans impact prod.',
        codeLines: [
          '# Backfill CLI 60 jours routé vers un pool isolé',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60 jours / 6 slots isolés = 10 vagues (~1.3h, 0 impact prod)")',
          '# {{ ds }} idempotent + pool isolé = rattrapage serein',
        ],
        challenge: {
          prompt:
            'Rattrapage 60j Staff : Avec >= 60 jours et <= 12 slots, atteignez SAFE & FAST (EXACT, PROTECTED, <= 1.5h).',
          successFeedback: 'Rattrapage sans stress ! 6 slots isolés terminent 60 jours en 1.3h avec Prod intact.',
          hintFeedback: 'Gardez >= 60 jours & 12 slots ; activez {{ ds }}, Pool dédié et max_active_runs >= 6.',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: 'Data Contracts & Évolution de Schémas',
    summary:
      'Testez des mutations sur un treillis 3D + sas CI pour voir BACKWARD/FULL_TRANSITIVE stopper les changements cassants avant le merge.',
    params: {
      changeType: {
        label: 'Mutation schéma',
        options: {
          0: 'Champ optionnel + défaut (Sûr)',
          1: 'Supprimer / renommer colonne',
          2: 'Changer type INT → STRING',
        },
      },
      compatMode: {
        label: 'Mode Registry',
        options: { 0: 'NONE (Sans contrôle)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'Sas Contrat CI',
        options: { 0: 'Désactivé (À l’aveugle)', 1: 'Activé (Bloquer PR)' },
      },
      numConsumers: { label: 'Jobs aval' },
    },
    architecture: {
      title: 'Registre Shift-Left de Contrats & Sas CI',
      nodes: {
        producer: { label: 'PR Service Amont', role: 'Détient le contrat Avro/Protobuf' },
        registry: { label: 'Schema Registry', role: 'Applique BACKWARD / FULL_TRANSITIVE' },
        'ci-gate': { label: 'Sas CI Breaking-Change', role: 'Rejette les PR incompatibles avant merge' },
        consumers: { label: 'Consommateurs Aval', role: 'Marts BI, streams & ML protégés' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un Data Contract verrouille schéma et SLA côté producteur. Ajouter un champ optionnel avec défaut est sûr ; supprimer ou retyper casse l’aval.',
        codeLines: [
          '# Évolution additive sûre sous FULL_TRANSITIVE',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            'Sous FULL_TRANSITIVE, quel changement peut être déployé sans synchroniser producteurs et consommateurs en même temps ?',
          choices: {
            optional: 'Ajouter un champ optionnel muni d’une valeur par défaut explicite',
            retype: 'Changer amount_cents de INT en STRING sur place',
            drop: 'Renommer immédiatement customer_id en cust_id',
          },
          successFeedback: 'Exact ! Les champs optionnels avec défaut sont compatibles avant et arrière.',
          hintFeedback: 'Testez chaque mutation sous FULL_TRANSITIVE et regardez CI Gate et Outcome.',
        },
      },
      intermediate: {
        summary:
          'Sans sas CI relié au Registry, un renommage de colonne en PR casse 5 jobs BI et ML durant la nuit.',
        codeLines: [
          '# Étape CI GitHub Actions validant le schéma auprès du Registry',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            'Évitez la panne nocturne : supprimer une colonne a brisé 5 jobs ! Configurez Registry + CI sur BLOCKED IN CI et 0 Broken Jobs.',
          successFeedback: 'Défense shift-left active ! Le sas CI a rejeté la PR avant fusion.',
          hintFeedback: 'Gardez Supprimer colonne & 5+ jobs ; activez BACKWARD/FULL_TRANSITIVE et Sas CI.',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVE garantit la compatibilité sur TOUT l’historique, autorisant des replays multi-mois et upgrades sans coupure.',
        codeLines: [
          '# Imposer FULL_TRANSITIVE sur toutes les versions + blocage CI',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# Pour migrer INT -> STRING sans casse : Expand-Contract !',
          '# 1) Ajouter amount_str optionnel 2) Migrer les lecteurs',
          '# 3) Retirer INT seulement à 0 consommateur actif',
        ],
        challenge: {
          prompt:
            'Gouvernance Staff : INT → STRING menace 6 jobs ! Imposez FULL_TRANSITIVE + CI pour BLOCKED IN CI et 0 Broken Jobs.',
          successFeedback: 'Gouvernance entreprise ! FULL_TRANSITIVE + CI ont bloqué la mutation sans incident.',
          hintFeedback: 'Gardez INT → STRING & 6 jobs ; choisissez FULL_TRANSITIVE et activez Sas Contrat CI.',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: 'Lignage Colonne & Rayon d’Impact',
    summary:
      'Suivez la provenance SQL AST sur 4 couches 3D, supprimez les faux positifs table et migrez sans casse via Expand-Contract.',
    params: {
      targetColIdx: {
        label: 'Colonne modifiée',
        options: {
          0: 'orders.amount_usd (KPI Cœur)',
          1: 'orders.internal_note (Inutilisée)',
          2: 'customers.tier (Feature ML)',
        },
      },
      astColumnLineage: {
        label: 'Résolution lignage',
        options: { 0: 'Niveau table (Bruit)', 1: 'Colonne SQL AST' },
      },
      expandContract: {
        label: 'Stratégie migration',
        options: { 0: 'Renommage dur (Casse !)', 1: 'Alias Expand-Contract' },
      },
      hopDepth: { label: 'Sauts du graphe' },
    },
    architecture: {
      title: 'Graphe de Provenance SQL AST & Analyse Blast-Radius',
      nodes: {
        'ast-parser': { label: 'Parseur SQL AST', role: 'Extraction colonne SQLGlot/OpenLineage' },
        'lineage-graph': { label: 'DAG Colonnes', role: 'Arêtes fines col → col' },
        'blast-calc': { label: 'Moteur Blast-Radius', role: 'Liste exacte des BI & ML touchés' },
        migrate: { label: 'Vue Expand-Contract', role: 'Double alias sans casser l’aval' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le lignage table ne montre que des liens grossiers ; le lignage colonne par AST suit chaque expression jusqu’aux KPIs et modèles ML exacts.',
        codeLines: [
          '-- L’AST SQL trace les dérivations exactes entre CTE et vues',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- lignage : raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- internal_note NON utilisée',
        ],
        challenge: {
          prompt:
            'Vous supprimez orders.internal_note lue par 1 seule vue sur 7 tables aval. Pourquoi le lignage colonne AST surpasse-t-il le lignage table ?',
          choices: {
            precision: 'Il isole exactement la seule vue concernée au lieu d’envoyer 6 fausses alertes aux équipes BI et ML',
            faster_sql: 'Il accélère les requêtes ORDER BY',
            auto_fix: 'Il supprime automatiquement les colonnes inutiles',
          },
          successFeedback: 'Exact ! Une précision chirurgicale supprime la fatigue d’alerte et sécurise le nettoyage.',
          hintFeedback: 'Sélectionnez orders.internal_note et comparez Niveau table vs Colonne SQL AST.',
        },
      },
      intermediate: {
        summary:
          'Les bots bruyants au niveau table sont vite ignorés. Passer au parsing AST SQLGlot/OpenLineage rétablit 100% de précision.',
        codeLines: [
          '-- Interroger le graphe récursif de provenance colonne',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            'Éliminez les fausses alertes : orders.internal_note a déclenché 6 faux positifs (14% Précision) ! Atteignez 100% Precision (0 False Alarms, SAFE).',
          successFeedback: '100% de précision chirurgicale ! L’AST isole le seul modèle concerné.',
          hintFeedback: 'Gardez orders.internal_note et passez en Colonne SQL AST.',
        },
      },
      advanced: {
        summary:
          'Pour renommer une colonne critique comme orders.amount_usd, combinez lignage AST et alias Expand-Contract pour zéro rupture.',
        codeLines: [
          '-- Expand-Contract : exposer ancien ET nouveau nom sans casse',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- alias jusqu’à 0 lecteur',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            'Refactor sans coupure Staff : renommer orders.amount_usd (4 sauts) casse 5 modèles ! Obtenez 100% Precision, 0 Broken Jobs et SAFE.',
          successFeedback: 'Refactor sans casse ! SQL AST + Expand-Contract offrent 100% de précision et 0 panne.',
          hintFeedback: 'Gardez orders.amount_usd & 4 sauts ; activez Colonne SQL AST et Alias Expand-Contract.',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: 'SLAs de Fraîcheur & Disjoncteurs (Breakers)',
    summary:
      'Regardez des jauges 3D déclencher un Disjoncteur Haute Tension et dérouter le serving ML vers un Snapshot Last-Known-Good propre.',
    params: {
      circuitBreakerOn: {
        label: 'Circuit Breaker',
        options: { 0: 'Désactivé (Alerte seule)', 1: 'Activé (Stopper mauvais lot)' },
      },
      fallbackSnapshotOn: {
        label: 'Fallback LKG Snapshot',
        options: { 0: 'Aucun (Panne dure)', 1: 'Épingler Last-Known-Good' },
      },
      nullRatePct: { label: '% Nulls (Max 5%)' },
      rowDropPct: { label: '% Chute lignes (Max 20%)' },
      delayMins: { label: 'Retard fraîcheur (min)' },
    },
    architecture: {
      title: 'Observabilité Données, SLAs & Circuit Breaker ML',
      nodes: {
        observer: { label: 'Télémétrie Lot', role: 'Mesure nulls, volume & fraîcheur' },
        rules: { label: 'Seuils d’Anomalie', role: 'Null <= 5% · Chute <= 20% · SLA <= 45m' },
        breaker: { label: 'Disjoncteur Qualité', role: 'Bloque la promotion avant d’empoisonner ML' },
        fallback: { label: 'Bypass LKG Snapshot', role: 'Maintient 99.9% uptime sur version propre' },
        serving: { label: 'Serving BI & ML', role: 'Prédictions en ligne & KPIs protégés' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Alerter après publication arrive trop tard. Un Data Circuit Breaker vérifie les bornes AVANT promotion et stoppe les mauvais lots.',
        codeLines: [
          '# Data Circuit Breaker protégeant les features ML',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # Ne PAS écraser la prod !',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            'Pourquoi associer un Circuit Breaker à un Fallback Last-Known-Good (LKG) vaut-il mieux qu’un simple arrêt sans fallback ?',
          choices: {
            both: 'Il empêche d’empoisonner les prédictions ML tout en gardant le service disponible à 99.9% sur le dernier snapshot vérifié',
            fix: 'LKG répare automatiquement les bugs amont',
            faster: 'LKG rend inutile le suivi de fraîcheur',
          },
          successFeedback: 'Exact ! Des features vérifiées légèrement anciennes battent toujours des NaN corrompus ou des erreurs 500.',
          hintFeedback: 'Comparez Serving avec Breaker ON en alternant Fallback LKG OFF vs ON.',
        },
      },
      intermediate: {
        summary:
          'Les alertes passives laissent 15% de nulls et 40% de chute empoisonner le modèle ML. Activez le Circuit Breaker pour bloquer la promotion.',
        codeLines: [
          '# Sas qualité actif (Great Expectations / Soda / dbt tests)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# En cas d’échec : garder l’alias sur le snapshot Iceberg précédent',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            'Stoppez l’empoisonnement ML : 15% nulls & 40% chute ont pollué le modèle ! Activez le Breaker pour PROTECTED et SAFE FALLBACK.',
          successFeedback: 'Modèle ML protégé ! Le disjoncteur a bloqué l’anomalie et basculé sur LKG.',
          hintFeedback: 'Gardez Nulls >= 15% & Chute >= 40% et activez Circuit Breaker.',
        },
      },
      advanced: {
        summary:
          'Lors d’un triple incident (20% nulls + 50% chute + 60m retard), Breaker ET Fallback LKG doivent agir ensemble pour 99.9% d’uptime.',
        codeLines: [
          '# Garde-fou intégral (Disjoncteur + Alias LKG)',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            'Défense Triple Incident Staff : Sous 20% nulls, 50% chute & 60m, évitez ML Poisoned ET Hard Outage (SAFE FALLBACK, Uptime >= 99%) !',
          successFeedback: 'Dégradation gracieuse ! Breaker + LKG maintiennent ML protégé à 99.9% d’uptime.',
          hintFeedback: 'Gardez 20% nulls, 50% chute & 60m ; activez Circuit Breaker ET Épingler Last-Known-Good.',
        },
      },
    },
  },
};
