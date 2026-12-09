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

const EXPECTED_RAG_TOPICS = [
  'chunking-strategies',
  'dense-vs-sparse-retrieval',
  'hnsw-ivf-vector-indexes',
  'hybrid-rag-pipeline',
  'cross-encoder-reranking',
  'groundedness-rag-failures',
];

test('P9.4a retrieval-rag group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3D renderer contracts', async () => {
  const group = getDataAIGroupById('retrieval-rag');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('retrieval-rag');
  assert.ok(topics);

  for (const id of EXPECTED_RAG_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing retrieval-rag topic: ${id}`);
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
    const rendererFactory = await loadDataAITopicRendererFactory('retrieval-rag', id);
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

test('P9.4a All 6 Retrieval & RAG simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('retrieval-rag');

  // 1. Chunking Strategies: Fixed-1024 0% breaks 68%; Parent-Doc + Contextual Header + 15% overlap hits CONTEXTUAL OPTIMAL
  const chunk = topics['chunking-strategies'];
  const badChunk = chunk.simulate({ strategy: 0, chunkSize: 1024, overlapPct: 0, headerInject: 0 }, 'advanced');
  assert.equal(badChunk.boundaryBreaks, 68);
  assert.ok(badChunk.retrievalRecallPct < 45);
  const optChunkParams = { strategy: 2, chunkSize: 256, overlapPct: 15, headerInject: 1 };
  const optChunkSim = chunk.simulate(optChunkParams, 'advanced');
  assert.equal(optChunkSim.boundaryBreaks, 0);
  assert.ok(optChunkSim.retrievalRecallPct >= 95);
  assert.equal(optChunkSim.statusLabel, 'CONTEXTUAL OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(chunk.tiers.advanced.challenge, { params: optChunkParams, simResult: optChunkSim }).correct,
    true
  );

  // 2. Dense vs Sparse: Dense-only misses exact SKUs (44%); Hybrid + L2 Cosine on mixed hits HYBRID OPTIMAL
  const ds = topics['dense-vs-sparse-retrieval'];
  const badDs = ds.simulate({ retrieverMode: 1, queryProfile: 1, bm25K1: 1.2, normCosine: 1 }, 'intermediate');
  assert.ok(badDs.exactSkuPct < 50);
  const optDsParams = { retrieverMode: 3, queryProfile: 2, bm25K1: 1.2, normCosine: 1 };
  const optDsSim = ds.simulate(optDsParams, 'advanced');
  assert.ok(optDsSim.ndcg10 >= 0.93 && optDsSim.exactSkuPct >= 95);
  assert.equal(optDsSim.statusLabel, 'HYBRID OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(ds.tiers.advanced.challenge, { params: optDsParams, simResult: optDsSim }).correct,
    true
  );

  // 3. HNSW & IVF-PQ: Flat 10M takes 285ms; FP32 50M OOMs 128 GB; HNSW + SQ8 + ef=64 hits HNSW-SQ8 OPTIMAL
  const hnsw = topics['hnsw-ivf-vector-indexes'];
  assert.ok(hnsw.simulate({ indexType: 0, efOrNprobe: 16, quantType: 0, corpusM: 10 }, 'intermediate').latencyMs > 200);
  assert.equal(hnsw.simulate({ indexType: 2, efOrNprobe: 64, quantType: 0, corpusM: 50 }, 'advanced').ramOom, true);
  const optHnswParams = { indexType: 2, efOrNprobe: 64, quantType: 1, corpusM: 50 };
  const optHnswSim = hnsw.simulate(optHnswParams, 'advanced');
  assert.equal(optHnswSim.ramOom, false);
  assert.ok(optHnswSim.recallAt10 >= 94 && optHnswSim.latencyMs <= 25);
  assert.equal(optHnswSim.statusLabel, 'HNSW-SQ8 OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(hnsw.tiers.advanced.challenge, { params: optHnswParams, simResult: optHnswSim }).correct,
    true
  );

  // 4. Hybrid RAG Pipeline (existing flagship still passes)
  const hybrid = topics['hybrid-rag-pipeline'];
  const optHybridParams = { alpha: 0.55, rrfK: 60, topK: 4, efSearch: 48, rerankOn: 1 };
  assert.equal(
    evaluateTopicChallenge(hybrid.tiers.advanced.challenge, { params: optHybridParams, simResult: hybrid.simulate(optHybridParams, 'advanced') }).correct,
    true
  );

  // 5. Cross-Encoder Reranking: Pool=200 > 80ms; Naive K=12 Lost-in-Middle; Pool=40 + Edges-First + K=5 hits RERANK OPTIMAL
  const ce = topics['cross-encoder-reranking'];
  assert.ok(ce.simulate({ rerankStage: 1, candPoolN: 200, reorderCtx: 0, topKOut: 12 }, 'advanced').rerankMs > 150);
  const optCeParams = { rerankStage: 1, candPoolN: 40, reorderCtx: 1, topKOut: 5 };
  const optCeSim = ce.simulate(optCeParams, 'advanced');
  assert.ok(optCeSim.mrr >= 0.9 && optCeSim.rerankMs <= 75 && optCeSim.promptTokens <= 1000 && optCeSim.llmAnswerAccPct >= 92);
  assert.equal(optCeSim.statusLabel, 'RERANK OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(ce.tiers.advanced.challenge, { params: optCeParams, simResult: optCeSim }).correct,
    true
  );

  // 6. Groundedness & RAG Failures: Low recall + no abstain hallucinates >40%; Full defense hits GROUNDED OPTIMAL
  const gr = topics['groundedness-rag-failures'];
  const badGr = gr.simulate({ abstainGate: 0, citationVerify: 0, freshnessCheck: 1, ctxRecallPct: 50 }, 'intermediate');
  assert.ok(badGr.hallucinationPct >= 40);
  const optGrParams = { abstainGate: 1, citationVerify: 1, freshnessCheck: 1, ctxRecallPct: 90 };
  const optGrSim = gr.simulate(optGrParams, 'advanced');
  assert.ok(optGrSim.faithfulnessPct >= 95 && optGrSim.citationPrecPct >= 95 && optGrSim.hallucinationPct <= 5);
  assert.equal(optGrSim.statusLabel, 'GROUNDED OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(gr.tiers.advanced.challenge, { params: optGrParams, simResult: optGrSim }).correct,
    true
  );
});

test('P9.4a All 7 non-EN lazy locale packs have 100% parity across all 6 retrieval-rag topics', async () => {
  const topics = await loadDataAIGroupModule('retrieval-rag');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('retrieval-rag', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_RAG_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in retrieval-rag/${locale}.js`);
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

test('P9.4a ⌘K NL Navigator routes directly to all 6 Retrieval & RAG topics', () => {
  const checks = [
    ['parent-document chunking strategies contextual retrieval', '/data-ai/retrieval-rag/chunking-strategies'],
    ['dense vs sparse retrieval bm25 splade bi-encoder', '/data-ai/retrieval-rag/dense-vs-sparse-retrieval'],
    ['hnsw ivf-pq vector index efsearch sq8', '/data-ai/retrieval-rag/hnsw-ivf-vector-indexes'],
    ['hybrid rag pipeline reciprocal rank fusion rrf', '/data-ai/retrieval-rag/hybrid-rag-pipeline'],
    ['cross-encoder reranking lost-in-the-middle edges-first', '/data-ai/retrieval-rag/cross-encoder-reranking'],
    ['groundedness rag triad faithfulness abstention gate nli entailment', '/data-ai/retrieval-rag/groundedness-rag-failures'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
