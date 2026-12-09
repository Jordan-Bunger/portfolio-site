/**
 * Wave 2 — Transformers & Attention: Causal Masking, MQA & GQA (`causal-masking-gqa-mqa`)
 */

const KV_HEAD_COUNTS = [32, 8, 4, 1];
const QUALITY_DELTAS = [0.0, -0.1, -0.3, -2.4];

export function simulateCausalGqaMqa(rawParams = {}, tier = 'basic') {
  const maskMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.maskMode ?? 1))));
  const attnVariant = Math.max(0, Math.min(3, Math.round(Number(rawParams.attnVariant ?? 1))));
  const batchSize = Math.max(8, Math.min(128, Math.round(Number(rawParams.batchSize ?? 32))));

  const futureLeak = maskMode === 0;
  const numQHeads = 32;
  const kvHeads = KV_HEAD_COUNTS[attnVariant];
  const kvCompressionX = Math.round(numQHeads / kvHeads);
  // 8B 32-layer, 4K context, d_k=128, FP16 KV cache ≈ 0.0671 GB per KV head per sequence
  const kvVramGb = Number((batchSize * 0.0671 * kvHeads).toFixed(1));
  const totalVramGb = Number((kvVramGb + 16.0).toFixed(1)); // + 16 GB FP16 weights
  const fits80Gb = totalVramGb <= 80.0;
  const qualityDelta = QUALITY_DELTAS[attnVariant];

  const statusLabel = futureLeak
    ? 'FUTURE LEAK!'
    : !fits80Gb
    ? 'KV CACHE OOM!'
    : attnVariant === 3
    ? 'MQA QUALITY DROP'
    : (attnVariant === 1 || attnVariant === 2) && fits80Gb
    ? 'GQA OPTIMAL'
    : 'MHA HEAVY';

  const steps = [
    {
      index: 0,
      id: 'qkv',
      label: `Project ${numQHeads} Q Heads & ${kvHeads} Shared KV Head(s)`,
      codeLine: 1,
      archNodeId: 'qkv',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.7,
      durationMult: 0.9,
      visualPhase: 'qkv',
      detail: `Group ratio ${kvCompressionX}:1 reduces K/V projection & cache footprint by ${kvCompressionX}×.`,
    },
    {
      index: 1,
      id: 'repeat',
      label: kvCompressionX > 1 ? `Broadcast Each KV Head Across ${kvCompressionX} Q Heads` : '1:1 MHA Head Mapping (No Sharing)',
      codeLine: 2,
      archNodeId: 'group',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'repeat',
      detail:
        attnVariant === 3
          ? 'MQA (32:1) compresses KV 32× but degrades multi-head expressivity (-2.4% MMLU).'
          : attnVariant === 0
          ? 'Standard MHA keeps 32 independent KV heads — heavy memory bandwidth at high batch sizes.'
          : `GQA shares ${kvHeads} KV heads across ${numQHeads} Q heads (${qualityDelta}% MMLU delta!).`,
    },
    {
      index: 2,
      id: 'mask',
      label: futureLeak ? 'BIDIRECTIONAL LEAK: Token t Peeks at t+1!' : 'Apply Causal Lower-Triangular Mask (-∞ Upper)',
      codeLine: 3,
      archNodeId: 'mask',
      soundEvent: futureLeak ? 'spill' : 'attention',
      activeChannels: [1, 2],
      intensity: futureLeak ? 0.98 : 0.8,
      durationMult: 1.0,
      visualPhase: 'mask',
      detail: futureLeak
        ? 'Without a causal mask, decoder training cheats by reading future ground-truth tokens!'
        : 'Upper-triangle -∞ enforces strict autoregressive causality P(x_t | x_<t).',
    },
    {
      index: 3,
      id: 'kv-mem',
      label: `Batch ${batchSize} KV Cache: ${kvVramGb} GB (Total ${totalVramGb} / 80 GB)`,
      codeLine: 4,
      archNodeId: 'cache',
      soundEvent: fits80Gb ? 'index' : 'spill',
      activeChannels: [2, 3],
      intensity: fits80Gb ? 0.8 : 0.96,
      durationMult: 1.05,
      visualPhase: 'kv-mem',
      detail: fits80Gb
        ? `Fits comfortably inside 80 GB H100 (${kvCompressionX}× KV savings).`
        : `Exceeds 80 GB H100 VRAM by ${(totalVramGb - 80).toFixed(1)} GB — switch to GQA!`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Attention Head Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'GQA OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `KV Compression = ${kvCompressionX}× · Quality Δ = ${qualityDelta}% · Fits 80 GB = ${fits80Gb ? 'YES' : 'NO'}.`,
    },
  ];

  return {
    maskMode,
    attnVariant,
    batchSize,
    futureLeak,
    numQHeads,
    kvHeads,
    kvCompressionX,
    kvVramGb,
    totalVramGb,
    fits80Gb,
    qualityDelta,
    statusLabel,
    audioChannels: ['Q Heads (32)', 'KV Group', 'Causal Mask', 'H100 VRAM', 'Decode Gate'],
    metrics: [
      { id: 'kv', label: 'KV Heads', value: `${kvHeads} (${kvCompressionX}×)` },
      { id: 'vram', label: 'KV VRAM', value: `${kvVramGb} GB` },
      { id: 'qual', label: 'Quality Δ', value: `${qualityDelta}%` },
      { id: 'mask', label: 'Masking', value: futureLeak ? 'LEAK!' : 'Causal' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const CAUSAL_GQA_MQA_TOPIC = {
  id: 'causal-masking-gqa-mqa',
  groupId: 'transformers-attention',
  wave: 2,
  accent: '#e879f9',
  codeLang: 'python',
  fallbackTitle: 'Causal Masking, MQA & GQA',
  fallbackSummary:
    'Inspect the causal lower-triangular mask alongside 3D Query-to-KV head fan-in groups (MHA 32:32 → GQA 32:8/4 → MQA 32:1) to fit Batch 128 on an 80 GB H100.',
  params: [
    {
      id: 'maskMode',
      label: 'Attention Mask',
      kind: 'enum',
      options: [
        { value: 0, label: 'Bidirectional (Future Leak!)' },
        { value: 1, label: 'Causal Lower-Triangular' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'attnVariant',
      label: 'Head Sharing (32 Q)',
      kind: 'enum',
      options: [
        { value: 0, label: 'MHA (32 KV · 1×)' },
        { value: 1, label: 'GQA-8 (8 KV · 4×)' },
        { value: 2, label: 'GQA-4 (4 KV · 8×)' },
        { value: 3, label: 'MQA (1 KV · 32×)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'batchSize',
      label: 'Concurrent Batch (B)',
      kind: 'range',
      min: 8,
      max: 128,
      step: 8,
      default: 32,
      tierDefaults: { basic: 32, intermediate: 64, advanced: 128 },
    },
  ],
  architecture: {
    title: 'Grouped-Query Attention (GQA) Fan-In & Autoregressive Causal Mask',
    nodes: [
      { id: 'qkv', label: '32 Q / H_kv K,V Proj', role: 'Asymmetric K/V projection weights', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'group', label: 'GQA Group Fan-In', role: '4–8 Q heads share each KV head', pos: [-1.25, -0.3, 0.4], accent: '#e879f9' },
      { id: 'mask', label: 'Causal Triu(-∞) Mask', role: 'Blocks future token leakage j > i', pos: [0.05, 0.45, -0.3], accent: '#fb7185' },
      { id: 'cache', label: '8× Lean KV Cache', role: 'Fits Batch 128 inside 80 GB H100', pos: [1.35, -0.25, 0.35], accent: '#fbbf24' },
      { id: 'eval', label: 'Llama-3 Serving Gate', role: 'MHA-grade quality at GQA memory', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['qkv', 'group'],
      ['group', 'mask'],
      ['mask', 'cache'],
      ['cache', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Causal masking blocks future tokens during decoding. Grouped-Query Attention (GQA) shares 4–8 KV heads across 32 Query heads, cutting KV cache 4–8× at near-MHA quality.',
      codeLines: [
        '# Grouped-Query Attention (GQA) in PyTorch (Llama-3 style)',
        'q = W_q(x).view(B, T, 32, d_k)         # 32 Query heads',
        'k = W_k(x).view(B, T, 8, d_k)          # Only 8 KV heads (4x smaller!)',
        'v = W_v(x).view(B, T, 8, d_k)',
        'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
        '# Zero KV duplication in HBM + exact causal masking!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does Grouped-Query Attention (GQA, used in Llama 3 & Gemma 2) cut KV-cache memory by 4–8× with almost zero quality loss?',
        choices: [
          { id: 'share_kv', label: 'Multiple Query heads share a single Key and Value head per group, shrinking KV projections and cache by H_q / H_kv while retaining multi-head diversity' },
          { id: 'drop_v', label: 'GQA deletes the Value matrix V and reuses Keys directly as outputs' },
          { id: 'mask_kv', label: 'GQA masks out 75% of past tokens in the causal triangle' },
        ],
        correctChoiceId: 'share_kv',
        successFeedback: 'Exactly! Sharing KV heads across small groups of Queries hits the sweet spot between MHA quality and MQA memory!',
        hintFeedback: 'Compare MHA (32 KV), GQA-8 (8 KV), GQA-4 (4 KV), and MQA (1 KV) on KV VRAM and Quality Δ!',
      },
    },
    intermediate: {
      summary:
        'Bidirectional masking leaks future tokens during decoder training, and MHA OOMs 80 GB at Batch 64 (137 GB KV!). Restore Causal masking + GQA.',
      codeLines: [
        '# Fix Decoder Future Leak + MHA KV-Cache OOM',
        'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
        'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
        'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
        'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
        '# Zero future leak + 4x–8x smaller KV cache!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Leak & OOM: Bidirectional MHA leaked future tokens and OOMed at Batch = 64! Achieve Causal, Fits 80 GB, and Quality Δ >= -0.5%.',
        check: (params, sim) =>
          sim.batchSize >= 64 && !sim.futureLeak && sim.fits80Gb && sim.qualityDelta >= -0.5,
        successFeedback: 'Leak sealed & OOM cured! Causal GQA fit Batch 64 into 80 GB with near-MHA quality.',
        hintFeedback: 'Keep Batch >= 64; enable Causal Mask and choose GQA-8 or GQA-4.',
      },
    },
    advanced: {
      summary:
        'At Batch 128 on an 80 GB H100, MHA (275 GB) and even GQA-8 (69 GB + 16 GB weights = 85 GB) OOM, while MQA loses -2.4% quality. GQA-4 (8× compression) nails the envelope!',
      codeLines: [
        '# Staff 80 GB H100 Batch-128 Serving: GQA-4 (32 Q : 4 KV -> 8x savings)',
        'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 GB!',
        'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= 80 GB H100 budget',
        'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
        '# Avoids MQA -2.4% degradation while fitting Batch 128 cleanly!',
        'assert total_vram <= 80.0',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Batch-128 Serving: Keep Batch = 128 and hit GQA OPTIMAL inside 80 GB H100 (Causal, Fits 80 GB, Quality Δ >= -0.5%)!',
        check: (params, sim) =>
          sim.batchSize >= 128 &&
          !sim.futureLeak &&
          sim.fits80Gb &&
          sim.qualityDelta >= -0.5 &&
          sim.statusLabel === 'GQA OPTIMAL',
        successFeedback: 'H100 Batch-128 mastered! GQA-4 compressed KV cache 8× to 34.4 GB with only -0.3% quality delta.',
        hintFeedback: 'Keep Batch = 128 and Causal Mask ON; select GQA-4 (4 KV · 8×) to fit 80 GB without MQA drop.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'n_q, n_kv, layers, d_k, seq = 32, 4, 32, 128, 4096',
    runnableCode: `kv_gb = 128 * seq * layers * 2 * n_kv * d_k * 2 / 1e9
print(f"GQA-4 Batch-128 KV: {kv_gb:.1f} GB (compression {n_q//n_kv}x)")`,
    expectedCheck: 'GQA-4 Batch-128 KV:',
  },
  simulate: simulateCausalGqaMqa,
};

export default CAUSAL_GQA_MQA_TOPIC;
