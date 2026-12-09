/**
 * Wave 1 · Group 2 · Topic 4: Medallion Lakehouse Architecture
 * (`data-modeling-warehousing/medallion-lakehouse`)
 * Pure-JS deterministic simulator for Bronze raw immutable capture,
 * Silver deduplication/quarantine/compaction, and Gold serving marts.
 */

export function simulateMedallionLakehouse(rawParams = {}, tier = 'basic') {
  const incrementalMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.incrementalMode ?? 1))));
  const quarantineGate = Math.max(0, Math.min(1, Math.round(Number(rawParams.quarantineGate ?? 1))));
  const compactionOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.compactionOn ?? 1))));
  const badRecordPct = Math.max(0, Math.min(20, Math.round(Number(rawParams.badRecordPct ?? 8))));
  const numSources = Math.max(2, Math.min(6, Math.round(Number(rawParams.numSources ?? 3))));

  const rawRecords = numSources * 1000;
  const badRecords = Math.round((rawRecords * badRecordPct) / 100);
  const quarantinedRecords = quarantineGate ? badRecords : 0;
  const leakedBadToGold = quarantineGate ? 0 : badRecords;
  const silverValidRecords = rawRecords - quarantinedRecords;
  const goldCleanPct = Number(
    (((silverValidRecords - leakedBadToGold) / Math.max(1, silverValidRecords)) * 100).toFixed(1)
  );

  // Small-file explosion vs OPTIMIZE compaction
  const bronzeFiles = numSources * 48;
  const silverFiles = compactionOn ? Math.max(2, numSources * 2) : numSources * 64;
  const goldFiles = compactionOn ? Math.max(1, Math.ceil(numSources / 2)) : numSources * 28;

  // Compute cost & Gold freshness latency
  const baseComputeUsd = numSources * (incrementalMode ? 4.2 : 18.5);
  const smallFilePenaltyUsd = compactionOn ? 0 : numSources * 4.8;
  const computeCostUsd = Number((baseComputeUsd + smallFilePenaltyUsd).toFixed(1));

  const goldLatencySec = Math.round(
    (incrementalMode ? 24 : 135) + (compactionOn ? 8 : 68) + numSources * (incrementalMode ? 4 : 16)
  );
  const slaMet = goldCleanPct >= 99.5 && goldLatencySec <= 60 && silverFiles <= 20;

  const steps = [
    {
      index: 0,
      id: 'bronze-capture',
      label: `Bronze: Immutable Raw Ingest (${numSources} Sources)`,
      codeLine: 1,
      archNodeId: 'bronze',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'bronze',
      detail: `Appended ${rawRecords} raw JSON/CDC records across ${bronzeFiles} immutable landing files for replayability.`,
    },
    {
      index: 1,
      id: 'silver-validate',
      label: quarantineGate ? 'Silver: Schema Gate + Dead-Letter Quarantine' : 'Silver: Unchecked Pass-Through!',
      codeLine: 2,
      archNodeId: 'quarantine',
      soundEvent: quarantineGate ? 'index' : 'spill',
      activeChannels: quarantineGate ? [0, 1] : [0, 1, 4],
      intensity: quarantineGate ? 0.78 : 0.92,
      durationMult: 1.0,
      visualPhase: 'quarantine',
      detail: quarantineGate
        ? `Deflected ${quarantinedRecords} malformed/duplicate record(s) to dead-letter quarantine without halting ingestion.`
        : `CONTAMINATION: ${leakedBadToGold} corrupt record(s) bypassed validation into Silver & Gold!`,
    },
    {
      index: 2,
      id: 'silver-merge',
      label: incrementalMode ? 'Silver: Incremental MERGE & Dedupe' : 'Silver: Full Table Overwrite',
      codeLine: 3,
      archNodeId: 'silver',
      soundEvent: incrementalMode ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: incrementalMode ? 0.76 : 0.88,
      durationMult: 1.0,
      visualPhase: 'silver',
      detail: incrementalMode
        ? `Processed only new watermark deltas ($${computeCostUsd} compute).`
        : `Re-scanned full history on every run ($${computeCostUsd} compute, slow SLA).`,
    },
    {
      index: 3,
      id: 'compact-files',
      label: compactionOn ? 'OPTIMIZE: Compact Small Parquet Files' : 'Small-File Storm (Metadata Overhead)',
      codeLine: 4,
      archNodeId: 'silver',
      soundEvent: compactionOn ? 'join' : 'spill',
      activeChannels: compactionOn ? [2, 3] : [2, 4],
      intensity: compactionOn ? 0.8 : 0.9,
      durationMult: 1.05,
      visualPhase: 'compact',
      detail: compactionOn
        ? `Bin-packed ${bronzeFiles} raw shards into ${silverFiles} optimal 128 MB Parquet files.`
        : `Left ${silverFiles} tiny Parquet files causing heavy S3/GCS LIST & footer-read overhead.`,
    },
    {
      index: 4,
      id: 'gold-serve',
      label: 'Gold: Publish Dimensional & Feature Marts',
      codeLine: 5,
      archNodeId: 'gold',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'gold',
      detail: `Gold Purity ${goldCleanPct}% · E2E Freshness ${goldLatencySec}s · SLA: ${slaMet ? 'MET' : 'BREACHED'}.`,
    },
  ];

  return {
    incrementalMode,
    quarantineGate,
    compactionOn,
    badRecordPct,
    numSources,
    rawRecords,
    badRecords,
    quarantinedRecords,
    leakedBadToGold,
    goldCleanPct,
    bronzeFiles,
    silverFiles,
    goldFiles,
    computeCostUsd,
    goldLatencySec,
    slaMet,
    audioChannels: ['Bronze Raw', 'Quarantine', 'Silver Merge', 'Compaction', 'Gold Mart'],
    metrics: [
      { id: 'purity', label: 'Gold Purity', value: `${goldCleanPct}%` },
      { id: 'latency', label: 'Freshness', value: `${goldLatencySec}s` },
      { id: 'files', label: 'Silver Files', value: String(silverFiles) },
      { id: 'cost', label: 'Run Cost', value: `$${computeCostUsd}` },
      { id: 'sla', label: 'SLA', value: slaMet ? 'MET' : 'BREACH' },
    ],
    steps,
  };
}

export const MEDALLION_LAKEHOUSE_TOPIC = {
  id: 'medallion-lakehouse',
  groupId: 'data-modeling-warehousing',
  wave: 1,
  accent: '#38bdf8',
  codeLang: 'sql',
  fallbackTitle: 'Medallion Lakehouse Architecture',
  fallbackSummary:
    'Trace data flowing through 3D Bronze, Silver, and Gold lakehouse stages, route malformed records into a Dead-Letter Quarantine vault, and tame small-file storms with compaction.',
  params: [
    {
      id: 'incrementalMode',
      label: 'Processing Mode',
      kind: 'enum',
      options: [
        { value: 0, label: 'Full Table Recompute' },
        { value: 1, label: 'Incremental MERGE' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'quarantineGate',
      label: 'Quality Gate',
      kind: 'enum',
      options: [
        { value: 0, label: 'Pass Bad Rows (Risky)' },
        { value: 1, label: 'Dead-Letter Quarantine' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'compactionOn',
      label: 'File Compaction',
      kind: 'enum',
      options: [
        { value: 0, label: 'Uncompacted Small Files' },
        { value: 1, label: 'OPTIMIZE Bin-Pack' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'badRecordPct',
      label: 'Corrupt Input %',
      kind: 'range',
      min: 0,
      max: 20,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 12, advanced: 14 },
    },
    {
      id: 'numSources',
      label: 'Upstream Sources',
      kind: 'range',
      min: 2,
      max: 6,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 4, advanced: 5 },
    },
  ],
  architecture: {
    title: 'Bronze → Silver → Gold Medallion Lakehouse Pipeline',
    nodes: [
      { id: 'bronze', label: 'Bronze Raw Zone', role: 'Immutable append-only replay log', pos: [-2.6, 0.5, 0], accent: '#f59e0b' },
      { id: 'quarantine', label: 'Dead-Letter Vault', role: 'Isolate bad schema/null payloads', pos: [-1.1, -0.85, 0.55], accent: '#fb7185' },
      { id: 'silver', label: 'Silver Conformed', role: 'Deduped, typed & compacted Parquet', pos: [0, 0.25, 0], accent: '#38bdf8' },
      { id: 'gold', label: 'Gold Serving Marts', role: 'Star marts & ML feature tables', pos: [2.4, 0.55, 0], accent: '#fbbf24' },
    ],
    edges: [
      ['bronze', 'silver'],
      ['bronze', 'quarantine'],
      ['silver', 'gold'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Medallion architecture separates concerns into three progressive trust layers over cheap object storage: Bronze preserves raw history verbatim, Silver cleans and deduplicates, and Gold serves BI and AI consumers.',
      codeLines: [
        '-- Silver layer: deduplicate & enforce non-null keys from Bronze',
        'CREATE OR REPLACE TABLE silver_orders AS',
        'SELECT DISTINCT ON (order_id) order_id, customer_id, amount_usd, event_ts',
        'FROM bronze_orders_raw',
        'WHERE order_id IS NOT NULL AND amount_usd > 0',
        'ORDER BY order_id, ingested_at DESC;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why should the Bronze layer remain immutable and append-only instead of immediately dropping malformed rows during ingestion?',
        choices: [
          { id: 'replay', label: 'Keeping raw payloads intact lets you fix parser bugs later and deterministically replay Silver/Gold without losing source data' },
          { id: 'faster', label: 'Object storage cannot delete individual files in Silver' },
          { id: 'bi', label: 'BI dashboards should query raw nested Bronze JSON directly' },
        ],
        correctChoiceId: 'replay',
        successFeedback: 'Exactly! Immutable Bronze is your time-machine safety net—transform logic bugs are recoverable by simply replaying Bronze → Silver.',
        hintFeedback: 'Think about what happens if a bug in your Silver transformation drops valid records for two days.',
      },
    },
    intermediate: {
      summary:
        'Rather than crashing an entire pipeline on one malformed event, production Silver jobs branch invalid payloads into a Dead-Letter Quarantine table while incremental MERGE keeps compute predictable.',
      codeLines: [
        '-- Incremental Silver MERGE with quarantined bad records routed aside',
        'MERGE INTO silver_orders s USING (',
        '  SELECT * FROM bronze_orders_delta WHERE is_valid_schema = TRUE',
        ') b ON s.order_id = b.order_id',
        'WHEN MATCHED THEN UPDATE SET *',
        'WHEN NOT MATCHED THEN INSERT *;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: 12% corrupt input is poisoning Gold Purity (88%) and Full Recompute breached the 60s SLA! Restore 100% Gold Purity and Freshness <= 60s.',
        check: (params, sim) =>
          sim.badRecordPct >= 12 && sim.goldCleanPct === 100 && sim.goldLatencySec <= 60 && sim.slaMet,
        successFeedback: 'Lakehouse healthy! Dead-Letter Quarantine protects Gold at 100% purity while Incremental MERGE cuts latency well below 60s.',
        hintFeedback: 'Enable Dead-Letter Quarantine and switch Processing Mode to Incremental MERGE.',
      },
    },
    advanced: {
      summary:
        'Streaming/micro-batch Bronze ingestion creates thousands of tiny Parquet files. Periodic OPTIMIZE bin-packing + Z-Order compaction restores columnar scan speed and slashes S3/GCS metadata overhead.',
      codeLines: [
        '-- Compact small streaming Parquet shards & vacuum expired snapshots',
        'OPTIMIZE silver_orders ZORDER BY (event_date, customer_id);',
        'CREATE OR REPLACE TABLE gold_daily_revenue AS',
        'SELECT DATE_TRUNC(\'day\', event_ts) AS day, SUM(amount_usd) AS rev',
        'FROM silver_orders GROUP BY 1;',
        'VACUUM silver_orders RETAIN 168 HOURS;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Lakehouse Ops: With 5+ Upstream Sources and 14%+ Corrupt Input, achieve SLA = MET (Gold Purity = 100%, Silver Files <= 12, Freshness <= 55s, Run Cost <= $25).',
        check: (params, sim) =>
          sim.numSources >= 5 &&
          sim.badRecordPct >= 14 &&
          sim.goldCleanPct === 100 &&
          sim.silverFiles <= 12 &&
          sim.goldLatencySec <= 55 &&
          sim.computeCostUsd <= 25 &&
          sim.slaMet,
        successFeedback: 'Production-grade lakehouse! Incremental MERGE + Dead-Letter Quarantine + OPTIMIZE compaction hit 100% purity, 10 Silver files, and $21 run cost.',
        hintFeedback: 'Enable Incremental MERGE, Dead-Letter Quarantine, and OPTIMIZE Bin-Pack while keeping Sources >= 5 and Corrupt % >= 14.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE bronze_raw(oid INT, amt DOUBLE, bad BOOLEAN);
INSERT INTO bronze_raw VALUES (1,50,false),(2,-5,true),(3,120,false),(3,120,false);`,
    runnableCode: `SELECT COUNT(DISTINCT oid) AS silver_orders, SUM(amt) AS gold_rev
FROM (SELECT DISTINCT oid, amt FROM bronze_raw WHERE NOT bad AND amt > 0);`,
    expectedCheck: 'gold_rev',
  },
  simulate: simulateMedallionLakehouse,
};
