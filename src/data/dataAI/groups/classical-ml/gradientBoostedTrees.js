/**
 * Wave 2 · Group 6 · Topic 4: Gradient Boosted Trees (GBDT)
 * (`classical-ml/gradient-boosted-trees`)
 * Pure-JS deterministic simulator for sequential residual gradient descent,
 * shrinkage learning rate η, shallow trees, exact vs histogram splits & early stopping.
 */

const SPLIT_ALGOS = ['Exact Greedy Sort (Slow)', 'Histogram Binning (LightGBM/Hist)'];

export function simulateGbdt(rawParams = {}, tier = 'basic') {
  const learningRate = Math.max(0.05, Math.min(0.5, Number(rawParams.learningRate ?? 0.1)));
  const maxDepth = Math.max(2, Math.min(8, Math.round(Number(rawParams.maxDepth ?? 4))));
  const numRounds = Math.max(20, Math.min(200, Math.round(Number(rawParams.numRounds ?? 100))));
  const splitAlgo = Math.max(0, Math.min(1, Math.round(Number(rawParams.splitAlgo ?? 1))));
  const earlyStopping = Math.max(0, Math.min(1, Math.round(Number(rawParams.earlyStopping ?? 1))));

  // Effective boosting budget η * M; overshooting + deep trees memorize residuals unless early stopping halts
  const budget = learningRate * numRounds;
  const underfit = Math.max(0, 5.0 - budget) * 0.032;
  const rawOverfit = Math.max(0, budget - 14) * 0.008 + Math.max(0, maxDepth - 5) * 0.048 + (learningRate >= 0.3 ? 0.075 : 0);
  const effectiveOverfit = earlyStopping === 1 ? rawOverfit * 0.28 : rawOverfit;

  const valLoss = Number(Math.min(0.85, Math.max(0.15, 0.175 + underfit + effectiveOverfit)).toFixed(3));
  const trainSpeedX = splitAlgo === 1 ? Number((6.8 - maxDepth * 0.35).toFixed(1)) : Number(Math.max(0.5, 1.4 - maxDepth * 0.1).toFixed(1));
  const bestIter = earlyStopping === 1 ? Math.min(numRounds, Math.max(20, Math.round(12 / Math.max(0.05, learningRate)))) : numRounds;

  const gbdtStatus =
    valLoss <= 0.21 && trainSpeedX >= 4.5
      ? 'OPTIMAL GBDT'
      : valLoss <= 0.28
        ? 'SOLID FIT'
        : 'OVERFIT/SLOW';

  const steps = [
    {
      index: 0,
      id: 'init-base',
      label: 'Initialize Base Score F₀(x) = log-odds(ȳ)',
      codeLine: 1,
      archNodeId: 'base',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'init',
      detail: 'Start with a constant prediction before fitting sequential residual trees.',
    },
    {
      index: 1,
      id: 'compute-grads',
      label: 'Compute 1st & 2nd-Order Gradients (gᵢ, hᵢ)',
      codeLine: 2,
      archNodeId: 'grads',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'grads',
      detail: 'Newton leaf weight w* = −Σgᵢ / (Σhᵢ + λ) uses curvature hᵢ for fast, regularized steps.',
    },
    {
      index: 2,
      id: 'hist-split',
      label:
        splitAlgo === 1
          ? `256-Bin Histogram Splits (${trainSpeedX}× Speedup!)`
          : `Exact Greedy Sort Splits (Slow ${trainSpeedX}×)`,
      codeLine: 3,
      archNodeId: 'hist',
      soundEvent: splitAlgo === 1 ? 'index' : 'spill',
      activeChannels: splitAlgo === 1 ? [1, 2] : [1, 2, 4],
      intensity: splitAlgo === 1 ? 0.82 : 0.9,
      durationMult: 1.0,
      visualPhase: 'split',
      detail:
        splitAlgo === 1
          ? 'Quantizing continuous features into 256 bins cuts split scan complexity from O(N log N) to O(256)!'
          : 'Re-sorting every continuous feature at every node bottlenecks large tabular training.',
    },
    {
      index: 3,
      id: 'shrinkage-step',
      label: `Shrinkage Update Fₘ = Fₘ₋₁ + ${learningRate.toFixed(2)}·hₘ (Depth ${maxDepth})`,
      codeLine: 4,
      archNodeId: 'shrink',
      soundEvent: learningRate >= 0.3 || maxDepth > 5 ? 'spill' : 'join',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'shrink',
      detail:
        learningRate >= 0.3
          ? 'Large learning rate η overshoots the loss valley and amplifies residual noise!'
          : `Small shrinkage η=${learningRate.toFixed(2)} with shallow depth-${maxDepth} trees carves smooth boundaries.`,
    },
    {
      index: 4,
      id: 'early-stop',
      label: earlyStopping
        ? `Early Stopping @ Round ${bestIter}/${numRounds} · Loss ${valLoss}`
        : `Ran All ${numRounds} Rounds (No Early Stop) · Loss ${valLoss}`,
      codeLine: 5,
      archNodeId: 'early',
      soundEvent: gbdtStatus === 'OPTIMAL GBDT' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Val Log-Loss: ${valLoss} · Train Speed: ${trainSpeedX}× · Status: ${gbdtStatus}.`,
    },
  ];

  return {
    learningRate,
    maxDepth,
    numRounds,
    splitAlgo,
    splitAlgoName: SPLIT_ALGOS[splitAlgo],
    earlyStopping,
    valLoss,
    trainSpeedX,
    bestIter,
    gbdtStatus,
    audioChannels: ['Base Prior', 'Newton g/h', 'Hist Split', 'η Shrinkage', 'Early Stop'],
    metrics: [
      { id: 'loss', label: 'Val Loss', value: String(valLoss) },
      { id: 'spd', label: 'Speedup', value: `${trainSpeedX}x` },
      { id: 'iter', label: 'Best Iter', value: `${bestIter}/${numRounds}` },
      { id: 'lr', label: 'η · Depth', value: `${learningRate.toFixed(2)} · d${maxDepth}` },
      { id: 'stat', label: 'Status', value: gbdtStatus },
    ],
    steps,
  };
}

export const GBDT_TOPIC = {
  id: 'gradient-boosted-trees',
  groupId: 'classical-ml',
  wave: 2,
  accent: '#818cf8',
  codeLang: 'python',
  fallbackTitle: 'Gradient Boosted Trees (GBDT)',
  fallbackSummary:
    'Watch sequential residual waves flatten a 3D error surface via Newton second-order leaf weights, 256-bin Histogram splitting, shrinkage η, and early stopping.',
  params: [
    {
      id: 'splitAlgo',
      label: 'Split Finder',
      kind: 'enum',
      options: [
        { value: 0, label: 'Exact Greedy Sort (Slow)' },
        { value: 1, label: '256-Bin Histogram (Fast)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'earlyStopping',
      label: 'Early Stopping',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Run All Rounds)' },
        { value: 1, label: 'On (Halt at Best Val)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'learningRate',
      label: 'Learning Rate η',
      kind: 'range',
      min: 0.05,
      max: 0.5,
      step: 0.05,
      default: 0.1,
      tierDefaults: { basic: 0.1, intermediate: 0.45, advanced: 0.4 },
    },
    {
      id: 'maxDepth',
      label: 'Tree max_depth',
      kind: 'range',
      min: 2,
      max: 8,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 8, advanced: 8 },
    },
    {
      id: 'numRounds',
      label: 'Boosting Rounds',
      kind: 'range',
      min: 20,
      max: 200,
      step: 20,
      default: 100,
      tierDefaults: { basic: 100, intermediate: 140, advanced: 180 },
    },
  ],
  architecture: {
    title: 'Second-Order Histogram GBDT (XGBoost / LightGBM) Residual Pipeline',
    nodes: [
      { id: 'base', label: 'Base Score F₀', role: 'Initial prior prediction', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'grads', label: 'Newton gᵢ / hᵢ', role: '1st & 2nd-order Taylor residuals', pos: [-1.3, 0.1, 0.45], accent: '#818cf8' },
      { id: 'hist', label: '256-Bin Histogram', role: 'O(N) quantile bucket split scan', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'shrink', label: 'Shrinkage η·hₘ', role: 'Small regularized additive steps', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'early', label: 'Early-Stop Gate', role: 'Freeze ensemble at minimum val loss', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['base', 'grads'],
      ['grads', 'hist'],
      ['hist', 'shrink'],
      ['shrink', 'early'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Unlike parallel Random Forests, Gradient Boosting builds trees sequentially: every new shallow tree fits the negative gradient (residuals) left behind by the previous ensemble.',
      codeLines: [
        '# Histogram GBDT (XGBoost / LightGBM / HistGradientBoosting)',
        'import xgboost as xgb',
        'model = xgb.XGBClassifier(',
        '    tree_method="hist", learning_rate=0.10,',
        '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
        ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do Gradient Boosted Trees typically use SHALLOW weak learners (max_depth = 3–5) with a small learning rate η, whereas Random Forests grow deep trees?',
        choices: [
          { id: 'residuals', label: 'Boosting reduces bias sequentially; deep trees memorize noisy residuals on early rounds and overfit severely' },
          { id: 'cannot', label: 'XGBoost and LightGBM mathematically forbid trees deeper than 5' },
          { id: 'slower', label: 'Random Forests cannot run in parallel when trees are shallow' },
        ],
        correctChoiceId: 'residuals',
        successFeedback: 'Spot on! Random Forests average deep high-variance trees to cancel variance; GBDT stacks shallow low-variance trees to systematically burn down bias.',
        hintFeedback: 'Raise Tree max_depth to 8 and Learning Rate η to 0.45 and watch Val Loss climb!',
      },
    },
    intermediate: {
      summary:
        'Aggressive learning rates (η = 0.45) and deep trees (depth 8) overshoot residuals, while Exact Greedy sorting crawls on millions of rows. Switch to 256-bin Histogram splits + small η + shallow depth.',
      codeLines: [
        '# Tame GBDT overfitting & accelerate tabular training 5x+',
        'model = xgb.XGBClassifier(',
        '    tree_method="hist",      # 256-bin O(N) histogram splits',
        '    learning_rate=0.10,      # smooth shrinkage steps',
        '    max_depth=4, reg_lambda=2.0,',
        ').fit(X_tr, y_tr)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Runaway Boosting: Exact Sort + η=0.45 + Depth 8 is slow and overfits! Achieve Val Loss <= 0.22 and Speedup >= 4.5x.',
        check: (params, sim) => sim.valLoss <= 0.22 && sim.trainSpeedX >= 4.5,
        successFeedback: 'Crisp GBDT! 256-bin Histogram splits + small η + shallow depth delivered fast convergence and low validation loss.',
        hintFeedback: 'Select 256-Bin Histogram, lower Learning Rate η <= 0.15, and cap Tree max_depth <= 5.',
      },
    },
    advanced: {
      summary:
        'On 10M-row production tabular pipelines, pairing 256-bin Histogram splitting with small shrinkage η <= 0.10, shallow depth <= 5, and validation Early Stopping hits peak AUC at 5× speed with zero late-round drift.',
      codeLines: [
        '# Staff production GBDT: Hist + L2 leaf lambda + Early Stopping',
        'model = xgb.XGBClassifier(',
        '    tree_method="hist", max_bin=256, learning_rate=0.05,',
        '    max_depth=4, n_estimators=200, subsample=0.8,',
        '    early_stopping_rounds=20, eval_metric="logloss",',
        ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Tabular Benchmark: With >= 120 Boosting Rounds, hit Status = OPTIMAL GBDT (Val Loss <= 0.20, Speedup >= 5.0x, Early Stopping ON)!',
        check: (params, sim) =>
          sim.numRounds >= 120 &&
          sim.earlyStopping === 1 &&
          sim.splitAlgo === 1 &&
          sim.valLoss <= 0.2 &&
          sim.trainSpeedX >= 5.0 &&
          sim.gbdtStatus === 'OPTIMAL GBDT',
        successFeedback: 'Staff-grade GBDT! Histogram splitting + small η + depth <= 5 + Early Stopping hit top speed and minimum validation loss.',
        hintFeedback: 'Keep Boosting Rounds >= 120; enable 256-Bin Histogram & Early Stopping, set η <= 0.10 and max_depth <= 4.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `grads = [-0.6, -0.4, 0.2]; hess = [0.24, 0.24, 0.16]; lam = 1.0`,
    runnableCode: `leaf_w = round(-sum(grads) / (sum(hess) + lam), 4)
print({'sum_g': round(sum(grads), 3), 'sum_h': round(sum(hess), 3), 'newton_leaf_weight': leaf_w})`,
    expectedCheck: 'newton_leaf_weight',
  },
  simulate: simulateGbdt,
};
