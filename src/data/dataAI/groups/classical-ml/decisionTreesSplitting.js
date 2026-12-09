/**
 * Wave 2 · Group 6 · Topic 2: Decision Trees & Impurity Splits
 * (`classical-ml/decision-trees-splitting`)
 * Pure-JS deterministic simulator for axis-aligned binary partitioning,
 * Gini vs Entropy impurity, depth memorization, min_samples_leaf & ccp_alpha pruning.
 */

const CRITERIA = ['Gini Impurity', 'Shannon Entropy (IG)'];

export function simulateDecisionTrees(rawParams = {}, tier = 'basic') {
  const criterion = Math.max(0, Math.min(1, Math.round(Number(rawParams.criterion ?? 0))));
  const maxDepth = Math.max(1, Math.min(10, Math.round(Number(rawParams.maxDepth ?? 4))));
  const minSamplesLeaf = Math.max(1, Math.min(20, Math.round(Number(rawParams.minSamplesLeaf ?? 5))));
  const ccpAlpha = Math.max(0, Math.min(2, Math.round(Number(rawParams.ccpAlpha ?? 1)))); // 0=Off, 1=Light(0.01), 2=Heavy(0.08)

  // Effective complexity shrinks with minSamplesLeaf and cost-complexity pruning ccpAlpha
  const rawLeaves = Math.pow(2, maxDepth);
  const leafPruneFactor = 1 / (1 + (minSamplesLeaf - 1) * 0.16 + ccpAlpha * 0.5);
  const effectiveLeaves = Math.max(2, Math.min(128, Math.round(rawLeaves * leafPruneFactor)));

  // Impurity drop at root split (Gini ~0.50 -> 0.18, Entropy ~1.00 -> 0.44)
  const rootImpurity = criterion === 0 ? 0.5 : 1.0;
  const postSplitImpurity = Number((criterion === 0 ? 0.17 : 0.42).toFixed(2));
  const infoGain = Number((rootImpurity - postSplitImpurity).toFixed(2));

  // Train vs Val accuracy curve: underfits below ~4 leaves, peaks around 6-14 leaves, overfits above 18 leaves
  const logL = Math.log2(effectiveLeaves);
  const trainAcc = Number(Math.min(99.6, 68 + logL * 5.2 - ccpAlpha * 1.4).toFixed(1));
  const underfitPen = Math.max(0, 2.5 - logL) * 8.5;
  const overfitPen = Math.max(0, logL - 3.6) * 5.8 + (minSamplesLeaf === 1 && maxDepth >= 7 ? 5.5 : 0);
  const heavyPrunePen = ccpAlpha === 2 && maxDepth <= 3 ? 6.0 : 0;
  const valAcc = Number(Math.max(58, Math.min(93.2, 91.8 - underfitPen - overfitPen - heavyPrunePen + (criterion === 1 ? 0.4 : 0))).toFixed(1));

  const overfitGap = Number(Math.max(0, trainAcc - valAcc).toFixed(1));
  const treeHealth =
    overfitGap > 8
      ? 'OVERFIT!'
      : valAcc < 80
        ? 'UNDERFIT'
        : effectiveLeaves <= 14 && valAcc >= 88
          ? 'PRUNED OPTIMAL'
          : 'BALANCED';

  const steps = [
    {
      index: 0,
      id: 'root-impurity',
      label: `Measure Root ${CRITERIA[criterion]} = ${rootImpurity.toFixed(2)}`,
      codeLine: 1,
      archNodeId: 'root',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'root',
      detail: `Root node holds 50/50 mixed classes (${CRITERIA[criterion]} = ${rootImpurity.toFixed(2)}).`,
    },
    {
      index: 1,
      id: 'best-split',
      label: `Greedy Axis Split · ΔGain = +${infoGain.toFixed(2)}`,
      codeLine: 2,
      archNodeId: 'splitter',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'split',
      detail: `Scanned candidate thresholds x_j <= t; best orthogonal cut drops impurity to ${postSplitImpurity}.`,
    },
    {
      index: 2,
      id: 'grow-tree',
      label: `Recurse to Depth ${maxDepth} (${effectiveLeaves} Active Leaves)`,
      codeLine: 3,
      archNodeId: 'grower',
      soundEvent: overfitGap > 8 ? 'spill' : 'index',
      activeChannels: overfitGap > 8 ? [1, 2, 4] : [1, 2],
      intensity: overfitGap > 8 ? 0.92 : 0.8,
      durationMult: 1.0,
      visualPhase: 'grow',
      detail:
        overfitGap > 8
          ? `MEMORIZATION: ${effectiveLeaves} tiny leaves isolate individual noisy training points!`
          : `min_samples_leaf=${minSamplesLeaf} kept leaves statistically well-populated.`,
    },
    {
      index: 3,
      id: 'ccp-prune',
      label:
        ccpAlpha === 0
          ? 'No Cost-Complexity Pruning (ccp_alpha = 0)'
          : `Cost-Complexity Pruning (ccp_alpha = ${ccpAlpha === 1 ? '0.01' : '0.08'})`,
      codeLine: 4,
      archNodeId: 'pruner',
      soundEvent: ccpAlpha > 0 ? 'join' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'prune',
      detail:
        ccpAlpha > 0
          ? 'Weakest-link pruning collapses branches whose impurity gain fails to justify extra leaves.'
          : 'Unpruned branches remain even when validation lift is zero or negative.',
    },
    {
      index: 4,
      id: 'emit-tree',
      label: `Val Acc ${valAcc}% · Gap ${overfitGap}% (${treeHealth})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: treeHealth === 'OVERFIT!' || treeHealth === 'UNDERFIT' ? 'spill' : 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Train ${trainAcc}% vs Val ${valAcc}% · Active Leaves: ${effectiveLeaves} · Status: ${treeHealth}.`,
    },
  ];

  return {
    criterion,
    criterionName: CRITERIA[criterion],
    maxDepth,
    minSamplesLeaf,
    ccpAlpha,
    effectiveLeaves,
    rootImpurity,
    postSplitImpurity,
    infoGain,
    trainAcc,
    valAcc,
    overfitGap,
    treeHealth,
    audioChannels: ['Root Impurity', 'Axis Split', 'Depth Growth', 'CCP Prune', 'Val Audit'],
    metrics: [
      { id: 'leaves', label: 'Leaves', value: String(effectiveLeaves) },
      { id: 'train', label: 'Train Acc', value: `${trainAcc}%` },
      { id: 'val', label: 'Val Acc', value: `${valAcc}%` },
      { id: 'gap', label: 'Overfit Gap', value: `${overfitGap}%` },
      { id: 'health', label: 'Tree Fit', value: treeHealth },
    ],
    steps,
  };
}

export const DECISION_TREES_TOPIC = {
  id: 'decision-trees-splitting',
  groupId: 'classical-ml',
  wave: 2,
  accent: '#818cf8',
  codeLang: 'python',
  fallbackTitle: 'Decision Trees & Impurity Splits',
  fallbackSummary:
    'Watch 3D axis-aligned hyperplanes carve feature space via Gini Impurity & Shannon Information Gain, expose deep-tree memorization, and prune branches with ccp_alpha.',
  params: [
    {
      id: 'criterion',
      label: 'Impurity Metric',
      kind: 'enum',
      options: [
        { value: 0, label: 'Gini Impurity (1 − Σp²)' },
        { value: 1, label: 'Shannon Entropy (−Σp log p)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'maxDepth',
      label: 'max_depth',
      kind: 'range',
      min: 1,
      max: 10,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 9, advanced: 10 },
    },
    {
      id: 'minSamplesLeaf',
      label: 'min_samples_leaf',
      kind: 'range',
      min: 1,
      max: 20,
      step: 1,
      default: 5,
      tierDefaults: { basic: 5, intermediate: 1, advanced: 1 },
    },
    {
      id: 'ccpAlpha',
      label: 'Cost-Complexity Pruning',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (ccp_alpha = 0)' },
        { value: 1, label: 'Light (ccp_alpha = 0.01)' },
        { value: 2, label: 'Heavy (ccp_alpha = 0.08)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'CART Greedy Impurity Splitter & Weakest-Link Cost-Complexity Pruner',
    nodes: [
      { id: 'root', label: 'Node Sample Pool', role: 'Compute parent Gini / Entropy', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'splitter', label: 'Axis Threshold Scan', role: 'Maximize weighted impurity drop', pos: [-1.3, 0.1, 0.45], accent: '#818cf8' },
      { id: 'grower', label: 'Recursive Partitioner', role: 'Enforce max_depth & min_samples_leaf', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'pruner', label: 'CCP Alpha Pruner', role: 'Collapse weak overfitting subtrees', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Generalization Gate', role: 'Track train vs validation gap', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['root', 'splitter'],
      ['splitter', 'grower'],
      ['grower', 'pruner'],
      ['pruner', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A CART decision tree recursively cuts feature space with orthogonal axis-aligned planes, greedily picking the split that drops Gini Impurity or Shannon Entropy the most.',
      codeLines: [
        '# Regularized CART Decision Tree (scikit-learn)',
        'from sklearn.tree import DecisionTreeClassifier',
        'tree = DecisionTreeClassifier(',
        '    criterion="gini", max_depth=4,',
        '    min_samples_leaf=5, ccp_alpha=0.01,',
        ').fit(X_train, y_train)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What happens if you train a CART tree with max_depth=None and min_samples_leaf=1 on a real-world dataset containing 10% label noise?',
        choices: [
          { id: 'memorize', label: 'The tree creates tiny 1-sample leaves memorizing every noisy label (~100% train accuracy), causing validation accuracy to plummet' },
          { id: 'underfit', label: 'The tree refuses to split and predicts the majority class everywhere' },
          { id: 'linear', label: 'The tree automatically simplifies into a single diagonal hyperplane' },
        ],
        correctChoiceId: 'memorize',
        successFeedback: 'Spot on! Unconstrained trees have near-zero bias but massive variance; always bound depth, leaf size, or ccp_alpha.',
        hintFeedback: 'Crank max_depth to 9 and min_samples_leaf to 1, then compare Train Acc vs Val Acc!',
      },
    },
    intermediate: {
      summary:
        'Pre-pruning bounds like max_depth and min_samples_leaf stop a tree from carving single-point outlier boxes, collapsing the train–validation gap without sacrificing signal.',
      codeLines: [
        '# Pre-pruning: bound depth and enforce minimum samples per leaf',
        'tree = DecisionTreeClassifier(',
        '    criterion="gini", max_depth=5,',
        '    min_samples_leaf=8, random_state=42,',
        ').fit(X_train, y_train)',
        'print("Gap:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure Overfitting: Depth 9 + min_samples_leaf = 1 memorized noise (Overfit Gap > 20%!). Tune hyperparameters to hit Overfit Gap <= 6% and Val Acc >= 88%.',
        check: (params, sim) => sim.overfitGap <= 6.0 && sim.valAcc >= 88.0 && sim.treeHealth !== 'OVERFIT!',
        successFeedback: 'Overfitting eliminated! Pre-pruning kept leaves statistically dense and boosted validation accuracy above 88%.',
        hintFeedback: 'Lower max_depth (e.g. 4–5) and raise min_samples_leaf (>= 5) or enable Light CCP pruning.',
      },
    },
    advanced: {
      summary:
        'Minimal Cost-Complexity Pruning minimizes R_α(T) = R(T) + α|T|, mathematically trading off training error against leaf count so only subtrees with genuine information gain survive.',
      codeLines: [
        '# Post-pruning via weakest-link Cost-Complexity path (ccp_alpha)',
        'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
        'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
        'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
        '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
        'pruned.fit(X_tr, y_tr)  # Compact, interpretable, high Val Acc!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Pruning Mastery: Turn the depth-10 unpruned monster into Tree Fit = PRUNED OPTIMAL (Leaves <= 14, Overfit Gap <= 5%, Val Acc >= 89%, CCP Pruning ON)!',
        check: (params, sim) =>
          sim.ccpAlpha >= 1 &&
          sim.effectiveLeaves <= 14 &&
          sim.overfitGap <= 5.0 &&
          sim.valAcc >= 89.0 &&
          sim.treeHealth === 'PRUNED OPTIMAL',
        successFeedback: 'Surgical pruning! Weakest-link ccp_alpha + leaf regularization delivered a compact <= 14-leaf tree with >= 89% validation accuracy.',
        hintFeedback: 'Enable Light CCP Pruning (0.01), set max_depth to 4–5, and min_samples_leaf >= 5.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; p = 0.5; p_left = 0.9; p_right = 0.1`,
    runnableCode: `gini = lambda q: 1 - q**2 - (1-q)**2
ent = lambda q: -(q*math.log2(q) + (1-q)*math.log2(1-q))
print({'gini_gain': round(gini(p) - 0.5*(gini(p_left)+gini(p_right)), 3), 'info_gain': round(ent(p) - 0.5*(ent(p_left)+ent(p_right)), 3)})`,
    expectedCheck: 'gini_gain',
  },
  simulate: simulateDecisionTrees,
};
