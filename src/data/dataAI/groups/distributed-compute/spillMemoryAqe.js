/**
 * Wave 1 · Group 3 · Topic 6: Spill-to-Disk, Memory & AQE
 * (`distributed-compute/spill-memory-aqe`)
 * Pure-JS deterministic simulator for Spark Unified Memory (Execution vs Storage),
 * external sort disk spill, and Adaptive Query Execution (coalesce + dynamic BHJ).
 */

export function simulateSpillMemoryAqe(rawParams = {}, tier = 'basic') {
  const executorHeapGb = Math.max(4, Math.min(32, Math.round(Number(rawParams.executorHeapGb ?? 12))));
  const storageCachePct = Math.max(10, Math.min(70, Math.round(Number(rawParams.storageCachePct ?? 35))));
  const shuffleDataGb = Math.max(4, Math.min(40, Math.round(Number(rawParams.shuffleDataGb ?? 16))));
  const aqeCoalesce = Math.max(0, Math.min(1, Math.round(Number(rawParams.aqeCoalesce ?? 1))));
  const aqeDynamicBroadcast = Math.max(0, Math.min(1, Math.round(Number(rawParams.aqeDynamicBroadcast ?? 0))));

  // Spark unified memory = 60% of (heap - 1 GB reserved)
  const unifiedPoolGb = Number((Math.max(2, executorHeapGb - 1) * 0.6).toFixed(1));
  const pinnedStorageGb = Number(((unifiedPoolGb * storageCachePct) / 100).toFixed(1));
  const availableExecGb = Number(Math.max(1.0, unifiedPoolGb - pinnedStorageGb).toFixed(1));

  // Effective per-executor execution demand (AQE dynamic broadcast reduces join shuffle demand dramatically!)
  const rawDemandGb = Number((shuffleDataGb * (aqeDynamicBroadcast ? 0.38 : 0.72)).toFixed(1));
  const diskSpillGb = Number(Math.max(0, rawDemandGb - availableExecGb).toFixed(1));
  const hasSpill = diskSpillGb > 0;

  // Post-shuffle partition coalescing
  const initialPartitions = 200;
  const finalPartitions = aqeCoalesce ? Math.max(8, Math.round((shuffleDataGb * 1024) / 160)) : initialPartitions;

  const spillPenaltySec = diskSpillGb * 3.2; // serialization + NVMe write + external merge-read
  const tinyTaskSec = aqeCoalesce ? 0.8 : 9.6;
  const computeSec = rawDemandGb * 0.65;
  const runtimeSec = Number((computeSec + spillPenaltySec + tinyTaskSec).toFixed(1));
  const gcOverheadPct = Math.min(48, Math.round(4 + (hasSpill ? diskSpillGb * 1.6 : 0) + (storageCachePct > 50 ? 9 : 0)));

  const healthStatus = hasSpill ? 'SPILLING' : aqeCoalesce ? 'OPTIMAL' : 'FRAGMENTED';

  const steps = [
    {
      index: 0,
      id: 'allocate-unified',
      label: `Unified Pool: ${unifiedPoolGb} GB (${availableExecGb} GB Exec)`,
      codeLine: 1,
      archNodeId: 'unified-mem',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'memory',
      detail: `Executor ${executorHeapGb} GB heap → ${unifiedPoolGb} GB unified pool (${pinnedStorageGb} GB cached RDDs, ${availableExecGb} GB execution).`,
    },
    {
      index: 1,
      id: 'exec-demand',
      label: `Shuffle/Sort Demand: ${rawDemandGb} GB`,
      codeLine: 2,
      archNodeId: 'exec-engine',
      soundEvent: hasSpill ? 'spill' : 'transform',
      activeChannels: hasSpill ? [0, 1, 4] : [0, 1],
      intensity: hasSpill ? 0.92 : 0.76,
      durationMult: 1.0,
      visualPhase: hasSpill ? 'spill' : 'memory',
      detail: hasSpill
        ? `OVERFLOW: ${rawDemandGb} GB execution demand exceeded ${availableExecGb} GB execution pool!`
        : `All ${rawDemandGb} GB shuffle buffers fit cleanly inside execution RAM (0 GB spill).`,
    },
    {
      index: 2,
      id: 'disk-spill',
      label: hasSpill ? `External Spill to NVMe: ${diskSpillGb} GB` : 'Zero Disk Spill (Pure RAM)',
      codeLine: 3,
      archNodeId: 'spill-disk',
      soundEvent: hasSpill ? 'spill' : 'index',
      activeChannels: hasSpill ? [1, 2, 4] : [1, 2],
      intensity: hasSpill ? 0.94 : 0.72,
      durationMult: 1.1,
      visualPhase: hasSpill ? 'spill' : 'aqe',
      detail: hasSpill
        ? `Serialized & spilled ${diskSpillGb} GB to local NVMe (+${spillPenaltySec.toFixed(1)}s I/O, GC ${gcOverheadPct}%).`
        : `Zero external disk writes — low ${gcOverheadPct}% GC pause overhead.`,
    },
    {
      index: 3,
      id: 'aqe-replan',
      label: aqeCoalesce
        ? `AQE: Coalesce ${initialPartitions} → ${finalPartitions} Partitions`
        : `Static Plan: ${initialPartitions} Fragmented Partitions`,
      codeLine: 4,
      archNodeId: 'aqe-ctrl',
      soundEvent: aqeCoalesce || aqeDynamicBroadcast ? 'join' : 'spill',
      activeChannels: [1, 2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'aqe',
      detail: aqeCoalesce
        ? `Runtime shuffle metrics coalesced ${initialPartitions} → ${finalPartitions} balanced tasks${aqeDynamicBroadcast ? ' + downgraded SMJ → BHJ!' : '.'}`
        : `Kept static ${initialPartitions} shuffle partitions (+${tinyTaskSec}s scheduler & small-file drag).`,
    },
    {
      index: 4,
      id: 'emit-aqe',
      label: `Stage Complete: ${runtimeSec}s (${healthStatus})`,
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: healthStatus === 'OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Spill ${diskSpillGb} GB · Final Partitions ${finalPartitions} · Runtime ${runtimeSec}s.`,
    },
  ];

  return {
    executorHeapGb,
    storageCachePct,
    shuffleDataGb,
    aqeCoalesce,
    aqeDynamicBroadcast,
    unifiedPoolGb,
    pinnedStorageGb,
    availableExecGb,
    rawDemandGb,
    diskSpillGb,
    hasSpill,
    initialPartitions,
    finalPartitions,
    gcOverheadPct,
    runtimeSec,
    healthStatus,
    audioChannels: ['Unified Heap', 'Exec Buffer', 'NVMe Spill', 'AQE Replan', 'Stage Emit'],
    metrics: [
      { id: 'exec', label: 'Exec RAM', value: `${availableExecGb} GB` },
      { id: 'spill', label: 'Disk Spill', value: `${diskSpillGb} GB` },
      { id: 'parts', label: 'Out Parts', value: String(finalPartitions) },
      { id: 'time', label: 'Runtime', value: `${runtimeSec}s` },
      { id: 'health', label: 'Status', value: healthStatus },
    ],
    steps,
  };
}

export const SPILL_MEMORY_AQE_TOPIC = {
  id: 'spill-memory-aqe',
  groupId: 'distributed-compute',
  wave: 1,
  accent: '#06b6d4',
  codeLang: 'python',
  fallbackTitle: 'Spill-to-Disk, Memory & AQE',
  fallbackSummary:
    'Inspect Spark’s Unified Execution/Storage Memory Tank in 3D, watch overflow cascade onto an NVMe Spill Platter, and engage Adaptive Query Execution to coalesce partitions & downgrade joins at runtime.',
  params: [
    {
      id: 'executorHeapGb',
      label: 'Executor Heap (GB)',
      kind: 'range',
      min: 4,
      max: 32,
      step: 4,
      default: 12,
      tierDefaults: { basic: 12, intermediate: 12, advanced: 16 },
    },
    {
      id: 'storageCachePct',
      label: 'Pinned Cache %',
      kind: 'range',
      min: 10,
      max: 70,
      step: 10,
      default: 30,
      tierDefaults: { basic: 30, intermediate: 60, advanced: 50 },
    },
    {
      id: 'shuffleDataGb',
      label: 'Shuffle Volume (GB)',
      kind: 'range',
      min: 4,
      max: 40,
      step: 4,
      default: 16,
      tierDefaults: { basic: 16, intermediate: 16, advanced: 24 },
    },
    {
      id: 'aqeCoalesce',
      label: 'AQE Coalesce',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (200 Static)' },
        { value: 1, label: 'Enabled (Runtime Sizing)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'aqeDynamicBroadcast',
      label: 'AQE Dynamic BHJ',
      kind: 'enum',
      options: [
        { value: 0, label: 'Static SMJ Plan' },
        { value: 1, label: 'Runtime SMJ → BHJ' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Unified Memory Manager, External Disk Spill & AQE Runtime Loop',
    nodes: [
      { id: 'unified-mem', label: 'Unified Memory Pool', role: 'Dynamic Execution ↔ Storage boundary', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'exec-engine', label: 'UnsafeExternalSorter', role: 'Sort/Agg buffers inside execution RAM', pos: [-1.2, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'spill-disk', label: 'NVMe Spill Platter', role: 'Fallback external sort merge on overflow', pos: [0, -0.85, 0], accent: '#fb7185' },
      { id: 'aqe-ctrl', label: 'AQE Runtime Planner', role: 'Coalesce partitions & switch SMJ → BHJ', pos: [1.3, 0.35, -0.35], accent: '#34d399' },
      { id: 'output', label: 'Balanced Stage Sink', role: 'Zero-spill, low-GC stage completion', pos: [2.6, 0.55, 0], accent: '#06b6d4' },
    ],
    edges: [
      ['unified-mem', 'exec-engine'],
      ['exec-engine', 'spill-disk'],
      ['exec-engine', 'aqe-ctrl'],
      ['spill-disk', 'aqe-ctrl'],
      ['aqe-ctrl', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Spark shares one Unified Memory Pool between Execution (shuffles, joins, sorts) and Storage (.cache()/.persist()). When Execution overflows, Spark spills sorted runs to local disk instead of crashing.',
      codeLines: [
        '# Unpersist unneeded caches so Execution gets full Unified Memory!',
        'spark.conf.set("spark.memory.fraction", "0.6")',
        'df_cached.cache()                 # consumes Storage memory',
        'result = df_cached.groupBy("k").sum("v")',
        'df_cached.unpersist()             # release Storage RAM back to Exec',
        '# Prevents avoidable UnsafeExternalSorter disk spills',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why can over-using .cache() on intermediate DataFrames actually make a Spark join SLOWER?',
        choices: [
          { id: 'starve', label: 'Pinned Storage cache shrinks available Execution memory in the Unified Pool, forcing shuffles and sorts to spill to disk and inflating GC pauses' },
          { id: 'disk', label: '.cache() disables Parquet columnar reading' },
          { id: 'single', label: '.cache() forces all subsequent stages to run on 1 thread' },
        ],
        correctChoiceId: 'starve',
        successFeedback: 'Spot on! Only cache DataFrames reused multiple times, and call .unpersist() promptly so Execution has breathing room.',
        hintFeedback: 'Raise Pinned Cache % from 10% to 70% and watch Exec RAM shrink while Disk Spill spikes!',
      },
    },
    intermediate: {
      summary:
        'Adaptive Query Execution (AQE) re-optimizes physical plans between shuffle stages using real runtime byte counts—coalescing 200 tiny partitions and converting overestimated Sort-Merge Joins into Broadcast Joins.',
      codeLines: [
        '# Enable full Spark 3+ Adaptive Query Execution (AQE)',
        'spark.conf.set("spark.sql.adaptive.enabled", "true")',
        'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
        'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
        'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
        '# Eliminates manual partition guessing and runtime spills',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Spilling Executor: 60% pinned cache + static SMJ on a 12 GB heap spilled 8.9 GB to disk! Free cache and enable AQE to achieve Disk Spill = 0 GB and Status = OPTIMAL (keep Shuffle >= 16 GB, Heap <= 16 GB).',
        check: (params, sim) =>
          sim.shuffleDataGb >= 16 &&
          sim.executorHeapGb <= 16 &&
          sim.diskSpillGb === 0 &&
          sim.healthStatus === 'OPTIMAL',
        successFeedback: 'Zero-spill OPTIMAL stage! Lowering pinned cache + enabling AQE Coalesce & Dynamic BHJ eliminated 8.9 GB of NVMe spill completely.',
        hintFeedback: 'Lower Pinned Cache % to 10–20%, enable AQE Coalesce, and enable AQE Dynamic BHJ (Runtime SMJ → BHJ).',
      },
    },
    advanced: {
      summary:
        'At 24+ GB shuffle scale, tuning the joint triangle of Executor Heap, Storage eviction (unpersist), and AQE Dynamic Broadcast prevents multi-minute external sort spills while keeping memory cost lean.',
      codeLines: [
        '# Production memory + AQE tuning for heavy 24 GB+ shuffle stages',
        'spark.conf.set("spark.executor.memory", "20g")',
        'spark.conf.set("spark.sql.adaptive.enabled", "true")',
        'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
        'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
        '# Zero disk spill + coalesced output partitions + sub-10s runtime',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Performance Tuning: With Shuffle Volume >= 24 GB and Executor Heap <= 20 GB, eliminate ALL Disk Spill (0 GB), hit Status = OPTIMAL, and finish in Runtime <= 8.0s!',
        check: (params, sim) =>
          sim.shuffleDataGb >= 24 &&
          sim.executorHeapGb <= 20 &&
          sim.diskSpillGb === 0 &&
          sim.healthStatus === 'OPTIMAL' &&
          sim.runtimeSec <= 8.0,
        successFeedback: 'Staff-level Spark tuning! Unpersisting cache (<= 10%) + AQE Coalesce + AQE Dynamic BHJ delivers 0 GB spill and ~6.7s runtime on a lean 20 GB heap.',
        hintFeedback: 'Set Executor Heap = 20 GB, Pinned Cache = 10%, enable AQE Coalesce, and enable AQE Dynamic BHJ while keeping Shuffle >= 24 GB.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `heap_gb = 20; cache_pct = 10; shuffle_gb = 24`,
    runnableCode: `unified = (heap_gb - 1) * 0.6
exec_ram = unified * (1 - cache_pct / 100)
demand = shuffle_gb * 0.38  # with AQE Dynamic BHJ
spill = max(0.0, round(demand - exec_ram, 2))
print({'exec_ram_gb': round(exec_ram, 2), 'demand_gb': round(demand, 2), 'spill_gb': spill})`,
    expectedCheck: 'spill_gb',
  },
  simulate: simulateSpillMemoryAqe,
};
