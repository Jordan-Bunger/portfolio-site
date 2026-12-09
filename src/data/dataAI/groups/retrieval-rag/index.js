/**
 * Wave 3 Flagship Group: Retrieval & RAG (`retrieval-rag`)
 * Lazy-loaded via Vite dynamic import() in `src/data/dataAI/groups/loader.js`.
 *
 * P9.1 Live Topic: `hybrid-rag-pipeline`
 *   - Deterministic Dense HNSW + Sparse BM25 + Reciprocal Rank Fusion (RRF) + Cross-Encoder Rerank simulator
 *   - Computes exact Recall@k, MRR, latency estimate, and prompt token budget
 *   - 3 difficulty tiers (Basic / Intermediate / Advanced) with commented Python
 *   - 3D Architecture Blueprint (`Query → Dense/Sparse Dual Retrievers → RRF Fusion → Reranker → Grounded LLM`)
 *   - P9.5+ dormant Pyodide sandbox descriptor
 */

const CORPUS_DOCS = [
  { id: 'D1', title: 'Kafka Partitioning & Key Ordering', denseSim: 0.91, bm25: 3.1, crossScore: 0.93, relevant: true, tokens: 185, pos: [-1.45, 0.55, 0.65] },
  { id: 'D2', title: 'EXACT_ERR_429 Rate Limit Runbook', denseSim: 0.52, bm25: 9.8, crossScore: 0.96, relevant: true, tokens: 160, pos: [1.55, 0.62, -0.42] },
  { id: 'D3', title: 'BigQuery Partition Pruning Guide', denseSim: 0.87, bm25: 5.4, crossScore: 0.89, relevant: true, tokens: 210, pos: [-0.85, -0.45, 1.1] },
  { id: 'D4', title: 'General Distributed Systems Essay', denseSim: 0.84, bm25: 2.2, crossScore: 0.41, relevant: false, tokens: 260, pos: [-1.25, -0.58, -0.62] },
  { id: 'D5', title: 'Legacy 2019 API Changelog', denseSim: 0.44, bm25: 7.5, crossScore: 0.34, relevant: false, tokens: 195, pos: [1.15, -0.68, 0.72] },
  { id: 'D6', title: 'Cloud Run Min-Instances Scale-to-Zero', denseSim: 0.79, bm25: 6.6, crossScore: 0.85, relevant: true, tokens: 170, pos: [0.35, 0.85, 0.45] },
  { id: 'D7', title: 'Unrelated UI Color Tokens Spec', denseSim: 0.31, bm25: 1.4, crossScore: 0.12, relevant: false, tokens: 140, pos: [0.95, 0.12, -1.25] },
  { id: 'D8', title: 'HNSW efSearch Latency Benchmarks', denseSim: 0.76, bm25: 4.9, crossScore: 0.72, relevant: false, tokens: 220, pos: [-0.45, 0.95, -0.88] },
];

/**
 * Pure-JS deterministic Hybrid Retrieval (Dense HNSW + Sparse BM25 + RRF + Rerank) simulator.
 */
export function simulateHybridRagPipeline(rawParams = {}, tier = 'basic') {
  const alpha = Math.max(0, Math.min(1, Number(rawParams.alpha ?? 0.55)));
  const rrfK = Math.max(10, Math.min(100, Math.round(Number(rawParams.rrfK ?? 60))));
  const topK = Math.max(2, Math.min(6, Math.round(Number(rawParams.topK ?? 4))));
  const efSearch = Math.max(16, Math.min(128, Math.round(Number(rawParams.efSearch ?? 64))));
  const rerankOn = Math.round(Number(rawParams.rerankOn ?? 1)) > 0;

  // Dense HNSW recall factor increases with efSearch
  const hnswRecallFactor = Math.min(1.0, 0.82 + (efSearch / 128) * 0.18);

  const denseOrder = [...CORPUS_DOCS]
    .map((d) => ({
      ...d,
      effDense: Number((d.denseSim * (d.id === 'D3' && efSearch < 32 ? 0.72 : hnswRecallFactor)).toFixed(3)),
    }))
    .sort((a, b) => b.effDense - a.effDense);

  const sparseOrder = [...CORPUS_DOCS].sort((a, b) => b.bm25 - a.bm25);

  const denseRankMap = new Map(denseOrder.map((d, idx) => [d.id, idx + 1]));
  const sparseRankMap = new Map(sparseOrder.map((d, idx) => [d.id, idx + 1]));

  const scored = CORPUS_DOCS.map((d) => {
    const rDense = denseRankMap.get(d.id);
    const rSparse = sparseRankMap.get(d.id);
    const rrfScore = alpha / (rrfK + rDense) + (1 - alpha) / (rrfK + rSparse);
    const finalScore = rerankOn ? rrfScore * 0.35 + d.crossScore * 0.65 : rrfScore * 42;
    return {
      ...d,
      rDense,
      rSparse,
      rrfScore: Number(rrfScore.toFixed(5)),
      finalScore: Number(finalScore.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.finalScore - a.finalScore);
  const selected = scored.slice(0, topK);

  const totalRelevant = CORPUS_DOCS.filter((d) => d.relevant).length;
  const relevantInTopK = selected.filter((d) => d.relevant).length;
  const recallAtK = Number((relevantInTopK / totalRelevant).toFixed(2));
  const precisionAtK = Number((relevantInTopK / topK).toFixed(2));
  const firstRelIdx = selected.findIndex((d) => d.relevant);
  const mrr = firstRelIdx >= 0 ? Number((1 / (firstRelIdx + 1)).toFixed(2)) : 0;
  const contextTokens = selected.reduce((sum, d) => sum + d.tokens, 0) + 120; // + prompt template
  const latencyMs = Math.round(14 + efSearch * 0.28 + (rerankOn ? 38 + topK * 4 : 6));

  const steps = [
    {
      index: 0,
      id: 'embed-tokenize',
      label: 'Encode Query (Vector + BM25 Terms)',
      codeLine: 1,
      archNodeId: 'encoder',
      soundEvent: 'scan',
      activeChannels: [0, 1],
      intensity: 0.66,
      durationMult: 0.9,
      visualPhase: 'encode',
      detail: 'Dual-encoded user query into dense embedding vector q_vec and sparse lexical terms.',
    },
    {
      index: 1,
      id: 'hnsw-walk',
      label: `Dense HNSW Search (ef=${efSearch})`,
      codeLine: 2,
      archNodeId: 'dense',
      soundEvent: 'index',
      activeChannels: [0, 2],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'dense',
      detail: `Top dense hits: ${denseOrder.slice(0, 3).map((d) => d.id).join(', ')} (semantic neighbors).`,
    },
    {
      index: 2,
      id: 'bm25-lookup',
      label: 'Sparse BM25 Inverted Index',
      codeLine: 3,
      archNodeId: 'sparse',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.76,
      durationMult: 0.9,
      visualPhase: 'sparse',
      detail: `Top lexical hits: ${sparseOrder.slice(0, 3).map((d) => d.id).join(', ')} (exact error codes & identifiers).`,
    },
    {
      index: 3,
      id: 'rrf-fusion',
      label: `Reciprocal Rank Fusion (α=${alpha.toFixed(2)}, k=${rrfK})`,
      codeLine: 4,
      archNodeId: 'fusion',
      soundEvent: 'join',
      activeChannels: [0, 1, 3],
      intensity: 0.86,
      durationMult: 1.05,
      visualPhase: 'fuse',
      detail: 'Merged dense & sparse rank lists without fragile score-scale normalization.',
    },
    {
      index: 4,
      id: 'cross-rerank',
      label: rerankOn ? 'Cross-Encoder Joint Reranking' : 'Bypass Reranker (RRF Order Only)',
      codeLine: 5,
      archNodeId: 'rerank',
      soundEvent: rerankOn ? 'attention' : 'transform',
      activeChannels: rerankOn ? [2, 3, 4] : [3],
      intensity: rerankOn ? 0.9 : 0.6,
      durationMult: rerankOn ? 1.15 : 0.8,
      visualPhase: 'rerank',
      detail: rerankOn
        ? `Joint cross-attention elevated grounded docs → Precision@${topK} = ${Math.round(precisionAtK * 100)}%.`
        : `Skipped cross-encoder (${latencyMs} ms total) — watch for lexical/semantic distractors.`,
    },
    {
      index: 5,
      id: 'grounded-prompt',
      label: `Assemble Top-${topK} Grounded Context`,
      codeLine: 6,
      archNodeId: 'llm',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.84,
      durationMult: 1.1,
      visualPhase: 'emit',
      detail: `Packaged ${selected.map((d) => d.id).join(', ')} (${contextTokens} tokens) · Recall@${topK} = ${Math.round(recallAtK * 100)}%.`,
    },
  ];

  return {
    alpha,
    rrfK,
    topK,
    efSearch,
    rerankOn,
    scored,
    selected,
    recallAtK,
    precisionAtK,
    mrr,
    contextTokens,
    latencyMs,
    audioChannels: ['Dense HNSW', 'Sparse BM25', 'Candidate Pool', 'RRF / Rerank', 'Grounded LLM'],
    metrics: [
      { id: 'recall', label: `Recall@${topK}`, value: `${Math.round(recallAtK * 100)}%` },
      { id: 'precision', label: `Prec@${topK}`, value: `${Math.round(precisionAtK * 100)}%` },
      { id: 'mrr', label: 'MRR', value: String(mrr) },
      { id: 'latency', label: 'Est. Latency', value: `${latencyMs} ms` },
      { id: 'tokens', label: 'Context Toks', value: String(contextTokens) },
    ],
    steps,
  };
}

export const HYBRID_RAG_TOPIC = {
  id: 'hybrid-rag-pipeline',
  groupId: 'retrieval-rag',
  wave: 3,
  accent: '#f472b6',
  codeLang: 'python',
  fallbackTitle: 'Hybrid Retrieval & RAG Pipeline',
  fallbackSummary:
    'Combine Dense HNSW vector search and Sparse BM25 via Reciprocal Rank Fusion (RRF), toggle Cross-Encoder reranking, and balance Recall@k, latency, and context tokens in 3D.',
  params: [
    {
      id: 'alpha',
      label: 'Dense Weight (α)',
      kind: 'range',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      default: 0.55,
      tierDefaults: { basic: 0.55, intermediate: 0.95, advanced: 0.15 },
    },
    {
      id: 'rrfK',
      label: 'RRF Constant (k)',
      kind: 'range',
      min: 10,
      max: 100,
      step: 10,
      default: 60,
      tierDefaults: { basic: 60, intermediate: 60, advanced: 40 },
    },
    {
      id: 'topK',
      label: 'Context Top-K',
      kind: 'range',
      min: 2,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 4 },
    },
    {
      id: 'efSearch',
      label: 'HNSW efSearch',
      kind: 'range',
      min: 16,
      max: 128,
      step: 16,
      default: 64,
      tierDefaults: { basic: 64, intermediate: 24, advanced: 32 },
    },
    {
      id: 'rerankOn',
      label: 'Cross-Encoder Rerank',
      kind: 'enum',
      options: [
        { value: 1, label: 'Enabled' },
        { value: 0, label: 'Disabled' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Production Hybrid RAG Serving Architecture',
    nodes: [
      { id: 'encoder', label: 'Query Dual Encoder', role: 'Dense embedding + lexical analyzer', pos: [-2.7, 0.2, 0], accent: '#38bdf8' },
      { id: 'dense', label: 'HNSW Vector Index', role: 'Semantic ANN graph traversal', pos: [-1.25, 0.92, 0.45], accent: '#a78bfa' },
      { id: 'sparse', label: 'BM25 Inverted Index', role: 'Exact error codes & entity match', pos: [-1.25, -0.78, -0.45], accent: '#22d3ee' },
      { id: 'fusion', label: 'Reciprocal Rank Fusion', role: 'Scale-free rank merge α/(k+r)', pos: [0.25, 0.08, 0.15], accent: '#f472b6' },
      { id: 'rerank', label: 'Cross-Encoder Reranker', role: 'Joint Q-D precision refinement', pos: [1.55, 0.35, -0.25], accent: '#fbbf24' },
      { id: 'llm', label: 'Grounded Generator LLM', role: 'Cited answer within token cap', pos: [2.75, 0.15, 0.25], accent: '#34d399' },
    ],
    edges: [
      ['encoder', 'dense'],
      ['encoder', 'sparse'],
      ['dense', 'fusion'],
      ['sparse', 'fusion'],
      ['fusion', 'rerank'],
      ['rerank', 'llm'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Dense vectors capture paraphrased intent while BM25 catches exact error codes and product IDs. Reciprocal Rank Fusion merges both ranked lists cleanly without fragile score calibration.',
      codeLines: [
        '# Hybrid Dense + BM25 Retrieval with Reciprocal Rank Fusion',
        'q_vec, q_terms = embed(query), tokenize_bm25(query)',
        'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
        'sparse_hits = bm25_index.search(q_terms)',
        'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
        'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
        'answer = llm.generate(query, context=ranked[:top_k])',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'A user searches for an exact code like "EXACT_ERR_429". Why does pure dense search (α = 1.0) often rank it poorly compared to Hybrid RRF?',
        choices: [
          { id: 'lexical', label: 'Dense embeddings smooth over rare literal IDs, whereas BM25 awards high IDF to exact token matches' },
          { id: 'tokens', label: 'Dense embeddings cannot store more than 100 documents' },
          { id: 'causal', label: 'Causal attention masks hide numbers inside queries' },
        ],
        correctChoiceId: 'lexical',
        successFeedback: 'Exactly right! Combining BM25 exact lexical precision with dense semantic recall solves the classic rare-identifier RAG failure mode.',
        hintFeedback: 'Slide Dense Weight α to 1.0 vs 0.50 with Rerank OFF and notice what happens to EXACT_ERR_429 (D2)!',
      },
    },
    intermediate: {
      summary:
        'Two-stage retrieval pairs fast first-stage recall (HNSW + BM25 + RRF) with a slower, higher-precision Cross-Encoder reranker that attends jointly across query and passage tokens.',
      codeLines: [
        '# Two-stage retrieval: high-recall fusion + high-precision rerank',
        'q_vec, q_terms = dual_encode(query)',
        'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
        'sparse_ranks = rank_map(bm25.query(q_terms))',
        'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
        'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
        'return build_cited_prompt(query, top_docs[:top_k])',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: Pure dense search with Rerank OFF is missing exact-match docs! Tune α, efSearch, and Rerank so Recall@4 reaches 100% AND Prec@4 reaches 100%.',
        check: (params, sim) =>
          sim.topK === 4 && sim.recallAtK >= 1.0 && sim.precisionAtK >= 1.0,
        successFeedback: 'Perfect 100% Recall@4 and Precision@4! Hybrid fusion + cross-encoder reranking eliminated both distractors cleanly.',
        hintFeedback: 'Keep Top-K = 4, balance Dense Weight α around 0.45–0.65, raise efSearch >= 48, and enable Cross-Encoder Rerank.',
      },
    },
    advanced: {
      summary:
        'Production RAG is a multi-objective Pareto problem across Recall@k, Precision@k, p95 latency (efSearch + rerank cost), and context token budget.',
      codeLines: [
        '# Latency- and token-budgeted Hybrid RAG router',
        'q_vec, q_terms = encode_with_cache(query)',
        'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
        'sparse = bm25.search(q_terms, top_n=24)',
        'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
        'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
        'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Production SLA Challenge: Achieve Recall@K = 100%, Prec@K = 100%, Context Toks <= 860, AND Est. Latency <= 85 ms simultaneously!',
        check: (params, sim) =>
          sim.recallAtK >= 1.0 &&
          sim.precisionAtK >= 1.0 &&
          sim.contextTokens <= 860 &&
          sim.latencyMs <= 85,
        successFeedback: 'Production SLA nailed! Balanced hybrid α, tuned efSearch (48–64), Top-K=4, and reranking hit 100% accuracy under 85 ms.',
        hintFeedback: 'Use Top-K = 4, Rerank Enabled, balanced α (~0.5), and keep efSearch in the sweet spot (48–64) so latency stays <= 85 ms.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'dense = ["D1", "D3", "D4", "D6", "D2"]\nsparse = ["D2", "D5", "D6", "D3", "D1"]',
    runnableCode: `alpha, k = 0.55, 60
docs = set(dense) | set(sparse)
scores = {
    d: (alpha / (k + dense.index(d) + 1) if d in dense else 0.0)
     + ((1 - alpha) / (k + sparse.index(d) + 1) if d in sparse else 0.0)
    for d in docs
}
print("RRF Ranking:", sorted(scores.items(), key=lambda x: -x[1]))`,
    expectedCheck: 'RRF Ranking',
  },
  simulate: simulateHybridRagPipeline,
};

import { CHUNKING_STRATEGIES_TOPIC } from './chunkingStrategies.js';
import { DENSE_VS_SPARSE_TOPIC } from './denseVsSparseRetrieval.js';
import { HNSW_IVF_INDEXES_TOPIC } from './hnswIvfVectorIndexes.js';
import { CROSS_ENCODER_RERANKING_TOPIC } from './crossEncoderReranking.js';
import { GROUNDEDNESS_RAG_FAILURES_TOPIC } from './groundednessRagFailures.js';

export const GROUP_TOPICS = {
  'chunking-strategies': CHUNKING_STRATEGIES_TOPIC,
  'dense-vs-sparse-retrieval': DENSE_VS_SPARSE_TOPIC,
  'hnsw-ivf-vector-indexes': HNSW_IVF_INDEXES_TOPIC,
  'hybrid-rag-pipeline': HYBRID_RAG_TOPIC,
  'cross-encoder-reranking': CROSS_ENCODER_RERANKING_TOPIC,
  'groundedness-rag-failures': GROUNDEDNESS_RAG_FAILURES_TOPIC,
};

export default GROUP_TOPICS;
