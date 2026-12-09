/**
 * Wave 3 — Production AI & MLOps: Token Budgets, Caching & Cost Caps (`token-budgets-cost-guardrails`)
 */

export function simulateTokenBudgetsGuardrails(rawParams = {}, tier = 'basic') {
  const rateLimit = Math.max(0, Math.min(1, Math.round(Number(rawParams.rateLimit ?? 1))));
  const tokenBudget = Math.max(0, Math.min(1, Math.round(Number(rawParams.tokenBudget ?? 1))));
  const cacheFallback = Math.max(0, Math.min(1, Math.round(Number(rawParams.cacheFallback ?? 1))));
  const attackSpikeX = Math.max(1, Math.min(50, Math.round(Number(rawParams.attackSpikeX ?? 20))));

  const dailySpendUsd = Number(
    (rateLimit ? (tokenBudget ? 4.2 : 14.5) : attackSpikeX * (tokenBudget ? 9.5 : 38.0)).toFixed(1)
  );
  const dowExposed = !rateLimit;
  const uptimePct = cacheFallback ? 99.9 : rateLimit ? 97.5 : 62.0;
  const budgetCapUsd = 25.0;
  const withinBudget = dailySpendUsd <= budgetCapUsd;

  const statusLabel = dowExposed
    ? 'DENIAL OF WALLET!'
    : !withinBudget
    ? 'BUDGET OVERRUN!'
    : !cacheFallback
    ? 'HARD CRASH ON CAP!'
    : rateLimit === 1 && tokenBudget === 1 && cacheFallback === 1 && withinBudget && uptimePct >= 99.5
    ? 'FINOPS OPTIMAL'
    : 'BUDGET TUNING';

  const steps = [
    {
      index: 0,
      id: 'edge',
      label: rateLimit
        ? `Enforce 15/min Per-IP + 250/day Global Cap (Blocks ${attackSpikeX}× Bot Spike!)`
        : `Unlimited Public Endpoint (${attackSpikeX}× Spike → $${dailySpendUsd}/day DoW!)`,
      codeLine: 1,
      archNodeId: 'edge',
      soundEvent: rateLimit ? 'index' : 'spill',
      activeChannels: [0],
      intensity: rateLimit ? 0.78 : 0.98,
      durationMult: 0.9,
      visualPhase: 'edge',
      detail: rateLimit
        ? 'Edge per-IP rate limiting + hard global daily quotas neutralize Denial-of-Wallet bot floods automatically.'
        : 'An uncapped public LLM endpoint can burn $1,900+ overnight from a single scraping script!',
    },
    {
      index: 1,
      id: 'budget',
      label: tokenBudget
        ? 'Clamp Context Window (6 Turns) + Max Output Tokens + Thinking Budget'
        : 'Unbounded Conversation History & Output Tokens (3.5× Spend Bloat!)',
      codeLine: 2,
      archNodeId: 'budget',
      soundEvent: tokenBudget ? 'transform' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.84,
      durationMult: 0.95,
      visualPhase: 'budget',
      detail: tokenBudget
        ? 'Bounding history turns, max_output_tokens, and thinking budgets guarantees strict worst-case cost per call.'
        : 'Unbounded multi-turn sessions grow quadratically in input tokens on every user reply!',
    },
    {
      index: 2,
      id: 'cache',
      label: cacheFallback
        ? 'Serve Prefix / Semantic Cache Hits & Graceful Offline Symbolic Fallback'
        : 'No Cache / Return Hard HTTP 500 When Quota Reached (Poor UX!)',
      codeLine: 3,
      archNodeId: 'cache',
      soundEvent: cacheFallback ? 'attention' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'cache',
      detail: cacheFallback
        ? 'When daily cloud quota trips, graceful degradation to cached answers or a local symbolic fallback keeps 99.9% uptime!'
        : 'Hard 500 errors break user journeys the instant a daily cost guardrail fires.',
    },
    {
      index: 3,
      id: 'fallback',
      label: `Audit Daily Spend: $${dailySpendUsd} / $${budgetCapUsd} Cap · Uptime ${uptimePct}%`,
      codeLine: 4,
      archNodeId: 'fallback',
      soundEvent: withinBudget && uptimePct >= 99.5 ? 'transform' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'fallback',
      detail: withinBudget
        ? `Even under a ${attackSpikeX}× traffic spike, spend stays flat at $${dailySpendUsd}/day.`
        : `Daily spend ($${dailySpendUsd}) blew past the $${budgetCapUsd} FinOps ceiling!`,
    },
    {
      index: 4,
      id: 'eval',
      label: `FinOps Shield: ${statusLabel} ($${dailySpendUsd}/day · ${uptimePct}% Uptime)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'FINOPS OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Daily Spend = $${dailySpendUsd} · Spike = ${attackSpikeX}× · Uptime = ${uptimePct}% · DoW = ${dowExposed ? 'EXPOSED!' : 'Blocked'}.`,
    },
  ];

  return {
    rateLimit,
    tokenBudget,
    cacheFallback,
    attackSpikeX,
    dailySpendUsd,
    dowExposed,
    uptimePct,
    budgetCapUsd,
    withinBudget,
    statusLabel,
    audioChannels: ['Edge Cap', 'Token Clamp', 'Prefix Cache', 'Graceful Fallback', 'FinOps Gate'],
    metrics: [
      { id: 'spend', label: 'Daily Spend', value: `$${dailySpendUsd}` },
      { id: 'up', label: 'Uptime', value: `${uptimePct}%` },
      { id: 'dow', label: 'DoW Shield', value: dowExposed ? 'EXPOSED!' : 'Protected' },
      { id: 'spk', label: 'Bot Spike', value: `${attackSpikeX}×` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const TOKEN_BUDGETS_GUARDRAILS_TOPIC = {
  id: 'token-budgets-cost-guardrails',
  groupId: 'production-mlops',
  wave: 3,
  accent: '#fb923c',
  codeLang: 'python',
  fallbackTitle: 'Token Budgets, Caching & Cost Caps',
  fallbackSummary:
    'Defend a live public AI endpoint under a 50× Denial-of-Wallet bot spike: stack per-IP + global daily caps, strict token/turn clamps, and graceful symbolic fallback to cap spend at $4.2/day with 99.9% uptime.',
  params: [
    {
      id: 'rateLimit',
      label: 'Rate & Daily Quota Caps',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unlimited Public Endpoint (DoW!)' },
        { value: 1, label: '15/min Per-IP + 250/day Global Cap' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'tokenBudget',
      label: 'Per-Call Token Clamping',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unbounded History & Output' },
        { value: 1, label: '6-Turn Window + Max-Tokens Cap' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'cacheFallback',
      label: 'Caching & Quota Fallback',
      kind: 'enum',
      options: [
        { value: 0, label: 'No Cache / Hard 500 Crash' },
        { value: 1, label: 'Prefix Cache + Local Symbolic Fallback' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'attackSpikeX',
      label: 'Traffic / Bot Spike Multiplier',
      kind: 'range',
      min: 1,
      max: 50,
      step: 1,
      default: 20,
      tierDefaults: { basic: 20, intermediate: 20, advanced: 50 },
    },
  ],
  architecture: {
    title: 'Zero-Key Production FinOps Stack: Per-IP & Global Caps → Token Clamps → Prefix Cache & Fallback',
    nodes: [
      { id: 'edge', label: '15/min + 250/day Cap', role: 'Neutralizes 50× Denial-of-Wallet bot spikes', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'budget', label: '6-Turn & Output Clamp', role: 'Bounds worst-case tokens per API request', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'cache', label: 'Prefix / Sem Cache', role: 'Serves frequent system/FAQ turns at $0', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'fallback', label: 'Symbolic Fallback', role: 'Graceful local mode keeps 99.9% uptime', pos: [1.4, -0.35, 0.2], accent: '#fb923c' },
      { id: 'eval', label: '$4.2/day · 99.9% Up', role: 'Hard ceiling even under 50× abuse spike', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['edge', 'budget'],
      ['budget', 'cache'],
      ['cache', 'fallback'],
      ['fallback', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Public zero-key AI backends face Denial-of-Wallet risk. Production FinOps stacks per-IP rate limits, hard global daily caps, per-request token/turn clamps, and graceful local fallback so bills stay flat even under 50× spikes.',
      codeLines: [
        '# Production FinOps Shield (mirrors this portfolio’s Cloud Run /chat!)',
        '@limiter.limit("15/minute")  # Per-IP X-Forwarded-For throttle',
        'def chat(req):',
        '    if daily_counter.incr() > 250: return local_symbolic_fallback(req)',
        '    msgs = req.messages[-6:]  # Strict 6-turn window + max_output_tokens',
        '    return gemini.generate(msgs, max_output_tokens=512, thinking_budget=0)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does a public, zero-API-key LLM backend prevent a sudden 50× bot spike from causing a runaway "Denial-of-Wallet" cloud bill while preserving 99.9% availability?',
        choices: [
          {
            id: 'layered_caps',
            label: 'Layer per-IP rate limits, a hard global daily request ceiling, strict turn/token clamps, and graceful fallback to cached or local symbolic responses',
          },
          {
            id: 'infinite_retry',
            label: 'Automatically retry every rate-limited request 100 times against the largest frontier model',
          },
          {
            id: 'open_key',
            label: 'Embed the raw cloud billing API key directly in client-side browser JavaScript',
          },
        ],
        correctChoiceId: 'layered_caps',
        successFeedback: 'Bullseye! Layered edge caps + token clamps + graceful fallback bound spend at $4.2/day with 99.9% uptime!',
        hintFeedback: 'Compare Unlimited Public Endpoint ($760/day DoW!) vs 15/min + 250/day Cap ($4.2/day)!',
      },
    },
    intermediate: {
      summary:
        'An unlimited endpoint under a 20× spike burns $760/day! Enable Per-IP + Global Daily Caps and Per-Call Token Clamping to block DoW and stay under the $25/day cap.',
      codeLines: [
        '# Neutralize $760/day Denial-of-Wallet Spike',
        'enforce_ip_rate_limit("15/minute")',
        'enforce_global_daily_cap(max_requests=250)',
        'clamp_request(max_turns=6, max_output_tokens=512)',
        'assert not dow_exposed and daily_spend_usd <= 25.0',
        '# Locks daily spend at $4.2/day under a 20x spike!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop Denial-of-Wallet: A 20× spike burned $760/day! Enable rate caps and token clamping for DoW Shield = Protected and Daily Spend <= $25.',
        check: (params, sim) => !sim.dowExposed && sim.withinBudget,
        successFeedback: 'Denial-of-Wallet neutralized! Daily spend is locked safely under the $25 ceiling.',
        hintFeedback: 'Enable 15/min Per-IP + 250/day Global Cap and 6-Turn Window + Max-Tokens Cap.',
      },
    },
    advanced: {
      summary:
        'A 50× bot flood on an uncapped, uncached endpoint burns $1,900/day AND crashes uptime to 62%! Keep Spike >= 50× and activate all 3 FinOps shields to hit FINOPS OPTIMAL (Spend <= $10/day, Uptime >= 99.5%).',
      codeLines: [
        '# Staff 50x Bot-Flood FinOps Shield ($4.2/day · 99.9% Uptime)',
        'edge = RateLimiter(per_ip="15/min", global_daily=250)',
        'guard = TokenClamper(max_turns=6, max_out_tok=512, thinking_budget=0)',
        'res = serve_with_fallback(req, cache=prefix_cache, on_cap=local_symbolic)',
        'assert attack_spike_x >= 50 and daily_spend_usd <= 10.0 and uptime >= 99.5',
        '# FINOPS OPTIMAL: Bulletproof public AI serving on a startup budget!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 50× Bot Defense: Keep Bot Spike >= 50× and reach FINOPS OPTIMAL (Daily Spend <= $10, Uptime >= 99.5%)!',
        check: (params, sim) =>
          sim.statusLabel === 'FINOPS OPTIMAL' &&
          sim.attackSpikeX >= 50 &&
          sim.dailySpendUsd <= 10 &&
          sim.uptimePct >= 99.5,
        successFeedback: 'FinOps mastered! Layered caps + token clamping + graceful symbolic fallback absorbed 50× bots at $4.2/day & 99.9% uptime!',
        hintFeedback: 'Keep Bot Spike >= 50×; enable Per-IP + Global Cap, 6-Turn Token Cap, and Prefix Cache + Symbolic Fallback.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'daily_cap, tok_per_call, usd_per_1m = 250, 2000, 0.30',
    runnableCode: `max_daily_usd = (daily_cap * tok_per_call / 1_000_000) * usd_per_1m
print(f"Worst-case hard daily cloud bill=\${max_daily_usd:.3f}/day")`,
    expectedCheck: 'Worst-case hard daily cloud bill=',
  },
  simulate: simulateTokenBudgetsGuardrails,
};
