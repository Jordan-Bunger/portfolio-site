/**
 * Wave 1 · Group 4 · Topic 5: Exactly-Once & Idempotent Producers
 * (`streaming-pipelines/exactly-once-idempotence`)
 * Pure-JS deterministic simulator for Producer PID+Seq idempotence,
 * 2PC Kafka Transactions + read_committed isolation, and idempotent sink upserts.
 */

export function simulateExactlyOnce(rawParams = {}, tier = 'basic') {
  const idempotentProducer = Math.max(0, Math.min(1, Math.round(Number(rawParams.idempotentProducer ?? 1))));
  const transactionsOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.transactionsOn ?? 1))));
  const readCommitted = Math.max(0, Math.min(1, Math.round(Number(rawParams.readCommitted ?? 1))));
  const idempotentSink = Math.max(0, Math.min(1, Math.round(Number(rawParams.idempotentSink ?? 1))));
  const retryStorm = Math.max(0, Math.min(1, Math.round(Number(rawParams.retryStorm ?? 1))));

  const baseEvents = 100;
  const brokerDupes = retryStorm && !idempotentProducer ? 14 : 0;
  const dirtyAbortedReads = retryStorm && transactionsOn && !readCommitted ? 6 : 0;
  const sinkDupes = retryStorm && !idempotentSink ? 9 : 0;
  const totalDuplicates = brokerDupes + sinkDupes;

  const commitOverheadMs = Number(
    (3.2 + (idempotentProducer ? 0.6 : 0) + (transactionsOn ? 4.8 : 0) + (idempotentSink ? 1.4 : 0)).toFixed(1)
  );

  let semanticsLabel = 'AT-LEAST-ONCE';
  if (idempotentProducer && transactionsOn && readCommitted && idempotentSink) {
    semanticsLabel = 'E2E-EOS';
  } else if (idempotentProducer && transactionsOn && readCommitted) {
    semanticsLabel = 'KAFKA-EOS';
  }

  const isExact = totalDuplicates === 0 && dirtyAbortedReads === 0 && semanticsLabel === 'E2E-EOS';

  const steps = [
    {
      index: 0,
      id: 'assign-pid-seq',
      label: idempotentProducer ? 'Stamp Producer PID + Monotonic Seq#' : 'No Sequence Guard (Retry Duplicates!)',
      codeLine: 1,
      archNodeId: 'producer',
      soundEvent: idempotentProducer ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: idempotentProducer ? 0.68 : 0.9,
      durationMult: 0.9,
      visualPhase: 'produce',
      detail: idempotentProducer
        ? 'Broker deduplicates retried batches in O(1) using (ProducerID, SequenceNumber).'
        : `RETRY DUPLICATES: ${brokerDupes} retried batches appended twice into the broker log!`,
    },
    {
      index: 1,
      id: 'two-phase-commit',
      label: transactionsOn ? '2PC Transaction Coordinator Atomic Commit' : 'Non-Transactional Offset & Output Writes',
      codeLine: 2,
      archNodeId: 'tx-coord',
      soundEvent: transactionsOn ? 'transform' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'tx',
      detail: transactionsOn
        ? 'Atomically linked consumer input offsets and produced output records via a single 2PC COMMIT marker.'
        : 'Crash between output write and offset commit causes downstream replay duplicates.',
    },
    {
      index: 2,
      id: 'isolation-read',
      label: readCommitted ? 'Consumer: isolation.level=read_committed' : 'Consumer: read_uncommitted (Dirty Reads!)',
      codeLine: 3,
      archNodeId: 'consumer',
      soundEvent: dirtyAbortedReads > 0 ? 'spill' : 'index',
      activeChannels: dirtyAbortedReads > 0 ? [1, 2, 4] : [1, 2],
      intensity: dirtyAbortedReads > 0 ? 0.92 : 0.78,
      durationMult: 1.0,
      visualPhase: 'read',
      detail:
        dirtyAbortedReads > 0
          ? `DIRTY READS: Consumer saw ${dirtyAbortedReads} aborted transactional records because read_committed is OFF!`
          : 'Consumer skips all aborted transactional segments cleanly.',
    },
    {
      index: 3,
      id: 'sink-upsert',
      label: idempotentSink ? 'External Sink: Idempotent Keyed UPSERT' : 'External Sink: Blind INSERT (Double-Charge!)',
      codeLine: 4,
      archNodeId: 'sink',
      soundEvent: sinkDupes > 0 ? 'spill' : 'join',
      activeChannels: sinkDupes > 0 ? [1, 2, 4] : [1, 2, 3],
      intensity: sinkDupes > 0 ? 0.94 : 0.82,
      durationMult: 1.05,
      visualPhase: 'sink',
      detail:
        sinkDupes > 0
          ? `SINK DOUBLE-WRITE: ${sinkDupes} duplicate rows inserted into Postgres/Warehouse on consumer restart!`
          : 'Deterministic idempotency_key UPSERT guarantees exact single effect even across sink retries.',
    },
    {
      index: 4,
      id: 'verify-eos',
      label: `Semantics: ${semanticsLabel} · Dupes ${totalDuplicates}`,
      codeLine: 5,
      archNodeId: 'sink',
      soundEvent: isExact ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Final rows: ${baseEvents + totalDuplicates} (Expected ${baseEvents}) · Dirty Reads: ${dirtyAbortedReads} · Overhead ${commitOverheadMs} ms.`,
    },
  ];

  return {
    idempotentProducer,
    transactionsOn,
    readCommitted,
    idempotentSink,
    retryStorm,
    baseEvents,
    brokerDupes,
    dirtyAbortedReads,
    sinkDupes,
    totalDuplicates,
    commitOverheadMs,
    semanticsLabel,
    isExact,
    audioChannels: ['PID+Seq', '2PC Coord', 'Isolation', 'Sink Upsert', 'EOS Audit'],
    metrics: [
      { id: 'sem', label: 'Guarantee', value: semanticsLabel },
      { id: 'dupes', label: 'Duplicates', value: String(totalDuplicates) },
      { id: 'dirty', label: 'Dirty Reads', value: String(dirtyAbortedReads) },
      { id: 'lat', label: 'Commit ms', value: `${commitOverheadMs} ms` },
      { id: 'exact', label: 'End-to-End', value: isExact ? 'EXACT' : 'LEAKING' },
    ],
    steps,
  };
}

export const EXACTLY_ONCE_TOPIC = {
  id: 'exactly-once-idempotence',
  groupId: 'streaming-pipelines',
  wave: 1,
  accent: '#10b981',
  codeLang: 'python',
  fallbackTitle: 'Exactly-Once & Idempotent Producers',
  fallbackSummary:
    'Fire a 3D network retry storm through a transactional streaming pipeline and activate PID+Sequence idempotence, 2PC transactions, read_committed isolation, and idempotent sink UPSERTs.',
  params: [
    {
      id: 'idempotentProducer',
      label: 'Producer PID+Seq',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Retry Dupes)' },
        { value: 1, label: 'enable.idempotence=True' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'transactionsOn',
      label: '2PC Transactions',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled' },
        { value: 1, label: 'Transactional 2PC' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'readCommitted',
      label: 'Consumer Isolation',
      kind: 'enum',
      options: [
        { value: 0, label: 'read_uncommitted (Dirty!)' },
        { value: 1, label: 'read_committed (Safe)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'idempotentSink',
      label: 'External Sink Write',
      kind: 'enum',
      options: [
        { value: 0, label: 'Blind INSERT (Dupes!)' },
        { value: 1, label: 'Idempotent UPSERT Key' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'retryStorm',
      label: 'Network Fault',
      kind: 'enum',
      options: [
        { value: 0, label: 'Calm Network' },
        { value: 1, label: 'Active Retry Storm' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'End-to-End Exactly-Once Semantics (PID+Seq + 2PC + Idempotent Sink)',
    nodes: [
      { id: 'producer', label: 'Idempotent Producer', role: 'Monotonic (PID, Seq#) dedupe shield', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'tx-coord', label: '2PC TX Coordinator', role: 'Atomic output + offset commit markers', pos: [-1.2, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'consumer', label: 'Read-Committed Reader', role: 'Filter out aborted transactional batches', pos: [0.3, -0.2, 0], accent: '#10b981' },
      { id: 'sink', label: 'Idempotent Sink DB', role: 'UPSERT ON CONFLICT (event_id) DO NOTHING', pos: [2.4, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['producer', 'tx-coord'],
      ['tx-coord', 'consumer'],
      ['consumer', 'sink'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'True "exactly-once delivery" is impossible over unreliable networks—instead, distributed systems achieve Effectively-Once processing by combining idempotent retries, atomic transactions, and deduplicating sinks.',
      codeLines: [
        '# Kafka Idempotent + Transactional Produce-Transform-Consume loop',
        'producer.begin_transaction()',
        'producer.produce("ledger.out", key=k, value=v)',
        'producer.send_offsets_to_transaction(offsets, group_metadata)',
        'producer.commit_transaction()  # Atomic output + offset commit!',
        '# Consumer sets isolation.level = "read_committed"',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does enable.idempotence=True prevent a Kafka broker from storing duplicate records when a producer retries after a lost ACK?',
        choices: [
          { id: 'seq', label: 'The broker tracks each producer’s (PID, SequenceNumber) per partition and silently drops any retry whose sequence number was already committed' },
          { id: 'hash', label: 'Kafka scans the entire 7-day topic log comparing payload SHA-256 hashes' },
          { id: 'tcp', label: 'TCP guarantees packets are never retried across broker restarts' },
        ],
        correctChoiceId: 'seq',
        successFeedback: 'Spot on! Per-partition (PID, Seq#) state takes just a few bytes in broker memory and makes producer retries O(1) idempotent.',
        hintFeedback: 'Toggle Producer PID+Seq during Active Retry Storm and watch Duplicates drop from 14 to 0!',
      },
    },
    intermediate: {
      summary:
        'Inside a Kafka-to-Kafka stream processor, 2PC Transactions tie the produced output records and the consumed input offsets into one atomic commit so crashes never replay already-emitted results.',
      codeLines: [
        '# Enable both idempotence AND transactional_id for atomic stream apps',
        'producer = Producer({',
        '    "transactional.id": "payments-enricher-p0",',
        '    "enable.idempotence": True,',
        '    "acks": "all",',
        '})',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Retry Storm Duplicates: 14 duplicate records entered the broker log! Enable Producer PID+Seq and 2PC Transactions to achieve End-to-End = EXACT (0 Duplicates, 0 Dirty Reads).',
        check: (params, sim) =>
          sim.retryStorm === 1 && sim.totalDuplicates === 0 && sim.dirtyAbortedReads === 0 && sim.isExact,
        successFeedback: 'Zero duplicates under retry storm! PID+Seq + 2PC Transactions lock down the streaming backbone cleanly.',
        hintFeedback: 'Keep Active Retry Storm ON, then enable Producer PID+Seq and Transactional 2PC.',
      },
    },
    advanced: {
      summary:
        'Kafka EOS alone stops at Kafka’s boundary! Forgetting isolation.level=read_committed leaks aborted records, and writing to an external Postgres/Snowflake sink without an idempotent UPSERT key still double-charges on crash!',
      codeLines: [
        '# Complete End-to-End EOS across Kafka -> External Warehouse Sink',
        'consumer_conf["isolation.level"] = "read_committed"',
        '# External Sink SQL (Postgres / Iceberg / Snowflake MERGE):',
        'INSERT INTO ledger(event_id, account_id, delta_usd)',
        'VALUES (%s, %s, %s)',
        'ON CONFLICT (event_id) DO NOTHING;  -- Idempotent Sink Guard!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff E2E-EOS Audit: Even with Kafka PID+Seq + 2PC enabled, consumers suffer 6 Dirty Reads AND the external sink has 9 Double-Charges! Achieve Guarantee = E2E-EOS (0 Duplicates, 0 Dirty Reads, EXACT).',
        check: (params, sim) =>
          sim.retryStorm === 1 &&
          sim.semanticsLabel === 'E2E-EOS' &&
          sim.totalDuplicates === 0 &&
          sim.dirtyAbortedReads === 0 &&
          sim.isExact,
        successFeedback: 'Full End-to-End Exactly-Once verified! read_committed + Idempotent UPSERT seals both the consumer and external database boundaries.',
        hintFeedback: 'Keep Active Retry Storm ON, switch Consumer Isolation to read_committed, and switch External Sink Write to Idempotent UPSERT Key.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `incoming = [(1, 100), (2, 200), (2, 200), (3, 50), (1, 100)]`,
    runnableCode: `sink = {}
for event_id, amount in incoming:
    if event_id not in sink:  # Idempotent UPSERT / ON CONFLICT DO NOTHING
        sink[event_id] = amount
print({'unique_events': len(sink), 'exact_total': sum(sink.values())})`,
    expectedCheck: 'exact_total',
  },
  simulate: simulateExactlyOnce,
};
