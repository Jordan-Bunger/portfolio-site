/**
 * Wave 1 Flagship Group: SQL & Query Internals (`sql-query-internals`)
 * Lazy-loaded via Vite dynamic import() in `src/data/dataAI/groups/loader.js`.
 *
 * P9.1 Live Topic: `joins-execution-plans`
 *   - Deterministic Hash Join / Sort-Merge Join / Nested-Loop Join simulator
 *   - Real cost model, hash bucket build/probe ops, spill-to-disk detection
 *   - 3 difficulty tiers (Basic / Intermediate / Advanced) with commented SQL
 *   - 3D Architecture Blueprint (`Parser → Planner → Cost Estimator → Join Exec → Materializer`)
 *   - P9.5+ dormant DuckDB-WASM sandbox descriptor
 */

import { WINDOW_FUNCTIONS_TOPIC } from './windowFunctions.js';
import { RECURSIVE_CTES_TOPIC } from './recursiveCtes.js';
import { BTREE_LSM_COLUMNAR_TOPIC } from './storageIndexes.js';
import { PARTITIONING_CLUSTERING_TOPIC } from './partitioningClustering.js';
import { QUERY_COST_CARDINALITY_TOPIC } from './costCardinality.js';

const ALGO_NAMES = ['Nested Loop', 'Hash Join', 'Sort-Merge'];

function hashBucket(key, buckets) {
  return ((key * 2654435761) >>> 0) % Math.max(1, buckets);
}

/**
 * Pure-JS deterministic SQL Join & Execution Plan simulator.
 */
export function simulateJoinsExecutionPlan(rawParams = {}, tier = 'basic') {
  const joinAlgo = Math.max(0, Math.min(2, Math.round(Number(rawParams.joinAlgo ?? 1))));
  const leftRows = Math.max(4, Math.min(24, Math.round(Number(rawParams.leftRows ?? 8))));
  const rightRows = Math.max(4, Math.min(24, Math.round(Number(rawParams.rightRows ?? 12))));
  const selectivity = Math.max(0.1, Math.min(1.0, Number(rawParams.selectivity ?? 0.45)));
  const workMemMb = Math.max(4, Math.min(64, Math.round(Number(rawParams.workMemMb ?? 16))));

  const numBuckets = 4;
  const keyDomain = Math.max(3, Math.round(Math.max(leftRows, rightRows) / Math.max(0.25, selectivity * 2.2)));

  // Deterministic left (orders) and right (customers) tuples
  const leftTuples = [];
  for (let i = 0; i < leftRows; i += 1) {
    const key = (i * 3 + 1) % keyDomain;
    leftTuples.push({ id: `O${i + 1}`, key, bucket: hashBucket(key, numBuckets) });
  }
  const rightTuples = [];
  for (let j = 0; j < rightRows; j += 1) {
    const key = (j * 2 + 1) % keyDomain;
    rightTuples.push({ id: `C${j + 1}`, key, bucket: hashBucket(key, numBuckets) });
  }

  // Exact match pairs
  const matches = [];
  for (const l of leftTuples) {
    for (const r of rightTuples) {
      if (l.key === r.key) {
        matches.push({ left: l.id, right: r.id, key: l.key, bucket: l.bucket });
      }
    }
  }

  // Build hash table buckets for visual rendering
  const buckets = Array.from({ length: numBuckets }, (_, b) => ({
    index: b,
    leftCount: leftTuples.filter((t) => t.bucket === b).length,
    rightCount: rightTuples.filter((t) => t.bucket === b).length,
  }));

  // Compute algorithmic complexity & memory spill
  const hashTableEstMb = Number((leftRows * 1.15).toFixed(1));
  const spilled = joinAlgo === 1 && hashTableEstMb > workMemMb;

  let comparisons = 0;
  let ioPages = 0;
  let estCost = 0;
  if (joinAlgo === 0) {
    // Nested Loop: O(N * M)
    comparisons = leftRows * rightRows;
    ioPages = leftRows + leftRows * Math.ceil(rightRows / 4);
    estCost = Number((comparisons * 0.42 + ioPages * 1.1).toFixed(1));
  } else if (joinAlgo === 1) {
    // Hash Join: O(N + M), + spill penalty if hash table > work_mem
    const buildOps = leftRows;
    const probeOps = rightRows + Math.ceil(matches.length * 0.6);
    comparisons = buildOps + probeOps;
    ioPages = Math.ceil((leftRows + rightRows) / 3) + (spilled ? Math.ceil((leftRows + rightRows) * 0.75) : 0);
    estCost = Number((comparisons * 0.25 + ioPages * 1.35 + (spilled ? 18 : 0)).toFixed(1));
  } else {
    // Sort-Merge: O(N log N + M log M + N + M)
    const sortOps = Math.ceil(leftRows * Math.log2(leftRows) + rightRows * Math.log2(rightRows));
    comparisons = sortOps + leftRows + rightRows;
    ioPages = Math.ceil((leftRows + rightRows) / 2.2);
    estCost = Number((comparisons * 0.28 + ioPages * 1.2).toFixed(1));
  }

  const optimalAlgo =
    leftRows <= 6 && rightRows <= 6
      ? 0
      : !spilled && hashTableEstMb <= workMemMb
      ? 1
      : 2;

  const steps = [
    {
      index: 0,
      id: 'parse-bind',
      label: 'Parse & Bind Relations',
      codeLine: tier === 'basic' ? 0 : 1,
      archNodeId: 'parser',
      soundEvent: 'scan',
      activeChannels: [0, 1],
      intensity: 0.62,
      durationMult: 0.9,
      visualPhase: 'scan',
      detail: `Loaded orders (${leftRows} rows) & customers (${rightRows} rows) into logical plan.`,
    },
    {
      index: 1,
      id: 'cost-plan',
      label: `Planner Selects ${ALGO_NAMES[joinAlgo]}`,
      codeLine: tier === 'advanced' ? 2 : 1,
      archNodeId: 'planner',
      soundEvent: 'transform',
      activeChannels: [1, 2],
      intensity: 0.72,
      durationMult: 0.95,
      visualPhase: 'plan',
      detail: `Estimated ${comparisons} ops · hash build ${hashTableEstMb} MB vs work_mem ${workMemMb} MB.`,
    },
    {
      index: 2,
      id: 'build-or-sort',
      label:
        joinAlgo === 1
          ? 'Build Hash Table on Inner Side'
          : joinAlgo === 2
          ? 'Sort Both Streams by Join Key'
          : 'Pin Outer Loop Cursor',
      codeLine: tier === 'basic' ? 2 : 3,
      archNodeId: 'operator',
      soundEvent: spilled ? 'spill' : 'index',
      activeChannels: spilled ? [1, 2, 4] : [1, 2],
      intensity: spilled ? 0.95 : 0.78,
      durationMult: spilled ? 1.35 : 1.0,
      visualPhase: 'build',
      detail: spilled
        ? `Hash table (${hashTableEstMb} MB) exceeded work_mem (${workMemMb} MB) → Grace spill to disk!`
        : `Prepared ${numBuckets} join partitions cleanly in memory.`,
    },
    {
      index: 3,
      id: 'probe-match',
      label:
        joinAlgo === 1
          ? 'Probe Buckets & Match Keys'
          : joinAlgo === 2
          ? 'Lockstep Two-Pointer Merge'
          : 'Scan Inner Table per Outer Row',
      codeLine: tier === 'basic' ? 3 : 4,
      archNodeId: 'operator',
      soundEvent: 'join',
      activeChannels: [0, 2, 3],
      intensity: 0.88,
      durationMult: 1.05,
      visualPhase: 'probe',
      detail: `Evaluated ${comparisons} comparisons → found ${matches.length} matching pairs.`,
    },
    {
      index: 4,
      id: 'filter-project',
      label: 'Filter Residual Predicates',
      codeLine: tier === 'basic' ? 4 : 5,
      archNodeId: 'filter',
      soundEvent: 'transform',
      activeChannels: [2, 3],
      intensity: 0.74,
      durationMult: 0.85,
      visualPhase: 'filter',
      detail: `Applied selectivity ${(selectivity * 100).toFixed(0)}% and projected requested columns.`,
    },
    {
      index: 5,
      id: 'materialize',
      label: 'Emit Result Tuples',
      codeLine: tier === 'basic' ? 5 : 6,
      archNodeId: 'output',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.82,
      durationMult: 1.1,
      visualPhase: 'emit',
      detail: `Streamed ${matches.length} joined rows · total planner cost ${estCost}.`,
    },
  ];

  return {
    joinAlgo,
    algoName: ALGO_NAMES[joinAlgo],
    optimalAlgo,
    optimalAlgoName: ALGO_NAMES[optimalAlgo],
    leftRows,
    rightRows,
    selectivity,
    workMemMb,
    hashTableEstMb,
    spilled,
    comparisons,
    ioPages,
    estCost,
    matchCount: matches.length,
    leftTuples,
    rightTuples,
    buckets,
    matches: matches.slice(0, 36),
    audioChannels: ['Left Scan', 'Planner', 'Hash/Sort', 'Join Match', 'Spill/Emit'],
    metrics: [
      { id: 'algo', label: 'Operator', value: ALGO_NAMES[joinAlgo] },
      { id: 'comparisons', label: 'Comparisons', value: String(comparisons) },
      { id: 'matches', label: 'Output Rows', value: String(matches.length) },
      { id: 'cost', label: 'Est. Cost', value: String(estCost) },
      { id: 'spill', label: 'Memory', value: spilled ? 'DISK SPILL' : 'IN-MEM OK' },
    ],
    steps,
  };
}

export const JOINS_EXECUTION_PLANS_TOPIC = {
  id: 'joins-execution-plans',
  groupId: 'sql-query-internals',
  wave: 1,
  accent: '#22d3ee',
  codeLang: 'sql',
  fallbackTitle: 'Joins & Execution Plans',
  fallbackSummary:
    'Step through Nested-Loop, Hash, and Sort-Merge join operators in 3D, observe Grace hash spills under low work_mem, and inspect the physical query plan.',
  params: [
    {
      id: 'joinAlgo',
      label: 'Join Operator',
      kind: 'enum',
      options: [
        { value: 0, label: 'Nested Loop' },
        { value: 1, label: 'Hash Join' },
        { value: 2, label: 'Sort-Merge' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
    {
      id: 'leftRows',
      label: 'Left Rows (orders)',
      kind: 'range',
      min: 4,
      max: 24,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 14, advanced: 20 },
    },
    {
      id: 'rightRows',
      label: 'Right Rows (customers)',
      kind: 'range',
      min: 4,
      max: 24,
      step: 2,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 16, advanced: 22 },
    },
    {
      id: 'selectivity',
      label: 'Key Selectivity',
      kind: 'range',
      min: 0.1,
      max: 1.0,
      step: 0.05,
      default: 0.45,
      tierDefaults: { basic: 0.5, intermediate: 0.45, advanced: 0.35 },
    },
    {
      id: 'workMemMb',
      label: 'work_mem (MB)',
      kind: 'range',
      min: 4,
      max: 64,
      step: 4,
      default: 16,
      tierDefaults: { basic: 24, intermediate: 16, advanced: 12 },
    },
  ],
  architecture: {
    title: 'Physical Query Execution Pipeline',
    nodes: [
      { id: 'parser', label: 'SQL Parser & Binder', role: 'AST + catalog schema resolution', pos: [-2.6, 0.7, 0], accent: '#38bdf8' },
      { id: 'planner', label: 'Cost-Based Optimizer', role: 'Stats histograms + join order DP', pos: [-1.3, 0.25, 0.4], accent: '#a78bfa' },
      { id: 'operator', label: 'Physical Join Operator', role: 'Hash / Sort-Merge / Nested Loop', pos: [0.0, -0.1, 0], accent: '#22d3ee' },
      { id: 'filter', label: 'Predicate & Projection', role: 'Residual filter + column pruning', pos: [1.35, 0.25, -0.35], accent: '#34d399' },
      { id: 'output', label: 'Tuple Materializer', role: 'Vectorized result batch stream', pos: [2.6, 0.7, 0], accent: '#fbbf24' },
    ],
    edges: [
      ['parser', 'planner'],
      ['planner', 'operator'],
      ['operator', 'filter'],
      ['filter', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A relational join pairs rows sharing a key. Nested-Loop checks every pair O(N·M), whereas Hash Join hashes the smaller table into buckets for O(N+M) probes.',
      codeLines: [
        '-- Basic INNER JOIN across orders and customers',
        'SELECT o.order_id, c.tier, o.total_usd',
        'FROM orders AS o              -- Build side (smaller table)',
        'INNER JOIN customers AS c     -- Probe side',
        '  ON o.customer_id = c.id     -- Equi-join key',
        'WHERE o.status = \'settled\';   -- Stream matched tuples',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'When joining 20 rows against 20 rows on an unindexed equality key with plenty of RAM, which operator performs the fewest comparisons?',
        choices: [
          { id: 'nested', label: 'Nested Loop — O(N·M) pairwise scan' },
          { id: 'hash', label: 'Hash Join — O(N+M) bucket build & probe' },
          { id: 'cross', label: 'Cartesian Cross Join + post-filter' },
        ],
        correctChoiceId: 'hash',
        successFeedback: 'Correct! Hash Join avoids quadratic pairwise comparisons by hashing the build side into O(1) buckets.',
        hintFeedback: 'Compare the Comparisons metric as you toggle Nested Loop vs Hash Join on the sliders.',
      },
    },
    intermediate: {
      summary:
        'Cost-based optimizers pick between Hash Join (fast in RAM), Sort-Merge Join (shines on pre-sorted streams or range ordering), and Nested Loop (tiny outer table + index).',
      codeLines: [
        '-- Inspect physical operator & actual row counts',
        'EXPLAIN (ANALYZE, BUFFERS)',
        'SELECT o.order_id, c.region, SUM(o.amount) AS rev',
        'FROM orders o',
        'JOIN customers c ON o.customer_id = c.id',
        'WHERE c.active = TRUE',
        'GROUP BY 1, 2 ORDER BY rev DESC;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: Lowering work_mem to 12 MB on 20 left rows triggers a Hash Join DISK SPILL. Eliminate the spill while keeping Est. Cost under 32!',
        check: (params, sim) => !sim.spilled && sim.estCost < 32 && sim.leftRows >= 12,
        successFeedback: 'Pipeline fixed! Raising work_mem (or switching to an in-memory Hash/Sort-Merge budget) eliminated the disk spill cleanly.',
        hintFeedback: 'Raise work_mem above the hash build size (~1.15 MB × Left Rows) or choose an operator without disk spill while keeping Est. Cost < 32.',
      },
    },
    advanced: {
      summary:
        'When the hash build table exceeds work_mem, PostgreSQL/Spark/BigQuery execute a Grace Hash Join: partitioning both sides to temporary disk batches, multiplying I/O cost.',
      codeLines: [
        '-- Tune work_mem to prevent Grace Hash Join batch spills',
        'SET LOCAL work_mem = \'32MB\';',
        'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)',
        'WITH filtered_orders AS MATERIALIZED (',
        '  SELECT customer_id, amount FROM orders WHERE ts >= CURRENT_DATE - 7',
        ') SELECT f.customer_id, c.segment, f.amount',
        'FROM filtered_orders f JOIN customers c ON f.customer_id = c.id;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Senior Tuning Challenge: With Left Rows >= 20 and Right Rows >= 20, configure the operator & work_mem so there is ZERO disk spill and Comparisons stay under 80.',
        check: (params, sim) =>
          sim.leftRows >= 20 &&
          sim.rightRows >= 20 &&
          !sim.spilled &&
          sim.comparisons < 80,
        successFeedback: 'Optimal physical plan! Hash Join with sufficient work_mem keeps 20×20 joins in RAM under 80 ops instead of 400+.',
        hintFeedback: 'Set Left Rows >= 20, Right Rows >= 20, pick Hash Join, and raise work_mem >= 24 MB so the build table stays in RAM.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE orders(id INT, customer_id INT, amount DOUBLE);
INSERT INTO orders VALUES (1,1,42.5),(2,2,18.0),(3,1,99.0),(4,3,15.5);
CREATE TABLE customers(id INT, tier VARCHAR);
INSERT INTO customers VALUES (1,'enterprise'),(2,'pro'),(3,'starter');`,
    runnableCode: `EXPLAIN SELECT o.id, c.tier, o.amount
FROM orders o JOIN customers c ON o.customer_id = c.id
ORDER BY o.amount DESC;`,
    expectedCheck: 'HASH_JOIN',
  },
  simulate: simulateJoinsExecutionPlan,
};

export const GROUP_TOPICS = {
  'joins-execution-plans': JOINS_EXECUTION_PLANS_TOPIC,
  'window-functions-frames': WINDOW_FUNCTIONS_TOPIC,
  'recursive-ctes-unnesting': RECURSIVE_CTES_TOPIC,
  'btree-lsm-columnar-indexes': BTREE_LSM_COLUMNAR_TOPIC,
  'partitioning-clustering-pushdown': PARTITIONING_CLUSTERING_TOPIC,
  'query-cost-cardinality': QUERY_COST_CARDINALITY_TOPIC,
};

export default GROUP_TOPICS;
