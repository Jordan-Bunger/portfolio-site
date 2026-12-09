import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_TIERS,
  getDataAIGroupById,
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

const EXPECTED_POST_TRAINING_TOPICS = [
  'sft-instruction-formatting',
  'lora-geometry',
  'qlora-nf4',
  'rlhf-reward-models',
  'dpo-grpo-alignment',
  'synthetic-distillation',
];

test('P9.4c post-training-adaptation group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3D renderer contracts', async () => {
  const group = getDataAIGroupById('post-training-adaptation');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('post-training-adaptation');
  assert.ok(topics);

  for (const id of EXPECTED_POST_TRAINING_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing post-training-adaptation topic: ${id}`);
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

    // Verify bespoke 3D renderer contract: factory() -> { group, sync, update, dispose }
    const rendererFactory = await loadDataAITopicRendererFactory('post-training-adaptation', id);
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

    // Verify 3D architecture blueprint builds & disposes cleanly (catches edge/node schema bugs)
    const archDiag = buildArchitectureDiagram3D(topic.architecture);
    assert.ok(archDiag?.group);
    archDiag.setActiveNode(topic.architecture.nodes[0].id);
    archDiag.update(1.0, false);
    archDiag.dispose();

    // Verify basic Predict challenge passes with its declared correctChoiceId
    const basicCh = topic.tiers.basic.challenge;
    assert.equal(evaluateTopicChallenge(basicCh, { choiceId: basicCh.correctChoiceId }).correct, true);
  }
});

test('P9.4c All 6 Post-Training & Adaptation simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('post-training-adaptation');

  // 1. SFT: Unmasked + padded + 9 epochs noisy forgets >60%; Masked + Packed + Gold + 3 epochs hits SFT OPTIMAL
  const sft = topics['sft-instruction-formatting'];
  const badSft = sft.simulate({ promptLossMask: 0, seqPacking: 0, epochs: 9, dataQuality: 0 }, 'advanced');
  assert.ok(badSft.forgettingPct >= 60 && badSft.gpuUtilPct < 45);
  const optSftParams = { promptLossMask: 1, seqPacking: 1, epochs: 3, dataQuality: 1 };
  const optSftSim = sft.simulate(optSftParams, 'advanced');
  assert.ok(optSftSim.instructAccPct >= 92 && optSftSim.forgettingPct <= 8 && optSftSim.gpuUtilPct >= 90);
  assert.equal(optSftSim.statusLabel, 'SFT OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(sft.tiers.advanced.challenge, { params: optSftParams, simResult: optSftSim }).correct,
    true
  );

  // 2. LoRA Geometry: Full FT takes 112 GB; r=1 + alpha=16 + unmerged diverges; r=16 + All Linear + alpha=2.0 + Merged hits LORA OPTIMAL
  const lora = topics['lora-geometry'];
  assert.equal(lora.simulate({ rankR: 3, targetModules: 0, alphaRatio: 1, mergeWeights: 1 }, 'intermediate').vramGb, 112);
  const badLora = lora.simulate({ rankR: 0, targetModules: 0, alphaRatio: 2, mergeWeights: 0 }, 'advanced');
  assert.equal(badLora.statusLabel, 'SCALE DIVERGE!');
  assert.equal(badLora.inferOverheadPct, 18);
  const optLoraParams = { rankR: 1, targetModules: 1, alphaRatio: 1, mergeWeights: 1 };
  const optLoraSim = lora.simulate(optLoraParams, 'advanced');
  assert.equal(optLoraSim.inferOverheadPct, 0);
  assert.ok(optLoraSim.adaptQualityPct >= 95 && optLoraSim.vramGb <= 26);
  assert.equal(optLoraSim.statusLabel, 'LORA OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(lora.tiers.advanced.challenge, { params: optLoraParams, simResult: optLoraSim }).correct,
    true
  );

  // 3. QLoRA & NF4: FP16 70B OOMs (>140 GB); Uniform INT4 clips to 87.4%; NF4 + Double Quant + Paged + Checkpoint hits QLORA OPTIMAL
  const qlora = topics['qlora-nf4'];
  assert.equal(qlora.simulate({ basePrecision: 0, doubleQuant: 0, pagedOptim: 0, gradCheckpoint: 0 }, 'intermediate').fits48Gb, false);
  const badQlora = qlora.simulate({ basePrecision: 1, doubleQuant: 0, pagedOptim: 0, gradCheckpoint: 0 }, 'advanced');
  assert.equal(badQlora.fits48Gb, false);
  assert.ok(badQlora.evalRetentionPct < 90);
  const optQloraParams = { basePrecision: 2, doubleQuant: 1, pagedOptim: 1, gradCheckpoint: 1 };
  const optQloraSim = qlora.simulate(optQloraParams, 'advanced');
  assert.equal(optQloraSim.fits48Gb, true);
  assert.ok(optQloraSim.totalVramGb <= 42 && optQloraSim.evalRetentionPct >= 99);
  assert.equal(optQloraSim.statusLabel, 'QLORA OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(qlora.tiers.advanced.challenge, { params: optQloraParams, simResult: optQloraSim }).correct,
    true
  );

  // 4. RLHF & Reward Models: beta=0 hacks reward & collapses human gold; beta=0.05 + Debiased RM + PPO Clip + 6K steps hits RLHF OPTIMAL
  const rlhf = topics['rlhf-reward-models'];
  const badRlhf = rlhf.simulate({ klBeta: 0, rmQuality: 0, ppoClip: 0, trainStepsK: 16 }, 'advanced');
  assert.equal(badRlhf.rewardHack, true);
  assert.ok(badRlhf.klDrift > 30 && badRlhf.trueHumanScorePct < 45);
  const optRlhfParams = { klBeta: 1, rmQuality: 1, ppoClip: 1, trainStepsK: 6 };
  const optRlhfSim = rlhf.simulate(optRlhfParams, 'advanced');
  assert.equal(optRlhfSim.rewardHack, false);
  assert.ok(optRlhfSim.trueHumanScorePct >= 93 && optRlhfSim.klDrift <= 6.0);
  assert.equal(optRlhfSim.statusLabel, 'RLHF OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(rlhf.tiers.advanced.challenge, { params: optRlhfParams, simResult: optRlhfSim }).correct,
    true
  );

  // 5. DPO & GRPO: PPO uses 4 VRAM models; G=2 noisy beta=0.01 collapses; GRPO + beta=0.1 + G=8 + Verifier hits GRPO OPTIMAL
  const dpo = topics['dpo-grpo-alignment'];
  assert.equal(dpo.simulate({ algoMode: 0, betaTemp: 1, groupSizeG: 4, verifierOn: 1 }, 'intermediate').modelsInVram, 4);
  const badDpo = dpo.simulate({ algoMode: 2, betaTemp: 0, groupSizeG: 2, verifierOn: 0 }, 'advanced');
  assert.ok(badDpo.reasoningGainPct < 50);
  const optDpoParams = { algoMode: 2, betaTemp: 1, groupSizeG: 8, verifierOn: 1 };
  const optDpoSim = dpo.simulate(optDpoParams, 'advanced');
  assert.equal(optDpoSim.modelsInVram, 2);
  assert.ok(optDpoSim.reasoningGainPct >= 94);
  assert.equal(optDpoSim.statusLabel, 'GRPO OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(dpo.tiers.advanced.challenge, { params: optDpoParams, simResult: optDpoSim }).correct,
    true
  );

  // 6. Synthetic Data & Distillation: Unfiltered self-loop + no dedupe + no decontam collapses & leaks 28%; Full pipeline hits DISTILL OPTIMAL
  const syn = topics['synthetic-distillation'];
  const badSyn = syn.simulate({ distillSource: 0, diversityDedupe: 0, decontamCheck: 0, studentSizeB: 0 }, 'advanced');
  assert.equal(badSyn.modelCollapse, true);
  assert.equal(badSyn.benchLeakPct, 28);
  assert.equal(badSyn.studentRetainPct, 46);
  const optSynParams = { distillSource: 2, diversityDedupe: 1, decontamCheck: 1, studentSizeB: 1 };
  const optSynSim = syn.simulate(optSynParams, 'advanced');
  assert.equal(optSynSim.modelCollapse, false);
  assert.equal(optSynSim.benchLeakPct, 0);
  assert.ok(optSynSim.studentRetainPct >= 93);
  assert.equal(optSynSim.statusLabel, 'DISTILL OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(syn.tiers.advanced.challenge, { params: optSynParams, simResult: optSynSim }).correct,
    true
  );
});

test('P9.4c All 7 non-EN lazy locale packs have 100% parity across all 6 post-training-adaptation topics', async () => {
  const topics = await loadDataAIGroupModule('post-training-adaptation');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('post-training-adaptation', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_POST_TRAINING_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in post-training-adaptation/${locale}.js`);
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

test('P9.4c ⌘K NL Navigator routes directly to all 6 Post-Training & Adaptation topics', () => {
  const checks = [
    ['supervised fine-tuning sft chat template sequence packing', '/data-ai/post-training-adaptation/sft-instruction-formatting'],
    ['lora low-rank adapter alpha scaling zero-latency merging', '/data-ai/post-training-adaptation/lora-geometry'],
    ['qlora nf4 normalfloat double quantization paged adamw', '/data-ai/post-training-adaptation/qlora-nf4'],
    ['rlhf reward model bradley-terry kl tether reward hacking', '/data-ai/post-training-adaptation/rlhf-reward-models'],
    ['dpo grpo direct preference group-relative critic-free alignment', '/data-ai/post-training-adaptation/dpo-grpo-alignment'],
    ['synthetic data distillation model collapse rejection sampling 13-gram decontamination', '/data-ai/post-training-adaptation/synthetic-distillation'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
