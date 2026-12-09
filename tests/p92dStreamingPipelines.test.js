import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_TIERS,
  getDataAIGroupById,
} from '../src/data/dataAI/manifest.js';
import { loadDataAIGroupModule } from '../src/data/dataAI/groups/loader.js';
import {
  DATA_AI_NON_EN_LOCALES,
  loadDataAIGroupLocalePack,
  resolveLocalizedTopic,
} from '../src/data/dataAI/locales/loader.js';
import {
  buildDataAISoundproofSpec,
  evaluateTopicChallenge,
  getDefaultTopicParams,
  validateDataAITopicModule,
} from '../src/data/dataAI/engineSchema.js';
import { transposeSoundproofSpec } from '../src/math/structureRegistry.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';

const EXPECTED_STREAMING_TOPICS = [
  'kafka-partitions-offsets',
  'consumer-groups-rebalancing',
  'event-time-watermarks',
  'windows-late-data',
  'exactly-once-idempotence',
  'cdc-outbox-pattern',
];

test('P9.2d streaming-pipelines group is 6/6 LIVE with valid schemas, sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('streaming-pipelines');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('streaming-pipelines');
  assert.ok(topics);

  for (const id of EXPECTED_STREAMING_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing streaming-pipelines topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);
    assert.equal(topic.sandbox?.runtime, id === 'cdc-outbox-pattern' ? 'duckdb' : 'pyodide');

    for (const tier of DATA_AI_TIERS) {
      const defaults = getDefaultTopicParams(topic, tier);
      const sim = topic.simulate(defaults, tier);
      assert.ok(Array.isArray(sim.steps) && sim.steps.length >= 5);
      assert.ok(Array.isArray(sim.metrics) && sim.metrics.length >= 5);

      const sp = buildDataAISoundproofSpec(topic, sim, { tier });
      assert.ok(sp.incidenceMatrix.length >= 5);
      const tr = transposeSoundproofSpec(sp);
      assert.equal(tr.incidenceMatrix.length, sp.incidenceMatrix[0].length);
    }
  }
});

test('P9.2d All 6 Streaming & Event Pipeline simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('streaming-pipelines');

  // 1. Kafka Partitions & Offsets: Key-Hash + acks=all + 5 partitions handles 90k/s under leader crash
  const kafka = topics['kafka-partitions-offsets'];
  const badKafka = kafka.simulate({ partitionStrategy: 0, acksMode: 1, numPartitions: 3, brokerFail: 1, eventsKps: 90 }, 'advanced');
  assert.equal(badKafka.perEntityOrdered, false);
  assert.ok(badKafka.dataLossEvents > 0);
  const safeKafkaParams = { partitionStrategy: 1, acksMode: 2, numPartitions: 5, brokerFail: 1, eventsKps: 90 };
  assert.equal(
    evaluateTopicChallenge(kafka.tiers.advanced.challenge, { params: safeKafkaParams, simResult: kafka.simulate(safeKafkaParams, 'advanced') }).correct,
    true
  );

  // 2. Consumer Groups & Rebalancing: 8 consumers on 4 partitions wastes 4 idle; 7 & 7 Cooperative Sticky drains 100k/s
  const cg = topics['consumer-groups-rebalancing'];
  const idleCg = cg.simulate({ rebalanceProto: 0, numPartitions: 4, numConsumers: 8, incomingKps: 60, perConsumerKps: 15 }, 'intermediate');
  assert.equal(idleCg.idleConsumers, 4);
  assert.ok(idleCg.stopWorldMs > 500);
  const optimalCgParams = { rebalanceProto: 1, numPartitions: 7, numConsumers: 7, incomingKps: 100, perConsumerKps: 15 };
  assert.equal(
    evaluateTopicChallenge(cg.tiers.advanced.challenge, { params: optimalCgParams, simResult: cg.simulate(optimalCgParams, 'advanced') }).correct,
    true
  );

  // 3. Event Time & Watermarks: Quiet partition without withIdleness() stalls; withIdleness() + 10s bound hits 100% accuracy
  const wm = topics['event-time-watermarks'];
  const stalledWm = wm.simulate({ clockMode: 1, watermarkDelaySec: 4, networkJitterSec: 12, idlePartition: 1, idleTimeoutEnabled: 0 }, 'advanced');
  assert.equal(stalledWm.watermarkStalled, true);
  const goodWmParams = { clockMode: 1, watermarkDelaySec: 10, networkJitterSec: 12, idlePartition: 1, idleTimeoutEnabled: 1 };
  assert.equal(
    evaluateTopicChallenge(wm.tiers.advanced.challenge, { params: goodWmParams, simResult: wm.simulate(goodWmParams, 'advanced') }).correct,
    true
  );

  // 4. Windows & Late Data: Sliding window + 30s grace explodes state; 5s grace + Side Output achieves 100% complete <= 550 MB
  const win = topics['windows-late-data'];
  const bloatedWin = win.simulate({ windowType: 1, lateHandling: 0, allowedLatenessSec: 30, lateEventDelaySec: 28, windowSizeSec: 40 }, 'advanced');
  assert.ok(bloatedWin.stateStoreMb > 1000);
  const leanWinParams = { windowType: 1, lateHandling: 1, allowedLatenessSec: 5, lateEventDelaySec: 28, windowSizeSec: 40 };
  assert.equal(
    evaluateTopicChallenge(win.tiers.advanced.challenge, { params: leanWinParams, simResult: win.simulate(leanWinParams, 'advanced') }).correct,
    true
  );

  // 5. Exactly-Once & Idempotent Producers: All 4 guards seal E2E-EOS under active retry storm
  const eos = topics['exactly-once-idempotence'];
  const leakyEos = eos.simulate({ idempotentProducer: 1, transactionsOn: 1, readCommitted: 0, idempotentSink: 0, retryStorm: 1 }, 'advanced');
  assert.ok(leakyEos.dirtyAbortedReads > 0 && leakyEos.sinkDupes > 0);
  const exactEosParams = { idempotentProducer: 1, transactionsOn: 1, readCommitted: 1, idempotentSink: 1, retryStorm: 1 };
  assert.equal(
    evaluateTopicChallenge(eos.tiers.advanced.challenge, { params: exactEosParams, simResult: eos.simulate(exactEosParams, 'advanced') }).correct,
    true
  );

  // 6. CDC & Outbox: Dual-write loses events, Polling misses hard DELETEs; Outbox + WAL CDC achieves ATOMIC @ 3% load
  const cdc = topics['cdc-outbox-pattern'];
  const pollCdc = cdc.simulate({ cdcPattern: 1, appCrashPct: 6, deleteOpsPct: 20, txPerSec: 4500 }, 'advanced');
  assert.ok(pollCdc.missedDeletes > 0 && pollCdc.dbReadLoadPct > 60);
  const walCdcParams = { cdcPattern: 2, appCrashPct: 9, deleteOpsPct: 20, txPerSec: 4500 };
  assert.equal(
    evaluateTopicChallenge(cdc.tiers.advanced.challenge, { params: walCdcParams, simResult: cdc.simulate(walCdcParams, 'advanced') }).correct,
    true
  );
});

test('P9.2d All 7 non-EN lazy locale packs have 100% parity across all 6 streaming-pipelines topics', async () => {
  const topics = await loadDataAIGroupModule('streaming-pipelines');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('streaming-pipelines', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_STREAMING_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in streaming-pipelines/${locale}.js`);
      const loc = resolveLocalizedTopic(base, pack);
      assert.ok(loc.title && loc.summary);
      assert.equal(loc.params.length, base.params.length);
      assert.equal(loc.architecture.nodes.length, base.architecture.nodes.length);

      for (const tier of DATA_AI_TIERS) {
        const bT = base.tiers[tier];
        const lT = loc.tiers[tier];
        assert.ok(lT.summary && lT.summary.length > 15, `Empty ${locale} summary for ${id}:${tier}`);
        assert.equal(lT.codeLines.length, bT.codeLines.length, `codeLines mismatch ${locale}:${id}:${tier}`);
        assert.ok(lT.challenge.prompt && lT.challenge.successFeedback && lT.challenge.hintFeedback);
        if (bT.challenge.type === 'predict') {
          for (const ch of lT.challenge.choices) {
            assert.ok(ch.label && ch.label.length > 8, `Empty choice label in ${locale}:${id}:${tier}`);
          }
        }
      }
    }
  }
});

test('P9.2d ⌘K NL Navigator routes directly to all 6 Streaming & Event Pipeline topics', () => {
  const checks = [
    ['kafka partitions offsets acks=all', '/data-ai/streaming-pipelines/kafka-partitions-offsets'],
    ['consumer groups cooperative sticky rebalancing', '/data-ai/streaming-pipelines/consumer-groups-rebalancing'],
    ['event time watermarks withIdleness', '/data-ai/streaming-pipelines/event-time-watermarks'],
    ['tumbling sliding session windows allowed lateness', '/data-ai/streaming-pipelines/windows-late-data'],
    ['exactly-once idempotent producer read_committed', '/data-ai/streaming-pipelines/exactly-once-idempotence'],
    ['debezium wal cdc transactional outbox pattern', '/data-ai/streaming-pipelines/cdc-outbox-pattern'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
