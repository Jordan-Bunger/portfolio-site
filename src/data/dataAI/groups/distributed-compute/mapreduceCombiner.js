/**
 * Wave 1 · Group 3 · Topic 1: MapReduce & Combiner Mechanics
 * (`distributed-compute/mapreduce-combiner-mechanics`)
 * Pure-JS deterministic simulator for parallel Map splits, local Combiners,
 * hash partitioning, network shuffle savings, and non-associative AVG traps.
 */

const AGG_OPS = ['SUM / COUNT (Associative)', 'AVG (Non-Associative!)'];

export function simulateMapReduceCombiner(rawParams = {}, tier = 'basic') {
  const numMappers = Math.max(2, Math.min(6, Math.round(Number(rawParams.numMappers ?? 4))));
  const numReducers = Math.max(2, Math.min(4, Math.round(Number(rawParams.numReducers ?? 3))));
  const combinerOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.combinerOn ?? 1))));
  const uniqueKeys = Math.max(4, Math.min(32, Math.round(Number(rawParams.uniqueKeys ?? 8))));
  const aggOp = Math.max(0, Math.min(1, Math.round(Number(rawParams.aggOp ?? 0))));

  const recordsPerMapper = 1200;
  const rawEmittedPairs = numMappers * recordsPerMapper;
  const postCombinerPairs = combinerOn
    ? Math.min(rawEmittedPairs, numMappers * uniqueKeys)
    : rawEmittedPairs;

  const bytesPerPair = 64; // bytes
  const rawShuffleKb = Number(((rawEmittedPairs * bytesPerPair) / 1024).toFixed(1));
  const actualShuffleKb = Number(((postCombinerPairs * bytesPerPair) / 1024).toFixed(1));
  const shuffleSavedPct = Math.round(((rawShuffleKb - actualShuffleKb) / Math.max(1, rawShuffleKb)) * 100);

  // Subtle classic bug: naive AVG combiner computes AVG(AVG(split)) which is mathematically wrong on uneven splits!
  const avgCorrupted = combinerOn === 1 && aggOp === 1;

  const mapTimeMs = Math.round(recordsPerMapper * 0.08 + (combinerOn ? uniqueKeys * 1.4 : 0));
  const shuffleTimeMs = Math.round((actualShuffleKb / Math.max(1, numReducers)) * 1.85);
  const reduceTimeMs = Math.round((postCombinerPairs / Math.max(1, numReducers)) * 0.09);
  const totalTimeMs = mapTimeMs + shuffleTimeMs + reduceTimeMs;

  const steps = [
    {
      index: 0,
      id: 'map-splits',
      label: `Map ${numMappers} Input Splits in Parallel`,
      codeLine: 1,
      archNodeId: 'mappers',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'map',
      detail: `${numMappers} mappers parsed ${rawEmittedPairs} key-value pairs (${uniqueKeys} distinct keys).`,
    },
    {
      index: 1,
      id: 'local-combine',
      label: combinerOn
        ? avgCorrupted
          ? 'Combiner: Naive AVG() Corrupts Weights!'
          : `Combiner: Collapse ${shuffleSavedPct}% Local Pairs`
        : 'Skip Combiner (Emit All Raw Pairs)',
      codeLine: 2,
      archNodeId: 'combiner',
      soundEvent: avgCorrupted || !combinerOn ? 'spill' : 'transform',
      activeChannels: avgCorrupted ? [0, 1, 4] : [0, 1],
      intensity: avgCorrupted ? 0.92 : 0.78,
      durationMult: 1.0,
      visualPhase: 'combine',
      detail: avgCorrupted
        ? 'CORRECTNESS BUG: AVG is NOT associative — emit (sum, count) tuples instead of raw averages!'
        : combinerOn
          ? `Local pre-aggregation compressed ${rawEmittedPairs} → ${postCombinerPairs} pairs (${shuffleSavedPct}% network saved).`
          : `All ${rawEmittedPairs} raw pairs enter the network shuffle uncompressed (${actualShuffleKb} KB).`,
    },
    {
      index: 2,
      id: 'hash-partition',
      label: `Hash Partition hash(k) % ${numReducers}`,
      codeLine: 3,
      archNodeId: 'partitioner',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.75,
      durationMult: 0.95,
      visualPhase: 'partition',
      detail: `Assigned every key deterministically to 1 of ${numReducers} reducer buckets.`,
    },
    {
      index: 3,
      id: 'network-shuffle',
      label: `Shuffle ${actualShuffleKb} KB Across Cluster`,
      codeLine: 4,
      archNodeId: 'shuffle',
      soundEvent: actualShuffleKb > 150 ? 'spill' : 'join',
      activeChannels: actualShuffleKb > 150 ? [1, 2, 4] : [1, 2, 3],
      intensity: actualShuffleKb > 150 ? 0.88 : 0.76,
      durationMult: 1.1,
      visualPhase: 'shuffle',
      detail: `Transferred ${postCombinerPairs} pairs over bipartite network mesh (${shuffleTimeMs} ms).`,
    },
    {
      index: 4,
      id: 'reduce-emit',
      label: `Reduce Across ${numReducers} Reducers`,
      codeLine: 5,
      archNodeId: 'reducers',
      soundEvent: avgCorrupted ? 'spill' : 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'reduce',
      detail: avgCorrupted
        ? `Result CORRUPTED by non-associative AVG combiner! Total time ${totalTimeMs} ms.`
        : `Exact distributed result computed in ${totalTimeMs} ms (${shuffleSavedPct}% shuffle reduction).`,
    },
  ];

  return {
    numMappers,
    numReducers,
    combinerOn,
    uniqueKeys,
    aggOp,
    aggOpName: AGG_OPS[aggOp],
    rawEmittedPairs,
    postCombinerPairs,
    rawShuffleKb,
    actualShuffleKb,
    shuffleSavedPct,
    avgCorrupted,
    mapTimeMs,
    shuffleTimeMs,
    reduceTimeMs,
    totalTimeMs,
    audioChannels: ['Map Splits', 'Combiner', 'Partitioner', 'Shuffle Web', 'Reducers'],
    metrics: [
      { id: 'shuffle', label: 'Shuffle KB', value: `${actualShuffleKb} KB` },
      { id: 'saved', label: 'Net Saved', value: `${shuffleSavedPct}%` },
      { id: 'pairs', label: 'Pairs Sent', value: String(postCombinerPairs) },
      { id: 'time', label: 'Total ms', value: `${totalTimeMs} ms` },
      { id: 'correct', label: 'Result', value: avgCorrupted ? 'CORRUPT!' : 'EXACT' },
    ],
    steps,
  };
}

export const MAPREDUCE_COMBINER_TOPIC = {
  id: 'mapreduce-combiner-mechanics',
  groupId: 'distributed-compute',
  wave: 1,
  accent: '#06b6d4',
  codeLang: 'python',
  fallbackTitle: 'MapReduce & Combiner Mechanics',
  fallbackSummary:
    'Trace parallel Map splits, local Combiner pre-aggregation funnels, and bipartite network shuffles in 3D—and catch the classic non-associative AVG combiner bug.',
  params: [
    {
      id: 'combinerOn',
      label: 'Local Combiner',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Raw Shuffle)' },
        { value: 1, label: 'Enabled (Map-Side Pre-Agg)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'aggOp',
      label: 'Aggregate Algebra',
      kind: 'enum',
      options: [
        { value: 0, label: 'SUM / COUNT (Safe Monoid)' },
        { value: 1, label: 'Raw AVG (Unsafe Combiner!)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'numMappers',
      label: 'Parallel Mappers',
      kind: 'range',
      min: 2,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 5, advanced: 6 },
    },
    {
      id: 'numReducers',
      label: 'Parallel Reducers',
      kind: 'range',
      min: 2,
      max: 4,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 3, advanced: 4 },
    },
    {
      id: 'uniqueKeys',
      label: 'Distinct Keys',
      kind: 'range',
      min: 4,
      max: 32,
      step: 4,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 8, advanced: 8 },
    },
  ],
  architecture: {
    title: 'MapReduce Parallel Split, Combiner & Shuffle Architecture',
    nodes: [
      { id: 'mappers', label: 'Map Split Workers', role: 'Parallel key-value emission', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'combiner', label: 'Map-Side Combiner', role: 'Associative local pre-aggregation', pos: [-1.3, 0.1, 0.45], accent: '#34d399' },
      { id: 'partitioner', label: 'Hash Partitioner', role: 'Deterministic hash(key) % R routing', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'shuffle', label: 'Bipartite Shuffle Mesh', role: 'Cross-node sort & transfer', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'reducers', label: 'Reducer Workers', role: 'Final merge & distributed output', pos: [2.6, 0.55, 0], accent: '#06b6d4' },
    ],
    edges: [
      ['mappers', 'combiner'],
      ['combiner', 'partitioner'],
      ['partitioner', 'shuffle'],
      ['shuffle', 'reducers'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'MapReduce splits big datasets across parallel Mappers, routes identical keys to the same Reducer via hash(key) % R, and optionally uses a local Combiner to shrink network traffic before shuffling.',
      codeLines: [
        '# Map + Associative Combiner (word/revenue count)',
        'def mapper(split):',
        '    for row in split: yield (row.region, row.amount)',
        'def combiner(key, values):  # runs locally on mapper node',
        '    yield (key, sum(values))',
        'def reducer(key, partial_sums): return (key, sum(partial_sums))',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'When does a Map-side Combiner yield the biggest drop in network shuffle bytes?',
        choices: [
          { id: 'lowcard', label: 'When many records on each mapper share the same low-cardinality keys (e.g., 8 regions across 4,800 rows)' },
          { id: 'unique', label: 'When every single input row has a globally unique UUID key' },
          { id: 'sort', label: 'Only when the number of reducers equals 1' },
        ],
        correctChoiceId: 'lowcard',
        successFeedback: 'Spot on! High key repetition lets each mapper collapse thousands of records into a handful of partial sums before touching the network.',
        hintFeedback: 'Compare Net Saved % at 8 Distinct Keys vs 32 Distinct Keys with Local Combiner enabled.',
      },
    },
    intermediate: {
      summary:
        'Without a Combiner, every emitted pair crosses the cluster network. Enabling map-side pre-aggregation collapses gigabytes of raw events into compact partial aggregates.',
      codeLines: [
        '# PySpark reduceByKey automatically injects a map-side combiner!',
        'rdd = sc.parallelize(events, numSlices=5)',
        '# BAD:  rdd.groupByKey().mapValues(sum)   # shuffles ALL raw rows',
        '# GOOD: rdd.reduceByKey(lambda a, b: a + b) # map-side pre-agg',
        'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
        'print(totals.collect())',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Shuffle Bottleneck: Raw shuffling sends 375 KB across 5 mappers! Achieve >= 95% Net Saved and Total ms < 130 ms with EXACT results.',
        check: (params, sim) =>
          sim.numMappers >= 5 && sim.shuffleSavedPct >= 95 && sim.totalTimeMs < 130 && !sim.avgCorrupted,
        successFeedback: 'Network bottleneck crushed! Map-side Combiner saves 99% of shuffle bytes and drops stage latency cleanly under 130 ms.',
        hintFeedback: 'Enable Local Combiner (Map-Side Pre-Agg) while keeping SUM / COUNT (Safe Monoid) and Mappers >= 5.',
      },
    },
    advanced: {
      summary:
        'A Combiner is ONLY mathematically valid when the operation is commutative AND associative (a commutative monoid). Applying raw AVG() as a combiner corrupts weighted means—always combine (sum, count) tuples instead!',
      codeLines: [
        '# SAFE Distributed AVG: combine (sum, count) monoid tuples!',
        'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
        'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
        'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
        'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
        '# Exact weighted mean with 99% map-side shuffle reduction!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Correctness Fix: Raw AVG combiner is CORRUPTING the output across 6 Mappers and 4 Reducers! Switch to an associative monoid (SUM/COUNT) achieving EXACT result and >= 98% Net Saved.',
        check: (params, sim) =>
          sim.numMappers === 6 &&
          sim.numReducers === 4 &&
          !sim.avgCorrupted &&
          sim.combinerOn === 1 &&
          sim.shuffleSavedPct >= 98,
        successFeedback: 'Exact algebraic correctness! Transforming AVG into an associative (sum, count) monoid delivers both 99% shuffle savings and zero math error.',
        hintFeedback: 'Switch Aggregate Algebra to SUM / COUNT (Safe Monoid) while keeping Local Combiner enabled, 6 Mappers, and 4 Reducers.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `splits = [[('US', 10), ('US', 20), ('EU', 5)], [('US', 30), ('EU', 15), ('EU', 25)]]`,
    runnableCode: `from collections import defaultdict
combined = defaultdict(lambda: [0, 0])
for split in splits:
    local = defaultdict(lambda: [0, 0])
    for k, v in split:
        local[k][0] += v; local[k][1] += 1
    for k, (s, c) in local.items():
        combined[k][0] += s; combined[k][1] += c
print({k: round(s / c, 2) for k, (s, c) in combined.items()})`,
    expectedCheck: 'US',
  },
  simulate: simulateMapReduceCombiner,
};
