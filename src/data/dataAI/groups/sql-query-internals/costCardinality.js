/**
 * Wave 1 Topic 6: Cost Models & Cardinality Estimation (`sql-query-internals/query-cost-cardinality`)
 * Pure-JS deterministic CBO simulator contrasting histograms, HLL NDV, column correlation Q-error & join-order DP.
 */

export function simulateCostCardinality(rawParams = {}, tier = 'basic') {
  const statsFresh = Math.round(Number(rawParams.statsFresh ?? 1)) > 0;
  const correlatedCols = Math.round(Number(rawParams.correlatedCols ?? 1)) > 0;
  const extStats = Math.round(Number(rawParams.extStats ?? 0)) > 0;
  const numTables = Math.max(3, Math.min(6, Math.round(Number(rawParams.numTables ?? 4))));

  const trueRows = 12000;
  let estRows = trueRows;

  if (!statsFresh) {
    // Stale statistics massively undercount recent table growth
    estRows = 420;
  } else if (correlatedCols && !extStats) {
    // Classic independence assumption trap: P(city='Seattle' AND state='WA') != P(city)*P(state)
    estRows = 680;
  } else if (correlatedCols && extStats) {
    // Multi-column MCV / functional dependency stats nail correlation
    estRows = 11100;
  } else {
    // Independent columns + fresh single-column histograms + HLL NDV
    estRows = 11450;
  }

  const qError = Number(Math.max(trueRows / Math.max(1, estRows), estRows / trueRows).toFixed(2));
  // System R dynamic programming join-order subset states: O(n * 2^n)
  const dpStates = numTables * Math.pow(2, numTables - 1);
  const badPlanPicked = qError > 6.0; // Underestimation tricks CBO into Nested Loop!
  const chosenPlan = badPlanPicked ? 'Nested Loop (TRAP!)' : 'Hash Join (Optimal)';
  const actualMs = badPlanPicked ? Math.round(145 * Math.min(18, qError * 0.65)) : Math.round(28 + numTables * 7);

  // Histogram buckets for 3D rendering (8 equi-depth bins)
  const histogramBins = [0.22, 0.48, 0.92, 0.76, 0.38, 0.65, 0.84, 0.31].map((h, i) => ({
    bucket: i,
    trueHeight: h,
    estHeight: statsFresh
      ? Number((h * (correlatedCols && !extStats ? 0.32 : 0.96)).toFixed(2))
      : Number((h * 0.18).toFixed(2)),
  }));

  const steps = [
    {
      index: 0,
      id: 'read-stats',
      label: statsFresh ? 'Load Fresh Histograms & HLL NDV' : 'Load STALE Table Statistics!',
      codeLine: 1,
      archNodeId: 'stats',
      soundEvent: statsFresh ? 'scan' : 'spill',
      activeChannels: statsFresh ? [0] : [0, 4],
      intensity: statsFresh ? 0.66 : 0.94,
      durationMult: 0.9,
      visualPhase: 'stats',
      detail: statsFresh
        ? 'Loaded equi-depth histograms & HyperLogLog distinct counts from catalog.'
        : 'ANALYZE has not run since bulk ingest — catalog thinks table is 28× smaller!',
    },
    {
      index: 1,
      id: 'estimate-card',
      label: `Estimate Cardinality: ${estRows} vs True ${trueRows}`,
      codeLine: 2,
      archNodeId: 'estimator',
      soundEvent: qError > 6 ? 'spill' : 'index',
      activeChannels: qError > 6 ? [1, 2, 4] : [0, 1],
      intensity: qError > 6 ? 0.96 : 0.78,
      durationMult: 1.0,
      visualPhase: 'cardinality',
      detail: `Q-Error = ${qError}× (${correlatedCols && !extStats ? 'independence assumption underestimated correlated columns!' : 'accurate selectivity estimate'}).`,
    },
    {
      index: 2,
      id: 'join-order-dp',
      label: `Run Join-Order DP (${dpStates} subset states)`,
      codeLine: 3,
      archNodeId: 'dp',
      soundEvent: 'transform',
      activeChannels: [1, 2, 3],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'dp',
      detail: `Dynamic programming explored ${dpStates} partial join trees across ${numTables} tables.`,
    },
    {
      index: 3,
      id: 'select-physical',
      label: `CBO Picks: ${chosenPlan}`,
      codeLine: 4,
      archNodeId: 'selector',
      soundEvent: badPlanPicked ? 'spill' : 'join',
      activeChannels: badPlanPicked ? [2, 3, 4] : [2, 3],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'plan',
      detail: badPlanPicked
        ? 'Severe underestimation tricked CBO into Nested Loop on 12,000 rows → latency cliff!'
        : 'Accurate cardinality guided CBO cleanly to a vectorized Hash Join.',
    },
    {
      index: 4,
      id: 'execute-verify',
      label: `Execute Plan (${actualMs} ms)`,
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.82,
      durationMult: 1.05,
      visualPhase: 'emit',
      detail: `Actual runtime ${actualMs} ms · Q-Error ${qError}×.`,
    },
  ];

  return {
    statsFresh,
    correlatedCols,
    extStats,
    numTables,
    trueRows,
    estRows,
    qError,
    dpStates,
    badPlanPicked,
    chosenPlan,
    actualMs,
    histogramBins,
    audioChannels: ['Histograms', 'HLL / Card', 'Join DP', 'Plan Pick', 'Q-Err/Emit'],
    metrics: [
      { id: 'est', label: 'Est vs True', value: `${estRows}/${trueRows}` },
      { id: 'qerr', label: 'Q-Error', value: `${qError}×` },
      { id: 'dp', label: 'DP States', value: String(dpStates) },
      { id: 'plan', label: 'Chosen Plan', value: badPlanPicked ? 'NL TRAP' : 'Hash Join' },
      { id: 'ms', label: 'Actual ms', value: `${actualMs} ms` },
    ],
    steps,
  };
}

export const QUERY_COST_CARDINALITY_TOPIC = {
  id: 'query-cost-cardinality',
  groupId: 'sql-query-internals',
  wave: 1,
  accent: '#22d3ee',
  codeLang: 'sql',
  fallbackTitle: 'Cost Models & Cardinality Estimation',
  fallbackSummary:
    'Inspect 3D histogram bins, HyperLogLog NDV sketches, and Join-Order DP trees—and see how column correlation & stale stats cause catastrophic Q-error plan regressions.',
  params: [
    {
      id: 'statsFresh',
      label: 'Catalog Statistics',
      kind: 'enum',
      options: [
        { value: 1, label: 'Fresh (ANALYZE run)' },
        { value: 0, label: 'Stale (Pre-Ingest)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'correlatedCols',
      label: 'Correlated Predicates',
      kind: 'enum',
      options: [
        { value: 0, label: 'Independent Columns' },
        { value: 1, label: 'Correlated (city + state)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'extStats',
      label: 'Extended Multi-Col Stats',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Single-Col Only)' },
        { value: 1, label: 'Enabled (MCV + Dependencies)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 0 },
    },
    {
      id: 'numTables',
      label: 'Tables in Join DP',
      kind: 'range',
      min: 3,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 3, intermediate: 4, advanced: 5 },
    },
  ],
  architecture: {
    title: 'Cost-Based Optimizer (CBO) & Join-Order DP',
    nodes: [
      { id: 'stats', label: 'Histograms & HLL Catalog', role: 'Single-col bins + HyperLogLog NDV', pos: [-2.6, 0.65, 0], accent: '#38bdf8' },
      { id: 'estimator', label: 'Cardinality Estimator', role: 'Combine selectivities + MCV stats', pos: [-1.25, 0.15, 0.45], accent: '#fb7185' },
      { id: 'dp', label: 'Join-Order DP Search', role: 'Explore O(n·2^n) join trees', pos: [0.05, -0.2, 0], accent: '#a78bfa' },
      { id: 'selector', label: 'Physical Cost Comparator', role: 'Score CPU + I/O + memory cost', pos: [1.35, 0.15, -0.4], accent: '#22d3ee' },
      { id: 'output', label: 'Compiled Physical Plan', role: 'Dispatch optimal operator DAG', pos: [2.6, 0.65, 0], accent: '#34d399' },
    ],
    edges: [
      ['stats', 'estimator'],
      ['estimator', 'dp'],
      ['dp', 'selector'],
      ['selector', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A Cost-Based Optimizer estimates how many rows each filter and join will produce using histograms and HyperLogLog distinct-value sketches—then picks the lowest-cost physical plan.',
      codeLines: [
        '-- Refresh catalog histograms & HyperLogLog distinct counts',
        'ANALYZE orders;',
        'EXPLAIN (ANALYZE) SELECT * FROM orders o',
        'JOIN customers c ON o.customer_id = c.id',
        'WHERE c.country = \'US\' AND o.total > 50;',
        '-- Compare Estimated Rows vs Actual Rows (Q-Error = max(est/act, act/est))',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is severe cardinality UNDERESTIMATION (e.g., estimating 400 rows when 12,000 exist) one of the most dangerous SQL production bugs?',
        choices: [
          { id: 'nl', label: 'It tricks the optimizer into choosing a Nested-Loop join or tiny memory grant, causing severe latency cliffs or spills' },
          { id: 'wrong', label: 'It causes SQL to return mathematically wrong rows' },
          { id: 'syntax', label: 'It prevents the SQL parser from compiling the query' },
        ],
        correctChoiceId: 'nl',
        successFeedback: 'Exactly right! Cardinality estimation is the Achilles heel of query optimization—a 20× underestimate turns a 50 ms Hash Join into a 1.5 s Nested Loop.',
        hintFeedback: 'Switch Catalog Statistics to Stale and watch Chosen Plan flip to NL TRAP!',
      },
    },
    intermediate: {
      summary:
        'After bulk loads or large deletes, stale catalog statistics cause massive Q-errors. Running ANALYZE refreshes equi-depth histograms and HLL NDV counts immediately.',
      codeLines: [
        '-- Diagnose stale-stats plan regression with EXPLAIN ANALYZE',
        'ANALYZE VERBOSE customers; -- Rebuild histograms & HLL NDV',
        'EXPLAIN (ANALYZE, COSTS ON)',
        'SELECT c.id, COUNT(o.id) FROM customers c',
        'JOIN orders o ON o.customer_id = c.id',
        'GROUP BY c.id; -- Q-Error drops from 28.6x -> 1.05x!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: Stale statistics caused a 28.6× Q-Error and a Nested-Loop plan trap! Refresh statistics to bring Q-Error under 1.2× and Actual ms under 70 ms.',
        check: (params, sim) =>
          !sim.badPlanPicked && sim.qError < 1.2 && sim.actualMs < 70,
        successFeedback: 'Plan regression eliminated! Fresh histograms restored accurate cardinality and returned the optimizer to Hash Join.',
        hintFeedback: 'Switch Catalog Statistics to Fresh (ANALYZE run).',
      },
    },
    advanced: {
      summary:
        'Even with fresh single-column histograms, multiplying independent selectivities for correlated columns (`city = \'Seattle\' AND state = \'WA\'`) causes huge underestimates unless Extended Multi-Column Statistics are created.',
      codeLines: [
        '-- Fix correlated-column independence trap with Extended Stats',
        'CREATE STATISTICS st_city_state (dependencies, mcv)',
        '  ON city, state FROM customers;',
        'ANALYZE customers;',
        'EXPLAIN (ANALYZE) SELECT * FROM customers',
        'WHERE city = \'Seattle\' AND state = \'WA\'; -- Q-Error 17.6x -> 1.08x!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Senior CBO Challenge: Keep Correlated Predicates ON and Tables >= 5, and eliminate the NL TRAP so Q-Error <= 1.2× and Actual ms <= 75 ms!',
        check: (params, sim) =>
          sim.correlatedCols &&
          sim.numTables >= 5 &&
          !sim.badPlanPicked &&
          sim.qError <= 1.2 &&
          sim.actualMs <= 75,
        successFeedback: 'Master-level CBO fix! Multi-column MCV & functional-dependency statistics cured the independence-assumption Q-error.',
        hintFeedback: 'Keep Correlated Predicates ON, Tables >= 5, Fresh stats ON, and enable Extended Multi-Col Stats.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE loc AS SELECT i AS id, CASE WHEN i%2=0 THEN 'Seattle' ELSE 'Austin' END AS city, CASE WHEN i%2=0 THEN 'WA' ELSE 'TX' END AS st FROM range(200) t(i);`,
    runnableCode: `SELECT city, st, COUNT(*) AS actual_rows FROM loc WHERE city='Seattle' AND st='WA' GROUP BY 1,2;`,
    expectedCheck: 'Seattle',
  },
  simulate: simulateCostCardinality,
};
