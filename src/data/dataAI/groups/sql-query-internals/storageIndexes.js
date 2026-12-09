/**
 * Wave 1 Topic 4: B-Tree, LSM & Columnar Indexes (`sql-query-internals/btree-lsm-columnar-indexes`)
 * Pure-JS deterministic storage-engine simulator contrasting read/write amplification & column pruning.
 */

const ENGINE_NAMES = ['B+Tree', 'LSM-Tree', 'Columnar (Parquet)'];
const WORKLOAD_NAMES = ['Point Lookup', 'Write-Heavy Ingest', 'Analytical Scan'];

export function simulateStorageIndexes(rawParams = {}, tier = 'basic') {
  const engineType = Math.max(0, Math.min(2, Math.round(Number(rawParams.engineType ?? 0))));
  const workload = Math.max(0, Math.min(2, Math.round(Number(rawParams.workload ?? 0))));
  const colsProjected = Math.max(1, Math.min(16, Math.round(Number(rawParams.colsProjected ?? 3))));
  const bloomEnabled = Math.round(Number(rawParams.bloomEnabled ?? 1)) > 0;

  const totalCols = 16;
  const fullTableMb = 480;

  let readAmp = 1;
  let writeAmp = 1;
  let mbScanned = 1;
  let latencyMs = 1;

  if (engineType === 0) {
    // B+Tree (OLTP balanced pages)
    if (workload === 0) {
      readAmp = 3; // root -> internal -> leaf
      writeAmp = 4;
      mbScanned = 0.05;
      latencyMs = 2.4;
    } else if (workload === 1) {
      readAmp = 3;
      writeAmp = 14; // random page splits + WAL + dirty page flushes
      mbScanned = 12;
      latencyMs = 18.5;
    } else {
      readAmp = 18;
      writeAmp = 4;
      mbScanned = fullTableMb; // Row-store reads ALL 16 columns!
      latencyMs = 240;
    }
  } else if (engineType === 1) {
    // LSM-Tree (MemTable + WAL + SSTable levels + Bloom filters)
    if (workload === 0) {
      readAmp = bloomEnabled ? 2 : 7;
      writeAmp = 3;
      mbScanned = bloomEnabled ? 0.08 : 1.4;
      latencyMs = bloomEnabled ? 3.2 : 14.8;
    } else if (workload === 1) {
      readAmp = 2;
      writeAmp = 3; // sequential append WAL + MemTable flush
      mbScanned = 1.0;
      latencyMs = 2.8;
    } else {
      readAmp = bloomEnabled ? 12 : 16;
      writeAmp = 5;
      mbScanned = fullTableMb; // Row-oriented SSTables
      latencyMs = 210;
    }
  } else {
    // Columnar Parquet/ORC (Row groups + dictionary/RLE column strides)
    const compressionRatio = 0.28;
    if (workload === 0) {
      readAmp = 11; // Must decompress whole row-group column chunks for 1 row
      writeAmp = 16; // Immutable rewrite of row groups
      mbScanned = Number(((fullTableMb / 12) * compressionRatio).toFixed(1));
      latencyMs = 36;
    } else if (workload === 1) {
      readAmp = 8;
      writeAmp = 22; // Worst for single-row random OLTP mutations!
      mbScanned = 18;
      latencyMs = 64;
    } else {
      readAmp = Math.max(1, Math.round((colsProjected / totalCols) * 6));
      writeAmp = 4;
      mbScanned = Number((fullTableMb * (colsProjected / totalCols) * compressionRatio).toFixed(1));
      latencyMs = Number((12 + mbScanned * 0.45).toFixed(1));
    }
  }

  const optimalEngine = workload === 0 ? 0 : workload === 1 ? 1 : 2;
  const mismatchWarning = engineType !== optimalEngine;

  const steps = [
    {
      index: 0,
      id: 'receive-op',
      label: `Dispatch ${WORKLOAD_NAMES[workload]}`,
      codeLine: 1,
      archNodeId: 'router',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'dispatch',
      detail: `Incoming ${WORKLOAD_NAMES[workload]} targeting ${colsProjected}/${totalCols} columns.`,
    },
    {
      index: 1,
      id: 'mem-or-root',
      label:
        engineType === 0
          ? 'Traverse B+Tree Root → Internal Pages'
          : engineType === 1
          ? 'Check MemTable & Bloom Filters'
          : 'Inspect Parquet Footer & Column Metadata',
      codeLine: 2,
      archNodeId: 'index',
      soundEvent: engineType === 1 && !bloomEnabled && workload === 0 ? 'spill' : 'index',
      activeChannels: [0, 1, 2],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'index',
      detail:
        engineType === 1 && !bloomEnabled
          ? 'Bloom filters OFF → probing every L0/L1/L2 SSTable!'
          : `Located target storage pages/chunks in ${ENGINE_NAMES[engineType]}.`,
    },
    {
      index: 2,
      id: 'io-fetch',
      label: `Execute Storage I/O (${mbScanned} MB)`,
      codeLine: 3,
      archNodeId: 'storage',
      soundEvent: mismatchWarning ? 'spill' : 'transform',
      activeChannels: mismatchWarning ? [1, 2, 4] : [1, 2],
      intensity: mismatchWarning ? 0.94 : 0.74,
      durationMult: 1.05,
      visualPhase: 'io',
      detail: `Read Amp ${readAmp}× · Write Amp ${writeAmp}× · Scanned ${mbScanned} MB.`,
    },
    {
      index: 3,
      id: 'decode-project',
      label: engineType === 2 ? `Prune ${totalCols - colsProjected} Unused Columns` : 'Decode Full Row Tuples',
      codeLine: 4,
      archNodeId: 'decode',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'decode',
      detail:
        engineType === 2
          ? `Columnar stride skipped ${Math.round((1 - colsProjected / totalCols) * 100)}% of columns + RLE/Dict compressed.`
          : `Row-oriented page layout fetched all ${totalCols} columns per tuple.`,
    },
    {
      index: 4,
      id: 'return-result',
      label: `Complete in ${latencyMs} ms`,
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.82,
      durationMult: 1.05,
      visualPhase: 'emit',
      detail: mismatchWarning
        ? `Suboptimal engine for ${WORKLOAD_NAMES[workload]} — consider ${ENGINE_NAMES[optimalEngine]}.`
        : `Optimal storage fit for ${WORKLOAD_NAMES[workload]}!`,
    },
  ];

  return {
    engineType,
    engineName: ENGINE_NAMES[engineType],
    workload,
    workloadName: WORKLOAD_NAMES[workload],
    colsProjected,
    totalCols,
    bloomEnabled,
    readAmp,
    writeAmp,
    mbScanned,
    latencyMs,
    optimalEngine,
    optimalEngineName: ENGINE_NAMES[optimalEngine],
    mismatchWarning,
    audioChannels: ['Workload', 'Index/Bloom', 'Disk I/O', 'Col Decode', 'Latency/Warn'],
    metrics: [
      { id: 'engine', label: 'Storage', value: ENGINE_NAMES[engineType] },
      { id: 'ra', label: 'Read Amp', value: `${readAmp}×` },
      { id: 'wa', label: 'Write Amp', value: `${writeAmp}×` },
      { id: 'scan', label: 'MB Scanned', value: `${mbScanned} MB` },
      { id: 'lat', label: 'p95 Lat', value: `${latencyMs} ms` },
    ],
    steps,
  };
}

export const BTREE_LSM_COLUMNAR_TOPIC = {
  id: 'btree-lsm-columnar-indexes',
  groupId: 'sql-query-internals',
  wave: 1,
  accent: '#22d3ee',
  codeLang: 'sql',
  fallbackTitle: 'B-Tree, LSM & Columnar Indexes',
  fallbackSummary:
    'Morph 3D storage layouts between B+Tree page pyramids, LSM-Tree Bloom/compaction cascades, and Parquet columnar strides to feel the Read vs Write vs Analytical tradeoff.',
  params: [
    {
      id: 'engineType',
      label: 'Storage Engine',
      kind: 'enum',
      options: [
        { value: 0, label: 'B+Tree (OLTP Row)' },
        { value: 1, label: 'LSM-Tree (RocksDB/Cassandra)' },
        { value: 2, label: 'Columnar (Parquet/BigQuery)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 0 },
    },
    {
      id: 'workload',
      label: 'Workload Pattern',
      kind: 'enum',
      options: [
        { value: 0, label: 'Point Lookup (WHERE id = ?)' },
        { value: 1, label: 'Write-Heavy Ingest (INSERT/s)' },
        { value: 2, label: 'Analytical Scan (SUM 2/16 cols)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 2 },
    },
    {
      id: 'colsProjected',
      label: 'Columns Projected (of 16)',
      kind: 'range',
      min: 1,
      max: 16,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 4, advanced: 2 },
    },
    {
      id: 'bloomEnabled',
      label: 'LSM Bloom Filters',
      kind: 'enum',
      options: [
        { value: 1, label: 'Enabled' },
        { value: 0, label: 'Disabled' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Storage Engine & Index Access Path',
    nodes: [
      { id: 'router', label: 'Query Access Planner', role: 'Choose point seek vs column scan', pos: [-2.6, 0.65, 0], accent: '#38bdf8' },
      { id: 'index', label: 'B+Tree / Bloom / Footer', role: 'O(log N) key lookup or stride map', pos: [-1.25, 0.15, 0.45], accent: '#a78bfa' },
      { id: 'storage', label: 'Page / SST / Row-Group', role: 'Physical disk blocks & compaction', pos: [0.05, -0.2, 0], accent: '#22d3ee' },
      { id: 'decode', label: 'Tuple / RLE Decoder', role: 'Projection pruning & vectorized unpack', pos: [1.35, 0.15, -0.4], accent: '#34d399' },
      { id: 'output', label: 'Execution Buffer', role: 'Deliver matched rows/vectors', pos: [2.6, 0.65, 0], accent: '#fbbf24' },
    ],
    edges: [
      ['router', 'index'],
      ['index', 'storage'],
      ['storage', 'decode'],
      ['decode', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'No single storage structure wins every workload: B+Trees dominate point lookups, LSM-Trees turn random writes into sequential appends, and Columnar formats crush wide analytical scans.',
      codeLines: [
        '-- Compare OLTP point lookup vs wide OLAP projection',
        'CREATE INDEX idx_orders_id ON orders (order_id); -- B+Tree O(log N)',
        'SELECT order_id, total_usd FROM orders WHERE order_id = 42;',
        '-- vs Analytical scan projecting 2 of 16 columns:',
        'SELECT region, SUM(total_usd) FROM orders_parquet GROUP BY region;',
        '-- Columnar skips 14 unused columns + compresses ~3.5x!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is a Parquet/BigQuery columnar table dramatically faster than a B+Tree row-store for `SELECT region, SUM(revenue)` on a 16-column table?',
        choices: [
          { id: 'prune', label: 'Columnar reads & decompresses only the 2 referenced columns instead of all 16 columns per row' },
          { id: 'memory', label: 'Columnar tables never write data to disk' },
          { id: 'hash', label: 'B+Trees cannot store numeric columns' },
        ],
        correctChoiceId: 'prune',
        successFeedback: 'Correct! Column projection pruning plus homogeneous RLE/dictionary compression slashes analytical I/O by 10–30×.',
        hintFeedback: 'Switch Workload to Analytical Scan and compare MB Scanned between B+Tree and Columnar (Parquet)!',
      },
    },
    intermediate: {
      summary:
        'LSM-Trees achieve massive write throughput via append-only MemTables + SSTables, relying on per-SSTable Bloom filters to avoid checking every level during point reads.',
      codeLines: [
        '-- LSM-Tree point lookup across MemTable + L0/L1/L2 SSTables',
        'PRAGMA lsm_bloom_bits_per_key = 10; -- ~1% false positive rate',
        'GET key = "user:9821";              -- Check MemTable first',
        '-- Bloom filters skip SSTables that definitely do NOT contain key',
        '-- Background compaction merges levels to bound Read Amplification',
        'SELECT status, latency_ms FROM storage_metrics;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: LSM-Tree Point Lookups currently have Read Amp 7× and 14.8 ms latency because Bloom Filters are OFF! Cut LSM Point Lookup p95 latency under 4 ms.',
        check: (params, sim) =>
          sim.engineType === 1 && sim.workload === 0 && sim.bloomEnabled && sim.latencyMs < 4,
        successFeedback: 'Latency slashed from 14.8 ms to 3.2 ms! Bloom filters immediately short-circuit missing SSTables.',
        hintFeedback: 'Keep Storage Engine = LSM-Tree and Workload = Point Lookup, then enable LSM Bloom Filters.',
      },
    },
    advanced: {
      summary:
        'Senior architects match storage engines to access patterns: B+Trees suffer random write amplification under heavy ingest, while Columnar files pay huge rewrite penalties on single-row updates.',
      codeLines: [
        '-- Analytical scan on 16-column fact table (480 MB uncompressed)',
        'SELECT region, SUM(revenue) FROM fact_sales_col',
        'WHERE event_date >= CURRENT_DATE - 30',
        'GROUP BY region;',
        '-- Target: <= 25 MB scanned & p95 latency <= 25 ms',
        '-- Anti-pattern: SELECT * defeats columnar projection pruning!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Warehouse Tuning Challenge: For the Analytical Scan workload, configure Storage Engine and Columns Projected (<= 2) so MB Scanned <= 20 MB AND p95 Lat <= 25 ms!',
        check: (params, sim) =>
          sim.workload === 2 &&
          sim.engineType === 2 &&
          sim.colsProjected <= 2 &&
          sim.mbScanned <= 20 &&
          sim.latencyMs <= 25,
        successFeedback: 'Optimal lakehouse scan! Columnar storage + projecting <= 2 columns cut 480 MB down to <= 16.8 MB in < 20 ms.',
        hintFeedback: 'Keep Workload = Analytical Scan, switch Storage Engine to Columnar (Parquet), and project 1–2 columns.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE wide_t AS SELECT i AS id, i%4 AS r, i*1.5 AS rev, 'pad' AS p1, 'pad' AS p2 FROM range(1000) t(i);`,
    runnableCode: `EXPLAIN SELECT r, SUM(rev) FROM wide_t GROUP BY r;`,
    expectedCheck: 'PROJECTION',
  },
  simulate: simulateStorageIndexes,
};
