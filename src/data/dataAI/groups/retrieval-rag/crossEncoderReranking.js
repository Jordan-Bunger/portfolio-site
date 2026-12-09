/**
 * Wave 3 — Retrieval & RAG: Cross-Encoder Reranking & Compression (`cross-encoder-reranking`)
 */

export function simulateCrossEncoderReranking(rawParams = {}, tier = 'basic') {
  const rerankStage = Math.max(0, Math.min(1, Math.round(Number(rawParams.rerankStage ?? 1))));
  const candPoolN = Math.max(10, Math.min(200, Math.round(Number(rawParams.candPoolN ?? 40))));
  const reorderCtx = Math.max(0, Math.min(1, Math.round(Number(rawParams.reorderCtx ?? 1))));
  const topKOut = Math.max(2, Math.min(12, Math.round(Number(rawParams.topKOut ?? 5))));

  const rerankMs = rerankStage ? Number((8 + candPoolN * 0.95).toFixed(1)) : 0.0;
  const mrr = rerankStage
    ? Number(Math.min(0.96, 0.78 + Math.log2(candPoolN / 10 + 1) * 0.068).toFixed(2))
    : 0.64;

  const promptTokens = topKOut * (reorderCtx ? 150 : 280);
  const lostInMidPenalty = !reorderCtx && topKOut >= 7 ? 17 : !reorderCtx ? 7 : 0;
  const llmAnswerAccPct = Math.max(40, Math.min(97, Math.round(mrr * 100 - lostInMidPenalty)));

  const statusLabel = !rerankStage
    ? 'NO JOINT ATTN'
    : rerankMs > 80
    ? 'RERANK TOO SLOW!'
    : !reorderCtx && topKOut >= 7
    ? 'LOST IN MIDDLE!'
    : rerankStage === 1 && reorderCtx === 1 && mrr >= 0.9 && rerankMs <= 75 && promptTokens <= 1000 && llmAnswerAccPct >= 92
    ? 'RERANK OPTIMAL'
    : 'TUNING';

  const steps = [
    {
      index: 0,
      id: 'stage1',
      label: `Stage-1 Fast Bi-Encoder Fetch (Top-${candPoolN} Candidates)`,
      codeLine: 1,
      archNodeId: 'stage1',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.7,
      durationMult: 0.9,
      visualPhase: 'stage1',
      detail: `Fast ANN vector search pulls ${candPoolN} candidate passages in ~10 ms.`,
    },
    {
      index: 1,
      id: 'joint',
      label: rerankStage ? `Stage-2 Cross-Encoder Joint Attention [Q; D] (${rerankMs} ms)` : 'SKIPPED Cross-Encoder (Bi-Encoder Only!)',
      codeLine: 2,
      archNodeId: 'cross',
      soundEvent: !rerankStage || rerankMs > 80 ? 'spill' : 'attention',
      activeChannels: [0, 1],
      intensity: !rerankStage || rerankMs > 80 ? 0.95 : 0.85,
      durationMult: 1.0,
      visualPhase: 'joint',
      detail: !rerankStage
        ? 'Without joint token attention across [Q; D], MRR stalls at 0.64 on subtle negation & multi-hop queries!'
        : rerankMs > 80
        ? `Scoring ${candPoolN} candidates takes ${rerankMs} ms > 75 ms SLA — narrow Stage-1 pool to 30–60!`
        : `Cross-Encoder lifts MRR to ${mrr} in ${rerankMs} ms.`,
    },
    {
      index: 2,
      id: 'compress',
      label: reorderCtx ? `Contextual Compression + Edges-First Reorder (${promptTokens} tok)` : `Raw Unordered Dump (${promptTokens} tok — Lost-in-Middle!)`,
      codeLine: 3,
      archNodeId: 'compress',
      soundEvent: reorderCtx ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'compress',
      detail: reorderCtx
        ? 'Prunes irrelevant filler sentences and places highest-ranked docs at start & end of prompt!'
        : 'Packing many raw docs buries key evidence in the middle of the context window (-17% accuracy!).',
    },
    {
      index: 3,
      id: 'answer',
      label: `Downstream LLM Answer Accuracy: ${llmAnswerAccPct}%`,
      codeLine: 4,
      archNodeId: 'prompt',
      soundEvent: llmAnswerAccPct >= 92 ? 'index' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'answer',
      detail: `Top-${topKOut} assembled prompt (${promptTokens} tokens) delivered to generator.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Reranking Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'RERANK OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `MRR = ${mrr} · Rerank = ${rerankMs} ms · Prompt = ${promptTokens} tok · Acc = ${llmAnswerAccPct}%.`,
    },
  ];

  return {
    rerankStage,
    candPoolN,
    reorderCtx,
    topKOut,
    rerankMs,
    mrr,
    promptTokens,
    llmAnswerAccPct,
    statusLabel,
    audioChannels: ['Stage-1 Pool', 'Cross-Enc', 'Edges-First', 'Prompt Tok', 'Acc Gate'],
    metrics: [
      { id: 'mrr', label: 'MRR@10', value: `${mrr}` },
      { id: 'ms', label: 'Rerank Lat', value: `${rerankMs} ms` },
      { id: 'tok', label: 'Prompt Tok', value: `${promptTokens}` },
      { id: 'acc', label: 'LLM Acc', value: `${llmAnswerAccPct}%` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const CROSS_ENCODER_RERANKING_TOPIC = {
  id: 'cross-encoder-reranking',
  groupId: 'retrieval-rag',
  wave: 3,
  accent: '#f472b6',
  codeLang: 'python',
  fallbackTitle: 'Cross-Encoder Reranking & Compression',
  fallbackSummary:
    'Funnel Stage-1 candidates through a 3D Cross-Encoder Joint-Attention prism, cure Lost-in-the-Middle prompt decay via Edges-First ordering, and stay under 75 ms SLA.',
  params: [
    {
      id: 'rerankStage',
      label: 'Stage-2 Reranker',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Bi-Encoder Only)' },
        { value: 1, label: 'Cross-Encoder Joint Attn' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'candPoolN',
      label: 'Stage-1 Candidate Pool (N)',
      kind: 'range',
      min: 10,
      max: 200,
      step: 10,
      default: 40,
      tierDefaults: { basic: 40, intermediate: 50, advanced: 200 },
    },
    {
      id: 'reorderCtx',
      label: 'Prompt Assembly',
      kind: 'enum',
      options: [
        { value: 0, label: 'Naive Order (Lost-in-Middle!)' },
        { value: 1, label: 'Edges-First + Compression' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'topKOut',
      label: 'Final Context Docs (K)',
      kind: 'range',
      min: 2,
      max: 12,
      step: 1,
      default: 5,
      tierDefaults: { basic: 5, intermediate: 8, advanced: 12 },
    },
  ],
  architecture: {
    title: 'Two-Stage Retrieve-Then-Rerank Pipeline & Lost-in-the-Middle Guard',
    nodes: [
      { id: 'stage1', label: 'Stage-1 Pool (N=40)', role: 'Fast ANN recall fetches top-40 docs', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'cross', label: 'Cross-Encoder [Q; D]', role: 'Full joint attention lifts MRR → 0.94', pos: [-1.25, -0.3, 0.4], accent: '#f472b6' },
      { id: 'compress', label: 'Edges-First + Pruner', role: 'Places best docs at start & end of prompt', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'prompt', label: 'Lean Prompt (<1K tok)', role: 'High signal-to-noise LLM context', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '75ms / 94% Acc Gate', role: 'Production rerank latency & accuracy', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['stage1', 'cross'],
      ['cross', 'compress'],
      ['compress', 'prompt'],
      ['prompt', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Bi-Encoders embed Query and Doc independently (fast, lower precision). A Stage-2 Cross-Encoder runs full joint attention on [Query; Doc] for top-40 candidates, lifting MRR dramatically.',
      codeLines: [
        '# Two-Stage Retrieve-Then-Rerank + Edges-First Prompt Ordering',
        'cands = hybrid_retrieve(query, top_n=40)       # Fast Stage-1 (~10 ms)',
        'pairs = [(query, d.text) for d in cands]',
        'scores = cross_encoder.predict(pairs)          # Joint [Q; D] attention!',
        'top_k = sort_by_score(cands, scores)[:5]',
        'prompt_docs = edges_first_reorder(compress(top_k))  # Beat Lost-in-Middle!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is a Cross-Encoder much more accurate than a Bi-Encoder, yet always run as a Stage-2 reranker on top-N candidates rather than over the whole 10M corpus?',
        choices: [
          { id: 'two_stage', label: 'A Cross-Encoder runs full token-by-token joint self-attention across [Query; Doc], so it cannot pre-index document vectors and must run online only on top-N candidates' },
          { id: 'smaller_vec', label: 'Cross-Encoders produce smaller 2D vectors that cannot be stored in HNSW' },
          { id: 'exact_only', label: 'Cross-Encoders only match exact keywords like BM25' },
        ],
        correctChoiceId: 'two_stage',
        successFeedback: 'Spot on! Because Q and D interact inside every Transformer layer, embeddings cannot be precomputed — hence the two-stage funnel!',
        hintFeedback: 'Try raising Candidate Pool N to 200 and watch Rerank Lat spike to 198 ms (RERANK TOO SLOW!)!',
      },
    },
    intermediate: {
      summary:
        'Without Stage-2 reranking, Bi-Encoder MRR stalls at 0.64! Enable Cross-Encoder Joint Attention on a lean candidate pool (30–60) under 75 ms.',
      codeLines: [
        '# Add Stage-2 Cross-Encoder Reranking Under 75 ms Budget',
        'from sentence_transformers import CrossEncoder',
        'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
        'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
        'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
        '# MRR@10 jumps from 0.64 -> 0.94 in ~46 ms!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Lift Ranking Precision: Bi-Encoder-only stalled at MRR = 0.64! Enable Cross-Encoder and tune Pool N for MRR@10 >= 0.88 and Rerank Lat <= 75 ms.',
        check: (params, sim) => sim.rerankStage === 1 && sim.mrr >= 0.88 && sim.rerankMs <= 75,
        successFeedback: 'Precision boosted! Stage-2 Cross-Encoder hit >= 0.88 MRR cleanly under 75 ms.',
        hintFeedback: 'Enable Cross-Encoder Joint Attn and keep Candidate Pool N around 30–60.',
      },
    },
    advanced: {
      summary:
        'Scoring N = 200 docs breaches latency (198 ms), and dumping K = 12 raw docs triggers Lost-in-the-Middle (3,360 tokens)! Narrow N to 40–60, prune K to 4–6, and enable Edges-First + Compression.',
      codeLines: [
        '# Staff Rerank + LongContextReorder + Contextual Compression',
        'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
        'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
        '# Edges-First: [rank#1, rank#3, rank#5, rank#4, rank#2]!',
        'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
        '# MRR 0.95 · 55 ms · 750 prompt tokens · 95% LLM Answer Accuracy!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Rerank SLA: Cure 198 ms Latency & Lost-in-the-Middle to RERANK OPTIMAL (MRR >= 0.90, Lat <= 75 ms, Prompt <= 1,000 tok, Acc >= 92%)!',
        check: (params, sim) =>
          sim.rerankStage === 1 &&
          sim.reorderCtx === 1 &&
          sim.mrr >= 0.9 &&
          sim.rerankMs <= 75 &&
          sim.promptTokens <= 1000 &&
          sim.llmAnswerAccPct >= 92 &&
          sim.statusLabel === 'RERANK OPTIMAL',
        successFeedback: 'Rerank pipeline optimal! Balanced pool N + Edges-First compression hit >= 92% accuracy under 75 ms and 1K tokens!',
        hintFeedback: 'Keep Cross-Encoder ON, lower Pool N to 40–60, turn Edges-First + Compression ON, and set Final Docs K to 4–6.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'ranked = ["doc1(0.96)", "doc2(0.91)", "doc3(0.84)", "doc4(0.77)", "doc5(0.72)"]',
    runnableCode: `edges_first = [ranked[0], ranked[2], ranked[4], ranked[3], ranked[1]]
print("Edges-First prompt order:", edges_first)`,
    expectedCheck: 'Edges-First prompt order:',
  },
  simulate: simulateCrossEncoderReranking,
};

export default CROSS_ENCODER_RERANKING_TOPIC;
