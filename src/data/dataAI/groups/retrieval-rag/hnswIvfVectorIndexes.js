/**
 * Wave 3 — Retrieval & RAG: HNSW & IVF-PQ Vector Indexes (`hnsw-ivf-vector-indexes`)
 */

const INDEX_NAMES = ['Flat Brute-Force (O(N))', 'IVF-PQ (Voronoi Cells)', 'HNSW Multi-Layer Graph'];
const QUANT_BYTES_PER_DIM = [4.0, 1.0, 0.042]; // FP32 (4B), SQ8 (1B), PQ8x8 (~64B/1536d)

export function simulateHnswIvfIndexes(rawParams = {}, tier = 'basic') {
  const indexType = Math.max(0, Math.min(2, Math.round(Number(rawParams.indexType ?? 2))));
  const efOrNprobe = Math.max(4, Math.min(128, Math.round(Number(rawParams.efOrNprobe ?? 48))));
  const quantType = Math.max(0, Math.min(2, Math.round(Number(rawParams.quantType ?? 1))));
  const corpusM = Math.max(1, Math.min(50, Math.round(Number(rawParams.corpusM ?? 10))));

  // RAM for corpusM million 1536-dim vectors + index structure overhead
  const vecRamGb = corpusM * 1.536 * QUANT_BYTES_PER_DIM[quantType];
  const graphOvhGb = indexType === 2 ? corpusM * 0.32 : indexType === 1 ? corpusM * 0.05 : 0;
  const ramGb = Number((vecRamGb + graphOvhGb).toFixed(1));
  const ramOom = ramGb > 128.0;

  let latencyMs;
  let recallAt10;

  if (indexType === 0) {
    latencyMs = Number((corpusM * 28.5).toFixed(1));
    recallAt10 = quantType === 2 ? 84 : quantType === 1 ? 99 : 100;
  } else if (indexType === 1) {
    latencyMs = Number((3.2 + efOrNprobe * 0.22 + corpusM * 0.14).toFixed(1));
    recallAt10 = Math.min(
      95,
      Math.max(45, Math.round(64 + Math.log2(efOrNprobe / 4 + 1) * 5.4 - (quantType === 2 ? 9 : quantType === 1 ? 1.5 : 0)))
    );
  } else {
    latencyMs = Number((1.8 + efOrNprobe * 0.14 + Math.log2(corpusM + 1) * 0.85).toFixed(1));
    recallAt10 = Math.min(
      99,
      Math.max(60, Math.round(78 + Math.log2(efOrNprobe / 4 + 1) * 4.4 - (quantType === 2 ? 12 : quantType === 1 ? 1.5 : 0)))
    );
  }

  const statusLabel = ramOom
    ? 'RAM > 128 GB OOM!'
    : indexType === 0 && latencyMs > 100
    ? 'O(N) SCAN SLOW!'
    : recallAt10 < 85
    ? 'LOW RECALL!'
    : indexType === 2 && quantType === 1 && !ramOom && recallAt10 >= 94 && latencyMs <= 25
    ? 'HNSW-SQ8 OPTIMAL'
    : 'ANN TUNED';

  const steps = [
    {
      index: 0,
      id: 'quant',
      label: `Store ${corpusM}M × 1536d Vectors (${ramGb} / 128 GB RAM)`,
      codeLine: 1,
      archNodeId: 'quant',
      soundEvent: ramOom ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: ramOom ? 0.96 : 0.72,
      durationMult: 0.9,
      visualPhase: 'quant',
      detail: ramOom
        ? `FP32 vectors (${ramGb} GB) overflow 128 GB RAM — enable SQ8 Scalar Quantization (4× smaller)!`
        : `${quantType === 1 ? 'SQ8 cuts vector RAM 4× with ~1% recall loss' : quantType === 2 ? 'PQ8×8 compresses 64× but adds quantization distortion' : 'Exact FP32 vectors'}.`,
    },
    {
      index: 1,
      id: 'entry',
      label: indexType === 2 ? 'Enter Sparse HNSW Top Layer (Long-Range Express Hops)' : indexType === 1 ? `Probe Top ${efOrNprobe} IVF Voronoi Centroids` : `Linear Brute-Force Scan Over All ${corpusM}M Vectors!`,
      codeLine: 2,
      archNodeId: 'coarse',
      soundEvent: indexType === 0 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'entry',
      detail:
        indexType === 2
          ? 'Hierarchical skip-list links jump across the vector space in O(log N) hops!'
          : indexType === 1
          ? 'Coarse k-means quantizer prunes >95% of Voronoi partitions.'
          : `Scanning ${corpusM}M vectors linearly takes ${latencyMs} ms!`,
    },
    {
      index: 2,
      id: 'search',
      label: indexType === 2 ? `Greedy Layer-0 Beam Search (efSearch = ${efOrNprobe})` : `Evaluate Candidate Distances (${latencyMs} ms)`,
      codeLine: 3,
      archNodeId: 'fine',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'search',
      detail: `efSearch / nprobe = ${efOrNprobe} governs the exact Recall@10 (${recallAt10}%) vs Latency (${latencyMs} ms) Pareto curve.`,
    },
    {
      index: 3,
      id: 'pareto',
      label: `Recall@10 = ${recallAt10}% · p95 Latency = ${latencyMs} ms`,
      codeLine: 4,
      archNodeId: 'pareto',
      soundEvent: recallAt10 >= 94 && latencyMs <= 25 ? 'attention' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'pareto',
      detail: `${INDEX_NAMES[indexType]} on ${corpusM}M corpus.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Index Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'HNSW-SQ8 OPTIMAL' || statusLabel === 'ANN TUNED' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `RAM = ${ramGb} GB · Recall@10 = ${recallAt10}% · Latency = ${latencyMs} ms.`,
    },
  ];

  return {
    indexType,
    efOrNprobe,
    quantType,
    corpusM,
    ramGb,
    ramOom,
    latencyMs,
    recallAt10,
    statusLabel,
    audioChannels: ['Vector RAM', 'Top Layer', 'Beam Walk', 'Pareto Curve', 'ANN Gate'],
    metrics: [
      { id: 'recall', label: 'Recall@10', value: `${recallAt10}%` },
      { id: 'lat', label: 'p95 Lat', value: `${latencyMs} ms` },
      { id: 'ram', label: 'Index RAM', value: `${ramGb} GB` },
      { id: 'ef', label: 'ef/nprobe', value: `${efOrNprobe}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const HNSW_IVF_INDEXES_TOPIC = {
  id: 'hnsw-ivf-vector-indexes',
  groupId: 'retrieval-rag',
  wave: 3,
  accent: '#f472b6',
  codeLang: 'python',
  fallbackTitle: 'HNSW & IVF-PQ Vector Indexes',
  fallbackSummary:
    'Descend a 3D multi-layer HNSW skip-list proximity graph vs IVF Voronoi cells, balance efSearch/nprobe latency vs recall, and fit 50M vectors into 128 GB RAM via SQ8.',
  params: [
    {
      id: 'indexType',
      label: 'ANN Index Family',
      kind: 'enum',
      options: [
        { value: 0, label: 'Flat Brute-Force (O(N))' },
        { value: 1, label: 'IVF (Voronoi Partitions)' },
        { value: 2, label: 'HNSW Multi-Layer Graph' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'efOrNprobe',
      label: 'Beam efSearch / nprobe',
      kind: 'range',
      min: 4,
      max: 128,
      step: 4,
      default: 48,
      tierDefaults: { basic: 48, intermediate: 16, advanced: 8 },
    },
    {
      id: 'quantType',
      label: 'Vector Quantization',
      kind: 'enum',
      options: [
        { value: 0, label: 'FP32 Raw (4B/dim)' },
        { value: 1, label: 'SQ8 Scalar Quant (4×)' },
        { value: 2, label: 'PQ8×8 Subspace (64×)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 2 },
    },
    {
      id: 'corpusM',
      label: 'Corpus Size (M Vecs)',
      kind: 'range',
      min: 1,
      max: 50,
      step: 1,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 10, advanced: 50 },
    },
  ],
  architecture: {
    title: 'HNSW Multi-Layer Skip-List Graph & SQ8 Scalar-Quantized Vector Engine',
    nodes: [
      { id: 'quant', label: 'SQ8 Quantizer (1B)', role: 'Compresses 50M×1536d 4× into <95 GB', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'coarse', label: 'HNSW Layer 2 → 1', role: 'O(log N) express long-range hops', pos: [-1.25, -0.3, 0.4], accent: '#f472b6' },
      { id: 'fine', label: 'Layer-0 Beam (ef=64)', role: 'Explores local proximity neighborhood', pos: [0.05, 0.45, -0.3], accent: '#a78bfa' },
      { id: 'pareto', label: 'Recall / Latency SLA', role: '95% Recall@10 in ~15 ms p95', pos: [1.35, -0.25, 0.35], accent: '#fbbf24' },
      { id: 'eval', label: '128 GB ANN Gate', role: 'Sub-25ms search across 50M docs', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['quant', 'coarse'],
      ['coarse', 'fine'],
      ['fine', 'pareto'],
      ['pareto', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Brute-force vector search scans O(N) embeddings linearly. HNSW builds a hierarchical skip-list of proximity graphs for O(log N) sub-20ms queries, while SQ8 cuts RAM 4×.',
      codeLines: [
        '# HNSW + SQ8 Scalar Quantization (Qdrant / pgvector / FAISS)',
        'import faiss',
        'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
        'index.hnsw.efConstruction = 200',
        'index.hnsw.efSearch = 64  # Tunes Recall@10 (~95%) vs latency (~15 ms)',
        'D, I = index.search(q_vec, k=10)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does an HNSW (Hierarchical Navigable Small World) index find top-K nearest neighbors among 50 million vectors in ~15 ms?',
        choices: [
          { id: 'skip_layers', label: 'Like a 3D skip-list of proximity graphs, greedy search takes long-range hops across sparse upper layers before zooming into dense local neighbors at layer 0' },
          { id: 'sort_all', label: 'It sorts all 50 million vectors sequentially on every query' },
          { id: 'hash_exact', label: 'It converts every embedding into an exact MD5 hash key' },
        ],
        correctChoiceId: 'skip_layers',
        successFeedback: 'Exactly! Hierarchical express layers collapse O(N) linear scans into O(log N) greedy walks!',
        hintFeedback: 'Switch between Flat Brute-Force (285+ ms) and HNSW Multi-Layer Graph (<20 ms)!',
      },
    },
    intermediate: {
      summary:
        'Flat Brute-Force takes 285 ms on 10M vectors! Switch to HNSW (or tuned IVF) to cut latency under 25 ms while keeping Recall@10 >= 92%.',
      codeLines: [
        '# Replace O(N) Flat Scan with HNSW Graph Index (Sub-25ms SLA)',
        'index = faiss.IndexHNSWFlat(1536, 32)',
        'index.hnsw.efSearch = 48  # Fast beam walk with 94%+ Recall@10',
        'D, I = index.search(queries, k=10)',
        '# 10M vectors: 285 ms -> ~11 ms (25x faster!) inside 128 GB RAM',
        'assert latency_ms <= 25 and recall_at_10 >= 92',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Break O(N) Scan Wall: Flat Brute-Force took 285 ms on 10M vectors! Keep Corpus >= 10M and achieve p95 Latency <= 25 ms, Recall@10 >= 92%, and RAM <= 128 GB.',
        check: (params, sim) =>
          sim.corpusM >= 10 && !sim.ramOom && sim.latencyMs <= 25 && sim.recallAt10 >= 92,
        successFeedback: 'Sub-25ms ANN achieved! HNSW slashed latency from 285 ms to ~12 ms at >= 92% recall.',
        hintFeedback: 'Keep Corpus >= 10M; choose HNSW Multi-Layer Graph and tune efSearch ~40–64 (SQ8 or FP32).',
      },
    },
    advanced: {
      summary:
        'At 50M × 1536d vectors on a 128 GB node, raw FP32 OOMs (323 GB) and PQ8×8 degrades recall (<85%). Combine HNSW + SQ8 Scalar Quantization + efSearch ~56–80!',
      codeLines: [
        '# Staff 50M-Vector Index on 128 GB Node: HNSW + SQ8 (92.8 GB RAM)',
        'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
        'index.train(sample_vectors); index.add(corpus_50m)',
        'index.hnsw.efSearch = 64  # ~15.6 ms p95 · 95% Recall@10!',
        '# Fits 92.8 GB <= 128 GB (vs 323 GB FP32 OOM) without PQ distortion!',
        'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 50M Vector Index: Keep Corpus = 50M and hit HNSW-SQ8 OPTIMAL (RAM <= 128 GB, Recall@10 >= 94%, p95 Latency <= 25 ms)!',
        check: (params, sim) =>
          sim.corpusM >= 50 &&
          sim.indexType === 2 &&
          sim.quantType === 1 &&
          !sim.ramOom &&
          sim.recallAt10 >= 94 &&
          sim.latencyMs <= 25 &&
          sim.statusLabel === 'HNSW-SQ8 OPTIMAL',
        successFeedback: '50M ANN mastered! HNSW + SQ8 fit 50M vectors in 92.8 GB at 95% Recall@10 in ~15.6 ms!',
        hintFeedback: 'Keep Corpus = 50M; select HNSW Multi-Layer Graph, SQ8 Scalar Quant, and efSearch ~56–84.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'corpus_m, dim = 50, 1536',
    runnableCode: `fp32_gb = corpus_m * dim * 4 / 1e3
sq8_gb = corpus_m * dim * 1 / 1e3 + corpus_m * 0.32
print(f"50M RAM -> FP32: {fp32_gb:.1f} GB | HNSW-SQ8: {sq8_gb:.1f} GB")`,
    expectedCheck: 'HNSW-SQ8:',
  },
  simulate: simulateHnswIvfIndexes,
};

export default HNSW_IVF_INDEXES_TOPIC;
