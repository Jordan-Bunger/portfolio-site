/**
 * Wave 1 · Group 4 · Topic 3: Event Time & Watermarks
 * (`streaming-pipelines/event-time-watermarks`)
 * Pure-JS deterministic simulator separating Event Time from Processing Time,
 * bounded-out-of-orderness watermarks, lateness vs latency tradeoff, and idle-partition stalls.
 */

const CLOCK_MODES = ['Processing Time', 'Event Time + Watermark'];

const EVENT_SAMPLES = [
  { id: 'e1', eventTs: 10, delay: 1 },
  { id: 'e2', eventTs: 12, delay: 2 },
  { id: 'e3', eventTs: 15, delay: 0 },
  { id: 'e4', eventTs: 11, delay: 6 },
  { id: 'e5', eventTs: 18, delay: 1 },
  { id: 'e6', eventTs: 13, delay: 9 },
  { id: 'e7', eventTs: 21, delay: 2 },
  { id: 'e8', eventTs: 14, delay: 12 },
  { id: 'e9', eventTs: 24, delay: 1 },
  { id: 'e10', eventTs: 19, delay: 7 },
];

export function simulateEventTimeWatermarks(rawParams = {}, tier = 'basic') {
  const clockMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.clockMode ?? 1))));
  const watermarkDelaySec = Math.max(0, Math.min(15, Math.round(Number(rawParams.watermarkDelaySec ?? 6))));
  const networkJitterSec = Math.max(2, Math.min(14, Math.round(Number(rawParams.networkJitterSec ?? 8))));
  const idlePartition = Math.max(0, Math.min(1, Math.round(Number(rawParams.idlePartition ?? 0))));
  const idleTimeoutEnabled = Math.max(0, Math.min(1, Math.round(Number(rawParams.idleTimeoutEnabled ?? 1))));

  // Scale event delays smoothly by networkJitterSec / 10
  const jitterScale = networkJitterSec / 10;
  let maxSeenEventTs = 0;
  const processed = EVENT_SAMPLES.map((ev) => {
    const actualDelay = Number((ev.delay * jitterScale).toFixed(1));
    const arrivalTs = Number((ev.eventTs + actualDelay).toFixed(1));
    maxSeenEventTs = Math.max(maxSeenEventTs, ev.eventTs);
    const currentWatermark = Number((maxSeenEventTs - watermarkDelaySec).toFixed(1));
    const isMisbucketedProc = clockMode === 0 && actualDelay > 3.5;
    const isDroppedLate = clockMode === 1 && ev.eventTs < currentWatermark;
    return {
      ...ev,
      actualDelay,
      arrivalTs,
      currentWatermark,
      isMisbucketedProc,
      isDroppedLate,
      status: isMisbucketedProc ? 'wrong-window' : isDroppedLate ? 'dropped-late' : 'accurate',
    };
  });

  const watermarkStalled = clockMode === 1 && idlePartition === 1 && idleTimeoutEnabled === 0;
  const droppedOrWrong = processed.filter((e) => e.status !== 'accurate').length;
  const accuracyPct = watermarkStalled
    ? 0
    : Math.round(((processed.length - droppedOrWrong) / processed.length) * 100);
  const emitLatencySec = watermarkStalled ? 999 : clockMode === 0 ? 1 : watermarkDelaySec + 1;
  const latestWatermark = watermarkStalled ? 10 : Number((maxSeenEventTs - watermarkDelaySec).toFixed(1));

  const steps = [
    {
      index: 0,
      id: 'assign-timestamps',
      label: clockMode === 1 ? 'Extract Embedded Event Timestamps' : 'Use Wall-Clock Processing Time',
      codeLine: 1,
      archNodeId: 'extractor',
      soundEvent: clockMode === 1 ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'extract',
      detail:
        clockMode === 1
          ? 'Stamped every event with true creation event_ts (immune to mobile offline queues & retries).'
          : 'WARNING: Processing-time bucketing misassigns delayed mobile/retry events to the wrong minute!',
    },
    {
      index: 1,
      id: 'compute-watermark',
      label: `Advance Watermark W(t) = max_ts − ${watermarkDelaySec}s`,
      codeLine: 2,
      archNodeId: 'watermark-gen',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'watermark',
      detail: `Bounded-out-of-orderness wall tracks max_event_ts (${maxSeenEventTs}s) minus ${watermarkDelaySec}s grace delay.`,
    },
    {
      index: 2,
      id: 'check-idle',
      label: watermarkStalled
        ? 'IDLE PARTITION STALL! Global Watermark Frozen'
        : idlePartition
          ? 'withIdleness() Bypassed Quiet Partition'
          : 'Merge Min Watermark Across Partitions',
      codeLine: 3,
      archNodeId: 'idle-guard',
      soundEvent: watermarkStalled ? 'spill' : 'index',
      activeChannels: watermarkStalled ? [1, 2, 4] : [1, 2],
      intensity: watermarkStalled ? 0.95 : 0.76,
      durationMult: 1.0,
      visualPhase: 'idle',
      detail: watermarkStalled
        ? 'STALL BUG: Global watermark = min(partition watermarks); 1 quiet partition froze all downstream windows!'
        : 'Global watermark advances smoothly across active partitions.',
    },
    {
      index: 3,
      id: 'filter-lateness',
      label: `Evaluate Arrival Order (${droppedOrWrong} Late / Misbucketed)`,
      codeLine: 4,
      archNodeId: 'window-op',
      soundEvent: droppedOrWrong > 0 ? 'spill' : 'join',
      activeChannels: droppedOrWrong > 0 ? [1, 2, 4] : [1, 2, 3],
      intensity: droppedOrWrong > 0 ? 0.88 : 0.82,
      durationMult: 1.05,
      visualPhase: 'eval',
      detail: `${processed.length - droppedOrWrong}/${processed.length} events landed in exact event-time windows (Accuracy ${accuracyPct}%).`,
    },
    {
      index: 4,
      id: 'trigger-window',
      label: watermarkStalled ? 'Windows Blocked Indefinitely!' : `Trigger Windows (+${emitLatencySec}s Latency)`,
      codeLine: 5,
      archNodeId: 'sink',
      soundEvent: !watermarkStalled && accuracyPct >= 90 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Accuracy ${accuracyPct}% · Latency ${watermarkStalled ? 'STALLED' : `${emitLatencySec}s`} · Watermark ${latestWatermark}s.`,
    },
  ];

  return {
    clockMode,
    clockName: CLOCK_MODES[clockMode],
    watermarkDelaySec,
    networkJitterSec,
    idlePartition,
    idleTimeoutEnabled,
    processed,
    droppedOrWrong,
    accuracyPct,
    emitLatencySec,
    watermarkStalled,
    latestWatermark,
    audioChannels: ['Event Clock', 'Watermark Wall', 'Idle Guard', 'Order Eval', 'Window Trigger'],
    metrics: [
      { id: 'clock', label: 'Time Domain', value: clockMode === 1 ? 'Event Time' : 'Proc Time' },
      { id: 'acc', label: 'Accuracy', value: `${accuracyPct}%` },
      { id: 'drop', label: 'Late/Wrong', value: String(droppedOrWrong) },
      { id: 'lat', label: 'Emit Delay', value: watermarkStalled ? 'STALLED!' : `${emitLatencySec}s` },
      { id: 'wm', label: 'Watermark', value: `${latestWatermark}s` },
    ],
    steps,
  };
}

export const EVENT_TIME_WATERMARKS_TOPIC = {
  id: 'event-time-watermarks',
  groupId: 'streaming-pipelines',
  wave: 1,
  accent: '#10b981',
  codeLang: 'python',
  fallbackTitle: 'Event Time & Watermarks',
  fallbackSummary:
    'Watch an advancing 3D Watermark Glass Wall sweep across jittered out-of-order events, tune the completeness-vs-latency tradeoff, and unblock idle-partition watermark stalls.',
  params: [
    {
      id: 'clockMode',
      label: 'Time Semantics',
      kind: 'enum',
      options: [
        { value: 0, label: 'Processing Time (Wall Clock)' },
        { value: 1, label: 'Event Time + Watermark' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'watermarkDelaySec',
      label: 'Watermark Delay (s)',
      kind: 'range',
      min: 0,
      max: 15,
      step: 1,
      default: 6,
      tierDefaults: { basic: 6, intermediate: 2, advanced: 4 },
    },
    {
      id: 'networkJitterSec',
      label: 'Network Jitter (s)',
      kind: 'range',
      min: 2,
      max: 14,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 10, advanced: 12 },
    },
    {
      id: 'idlePartition',
      label: 'Quiet Partition',
      kind: 'enum',
      options: [
        { value: 0, label: 'All Partitions Active' },
        { value: 1, label: '1 Partition Idle' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'idleTimeoutEnabled',
      label: 'withIdleness()',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Can Stall!)' },
        { value: 1, label: 'Enabled (Bypass Idle)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Event-Time Watermark Generation & Multi-Partition Min-Merge',
    nodes: [
      { id: 'extractor', label: 'Timestamp Extractor', role: 'Read event_ts from payload header', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'watermark-gen', label: 'Watermark Generator', role: 'W(t) = max_event_ts − bound_delay', pos: [-1.3, 0.1, 0.45], accent: '#10b981' },
      { id: 'idle-guard', label: 'Idleness Detector', role: 'Exclude quiet partitions from min()', pos: [0, -0.2, 0], accent: '#fbbf24' },
      { id: 'window-op', label: 'Event-Time Operator', role: 'Buffer out-of-order arrivals safely', pos: [1.35, 0.15, -0.4], accent: '#a78bfa' },
      { id: 'sink', label: 'Window Trigger Sink', role: 'Fire deterministic closed windows', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['extractor', 'watermark-gen'],
      ['watermark-gen', 'idle-guard'],
      ['idle-guard', 'window-op'],
      ['window-op', 'sink'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Processing Time uses the server’s clock when an event arrives—making replays and network hiccups produce wrong numbers. Event Time + Watermarks track when events actually happened.',
      codeLines: [
        '# PySpark Structured Streaming: Event Time + 10s Bounded Watermark',
        'windowed = (events_stream',
        '    .withWatermark("event_ts", "10 seconds")',
        '    .groupBy(F.window("event_ts", "1 minute"), "region")',
        '    .agg(F.sum("amount").alias("rev")))',
        '# Deterministic results even when replaying yesterday’s Kafka log!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does increasing the Watermark Delay from 2s to 10s improve completeness while increasing output latency?',
        choices: [
          { id: 'tradeoff', label: 'The stream waits longer for out-of-order late events before declaring a window complete and firing its output' },
          { id: 'cpu', label: 'Longer watermarks disable parallel partitions' },
          { id: 'drop', label: 'Longer watermarks drop more events automatically' },
        ],
        correctChoiceId: 'tradeoff',
        successFeedback: 'Spot on! Every streaming engine faces the fundamental Completeness vs. Latency tradeoff controlled by the watermark delay.',
        hintFeedback: 'Slide Watermark Delay from 2s to 10s and watch Accuracy % and Emit Delay move together.',
      },
    },
    intermediate: {
      summary:
        'Processing Time misbuckets jittered mobile events into wrong windows. Switching to Event Time with a watermark delay matching your P99 network jitter recovers 100% deterministic accuracy.',
      codeLines: [
        '# Flink WatermarkStrategy with bounded out-of-orderness',
        'strategy = (WatermarkStrategy',
        '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
        '    .with_timestamp_assigner(lambda e, _: e.event_ts_ms))',
        '# Captures delayed events up to 10s behind max_event_ts',
        'stream.assign_timestamps_and_watermarks(strategy)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Out-of-Order Corruption: Processing Time on 10s Network Jitter misbucketed 40% of events! Switch to Event Time and tune Watermark Delay for 100% Accuracy while keeping Emit Delay <= 11s.',
        check: (params, sim) =>
          sim.networkJitterSec >= 10 &&
          sim.clockMode === 1 &&
          sim.accuracyPct === 100 &&
          sim.emitLatencySec <= 11,
        successFeedback: '100% deterministic accuracy! Event Time + an 8–10s watermark absorbs all jitter while firing windows within 11s.',
        hintFeedback: 'Switch Time Semantics to Event Time + Watermark and raise Watermark Delay to 8–10s.',
      },
    },
    advanced: {
      summary:
        'Because an operator’s global watermark is min(partition_watermarks), a single quiet Kafka partition freezes ALL downstream windows forever unless withIdleness() is configured!',
      codeLines: [
        '# Guard against quiet Kafka partitions stalling the global watermark!',
        'strategy = (WatermarkStrategy',
        '    .for_bounded_out_of_orderness(Duration.of_seconds(10))',
        '    .with_idleness(Duration.of_seconds(30)))  # Critical in prod!',
        '# Marks quiet partitions idle so min(watermarks) keeps advancing',
        'stream.assign_timestamps_and_watermarks(strategy)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Production Stall: 1 Quiet Partition froze Emit Delay at STALLED! With 12s Jitter & 1 Partition Idle, unblock the watermark AND hit 100% Accuracy with Emit Delay <= 12s.',
        check: (params, sim) =>
          sim.idlePartition === 1 &&
          sim.networkJitterSec >= 12 &&
          !sim.watermarkStalled &&
          sim.accuracyPct === 100 &&
          sim.emitLatencySec <= 12,
        successFeedback: 'Production stall unblocked! Enabling withIdleness() + a 10–11s watermark achieves 100% accuracy and crisp <= 12s emission.',
        hintFeedback: 'Keep 1 Partition Idle & Jitter >= 12s, enable withIdleness(), and set Watermark Delay to 10 or 11s.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `events = [10, 12, 15, 11, 18, 13, 21]; bound = 6`,
    runnableCode: `max_ts = 0; dropped = 0
for ts in events:
    max_ts = max(max_ts, ts)
    wm = max_ts - bound
    if ts < wm: dropped += 1
print({'final_watermark': max_ts - bound, 'dropped_late': dropped})`,
    expectedCheck: 'final_watermark',
  },
  simulate: simulateEventTimeWatermarks,
};
