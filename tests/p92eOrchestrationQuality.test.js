import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_GROUPS,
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

const EXPECTED_ORCH_TOPICS = [
  'dag-scheduling-dynamic-tasks',
  'idempotency-atomic-swaps',
  'backfills-partition-reruns',
  'data-contracts-schemas',
  'column-lineage-impact',
  'freshness-slas-breakers',
];

const DUCKDB_ORCH_TOPICS = new Set([
  'idempotency-atomic-swaps',
  'column-lineage-impact',
]);

test('P9.2e orchestration-quality is 6/6 LIVE (Wave 1 30/30 Complete!) with valid schemas, sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('orchestration-quality');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  // Confirm Wave 1 is 100% complete across all 5 Wave-1 groups (30/30)!
  const wave1Groups = DATA_AI_GROUPS.filter((g) => g.wave === 1);
  assert.equal(wave1Groups.length, 5);
  const wave1Live = wave1Groups.reduce((sum, g) => sum + g.liveCount, 0);
  assert.equal(wave1Live, 30, `Expected Wave 1 to have 30/30 live labs, got ${wave1Live}`);

  const topics = await loadDataAIGroupModule('orchestration-quality');
  assert.ok(topics);

  for (const id of EXPECTED_ORCH_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing orchestration-quality topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);
    assert.equal(topic.sandbox?.runtime, DUCKDB_ORCH_TOPICS.has(id) ? 'duckdb' : 'pyodide');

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

test('P9.2e All 6 Orchestration & Data Quality simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('orchestration-quality');

  // 1. DAG Scheduling: Blocking Poke starves slots & deadlocks; Deferrable + Exponential Backoff passes under 429
  const dag = topics['dag-scheduling-dynamic-tasks'];
  const deadlocked = dag.simulate({ sensorMode: 0, retryBackoff: 0, dynamicTasks: 10, workerSlots: 6, transientFail: 1 }, 'advanced');
  assert.equal(deadlocked.deadlockRisk, true);
  assert.equal(deadlocked.dagHealth, 'DEGRADED');
  const resilientDagParams = { sensorMode: 1, retryBackoff: 1, dynamicTasks: 10, workerSlots: 6, transientFail: 1 };
  assert.equal(
    evaluateTopicChallenge(dag.tiers.advanced.challenge, { params: resilientDagParams, simResult: dag.simulate(resilientDagParams, 'advanced') }).correct,
    true
  );

  // 2. Idempotency & WAP: Blind APPEND duplicates 3x; TRUNCATE causes 45s empty window; WAP + Audit blocks bad batch cleanly
  const wap = topics['idempotency-atomic-swaps'];
  const dupedWap = wap.simulate({ writePattern: 0, auditGate: 1, rerunCount: 3, badBatch: 0 }, 'intermediate');
  assert.equal(dupedWap.rowMultiplierX, 3);
  const truncWap = wap.simulate({ writePattern: 1, auditGate: 0, rerunCount: 4, badBatch: 1 }, 'advanced');
  assert.equal(truncWap.emptyWindowSec, 45);
  assert.equal(truncWap.corruptPublished, true);
  const safeWapParams = { writePattern: 2, auditGate: 1, rerunCount: 4, badBatch: 1 };
  assert.equal(
    evaluateTopicChallenge(wap.tiers.advanced.challenge, { params: safeWapParams, simResult: wap.simulate(safeWapParams, 'advanced') }).correct,
    true
  );

  // 3. Backfills: CURRENT_DATE() corrupts history & Shared Pool starves Prod; {{ ds }} + Dedicated Pool @ 6/12 finishes <= 1.5h
  const bf = topics['backfills-partition-reruns'];
  const badBf = bf.simulate({ logicalDateSafe: 0, poolIsolation: 0, backfillDays: 60, maxActiveRuns: 16, warehouseSlots: 12 }, 'advanced');
  assert.equal(badBf.historyCorrupted, true);
  assert.equal(badBf.prodStarved, true);
  const safeBfParams = { logicalDateSafe: 1, poolIsolation: 1, backfillDays: 60, maxActiveRuns: 6, warehouseSlots: 12 };
  assert.equal(
    evaluateTopicChallenge(bf.tiers.advanced.challenge, { params: safeBfParams, simResult: bf.simulate(safeBfParams, 'advanced') }).correct,
    true
  );

  // 4. Data Contracts: Unchecked INT -> STRING breaks 6 jobs; FULL_TRANSITIVE + CI Gate blocks PR with 0 broken jobs
  const dc = topics['data-contracts-schemas'];
  const outageDc = dc.simulate({ changeType: 2, compatMode: 0, ciGateEnabled: 0, numConsumers: 6 }, 'advanced');
  assert.equal(outageDc.consumersBroken, 6);
  assert.equal(outageDc.contractStatus, 'OUTAGE!');
  const guardedDcParams = { changeType: 2, compatMode: 2, ciGateEnabled: 1, numConsumers: 6 };
  assert.equal(
    evaluateTopicChallenge(dc.tiers.advanced.challenge, { params: guardedDcParams, simResult: dc.simulate(guardedDcParams, 'advanced') }).correct,
    true
  );

  // 5. Column-Level Lineage: Table-level fires 6 false alarms on internal_note; SQL AST + Expand-Contract hits 100% precision & 0 broken
  const lin = topics['column-lineage-impact'];
  const noisyLin = lin.simulate({ targetColIdx: 1, astColumnLineage: 0, expandContract: 1, hopDepth: 4 }, 'intermediate');
  assert.equal(noisyLin.falseAlarms, 6);
  const safeLinParams = { targetColIdx: 0, astColumnLineage: 1, expandContract: 1, hopDepth: 4 };
  assert.equal(
    evaluateTopicChallenge(lin.tiers.advanced.challenge, { params: safeLinParams, simResult: lin.simulate(safeLinParams, 'advanced') }).correct,
    true
  );

  // 6. Freshness SLAs & Circuit Breakers: Disabled breaker poisons ML; Breaker without LKG causes hard outage; both hit SAFE FALLBACK 99.9%
  const fb = topics['freshness-slas-breakers'];
  const poisonedFb = fb.simulate({ circuitBreakerOn: 0, fallbackSnapshotOn: 0, nullRatePct: 20, rowDropPct: 50, delayMins: 60 }, 'advanced');
  assert.equal(poisonedFb.mlPoisoned, true);
  const hardOutageFb = fb.simulate({ circuitBreakerOn: 1, fallbackSnapshotOn: 0, nullRatePct: 20, rowDropPct: 50, delayMins: 60 }, 'advanced');
  assert.equal(hardOutageFb.servingOutage, true);
  const safeFbParams = { circuitBreakerOn: 1, fallbackSnapshotOn: 1, nullRatePct: 20, rowDropPct: 50, delayMins: 60 };
  assert.equal(
    evaluateTopicChallenge(fb.tiers.advanced.challenge, { params: safeFbParams, simResult: fb.simulate(safeFbParams, 'advanced') }).correct,
    true
  );
});

test('P9.2e All 7 non-EN lazy locale packs have 100% parity across all 6 orchestration-quality topics', async () => {
  const topics = await loadDataAIGroupModule('orchestration-quality');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('orchestration-quality', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_ORCH_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in orchestration-quality/${locale}.js`);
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

test('P9.2e ⌘K NL Navigator routes directly to all 6 Orchestration & Data Quality topics', () => {
  const checks = [
    ['dag scheduling dynamic task deferrable sensor', '/data-ai/orchestration-quality/dag-scheduling-dynamic-tasks'],
    ['write-audit-publish wap atomic swaps idempotent pipeline', '/data-ai/orchestration-quality/idempotency-atomic-swaps'],
    ['backfills partition reruns max_active_runs', '/data-ai/orchestration-quality/backfills-partition-reruns'],
    ['data contracts schema evolution full_transitive', '/data-ai/orchestration-quality/data-contracts-schemas'],
    ['column-level lineage sql ast blast-radius expand-contract', '/data-ai/orchestration-quality/column-lineage-impact'],
    ['freshness sla circuit breakers lkg snapshot', '/data-ai/orchestration-quality/freshness-slas-breakers'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
