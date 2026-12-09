/**
 * Wave 2 · Group 7 · Topic 6: Cross-Validation & Data Leakage
 * (`optimization-evaluation/cross-validation-leakage`)
 * Pure-JS deterministic simulator diagnosing Temporal/Group split leakage,
 * global preprocessing leakage (fit_transform before split), and target leakage.
 */

const SPLIT_MODES = [
  'Random K-Fold (Leaks Time/Groups!)',
  'Stratified K-Fold (Still Leaks Time!)',
  'TimeSeriesSplit / GroupKFold (Clean)',
];

export function simulateCvLeakage(rawParams = {}, tier = 'basic') {
  const splitStrategy = Math.max(0, Math.min(2, Math.round(Number(rawParams.splitStrategy ?? 2))));
  const scalerInPipe = Math.max(0, Math.min(1, Math.round(Number(rawParams.scalerInPipe ?? 1))));
  const cleanFeatures = Math.max(0, Math.min(1, Math.round(Number(rawParams.cleanFeatures ?? 1))));
  const temporalGrouped = Math.max(0, Math.min(1, Math.round(Number(rawParams.temporalGrouped ?? 1))));

  const splitLeak = temporalGrouped === 1 && splitStrategy < 2;
  const prepLeak = scalerInPipe === 0;
  const targetLeak = cleanFeatures === 0;
  const leakCount = (splitLeak ? 1 : 0) + (prepLeak ? 1 : 0) + (targetLeak ? 1 : 0);

  // Offline CV looks artificially inflated by every active leak; Prod AUC crashes when leaks fail in production!
  const trueProdAuc = Number((87.4 - (targetLeak ? 18.0 : 0) - (splitLeak ? 4.5 : 0) - (prepLeak ? 2.0 : 0)).toFixed(1));
  const reportedCvAuc = Number(
    Math.min(99.4, 88.2 + (splitLeak ? 5.8 : 0) + (prepLeak ? 3.2 : 0) + (targetLeak ? 10.6 : 0)).toFixed(1)
  );
  const shockGap = Number(Math.max(0, reportedCvAuc - trueProdAuc).toFixed(1));

  const auditStatus = leakCount === 0 ? 'LEAK-FREE' : leakCount === 1 ? '1 LEAK FOUND' : `${leakCount} LEAKS!`;

  const steps = [
    {
      index: 0,
      id: 'split-folds',
      label: splitLeak
        ? `TEMPORAL/GROUP LEAK! ${SPLIT_MODES[splitStrategy].split(' ')[0]} Peeks Future!`
        : `Clean Split: ${SPLIT_MODES[splitStrategy].split(' (')[0]}`,
      codeLine: 1,
      archNodeId: 'splitter',
      soundEvent: splitLeak ? 'spill' : 'scan',
      activeChannels: splitLeak ? [0, 4] : [0],
      intensity: splitLeak ? 0.92 : 0.68,
      durationMult: 0.9,
      visualPhase: 'split',
      detail: splitLeak
        ? 'Randomly shuffling time-series / grouped users trains on Tuesday to predict Monday!'
        : 'Every validation fold lies strictly after training timestamps with disjoint entity groups.',
    },
    {
      index: 1,
      id: 'prep-pipeline',
      label: prepLeak
        ? 'PREPROCESSING LEAK! Scaler Fit on Full Dataset!'
        : 'Isolated Pipeline: Fit Scaler Strictly Inside Each Fold',
      codeLine: 2,
      archNodeId: 'pipeline',
      soundEvent: prepLeak ? 'spill' : 'transform',
      activeChannels: prepLeak ? [0, 1, 4] : [0, 1],
      intensity: prepLeak ? 0.9 : 0.8,
      durationMult: 1.0,
      visualPhase: 'prep',
      detail: prepLeak
        ? 'Validation mean/std & target encoders leaked into training normalization before CV!'
        : 'sklearn Pipeline refits scalers, imputers, and encoders independently per training fold.',
    },
    {
      index: 2,
      id: 'target-audit',
      label: targetLeak
        ? 'TARGET LEAK! Post-Outcome Feature Present!'
        : 'Point-In-Time Audit: Zero Post-Outcome Columns',
      codeLine: 3,
      archNodeId: 'pit',
      soundEvent: targetLeak ? 'spill' : 'index',
      activeChannels: targetLeak ? [1, 2, 4] : [1, 2],
      intensity: targetLeak ? 0.96 : 0.82,
      durationMult: 1.0,
      visualPhase: 'pit',
      detail: targetLeak
        ? 'Column like `chargeback_status` is known ONLY after the outcome — unavailable at live inference!'
        : 'Every feature strictly existed at prediction time t₀ (Point-in-Time correct).',
    },
    {
      index: 3,
      id: 'deploy-shock',
      label: `Offline CV ${reportedCvAuc}% vs Live Prod ${trueProdAuc}% (Gap ${shockGap}%)`,
      codeLine: 4,
      archNodeId: 'prod',
      soundEvent: shockGap > 2.0 ? 'spill' : 'join',
      activeChannels: shockGap > 2.0 ? [2, 4] : [2, 3],
      intensity: shockGap > 2.0 ? 0.94 : 0.82,
      durationMult: 1.0,
      visualPhase: 'deploy',
      detail:
        shockGap > 2.0
          ? `DEPLOYMENT SHOCK: Model looked amazing offline (${reportedCvAuc}%) then crashed to ${trueProdAuc}% in prod!`
          : `Honest CV (${reportedCvAuc}%) faithfully predicts live production AUC (${trueProdAuc}%).`,
    },
    {
      index: 4,
      id: 'emit-cv',
      label: `Audit: ${auditStatus} · Prod AUC ${trueProdAuc}%`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: leakCount === 0 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Active Leaks: ${leakCount} · Shock Gap: ${shockGap}% · Status: ${auditStatus}.`,
    },
  ];

  return {
    splitStrategy,
    splitName: SPLIT_MODES[splitStrategy],
    scalerInPipe,
    cleanFeatures,
    temporalGrouped,
    splitLeak,
    prepLeak,
    targetLeak,
    leakCount,
    reportedCvAuc,
    trueProdAuc,
    shockGap,
    auditStatus,
    audioChannels: ['Fold Split', 'Prep Pipe', 'PIT Audit', 'Prod Mirror', 'Leak Gate'],
    metrics: [
      { id: 'cv', label: 'Offline CV', value: `${reportedCvAuc}%` },
      { id: 'prod', label: 'Prod AUC', value: `${trueProdAuc}%` },
      { id: 'gap', label: 'Shock Gap', value: `${shockGap}%` },
      { id: 'leaks', label: 'Leaks', value: String(leakCount) },
      { id: 'stat', label: 'Audit', value: auditStatus },
    ],
    steps,
  };
}

export const CV_LEAKAGE_TOPIC = {
  id: 'cross-validation-leakage',
  groupId: 'optimization-evaluation',
  wave: 2,
  accent: '#a78bfa',
  codeLang: 'python',
  fallbackTitle: 'Cross-Validation & Data Leakage',
  fallbackSummary:
    'Inspect expanding 3D TimeSeriesSplit folds vs. leaky Random K-Fold, seal preprocessing pipelines inside CV folds, and catch post-outcome target leaks before deployment shock.',
  params: [
    {
      id: 'splitStrategy',
      label: 'CV Split Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Random K-Fold (Leaks!)' },
        { value: 1, label: 'Stratified K-Fold' },
        { value: 2, label: 'TimeSeriesSplit / GroupKFold' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'scalerInPipe',
      label: 'Preprocessing Scope',
      kind: 'enum',
      options: [
        { value: 0, label: 'Fit Full Dataset (Leak!)' },
        { value: 1, label: 'Inside CV Pipeline (Clean)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'cleanFeatures',
      label: 'Point-in-Time Features',
      kind: 'enum',
      options: [
        { value: 0, label: 'Has Target-Leak Column!' },
        { value: 1, label: 'Strict PIT Features Only' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'temporalGrouped',
      label: 'Dataset Structure',
      kind: 'enum',
      options: [
        { value: 0, label: 'IID Tabular Rows' },
        { value: 1, label: 'Time-Series + User Groups' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Leak-Free TimeSeriesSplit / GroupKFold & Scoped Pipeline Validation',
    nodes: [
      { id: 'splitter', label: 'TimeSeries / Group CV', role: 'Prevent future & same-user leakage', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'pipeline', label: 'Fold-Scoped Pipeline', role: 'Fit scalers & encoders inside each fold', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'pit', label: 'PIT Feature Guard', role: 'Reject post-outcome target leak columns', pos: [0, -0.2, 0], accent: '#fbbf24' },
      { id: 'prod', label: 'Prod Parity Check', role: 'Keep |CV − Prod| shock gap <= 1.5%', pos: [1.35, 0.15, -0.4], accent: '#818cf8' },
      { id: 'eval', label: 'Trusted Eval Gate', role: 'Reliable model selection & release', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['splitter', 'pipeline'],
      ['pipeline', 'pit'],
      ['pit', 'prod'],
      ['prod', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Cross-validation only predicts production accuracy when every validation fold mirrors real unseen future data. Random shuffles, pre-split scaling, and post-outcome features silently destroy honesty.',
      codeLines: [
        '# Leak-free TimeSeriesSplit + Pipeline-scoped preprocessing',
        'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
        'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
        'tscv = TimeSeriesSplit(n_splits=5)',
        'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
        'print("Honest Temporal CV AUC:", round(scores.mean(), 3))',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does running StandardScaler().fit_transform(X) on the entire dataset BEFORE cross_val_score() introduce data leakage?',
        choices: [
          { id: 'stats', label: 'Mean and standard deviation computed over the validation fold leak future distribution statistics into the training fold, inflating CV scores' },
          { id: 'rows', label: 'StandardScaler deletes duplicate rows from the test set' },
          { id: 'labels', label: 'StandardScaler alters the target vector y' },
        ],
        correctChoiceId: 'stats',
        successFeedback: 'Spot on! Always wrap scalers, imputers, PCA, and target encoders inside a scikit-learn Pipeline so they fit ONLY on each fold’s training slice.',
        hintFeedback: 'Toggle Preprocessing Scope between Fit Full Dataset and Inside CV Pipeline and watch Shock Gap!',
      },
    },
    intermediate: {
      summary:
        'Random K-Fold + Full-Dataset Scaling on time-series user data creates a deceptive 16%+ Deployment Shock Gap. Switch to TimeSeriesSplit and Pipeline-scoped preprocessing.',
      codeLines: [
        '# Wrap EVERY stateful transform inside Pipeline + Group/Time CV',
        'from sklearn.model_selection import GroupKFold',
        'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
        'cv = GroupKFold(n_splits=5)  # zero user overlap between train & val!',
        'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
        'print("Leak-free Group AUC:", round(auc.mean(), 3))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Close the Deployment Shock: Random K-Fold + Full-Dataset Scaler caused a 16% CV-to-Prod crash! Hit Leaks = 0 and Shock Gap <= 1.5%.',
        check: (params, sim) =>
          sim.temporalGrouped === 1 && sim.leakCount === 0 && sim.shockGap <= 1.5,
        successFeedback: 'Honest evaluation restored! TimeSeriesSplit + fold-scoped Pipeline brought offline CV within 0.8% of live production.',
        hintFeedback: 'Keep Time-Series + User Groups; select TimeSeriesSplit / GroupKFold and Inside CV Pipeline.',
      },
    },
    advanced: {
      summary:
        'The deadliest production failure combines all 3 leaks: Random K-Fold + Global Scaler + a post-outcome Target Leak column (`99.4% CV` → `62.9% Prod`!). Eliminate every leak to achieve true parity.',
      codeLines: [
        '# Staff Leakage Audit: Temporal Split + Pipeline + PIT Feature Contract',
        'assert all(col.available_at <= event_ts for col in feature_cols), "Target Leak!"',
        'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # 24h embargo gap!',
        'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
        'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
        'print("Production-faithful CV AUC:", round(cv_auc, 3))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Triple-Leak Forensics: 99.4% Offline CV crashed to 62.9% in Prod (36.5% Shock!)! Eliminate all 3 leaks for Audit = LEAK-FREE, Prod AUC >= 86%, and Shock Gap <= 1.5%!',
        check: (params, sim) =>
          sim.temporalGrouped === 1 &&
          sim.leakCount === 0 &&
          sim.trueProdAuc >= 86.0 &&
          sim.shockGap <= 1.5 &&
          sim.auditStatus === 'LEAK-FREE',
        successFeedback: 'Forensic audit complete! Eliminating temporal, preprocessing, and target leaks boosted real Prod AUC to 87.4% with < 1% shock.',
        hintFeedback: 'Keep Time-Series + User Groups; enable TimeSeriesSplit / GroupKFold, Inside CV Pipeline, and Strict PIT Features Only.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `n = 100; folds = 4`,
    runnableCode: `splits = [(list(range(0, k*20)), list(range(k*20, (k+1)*20))) for k in range(1, folds+1)]
leak_free = all(max(tr) < min(va) for tr, va in splits)
print({'num_folds': len(splits), 'strictly_causal': leak_free, 'last_fold': (len(splits[-1][0]), len(splits[-1][1]))})`,
    expectedCheck: 'strictly_causal',
  },
  simulate: simulateCvLeakage,
};
