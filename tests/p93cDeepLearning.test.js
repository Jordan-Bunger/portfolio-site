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

const EXPECTED_DL_TOPICS = [
  'backprop-autodiff',
  'activations-gradients-init',
  'norm-batch-layer-rms',
  'residual-skip-highways',
  'convolutions-receptive-fields',
  'recurrent-ssm-sequences',
];

test('P9.3c deep-learning group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('deep-learning');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('deep-learning');
  assert.ok(topics);

  for (const id of EXPECTED_DL_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing deep-learning topic: ${id}`);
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

test('P9.3c All 6 Deep Learning simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('deep-learning');

  // 1. Backprop & Autodiff: Forward-mode requires 4096 passes + OOM; Reverse + Checkpointing + BF16 hits CHECKPOINT OPTIMAL
  const bp = topics['backprop-autodiff'];
  const badBp = bp.simulate({ adMode: 0, checkpointOn: 0, mixedPrecOn: 0, numLayers: 96 }, 'advanced');
  assert.equal(badBp.gradPasses, 4096);
  assert.equal(badBp.oomRisk, true);
  const optBpParams = { adMode: 1, checkpointOn: 1, mixedPrecOn: 1, numLayers: 96 };
  const optBpSim = bp.simulate(optBpParams, 'advanced');
  assert.ok(optBpSim.actVramGb <= 14.0);
  assert.equal(optBpSim.statusLabel, 'CHECKPOINT OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(bp.tiers.advanced.challenge, { params: optBpParams, simResult: optBpSim }).correct,
    true
  );

  // 2. Activations, Gradients & Init: Sigmoid vanishes; ReLU + N(0,1) explodes; SwiGLU + He hits SWIGLU HEALTHY
  const act = topics['activations-gradients-init'];
  assert.equal(act.simulate({ activation: 0, initScheme: 0, depth: 32 }, 'intermediate').vanished, true);
  assert.equal(act.simulate({ activation: 1, initScheme: 1, depth: 48 }, 'advanced').exploded, true);
  const optActParams = { activation: 2, initScheme: 2, depth: 48 };
  const optActSim = act.simulate(optActParams, 'advanced');
  assert.equal(optActSim.deadPct, 0);
  assert.equal(optActSim.statusLabel, 'SWIGLU HEALTHY');
  assert.equal(
    evaluateTopicChallenge(act.tiers.advanced.challenge, { params: optActParams, simResult: optActSim }).correct,
    true
  );

  // 3. BatchNorm, LayerNorm & RMSNorm: B=1 BatchNorm + Post-LN fails; Pre-LN RMSNorm hits LLM OPTIMAL (1.38x)
  const norm = topics['norm-batch-layer-rms'];
  const badNorm = norm.simulate({ normType: 0, placement: 0, microBatch: 1, depth: 60 }, 'advanced');
  assert.equal(badNorm.batchBroken, true);
  assert.equal(badNorm.postLnUnstable, true);
  const optNormParams = { normType: 2, placement: 1, microBatch: 1, depth: 60 };
  const optNormSim = norm.simulate(optNormParams, 'advanced');
  assert.equal(optNormSim.normSpeedX, 1.38);
  assert.equal(optNormSim.statusLabel, 'LLM OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(norm.tiers.advanced.challenge, { params: optNormParams, simResult: optNormSim }).correct,
    true
  );

  // 4. Residual Skip Highways: 60L Plain degrades; 120L Pre-LN + 1/sqrt(2L) hits SUPERHIGHWAY
  const res = topics['residual-skip-highways'];
  const badRes = res.simulate({ skipMode: 0, resScaleOn: 0, depth: 60 }, 'intermediate');
  assert.equal(badRes.degraded, true);
  assert.ok(badRes.earlyGrad < 0.01);
  const optResParams = { skipMode: 2, resScaleOn: 1, depth: 120 };
  const optResSim = res.simulate(optResParams, 'advanced');
  assert.equal(optResSim.earlyGrad, 0.96);
  assert.equal(optResSim.varDriftX, 1.08);
  assert.equal(optResSim.statusLabel, 'SUPERHIGHWAY');
  assert.equal(
    evaluateTopicChallenge(res.tiers.advanced.challenge, { params: optResParams, simResult: optResSim }).correct,
    true
  );

  // 5. Convolutions & Receptive Fields: Dense MLP explodes >50M without equivariance; Dilated DW-Sep hits EDGE OPTIMAL
  const conv = topics['convolutions-receptive-fields'];
  const badConv = conv.simulate({ convType: 0, kernelSize: 3, numLayers: 4, dilation: 1 }, 'intermediate');
  assert.equal(badConv.equivariant, false);
  assert.ok(badConv.paramsM > 50);
  const optConvParams = { convType: 2, kernelSize: 3, numLayers: 4, dilation: 3 };
  const optConvSim = conv.simulate(optConvParams, 'advanced');
  assert.equal(optConvSim.rfSize, 25);
  assert.ok(optConvSim.paramsM <= 0.5 && optConvSim.savingsX >= 8);
  assert.equal(optConvSim.statusLabel, 'EDGE OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(conv.tiers.advanced.challenge, { params: optConvParams, simResult: optConvSim }).correct,
    true
  );

  // 6. Recurrent & SSM Sequences: Vanilla RNN serial & forgets (<15%); Selective SSM at 8K hits MAMBA OPTIMAL
  const ssm = topics['recurrent-ssm-sequences'];
  const badSsm = ssm.simulate({ seqArch: 0, selectiveGate: 0, seqLen: 2048 }, 'intermediate');
  assert.equal(badSsm.trainParallel, false);
  assert.ok(badSsm.longRecallPct < 15);
  const optSsmParams = { seqArch: 2, selectiveGate: 1, seqLen: 8192 };
  const optSsmSim = ssm.simulate(optSsmParams, 'advanced');
  assert.equal(optSsmSim.trainParallel, true);
  assert.equal(optSsmSim.trainSpeedX, 48);
  assert.equal(optSsmSim.longRecallPct, 94);
  assert.equal(optSsmSim.statusLabel, 'MAMBA OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(ssm.tiers.advanced.challenge, { params: optSsmParams, simResult: optSsmSim }).correct,
    true
  );
});

test('P9.3c All 7 non-EN lazy locale packs have 100% parity across all 6 deep-learning topics', async () => {
  const topics = await loadDataAIGroupModule('deep-learning');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('deep-learning', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_DL_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in deep-learning/${locale}.js`);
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

test('P9.3c ⌘K NL Navigator routes directly to all 6 Deep Learning Foundations topics', () => {
  const checks = [
    ['reverse-mode backprop activation checkpointing vjp', '/data-ai/deep-learning/backprop-autodiff'],
    ['swiglu gelu kaiming vanishing gradient', '/data-ai/deep-learning/activations-gradients-init'],
    ['batchnorm layernorm rmsnorm pre-ln', '/data-ai/deep-learning/norm-batch-layer-rms'],
    ['residual connections skip highways deepnet', '/data-ai/deep-learning/residual-skip-highways'],
    ['receptive field depthwise separable dilated conv', '/data-ai/deep-learning/convolutions-receptive-fields'],
    ['mamba selective ssm parallel associative scan lstm', '/data-ai/deep-learning/recurrent-ssm-sequences'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
