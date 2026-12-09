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

const EXPECTED_CLASSICAL_ML_TOPICS = [
  'linear-logistic-geometry',
  'decision-trees-splitting',
  'bagging-random-forests',
  'gradient-boosted-trees',
  'bias-variance-regularization',
  'pca-umap-clustering',
];

test('P9.3a classical-ml group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('classical-ml');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('classical-ml');
  assert.ok(topics);

  for (const id of EXPECTED_CLASSICAL_ML_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing classical-ml topic: ${id}`);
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

test('P9.3a All 6 Classical ML simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('classical-ml');

  // 1. Linear & Logistic: Raw OLS fails conditioning & bounds; StandardScaler + Logistic + tau=0.50 converges with high F1
  const lin = topics['linear-logistic-geometry'];
  const badLin = lin.simulate({ modelType: 0, featureScaled: 0, outlierPct: 15, threshold: 0.8 }, 'advanced');
  assert.equal(badLin.wellConditioned, false);
  assert.equal(badLin.invalidProbs, true);
  const goodLinParams = { modelType: 2, featureScaled: 1, outlierPct: 15, threshold: 0.5 };
  assert.equal(
    evaluateTopicChallenge(lin.tiers.advanced.challenge, { params: goodLinParams, simResult: lin.simulate(goodLinParams, 'advanced') }).correct,
    true
  );

  // 2. Decision Trees: Depth 10 unpruned overfits; CCP pruning + bounded depth hits PRUNED OPTIMAL
  const dt = topics['decision-trees-splitting'];
  const overfitDt = dt.simulate({ criterion: 0, maxDepth: 10, minSamplesLeaf: 1, ccpAlpha: 0 }, 'advanced');
  assert.equal(overfitDt.treeHealth, 'OVERFIT!');
  const prunedDtParams = { criterion: 1, maxDepth: 5, minSamplesLeaf: 6, ccpAlpha: 1 };
  assert.equal(
    evaluateTopicChallenge(dt.tiers.advanced.challenge, { params: prunedDtParams, simResult: dt.simulate(prunedDtParams, 'advanced') }).correct,
    true
  );

  // 3. Bagging & Random Forests: Pure bagging hits rho=0.74 floor; Bootstrap + sqrt(p) + 91 trees hits DECORRELATED
  const rf = topics['bagging-random-forests'];
  const corrRf = rf.simulate({ maxFeaturesMode: 0, bootstrapOn: 1, numTrees: 51, dominantFeature: 1 }, 'intermediate');
  assert.ok(corrRf.treeCorrRho >= 0.7);
  const decorrRfParams = { maxFeaturesMode: 1, bootstrapOn: 1, numTrees: 91, dominantFeature: 1 };
  assert.equal(
    evaluateTopicChallenge(rf.tiers.advanced.challenge, { params: decorrRfParams, simResult: rf.simulate(decorrRfParams, 'advanced') }).correct,
    true
  );

  // 4. Gradient Boosted Trees: Exact + high LR + deep tree overfits slowly; Hist + small LR + Early Stop hits OPTIMAL GBDT
  const gbdt = topics['gradient-boosted-trees'];
  const badGbdt = gbdt.simulate({ splitAlgo: 0, earlyStopping: 0, learningRate: 0.45, maxDepth: 8, numRounds: 180 }, 'advanced');
  assert.equal(gbdt.tiers.advanced.challenge.check({}, badGbdt), false);
  const goodGbdtParams = { splitAlgo: 1, earlyStopping: 1, learningRate: 0.05, maxDepth: 4, numRounds: 160 };
  assert.equal(
    evaluateTopicChallenge(gbdt.tiers.advanced.challenge, { params: goodGbdtParams, simResult: gbdt.simulate(goodGbdtParams, 'advanced') }).correct,
    true
  );

  // 5. Bias-Variance & L1/L2: Unregularized deg-9 explodes variance; L2 gives 0% zeros; L1 Lasso achieves SPARSE OPTIMAL
  const bv = topics['bias-variance-regularization'];
  const highVar = bv.simulate({ regType: 0, polyDegree: 9, lambdaVal: 0, noiseFeatures: 16 }, 'intermediate');
  assert.equal(highVar.fitStatus, 'HIGH VARIANCE');
  const ridgeRes = bv.simulate({ regType: 1, polyDegree: 4, lambdaVal: 3, noiseFeatures: 16 }, 'advanced');
  assert.equal(ridgeRes.sparsityPct, 0);
  const lassoParams = { regType: 2, polyDegree: 4, lambdaVal: 4, noiseFeatures: 16 };
  assert.equal(
    evaluateTopicChallenge(bv.tiers.advanced.challenge, { params: lassoParams, simResult: bv.simulate(lassoParams, 'advanced') }).correct,
    true
  );

  // 6. PCA, UMAP & Clustering: PCA + k-Means collapses concentric rings; UMAP(k=15) + HDBSCAN hits MANIFOLD CLEAN
  const pca = topics['pca-umap-clustering'];
  const collapsed = pca.simulate({ embedMethod: 0, clusterAlgo: 0, manifoldShape: 1, nNeighbors: 15 }, 'intermediate');
  assert.ok(collapsed.silhouette < 0.25 && collapsed.noiseCaughtPct === 0);
  const cleanManifoldParams = { embedMethod: 1, clusterAlgo: 1, manifoldShape: 1, nNeighbors: 15 };
  assert.equal(
    evaluateTopicChallenge(pca.tiers.advanced.challenge, { params: cleanManifoldParams, simResult: pca.simulate(cleanManifoldParams, 'advanced') }).correct,
    true
  );
});

test('P9.3a All 7 non-EN lazy locale packs have 100% parity across all 6 classical-ml topics', async () => {
  const topics = await loadDataAIGroupModule('classical-ml');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('classical-ml', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_CLASSICAL_ML_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in classical-ml/${locale}.js`);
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

test('P9.3a ⌘K NL Navigator routes directly to all 6 Classical ML topics', () => {
  const checks = [
    ['linear regression logistic regression sigmoid log-odds', '/data-ai/classical-ml/linear-logistic-geometry'],
    ['decision trees gini impurity ccp_alpha pruning', '/data-ai/classical-ml/decision-trees-splitting'],
    ['random forests bagging oob score feature subsampling', '/data-ai/classical-ml/bagging-random-forests'],
    ['gradient boosted trees gbdt xgboost histogram splits', '/data-ai/classical-ml/gradient-boosted-trees'],
    ['bias-variance l1 lasso diamond l2 ridge regularization', '/data-ai/classical-ml/bias-variance-regularization'],
    ['umap hdbscan k-means pca clustering silhouette score', '/data-ai/classical-ml/pca-umap-clustering'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
