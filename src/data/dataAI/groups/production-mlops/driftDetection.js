/**
 * Wave 3 — Production AI & MLOps: Data, Concept & Embedding Drift (`drift-detection`)
 */

export function simulateDriftDetection(rawParams = {}, tier = 'basic') {
  const driftMonitor = Math.max(0, Math.min(2, Math.round(Number(rawParams.driftMonitor ?? 2))));
  const retrainPolicy = Math.max(0, Math.min(1, Math.round(Number(rawParams.retrainPolicy ?? 1))));
  const psiThreshold = Number(Math.max(0.05, Math.min(0.5, Number(rawParams.psiThreshold ?? 0.2))).toFixed(2));
  const shiftSeverity = Math.max(0, Math.min(1, Math.round(Number(rawParams.shiftSeverity ?? 1))));

  const livePsi = shiftSeverity ? 0.34 : 0.12;
  const embedShiftCos = shiftSeverity ? 0.28 : 0.05;
  const detected = driftMonitor > 0 && (livePsi >= psiThreshold || (driftMonitor === 2 && embedShiftCos >= 0.18));
  const falseAlertRisk = psiThreshold <= 0.1;
  const mttdHours = !detected ? 720 : driftMonitor === 2 ? 0.5 : 6.0;
  const recoveredAccPct =
    detected && retrainPolicy === 1 && !falseAlertRisk ? (driftMonitor === 2 ? 95 : 88) : detected ? 78 : 54;

  const statusLabel = !detected
    ? 'SILENT DECAY!'
    : falseAlertRisk
    ? 'ALERT FATIGUE!'
    : !retrainPolicy
    ? 'SLOW MANUAL FIX!'
    : driftMonitor === 2 && retrainPolicy === 1 && psiThreshold >= 0.15 && psiThreshold <= 0.25 && recoveredAccPct >= 94
    ? 'DRIFT GUARDED'
    : 'MONITOR TUNING';

  const steps = [
    {
      index: 0,
      id: 'stream',
      label: shiftSeverity
        ? 'Production Traffic Undergoes Severe Concept & Prompt Distribution Shift'
        : 'Production Traffic Shows Mild Seasonal Shift',
      codeLine: 1,
      archNodeId: 'stream',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'stream',
      detail: 'Real-world inputs shift constantly as user behavior, products, and adversary prompts evolve.',
    },
    {
      index: 1,
      id: 'psi',
      label:
        driftMonitor > 0
          ? `Compute Tabular PSI = ${livePsi} vs Threshold ${psiThreshold}`
          : 'No Drift Monitoring (Model Silently Decays for 30 Days!)',
      codeLine: 2,
      archNodeId: 'psi',
      soundEvent: driftMonitor === 0 || livePsi < psiThreshold ? 'spill' : 'index',
      activeChannels: [0, 1],
      intensity: 0.82,
      durationMult: 0.95,
      visualPhase: 'psi',
      detail:
        psiThreshold <= 0.1
          ? 'PSI <= 0.10 fires constantly on harmless daily noise, causing on-call alert fatigue!'
          : 'PSI >= 0.20 flags statistically significant population shifts without noisy false positives.',
    },
    {
      index: 2,
      id: 'embed',
      label:
        driftMonitor === 2
          ? `Track Embedding Centroid Cosine Shift (Δ = ${embedShiftCos} · MTTD 0.5h!)`
          : 'No Embedding Monitor (Blind to Unstructured Text / Prompt Drift!)',
      codeLine: 3,
      archNodeId: 'embed',
      soundEvent: driftMonitor === 2 ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'embed',
      detail:
        driftMonitor === 2
          ? 'Monitoring mean embedding cosine distance & cluster density catches LLM prompt drift before ground-truth labels arrive!'
          : 'Tabular PSI alone misses semantic topic shifts in free-text queries and RAG inputs.',
    },
    {
      index: 3,
      id: 'trigger',
      label: retrainPolicy
        ? 'Trigger Closed-Loop Retrain / Prompt Update + Golden Eval Gate'
        : 'Wait for Fixed 90-Day Cron Retrain (Weeks of Degraded Accuracy!)',
      codeLine: 4,
      archNodeId: 'trigger',
      soundEvent: retrainPolicy && detected ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'trigger',
      detail: retrainPolicy
        ? 'Drift alerts kick off fresh data labeling, automated retraining, and blocking CI evaluation automatically.'
        : 'Calendar-only schedules leave broken models serving customers for weeks.',
    },
    {
      index: 4,
      id: 'retrain',
      label: `Drift Defense: ${statusLabel} (MTTD ${mttdHours}h · Acc ${recoveredAccPct}%)`,
      codeLine: 5,
      archNodeId: 'retrain',
      soundEvent: statusLabel === 'DRIFT GUARDED' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'retrain',
      detail: `MTTD = ${mttdHours}h · Live PSI = ${livePsi} · Embed Δ = ${embedShiftCos} · Acc = ${recoveredAccPct}%.`,
    },
  ];

  return {
    driftMonitor,
    retrainPolicy,
    psiThreshold,
    shiftSeverity,
    livePsi,
    embedShiftCos,
    detected,
    falseAlertRisk,
    mttdHours,
    recoveredAccPct,
    statusLabel,
    audioChannels: ['Live Stream', 'PSI / KS', 'Embed Shift', 'Retrain Loop', 'Acc Gate'],
    metrics: [
      { id: 'acc', label: 'Live Acc', value: `${recoveredAccPct}%` },
      { id: 'mttd', label: 'MTTD', value: `${mttdHours}h` },
      { id: 'psi', label: 'Live PSI', value: `${livePsi}` },
      { id: 'emb', label: 'Embed Δ', value: `${embedShiftCos}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const DRIFT_DETECTION_TOPIC = {
  id: 'drift-detection',
  groupId: 'production-mlops',
  wave: 3,
  accent: '#fb923c',
  codeLang: 'python',
  fallbackTitle: 'Data, Concept & Embedding Drift',
  fallbackSummary:
    'Watch a 3D live embedding cloud drift away from its training centroid: tune PSI thresholds (0.15–0.25), add embedding cosine monitors, and wire closed-loop retraining to cut MTTD from 30 days to 30 minutes.',
  params: [
    {
      id: 'driftMonitor',
      label: 'Drift Telemetry Stack',
      kind: 'enum',
      options: [
        { value: 0, label: 'None (Silent 30-Day Decay!)' },
        { value: 1, label: 'Tabular PSI / KS-Test Only' },
        { value: 2, label: 'PSI + Embedding Centroid Cosine' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'retrainPolicy',
      label: 'Remediation Loop',
      kind: 'enum',
      options: [
        { value: 0, label: 'Fixed 90-Day Cron (Too Late!)' },
        { value: 1, label: 'Drift-Triggered Closed-Loop + Eval' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'psiThreshold',
      label: 'PSI Alert Threshold',
      kind: 'range',
      min: 0.05,
      max: 0.5,
      step: 0.05,
      default: 0.2,
      tierDefaults: { basic: 0.2, intermediate: 0.2, advanced: 0.5 },
    },
    {
      id: 'shiftSeverity',
      label: 'Live Traffic Shift',
      kind: 'enum',
      options: [
        { value: 0, label: 'Mild Seasonal Shift' },
        { value: 1, label: 'Severe Concept + Prompt Shift' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Closed-Loop Drift Observatory: Tabular PSI + Embedding Centroid Shift → Automated Retrain + Eval',
    nodes: [
      { id: 'stream', label: 'Live Inference Stream', role: 'Captures features, prompts & embeddings', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'psi', label: 'Tabular PSI / KS', role: 'Flags feature distribution shifts at 0.20', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'embed', label: 'Embedding Centroid', role: 'Detects unstructured prompt drift in 0.5h', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'trigger', label: 'Closed-Loop Trigger', role: 'Launches fresh curation & retrain pipeline', pos: [1.4, -0.35, 0.2], accent: '#fb923c' },
      { id: 'retrain', label: '95% Guarded Model', role: '0.5h MTTD · Zero silent model decay', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['stream', 'psi'],
      ['psi', 'embed'],
      ['embed', 'trigger'],
      ['trigger', 'retrain'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Models silently decay when production inputs drift away from training distributions. Pairing tabular PSI/KS tests with embedding centroid cosine shift catches drift in 30 minutes before labels even arrive.',
      codeLines: [
        '# Tabular PSI + Embedding Centroid Cosine Drift Observatory',
        'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, train_bins))',
        'cos_shift = 1.0 - cosine_sim(live_embed_centroid, ref_embed_centroid)',
        'if psi >= 0.20 or cos_shift >= 0.18:',
        '    trigger_retrain_and_eval_pipeline(window="last_7d")',
        '# Cuts Mean-Time-To-Detect from 720h -> 0.5h and sustains 95% accuracy!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do modern AI systems monitor embedding centroid shifts alongside tabular PSI/KS tests instead of waiting for user complaints?',
        choices: [
          {
            id: 'psi_embed',
            label: 'PSI catches structured feature drift while embedding shifts detect unstructured prompt/topic drift within minutes — long before ground-truth labels arrive',
          },
          {
            id: 'wait_tickets',
            label: 'Waiting 30 days for customer support tickets is the fastest way to catch silent model decay',
          },
          {
            id: 'random_retrain',
            label: 'Retraining blindly on unverified data every hour without drift signals prevents concept drift',
          },
        ],
        correctChoiceId: 'psi_embed',
        successFeedback: 'Spot on! Dual PSI + embedding shift telemetry detects live degradation in 30 minutes!',
        hintFeedback: 'Compare None (720h MTTD, 54% Acc!) vs PSI + Embedding Centroid Cosine (0.5h MTTD, 95% Acc)!',
      },
    },
    intermediate: {
      summary:
        'With zero monitoring and a 90-day cron, severe concept shift decays accuracy to 54% for 720 hours! Enable drift monitoring + Closed-Loop Remediation for MTTD <= 8h and Live Acc >= 85%.',
      codeLines: [
        '# Replace Silent 30-Day Decay with Drift-Triggered Retraining',
        'monitor = DriftMonitor(psi_thresh=0.20, embed_cos_thresh=0.18)',
        'if monitor.check(live_batch): trigger_closed_loop_retrain()',
        'assert mttd_hours <= 8.0 and live_acc_pct >= 85',
        '# Eliminates multi-week silent accuracy collapses!',
        'print(f"MTTD={mttd_hours}h, LiveAcc={live_acc_pct}%")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop Silent Decay: Model dropped to 54% for 720h! Enable drift telemetry + closed-loop retraining for MTTD <= 8h and Live Acc >= 85%.',
        check: (params, sim) => sim.detected && sim.mttdHours <= 8 && sim.recoveredAccPct >= 85,
        successFeedback: 'Silent decay halted! Drift-triggered remediation cut MTTD under 6h and restored accuracy.',
        hintFeedback: 'Enable PSI or PSI + Embedding Monitor and set Remediation Loop to Drift-Triggered Closed-Loop.',
      },
    },
    advanced: {
      summary:
        'A loose PSI threshold (0.50) with tabular-only monitoring and a 90-day cron misses a 0.34 PSI / 0.28 embedding shift completely (54% Acc)! Upgrade to PSI + Embedding Cosine, threshold 0.15–0.25, and Closed-Loop Retrain for DRIFT GUARDED.',
      codeLines: [
        '# Staff Zero-Blindspot Drift Defense (0.5h MTTD · 95% Acc · No Fatigue)',
        'cfg = DriftConfig(tabular_psi=0.20, embed_cos=0.18, auto_retrain=True)',
        'assert 0.15 <= cfg.tabular_psi <= 0.25  # Avoids <=0.10 alert fatigue!',
        'assert mttd_hours <= 1.0 and recovered_acc_pct >= 94',
        '# 0.5h MTTD · 95% Live Accuracy · DRIFT GUARDED!',
        'assert status == "DRIFT GUARDED"',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Drift Observatory: Fix blind 0.50 threshold & 90-day cron to DRIFT GUARDED (MTTD <= 1h, Live Acc >= 94%)!',
        check: (params, sim) =>
          sim.statusLabel === 'DRIFT GUARDED' && sim.mttdHours <= 1 && sim.recoveredAccPct >= 94,
        successFeedback: 'Drift defense mastered! PSI (0.15–0.25) + Embedding Centroid + Closed-Loop Retrain hit 0.5h MTTD & 95% Acc!',
        hintFeedback: 'Select PSI + Embedding Centroid Cosine, Closed-Loop Retrain, and tune PSI Threshold to 0.15–0.25.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'import math\ntrain_p = [0.5, 0.3, 0.2]\nlive_p  = [0.2, 0.3, 0.5]',
    runnableCode: `psi = sum((l - t) * math.log(l / t) for l, t in zip(live_p, train_p))
print(f"Live PSI={psi:.3f} (alert={psi >= 0.20})")`,
    expectedCheck: 'alert=True',
  },
  simulate: simulateDriftDetection,
};
