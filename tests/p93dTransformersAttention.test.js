import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_TIERS,
  getDataAIGroupById,
} from '../src/data/dataAI/manifest.js';
import { loadDataAIGroupModule } from '../src/data/dataAI/groups/loader.js';
import { loadDataAITopicRendererFactory } from '../src/scenes/dataAI/rendererLoader.js';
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

const EXPECTED_TRANSFORMER_TOPICS = [
  'bpe-unigram-tokenization',
  'positional-rope-alibi',
  'scaled-dot-product-attention',
  'causal-masking-gqa-mqa',
  'kv-cache-memory-bottlenecks',
  'flash-attention-sram',
];

test('P9.3d transformers-attention group is 6/6 LIVE (Wave 2 24/24 Complete!) with valid schemas, Pyodide sandboxes, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('transformers-attention');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('transformers-attention');
  assert.ok(topics);

  for (const id of EXPECTED_TRANSFORMER_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing transformers-attention topic: ${id}`);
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
    const rendererFactory = await loadDataAITopicRendererFactory('transformers-attention', id);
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
  }
});

test('P9.3d All 6 Transformers & Attention simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('transformers-attention');

  // 1. BPE & Unigram Tokenization: Word-Level hits 34% OOV on multilingual; 128K Byte-BPE + single-digit hits LLAMA-3 OPTIMAL
  const bpe = topics['bpe-unigram-tokenization'];
  const badBpe = bpe.simulate({ algo: 1, vocabK: 32, langMix: 1, digitSplit: 0 }, 'advanced');
  assert.equal(badBpe.oovPct, 34.0);
  const optBpeParams = { algo: 2, vocabK: 128, langMix: 1, digitSplit: 1 };
  const optBpeSim = bpe.simulate(optBpeParams, 'advanced');
  assert.equal(optBpeSim.oovPct, 0);
  assert.ok(optBpeSim.fertility <= 1.45 && optBpeSim.arithAccPct >= 95);
  assert.equal(optBpeSim.statusLabel, 'LLAMA-3 OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(bpe.tiers.advanced.challenge, { params: optBpeParams, simResult: optBpeSim }).correct,
    true
  );

  // 2. Sinusoidal, RoPE & ALiBi: Learned Absolute hard-crashes >4K; RoPE θ=10K phase-collapses at 128K; θ=500K + YaRN hits 128K ROPE OPTIMAL
  const rope = topics['positional-rope-alibi'];
  assert.equal(rope.simulate({ posMethod: 0, ropeBaseK: 10, ctxLenK: 16, yarnOn: 0 }, 'intermediate').hardCrash, true);
  assert.equal(rope.simulate({ posMethod: 2, ropeBaseK: 10, ctxLenK: 128, yarnOn: 0 }, 'advanced').phaseCollapse, true);
  const optRopeParams = { posMethod: 2, ropeBaseK: 500, ctxLenK: 128, yarnOn: 1 };
  const optRopeSim = rope.simulate(optRopeParams, 'advanced');
  assert.ok(optRopeSim.ppl <= 6.8 && optRopeSim.needleRecallPct >= 92);
  assert.equal(optRopeSim.statusLabel, '128K ROPE OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(rope.tiers.advanced.challenge, { params: optRopeParams, simResult: optRopeSim }).correct,
    true
  );

  // 3. Scaled Dot-Product Attention (existing flagship still passes)
  const attn = topics['scaled-dot-product-attention'];
  const optAttnParams = { dK: 16, numHeads: 4, temperature: 1.0, causalMask: 1, applyScale: 1 };
  assert.equal(
    evaluateTopicChallenge(attn.tiers.advanced.challenge, { params: optAttnParams, simResult: attn.simulate(optAttnParams, 'advanced') }).correct,
    true
  );

  // 4. Causal Masking, MQA & GQA: Bidirectional leaks & MHA OOMs Batch 128; GQA-4 fits 80 GB with -0.3% delta
  const gqa = topics['causal-masking-gqa-mqa'];
  const badGqa = gqa.simulate({ maskMode: 0, attnVariant: 0, batchSize: 128 }, 'advanced');
  assert.equal(badGqa.futureLeak, true);
  assert.equal(badGqa.fits80Gb, false);
  const optGqaParams = { maskMode: 1, attnVariant: 2, batchSize: 128 };
  const optGqaSim = gqa.simulate(optGqaParams, 'advanced');
  assert.equal(optGqaSim.fits80Gb, true);
  assert.equal(optGqaSim.kvCompressionX, 8);
  assert.equal(optGqaSim.statusLabel, 'GQA OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(gqa.tiers.advanced.challenge, { params: optGqaParams, simResult: optGqaSim }).correct,
    true
  );

  // 5. KV-Cache & Memory Bandwidth: Batch 1 starves HBM; FP8 KV + Batch 32 at 32K hits ROOFLINE OPTIMAL
  const kv = topics['kv-cache-memory-bottlenecks'];
  const starvedKv = kv.simulate({ kvCacheOn: 1, kvPrecision: 0, decodeBatch: 1, ctxTokensK: 32 }, 'advanced');
  assert.equal(starvedKv.statusLabel, 'BANDWIDTH STARVED');
  const optKvParams = { kvCacheOn: 1, kvPrecision: 1, decodeBatch: 32, ctxTokensK: 32 };
  const optKvSim = kv.simulate(optKvParams, 'advanced');
  assert.equal(optKvSim.fits80Gb, true);
  assert.ok(optKvSim.throughputTokS >= 1600);
  assert.equal(optKvSim.statusLabel, 'ROOFLINE OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(kv.tiers.advanced.challenge, { params: optKvParams, simResult: optKvSim }).correct,
    true
  );

  // 6. FlashAttention Tiling & SRAM: Standard 32K hits 137 GB OOM; Oversized 256×256 spills SRAM; Optimal 128×64 + Causal Skip hits FLASH-2 OPTIMAL
  const flash = topics['flash-attention-sram'];
  assert.equal(flash.simulate({ kernelType: 0, tileSize: 1, seqLenK: 32, causalSkip: 0 }, 'advanced').hbmOom, true);
  assert.equal(flash.simulate({ kernelType: 1, tileSize: 2, seqLenK: 32, causalSkip: 1 }, 'advanced').sramSpill, true);
  const optFlashParams = { kernelType: 1, tileSize: 1, seqLenK: 32, causalSkip: 1 };
  const optFlashSim = flash.simulate(optFlashParams, 'advanced');
  assert.ok(optFlashSim.attnHbmGb <= 1.5 && optFlashSim.speedupX >= 6.5);
  assert.equal(optFlashSim.statusLabel, 'FLASH-2 OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(flash.tiers.advanced.challenge, { params: optFlashParams, simResult: optFlashSim }).correct,
    true
  );
});

test('P9.3d All 7 non-EN lazy locale packs have 100% parity across all 6 transformers-attention topics', async () => {
  const topics = await loadDataAIGroupModule('transformers-attention');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('transformers-attention', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_TRANSFORMER_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in transformers-attention/${locale}.js`);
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

test('P9.3d ⌘K NL Navigator routes directly to all 6 Transformers & Attention topics', () => {
  const checks = [
    ['byte-level bpe tokenization tiktoken vocab fertility', '/data-ai/transformers-attention/bpe-unigram-tokenization'],
    ['rotary position rope alibi yarn scaling', '/data-ai/transformers-attention/positional-rope-alibi'],
    ['scaled dot-product multi-head attention qkv', '/data-ai/transformers-attention/scaled-dot-product-attention'],
    ['grouped-query attention gqa mqa causal masking', '/data-ai/transformers-attention/causal-masking-gqa-mqa'],
    ['kv-cache memory bandwidth roofline fp8 kv', '/data-ai/transformers-attention/kv-cache-memory-bottlenecks'],
    ['flashattention sram tiling online safe softmax', '/data-ai/transformers-attention/flash-attention-sram'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
