/**
 * Wave 1 · Group 3 · Topic 2: Spark Logical → Physical DAGs
 * (`distributed-compute/spark-logical-physical-dags`)
 * Pure-JS deterministic simulator for Catalyst optimization, predicate pushdown,
 * Whole-Stage CodeGen fusion, stage boundaries, and lazy lineage recovery.
 */

export function simulateSparkDags(rawParams = {}, tier = 'basic') {
  const predicatePushdown = Math.max(0, Math.min(1, Math.round(Number(rawParams.predicatePushdown ?? 1))));
  const wholeStageCodegen = Math.max(0, Math.min(1, Math.round(Number(rawParams.wholeStageCodegen ?? 1))));
  const wideOps = Math.max(1, Math.min(3, Math.round(Number(rawParams.wideOps ?? 1))));
  const executorLoss = Math.max(0, Math.min(1, Math.round(Number(rawParams.executorLoss ?? 0))));
  const inputGb = Math.max(10, Math.min(200, Math.round(Number(rawParams.inputGb ?? 80))));

  const stages = wideOps + 1; // Each wide Exchange cuts a new ShuffleStage
  const bytesReadGb = Number((predicatePushdown ? inputGb * 0.22 : inputGb).toFixed(1));
  const virtualCallsMillion = wholeStageCodegen ? 1.2 : Number((bytesReadGb * 1.4).toFixed(1));

  // Runtime: Scan + CPU iterator overhead + Wide stage barriers + optional lineage recompute
  const scanSec = bytesReadGb * 0.18;
  const cpuSec = wholeStageCodegen ? bytesReadGb * 0.09 : bytesReadGb * 0.34;
  const shuffleSec = wideOps * (bytesReadGb * 0.14 + 3.5);
  const recoverySec = executorLoss ? Number((scanSec * 0.35 + 2.2).toFixed(1)) : 0;
  const runtimeSec = Number((scanSec + cpuSec + shuffleSec + recoverySec).toFixed(1));

  const codegenFusedOps = wholeStageCodegen ? 4 : 0;

  const steps = [
    {
      index: 0,
      id: 'unresolved-plan',
      label: 'Parse Unresolved → Analyzed Logical Plan',
      codeLine: 1,
      archNodeId: 'catalyst-parse',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.62,
      durationMult: 0.9,
      visualPhase: 'logical',
      detail: `Catalyst resolved schema columns & types from Catalog (lazy — 0 bytes read yet).`,
    },
    {
      index: 1,
      id: 'catalyst-opt',
      label: predicatePushdown ? 'Catalyst: Push Filters & Prune Columns' : 'No Pushdown (Full Raw Scan!)',
      codeLine: 2,
      archNodeId: 'catalyst-opt',
      soundEvent: predicatePushdown ? 'transform' : 'spill',
      activeChannels: predicatePushdown ? [0, 1] : [0, 1, 4],
      intensity: predicatePushdown ? 0.78 : 0.9,
      durationMult: 1.0,
      visualPhase: 'optimize',
      detail: predicatePushdown
        ? `Pushed WHERE predicate & column pruning down to Parquet scan (${inputGb} GB → ${bytesReadGb} GB read).`
        : `Read full ${bytesReadGb} GB before filtering in memory.`,
    },
    {
      index: 2,
      id: 'dag-stages',
      label: `Split DAG Into ${stages} Physical Stage(s)`,
      codeLine: 3,
      archNodeId: 'dag-sched',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.76,
      durationMult: 0.95,
      visualPhase: 'stages',
      detail: `${wideOps} Shuffle Exchange boundary(s) partitioned the DAG into ${stages} execution stages.`,
    },
    {
      index: 3,
      id: 'tungsten-codegen',
      label: wholeStageCodegen ? `Whole-Stage CodeGen (${codegenFusedOps} Ops Fused)` : 'Volcano Row-by-Row Iterator (Slow)',
      codeLine: 4,
      archNodeId: 'codegen',
      soundEvent: wholeStageCodegen ? 'join' : 'spill',
      activeChannels: wholeStageCodegen ? [1, 2, 3] : [1, 2, 4],
      intensity: wholeStageCodegen ? 0.84 : 0.88,
      durationMult: 1.1,
      visualPhase: 'codegen',
      detail: wholeStageCodegen
        ? `Compiled Scan+Filter+Project+Agg into a single tight JVM bytecode loop (${virtualCallsMillion}M calls).`
        : `Volcano virtual next() calls per row inflated CPU overhead (${virtualCallsMillion}M virtual calls).`,
    },
    {
      index: 4,
      id: 'lineage-emit',
      label: executorLoss ? `Lineage Replay (+${recoverySec}s) & Action Emit` : `Execute Action (${runtimeSec}s)`,
      codeLine: 5,
      archNodeId: 'executors',
      soundEvent: executorLoss ? 'spill' : 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: executorLoss ? 'recover' : 'emit',
      detail: executorLoss
        ? `Executor lost mid-stage! Spark replayed ONLY the missing partition via immutable lineage (+${recoverySec}s).`
        : `Action completed cleanly in ${runtimeSec}s across ${stages} stage(s).`,
    },
  ];

  return {
    predicatePushdown,
    wholeStageCodegen,
    wideOps,
    executorLoss,
    inputGb,
    stages,
    bytesReadGb,
    virtualCallsMillion,
    codegenFusedOps,
    recoverySec,
    runtimeSec,
    audioChannels: ['Catalyst Parse', 'Pushdown Opt', 'DAG Stages', 'CodeGen Loop', 'Lineage/Emit'],
    metrics: [
      { id: 'stages', label: 'DAG Stages', value: String(stages) },
      { id: 'read', label: 'Scan GB', value: `${bytesReadGb} GB` },
      { id: 'codegen', label: 'Fused Ops', value: wholeStageCodegen ? `${codegenFusedOps} (JIT)` : '0 (Volcano)' },
      { id: 'recover', label: 'Replay', value: executorLoss ? `+${recoverySec}s` : '0s' },
      { id: 'runtime', label: 'Runtime', value: `${runtimeSec}s` },
    ],
    steps,
  };
}

export const SPARK_DAGS_TOPIC = {
  id: 'spark-logical-physical-dags',
  groupId: 'distributed-compute',
  wave: 1,
  accent: '#06b6d4',
  codeLang: 'python',
  fallbackTitle: 'Spark Logical → Physical DAGs',
  fallbackSummary:
    'Watch Catalyst optimize logical trees via predicate pushdown, fuse operators inside a 3D Whole-Stage CodeGen capsule, split shuffle stages, and recover lost partitions via lineage.',
  params: [
    {
      id: 'predicatePushdown',
      label: 'Catalyst Pushdown',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Late Filter)' },
        { value: 1, label: 'Enabled (Pushdown + Prune)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'wholeStageCodegen',
      label: 'Execution Engine',
      kind: 'enum',
      options: [
        { value: 0, label: 'Volcano Iterator (Unfused)' },
        { value: 1, label: 'Whole-Stage CodeGen (JIT)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'wideOps',
      label: 'Wide Exchanges',
      kind: 'range',
      min: 1,
      max: 3,
      step: 1,
      default: 1,
      tierDefaults: { basic: 1, intermediate: 2, advanced: 2 },
    },
    {
      id: 'executorLoss',
      label: 'Node Fault Test',
      kind: 'enum',
      options: [
        { value: 0, label: 'Healthy Cluster' },
        { value: 1, label: 'Simulate Executor Loss' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'inputGb',
      label: 'Dataset Size (GB)',
      kind: 'range',
      min: 10,
      max: 200,
      step: 10,
      default: 80,
      tierDefaults: { basic: 80, intermediate: 100, advanced: 120 },
    },
  ],
  architecture: {
    title: 'Spark Catalyst Optimizer & Tungsten DAG Execution Engine',
    nodes: [
      { id: 'catalyst-parse', label: 'Logical Analyzer', role: 'Resolve AST columns against Catalog', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'catalyst-opt', label: 'Catalyst Optimizer', role: 'Predicate pushdown & column pruning', pos: [-1.3, 0.1, 0.45], accent: '#34d399' },
      { id: 'dag-sched', label: 'DAGScheduler', role: 'Cut ShuffleStages at wide Exchanges', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'codegen', label: 'Whole-Stage CodeGen', role: 'Fuse stage ops into 1 tight loop', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'executors', label: 'TaskSet & Lineage', role: 'Run tasks + deterministic fault replay', pos: [2.6, 0.55, 0], accent: '#06b6d4' },
    ],
    edges: [
      ['catalyst-parse', 'catalyst-opt'],
      ['catalyst-opt', 'dag-sched'],
      ['dag-sched', 'codegen'],
      ['codegen', 'executors'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Spark transformations (select, filter, groupBy) are lazy—they only build a Logical DAG until an Action (count, write, collect) triggers Catalyst optimization and physical stage execution.',
      codeLines: [
        '# Lazy transformations build a Logical Plan; .write() triggers execution',
        'df = (spark.read.parquet("s3://lake/events")',
        '      .filter("country = \'US\' AND amount > 0")',
        '      .select("user_id", "amount")',
        '      .groupBy("user_id").sum("amount"))',
        'df.explain(mode="formatted")  # Inspect Logical -> Physical DAG',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does Spark evaluate DataFrame transformations lazily instead of executing .filter() and .select() immediately line-by-line?',
        choices: [
          { id: 'holistic', label: 'Lazy evaluation lets Catalyst inspect the entire query tree to push filters into Parquet scans, prune unused columns, and fuse loops before reading a single byte' },
          { id: 'memory', label: 'Python cannot run functions until collect() is called' },
          { id: 'shuffle', label: 'Lazy evaluation prevents any shuffle from ever happening' },
        ],
        correctChoiceId: 'holistic',
        successFeedback: 'Exactly! Seeing the whole plan lets Catalyst turn a 100 GB scan into a 22 GB pruned read fused into one bytecode loop.',
        hintFeedback: 'Toggle Catalyst Pushdown and Whole-Stage CodeGen and compare Scan GB and Runtime.',
      },
    },
    intermediate: {
      summary:
        'Whole-Stage CodeGen replaces classic Volcano virtual-function iteration (which makes millions of virtual calls per stage) with a single generated Java/native tight loop keeping data in CPU registers.',
      codeLines: [
        '# Inspect *(1) / *(2) Whole-Stage CodeGen fusion markers in EXPLAIN',
        '# == Physical Plan ==',
        '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
        '# +- Exchange hashpartitioning(user_id, 200)   # <-- Stage boundary!',
        '#    +- *(1) HashAggregate(partial_sum)        # Fused in Stage 1',
        '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Slow Plan: Unfused Volcano execution + late filtering on 100 GB takes 87s! Enable Catalyst Pushdown + Whole-Stage CodeGen to drop Runtime below 22s.',
        check: (params, sim) =>
          sim.inputGb >= 100 && sim.predicatePushdown === 1 && sim.wholeStageCodegen === 1 && sim.runtimeSec < 22,
        successFeedback: 'Blazing physical plan! Pushdown slashed I/O to 22 GB and Whole-Stage CodeGen fused 4 operators into one JIT loop (~19.1s).',
        hintFeedback: 'Enable Catalyst Pushdown (Pushdown + Prune) and Whole-Stage CodeGen (JIT).',
      },
    },
    advanced: {
      summary:
        'Because every RDD/DataFrame stage tracks its deterministic transformation lineage, losing an executor mid-job does NOT restart the entire pipeline—Spark recomputes ONLY the missing partition.',
      codeLines: [
        '# Fault-tolerant execution with minimal shuffle stages',
        'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
        'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
        '# Collapsing redundant wide Exchanges cuts stages from 3 -> 2',
        'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
        'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Resilience Tuning: Even WITH Simulate Executor Loss active on a 120 GB dataset, optimize the DAG (1 Wide Exchange, Pushdown, CodeGen) so total Runtime including Replay stays <= 20s!',
        check: (params, sim) =>
          sim.executorLoss === 1 &&
          sim.inputGb >= 120 &&
          sim.stages === 2 &&
          sim.predicatePushdown === 1 &&
          sim.wholeStageCodegen === 1 &&
          sim.runtimeSec <= 20,
        successFeedback: 'Resilient & fast! Cutting redundant wide exchanges + Pushdown + CodeGen keeps total runtime—even with a mid-stage executor crash—under 20s.',
        hintFeedback: 'Keep Simulate Executor Loss active and Dataset >= 120 GB, then set Wide Exchanges = 1 and enable Pushdown + CodeGen.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `rows = [{'c':'US','amt':40},{'c':'EU','amt':90},{'c':'US','amt':60},{'c':'AP','amt':15}]`,
    runnableCode: `# Fused filter + project + aggregate in a single tight pass (CodeGen style)
total = 0
for r in rows:
    if r['c'] == 'US':
        total += r['amt']
print({'pushed_country': 'US', 'fused_sum': total})`,
    expectedCheck: 'fused_sum',
  },
  simulate: simulateSparkDags,
};
