/**
 * Wave 3 — Production AI & MLOps: Shadow, Canary & A/B Rollouts (`shadow-canary-rollouts`)
 */

export function simulateShadowCanaryRollouts(rawParams = {}, tier = 'basic') {
  const rolloutStrategy = Math.max(0, Math.min(1, Math.round(Number(rawParams.rolloutStrategy ?? 1))));
  const autoRollback = Math.max(0, Math.min(1, Math.round(Number(rawParams.autoRollback ?? 1))));
  const cupedVariance = Math.max(0, Math.min(1, Math.round(Number(rawParams.cupedVariance ?? 1))));
  const canaryPct = Math.max(1, Math.min(50, Math.round(Number(rawParams.canaryPct ?? 5))));

  const blastRadiusPct = rolloutStrategy === 0 ? 100 : autoRollback ? canaryPct : Math.min(100, canaryPct * 3);
  const expDaysToPower = cupedVariance ? 5 : 14;
  const rollbackSec = autoRollback ? 45 : 2400;

  const statusLabel =
    rolloutStrategy === 0
      ? '100% BLAST RADIUS!'
      : !autoRollback
      ? 'SLOW ROLLBACK!'
      : canaryPct > 10
      ? 'WIDE CANARY!'
      : rolloutStrategy === 1 && autoRollback === 1 && cupedVariance === 1 && canaryPct <= 10
      ? 'ROLLOUT OPTIMAL'
      : 'RELEASE TUNING';

  const steps = [
    {
      index: 0,
      id: 'shadow',
      label: rolloutStrategy
        ? 'Mirror Live Requests in Shadow Mode (0% User Exposure · Real Latency Test!)'
        : 'Skip Shadow Mode — Push Untested Model Straight to 100% Users!',
      codeLine: 1,
      archNodeId: 'shadow',
      soundEvent: rolloutStrategy ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'shadow',
      detail: rolloutStrategy
        ? 'Dark-traffic shadowing verifies latency, memory, and output parity on real prod requests with zero blast radius.'
        : 'Big-bang 100% cutovers expose every customer immediately to latency regressions and hallucination spikes!',
    },
    {
      index: 1,
      id: 'canary',
      label: rolloutStrategy
        ? `Ramp Initial Canary Slice = ${canaryPct}% (Blast Radius ${blastRadiusPct}%)`
        : 'Big-Bang 100% Cutover (Blast Radius = 100%!)',
      codeLine: 2,
      archNodeId: 'canary',
      soundEvent: blastRadiusPct <= 10 ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: blastRadiusPct <= 10 ? 0.82 : 0.96,
      durationMult: 0.95,
      visualPhase: 'canary',
      detail:
        canaryPct > 10
          ? `Starting canary at ${canaryPct}% puts too many users at risk before automated guardrails verify stability.`
          : `Starting at ${canaryPct}% bounds blast radius tightly while collecting live KPI telemetry.`,
    },
    {
      index: 2,
      id: 'cuped',
      label: cupedVariance
        ? `Apply CUPED Pre-Experiment Covariate Adjustment (${expDaysToPower} Days to Significance!)`
        : `Raw A/B Difference-in-Means (${expDaysToPower} Days Required!)`,
      codeLine: 3,
      archNodeId: 'cuped',
      soundEvent: cupedVariance ? 'transform' : 'scan',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'cuped',
      detail: cupedVariance
        ? 'Subtracting θ·(X_pre − E[X_pre]) cuts metric variance ~60%, reaching 80% statistical power nearly 3× faster!'
        : 'Raw A/B tests require 14+ days to separate small model improvements from user baseline noise.',
    },
    {
      index: 3,
      id: 'guard',
      label: autoRollback
        ? `Automated Guardrail Rollback Armed (MTTR = ${rollbackSec}s!)`
        : `Manual On-Call Rollback Only (MTTR = ${rollbackSec}s / 40 min Outage!)`,
      codeLine: 4,
      archNodeId: 'guard',
      soundEvent: autoRollback ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'guard',
      detail: autoRollback
        ? 'Any P95 latency, error-rate, or refusal-rate breach reverts traffic to control automatically in 45 seconds.'
        : 'Waiting for humans to notice pages and revert manually triples effective user blast radius!',
    },
    {
      index: 4,
      id: 'promote',
      label: `Release Safety: ${statusLabel} (Blast ${blastRadiusPct}% · Power ${expDaysToPower}d)`,
      codeLine: 5,
      archNodeId: 'promote',
      soundEvent: statusLabel === 'ROLLOUT OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'promote',
      detail: `Blast Radius = ${blastRadiusPct}% · Rollback = ${rollbackSec}s · A/B Power = ${expDaysToPower} days.`,
    },
  ];

  return {
    rolloutStrategy,
    autoRollback,
    cupedVariance,
    canaryPct,
    blastRadiusPct,
    expDaysToPower,
    rollbackSec,
    statusLabel,
    audioChannels: ['Shadow Mirror', 'Canary Ramp', 'CUPED Stat', 'Auto Rollback', 'Promote Gate'],
    metrics: [
      { id: 'blast', label: 'Blast Radius', value: `${blastRadiusPct}%` },
      { id: 'mttr', label: 'Rollback', value: `${rollbackSec}s` },
      { id: 'days', label: 'A/B Power', value: `${expDaysToPower}d` },
      { id: 'can', label: 'Canary %', value: `${canaryPct}%` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const SHADOW_CANARY_ROLLOUTS_TOPIC = {
  id: 'shadow-canary-rollouts',
  groupId: 'production-mlops',
  wave: 3,
  accent: '#fb923c',
  codeLang: 'python',
  fallbackTitle: 'Shadow, Canary & A/B Rollouts',
  fallbackSummary:
    'Steer a 3D progressive traffic splitter: dark-mirror requests in Shadow mode, ramp a <= 10% Canary with 45s automated rollback, and apply CUPED to cut A/B runtime from 14 days to 5.',
  params: [
    {
      id: 'rolloutStrategy',
      label: 'Deployment Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Big-Bang 100% Cutover (Outage!)' },
        { value: 1, label: 'Shadow Mirror → Progressive Canary' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'autoRollback',
      label: 'Guardrail Rollback',
      kind: 'enum',
      options: [
        { value: 0, label: 'Manual On-Call (40 min MTTR!)' },
        { value: 1, label: 'Automated Rollback (45s MTTR)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'cupedVariance',
      label: 'A/B Variance Reduction',
      kind: 'enum',
      options: [
        { value: 0, label: 'Raw t-Test (14 Days)' },
        { value: 1, label: 'CUPED Covariate (5 Days)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'canaryPct',
      label: 'Initial Canary Traffic (%)',
      kind: 'range',
      min: 1,
      max: 50,
      step: 1,
      default: 5,
      tierDefaults: { basic: 5, intermediate: 50, advanced: 50 },
    },
  ],
  architecture: {
    title: 'Progressive AI Rollout: Dark Shadow Mirror → 5% Canary → CUPED A/B → 45s Auto-Rollback',
    nodes: [
      { id: 'shadow', label: 'Shadow Dark Mirror', role: '0% user risk · validates latency & parity', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'canary', label: '5% Canary Splitter', role: 'Bounds initial blast radius <= 10%', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'cuped', label: 'CUPED A/B Engine', role: 'Cuts variance ~60% (14d → 5d power)', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'guard', label: '45s Auto-Rollback', role: 'Instant revert on P95 / error / refusal spike', pos: [1.4, -0.35, 0.2], accent: '#fb923c' },
      { id: 'promote', label: 'Safe 100% Promote', role: '5% blast · 45s MTTR · 5-day stat power', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['shadow', 'canary'],
      ['canary', 'cuped'],
      ['cuped', 'guard'],
      ['guard', 'promote'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Never big-bang deploy a new model to 100% of users. Shadow mirroring validates latency at 0% risk, progressive <= 10% canaries + automated rollback cap blast radius, and CUPED cuts A/B time nearly 3×.',
      codeLines: [
        '# Progressive Shadow -> 5% Canary + CUPED Variance Reduction',
        'shadow_compare(prod_req, control_model, candidate_model)  # 0% user risk',
        'route_canary(candidate_model, pct=5, auto_rollback_on="p95>250ms|err>1%")',
        'theta = cov(y_exp, x_pre) / var(x_pre)',
        'y_cuped = y_exp - theta * (x_pre - mean(x_pre))  # 14d -> 5d A/B power!',
        '# 5% blast radius · 45s rollback · 2.8x faster statistically valid launch!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do production ML/AI teams combine Shadow Mirroring, <= 10% Canaries with automated rollback, and CUPED A/B testing?',
        choices: [
          {
            id: 'shadow_canary',
            label: 'Shadow tests real traffic at 0% risk, small canaries + auto-rollback bound blast radius & MTTR, and CUPED reduces A/B variance to reach significance ~3× faster',
          },
          {
            id: 'big_bang',
            label: 'Big-bang 100% cutovers eliminate the need for traffic splitters and statistical testing',
          },
          {
            id: 'skip_metrics',
            label: 'CUPED lets teams promote models to 100% without measuring latency or error guardrails',
          },
        ],
        correctChoiceId: 'shadow_canary',
        successFeedback: 'Spot on! Shadow + bounded Canary + 45s Auto-Rollback + CUPED delivers fast AND safe AI releases!',
        hintFeedback: 'Compare Big-Bang 100% (100% Blast, 2400s MTTR!) vs Shadow → 5% Canary + CUPED (5% Blast, 45s, 5d)!',
      },
    },
    intermediate: {
      summary:
        'Big-bang 100% cutover with manual rollback exposes 100% of users for 40 minutes! Switch to Shadow → Progressive Canary (<= 10%) with Automated Rollback to reach Blast <= 10% and Rollback <= 60s.',
      codeLines: [
        '# Replace Big-Bang Cutover with 5% Canary + 45s Automated Rollback',
        'rollout = CanaryRollout(initial_pct=5, step_mins=30)',
        'rollout.add_guardrail("p95_ms <= 250", auto_revert_sec=45)',
        'assert blast_radius_pct <= 10 and rollback_sec <= 60',
        '# Reduces blast radius 20x and MTTR >50x!',
        'print(f"Blast={blast_radius_pct}%, Rollback={rollback_sec}s")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Contain Release Blast Radius: Big-bang exposed 100% for 40 min! Reach Blast Radius <= 10% and Rollback <= 60s.',
        check: (params, sim) => sim.blastRadiusPct <= 10 && sim.rollbackSec <= 60,
        successFeedback: 'Blast radius contained! Progressive canary + 45s automated rollback protected 95% of users.',
        hintFeedback: 'Select Shadow Mirror → Progressive Canary, Automated Rollback, and set Canary % <= 10.',
      },
    },
    advanced: {
      summary:
        'Big-bang cutover, manual rollback, 50% canary, and raw 14-day A/B tests are both dangerous and slow! Enable Shadow → Canary <= 10%, Auto-Rollback, and CUPED for ROLLOUT OPTIMAL.',
      codeLines: [
        '# Staff Progressive Release Pipeline (5% Blast · 45s MTTR · 5d CUPED)',
        'shadow.verify_parity(min_requests=10_000)',
        'canary.ramp(steps=[5, 25, 100], auto_rollback=True)',
        'res = run_cuped_ab_test(y_exp, x_pre, alpha=0.05, power=0.80)',
        'assert blast_radius_pct <= 10 and exp_days <= 6 and rollback_sec <= 60',
        '# ROLLOUT OPTIMAL: Safe, automated, and 2.8x faster to ship!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Release Engineering: Fix 100% blast & 14-day A/B drag to ROLLOUT OPTIMAL (Blast <= 10%, A/B Power <= 6d)!',
        check: (params, sim) =>
          sim.statusLabel === 'ROLLOUT OPTIMAL' && sim.blastRadiusPct <= 10 && sim.expDaysToPower <= 6,
        successFeedback: 'Progressive rollouts mastered! Shadow + <= 10% Canary + 45s Auto-Rollback + CUPED hit ROLLOUT OPTIMAL!',
        hintFeedback: 'Enable Shadow → Progressive Canary, Automated Rollback, CUPED Covariate, and set Canary % <= 10.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'var_raw, corr = 1.0, 0.80  # pre/post user correlation',
    runnableCode: `var_cuped = var_raw * (1 - corr**2)
speedup = var_raw / var_cuped
print(f"CUPED variance={var_cuped:.2f} ({speedup:.2f}x fewer samples / days needed!)")`,
    expectedCheck: 'CUPED variance=0.36',
  },
  simulate: simulateShadowCanaryRollouts,
};
