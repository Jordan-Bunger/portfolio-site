/**
 * Wave 1 Topic 5: Partitioning, Clustering & Predicate Pushdown
 * (`sql-query-internals/partitioning-clustering-pushdown`)
 * Pure-JS deterministic micro-partition zone-map pruning simulator (4 date partitions × 6 blocks = 24 blocks).
 */

const CLUSTER_MODES = ['Unsorted', 'Linear Clustered', 'Z-Order (Multi-Dim)'];

export function simulatePartitioningClustering(rawParams = {}, tier = 'basic') {
  const partitionPrune = Math.round(Number(rawParams.partitionPrune ?? 1)) > 0;
  const clusterMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.clusterMode ?? 1))));
  const predicatePushdown = Math.round(Number(rawParams.predicatePushdown ?? 1)) > 0;
  const rangeDays = Math.max(1, Math.min(4, Math.round(Number(rawParams.rangeDays ?? 1))));

  const numPartitions = 4; // Day 1..4
  const blocksPerPart = 6; // 6 micro-partitions per day = 24 total blocks
  const gbPerBlock = 2.5;

  const blocks = [];
  let scannedCount = 0;

  for (let p = 0; p < numPartitions; p += 1) {
    const partInRange = p < rangeDays;
    for (let b = 0; b < blocksPerPart; b += 1) {
      let prunedByPartition = partitionPrune && !partInRange;
      let prunedByZoneMap = false;

      if (!prunedByPartition && predicatePushdown) {
        if (clusterMode === 2) {
          // Z-Order prunes ~67% of blocks inside active partitions on multi-column filters
          prunedByZoneMap = b >= 2;
        } else if (clusterMode === 1) {
          // Linear clustering prunes ~50% on primary filter
          prunedByZoneMap = b >= 3;
        } else {
          // Unsorted: min/max spans entire key range in every block -> 0% zone-map pruning!
          prunedByZoneMap = false;
        }
      }

      const scanned = !prunedByPartition && !prunedByZoneMap;
      if (scanned) scannedCount += 1;

      blocks.push({
        id: `D${p + 1}-B${b + 1}`,
        partition: p,
        block: b,
        prunedByPartition,
        prunedByZoneMap,
        scanned,
      });
    }
  }

  const totalBlocks = blocks.length;
  const prunedPct = Math.round(((totalBlocks - scannedCount) / totalBlocks) * 100);
  const gbScanned = Number((scannedCount * gbPerBlock).toFixed(1));
  const estQueryUsd = Number(((gbScanned / 1024) * 6.25).toFixed(4)); // BigQuery ~$6.25/TB

  const steps = [
    {
      index: 0,
      id: 'parse-predicates',
      label: 'Extract Partition & Cluster Predicates',
      codeLine: 1,
      archNodeId: 'predicates',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.64,
      durationMult: 0.9,
      visualPhase: 'parse',
      detail: `Filter targets ${rangeDays} of ${numPartitions} date partitions + multi-column tenant/region predicate.`,
    },
    {
      index: 1,
      id: 'partition-prune',
      label: partitionPrune ? `Prune ${numPartitions - rangeDays} Date Partition(s)` : 'FULL TABLE SCAN (No Partition Pruning!)',
      codeLine: 2,
      archNodeId: 'catalog',
      soundEvent: partitionPrune ? 'index' : 'spill',
      activeChannels: partitionPrune ? [0, 1] : [0, 1, 4],
      intensity: partitionPrune ? 0.78 : 0.95,
      durationMult: 1.0,
      visualPhase: 'partition',
      detail: partitionPrune
        ? `Metadata catalog eliminated ${(numPartitions - rangeDays) * blocksPerPart} blocks before opening a single file.`
        : 'Wrapping partition column in a function (e.g. DATE(ts)) disabled partition pruning!',
    },
    {
      index: 2,
      id: 'zone-maps',
      label: predicatePushdown ? `Evaluate Min/Max Zone Maps (${CLUSTER_MODES[clusterMode]})` : 'Bypass Zone Map Pushdown',
      codeLine: 3,
      archNodeId: 'zonemap',
      soundEvent: clusterMode === 0 || !predicatePushdown ? 'spill' : 'transform',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'zonemap',
      detail:
        clusterMode === 0
          ? 'Unsorted blocks have overlapping min/max ranges — Zone Maps cannot skip any block.'
          : `${CLUSTER_MODES[clusterMode]} tightened block min/max bounds → ${prunedPct}% total blocks skipped!`,
    },
    {
      index: 3,
      id: 'read-survivors',
      label: `Scan ${scannedCount}/${totalBlocks} Surviving Blocks (${gbScanned} GB)`,
      codeLine: 4,
      archNodeId: 'storage',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.05,
      visualPhase: 'scanblocks',
      detail: `Only ${scannedCount} micro-partitions read from object storage (est. $${estQueryUsd}/query).`,
    },
    {
      index: 4,
      id: 'emit-pruned',
      label: 'Emit Filtered Warehouse Result',
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Saved ${prunedPct}% I/O via partition pruning + ${CLUSTER_MODES[clusterMode]} zone maps.`,
    },
  ];

  return {
    partitionPrune,
    clusterMode,
    clusterLabel: CLUSTER_MODES[clusterMode],
    predicatePushdown,
    rangeDays,
    numPartitions,
    blocksPerPart,
    blocks,
    totalBlocks,
    scannedCount,
    prunedPct,
    gbScanned,
    estQueryUsd,
    audioChannels: ['Predicates', 'Catalog', 'Zone Maps', 'Block Scan', 'Cost/Warn'],
    metrics: [
      { id: 'blocks', label: 'Blocks Read', value: `${scannedCount}/${totalBlocks}` },
      { id: 'pruned', label: 'Pruned %', value: `${prunedPct}%` },
      { id: 'gb', label: 'GB Scanned', value: `${gbScanned} GB` },
      { id: 'cluster', label: 'Layout', value: clusterMode === 2 ? 'Z-Order' : clusterMode === 1 ? 'Linear' : 'Unsorted' },
      { id: 'cost', label: 'Est. Cost', value: `$${estQueryUsd}` },
    ],
    steps,
  };
}

export const PARTITIONING_CLUSTERING_TOPIC = {
  id: 'partitioning-clustering-pushdown',
  groupId: 'sql-query-internals',
  wave: 1,
  accent: '#22d3ee',
  codeLang: 'sql',
  fallbackTitle: 'Partitioning, Clustering & Pushdown',
  fallbackSummary:
    'Watch 24 3D lakehouse micro-partitions vanish via catalog partition pruning and Min/Max Zone Maps, and compare Unsorted vs Linear vs Z-Order clustering.',
  params: [
    {
      id: 'partitionPrune',
      label: 'Partition Pruning',
      kind: 'enum',
      options: [
        { value: 1, label: 'Enabled (Sargable)' },
        { value: 0, label: 'Disabled (Wrapped Col)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'clusterMode',
      label: 'Clustering Layout',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unsorted Heap' },
        { value: 1, label: 'Linear Clustered' },
        { value: 2, label: 'Z-Order (Multi-Dim)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'predicatePushdown',
      label: 'Zone-Map Pushdown',
      kind: 'enum',
      options: [
        { value: 1, label: 'Enabled' },
        { value: 0, label: 'Disabled' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'rangeDays',
      label: 'Query Date Range (Days)',
      kind: 'range',
      min: 1,
      max: 4,
      step: 1,
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 2 },
    },
  ],
  architecture: {
    title: 'Lakehouse Partition & Zone-Map Pruning Pipeline',
    nodes: [
      { id: 'predicates', label: 'Sargable Filter Extractor', role: 'Push WHERE bounds into metadata', pos: [-2.6, 0.65, 0], accent: '#38bdf8' },
      { id: 'catalog', label: 'Partition Metadata Tree', role: 'Drop entire out-of-range dates', pos: [-1.25, 0.2, 0.45], accent: '#a78bfa' },
      { id: 'zonemap', label: 'Min/Max Zone-Map Filter', role: 'Skip disjoint clustered blocks', pos: [0.05, -0.2, 0], accent: '#22d3ee' },
      { id: 'storage', label: 'Object Storage Reader', role: 'Read only surviving Parquet files', pos: [1.35, 0.2, -0.4], accent: '#34d399' },
      { id: 'output', label: 'Filtered Result Batch', role: 'Low-cost sub-second analytics', pos: [2.6, 0.65, 0], accent: '#fbbf24' },
    ],
    edges: [
      ['predicates', 'catalog'],
      ['catalog', 'zonemap'],
      ['zonemap', 'storage'],
      ['storage', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Partitioning splits a table into coarse directory slices (like event_date), while Clustering sorts rows inside partitions so Min/Max Zone Maps skip irrelevant micro-partitions.',
      codeLines: [
        '-- BigQuery / Iceberg partitioned + clustered table DDL',
        'CREATE TABLE clickstream_events (...)',
        'PARTITION BY DATE(timestamp)           -- Coarse date pruning',
        'CLUSTER BY tenant_id, scene_name;      -- Tight Min/Max Zone Maps',
        'SELECT COUNT(*) FROM clickstream_events',
        'WHERE timestamp >= TIMESTAMP(\'2026-12-08\') AND tenant_id = 7;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does writing `WHERE DATE_TRUNC(\'day\', event_date) = \'2026-12-08\'` or `WHERE tenant_id + 0 = 7` often trigger a costly full table scan?',
        choices: [
          { id: 'sargable', label: 'Applying a function/expression to the partition column makes the predicate non-sargable, defeating metadata pruning' },
          { id: 'syntax', label: 'SQL forbids functions inside WHERE clauses' },
          { id: 'cache', label: 'Functions automatically disable BigQuery query caching only' },
        ],
        correctChoiceId: 'sargable',
        successFeedback: 'Spot on! Keep predicates sargable (bare column on one side, computed range bounds on the other) so the catalog prunes partitions.',
        hintFeedback: 'Toggle Partition Pruning Disabled vs Enabled and compare GB Scanned!',
      },
    },
    intermediate: {
      summary:
        'Min/Max Zone Maps only prune effectively when data is physically clustered along filter columns. Unsorted ingestion scatters every key across every micro-partition.',
      codeLines: [
        '-- Compare Unsorted heap vs Linear Clustered vs Z-Order pruning',
        'OPTIMIZE lakehouse.events ZORDER BY (tenant_id, region);',
        'SELECT tenant_id, SUM(bytes) FROM lakehouse.events',
        'WHERE event_date = DATE \'2026-12-08\'  -- Prunes 3/4 partitions',
        '  AND tenant_id = 42 AND region = \'US\' -- Zone-map pushdown',
        'GROUP BY tenant_id;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: Currently scanning all 24 blocks (60 GB)! Enable Partition Pruning and Clustering on a 1-day query so Pruned % >= 85% (<= 3 blocks read).',
        check: (params, sim) =>
          sim.rangeDays === 1 && sim.prunedPct >= 85 && sim.scannedCount <= 3,
        successFeedback: 'Massive 88–92% I/O reduction! Partition pruning plus clustered zone maps eliminated 21–22 of 24 blocks.',
        hintFeedback: 'Enable Partition Pruning, enable Zone-Map Pushdown, and choose Linear or Z-Order Clustering with Range = 1 day.',
      },
    },
    advanced: {
      summary:
        'For multi-dimensional filters (`tenant_id` AND `region`), linear sort only optimizes the leading column; Z-Order (Morton) / Hilbert curves preserve locality across multiple dimensions simultaneously.',
      codeLines: [
        '-- Multi-dimensional Z-Order clustering + strict 50 MB / GB cap',
        'ALTER TABLE analytics.events CLUSTER BY ZORDER(tenant_id, region);',
        'SELECT region, COUNT(*) FROM analytics.events',
        'WHERE event_date BETWEEN \'2026-12-07\' AND \'2026-12-08\'',
        '  AND tenant_id = 42 AND region = \'us-east1\'',
        'GROUP BY region; -- Target: <= 4 blocks (10 GB) across 2 days!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Petabyte Cost Challenge: On a 2-day query (Range = 2 Days), achieve Pruned % >= 80% AND GB Scanned <= 10.0 GB simultaneously!',
        check: (params, sim) =>
          sim.rangeDays === 2 && sim.prunedPct >= 80 && sim.gbScanned <= 10.0,
        successFeedback: 'Optimal Z-Order layout! Across 2 active partitions, Z-Order + Zone-Map Pushdown pruned 83% of all blocks down to 10.0 GB.',
        hintFeedback: 'Keep Range = 2 Days, enable Partition Pruning & Zone-Map Pushdown, and switch Layout to Z-Order (Multi-Dim).',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE parts AS SELECT (i%4)+1 AS day_id, i%10 AS tenant, i AS v FROM range(400) t(i);`,
    runnableCode: `SELECT day_id, MIN(tenant) AS min_t, MAX(tenant) AS max_t, COUNT(*) AS rows FROM parts GROUP BY day_id ORDER BY day_id;`,
    expectedCheck: 'min_t',
  },
  simulate: simulatePartitioningClustering,
};
