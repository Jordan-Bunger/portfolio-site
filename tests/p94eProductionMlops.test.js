import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_GROUPS,
  DATA_AI_TIERS,
  getDataAIGroupById,
  getDataAIStats,
} from '../src/data/dataAI/manifest.js';
import { loadDataAIGroupModule } from '../src/data/dataAI/groups/loader.js';
import { loadDataAITopicRendererFactory } from '../src/scenes/dataAI/rendererLoader.js';
import { buildArchitectureDiagram3D } from '../src/scenes/dataAI/sharedPrimitives.js';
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

const EXPECTED_MLOPS_TOPICS = [
  'eval-harnesses',
  'llm-as-a-judge',
  'feature-stores-pit-joins',
  'drift-detection',
  'shadow-canary-rollouts',
  'token-budgets-cost-guardrails',
];

test('P9.4e production-mlops is 6/6 LIVE and completes ALL 84/84 Encyclopedia topics across 14/14 groups with valid schemas, sandboxes, Soundproof IR, 3D Arch & renderer contracts', async () => {
  // Encyclopedia-wide 84/84 completion gate!
  const stats = getDataAIStats();
  assert.equal(stats.totalGroups, 14);
  assert.equal(stats.liveGroups, 14);
  assert.equal(stats.totalTopics, 84);
  assert.equal(stats.liveTopics, 84);
  for (const g of DATA_AI_GROUPS) {
    assert.equal(g.status, 'live', `Expected group ${g.id} to be live`);
    assert.equal(g.liveCount, 6, `Expected group ${g.id} to have 6 live topics`);
  }

  const group = getDataAIGroupById('production-mlops');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('production-mlops');
  assert.ok(topics);

  for (const id of EXPECTED_MLOPS_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing production-mlops topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);

    const expectedRuntime = id === 'feature-stores-pit-joins' ? 'duckdb' : 'pyodide';
    assert.equal(topic.sandbox?.runtime, expectedRuntime, `Unexpected sandbox runtime for ${id}`);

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

    // Verify bespoke 3D renderer contract: factory() -> { group, sync, update, dispose }
    const rendererFactory = await loadDataAITopicRendererFactory('production-mlops', id);
    assert.equal(typeof rendererFactory, 'function', `Missing renderer factory for ${id}`);
    const inst = rendererFactory();
    assert.ok(inst?.group, `Renderer missing group for ${id}`);
    assert.equal(typeof inst.sync, 'function', `Renderer missing sync() for ${id}`);
    assert.equal(typeof inst.update, 'function', `Renderer missing update() for ${id}`);
    assert.equal(typeof inst.dispose, 'function', `Renderer missing dispose() for ${id}`);
    const defaultSim = topic.simulate(getDefaultTopicParams(topic, 'basic'), 'basic');
    inst.sync(defaultSim, 0);
    inst.update(1.25, false);
    inst.dispose();

    // Verify 3D architecture blueprint builds & disposes cleanly
    const archDiag = buildArchitectureDiagram3D(topic.architecture);
    assert.ok(archDiag?.group);
    archDiag.setActiveNode(topic.architecture.nodes[0].id);
    archDiag.update(1.0, false);
    archDiag.dispose();

    // Verify basic Predict challenge passes with declared correctChoiceId
    const basicCh = topic.tiers.basic.challenge;
    assert.equal(evaluateTopicChallenge(basicCh, { choiceId: basicCh.correctChoiceId }).correct, true);
  }
});

test('P9.4e All 6 Production AI & MLOps simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('production-mlops');

  // 1. Eval Harnesses: Aggregate-only no-CI hides Simpson's Paradox slice bug; Golden+Slices+Determ+CI+Online hits EVAL OPTIMAL
  const ev = topics['eval-harnesses'];
  const badEv = ev.simulate({ evalMode: 1, ciGate: 0, onlineSamplePct: 0, determChecks: 0 }, 'advanced');
  assert.equal(badEv.silentSliceBug, true);
  assert.ok(badEv.sliceCatchRatePct < 50);
  const optEvParams = { evalMode: 2, ciGate: 1, onlineSamplePct: 10, determChecks: 1 };
  const optEvSim = ev.simulate(optEvParams, 'advanced');
  assert.equal(optEvSim.silentSliceBug, false);
  assert.ok(optEvSim.sliceCatchRatePct >= 95);
  assert.equal(optEvSim.statusLabel, 'EVAL OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(ev.tiers.advanced.challenge, { params: optEvParams, simResult: optEvSim }).correct,
    true
  );

  // 2. LLM-as-a-Judge: Vague 1-10 fixed order -> kappa <= 0.30, 34% pos bias; Anchored+Swap+CoT+Calib -> JUDGE CALIBRATED
  const judge = topics['llm-as-a-judge'];
  const badJudge = judge.simulate({ rubricDesign: 0, posSwap: 0, cotFirst: 0, humanCalib: 0 }, 'advanced');
  assert.ok(badJudge.cohenKappa <= 0.3);
  assert.equal(badJudge.positionBiasPct, 34);
  const optJudgeParams = { rubricDesign: 1, posSwap: 1, cotFirst: 1, humanCalib: 1 };
  const optJudgeSim = judge.simulate(optJudgeParams, 'advanced');
  assert.ok(optJudgeSim.cohenKappa >= 0.85 && optJudgeSim.positionBiasPct <= 5);
  assert.equal(optJudgeSim.statusLabel, 'JUDGE CALIBRATED');
  assert.equal(
    evaluateTopicChallenge(judge.tiers.advanced.challenge, { params: optJudgeParams, simResult: optJudgeSim }).correct,
    true
  );

  // 3. Feature Stores & PIT Joins: Latest-value join leaks 41% & crashes prod AUC (<0.6); ASOF+Sync+TTL -> PIT PARITY OPTIMAL
  const pit = topics['feature-stores-pit-joins'];
  const badPit = pit.simulate({ joinType: 0, onlineOfflineSync: 0, ttlGuard: 0 }, 'advanced');
  assert.equal(badPit.futureLeakPct, 41);
  assert.ok(badPit.prodAuc < 0.6);
  const optPitParams = { joinType: 1, onlineOfflineSync: 1, ttlGuard: 1 };
  const optPitSim = pit.simulate(optPitParams, 'advanced');
  assert.equal(optPitSim.futureLeakPct, 0);
  assert.ok(optPitSim.onlineP99Ms <= 10 && optPitSim.prodAuc >= 0.88);
  assert.equal(optPitSim.statusLabel, 'PIT PARITY OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(pit.tiers.advanced.challenge, { params: optPitParams, simResult: optPitSim }).correct,
    true
  );

  // 4. Drift Detection: Tabular-only high thr misses shift (720h MTTD, 54% acc); PSI+Embed+0.20+ClosedLoop -> DRIFT GUARDED
  const dr = topics['drift-detection'];
  const badDr = dr.simulate({ driftMonitor: 1, retrainPolicy: 0, psiThreshold: 0.5, shiftSeverity: 1 }, 'advanced');
  assert.equal(badDr.detected, false);
  assert.equal(badDr.mttdHours, 720);
  assert.equal(badDr.recoveredAccPct, 54);
  const optDrParams = { driftMonitor: 2, retrainPolicy: 1, psiThreshold: 0.2, shiftSeverity: 1 };
  const optDrSim = dr.simulate(optDrParams, 'advanced');
  assert.equal(optDrSim.detected, true);
  assert.ok(optDrSim.mttdHours <= 1 && optDrSim.recoveredAccPct >= 94);
  assert.equal(optDrSim.statusLabel, 'DRIFT GUARDED');
  assert.equal(
    evaluateTopicChallenge(dr.tiers.advanced.challenge, { params: optDrParams, simResult: optDrSim }).correct,
    true
  );

  // 5. Shadow, Canary & A/B Rollouts: Big-bang manual -> 100% blast, 14d, 2400s rollback; Shadow+5%+CUPED+45s -> ROLLOUT OPTIMAL
  const sc = topics['shadow-canary-rollouts'];
  const badSc = sc.simulate({ rolloutStrategy: 0, autoRollback: 0, cupedVariance: 0, canaryPct: 50 }, 'advanced');
  assert.equal(badSc.blastRadiusPct, 100);
  assert.equal(badSc.expDaysToPower, 14);
  assert.equal(badSc.rollbackSec, 2400);
  const optScParams = { rolloutStrategy: 1, autoRollback: 1, cupedVariance: 1, canaryPct: 5 };
  const optScSim = sc.simulate(optScParams, 'advanced');
  assert.ok(optScSim.blastRadiusPct <= 10 && optScSim.expDaysToPower <= 6 && optScSim.rollbackSec <= 60);
  assert.equal(optScSim.statusLabel, 'ROLLOUT OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(sc.tiers.advanced.challenge, { params: optScParams, simResult: optScSim }).correct,
    true
  );

  // 6. Token Budgets & Cost Guardrails: Open 50x spike -> DoW $1900/day, <70% uptime; Layered caps+fallback -> FINOPS OPTIMAL
  const tb = topics['token-budgets-cost-guardrails'];
  const badTb = tb.simulate({ rateLimit: 0, tokenBudget: 0, cacheFallback: 0, attackSpikeX: 50 }, 'advanced');
  assert.equal(badTb.dowExposed, true);
  assert.ok(badTb.dailySpendUsd >= 1500 && badTb.uptimePct < 70);
  const optTbParams = { rateLimit: 1, tokenBudget: 1, cacheFallback: 1, attackSpikeX: 50 };
  const optTbSim = tb.simulate(optTbParams, 'advanced');
  assert.equal(optTbSim.dowExposed, false);
  assert.ok(optTbSim.dailySpendUsd <= 10 && optTbSim.uptimePct >= 99.5);
  assert.equal(optTbSim.statusLabel, 'FINOPS OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(tb.tiers.advanced.challenge, { params: optTbParams, simResult: optTbSim }).correct,
    true
  );
});

test('P9.4e All 7 non-EN lazy locale packs have 100% parity across all 6 production-mlops topics', async () => {
  const topics = await loadDataAIGroupModule('production-mlops');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('production-mlops', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_MLOPS_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in production-mlops/${locale}.js`);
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

test('P9.4e ⌘K NL Navigator routes directly to all 6 Production AI & MLOps topics', () => {
  const checks = [
    ['eval harness golden regression slice metrics ci release gate', '/data-ai/production-mlops/eval-harnesses'],
    ['llm-as-a-judge cohen kappa position bias verbosity bias rubric calibration', '/data-ai/production-mlops/llm-as-a-judge'],
    ['feature store asof join point-in-time join train/serve skew', '/data-ai/production-mlops/feature-stores-pit-joins'],
    ['drift detection concept drift embedding drift population stability index', '/data-ai/production-mlops/drift-detection'],
    ['shadow mode canary rollout cuped variance reduction auto-rollback', '/data-ai/production-mlops/shadow-canary-rollouts'],
    ['token budgets denial-of-wallet cost caps per-ip rate limit', '/data-ai/production-mlops/token-budgets-cost-guardrails'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
