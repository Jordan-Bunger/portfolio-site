/**
 * Wave 2 · Group 6 · Topic 3: Bagging & Random Forests
 * (`classical-ml/bagging-random-forests`)
 * Pure-JS deterministic simulator for bootstrap sampling (~63.2% in-bag / 36.8% OOB),
 * feature subsampling decorrelation (rho * sigma^2 + (1-rho)/B * sigma^2), and variance reduction.
 */

const SUBSAMPLE_MODES = ['All Features (Pure Bagging)', 'sqrt(p) Feature Subsampling'];

export function simulateBaggingForests(rawParams = {}, tier = 'basic') {
  const numTrees = Math.max(1, Math.min(100, Math.round(Number(rawParams.numTrees ?? 50))));
  const maxFeaturesMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.maxFeaturesMode ?? 1))));
  const bootstrapOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.bootstrapOn ?? 1))));
  const dominantFeature = Math.max(0, Math.min(1, Math.round(Number(rawParams.dominantFeature ?? 1))));

  // Pairwise tree correlation rho: if a dominant feature exists & we don't subsample features, all trees look identical!
  const treeCorrRho = Number(
    (maxFeaturesMode === 1
      ? bootstrapOn
        ? dominantFeature
          ? 0.24
          : 0.18
        : 0.36
      : bootstrapOn
        ? dominantFeature
          ? 0.74
          : 0.52
        : 0.94).toFixed(2)
  );

  // Classic ensemble variance formula: Var(avg) = rho * sigma^2 + ((1 - rho) / B) * sigma^2
  const singleTreeVar = 1.0;
  const ensembleVar = Number((treeCorrRho * singleTreeVar + ((1 - treeCorrRho) / numTrees) * singleTreeVar).toFixed(2));
  const varReductionPct = Math.round((1 - ensembleVar / singleTreeVar) * 100);
  const oobAvailable = bootstrapOn === 1;
  const oobAcc = Number(Math.min(95.2, Math.max(74.0, 77.5 + varReductionPct * 0.215)).toFixed(1));

  const forestHealth =
    treeCorrRho <= 0.3 && varReductionPct >= 70 && oobAvailable
      ? 'DECORRELATED'
      : varReductionPct >= 45
        ? 'CORRELATED'
        : 'HIGH VAR!';

  const steps = [
    {
      index: 0,
      id: 'bootstrap-draw',
      label: bootstrapOn
        ? `Draw ${numTrees} Bootstrap Resamples (63.2% In-Bag · 36.8% OOB)`
        : 'NO Bootstrap (Every Tree Sees Identical Rows!)',
      codeLine: 1,
      archNodeId: 'bootstrap',
      soundEvent: bootstrapOn ? 'scan' : 'spill',
      activeChannels: bootstrapOn ? [0] : [0, 4],
      intensity: bootstrapOn ? 0.68 : 0.9,
      durationMult: 0.9,
      visualPhase: 'bootstrap',
      detail: bootstrapOn
        ? 'Sampling with replacement creates distinct training subsets plus a free 36.8% Out-Of-Bag validation set.'
        : 'Without bootstrap resampling, trees share identical data and fail to diversify.',
    },
    {
      index: 1,
      id: 'feature-subsample',
      label:
        maxFeaturesMode === 1
          ? `Random sqrt(p) Split Subsampling → ρ = ${treeCorrRho}`
          : `All Features at Every Split → High Correlation ρ = ${treeCorrRho}!`,
      codeLine: 2,
      archNodeId: 'subsampler',
      soundEvent: treeCorrRho > 0.5 ? 'spill' : 'transform',
      activeChannels: treeCorrRho > 0.5 ? [0, 1, 4] : [0, 1],
      intensity: treeCorrRho > 0.5 ? 0.92 : 0.78,
      durationMult: 1.0,
      visualPhase: 'subsample',
      detail:
        maxFeaturesMode === 1
          ? 'Randomly restricting candidate features per split prevents 1 dominant feature from cloning every tree.'
          : 'Dominant feature wins every root split, locking pairwise correlation ρ high!',
    },
    {
      index: 2,
      id: 'parallel-grow',
      label: `Grow ${numTrees} Independent Deep Trees in Parallel`,
      codeLine: 3,
      archNodeId: 'forest',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'grow',
      detail: `Ensemble variance = ρσ² + (1−ρ)σ²/B = ${ensembleVar} (−${varReductionPct}% vs single tree).`,
    },
    {
      index: 3,
      id: 'aggregate-votes',
      label: `Majority Vote / Mean Aggregation (−${varReductionPct}% Variance)`,
      codeLine: 4,
      archNodeId: 'vote',
      soundEvent: varReductionPct >= 70 ? 'join' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'vote',
      detail: `Averaging ${numTrees} decorrelated trees cancels independent errors without inflating bias.`,
    },
    {
      index: 4,
      id: 'oob-eval',
      label: oobAvailable
        ? `Free OOB Accuracy ${oobAcc}% · ${forestHealth}`
        : `No OOB Score (Bootstrap Off) · ${forestHealth}`,
      codeLine: 5,
      archNodeId: 'oob',
      soundEvent: forestHealth === 'DECORRELATED' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Correlation ρ=${treeCorrRho} · Var Reduction ${varReductionPct}% · OOB Acc ${oobAcc}%.`,
    },
  ];

  return {
    numTrees,
    maxFeaturesMode,
    subsampleName: SUBSAMPLE_MODES[maxFeaturesMode],
    bootstrapOn,
    dominantFeature,
    treeCorrRho,
    ensembleVar,
    varReductionPct,
    oobAvailable,
    oobAcc,
    forestHealth,
    audioChannels: ['Bootstrap', 'Feature Mask', 'Tree Swarm', 'Vote Average', 'OOB Audit'],
    metrics: [
      { id: 'rho', label: 'Tree Corr ρ', value: String(treeCorrRho) },
      { id: 'vred', label: 'Var Drop', value: `-${varReductionPct}%` },
      { id: 'oob', label: 'OOB Acc', value: oobAvailable ? `${oobAcc}%` : 'N/A!' },
      { id: 'trees', label: 'Trees B', value: String(numTrees) },
      { id: 'health', label: 'Ensemble', value: forestHealth },
    ],
    steps,
  };
}

export const BAGGING_FORESTS_TOPIC = {
  id: 'bagging-random-forests',
  groupId: 'classical-ml',
  wave: 2,
  accent: '#818cf8',
  codeLang: 'python',
  fallbackTitle: 'Bagging & Random Forests',
  fallbackSummary:
    'Watch a 3D canopy of bootstrapped trees shrink variance via ρσ² + (1−ρ)σ²/B, break tree correlation with sqrt(p) feature subsampling, and score free Out-Of-Bag (36.8%) error.',
  params: [
    {
      id: 'maxFeaturesMode',
      label: 'Split Features',
      kind: 'enum',
      options: [
        { value: 0, label: 'All Features (Pure Bagging)' },
        { value: 1, label: 'sqrt(p) Subsampling (RF)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'bootstrapOn',
      label: 'Bootstrap Resampling',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Full Dataset)' },
        { value: 1, label: 'Enabled (63.2% In / 36.8% OOB)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'numTrees',
      label: 'Forest Size (B)',
      kind: 'range',
      min: 1,
      max: 100,
      step: 10,
      default: 51,
      tierDefaults: { basic: 51, intermediate: 11, advanced: 11 },
    },
    {
      id: 'dominantFeature',
      label: 'Dominant Predictor',
      kind: 'enum',
      options: [
        { value: 0, label: 'Balanced Features' },
        { value: 1, label: '1 Strong Dominant Feature' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Parallel Bootstrap Forest, Feature Decorrelator & Out-Of-Bag Aggregator',
    nodes: [
      { id: 'bootstrap', label: 'Bootstrap Sampler', role: '63.2% in-bag draws + 36.8% OOB', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'subsampler', label: 'sqrt(p) Feature Mask', role: 'Decorrelate splits across trees (ρ ↓)', pos: [-1.3, 0.1, 0.45], accent: '#818cf8' },
      { id: 'forest', label: 'Parallel Tree Swarm', role: 'B independent low-bias deep trees', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'vote', label: 'Variance Averager', role: 'ρσ² + (1−ρ)σ²/B collapse', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'oob', label: 'OOB Validator', role: 'Zero-holdout generalization estimate', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['bootstrap', 'subsampler'],
      ['subsampler', 'forest'],
      ['forest', 'vote'],
      ['vote', 'oob'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Averaging B independent trees shrinks variance by 1/B, but correlated trees hit a hard variance floor of ρσ². Random Forests randomly subsample sqrt(p) features at every split to slash ρ.',
      codeLines: [
        '# Random Forest with sqrt(p) decorrelation + free OOB scoring',
        'from sklearn.ensemble import RandomForestClassifier',
        'rf = RandomForestClassifier(',
        '    n_estimators=100, max_features="sqrt",',
        '    bootstrap=True, oob_score=True, n_jobs=-1,',
        ').fit(X_train, y_train)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'When 1 dominant feature strongly predicts the target, why does Random Forest (max_features="sqrt") beat Pure Bagging (max_features=1.0) even with 100 trees?',
        choices: [
          { id: 'decorrelate', label: 'Randomly hiding the dominant feature on some splits decorrelates trees (lowering ρ), smashing the ρσ² variance floor' },
          { id: 'bias', label: 'Subsampling features eliminates all training bias completely' },
          { id: 'sequential', label: 'Random Forest trains trees sequentially on residuals while Bagging is parallel' },
        ],
        correctChoiceId: 'decorrelate',
        successFeedback: 'Spot on! Lowering pairwise tree correlation ρ is the mathematical superpower separating Random Forests from naive Bagging.',
        hintFeedback: 'Toggle Split Features between All Features and sqrt(p) with 1 Strong Dominant Feature active and watch Tree Corr ρ!',
      },
    },
    intermediate: {
      summary:
        'Pure Bagging stalls at ρ = 0.74 under a dominant feature — adding more trees barely helps because ρσ² dominates! Switch to sqrt(p) subsampling and scale up B.',
      codeLines: [
        '# Break the rho * sigma^2 variance floor with max_features="sqrt"',
        'rf = RandomForestClassifier(',
        '    n_estimators=60, max_features="sqrt",',
        '    bootstrap=True, oob_score=True, random_state=42,',
        ').fit(X_train, y_train)',
        'print("OOB Accuracy:", round(rf.oob_score_ * 100, 1))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Smash the Correlation Floor: Pure Bagging (11 trees) is stuck at ρ = 0.74! Achieve Tree Corr ρ <= 0.30, Var Drop >= 72%, and OOB Acc >= 92%.',
        check: (params, sim) =>
          sim.dominantFeature === 1 &&
          sim.treeCorrRho <= 0.3 &&
          sim.varReductionPct >= 72 &&
          sim.oobAcc >= 92.0,
        successFeedback: 'Correlation shattered! sqrt(p) feature subsampling dropped ρ to 0.24 and drove OOB accuracy past 92%.',
        hintFeedback: 'Keep 1 Strong Dominant Feature active; enable sqrt(p) Subsampling and increase Forest Size >= 41.',
      },
    },
    advanced: {
      summary:
        'Combining Bootstrap Resampling (for free 36.8% Out-Of-Bag validation), sqrt(p) split decorrelation, and B >= 80 parallel trees achieves near-asymptotic variance collapse with zero validation split cost.',
      codeLines: [
        '# Asymptotic variance reduction: Var = rho * s^2 + (1 - rho) * s^2 / B',
        'rf = RandomForestClassifier(',
        '    n_estimators=91, max_features="sqrt",',
        '    bootstrap=True, oob_score=True, n_jobs=-1,',
        ').fit(X_train, y_train)',
        'assert rf.oob_score_ >= 0.93, "Increase B or check feature decorrelation"',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Forest Architecture: Under 1 Strong Dominant Feature, enable Bootstrap + Feature Decorrelation + Forest Size >= 80 to hit Ensemble = DECORRELATED and Var Drop >= 75%!',
        check: (params, sim) =>
          sim.dominantFeature === 1 &&
          sim.bootstrapOn === 1 &&
          sim.maxFeaturesMode === 1 &&
          sim.numTrees >= 80 &&
          sim.varReductionPct >= 75 &&
          sim.forestHealth === 'DECORRELATED',
        successFeedback: 'Textbook Random Forest! Bootstrap OOB + sqrt(p) + 80+ trees drove variance down 75%+ with zero correlation bottleneck.',
        hintFeedback: 'Keep Dominant Feature ON; enable Bootstrap Resampling, sqrt(p) Subsampling, and set Forest Size >= 81.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `rho_bag = 0.74; rho_rf = 0.24; B = 80`,
    runnableCode: `var_bag = round(rho_bag + (1 - rho_bag) / B, 3)
var_rf = round(rho_rf + (1 - rho_rf) / B, 3)
print({'bagging_var': var_bag, 'rf_var': var_rf, 'rf_gain_x': round(var_bag / var_rf, 2)})`,
    expectedCheck: 'rf_gain_x',
  },
  simulate: simulateBaggingForests,
};
