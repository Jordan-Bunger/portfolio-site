export default {
  'dag-scheduling-dynamic-tasks': {
    title: 'DAG-Scheduling & Dynamische Tasks',
    summary:
      'Visualisiere topologisches Fan-Out/Fan-In in 3D, befreie blockierte Worker-Slots per Deferrable Async Sensor und zähme 429-Stürme mit Exponential Backoff.',
    params: {
      sensorMode: {
        label: 'Sensor-Architektur',
        options: { 0: 'Blocking Poke (Belegt Slots!)', 1: 'Deferrable Async Triggerer' },
      },
      retryBackoff: {
        label: 'Retry-Strategie',
        options: { 0: 'Sofort-Retry (Sturm)', 1: 'Exponential Backoff + Jitter' },
      },
      dynamicTasks: { label: 'Dynamische Tasks' },
      workerSlots: { label: 'Worker-Pool-Slots' },
      transientFail: {
        label: 'API-Störungstest',
        options: { 0: 'Sauberer Upstream', 1: '429 Rate-Limit simulieren' },
      },
    },
    architecture: {
      title: 'Orchestrator DAG-Scheduler, Deferrable Triggerer & Dynamic Fan-Out',
      nodes: {
        sensor: { label: 'Deferrable Sensor', role: 'Async-Triggerer mit 0 belegten Worker-Slots' },
        mapper: { label: 'Dynamic Task Mapper', role: 'Laufzeit-expand() über gefundene Dateien' },
        workers: { label: 'Worker-Slot-Pool', role: 'Begrenzte parallele Wellen-Ausführung' },
        retries: { label: 'Backoff-Steuerung', role: 'Exponential Retry + Jitter bei 429' },
        fanin: { label: 'Fan-In-Aggregator', role: 'Topologischer Join nach allen Tasks' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein DAG sichert topologische Reihenfolge. Dynamic Task Mapping entdeckt Partitionen zur Laufzeit und fächert N parallele Tasks ohne starren Code auf.',
        codeLines: [
          '# Airflow 2+ Dynamic Task Mapping mit Deferrable Sensor',
          'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
          '@task(retries=3, retry_exponential_backoff=True)',
          'def process_file(path: str): return transform(path)',
          'mapped = process_file.expand(path=list_files())  # Dynamic Fan-Out!',
          'wait_files >> mapped >> publish_gold()',
        ],
        challenge: {
          prompt:
            'Was passiert, wenn 16 DAG-Läufe gleichzeitig Blocking Poke-Sensoren auf einem Cluster mit nur 16 Worker-Slots starten?',
          choices: {
            deadlock: 'Alle 16 Worker-Slots werden von wartenden Sensoren belegt — der Cluster gerät in einen Deadlock und kein echter Task kann laufen',
            autoscale: 'Poke-Sensoren geben ihren Slot zwischen Checks automatisch frei',
            skip: 'Der Scheduler überspringt Sensoren und startet Folge-Tasks sofort',
          },
          successFeedback: 'Genau! Nutze stets deferrable=True oder mode="reschedule", damit wartende Sensoren keine Worker blockieren.',
          hintFeedback: 'Wechsle auf Blocking Poke und prüfe Blocked Slots sowie Deadlock.',
        },
      },
      intermediate: {
        summary:
          'Deferrable Sensoren lagern das Warten auf eine schlanke Async-Triggerer-Schleife aus und geben 100% der Worker-Slots für parallele Wellen frei.',
        codeLines: [
          '# Blockierende Poke-Sensoren durch leichte Deferrable Trigger ersetzen',
          'wait_upstream = S3KeySensor(',
          '    task_id="wait_bronze", bucket_name="lake",',
          '    deferrable=True,  # gibt den Worker-Slot sofort frei!',
          '    poke_interval=30, timeout=3600,',
          ')',
        ],
        challenge: {
          prompt:
            'Deadlock lösen: Blocking Poke hält 3 von 4 Slots und streckt 8 Tasks auf 64s! Erreiche Deadlock = NONE, Blocked = 0/4 und Makespan <= 20s.',
          successFeedback: 'Deadlock gesprengt! Deferrable Async befreit alle 4 Slots und drückt die Laufzeit auf 19s.',
          hintFeedback: 'Schalte Sensor-Architektur auf Deferrable Async Triggerer bei >= 8 Tasks.',
        },
      },
      advanced: {
        summary:
          'Treffen 10 dynamische Tasks gleichzeitig auf ein 429-Rate-Limit, lösen Sofort-Retries einen Thundering Herd aus — kombiniere Deferrable + Exponential Backoff.',
        codeLines: [
          '# Resilientes Fan-Out: Deferrable Sensor + Exponential Backoff',
          '@task(retries=4, retry_delay=timedelta(seconds=5),',
          '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
          'def fetch_partner_shard(shard_id: int):',
          '    return call_rate_limited_api(shard_id)',
          'fetch_partner_shard.expand(shard_id=range(10))',
        ],
        challenge: {
          prompt:
            'Staff-Incident: Erreiche unter 429 Rate-Limit mit >= 10 Tasks und 6 Slots DAG Health = HEALTHY (0 Blocked, Deadlock = NONE, <= 24s)!',
          successFeedback: 'Resilienter DAG aktiv! Deferrable Async + Exponential Backoff bewältigen 429 in 23s.',
          hintFeedback: 'Behalte 429 & >= 10 Tasks; aktiviere Deferrable Async und Exponential Backoff + Jitter.',
        },
      },
    },
  },
  'idempotency-atomic-swaps': {
    title: 'Idempotenz & Atomare Swaps (WAP)',
    summary:
      'Vergleiche Blind-APPEND-Duplikate, TRUNCATE-Downtime und ausfallfreie Write-Audit-Publish (WAP) Atomic Partition Swaps in 3D.',
    params: {
      writePattern: {
        label: 'Publish-Muster',
        options: {
          0: 'Blind APPEND (Duplikate!)',
          1: 'TRUNCATE + INSERT (Leerzeit!)',
          2: 'Write-Audit-Publish (Atomar)',
        },
      },
      auditGate: {
        label: 'Pre-Publish-Audit',
        options: { 0: 'Audit überspringen (Riskant)', 1: 'Qualitätstor erzwingen' },
      },
      rerunCount: { label: 'Pipeline-Wiederholungen' },
      badBatch: {
        label: 'Fehlerbatch injizieren',
        options: { 0: 'Gültige Daten', 1: 'Korrupter Null-Batch' },
      },
    },
    architecture: {
      title: 'Write-Audit-Publish (WAP) Branching & Atomarer Swap',
      nodes: {
        stage: { label: 'Isolierter WAP-Branch', role: 'Schreibt Zielpartition unsichtbar vorab' },
        audit: { label: 'Pre-Publish Audit-Tor', role: 'Prüft Nulls, PK-Eindeutigkeit & Zeilenzahl' },
        swap: { label: 'Atomarer Katalog-Swap', role: 'Sofortiges Metadaten-Fast-Forward (0s)' },
        prod: { label: 'Produktionstabelle', role: '1.0x idempotente, ausfallfreie Auslieferung' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Eine idempotente Pipeline erfüllt f(f(x)) = f(x): Drei Wiederholungen desselben Tages liefern exakt 1× Zeilen statt 3× verdoppelten Umsatz.',
        codeLines: [
          '-- Atomares Partition-Overwrite (DuckDB / BigQuery / Spark / Iceberg)',
          'INSERT OVERWRITE TABLE gold_daily_sales',
          'PARTITION (dt = \'2026-04-01\')',
          'SELECT region, SUM(net_revenue) AS rev',
          'FROM silver_orders WHERE order_date = \'2026-04-01\'',
          'GROUP BY region;  -- 3x Replay liefert exakt 1.0x Zeilen!',
        ],
        challenge: {
          prompt:
            'Warum ist TRUNCATE TABLE + INSERT für BI-Dashboards riskant gegenüber einem atomaren Partition-Swap?',
          choices: {
            empty: 'Jede Dashboard-Abfrage zwischen TRUNCATE und INSERT sieht 0 Zeilen und meldet 0 $ Umsatz',
            dupes: 'TRUNCATE verdoppelt jede Zeile in der Tabelle',
            slow: 'SQL erlaubt nach TRUNCATE kein INSERT',
          },
          successFeedback: 'Genau! Schreibe immer in einen Staging-Branch und schalte per atomarem Pointer-Swap um.',
          hintFeedback: 'Wähle TRUNCATE + INSERT und sieh Empty Win auf 45s springen.',
        },
      },
      intermediate: {
        summary:
          'Blind-APPEND verdreifacht Kennzahlen bei jedem On-Call-Retry. Atomare Partition-Swaps machen jede Wiederholung risikofrei.',
        codeLines: [
          '-- Iceberg Write-Audit-Publish (WAP) mit isoliertem Branch',
          'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
          'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
          'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
          '-- Nach bestandenem Audit atomar auf main umschalten:',
          'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
        ],
        challenge: {
          prompt:
            'Duplikate stoppen: 3 Reruns unter Blind APPEND blähen Zeilen auf 3×! Erreiche Row Mult = 1x, Empty Win = 0s und WAP SAFE bei >= 3 Reruns.',
          successFeedback: 'Perfekt idempotent! WAP garantiert exakt 1× Zeilen und 0s Leerzeit.',
          hintFeedback: 'Wähle Write-Audit-Publish (Atomar) bei >= 3 Pipeline-Wiederholungen.',
        },
      },
      advanced: {
        summary:
          'WAP verbindet Idempotenz mit einer Qualitäts-Firewall: Korrupte Batches werden im unsichtbaren Branch abgefangen, bevor sie Produktion vergiften.',
        codeLines: [
          '-- WAP Audit-Tor: Nulls & Zeilenzahl vor dem Swap erzwingen',
          'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
          '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
          'FROM lake.gold_sales.branch_audit_20260401;',
          '-- Nur bei PASS fast_forward(\'main\') aufrufen!',
          '-- Korrupter Batch bleibt isoliert; Prod bleibt 100% sauber',
        ],
        challenge: {
          prompt:
            'Staff WAP-Abwehr: Ein Korrupter Null-Batch traf bei 4 Reruns ein! Erreiche 0s Leerzeit, 1x Zeilen und Prod Clean = CLEAN (WAP SAFE).',
          successFeedback: 'Produktion geschützt! WAP + Qualitätstor blockten den korrupten Batch mit 0s Ausfallzeit.',
          hintFeedback: 'Behalte Korrupter Null-Batch & 4 Reruns; aktiviere Write-Audit-Publish (Atomar) und Qualitätstor erzwingen.',
        },
      },
    },
  },
  'backfills-partition-reruns': {
    title: 'Backfills & Partitions-Reruns',
    summary:
      'Steuere ein 3D-Partitionskalender-Gitter, binde deterministische {{ ds }} Ausführungsdaten und isoliere Backfill-Pools gegen Kontingentstürme.',
    params: {
      logicalDateSafe: {
        label: 'Datumsbindung',
        options: { 0: 'CURRENT_DATE() (Korrupt!)', 1: 'Logischer {{ ds }}-Param' },
      },
      poolIsolation: {
        label: 'Compute-Isolation',
        options: { 0: 'Geteilter Prod-Pool (Riskant)', 1: 'Dedizierter Backfill-Pool' },
      },
      backfillDays: { label: 'Backfill-Tage' },
      maxActiveRuns: { label: 'max_active_runs' },
      warehouseSlots: { label: 'Warehouse-Slots' },
    },
    architecture: {
      title: 'Deterministischer Backfill & Isolierter Compute-Pool',
      nodes: {
        calendar: { label: 'Partitionskalender', role: 'Listet fehlende/fehlerhafte Tage auf' },
        'date-bind': { label: 'Logischer {{ ds }}-Binder', role: 'Übergibt unveränderlichen Datumsparameter' },
        pools: { label: 'Dedizierter Backfill-Pool', role: 'Begrenzt Parallelität & schützt Live-Prod' },
        warehouse: { label: 'Partitioniertes Lakehouse', role: 'Idempotentes tägliches Overwrite' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein Backfill rechnet historische Partitionen neu. Jede Pipeline muss über {{ ds }} parametrisiert sein — niemals über CURRENT_DATE()!',
        codeLines: [
          '# GUT: Deterministische {{ ds }} Partitions-Parametrisierung',
          'query = """',
          '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
          '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
          '"""  # NIEMALS CURRENT_DATE() oder NOW() im Backfill-SQL!',
          'run_sql(query, pool="backfill_pool", max_active_runs=4)',
        ],
        challenge: {
          prompt:
            'Du startest am 1. April einen 30-Tage-Januar-Backfill, aber das SQL nutzt versehentlich CURRENT_DATE() statt {{ ds }}. Was passiert?',
          choices: {
            corrupt: 'Alle 30 Januar-Partitionen werden still mit Daten vom 1. April überschrieben und zerstören einen ganzen Monat Historie',
            override: 'Airflow ersetzt CURRENT_DATE() im SQL-String automatisch',
            noop: 'Das Warehouse überspringt vergangene Partitionen',
          },
          successFeedback: 'Genau! Explizite {{ ds }}-Parametrisierung ist Grundregel #1 für saubere Backfills.',
          hintFeedback: 'Stelle Datumsbindung auf CURRENT_DATE() und prüfe History.',
        },
      },
      intermediate: {
        summary:
          '16 ungebremste Backfill-Läufe im geteilten Prod-Pool fressen alle Slots und lassen Live-Dashboards verhungern — isoliere Backfills stets in einem eigenen Pool.',
        codeLines: [
          '# Backfills in einem gedrosselten dedizierten Airflow-Pool isolieren',
          'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
          '    run_partition = SQLExecuteQueryOperator(',
          '        task_id="load_day", pool="backfill_isolated",',
          '        parameters={"ds": "{{ ds }}"},',
          '    )  # Schützt Live-Prod-BI-SLAs!',
        ],
        challenge: {
          prompt:
            'Kontingentsturm stoppen: CURRENT_DATE() + 16 geteilte Läufe korrumpierten Historie und verhungerten Prod! Erreiche EXACT, PROTECTED, <= 2.0h.',
          successFeedback: 'Sauberer Backfill! {{ ds }} + Dedizierter Pool schützen Prod und schließen 30 Tage in ~1.1h ab.',
          hintFeedback: 'Aktiviere Logischer {{ ds }}-Param und Dedizierter Backfill-Pool bei max_active_runs >= 4.',
        },
      },
      advanced: {
        summary:
          'Für 60–90-Tage-Backfills reserviert man 50% der Cluster-Slots im dedizierten Pool, sodass die Aufholjagd in einer Schicht ohne Prod-Störung gelingt.',
        codeLines: [
          '# CLI-gedrosselter 60-Tage-Backfill im isolierten Pool',
          '# airflow dags backfill orders_daily \\',
          '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
          '#   --max-active-runs 6 --pool backfill_isolated',
          'print("60 Tage / 6 isolierte Slots = 10 Wellen (~1.3h, 0 Prod-Impact)")',
          '# Idempotentes {{ ds }} + isolierter Pool = stressfreier Catchup',
        ],
        challenge: {
          prompt:
            'Staff 60-Tage-Catchup: Erreiche bei >= 60 Tagen und <= 12 Slots Status = SAFE & FAST (EXACT, PROTECTED, Duration <= 1.5h)!',
          successFeedback: 'Stressfreier 60-Tage-Catchup! 6 isolierte Parallel-Slots schaffen es in 1.3h ohne Prod-Einfluss.',
          hintFeedback: 'Behalte >= 60 Tage & 12 Slots; aktiviere {{ ds }}, Dedizierter Backfill-Pool und max_active_runs >= 6.',
        },
      },
    },
  },
  'data-contracts-schemas': {
    title: 'Data Contracts & Schema-Evolution',
    summary:
      'Teste Schema-Änderungen an einem 3D-Kompatibilitätsgitter + CI-Gate und sieh, wie BACKWARD/FULL_TRANSITIVE Breaking Changes vor dem Merge stoppen.',
    params: {
      changeType: {
        label: 'Schema-Änderung',
        options: {
          0: 'Optionales Feld + Default (Sicher)',
          1: 'Pflichtspalte löschen / umbenennen',
          2: 'Typ ändern INT → STRING',
        },
      },
      compatMode: {
        label: 'Registry-Modus',
        options: { 0: 'NONE (Ungeprüft)', 1: 'BACKWARD', 2: 'FULL_TRANSITIVE' },
      },
      ciGateEnabled: {
        label: 'CI Contract-Gate',
        options: { 0: 'Aus (Blind deployen)', 1: 'An (PR-Build blocken)' },
      },
      numConsumers: { label: 'Downstream-Jobs' },
    },
    architecture: {
      title: 'Shift-Left Data Contract Registry & CI-Kompatibilitätstor',
      nodes: {
        producer: { label: 'Upstream-Service-PR', role: 'Pflegt versionierten Avro/Protobuf-Vertrag' },
        registry: { label: 'Schema Registry', role: 'Erzwingt BACKWARD / FULL_TRANSITIVE' },
        'ci-gate': { label: 'CI Breaking-Change-Tor', role: 'Lehnt inkompatible PRs vor Merge ab' },
        consumers: { label: 'Downstream-Consumer', role: 'BI-Marts, Streams & ML-Features sicher' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein Data Contract erzwingt Schema- & SLA-Garantien am Producer. Optionale Felder mit Default sind sicher; Löschen oder Umtypisieren sprengt Consumer.',
        codeLines: [
          '# Sichere additive Avro/Protobuf-Evolution unter FULL_TRANSITIVE',
          'schema_v2 = {',
          '  "type": "record", "name": "OrderEvent",',
          '  "fields": [',
          '    {"name": "order_id", "type": "string"},',
          '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
          '  ]}',
        ],
        challenge: {
          prompt:
            'Welche Schema-Änderung lässt sich unter FULL_TRANSITIVE sicher ausrollen, ohne Producer und Consumer gleichzeitig zu deployen?',
          choices: {
            optional: 'Hinzufügen eines optionalen Felds mit explizitem Default-Wert',
            retype: 'Umstellen von amount_cents von INT auf STRING',
            drop: 'Sofortiges Umbenennen von customer_id zu cust_id',
          },
          successFeedback: 'Genau! Optionale Felder mit Default bleiben sowohl vorwärts- als auch rückwärtskompatibel.',
          hintFeedback: 'Prüfe alle Schema-Änderungen unter FULL_TRANSITIVE und beobachte CI Gate und Outcome.',
        },
      },
      intermediate: {
        summary:
          'Ohne CI-Gate vor der Schema Registry benennen Upstream-Teams versehentlich Spalten um und brechen über Nacht 5 Warehouse- & ML-Jobs.',
        codeLines: [
          '# GitHub Actions CI-Check gegen die Schema Registry',
          'resp = requests.post(',
          '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
          '    json={"schema": json.dumps(proposed_schema)},',
          ')',
          'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
        ],
        challenge: {
          prompt:
            'Nachtausfall verhindern: Eine gelöschte Spalte zerschießt 5 Jobs! Konfiguriere Registry + CI-Gate auf BLOCKED IN CI und 0 Broken Jobs.',
          successFeedback: 'Shift-Left greift! Das CI-Gate blockte den Breaking PR vor dem Merge.',
          hintFeedback: 'Behalte Pflichtspalte löschen & 5+ Jobs; wähle BACKWARD oder FULL_TRANSITIVE und aktiviere CI-Gate.',
        },
      },
      advanced: {
        summary:
          'FULL_TRANSITIVE garantiert Kompatibilität über ALLE historischen Versionen hinweg — essenziell für monatelange Replays und Zero-Downtime-Upgrades.',
        codeLines: [
          '# FULL_TRANSITIVE über alle historischen Versionen + CI-Block erzwingen',
          'requests.put(f"{REGISTRY_URL}/config/orders-value",',
          '             json={"compatibility": "FULL_TRANSITIVE"})',
          '# Für INT -> STRING sicher migrieren: Expand-Contract!',
          '# 1) Optionales amount_str hinzufügen 2) Leser umstellen',
          '# 3) Altes INT-Feld erst bei 0 aktiven Lesern entfernen',
        ],
        challenge: {
          prompt:
            'Staff Governance: INT → STRING bedroht 6 Jobs! Erzwinge FULL_TRANSITIVE + CI-Gate für BLOCKED IN CI und 0 Broken Jobs.',
          successFeedback: 'Enterprise-Governance! FULL_TRANSITIVE + CI-Gate fingen den Typbruch ohne Ausfall ab.',
          hintFeedback: 'Behalte INT → STRING & 6 Jobs; wähle FULL_TRANSITIVE und aktiviere CI Contract-Gate.',
        },
      },
    },
  },
  'column-lineage-impact': {
    title: 'Spalten-Lineage & Blast-Radius',
    summary:
      'Verfolge SQL-AST-Spaltenherkunft über 4 3D-Schichten, eliminiere Tabellen-Fehlalarme und migriere Spalten bruchfrei per Expand-Contract.',
    params: {
      targetColIdx: {
        label: 'Geänderte Spalte',
        options: {
          0: 'orders.amount_usd (Kern-KPI)',
          1: 'orders.internal_note (Ungenutzt)',
          2: 'customers.tier (ML-Feature)',
        },
      },
      astColumnLineage: {
        label: 'Lineage-Auflösung',
        options: { 0: 'Nur Tabellenebene (Lärm)', 1: 'Spaltenebene SQL-AST' },
      },
      expandContract: {
        label: 'Migrationsstrategie',
        options: { 0: 'Harte Umbenennung (Bruch!)', 1: 'Expand-Contract-Alias' },
      },
      hopDepth: { label: 'Graph-Hops' },
    },
    architecture: {
      title: 'SQL-AST Spaltenherkunftsgraph & Blast-Radius-Analyse',
      nodes: {
        'ast-parser': { label: 'SQL-AST-Parser', role: 'SQLGlot / OpenLineage Spaltenextraktion' },
        'lineage-graph': { label: 'Spalten-DAG-Store', role: 'Feingranulare col → col Kanten' },
        'blast-calc': { label: 'Blast-Radius-Engine', role: 'Exakte betroffene BI- & ML-Liste' },
        migrate: { label: 'Expand-Contract-View', role: 'Dual-Alias-Rollout ohne Job-Brüche' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tabellen-Lineage zeigt nur grobe Abhängigkeiten; Spalten-AST-Lineage parst SQL-Ausdrücke bis zum exakten BI-Dashboard oder ML-Feature.',
        codeLines: [
          '-- SQL-AST verfolgt exakte Spaltenableitungen über CTEs & Views',
          'CREATE OR REPLACE VIEW gold_revenue AS',
          'SELECT o.order_date,',
          '       SUM(o.amount_usd) AS gross_rev,  -- Lineage: raw.amount_usd -> gross_rev',
          '       COUNT(*) AS order_cnt',
          'FROM silver_orders o GROUP BY 1;  -- internal_note NICHT referenziert!',
        ],
        challenge: {
          prompt:
            'Du löschst orders.internal_note, die nur von 1 von 7 Folge-Tabellen gelesen wird. Warum schlägt Spalten-AST-Lineage die Tabellen-Lineage deutlich?',
          choices: {
            precision: 'Spalten-Lineage nennt exakt die 1 betroffene View statt 6 Fehlalarme bei Umsatz-Dashboards & ML auszulösen',
            faster_sql: 'Spalten-Lineage beschleunigt ORDER BY-Abfragen',
            auto_fix: 'Spalten-Lineage löscht ungenutzte Spalten automatisch',
          },
          successFeedback: 'Genau! Präzise Blast-Radius-Analyse beendet Alarmmüdigkeit und ermöglicht sicheres Aufräumen.',
          hintFeedback: 'Wähle orders.internal_note und vergleiche Tabellenebene vs. Spaltenebene SQL-AST.',
        },
      },
      intermediate: {
        summary:
          'Laute Tabellen-Bots führen zu Alarmmüdigkeit. SQLGlot/OpenLineage AST-Parsing liefert 100% Präzision ohne Fehlalarme.',
        codeLines: [
          '-- Rekursive Spaltenherkunft abfragen (OpenLineage / dbt)',
          'WITH RECURSIVE impact(col_fqn, depth) AS (',
          '  SELECT \'raw.orders.internal_note\', 0',
          '  UNION SELECT e.dst_col, i.depth + 1',
          '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
          ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
        ],
        challenge: {
          prompt:
            'Alarmmüdigkeit beenden: orders.internal_note löste 6 Fehlalarme (14% Präzision) aus! Erreiche 100% Precision (0 False Alarms, SAFE).',
          successFeedback: '100% chirurgische Präzision! Spalten-AST isoliert das einzige betroffene Modell sauber.',
          hintFeedback: 'Behalte orders.internal_note bei und wähle Spaltenebene SQL-AST.',
        },
      },
      advanced: {
        summary:
          'Beim Umbau einer Kernspalte wie orders.amount_usd vereint man Spalten-AST-Lineage mit Expand-Contract-Aliasing für 0 gebrochene Consumer.',
        codeLines: [
          '-- Expand-Contract: alten & neuen Spaltennamen parallel bereitstellen!',
          'CREATE OR REPLACE VIEW silver_orders AS',
          'SELECT order_id,',
          '       net_amount_usd,',
          '       net_amount_usd AS amount_usd  -- Übergangsalias bis 0 Leser!',
          'FROM silver_orders_v2;',
        ],
        challenge: {
          prompt:
            'Staff Zero-Downtime Refactor: Umbenennen von orders.amount_usd (4 Hops) bricht 5 Modelle! Erreiche 100% Precision, 0 Broken Jobs, SAFE.',
          successFeedback: 'Bruchfreies Refactoring! SQL-AST + Expand-Contract erzielen 100% Präzision und 0 Ausfälle.',
          hintFeedback: 'Behalte orders.amount_usd & 4 Hops; wähle Spaltenebene SQL-AST und Expand-Contract-Alias.',
        },
      },
    },
  },
  'freshness-slas-breakers': {
    title: 'Freshness-SLAs & Circuit Breaker',
    summary:
      'Sieh wie 3D-Telemetrie-Pegel einen Hochspannungs-Circuit-Breaker auslösen und ML-Serving sicher auf einen Last-Known-Good-Snapshot umleiten.',
    params: {
      circuitBreakerOn: {
        label: 'Circuit Breaker',
        options: { 0: 'Aus (Nur Alarm)', 1: 'An (Bad Publish stoppen)' },
      },
      fallbackSnapshotOn: {
        label: 'LKG-Snapshot-Fallback',
        options: { 0: 'Keiner (Harter Ausfall)', 1: 'Last-Known-Good pinnen' },
      },
      nullRatePct: { label: 'Null-Rate % (Max 5%)' },
      rowDropPct: { label: 'Zeileneinbruch % (Max 20%)' },
      delayMins: { label: 'Freshness-Lag (Min)' },
    },
    architecture: {
      title: 'Data Observability, Freshness-SLAs & ML Circuit Breaker',
      nodes: {
        observer: { label: 'Batch-Telemetrie', role: 'Misst Nulls, Volumen & Freshness-Lag' },
        rules: { label: 'Anomalie-Schwellen', role: 'Null <= 5% · Drop <= 20% · SLA <= 45m' },
        breaker: { label: 'Circuit-Breaker-Schalter', role: 'Stoppt Promotion vor ML-Vergiftung' },
        fallback: { label: 'LKG-Snapshot-Bypass', role: 'Hält Serving auf 99.9% sauber live' },
        serving: { label: 'BI & ML Serving', role: 'Geschützte Online-Vorhersagen & KPIs' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Alarme NACH fehlerhaftem Publish kommen zu spät. Ein Data Circuit Breaker prüft Grenzwerte VOR dem Publish und stoppt schlechte Batches automatisch.',
        codeLines: [
          '# Data Circuit Breaker vor ML-Feature-Promotion',
          'def check_circuit_breaker(batch_stats):',
          '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
          '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
          '        return "HOLD_LKG_SNAPSHOT"  # Prod-Features NICHT überschreiben!',
          '    return "PROMOTE_BATCH"',
        ],
        challenge: {
          prompt:
            'Warum ist ein Circuit Breaker plus Last-Known-Good-(LKG)-Fallback besser als ein bloßer Pipeline-Stopp ohne Fallback?',
          choices: {
            both: 'Er verhindert vergiftete ML-Vorhersagen UND hält Online-Endpoints mit 99.9% Uptime auf dem letzten geprüften Snapshot aktiv',
            fix: 'LKG-Fallback repariert Upstream-Schema-Bugs automatisch',
            faster: 'LKG-Fallback macht Freshness-Monitoring überflüssig',
          },
          successFeedback: 'Genau! Leicht ältere geprüfte Features schlagen korrupte NaN-Prognosen oder harte 500-Ausfälle jederzeit.',
          hintFeedback: 'Vergleiche Serving-Status mit LKG-Snapshot-Fallback AUS vs. AN bei aktivem Circuit Breaker.',
        },
      },
      intermediate: {
        summary:
          'Reines Alarming vergiftet ML-Modelle bei 15% Nulls und 40% Zeileneinbruch. Ein aktiver Circuit Breaker schirmt Produktion ab.',
        codeLines: [
          '# Aktives Qualitätstor (Great Expectations / Soda / dbt tests)',
          'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
          'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
          'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
          '# Bei Fehler: Serving-Alias auf vorherigem Iceberg-Snapshot halten',
          'promote_serving_alias(new_snapshot_id)',
        ],
        challenge: {
          prompt:
            'ML-Vergiftung stoppen: 15% Nulls & 40% Drop vergiften das ML-Modell! Löse den Breaker aus für PROTECTED und SAFE FALLBACK.',
          successFeedback: 'ML-Modell geschützt! Der Circuit Breaker hielt den korrupten Batch auf und schaltete auf LKG um.',
          hintFeedback: 'Behalte Nulls >= 15% & Drop >= 40% bei und aktiviere Circuit Breaker (Bad Publish stoppen).',
        },
      },
      advanced: {
        summary:
          'Bei einem Dreifach-Vorfall (20% Nulls + 50% Einbruch + 60m SLA-Verzug) sichern Circuit Breaker UND LKG-Fallback gemeinsam 99.9% saubere Uptime.',
        codeLines: [
          '# End-to-End Incident-Leitplanke (Breaker + LKG-Alias)',
          'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
          '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
          '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
          'else:',
          '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
        ],
        challenge: {
          prompt:
            'Staff Dreifach-Incident: Verhindere bei 20% Nulls, 50% Drop & 60m Lag SOWOHL ML-Vergiftung ALS AUCH Hard Outage (SAFE FALLBACK, Uptime >= 99%)!',
          successFeedback: 'Saubere Degradation! Breaker + LKG-Snapshot halten ML trotz Dreifach-Störung bei 99.9% Uptime.',
          hintFeedback: 'Behalte 20% Nulls, 50% Drop & 60m Lag; aktiviere Circuit Breaker UND Last-Known-Good pinnen.',
        },
      },
    },
  },
};
