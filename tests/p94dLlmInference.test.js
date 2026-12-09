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

const EXPECTED_INFERENCE_TOPICS = [
  'prefill-vs-decode',
  'quantization-fp8-int4',
  'continuous-batching',
  'paged-attention',
  'speculative-decoding',
  'latency-throughput-routing',
];

test('P9.4d llm-inference-serving group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR, 3D Arch & renderer contracts', async () => {
  const group = getDataAIGroupById('llm-inference-serving');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('llm-inference-serving');
  assert.ok(topics);

  for (const id of EXPECTED_INFERENCE_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing llm-inference-serving topic: ${id}`);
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
    const rendererFactory = await loadDataAITopicRendererFactory('llm-inference-serving', id);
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

test('P9.4d All 6 LLM Inference & Serving simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('llm-inference-serving');

  // 1. Prefill vs Decode: Co-located unchunked 16K B=1 stalls (>70ms TPOT, >2000ms TTFT); Disagg + Prefix Cache + B=16 hits ROOFLINE OPTIMAL
  const pvd = topics['prefill-vs-decode'];
  const badPvd = pvd.simulate({ serveArch: 0, batchSize: 1, promptLenK: 16, prefixCache: 0 }, 'advanced');
  assert.ok(badPvd.tpotMs > 70 && badPvd.ttftMs > 1800);
  const optPvdParams = { serveArch: 2, batchSize: 16, promptLenK: 16, prefixCache: 1 };
  const optPvdSim = pvd.simulate(optPvdParams, 'advanced');
  assert.ok(optPvdSim.tpotMs <= 20 && optPvdSim.ttftMs <= 350);
  assert.equal(optPvdSim.statusLabel, 'ROOFLINE OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(pvd.tiers.advanced.challenge, { params: optPvdParams, simResult: optPvdSim }).correct,
    true
  );

  // 2. Quantization: Naive INT4 crashes PPL (+28.5%); AWQ Group-128 + Salient 1% + FP8 KV hits QUANT OPTIMAL
  const q = topics['quantization-fp8-int4'];
  const badQ = q.simulate({ quantScheme: 1, groupSize: 0, outlierProtect: 0, kvQuant: 0 }, 'advanced');
  assert.ok(badQ.pplDegradePct >= 25);
  const optQParams = { quantScheme: 3, groupSize: 1, outlierProtect: 1, kvQuant: 1 };
  const optQSim = q.simulate(optQParams, 'advanced');
  assert.ok(optQSim.vramGb <= 45 && optQSim.pplDegradePct <= 1.0 && optQSim.decodeSpeedupX >= 3.0);
  assert.equal(optQSim.statusLabel, 'QUANT OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(q.tiers.advanced.challenge, { params: optQParams, simResult: optQSim }).correct,
    true
  );

  // 3. Continuous Batching: Static 10x skew wastes 68% & 145ms P99; Continuous + Chunked + 4096 hits BATCHING OPTIMAL
  const cb = topics['continuous-batching'];
  const badCb = cb.simulate({ schedulerMode: 0, chunkedPrefill: 0, maxBatchTokens: 512, reqSkew: 1 }, 'advanced');
  assert.equal(badCb.bubbleWastePct, 68);
  assert.ok(badCb.p99InterTokMs >= 140);
  const optCbParams = { schedulerMode: 1, chunkedPrefill: 1, maxBatchTokens: 4096, reqSkew: 1 };
  const optCbSim = cb.simulate(optCbParams, 'advanced');
  assert.ok(optCbSim.throughputTokS >= 2500 && optCbSim.p99InterTokMs <= 30);
  assert.equal(optCbSim.statusLabel, 'BATCHING OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(cb.tiers.advanced.challenge, { params: optCbParams, simResult: optCbSim }).correct,
    true
  );

  // 4. PagedAttention: Contiguous OOMs 96 reqs (68% waste); Paged 16-tok + Prefix CoW hits PAGED OPTIMAL
  const pa = topics['paged-attention'];
  const badPa = pa.simulate({ kvAllocMode: 0, blockSizeTok: 1, prefixCow: 0, concurrentReqs: 96 }, 'advanced');
  assert.equal(badPa.kvOom, true);
  assert.equal(badPa.fragWastePct, 68);
  const optPaParams = { kvAllocMode: 1, blockSizeTok: 0, prefixCow: 1, concurrentReqs: 96 };
  const optPaSim = pa.simulate(optPaParams, 'advanced');
  assert.equal(optPaSim.kvOom, false);
  assert.ok(optPaSim.fragWastePct <= 4 && optPaSim.maxSupportedBatch >= 120);
  assert.equal(optPaSim.statusLabel, 'PAGED OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(pa.tiers.advanced.challenge, { params: optPaParams, simResult: optPaSim }).correct,
    true
  );

  // 5. Speculative Decoding: Weak draft gamma=12 approx drifts & slows (<1x); Aligned gamma=5 exact hits SPECULATIVE OPTIMAL
  const sd = topics['speculative-decoding'];
  const badSd = sd.simulate({ draftPolicy: 1, gammaK: 12, exactVerify: 0 }, 'advanced');
  assert.equal(badSd.lossless, false);
  assert.ok(badSd.wallSpeedupX < 1.0);
  const optSdParams = { draftPolicy: 2, gammaK: 5, exactVerify: 1 };
  const optSdSim = sd.simulate(optSdParams, 'advanced');
  assert.equal(optSdSim.lossless, true);
  assert.ok(optSdSim.wallSpeedupX >= 2.6);
  assert.equal(optSdSim.statusLabel, 'SPECULATIVE OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(sd.tiers.advanced.challenge, { params: optSdParams, simResult: optSdSim }).correct,
    true
  );

  // 6. Latency vs Throughput & Routing: 70B-only no-cache CPU-autoscale B=64 breaches SLA (>900ms, $2.85/1M); Full Pareto stack hits PARETO OPTIMAL
  const lt = topics['latency-throughput-routing'];
  const badLt = lt.simulate({ routingTier: 0, semanticCache: 0, autoscaleMetric: 0, targetBatch: 64 }, 'advanced');
  assert.equal(badLt.slaPass, false);
  assert.ok(badLt.p95TtftMs > 800 && badLt.costPer1MTokUsd > 2.5);
  const optLtParams = { routingTier: 1, semanticCache: 1, autoscaleMetric: 1, targetBatch: 24 };
  const optLtSim = lt.simulate(optLtParams, 'advanced');
  assert.equal(optLtSim.slaPass, true);
  assert.ok(optLtSim.costPer1MTokUsd <= 0.5 && optLtSim.p95TtftMs <= 180);
  assert.equal(optLtSim.statusLabel, 'PARETO OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(lt.tiers.advanced.challenge, { params: optLtParams, simResult: optLtSim }).correct,
    true
  );
});

test('P9.4d All 7 non-EN lazy locale packs have 100% parity across all 6 llm-inference-serving topics', async () => {
  const topics = await loadDataAIGroupModule('llm-inference-serving');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('llm-inference-serving', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_INFERENCE_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in llm-inference-serving/${locale}.js`);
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

test('P9.4d ⌘K NL Navigator routes directly to all 6 LLM Inference & Serving topics', () => {
  const checks = [
    ['prefill vs decode ttft tpot disaggregated prefill prefix kv cache', '/data-ai/llm-inference-serving/prefill-vs-decode'],
    ['awq gptq smoothquant fp8 w8a8 int4 quantization activation outliers', '/data-ai/llm-inference-serving/quantization-fp8-int4'],
    ['continuous batching in-flight batching chunked prefill iteration-level scheduling', '/data-ai/llm-inference-serving/continuous-batching'],
    ['pagedattention block tables vllm paging copy-on-write prefix', '/data-ai/llm-inference-serving/paged-attention'],
    ['speculative decoding eagle draft modified rejection sampling lossless speedup', '/data-ai/llm-inference-serving/speculative-decoding'],
    ['latency vs throughput model cascade semantic prompt cache kv-queue autoscale', '/data-ai/llm-inference-serving/latency-throughput-routing'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
