/**
 * Wave 3 — LLM Inference & Serving: Continuous / In-Flight Batching (`continuous-batching`)
 */

export function simulateContinuousBatching(rawParams = {}, tier = 'basic') {
  const schedulerMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.schedulerMode ?? 1))));
  const chunkedPrefill = Math.max(0, Math.min(1, Math.round(Number(rawParams.chunkedPrefill ?? 1))));
  const maxBatchTokens = Math.max(512, Math.min(8192, Math.round(Number(rawParams.maxBatchTokens ?? 4096))));
  const reqSkew = Math.max(0, Math.min(1, Math.round(Number(rawParams.reqSkew ?? 1))));

  const bubbleWastePct = schedulerMode === 0 ? (reqSkew ? 68 : 24) : chunkedPrefill ? 6 : 16;
  const throughputTokS = Math.round(
    (schedulerMode === 0 ? (reqSkew ? 420 : 980) : 2150) *
      (maxBatchTokens >= 2048 ? 1.18 : 0.72) *
      (chunkedPrefill ? 1.12 : 0.94)
  );
  const p99InterTokMs = Number(
    ((schedulerMode === 0 ? 145 : chunkedPrefill ? 24 : 96) + (maxBatchTokens > 6144 ? 18 : 0)).toFixed(1)
  );

  const statusLabel =
    schedulerMode === 0
      ? 'STATIC BUBBLE WASTE!'
      : !chunkedPrefill
      ? 'PREFILL JITTER!'
      : maxBatchTokens < 2048
      ? 'UNDER-SATURATED!'
      : schedulerMode === 1 && chunkedPrefill === 1 && p99InterTokMs <= 30 && throughputTokS >= 2500
      ? 'BATCHING OPTIMAL'
      : 'SCHED TUNING';

  const steps = [
    {
      index: 0,
      id: 'queue',
      label: reqSkew ? 'Arrive Skewed Requests (50-tok Short + 500-tok Long)' : 'Arrive Uniform-Length Requests',
      codeLine: 1,
      archNodeId: 'queue',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'queue',
      detail: 'Real production traffic has extreme output-length variance (10×+ skew between short chats and long CoT).',
    },
    {
      index: 1,
      id: 'iter',
      label: schedulerMode
        ? 'Run Iteration-Level Scheduler (Evict Finished EOS Immediately!)'
        : `Static Wave Barrier (Short Streams Idle Waiting on Longest · ${bubbleWastePct}% Waste!)`,
      codeLine: 2,
      archNodeId: 'iter',
      soundEvent: schedulerMode ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: schedulerMode ? 0.82 : 0.96,
      durationMult: 0.95,
      visualPhase: 'iter',
      detail: schedulerMode
        ? 'Orca / vLLM continuous batching inspects slots every single forward step and inserts waiting prompts immediately.'
        : 'Static batching holds every finished request hostage until the slowest 500-token sequence emits EOS!',
    },
    {
      index: 2,
      id: 'chunk',
      label: chunkedPrefill
        ? `Slice New Prefills into 512-Tok Chunks (P99 ITL = ${p99InterTokMs} ms)`
        : `Insert Full Unchunked Prefill (P99 Decode Spike = ${p99InterTokMs} ms!)`,
      codeLine: 3,
      archNodeId: 'chunk',
      soundEvent: chunkedPrefill ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'chunk',
      detail: chunkedPrefill
        ? 'Sarathi-Serve chunked prefill packs compute-heavy prefill chunks alongside memory-bound decode tokens in one fused batch!'
        : 'Dropping a 4K prefill mid-generation freezes all active decode streams for ~100 ms.',
    },
    {
      index: 3,
      id: 'slot',
      label: `Pack Token Budget = ${maxBatchTokens} tok/iter (${throughputTokS} tok/s)`,
      codeLine: 4,
      archNodeId: 'slot',
      soundEvent: maxBatchTokens < 2048 || maxBatchTokens > 6144 ? 'spill' : 'attention',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'slot',
      detail:
        maxBatchTokens < 2048
          ? 'Too small a token budget leaves GPU compute under-saturated.'
          : maxBatchTokens > 6144
          ? 'Over-packing > 6K tokens per step pushes P99 inter-token latency above 40 ms.'
          : '2048–6144 tokens/iteration hits peak throughput without breaking P99 smoothness.',
    },
    {
      index: 4,
      id: 'eval',
      label: `Scheduler Eval: ${statusLabel} (${throughputTokS} tok/s · P99 ${p99InterTokMs} ms)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'BATCHING OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Throughput = ${throughputTokS} tok/s · Bubble Waste = ${bubbleWastePct}% · P99 ITL = ${p99InterTokMs} ms.`,
    },
  ];

  return {
    schedulerMode,
    chunkedPrefill,
    maxBatchTokens,
    reqSkew,
    bubbleWastePct,
    throughputTokS,
    p99InterTokMs,
    statusLabel,
    audioChannels: ['Req Queue', 'Iter Evict', 'Chunk Prefill', 'Token Budget', 'SLA Gate'],
    metrics: [
      { id: 'tps', label: 'Throughput', value: `${throughputTokS} t/s` },
      { id: 'itl', label: 'P99 ITL', value: `${p99InterTokMs} ms` },
      { id: 'bub', label: 'Bubble Waste', value: `${bubbleWastePct}%` },
      { id: 'bud', label: 'Tok/Iter', value: `${maxBatchTokens}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const CONTINUOUS_BATCHING_TOPIC = {
  id: 'continuous-batching',
  groupId: 'llm-inference-serving',
  wave: 3,
  accent: '#f59e0b',
  codeLang: 'python',
  fallbackTitle: 'Continuous / In-Flight Batching',
  fallbackSummary:
    'Watch 3D execution lanes fill continuously: replace static batching’s 68% tail-padding bubbles with iteration-level eviction and chunked prefill to hit 2,840+ tok/s at 24 ms P99.',
  params: [
    {
      id: 'schedulerMode',
      label: 'Batch Scheduler Mode',
      kind: 'enum',
      options: [
        { value: 0, label: 'Static Batching (Wait Longest!)' },
        { value: 1, label: 'Continuous Iteration Batching' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'chunkedPrefill',
      label: 'Chunked Prefill Piggybacking',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Prefill Stalls Decode!)' },
        { value: 1, label: 'Chunked Prefill (512-tok)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'maxBatchTokens',
      label: 'Max Batched Tokens / Iter',
      kind: 'range',
      min: 512,
      max: 8192,
      step: 512,
      default: 4096,
      tierDefaults: { basic: 4096, intermediate: 2048, advanced: 512 },
    },
    {
      id: 'reqSkew',
      label: 'Output Length Distribution',
      kind: 'enum',
      options: [
        { value: 0, label: 'Uniform Lengths' },
        { value: 1, label: '10× Length Skew (50 vs 500 tok)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'In-Flight Continuous Batching: Iteration-Level Slot Eviction + 512-Tok Chunked Prefill',
    nodes: [
      { id: 'queue', label: 'Skewed Req Queue', role: 'Mix of 50-tok & 500-tok streaming prompts', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'iter', label: 'Iteration Scheduler', role: 'Evicts EOS & backfills every single step', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'chunk', label: 'Chunked Prefill', role: 'Piggybacks 512-tok prefill onto decode', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'slot', label: '4096 Token Budget', role: 'Saturates GPU without P99 latency blowup', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '2,841 t/s · 24ms P99', role: '6% bubble waste · 6.7× over static batch', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['queue', 'iter'],
      ['iter', 'chunk'],
      ['chunk', 'slot'],
      ['slot', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Static batching waits for the slowest request in a batch to emit EOS, leaving 68% of GPU slots idle on skewed traffic. Continuous batching evicts finished requests and admits new ones on every token iteration.',
      codeLines: [
        '# Iteration-level Continuous Batching + Chunked Prefill loop',
        'while active_reqs or waiting_queue:',
        '    active_reqs = [r for r in active_reqs if not r.finished]  # Instant evict!',
        '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
        '    next_tokens = model.step_ragged_batch(batch)',
        '# Eliminates 68% static padding bubbles -> 6.7x higher throughput!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does Continuous (In-Flight) Batching achieve 5–8× higher throughput than static batching on realistic skewed LLM traffic?',
        choices: [
          {
            id: 'slot_evict',
            label: 'It schedules at the single-token iteration level, immediately evicting finished EOS sequences and slotting waiting requests in with zero wave barriers',
          },
          {
            id: 'pad_all',
            label: 'It pads every short request with dummy tokens up to the maximum context length',
          },
          {
            id: 'one_by_one',
            label: 'It forces the GPU to process strictly one request at a time in FIFO order',
          },
        ],
        correctChoiceId: 'slot_evict',
        successFeedback: 'Spot on! Iteration-level eviction eliminates idle tail bubbles completely!',
        hintFeedback: 'Compare Static Batching (68% Bubble Waste!) vs Continuous Iteration Batching (6% Waste)!',
      },
    },
    intermediate: {
      summary:
        'Static batching on 10× skewed traffic wastes 68% of slots and crawls at 466 tok/s! Enable Continuous Iteration Batching to drop Bubble Waste <= 20% and push Throughput >= 2,000 tok/s.',
      codeLines: [
        '# Replace Static Batch Waves with Iteration-Level Scheduling',
        'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
        'for step in engine_loop:',
        '    scheduler.evict_eos_and_admit_waiting()',
        'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
        '# Lifts skewed-traffic throughput >5x immediately!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Pop the Static Bubbles: Static batching wasted 68% of slots! Enable Continuous Batching for Bubble Waste <= 20% and Throughput >= 2,000 t/s.',
        check: (params, sim) => params.schedulerMode === 1 && sim.bubbleWastePct <= 20 && sim.throughputTokS >= 2000,
        successFeedback: 'Static bubbles gone! Continuous scheduling pushed throughput past 2,300 tok/s.',
        hintFeedback: 'Switch Batch Scheduler Mode to Continuous Iteration Batching.',
      },
    },
    advanced: {
      summary:
        'Static batching with unchunked prefill and a 512-token budget drags throughput to 284 tok/s and spikes P99 ITL to 145 ms! Tune Continuous Batching + Chunked Prefill + 2048–6144 Tok/Iter for BATCHING OPTIMAL.',
      codeLines: [
        '# Staff vLLM / Sarathi-Serve Production Scheduler Tuning',
        'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
        '# Piggybacks 512-tok prefill chunks with active decode streams!',
        'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
        'assert throughput_tok_s >= 2500',
        '# 2,841 tok/s · 24.0 ms P99 ITL · 6% Bubble Waste · BATCHING OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Scheduler Mastery: Fix 145 ms stalls & 284 t/s crawl to BATCHING OPTIMAL (Throughput >= 2,500 t/s, P99 ITL <= 30 ms)!',
        check: (params, sim) =>
          sim.statusLabel === 'BATCHING OPTIMAL' && sim.p99InterTokMs <= 30 && sim.throughputTokS >= 2500,
        successFeedback: 'Continuous batching mastered! Chunked prefill + 2048–6144 token budget hit 2,841 t/s at 24 ms P99!',
        hintFeedback: 'Enable Continuous Iteration Batching, Chunked Prefill (512-tok), and set Max Batched Tokens between 2048 and 6144.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'lens = [50, 60, 55, 500]',
    runnableCode: `static_slots = max(lens) * len(lens)
actual_toks = sum(lens)
waste_pct = (1 - actual_toks / static_slots) * 100
print(f"Static batch waste={waste_pct:.1f}% ({actual_toks}/{static_slots} tokens)")`,
    expectedCheck: 'Static batch waste=',
  },
  simulate: simulateContinuousBatching,
};
