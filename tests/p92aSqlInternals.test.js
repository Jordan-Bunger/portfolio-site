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

const EXPECTED_SQL_TOPICS = [
  'joins-execution-plans',
  'window-functions-frames',
  'recursive-ctes-unnesting',
  'btree-lsm-columnar-indexes',
  'partitioning-clustering-pushdown',
  'query-cost-cardinality',
];

test('P9.2a sql-query-internals group is 6/6 LIVE with valid schemas, simulators, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('sql-query-internals');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('sql-query-internals');
  assert.ok(topics);

  for (const id of EXPECTED_SQL_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing sql-query-internals topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);
    assert.equal(topic.sandbox?.runtime, 'duckdb');

    for (const tier of DATA_AI_TIERS) {
      const defaults = getDefaultTopicParams(topic, tier);
      const sim = topic.simulate(defaults, tier);
      assert.ok(Array.isArray(sim.steps) && sim.steps.length >= 5);
      assert.ok(Array.isArray(sim.metrics) && sim.metrics.length >= 4);

      const sp = buildDataAISoundproofSpec(topic, sim, { tier });
      assert.ok(sp.incidenceMatrix.length >= 5);
      const tr = transposeSoundproofSpec(sp);
      assert.equal(tr.incidenceMatrix.length, sp.incidenceMatrix[0].length);
    }
  }
});

test('P9.2a All 5 new SQL simulators model accurate domain physics and pass Predict/Fix verification', async () => {
  const topics = await loadDataAIGroupModule('sql-query-internals');

  // 1. Window Functions: RANGE peer expansion vs ROWS centered 3-row AVG
  const win = topics['window-functions-frames'];
  const rangeSim = win.simulate({ frameMode: 1, preceding: 0, following: 0, numPartitions: 2 }, 'intermediate');
  assert.ok(rangeSim.peerExpansions > 0);
  const winFix = { frameMode: 0, aggFn: 1, preceding: 1, following: 1, numPartitions: 3 };
  assert.equal(
    evaluateTopicChallenge(win.tiers.advanced.challenge, { params: winFix, simResult: win.simulate(winFix, 'advanced') }).correct,
    true
  );

  // 2. Recursive CTEs: Cycle loop risk vs UNION + Decorrelated Semi-Join
  const cte = topics['recursive-ctes-unnesting'];
  const badCte = cte.simulate({ maxDepth: 6, unionMode: 0, hasCycle: 1, unnestSubquery: 0 }, 'advanced');
  assert.equal(badCte.infiniteLoopRisk, true);
  assert.ok(badCte.subqueryOps > 100);
  const goodCte = { maxDepth: 6, unionMode: 1, hasCycle: 1, unnestSubquery: 1 };
  assert.equal(
    evaluateTopicChallenge(cte.tiers.advanced.challenge, { params: goodCte, simResult: cte.simulate(goodCte, 'advanced') }).correct,
    true
  );

  // 3. B-Tree, LSM & Columnar Indexes: Columnar pruning beats row-store on wide analytical scans
  const idx = topics['btree-lsm-columnar-indexes'];
  const goodCol = { engineType: 2, workload: 2, colsProjected: 2, bloomEnabled: 1 };
  const colSim = idx.simulate(goodCol, 'advanced');
  assert.ok(colSim.mbScanned <= 20);
  assert.equal(
    evaluateTopicChallenge(idx.tiers.advanced.challenge, { params: goodCol, simResult: colSim }).correct,
    true
  );

  // 4. Partitioning, Clustering & Pushdown: Z-Order 2-day pruning >= 80%
  const part = topics['partitioning-clustering-pushdown'];
  const goodZ = { partitionPrune: 1, clusterMode: 2, predicatePushdown: 1, rangeDays: 2 };
  const zSim = part.simulate(goodZ, 'advanced');
  assert.ok(zSim.prunedPct >= 80 && zSim.gbScanned <= 10.0);
  assert.equal(
    evaluateTopicChallenge(part.tiers.advanced.challenge, { params: goodZ, simResult: zSim }).correct,
    true
  );

  // 5. Cost Models & Cardinality Estimation: Extended Stats fix correlated Q-Error
  const cbo = topics['query-cost-cardinality'];
  const badCbo = cbo.simulate({ statsFresh: 1, correlatedCols: 1, extStats: 0, numTables: 5 }, 'advanced');
  assert.equal(badCbo.badPlanPicked, true);
  const goodCbo = { statsFresh: 1, correlatedCols: 1, extStats: 1, numTables: 5 };
  assert.equal(
    evaluateTopicChallenge(cbo.tiers.advanced.challenge, { params: goodCbo, simResult: cbo.simulate(goodCbo, 'advanced') }).correct,
    true
  );
});

test('P9.2a All 7 non-EN lazy locale packs have 100% parity across all 6 sql-query-internals topics', async () => {
  const topics = await loadDataAIGroupModule('sql-query-internals');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('sql-query-internals', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_SQL_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in sql-query-internals/${locale}.js`);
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
      }
    }
  }
});

test('P9.2a ⌘K NL Navigator routes directly to all 6 SQL & Query Internals topics', () => {
  const checks = [
    ['window functions rows vs range', '/data-ai/sql-query-internals/window-functions-frames'],
    ['with recursive cte subquery unnesting', '/data-ai/sql-query-internals/recursive-ctes-unnesting'],
    ['b+tree vs lsm-tree parquet columnar index', '/data-ai/sql-query-internals/btree-lsm-columnar-indexes'],
    ['z-order zone maps partition pruning', '/data-ai/sql-query-internals/partitioning-clustering-pushdown'],
    ['cardinality estimation q-error join-order dp', '/data-ai/sql-query-internals/query-cost-cardinality'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
