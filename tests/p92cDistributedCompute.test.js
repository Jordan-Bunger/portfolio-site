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

const EXPECTED_DIST_TOPICS = [
  'mapreduce-combiner-mechanics',
  'spark-logical-physical-dags',
  'narrow-vs-wide-shuffles',
  'data-skew-salting',
  'broadcast-vs-sort-merge',
  'spill-memory-aqe',
];

test('P9.2c distributed-compute group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('distributed-compute');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('distributed-compute');
  assert.ok(topics);

  for (const id of EXPECTED_DIST_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing distributed-compute topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);
    assert.equal(topic.sandbox?.runtime, 'pyodide');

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

test('P9.2c All 6 Distributed Compute simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('distributed-compute');

  // 1. MapReduce & Combiner: Raw AVG combiner corrupts; SUM/COUNT monoid saves >= 98% shuffle
  const mr = topics['mapreduce-combiner-mechanics'];
  const corruptMr = mr.simulate({ combinerOn: 1, aggOp: 1, numMappers: 6, numReducers: 4, uniqueKeys: 8 }, 'advanced');
  assert.equal(corruptMr.avgCorrupted, true);
  const exactMrParams = { combinerOn: 1, aggOp: 0, numMappers: 6, numReducers: 4, uniqueKeys: 8 };
  assert.equal(
    evaluateTopicChallenge(mr.tiers.advanced.challenge, { params: exactMrParams, simResult: mr.simulate(exactMrParams, 'advanced') }).correct,
    true
  );

  // 2. Spark DAGs: Pushdown + CodeGen + 1 Exchange stays <= 20s even with executor loss
  const dag = topics['spark-logical-physical-dags'];
  const slowDag = dag.simulate({ predicatePushdown: 0, wholeStageCodegen: 0, wideOps: 2, executorLoss: 0, inputGb: 100 }, 'intermediate');
  assert.ok(slowDag.runtimeSec > 60);
  const resilientDagParams = { predicatePushdown: 1, wholeStageCodegen: 1, wideOps: 1, executorLoss: 1, inputGb: 120 };
  assert.equal(
    evaluateTopicChallenge(dag.tiers.advanced.challenge, { params: resilientDagParams, simResult: dag.simulate(resilientDagParams, 'advanced') }).correct,
    true
  );

  // 3. Narrow vs Wide Shuffles: Narrow coalesce = 0 GB shuffle; 24 partitions hits 128-256 MB sweet spot
  const shuf = topics['narrow-vs-wide-shuffles'];
  const narrowParams = { opMode: 0, inputPartitions: 16, shufflePartitions: 8, dataGb: 8 };
  assert.equal(
    evaluateTopicChallenge(shuf.tiers.intermediate.challenge, { params: narrowParams, simResult: shuf.simulate(narrowParams, 'intermediate') }).correct,
    true
  );
  const sweetParams = { opMode: 1, inputPartitions: 12, shufflePartitions: 24, dataGb: 4 };
  assert.equal(
    evaluateTopicChallenge(shuf.tiers.advanced.challenge, { params: sweetParams, simResult: shuf.simulate(sweetParams, 'advanced') }).correct,
    true
  );

  // 4. Data Skew & Salting: 85% hot key skew crushed by 8 salt buckets
  const skew = topics['data-skew-salting'];
  const badSkew = skew.simulate({ skewPct: 80, saltFactor: 1, aqeSkewSplit: 0, totalRowsM: 40 }, 'intermediate');
  assert.equal(badSkew.isBalanced, false);
  const saltedParams = { skewPct: 85, saltFactor: 8, aqeSkewSplit: 1, totalRowsM: 60 };
  assert.equal(
    evaluateTopicChallenge(skew.tiers.advanced.challenge, { params: saltedParams, simResult: skew.simulate(saltedParams, 'advanced') }).correct,
    true
  );

  // 5. Broadcast vs Sort-Merge: Forced BHJ on 260 MB crashes 512 MB driver; SMJ or 1024 MB driver fixes safely
  const bhj = topics['broadcast-vs-sort-merge'];
  const oomBhj = bhj.simulate({ joinStrategy: 0, smallTableMb: 260, largeTableGb: 100, numExecutors: 8, driverMemMb: 512 }, 'advanced');
  assert.equal(oomBhj.driverOomRisk, true);
  const safeSmjParams = { joinStrategy: 1, smallTableMb: 260, largeTableGb: 100, numExecutors: 8, driverMemMb: 512 };
  assert.equal(
    evaluateTopicChallenge(bhj.tiers.advanced.challenge, { params: safeSmjParams, simResult: bhj.simulate(safeSmjParams, 'advanced') }).correct,
    true
  );

  // 6. Spill-to-Disk, Memory & AQE: Unpersisting cache + AQE eliminates 24 GB shuffle spill on 20 GB heap
  const aqe = topics['spill-memory-aqe'];
  const spilling = aqe.simulate({ executorHeapGb: 12, storageCachePct: 60, shuffleDataGb: 16, aqeCoalesce: 0, aqeDynamicBroadcast: 0 }, 'intermediate');
  assert.equal(spilling.hasSpill, true);
  const optimalAqeParams = { executorHeapGb: 20, storageCachePct: 10, shuffleDataGb: 24, aqeCoalesce: 1, aqeDynamicBroadcast: 1 };
  assert.equal(
    evaluateTopicChallenge(aqe.tiers.advanced.challenge, { params: optimalAqeParams, simResult: aqe.simulate(optimalAqeParams, 'advanced') }).correct,
    true
  );
});

test('P9.2c All 7 non-EN lazy locale packs have 100% parity across all 6 distributed-compute topics', async () => {
  const topics = await loadDataAIGroupModule('distributed-compute');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('distributed-compute', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_DIST_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in distributed-compute/${locale}.js`);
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

test('P9.2c ⌘K NL Navigator routes directly to all 6 Distributed Compute topics without breaking SQL joins', () => {
  const checks = [
    ['mapreduce local combiner reducebykey', '/data-ai/distributed-compute/mapreduce-combiner-mechanics'],
    ['spark catalyst whole-stage codegen dag', '/data-ai/distributed-compute/spark-logical-physical-dags'],
    ['narrow vs wide shuffle coalesce vs repartition', '/data-ai/distributed-compute/narrow-vs-wide-shuffles'],
    ['data skew key salting straggler task', '/data-ai/distributed-compute/data-skew-salting'],
    ['broadcast hash join vs sort-merge join', '/data-ai/distributed-compute/broadcast-vs-sort-merge'],
    ['spill to disk unified memory aqe', '/data-ai/distributed-compute/spill-memory-aqe'],
    ['sql sort-merge execution plan work_mem', '/data-ai/sql-query-internals/joins-execution-plans'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
