/**
 * Wave 1 · Group 4 · Topic 4: Windows & Late Data Handling
 * (`streaming-pipelines/windows-late-data`)
 * Pure-JS deterministic simulator for Tumbling, Sliding/Hopping, and Session windows,
 * allowed lateness state-store memory, retractions, and side-output routing.
 */

const WINDOW_TYPES = ['Tumbling (Fixed)', 'Sliding (Overlapping)', 'Session (Activity Gap)'];
const LATE_MODES = ['Drop Late Events', 'Retract + Side Output'];

export function simulateWindowsLateData(rawParams = {}, tier = 'basic') {
  const windowType = Math.max(0, Math.min(2, Math.round(Number(rawParams.windowType ?? 0))));
  const windowSizeSec = Math.max(10, Math.min(60, Math.round(Number(rawParams.windowSizeSec ?? 20))));
  const allowedLatenessSec = Math.max(0, Math.min(30, Math.round(Number(rawParams.allowedLatenessSec ?? 10))));
  const lateHandling = Math.max(0, Math.min(1, Math.round(Number(rawParams.lateHandling ?? 1))));
  const lateEventDelaySec = Math.max(2, Math.min(35, Math.round(Number(rawParams.lateEventDelaySec ?? 15))));

  // Sliding windows keep multiple overlapping panes open per key (higher state RAM!)
  const overlapFactor = windowType === 1 ? 3 : 1;
  const activeWindows = windowType === 0 ? 4 : windowType === 1 ? 6 : 3;

  // State store RAM grows with overlapFactor + allowedLateness retention window
  const stateStoreMb = Number(
    (activeWindows * overlapFactor * (12 + allowedLatenessSec * 1.4 + windowSizeSec * 0.25)).toFixed(1)
  );

  // Late data outcome: inside allowedLateness -> updated/retracted; past allowedLateness -> side output or silently lost!
  const withinGrace = lateEventDelaySec <= allowedLatenessSec;
  const capturedInWindow = withinGrace ? 10 : 0;
  const routedToSideOutput = !withinGrace && lateHandling === 1 ? 10 : 0;
  const silentlyLost = !withinGrace && lateHandling === 0 ? 10 : 0;

  const completenessPct = Math.round(((90 + capturedInWindow + routedToSideOutput) / 100) * 100);
  const requiresUpsertSink = withinGrace && allowedLatenessSec > 0;

  const steps = [
    {
      index: 0,
      id: 'assign-windows',
      label: `Assign ${WINDOW_TYPES[windowType]} (${windowSizeSec}s)`,
      codeLine: 1,
      archNodeId: 'assigner',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'assign',
      detail:
        windowType === 0
          ? `Assigned events to disjoint ${windowSizeSec}s tumbling buckets (1 pane per event).`
          : windowType === 1
            ? `Assigned each event to ${overlapFactor} overlapping sliding panes (${windowSizeSec}s width).`
            : `Merged activity bursts separated by inactivity gap >= ${windowSizeSec}s into dynamic sessions.`,
    },
    {
      index: 1,
      id: 'retain-state',
      label: `Retain State for ${allowedLatenessSec}s Grace (${stateStoreMb} MB)`,
      codeLine: 2,
      archNodeId: 'state-store',
      soundEvent: stateStoreMb > 320 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'state',
      detail: `RocksDB state backend retains ${activeWindows} window panes + ${allowedLatenessSec}s allowed lateness (${stateStoreMb} MB).`,
    },
    {
      index: 2,
      id: 'handle-late',
      label: withinGrace
        ? `Late Event (+${lateEventDelaySec}s): Fire Retraction Update`
        : lateHandling === 1
          ? `Ultra-Late (+${lateEventDelaySec}s): Divert to Side Output`
          : `Ultra-Late (+${lateEventDelaySec}s): SILENTLY DROPPED!`,
      codeLine: 3,
      archNodeId: 'late-router',
      soundEvent: silentlyLost > 0 ? 'spill' : 'index',
      activeChannels: silentlyLost > 0 ? [1, 2, 4] : [1, 2],
      intensity: silentlyLost > 0 ? 0.92 : 0.8,
      durationMult: 1.05,
      visualPhase: 'late',
      detail: withinGrace
        ? `Arrived inside ${allowedLatenessSec}s grace window — emitted updated aggregate retraction downstream.`
        : lateHandling === 1
          ? 'Exceeded grace window; preserved inside Side-Output dead-letter stream for async backfill.'
          : `DATA LOSS: Dropped ${silentlyLost}% late traffic silently with no audit trail!`,
    },
    {
      index: 3,
      id: 'evict-timers',
      label: 'Purge Expired Window State on Timer',
      codeLine: 4,
      archNodeId: 'state-store',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.76,
      durationMult: 0.95,
      visualPhase: 'evict',
      detail: 'Event-time cleanup timer evicted closed panes past window_end + allowedLateness to prevent OOM.',
    },
    {
      index: 4,
      id: 'emit-results',
      label: `Completeness ${completenessPct}% · State ${stateStoreMb} MB`,
      codeLine: 5,
      archNodeId: 'sinks',
      soundEvent: silentlyLost === 0 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Captured ${capturedInWindow}% · Side-Out ${routedToSideOutput}% · Lost ${silentlyLost}% · Upsert Sink: ${requiresUpsertSink ? 'Required' : 'Append OK'}.`,
    },
  ];

  return {
    windowType,
    windowTypeName: WINDOW_TYPES[windowType],
    windowSizeSec,
    allowedLatenessSec,
    lateHandling,
    lateModeName: LATE_MODES[lateHandling],
    lateEventDelaySec,
    activeWindows,
    stateStoreMb,
    withinGrace,
    capturedInWindow,
    routedToSideOutput,
    silentlyLost,
    completenessPct,
    requiresUpsertSink,
    audioChannels: ['Window Assign', 'State Store', 'Late Router', 'Timer Evict', 'Sink Emit'],
    metrics: [
      { id: 'type', label: 'Window', value: WINDOW_TYPES[windowType].split(' ')[0] },
      { id: 'comp', label: 'Complete', value: `${completenessPct}%` },
      { id: 'lost', label: 'Lost %', value: `${silentlyLost}%` },
      { id: 'ram', label: 'State MB', value: `${stateStoreMb} MB` },
      { id: 'mode', label: 'Late Path', value: withinGrace ? 'RETRACT' : lateHandling === 1 ? 'SIDE-OUT' : 'DROPPED!' },
    ],
    steps,
  };
}

export const WINDOWS_LATE_DATA_TOPIC = {
  id: 'windows-late-data',
  groupId: 'streaming-pipelines',
  wave: 1,
  accent: '#10b981',
  codeLang: 'python',
  fallbackTitle: 'Windows & Late Data Handling',
  fallbackSummary:
    'Morph 3D Tumbling, Sliding, and Session windows with a glowing Allowed Lateness grace halo, measure RocksDB state-store memory, and route ultra-late events safely to Side Outputs.',
  params: [
    {
      id: 'windowType',
      label: 'Window Archetype',
      kind: 'enum',
      options: [
        { value: 0, label: 'Tumbling (Fixed)' },
        { value: 1, label: 'Sliding (Overlapping)' },
        { value: 2, label: 'Session (Activity Gap)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'lateHandling',
      label: 'Ultra-Late Policy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Silently Drop (Loss!)' },
        { value: 1, label: 'Retract + Side Output' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'allowedLatenessSec',
      label: 'Allowed Lateness (s)',
      kind: 'range',
      min: 0,
      max: 30,
      step: 5,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 5, advanced: 30 },
    },
    {
      id: 'lateEventDelaySec',
      label: 'Late Arrival Delay (s)',
      kind: 'range',
      min: 2,
      max: 35,
      step: 1,
      default: 15,
      tierDefaults: { basic: 15, intermediate: 18, advanced: 28 },
    },
    {
      id: 'windowSizeSec',
      label: 'Window Size / Gap (s)',
      kind: 'range',
      min: 10,
      max: 60,
      step: 10,
      default: 20,
      tierDefaults: { basic: 20, intermediate: 20, advanced: 40 },
    },
  ],
  architecture: {
    title: 'Stateful Stream Windowing, Allowed Lateness & Side-Output Pipeline',
    nodes: [
      { id: 'assigner', label: 'Window Assigner', role: 'Tumbling / Sliding / Session panes', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'state-store', label: 'RocksDB State Store', role: 'Retain panes until watermark + grace', pos: [-1.2, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'late-router', label: 'Late Data Guard', role: 'Retract within grace; Side-Out after', pos: [0, -0.35, 0], accent: '#fbbf24' },
      { id: 'sinks', label: 'Upsert + Side Sinks', role: 'Idempotent upsert + dead-letter replay', pos: [2.3, 0.5, 0], accent: '#34d399' },
    ],
    edges: [
      ['assigner', 'state-store'],
      ['state-store', 'late-router'],
      ['late-router', 'sinks'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Tumbling windows partition time into non-overlapping buckets, Sliding windows overlap for rolling metrics, and Session windows dynamically group user activity bursts separated by an inactivity gap.',
      codeLines: [
        '# Flink / Beam windowing with Allowed Lateness + Side Output tag',
        'late_tag = OutputTag("late-events")',
        'agg = (keyed_stream',
        '    .window(TumblingEventTimeWindows.of(Time.seconds(20)))',
        '    .allowed_lateness(Time.seconds(10))',
        '    .side_output_late_data(late_tag).sum("amount"))',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'You want to measure per-user click sessions that stay open as long as clicks arrive within 20s of each other and close after 20s of silence. Which window type fits?',
        choices: [
          { id: 'session', label: 'Session Window — dynamically merges nearby events and closes after the inactivity gap expires' },
          { id: 'tumbling', label: 'Tumbling Window — cuts every 20s clock boundary regardless of user activity' },
          { id: 'global', label: 'Global Window with no trigger' },
        ],
        correctChoiceId: 'session',
        successFeedback: 'Spot on! Session windows adapt to real human behavior instead of slicing an active user session at arbitrary clock ticks.',
        hintFeedback: 'Switch Window Archetype to Session (Activity Gap) and inspect the variable-width 3D domes.',
      },
    },
    intermediate: {
      summary:
        'Events arriving after watermark + allowedLateness are silently dropped by default! Routing ultra-late records to a Side Output guarantees 100% completeness without bloating RocksDB state.',
      codeLines: [
        '# Capture ultra-late records cleanly instead of silent data loss',
        'late_stream = agg.get_side_output(late_tag)',
        'late_stream.sink_to(s3_late_reconciliation_bucket)',
        '# Main stream stays low-latency; side output powers async backfill',
        'agg.sink_to(postgres_upsert_sink)  # handles allowed-lateness updates',
        '# Zero silent drops + bounded RocksDB state store!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop Silent Data Loss: Late events (+18s) exceed the 5s grace window and are silently dropped (Lost = 10%)! Achieve 100% Completeness (Lost = 0%) while keeping State MB <= 180 MB.',
        check: (params, sim) =>
          sim.lateEventDelaySec >= 18 && sim.completenessPct === 100 && sim.silentlyLost === 0 && sim.stateStoreMb <= 180,
        successFeedback: '100% completeness with lean state! Enabling Retract + Side Output captures every ultra-late event without inflating RocksDB RAM.',
        hintFeedback: 'Switch Ultra-Late Policy to Retract + Side Output (or increase Allowed Lateness carefully while staying <= 180 MB).',
      },
    },
    advanced: {
      summary:
        'Sliding windows multiply state-store memory by their overlap factor (size / slide). Pairing a huge 30s Allowed Lateness with Sliding windows causes RocksDB OOM—bound grace tightly and rely on Side Outputs for ultra-late stragglers!',
      codeLines: [
        '# Bound Sliding Window state RAM by tightening Allowed Lateness',
        'agg = (keyed_stream',
        '    .window(SlidingEventTimeWindows.of(Time.seconds(40), Time.seconds(10)))',
        '    .allowed_lateness(Time.seconds(5))       # keeps RocksDB lean!',
        '    .side_output_late_data(late_tag).sum("amount"))',
        '# 100% completeness without multi-GB state explosion',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff State-Store Tuning: On a Sliding Window (>= 40s) with +28s Late Arrivals, 30s Allowed Lateness exploded State MB > 1,100 MB! Hit 100% Completeness (0% Lost) AND bring State MB <= 550 MB.',
        check: (params, sim) =>
          sim.windowType === 1 &&
          sim.windowSizeSec >= 40 &&
          sim.lateEventDelaySec >= 28 &&
          sim.completenessPct === 100 &&
          sim.silentlyLost === 0 &&
          sim.stateStoreMb <= 550,
        successFeedback: 'Rock-solid RocksDB footprint! Lowering Allowed Lateness to 0–5s + routing ultra-late events to Side Output slashes state RAM by >55% with 100% completeness.',
        hintFeedback: 'Keep Sliding Window, Window Size >= 40s & Late Delay >= 28s; enable Retract + Side Output and lower Allowed Lateness to 0–5s.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `overlap = 3; windows = 6; grace_s = 5; win_s = 40`,
    runnableCode: `state_mb = round(windows * overlap * (12 + grace_s * 1.4 + win_s * 0.25), 1)
print({'sliding_state_mb': state_mb, 'bounded': state_mb <= 550})`,
    expectedCheck: 'bounded',
  },
  simulate: simulateWindowsLateData,
};
