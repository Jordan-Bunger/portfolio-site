/**
 * Wave 1 · Group 4 · Topic 2: Consumer Groups & Rebalancing
 * (`streaming-pipelines/consumer-groups-rebalancing`)
 * Pure-JS deterministic simulator for 1-consumer-per-partition ownership,
 * idle excess consumers, consumer lag/backpressure, and Eager vs Cooperative Sticky rebalancing.
 */

const REBAL_MODES = ['Eager (Stop-the-World)', 'Cooperative Sticky'];

export function simulateConsumerGroups(rawParams = {}, tier = 'basic') {
  const numPartitions = Math.max(4, Math.min(8, Math.round(Number(rawParams.numPartitions ?? 6))));
  const numConsumers = Math.max(1, Math.min(10, Math.round(Number(rawParams.numConsumers ?? 4))));
  const rebalanceProto = Math.max(0, Math.min(1, Math.round(Number(rawParams.rebalanceProto ?? 1))));
  const incomingKps = Math.max(20, Math.min(120, Math.round(Number(rawParams.incomingKps ?? 60))));
  const perConsumerKps = Math.max(10, Math.min(30, Math.round(Number(rawParams.perConsumerKps ?? 15))));

  // Hard Kafka invariant: at most 1 consumer in a group can read a given partition!
  const activeConsumers = Math.min(numPartitions, numConsumers);
  const idleConsumers = Math.max(0, numConsumers - numPartitions);

  const groupCapacityKps = activeConsumers * perConsumerKps;
  const lagPerSecKps = Math.max(0, incomingKps - groupCapacityKps);
  const isLagging = lagPerSecKps > 0;

  // Rebalance pause impact during rolling deploy or pod scale-out
  const stopWorldMs = rebalanceProto === 0 ? Math.round(480 + numPartitions * 95 + numConsumers * 40) : 0;
  const revokedPartitions = rebalanceProto === 0 ? numPartitions : Math.max(1, Math.ceil(numPartitions / Math.max(2, activeConsumers)));

  // Build deterministic partition -> consumer assignment map
  const assignments = Array.from({ length: numPartitions }, (_, p) => p % activeConsumers);

  const steps = [
    {
      index: 0,
      id: 'join-group',
      label: `${numConsumers} Consumers Join Group (${numPartitions} Partitions)`,
      codeLine: 1,
      archNodeId: 'coordinator',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.64,
      durationMult: 0.9,
      visualPhase: 'join',
      detail: `Group Coordinator registered ${numConsumers} members for ${numPartitions} topic partitions.`,
    },
    {
      index: 1,
      id: 'rebalance-protocol',
      label:
        rebalanceProto === 0
          ? `Eager Rebalance: Stop-the-World (${stopWorldMs} ms)`
          : `Cooperative Sticky: Zero Global Pause (${revokedPartitions} Moved)`,
      codeLine: 2,
      archNodeId: 'rebalance',
      soundEvent: rebalanceProto === 0 ? 'spill' : 'transform',
      activeChannels: rebalanceProto === 0 ? [0, 1, 4] : [0, 1],
      intensity: rebalanceProto === 0 ? 0.92 : 0.78,
      durationMult: 1.05,
      visualPhase: 'rebalance',
      detail:
        rebalanceProto === 0
          ? `Revoked ALL ${numPartitions} partitions simultaneously, halting consumption for ${stopWorldMs} ms!`
          : `Kept ${numPartitions - revokedPartitions} partitions streaming live; incrementally migrated only ${revokedPartitions}.`,
    },
    {
      index: 2,
      id: 'assign-ownership',
      label:
        idleConsumers > 0
          ? `${activeConsumers} Active · ${idleConsumers} IDLE Standby Consumers!`
          : `Balanced Ownership: ${activeConsumers} Active Consumers`,
      codeLine: 3,
      archNodeId: 'workers',
      soundEvent: idleConsumers > 0 ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'assign',
      detail:
        idleConsumers > 0
          ? `OVER-PROVISIONED: ${idleConsumers} consumer(s) sit 100% idle because consumers (${numConsumers}) > partitions (${numPartitions})!`
          : `Each active consumer owns ~${(numPartitions / activeConsumers).toFixed(1)} exclusive partition(s).`,
    },
    {
      index: 3,
      id: 'measure-lag',
      label: isLagging ? `GROWING LAG: +${lagPerSecKps}k/s Backlog!` : `Zero Lag (${groupCapacityKps}k/s >= ${incomingKps}k/s)`,
      codeLine: 4,
      archNodeId: 'lag-mon',
      soundEvent: isLagging ? 'spill' : 'join',
      activeChannels: isLagging ? [1, 2, 4] : [1, 2, 3],
      intensity: isLagging ? 0.94 : 0.8,
      durationMult: 1.05,
      visualPhase: 'lag',
      detail: isLagging
        ? `BACKPRESSURE: Group capacity (${groupCapacityKps}k/s) trails traffic (${incomingKps}k/s) by ${lagPerSecKps}k/s!`
        : `Consumption keeps pace at head offset with ${groupCapacityKps - incomingKps}k/s spare headroom.`,
    },
    {
      index: 4,
      id: 'commit-offsets',
      label: `Commit Offsets · Status: ${!isLagging && stopWorldMs === 0 && idleConsumers === 0 ? 'OPTIMAL' : 'DEGRADED'}`,
      codeLine: 5,
      archNodeId: 'offsets',
      soundEvent: !isLagging && stopWorldMs === 0 && idleConsumers === 0 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Active ${activeConsumers} · Idle ${idleConsumers} · Pause ${stopWorldMs} ms · Lag +${lagPerSecKps}k/s.`,
    },
  ];

  return {
    numPartitions,
    numConsumers,
    rebalanceProto,
    rebalanceName: REBAL_MODES[rebalanceProto],
    incomingKps,
    perConsumerKps,
    activeConsumers,
    idleConsumers,
    groupCapacityKps,
    lagPerSecKps,
    isLagging,
    stopWorldMs,
    revokedPartitions,
    assignments,
    audioChannels: ['Group Join', 'Rebalance', 'Ownership', 'Lag Check', 'Offset Commit'],
    metrics: [
      { id: 'active', label: 'Active/Idle', value: `${activeConsumers} / ${idleConsumers}` },
      { id: 'cap', label: 'Group k/s', value: `${groupCapacityKps}k/s` },
      { id: 'lag', label: 'Lag Growth', value: isLagging ? `+${lagPerSecKps}k/s` : '0 (Caught Up)' },
      { id: 'pause', label: 'Rebal Pause', value: `${stopWorldMs} ms` },
      { id: 'health', label: 'Health', value: !isLagging && stopWorldMs === 0 && idleConsumers === 0 ? 'OPTIMAL' : 'DEGRADED' },
    ],
    steps,
  };
}

export const CONSUMER_GROUPS_TOPIC = {
  id: 'consumer-groups-rebalancing',
  groupId: 'streaming-pipelines',
  wave: 1,
  accent: '#10b981',
  codeLang: 'python',
  fallbackTitle: 'Consumer Groups & Rebalancing',
  fallbackSummary:
    'Map exclusive partition ownership to consumer workers in 3D, spot why scaling consumers past partition count creates idle pods, and eliminate stop-the-world pauses with Cooperative Sticky rebalancing.',
  params: [
    {
      id: 'rebalanceProto',
      label: 'Rebalance Protocol',
      kind: 'enum',
      options: [
        { value: 0, label: 'Eager (Stop-the-World)' },
        { value: 1, label: 'Cooperative Sticky' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'numPartitions',
      label: 'Topic Partitions',
      kind: 'range',
      min: 4,
      max: 8,
      step: 1,
      default: 6,
      tierDefaults: { basic: 6, intermediate: 4, advanced: 5 },
    },
    {
      id: 'numConsumers',
      label: 'Group Consumers',
      kind: 'range',
      min: 1,
      max: 10,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 8, advanced: 4 },
    },
    {
      id: 'incomingKps',
      label: 'Incoming Rate (k/s)',
      kind: 'range',
      min: 20,
      max: 120,
      step: 10,
      default: 60,
      tierDefaults: { basic: 60, intermediate: 60, advanced: 100 },
    },
    {
      id: 'perConsumerKps',
      label: 'Consumer Cap (k/s)',
      kind: 'range',
      min: 10,
      max: 30,
      step: 5,
      default: 15,
      tierDefaults: { basic: 15, intermediate: 15, advanced: 15 },
    },
  ],
  architecture: {
    title: 'Kafka Consumer Group Coordinator & Cooperative Sticky Assignment',
    nodes: [
      { id: 'coordinator', label: 'Group Coordinator', role: 'Heartbeats & member generation epochs', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'rebalance', label: 'Sticky Assignor', role: 'Incremental cooperative partition handoff', pos: [-1.3, 0.1, 0.45], accent: '#34d399' },
      { id: 'workers', label: 'Consumer Instances', role: 'Exclusive 1-consumer-per-partition lock', pos: [0, -0.2, 0], accent: '#10b981' },
      { id: 'lag-mon', label: 'Lag & Backpressure', role: 'Track latest_offset - committed_offset', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'offsets', label: '__consumer_offsets', role: 'Durable group checkpoint topic', pos: [2.6, 0.55, 0], accent: '#a78bfa' },
    ],
    edges: [
      ['coordinator', 'rebalance'],
      ['rebalance', 'workers'],
      ['workers', 'lag-mon'],
      ['lag-mon', 'offsets'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Within a Consumer Group, each partition is owned by AT MOST one consumer at a time to preserve per-partition order. Adding more consumers than partitions leaves extra consumers completely idle.',
      codeLines: [
        '# Join consumer group with Cooperative Sticky rebalancing',
        'consumer = Consumer({',
        '    "group.id": "fraud-scorer-v2",',
        '    "partition.assignment.strategy": "cooperative-sticky",',
        '    "enable.auto.commit": False,  # commit only after safe processing',
        '})',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Your topic has 4 partitions and is falling behind on lag. You scale your Kubernetes Consumer Group from 4 pods up to 8 pods. How much throughput do you gain?',
        choices: [
          { id: 'none', label: 'Zero extra throughput — the 4 extra consumers sit completely idle because Kafka enforces max 1 consumer per partition per group' },
          { id: 'double', label: 'Throughput doubles immediately because Kafka splits each partition in half' },
          { id: 'crash', label: 'The consumer group crashes with a partition lock exception' },
        ],
        correctChoiceId: 'none',
        successFeedback: 'Spot on! Partition count is the hard ceiling on consumer-group parallelism—to scale further you must increase partitions or speed up per-consumer processing.',
        hintFeedback: 'Set Topic Partitions = 4 and Group Consumers = 8 and check Active/Idle in the HUD!',
      },
    },
    intermediate: {
      summary:
        'Classic Eager rebalancing revokes EVERY partition across the whole group during a pod restart, causing stop-the-world lag spikes. Cooperative Sticky only moves the minimal affected partitions.',
      codeLines: [
        '# Cooperative Sticky eliminates global stop-the-world pauses on deploys',
        'conf["partition.assignment.strategy"] = "cooperative-sticky"',
        'conf["group.instance.id"] = f"pod-{hostname}"  # static membership!',
        'conf["session.timeout.ms"] = 45000  # absorbs quick rolling restarts',
        '# Unaffected partitions keep streaming with 0 ms global stall',
        'consumer.subscribe(["payments.events"])',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Wasted Pods & Stop-the-World Pauses: 8 consumers on 4 partitions wastes 4 idle pods AND Eager rebalancing stalls for ~1,180 ms! Achieve 0 Idle, 0 ms Rebal Pause, and 0 Lag.',
        check: (params, sim) =>
          sim.incomingKps >= 60 &&
          sim.idleConsumers === 0 &&
          sim.stopWorldMs === 0 &&
          !sim.isLagging,
        successFeedback: 'Clean group scaling! Cooperative Sticky eliminates the 1,180 ms global pause, and matching consumers to partitions cuts 4 wasted idle pods.',
        hintFeedback: 'Switch to Cooperative Sticky and match Group Consumers to Topic Partitions (e.g. 4 & 4 with Cap 15k/s >= 60k/s).',
      },
    },
    advanced: {
      summary:
        'When peak traffic reaches 100k/s and each consumer handles 15k/s, you MUST scale BOTH Topic Partitions (>= 7) and Group Consumers (>= 7) together under Cooperative Sticky to drain lag without idle waste.',
      codeLines: [
        '# Co-scale partitions + consumers to absorb 100k/s with zero lag & zero waste',
        'required_workers = math.ceil(peak_kps / per_consumer_kps)  # ceil(100/15) = 7',
        '# 1) Expand topic to >= 7 partitions',
        '# 2) Scale K8s HPA consumer replicas to exact 7 (0 idle pods)',
        '# 3) Enable cooperative-sticky for 0 ms rolling-deploy pauses',
        'print(f"Target partitions=consumers={required_workers}")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Autoscaling Challenge: At 100k/s Incoming Rate and 15k/s Consumer Cap, achieve Health = OPTIMAL (0 Lag Growth, 0 Idle consumers, 0 ms Rebal Pause)!',
        check: (params, sim) =>
          sim.incomingKps >= 100 &&
          sim.perConsumerKps <= 15 &&
          !sim.isLagging &&
          sim.idleConsumers === 0 &&
          sim.stopWorldMs === 0,
        successFeedback: 'Zero lag, zero waste, zero pause! Scaling both partitions and consumers to 7–8 with Cooperative Sticky absorbs 100k/s effortlessly.',
        hintFeedback: 'Keep Incoming Rate >= 100 and Consumer Cap <= 15; enable Cooperative Sticky and set BOTH Topic Partitions and Group Consumers to 7 or 8.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `partitions = 7; consumers = 7; rate_kps = 100; cap_each = 15`,
    runnableCode: `active = min(partitions, consumers)
idle = max(0, consumers - partitions)
lag_growth = max(0, rate_kps - active * cap_each)
print({'active': active, 'idle': idle, 'lag_growth_kps': lag_growth})`,
    expectedCheck: 'lag_growth_kps',
  },
  simulate: simulateConsumerGroups,
};
