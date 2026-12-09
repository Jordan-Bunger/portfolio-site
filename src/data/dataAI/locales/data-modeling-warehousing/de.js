export default {
  'star-vs-snowflake-schemas': {
    title: 'Star- vs. Snowflake-Schemas',
    summary:
      'Vergleiche 1-Hop-Star-Schemas mit normalisierten Mehr-Hop-Snowflake-Ketten in 3D und miss den Einfluss von Surrogatschlüsseln auf OLAP-Latenz.',
    params: {
      schemaType: {
        label: 'Schema-Topologie',
        options: { 0: 'Star (Denormalisiert)', 1: 'Snowflake (3NF-Ketten)', 2: 'Hybrid-Outrigger' },
      },
      snowflakeDepth: { label: 'Normalisierungstiefe' },
      useSurrogateKeys: {
        label: 'Schlüsselstrategie',
        options: { 0: 'Natürliche Verbundschlüssel', 1: 'INT64-Surrogatschlüssel' },
      },
      factMillions: { label: 'Faktenzeilen (Mio.)' },
      dimScale: { label: 'Dim-Kardinalität' },
    },
    architecture: {
      title: 'Dimensionale Star- vs. Snowflake-Abfragepipeline',
      nodes: {
        'dim-filter': { label: 'Dimensionsfilter', role: 'BI-Prädikate auf Attributen anwenden' },
        'dim-chains': { label: 'Hierarchie-Durchlauf', role: '0 Extra-Hops (Star) vs. N-Hop-3NF-Joins' },
        'key-bridge': { label: 'Surrogatschlüssel-Hash', role: 'Kompakte INT64-Bloom/Hash-Probes' },
        'fact-core': { label: 'Zentraler Faktenkern', role: 'Spalten-Scan der fact_sales-Kennzahlen' },
        'bi-serve': { label: 'BI-Semantik-Roll-Up', role: 'Schnelle GROUP BY-Ausgabeschicht' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein Star-Schema hält Hierarchien denormalisiert in breiten Dimensionstabellen, sodass Analyseabfragen in nur einem Hop um die zentrale Faktentabelle joinen.',
        codeLines: [
          '-- Star-Schema: 1-Hop-Joins um die zentrale fact_sales',
          'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_date d     ON f.date_sk = d.date_sk',
          'JOIN dim_product p  ON f.product_sk = p.product_sk',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Warum bevorzugen moderne Spaltendatenbanken (BigQuery, Snowflake, DuckDB) Star-Schemas gegenüber tiefen 3NF-Snowflake-Schemas für BI-Marts?',
          choices: {
            joins: 'Denormalisierte Dimensionen vermeiden Mehr-Hop-Join-Ketten, während Wörterbuchkompression doppelte Strings günstig komprimiert',
            nosql: 'Spaltendatenbanken können höchstens zwei JOIN-Klauseln ausführen',
            smaller: 'Star-Schemas entfernen alle doppelten Strings bereits vor der Kompression',
          },
          successFeedback: 'Genau richtig! Dimensionen sind winzig gegenüber Fakten, und RLE/Wörterbuchkompression macht Denormalisierung nahezu kostenlos.',
          hintFeedback: 'Vergleiche Query ms und Join Hops zwischen Star und Snowflake (Tiefe 3).',
        },
      },
      intermediate: {
        summary:
          'Ganzzahlige Surrogatschlüssel entkoppeln Warehouse-Joins von veränderlichen Quellschlüsseln, verkleinern Faktentabellen und beschleunigen Hash-Probes.',
        codeLines: [
          '-- Snowflake-Schema erzwingt zusätzliche 3NF-Dimensions-Joins',
          'SELECT c.category_name, SUM(f.net_revenue) AS rev',
          'FROM fact_sales f',
          'JOIN dim_product p     ON f.product_sk = p.product_sk',
          'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
          'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
        ],
        challenge: {
          prompt:
            'Mart reparieren: Tiefe Snowflake-Ketten + natürliche Schlüssel treiben die Latenz über 180 ms. Senke Join Hops auf 4 und Query ms unter 75 ms bei >= 80M Faktenzeilen!',
          successFeedback: 'Mart optimiert! Star-Topologie + INT64-Surrogatschlüssel beseitigen Kaskaden-Joins und halbieren die OLAP-Latenz.',
          hintFeedback: 'Wähle Star (Denormalisiert) und INT64-Surrogatschlüssel.',
        },
      },
      advanced: {
        summary:
          'Bei über 100M Faktenzeilen vervielfacht jedes zusätzliche Fremdschlüssel-Byte Speicher und Bandbreite; Hybrid-Outrigger bleiben riesigen Sub-Dimensionen vorbehalten.',
        codeLines: [
          '-- Star-Join-Bloom-Pushdown mit kompakten INT64-Surrogatschlüsseln',
          'CREATE TABLE fact_sales (',
          '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
          '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
          ') CLUSTER BY (date_sk, product_sk);',
          '-- Surrogatschlüssel beschleunigen vektorisiertes Join-Filter-Pushdown',
        ],
        challenge: {
          prompt:
            'Staff-Challenge: Erreiche bei >= 120M Faktenzeilen und Dim-Kardinalität >= 4 einen BI Score = 100, Join Hops = 4 und Query ms <= 105 ms.',
          successFeedback: 'Vorbildliches Kimball-Design! Star + INT64 erreicht 100/100 BI-Score und unter 105 ms bei 120M+ Fakten.',
          hintFeedback: 'Nutze Star-Schema + INT64-Surrogatschlüssel bei Faktenzeilen >= 120 und Dim-Kardinalität >= 4.',
        },
      },
    },
  },
  'slowly-changing-dimensions': {
    title: 'Slowly Changing Dimensions (SCD 1–6)',
    summary:
      'Visualisiere zeitliche Dimensionsversionierung über SCD Typ 1, 2, 3, 4 und 6 in 3D, erkenne Time-Leakage und vergleiche Typ-4-Mini-Dimensionen.',
    params: {
      scdType: {
        label: 'SCD-Strategie',
        options: {
          0: 'Typ 1 (Überschreiben)',
          1: 'Typ 2 (Gültigkeitszeilen)',
          2: 'Typ 3 (Vorherige Spalte)',
          3: 'Typ 4 (Mini-Dimension)',
          4: 'Typ 6 (Hybrid 1+2+3)',
        },
      },
      pitJoinEnabled: {
        label: 'Fakten-Join-Modus',
        options: { 0: 'Nur aktueller Stand (Bug!)', 1: 'Point-in-Time BETWEEN' },
      },
      historyChanges: { label: 'Zustandswechsel' },
      rapidAttrChurn: { label: 'Schneller Attribut-Churn' },
    },
    architecture: {
      title: 'SCD-Zeitversionierungs- & Point-in-Time-Pipeline',
      nodes: {
        'cdc-diff': { label: 'CDC-Hash-Differ', role: 'Änderungen verfolgter Attribute erkennen' },
        'scd-merge': { label: 'SCD-Merge-Engine', role: 'Altes Intervall schließen + neuen SK einfügen' },
        'dim-table': { label: 'Versionierte Dimension', role: '[valid_from, valid_to) + Mini-Dim' },
        'pit-join': { label: 'As-Of-Fakten-Join', role: 'order_ts im aktiven Zeitfenster zuordnen' },
        'bi-view': { label: 'As-Was- & As-Is-Mart', role: 'Historisches Audit + aktueller Roll-Up' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SCD Typ 1 überschreibt Historie direkt, während Typ 2 neue Zeilen mit halboffenen [valid_from, valid_to)-Zeitfenstern für exakte historische Zuordnung anlegt.',
        codeLines: [
          '-- SCD Typ 2 Point-in-Time-Join (halboffenes Intervall)',
          'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
          'FROM fact_orders f',
          'JOIN dim_customer_scd2 d',
          '  ON f.customer_id = d.customer_id',
          ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
        ],
        challenge: {
          prompt:
            'Was geschieht mit historischen Umsatzberichten nach Tarif, wenn ein Warehouse SCD Typ 1 nutzt und ein Basic-Kunde auf Enterprise wechselt?',
          choices: {
            rewrite: 'Alle früheren Basic-Bestellungen werden rückwirkend als Enterprise verbucht und verfälschen Kohortenanalysen',
            preserve: 'Alte Bestellungen behalten automatisch den Basic-Tarif per SQL-Cache',
            error: 'Die Datenbank lehnt das UPDATE wegen Historien-Fremdschlüsseln ab',
          },
          successFeedback: 'Genau! Typ 1 löscht Historie — Finanz-, Audit- und ML-Pipelines benötigen daher Typ 2, 4 oder 6.',
          hintFeedback: 'Schalte auf Typ 1 um und beobachte Leaked Facts und PIT Acc.',
        },
      },
      intermediate: {
        summary:
          'Auch bei Typ 2 führt ein Join nur auf is_current = TRUE zu Zukunfts-Leakage. Joine immer über [valid_from, valid_to) oder den historischen Surrogatschlüssel.',
        codeLines: [
          '-- Atomares MERGE schließt alte SCD2-Zeile und fügt neue Version ein',
          'MERGE INTO dim_customer_scd2 t USING stg_customer s',
          'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
          'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
          '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
          '-- Danach INSERT der neuen [eff_ts, 9999-12-31)-Version',
        ],
        challenge: {
          prompt:
            'Leakage beheben: 3 historische Fakten laufen in den aktuellen Enterprise-Tarif über! Erreiche 100% PIT Acc, 0 Leaked und native As-Is-Sicht (Typ 6 Hybrid).',
          successFeedback: 'Null Leakage + duales As-Was/As-Is-Reporting! Typ 6 vereint Typ-2-Zeilen mit einer synchronisierten Typ-1-Spalte.',
          hintFeedback: 'Wähle Typ 6 (Hybrid 1+2+3) und Point-in-Time BETWEEN.',
        },
      },
      advanced: {
        summary:
          'Bei täglich wechselnden Attributen auf 50M-Zeilen-Dimensionen explodiert reines Typ 2. SCD Typ 4 lagert schnelle Attribute in eine kompakte Mini-Dimension aus.',
        codeLines: [
          '-- SCD Typ 4: hochfrequente Attribute in dim_customer_mini auslagern',
          'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
          'FROM fact_orders f',
          'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
          'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
          '-- Verhindert Zeilenexplosion der 50M-Basisdimension',
        ],
        challenge: {
          prompt:
            'Staff-Architektur: Halte bei 4 Zustandswechseln und Churn = 4 genau 100% PIT Acc (0 Leaked) bei Speicher-Overhead <= 1.5x!',
          successFeedback: 'Hervorragend! Typ 4 kapselt hochfrequente Attribute in eine Mini-Dimension (1.28x statt 3.9x+ Speicher).',
          hintFeedback: 'Wähle Typ 4 (Mini-Dimension) mit Point-in-Time BETWEEN.',
        },
      },
    },
  },
  'fact-granularity-conformed': {
    title: 'Faktengranularität & Conformed Dims',
    summary:
      'Untersuche Transaktions-, Periodische- und Akkumulierende Snapshot-Fakten in 3D, erkenne Fan-Out-Fallen und korrigiere semi-additive Bestände.',
    params: {
      factType: {
        label: 'Faktentyp',
        options: { 0: 'Transaktionsfakt', 1: 'Periodischer Snapshot', 2: 'Akkumulierender Snapshot' },
      },
      grainMatch: {
        label: 'Multi-Fakt-Strategie',
        options: { 0: 'Direkter Join (Fan-Out!)', 1: 'Conformed Drill-Across' },
      },
      semiAdditiveSafe: {
        label: 'Bestands-Aggregation',
        options: { 0: 'Naives SUM() über Zeit', 1: 'Periodenende / AVG sicher' },
      },
      linesPerOrder: { label: 'Positionen je Auftrag' },
      snapshotDays: { label: 'Snapshot-Tage' },
    },
    architecture: {
      title: 'Kimball Bus-Matrix & Multi-Fakt-Drill-Across',
      nodes: {
        'grain-spec': { label: 'Granularitätsvertrag', role: 'Transaktion / Periodisch / Akkumulierend' },
        'conformed-dim': { label: 'Conformed Dimensions', role: 'Gemeinsame dim_date- & dim_customer-Schlüssel' },
        additivity: { label: 'Additivitätswächter', role: 'Additives SUM vs. semi-additives LAST' },
        'bus-matrix': { label: 'Drill-Across-CTE-Join', role: 'Fakten vor dem Join getrennt aggregieren' },
        'kpi-layer': { label: 'Semantische KPI-Schicht', role: 'Fan-Out-freie Kennzahlen' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Jede Faktentabelle braucht eine eindeutige atomare Granularität. Ein direkter Join zwischen Auftrags-Kopf und Auftrags-Position vervielfacht Kopfbeträge.',
        codeLines: [
          '-- Sicheres Drill-Across: beide Fakten erst auf dim_date aggregieren',
          'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
          '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
          'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
          '       hdr.ship, ln.sales',
          'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
        ],
        challenge: {
          prompt:
            'Ein Auftrag mit 20 $ Versand hat 5 Positionen. Was passiert bei direktem JOIN von fact_order_header und fact_order_line mit SUM(shipping_usd)?',
          choices: {
            fanout: 'Der Versand wird 5-fach gezählt (100 $ statt 20 $) wegen einer 1:N-Fan-Out-Falle',
            dedup: 'SQL dedupliziert Kopf-Kennzahlen automatisch anhand des Primärschlüssels',
            null: 'SUM(shipping_usd) liefert NULL bei gemischter Granularität',
          },
          successFeedback: 'Volltreffer! Aggregiere jede Faktentabelle erst getrennt auf gemeinsame Conformed Dimensions.',
          hintFeedback: 'Stelle Direkter Join (Fan-Out!) mit 5 Positionen ein und prüfe Rev Error.',
        },
      },
      intermediate: {
        summary:
          'Conformed Dimensions bilden die Bus-Matrix des Unternehmens: identische Schlüssel über Vertrieb, Lager und Abrechnung ermöglichen sicheres Drill-Across.',
        codeLines: [
          '-- Akkumulierender Snapshot verfolgt Auftrags-Meilensteine',
          'SELECT order_id,',
          '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
          '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
          '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
          'FROM fact_order_fulfillment_acc;',
        ],
        challenge: {
          prompt:
            'Chasm-Trap beheben: Der direkte Multi-Fakt-Join bläht den Umsatz um +400% (5× Fan-Out) auf! Stelle Drill-Across = SAFE und 0% Rev Error bei >= 5 Positionen her.',
          successFeedback: 'Fan-Out beseitigt! Vor-Aggregation auf Conformed Dimensions senkt den Umsatzfehler auf 0%.',
          hintFeedback: 'Aktiviere Conformed Drill-Across bei Positionen je Auftrag >= 5.',
        },
      },
      advanced: {
        summary:
          'Periodische Snapshots (Kontostände, Lagerbestand) sind semi-additiv: über Konten summierbar, aber niemals über mehrere Tage — nutze Periodenende oder Tages-AVG.',
        codeLines: [
          '-- Semi-additiver Snapshot: über Konten summieren, LAST über Zeit',
          'WITH daily_totals AS (',
          '  SELECT snap_date, SUM(ending_balance) AS total_bal',
          '  FROM fact_account_daily_snap GROUP BY snap_date',
          ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
          'FROM daily_totals;',
        ],
        challenge: {
          prompt:
            'Staff Semantik-Challenge: Beseitige im Periodischen Snapshot (>= 7 Tage) SOWOHL Fan-Out ALS AUCH Bestandsinflation (Rev Error +0%, Bal Error +0%, SAFE).',
          successFeedback: 'Zertifizierte Semantikschicht! Sowohl Multi-Fakt-Fan-Out als auch semi-additive Zeitaggregation sind abgesichert.',
          hintFeedback: 'Behalte Periodischer Snapshot & Tage >= 7 bei und aktiviere Conformed Drill-Across sowie Periodenende / AVG sicher.',
        },
      },
    },
  },
  'medallion-lakehouse': {
    title: 'Medallion-Lakehouse-Architektur',
    summary:
      'Verfolge Daten über 3D-Bronze-, Silver- und Gold-Stufen, leite fehlerhafte Zeilen in den Quarantäne-Tresor um und bändige Small-File-Stürme per Kompaktierung.',
    params: {
      incrementalMode: {
        label: 'Verarbeitungsmodus',
        options: { 0: 'Vollständiger Neubau', 1: 'Inkrementelles MERGE' },
      },
      quarantineGate: {
        label: 'Qualitätsschranke',
        options: { 0: 'Fehler durchlassen (Riskant)', 1: 'Dead-Letter-Quarantäne' },
      },
      compactionOn: {
        label: 'Dateikompaktierung',
        options: { 0: 'Unkompaktierte Kleindateien', 1: 'OPTIMIZE Bin-Pack' },
      },
      badRecordPct: { label: 'Fehlerhafte Eingabe %' },
      numSources: { label: 'Quellsysteme' },
    },
    architecture: {
      title: 'Bronze → Silver → Gold Medallion-Lakehouse-Pipeline',
      nodes: {
        bronze: { label: 'Bronze-Rohzone', role: 'Unveränderliches Append-Only-Replay-Log' },
        quarantine: { label: 'Dead-Letter-Tresor', role: 'Isoliert fehlerhafte Schema-/Null-Payloads' },
        silver: { label: 'Silver-Konform', role: 'Dedupliziertes, typisiertes & kompaktiertes Parquet' },
        gold: { label: 'Gold-Marts', role: 'Star-Marts & ML-Feature-Tabellen' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Die Medallion-Architektur teilt Object Storage in drei Qualitätsstufen: Bronze bewahrt Rohdaten unverändert, Silver bereinigt und dedupliziert, Gold bedient BI & AI.',
        codeLines: [
          '-- Silver-Schicht: aus Bronze deduplizieren & Schlüssel prüfen',
          'CREATE OR REPLACE TABLE silver_orders AS',
          'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
          'FROM bronze_orders_raw',
          'WHERE order_id IS NOT NULL AND amount_usd > 0',
          'ORDER BY order_id, ingested_at DESC;',
        ],
        challenge: {
          prompt:
            'Warum sollte Bronze unveränderlich (append-only) bleiben, statt fehlerhafte Zeilen beim Ingest sofort zu verwerfen?',
          choices: {
            replay: 'Rohe Payloads ermöglichen Bugfixes im Parser und deterministisches Replay von Silver/Gold ohne Datenverlust',
            faster: 'Object Storage kann in Silver keine Dateien löschen',
            bi: 'BI-Dashboards sollen rohes verschachteltes Bronze-JSON direkt abfragen',
          },
          successFeedback: 'Genau! Unveränderliches Bronze ist dein Zeitmaschinen-Sicherheitsnetz für fehlerfreie Replays.',
          hintFeedback: 'Überlege, was passiert, wenn ein Silver-Bug zwei Tage lang gültige Zeilen herausfiltert.',
        },
      },
      intermediate: {
        summary:
          'Statt die Pipeline bei einzelnen defekten Events abzubrechen, leiten Silver-Jobs ungültige Zeilen in die Dead-Letter-Quarantäne und sparen mit inkrementellem MERGE Kosten.',
        codeLines: [
          '-- Inkrementelles Silver-MERGE mit abgezweigter Quarantäne',
          'MERGE INTO silver_orders s USING (',
          '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
          ') b ON s.order_id = b.order_id',
          'WHEN MATCHED THEN UPDATE SET *',
          'WHEN NOT MATCHED THEN INSERT *;',
        ],
        challenge: {
          prompt:
            'Pipeline reparieren: 12% korrupte Daten senken Gold-Reinheit auf 88% und Voll-Neubau verletzt das 60s-SLA! Erreiche 100% Reinheit und Freshness <= 60s.',
          successFeedback: 'Lakehouse gesund! Quarantäne schützt Gold bei 100% Reinheit, inkrementelles MERGE hält das SLA ein.',
          hintFeedback: 'Aktiviere Dead-Letter-Quarantäne und Inkrementelles MERGE.',
        },
      },
      advanced: {
        summary:
          'Streaming-Ingest erzeugt tausende winzige Parquet-Dateien. Regelmäßiges OPTIMIZE Bin-Packing + Z-Order stellt Scan-Geschwindigkeit wieder her und senkt LIST-Overhead.',
        codeLines: [
          '-- Kleindateien kompaktieren & abgelaufene Snapshots bereinigen',
          'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
          'CREATE OR REPLACE TABLE gold_daily_revenue AS',
          'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
          'FROM silver_orders GROUP BY 1;',
          'VACUUM silver_orders RETAIN 168 HOURS;',
        ],
        challenge: {
          prompt:
            'Staff Lakehouse-Ops: Erreiche bei >= 5 Quellen und >= 14% Fehlern SLA = MET (100% Reinheit, Silver Files <= 12, Freshness <= 55s, Kosten <= $25).',
          successFeedback: 'Produktionsreifes Lakehouse! MERGE + Quarantäne + OPTIMIZE erreichen 100% Reinheit und niedrige Kosten.',
          hintFeedback: 'Aktiviere Inkrementelles MERGE, Dead-Letter-Quarantäne und OPTIMIZE Bin-Pack.',
        },
      },
    },
  },
  'iceberg-delta-snapshots': {
    title: 'Iceberg- & Delta-Tabellen-Snapshots',
    summary:
      'Erkunde unveränderliche Iceberg-/Delta-Snapshot-Bäume in 3D, vergleiche Copy-on-Write vs. Merge-on-Read Delete-Vektoren, OCC-Konflikte und Time Travel.',
    params: {
      writeMode: {
        label: 'Zeilen-Strategie',
        options: { 0: 'Copy-on-Write (CoW)', 1: 'Merge-on-Read (MoR)' },
      },
      updatePct: { label: 'Aktualisierte Zeilen %' },
      concurrentWriters: { label: 'Parallele Writer' },
      compactionLag: { label: 'Unkompaktierte Deltas' },
      timeTravelSnap: { label: 'Time-Travel-Snap' },
    },
    architecture: {
      title: 'Open-Table-Format Snapshot- & ACID-Commit-Baum',
      nodes: {
        catalog: { label: 'Katalog-Root-Zeiger', role: 'Atomares CAS auf neueste metadata.json' },
        manifests: { label: 'Manifest-Baum', role: 'Partitionsgrenzen + Datei-Statistiken' },
        storage: { label: 'Parquet + Delete-Veks', role: 'Unveränderliche Datenblöcke & MoR-Deletes' },
        occ: { label: 'OCC-Konfliktprüfer', role: 'Prüft überlappende Datei-Commits' },
        reader: { label: 'Time-Travel-Reader', role: 'Sperrfreie Snapshot-Isolation-Scans' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Iceberg und Delta liefern ACID-Transaktionen und Time Travel auf Object Storage, indem neue Parquet-Dateien geschrieben und per atomarem Zeigerwechsel veröffentlicht werden.',
        codeLines: [
          '-- Historischen Iceberg-Snapshot für Audit/Rollback abfragen',
          'SELECT snapshot_id, committed_at, summary',
          'FROM lakehouse.orders.snapshots;',
          'SELECT COUNT(*), SUM(amount_usd)',
          'FROM lakehouse.orders VERSION AS OF 2;',
          '-- Leser sehen konsistentes S2 während S4-Writer live committen',
        ],
        challenge: {
          prompt:
            'Wie können Leser sperrfrei Snapshot S2 abfragen, während parallele Writer Snapshot S4 auf S3/GCS committen?',
          choices: {
            immutable: 'Parquet-Dateien und Manifest-Bäume sind unveränderlich; jeder Snapshot verweist auf sein exaktes Dateiset bis expire_snapshots()',
            lock: 'Object Storage pausiert alle Writer per POSIX-Zeilensperre beim Lesen',
            copy: 'Die Tabelle kopiert bei jedem Commit 100% aller Dateien in einen neuen Bucket',
          },
          successFeedback: 'Genau! Strukturelles Teilen unveränderlicher Parquet-Blöcke ermöglicht sperrfreie Snapshot-Isolation.',
          hintFeedback: 'Ziehe Time-Travel-Snap von S4 auf S2 und beobachte die gemeinsam genutzten Parquet-Blöcke.',
        },
      },
      intermediate: {
        summary:
          'Copy-on-Write (CoW) vermeidet Lese-Overhead, hat aber hohe Schreibverstärkung bei kleinen CDC-Upserts. Merge-on-Read (MoR) hängt kompakte Delete-Vektoren an.',
        codeLines: [
          '-- Merge-on-Read für hochfrequente CDC-Upsert-Tabellen aktivieren',
          'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
          '  \'write.update.mode\' = \'merge-on-read\',',
          '  \'write.delete.mode\' = \'merge-on-read\',',
          '  \'write.merge.mode\'  = \'merge-on-read\'',
          ');',
        ],
        challenge: {
          prompt:
            'Schreibverstärkung beheben: 4% CDC-Upserts mit 4 Writern verursachen 10.5x Write Amp & 5+ OCC-Retries! Senke Write Amp < 2.0x und OCC <= 2.',
          successFeedback: 'CDC gebändigt! Merge-on-Read eliminiert Voll-Dateineuschreibungen und reduziert OCC-Konflikte drastisch.',
          hintFeedback: 'Wechsle zu Merge-on-Read (MoR) bei <= 6% Updates und >= 4 parallelen Writern.',
        },
      },
      advanced: {
        summary:
          'Merge-on-Read verschiebt Arbeit auf die Lesezeit. Wenn Hintergrund-Kompaktierung zurückhängt, bremsen Delete-Vektoren BI — plane regelmäßiges rewrite_data_files() ein.',
        codeLines: [
          '-- Angestaute MoR-Delete-Vektoren wieder in sauberes Parquet kompaktieren',
          'CALL lakehouse.system.rewrite_data_files(',
          '  table => \'orders\',',
          '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
          ');',
          '-- Hält MoR-Schreibtempo und begrenzt Read-Merge-Overhead < 10%',
        ],
        challenge: {
          prompt:
            'Staff-Wartung: Behalte MoR, >= 4 Writer und Time-Travel = S2 bei, aber kompaktiere Deltas auf Read Merge <= +8% und Write Amp <= 1.5x.',
          successFeedback: 'Ausgewogene Wartung! 0 unkompaktierte Deltas halten MoR-Schreibtempo hoch und Read Merge bei +7%.',
          hintFeedback: 'Setze Unkompaktierte Deltas auf 0 bei MoR, >= 4 Writern und Snap = 2.',
        },
      },
    },
  },
  'data-vault-tradeoffs': {
    title: 'Data Vault & Normalisierungs-Tradeoffs',
    summary:
      'Erkunde eine 3D-Hub–Link–Satellite-Konstellation, sieh warum BI auf dem Raw Vault Join-Explosionen auslöst, und füge PIT/Bridge-Marts hinzu.',
    params: {
      vaultPattern: {
        label: 'Architekturmuster',
        options: { 0: 'Nur Raw Vault (BI direkt)', 1: 'Vault + PIT/Bridge-Marts', 2: 'Direkter Star-Mart' },
      },
      sourceSystems: { label: 'Quellsysteme' },
      schemaDriftFreq: { label: 'Schema-Drift-Rate' },
      auditRequired: {
        label: 'Regulatorisches Audit',
        options: { 0: 'Optional', 1: 'Striktes unveränderliches Audit' },
      },
    },
    architecture: {
      title: 'Data Vault 2.0 Ingest- & PIT-Information-Mart-Pipeline',
      nodes: {
        hubs: { label: 'Hubs (Business Keys)', role: 'Unveränderliche Hash-Kernentitäten' },
        links: { label: 'Links (M:N-Beziehungen)', role: 'Granularitätsunabhängige Verknüpfungen' },
        satellites: { label: 'Satellites (Kontext)', role: 'Insert-Only-Historie je Quellsystem' },
        'pit-bridge': { label: 'PIT- & Bridge-Tabellen', role: 'Verbinden Satellite-Zeitstempel vorab' },
        'info-mart': { label: 'Star-Information-Mart', role: 'Schnelle 4-Join-BI-Schicht' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Data Vault 2.0 trennt Entitäten in drei Insert-Only-Bausteine: Hubs (Business Keys), Links (M:N-Beziehungen) und Satellites (zeitliche Attribute je Quelle).',
        codeLines: [
          '-- Data Vault 2.0 Kerntabellen: Hub + Satellite (Insert-Only)',
          'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
          'CREATE TABLE sat_customer_crm (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
          ');',
        ],
        challenge: {
          prompt:
            'Warum gilt es als Anti-Pattern, Self-Service-BI-Tools direkt auf den Raw Data Vault loszulassen?',
          choices: {
            joins: 'Die Rekonstruktion einer Entität über Hubs, Links und Quell-Satellites erfordert Dutzende temporale Joins ohne PIT/Bridge-Marts',
            nomath: 'Data-Vault-Tabellen können keine numerischen Kennzahlen speichern',
            nosql: 'SQL-Engines können Hubs und Satellites nicht per Hash-Key joinen',
          },
          successFeedback: 'Richtig! Data Vault optimiert Schreibagilität & Audit; PIT/Bridge-Information-Marts optimieren analytisches Lesen.',
          hintFeedback: 'Vergleiche BI Joins und BI Latency zwischen Raw Vault Only und Vault + PIT/Bridge.',
        },
      },
      intermediate: {
        summary:
          'Point-in-Time-(PIT)-Tabellen richten die aktiven load_ts mehrerer Satellites pro Stichtag vorab aus und verwandeln teure Range-Joins in einfache Equi-Joins.',
        codeLines: [
          '-- PIT-Tabelle vereint mehrere Satellites zu einer Star-Dimension',
          'SELECT h.customer_bk, crm.tier, bill.credit_status',
          'FROM pit_customer p',
          'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
          'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
          'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
        ],
        challenge: {
          prompt:
            'BI-Engpass beheben: Direkte Raw-Vault-Abfragen über 5 Quellen erzwingen 15 Joins (~485 ms)! Halte 100% Audit bei <= 4 BI Joins und < 80 ms Latenz.',
          successFeedback: 'Das Beste aus beiden Welten! PIT & Bridge bewahren 100% Audit und liefern schnelle 4-Join-Star-Abfragen.',
          hintFeedback: 'Wähle Vault + PIT/Bridge-Marts bei >= 5 Quellsystemen.',
        },
      },
      advanced: {
        summary:
          'Direkter Star vs. Data Vault + PIT ist ein bewusster Tradeoff: kleine Teams mit 1–2 stabilen Quellen wählen Star; regulierte Umgebungen mit 6+ driftenden Quellen profitieren von Vault.',
        codeLines: [
          '-- 6. driftende Quelle im Data Vault = 1 isolierter Satellite (0 Hub-Bruch)',
          'CREATE TABLE sat_customer_erp_v2 (',
          '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
          '  cost_center VARCHAR, tax_region VARCHAR',
          ');',
          '-- Bestehende CRM/Billing-Satellites & PIT-Views bleiben unberührt',
        ],
        challenge: {
          prompt:
            'Staff-Tradeoff: Senke bei >= 6 Quellen, Drift = 5 und striktem Audit die Drift-Kosten unter 12h bei 100% Audit und BI-Latenz <= 75 ms.',
          successFeedback: 'Starkes Architektururteil! Vault + PIT/Bridge senkt Drift-Aufwand von 96h auf 8h bei 100% Audit.',
          hintFeedback: 'Wähle Vault + PIT/Bridge-Marts bei >= 6 Quellen, Drift = 5 und striktem Audit.',
        },
      },
    },
  },
};
