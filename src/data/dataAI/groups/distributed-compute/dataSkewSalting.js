/**
 * Wave 1 · Group 3 · Topic 4: Data Skew & Salting Strategies
 * (`distributed-compute/data-skew-salting`)
 * Pure-JS deterministic simulator for hot-key Zipfian straggler tasks,
 * composite key salting (2-stage aggregation), and AQE skew-split mitigation.
 */

export function simulateDataSkew(rawParams = {}, tier = 'basic') {
  const skewPct = Math.max(10, Math.min(90, Math.round(Number(rawParams.skewPct ?? 75))));
  const saltFactor = Math.max(1, Math.min(8, Math.round(Number(rawParams.saltFactor ?? 1))));
  const aqeSkewSplit = Math.max(0, Math.min(1, Math.round(Number(rawParams.aqeSkewSplit ?? 0))));
  const totalRowsM = Math.max(10, Math.min(100, Math.round(Number(rawParams.totalRowsM ?? 40))));

  const numTasks = 8;
  const hotRows = (totalRowsM * skewPct) / 100;
  const coldRows = totalRowsM - hotRows;

  // Distribute hot key load across saltFactor buckets (or AQE auto-split buckets)
  const effectiveSplits = aqeSkewSplit ? Math.max(saltFactor, 6) : saltFactor;
  const taskLoads = Array.from({ length: numTasks }, () => coldRows / numTasks);

  for (let b = 0; b < effectiveSplits; b += 1) {
    taskLoads[b % numTasks] += hotRows / effectiveSplits;
  }

  const roundedLoads = taskLoads.map((v) => Number(v.toFixed(2)));
  const maxLoad = Math.max(...roundedLoads);
  const sorted = [...roundedLoads].sort((a, b) => a - b);
  const medianLoad = (sorted[3] + sorted[4]) / 2;
  const avgLoad = totalRowsM / numTasks;

  const stragglerRatio = Number((maxLoad / Math.max(0.1, medianLoad)).toFixed(2));
  const stageSec = Number((maxLoad * 1.45 + (saltFactor > 1 ? 1.8 : 0)).toFixed(1));
  const idealSec = Number((avgLoad * 1.45).toFixed(1));
  const clusterIdlePct = Math.max(0, Math.min(92, Math.round((1 - avgLoad / Math.max(0.1, maxLoad)) * 100)));
  const isBalanced = stragglerRatio <= 1.5;

  const steps = [
    {
      index: 0,
      id: 'detect-hotkey',
      label: `Profile Key Distribution (${skewPct}% Hot Key)`,
      codeLine: 1,
      archNodeId: 'sampler',
      soundEvent: skewPct >= 60 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.7,
      durationMult: 0.9,
      visualPhase: 'profile',
      detail: `Whale key (e.g. NULL / bot_id=0) accounts for ${hotRows.toFixed(1)}M of ${totalRowsM}M rows (${skewPct}%).`,
    },
    {
      index: 1,
      id: 'apply-salting',
      label: aqeSkewSplit
        ? `AQE Auto-Split Hot Partition (${effectiveSplits} Sub-Tasks)`
        : saltFactor > 1
          ? `Salt Hot Key Across ${saltFactor} Buckets`
          : 'No Mitigation (Single Straggler Partition!)',
      codeLine: 2,
      archNodeId: 'salter',
      soundEvent: effectiveSplits > 1 ? 'transform' : 'spill',
      activeChannels: effectiveSplits > 1 ? [0, 1] : [0, 1, 4],
      intensity: effectiveSplits > 1 ? 0.78 : 0.92,
      durationMult: 1.0,
      visualPhase: 'salt',
      detail:
        effectiveSplits > 1
          ? `Re-mapped hot key across ${effectiveSplits} parallel buckets — peak task dropped from ${hotRows.toFixed(1)}M to ${maxLoad}M rows.`
          : `All ${hotRows.toFixed(1)}M whale-key rows collided on Task #0!`,
    },
    {
      index: 2,
      id: 'run-tasks',
      label: `Execute 8 Tasks (Max ${maxLoad}M vs Med ${medianLoad.toFixed(1)}M)`,
      codeLine: 3,
      archNodeId: 'executors',
      soundEvent: isBalanced ? 'index' : 'spill',
      activeChannels: isBalanced ? [1, 2] : [1, 2, 4],
      intensity: isBalanced ? 0.8 : 0.94,
      durationMult: 1.1,
      visualPhase: 'tasks',
      detail: isBalanced
        ? `Balanced skyline! Straggler ratio ${stragglerRatio}x keeps cluster utilization high.`
        : `99% PROGRESS HANG: Task #0 takes ${stageSec}s while 7 executors sit ${clusterIdlePct}% idle!`,
    },
    {
      index: 3,
      id: 'strip-salt',
      label: saltFactor > 1 ? 'Stage 2: Strip Salt & Final Roll-Up' : 'Direct Reduce Complete',
      codeLine: 4,
      archNodeId: 'desalt',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'desalt',
      detail:
        saltFactor > 1
          ? `Aggregated ${saltFactor} tiny salted partial sums into the exact final key total (+1.8s overhead).`
          : 'Single-stage reduce finished after waiting for the slowest straggler.',
    },
    {
      index: 4,
      id: 'emit-skew',
      label: `Stage Finished in ${stageSec}s (Ideal ${idealSec}s)`,
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: isBalanced ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Straggler ${stragglerRatio}x · Idle Waste ${clusterIdlePct}% · Status: ${isBalanced ? 'BALANCED' : 'SKEWED'}.`,
    },
  ];

  return {
    skewPct,
    saltFactor,
    aqeSkewSplit,
    totalRowsM,
    taskLoads: roundedLoads,
    maxLoad,
    medianLoad: Number(medianLoad.toFixed(2)),
    stragglerRatio,
    stageSec,
    idealSec,
    clusterIdlePct,
    isBalanced,
    effectiveSplits,
    audioChannels: ['Key Profile', 'Salt Split', '8-Task Run', 'De-Salt', 'Stage Emit'],
    metrics: [
      { id: 'ratio', label: 'Skew Ratio', value: `${stragglerRatio}x` },
      { id: 'max', label: 'Peak Task', value: `${maxLoad}M` },
      { id: 'idle', label: 'Cluster Idle', value: `${clusterIdlePct}%` },
      { id: 'time', label: 'Stage Sec', value: `${stageSec}s` },
      { id: 'status', label: 'Balance', value: isBalanced ? 'BALANCED' : 'STRAGGLER' },
    ],
    steps,
  };
}

export const DATA_SKEW_SALTING_TOPIC = {
  id: 'data-skew-salting',
  groupId: 'distributed-compute',
  wave: 1,
  accent: '#06b6d4',
  codeLang: 'python',
  fallbackTitle: 'Data Skew & Salting Strategies',
  fallbackSummary:
    'Watch a hot whale key create a towering crimson straggler task across 8 3D executor lanes, then shatter the tail latency with composite key salting or AQE Skew Split.',
  params: [
    {
      id: 'skewPct',
      label: 'Hot Key Share %',
      kind: 'range',
      min: 10,
      max: 90,
      step: 5,
      default: 75,
      tierDefaults: { basic: 75, intermediate: 80, advanced: 85 },
    },
    {
      id: 'saltFactor',
      label: 'Salt Buckets',
      kind: 'range',
      min: 1,
      max: 8,
      step: 1,
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
    {
      id: 'aqeSkewSplit',
      label: 'AQE Skew Split',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled' },
        { value: 1, label: 'Enabled (Auto-Split)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 0 },
    },
    {
      id: 'totalRowsM',
      label: 'Total Rows (M)',
      kind: 'range',
      min: 10,
      max: 100,
      step: 10,
      default: 40,
      tierDefaults: { basic: 40, intermediate: 40, advanced: 60 },
    },
  ],
  architecture: {
    title: 'Hot-Key Skew Detection, Composite Salting & AQE Split Pipeline',
    nodes: [
      { id: 'sampler', label: 'Key Skew Profiler', role: 'Detect Zipfian whale/NULL keys', pos: [-2.6, 0.55, 0], accent: '#fb7185' },
      { id: 'salter', label: 'Salt / AQE Splitter', role: 'Append rand(0..K-1) or split sub-tasks', pos: [-1.3, 0.1, 0.45], accent: '#fbbf24' },
      { id: 'executors', label: '8-Lane Executor Pool', role: 'Parallel balanced task execution', pos: [0, -0.2, 0], accent: '#38bdf8' },
      { id: 'desalt', label: 'Stage-2 De-Salter', role: 'Strip salt & sum partial totals', pos: [1.35, 0.15, -0.4], accent: '#a78bfa' },
      { id: 'output', label: 'Balanced Result', role: 'Eliminate 99%-complete hangs', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['sampler', 'salter'],
      ['salter', 'executors'],
      ['executors', 'desalt'],
      ['desalt', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A distributed stage is only as fast as its single slowest task. If 75% of rows share one hot key (like NULL user_id), one executor chokes for minutes while the other 7 sit idle at 99% progress.',
      codeLines: [
        '# Classic 99% Spark stage hang caused by NULL / whale hot key',
        'from pyspark.sql import functions as F',
        '# Step 1: Append random salt (0..7) for parallel Stage-1 partial sum',
        'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
        '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
        'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does a Spark job stuck at "199 / 200 tasks completed" almost never speed up when you simply add more executor nodes to the cluster?',
        choices: [
          { id: 'single', label: 'All rows for the single hot key hash to ONE partition handled by ONE task, so extra idle executors cannot help until that partition is salted or split' },
          { id: 'driver', label: 'Adding executors disables Catalyst optimization' },
          { id: 'network', label: 'Spark only uses 1 executor for the last 10% of any job' },
        ],
        correctChoiceId: 'single',
        successFeedback: 'Spot on! Throwing more hardware at key skew just buys more idle CPUs—you must split the hot partition via Salting or AQE Skew Join.',
        hintFeedback: 'Watch Cluster Idle % and Task #0 height with 75% Hot Key Share and Salt Buckets = 1.',
      },
    },
    intermediate: {
      summary:
        'Composite key salting appends a bounded random integer (0..K-1) to hot keys during Stage 1, spreading work evenly across K executors, then strips the salt in a tiny Stage-2 roll-up.',
      codeLines: [
        '# Salted Join: salt hot fact keys (0..K-1) AND explode small dim K times',
        'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
        'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
        'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
        '# Every hot-key partition shrinks 8x with zero OOM or straggler!',
        'joined.drop("salt").write.parquet("s3://lake/joined")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Crush the Straggler: An 80% hot key pushed Skew Ratio over 32x and Cluster Idle to 85%! Use Salt Buckets (with AQE OFF) to achieve Balance = BALANCED (Skew Ratio <= 1.2x) and Stage Sec <= 12s.',
        check: (params, sim) =>
          sim.skewPct >= 80 && sim.aqeSkewSplit === 0 && sim.stragglerRatio <= 1.2 && sim.stageSec <= 12,
        successFeedback: 'Straggler shattered! 8 salt buckets spread the 80% whale key evenly across all 8 executors, dropping Stage Sec from ~48s down to ~9s!',
        hintFeedback: 'Keep Hot Key Share >= 80% and AQE Skew Split = Disabled, then slide Salt Buckets up to 8.',
      },
    },
    advanced: {
      summary:
        'Spark 3+ Adaptive Query Execution (AQE) inspects real shuffle-map statistics at runtime and automatically splits oversized skewed join partitions into balanced sub-tasks without manual salting code.',
      codeLines: [
        '# Enable Spark 3+ AQE automatic runtime skew join splitting',
        'spark.conf.set("spark.sql.adaptive.enabled", "true")',
        'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
        'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
        'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
        '# Automatically splits whale partitions at runtime with zero SQL rewrite',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Skew Mitigation: At 85% Hot Key Share and 60M Rows, achieve Balance = BALANCED (Skew Ratio <= 1.2x, Cluster Idle <= 5%) and Stage Sec <= 15s.',
        check: (params, sim) =>
          sim.skewPct >= 85 &&
          sim.totalRowsM >= 60 &&
          sim.isBalanced &&
          sim.stragglerRatio <= 1.2 &&
          sim.clusterIdlePct <= 5 &&
          sim.stageSec <= 15,
        successFeedback: 'Perfectly balanced 8-lane cluster! 0% idle waste and 12.7s stage time even under extreme 85% hot-key skew.',
        hintFeedback: 'Set Salt Buckets = 8 (and/or enable AQE Skew Split) while keeping Hot Key >= 85% and Total Rows >= 60M.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `skew_pct = 80; salt_k = 8; total = 40.0`,
    runnableCode: `hot = total * skew_pct / 100
cold = total - hot
lanes = [cold / 8 + (hot / salt_k if i < salt_k else 0) for i in range(8)]
print({'max_lane_m': round(max(lanes), 2), 'min_lane_m': round(min(lanes), 2)})`,
    expectedCheck: 'max_lane_m',
  },
  simulate: simulateDataSkew,
};
