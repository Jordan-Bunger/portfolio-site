/**
 * Wave 2 · Group 7 · Topic 4: ROC / PR Curves & Thresholds
 * (`optimization-evaluation/roc-pr-threshold-tradeoffs`)
 * Pure-JS deterministic simulator comparing ROC-AUC vs PR-AUC under 1% rare-event
 * imbalance, threshold operating points, and asymmetric False-Negative cost matrices.
 */

export function simulateRocPrThresholds(rawParams = {}, tier = 'basic') {
  const posRatePct = Math.max(1, Math.min(50, Math.round(Number(rawParams.posRatePct ?? 1))));
  const threshold = Math.max(0.1, Math.min(0.9, Number(rawParams.threshold ?? 0.3)));
  const fnCostMult = Math.max(1, Math.min(20, Math.round(Number(rawParams.fnCostMult ?? 10))));
  const classWeightOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.classWeightOn ?? 1))));

  // Base classifier quality (100,000 events)
  const totalN = 100000;
  const posCount = Math.round((totalN * posRatePct) / 100);
  const negCount = totalN - posCount;

  // Higher classWeightOn boosts minority separation (PR-AUC rises cleanly!)
  const sep = classWeightOn === 1 ? 2.55 : 1.85;
  const z = (threshold - 0.45) * 4.2;
  const recall = Number(Math.max(0.18, Math.min(0.97, 1 / (1 + Math.exp(z - sep * 0.62)))).toFixed(2));
  const fpr = Number(Math.max(0.001, Math.min(0.45, 1 / (1 + Math.exp(z + sep * 2.25)))).toFixed(4));

  const tp = Math.round(posCount * recall);
  const fn = posCount - tp;
  const fp = Math.round(negCount * fpr);
  const precision = Number((tp / Math.max(1, tp + fp)).toFixed(2));

  // ROC-AUC stays deceptively high even when rare-event precision collapses!
  const rocAuc = Number((classWeightOn === 1 ? 0.96 : 0.93).toFixed(2));
  const prAuc = Number(
    Math.min(0.95, Math.max(0.22, (posRatePct <= 2 ? (classWeightOn ? 0.81 : 0.46) : 0.91))).toFixed(2)
  );

  // Expected business cost ($ per 100k transactions): FP costs $15 review, FN costs $15 * fnCostMult fraud loss!
  const fpUnitCost = 15;
  const fnUnitCost = fpUnitCost * fnCostMult;
  const totalCostK = Number(((fp * fpUnitCost + fn * fnUnitCost) / 1000).toFixed(1));

  const costOptimal =
    (posRatePct <= 2 && fnCostMult >= 10 && totalCostK <= 42 && recall >= 0.84 && prAuc >= 0.78) ||
    (posRatePct > 2 && totalCostK <= 65 && recall >= 0.8);

  const statusLabel = costOptimal ? 'COST OPTIMAL' : precision < 0.2 ? 'ALARM FLOOD!' : recall < 0.65 ? 'MISSED FRAUD!' : 'SUBOPTIMAL';

  const steps = [
    {
      index: 0,
      id: 'class-prior',
      label: `Dataset Base Rate: ${posRatePct}% Positives (${posCount.toLocaleString()} / 100k)`,
      codeLine: 1,
      archNodeId: 'prior',
      soundEvent: posRatePct <= 2 ? 'transform' : 'scan',
      activeChannels: [0],
      intensity: 0.68,
      durationMult: 0.9,
      visualPhase: 'prior',
      detail:
        posRatePct <= 2
          ? `Severe ${100 - posRatePct}:${posRatePct} imbalance! True Negatives dominate FPR denominators.`
          : 'Balanced positive/negative class distribution.',
    },
    {
      index: 1,
      id: 'roc-trap',
      label: `ROC-AUC = ${rocAuc} vs PR-AUC = ${prAuc}`,
      codeLine: 2,
      archNodeId: 'curves',
      soundEvent: rocAuc - prAuc > 0.3 ? 'spill' : 'transform',
      activeChannels: rocAuc - prAuc > 0.3 ? [0, 1, 4] : [0, 1],
      intensity: rocAuc - prAuc > 0.3 ? 0.9 : 0.78,
      durationMult: 1.0,
      visualPhase: 'curves',
      detail:
        rocAuc - prAuc > 0.3
          ? `ROC ILLUSION: ROC-AUC looks great (${rocAuc}) while PR-AUC (${prAuc}) exposes massive false positives!`
          : `Strong minority ranking reflected honestly by PR-AUC = ${prAuc}.`,
    },
    {
      index: 2,
      id: 'set-threshold',
      label: `Operating Point τ = ${threshold.toFixed(2)} → Prec ${(precision * 100).toFixed(0)}% · Rec ${(recall * 100).toFixed(0)}%`,
      codeLine: 3,
      archNodeId: 'thresh',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'threshold',
      detail: `TP=${tp} · FP=${fp} (FPR ${(fpr * 100).toFixed(2)}%) · Missed FN=${fn}.`,
    },
    {
      index: 3,
      id: 'cost-matrix',
      label: `Asymmetric Cost (${fnCostMult}× FN) → $${totalCostK}k Expected Loss`,
      codeLine: 4,
      archNodeId: 'cost',
      soundEvent: costOptimal ? 'join' : 'spill',
      activeChannels: costOptimal ? [2, 3] : [2, 4],
      intensity: costOptimal ? 0.82 : 0.92,
      durationMult: 1.0,
      visualPhase: 'cost',
      detail: `Optimal Bayes threshold shifts lower when missing a fraud costs ${fnCostMult}× more than an alert review.`,
    },
    {
      index: 4,
      id: 'emit-rocpr',
      label: `PR-AUC ${prAuc} · Cost $${totalCostK}k (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: costOptimal ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Precision ${(precision * 100).toFixed(0)}% · Recall ${(recall * 100).toFixed(0)}% · Status: ${statusLabel}.`,
    },
  ];

  return {
    posRatePct,
    threshold,
    fnCostMult,
    classWeightOn,
    recall,
    fpr,
    precision,
    rocAuc,
    prAuc,
    tp,
    fp,
    fn,
    totalCostK,
    costOptimal,
    statusLabel,
    audioChannels: ['Base Prior', 'ROC vs PR', 'Threshold τ', 'Cost Matrix', 'Biz Loss'],
    metrics: [
      { id: 'roc', label: 'ROC / PR', value: `${rocAuc} / ${prAuc}` },
      { id: 'prec', label: 'Precision', value: `${Math.round(precision * 100)}%` },
      { id: 'rec', label: 'Recall', value: `${Math.round(recall * 100)}%` },
      { id: 'cost', label: 'Biz Cost', value: `$${totalCostK}k` },
      { id: 'stat', label: 'Operating', value: statusLabel },
    ],
    steps,
  };
}

export const ROC_PR_TOPIC = {
  id: 'roc-pr-threshold-tradeoffs',
  groupId: 'optimization-evaluation',
  wave: 2,
  accent: '#a78bfa',
  codeLang: 'python',
  fallbackTitle: 'ROC / PR Curves & Thresholds',
  fallbackSummary:
    'Contrast 3D ROC vs. Precision–Recall ribbons under 1% rare-event imbalance, expose the ROC-AUC illusion, and slide threshold τ to minimize asymmetric business cost.',
  params: [
    {
      id: 'classWeightOn',
      label: 'Minority Objective',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unweighted Loss (Weak PR)' },
        { value: 1, label: 'Cost-Weighted / PR-Tuned' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'threshold',
      label: 'Decision Threshold τ',
      kind: 'range',
      min: 0.1,
      max: 0.9,
      step: 0.05,
      default: 0.3,
      tierDefaults: { basic: 0.3, intermediate: 0.8, advanced: 0.85 },
    },
    {
      id: 'posRatePct',
      label: 'Positive Base Rate %',
      kind: 'range',
      min: 1,
      max: 50,
      step: 1,
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
    {
      id: 'fnCostMult',
      label: 'Missed-Fraud Cost (×FP)',
      kind: 'range',
      min: 1,
      max: 20,
      step: 1,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 10, advanced: 18 },
    },
  ],
  architecture: {
    title: 'Imbalanced Ranking Evaluation (PR-AUC) & Cost-Sensitive Operating Point',
    nodes: [
      { id: 'prior', label: '1% Rare Class Prior', role: '99:1 negative skew dominates FPR', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'curves', label: 'ROC vs PR Curves', role: 'PR-AUC drops True Negatives for honesty', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'thresh', label: 'Threshold τ Slider', role: 'Pick exact Precision / Recall point', pos: [0, -0.2, 0], accent: '#fbbf24' },
      { id: 'cost', label: 'Cost Matrix Engine', role: 'Minimize FP·c_FP + FN·c_FN directly', pos: [1.35, 0.15, -0.4], accent: '#fb7185' },
      { id: 'eval', label: 'Business Decision', role: 'Deploy cost-optimal alert policy', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['prior', 'curves'],
      ['curves', 'thresh'],
      ['thresh', 'cost'],
      ['cost', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Under 1% rare fraud or medical anomalies, ROC-AUC looks deceptively high because 99% True Negatives hide false alarms. Always evaluate imbalanced models with PR-AUC and choose τ via business cost.',
      codeLines: [
        '# Evaluate rare-event classifiers with PR-AUC + explicit cost matrix',
        'from sklearn.metrics import average_precision_score, precision_recall_curve',
        'pr_auc = average_precision_score(y_val, probs)',
        'prec, rec, thresh = precision_recall_curve(y_val, probs)',
        'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
        'print(f"PR-AUC={pr_auc:.2f}, Cost-Optimal tau={best_tau:.2f}")',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'On a 1% fraud dataset, a model boasts ROC-AUC = 0.93 yet triggers 9 false alarms for every 1 real fraud. Why did ROC-AUC look so flattering?',
        choices: [
          { id: 'tn_dom', label: 'Because 99% of rows are negatives, even a tiny 1% False Positive Rate floods alerts while barely budging ROC; PR curves omit True Negatives and expose the precision drop' },
          { id: 'bug', label: 'ROC-AUC cannot be computed when positive rate is below 5%' },
          { id: 'thresh', label: 'ROC-AUC only measures accuracy at threshold 0.50' },
        ],
        correctChoiceId: 'tn_dom',
        successFeedback: 'Spot on! Whenever positives are rare, PR-AUC (Average Precision) tells the honest truth that ROC-AUC hides.',
        hintFeedback: 'Compare ROC / PR with Unweighted Loss at 1% Base Rate: ROC = 0.93 while PR = 0.46!',
      },
    },
    intermediate: {
      summary:
        'A high threshold (τ = 0.80) on 1% fraud catches almost no frauds, causing massive missed-fraud losses. Enable Cost-Weighted training and lower τ to balance recall and review volume.',
      codeLines: [
        '# Train cost-weighted model & sweep threshold for minimum expected loss',
        'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
        'probs = clf.predict_proba(X_val)[:, 1]',
        'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
        'tau_opt = grid[int(np.argmin(costs))]',
        'print("Optimal operating threshold:", tau_opt)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop Missed Fraud Losses: At 1% Base Rate & 10× FN Cost, τ = 0.80 misses most fraud! Achieve PR-AUC >= 0.78, Recall >= 85%, and Biz Cost <= $42k.',
        check: (params, sim) =>
          sim.posRatePct <= 2 && sim.fnCostMult >= 10 && sim.prAuc >= 0.78 && sim.recall >= 0.85 && sim.totalCostK <= 42,
        successFeedback: 'Operating point nailed! Cost-Weighted training + calibrated τ slashed business loss while boosting recall past 85%.',
        hintFeedback: 'Keep 1% Base Rate & 10× FN Cost; enable Cost-Weighted / PR-Tuned and slide Threshold τ down to 0.25–0.40.',
      },
    },
    advanced: {
      summary:
        'When missing a high-value fraud costs 18× more than an alert review, the Bayes-optimal threshold drops even further—combining strong PR-AUC separation with low-τ recall protection.',
      codeLines: [
        '# Bayes-optimal decision rule: flag when P(fraud|x) >= c_FP / (c_FP + c_FN)',
        'c_fp, c_fn = 15.0, 15.0 * 18.0',
        'bayes_tau = c_fp / (c_fp + c_fn)  # shifts well below 0.50!',
        'flags = (calibrated_probs >= bayes_tau).astype(int)',
        'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
        '# Pair with probability calibration so Bayes τ is exact!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Fraud Operating Point: Under 1% Base Rate & >= 18× FN Cost, reach Operating = COST OPTIMAL (PR-AUC >= 0.78, Recall >= 88%, Biz Cost <= $42k)!',
        check: (params, sim) =>
          sim.posRatePct <= 2 &&
          sim.fnCostMult >= 18 &&
          sim.prAuc >= 0.78 &&
          sim.recall >= 0.88 &&
          sim.totalCostK <= 42 &&
          sim.statusLabel === 'COST OPTIMAL',
        successFeedback: 'Bayes-optimal fraud policy! Strong PR-AUC + cost-aware threshold captured >= 88% of fraud at minimum total cost.',
        hintFeedback: 'Keep 1% Base Rate & >= 18× FN Cost; enable Cost-Weighted / PR-Tuned and set Threshold τ around 0.20–0.35.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `c_fp = 15.0; c_fn = 270.0`,
    runnableCode: `bayes_tau = round(c_fp / (c_fp + c_fn), 4)
print({'fp_cost': c_fp, 'fn_cost': c_fn, 'bayes_optimal_threshold': bayes_tau})`,
    expectedCheck: 'bayes_optimal_threshold',
  },
  simulate: simulateRocPrThresholds,
};
