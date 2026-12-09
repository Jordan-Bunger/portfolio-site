/**
 * Wave 3 — Post-Training & Adaptation: QLoRA, NF4 & Memory-Efficient Tuning (`qlora-nf4`)
 */

export function simulateQloraNf4(rawParams = {}, tier = 'basic') {
  const basePrecision = Math.max(0, Math.min(2, Math.round(Number(rawParams.basePrecision ?? 2))));
  const doubleQuant = Math.max(0, Math.min(1, Math.round(Number(rawParams.doubleQuant ?? 1))));
  const pagedOptim = Math.max(0, Math.min(1, Math.round(Number(rawParams.pagedOptim ?? 1))));
  const gradCheckpoint = Math.max(0, Math.min(1, Math.round(Number(rawParams.gradCheckpoint ?? 1))));

  // 70B LLM fine-tuning on a single 48 GB GPU (A6000 / L40S)
  const weightsGb = basePrecision === 0 ? 140.0 : basePrecision === 1 ? 37.5 : doubleQuant ? 34.8 : 37.2;
  const optimActGb = (pagedOptim ? 3.4 : 16.5) + (gradCheckpoint ? 2.6 : 22.0);
  const totalVramGb = Number((weightsGb + optimActGb).toFixed(1));
  const fits48Gb = totalVramGb <= 48.0;

  const evalRetentionPct =
    basePrecision === 0 ? 100.0 : basePrecision === 1 ? 87.4 : Number((99.3 - (doubleQuant ? 0.1 : 0)).toFixed(1));

  const statusLabel = !fits48Gb
    ? '48GB VRAM OOM!'
    : basePrecision === 1
    ? 'UNIFORM CLIPPING!'
    : basePrecision === 2 && doubleQuant === 1 && pagedOptim === 1 && gradCheckpoint === 1 && fits48Gb
    ? 'QLORA OPTIMAL'
    : 'VRAM TUNING';

  const steps = [
    {
      index: 0,
      id: 'nf4',
      label:
        basePrecision === 2
          ? 'Quantize 70B Base to 4-Bit NormalFloat (NF4 Gaussian Quantiles)'
          : basePrecision === 1
          ? 'Quantize 70B to Uniform INT4 (Clips Gaussian Tails!)'
          : 'Keep 70B Base in FP16 (140 GB Weights — Instant OOM!)',
      codeLine: 1,
      archNodeId: 'nf4',
      soundEvent: basePrecision === 2 ? 'index' : 'spill',
      activeChannels: [0],
      intensity: basePrecision === 2 ? 0.78 : 0.96,
      durationMult: 0.9,
      visualPhase: 'nf4',
      detail:
        basePrecision === 2
          ? 'NF4 places 16 quantization bins at equal probability mass under N(0, 1), preserving 99%+ of FP16 accuracy.'
          : basePrecision === 1
          ? 'Uniform INT4 wastes bins in sparse tails and coarsens dense near-zero weights, losing ~12% accuracy!'
          : 'FP16 weights alone require 140 GB — nearly 3× a single 48 GB GPU!',
    },
    {
      index: 1,
      id: 'dq',
      label: doubleQuant ? 'Apply Double Quantization (FP32 Scales → FP8, Saves ~2.4 GB)' : 'Store Uncompressed FP32 Block Scales (0.5 Bits/Param Overhead)',
      codeLine: 2,
      archNodeId: 'dq',
      soundEvent: doubleQuant ? 'transform' : 'scan',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'dq',
      detail: doubleQuant
        ? 'Quantizing the 64-element block scales themselves cuts scale overhead from 0.50 to 0.13 bits/param.'
        : 'Every 64-weight block carries a 32-bit scale constant, adding ~2.4 GB on a 70B model.',
    },
    {
      index: 2,
      id: 'dequant',
      label: 'Dequantize NF4 → BF16 On-The-Fly in Tensor Cores + Train BF16 LoRA',
      codeLine: 3,
      archNodeId: 'dequant',
      soundEvent: 'attention',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'dequant',
      detail: 'Storage precision is 4-bit NF4 while compute precision stays BF16, avoiding low-precision gradient noise.',
    },
    {
      index: 3,
      id: 'paged',
      label:
        pagedOptim && gradCheckpoint
          ? 'Paged 8-Bit AdamW + Activation Checkpointing (6.0 GB Dynamic RAM)'
          : `Unpaged Optim / Full Activations (${optimActGb.toFixed(1)} GB Spike!)`,
      codeLine: 4,
      archNodeId: 'paged',
      soundEvent: pagedOptim && gradCheckpoint ? 'transform' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'paged',
      detail:
        pagedOptim && gradCheckpoint
          ? 'Unified-memory paging spills optimizer spikes to CPU RAM while checkpointing trims activation memory ~8×.'
          : 'Long sequence spikes immediately trigger CUDA OOM without paged optimizers and gradient checkpointing!',
    },
    {
      index: 4,
      id: 'vram',
      label: `70B Single-GPU Fit: ${totalVramGb} GB / 48 GB · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'vram',
      soundEvent: statusLabel === 'QLORA OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'vram',
      detail: `Total VRAM = ${totalVramGb} GB · Fits 48 GB = ${fits48Gb ? 'YES' : 'OOM!'} · FP16 Retention = ${evalRetentionPct}%.`,
    },
  ];

  return {
    basePrecision,
    doubleQuant,
    pagedOptim,
    gradCheckpoint,
    weightsGb,
    optimActGb,
    totalVramGb,
    fits48Gb,
    evalRetentionPct,
    statusLabel,
    audioChannels: ['NF4 Quantiles', 'Double Quant', 'BF16 Compute', 'Paged Optim', '48GB Budget'],
    metrics: [
      { id: 'vram', label: '70B VRAM', value: `${totalVramGb} GB` },
      { id: 'fit', label: '48GB GPU', value: fits48Gb ? 'FITS' : 'OOM!' },
      { id: 'ret', label: 'FP16 Retain', value: `${evalRetentionPct}%` },
      { id: 'wgb', label: 'Weights', value: `${weightsGb} GB` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const QLORA_NF4_TOPIC = {
  id: 'qlora-nf4',
  groupId: 'post-training-adaptation',
  wave: 3,
  accent: '#fbbf24',
  codeLang: 'python',
  fallbackTitle: 'QLoRA, NF4 & Memory-Efficient Tuning',
  fallbackSummary:
    'Fit a 70B LLM fine-tune inside a single 48 GB GPU: inspect Gaussian-optimal 4-bit NormalFloat (NF4) bins, Double Quantization, Paged 8-bit AdamW, and activation checkpointing.',
  params: [
    {
      id: 'basePrecision',
      label: 'Base Weight Quantization',
      kind: 'enum',
      options: [
        { value: 0, label: 'FP16 Base (140 GB OOM!)' },
        { value: 1, label: 'Uniform INT4 (Clipped!)' },
        { value: 2, label: 'NF4 NormalFloat (Gaussian)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'doubleQuant',
      label: 'Double Quantization',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (FP32 Block Scales)' },
        { value: 1, label: 'On (FP8 Quantized Scales)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'pagedOptim',
      label: 'Optimizer Paging',
      kind: 'enum',
      options: [
        { value: 0, label: 'Standard AdamW (Spikes!)' },
        { value: 1, label: 'Paged 8-bit AdamW' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'gradCheckpoint',
      label: 'Activation Checkpointing',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (22 GB Activations)' },
        { value: 1, label: 'On (2.6 GB Checkpoints)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'QLoRA 70B-on-48GB Stack: NF4 Storage + Double Quant + BF16 Compute + Paged Optim',
    nodes: [
      { id: 'nf4', label: '4-Bit NF4 Base', role: 'Equal-mass Gaussian bins · 99.2% FP16', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'dq', label: 'Double Quant (FP8)', role: 'Compresses block scales (saves 2.4 GB)', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'dequant', label: 'BF16 Compute LoRA', role: 'Dequantizes blocks on-the-fly for matmul', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'paged', label: 'Paged 8-Bit AdamW', role: 'Offloads memory spikes + checkpoints', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'vram', label: '40.8 GB / 48 GB Fit', role: 'Fine-tunes 70B cleanly on 1 GPU', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['nf4', 'dq'],
      ['dq', 'dequant'],
      ['dequant', 'paged'],
      ['paged', 'vram'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'QLoRA stores the frozen base model in information-theoretically optimal 4-bit NormalFloat (NF4), dequantizes to BF16 on-the-fly during forward/backward passes, and tunes BF16 LoRA adapters.',
      defaultParams: { basePrecision: 2, doubleQuant: 1, pagedOptim: 1, gradCheckpoint: 1 },
      codeLines: [
        '# QLoRA 70B single-GPU recipe (NF4 + Double Quant + Paged AdamW)',
        'bnb_cfg = BitsAndBytesConfig(',
        '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
        '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
        ')',
        '# Fits 70B fine-tuning in 40.8 GB VRAM with 99.2% FP16 retention!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does 4-bit NormalFloat (NF4) preserve ~99% of FP16 fine-tuning quality where Uniform INT4 loses ~12%?',
        choices: [
          {
            id: 'gaussian_bins',
            label: 'Pretrained weights follow a zero-centered normal distribution, so NF4 places its 16 bins at equal Gaussian probability quantiles',
          },
          {
            id: 'drop_weights',
            label: 'NF4 zeroes out the smallest 50% of neural network weights permanently',
          },
          {
            id: 'fp64_scales',
            label: 'NF4 secretly stores every weight in 64-bit floating point on CPU RAM',
          },
        ],
        correctChoiceId: 'gaussian_bins',
        successFeedback: 'Spot on! Equal-probability Gaussian bins put maximum precision where neural weights actually live!',
        hintFeedback: 'Compare Uniform INT4 (87.4% retain) vs NF4 NormalFloat (99.2% retain) on the 3D bell curve!',
      },
    },
    intermediate: {
      summary:
        'FP16 70B fine-tuning demands 178.5 GB VRAM! Enable 4-bit quantization, Paged 8-bit AdamW, and Activation Checkpointing to fit cleanly under 48 GB.',
      defaultParams: { basePrecision: 0, doubleQuant: 0, pagedOptim: 0, gradCheckpoint: 0 },
      codeLines: [
        '# Shrink 70B fine-tune from 178.5 GB -> < 48 GB single-GPU budget',
        'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
        'model.gradient_checkpointing_enable()',
        'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
        'assert peak_vram_gb <= 48.0',
        '# Single 48 GB GPU now fine-tunes a 70B LLM without OOM!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Beat the 48 GB VRAM Wall: 178.5 GB caused instant CUDA OOM! Configure 4-bit quantization + memory savers to fit 70B VRAM <= 48 GB.',
        check: (params, sim) => sim.fits48Gb === true && sim.totalVramGb <= 48,
        successFeedback: '70B fits on 1 GPU! You cut VRAM below the 48 GB ceiling cleanly.',
        hintFeedback: 'Switch Base Precision to NF4 NormalFloat and turn ON Paged 8-bit AdamW and Activation Checkpointing.',
      },
    },
    advanced: {
      summary:
        'Uniform INT4 without Double Quant, Paged Optim, or Checkpointing hits 76 GB OOM and clips accuracy to 87.4%! Tune all 4 QLoRA pillars to reach QLORA OPTIMAL.',
      defaultParams: { basePrecision: 1, doubleQuant: 0, pagedOptim: 0, gradCheckpoint: 0 },
      codeLines: [
        '# Staff QLoRA Complete Stack (NF4 + Double Quant + Paged + Checkpoint)',
        'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
        'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
        'trainer.train()  # Dequantizes NF4 -> BF16 per matmul tile',
        'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
        '# 40.8 GB VRAM · 99.2% FP16 Retention · QLORA OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 70B Single-GPU Mastery: Fix Uniform INT4 clipping & 76 GB OOM to QLORA OPTIMAL (VRAM <= 42 GB, FP16 Retain >= 99%)!',
        check: (params, sim) =>
          sim.statusLabel === 'QLORA OPTIMAL' &&
          sim.totalVramGb <= 42 &&
          sim.evalRetentionPct >= 99,
        successFeedback: 'QLoRA mastered! NF4 + Double Quant + Paged 8-bit AdamW + Checkpointing hit 40.8 GB VRAM and 99.2% retention!',
        hintFeedback: 'Enable NF4 NormalFloat, Double Quantization, Paged 8-bit AdamW, and Activation Checkpointing.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'params_b = 70\nbytes_per_param = 0.5 + 0.127/8',
    runnableCode: `vram_weights_gb = params_b * bytes_per_param
total_gb = vram_weights_gb + 6.0
print(f"70B QLoRA VRAM={total_gb:.1f} GB (fits 48GB={total_gb <= 48})")`,
    expectedCheck: 'fits 48GB=True',
  },
  simulate: simulateQloraNf4,
};
