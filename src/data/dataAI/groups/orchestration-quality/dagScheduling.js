/**
 * Wave 1 · Group 5 · Topic 1: DAG Scheduling & Dynamic Tasks
 * (`orchestration-quality/dag-scheduling-dynamic-tasks`)
 * Pure-JS deterministic simulator for topological DAG execution, blocking poke vs
 * deferrable async sensors, dynamic task mapping fan-out, and exponential backoff retries.
 */

const SENSOR_MODES = ['Blocking Poke (Slot Hog!)', 'Deferrable Async Triggerer'];
const RETRY_MODES = ['Immediate Retry (Storm)', 'Exponential Backoff + Jitter'];

export function simulateDagScheduling(rawParams = {}, tier = 'basic') {
  const sensorMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.sensorMode ?? 1))));
  const dynamicTasks = Math.max(2, Math.min(12, Math.round(Number(rawParams.dynamicTasks ?? 6))));
  const workerSlots = Math.max(2, Math.min(8, Math.round(Number(rawParams.workerSlots ?? 4))));
  const retryBackoff = Math.max(0, Math.min(1, Math.round(Number(rawParams.retryBackoff ?? 1))));
  const transientFail = Math.max(0, Math.min(1, Math.round(Number(rawParams.transientFail ?? 0))));

  // Blocking poke sensors occupy worker slots while waiting for upstream files (deadlock risk!)
  const sensorSlotsHeld = sensorMode === 0 ? Math.min(workerSlots, Math.max(2, Math.ceil(workerSlots * 0.75))) : 0;
  const freeWorkerSlots = Math.max(0, workerSlots - sensorSlotsHeld);
  const deadlockRisk = sensorMode === 0 && freeWorkerSlots <= 1;

  const effectiveParallel = Math.max(1, freeWorkerSlots);
  const waves = Math.ceil(dynamicTasks / effectiveParallel);
  const baseTaskSec = 6;
  const retryPenaltySec = transientFail ? (retryBackoff === 1 ? 4 : 26) : 0; // Thundering herd vs smooth backoff
  const recoveredCleanly = !transientFail || retryBackoff === 1;

  const makespanSec = Math.round(
    (sensorMode === 0 ? 12 : 3) + waves * baseTaskSec + retryPenaltySec + 4
  );

  const dagHealth = !deadlockRisk && recoveredCleanly && makespanSec <= 26 ? 'HEALTHY' : 'DEGRADED';

  const steps = [
    {
      index: 0,
      id: 'sensor-wait',
      label:
        sensorMode === 0
          ? `Blocking Poke Sensor Held ${sensorSlotsHeld}/${workerSlots} Slots!`
          : 'Deferrable Async Sensor (0 Worker Slots Held)',
      codeLine: 1,
      archNodeId: 'sensor',
      soundEvent: deadlockRisk ? 'spill' : 'scan',
      activeChannels: deadlockRisk ? [0, 4] : [0],
      intensity: deadlockRisk ? 0.92 : 0.65,
      durationMult: 0.9,
      visualPhase: 'sensor',
      detail:
        sensorMode === 0
          ? `SLOT STARVATION: ${sensorSlotsHeld} worker slot(s) idle-spinning on upstream S3 files!`
          : 'Suspended sensor onto lightweight async Triggerer — 100% worker slots stay free.',
    },
    {
      index: 1,
      id: 'dynamic-map',
      label: `Dynamic Fan-Out: Expand Into ${dynamicTasks} Mapped Tasks`,
      codeLine: 2,
      archNodeId: 'mapper',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.76,
      durationMult: 1.0,
      visualPhase: 'fanout',
      detail: `Runtime file discovery dynamically mapped ${dynamicTasks} parallel worker tasks across ${waves} wave(s).`,
    },
    {
      index: 2,
      id: 'execute-waves',
      label: `Run ${waves} Parallel Wave(s) (${effectiveParallel} Concurrent)`,
      codeLine: 3,
      archNodeId: 'workers',
      soundEvent: deadlockRisk ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'run',
      detail: `Executed ${dynamicTasks} tasks using ${effectiveParallel} free worker slot(s) (${waves * baseTaskSec}s compute).`,
    },
    {
      index: 3,
      id: 'handle-retries',
      label: transientFail
        ? retryBackoff
          ? 'Transient API Glitch → Exponential Backoff Recovered'
          : 'Immediate Retry Thundering Herd (+26s Failure!)'
        : 'All Mapped Tasks Succeeded (0 Retries)',
      codeLine: 4,
      archNodeId: 'retries',
      soundEvent: transientFail && !retryBackoff ? 'spill' : 'join',
      activeChannels: transientFail && !retryBackoff ? [1, 2, 4] : [1, 2, 3],
      intensity: transientFail && !retryBackoff ? 0.94 : 0.8,
      durationMult: 1.05,
      visualPhase: 'retry',
      detail: transientFail
        ? retryBackoff
          ? 'Randomized exponential backoff let rate-limited upstream recover cleanly (+4s).'
          : 'All failed tasks hammered the rate-limited API simultaneously, triggering cascading retries!'
        : 'Zero transient faults encountered across mapped tasks.',
    },
    {
      index: 4,
      id: 'fanin-emit',
      label: `Fan-In Complete · ${makespanSec}s (${dagHealth})`,
      codeLine: 5,
      archNodeId: 'fanin',
      soundEvent: dagHealth === 'HEALTHY' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Deadlock Risk: ${deadlockRisk ? 'HIGH' : 'NONE'} · Makespan ${makespanSec}s · Status ${dagHealth}.`,
    },
  ];

  return {
    sensorMode,
    sensorName: SENSOR_MODES[sensorMode],
    dynamicTasks,
    workerSlots,
    retryBackoff,
    retryName: RETRY_MODES[retryBackoff],
    transientFail,
    sensorSlotsHeld,
    freeWorkerSlots,
    deadlockRisk,
    waves,
    recoveredCleanly,
    makespanSec,
    dagHealth,
    audioChannels: ['Sensor Wait', 'Dynamic Map', 'Worker Pool', 'Retry Backoff', 'Fan-In Emit'],
    metrics: [
      { id: 'held', label: 'Blocked Slots', value: `${sensorSlotsHeld}/${workerSlots}` },
      { id: 'waves', label: 'Exec Waves', value: String(waves) },
      { id: 'deadlock', label: 'Deadlock', value: deadlockRisk ? 'RISK!' : 'NONE' },
      { id: 'time', label: 'Makespan', value: `${makespanSec}s` },
      { id: 'health', label: 'DAG Health', value: dagHealth },
    ],
    steps,
  };
}

export const DAG_SCHEDULING_TOPIC = {
  id: 'dag-scheduling-dynamic-tasks',
  groupId: 'orchestration-quality',
  wave: 1,
  accent: '#34d399',
  codeLang: 'python',
  fallbackTitle: 'DAG Scheduling & Dynamic Tasks',
  fallbackSummary:
    'Visualize topological DAG fan-out/fan-in in 3D, free deadlocked worker slots with Deferrable Async Sensors, and tame transient API storms using Exponential Backoff + Jitter.',
  params: [
    {
      id: 'sensorMode',
      label: 'Sensor Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'Blocking Poke (Hogs Slots!)' },
        { value: 1, label: 'Deferrable Async Triggerer' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'retryBackoff',
      label: 'Retry Policy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Immediate Retry (Storm)' },
        { value: 1, label: 'Exponential Backoff + Jitter' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'dynamicTasks',
      label: 'Dynamic Tasks',
      kind: 'range',
      min: 2,
      max: 12,
      step: 2,
      default: 6,
      tierDefaults: { basic: 6, intermediate: 8, advanced: 10 },
    },
    {
      id: 'workerSlots',
      label: 'Worker Pool Slots',
      kind: 'range',
      min: 2,
      max: 8,
      step: 2,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 6 },
    },
    {
      id: 'transientFail',
      label: 'API Fault Test',
      kind: 'enum',
      options: [
        { value: 0, label: 'Clean Upstream' },
        { value: 1, label: 'Simulate 429 Rate-Limit' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Orchestrator DAG Scheduler, Deferrable Triggerer & Dynamic Fan-Out',
    nodes: [
      { id: 'sensor', label: 'Deferrable Sensor', role: 'Async Triggerer holding 0 worker slots', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'mapper', label: 'Dynamic Task Mapper', role: 'Runtime expand() over discovered files', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'workers', label: 'Worker Slot Pool', role: 'Bounded parallel wave execution', pos: [0, -0.2, 0], accent: '#34d399' },
      { id: 'retries', label: 'Backoff Controller', role: 'Exponential retry + jitter on 429s', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'fanin', label: 'Fan-In Aggregator', role: 'Topological join after all mapped tasks', pos: [2.6, 0.55, 0], accent: '#10b981' },
    ],
    edges: [
      ['sensor', 'mapper'],
      ['mapper', 'workers'],
      ['workers', 'retries'],
      ['retries', 'fanin'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A DAG (Directed Acyclic Graph) guarantees topological execution order. Dynamic Task Mapping discovers partitions at runtime and fans out N parallel tasks cleanly without hardcoding DAG code.',
      codeLines: [
        '# Airflow 2+ Dynamic Task Mapping with Deferrable Sensor',
        'wait_files = S3KeySensor(task_id="wait_s3", deferrable=True, bucket_key="raw/*.parquet")',
        '@task(retries=3, retry_exponential_backoff=True)',
        'def process_file(path: str): return transform(path)',
        'mapped = process_file.expand(path=list_files())  # Dynamic Fan-Out!',
        'wait_files >> mapped >> publish_gold()',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What happens if 16 DAG runs start simultaneously using mode="poke" Blocking Sensors on a cluster with only 16 worker slots?',
        choices: [
          { id: 'deadlock', label: 'All 16 worker slots are consumed by waiting sensors, deadlocking the entire cluster so zero actual processing tasks can ever run' },
          { id: 'autoscale', label: 'Poke sensors automatically free their worker slot between checks' },
          { id: 'skip', label: 'The scheduler skips all sensors and runs downstream tasks immediately' },
        ],
        correctChoiceId: 'deadlock',
        successFeedback: 'Spot on! Always use deferrable=True (Async Triggerer) or mode="reschedule" so waiting sensors never starve worker pools.',
        hintFeedback: 'Switch Sensor Architecture to Blocking Poke and check Blocked Slots and Deadlock in the HUD!',
      },
    },
    intermediate: {
      summary:
        'Deferrable sensors suspend waiting tasks onto a single lightweight asyncio Triggerer loop, releasing 100% of worker slots so dynamic mapped waves run at full parallelism.',
      codeLines: [
        '# Replace blocking poke sensors with lightweight deferrable triggers',
        'wait_upstream = S3KeySensor(',
        '    task_id="wait_bronze", bucket_name="lake",',
        '    deferrable=True,  # frees worker slot immediately!',
        '    poke_interval=30, timeout=3600,',
        ')',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Break the Worker Deadlock: Blocking Poke sensors held 3 of 4 worker slots, dragging 8 Dynamic Tasks across 8 waves (64s)! Achieve Deadlock = NONE, Blocked Slots = 0/4, and Makespan <= 20s.',
        check: (params, sim) =>
          sim.dynamicTasks >= 8 &&
          sim.sensorSlotsHeld === 0 &&
          !sim.deadlockRisk &&
          sim.makespanSec <= 20,
        successFeedback: 'Deadlock shattered! Deferrable Async frees all 4 worker slots, cutting 8 waves down to 2 waves (19s)!',
        hintFeedback: 'Switch Sensor Architecture to Deferrable Async Triggerer while keeping Dynamic Tasks >= 8.',
      },
    },
    advanced: {
      summary:
        'When 10 dynamically mapped tasks hit a rate-limited API simultaneously, Immediate Retries trigger a thundering herd that keeps the API down. Combine Deferrable Sensors + Exponential Backoff + Jitter.',
      codeLines: [
        '# Resilient fan-out: Deferrable Sensor + Exponential Backoff + Jitter',
        '@task(retries=4, retry_delay=timedelta(seconds=5),',
        '      retry_exponential_backoff=True, max_retry_delay=timedelta(minutes=5))',
        'def fetch_partner_shard(shard_id: int):',
        '    return call_rate_limited_api(shard_id)',
        'fetch_partner_shard.expand(shard_id=range(10))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Orchestration Incident: Under Simulate 429 Rate-Limit with 10+ Dynamic Tasks and 6 Worker Slots, achieve DAG Health = HEALTHY (0 Blocked Slots, Deadlock = NONE, Makespan <= 24s)!',
        check: (params, sim) =>
          sim.transientFail === 1 &&
          sim.dynamicTasks >= 10 &&
          sim.sensorSlotsHeld === 0 &&
          !sim.deadlockRisk &&
          sim.recoveredCleanly &&
          sim.makespanSec <= 24 &&
          sim.dagHealth === 'HEALTHY',
        successFeedback: 'Resilient DAG restored! Deferrable Async + Exponential Backoff absorbs the 429 rate-limit cleanly in 23s.',
        hintFeedback: 'Keep 429 Rate-Limit active and Dynamic Tasks >= 10; enable Deferrable Async Triggerer and Exponential Backoff + Jitter.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `tasks = 10; slots = 6; task_s = 6`,
    runnableCode: `import math
waves = math.ceil(tasks / slots)
print({'waves': waves, 'compute_sec': waves * task_s, 'slot_util_pct': round((tasks / (waves * slots)) * 100, 1)})`,
    expectedCheck: 'waves',
  },
  simulate: simulateDagScheduling,
};
