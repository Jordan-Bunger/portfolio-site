/**
 * Wave 1 · Group 5 · Topic 6: Freshness SLAs & Circuit Breakers
 * (`orchestration-quality/freshness-slas-breakers`)
 * Pure-JS deterministic simulator for data quality anomaly bounds (null rate,
 * row-count drops, freshness lag), circuit breakers, and last-known-good snapshot fallback.
 */

export function simulateFreshnessBreakers(rawParams = {}, tier = 'basic') {
  const nullRatePct = Math.max(0, Math.min(25, Math.round(Number(rawParams.nullRatePct ?? 12))));
  const rowDropPct = Math.max(0, Math.min(60, Math.round(Number(rawParams.rowDropPct ?? 35))));
  const delayMins = Math.max(5, Math.min(90, Math.round(Number(rawParams.delayMins ?? 20))));
  const circuitBreakerOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.circuitBreakerOn ?? 1))));
  const fallbackSnapshotOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.fallbackSnapshotOn ?? 1))));

  const nullAnomaly = nullRatePct > 5;
  const volumeAnomaly = rowDropPct > 20;
  const freshnessBreached = delayMins > 45;
  const anyAnomaly = nullAnomaly || volumeAnomaly || freshnessBreached;

  const breakerTripped = anyAnomaly && circuitBreakerOn === 1;
  const mlPoisoned = (nullAnomaly || volumeAnomaly) && circuitBreakerOn === 0;
  const servingOutage = breakerTripped && fallbackSnapshotOn === 0;

  let servingStatus = 'HEALTHY';
  if (mlPoisoned) servingStatus = 'ML POISONED!';
  else if (servingOutage) servingStatus = 'HARD OUTAGE';
  else if (breakerTripped && fallbackSnapshotOn) servingStatus = 'SAFE FALLBACK';
  else if (freshnessBreached) servingStatus = 'STALE SLA';

  const uptimePct = mlPoisoned ? 0 : servingOutage ? 40 : breakerTripped ? 99.9 : 100;

  const steps = [
    {
      index: 0,
      id: 'measure-metrics',
      label: `Profile Batch: Nulls ${nullRatePct}% · Drop ${rowDropPct}% · Lag ${delayMins}m`,
      codeLine: 1,
      archNodeId: 'observer',
      soundEvent: anyAnomaly ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: anyAnomaly ? 0.85 : 0.65,
      durationMult: 0.9,
      visualPhase: 'profile',
      detail: `Checked null-rate <= 5%, row drop <= 20%, and freshness SLA <= 45m.`,
    },
    {
      index: 1,
      id: 'eval-sla',
      label: anyAnomaly
        ? `ANOMALY DETECTED (${[nullAnomaly && 'Nulls', volumeAnomaly && 'Volume', freshnessBreached && 'SLA'].filter(Boolean).join(' + ')})`
        : 'All Quality & Freshness Bounds Passed',
      codeLine: 2,
      archNodeId: 'rules',
      soundEvent: anyAnomaly ? 'spill' : 'transform',
      activeChannels: anyAnomaly ? [0, 1, 4] : [0, 1],
      intensity: anyAnomaly ? 0.9 : 0.74,
      durationMult: 1.0,
      visualPhase: 'rules',
      detail: anyAnomaly
        ? 'Batch breached statistical observability thresholds before ML feature publish.'
        : 'Distribution, volume, and freshness all within healthy operating bounds.',
    },
    {
      index: 2,
      id: 'trip-breaker',
      label: breakerTripped
        ? 'CIRCUIT BREAKER TRIPPED! Halted Bad Publish'
        : mlPoisoned
          ? 'NO BREAKER: Bad Data Published Straight to ML!'
          : 'Circuit Closed (Healthy Flow)',
      codeLine: 3,
      archNodeId: 'breaker',
      soundEvent: mlPoisoned ? 'spill' : 'index',
      activeChannels: mlPoisoned ? [1, 2, 4] : [1, 2],
      intensity: mlPoisoned ? 0.96 : 0.82,
      durationMult: 1.05,
      visualPhase: 'breaker',
      detail: breakerTripped
        ? 'Breaker physically blocked the bad publish and paged on-call immediately.'
        : mlPoisoned
          ? 'INCIDENT: Corrupt nulls & missing rows silently poisoned online ML predictions!'
          : 'Clean batch cleared to promote to serving.',
    },
    {
      index: 3,
      id: 'fallback-route',
      label: breakerTripped
        ? fallbackSnapshotOn
          ? 'Serve Last-Known-Good Snapshot (99.9% Uptime)'
          : 'No Fallback Snapshot → Serving Hard Outage!'
        : 'Serve Fresh Partition Live',
      codeLine: 4,
      archNodeId: 'fallback',
      soundEvent: servingOutage ? 'spill' : 'join',
      activeChannels: servingOutage ? [2, 4] : [2, 3],
      intensity: servingOutage ? 0.92 : 0.82,
      durationMult: 1.0,
      visualPhase: 'fallback',
      detail: breakerTripped
        ? fallbackSnapshotOn
          ? 'Pinned ML inference & BI to the previous verified Iceberg snapshot while engineers remediate.'
          : 'Blocking publish without a fallback snapshot left downstream serving endpoints empty!'
        : 'Serving latest verified feature snapshot.',
    },
    {
      index: 4,
      id: 'emit-guard',
      label: `Serving: ${servingStatus} · Uptime ${uptimePct}%`,
      codeLine: 5,
      archNodeId: 'serving',
      soundEvent: !mlPoisoned && !servingOutage ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `ML Poisoned: ${mlPoisoned ? 'YES' : 'NO'} · Breaker: ${breakerTripped ? 'OPEN' : 'CLOSED'} · Status: ${servingStatus}.`,
    },
  ];

  return {
    nullRatePct,
    rowDropPct,
    delayMins,
    circuitBreakerOn,
    fallbackSnapshotOn,
    nullAnomaly,
    volumeAnomaly,
    freshnessBreached,
    anyAnomaly,
    breakerTripped,
    mlPoisoned,
    servingOutage,
    servingStatus,
    uptimePct,
    audioChannels: ['Telemetry', 'SLA Rules', 'Breaker', 'LKG Fallback', 'ML Serving'],
    metrics: [
      { id: 'anom', label: 'Anomalies', value: anyAnomaly ? 'BREACH' : 'NONE' },
      { id: 'trip', label: 'Breaker', value: breakerTripped ? 'TRIPPED' : 'CLOSED' },
      { id: 'ml', label: 'ML Model', value: mlPoisoned ? 'POISONED!' : 'PROTECTED' },
      { id: 'up', label: 'Uptime', value: `${uptimePct}%` },
      { id: 'stat', label: 'Serving', value: servingStatus },
    ],
    steps,
  };
}

export const FRESHNESS_BREAKERS_TOPIC = {
  id: 'freshness-slas-breakers',
  groupId: 'orchestration-quality',
  wave: 1,
  accent: '#34d399',
  codeLang: 'python',
  fallbackTitle: 'Freshness SLAs & Circuit Breakers',
  fallbackSummary:
    'Watch 3D telemetry gauges trip a physical High-Voltage Circuit Breaker when null rates or row drops spike, safely diverting ML serving onto a verified Last-Known-Good snapshot.',
  params: [
    {
      id: 'circuitBreakerOn',
      label: 'Circuit Breaker',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Alert Only)' },
        { value: 1, label: 'Enabled (Halt Bad Publish)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'fallbackSnapshotOn',
      label: 'LKG Snapshot Fallback',
      kind: 'enum',
      options: [
        { value: 0, label: 'None (Hard Outage)' },
        { value: 1, label: 'Pin Last-Known-Good' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'nullRatePct',
      label: 'Null Rate % (Max 5%)',
      kind: 'range',
      min: 0,
      max: 25,
      step: 5,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 15, advanced: 20 },
    },
    {
      id: 'rowDropPct',
      label: 'Row Drop % (Max 20%)',
      kind: 'range',
      min: 0,
      max: 60,
      step: 10,
      default: 30,
      tierDefaults: { basic: 30, intermediate: 40, advanced: 50 },
    },
    {
      id: 'delayMins',
      label: 'Freshness Lag (min)',
      kind: 'range',
      min: 5,
      max: 90,
      step: 5,
      default: 20,
      tierDefaults: { basic: 20, intermediate: 25, advanced: 60 },
    },
  ],
  architecture: {
    title: 'Data Observability, Freshness SLAs & ML Circuit Breaker Architecture',
    nodes: [
      { id: 'observer', label: 'Batch Telemetry', role: 'Measure nulls, row count & freshness lag', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'rules', label: 'Anomaly Thresholds', role: 'Null <= 5% · Drop <= 20% · SLA <= 45m', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'breaker', label: 'Circuit Breaker Switch', role: 'Halt promotion before ML poisoning', pos: [0, -0.2, 0], accent: '#fb7185' },
      { id: 'fallback', label: 'LKG Snapshot Bypass', role: 'Keep serving 99.9% live on clean version', pos: [1.35, -0.65, -0.35], accent: '#fbbf24' },
      { id: 'serving', label: 'BI & ML Serving', role: 'Protected online predictions & KPIs', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['observer', 'rules'],
      ['rules', 'breaker'],
      ['breaker', 'serving'],
      ['breaker', 'fallback'],
      ['fallback', 'serving'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Alerting after bad data has already reached production dashboards or online ML models is too late. A Data Circuit Breaker evaluates quality bounds BEFORE publish and halts promotion automatically.',
      codeLines: [
        '# Data Circuit Breaker guarding ML feature promotion',
        'def check_circuit_breaker(batch_stats):',
        '    if batch_stats["null_pct"] > 5 or batch_stats["row_drop_pct"] > 20:',
        '        alert_oncall("CIRCUIT_BREAKER_TRIPPED", batch_stats)',
        '        return "HOLD_LKG_SNAPSHOT"  # Do NOT overwrite prod features!',
        '    return "PROMOTE_BATCH"',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is pairing a Circuit Breaker with a Last-Known-Good (LKG) Snapshot Fallback strictly superior to simply halting a broken pipeline with no fallback?',
        choices: [
          { id: 'both', label: 'It prevents corrupt data from poisoning ML predictions while keeping live serving endpoints up at 99.9% on the last verified snapshot' },
          { id: 'fix', label: 'LKG Fallback automatically repairs upstream schema bugs' },
          { id: 'faster', label: 'LKG Fallback removes the need for freshness monitoring' },
        ],
        correctChoiceId: 'both',
        successFeedback: 'Spot on! Slightly stale verified features beat corrupted NaN predictions OR hard 500 outages every single time.',
        hintFeedback: 'Compare Serving status with Circuit Breaker ON and LKG Snapshot Fallback toggled OFF vs ON!',
      },
    },
    intermediate: {
      summary:
        'Alert-only monitoring still poisons downstream ML models when null rates jump to 15% and 40% of rows vanish. Switch from passive alerting to an active Circuit Breaker.',
      codeLines: [
        '# Active quality gate (Great Expectations / Soda / dbt tests)',
        'assert null_rate_pct <= 5.0, f"Null spike: {null_rate_pct}%"',
        'assert row_drop_pct <= 20.0, f"Volume drop: {row_drop_pct}%"',
        'assert freshness_lag_mins <= 45, f"Freshness SLA breach: {freshness_lag_mins}m"',
        '# On AssertionError: keep serving alias pinned to previous Iceberg snapshot',
        'promote_serving_alias(new_snapshot_id)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop ML Poisoning: 15% Nulls & 40% Row Drop poisoned the online ML model (ML POISONED!)! Trip the Circuit Breaker to achieve ML Model = PROTECTED and Serving = SAFE FALLBACK.',
        check: (params, sim) =>
          sim.nullRatePct >= 15 &&
          sim.rowDropPct >= 40 &&
          sim.breakerTripped &&
          !sim.mlPoisoned &&
          sim.servingStatus === 'SAFE FALLBACK',
        successFeedback: 'ML model protected! The active Circuit Breaker caught the anomaly and routed serving safely to the LKG snapshot.',
        hintFeedback: 'Keep Null Rate >= 15% & Row Drop >= 40% and enable Circuit Breaker (Halt Bad Publish).',
      },
    },
    advanced: {
      summary:
        'During a triple incident (20% nulls + 50% volume drop + 60m freshness SLA breach), BOTH Circuit Breaker AND Last-Known-Good Snapshot Fallback must fire together to prevent ML poisoning AND hard serving outages.',
      codeLines: [
        '# End-to-end Production Incident Guardrail (Breaker + LKG Alias)',
        'if any([null_pct > 5, drop_pct > 20, lag_mins > 45]):',
        '    page_sre(severity="P1", reason="DATA_QUALITY_BREAKER_OPEN")',
        '    keep_alias_pinned("ml_features_live", last_known_good_snapshot)',
        'else:',
        '    atomic_swap_alias("ml_features_live", candidate_snapshot)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Triple-Incident Defense: Under 20% Nulls, 50% Row Drop & 60m Lag, eliminate BOTH ML Poisoning AND Hard Outage — hit Serving = SAFE FALLBACK and Uptime >= 99%!',
        check: (params, sim) =>
          sim.nullRatePct >= 20 &&
          sim.rowDropPct >= 50 &&
          sim.delayMins >= 60 &&
          sim.breakerTripped &&
          !sim.mlPoisoned &&
          !sim.servingOutage &&
          sim.uptimePct >= 99 &&
          sim.servingStatus === 'SAFE FALLBACK',
        successFeedback: 'Graceful degradation achieved! Even under a triple upstream meltdown, Circuit Breaker + LKG Snapshot kept ML protected at 99.9% uptime.',
        hintFeedback: 'Keep Nulls >= 20%, Row Drop >= 50% & Lag >= 60m; enable BOTH Circuit Breaker AND Pin Last-Known-Good.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `null_pct = 20; drop_pct = 50; lag_m = 60`,
    runnableCode: `tripped = (null_pct > 5) or (drop_pct > 20) or (lag_m > 45)
print({'breaker_tripped': tripped, 'action': 'PIN_LKG_SNAPSHOT' if tripped else 'PROMOTE'})`,
    expectedCheck: 'breaker_tripped',
  },
  simulate: simulateFreshnessBreakers,
};
