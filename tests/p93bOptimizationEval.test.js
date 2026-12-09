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

const EXPECTED_OPT_EVAL_TOPICS = [
  'gradient-descent-schedules',
  'momentum-rmsprop-adam',
  'loss-landscapes-conditioning',
  'roc-pr-threshold-tradeoffs',
  'calibration-brier-ece',
  'cross-validation-leakage',
];

test('P9.3b optimization-evaluation group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('optimization-evaluation');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('optimization-evaluation');
  assert.ok(topics);

  for (const id of EXPECTED_OPT_EVAL_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing optimization-evaluation topic: ${id}`);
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

test('P9.3b All 6 Optimization & Evaluation simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('optimization-evaluation');

  // 1. Gradient Descent & LR Schedules: > 2/L diverges; Warmup + Cosine + lr=0.18 under sharpInit hits COSINE OPTIMAL
  const gd = topics['gradient-descent-schedules'];
  const explodedGd = gd.simulate({ lr: 0.64, scheduleType: 0, warmupOn: 0, sharpInit: 0 }, 'intermediate');
  assert.equal(explodedGd.diverged, true);
  const optimalGdParams = { lr: 0.18, scheduleType: 2, warmupOn: 1, sharpInit: 1 };
  assert.equal(
    evaluateTopicChallenge(gd.tiers.advanced.challenge, { params: optimalGdParams, simResult: gd.simulate(optimalGdParams, 'advanced') }).correct,
    true
  );

  // 2. Momentum, RMSProp & AdamW: Vanilla SGD zig-zags 460 steps; AdamW decouples WD and hits ADAMW OPTIMAL
  const adam = topics['momentum-rmsprop-adam'];
  const slowSgd = adam.simulate({ optimizer: 0, beta1: 0, weightDecay: 0.02, ravineOn: 1 }, 'intermediate');
  assert.ok(slowSgd.stepsToConv >= 400);
  const adamwParams = { optimizer: 3, beta1: 0.9, weightDecay: 0.04, ravineOn: 1 };
  assert.equal(
    evaluateTopicChallenge(adam.tiers.advanced.challenge, { params: adamwParams, simResult: adam.simulate(adamwParams, 'advanced') }).correct,
    true
  );

  // 3. Loss Landscapes & Conditioning: Unclipped steep cliff explodes; Precond + Clip + Batch 64 lands FLAT & STABLE
  const land = topics['loss-landscapes-conditioning'];
  const blownLand = land.simulate({ gradClipOn: 0, precondOn: 0, batchSize: 512, steepCliff: 1 }, 'advanced');
  assert.equal(blownLand.exploded, true);
  const flatParams = { gradClipOn: 1, precondOn: 1, batchSize: 64, steepCliff: 1 };
  assert.equal(
    evaluateTopicChallenge(land.tiers.advanced.challenge, { params: flatParams, simResult: land.simulate(flatParams, 'advanced') }).correct,
    true
  );

  // 4. ROC / PR & Thresholds: 1% unweighted hides low PR-AUC; Cost-Weighted + tau=0.25 hits COST OPTIMAL
  const roc = topics['roc-pr-threshold-tradeoffs'];
  const illusionRoc = roc.simulate({ classWeightOn: 0, threshold: 0.85, posRatePct: 1, fnCostMult: 18 }, 'advanced');
  assert.ok(illusionRoc.rocAuc >= 0.9 && illusionRoc.prAuc < 0.55);
  const optimalRocParams = { classWeightOn: 1, threshold: 0.25, posRatePct: 1, fnCostMult: 18 };
  assert.equal(
    evaluateTopicChallenge(roc.tiers.advanced.challenge, { params: optimalRocParams, simResult: roc.simulate(optimalRocParams, 'advanced') }).correct,
    true
  );

  // 5. Calibration & ECE: Isotonic overfits N=100; 1-param Temperature Scaling T=2.0 hits CALIBRATED with 100% Top-1
  const cal = topics['calibration-brier-ece'];
  const isoOverfit = cal.simulate({ calMethod: 2, temperatureT: 1.0, calibSamples: 100, overconfident: 1 }, 'advanced');
  assert.equal(isoOverfit.overfitCal, true);
  const tempCalParams = { calMethod: 1, temperatureT: 2.0, calibSamples: 100, overconfident: 1 };
  assert.equal(
    evaluateTopicChallenge(cal.tiers.advanced.challenge, { params: tempCalParams, simResult: cal.simulate(tempCalParams, 'advanced') }).correct,
    true
  );

  // 6. Cross-Validation & Data Leakage: Triple leak causes >30% shock gap; TimeSeriesSplit + Pipe + PIT hits LEAK-FREE
  const cv = topics['cross-validation-leakage'];
  const leakyCv = cv.simulate({ splitStrategy: 0, scalerInPipe: 0, cleanFeatures: 0, temporalGrouped: 1 }, 'advanced');
  assert.equal(leakyCv.leakCount, 3);
  assert.ok(leakyCv.shockGap > 30);
  const cleanCvParams = { splitStrategy: 2, scalerInPipe: 1, cleanFeatures: 1, temporalGrouped: 1 };
  assert.equal(
    evaluateTopicChallenge(cv.tiers.advanced.challenge, { params: cleanCvParams, simResult: cv.simulate(cleanCvParams, 'advanced') }).correct,
    true
  );
});

test('P9.3b All 7 non-EN lazy locale packs have 100% parity across all 6 optimization-evaluation topics', async () => {
  const topics = await loadDataAIGroupModule('optimization-evaluation');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('optimization-evaluation', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_OPT_EVAL_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in optimization-evaluation/${locale}.js`);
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

test('P9.3b ⌘K NL Navigator routes directly to all 6 Optimization & Evaluation topics', () => {
  const checks = [
    ['gradient descent cosine annealing linear warmup', '/data-ai/optimization-evaluation/gradient-descent-schedules'],
    ['adamw rmsprop decoupled weight decay momentum', '/data-ai/optimization-evaluation/momentum-rmsprop-adam'],
    ['loss landscapes flat minima gradient clipping saddle points', '/data-ai/optimization-evaluation/loss-landscapes-conditioning'],
    ['roc pr curves pr-auc cost matrix operating point', '/data-ai/optimization-evaluation/roc-pr-threshold-tradeoffs'],
    ['probability calibration ece temperature scaling brier score', '/data-ai/optimization-evaluation/calibration-brier-ece'],
    ['cross-validation data leakage timeseriessplit groupkfold', '/data-ai/optimization-evaluation/cross-validation-leakage'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
