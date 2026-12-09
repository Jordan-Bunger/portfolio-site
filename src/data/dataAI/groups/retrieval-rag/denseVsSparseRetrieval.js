/**
 * Wave 3 — Retrieval & RAG: Dense Bi-Encoders vs. BM25/SPLADE (`dense-vs-sparse-retrieval`)
 */

const RETRIEVER_NAMES = [
  'BM25 Lexical Only',
  'Dense Bi-Encoder Only',
  'Learned Sparse (SPLADE)',
  'Hybrid Dense + BM25',
];

export function simulateDenseVsSparse(rawParams = {}, tier = 'basic') {
  const retrieverMode = Math.max(0, Math.min(3, Math.round(Number(rawParams.retrieverMode ?? 3))));
  const queryProfile = Math.max(0, Math.min(2, Math.round(Number(rawParams.queryProfile ?? 2))));
  const bm25K1 = Math.max(0.4, Math.min(2.4, Number(rawParams.bm25K1 ?? 1.2)));
  const normCosine = Math.max(0, Math.min(1, Math.round(Number(rawParams.normCosine ?? 1))));

  const k1Penalty = Math.abs(bm25K1 - 1.2) > 0.8 ? 4 : 0;
  const dotPenalty = !normCosine && (retrieverMode === 1 || retrieverMode === 3) ? 9 : 0;

  let semanticRecallPct;
  let exactSkuPct;

  if (retrieverMode === 0) {
    // BM25 Only
    semanticRecallPct = queryProfile === 0 ? 46 : queryProfile === 1 ? 94 : 68;
    exactSkuPct = 96 - k1Penalty;
  } else if (retrieverMode === 1) {
    // Dense Bi-Encoder Only
    semanticRecallPct = (queryProfile === 0 ? 93 : queryProfile === 1 ? 48 : 72) - dotPenalty;
    exactSkuPct = 44 - Math.round(dotPenalty * 0.5);
  } else if (retrieverMode === 2) {
    // Learned Sparse SPLADE
    semanticRecallPct = queryProfile === 0 ? 85 : queryProfile === 1 ? 92 : 88;
    exactSkuPct = 92;
  } else {
    // Hybrid Dense + BM25
    semanticRecallPct = (queryProfile === 0 ? 95 : queryProfile === 1 ? 96 : 96) - Math.round(dotPenalty * 0.7);
    exactSkuPct = 97 - Math.round(k1Penalty * 0.5);
  }

  const ndcg10 = Number(
    Math.min(0.98, Math.max(0.35, (semanticRecallPct * 0.6 + exactSkuPct * 0.4) / 100 - (dotPenalty ? 0.04 : 0))).toFixed(2)
  );

  const statusLabel =
    retrieverMode === 1 && queryProfile >= 1
      ? 'EXACT SKU MISS!'
      : retrieverMode === 0 && queryProfile !== 1
      ? 'VOCAB MISMATCH!'
      : !normCosine && (retrieverMode === 1 || retrieverMode === 3)
      ? 'UNNORMALIZED DOT!'
      : retrieverMode === 3 && normCosine === 1 && ndcg10 >= 0.93
      ? 'HYBRID OPTIMAL'
      : 'BALANCED';

  const steps = [
    {
      index: 0,
      id: 'encode',
      label: `Encode Query via ${RETRIEVER_NAMES[retrieverMode]}`,
      codeLine: 1,
      archNodeId: 'encode',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.7,
      durationMult: 0.9,
      visualPhase: 'encode',
      detail:
        retrieverMode === 0
          ? `BM25 TF-IDF saturation k1 = ${bm25K1.toFixed(1)} scores exact lexical terms.`
          : retrieverMode === 2
          ? 'SPLADE predicts sparse vocabulary expansion weights (synonyms + exact tokens!).'
          : `Dense encoder projects query to ℝ^1536 (${normCosine ? 'L2-normalized Cosine' : 'RAW unnormalized dot!'}).`,
    },
    {
      index: 1,
      id: 'semantic',
      label: `Semantic Paraphrase Recall: ${semanticRecallPct}%`,
      codeLine: 2,
      archNodeId: 'dense',
      soundEvent: semanticRecallPct < 70 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: semanticRecallPct < 70 ? 0.94 : 0.78,
      durationMult: 0.95,
      visualPhase: 'semantic',
      detail:
        retrieverMode === 0
          ? 'Pure BM25 misses conceptual synonyms ("car" vs "automobile", "latency" vs "slow")!'
          : 'Vector space / learned expansion bridges conceptual paraphrases cleanly.',
    },
    {
      index: 2,
      id: 'lexical',
      label: `Exact SKU / Error-Code Recall: ${exactSkuPct}%`,
      codeLine: 3,
      archNodeId: 'sparse',
      soundEvent: exactSkuPct < 60 ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: exactSkuPct < 60 ? 0.95 : 0.82,
      durationMult: 1.0,
      visualPhase: 'lexical',
      detail:
        retrieverMode === 1
          ? 'Pure Dense vectors lose out-of-distribution identifiers like ERR_429_QUOTA or SKU-991A!'
          : 'Inverted index / IDF sharply boosts rare exact identifiers.',
    },
    {
      index: 3,
      id: 'score',
      label: `Compute Ranking Quality: NDCG@10 = ${ndcg10}`,
      codeLine: 4,
      archNodeId: 'fuse',
      soundEvent: ndcg10 >= 0.93 ? 'attention' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'score',
      detail: !normCosine && (retrieverMode === 1 || retrieverMode === 3)
        ? 'Unnormalized dot products bias toward high-norm hub vectors — enable L2 Cosine!'
        : `Balanced semantic + lexical signal achieved NDCG@10 = ${ndcg10}.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Retriever Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'HYBRID OPTIMAL' || statusLabel === 'BALANCED' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `NDCG@10 = ${ndcg10} · Semantic = ${semanticRecallPct}% · Exact SKU = ${exactSkuPct}%.`,
    },
  ];

  return {
    retrieverMode,
    queryProfile,
    bm25K1,
    normCosine,
    semanticRecallPct,
    exactSkuPct,
    ndcg10,
    statusLabel,
    audioChannels: ['Query Enc', 'Dense Sphere', 'BM25 IDF', 'Dual Fuse', 'NDCG Gate'],
    metrics: [
      { id: 'ndcg', label: 'NDCG@10', value: `${ndcg10}` },
      { id: 'sem', label: 'Semantic', value: `${semanticRecallPct}%` },
      { id: 'sku', label: 'Exact SKU', value: `${exactSkuPct}%` },
      { id: 'norm', label: 'Similarity', value: normCosine ? 'L2 Cosine' : 'Raw Dot!' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const DENSE_VS_SPARSE_TOPIC = {
  id: 'dense-vs-sparse-retrieval',
  groupId: 'retrieval-rag',
  wave: 3,
  accent: '#f472b6',
  codeLang: 'python',
  fallbackTitle: 'Dense Bi-Encoders vs. BM25/SPLADE',
  fallbackSummary:
    'Contrast a 3D Dense embedding hypersphere against sparse BM25 inverted-index IDF towers: see Dense miss ERR_429, BM25 miss synonyms, and Hybrid + L2 Cosine unify both.',
  params: [
    {
      id: 'retrieverMode',
      label: 'Retriever Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'BM25 Lexical Only' },
        { value: 1, label: 'Dense Bi-Encoder Only' },
        { value: 2, label: 'Learned Sparse (SPLADE)' },
        { value: 3, label: 'Hybrid Dense + BM25' },
      ],
      default: 3,
      tierDefaults: { basic: 3, intermediate: 1, advanced: 0 },
    },
    {
      id: 'queryProfile',
      label: 'Query Workload',
      kind: 'enum',
      options: [
        { value: 0, label: 'Conceptual / Paraphrase' },
        { value: 1, label: 'Exact Error Code / SKU' },
        { value: 2, label: 'Mixed Enterprise Queries' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 1, advanced: 2 },
    },
    {
      id: 'bm25K1',
      label: 'BM25 TF Saturation (k₁)',
      kind: 'range',
      min: 0.4,
      max: 2.4,
      step: 0.2,
      default: 1.2,
      tierDefaults: { basic: 1.2, intermediate: 1.2, advanced: 1.2 },
    },
    {
      id: 'normCosine',
      label: 'Vector Normalization',
      kind: 'enum',
      options: [
        { value: 0, label: 'Raw Unnormalized Dot' },
        { value: 1, label: 'L2-Normalized Cosine' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Dual-Space Retrieval: Dense L2 Hypersphere + Sparse BM25/SPLADE Inverted Index',
    nodes: [
      { id: 'encode', label: 'Dual Query Encoder', role: 'Projects to ℝ^1536 + tokenized terms', pos: [-2.6, 0.4, 0], accent: '#38bdf8' },
      { id: 'dense', label: 'Dense L2 Hypersphere', role: 'Captures paraphrases & semantic intent', pos: [-0.9, 0.72, 0.35], accent: '#f472b6' },
      { id: 'sparse', label: 'BM25 / SPLADE Index', role: 'Exact IDF match on SKUs & error codes', pos: [-0.9, -0.58, -0.3], accent: '#fbbf24' },
      { id: 'fuse', label: 'Reciprocal Rank Fuse', role: 'Scale-free rank merge across both spaces', pos: [1.15, 0.1, 0.2], accent: '#a78bfa' },
      { id: 'eval', label: '0.96 NDCG@10 Gate', role: 'Wins both conceptual & exact queries', pos: [2.65, 0.25, 0], accent: '#34d399' },
    ],
    edges: [
      ['encode', 'dense'],
      ['encode', 'sparse'],
      ['dense', 'fuse'],
      ['sparse', 'fuse'],
      ['fuse', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Dense Bi-Encoders excel at conceptual paraphrases while BM25/IDF dominates exact identifiers (SKUs, error codes). Hybrid retrieval or SPLADE bridges both spaces.',
      codeLines: [
        '# Dual-Space Dense L2 Cosine + BM25 Lexical Retrieval',
        'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
        'dense_hits = vec_index.search(q_vec, top_k=20)    # Conceptual recall',
        'sparse_hits = bm25_index.search(query, k1=1.2)    # Exact ERR_429 recall',
        'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
        '# Captures both synonyms AND exact out-of-vocab identifiers!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do pure Dense Bi-Encoder embeddings frequently fail on enterprise queries containing exact error codes, part numbers, or acronyms (e.g., ERR_429_QUOTA)?',
        choices: [
          { id: 'lexical_gap', label: 'Dense vectors compress meaning into smooth semantic neighborhoods and lose exact out-of-distribution lexical matches that BM25/IDF captures effortlessly' },
          { id: 'too_long', label: 'Bi-Encoders cannot encode strings longer than 10 characters' },
          { id: 'no_gpu', label: 'Dense embeddings only work on CPUs and ignore uppercase letters' },
        ],
        correctChoiceId: 'lexical_gap',
        successFeedback: 'Spot on! Dense embeddings smooth over rare lexical strings, making BM25/SPLADE indispensable for enterprise search!',
        hintFeedback: 'Select Dense Bi-Encoder Only on Exact Error Code / SKU and see Exact SKU drop to 44% (EXACT SKU MISS!)!',
      },
    },
    intermediate: {
      summary:
        'On Exact Error Code / SKU queries, Dense-only retrieval drops to 44% Exact SKU recall! Add lexical matching (BM25, SPLADE, or Hybrid) and L2 Cosine normalization.',
      codeLines: [
        '# Fix Exact SKU Miss: Pair BM25 / SPLADE with L2-Normalized Dense',
        'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
        '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
        '# Rare identifier ERR_429 gets huge IDF weight -> rank #1!',
        'cos_sim = np.dot(q_norm, d_norm)  # L2 Cosine removes length bias',
        '# Exact SKU recall jumps from 44% -> 96%+!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Exact SKU Miss: On Exact Error Code / SKU queries, Dense-only dropped to 44%! Achieve Exact SKU >= 90% and NDCG@10 >= 0.88.',
        check: (params, sim) =>
          sim.queryProfile === 1 && sim.exactSkuPct >= 90 && sim.ndcg10 >= 0.88,
        successFeedback: 'Exact match restored! Lexical IDF / Hybrid retrieval pushed SKU recall above 90%.',
        hintFeedback: 'Keep Workload = Exact Error Code / SKU; choose BM25, SPLADE, or Hybrid + L2 Cosine.',
      },
    },
    advanced: {
      summary:
        'Mixed Enterprise workloads need BOTH conceptual paraphrase recall AND exact SKU precision. Fix BM25-only + Unnormalized Dot to Hybrid Dense + BM25 + L2 Cosine.',
      codeLines: [
        '# Staff Enterprise Dual-Retriever: Hybrid Dense (L2) + BM25 (k1=1.2)',
        'q_dense = F.normalize(embed_model(q), dim=-1)  # Unit hypersphere',
        'r_dense = hnsw.search(q_dense, k=50)',
        'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
        'ranked = rrf_merge(r_dense, r_bm25, k=60)',
        '# Mixed Enterprise: 96% Semantic · 97% Exact SKU · 0.96 NDCG@10!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Mixed Enterprise Search: Keep Mixed Enterprise Queries and hit HYBRID OPTIMAL (L2 Cosine, Exact SKU >= 95%, NDCG@10 >= 0.93)!',
        check: (params, sim) =>
          sim.queryProfile === 2 &&
          sim.retrieverMode === 3 &&
          sim.normCosine === 1 &&
          sim.exactSkuPct >= 95 &&
          sim.ndcg10 >= 0.93 &&
          sim.statusLabel === 'HYBRID OPTIMAL',
        successFeedback: 'Enterprise search mastered! Hybrid Dense (L2 Cosine) + BM25 achieved 96% semantic, 97% SKU, and 0.96 NDCG@10.',
        hintFeedback: 'Keep Workload = Mixed Enterprise; choose Hybrid Dense + BM25, L2-Normalized Cosine, and balanced k₁ (~1.2).',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'import math\ntf, dl, avgdl, k1, b = 3, 120, 100, 1.2, 0.75\nidf = math.log((10000 - 2 + 0.5) / (2 + 0.5) + 1)',
    runnableCode: `bm25 = idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))
print(f"Rare SKU BM25 score: {bm25:.2f} (IDF={idf:.2f})")`,
    expectedCheck: 'Rare SKU BM25 score:',
  },
  simulate: simulateDenseVsSparse,
};

export default DENSE_VS_SPARSE_TOPIC;
