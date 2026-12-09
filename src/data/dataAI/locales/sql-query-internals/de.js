export default {
  'joins-execution-plans': {
    title: 'Joins & Ausführungspläne',
    summary:
      'Vergleiche Nested-Loop-, Hash- und Sort-Merge-Joins in 3D, beobachte Grace-Hash-Spills bei knappem work_mem und prüfe den physischen Ausführungsplan.',
    params: {
      joinAlgo: {
        label: 'Join-Operator',
        options: { 0: 'Nested Loop', 1: 'Hash Join', 2: 'Sort-Merge' },
      },
      leftRows: { label: 'Linke Zeilen (orders)' },
      rightRows: { label: 'Rechte Zeilen (customers)' },
      selectivity: { label: 'Schlüssel-Selektivität' },
      workMemMb: { label: 'work_mem (MB)' },
    },
    architecture: {
      title: 'Physische Query-Ausführungspipeline',
      nodes: {
        parser: { label: 'SQL-Parser & Binder', role: 'AST + Katalog-Schemaauflösung' },
        planner: { label: 'Kostenbasierter Planer', role: 'Histogramme + Join-Reihenfolge-DP' },
        operator: { label: 'Physischer Join-Operator', role: 'Hash / Sort-Merge / Nested Loop' },
        filter: { label: 'Prädikat & Projektion', role: 'Restfilter + Spaltenbereinigung' },
        output: { label: 'Tupel-Materialisierer', role: 'Vektorisierter Ergebnisstrom' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein relationaler Join verknüpft Zeilen mit gleichem Schlüssel. Nested-Loop prüft jedes Paar in O(N·M), während Hash Join die kleinere Tabelle für O(N+M)-Probes hasht.',
        codeLines: [
          '-- Basis INNER JOIN über orders und customers',
          'SELECT o.order_id, c.tier, o.total_usd',
          'FROM orders AS o              -- Build-Seite (kleinere Tabelle)',
          'INNER JOIN customers AS c     -- Probe-Seite',
          '  ON o.customer_id = c.id     -- Equi-Join-Schlüssel',
          'WHERE o.status = \'settled\';   -- Treffer-Tupel streamen',
        ],
        challenge: {
          prompt:
            'Welcher Operator benötigt beim Join von 20×20 Zeilen über einen unindizierten Gleichheitsschlüssel mit genug RAM die wenigsten Vergleiche?',
          choices: {
            nested: 'Nested Loop — paarweiser O(N·M)-Scan',
            hash: 'Hash Join — O(N+M) Bucket-Build & Probe',
            cross: 'Kartesischer Cross Join + Nachfilter',
          },
          successFeedback:
            'Richtig! Hash Join vermeidet quadratische Vergleiche durch O(1)-Bucket-Lookups auf der Build-Seite.',
          hintFeedback:
            'Vergleiche die Kennzahl „Comparisons“ beim Umschalten zwischen Nested Loop und Hash Join.',
        },
      },
      intermediate: {
        summary:
          'Kostenbasierte Planer wählen zwischen Hash Join (schnell im RAM), Sort-Merge Join (ideal bei vorsortierten Strömen) und Nested Loop (kleine äußere Tabelle + Index).',
        codeLines: [
          '-- Physischen Operator & reale Zeilenzahlen inspizieren',
          'EXPLAIN (ANALYZE, BUFFERS)',
          'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
          'FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.active = TRUE',
          'GROUP BY 1, 2 ORDER BY rev DESC;',
        ],
        challenge: {
          prompt:
            'Pipeline reparieren: work_mem = 12 MB bei 20 linken Zeilen verursacht einen Hash-Join-DISK-SPILL. Beseitige den Spill und halte Est. Cost unter 32!',
          successFeedback:
            'Pipeline repariert! Mit ausreichendem work_mem oder speichereffizientem Plan entfällt der Disk-Spill sauber.',
          hintFeedback:
            'Erhöhe work_mem über die Hash-Build-Größe (~1,15 MB × Linke Zeilen) oder wähle einen Operator ohne Disk-Spill bei Est. Cost < 32.',
        },
      },
      advanced: {
        summary:
          'Überschreitet die Hash-Tabelle work_mem, führen PostgreSQL/Spark/BigQuery einen Grace Hash Join aus und lagern Partitionen auf Disk aus — das vervielfacht I/O-Kosten.',
        codeLines: [
          '-- work_mem abstimmen, um Grace-Hash-Spills zu vermeiden',
          'SET LOCAL work_mem = \'32MB\';',
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
          'WITH filtered_orders AS MATERIALIZED (',
          '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
          ') SELECT f.customer_id, c.segment, f.amount',
          'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
        ],
        challenge: {
          prompt:
            'Senior-Tuning-Challenge: Konfiguriere bei Left Rows >= 20 und Right Rows >= 20 Operator & work_mem für NULL Disk-Spill und weniger als 80 Vergleiche.',
          successFeedback:
            'Optimaler physischer Plan! Hash Join mit passendem work_mem hält 20×20-Joins unter 80 Ops im RAM statt 400+.',
          hintFeedback:
            'Stelle Left Rows >= 20, Right Rows >= 20, Hash Join und work_mem >= 24 MB ein.',
        },
      },
    },
  },
  'window-functions-frames': {
    title: 'Window Functions & Frames',
    summary:
      'Beobachte partitionierte 3D-Zeilenbahnen mit ROWS- vs. RANGE-Fenstern, sieh Peer-Tie-Erweiterungen und berechne laufende Aggregate ohne Zeilenverlust.',
    params: {
      frameMode: { label: 'Frame-Einheit', options: { 0: 'ROWS (Physisch)', 1: 'RANGE (Logische Peers)' } },
      aggFn: { label: 'Fensterfunktion', options: { 0: 'SUM()', 1: 'AVG()', 2: 'RANK()' } },
      preceding: { label: 'PRECEDING-Grenze' },
      following: { label: 'FOLLOWING-Grenze' },
      numPartitions: { label: 'Partitionen' },
    },
    architecture: {
      title: 'Window-Operator-Ausführungspipeline',
      nodes: {
        scan: { label: 'Tabellen-Scan', role: 'Streamt alle Zeilen ohne GROUP BY-Kollaps' },
        partition: { label: 'Hash-Partitionierer', role: 'Trennt PARTITION BY-Bahnen' },
        sort: { label: 'Sortierpuffer', role: 'Sortiert pro Bahn + erkennt Peer-Ties' },
        frame: { label: 'Sliding-Frame-Engine', role: 'Inkrementelle ROWS-/RANGE-Grenzen' },
        output: { label: 'Angereicherter Strom', role: '1:1-Kardinalität + Window-Spalten' },
      },
    },
    tiers: {
      basic: {
        summary: 'Window Functions berechnen Aggregate über verwandte Zeilen, während jede einzelne Eingabezeile erhalten bleibt.',
        codeLines: [
          '-- Laufende Summe pro Region ohne Zeilen zu verdichten',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
          '  ) AS rolling_sum FROM events;',
        ],
        challenge: {
          prompt: 'Wie unterscheidet sich RANGE von ROWS, wenn zwei Zeilen denselben ORDER BY-Zeitstempel (ts = 2) teilen?',
          choices: {
            peers: 'RANGE fasst alle gleichen Peers bei ts = 2 zusammen; ROWS stoppt strikt an der physischen Zeile',
            drops: 'RANGE verwirft doppelte Zeitstempel',
            identical: 'ROWS und RANGE liefern immer identische Summen',
          },
          successFeedback: 'Genau! Gib ROWS explizit an, wenn deterministische physische Fenstergrößen gefordert sind.',
          hintFeedback: 'Schalte zwischen ROWS und RANGE um und beobachte Peer Ties und E3 SUM.',
        },
      },
      intermediate: {
        summary: 'PARTITION BY, ORDER BY und explizite Frame-Klauseln ermöglichen gleitende Metriken und Top-N in einem Sortierlauf.',
        codeLines: [
          '-- Logische RANGE-Peer-Erweiterung vs. physisches ROWS vergleichen',
          'SELECT event_id, region, ts, amount,',
          '  SUM(amount) OVER w AS frame_sum,',
          '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
          'FROM events',
          'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
        ],
        challenge: {
          prompt: 'Pipeline reparieren: RANGE erzeugt Peer-Tie-Erweiterungen! Wechsle zu ROWS mit strikt 2 Zeilen (Max Frame = 2) und 0 Peer Ties.',
          successFeedback: 'Deterministisches Fenster! ROWS mit 1 PRECEDING und 0 FOLLOWING begrenzt jedes Fenster sauber auf 2 Zeilen.',
          hintFeedback: 'Wähle ROWS, PRECEDING = 1 und FOLLOWING = 0.',
        },
      },
      advanced: {
        summary: 'SQL-Engines teilen Sortierpuffer bei kompatiblen Window-Präfixen und aktualisieren invertierbare Summen in O(1).',
        codeLines: [
          '-- Zentrierter 3-Zeilen-Durchschnitt über alle 3 Partitionen',
          'SELECT event_id, region, ts,',
          '  AVG(amount) OVER (',
          '    PARTITION BY region ORDER BY ts',
          '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
          '  ) AS centered_avg FROM events;',
        ],
        challenge: {
          prompt: 'Senior-Challenge: Konfiguriere ein zentriertes ROWS-AVG()-Fenster über alle 3 Partitionen (Out Rows = 12) mit Max Frame = 3 und 0 Peer Ties.',
          successFeedback: 'Exakter zentrierter 3-Zeilen-Schnitt über alle 3 Partitionen ohne Peer-Verzerrung!',
          hintFeedback: 'Setze ROWS, AVG(), PRECEDING = 1, FOLLOWING = 1 und Partitions = 3.',
        },
      },
    },
  },
  'recursive-ctes-unnesting': {
    title: 'Rekursive CTEs & Subquery-Unnesting',
    summary: 'Verfolge Anchor-zu-Working-Table-BFS in 3D, schütze dich vor Zyklus-Endlosschleifen und vergleiche korrelierte Subqueries mit Semi-Joins.',
    params: {
      maxDepth: { label: 'Max. Tiefe' },
      unionMode: { label: 'Mengenoperator', options: { 0: 'UNION ALL (Mit Duplikaten)', 1: 'UNION (Dedupliziert)' } },
      hasCycle: { label: 'Graph-Zyklus (N6→N1)', options: { 0: 'Azyklischer DAG', 1: 'Zyklischer Graph' } },
      unnestSubquery: { label: 'Subquery-Unnesting', options: { 0: 'Korreliert O(N·M)', 1: 'Dekorrelierter Semi-Join' } },
    },
    architecture: {
      title: 'Rekursive Fixpunkt- & Dekorrelations-Engine',
      nodes: {
        anchor: { label: 'Anchor-Seed', role: 'Basisrelation W₀ auswerten' },
        working: { label: 'Working-Table-Schleife', role: 'W_k mit Kanten verknüpfen' },
        dedup: { label: 'UNION / Zyklusschutz', role: 'Besuchte Knoten & Tiefengrenze' },
        unnest: { label: 'Subquery-Unnester', role: 'EXISTS → Hash Semi-Join umschreiben' },
        output: { label: 'Fixpunkt-Ausgabe', role: 'Vollständige Lineage ausgeben' },
      },
    },
    tiers: {
      basic: {
        summary: 'WITH RECURSIVE startet mit einem Anchor-SELECT und erweitert eine Working Table, bis keine neuen Zeilen mehr entstehen.',
        codeLines: [
          '-- Abhängigkeitsgraph ab Wurzelknoten N0 durchlaufen',
          'WITH RECURSIVE lineage(node, depth) AS (',
          '  SELECT \'N0\', 0                     -- Anchor-Teil',
          '  UNION                              -- Diamantpfade deduplizieren',
          '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
          ') SELECT * FROM lineage WHERE depth <= 3;',
        ],
        challenge: {
          prompt: 'Warum lässt ein Diamant-DAG oder Zyklus die Zeilenzahl bei UNION ALL explodieren?',
          choices: {
            revisit: 'UNION ALL dedupliziert besuchte Knoten nie, sodass alternative Pfade oder Zyklen Teilbäume erneut ausgeben',
            sort: 'UNION ALL erzwingt bei jedem Hop eine Vollsortierung',
            null: 'UNION ALL löscht die Anchor-Zeile nach Tiefe 1',
          },
          successFeedback: 'Richtig! UNION oder explizite Zyklusprüfungen verhindern Pfadexplosionen und Endlosschleifen.',
          hintFeedback: 'Schalte UNION vs. UNION ALL bei zyklischem Graphen um und beobachte Total Rows.',
        },
      },
      intermediate: {
        summary: 'Produktive SQL-Graphabfragen schützen sich mit UNION-Deduplizierung oder Pfad-Arrays plus Tiefenlimit gegen Zyklen.',
        codeLines: [
          '-- Zyklussichere Graph-Traversierung per Visited-Set',
          'WITH RECURSIVE reach(node, depth) AS (',
          '  SELECT \'N0\', 0',
          '  UNION',
          '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
          ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
        ],
        challenge: {
          prompt: 'Pipeline reparieren: Zyklus N6→N1 unter UNION ALL erzeugt LOOP RISK! Halte Zyklus AN und Tiefe >= 5, beseitige LOOP RISK und erreiche alle 8 Knoten.',
          successFeedback: 'Zyklus entschärft! UNION garantiert Terminierung über zyklische Graphen mit allen 8 Knoten.',
          hintFeedback: 'Halte Zyklischer Graph AN und Max. Tiefe >= 5, und wähle UNION (Dedupliziert).',
        },
      },
      advanced: {
        summary: 'Moderne Planer dekorrelieren EXISTS-Subqueries in Hash Semi-Joins und senken O(N·M) auf O(N+M).',
        codeLines: [
          '-- Korreliertes EXISTS in O(N+M) Hash Semi-Join umschreiben',
          'WITH RECURSIVE reach AS (',
          '  SELECT \'N0\' AS id, 0 AS d UNION',
          '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
          ') SELECT r.id FROM reach r',
          'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- Dekorreliert!',
        ],
        challenge: {
          prompt: 'Senior-Challenge: Mit Zyklus AN und Max. Tiefe = 6 beseitige LOOP RISK UND senke Subquery Ops auf <= 35!',
          successFeedback: 'Beide Engpässe gelöst! UNION stoppte den Zyklus und Dekorrelation sparte 186 Subquery-Ops.',
          hintFeedback: 'Wähle UNION und Dekorrelierter Semi-Join.',
        },
      },
    },
  },
  'btree-lsm-columnar-indexes': {
    title: 'B-Tree-, LSM- & Spaltenindizes',
    summary: 'Vergleiche B+Tree-Pyramiden, LSM-Compaction mit Bloom-Filtern und Parquet-Spaltenstreifen in 3D über Read-, Write- und Analyse-Workloads.',
    params: {
      engineType: { label: 'Speicher-Engine', options: { 0: 'B+Tree (OLTP-Zeile)', 1: 'LSM-Tree (RocksDB)', 2: 'Spaltenformat (Parquet)' } },
      workload: { label: 'Workload-Muster', options: { 0: 'Punkt-Lookup', 1: 'Schreiblastig (Ingest)', 2: 'Analytischer Scan' } },
      colsProjected: { label: 'Projizierte Spalten (von 16)' },
      bloomEnabled: { label: 'LSM-Bloom-Filter', options: { 1: 'Aktiviert', 0: 'Deaktiviert' } },
    },
    architecture: {
      title: 'Speicher-Engine & Index-Zugriffspfad',
      nodes: {
        router: { label: 'Zugriffsplaner', role: 'Punkt-Seek vs. Spalten-Scan wählen' },
        index: { label: 'B+Tree / Bloom / Footer', role: 'O(log N)-Lookup oder Spaltenkarte' },
        storage: { label: 'Page / SST / Row-Group', role: 'Physische Blöcke & Compaction' },
        decode: { label: 'Tupel-/RLE-Decoder', role: 'Spaltenpruning & Vektor-Unpack' },
        output: { label: 'Ausführungspuffer', role: 'Trefferzeilen/-vektoren liefern' },
      },
    },
    tiers: {
      basic: {
        summary: 'B+Trees dominieren Punkt-Lookups, LSM-Trees sequentielle Schreiblasten und Spaltenformate breite Analysen.',
        codeLines: [
          '-- OLTP-Punkt-Lookup vs. breite OLAP-Spaltenprojektion',
          'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
          'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
          '-- vs. Analytischer Scan über 2 von 16 Spalten:',
          'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
          '-- Spaltenspeicher überspringt 14 Spalten + komprimiert ~3,5x!',
        ],
        challenge: {
          prompt: 'Warum schlägt Parquet/BigQuery einen B+Tree-Zeilenspeicher bei `SELECT region, SUM(revenue)` auf 16 Spalten drastisch?',
          choices: {
            prune: 'Spaltenspeicher liest und dekomprimiert nur die 2 benötigten Spalten statt aller 16 pro Zeile',
            memory: 'Spaltentabellen schreiben niemals auf Disk',
            hash: 'B+Trees unterstützen keine Zahlen',
          },
          successFeedback: 'Korrekt! Spaltenpruning plus RLE-/Wörterbuchkompression reduziert analytisches I/O um 10–30×.',
          hintFeedback: 'Wähle Analytischer Scan und vergleiche MB Scanned zwischen B+Tree und Parquet.',
        },
      },
      intermediate: {
        summary: 'LSM-Trees nutzen Append-Only MemTables + SSTables und Bloom-Filter, um unnötige SSTable-Reads zu überspringen.',
        codeLines: [
          '-- LSM-Tree Punkt-Lookup über MemTable + L0/L1/L2 SSTables',
          'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% Fehlerrate',
          'GET key = "user:9821";              -- Zuerst MemTable prüfen',
          '-- Bloom-Filter überspringen SSTables ohne Schlüssel sofort',
          '-- Compaction begrenzt Read Amplification im Hintergrund',
          'SELECT status, latency_ms FROM storage_metrics;',
        ],
        challenge: {
          prompt: 'Pipeline reparieren: LSM-Punkt-Lookups liegen bei 14,8 ms weil Bloom-Filter AUS sind! Senke p95 Lat auf < 4 ms.',
          successFeedback: 'Latenz von 14,8 ms auf 3,2 ms gedrückt! Bloom-Filter kürzen fehlende SSTables direkt ab.',
          hintFeedback: 'Halte LSM-Tree + Punkt-Lookup und aktiviere LSM-Bloom-Filter.',
        },
      },
      advanced: {
        summary: 'Wähle die Speicher-Engine passend zum Zugriffsmuster: SELECT * zerstört das Spaltenpruning im Lakehouse.',
        codeLines: [
          '-- Analytischer Scan auf 16-Spalten-Faktentabelle (480 MB)',
          'SELECT region, SUM(revenue) FROM fact_sales_col',
          'WHERE event_date >= CURRENT_DATE - 30',
          'GROUP BY region;',
          '-- Ziel: <= 20 MB gescannt & p95 <= 25 ms',
          '-- Anti-Pattern: SELECT * hebt Spaltenpruning auf!',
        ],
        challenge: {
          prompt: 'Warehouse-Challenge: Konfiguriere für Analytischer Scan Engine & Spalten (<= 2) für MB Scanned <= 20 MB UND p95 Lat <= 25 ms!',
          successFeedback: 'Optimaler Lakehouse-Scan! Spaltenformat + <= 2 Spalten drückten 480 MB auf <= 16,8 MB.',
          hintFeedback: 'Wähle Spaltenformat (Parquet) beim Analytischen Scan und projiziere 1–2 Spalten.',
        },
      },
    },
  },
  'partitioning-clustering-pushdown': {
    title: 'Partitionierung, Clustering & Pushdown',
    summary: 'Sieh 24 3D-Mikropartitionen durch Katalog-Pruning und Min/Max-Zone-Maps verschwinden und vergleiche Unsortiert, Linear und Z-Order.',
    params: {
      partitionPrune: { label: 'Partition-Pruning', options: { 1: 'Aktiv (Sargable)', 0: 'Aus (Funktion auf Spalte)' } },
      clusterMode: { label: 'Clustering-Layout', options: { 0: 'Unsortierter Heap', 1: 'Linear geclustert', 2: 'Z-Order (Multi-Dim)' } },
      predicatePushdown: { label: 'Zone-Map-Pushdown', options: { 1: 'Aktiviert', 0: 'Deaktiviert' } },
      rangeDays: { label: 'Abfrage-Zeitraum (Tage)' },
    },
    architecture: {
      title: 'Lakehouse-Partition- & Zone-Map-Pipeline',
      nodes: {
        predicates: { label: 'Sargable-Filter-Extraktor', role: 'WHERE-Grenzen in Metadaten drücken' },
        catalog: { label: 'Partitions-Metadaten', role: 'Ganze Tage vorab ausblenden' },
        zonemap: { label: 'Min/Max-Zone-Map', role: 'Disjunkte Cluster-Blöcke skippen' },
        storage: { label: 'Objektspeicher-Reader', role: 'Nur verbleibende Dateien lesen' },
        output: { label: 'Gefiltertes Ergebnis', role: 'Günstige Sub-Sekunden-Analysen' },
      },
    },
    tiers: {
      basic: {
        summary: 'Partitionierung teilt Tabellen grob (z. B. nach Datum), Clustering sortiert Blöcke für enge Min/Max-Zone-Maps.',
        codeLines: [
          '-- BigQuery / Iceberg partitionierte + geclusterte Tabelle',
          'CREATE TABLE clickstream_events (...)',
          'PARTITION BY DATE(timestamp)           -- Grobes Datums-Pruning',
          'CLUSTER BY tenant_id, scene_name;      -- Enge Min/Max-Zone-Maps',
          'SELECT COUNT(*) FROM clickstream_events',
          'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
        ],
        challenge: {
          prompt: 'Warum löst `WHERE DATE_TRUNC(\'day\', event_date) = ...` oft einen teuren Full Table Scan aus?',
          choices: {
            sargable: 'Eine Funktion auf der Partitionsspalte macht das Prädikat non-sargable und verhindert Metadaten-Pruning',
            syntax: 'SQL verbietet Funktionen in WHERE',
            cache: 'Funktionen deaktivieren nur den Query-Cache',
          },
          successFeedback: 'Richtig! Halte Partitionsspalten unverändert auf einer Seite des Vergleichs.',
          hintFeedback: 'Vergleiche Partition-Pruning Aus vs. Aktiv bei GB Scanned.',
        },
      },
      intermediate: {
        summary: 'Min/Max-Zone-Maps greifen erst, wenn Daten physisch geclustert sind statt unsortiert über alle Blöcke gestreut.',
        codeLines: [
          '-- Unsortiert vs. Linear vs. Z-Order Zone-Map-Pruning',
          'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
          'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
          'WHERE event_date = DATE \'2026-12-08\'  -- Überspringt 3/4 Tage',
          '  AND tenant_id = 42 AND region = \'US\' -- Zone-Map-Pushdown',
          'GROUP BY tenant_id;',
        ],
        challenge: {
          prompt: 'Pipeline reparieren: Aktuell werden alle 24 Blöcke (60 GB) gelesen! Erreiche bei 1 Tag Pruned % >= 85% (<= 3 Blöcke).',
          successFeedback: '88–92% I/O gespart! Partition-Pruning plus Clustering übersprangen fast alle Blöcke.',
          hintFeedback: 'Aktiviere Partition-Pruning + Zone-Map-Pushdown und wähle Linear oder Z-Order bei 1 Tag.',
        },
      },
      advanced: {
        summary: 'Bei mehrdimensionalen Filtern bewahren Z-Order- bzw. Hilbert-Kurven Lokalität über mehrere Spalten gleichzeitig.',
        codeLines: [
          '-- Mehrdimensionales Z-Order-Clustering mit strengem GB-Limit',
          'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
          'SELECT region, COUNT(*) FROM analytics.events',
          'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
          '  AND tenant_id = 42 AND region = \'us-east1\'',
          'GROUP BY region; -- Ziel: <= 4 Blöcke (10 GB) über 2 Tage!',
        ],
        challenge: {
          prompt: 'Petabyte-Challenge: Erreiche bei 2 Tagen Zeitraum Pruned % >= 80% UND GB Scanned <= 10,0 GB!',
          successFeedback: 'Optimales Z-Order-Layout! 83% aller Blöcke wurden über 2 Tage übersprungen.',
          hintFeedback: 'Halte 2 Tage, aktiviere Pruning & Pushdown und wähle Z-Order (Multi-Dim).',
        },
      },
    },
  },
  'query-cost-cardinality': {
    title: 'Kostenmodelle & Kardinalitätsschätzung',
    summary: 'Prüfe 3D-Histogramme, HyperLogLog-NDV-Sketches und Join-Order-DP-Bäume und erlebe, wie Q-Error zu Plan-Regressionen führt.',
    params: {
      statsFresh: { label: 'Katalog-Statistiken', options: { 1: 'Frisch (ANALYZE)', 0: 'Veraltet (Vor Ingest)' } },
      correlatedCols: { label: 'Korrelierte Prädikate', options: { 0: 'Unabhängig', 1: 'Korreliert (city + state)' } },
      extStats: { label: 'Mehrspalten-Statistik', options: { 0: 'Aus (Nur Einzelspalte)', 1: 'Aktiv (MCV + Abhängigkeiten)' } },
      numTables: { label: 'Tabellen in Join-DP' },
    },
    architecture: {
      title: 'Kostenbasierter Optimierer (CBO) & Join-DP',
      nodes: {
        stats: { label: 'Histogramm & HLL-Katalog', role: 'Bins + HyperLogLog NDV' },
        estimator: { label: 'Kardinalitätsschätzer', role: 'Selektivitäten + MCV-Statistik' },
        dp: { label: 'Join-Order-DP-Suche', role: 'O(n·2^n) Join-Bäume prüfen' },
        selector: { label: 'Kosten-Komparator', role: 'CPU-, I/O- & RAM-Kosten vergleichen' },
        output: { label: 'Kompilierter Plan', role: 'Optimalen Operator-DAG ausführen' },
      },
    },
    tiers: {
      basic: {
        summary: 'Ein CBO schätzt Ergebnisgrößen per Histogramm und HyperLogLog-Sketches, um den günstigsten physischen Plan zu wählen.',
        codeLines: [
          '-- Katalog-Histogramme & HyperLogLog-Werte aktualisieren',
          'ANALYZE orders;',
          'EXPLAIN (ANALYZE) SELECT * FROM orders o',
          'JOIN customers c ON o.customer_id = c.id',
          'WHERE c.country = \'US\' AND o.total > 50;',
          '-- Vergleiche Estimated vs. Actual Rows (Q-Error)',
        ],
        challenge: {
          prompt: 'Warum ist starke Kardinalitäts-UNTERSCHÄTZUNG (400 geschätzt statt 12.000 real) ein so gefährlicher SQL-Bug?',
          choices: {
            nl: 'Sie verleitet den Planer zu Nested-Loop-Joins oder zu kleinem RAM-Budget, was massive Latenzsprünge auslöst',
            wrong: 'SQL liefert mathematisch falsche Zeilen zurück',
            syntax: 'Der SQL-Parser lehnt die Abfrage ab',
          },
          successFeedback: 'Exakt! Eine 20×-Unterschätzung verwandelt einen 50-ms-Hash-Join in eine 1,5-s-Nested-Loop-Falle.',
          hintFeedback: 'Setze Katalog-Statistiken auf Veraltet und beobachte NL TRAP!',
        },
      },
      intermediate: {
        summary: 'Nach großen Bulk-Loads veralten Statistiken und erzeugen hohe Q-Errors. ANALYZE stellt die Genauigkeit sofort wieder her.',
        codeLines: [
          '-- Plan-Regression durch veraltete Statistik diagnostizieren',
          'ANALYZE VERBOSE customers; -- Histogramme & HLL neu bauen',
          'EXPLAIN (ANALYZE, COSTS ON)',
          'SELECT c.id, COUNT(o.id) FROM customers c',
          'JOIN orders o ON o.customer_id = c.id',
          'GROUP BY c.id; -- Q-Error sinkt von 28,6x -> 1,05x!',
        ],
        challenge: {
          prompt: 'Pipeline reparieren: Veraltete Statistiken verursachen 28,6× Q-Error und NL TRAP! Bringe Q-Error < 1,2× und Actual ms < 70 ms.',
          successFeedback: 'Plan-Regression behoben! Frische Histogramme brachten den Planer zurück zum Hash Join.',
          hintFeedback: 'Stelle Katalog-Statistiken auf Frisch (ANALYZE).',
        },
      },
      advanced: {
        summary: 'Bei korrelierten Spalten (`city` + `state`) unterschätzt die Unabhängigkeitsannahme stark — Mehrspalten-Statistiken beheben den Q-Error.',
        codeLines: [
          '-- Korrelationsfalle mit Extended Statistics beheben',
          'CREATE STATISTICS st_city_state (dependencies, mcv)',
          '  ON city, state FROM customers;',
          'ANALYZE customers;',
          'EXPLAIN (ANALYZE) SELECT * FROM customers',
          'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17,6x -> 1,08x!',
        ],
        challenge: {
          prompt: 'Senior-CBO-Challenge: Halte Korrelierte Prädikate AN und Tabellen >= 5, und drücke Q-Error <= 1,2× bei Actual ms <= 75 ms!',
          successFeedback: 'Meisterhafte CBO-Optimierung! Mehrspalten-MCV-Statistiken eliminierten die Unabhängigkeitsfalle.',
          hintFeedback: 'Aktiviere Mehrspalten-Statistik (MCV + Abhängigkeiten) bei frischer Statistik und >= 5 Tabellen.',
        },
      },
    },
  },
};
