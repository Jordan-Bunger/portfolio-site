/**
 * Wave 1 · Group 3 · Topic 5: Broadcast vs. Sort-Merge Joins
 * (`distributed-compute/broadcast-vs-sort-merge`)
 * Pure-JS deterministic simulator comparing Broadcast Hash Join (0 fact shuffle,
 * driver memory threshold/OOM guard) vs distributed Sort-Merge Join.
 */

const JOIN_MODES = ['Broadcast Hash (BHJ)', 'Sort-Merge (SMJ)'];

export function simulateBroadcastVsSmj(rawParams = {}, tier = 'basic') {
  const joinStrategy = Math.max(0, Math.min(1, Math.round(Number(rawParams.joinStrategy ?? 0))));
  const smallTableMb = Math.max(5, Math.min(400, Math.round(Number(rawParams.smallTableMb ?? 25))));
  const largeTableGb = Math.max(20, Math.min(200, Math.round(Number(rawParams.largeTableGb ?? 80))));
  const numExecutors = Math.max(4, Math.min(16, Math.round(Number(rawParams.numExecutors ?? 8))));
  const driverMemMb = Math.max(256, Math.min(1024, Math.round(Number(rawParams.driverMemMb ?? 512))));

  // Hash-map expansion in JVM RAM is roughly 2.5x serialized Parquet size
  const driverRequiredMb = Math.round(smallTableMb * 2.5);
  const driverOomRisk = joinStrategy === 0 && driverRequiredMb > driverMemMb * 0.65;

  // BHJ shuffles 0 GB of the large fact table; SMJ shuffles BOTH sides + sorts!
  const broadcastTransferGb = Number(((smallTableMb * numExecutors) / 1024).toFixed(2));
  const shuffleGb =
    joinStrategy === 0
      ? broadcastTransferGb
      : Number((largeTableGb + smallTableMb / 1024).toFixed(1));

  const runtimeSec =
    joinStrategy === 0
      ? driverOomRisk
        ? Number((99.9 + smallTableMb * 0.1).toFixed(1)) // OOM crash / severe GC thrash
        : Number((largeTableGb * 0.14 + (smallTableMb * 0.04) + 1.8).toFixed(1))
      : Number((largeTableGb * 0.58 + (smallTableMb * 0.02) + 8.5).toFixed(1));

  const recommended = driverRequiredMb <= driverMemMb * 0.65 ? 'BHJ' : 'SMJ';
  const isOptimal = (joinStrategy === 0 && recommended === 'BHJ') || (joinStrategy === 1 && recommended === 'SMJ');

  const steps = [
    {
      index: 0,
      id: 'inspect-sizes',
      label: `Measure Inputs: ${largeTableGb} GB Fact ⋈ ${smallTableMb} MB Dim`,
      codeLine: 1,
      archNodeId: 'planner',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.64,
      durationMult: 0.9,
      visualPhase: 'inspect',
      detail: `Build side expands to ~${driverRequiredMb} MB in JVM hash map (Driver budget ${Math.round(driverMemMb * 0.65)} MB).`,
    },
    {
      index: 1,
      id: 'distribute-plan',
      label:
        joinStrategy === 0
          ? driverOomRisk
            ? `DRIVER OOM RISK! (${driverRequiredMb} MB > Budget)`
            : `Broadcast ${smallTableMb} MB to ${numExecutors} Executors`
          : `Shuffle ${shuffleGb} GB Across ${numExecutors} Executors`,
      codeLine: 2,
      archNodeId: joinStrategy === 0 ? 'driver' : 'shuffle',
      soundEvent: driverOomRisk || joinStrategy === 1 ? 'spill' : 'transform',
      activeChannels: driverOomRisk ? [0, 1, 4] : [0, 1],
      intensity: driverOomRisk ? 0.95 : 0.8,
      durationMult: 1.05,
      visualPhase: joinStrategy === 0 ? 'broadcast' : 'shuffle',
      detail:
        joinStrategy === 0
          ? driverOomRisk
            ? `CRASH WARNING: Collecting ${smallTableMb} MB (${driverRequiredMb} MB RAM) to a ${driverMemMb} MB driver triggers OOM!`
            : `Driver shipped 1 read-only hash table to all ${numExecutors} executors — 0 GB fact shuffle!`
          : `All-to-all hash exchange shuffled the entire ${largeTableGb} GB fact table across the network.`,
    },
    {
      index: 2,
      id: 'sort-or-hash',
      label: joinStrategy === 0 ? 'Local O(1) Hash Probe (No Sort)' : 'External Sort Both Partition Streams',
      codeLine: 3,
      archNodeId: 'executors',
      soundEvent: joinStrategy === 0 ? 'index' : 'join',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'probe',
      detail:
        joinStrategy === 0
          ? 'Executors streamed local fact partitions directly against in-memory broadcast hash map.'
          : 'Each executor sorted both left & right partitions before streaming the merge cursor.',
    },
    {
      index: 3,
      id: 'emit-join',
      label: driverOomRisk ? 'Job Failed / Severe Driver GC!' : `Join Complete in ${runtimeSec}s`,
      codeLine: 4,
      archNodeId: 'output',
      soundEvent: driverOomRisk ? 'spill' : 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Selected ${JOIN_MODES[joinStrategy]} (Recommended: ${recommended}) · Shuffle ${shuffleGb} GB.`,
    },
    {
      index: 4,
      id: 'verify-fit',
      label: isOptimal ? 'Optimal Distributed Join Choice' : `Suboptimal — Switch to ${recommended}`,
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: isOptimal ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.82,
      durationMult: 0.9,
      visualPhase: 'emit',
      detail: isOptimal
        ? `Optimal choice (${recommended}): lowest latency without risking driver OOM.`
        : `Switching to ${recommended} avoids ${driverOomRisk ? 'Driver OOM crash' : `${shuffleGb} GB needless fact shuffle`}.`,
    },
  ];

  return {
    joinStrategy,
    joinName: JOIN_MODES[joinStrategy],
    smallTableMb,
    largeTableGb,
    numExecutors,
    driverMemMb,
    driverRequiredMb,
    driverOomRisk,
    shuffleGb,
    runtimeSec,
    recommended,
    isOptimal,
    audioChannels: ['Size Check', 'Driver/Shuffle', 'Hash/Sort', 'Join Exec', 'Plan Fit'],
    metrics: [
      { id: 'mode', label: 'Strategy', value: joinStrategy === 0 ? 'BHJ' : 'SMJ' },
      { id: 'shuffle', label: 'Net Transfer', value: `${shuffleGb} GB` },
      { id: 'oom', label: 'Driver OOM', value: driverOomRisk ? 'CRASH!' : 'SAFE' },
      { id: 'time', label: 'Runtime', value: driverOomRisk ? 'OOM' : `${runtimeSec}s` },
      { id: 'fit', label: 'Optimal', value: isOptimal ? 'YES' : `USE ${recommended}` },
    ],
    steps,
  };
}

export const BROADCAST_VS_SMJ_TOPIC = {
  id: 'broadcast-vs-sort-merge',
  groupId: 'distributed-compute',
  wave: 1,
  accent: '#06b6d4',
  codeLang: 'python',
  fallbackTitle: 'Broadcast vs. Sort-Merge Joins',
  fallbackSummary:
    'Watch a 3D Driver Beacon fan a read-only hash table directly to executors with zero fact-table shuffle (BHJ), spot driver OOM limits, and compare terabyte-scale Sort-Merge Joins.',
  params: [
    {
      id: 'joinStrategy',
      label: 'Join Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Broadcast Hash (BHJ)' },
        { value: 1, label: 'Sort-Merge Join (SMJ)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 0 },
    },
    {
      id: 'smallTableMb',
      label: 'Small Table (MB)',
      kind: 'range',
      min: 5,
      max: 400,
      step: 5,
      default: 25,
      tierDefaults: { basic: 25, intermediate: 30, advanced: 260 },
    },
    {
      id: 'largeTableGb',
      label: 'Large Fact (GB)',
      kind: 'range',
      min: 20,
      max: 200,
      step: 20,
      default: 80,
      tierDefaults: { basic: 80, intermediate: 120, advanced: 100 },
    },
    {
      id: 'numExecutors',
      label: 'Executors',
      kind: 'range',
      min: 4,
      max: 16,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 8, advanced: 8 },
    },
    {
      id: 'driverMemMb',
      label: 'Driver RAM (MB)',
      kind: 'range',
      min: 256,
      max: 1024,
      step: 128,
      default: 512,
      tierDefaults: { basic: 512, intermediate: 512, advanced: 512 },
    },
  ],
  architecture: {
    title: 'Distributed Broadcast Hash vs. Sort-Merge Join Architecture',
    nodes: [
      { id: 'planner', label: 'Join Planner', role: 'Compare table size vs autoBroadcastThreshold', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'driver', label: 'Driver Broadcast', role: 'Collect & fan-out read-only hash map', pos: [-1.2, 0.7, 0.35], accent: '#fbbf24' },
      { id: 'shuffle', label: 'All-to-All Shuffle', role: 'Hash-partition both tables (SMJ)', pos: [-1.2, -0.55, -0.35], accent: '#a78bfa' },
      { id: 'executors', label: 'Executor Pool', role: 'Local hash probe OR external sort-merge', pos: [0.9, 0.1, 0], accent: '#34d399' },
      { id: 'output', label: 'Joined Stream', role: 'Zero-shuffle BHJ or petabyte SMJ', pos: [2.6, 0.55, 0], accent: '#06b6d4' },
    ],
    edges: [
      ['planner', 'driver'],
      ['planner', 'shuffle'],
      ['driver', 'executors'],
      ['shuffle', 'executors'],
      ['executors', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Broadcast Hash Join sends a small dimension table (< 10–100 MB) to every executor so the huge fact table NEVER shuffles across the network—turning a 60s join into a 12s local scan.',
      codeLines: [
        '# Explicit broadcast hint eliminates shuffling a 120 GB fact table',
        'from pyspark.sql import functions as F',
        'joined = fact_events.join(',
        '    F.broadcast(dim_products),  # 25 MB dim shipped to executors',
        '    on="product_sk", how="inner"',
        ')  # 0 GB fact-table shuffle!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'When joining an 80 GB fact table with a 25 MB dimension table, why is Broadcast Hash Join ~4× faster than Sort-Merge Join?',
        choices: [
          { id: 'noshuffle', label: 'BHJ completely avoids shuffling and sorting the 80 GB fact table over the network; each executor probes a local in-memory copy of the 25 MB table' },
          { id: 'skip', label: 'BHJ skips reading rows from the 80 GB fact table' },
          { id: 'gpu', label: 'BHJ executes exclusively on GPU cores' },
        ],
        correctChoiceId: 'noshuffle',
        successFeedback: 'Exactly! Eliminating an 80 GB network shuffle + sort is the single highest-leverage join optimization in distributed SQL.',
        hintFeedback: 'Compare Net Transfer and Runtime between Broadcast Hash (BHJ) and Sort-Merge Join (SMJ) at 25 MB.',
      },
    },
    intermediate: {
      summary:
        'If table statistics are missing or stale, Spark falls back to Sort-Merge Join even for a 30 MB dimension table—needlessly shuffling 120 GB of facts across the cluster.',
      codeLines: [
        '# Raise autoBroadcastJoinThreshold or supply F.broadcast() hint',
        'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
        'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
        '          .groupBy("region").sum("net_revenue"))',
        '# Net transfer drops from 120 GB -> 0.23 GB!',
        'result.show()',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Needless Shuffle: A 30 MB dimension is triggering a 120 GB Sort-Merge shuffle (~79s)! Switch to the optimal strategy to drop Net Transfer < 1 GB and Runtime < 22s safely.',
        check: (params, sim) =>
          sim.largeTableGb >= 120 &&
          sim.smallTableMb <= 40 &&
          !sim.driverOomRisk &&
          sim.shuffleGb < 1.0 &&
          sim.runtimeSec < 22,
        successFeedback: '120 GB shuffle eliminated! Broadcast Hash Join completes in ~19.8s with just 0.23 GB transferred.',
        hintFeedback: 'Switch Join Strategy to Broadcast Hash (BHJ) while keeping Large Fact >= 120 GB and Small Table = 30 MB.',
      },
    },
    advanced: {
      summary:
        'Blindly forcing F.broadcast() on a 260 MB table (which expands ~2.5× to 650 MB in JVM heap) crashes the Driver with OutOfMemoryError! For large build sides, either switch to Sort-Merge Join or size Driver RAM safely.',
      codeLines: [
        '# Guard against forced-broadcast Driver OOM on large build tables',
        '# 260 MB Parquet * ~2.5x JVM HashMap expansion = ~650 MB driver RAM!',
        '# Option A: Drop forced hint -> scalable Sort-Merge Join (SMJ)',
        'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
        '# Option B: Scale driver memory >= 1024 MB before broadcasting',
        'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Production Incident: Forcing BHJ on a 260 MB table crashed our 512 MB driver (Driver OOM = CRASH!)! Eliminate Driver OOM (SAFE) AND achieve Optimal = YES while keeping Small Table >= 260 MB and Large Fact >= 100 GB.',
        check: (params, sim) =>
          sim.smallTableMb >= 260 &&
          sim.largeTableGb >= 100 &&
          !sim.driverOomRisk &&
          sim.isOptimal,
        successFeedback: 'Incident resolved! Either switching to scalable SMJ (on 512 MB driver) or provisioning a 1024 MB driver restores SAFE, optimal execution.',
        hintFeedback: 'Either switch Join Strategy to Sort-Merge Join (SMJ) OR raise Driver RAM to 1024 MB so the 650 MB hash map fits safely.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `small_mb = 260; driver_mb = 512`,
    runnableCode: `jvm_hash_mb = round(small_mb * 2.5)
safe_budget = round(driver_mb * 0.65)
print({'jvm_hash_mb': jvm_hash_mb, 'safe_budget_mb': safe_budget, 'recommended': 'BHJ' if jvm_hash_mb <= safe_budget else 'SMJ'})`,
    expectedCheck: 'recommended',
  },
  simulate: simulateBroadcastVsSmj,
};
