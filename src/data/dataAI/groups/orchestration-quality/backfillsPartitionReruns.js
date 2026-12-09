/**
 * Wave 1 · Group 5 · Topic 3: Backfills & Partition Reruns
 * (`orchestration-quality/backfills-partition-reruns`)
 * Pure-JS deterministic simulator for historical partition catchup, logical {{ ds }}
 * determinism, concurrency throttling, and pool isolation to protect live prod SLAs.
 */

export function simulateBackfills(rawParams = {}, tier = 'basic') {
  const backfillDays = Math.max(10, Math.min(90, Math.round(Number(rawParams.backfillDays ?? 30))));
  const maxActiveRuns = Math.max(1, Math.min(20, Math.round(Number(rawParams.maxActiveRuns ?? 4))));
  const warehouseSlots = Math.max(4, Math.min(16, Math.round(Number(rawParams.warehouseSlots ?? 8))));
  const poolIsolation = Math.max(0, Math.min(1, Math.round(Number(rawParams.poolIsolation ?? 1))));
  const logicalDateSafe = Math.max(0, Math.min(1, Math.round(Number(rawParams.logicalDateSafe ?? 1))));

  // If backfill runs inside the Shared Prod Pool and consumes >60% of warehouse slots, live prod SLAs breach!
  const dedicatedSlots = poolIsolation === 1 ? Math.max(2, Math.floor(warehouseSlots * 0.5)) : warehouseSlots;
  const actualParallel = Math.min(maxActiveRuns, dedicatedSlots);
  const prodStarved = poolIsolation === 0 && maxActiveRuns > Math.floor(warehouseSlots * 0.5);

  const historyCorrupted = logicalDateSafe === 0; // Using CURRENT_DATE() overwrites all 30 historical days with today!
  const minsPerPartition = 8;
  const backfillHours = Number(((Math.ceil(backfillDays / actualParallel) * minsPerPartition) / 60).toFixed(1));
  const quotaUtilPct = Math.min(100, Math.round((actualParallel / warehouseSlots) * 100));

  const backfillStatus = !prodStarved && !historyCorrupted && backfillHours <= 4.0 ? 'SAFE & FAST' : 'AT RISK';

  const steps = [
    {
      index: 0,
      id: 'slice-calendar',
      label: `Queue ${backfillDays} Historical Partition Runs`,
      codeLine: 1,
      archNodeId: 'calendar',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'slice',
      detail: `Generated ${backfillDays} daily partition tasks (2026-01-01 .. +${backfillDays}d).`,
    },
    {
      index: 1,
      id: 'bind-ds',
      label: logicalDateSafe ? 'Bind Logical Execution Date {{ ds }}' : 'BUG: Using CURRENT_DATE() Wall Clock!',
      codeLine: 2,
      archNodeId: 'date-bind',
      soundEvent: historyCorrupted ? 'spill' : 'transform',
      activeChannels: historyCorrupted ? [0, 1, 4] : [0, 1],
      intensity: historyCorrupted ? 0.94 : 0.78,
      durationMult: 1.0,
      visualPhase: 'bind',
      detail: historyCorrupted
        ? 'CORRUPTED HISTORY: CURRENT_DATE() wrote today’s data into every historical partition!'
        : 'Every task deterministically reads & overwrites its exact logical {{ ds }} date slice.',
    },
    {
      index: 2,
      id: 'throttle-pool',
      label: poolIsolation
        ? `Isolated Backfill Pool (${actualParallel} Parallel, Prod Protected)`
        : prodStarved
          ? `SHARED POOL STORM! ${maxActiveRuns} Runs Starved Live Prod!`
          : `Shared Pool (${actualParallel} Parallel)`,
      codeLine: 3,
      archNodeId: 'pools',
      soundEvent: prodStarved ? 'spill' : 'index',
      activeChannels: prodStarved ? [1, 2, 4] : [1, 2],
      intensity: prodStarved ? 0.94 : 0.8,
      durationMult: 1.05,
      visualPhase: 'pool',
      detail: prodStarved
        ? `QUOTA STORM: ${maxActiveRuns} unthrottled backfill runs saturated ${warehouseSlots} warehouse slots — live BI & prod DAGs breached SLA!`
        : `Isolated backfill pool caps concurrency at ${actualParallel}, leaving 50% reserved for live prod.`,
    },
    {
      index: 3,
      id: 'execute-catchup',
      label: `Catch Up ${backfillDays}d in ${backfillHours}h (${quotaUtilPct}% Quota)`,
      codeLine: 4,
      archNodeId: 'warehouse',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'run',
      detail: `Completed ${Math.ceil(backfillDays / actualParallel)} throttled waves across ${actualParallel} concurrent slots.`,
    },
    {
      index: 4,
      id: 'emit-backfill',
      label: `Backfill ${backfillStatus} · Prod SLA ${prodStarved ? 'BREACHED' : 'SAFE'}`,
      codeLine: 5,
      archNodeId: 'warehouse',
      soundEvent: backfillStatus === 'SAFE & FAST' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Duration ${backfillHours}h · History ${historyCorrupted ? 'CORRUPT' : 'EXACT'} · Prod ${prodStarved ? 'STARVED' : 'PROTECTED'}.`,
    },
  ];

  return {
    backfillDays,
    maxActiveRuns,
    warehouseSlots,
    poolIsolation,
    logicalDateSafe,
    actualParallel,
    prodStarved,
    historyCorrupted,
    backfillHours,
    quotaUtilPct,
    backfillStatus,
    audioChannels: ['Date Slice', '{{ ds }} Bind', 'Pool Isolation', 'Catchup Run', 'SLA Audit'],
    metrics: [
      { id: 'hist', label: 'History', value: historyCorrupted ? 'CORRUPT!' : 'EXACT' },
      { id: 'prod', label: 'Prod SLA', value: prodStarved ? 'STARVED!' : 'PROTECTED' },
      { id: 'par', label: 'Parallel', value: `${actualParallel}/${warehouseSlots}` },
      { id: 'hrs', label: 'Duration', value: `${backfillHours}h` },
      { id: 'status', label: 'Status', value: backfillStatus },
    ],
    steps,
  };
}

export const BACKFILLS_TOPIC = {
  id: 'backfills-partition-reruns',
  groupId: 'orchestration-quality',
  wave: 1,
  accent: '#34d399',
  codeLang: 'python',
  fallbackTitle: 'Backfills & Partition Reruns',
  fallbackSummary:
    'Sweep a 3D Historical Partition Calendar Grid, bind deterministic {{ ds }} execution dates instead of CURRENT_DATE(), and isolate compute pools to stop backfill quota storms.',
  params: [
    {
      id: 'logicalDateSafe',
      label: 'Date Binding',
      kind: 'enum',
      options: [
        { value: 0, label: 'CURRENT_DATE() (Corrupts!)' },
        { value: 1, label: 'Logical {{ ds }} Param' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'poolIsolation',
      label: 'Compute Isolation',
      kind: 'enum',
      options: [
        { value: 0, label: 'Shared Prod Pool (Risky)' },
        { value: 1, label: 'Dedicated Backfill Pool' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'backfillDays',
      label: 'Backfill Days',
      kind: 'range',
      min: 10,
      max: 90,
      step: 10,
      default: 30,
      tierDefaults: { basic: 30, intermediate: 30, advanced: 60 },
    },
    {
      id: 'maxActiveRuns',
      label: 'max_active_runs',
      kind: 'range',
      min: 1,
      max: 20,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 16, advanced: 16 },
    },
    {
      id: 'warehouseSlots',
      label: 'Warehouse Slots',
      kind: 'range',
      min: 4,
      max: 16,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 8, advanced: 12 },
    },
  ],
  architecture: {
    title: 'Deterministic Partition Backfill & Isolated Compute Pool Architecture',
    nodes: [
      { id: 'calendar', label: 'Partition Calendar', role: 'Enumerate missing/buggy date slices', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'date-bind', label: 'Logical {{ ds }} Binder', role: 'Inject immutable partition date param', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'pools', label: 'Dedicated Backfill Pool', role: 'Cap concurrency & protect live prod', pos: [0, -0.2, 0], accent: '#fbbf24' },
      { id: 'warehouse', label: 'Partitioned Lakehouse', role: 'Idempotent per-day atomic overwrite', pos: [2.4, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['calendar', 'date-bind'],
      ['date-bind', 'pools'],
      ['pools', 'warehouse'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A backfill re-executes historical date partitions after a bug fix or new column launch. Every pipeline MUST parameterize on the logical execution date ({{ ds }})—never wall-clock CURRENT_DATE()!',
      codeLines: [
        '# GOOD: Deterministic {{ ds }} partition parameterization',
        'query = """',
        '  INSERT OVERWRITE gold_orders PARTITION (dt = \'{{ ds }}\')',
        '  SELECT * FROM silver_orders WHERE event_date = \'{{ ds }}\'',
        '"""  # NEVER use CURRENT_DATE() or NOW() inside backfillable SQL!',
        'run_sql(query, pool="backfill_pool", max_active_runs=4)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'You launch a 30-day backfill for January on April 1st, but the SQL query accidentally uses WHERE event_date = CURRENT_DATE() instead of {{ ds }}. What happens?',
        choices: [
          { id: 'corrupt', label: 'All 30 January partitions are silently overwritten with April 1st’s data, corrupting a full month of history' },
          { id: 'override', label: 'Airflow automatically rewrites CURRENT_DATE() inside SQL strings' },
          { id: 'noop', label: 'The warehouse skips writing past partitions' },
        ],
        correctChoiceId: 'corrupt',
        successFeedback: 'Spot on! Parameterizing every query with explicit {{ ds }} / data_interval_start is the #1 rule of backfillable data engineering.',
        hintFeedback: 'Switch Date Binding to CURRENT_DATE() and check History in the HUD!',
      },
    },
    intermediate: {
      summary:
        'Launching 16 concurrent backfill runs in the shared production pool exhausts Snowflake/BigQuery slots and starves live hourly executive dashboards. Always isolate backfills into a throttled pool.',
      codeLines: [
        '# Isolate backfills into a dedicated throttled Airflow pool',
        'with DAG("orders_daily", max_active_runs=4, catchup=True) as dag:',
        '    run_partition = SQLExecuteQueryOperator(',
        '        task_id="load_day", pool="backfill_isolated",',
        '        parameters={"ds": "{{ ds }}"},',
        '    )  # Protects live prod BI SLAs!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop the Quota Storm: CURRENT_DATE() + 16 unthrottled Shared Pool runs corrupted history AND starved live Prod! Achieve History = EXACT, Prod SLA = PROTECTED, and Duration <= 2.0h.',
        check: (params, sim) =>
          sim.backfillDays >= 30 &&
          !sim.historyCorrupted &&
          !sim.prodStarved &&
          sim.backfillHours <= 2.0,
        successFeedback: 'Clean, fast backfill! Logical {{ ds }} + Dedicated Backfill Pool protects live prod and completes 30 days in ~1.1h.',
        hintFeedback: 'Switch to Logical {{ ds }} Param and Dedicated Backfill Pool while keeping max_active_runs >= 4.',
      },
    },
    advanced: {
      summary:
        'For 60–90 day petabyte backfills, size a dedicated backfill warehouse/pool to 50% of cluster slots (e.g., 6 slots on a 12-slot cluster) so historical catchup finishes within a single shift with zero prod impact.',
      codeLines: [
        '# CLI throttled 60-day backfill routed to dedicated warehouse/pool',
        '# airflow dags backfill orders_daily \\',
        '#   --start-date 2026-01-01 --end-date 2026-03-01 \\',
        '#   --max-active-runs 6 --pool backfill_isolated',
        'print("60 days / 6 isolated slots = 10 waves (~1.3h, 0 prod SLA impact)")',
        '# Idempotent {{ ds }} + isolated pool = zero-drama catchup',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 60-Day Catchup: Backfill >= 60 Days on <= 12 Warehouse Slots with Status = SAFE & FAST (EXACT History, PROTECTED Prod SLA, Duration <= 1.5h)!',
        check: (params, sim) =>
          sim.backfillDays >= 60 &&
          sim.warehouseSlots <= 12 &&
          !sim.historyCorrupted &&
          !sim.prodStarved &&
          sim.backfillHours <= 1.5 &&
          sim.backfillStatus === 'SAFE & FAST',
        successFeedback: 'Zero-drama 60-day catchup! Logical {{ ds }} + Dedicated Pool (6 parallel on 12 slots) finishes in 1.3h with zero prod disruption.',
        hintFeedback: 'Keep Backfill Days >= 60 & Warehouse Slots = 12; enable Logical {{ ds }}, Dedicated Backfill Pool, and max_active_runs >= 6.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `days = 60; parallel = 6; mins_per_day = 8`,
    runnableCode: `import math
hours = round((math.ceil(days / parallel) * mins_per_day) / 60, 2)
print({'waves': math.ceil(days / parallel), 'catchup_hours': hours})`,
    expectedCheck: 'catchup_hours',
  },
  simulate: simulateBackfills,
};
