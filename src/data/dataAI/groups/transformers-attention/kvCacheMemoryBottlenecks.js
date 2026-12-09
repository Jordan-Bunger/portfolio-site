/**
 * Wave 2 — Transformers & Attention: KV-Cache & Memory Bandwidth (`kv-cache-memory-bottlenecks`)
 */

export function simulateKvCacheBottlenecks(rawParams = {}, tier = 'basic') {
  const kvCacheOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.kvCacheOn ?? 1))));
  const kvPrecision = Math.max(0, Math.min(1, Math.round(Number(rawParams.kvPrecision ?? 0))));
  const decodeBatch = Math.max(1, Math.min(64, Math.round(Number(rawParams.decodeBatch ?? 16))));
  const ctxTokensK = Math.max(2, Math.min(32, Math.round(Number(rawParams.ctxTokensK ?? 8))));

  const weightsGb = 14.0; // 7B FP16 weights
  const bytesPer1kTokGb = kvPrecision ? 0.0328 : 0.0655; // GQA-4 7B: FP8 vs FP16
  const kvBytesGb = kvCacheOn ? Number((decodeBatch * ctxTokensK * bytesPer1kTokGb).toFixed(1)) : 0.0;
  const totalVramGb = Number((weightsGb + kvBytesGb).toFixed(1));
  const fits80Gb = totalVramGb <= 80.0;

  let arithIntensity;
  let throughputTokS;
  let stepMs;

  if (!kvCacheOn) {
    // O(N^2) full prefix recompute per token!
    stepMs = Number((38 + ctxTokensK * 14.5 * Math.sqrt(decodeBatch)).toFixed(1));
    throughputTokS = Math.max(5, Math.round((decodeBatch * 1000) / stepMs));
    arithIntensity = 240.0; // Compute-heavy because wasting FLOPs recomputing history!
  } else {
    const hbmReadGb = weightsGb + kvBytesGb;
    stepMs = Number(((hbmReadGb / 3.35) * 1.15).toFixed(1)); // H100 3.35 TB/s HBM
    throughputTokS = Math.round((decodeBatch * 1000) / Math.max(1, stepMs));
    arithIntensity = Number(
      ((decodeBatch * (kvPrecision ? 1.55 : 1.0)) / (1 + ctxTokensK * 0.025)).toFixed(1)
    );
  }

  const statusLabel = !kvCacheOn
    ? 'O(N²) RECOMPUTE!'
    : !fits80Gb
    ? 'HBM VRAM OOM!'
    : decodeBatch <= 2
    ? 'BANDWIDTH STARVED'
    : kvPrecision === 1 && throughputTokS >= 1600 && fits80Gb
    ? 'ROOFLINE OPTIMAL'
    : 'HBM BOUND';

  const steps = [
    {
      index: 0,
      id: 'weights',
      label: `Stream ${weightsGb} GB Model Weights from HBM (3.35 TB/s)`,
      codeLine: 1,
      archNodeId: 'weights',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'weights',
      detail: 'Every decode step reads all 14 GB of weights once — batching amortizes this read across B requests!',
    },
    {
      index: 1,
      id: 'kv-read',
      label: kvCacheOn
        ? `Fetch ${kvBytesGb} GB ${kvPrecision ? 'FP8' : 'FP16'} KV Cache (${ctxTokensK}K × B=${decodeBatch})`
        : `NO KV CACHE: Recompute All ${ctxTokensK}K Past K/V Tensors!`,
      codeLine: 2,
      archNodeId: 'kv',
      soundEvent: !kvCacheOn || !fits80Gb ? 'spill' : 'index',
      activeChannels: [0, 1],
      intensity: !kvCacheOn || !fits80Gb ? 0.96 : 0.8,
      durationMult: 1.0,
      visualPhase: 'kv-read',
      detail: !kvCacheOn
        ? `Wasteful O(N²) recompute stalls decode at ${stepMs} ms/step!`
        : fits80Gb
        ? `Total HBM footprint = ${totalVramGb} / 80 GB (${kvPrecision ? 'FP8 saves 2× bandwidth!' : 'FP16'}).`
        : `OOM! ${totalVramGb} GB exceeds 80 GB H100 — quantize KV to FP8 or cap batch.`,
    },
    {
      index: 2,
      id: 'roofline',
      label: `Roofline Arithmetic Intensity: ${arithIntensity} FLOP/Byte`,
      codeLine: 3,
      archNodeId: 'roofline',
      soundEvent: decodeBatch <= 2 ? 'spill' : 'transform',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'roofline',
      detail:
        decodeBatch <= 2
          ? 'Batch 1–2 sits far below H100 295 FLOP/B ridge point — Tensor Cores sit >98% idle!'
          : `Batching B=${decodeBatch} + ${kvPrecision ? 'FP8 KV' : 'FP16 KV'} lifts GPU utilization cleanly.`,
    },
    {
      index: 3,
      id: 'throughput',
      label: `Decode Throughput: ${throughputTokS} tok/s (${stepMs} ms/step)`,
      codeLine: 4,
      archNodeId: 'decode',
      soundEvent: throughputTokS >= 1600 && fits80Gb ? 'attention' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'throughput',
      detail: `${decodeBatch} concurrent streams decoded in ${stepMs} ms/step.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Memory Bandwidth Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'ROOFLINE OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Throughput = ${throughputTokS} tok/s · VRAM = ${totalVramGb} GB · AI = ${arithIntensity} FLOP/B.`,
    },
  ];

  return {
    kvCacheOn,
    kvPrecision,
    decodeBatch,
    ctxTokensK,
    weightsGb,
    kvBytesGb,
    totalVramGb,
    fits80Gb,
    arithIntensity,
    stepMs,
    throughputTokS,
    statusLabel,
    audioChannels: ['HBM Weights', 'KV Cache', 'Roofline AI', 'Decode Tok/s', 'H100 Gate'],
    metrics: [
      { id: 'tps', label: 'Throughput', value: `${throughputTokS} tok/s` },
      { id: 'vram', label: 'Total VRAM', value: `${totalVramGb} GB` },
      { id: 'ai', label: 'Arith Int', value: `${arithIntensity} F/B` },
      { id: 'ms', label: 'Step Lat', value: `${stepMs} ms` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const KV_CACHE_BOTTLENECKS_TOPIC = {
  id: 'kv-cache-memory-bottlenecks',
  groupId: 'transformers-attention',
  wave: 2,
  accent: '#e879f9',
  codeLang: 'python',
  fallbackTitle: 'KV-Cache & Memory Bandwidth',
  fallbackSummary:
    'Ride a live 3D GPU Roofline plateau: see why Batch-1 decode starves H100 Tensor Cores on HBM bandwidth, then combine KV Caching, Batching, and FP8 KV quantization.',
  params: [
    {
      id: 'kvCacheOn',
      label: 'KV Cache Mode',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (O(N²) Recompute!)' },
        { value: 1, label: 'On (O(N) Cached Decode)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'kvPrecision',
      label: 'KV Cache Precision',
      kind: 'enum',
      options: [
        { value: 0, label: 'FP16 (2 Bytes)' },
        { value: 1, label: 'FP8 / INT8 KV (1 Byte)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 0 },
    },
    {
      id: 'decodeBatch',
      label: 'Decode Batch (B)',
      kind: 'range',
      min: 1,
      max: 64,
      step: 1,
      default: 16,
      tierDefaults: { basic: 16, intermediate: 8, advanced: 1 },
    },
    {
      id: 'ctxTokensK',
      label: 'Context Length (K)',
      kind: 'range',
      min: 2,
      max: 32,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 8, advanced: 32 },
    },
  ],
  architecture: {
    title: 'H100 Roofline Model, HBM Bandwidth Wall & FP8 KV-Cache Decode',
    nodes: [
      { id: 'weights', label: '14 GB Weight Stream', role: 'Amortized across B batched requests', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'kv', label: 'FP8 KV-Cache Pool', role: 'Halves HBM bytes & doubles max batch', pos: [-1.25, -0.3, 0.4], accent: '#e879f9' },
      { id: 'roofline', label: 'H100 Roofline Ramp', role: 'Ridge point ≈ 295 FLOPs / HBM Byte', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'decode', label: 'Batched Tensor Core', role: 'Scales throughput > 1,600 tok/s', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '80 GB Serving Gate', role: 'High throughput without HBM OOM', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['weights', 'kv'],
      ['kv', 'roofline'],
      ['roofline', 'decode'],
      ['decode', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Caching past Keys & Values turns O(N²) recompute into O(N) decode — but decoding 1 token still reads gigabytes of weights & KV from HBM, making LLM decode memory-bandwidth bound.',
      codeLines: [
        '# Autoregressive Decode Step with Persistent KV Cache',
        'k_new, v_new = W_k(x_t), W_v(x_t)       # Project ONLY new token t',
        'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8 halves HBM!',
        'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
        'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
        '# Batching B requests amortizes weight reads across B tokens!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is single-request autoregressive LLM decoding (batch = 1) severely memory-bandwidth bound rather than compute bound on an H100 GPU?',
        choices: [
          { id: 'hbm_wall', label: 'Generating 1 token reads all multi-gigabyte model weights + KV cache from HBM for just 1 vector-matrix multiply, yielding arithmetic intensity ~1 FLOP/Byte vs the ~295 FLOP/Byte GPU ridge point' },
          { id: 'no_matmul', label: 'Autoregressive decoding does not execute any matrix multiplications on the GPU' },
          { id: 'cpu_only', label: 'KV-cache lookups must be transferred back to the host CPU every token' },
        ],
        correctChoiceId: 'hbm_wall',
        successFeedback: 'Spot on! Reading 14+ GB of HBM to multiply a single vector leaves 98%+ of Tensor Core FLOPs waiting on memory!',
        hintFeedback: 'Set Decode Batch = 1 and check Arith Int (F/B) and BANDWIDTH STARVED status!',
      },
    },
    intermediate: {
      summary:
        'Without KV caching, 8K decode recomputes every past token and crawls at ~20 tok/s! Turn KV Cache ON and raise Decode Batch >= 16 to pass 1,200 tok/s.',
      codeLines: [
        '# Enable KV Cache + Continuous Batching for >1,200 tok/s',
        'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
        'for step in range(max_new_tokens):',
        '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
        '    next_tokens = sample(logits[:, -1])',
        '# Eliminates O(N^2) prefix recompute & saturates HBM efficiently!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure O(N²) Recompute: KV Cache is OFF at 8K context! Enable KV Cache and scale Batch so Throughput >= 1,200 tok/s within 80 GB VRAM.',
        check: (params, sim) =>
          sim.kvCacheOn === 1 && sim.ctxTokensK >= 8 && sim.throughputTokS >= 1200 && sim.fits80Gb,
        successFeedback: 'Throughput unlocked! KV caching + batching multiplied decode speed cleanly within 80 GB.',
        hintFeedback: 'Keep Context >= 8K; turn KV Cache ON and increase Decode Batch to >= 16.',
      },
    },
    advanced: {
      summary:
        'At 32K long context on an 80 GB H100, Batch 1 starves at ~180 tok/s while Batch 32 in FP16 OOMs (81 GB)! Combine FP8 KV quantization + Batch 32–48 to hit ROOFLINE OPTIMAL.',
      codeLines: [
        '# Staff 32K Long-Context Serving: FP8 KV Cache + Batch 32–48',
        'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
        '                        max_model_len=32768, max_num_seqs=48)',
        '# FP8 KV cuts 32K cache from 67 GB -> 33.5 GB (fits 80 GB H100!)',
        '# Throughput jumps from ~180 tok/s (B=1) -> ~2,000+ tok/s!',
        'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 32K Roofline Tuning: Keep Context = 32K and hit ROOFLINE OPTIMAL (FP8 KV, Fits 80 GB, Throughput >= 1,600 tok/s)!',
        check: (params, sim) =>
          sim.ctxTokensK >= 32 &&
          sim.kvCacheOn === 1 &&
          sim.kvPrecision === 1 &&
          sim.fits80Gb &&
          sim.throughputTokS >= 1600 &&
          sim.statusLabel === 'ROOFLINE OPTIMAL',
        successFeedback: 'Roofline optimal! FP8 KV quantization doubled batch capacity inside 80 GB and drove >1,600 tok/s at 32K!',
        hintFeedback: 'Keep Context = 32K & KV Cache ON; switch KV Precision to FP8 and raise Batch to ~28–48 (while staying <= 80 GB).',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'weights_gb, kv_gb, bw_tb_s, batch = 14.0, 33.5, 3.35, 32',
    runnableCode: `step_ms = ((weights_gb + kv_gb) / bw_tb_s) * 1.15
print(f"Step: {step_ms:.1f} ms | Throughput: {batch*1000/step_ms:.0f} tok/s")`,
    expectedCheck: 'Throughput:',
  },
  simulate: simulateKvCacheBottlenecks,
};

export default KV_CACHE_BOTTLENECKS_TOPIC;
