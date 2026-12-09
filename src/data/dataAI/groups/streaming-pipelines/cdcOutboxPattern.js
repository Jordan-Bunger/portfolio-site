/**
 * Wave 1 · Group 4 · Topic 6: Change Data Capture & Outbox
 * (`streaming-pipelines/cdc-outbox-pattern`)
 * Pure-JS deterministic simulator contrasting unsafe App Dual-Writes,
 * Polling updated_at CDC, and Transactional Outbox + WAL Log-Based CDC (Debezium).
 */

const CDC_PATTERNS = [
  'App Dual-Write (Unsafe!)',
  'Polling updated_at CDC',
  'Outbox + WAL CDC (Debezium)',
];

export function simulateCdcOutbox(rawParams = {}, tier = 'basic') {
  const cdcPattern = Math.max(0, Math.min(2, Math.round(Number(rawParams.cdcPattern ?? 2))));
  const appCrashPct = Math.max(0, Math.min(15, Math.round(Number(rawParams.appCrashPct ?? 6))));
  const deleteOpsPct = Math.max(0, Math.min(25, Math.round(Number(rawParams.deleteOpsPct ?? 10))));
  const txPerSec = Math.max(500, Math.min(5000, Math.round(Number(rawParams.txPerSec ?? 2000))));

  // Dual-write crashes between DB commit and Kafka send lose/ghost events!
  const lostOrGhostEvents = cdcPattern === 0 ? Math.round((txPerSec * appCrashPct) / 1000) : 0;
  // Polling updated_at cannot see hard DELETE rows and hammers OLTP primary CPU!
  const missedDeletes = cdcPattern === 1 ? Math.round((txPerSec * deleteOpsPct) / 1000) : 0;
  const dbReadLoadPct =
    cdcPattern === 0
      ? 4
      : cdcPattern === 1
        ? Math.min(85, Math.round(18 + txPerSec * 0.011))
        : 3; // WAL tailing reads sequential binlog/WAL with ~3% overhead!

  const cdcLatencyMs =
    cdcPattern === 0 ? 15 : cdcPattern === 1 ? 15000 : 85; // 15s poll interval vs 85ms WAL tailing

  const atomicConsistent = lostOrGhostEvents === 0 && missedDeletes === 0 && dbReadLoadPct <= 10;

  const steps = [
    {
      index: 0,
      id: 'oltp-tx',
      label:
        cdcPattern === 2
          ? 'ACID TX: Write Orders + Outbox Row Together'
          : `OLTP TX: Commit Business Table (${txPerSec} tx/s)`,
      codeLine: 1,
      archNodeId: 'oltp-db',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'tx',
      detail:
        cdcPattern === 2
          ? 'Single Postgres/MySQL ACID transaction atomically committed business state AND outbox event.'
          : `Committed ${txPerSec} tx/s to primary OLTP database.`,
    },
    {
      index: 1,
      id: 'capture-change',
      label:
        cdcPattern === 0
          ? `Dual-Write Split-Brain (${lostOrGhostEvents} Lost/Ghost!)`
          : cdcPattern === 1
            ? `SELECT * WHERE updated_at > ? (${dbReadLoadPct}% DB Load)`
            : 'Tail Sequential WAL / Binlog (3% DB Load)',
      codeLine: 2,
      archNodeId: 'wal-cdc',
      soundEvent: cdcPattern === 2 ? 'transform' : 'spill',
      activeChannels: cdcPattern === 2 ? [0, 1] : [0, 1, 4],
      intensity: cdcPattern === 2 ? 0.78 : 0.92,
      durationMult: 1.05,
      visualPhase: 'capture',
      detail:
        cdcPattern === 0
          ? `SPLIT-BRAIN: ${appCrashPct}% app crash window between DB commit & Kafka publish lost ${lostOrGhostEvents} events!`
          : cdcPattern === 1
            ? `Polling hammered primary DB (${dbReadLoadPct}% load) and silently missed ${missedDeletes} hard DELETEs!`
            : 'Debezium tailed immutable WAL stream sequentially — 0 polling queries, 100% deletes captured.',
    },
    {
      index: 2,
      id: 'publish-topic',
      label: `Stream Changes to Kafka (${cdcLatencyMs} ms)`,
      codeLine: 3,
      archNodeId: 'kafka-bus',
      soundEvent: cdcLatencyMs > 1000 ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'stream',
      detail: `Delivered ordered change events with ${cdcLatencyMs} ms end-to-end capture latency.`,
    },
    {
      index: 3,
      id: 'update-views',
      label: 'Materialize Search, Lakehouse & Feature Views',
      codeLine: 4,
      archNodeId: 'mat-views',
      soundEvent: atomicConsistent ? 'join' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'materialize',
      detail: atomicConsistent
        ? 'Downstream lakehouse, search index, and ML feature store stay 100% consistent with OLTP.'
        : 'Downstream materialized views drifted from source-of-truth OLTP!',
    },
    {
      index: 4,
      id: 'emit-audit',
      label: `Consistency: ${atomicConsistent ? 'ATOMIC SAFE' : 'DRIFTED!'}`,
      codeLine: 5,
      archNodeId: 'mat-views',
      soundEvent: atomicConsistent ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Lost ${lostOrGhostEvents} · Missed Deletes ${missedDeletes} · DB Load ${dbReadLoadPct}% · Latency ${cdcLatencyMs} ms.`,
    },
  ];

  return {
    cdcPattern,
    patternName: CDC_PATTERNS[cdcPattern],
    appCrashPct,
    deleteOpsPct,
    txPerSec,
    lostOrGhostEvents,
    missedDeletes,
    dbReadLoadPct,
    cdcLatencyMs,
    atomicConsistent,
    audioChannels: ['OLTP ACID', 'WAL/Outbox', 'Kafka Bus', 'Mat Views', 'Consistency'],
    metrics: [
      { id: 'mode', label: 'CDC Pattern', value: cdcPattern === 0 ? 'Dual-Write' : cdcPattern === 1 ? 'Polling' : 'Outbox+WAL' },
      { id: 'lost', label: 'Lost/Ghost', value: String(lostOrGhostEvents) },
      { id: 'del', label: 'Miss Deletes', value: String(missedDeletes) },
      { id: 'load', label: 'DB Load', value: `${dbReadLoadPct}%` },
      { id: 'status', label: 'Sync', value: atomicConsistent ? 'ATOMIC' : 'DRIFTED' },
    ],
    steps,
  };
}

export const CDC_OUTBOX_TOPIC = {
  id: 'cdc-outbox-pattern',
  groupId: 'streaming-pipelines',
  wave: 1,
  accent: '#10b981',
  codeLang: 'sql',
  fallbackTitle: 'Change Data Capture & Outbox',
  fallbackSummary:
    'Inspect a 3D OLTP Engine + Transactional Outbox + unrolling WAL Tape (Debezium), expose why application dual-writes split-brain on crashes, and capture hard DELETEs at 3% DB load.',
  params: [
    {
      id: 'cdcPattern',
      label: 'Capture Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'App Dual-Write (Unsafe!)' },
        { value: 1, label: 'Polling updated_at CDC' },
        { value: 2, label: 'Outbox + WAL CDC (Debezium)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'appCrashPct',
      label: 'App Crash Window %',
      kind: 'range',
      min: 0,
      max: 15,
      step: 3,
      default: 6,
      tierDefaults: { basic: 6, intermediate: 9, advanced: 6 },
    },
    {
      id: 'deleteOpsPct',
      label: 'Hard DELETE %',
      kind: 'range',
      min: 0,
      max: 25,
      step: 5,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 10, advanced: 20 },
    },
    {
      id: 'txPerSec',
      label: 'OLTP Write tx/s',
      kind: 'range',
      min: 500,
      max: 5000,
      step: 500,
      default: 2000,
      tierDefaults: { basic: 2000, intermediate: 2500, advanced: 4500 },
    },
  ],
  architecture: {
    title: 'Transactional Outbox & WAL Log-Based CDC (Debezium) Pipeline',
    nodes: [
      { id: 'oltp-db', label: 'Primary OLTP + Outbox', role: 'Single ACID commit (orders + outbox)', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'wal-cdc', label: 'WAL / Debezium Tailer', role: 'Zero-query sequential log capture', pos: [-1.1, -0.1, 0.45], accent: '#10b981' },
      { id: 'kafka-bus', label: 'Kafka Event Bus', role: 'Ordered domain events + tombstones', pos: [0.6, 0.2, -0.35], accent: '#fbbf24' },
      { id: 'mat-views', label: 'Materialized Views', role: 'Lakehouse, Search & Feature Store sync', pos: [2.5, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['oltp-db', 'wal-cdc'],
      ['wal-cdc', 'kafka-bus'],
      ['kafka-bus', 'mat-views'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Writing to Postgres and then calling kafka.send() in application code is a Dual-Write bug: if the service crashes between the two calls, the database and downstream event bus permanently diverge.',
      codeLines: [
        '-- Transactional Outbox: commit order + event in ONE ACID transaction!',
        'BEGIN;',
        '  INSERT INTO orders(id, cust_id, total_usd) VALUES (42, 7, 199.00);',
        '  INSERT INTO outbox_events(agg_id, event_type, payload)',
        '  VALUES (42, \'OrderCreated\', \'{"order_id":42,"total":199.00}\');',
        'COMMIT;  -- Debezium tails Postgres WAL -> Kafka atomically!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does the Transactional Outbox pattern eliminate the Dual-Write problem without needing slow distributed XA 2PC between Postgres and Kafka?',
        choices: [
          { id: 'atomic', label: 'Both the business row and the outbox event commit inside ONE local Postgres ACID transaction, and a WAL CDC connector reliably streams committed outbox rows to Kafka' },
          { id: 'retry', label: 'Kafka automatically rolls back committed Postgres transactions' },
          { id: 'poll', label: 'Outbox turns off ACID durability in Postgres' },
        ],
        correctChoiceId: 'atomic',
        successFeedback: 'Spot on! Local single-database ACID + asynchronous WAL tailing is the gold standard for reliable microservice & lakehouse event publishing.',
        hintFeedback: 'Compare Lost/Ghost events between App Dual-Write and Outbox + WAL CDC!',
      },
    },
    intermediate: {
      summary:
        'Application dual-writes lose events on pod crashes, while polling SELECT * WHERE updated_at > ? misses hard DELETEs and overloads primary OLTP CPUs. WAL log-based CDC solves both.',
      codeLines: [
        '-- Enable Postgres logical replication slot for Debezium WAL CDC',
        'ALTER SYSTEM SET wal_level = logical;',
        'CREATE PUBLICATION lakehouse_pub FOR TABLE outbox_events, orders;',
        '-- Debezium reads sequential WAL with ~3% overhead & <100ms latency',
        '-- Hard DELETEs emit Kafka tombstone records (key, value=NULL)',
        'SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Split-Brain Dual-Writes: A 9% crash window at 2,500 tx/s is losing 22 events/s! Achieve Sync = ATOMIC (0 Lost/Ghost, 0 Missed Deletes, DB Load <= 5%).',
        check: (params, sim) =>
          sim.appCrashPct >= 9 &&
          sim.txPerSec >= 2500 &&
          sim.lostOrGhostEvents === 0 &&
          sim.missedDeletes === 0 &&
          sim.dbReadLoadPct <= 5 &&
          sim.atomicConsistent,
        successFeedback: 'Split-brain eliminated! Transactional Outbox + WAL CDC achieves 0 lost events, 0 missed deletes, and just 3% DB load.',
        hintFeedback: 'Switch Capture Architecture to Outbox + WAL CDC (Debezium) while keeping Crash % >= 9 and tx/s >= 2500.',
      },
    },
    advanced: {
      summary:
        'At 4,500+ tx/s with 20% hard DELETEs, query-based polling spikes primary DB read load past 65% and silently corrupts downstream Iceberg/warehouse views by missing deletes—tailing WAL captures every INSERT/UPDATE/DELETE in <100 ms.',
      codeLines: [
        '-- Downstream Lakehouse MERGE consuming WAL CDC op codes (c/u/d)',
        'MERGE INTO silver_orders t USING cdc_wal_batch s ON t.id = s.id',
        'WHEN MATCHED AND s.op = \'d\' THEN DELETE      -- exact hard-delete sync!',
        'WHEN MATCHED AND s.op = \'u\' THEN UPDATE SET total_usd = s.total_usd',
        'WHEN NOT MATCHED AND s.op = \'c\' THEN INSERT (id, total_usd) VALUES (s.id, s.total_usd);',
        '-- Sub-second WAL freshness at 3% OLTP overhead',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff CDC Migration: Polling CDC at 4,500 tx/s & 20% Hard DELETEs is hammering OLTP (68% DB Load) and missing 90 deletes! Migrate to Sync = ATOMIC with DB Load <= 5%, 0 Missed Deletes, and Latency < 150 ms.',
        check: (params, sim) =>
          sim.txPerSec >= 4500 &&
          sim.deleteOpsPct >= 20 &&
          sim.missedDeletes === 0 &&
          sim.dbReadLoadPct <= 5 &&
          sim.cdcLatencyMs < 150 &&
          sim.atomicConsistent,
        successFeedback: 'Zero-drift WAL CDC live! Primary DB load plummeted from 68% to 3%, latency dropped from 15s to 85 ms, and 100% of hard DELETEs sync cleanly.',
        hintFeedback: 'Keep tx/s >= 4500 & Hard DELETE % >= 20, and switch Capture Architecture to Outbox + WAL CDC (Debezium).',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE orders(id INT, total DOUBLE);
CREATE TABLE outbox(id INT, agg_id INT, op VARCHAR);
INSERT INTO orders VALUES (42, 199.0);
INSERT INTO outbox VALUES (1, 42, 'OrderCreated');`,
    runnableCode: `SELECT o.id, o.total, e.op AS atomic_outbox_event
FROM orders o JOIN outbox e ON o.id = e.agg_id;`,
    expectedCheck: 'atomic_outbox_event',
  },
  simulate: simulateCdcOutbox,
};
