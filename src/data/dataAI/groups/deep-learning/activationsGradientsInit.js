/**
 * Wave 2 · Group 8 · Topic 2: Activations, Gradients & Init
 * (`deep-learning/activations-gradients-init`)
 * Pure-JS deterministic simulator for Sigmoid vanishing (0.25^L), ReLU dying neurons,
 * GELU/SwiGLU smooth gradient flow, and Naive vs Xavier/He variance-preserving init.
 */

const ACTIVATIONS = ['Sigmoid (Max σ′=0.25)', 'ReLU (Dead < 0)', 'GELU / SwiGLU (Smooth)'];
const INIT_SCHEMES = ['Tiny N(0, 0.01)', 'Large N(0, 1.0)', 'He / Kaiming √(2/n)'];

export function simulateActivationsInit(rawParams = {}, tier = 'basic') {
  const activation = Math.max(0, Math.min(2, Math.round(Number(rawParams.activation ?? 2))));
  const initScheme = Math.max(0, Math.min(2, Math.round(Number(rawParams.initScheme ?? 2))));
  const depth = Math.max(8, Math.min(48, Math.round(Number(rawParams.depth ?? 24))));

  // Per-layer gradient gain multiplier
  let perLayerGain;
  if (activation === 0) {
    perLayerGain = initScheme === 1 ? 0.55 : 0.25; // Sigmoid saturates hard!
  } else if (initScheme === 0) {
    perLayerGain = 0.45; // Tiny weights kill signal
  } else if (initScheme === 1) {
    perLayerGain = 1.38; // Naive unit-std weights explode exponentially!
  } else {
    perLayerGain = activation === 2 ? 0.995 : 0.98; // He/Kaiming preserves variance ~1.0!
  }

  const gradRatioRaw = Math.pow(perLayerGain, Math.min(depth, 32));
  const vanished = gradRatioRaw < 0.05;
  const exploded = gradRatioRaw > 20;
  const gradLabel = exploded ? '>1e4 (EXPLODE!)' : vanished ? '<1e-4 (VANISH!)' : gradRatioRaw.toFixed(2);

  // Dead neurons %: ReLU drops ~18% on naive init, ~5% even with He; GELU/SwiGLU keeps 0%!
  const deadPct = activation === 1 ? (initScheme === 2 ? 6 : 38) : 0;
  const actVar = exploded ? 999 : vanished ? 0.001 : Number((0.96 + (activation === 2 ? 0.04 : -0.05)).toFixed(2));

  const statusLabel = exploded
    ? 'EXPLODING!'
    : vanished
      ? 'VANISHING!'
      : activation === 2 && initScheme === 2 && deadPct === 0
        ? 'SWIGLU HEALTHY'
        : 'UNIT VARIANCE';

  const steps = [
    {
      index: 0,
      id: 'init-weights',
      label: `Initialize ${depth} Layers: ${INIT_SCHEMES[initScheme]}`,
      codeLine: 1,
      archNodeId: 'init',
      soundEvent: initScheme === 2 ? 'scan' : 'spill',
      activeChannels: initScheme === 2 ? [0] : [0, 4],
      intensity: initScheme === 2 ? 0.68 : 0.9,
      durationMult: 0.9,
      visualPhase: 'init',
      detail:
        initScheme === 2
          ? 'He/Kaiming scales W ~ N(0, √(2/fan_in)) to hold forward & backward variance strictly at 1.0.'
          : initScheme === 1
            ? 'Unscaled N(0, 1) weights multiply variance by fan_in at every layer → exponential explosion!'
            : 'Tiny N(0, 0.01) weights crush activations toward 0 within 5 layers!',
    },
    {
      index: 1,
      id: 'apply-act',
      label: `Non-Linearity: ${ACTIVATIONS[activation]}`,
      codeLine: 2,
      archNodeId: 'act',
      soundEvent: activation === 0 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'act',
      detail:
        activation === 2
          ? 'Smooth non-monotonic GELU / gated SwiGLU preserves gradient flow across negative pre-activations (0% dead).'
          : activation === 1
            ? 'ReLU avoids positive saturation (slope 1) but zeroes gradients for z < 0 (dying ReLU risk).'
            : 'Sigmoid derivative maxes at 0.25 and vanishes near 0 when |z| > 4!',
    },
    {
      index: 2,
      id: 'forward-var',
      label: `Layer ${depth} Activation Variance = ${exploded ? '∞' : actVar}`,
      codeLine: 3,
      archNodeId: 'var',
      soundEvent: exploded || vanished ? 'spill' : 'index',
      activeChannels: exploded || vanished ? [1, 2, 4] : [1, 2],
      intensity: exploded || vanished ? 0.94 : 0.8,
      durationMult: 1.0,
      visualPhase: 'variance',
      detail: exploded
        ? 'Activations overflowed float range into NaN!'
        : vanished
          ? 'Activations collapsed to constant zero — deep layers receive zero signal!'
          : `Healthy unit variance (~${actVar}) propagated across all ${depth} layers.`,
    },
    {
      index: 3,
      id: 'backward-jacobian',
      label: `Jacobian Product ‖∂L/∂x₁‖ = ${gradLabel} · Dead ${deadPct}%`,
      codeLine: 4,
      archNodeId: 'grad',
      soundEvent: exploded || vanished ? 'spill' : 'join',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'jacobian',
      detail: `Chain-rule product across ${depth} layers: gain ≈ ${perLayerGain}^${depth}.`,
    },
    {
      index: 4,
      id: 'emit-act',
      label: `Signal Flow: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: !exploded && !vanished ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Activation: ${ACTIVATIONS[activation]} · Init: ${INIT_SCHEMES[initScheme]} · Dead: ${deadPct}%.`,
    },
  ];

  return {
    activation,
    activationName: ACTIVATIONS[activation],
    initScheme,
    initName: INIT_SCHEMES[initScheme],
    depth,
    perLayerGain,
    gradRatioRaw,
    gradLabel,
    vanished,
    exploded,
    deadPct,
    actVar,
    statusLabel,
    audioChannels: ['Weight Init', 'Activation', 'Fwd Variance', 'Bwd Jacobian', 'Signal Health'],
    metrics: [
      { id: 'var', label: 'Act Var', value: exploded ? '∞!' : String(actVar) },
      { id: 'grad', label: 'Grad Norm', value: gradLabel },
      { id: 'dead', label: 'Dead Units', value: `${deadPct}%` },
      { id: 'depth', label: 'Depth L', value: String(depth) },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const ACTIVATIONS_INIT_TOPIC = {
  id: 'activations-gradients-init',
  groupId: 'deep-learning',
  wave: 2,
  accent: '#c084fc',
  codeLang: 'python',
  fallbackTitle: 'Activations, Gradients & Init',
  fallbackSummary:
    'Watch activation variance & backward Jacobians across 48 3D layers—vanishing under Sigmoid (0.25^L), exploding under naive N(0,1), and holding rock-steady with GELU/SwiGLU + He Init.',
  params: [
    {
      id: 'activation',
      label: 'Activation Function',
      kind: 'enum',
      options: [
        { value: 0, label: 'Sigmoid (Vanishes!)' },
        { value: 1, label: 'ReLU (Dead Units)' },
        { value: 2, label: 'GELU / SwiGLU (Smooth)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'initScheme',
      label: 'Weight Initialization',
      kind: 'enum',
      options: [
        { value: 0, label: 'Tiny N(0, 0.01)' },
        { value: 1, label: 'Large N(0, 1.0)' },
        { value: 2, label: 'He / Kaiming √(2/n)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 1, advanced: 1 },
    },
    {
      id: 'depth',
      label: 'Network Depth (L)',
      kind: 'range',
      min: 8,
      max: 48,
      step: 8,
      default: 24,
      tierDefaults: { basic: 24, intermediate: 32, advanced: 48 },
    },
  ],
  architecture: {
    title: 'Variance-Preserving Initialization & Smooth Non-Linear Signal Flow',
    nodes: [
      { id: 'init', label: 'He / Kaiming Init', role: 'Scale W std = √(2 / fan_in)', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'act', label: 'GELU / SwiGLU', role: 'Smooth gated non-linearity (0% dead)', pos: [-1.3, 0.1, 0.45], accent: '#c084fc' },
      { id: 'var', label: 'Forward Var ~ 1.0', role: 'Prevent activation collapse or NaN', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'grad', label: 'Jacobian Chain', role: 'Keep ∏‖J_l‖ near 1 across 48 layers', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Trainable Deep Net', role: 'Healthy gradients down to Layer 1', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['init', 'act'],
      ['act', 'var'],
      ['var', 'grad'],
      ['grad', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Deep signal propagation is a multiplicative product across L layers: gains < 1 vanish exponentially, gains > 1 explode. Variance-preserving initialization (Xavier/He) plus GELU/SwiGLU locks the gain near 1.0.',
      codeLines: [
        '# Modern LLM FFN block: SwiGLU + Kaiming variance initialization',
        'class SwiGLU(nn.Module):',
        '    def __init__(self, d, hidden):',
        '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
        '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
        '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do deep networks using Sigmoid activations suffer severe vanishing gradients in early layers?',
        choices: [
          { id: 'quarter', label: 'Sigmoid’s derivative σ′(z) <= 0.25 everywhere; multiplying <= 0.25 across 24 layers shrinks gradients to ~0.25²⁴ ≈ 10⁻¹⁵' },
          { id: 'negative', label: 'Sigmoid outputs negative values that cancel positive weights' },
          { id: 'memory', label: 'Sigmoid cannot be differentiated by reverse-mode autodiff' },
        ],
        correctChoiceId: 'quarter',
        successFeedback: 'Spot on! Every Sigmoid layer cuts gradient magnitude by at least 4×—exponentially starving Layer 1!',
        hintFeedback: 'Switch Activation Function to Sigmoid and watch Grad Norm collapse to <1e-4 (VANISH!)!',
      },
    },
    intermediate: {
      summary:
        'Pairing Sigmoid or naive N(0, 1.0) weights across 32 layers destroys signal propagation before training even starts. Switch to He/Kaiming Init + non-saturating activations.',
      codeLines: [
        '# Fix vanishing/exploding init with He/Kaiming scaling',
        'for m in model.modules():',
        '    if isinstance(m, nn.Linear):',
        '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
        '        nn.init.zeros_(m.bias)',
        '# Forward & backward variance stay near 1.0 across 32+ layers!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Restore Deep Signal: Sigmoid + Large N(0,1) vanished across 32 layers! Achieve Act Var ≈ 1.0 and Grad Norm inside [0.4, 1.5] (no vanish/explode).',
        check: (params, sim) =>
          sim.depth >= 32 && !sim.vanished && !sim.exploded && sim.initScheme === 2 && sim.activation >= 1,
        successFeedback: 'Signal restored! He/Kaiming Init + non-saturating activation preserved unit variance across all 32 layers.',
        hintFeedback: 'Keep Depth >= 32; select ReLU or GELU/SwiGLU and He / Kaiming √(2/n) initialization.',
      },
    },
    advanced: {
      summary:
        'At 48 layers deep, ReLU still suffers dying units while unscaled N(0,1) explodes >1e4. Combine GELU/SwiGLU (0% dead) + He/Kaiming Init for clean unit-variance deep propagation.',
      codeLines: [
        '# 48-layer deep Transformer FFN: SwiGLU + variance-scaled init',
        'def init_deep_mlp(module, depth=48):',
        '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
        '    # Scale residual out-projection by 1/sqrt(2*depth) for 48+ layers',
        '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
        '# Result: 0% dead neurons & ~1.0 gradient norm down to Layer 1!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 48-Layer Propagation: Fix ReLU + Large N(0,1) explosion to achieve Status = SWIGLU HEALTHY (Dead Units = 0%, Grad Norm stable)!',
        check: (params, sim) =>
          sim.depth >= 48 &&
          sim.activation === 2 &&
          sim.initScheme === 2 &&
          sim.deadPct === 0 &&
          !sim.vanished &&
          !sim.exploded &&
          sim.statusLabel === 'SWIGLU HEALTHY',
        successFeedback: 'Pristine 48-layer propagation! GELU/SwiGLU + He Init kept 0% dead neurons and smooth unit-variance gradients.',
        hintFeedback: 'Keep Depth = 48; switch to GELU / SwiGLU and He / Kaiming √(2/n) initialization.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `depth = 24`,
    runnableCode: `sig_grad = 0.25 ** depth
gelu_he_grad = 0.995 ** depth
print({'sigmoid_24L_grad': f'{sig_grad:.2e}', 'gelu_he_24L_grad': round(gelu_he_grad, 3)})`,
    expectedCheck: 'gelu_he_24L_grad',
  },
  simulate: simulateActivationsInit,
};
