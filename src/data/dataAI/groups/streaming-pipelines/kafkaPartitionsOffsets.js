/**
 * Wave 1 · Group 4 · Topic 1: Kafka Topics, Partitions & Offsets
 * (`streaming-pipelines/kafka-partitions-offsets`)
 * Pure-JS deterministic simulator for append-only commit logs, key-hash vs
 * round-robin partitioning, per-entity ordering, and ISR acks durability.
 */

const PART_STRATS = ['Round-Robin (No Key)', 'Key-Hash hash(k) % P'];
const ACKS_MODES = ['acks=0 (Fire & Forget)', 'acks=1 (Leader Only)', 'acks=all (ISR Durable)'];

export function simulateKafkaPartitions(rawParams = {}, tier = 'basic') {
  const numPartitions = Math.max(2, Math.min(6, Math.round(Number(rawParams.numPartitions ?? 4))));
  const partitionStrategy = Math.max(0, Math.min(1, Math.round(Number(rawParams.partitionStrategy ?? 1))));
  const acksMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.acksMode ?? 2))));
  const brokerFail = Math.max(0, Math.min(1, Math.round(Number(rawParams.brokerFail ?? 0))));
  const eventsKps = Math.max(10, Math.min(100, Math.round(Number(rawParams.eventsKps ?? 40))));

  const perEntityOrdered = partitionStrategy === 1;
  const dataLossEvents = brokerFail === 1 ? (acksMode === 0 ? 120 : acksMode === 1 ? 18 : 0) : 0;
  const durable = dataLossEvents === 0;

  // Higher partitions scale throughput linearly; acks=all adds modest ISR replication latency
  const maxCapacityKps = numPartitions * (acksMode === 0 ? 32 : acksMode === 1 ? 24 : 19);
  const saturated = eventsKps > maxCapacityKps;
  const produceLatencyMs = Number(
    ((acksMode === 0 ? 1.2 : acksMode === 1 ? 4.5 : 8.8) + (saturated ? 14.0 : 0)).toFixed(1)
  );

  // Build per-partition offset counts for 3D visualization
  const offsets = Array.from({ length: numPartitions }, (_, p) => {
    const base = Math.max(3, Math.round((eventsKps / numPartitions) * 0.45));
    return Math.min(10, base + (partitionStrategy === 1 && p === 0 ? 2 : 0));
  });

  const steps = [
    {
      index: 0,
      id: 'produce-batch',
      label: `Produce ${eventsKps}k Events/s to Topic`,
      codeLine: 1,
      archNodeId: 'producer',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'produce',
      detail: `Producer batched records at ${eventsKps}k events/sec (${ACKS_MODES[acksMode]}).`,
    },
    {
      index: 1,
      id: 'route-partition',
      label: perEntityOrdered
        ? `Key-Hash: hash(order_id) % ${numPartitions}`
        : `Round-Robin Across ${numPartitions} Partitions (Order Lost!)`,
      codeLine: 2,
      archNodeId: 'partitioner',
      soundEvent: perEntityOrdered ? 'transform' : 'spill',
      activeChannels: perEntityOrdered ? [0, 1] : [0, 1, 4],
      intensity: perEntityOrdered ? 0.78 : 0.9,
      durationMult: 1.0,
      visualPhase: 'route',
      detail: perEntityOrdered
        ? 'All events for the same entity key land on the exact same partition — strict per-key FIFO ordering.'
        : 'ORDERING BUG: Events for order_42 scattered across different partitions and may be consumed out of order!',
    },
    {
      index: 2,
      id: 'append-log',
      label: `Append Sequentially to ${numPartitions} Commit Logs`,
      codeLine: 3,
      archNodeId: 'broker-log',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.76,
      durationMult: 0.95,
      visualPhase: 'append',
      detail: `Sequential O(1) disk appends assigned monotonic offsets (0, 1, 2, …) across ${numPartitions} partition logs.`,
    },
    {
      index: 3,
      id: 'isr-replicate',
      label:
        brokerFail && !durable
          ? `LEADER CRASH! Lost ${dataLossEvents} Unreplicated Events`
          : acksMode === 2
            ? 'ISR Replicated (Zero Data Loss on Failover)'
            : `Replicate Async (${ACKS_MODES[acksMode]})`,
      codeLine: 4,
      archNodeId: 'isr',
      soundEvent: !durable ? 'spill' : 'join',
      activeChannels: !durable ? [1, 2, 4] : [1, 2, 3],
      intensity: !durable ? 0.95 : 0.82,
      durationMult: 1.05,
      visualPhase: 'replicate',
      detail: !durable
        ? `DATA LOSS: Leader broker crashed before followers synced (${dataLossEvents} acknowledged records lost!).`
        : 'In-Sync Replicas (min.insync.replicas=2) confirmed durable commit before ACK.',
    },
    {
      index: 4,
      id: 'commit-emit',
      label: `Capacity ${maxCapacityKps}k/s · Latency ${produceLatencyMs} ms`,
      codeLine: 5,
      archNodeId: 'consumers',
      soundEvent: durable && perEntityOrdered && !saturated ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Ordering: ${perEntityOrdered ? 'STRICT' : 'BROKEN'} · Loss: ${dataLossEvents} · Capacity: ${saturated ? 'SATURATED' : 'HEADROOM'}.`,
    },
  ];

  return {
    numPartitions,
    partitionStrategy,
    strategyName: PART_STRATS[partitionStrategy],
    acksMode,
    acksName: ACKS_MODES[acksMode],
    brokerFail,
    eventsKps,
    maxCapacityKps,
    saturated,
    perEntityOrdered,
    dataLossEvents,
    durable,
    produceLatencyMs,
    offsets,
    audioChannels: ['Producer', 'Partitioner', 'Commit Log', 'ISR Sync', 'Offset Read'],
    metrics: [
      { id: 'order', label: 'Key Order', value: perEntityOrdered ? 'STRICT' : 'BROKEN' },
      { id: 'loss', label: 'Lost Events', value: String(dataLossEvents) },
      { id: 'cap', label: 'Cap k/s', value: `${maxCapacityKps}k/s` },
      { id: 'lat', label: 'Ack ms', value: `${produceLatencyMs} ms` },
      { id: 'health', label: 'Durability', value: durable && perEntityOrdered && !saturated ? 'SAFE' : 'AT RISK' },
    ],
    steps,
  };
}

export const KAFKA_PARTITIONS_TOPIC = {
  id: 'kafka-partitions-offsets',
  groupId: 'streaming-pipelines',
  wave: 1,
  accent: '#10b981',
  codeLang: 'python',
  fallbackTitle: 'Kafka Topics, Partitions & Offsets',
  fallbackSummary:
    'Inspect parallel 3D append-only commit logs with monotonic offsets, compare Key-Hash vs Round-Robin entity ordering, and survive broker leader crashes with acks=all ISR replication.',
  params: [
    {
      id: 'partitionStrategy',
      label: 'Partitioner',
      kind: 'enum',
      options: [
        { value: 0, label: 'Round-Robin (No Key)' },
        { value: 1, label: 'Key-Hash hash(k) % P' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'acksMode',
      label: 'Producer Durability',
      kind: 'enum',
      options: [
        { value: 0, label: 'acks=0 (Fire & Forget)' },
        { value: 1, label: 'acks=1 (Leader Only)' },
        { value: 2, label: 'acks=all (ISR Durable)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 1, advanced: 1 },
    },
    {
      id: 'numPartitions',
      label: 'Topic Partitions',
      kind: 'range',
      min: 2,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 3, advanced: 3 },
    },
    {
      id: 'brokerFail',
      label: 'Broker Fault',
      kind: 'enum',
      options: [
        { value: 0, label: 'Healthy Brokers' },
        { value: 1, label: 'Simulate Leader Crash' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 1 },
    },
    {
      id: 'eventsKps',
      label: 'Traffic (k/s)',
      kind: 'range',
      min: 10,
      max: 100,
      step: 10,
      default: 40,
      tierDefaults: { basic: 40, intermediate: 50, advanced: 90 },
    },
  ],
  architecture: {
    title: 'Kafka Append-Only Partitioned Commit Log & ISR Architecture',
    nodes: [
      { id: 'producer', label: 'Kafka Producer', role: 'Batch records + configure acks=all', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'partitioner', label: 'Key-Hash Router', role: 'Deterministic hash(key) % P ordering', pos: [-1.3, 0.1, 0.45], accent: '#34d399' },
      { id: 'broker-log', label: 'Partition Logs', role: 'Immutable sequential offset segments', pos: [0, -0.2, 0], accent: '#10b981' },
      { id: 'isr', label: 'In-Sync Replicas', role: 'Quorum replication for zero data loss', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'consumers', label: 'Offset Readers', role: 'Independent replayable offset cursors', pos: [2.6, 0.55, 0], accent: '#a78bfa' },
    ],
    edges: [
      ['producer', 'partitioner'],
      ['partitioner', 'broker-log'],
      ['broker-log', 'isr'],
      ['isr', 'consumers'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A Kafka topic is split into immutable, append-only partition logs. Ordering is ONLY guaranteed within a single partition—never globally across partitions—so keyed events use hash(key) % P.',
      codeLines: [
        '# Send order lifecycle events with key=order_id for strict FIFO order',
        'producer.produce(',
        '    topic="orders.events",',
        '    key=order_id.encode("utf-8"),  # routes all order_42 to same partition',
        '    value=json.dumps(payload).encode("utf-8"),',
        ')  # Monotonic offset assigned sequentially inside target partition',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'You publish OrderCreated followed by OrderCancelled for order_42 with key=None (Round-Robin) to a 4-partition topic. What can go wrong?',
        choices: [
          { id: 'order', label: 'The two events land in different partitions, so a consumer can process OrderCancelled BEFORE OrderCreated' },
          { id: 'reject', label: 'Kafka rejects messages without a key' },
          { id: 'slow', label: 'All events automatically merge into Partition 0' },
        ],
        correctChoiceId: 'order',
        successFeedback: 'Spot on! Always pass the entity ID (order_id, user_id) as the partition key whenever per-entity ordering matters.',
        hintFeedback: 'Switch Partitioner to Round-Robin (No Key) and watch Key Order turn BROKEN!',
      },
    },
    intermediate: {
      summary:
        'With acks=1, the broker acknowledges a write as soon as the leader writes to page cache—if that leader crashes before followers replicate, acknowledged events are permanently lost.',
      codeLines: [
        '# Configure durable production Kafka producer (zero lost acks)',
        'conf = {',
        '    "bootstrap.servers": "kafka:9092",',
        '    "acks": "all",                 # wait for all In-Sync Replicas',
        '    "enable.idempotence": True,    # strict ordering + no duplicates',
        '}  # Pair with broker min.insync.replicas = 2',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Ordering & Data Loss: Under Simulate Leader Crash, Round-Robin + acks=1 broke Key Order AND lost 18 events! Achieve Key Order = STRICT and Lost Events = 0.',
        check: (params, sim) =>
          sim.brokerFail === 1 && sim.perEntityOrdered && sim.dataLossEvents === 0,
        successFeedback: 'Zero data loss + strict ordering! Key-Hash routing + acks=all ISR replication survive leader crashes cleanly.',
        hintFeedback: 'Keep Simulate Leader Crash active, switch Partitioner to Key-Hash, and set Producer Durability to acks=all (ISR Durable).',
      },
    },
    advanced: {
      summary:
        'Scaling durable throughput requires matching partition count to peak traffic (with acks=all headroom) BEFORE launch, because changing partition counts later shifts hash(key) % P assignments.',
      codeLines: [
        '# Size topic partitions upfront for peak durable acks=all throughput',
        '# 90k events/s / ~19k durable events/s per partition => >= 5 partitions!',
        'admin.create_topics([NewTopic(',
        '    topic="orders.events", num_partitions=5, replication_factor=3,',
        '    config={"min.insync.replicas": "2", "retention.ms": "604800000"}',
        ')])  # Prevents saturation while preserving stable key-hash routing',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Capacity Planning: At 90k/s Traffic WITH Simulate Leader Crash active, achieve Durability = SAFE (STRICT order, 0 Lost Events, Cap >= 90k/s, Ack ms < 10 ms)!',
        check: (params, sim) =>
          sim.eventsKps >= 90 &&
          sim.brokerFail === 1 &&
          sim.perEntityOrdered &&
          sim.dataLossEvents === 0 &&
          !sim.saturated &&
          sim.produceLatencyMs < 10,
        successFeedback: 'Production-hardened topic! 5–6 partitions + Key-Hash + acks=all absorbs 90k/s cleanly with zero data loss on leader failover.',
        hintFeedback: 'Keep Traffic >= 90k/s and Leader Crash active, set acks=all, Key-Hash, and scale Topic Partitions to 5 or 6.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `keys = ['ord-42', 'ord-42', 'ord-99', 'ord-42']; P = 4`,
    runnableCode: `import hashlib
routed = [(k, int(hashlib.md5(k.encode()).hexdigest(), 16) % P) for k in keys]
print({'routed_partitions': routed, 'ord42_consistent': len({p for k, p in routed if k == 'ord-42'}) == 1})`,
    expectedCheck: 'ord42_consistent',
  },
  simulate: simulateKafkaPartitions,
};
