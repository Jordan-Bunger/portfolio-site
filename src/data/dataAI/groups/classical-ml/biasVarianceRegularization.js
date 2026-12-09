/**
 * Wave 2 · Group 6 · Topic 5: Bias–Variance & L1/L2 Regularization
 * (`classical-ml/bias-variance-regularization`)
 * Pure-JS deterministic simulator for E[(y - f̂)^2] = Bias^2 + Variance + Noise,
 * L2 Ridge spherical shrinkage vs L1 Lasso diamond corner sparsity.
 */

const REG_TYPES = ['None (Unregularized)', 'L2 Ridge (λ‖w‖₂²)', 'L1 Lasso (λ‖w‖₁)'];

export function simulateBiasVariance(rawParams = {}, tier = 'basic') {
  const regType = Math.max(0, Math.min(2, Math.round(Number(rawParams.regType ?? 2))));
  const polyDegree = Math.max(1, Math.min(9, Math.round(Number(rawParams.polyDegree ?? 4))));
  const lambdaVal = Math.max(0, Math.min(10, Math.round(Number(rawParams.lambdaVal ?? 3))));
  const noiseFeatures = Math.max(0, Math.min(20, Math.round(Number(rawParams.noiseFeatures ?? 12))));

  const effLambda = regType === 0 ? 0 : lambdaVal;
  const irreducibleNoise = 0.04;

  // Bias^2 shrinks with polynomial degree, rises gently with excessive regularization
  const biasSq = Number(
    Math.min(0.65, Math.max(0.02, 0.30 / Math.pow(polyDegree, 1.15) + effLambda * 0.009)).toFixed(3)
  );

  // Variance grows rapidly with degree & irrelevant noise features; L1 prunes noise features cleanly!
  const rawVar = 0.018 * Math.pow(polyDegree, 1.65) + noiseFeatures * (regType === 2 && effLambda >= 2 ? 0.0025 : 0.0085);
  const regDamping = 1 / (1 + effLambda * (regType === 2 ? 0.62 : 0.48));
  const variance = Number(Math.min(0.95, Math.max(0.02, rawVar * regDamping)).toFixed(3));

  const totalMse = Number((biasSq + variance + irreducibleNoise).toFixed(3));

  // Only L1 Lasso diamond geometry hits coordinate axes to zero out irrelevant weights!
  const sparsityPct =
    regType === 2 && effLambda > 0
      ? Math.min(92, Math.round(28 + effLambda * 9 + (noiseFeatures / 20) * 20))
      : 0;

  const fitStatus =
    variance > 0.25
      ? 'HIGH VARIANCE'
      : biasSq > 0.2
        ? 'HIGH BIAS'
        : regType === 2 && sparsityPct >= 60 && totalMse <= 0.21
          ? 'SPARSE OPTIMAL'
          : totalMse <= 0.24
            ? 'BALANCED FIT'
            : 'TUNING';

  const steps = [
    {
      index: 0,
      id: 'poly-expand',
      label: `Expand Feature Space: Degree ${polyDegree} + ${noiseFeatures} Noise Cols`,
      codeLine: 1,
      archNodeId: 'features',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.68,
      durationMult: 0.9,
      visualPhase: 'expand',
      detail: `Model capacity = degree ${polyDegree} polynomial plus ${noiseFeatures} irrelevant nuisance features.`,
    },
    {
      index: 1,
      id: 'constraint-geom',
      label:
        regType === 2
          ? `L1 Lasso Diamond Constraint (λ=${effLambda} → ${sparsityPct}% Zeros!)`
          : regType === 1
            ? `L2 Ridge Sphere Constraint (λ=${effLambda} · Smooth Shrinkage)`
            : 'Unconstrained OLS Loss Surface (λ = 0)',
      codeLine: 2,
      archNodeId: 'penalty',
      soundEvent: regType === 0 && polyDegree >= 6 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'constraint',
      detail:
        regType === 2
          ? 'Elliptical MSE contours intersect the sharp corners of the L1 diamond on coordinate axes → exact w_j = 0!'
          : regType === 1
            ? 'Smooth L2 sphere shrinks all weights proportionally toward 0 without eliminating noisy features.'
            : 'Zero penalty allows huge oscillating polynomial weights.',
    },
    {
      index: 2,
      id: 'bias-component',
      label: `Bias² = ${biasSq} (${biasSq > 0.2 ? 'Underfitting!' : 'Expressive'})`,
      codeLine: 3,
      archNodeId: 'bias',
      soundEvent: biasSq > 0.2 ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'bias',
      detail:
        biasSq > 0.2
          ? 'Excessive shrinkage or degree-1 linearity fails to capture true signal curvature.'
          : 'Hypothesis space expresses the true underlying curve with low structural error.',
    },
    {
      index: 3,
      id: 'var-component',
      label: `Variance = ${variance} · Sparsity = ${sparsityPct}%`,
      codeLine: 4,
      archNodeId: 'variance',
      soundEvent: variance > 0.25 ? 'spill' : 'join',
      activeChannels: variance > 0.25 ? [1, 2, 4] : [2, 3],
      intensity: variance > 0.25 ? 0.94 : 0.82,
      durationMult: 1.0,
      visualPhase: 'variance',
      detail:
        variance > 0.25
          ? 'OVERFIT: Model violently chases training noise across samples!'
          : `Regularization damped sensitivity; ${sparsityPct}% of noisy weights collapsed to exact 0.`,
    },
    {
      index: 4,
      id: 'total-mse',
      label: `Test MSE = ${totalMse} (Bias² + Var + σ²) · ${fitStatus}`,
      codeLine: 5,
      archNodeId: 'mse',
      soundEvent: totalMse <= 0.24 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `${biasSq} + ${variance} + ${irreducibleNoise} = ${totalMse} · Status: ${fitStatus}.`,
    },
  ];

  return {
    regType,
    regName: REG_TYPES[regType],
    polyDegree,
    lambdaVal,
    effLambda,
    noiseFeatures,
    irreducibleNoise,
    biasSq,
    variance,
    totalMse,
    sparsityPct,
    fitStatus,
    audioChannels: ['Feature Basis', 'L1/L2 Ball', 'Bias² Term', 'Variance Term', 'Total MSE'],
    metrics: [
      { id: 'bias', label: 'Bias²', value: String(biasSq) },
      { id: 'var', label: 'Variance', value: String(variance) },
      { id: 'sparse', label: 'Zero Wts', value: `${sparsityPct}%` },
      { id: 'mse', label: 'Test MSE', value: String(totalMse) },
      { id: 'stat', label: 'Regime', value: fitStatus },
    ],
    steps,
  };
}

export const BIAS_VARIANCE_TOPIC = {
  id: 'bias-variance-regularization',
  groupId: 'classical-ml',
  wave: 2,
  accent: '#818cf8',
  codeLang: 'python',
  fallbackTitle: 'Bias–Variance & L1/L2 Regularization',
  fallbackSummary:
    'Inspect the 3D L1 Lasso Octahedron vs. L2 Ridge Sphere intersecting elliptical loss contours, decompose Test MSE into Bias² + Variance + σ², and drive noisy weights to exact zero.',
  params: [
    {
      id: 'regType',
      label: 'Regularizer',
      kind: 'enum',
      options: [
        { value: 0, label: 'None (Unregularized)' },
        { value: 1, label: 'L2 Ridge (Sphere)' },
        { value: 2, label: 'L1 Lasso (Diamond)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'polyDegree',
      label: 'Poly Degree',
      kind: 'range',
      min: 1,
      max: 9,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 9, advanced: 5 },
    },
    {
      id: 'lambdaVal',
      label: 'Penalty Strength λ',
      kind: 'range',
      min: 0,
      max: 10,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 0, advanced: 2 },
    },
    {
      id: 'noiseFeatures',
      label: 'Irrelevant Features',
      kind: 'range',
      min: 0,
      max: 20,
      step: 4,
      default: 12,
      tierDefaults: { basic: 12, intermediate: 8, advanced: 16 },
    },
  ],
  architecture: {
    title: 'Bias–Variance Generalization Decomposition & L1/L2 Norm Geometry',
    nodes: [
      { id: 'features', label: 'Polynomial Basis', role: 'Degree d + noisy nuisance features', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'penalty', label: 'L1 / L2 Norm Ball', role: 'Diamond corners vs smooth sphere', pos: [-1.3, 0.1, 0.45], accent: '#818cf8' },
      { id: 'bias', label: 'Bias² Estimator', role: 'Structural underfitting error', pos: [0, -0.2, 0], accent: '#fbbf24' },
      { id: 'variance', label: 'Variance Estimator', role: 'Sample-to-sample wiggle & noise', pos: [1.35, 0.15, -0.4], accent: '#fb7185' },
      { id: 'mse', label: 'Expected Test MSE', role: 'Bias² + Variance + σ² minimum', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['features', 'penalty'],
      ['penalty', 'bias'],
      ['penalty', 'variance'],
      ['bias', 'mse'],
      ['variance', 'mse'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Expected Test MSE splits cleanly into Bias² + Variance + Irreducible Noise σ². Regularization adds a small bias penalty to slash massive variance and improve unseen generalization.',
      codeLines: [
        '# Compare L2 Ridge (shrinkage) vs L1 Lasso (sparse feature selection)',
        'from sklearn.linear_model import Ridge, Lasso',
        'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # shrinks all weights',
        'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # exact zeros on noise!',
        'zero_pct = (lasso.coef_ == 0).mean() * 100',
        'print(f"Lasso zeroed {zero_pct:.0f}% of noisy coefficients")',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Geometrically, why does L1 (Lasso) drive irrelevant feature weights to EXACT zero while L2 (Ridge) only shrinks them close to zero?',
        choices: [
          { id: 'corners', label: 'The L1 constraint ball is a diamond/octahedron with sharp corners directly on the coordinate axes where w_j = 0' },
          { id: 'random', label: 'Lasso randomly drops 50% of weights before gradient descent begins' },
          { id: 'larger', label: 'L1 always uses a larger learning rate than L2' },
        ],
        correctChoiceId: 'corners',
        successFeedback: 'Spot on! Expanding elliptical MSE contours almost always kiss the pointy L1 diamond corners along coordinate axes first, producing exact sparsity.',
        hintFeedback: 'Switch Regularizer between L2 Ridge and L1 Lasso and watch Zero Wts jump from 0% to 67%!',
      },
    },
    intermediate: {
      summary:
        'An unregularized degree-9 polynomial achieves near-zero bias but explodes Variance into wild oscillations. Balance model degree and regularization λ to sit cleanly at the U-curve minimum.',
      codeLines: [
        '# Sweep alpha across cross-validation to hit the Bias-Variance sweet spot',
        'from sklearn.linear_model import RidgeCV',
        'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
        '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
        'model.fit(X_train, y_train)',
        'print("Balanced Test MSE:", mean_squared_error(y_val, model.predict(X_val)))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Tame Variance Explosion: Degree 9 with no regularization sent Variance skyrocketing! Regularize and tune complexity to hit Test MSE <= 0.24 and Variance <= 0.14.',
        check: (params, sim) => sim.totalMse <= 0.24 && sim.variance <= 0.14 && sim.fitStatus !== 'HIGH VARIANCE',
        successFeedback: 'Sweet spot achieved! Regularization collapsed variance while keeping Bias² comfortably low.',
        hintFeedback: 'Select L2 Ridge or L1 Lasso, raise λ >= 2, and lower Poly Degree to 3–5.',
      },
    },
    advanced: {
      summary:
        'When 16+ irrelevant nuisance features pollute a wide feature table, L2 Ridge keeps all noisy columns weakly active. Switch to L1 Lasso (or ElasticNet) to zero out >= 60% of noise and minimize Test MSE.',
      codeLines: [
        '# High-dimensional sparse recovery via LassoCV',
        'from sklearn.linear_model import LassoCV',
        'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
        'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
        'print(f"Kept {len(selected)}/{X_tr.shape[1]} signal features")',
        'print("Sparse Test MSE:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Sparse Recovery: With >= 16 Irrelevant Features, L2 Ridge leaves 0% zeros! Achieve Regime = SPARSE OPTIMAL (Zero Wts >= 60%, Test MSE <= 0.21)!',
        check: (params, sim) =>
          sim.noiseFeatures >= 16 &&
          sim.regType === 2 &&
          sim.sparsityPct >= 60 &&
          sim.totalMse <= 0.21 &&
          sim.fitStatus === 'SPARSE OPTIMAL',
        successFeedback: 'Sparse recovery mastery! L1 Lasso diamond geometry zeroed out the nuisance columns and minimized Test MSE.',
        hintFeedback: 'Keep Irrelevant Features >= 16; switch Regularizer to L1 Lasso (Diamond), set λ = 3–5 and Poly Degree = 3–4.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `bias_sq = 0.09; var = 0.08; sigma_sq = 0.04`,
    runnableCode: `mse = round(bias_sq + var + sigma_sq, 3)
print({'bias_sq': bias_sq, 'variance': var, 'noise': sigma_sq, 'expected_mse': mse})`,
    expectedCheck: 'expected_mse',
  },
  simulate: simulateBiasVariance,
};
