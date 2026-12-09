/**
 * Wave 1 · Group 3 · Topic 3: Narrow vs. Wide Shuffle Stages
 * (`distributed-compute/narrow-vs-wide-shuffles`)
 * Pure-JS deterministic simulator comparing 1:1 pipelined narrow transformations
 * against all-to-all wide shuffles and shuffle partition sizing (128 MB rule).
 */

const OP_MODES = ['Narrow (map/filter/coalesce)', 'Wide (groupBy/join)', 'Wide repartition()'];

export function simulateNarrowVsWide(rawParams = {}, tier = 'basic') {
  const opMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.opMode ?? 1))));
  const inputPartitions = Math.max(4, Math.min(16, Math.round(Number(rawParams.inputPartitions ?? 8))));
  const shufflePartitions = Math.max(4, Math.min(64, Math.round(Number(rawParams.shufflePartitions ?? 8))));
  const dataGb = Math.max(1, Math.min(32, Math.round(Number(rawParams.dataGb ?? 4))));

  const isWide = opMode !== 0;
  const outPartitions = isWide ? shufflePartitions : Math.min(inputPartitions, shufflePartitions);
  const stageCount = isWide ? 2 : 1;
  const networkShuffleGb = isWide ? Number((dataGb * (opMode === 2 ? 1.0 : 0.72)).toFixed(2)) : 0;
  const shuffleEdges = isWide ? inputPartitions * outPartitions : inputPartitions;

  // Target partition size rule of thumb: ~128 MB – 256 MB per partition
  const avgPartitionMb = Math.round((dataGb * 1024) / Math.max(1, outPartitions));
  const tinyPartitionPenalty = avgPartitionMb < 64 ? (64 - avgPartitionMb) * 0.22 : 0;
  const hugePartitionPenalty = avgPartitionMb > 512 ? (avgPartitionMb - 512) * 0.04 : 0;
  const taskOverheadMs = outPartitions * 18;

  const runtimeSec = Number(
    (
      dataGb * 0.42 +
      networkShuffleGb * 1.15 +
      tinyPartitionPenalty +
      hugePartitionPenalty +
      taskOverheadMs / 1000
    ).toFixed(1)
  );

  const partitionHealth =
    avgPartitionMb < 64 ? 'TOO TINY' : avgPartitionMb > 512 ? 'TOO LARGE' : 'OPTIMAL';

  const steps = [
    {
      index: 0,
      id: 'read-input',
      label: `Read ${dataGb} GB Across ${inputPartitions} Partitions`,
      codeLine: 1,
      archNodeId: 'input-parts',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.64,
      durationMult: 0.9,
      visualPhase: 'read',
      detail: `Loaded ${inputPartitions} parallel input splits (${Math.round((dataGb * 1024) / inputPartitions)} MB/split).`,
    },
    {
      index: 1,
      id: 'check-dependency',
      label: isWide ? 'Wide Dependency: Trigger Shuffle Barrier!' : 'Narrow Dependency: 1:1 In-Memory Pipeline',
      codeLine: 2,
      archNodeId: 'dep-graph',
      soundEvent: isWide ? 'spill' : 'transform',
      activeChannels: isWide ? [0, 1, 4] : [0, 1],
      intensity: isWide ? 0.88 : 0.72,
      durationMult: 1.0,
      visualPhase: isWide ? 'wide' : 'narrow',
      detail: isWide
        ? `Each output partition depends on ALL ${inputPartitions} parent partitions (${shuffleEdges} shuffle edges).`
        : `Zero network shuffle! Operators stream 1:1 inside a single stage (${stageCount} stage).`,
    },
    {
      index: 2,
      id: 'shuffle-write',
      label: isWide ? `Shuffle Write & Network Fetch (${networkShuffleGb} GB)` : 'Skip Shuffle Write (0 GB Network)',
      codeLine: 3,
      archNodeId: 'shuffle-mesh',
      soundEvent: networkShuffleGb > 4 ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: isWide ? 0.85 : 0.68,
      durationMult: 1.05,
      visualPhase: isWide ? 'shuffle' : 'narrow',
      detail: isWide
        ? `Serialized & fetched ${networkShuffleGb} GB across executors to form ${outPartitions} output partitions.`
        : 'In-memory pipelining avoided disk serialization and cross-rack TCP transfers completely.',
    },
    {
      index: 3,
      id: 'size-partitions',
      label: `Output Partition Sizing: ${avgPartitionMb} MB (${partitionHealth})`,
      codeLine: 4,
      archNodeId: 'output-parts',
      soundEvent: partitionHealth === 'OPTIMAL' ? 'join' : 'spill',
      activeChannels: partitionHealth === 'OPTIMAL' ? [2, 3] : [2, 4],
      intensity: partitionHealth === 'OPTIMAL' ? 0.8 : 0.9,
      durationMult: 1.0,
      visualPhase: 'output',
      detail:
        partitionHealth === 'TOO TINY'
          ? `Over-partitioned (${outPartitions} tiny ${avgPartitionMb} MB tasks) — scheduler & small-file overhead!`
          : partitionHealth === 'TOO LARGE'
            ? `Under-partitioned (${avgPartitionMb} MB/task) — high memory pressure & low parallelism!`
            : `Balanced ${avgPartitionMb} MB/partition hits the 64–512 MB sweet spot.`,
    },
    {
      index: 4,
      id: 'emit-stage',
      label: `Stage Complete (${runtimeSec}s · ${stageCount} Stage${stageCount > 1 ? 's' : ''})`,
      codeLine: 5,
      archNodeId: 'sink',
      soundEvent: 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Completed in ${runtimeSec}s · Network ${networkShuffleGb} GB · Sizing ${partitionHealth}.`,
    },
  ];

  return {
    opMode,
    opModeName: OP_MODES[opMode],
    isWide,
    inputPartitions,
    shufflePartitions,
    outPartitions,
    dataGb,
    stageCount,
    networkShuffleGb,
    shuffleEdges,
    avgPartitionMb,
    partitionHealth,
    runtimeSec,
    audioChannels: ['Input Splits', 'Dep Check', 'Shuffle Mesh', 'Part Sizing', 'Stage Emit'],
    metrics: [
      { id: 'stages', label: 'Stages', value: String(stageCount) },
      { id: 'net', label: 'Shuffle GB', value: `${networkShuffleGb} GB` },
      { id: 'edges', label: 'Flow Edges', value: String(shuffleEdges) },
      { id: 'mb', label: 'Part Size', value: `${avgPartitionMb} MB` },
      { id: 'health', label: 'Sizing', value: partitionHealth },
    ],
    steps,
  };
}

export const NARROW_WIDE_SHUFFLES_TOPIC = {
  id: 'narrow-vs-wide-shuffles',
  groupId: 'distributed-compute',
  wave: 1,
  accent: '#06b6d4',
  codeLang: 'python',
  fallbackTitle: 'Narrow vs. Wide Shuffle Stages',
  fallbackSummary:
    'See 1:1 pipelined Narrow stages contrast with all-to-all Wide shuffle lattices in 3D, compare coalesce() vs repartition(), and tune shuffle partition counts to the 128 MB sweet spot.',
  params: [
    {
      id: 'opMode',
      label: 'Transformation',
      kind: 'enum',
      options: [
        { value: 0, label: 'Narrow (filter / coalesce)' },
        { value: 1, label: 'Wide (groupBy / join)' },
        { value: 2, label: 'Wide (repartition full)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 2, advanced: 1 },
    },
    {
      id: 'inputPartitions',
      label: 'Input Partitions',
      kind: 'range',
      min: 4,
      max: 16,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 16, advanced: 12 },
    },
    {
      id: 'shufflePartitions',
      label: 'Target Partitions',
      kind: 'range',
      min: 4,
      max: 64,
      step: 4,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 8, advanced: 64 },
    },
    {
      id: 'dataGb',
      label: 'Data Volume (GB)',
      kind: 'range',
      min: 1,
      max: 32,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 8, advanced: 4 },
    },
  ],
  architecture: {
    title: 'Narrow Pipeline vs. Wide All-to-All Shuffle Topology',
    nodes: [
      { id: 'input-parts', label: 'Input Partitions', role: 'Parallel upstream data splits', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'dep-graph', label: 'Dependency Classifier', role: '1:1 Narrow vs M:N Wide boundary', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'shuffle-mesh', label: 'Shuffle Exchange', role: 'Disk spill + cross-rack TCP fetch', pos: [0, -0.2, 0], accent: '#fb7185' },
      { id: 'output-parts', label: 'Target Partitions', role: '128–256 MB balanced task buckets', pos: [1.35, 0.15, -0.4], accent: '#34d399' },
      { id: 'sink', label: 'Stage Output Sink', role: 'Downstream stage or Parquet write', pos: [2.6, 0.55, 0], accent: '#06b6d4' },
    ],
    edges: [
      ['input-parts', 'dep-graph'],
      ['dep-graph', 'shuffle-mesh'],
      ['shuffle-mesh', 'output-parts'],
      ['output-parts', 'sink'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Narrow transformations (map, filter, coalesce) stay within a single executor partition with zero network transfer. Wide transformations (groupBy, join, repartition) require an all-to-all shuffle across the cluster.',
      codeLines: [
        '# Narrow ops stay in Stage 1; groupBy triggers a Wide Shuffle!',
        'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
        '# Downsizing 16 -> 8 partitions WITHOUT shuffle: use coalesce(8)!',
        'shrunk = narrow.coalesce(8)            # Narrow (0 GB shuffle)',
        'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
        'wide.write.parquet("s3://lake/out")',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'You want to reduce a DataFrame from 16 partitions down to 8 partitions before writing Parquet. Why is coalesce(8) dramatically faster than repartition(8)?',
        choices: [
          { id: 'noshuffle', label: 'coalesce() merges adjacent local partitions via a Narrow dependency (0 GB network shuffle), whereas repartition() triggers a full all-to-all Wide shuffle' },
          { id: 'compress', label: 'coalesce() turns off Parquet compression during write' },
          { id: 'driver', label: 'repartition() copies the entire dataset through the driver JVM' },
        ],
        correctChoiceId: 'noshuffle',
        successFeedback: 'Spot on! Always use coalesce() when reducing partition counts, and reserve repartition() for increasing partitions or re-balancing heavy skew.',
        hintFeedback: 'Switch Transformation between Narrow (filter / coalesce) and Wide (repartition full) and watch Shuffle GB!',
      },
    },
    intermediate: {
      summary:
        'Unnecessary repartition() calls are one of the top cloud-bill culprits in Spark jobs, shuffling entire terabytes across availability zones when a narrow coalesce() would suffice.',
      codeLines: [
        '# Replace expensive full repartition() when shrinking partitions',
        '# BEFORE: df.repartition(8).write.parquet(path)  # 8 GB shuffled!',
        '# AFTER:  df.coalesce(8).write.parquet(path)     # 0 GB shuffled!',
        'spark.conf.set("spark.sql.shuffle.partitions", "32")',
        'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
        '# Cuts stage count from 2 -> 1 and eliminates 100% of network I/O',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Cloud Bill Leak: Calling repartition(8) on 8 GB shuffles 8 GB across 128 network edges! Drop Shuffle GB to 0 GB and Stages to 1 while keeping Data Volume >= 8 GB.',
        check: (params, sim) =>
          sim.dataGb >= 8 && sim.networkShuffleGb === 0 && sim.stageCount === 1,
        successFeedback: 'Zero shuffle achieved! Switching to Narrow coalesce() eliminates 8 GB of network I/O and runs in a single stage.',
        hintFeedback: 'Switch Transformation to Narrow (filter / coalesce) while keeping Data Volume >= 8 GB.',
      },
    },
    advanced: {
      summary:
        'Spark defaults spark.sql.shuffle.partitions to 200—way too many tiny tasks for a 4 GB shuffle, and way too few for a 1 TB shuffle. Target 128–256 MB per shuffle partition.',
      codeLines: [
        '# Tune shuffle partitions to hit the 128–256 MB sweet spot',
        'shuffle_gb = 4',
        'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
        'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
        'agg = df.groupBy("customer_id").sum("amount")',
        '# Prevents 64+ tiny tasks or 1 GB+ OOM spill partitions',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Shuffle Tuning: On a 4 GB Wide groupBy/join, 64 Target Partitions creates TOO TINY 64 MB shards with high scheduler overhead! Tune Target Partitions so Sizing = OPTIMAL (128–256 MB/part) and Runtime < 6.0s.',
        check: (params, sim) =>
          sim.opMode === 1 &&
          sim.dataGb === 4 &&
          sim.partitionHealth === 'OPTIMAL' &&
          sim.avgPartitionMb >= 128 &&
          sim.avgPartitionMb <= 256 &&
          sim.runtimeSec < 6.0,
        successFeedback: 'Sweet spot nailed! Tuning to 16–32 shuffle partitions yields 128–256 MB tasks with low overhead and fast completion.',
        hintFeedback: 'Keep Wide (groupBy / join) and Data Volume = 4 GB, then lower Target Partitions to 16 or 24 or 32.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `data_gb = 4; target_mb = 160`,
    runnableCode: `recommended = max(4, round((data_gb * 1024) / target_mb))
print({'data_gb': data_gb, 'recommended_shuffle_partitions': recommended, 'mb_per_part': round((data_gb * 1024) / recommended)})`,
    expectedCheck: 'recommended_shuffle_partitions',
  },
  simulate: simulateNarrowVsWide,
};
