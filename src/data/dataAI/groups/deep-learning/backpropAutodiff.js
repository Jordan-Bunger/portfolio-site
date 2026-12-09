/**
 * Wave 2 · Group 8 · Topic 1: Autodiff & Reverse-Mode Backprop
 * (`deep-learning/backprop-autodiff`)
 * Pure-JS deterministic simulator for Forward vs. Reverse-Mode AD (VJP),
 * activation memory O(L) vs Gradient Checkpointing O(√L), and bf16 mixed precision.
 */

const AD_MODES = ['Forward-Mode AD (JVP)', 'Reverse-Mode Backprop (VJP)'];

export function simulateBackpropAutodiff(rawParams = {}, tier = 'basic') {
  const adMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.adMode ?? 1))));
  const checkpointOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.checkpointOn ?? 1))));
  const mixedPrecOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.mixedPrecOn ?? 1))));
  const numLayers = Math.max(16, Math.min(96, Math.round(Number(rawParams.numLayers ?? 48))));

  // Reverse-mode computes all P gradients in 1 backward pass; Forward-mode requires P passes!
  const gradPasses = adMode === 1 ? 1 : 4096;
  const dtypeBytes = mixedPrecOn === 1 ? 2 : 4; // bf16 vs fp32

  // Activation VRAM: O(L) without checkpointing vs O(√L) with checkpointing!
  const rawActGb = (numLayers * 0.65 * dtypeBytes) / 2;
  const actVramGb = Number(
    (checkpointOn === 1 ? Math.sqrt(numLayers) * 1.15 * (dtypeBytes / 2) : rawActGb).toFixed(1)
  );
  const vramCapGb = 24.0;
  const oomRisk = actVramGb > vramCapGb;
  const computeMultX = adMode === 0 ? 4096 : checkpointOn === 1 ? 1.33 : 1.0;

  const statusLabel =
    adMode === 0
      ? 'P-PASS BLOWUP!'
      : oomRisk
        ? 'VRAM OOM!'
        : checkpointOn === 1 && mixedPrecOn === 1 && actVramGb <= 16
          ? 'CHECKPOINT OPTIMAL'
          : 'FITS VRAM';

  const steps = [
    {
      index: 0,
      id: 'build-dag',
      label: `Forward Pass: Tape ${numLayers}-Layer Computational DAG (${mixedPrecOn ? 'bf16' : 'fp32'})`,
      codeLine: 1,
      archNodeId: 'forward',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.68,
      durationMult: 0.9,
      visualPhase: 'forward',
      detail: `Evaluated ${numLayers} layers in ${mixedPrecOn ? 'bf16 (2B)' : 'fp32 (4B)'}; building dynamic autograd graph.`,
    },
    {
      index: 1,
      id: 'cache-acts',
      label: checkpointOn
        ? `Activation Checkpointing ON: Store O(√L) = ${actVramGb} GB`
        : `Store All O(L) Activations: ${actVramGb} GB ${oomRisk ? '(> 24 GB OOM!)' : ''}`,
      codeLine: 2,
      archNodeId: 'tape',
      soundEvent: oomRisk ? 'spill' : 'transform',
      activeChannels: oomRisk ? [0, 1, 4] : [0, 1],
      intensity: oomRisk ? 0.96 : 0.78,
      durationMult: 1.0,
      visualPhase: 'tape',
      detail: checkpointOn
        ? 'Discarded intermediate activations and kept √L boundary checkpoints — slashing activation VRAM dramatically!'
        : 'Every layer stashes full forward tensors for backward multiplication, blowing through GPU VRAM!',
    },
    {
      index: 2,
      id: 'ad-direction',
      label: adMode === 1
        ? 'Reverse-Mode VJP: 1 Backward Pass for All Parameters!'
        : `Forward-Mode JVP: Needs ${gradPasses} Passes (1 Per Weight!)`,
      codeLine: 3,
      archNodeId: 'vjp',
      soundEvent: adMode === 0 ? 'spill' : 'index',
      activeChannels: adMode === 0 ? [1, 2, 4] : [1, 2],
      intensity: adMode === 0 ? 0.96 : 0.82,
      durationMult: 1.0,
      visualPhase: 'vjp',
      detail: adMode === 1
        ? 'Vector-Jacobian Products propagate scalar loss sensitivity backward across all layers in O(1) passes.'
        : 'Forward-mode pushes tangents per input parameter — catastrophically slow when P >> 1!',
    },
    {
      index: 3,
      id: 'recompute-trade',
      label: checkpointOn
        ? `Local Segment Recompute (+33% FLOPs → ${computeMultX}× Compute)`
        : `Zero Recompute (${computeMultX}× Compute)`,
      codeLine: 4,
      archNodeId: 'recompute',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'recompute',
      detail: checkpointOn
        ? 'Re-running forward segments on-the-fly during backward trades 33% compute for 3–5× larger models!'
        : 'Fastest backward pass when full activations fit comfortably in VRAM.',
    },
    {
      index: 4,
      id: 'emit-ad',
      label: `VRAM ${actVramGb}/24 GB · ${computeMultX}× FLOPs (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: !oomRisk && adMode === 1 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Mode: ${AD_MODES[adMode]} · Grad Passes: ${gradPasses} · Status: ${statusLabel}.`,
    },
  ];

  return {
    adMode,
    adModeName: AD_MODES[adMode],
    checkpointOn,
    mixedPrecOn,
    numLayers,
    gradPasses,
    actVramGb,
    vramCapGb,
    oomRisk,
    computeMultX,
    statusLabel,
    audioChannels: ['Forward DAG', 'Act Tape', 'Reverse VJP', 'Recompute', 'VRAM Gate'],
    metrics: [
      { id: 'pass', label: 'Grad Passes', value: String(gradPasses) },
      { id: 'vram', label: 'Act VRAM', value: `${actVramGb} GB` },
      { id: 'oom', label: '24GB GPU', value: oomRisk ? 'OOM!' : 'FITS' },
      { id: 'comp', label: 'Compute', value: `${computeMultX}x` },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const BACKPROP_AUTODIFF_TOPIC = {
  id: 'backprop-autodiff',
  groupId: 'deep-learning',
  wave: 2,
  accent: '#c084fc',
  codeLang: 'python',
  fallbackTitle: 'Autodiff & Reverse-Mode Backprop',
  fallbackSummary:
    'Trace forward activations vs. reverse-mode Vector-Jacobian Products on a 3D DAG, and flip Activation Checkpointing + bf16 to turn O(L) GPU OOM into O(√L) memory.',
  params: [
    {
      id: 'adMode',
      label: 'Autodiff Direction',
      kind: 'enum',
      options: [
        { value: 0, label: 'Forward-Mode JVP (Slow!)' },
        { value: 1, label: 'Reverse-Mode Backprop (VJP)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'checkpointOn',
      label: 'Activation Checkpointing',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Store All O(L))' },
        { value: 1, label: 'On (Recompute O(√L))' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'mixedPrecOn',
      label: 'Precision Format',
      kind: 'enum',
      options: [
        { value: 0, label: 'FP32 (4 Bytes)' },
        { value: 1, label: 'BF16 Mixed Precision (2B)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'numLayers',
      label: 'Network Depth (L)',
      kind: 'range',
      min: 16,
      max: 96,
      step: 16,
      default: 48,
      tierDefaults: { basic: 48, intermediate: 64, advanced: 96 },
    },
  ],
  architecture: {
    title: 'Reverse-Mode Autodiff DAG, VJP Tape & Activation Checkpointing',
    nodes: [
      { id: 'forward', label: 'Forward Eval DAG', role: 'Execute ops & record autograd graph', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'tape', label: 'Checkpoint Tape', role: 'Keep O(√L) boundary activations only', pos: [-1.3, 0.1, 0.45], accent: '#c084fc' },
      { id: 'vjp', label: 'Reverse VJP Chain', role: '1 pass yields all P parameter grads', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'recompute', label: 'Segment Recompute', role: '+33% FLOPs saves 3–5× GPU VRAM', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: '24 GB Memory Gate', role: 'Train deep LLMs without CUDA OOM', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['forward', 'tape'],
      ['tape', 'vjp'],
      ['vjp', 'recompute'],
      ['recompute', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Backpropagation is Reverse-Mode Automatic Differentiation: it applies the chain rule from scalar loss L backward via Vector-Jacobian Products (VJPs), obtaining every weight gradient in 1 single pass.',
      codeLines: [
        '# PyTorch Reverse-Mode Backprop + Activation Checkpointing',
        'from torch.utils.checkpoint import checkpoint',
        'with torch.autocast("cuda", dtype=torch.bfloat16):',
        '    for block in model.layers:',
        '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
        'loss = criterion(x, y); loss.backward()  # 1 VJP pass for all weights!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does deep learning universally use Reverse-Mode autodiff (backpropagation) instead of Forward-Mode autodiff to train neural networks?',
        choices: [
          { id: 'onepass', label: 'A neural network maps millions of weights P to 1 scalar loss; Reverse-Mode computes all P gradients in 1 pass instead of P forward passes' },
          { id: 'approx', label: 'Forward-Mode only gives numerical finite-difference approximations' },
          { id: 'nochain', label: 'Reverse-Mode does not require the calculus chain rule' },
        ],
        correctChoiceId: 'onepass',
        successFeedback: 'Spot on! Reverse-Mode costs O(outputs) passes (1 for scalar loss), whereas Forward-Mode costs O(inputs) passes (millions)!',
        hintFeedback: 'Switch Autodiff Direction to Forward-Mode JVP and watch Grad Passes explode from 1 to 4096!',
      },
    },
    intermediate: {
      summary:
        'A 64-layer FP32 model stashing every activation explodes to 83.2 GB—crashing a 24 GB GPU! Enable Activation Checkpointing + BF16 to slash memory to O(√L).',
      codeLines: [
        '# Cure CUDA OOM: wrap Transformer blocks in torch.utils.checkpoint',
        'def forward_with_ckpt(layers, x):',
        '    for layer in layers:',
        '        x = checkpoint(layer, x, use_reentrant=False)',
        '    return x  # Drops O(L) activation memory down to O(sqrt(L))!',
        '# Trades only +33% recompute FLOPs to fit 64+ layers on 24 GB',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure CUDA OOM: A 64-layer FP32 model consumes 83.2 GB VRAM! Fit inside the 24 GB GPU (Act VRAM <= 16 GB, FITS).',
        check: (params, sim) =>
          sim.numLayers >= 64 && !sim.oomRisk && sim.actVramGb <= 16.0 && sim.adMode === 1,
        successFeedback: 'OOM cured! Activation Checkpointing + BF16 crushed 83.2 GB down to ~9.2 GB with only 1.33× compute.',
        hintFeedback: 'Keep Network Depth >= 64; enable Activation Checkpointing and BF16 Mixed Precision.',
      },
    },
    advanced: {
      summary:
        'Training a 96-layer LLM on a single 24 GB card requires the full trifecta: Reverse-Mode VJP (1 pass), Activation Checkpointing (O(√L)), and BF16 activations (2 bytes).',
      codeLines: [
        '# Staff 96-Layer Memory Stack: Reverse VJP + BF16 + Checkpointing',
        'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
        'with scaler_free_ctx:',
        '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
        '    loss = F.cross_entropy(lm_head(h), targets)',
        'loss.backward()  # ~11.3 GB activation VRAM vs 124.8 GB naive!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 96-Layer Training: Fix Forward-Mode + FP32 + O(L) OOM to reach Status = CHECKPOINT OPTIMAL (Grad Passes = 1, Act VRAM <= 14 GB)!',
        check: (params, sim) =>
          sim.numLayers >= 96 &&
          sim.adMode === 1 &&
          sim.checkpointOn === 1 &&
          sim.mixedPrecOn === 1 &&
          sim.actVramGb <= 14.0 &&
          sim.statusLabel === 'CHECKPOINT OPTIMAL',
        successFeedback: 'Memory-optimal backprop! Reverse VJP + BF16 + Checkpointing packed 96 layers into ~11.3 GB VRAM.',
        hintFeedback: 'Keep Depth = 96; enable Reverse-Mode Backprop, Activation Checkpointing, and BF16 Mixed Precision.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; L = 96; gb_per_layer_fp32 = 1.3`,
    runnableCode: `naive_gb = round(L * gb_per_layer_fp32, 1)
ckpt_bf16_gb = round(math.sqrt(L) * 1.15, 1)
print({'naive_fp32_gb': naive_gb, 'ckpt_bf16_gb': ckpt_bf16_gb, 'vram_savings_x': round(naive_gb / ckpt_bf16_gb, 1)})`,
    expectedCheck: 'vram_savings_x',
  },
  simulate: simulateBackpropAutodiff,
};
