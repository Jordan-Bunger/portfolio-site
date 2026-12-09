/**
 * Wave 2 · Group 8 · Topic 4: Residual Connections & Skip Highways
 * (`deep-learning/residual-skip-highways`)
 * Pure-JS deterministic simulator for deep degradation in plain stacks vs.
 * identity gradient superhighways ∂y/∂x = I + ∂F/∂x, 2^L path ensembles, & 1/√(2L) scaling.
 */

const SKIP_MODES = ['Plain Stack (No Skip!)', 'Post-LN Residual', 'Pre-LN Identity Highway'];

export function simulateResidualHighways(rawParams = {}, tier = 'basic') {
  const skipMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.skipMode ?? 2))));
  const resScaleOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.resScaleOn ?? 1))));
  const depth = Math.max(12, Math.min(120, Math.round(Number(rawParams.depth ?? 60))));

  // Early layer gradient flow reaching Layer 1
  const earlyGrad = Number(
    (skipMode === 0
      ? Math.max(0.0001, Math.pow(0.84, depth))
      : skipMode === 1
        ? Math.max(0.28, 0.94 - Math.max(0, depth - 40) * 0.0065)
        : resScaleOn
          ? 0.96
          : Math.max(0.74, 0.92 - Math.max(0, depth - 60) * 0.002)).toFixed(3)
  );

  // Variance drift across residual additions: without 1/√(2L) branch scaling, variance grows ~1 + L*0.08!
  const varDriftX = Number(
    (skipMode === 0
      ? 0.02
      : resScaleOn === 1
        ? 1.08
        : Number((1.0 + depth * 0.045).toFixed(2))).toFixed(2)
  );

  const degraded = skipMode === 0 && depth >= 24;
  const valAcc = Number(
    (degraded
      ? Math.max(48, 86 - depth * 0.52)
      : skipMode === 1
        ? Math.min(93.5, 92.4 - Math.max(0, depth - 60) * 0.08)
        : resScaleOn
          ? 95.8
          : 93.4).toFixed(1)
  );

  const statusLabel = degraded
    ? 'DEGRADED!'
    : skipMode === 2 && resScaleOn === 1 && earlyGrad >= 0.9 && varDriftX <= 1.2
      ? 'SUPERHIGHWAY'
      : 'RESIDUAL OK';

  const steps = [
    {
      index: 0,
      id: 'enter-highway',
      label: `Propagate Signal Across ${depth} Layers (${SKIP_MODES[skipMode]})`,
      codeLine: 1,
      archNodeId: 'input',
      soundEvent: degraded ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.68,
      durationMult: 0.9,
      visualPhase: 'input',
      detail: `Testing signal & gradient preservation across a ${depth}-layer deep backbone.`,
    },
    {
      index: 1,
      id: 'branch-add',
      label: skipMode === 0
        ? 'Plain Stack: xₗ₊₁ = F(xₗ) (No Identity Shortcut!)'
        : resScaleOn
          ? `Scaled Skip: x + (1/√2L)·F(x) → Var Drift ${varDriftX}×`
          : `Unscaled Skip: x + F(x) → Var Drift ${varDriftX}×`,
      codeLine: 2,
      archNodeId: 'branch',
      soundEvent: skipMode === 0 || varDriftX > 2.5 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'branch',
      detail:
        skipMode === 0
          ? 'Every layer must painstakingly learn the identity mapping from scratch — accuracy degrades with depth!'
          : resScaleOn
            ? 'Scaling residual output projections by 1/√(2L) prevents variance explosion even at 120 layers!'
            : 'Additive residual stream grows linearly in variance with depth L.',
    },
    {
      index: 2,
      id: 'ensemble-paths',
      label: skipMode >= 1
        ? `Ensemble of 2^${Math.min(depth, 30)}+ Implicit Paths (ResNet View)`
        : 'Single Fragile Serial Path (Depth Bottleneck!)',
      codeLine: 3,
      archNodeId: 'highway',
      soundEvent: skipMode >= 1 ? 'index' : 'spill',
      activeChannels: skipMode >= 1 ? [1, 2] : [1, 2, 4],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'paths',
      detail:
        skipMode >= 1
          ? 'Unrolling skip connections forms an exponential ensemble of shallow + deep sub-networks!'
          : 'Any single near-zero Jacobian kills the entire serial chain.',
    },
    {
      index: 3,
      id: 'backward-superhighway',
      label: `Backward Layer-1 Grad = ${earlyGrad} (${skipMode >= 1 ? 'I + ∂F/∂x' : '∏ ∂F/∂x'})`,
      codeLine: 4,
      archNodeId: 'backgrad',
      soundEvent: earlyGrad < 0.2 ? 'spill' : 'join',
      activeChannels: [2, 3],
      intensity: earlyGrad < 0.2 ? 0.94 : 0.84,
      durationMult: 1.0,
      visualPhase: 'grad',
      detail:
        skipMode >= 1
          ? 'The additive identity term "+ I" lets gradients flow straight from Layer L to Layer 1 unimpeded!'
          : `Serial Jacobian product vanished to ${earlyGrad} before reaching early layers!`,
    },
    {
      index: 4,
      id: 'emit-res',
      label: `Val Acc ${valAcc}% · Drift ${varDriftX}× (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: !degraded ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Depth ${depth} · Early Grad ${earlyGrad} · Status: ${statusLabel}.`,
    },
  ];

  return {
    skipMode,
    skipModeName: SKIP_MODES[skipMode],
    resScaleOn,
    depth,
    earlyGrad,
    varDriftX,
    degraded,
    valAcc,
    statusLabel,
    audioChannels: ['Input Signal', 'Branch Scale', '2^L Paths', 'Identity Grad', 'Deep Acc'],
    metrics: [
      { id: 'grad', label: 'Layer-1 Grad', value: String(earlyGrad) },
      { id: 'drift', label: 'Var Drift', value: `${varDriftX}x` },
      { id: 'acc', label: 'Val Acc', value: `${valAcc}%` },
      { id: 'depth', label: 'Depth L', value: String(depth) },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const RESIDUAL_HIGHWAYS_TOPIC = {
  id: 'residual-skip-highways',
  groupId: 'deep-learning',
  wave: 2,
  accent: '#c084fc',
  codeLang: 'python',
  fallbackTitle: 'Residual Connections & Skip Highways',
  fallbackSummary:
    'Watch backward gradients race unimpeded along a 3D golden identity superhighway (I + ∂F/∂x) across 120 layers while plain stacks vanish into degradation.',
  params: [
    {
      id: 'skipMode',
      label: 'Residual Topology',
      kind: 'enum',
      options: [
        { value: 0, label: 'Plain Stack (No Skip!)' },
        { value: 1, label: 'Post-LN Residual' },
        { value: 2, label: 'Pre-LN Identity Highway' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'resScaleOn',
      label: 'Branch Scaling 1/√(2L)',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Unscaled Sum)' },
        { value: 1, label: 'On (GPT-2 / DeepNet Scale)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'depth',
      label: 'Network Depth (L)',
      kind: 'range',
      min: 12,
      max: 120,
      step: 12,
      default: 60,
      tierDefaults: { basic: 60, intermediate: 60, advanced: 120 },
    },
  ],
  architecture: {
    title: 'Pre-LN Identity Gradient Superhighway & 1/√(2L) Residual Scaling',
    nodes: [
      { id: 'input', label: 'Early Embedding x₀', role: 'Receives direct identity gradient signal', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'branch', label: 'Scaled Residual F(x)', role: '1/√(2L) output projection scaling', pos: [-1.3, -0.35, 0.45], accent: '#c084fc' },
      { id: 'highway', label: 'Identity Highway (+x)', role: 'Unobstructed 2^L path ensemble spine', pos: [0, 0.45, 0], accent: '#fbbf24' },
      { id: 'backgrad', label: 'Backward I + ∂F/∂x', role: 'Zero vanishing across 120 layers', pos: [1.35, 0.15, -0.4], accent: '#a78bfa' },
      { id: 'eval', label: '120-Layer Deep Net', role: 'High accuracy + 1.08× bounded variance', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['input', 'highway'],
      ['input', 'branch'],
      ['branch', 'highway'],
      ['highway', 'backgrad'],
      ['backgrad', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Before ResNet, stacking 60 plain layers performed WORSE than 20 layers—even on training data! Adding a skip connection y = x + F(x) builds an identity highway for both forward signals and backward gradients.',
      codeLines: [
        '# Pre-LN Residual Block with GPT-2 1/sqrt(2*L) residual scaling',
        'class ResidualBlock(nn.Module):',
        '    def __init__(self, d, n_layers):',
        '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
        '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
        '    def forward(self, x): return x + self.ff(self.norm(x))',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'In a residual block y = x + F(x), what exact mathematical term in the backward derivative ∂y/∂x = I + ∂F/∂x lets gradients reach Layer 1 of a 100-layer network cleanly?',
        choices: [
          { id: 'identity', label: 'The additive identity matrix "+ I" creates an unobstructed gradient highway directly to early layers even when ∂F/∂x is tiny' },
          { id: 'dropout', label: 'Residual connections disable backpropagation through F(x)' },
          { id: 'pooling', label: 'Skip connections apply max-pooling to double the gradient norm' },
        ],
        correctChoiceId: 'identity',
        successFeedback: 'Spot on! Because ∂y/∂x = I + ∂F/∂x, gradients flow straight down the "+ I" spine without ever vanishing!',
        hintFeedback: 'Toggle Residual Topology between Plain Stack and Pre-LN Identity Highway and check Layer-1 Grad!',
      },
    },
    intermediate: {
      summary:
        'A 60-layer Plain Stack suffers catastrophic degradation (Layer-1 Grad = 0.0001, Val Acc = 54.8%). Adding a Residual Skip Highway instantly restores gradient flow and lifts accuracy above 91%.',
      codeLines: [
        '# Replace fragile plain stack with skip-connected residual blocks',
        'for block in self.blocks:',
        '    # Plain: x = block(x)          -> Layer-1 Grad ~ 0.0001!',
        '    x = x + block(self.norm(x))    # Identity highway -> Grad ~ 0.96!',
        'return x',
        '# Unrolls into an ensemble of 2^L paths!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Break Deep Degradation: The 60-layer Plain Stack collapsed to 54.8% Val Acc! Restore Layer-1 Grad >= 0.75 and Val Acc >= 92%.',
        check: (params, sim) =>
          sim.depth >= 60 && sim.earlyGrad >= 0.75 && sim.valAcc >= 92.0 && !sim.degraded,
        successFeedback: 'Degradation broken! The residual skip highway restored early-layer gradients and vaulted accuracy past 92%.',
        hintFeedback: 'Keep Depth >= 60 and switch Residual Topology to Pre-LN Identity Highway.',
      },
    },
    advanced: {
      summary:
        'At 120 layers deep, unscaled residuals accumulate 6.4× variance drift along the highway! Pairing Pre-LN Identity Highway with GPT-2/DeepNet 1/√(2L) branch scaling holds variance tight at 1.08×.',
      codeLines: [
        '# Staff 120-layer DeepNet / GPT-2 residual initialization scaling',
        'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
        'for block in model.blocks:',
        '    block.attn.o_proj.weight.data.mul_(scale)',
        '    block.mlp.down_proj.weight.data.mul_(scale)',
        '# Keeps residual stream variance bounded (~1.08x) at 120+ layers!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 120-Layer Backbone: Upgrade Post-LN Unscaled at Depth 120 to Status = SUPERHIGHWAY (Layer-1 Grad >= 0.90, Var Drift <= 1.2x)!',
        check: (params, sim) =>
          sim.depth >= 120 &&
          sim.skipMode === 2 &&
          sim.resScaleOn === 1 &&
          sim.earlyGrad >= 0.9 &&
          sim.varDriftX <= 1.2 &&
          sim.statusLabel === 'SUPERHIGHWAY',
        successFeedback: '120-layer superhighway complete! Pre-LN + 1/√(2L) scaling delivered 0.96 early grad and 1.08× variance drift.',
        hintFeedback: 'Keep Depth = 120; choose Pre-LN Identity Highway and turn Branch Scaling 1/√(2L) ON.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; L = 120`,
    runnableCode: `plain_grad = round(0.84 ** L, 8)
gpt2_scale = round(1.0 / math.sqrt(2 * L), 4)
print({'plain_120L_grad': plain_grad, 'res_branch_scale': gpt2_scale, 'highway_grad': 0.96})`,
    expectedCheck: 'res_branch_scale',
  },
  simulate: simulateResidualHighways,
};
