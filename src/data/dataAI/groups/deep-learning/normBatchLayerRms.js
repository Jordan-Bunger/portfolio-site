/**
 * Wave 2 · Group 8 · Topic 3: BatchNorm, LayerNorm & RMSNorm
 * (`deep-learning/norm-batch-layer-rms`)
 * Pure-JS deterministic simulator comparing BatchNorm (batch-axis noise on small B),
 * LayerNorm (per-token feature axis), RMSNorm (mean-free LLM speedup), and Pre-LN vs Post-LN.
 */

const NORM_TYPES = ['BatchNorm (Batch Axis)', 'LayerNorm (Feature Axis)', 'RMSNorm (Root-Mean-Sq)'];
const PLACEMENTS = ['Post-LN (Original 2017)', 'Pre-LN (Modern LLM)'];

export function simulateNormLayers(rawParams = {}, tier = 'basic') {
  const normType = Math.max(0, Math.min(2, Math.round(Number(rawParams.normType ?? 2))));
  const placement = Math.max(0, Math.min(1, Math.round(Number(rawParams.placement ?? 1))));
  const microBatch = Math.max(1, Math.min(32, Math.round(Number(rawParams.microBatch ?? 2))));
  const depth = Math.max(12, Math.min(64, Math.round(Number(rawParams.depth ?? 48))));

  // BatchNorm collapses when micro-batch <= 4 (noisy variance + train/eval drift!)
  const batchBroken = normType === 0 && microBatch <= 4;
  const batchIndep = normType >= 1;
  // Post-LN becomes unstable at depth >= 32 without delicate warmup
  const postLnUnstable = placement === 0 && depth >= 32;

  // RMSNorm drops mean subtraction & shift bias -> ~1.35x faster norm kernel!
  const normSpeedX = normType === 2 ? 1.38 : normType === 1 ? 1.0 : 0.92;
  const gradSpike = postLnUnstable ? 14.5 : batchBroken ? 9.2 : 1.08;
  const stable = !batchBroken && !postLnUnstable;

  const statusLabel = batchBroken
    ? 'SMALL-B FAIL!'
    : postLnUnstable
      ? 'POST-LN SPIKE!'
      : normType === 2 && placement === 1
        ? 'LLM OPTIMAL'
        : 'STABLE NORM';

  const steps = [
    {
      index: 0,
      id: 'slice-axis',
      label:
        normType === 0
          ? `BatchNorm: Slice Across Micro-Batch B=${microBatch} ${batchBroken ? '(NOISY!)' : ''}`
          : normType === 1
            ? 'LayerNorm: Slice Across Feature Dim D (Per Token)'
            : 'RMSNorm: Scale by √(mean(x²)) Only (No Mean Centering!)',
      codeLine: 1,
      archNodeId: 'axis',
      soundEvent: batchBroken ? 'spill' : 'scan',
      activeChannels: batchBroken ? [0, 4] : [0],
      intensity: batchBroken ? 0.94 : 0.68,
      durationMult: 0.9,
      visualPhase: 'axis',
      detail: batchBroken
        ? `Micro-batch B=${microBatch} gives wildly inaccurate batch mean/variance & severe train/eval mismatch!`
        : normType === 2
          ? 'Omitting mean centering saves a full reduction pass over memory while matching LayerNorm quality!'
          : 'Normalizing along D makes every token 100% independent of batch size and sequence padding.',
    },
    {
      index: 1,
      id: 'compute-stats',
      label: `Norm Kernel Speed = ${normSpeedX}× · Batch-Independent: ${batchIndep ? 'YES' : 'NO'}`,
      codeLine: 2,
      archNodeId: 'stats',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'stats',
      detail: `RMSNorm cuts elementwise memory reads/writes by ~28% compared to full LayerNorm (${normSpeedX}×).`,
    },
    {
      index: 2,
      id: 'place-block',
      label:
        placement === 1
          ? `Pre-LN Placement: x + Sublayer(Norm(x)) (${depth}L Stable)`
          : `Post-LN Placement: Norm(x + Sublayer(x)) ${postLnUnstable ? '(UNSTABLE!)' : ''}`,
      codeLine: 3,
      archNodeId: 'place',
      soundEvent: postLnUnstable ? 'spill' : 'index',
      activeChannels: postLnUnstable ? [1, 2, 4] : [1, 2],
      intensity: postLnUnstable ? 0.94 : 0.82,
      durationMult: 1.0,
      visualPhase: 'placement',
      detail:
        placement === 1
          ? 'Pre-LN leaves the residual skip path completely unnormalized — clean identity gradients across 64+ layers!'
          : 'Post-LN places Norm directly across the residual path, distorting early gradients at deep depths!',
    },
    {
      index: 3,
      id: 'eval-parity',
      label: batchIndep
        ? 'Train / Eval Exact Parity (Zero Running-Stats Drift)'
        : 'Train / Eval Running-Mean Drift Hazard!',
      codeLine: 4,
      archNodeId: 'eval-sync',
      soundEvent: batchIndep ? 'join' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'parity',
      detail: batchIndep
        ? 'LayerNorm & RMSNorm execute identically at training and single-token inference!'
        : 'BatchNorm relies on EMA running stats during eval() which diverge under small micro-batches.',
    },
    {
      index: 4,
      id: 'emit-norm',
      label: `Grad Norm ${gradSpike} · ${normSpeedX}× (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: stable ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `${NORM_TYPES[normType]} + ${PLACEMENTS[placement]} · Status: ${statusLabel}.`,
    },
  ];

  return {
    normType,
    normName: NORM_TYPES[normType],
    placement,
    placementName: PLACEMENTS[placement],
    microBatch,
    depth,
    batchBroken,
    batchIndep,
    postLnUnstable,
    normSpeedX,
    gradSpike,
    stable,
    statusLabel,
    audioChannels: ['Tensor Slice', 'Mean/RMS', 'Pre/Post-LN', 'Eval Parity', 'Norm Speed'],
    metrics: [
      { id: 'indep', label: 'Batch Indep', value: batchIndep ? 'YES' : 'NO!' },
      { id: 'spd', label: 'Kernel Spd', value: `${normSpeedX}x` },
      { id: 'grad', label: 'Grad Ratio', value: String(gradSpike) },
      { id: 'stab', label: 'Stability', value: stable ? 'STABLE' : 'UNSTABLE!' },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const NORM_LAYERS_TOPIC = {
  id: 'norm-batch-layer-rms',
  groupId: 'deep-learning',
  wave: 2,
  accent: '#c084fc',
  codeLang: 'python',
  fallbackTitle: 'BatchNorm, LayerNorm & RMSNorm',
  fallbackSummary:
    'Slice a 3D [B × T × D] activation tensor along Batch vs. Feature axes, watch BatchNorm break at tiny micro-batches, and see why Pre-LN RMSNorm powers modern LLMs.',
  params: [
    {
      id: 'normType',
      label: 'Norm Layer',
      kind: 'enum',
      options: [
        { value: 0, label: 'BatchNorm (Batch Axis)' },
        { value: 1, label: 'LayerNorm (Feature Axis)' },
        { value: 2, label: 'RMSNorm (Fast LLM)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'placement',
      label: 'Residual Placement',
      kind: 'enum',
      options: [
        { value: 0, label: 'Post-LN (2017)' },
        { value: 1, label: 'Pre-LN (Modern LLM)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'microBatch',
      label: 'Micro-Batch Size (B)',
      kind: 'range',
      min: 1,
      max: 32,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 2, advanced: 1 },
    },
    {
      id: 'depth',
      label: 'Model Depth (L)',
      kind: 'range',
      min: 12,
      max: 64,
      step: 12,
      default: 48,
      tierDefaults: { basic: 48, intermediate: 48, advanced: 60 },
    },
  ],
  architecture: {
    title: '3D Tensor [B × T × D] Normalization Axes & Pre-LN RMSNorm Block',
    nodes: [
      { id: 'axis', label: '[B × T × D] Slicer', role: 'Batch axis vs per-token Feature D axis', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'stats', label: 'RMS / Layer Stats', role: 'Omit mean centering for ~1.38× speed', pos: [-1.3, 0.1, 0.45], accent: '#c084fc' },
      { id: 'place', label: 'Pre-LN Residual', role: 'x + F(RMSNorm(x)) keeps identity highway', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'eval-sync', label: 'Train/Eval Parity', role: 'Zero running-stats drift at B = 1', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Stable LLM Block', role: 'Fast, batch-free 60-layer stability', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['axis', 'stats'],
      ['stats', 'place'],
      ['place', 'eval-sync'],
      ['eval-sync', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'BatchNorm normalizes across examples in a batch (great for big-batch CNNs); LayerNorm normalizes across features D per token; RMSNorm drops mean-centering for faster LLM execution.',
      codeLines: [
        '# Modern LLM Pre-LN RMSNorm Block (Llama / Gemma / Qwen)',
        'class RMSNorm(nn.Module):',
        '    def __init__(self, d, eps=1e-6):',
        '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
        '    def forward(self, x):',
        '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do Transformers and LLMs use LayerNorm or RMSNorm instead of BatchNorm?',
        choices: [
          { id: 'token', label: 'Variable sequence lengths and tiny per-GPU micro-batches (B = 1–4) make batch statistics noisy; LayerNorm/RMSNorm normalize strictly per token across D' },
          { id: 'params', label: 'BatchNorm has 100× more learnable parameters than LayerNorm' },
          { id: 'noeval', label: 'LayerNorm only runs during training and turns off at inference' },
        ],
        correctChoiceId: 'token',
        successFeedback: 'Spot on! Per-token normalization along feature dim D works identically whether batch size is 1 or 1,024!',
        hintFeedback: 'Switch Norm Layer to BatchNorm at Micro-Batch B = 2 and watch Status turn SMALL-B FAIL!!',
      },
    },
    intermediate: {
      summary:
        'BatchNorm + Post-LN at micro-batch B = 2 and 48 layers fails both batch statistics AND deep gradient stability. Switch to Feature-axis Norm + Pre-LN placement.',
      codeLines: [
        '# Pre-LN Transformer Block: clean unnormalized residual highway',
        'def forward(self, x):',
        '    x = x + self.attn(self.norm1(x))  # Pre-LN keeps skip path clean!',
        '    x = x + self.mlp(self.norm2(x))',
        '    return x',
        '# Stable even at micro_batch=1 and 48+ layers without fragile warmup!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Small-Batch Deep Instability: BatchNorm + Post-LN failed at B = 2 & 48 layers! Hit Batch Indep = YES and Stability = STABLE.',
        check: (params, sim) =>
          sim.microBatch <= 2 && sim.depth >= 48 && sim.batchIndep && sim.stable,
        successFeedback: 'Rock-solid stability! Per-token Feature Norm + Pre-LN eliminated both small-batch noise and deep gradient spikes.',
        hintFeedback: 'Keep Micro-Batch <= 2 & Depth >= 48; choose LayerNorm or RMSNorm and Pre-LN placement.',
      },
    },
    advanced: {
      summary:
        'At 60 layers and B = 1 inference/micro-batch, Pre-LN RMSNorm delivers exact train/eval parity, 60-layer stability, AND ~1.38× faster normalization kernels than LayerNorm.',
      codeLines: [
        '# PyTorch 2.4+ native fused RMSNorm inside 60-layer Pre-LN LLM',
        'norm = nn.RMSNorm(d_model, eps=1e-6)  # ~1.38x faster than LayerNorm!',
        'def llm_layer(x, attn, swiglu):',
        '    x = x + attn(norm(x))',
        '    return x + swiglu(norm(x))',
        '# Zero batch dependence · Zero mean-centering overhead!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 60-Layer LLM Norm: At Micro-Batch B = 1 & Depth = 60, achieve Status = LLM OPTIMAL (Batch Indep = YES, Kernel Spd >= 1.3x, STABLE)!',
        check: (params, sim) =>
          sim.microBatch === 1 &&
          sim.depth >= 60 &&
          sim.normType === 2 &&
          sim.placement === 1 &&
          sim.normSpeedX >= 1.3 &&
          sim.statusLabel === 'LLM OPTIMAL',
        successFeedback: 'LLM-optimal normalization! Pre-LN RMSNorm nailed B = 1 parity, 60-layer stability, and 1.38× kernel speedup.',
        hintFeedback: 'Keep B = 1 & Depth = 60; select RMSNorm (Fast LLM) and Pre-LN (Modern LLM).',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; x = [2.0, -1.0, 3.0, 0.0]; eps = 1e-6`,
    runnableCode: `rms = math.sqrt(sum(v*v for v in x) / len(x) + eps)
out = [round(v / rms, 4) for v in x]
print({'rms': round(rms, 4), 'rmsnorm_out': out, 'unit_rms_check': round(math.sqrt(sum(v*v for v in out)/len(out)), 3)})`,
    expectedCheck: 'unit_rms_check',
  },
  simulate: simulateNormLayers,
};
