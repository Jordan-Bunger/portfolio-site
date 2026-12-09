/**
 * Wave 2 · Group 7 · Topic 2: Momentum, RMSProp & AdamW
 * (`optimization-evaluation/momentum-rmsprop-adam`)
 * Pure-JS deterministic simulator for anisotropic 100:1 ravines, heavy-ball momentum β1,
 * adaptive second-moment scaling √v̂, and AdamW decoupled weight decay generalization.
 */

const OPTIMIZERS = [
  'Vanilla SGD',
  'SGD + Momentum',
  'Adam (Coupled L2)',
  'AdamW (Decoupled WD)',
];

export function simulateMomentumAdam(rawParams = {}, tier = 'basic') {
  const optimizer = Math.max(0, Math.min(3, Math.round(Number(rawParams.optimizer ?? 3))));
  const beta1 = Math.max(0, Math.min(0.95, Number(rawParams.beta1 ?? 0.9)));
  const weightDecay = Math.max(0, Math.min(0.1, Number(rawParams.weightDecay ?? 0.04)));
  const ravineOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.ravineOn ?? 1))));

  // Steps to converge in an anisotropic 100:1 ravine vs isotropic bowl
  let stepsToConv;
  if (ravineOn === 0) {
    stepsToConv = optimizer === 0 ? 75 : optimizer === 1 ? 45 : 35;
  } else if (optimizer === 0) {
    stepsToConv = 460; // severe zig-zag across steep walls!
  } else if (optimizer === 1) {
    stepsToConv = Math.round(170 - beta1 * 95); // ~85 at beta1=0.9
  } else {
    stepsToConv = Math.round(78 - beta1 * 38); // ~44 at beta1=0.9 thanks to per-axis √v̂ normalization!
  }

  // Generalization gap: Adam with coupled L2 shrinks decay on large-grad axes; AdamW decouples λw cleanly!
  const wdNeeded = weightDecay >= 0.02 && weightDecay <= 0.08;
  const genGap = Number(
    (optimizer === 3 && wdNeeded
      ? 0.018
      : optimizer === 2
        ? 0.056
        : optimizer === 1 && wdNeeded
          ? 0.032
          : 0.072).toFixed(3)
  );

  const valLoss = Number(
    Math.min(0.85, Math.max(0.06, (optimizer === 0 && ravineOn ? 0.36 : 0.09) + genGap + (beta1 < 0.7 && optimizer >= 1 ? 0.05 : 0))).toFixed(3)
  );
  const zigzagRatio = ravineOn === 1 && optimizer === 0 ? 'SEVERE (18×)' : optimizer === 1 ? 'DAMPED (3×)' : 'NORMALIZED (1×)';

  const optStatus =
    optimizer === 3 && stepsToConv <= 55 && genGap <= 0.025
      ? 'ADAMW OPTIMAL'
      : stepsToConv <= 100 && valLoss <= 0.16
        ? 'CONVERGED'
        : 'ZIG-ZAG SLOW';

  const steps = [
    {
      index: 0,
      id: 'grad-ravine',
      label: ravineOn ? 'Enter 100:1 Anisotropic Loss Ravine' : 'Enter Isotropic Loss Bowl',
      codeLine: 1,
      archNodeId: 'grad',
      soundEvent: ravineOn && optimizer === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.7,
      durationMult: 0.9,
      visualPhase: 'ravine',
      detail: ravineOn
        ? 'Steep walls along w₁ (λ=100) and gentle floor along w₂ (λ=1) defeat isotropic step sizes!'
        : 'Uniform curvature across all axes.',
    },
    {
      index: 1,
      id: 'first-moment',
      label:
        optimizer >= 1
          ? `1st Moment EMA: mₜ = ${beta1.toFixed(2)}·mₜ₋₁ + (1−β₁)·gₜ`
          : 'No Momentum: Raw Gradient Bounces Wall-to-Wall!',
      codeLine: 2,
      archNodeId: 'mom',
      soundEvent: optimizer === 0 && ravineOn ? 'spill' : 'transform',
      activeChannels: optimizer === 0 && ravineOn ? [0, 1, 4] : [0, 1],
      intensity: optimizer === 0 && ravineOn ? 0.94 : 0.8,
      durationMult: 1.0,
      visualPhase: 'momentum',
      detail:
        optimizer >= 1
          ? 'Opposite-sign wall oscillations cancel out in the EMA while consistent valley slope accelerates!'
          : 'Vanilla SGD wastes 95% of its motion oscillating perpendicular to the valley floor.',
    },
    {
      index: 2,
      id: 'second-moment',
      label:
        optimizer >= 2
          ? '2nd Moment √v̂ₜ: Normalize Steep & Flat Axes (1×)'
          : 'No Per-Axis Scaling (RMSProp/Adam Off)',
      codeLine: 3,
      archNodeId: 'adapt',
      soundEvent: optimizer >= 2 ? 'index' : 'transform',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'adapt',
      detail:
        optimizer >= 2
          ? 'Dividing by √(v̂ₜ) + ε shrinks steps on steep w₁ and amplifies progress along flat w₂!'
          : 'Single global learning rate struggles to balance steep vs flat parameter axes.',
    },
    {
      index: 3,
      id: 'weight-decay',
      label:
        optimizer === 3
          ? `AdamW Decoupled Decay: θ ← θ(1 − η·${weightDecay.toFixed(2)})`
          : optimizer === 2
            ? 'Coupled L2 Inside Adam (Distorted by √v̂ₜ!)'
            : `Standard L2 Weight Decay (λ=${weightDecay.toFixed(2)})`,
      codeLine: 4,
      archNodeId: 'decay',
      soundEvent: optimizer === 3 && wdNeeded ? 'join' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'decay',
      detail:
        optimizer === 3
          ? 'Decoupled weight decay regularizes every weight uniformly regardless of gradient variance (Gen Gap 0.018)!'
          : optimizer === 2
            ? 'Coupled L2 gets divided by √v̂ₜ, under-regularizing large-gradient parameters (Gen Gap 0.056).'
            : 'Weight decay shrinks parameter norm directly.',
    },
    {
      index: 4,
      id: 'emit-opt',
      label: `${stepsToConv} Steps · Val Loss ${valLoss} (${optStatus})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: optStatus === 'ADAMW OPTIMAL' || optStatus === 'CONVERGED' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Optimizer: ${OPTIMIZERS[optimizer]} · Zig-Zag: ${zigzagRatio} · Gen Gap: ${genGap}.`,
    },
  ];

  return {
    optimizer,
    optimizerName: OPTIMIZERS[optimizer],
    beta1,
    weightDecay,
    ravineOn,
    stepsToConv,
    genGap,
    valLoss,
    zigzagRatio,
    optStatus,
    audioChannels: ['Ravine Grad', '1st Moment β₁', '2nd Moment √v̂', 'Decoupled WD', 'Val Converge'],
    metrics: [
      { id: 'zig', label: 'Zig-Zag', value: zigzagRatio },
      { id: 'steps', label: 'Steps', value: String(stepsToConv) },
      { id: 'gap', label: 'Gen Gap', value: String(genGap) },
      { id: 'loss', label: 'Val Loss', value: String(valLoss) },
      { id: 'stat', label: 'Status', value: optStatus },
    ],
    steps,
  };
}

export const MOMENTUM_ADAM_TOPIC = {
  id: 'momentum-rmsprop-adam',
  groupId: 'optimization-evaluation',
  wave: 2,
  accent: '#a78bfa',
  codeLang: 'python',
  fallbackTitle: 'Momentum, RMSProp & AdamW',
  fallbackSummary:
    'Race Vanilla SGD, Heavy-Ball Momentum, Coupled Adam, and Decoupled AdamW down a 3D 100:1 anisotropic ravine to see why √v̂ₜ scaling and decoupled weight decay dominate deep learning.',
  params: [
    {
      id: 'optimizer',
      label: 'Optimizer',
      kind: 'enum',
      options: [
        { value: 0, label: 'Vanilla SGD' },
        { value: 1, label: 'SGD + Momentum' },
        { value: 2, label: 'Adam (Coupled L2)' },
        { value: 3, label: 'AdamW (Decoupled WD)' },
      ],
      default: 3,
      tierDefaults: { basic: 3, intermediate: 0, advanced: 2 },
    },
    {
      id: 'beta1',
      label: 'Momentum β₁',
      kind: 'range',
      min: 0.0,
      max: 0.95,
      step: 0.05,
      default: 0.9,
      tierDefaults: { basic: 0.9, intermediate: 0.0, advanced: 0.6 },
    },
    {
      id: 'weightDecay',
      label: 'Weight Decay λ',
      kind: 'range',
      min: 0.0,
      max: 0.1,
      step: 0.02,
      default: 0.04,
      tierDefaults: { basic: 0.04, intermediate: 0.02, advanced: 0.0 },
    },
    {
      id: 'ravineOn',
      label: 'Curvature Geometry',
      kind: 'enum',
      options: [
        { value: 0, label: 'Isotropic Bowl (1:1)' },
        { value: 1, label: 'Anisotropic Ravine (100:1)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'AdamW Adaptive First/Second Moment & Decoupled Weight Decay Loop',
    nodes: [
      { id: 'grad', label: 'Mini-Batch Grad gₜ', role: 'Compute anisotropic parameter gradients', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'mom', label: '1st Moment m̂ₜ', role: 'EMA β₁ damps ravine oscillation', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'adapt', label: '2nd Moment √v̂ₜ', role: 'Per-parameter curvature normalization', pos: [0, -0.2, 0], accent: '#818cf8' },
      { id: 'decay', label: 'Decoupled WD λθ', role: 'Apply weight decay outside √v̂ₜ', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Generalization Gate', role: 'Fast convergence + tight val gap', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['grad', 'mom'],
      ['mom', 'adapt'],
      ['adapt', 'decay'],
      ['decay', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Momentum cancels zig-zag oscillations via an EMA of past gradients (mₜ); RMSProp/Adam normalizes each axis by its root-mean-square gradient (√vₜ); AdamW decouples weight decay from adaptive scaling.',
      codeLines: [
        '# Standard LLM / Deep Learning Optimizer: PyTorch AdamW',
        'opt = torch.optim.AdamW(',
        '    model.parameters(), lr=3e-4,',
        '    betas=(0.9, 0.95), eps=1e-8,',
        '    weight_decay=0.04,  # decoupled from adaptive √v̂!',
        ')',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does AdamW (Decoupled Weight Decay) generalize reliably better than classic Adam with L2 regularization added to the loss?',
        choices: [
          { id: 'decouple', label: 'In classic Adam the L2 term λw is divided by adaptive √v̂ₜ, shrinking regularization on large-gradient weights; AdamW decays weights directly outside √v̂ₜ' },
          { id: 'nomom', label: 'AdamW removes first-moment momentum β₁ completely' },
          { id: 'exact', label: 'AdamW computes the exact full Hessian inverse at every step' },
        ],
        correctChoiceId: 'decouple',
        successFeedback: 'Spot on! Decoupling weight decay ensures uniform L2 shrinkage across all parameters regardless of gradient scale, cutting generalization gap sharply.',
        hintFeedback: 'Switch between Adam (Coupled L2) and AdamW (Decoupled WD) and compare Gen Gap!',
      },
    },
    intermediate: {
      summary:
        'In a 100:1 anisotropic ravine, Vanilla SGD zig-zags wall-to-wall for 460 steps! Adding heavy-ball Momentum or adaptive √v̂ₜ scaling collapses convergence under 85 steps.',
      codeLines: [
        '# Escape 100:1 anisotropic ravine with Momentum or AdamW',
        'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
        '# Or adaptive per-parameter scaling via AdamW:',
        'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
        'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
        '# Steps drop from 460 (SGD) -> ~44 (AdamW)!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Escape the Ravine Zig-Zag: Vanilla SGD takes 460 steps in the 100:1 ravine! Upgrade optimizer & β₁ to hit Steps <= 85 and Val Loss <= 0.14.',
        check: (params, sim) =>
          sim.ravineOn === 1 && sim.stepsToConv <= 85 && sim.valLoss <= 0.14,
        successFeedback: 'Zig-zag crushed! Momentum / adaptive scaling glided straight down the 100:1 valley floor.',
        hintFeedback: 'Keep 100:1 Ravine active; switch to SGD + Momentum or AdamW and raise Momentum β₁ >= 0.85.',
      },
    },
    advanced: {
      summary:
        'Coupled Adam converges fast in a ravine but leaves a 0.056 generalization gap because √v̂ₜ distorts L2 penalties. Upgrade to AdamW with β₁ >= 0.85 and decoupled λ ∈ [0.02, 0.08] for optimal generalization.',
      codeLines: [
        '# Staff LLM optimizer recipe: AdamW with weight-decay param groups',
        'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
        'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
        'opt = torch.optim.AdamW([',
        '    {"params": decay_params, "weight_decay": 0.04},',
        '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff AdamW Mastery: Fix Coupled Adam + weak β₁ = 0.60 + λ = 0.00 in the 100:1 Ravine to hit Status = ADAMW OPTIMAL (Steps <= 55, Gen Gap <= 0.025)!',
        check: (params, sim) =>
          sim.ravineOn === 1 &&
          sim.optimizer === 3 &&
          sim.stepsToConv <= 55 &&
          sim.genGap <= 0.025 &&
          sim.optStatus === 'ADAMW OPTIMAL',
        successFeedback: 'Optimal AdamW! Adaptive √v̂ₜ crushed the 100:1 ravine in ~44 steps while decoupled decay tightened Gen Gap to 0.018.',
        hintFeedback: 'Keep 100:1 Ravine; select AdamW (Decoupled WD), set Momentum β₁ >= 0.85, and Weight Decay λ = 0.04.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `w = 1.0; g = 4.0; v = 16.0; lr = 0.1; wd = 0.04`,
    runnableCode: `adam_l2_step = lr * (g + wd * w) / (v**0.5 + 1e-8)
adamw_step = lr * g / (v**0.5 + 1e-8) + lr * wd * w
print({'coupled_decay_contrib': round(lr * wd * w / (v**0.5), 5), 'decoupled_wd_contrib': round(lr * wd * w, 5), 'ratio': round((lr*wd*w) / (lr*wd*w/(v**0.5)), 1)})`,
    expectedCheck: 'decoupled_wd_contrib',
  },
  simulate: simulateMomentumAdam,
};
