/**
 * Wave 3 — LLM Inference & Serving: Latency vs. Throughput & Routing (`latency-throughput-routing`)
 */

export function simulateLatencyThroughputRouting(rawParams = {}, tier = 'basic') {
  const routingTier = Math.max(0, Math.min(1, Math.round(Number(rawParams.routingTier ?? 1))));
  const semanticCache = Math.max(0, Math.min(1, Math.round(Number(rawParams.semanticCache ?? 1))));
  const autoscaleMetric = Math.max(0, Math.min(1, Math.round(Number(rawParams.autoscaleMetric ?? 1))));
  const targetBatch = Math.max(4, Math.min(64, Math.round(Number(rawParams.targetBatch ?? 24))));

  const costPer1MTokUsd = Number(((routingTier ? 0.62 : 2.85) * (semanticCache ? 0.68 : 1.0)).toFixed(2));
  const p95TtftMs = Math.round(
    (routingTier ? 140 : 390) * (semanticCache ? 0.62 : 1.0) +
      (targetBatch > 32 ? (targetBatch - 32) * 8 : 0) +
      (autoscaleMetric ? 0 : 280)
  );
  const qualityPct = routingTier ? 96 : 97;
  const slaPass = p95TtftMs <= 250;

  const statusLabel = !slaPass
    ? 'SLA BREACH!'
    : !routingTier
    ? 'OVER-PROVISIONED!'
    : !semanticCache
    ? 'CACHE MISS WASTE!'
    : routingTier === 1 && semanticCache === 1 && autoscaleMetric === 1 && slaPass && costPer1MTokUsd <= 0.5
    ? 'PARETO OPTIMAL'
    : 'ROUTING TUNING';

  const steps = [
    {
      index: 0,
      id: 'cache',
      label: semanticCache
        ? 'Check Semantic + Prefix Cache (32% Instant Hit Rate!)'
        : 'Bypass Semantic Cache (Re-Run Identical FAQ Prompts on GPU)',
      codeLine: 1,
      archNodeId: 'cache',
      soundEvent: semanticCache ? 'index' : 'spill',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'cache',
      detail: semanticCache
        ? 'Serving repeated high-similarity queries from cache cuts GPU bill ~32% and drops hit latency to <15 ms.'
        : 'Recomputing frequent queries burns expensive H100 cycles unnecessarily.',
    },
    {
      index: 1,
      id: 'router',
      label: routingTier
        ? 'Route 75% Easy Prompts → 8B Fast Tier · 25% Hard → 70B Cascade'
        : 'Send 100% of Traffic Straight to 70B Frontier ($2.85 / 1M tok!)',
      codeLine: 2,
      archNodeId: 'router',
      soundEvent: routingTier ? 'transform' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.82,
      durationMult: 0.95,
      visualPhase: 'router',
      detail: routingTier
        ? 'Confidence-gated model cascades keep 96% frontier quality at ~1/5th the token cost!'
        : 'Using a 70B frontier model for simple classification and formatting wastes ~78% of inference spend.',
    },
    {
      index: 2,
      id: 'cascade',
      label: `Operate on Batch Size B = ${targetBatch} Pareto Point (P95 TTFT ${p95TtftMs} ms)`,
      codeLine: 3,
      archNodeId: 'cascade',
      soundEvent: targetBatch > 32 ? 'spill' : 'attention',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'cascade',
      detail:
        targetBatch > 32
          ? `Over-batching at B=${targetBatch} pushes P95 TTFT past the 250 ms interactive SLA!`
          : `Batch B=${targetBatch} sits right at the knee of the Latency–Throughput Pareto frontier.`,
    },
    {
      index: 3,
      id: 'scale',
      label: autoscaleMetric
        ? 'Autoscale on KV-Cache % + Waiting Queue Depth (Zero Cold-Start Spikes)'
        : 'Autoscale on Host CPU % (Blind to GPU KV Saturation · +280 ms Lag!)',
      codeLine: 4,
      archNodeId: 'scale',
      soundEvent: autoscaleMetric ? 'transform' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'scale',
      detail: autoscaleMetric
        ? 'Scaling out when KV-cache utilization exceeds 75% prevents queue-depth explosions before TTFT breaches SLA.'
        : 'CPU stays at 15% even while GPU KV-cache is 100% full — CPU autoscalers react far too late!',
    },
    {
      index: 4,
      id: 'eval',
      label: `Serving Frontier: $${costPer1MTokUsd}/1M · P95 ${p95TtftMs} ms · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'PARETO OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Cost = $${costPer1MTokUsd}/1M · P95 TTFT = ${p95TtftMs} ms · Quality = ${qualityPct}% · SLA = ${slaPass ? 'PASS' : 'BREACH!'}.`,
    },
  ];

  return {
    routingTier,
    semanticCache,
    autoscaleMetric,
    targetBatch,
    costPer1MTokUsd,
    p95TtftMs,
    qualityPct,
    slaPass,
    statusLabel,
    audioChannels: ['Sem Cache', '8B→70B Route', 'Pareto Batch', 'KV Autoscale', 'SLA Gate'],
    metrics: [
      { id: 'cost', label: 'Cost / 1M', value: `$${costPer1MTokUsd}` },
      { id: 'ttft', label: 'P95 TTFT', value: `${p95TtftMs} ms` },
      { id: 'qual', label: 'Quality', value: `${qualityPct}%` },
      { id: 'sla', label: '250ms SLA', value: slaPass ? 'PASS' : 'BREACH!' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const LATENCY_THROUGHPUT_ROUTING_TOPIC = {
  id: 'latency-throughput-routing',
  groupId: 'llm-inference-serving',
  wave: 3,
  accent: '#f59e0b',
  codeLang: 'python',
  fallbackTitle: 'Latency vs. Throughput & Routing',
  fallbackSummary:
    'Navigate the 3D Latency–Throughput Pareto frontier: combine semantic caching, 8B→70B confidence cascades, KV-queue autoscaling, and knee-point batching to cut serving cost 6.8× under SLA.',
  params: [
    {
      id: 'routingTier',
      label: 'Model Routing Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'All Traffic → 70B ($2.85/1M)' },
        { value: 1, label: 'Complexity Router + 8B→70B Cascade' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'semanticCache',
      label: 'Semantic & Prefix Cache',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Recompute Every Query)' },
        { value: 1, label: 'Semantic + Prompt Prefix Cache' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'autoscaleMetric',
      label: 'Autoscaling Trigger Signal',
      kind: 'enum',
      options: [
        { value: 0, label: 'Host CPU % (Blind to KV Queue!)' },
        { value: 1, label: 'KV-Cache % + Queue Depth' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'targetBatch',
      label: 'Target Batch Operating Point',
      kind: 'range',
      min: 4,
      max: 64,
      step: 4,
      default: 24,
      tierDefaults: { basic: 24, intermediate: 64, advanced: 64 },
    },
  ],
  architecture: {
    title: 'Pareto LLM Gateway: Semantic Cache → 8B→70B Cascade → Knee Batching → KV-Queue Autoscale',
    nodes: [
      { id: 'cache', label: 'Semantic Cache', role: '32% instant hits at <15 ms & $0 GPU', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'router', label: 'Complexity Router', role: 'Routes 75% easy queries to fast 8B tier', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'cascade', label: '8B→70B Cascade', role: 'Escalates low-confidence answers to 70B', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'scale', label: 'KV-Queue Autoscaler', role: 'Scales replicas at 75% KV before SLA lag', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '$0.42/1M · 87ms P95', role: '6.8× cheaper · 96% quality · SLA PASS', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['cache', 'router'],
      ['router', 'cascade'],
      ['cascade', 'scale'],
      ['scale', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Production LLM gateways beat the raw latency–throughput tradeoff by short-circuiting repeats in a semantic cache, routing easy prompts to an 8B model with 70B cascade fallback, and autoscaling on KV-cache pressure.',
      codeLines: [
        '# Pareto-Optimal LLM Gateway: Semantic Cache + 8B->70B Cascade',
        'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
        'ans, conf = fast_8b_pool.generate_with_logprob(query)',
        'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # Cascade!',
        'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
        '# Cuts cost $2.85 -> $0.42 / 1M tok at 87ms P95 TTFT & 96% quality!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does a production LLM gateway slash serving cost by ~6× while keeping interactive P95 latency under 250 ms and quality near 96%?',
        choices: [
          {
            id: 'cascade_cache',
            label: 'It combines semantic/prefix caching with a confidence-gated 8B→70B cascade and scales replicas on GPU KV-cache + queue depth',
          },
          {
            id: 'always_largest',
            label: 'It forces 100% of queries onto a 70B model at batch size 128',
          },
          {
            id: 'cpu_autoscale',
            label: 'It disables caching and autoscales GPU pods solely when host CPU exceeds 90%',
          },
        ],
        correctChoiceId: 'cascade_cache',
        successFeedback: 'Spot on! Caching + 8B→70B cascades + KV-aware autoscaling shift the entire Pareto frontier!',
        hintFeedback: 'Compare All Traffic → 70B ($2.85/1M) vs Complexity Router + Semantic Cache ($0.42/1M)!',
      },
    },
    intermediate: {
      summary:
        'Sending 100% of traffic to 70B at batch 64 costs $2.85/1M AND breaches the 250 ms TTFT SLA (646 ms)! Enable Model Cascade routing and pull Target Batch <= 32 to pass SLA under $0.70/1M.',
      codeLines: [
        '# Cut Cost 5x & Restore 250ms TTFT SLA via Cascade + Knee Batching',
        'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
        'pool.set_target_batch(24)  # Stay left of the P95 latency knee!',
        'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
        '# Keeps 96% quality while cutting monthly GPU spend ~80%!',
        'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix $2.85/1M Spend & SLA Breach: Enable cascade routing and tune batching to achieve Cost <= $0.70/1M and 250ms SLA = PASS.',
        check: (params, sim) => sim.costPer1MTokUsd <= 0.7 && sim.slaPass,
        successFeedback: 'SLA restored & cost slashed! Cascade routing + knee batching cut cost under $0.70/1M.',
        hintFeedback: 'Switch Routing Strategy to Complexity Router + 8B→70B Cascade and lower Target Batch <= 32.',
      },
    },
    advanced: {
      summary:
        '70B-only + no cache + CPU-only autoscaling + batch 64 explodes P95 TTFT to 926 ms at $2.85/1M! Enable all 4 Pareto levers (Cascade, Semantic Cache, KV-Queue Autoscale, Batch <= 32) for PARETO OPTIMAL.',
      codeLines: [
        '# Staff Global LLM Gateway (PARETO OPTIMAL: $0.42/1M · 87ms P95)',
        'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
        'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
        'gw.set_batch_knee(24)  # Avoids >32 queueing cliff',
        'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
        '# $0.42/1M · 87ms P95 TTFT · 96% Quality · PARETO OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Pareto Frontier: Fix 926 ms CPU-lagged $2.85/1M bottleneck to PARETO OPTIMAL (Cost <= $0.50/1M, P95 TTFT <= 180 ms)!',
        check: (params, sim) =>
          sim.statusLabel === 'PARETO OPTIMAL' && sim.costPer1MTokUsd <= 0.5 && sim.p95TtftMs <= 180,
        successFeedback: 'Pareto frontier mastered! Cascade + semantic cache + KV autoscaling + knee batching hit $0.42/1M & 87 ms P95!',
        hintFeedback: 'Enable 8B→70B Cascade, Semantic + Prefix Cache, KV-Cache % + Queue Depth Autoscale, and Batch <= 32.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'easy_frac, cost_8b, cost_70b, cache_hit = 0.75, 0.20, 2.85, 0.32',
    runnableCode: `blended = (easy_frac * cost_8b + (1 - easy_frac) * cost_70b) * (1 - cache_hit)
print(f"Blended gateway cost=\${blended:.2f}/1M ({cost_70b/blended:.1f}x cheaper!)")`,
    expectedCheck: 'Blended gateway cost=',
  },
  simulate: simulateLatencyThroughputRouting,
};
