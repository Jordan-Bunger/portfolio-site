/**
 * Wave 2 · Group 6 · Topic 1: Linear & Logistic Regression
 * (`classical-ml/linear-logistic-geometry`)
 * Pure-JS deterministic simulator for OLS orthogonal projection, sigmoid log-odds
 * decision hyperplanes, feature scaling conditioning, outliers, and threshold F1.
 */

const MODEL_TYPES = [
  'OLS Linear Regression',
  'Huber Robust Linear',
  'Logistic Sigmoid (MLE)',
];

export function simulateLinearLogistic(rawParams = {}, tier = 'basic') {
  const modelType = Math.max(0, Math.min(2, Math.round(Number(rawParams.modelType ?? 2))));
  const featureScaled = Math.max(0, Math.min(1, Math.round(Number(rawParams.featureScaled ?? 1))));
  const outlierPct = Math.max(0, Math.min(20, Math.round(Number(rawParams.outlierPct ?? 5))));
  const threshold = Math.max(0.2, Math.min(0.8, Number(rawParams.threshold ?? 0.5)));

  // Condition number of X^T X explodes when features span 1e4x unscaled ranges
  const conditionNum = featureScaled === 1 ? 4.2 : 18500;
  const wellConditioned = featureScaled === 1;

  // OLS gets dragged severely by outliers and outputs invalid probabilities outside [0,1]
  const invalidProbs = modelType === 0;
  const outlierDrag = modelType === 0 ? outlierPct * 0.042 : modelType === 1 ? outlierPct * 0.009 : outlierPct * 0.007;
  const scalePenalty = featureScaled === 1 ? 0 : 0.24;

  // Log-loss / error metric & F1 response to threshold (optimal around 0.45-0.55 for balanced/skewed boundary)
  const threshDist = Math.abs(threshold - 0.5);
  const logLoss = Number(
    Math.min(1.65, Math.max(0.14, (modelType === 0 ? 0.58 : modelType === 1 ? 0.34 : 0.21) + outlierDrag + scalePenalty + threshDist * 0.35)).toFixed(2)
  );
  const f1Score = Number(
    Math.max(0.32, Math.min(0.96, (modelType === 2 ? 0.93 : modelType === 1 ? 0.84 : 0.67) - outlierDrag * 0.55 - scalePenalty * 0.65 - threshDist * 0.52)).toFixed(2)
  );

  const converged = wellConditioned && logLoss <= 0.35 && !invalidProbs;
  const statusLabel = converged ? 'CONVERGED' : invalidProbs ? 'UNBOUNDED!' : 'ILL-COND';

  const steps = [
    {
      index: 0,
      id: 'scale-design',
      label: featureScaled
        ? 'Standardize Features (z-score · κ = 4.2)'
        : 'Raw Unscaled Features (1e4× Skew · κ = 18,500!)',
      codeLine: 1,
      archNodeId: 'scaler',
      soundEvent: wellConditioned ? 'scan' : 'spill',
      activeChannels: wellConditioned ? [0] : [0, 4],
      intensity: wellConditioned ? 0.66 : 0.92,
      durationMult: 0.9,
      visualPhase: 'scale',
      detail: wellConditioned
        ? 'Zero-mean unit-variance scaling makes loss contours spherical for rapid convergence.'
        : 'Extreme feature magnitude mismatch stretches loss valleys into narrow ravines!',
    },
    {
      index: 1,
      id: 'linear-score',
      label: `Compute Linear Projection z = wᵀx + b (${outlierPct}% Outliers)`,
      codeLine: 2,
      archNodeId: 'proj',
      soundEvent: modelType === 0 && outlierPct >= 10 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'project',
      detail:
        modelType === 0
          ? `OLS minimizes squared residuals Σ(y − ŷ)² — ${outlierPct}% outliers exert quadratic leverage!`
          : 'Linear score z computes signed orthogonal distance to the separating hyperplane.',
    },
    {
      index: 2,
      id: 'link-activation',
      label:
        modelType === 2
          ? 'Apply Sigmoid σ(z) = 1 / (1 + e⁻ᶻ) → (0, 1)'
          : modelType === 1
            ? 'Huber Loss Bounds Outlier Gradient Linearly'
            : 'NO Sigmoid: Linear Predictions Escape [0, 1]!',
      codeLine: 3,
      archNodeId: 'sigmoid',
      soundEvent: invalidProbs ? 'spill' : 'index',
      activeChannels: invalidProbs ? [1, 2, 4] : [1, 2],
      intensity: invalidProbs ? 0.94 : 0.82,
      durationMult: 1.0,
      visualPhase: 'link',
      detail:
        modelType === 2
          ? 'Sigmoid maps log-odds smoothly into calibrated probabilities optimized via cross-entropy MLE.'
          : modelType === 1
            ? 'Huber loss switches from quadratic to linear beyond δ, resisting outlier tilt.'
            : 'Linear outputs shoot to -0.4 or +1.7 — meaningless as class probabilities!',
    },
    {
      index: 3,
      id: 'decision-boundary',
      label: `Threshold τ = ${threshold.toFixed(2)} → F1 = ${f1Score.toFixed(2)}`,
      codeLine: 4,
      archNodeId: 'boundary',
      soundEvent: f1Score >= 0.85 ? 'join' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'boundary',
      detail: `Hyperplane wᵀx + b = logit(${threshold.toFixed(2)}) separates positive vs negative classes.`,
    },
    {
      index: 4,
      id: 'emit-eval',
      label: `Log-Loss ${logLoss} · F1 ${f1Score} (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: converged ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Model: ${MODEL_TYPES[modelType]} · Condition κ=${conditionNum} · Status: ${statusLabel}.`,
    },
  ];

  return {
    modelType,
    modelName: MODEL_TYPES[modelType],
    featureScaled,
    outlierPct,
    threshold,
    conditionNum,
    wellConditioned,
    invalidProbs,
    logLoss,
    f1Score,
    converged,
    statusLabel,
    audioChannels: ['Feature Scale', 'Dot Projection', 'Sigmoid MLE', 'Hyperplane', 'Loss Eval'],
    metrics: [
      { id: 'cond', label: 'Cond κ', value: wellConditioned ? '4.2 (WELL)' : '18.5k!' },
      { id: 'probs', label: 'Bounds', value: invalidProbs ? 'OUT [0,1]!' : 'VALID (0,1)' },
      { id: 'loss', label: 'Log-Loss', value: String(logLoss) },
      { id: 'f1', label: 'F1 Score', value: String(f1Score) },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const LINEAR_LOGISTIC_TOPIC = {
  id: 'linear-logistic-geometry',
  groupId: 'classical-ml',
  wave: 2,
  accent: '#818cf8',
  codeLang: 'python',
  fallbackTitle: 'Linear & Logistic Regression',
  fallbackSummary:
    'Explore OLS orthogonal projection vs. Logistic Sigmoid log-odds hyperplanes in 3D, feel how unscaled features blow up condition number κ, and tune decision thresholds.',
  params: [
    {
      id: 'modelType',
      label: 'Model Family',
      kind: 'enum',
      options: [
        { value: 0, label: 'OLS Linear (Unbounded!)' },
        { value: 1, label: 'Huber Robust Linear' },
        { value: 2, label: 'Logistic Sigmoid (MLE)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'featureScaled',
      label: 'Feature Scaling',
      kind: 'enum',
      options: [
        { value: 0, label: 'Raw Unscaled (1e4× Skew)' },
        { value: 1, label: 'StandardScaler (z-score)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'outlierPct',
      label: 'Outlier %',
      kind: 'range',
      min: 0,
      max: 20,
      step: 5,
      default: 5,
      tierDefaults: { basic: 5, intermediate: 10, advanced: 15 },
    },
    {
      id: 'threshold',
      label: 'Decision Threshold τ',
      kind: 'range',
      min: 0.2,
      max: 0.8,
      step: 0.1,
      default: 0.5,
      tierDefaults: { basic: 0.5, intermediate: 0.5, advanced: 0.8 },
    },
  ],
  architecture: {
    title: 'Standardized Feature Pipeline → Linear Projection → Sigmoid MLE Classifier',
    nodes: [
      { id: 'scaler', label: 'StandardScaler', role: 'Zero-mean unit-variance conditioning', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'proj', label: 'Linear Projection', role: 'Signed margin z = wᵀx + b', pos: [-1.3, 0.1, 0.45], accent: '#818cf8' },
      { id: 'sigmoid', label: 'Sigmoid Link σ(z)', role: 'Map log-odds into valid (0, 1) probs', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'boundary', label: 'Threshold Plane τ', role: 'Trade off precision vs recall', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Cross-Entropy MLE', role: 'Convex global minimum convergence', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['scaler', 'proj'],
      ['proj', 'sigmoid'],
      ['sigmoid', 'boundary'],
      ['boundary', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'OLS Linear Regression projects y orthogonally onto the column space of X. For binary classification, wrapping the linear score in a Sigmoid σ(wᵀx + b) yields calibrated log-odds probabilities.',
      codeLines: [
        '# Standardized Logistic Regression Pipeline (scikit-learn)',
        'from sklearn.pipeline import make_pipeline',
        'from sklearn.preprocessing import StandardScaler',
        'from sklearn.linear_model import LogisticRegression',
        'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
        'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is OLS Linear Regression a poor choice for binary classification (y ∈ {0, 1}) compared to Logistic Regression?',
        choices: [
          { id: 'unbounded', label: 'OLS predictions escape [0, 1] and extreme positive outliers tilt the squared-error line, shifting the decision boundary' },
          { id: 'nonconvex', label: 'OLS is non-convex whereas Logistic Regression has no global minimum' },
          { id: 'slow', label: 'OLS cannot accept numerical features without one-hot encoding' },
        ],
        correctChoiceId: 'unbounded',
        successFeedback: 'Spot on! Logistic Regression bounds outputs to (0, 1) via sigmoid and minimizes convex binary cross-entropy so far-correct points never tilt the boundary.',
        hintFeedback: 'Switch Model Family to OLS Linear and watch Bounds turn OUT [0,1]! while Log-Loss spikes.',
      },
    },
    intermediate: {
      summary:
        'When features span 1e4× different magnitudes (e.g. age vs annual income), the Hessian condition number κ explodes to 18,500—stalling gradient optimization. Always fit StandardScaler inside the pipeline.',
      codeLines: [
        '# Fit scaler STRICTLY on training fold to prevent leakage',
        'scaler = StandardScaler().fit(X_train)',
        'X_tr_z = scaler.transform(X_train)  # κ drops from 18,500 -> 4.2!',
        'model = LogisticRegression(solver="lbfgs", max_iter=500)',
        'model.fit(X_tr_z, y_train)',
        'print("Converged log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Ill-Conditioned Classifier: Raw Unscaled OLS under 10% outliers produced OUT [0,1]! and κ = 18.5k. Achieve Status = CONVERGED, Cond κ = WELL, and Log-Loss <= 0.35.',
        check: (params, sim) =>
          sim.outlierPct >= 10 && sim.wellConditioned && !sim.invalidProbs && sim.logLoss <= 0.35 && sim.converged,
        successFeedback: 'Clean convergence! StandardScaler tamed κ to 4.2 and Logistic Sigmoid bounded probabilities with low cross-entropy.',
        hintFeedback: 'Keep Outlier % >= 10; switch to Logistic Sigmoid (MLE) and enable StandardScaler (z-score).',
      },
    },
    advanced: {
      summary:
        'Even a well-conditioned Logistic model fails in production if its decision threshold τ is miscalibrated (e.g. τ = 0.80 misses positives). Tune scaling, MLE link, and τ jointly for F1 and calibration.',
      codeLines: [
        '# Tune decision threshold τ on validation precision-recall curve',
        'probs = clf.predict_proba(X_val)[:, 1]',
        'best_t = max(np.linspace(0.2, 0.8, 13),',
        '             key=lambda t: f1_score(y_val, probs >= t))',
        'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
        'print(f"Optimal tau={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Classifier Tuning: With 15% Outliers, fix raw OLS + bad τ = 0.80 to hit Status = CONVERGED, Log-Loss <= 0.35, and F1 Score >= 0.82!',
        check: (params, sim) =>
          sim.outlierPct >= 15 &&
          sim.modelType === 2 &&
          sim.wellConditioned &&
          sim.logLoss <= 0.35 &&
          sim.f1Score >= 0.82 &&
          sim.converged,
        successFeedback: 'Production-grade classifier! StandardScaler + Logistic Sigmoid + calibrated τ = 0.50 hit top F1 and low log-loss even at 15% outliers.',
        hintFeedback: 'Keep Outlier % >= 15; select Logistic Sigmoid (MLE), StandardScaler, and tune Threshold τ near 0.50.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; zs = [-2.0, -0.5, 0.0, 0.8, 2.5]`,
    runnableCode: `probs = [round(1 / (1 + math.exp(-z)), 3) for z in zs]
print({'logits': zs, 'sigmoid_probs': probs})`,
    expectedCheck: 'sigmoid_probs',
  },
  simulate: simulateLinearLogistic,
};
