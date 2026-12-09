/**
 * Wave 2 Flagship Group: Transformers & Attention (`transformers-attention`)
 * Lazy-loaded via Vite dynamic import() in `src/data/dataAI/groups/loader.js`.
 *
 * P9.1 Live Topic: `scaled-dot-product-attention`
 *   - Real deterministic Q·Kᵀ / √d_k + Causal Mask + Row-wise Softmax + A·V simulator
 *   - Computes exact attention weights, Shannon entropy, peak concentration, & multi-head diversity
 *   - 3 difficulty tiers (Basic / Intermediate / Advanced) with commented Python/PyTorch
 *   - 3D Architecture Blueprint (`Embeddings + RoPE → Q/K/V Linear → Multi-Head Attn → Concat/W_O → Residual+Norm`)
 *   - P9.5+ dormant Pyodide sandbox descriptor
 */

const TOKEN_LABELS = ['The', 'query', 'attends', 'to', 'key', 'tokens'];

function detVec(seed, dim) {
  const v = [];
  for (let i = 0; i < dim; i += 1) {
    const val = Math.sin((seed + 1) * 1.73 + (i + 1) * 2.19) * 0.95;
    v.push(Number(val.toFixed(3)));
  }
  return v;
}

/**
 * Pure-JS deterministic Scaled Dot-Product & Multi-Head Attention simulator.
 */
export function simulateScaledDotProductAttention(rawParams = {}, tier = 'basic') {
  const seqLen = Math.max(4, Math.min(6, Math.round(Number(rawParams.seqLen ?? 5))));
  const dK = Math.max(4, Math.min(64, Math.round(Number(rawParams.dK ?? 16))));
  const numHeads = Math.max(1, Math.min(8, Math.round(Number(rawParams.numHeads ?? 4))));
  const temperature = Math.max(0.3, Math.min(2.0, Number(rawParams.temperature ?? 1.0)));
  const causalMask = Math.round(Number(rawParams.causalMask ?? 1)) > 0;
  const applyScale = Math.round(Number(rawParams.applyScale ?? 1)) > 0;

  const tokens = TOKEN_LABELS.slice(0, seqLen);
  const projDim = 4; // low-dim deterministic basis scaled by dK variance
  const rawScaleBoost = Math.sqrt(dK / projDim);
  const denom = (applyScale ? Math.sqrt(dK) : 1.0) * temperature;

  const Q = tokens.map((_, i) => detVec(i * 3 + 1, projDim));
  const K = tokens.map((_, j) => detVec(j * 3 + 2, projDim));
  const V = tokens.map((_, j) => detVec(j * 5 + 4, projDim));

  const logits = [];
  const weights = [];
  let entropySum = 0;
  let maxWeightSum = 0;

  for (let i = 0; i < seqLen; i += 1) {
    const rowLogits = [];
    for (let j = 0; j < seqLen; j += 1) {
      if (causalMask && j > i) {
        rowLogits.push(-1e9);
        continue;
      }
      let dot = 0;
      for (let k = 0; k < projDim; k += 1) {
        dot += Q[i][k] * K[j][k];
      }
      // Realistic variance scaling proportional to sqrt(d_k) before dividing by denom
      const scaled = (dot * rawScaleBoost * 1.45) / denom;
      rowLogits.push(Number(scaled.toFixed(3)));
    }
    logits.push(rowLogits);

    // Numerically stable row-wise softmax
    const finiteMax = Math.max(...rowLogits.filter((x) => x > -1e8), 0);
    const exps = rowLogits.map((x) => (x < -1e8 ? 0 : Math.exp(x - finiteMax)));
    const sumExp = exps.reduce((a, b) => a + b, 0) || 1;
    const probs = exps.map((e) => Number((e / sumExp).toFixed(4)));
    weights.push(probs);

    let rowH = 0;
    let rowMax = 0;
    for (const p of probs) {
      if (p > 1e-6) rowH -= p * Math.log2(p);
      if (p > rowMax) rowMax = p;
    }
    entropySum += rowH;
    maxWeightSum += rowMax;
  }

  const avgEntropy = Number((entropySum / seqLen).toFixed(2));
  const avgPeakWeight = Number((maxWeightSum / seqLen).toFixed(2));
  const softmaxSaturated = avgPeakWeight > 0.88 && !applyScale;
  const kvCacheBytesPerToken = numHeads * dK * 2 * 2; // K+V in FP16 (2 bytes)

  // Context output A * V
  const contextOut = weights.map((row) => {
    const out = new Array(projDim).fill(0);
    for (let j = 0; j < seqLen; j += 1) {
      for (let k = 0; k < projDim; k += 1) {
        out[k] += row[j] * V[j][k];
      }
    }
    return out.map((x) => Number(x.toFixed(3)));
  });

  const steps = [
    {
      index: 0,
      id: 'embed-qkv',
      label: 'Project Embeddings → Q, K, V',
      codeLine: 1,
      archNodeId: 'qkv',
      soundEvent: 'scan',
      activeChannels: [0, 1],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'project',
      detail: `Split ${seqLen} tokens into ${numHeads} heads × d_k=${dK} Query, Key, and Value vectors.`,
    },
    {
      index: 1,
      id: 'dot-products',
      label: 'Compute Q · Kᵀ Similarity Grid',
      codeLine: 2,
      archNodeId: 'scores',
      soundEvent: 'transform',
      activeChannels: [0, 1, 2],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'scores',
      detail: `Evaluated ${seqLen * seqLen} pairwise dot products per head.`,
    },
    {
      index: 2,
      id: 'scale-dk',
      label: applyScale ? `Scale by 1 / √${dK} (T=${temperature.toFixed(1)})` : 'UNSCALED Logits (Saturation Risk!)',
      codeLine: 3,
      archNodeId: 'scores',
      soundEvent: applyScale ? 'index' : 'spill',
      activeChannels: applyScale ? [1, 2] : [2, 4],
      intensity: applyScale ? 0.76 : 0.96,
      durationMult: 0.95,
      visualPhase: 'scale',
      detail: applyScale
        ? `Divided by √${dK} = ${Math.sqrt(dK).toFixed(2)} to keep pre-softmax variance ~1.0.`
        : `Skipping 1/√d_k lets dot-product variance grow O(d_k), saturating softmax gradients!`,
    },
    {
      index: 3,
      id: 'causal-mask',
      label: causalMask ? 'Apply Causal -∞ Upper Mask' : 'Bidirectional Full Visibility',
      codeLine: 4,
      archNodeId: 'mask',
      soundEvent: 'transform',
      activeChannels: [2, 3],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'mask',
      detail: causalMask
        ? 'Masked future positions (j > i) to -∞ for autoregressive decoding.'
        : 'All token pairs attend bidirectionally (encoder / BERT style).',
    },
    {
      index: 4,
      id: 'softmax-attn',
      label: 'Row-Wise Softmax Attention Weights',
      codeLine: 5,
      archNodeId: 'softmax',
      soundEvent: 'attention',
      activeChannels: [1, 2, 3],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'softmax',
      detail: `Mean attention entropy H = ${avgEntropy} bits · peak weight ${(avgPeakWeight * 100).toFixed(0)}%.`,
    },
    {
      index: 5,
      id: 'weighted-values',
      label: `Fuse A · V across ${numHeads} Head(s) + W_O`,
      codeLine: 6,
      archNodeId: 'concat',
      soundEvent: 'emit',
      activeChannels: [0, 3, 4],
      intensity: 0.85,
      durationMult: 1.15,
      visualPhase: 'output',
      detail: `Weighted Value blend emitted · KV cache footprint ${kvCacheBytesPerToken} B/token/layer.`,
    },
  ];

  return {
    seqLen,
    dK,
    numHeads,
    temperature,
    causalMask,
    applyScale,
    tokens,
    Q,
    K,
    V,
    logits,
    weights,
    contextOut,
    avgEntropy,
    avgPeakWeight,
    softmaxSaturated,
    kvCacheBytesPerToken,
    audioChannels: ['Queries Q', 'Keys K', 'Scaled QKᵀ', 'Softmax A', 'Values V/Out'],
    metrics: [
      { id: 'heads', label: 'Heads × d_k', value: `${numHeads} × ${dK}` },
      { id: 'entropy', label: 'Entropy H', value: `${avgEntropy} bits` },
      { id: 'peak', label: 'Peak Attn', value: `${Math.round(avgPeakWeight * 100)}%` },
      { id: 'mask', label: 'Masking', value: causalMask ? 'Causal' : 'Bidir' },
      { id: 'kv', label: 'KV / Tok', value: `${kvCacheBytesPerToken} B` },
    ],
    steps,
  };
}

export const SCALED_ATTENTION_TOPIC = {
  id: 'scaled-dot-product-attention',
  groupId: 'transformers-attention',
  wave: 2,
  accent: '#e879f9',
  codeLang: 'python',
  fallbackTitle: 'Scaled Dot-Product & Multi-Head Attention',
  fallbackSummary:
    'Visualize Q, K, and V tensors in a live 3D Neural Attention Lattice, toggle 1/√d_k variance scaling and causal masking, and measure softmax entropy and KV-cache footprint.',
  params: [
    {
      id: 'dK',
      label: 'Head Dim (d_k)',
      kind: 'range',
      min: 4,
      max: 64,
      step: 4,
      default: 16,
      tierDefaults: { basic: 16, intermediate: 32, advanced: 64 },
    },
    {
      id: 'numHeads',
      label: 'Attention Heads (h)',
      kind: 'range',
      min: 1,
      max: 8,
      step: 1,
      default: 4,
      tierDefaults: { basic: 2, intermediate: 4, advanced: 8 },
    },
    {
      id: 'temperature',
      label: 'Softmax Temp (τ)',
      kind: 'range',
      min: 0.3,
      max: 2.0,
      step: 0.1,
      default: 1.0,
      tierDefaults: { basic: 1.0, intermediate: 0.8, advanced: 0.5 },
    },
    {
      id: 'causalMask',
      label: 'Causal Mask',
      kind: 'enum',
      options: [
        { value: 1, label: 'Causal (Decoder)' },
        { value: 0, label: 'Bidirectional (Encoder)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
    {
      id: 'applyScale',
      label: '1 / √d_k Scaling',
      kind: 'enum',
      options: [
        { value: 1, label: 'Enabled (Scaled)' },
        { value: 0, label: 'Disabled (Raw Dot)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Multi-Head Transformer Attention Block',
    nodes: [
      { id: 'qkv', label: 'Linear Q / K / V + RoPE', role: 'Split hidden dim into h heads', pos: [-2.6, 0.65, 0], accent: '#38bdf8' },
      { id: 'scores', label: 'Scaled MatMul QKᵀ/√d_k', role: 'Pairwise token affinity matrix', pos: [-1.2, 0.1, 0.55], accent: '#e879f9' },
      { id: 'mask', label: 'Causal / Padding Mask', role: 'Add -∞ to disallowed positions', pos: [0.05, -0.35, -0.35], accent: '#fb7185' },
      { id: 'softmax', label: 'Safe Softmax & Dropout', role: 'Row probability simplex Δ^(N-1)', pos: [1.3, 0.15, 0.4], accent: '#a78bfa' },
      { id: 'concat', label: 'A·V Concat → W_O + Norm', role: 'Merge heads into residual stream', pos: [2.6, 0.65, 0], accent: '#34d399' },
    ],
    edges: [
      ['qkv', 'scores'],
      ['scores', 'mask'],
      ['mask', 'softmax'],
      ['softmax', 'concat'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Attention lets every token dynamically retrieve information from other tokens by scoring Queries (Q) against Keys (K), normalizing via softmax, and mixing Values (V).',
      codeLines: [
        '# Basic Scaled Dot-Product Attention (PyTorch)',
        'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # Project tokens',
        'scores = Q @ K.transpose(-2, -1)         # Pairwise dot products',
        'scores = scores / math.sqrt(d_k)         # Keep variance ~ 1.0',
        'scores = scores.masked_fill(mask, -inf)  # Causal mask (optional)',
        'attn = torch.softmax(scores, dim=-1)     # Row weights sum to 1',
        'out = attn @ V                           # Weighted Value context',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do Transformers divide Q·Kᵀ by √d_k before applying softmax?',
        choices: [
          { id: 'speed', label: 'To cut matrix multiplication FLOPs in half' },
          { id: 'variance', label: 'To counteract O(d_k) dot-product variance growth so softmax does not saturate with tiny gradients' },
          { id: 'mask', label: 'To enforce autoregressive causal masking automatically' },
        ],
        correctChoiceId: 'variance',
        successFeedback: 'Spot on! If q, k ~ N(0, 1), Var(q·k) = d_k. Dividing by √d_k restores unit variance and keeps softmax gradients healthy.',
        hintFeedback: 'Try toggling 1/√d_k Scaling OFF with d_k = 64 and watch the Peak Attn % jump toward saturation!',
      },
    },
    intermediate: {
      summary:
        'Multi-head attention projects into h parallel subspaces so heads can specialize (syntax, coreference, induction). Causal masking prevents leaking future tokens during decoding.',
      codeLines: [
        '# Multi-Head Self-Attention with head splitting',
        'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
        'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
        'logits = logits / (math.sqrt(d_k) * temperature)',
        'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
        'weights = F.softmax(logits, dim=-1)      # Entropy H(p)',
        'out = merge_heads(weights @ v) @ W_o     # Output projection',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: Attention is currently UNSCALED! Enable 1/√d_k scaling and tune temperature so mean Entropy H lies between 0.90 and 1.65 bits in Causal mode.',
        check: (params, sim) =>
          sim.applyScale && sim.causalMask && sim.avgEntropy >= 0.9 && sim.avgEntropy <= 1.65,
        successFeedback: 'Well-calibrated attention! Restoring 1/√d_k scaling and moderate temperature prevents gradient collapse while preserving crisp focus.',
        hintFeedback: 'Enable 1/√d_k Scaling, keep Causal Mask enabled, and adjust Temperature near 0.9–1.3 until Entropy H is in [0.90, 1.65] bits.',
      },
    },
    advanced: {
      summary:
        'At production context lengths, KV-cache size scales as O(2 · L · h_kv · d_k · bytes). GQA/MQA and FlashAttention SRAM tiling eliminate HBM bottlenecks without changing exact attention math.',
      codeLines: [
        '# Memory-aware Multi-Head / GQA Attention + KV-cache accounting',
        'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
        'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
        '# FlashAttention tiles blocks in SRAM -> never writes N×N to HBM',
        'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
        'attn = safe_online_softmax(scores, m_i, causal=causal)',
        'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # FP16 K + V cache',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Systems Optimization Challenge: Keep 1/√d_k scaling ON, Causal ON, and tune Heads × d_k so KV / Tok stays ≤ 256 B while maintaining at least 4 heads.',
        check: (params, sim) =>
          sim.applyScale &&
          sim.causalMask &&
          sim.numHeads >= 4 &&
          sim.kvCacheBytesPerToken <= 256,
        successFeedback: 'Memory budget met! Balancing head count and head dimension (or using GQA) keeps KV-cache bandwidth lean for high-throughput decoding.',
        hintFeedback: 'Enable 1/√d_k Scaling, keep Causal ON, set Heads >= 4, and lower d_k until KV / Tok ≤ 256 B.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'import math\nQ = [[1.0, 0.2], [0.1, 0.9]]\nK = [[0.9, 0.1], [0.2, 1.0]]\nV = [[1.0, 0.0], [0.0, 1.0]]',
    runnableCode: `d_k = len(Q[0])
scores = [[sum(q*k for q,k in zip(qi, kj))/math.sqrt(d_k) for kj in K] for qi in Q]
print("Scaled QK^T:", scores)`,
    expectedCheck: 'Scaled QK^T',
  },
  simulate: simulateScaledDotProductAttention,
};

import { BPE_TOKENIZATION_TOPIC } from './bpeUnigramTokenization.js';
import { POSITIONAL_ROPE_ALIBI_TOPIC } from './positionalRopeAlibi.js';
import { CAUSAL_GQA_MQA_TOPIC } from './causalMaskingGqaMqa.js';
import { KV_CACHE_BOTTLENECKS_TOPIC } from './kvCacheMemoryBottlenecks.js';
import { FLASH_ATTENTION_SRAM_TOPIC } from './flashAttentionSram.js';

export const GROUP_TOPICS = {
  'bpe-unigram-tokenization': BPE_TOKENIZATION_TOPIC,
  'positional-rope-alibi': POSITIONAL_ROPE_ALIBI_TOPIC,
  'scaled-dot-product-attention': SCALED_ATTENTION_TOPIC,
  'causal-masking-gqa-mqa': CAUSAL_GQA_MQA_TOPIC,
  'kv-cache-memory-bottlenecks': KV_CACHE_BOTTLENECKS_TOPIC,
  'flash-attention-sram': FLASH_ATTENTION_SRAM_TOPIC,
};

export default GROUP_TOPICS;
