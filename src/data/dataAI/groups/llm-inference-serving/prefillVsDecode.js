/**
 * Wave 3 — LLM Inference & Serving: Prefill vs. Decode Regimes (`prefill-vs-decode`)
 */

export function simulatePrefillVsDecode(rawParams = {}, tier = 'basic') {
  const serveArch = Math.max(0, Math.min(2, Math.round(Number(rawParams.serveArch ?? 2))));
  const batchSize = Math.max(1, Math.min(64, Math.round(Number(rawParams.batchSize ?? 16))));
  const promptLenK = Math.max(1, Math.min(32, Math.round(Number(rawParams.promptLenK ?? 4))));
  const prefixCache = Math.max(0, Math.min(1, Math.round(Number(rawParams.prefixCache ?? 1))));

  const arithIntensity = Math.min(280, Math.round(batchSize * (serveArch === 2 ? 2.4 : 1.7) + (promptLenK >= 8 ? 22 : 10)));
  const ttftMs = Math.round(promptLenK * (prefixCache ? 18 : 95) * (serveArch === 0 ? 1.35 : serveArch === 1 ? 1.05 : 0.82));
  const tpotMs = Number(
    ((serveArch === 0 ? 42 + promptLenK * 1.9 : serveArch === 1 ? 19 + batchSize * 0.14 : 11 + batchSize * 0.1) +
      (batchSize <= 2 ? 6 : 0)).toFixed(1)
  );
  const gpuTflopsUtilPct = Math.min(
    92,
    Math.max(12, Math.round(14 + Math.min(48, batchSize * 1.4) + (serveArch === 2 ? 26 : serveArch === 1 ? 18 : 4)))
  );

  const statusLabel =
    tpotMs > 35
      ? 'DECODE STALL!'
      : batchSize <= 2
      ? 'MEM-BW STARVED!'
      : ttftMs > 800
      ? 'TTFT SPIKE!'
      : serveArch >= 1 && batchSize >= 12 && tpotMs <= 22 && ttftMs <= 350 && gpuTflopsUtilPct >= 55
      ? 'ROOFLINE OPTIMAL'
      : 'REGIME TUNING';

  const steps = [
    {
      index: 0,
      id: 'prefill',
      label: `Compute-Bound Prefill: ${promptLenK}K Prompt Tokens (TTFT ${ttftMs} ms)`,
      codeLine: 1,
      archNodeId: 'prefill',
      soundEvent: ttftMs > 800 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.78,
      durationMult: 0.9,
      visualPhase: 'prefill',
      detail:
        'Prefill processes all prompt tokens in parallel GEMMs — high arithmetic intensity saturates GPU Tensor Cores.',
    },
    {
      index: 1,
      id: 'cache',
      label: prefixCache ? 'Hit Prefix KV Cache (Skips System-Prompt Recomputation!)' : 'No Prefix Cache (Recomputes Full Prompt Every Request)',
      codeLine: 2,
      archNodeId: 'cache',
      soundEvent: prefixCache ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.82,
      durationMult: 0.95,
      visualPhase: 'cache',
      detail: prefixCache
        ? 'Reusing cached KV pages for shared system/RAG prefixes cuts TTFT by ~5×.'
        : 'Re-prefilling identical 16K prompts burns Tensor Core FLOPs and spikes TTFT past 1.5s!',
    },
    {
      index: 2,
      id: 'split',
      label:
        serveArch === 2
          ? 'Disaggregate Prefill & Decode Pools (Zero Interference!)'
          : serveArch === 1
          ? 'Interleave Chunked Prefill on Shared GPU'
          : 'Co-Locate Unchunked Prefill + Decode (Stalls All Active Streams!)',
      codeLine: 3,
      archNodeId: 'split',
      soundEvent: serveArch === 0 ? 'spill' : 'transform',
      activeChannels: [1, 2],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'split',
      detail:
        serveArch === 2
          ? 'Separating compute-bound prefill nodes from bandwidth-bound decode nodes lets each pool optimize its own roofline.'
          : serveArch === 1
          ? 'Chunking long prefills bounds decode stalls while sharing a single cluster.'
          : 'One 16K prefill blocks every co-located decode token for hundreds of milliseconds!',
    },
    {
      index: 3,
      id: 'decode',
      label: `Memory-BW Decode: Batch B = ${batchSize} · AI = ${arithIntensity} FLOP/B · TPOT ${tpotMs} ms`,
      codeLine: 4,
      archNodeId: 'decode',
      soundEvent: batchSize <= 2 ? 'spill' : 'attention',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'decode',
      detail:
        batchSize <= 2
          ? 'At batch B=1, decode reads every model weight from HBM for just 1 token — arithmetic intensity sits far left of the ridge!'
          : `Batching B=${batchSize} amortizes HBM weight reads across ${batchSize} tokens, raising GPU util to ${gpuTflopsUtilPct}%.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Roofline Regime: ${statusLabel} (TTFT ${ttftMs} ms · TPOT ${tpotMs} ms)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'ROOFLINE OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `TTFT = ${ttftMs} ms · TPOT = ${tpotMs} ms · GPU Util = ${gpuTflopsUtilPct}% · AI = ${arithIntensity}.`,
    },
  ];

  return {
    serveArch,
    batchSize,
    promptLenK,
    prefixCache,
    arithIntensity,
    ttftMs,
    tpotMs,
    gpuTflopsUtilPct,
    statusLabel,
    audioChannels: ['Prefill GEMM', 'Prefix KV', 'Disagg Pool', 'Decode HBM', 'Roofline SLA'],
    metrics: [
      { id: 'ttft', label: 'TTFT', value: `${ttftMs} ms` },
      { id: 'tpot', label: 'TPOT', value: `${tpotMs} ms` },
      { id: 'util', label: 'GPU Util', value: `${gpuTflopsUtilPct}%` },
      { id: 'ai', label: 'FLOP/Byte', value: `${arithIntensity}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const PREFILL_VS_DECODE_TOPIC = {
  id: 'prefill-vs-decode',
  groupId: 'llm-inference-serving',
  wave: 3,
  accent: '#f59e0b',
  codeLang: 'python',
  fallbackTitle: 'Prefill vs. Decode Regimes',
  fallbackSummary:
    'Climb the 3D GPU Roofline: contrast compute-bound prompt Prefill (TTFT) with HBM-bandwidth-bound Decode (TPOT), then eliminate interference via prefix caching & disaggregation.',
  params: [
    {
      id: 'serveArch',
      label: 'Prefill / Decode Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'Co-Located Unchunked (Stalls!)' },
        { value: 1, label: 'Chunked Prefill (Shared GPU)' },
        { value: 2, label: 'Disaggregated Prefill / Decode' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'batchSize',
      label: 'Decode Batch Size (B)',
      kind: 'range',
      min: 1,
      max: 64,
      step: 1,
      default: 16,
      tierDefaults: { basic: 16, intermediate: 1, advanced: 1 },
    },
    {
      id: 'promptLenK',
      label: 'Prompt Length (K Tokens)',
      kind: 'range',
      min: 1,
      max: 32,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 16 },
    },
    {
      id: 'prefixCache',
      label: 'Prefix KV Caching',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Recompute Prompt)' },
        { value: 1, label: 'Prefix KV Cache Hit' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Disaggregated LLM Serving: Prefix-Cached Prefill Pool → KV Transfer → Batched Decode Pool',
    nodes: [
      { id: 'prefill', label: 'Compute Prefill Pool', role: 'Saturates Tensor Cores on prompt GEMMs', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'cache', label: 'Prefix KV Cache', role: 'Skips recomputing shared system prompts', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'split', label: 'RDMA KV Transfer', role: 'Isolates TTFT bursts from decode TPOT', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'decode', label: 'Batched Decode Pool', role: 'Amortizes HBM weight reads across B streams', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: 'Roofline SLA Gate', role: 'TTFT <= 350ms · TPOT <= 20ms · High Util', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['prefill', 'cache'],
      ['cache', 'split'],
      ['split', 'decode'],
      ['decode', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'LLM inference splits into two opposite hardware regimes: Prefill is compute-bound (processing the whole prompt in parallel), while Decode is HBM memory-bandwidth-bound (streaming all model weights per token).',
      codeLines: [
        '# Roofline Arithmetic Intensity: Prefill (GEMM) vs Decode (GEMV)',
        'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len (Compute!)',
        'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size (HBM BW!)',
        'ttft_ms = prefill_flops / gpu_peak_tflops',
        'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
        '# Batching raises decode AI; prefix caching & disaggregation protect TTFT/TPOT!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is single-request autoregressive LLM decoding (Batch B = 1) heavily bottlenecked by GPU HBM memory bandwidth rather than Tensor Core FLOPs?',
        choices: [
          {
            id: 'bw_bound_decode',
            label: 'Each generated token must stream all model weights and KV-cache from HBM for just 1 vector-matrix multiply, leaving Tensor Cores ~90% idle',
          },
          {
            id: 'cpu_bound',
            label: 'Token generation runs entirely on the host CPU without touching GPU memory',
          },
          {
            id: 'no_kv_read',
            label: 'Decode never reads model weights from HBM once prefill finishes',
          },
        ],
        correctChoiceId: 'bw_bound_decode',
        successFeedback: 'Spot on! Streaming billions of weight bytes per single token makes B=1 decode deeply memory-bandwidth-bound!',
        hintFeedback: 'Compare Batch Size B = 1 (MEM-BW STARVED!) vs B = 16+ on the 3D Roofline!',
      },
    },
    intermediate: {
      summary:
        'Co-located unchunked serving at Batch B = 1 starves GPU utilization (19%) and stalls TPOT at 55.6 ms! Raise Decode Batch >= 8 and enable Chunked or Disaggregated serving.',
      codeLines: [
        '# Amortize HBM weight reads via batching + eliminate prefill decode stalls',
        'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
        'assert decode_batch_size >= 8  # Lifts arithmetic intensity toward ridge!',
        'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
        '# Smooths inter-token latency while tripling GPU utilization!',
        'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Escape HBM Starvation: B=1 co-located stalled at 55.6 ms TPOT! Reach Batch >= 8, TPOT <= 25 ms, and GPU Util >= 45%.',
        check: (params, sim) => sim.batchSize >= 8 && sim.tpotMs <= 25 && sim.gpuTflopsUtilPct >= 45,
        successFeedback: 'Roofline climbed! Batching + stall-free prefill lifted GPU util and slashed TPOT under 25 ms.',
        hintFeedback: 'Switch Architecture to Chunked Prefill or Disaggregated and raise Decode Batch Size >= 8.',
      },
    },
    advanced: {
      summary:
        'A 16K-token prompt on unchunked B=1 blows TTFT past 2,000 ms AND stalls TPOT at 78.4 ms! Keep Prompt >= 16K and achieve ROOFLINE OPTIMAL via Disaggregated serving, Prefix KV Cache, and Batch >= 12.',
      codeLines: [
        '# Staff Disaggregated Prefill/Decode + Prefix KV Cache for 16K Prompts',
        'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
        'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
        'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
        'assert status == "ROOFLINE OPTIMAL"',
        '# 16K prompts served at 236ms TTFT · 12.6ms TPOT · 62% GPU Util!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 16K-Prompt Roofline: Keep Prompt >= 16K and reach ROOFLINE OPTIMAL (TTFT <= 350 ms, TPOT <= 20 ms)!',
        check: (params, sim) =>
          sim.statusLabel === 'ROOFLINE OPTIMAL' &&
          sim.tpotMs <= 20 &&
          sim.ttftMs <= 350 &&
          sim.promptLenK >= 16,
        successFeedback: 'Roofline mastered! Disaggregated pools + prefix KV cache + B>=12 tamed 16K prompts under 240 ms TTFT & 13 ms TPOT!',
        hintFeedback: 'Keep Prompt >= 16K; select Disaggregated Prefill / Decode, Prefix KV Cache Hit, and Decode Batch >= 12.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'weight_gb, hbm_gbps, batch = 14.0, 3350.0, 16',
    runnableCode: `tpot_ms = (weight_gb / hbm_gbps) * 1000
tok_per_s = batch / (tpot_ms / 1000)
print(f"Decode TPOT={tpot_ms:.2f}ms, Batch-{batch} Throughput={tok_per_s:.0f} tok/s")`,
    expectedCheck: 'Decode TPOT=',
  },
  simulate: simulatePrefillVsDecode,
};
