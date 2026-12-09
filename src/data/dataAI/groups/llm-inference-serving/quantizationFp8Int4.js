/**
 * Wave 3 — LLM Inference & Serving: Quantization (FP8 / INT8 / INT4 / AWQ) (`quantization-fp8-int4`)
 */

export function simulateQuantizationServing(rawParams = {}, tier = 'basic') {
  const quantScheme = Math.max(0, Math.min(3, Math.round(Number(rawParams.quantScheme ?? 3))));
  const groupSize = Math.max(0, Math.min(1, Math.round(Number(rawParams.groupSize ?? 1))));
  const outlierProtect = Math.max(0, Math.min(1, Math.round(Number(rawParams.outlierProtect ?? 1))));
  const kvQuant = Math.max(0, Math.min(1, Math.round(Number(rawParams.kvQuant ?? 1))));

  const vramGb = quantScheme === 0 ? 140.0 : quantScheme === 2 ? 72.0 : groupSize ? 39.5 : 36.0;
  const decodeSpeedupX = Number(([1.0, 3.1, 1.85, 2.95][quantScheme] * (kvQuant ? 1.15 : 1.0)).toFixed(2));
  const pplDegradePct =
    quantScheme === 0
      ? 0.0
      : quantScheme === 1
      ? outlierProtect
        ? 4.8
        : 28.5
      : quantScheme === 2
      ? 0.2
      : Number((0.6 + (groupSize ? 0 : 3.2) + (outlierProtect ? 0 : 5.4)).toFixed(1));
  const fitsSingle80Gb = vramGb <= 80.0;

  const statusLabel =
    pplDegradePct >= 8
      ? 'OUTLIER COLLAPSE!'
      : !fitsSingle80Gb
      ? 'MULTI-GPU REQUIRED!'
      : fitsSingle80Gb && pplDegradePct <= 1.0 && decodeSpeedupX >= 2.1 && kvQuant === 1
      ? 'QUANT OPTIMAL'
      : 'QUANT TUNING';

  const steps = [
    {
      index: 0,
      id: 'calib',
      label: 'Profile Activation Outliers on Calibration Set (1% Salient Channels)',
      codeLine: 1,
      archNodeId: 'calib',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'calib',
      detail: 'LLM hidden states contain extreme magnitude outliers in ~1% of channels; naive clipping destroys perplexity.',
    },
    {
      index: 1,
      id: 'salient',
      label: outlierProtect
        ? 'Protect Top 1% Salient Weights via AWQ Channel Scaling (Zero Perplexity Spike)'
        : 'No Outlier Protection (Clips Activation Spikes → +28.5% PPL!)',
      codeLine: 2,
      archNodeId: 'salient',
      soundEvent: outlierProtect ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: outlierProtect ? 0.8 : 0.96,
      durationMult: 0.95,
      visualPhase: 'salient',
      detail: outlierProtect
        ? 'AWQ scales up salient weight channels before quantization and divides activations by the same factor — lossless math!'
        : 'Without salient protection, large activation spikes stretch quantization step size and crush small weights to zero!',
    },
    {
      index: 2,
      id: 'group',
      label: groupSize
        ? `Apply Group-128 Quantization Scales (${vramGb} GB VRAM)`
        : `Coarse Per-Tensor Scale (${vramGb} GB · High Quant Noise!)`,
      codeLine: 3,
      archNodeId: 'group',
      soundEvent: groupSize ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'group',
      detail: groupSize
        ? 'Assigning one FP16 scale + zero-point per 128 weights bounds local dynamic range cleanly.'
        : 'One global scale per tensor forces every small weight to suffer coarse rounding error.',
    },
    {
      index: 3,
      id: 'kernel',
      label: kvQuant
        ? `Run Fused Dequant GEMM + FP8 KV-Cache (${decodeSpeedupX}× Speedup)`
        : `Run Weight Quant Only + FP16 KV-Cache (${decodeSpeedupX}× Speedup)`,
      codeLine: 4,
      archNodeId: 'kernel',
      soundEvent: 'attention',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'kernel',
      detail: kvQuant
        ? 'Fusing W4A16 Marlin/AWQ kernels with FP8 KV-cache slashes HBM traffic for both weights and long-context cache.'
        : 'Leaving KV-cache in FP16 limits concurrent batch capacity on long prompts.',
    },
    {
      index: 4,
      id: 'eval',
      label: `Quantization Audit: ${statusLabel} (+${pplDegradePct}% PPL · ${decodeSpeedupX}×)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'QUANT OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `70B VRAM = ${vramGb} GB · Speedup = ${decodeSpeedupX}× · PPL Delta = +${pplDegradePct}%.`,
    },
  ];

  return {
    quantScheme,
    groupSize,
    outlierProtect,
    kvQuant,
    vramGb,
    decodeSpeedupX,
    pplDegradePct,
    fitsSingle80Gb,
    statusLabel,
    audioChannels: ['Calib Outliers', 'AWQ Salient', 'Group-128', 'Fused Kernel', 'PPL Gate'],
    metrics: [
      { id: 'vram', label: '70B VRAM', value: `${vramGb} GB` },
      { id: 'spd', label: 'Decode Speed', value: `${decodeSpeedupX}×` },
      { id: 'ppl', label: 'PPL Loss', value: `+${pplDegradePct}%` },
      { id: 'fit', label: '1×80GB H100', value: fitsSingle80Gb ? 'FITS' : '2+ GPUs' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const QUANTIZATION_SERVING_TOPIC = {
  id: 'quantization-fp8-int4',
  groupId: 'llm-inference-serving',
  wave: 3,
  accent: '#f59e0b',
  codeLang: 'python',
  fallbackTitle: 'Quantization (FP8 / INT8 / INT4 / AWQ)',
  fallbackSummary:
    'Shrink a 70B LLM from 140 GB FP16 onto one 80 GB H100 at 3.4× decode speed: inspect activation outlier spikes, AWQ 1% salient channel scaling, group-128 scales, and FP8 KV-cache.',
  params: [
    {
      id: 'quantScheme',
      label: 'Weight Quantization Scheme',
      kind: 'enum',
      options: [
        { value: 0, label: 'FP16 Baseline (140 GB)' },
        { value: 1, label: 'Naive Per-Tensor INT4 (Crash!)' },
        { value: 2, label: 'FP8 W8A8 (H100 TensorCore)' },
        { value: 3, label: 'AWQ INT4 Group-128' },
      ],
      default: 3,
      tierDefaults: { basic: 3, intermediate: 0, advanced: 1 },
    },
    {
      id: 'groupSize',
      label: 'Scale Granularity',
      kind: 'enum',
      options: [
        { value: 0, label: 'Per-Tensor (Coarse)' },
        { value: 1, label: 'Group-128 Fine Scales' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'outlierProtect',
      label: 'Outlier Protection',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Clip Outliers!)' },
        { value: 1, label: 'AWQ Salient 1% / SmoothQuant' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'kvQuant',
      label: 'KV-Cache Precision',
      kind: 'enum',
      options: [
        { value: 0, label: 'FP16 KV-Cache' },
        { value: 1, label: 'FP8 KV-Cache (2× Batch)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Production Quantization Stack: Activation Profiling → AWQ 1% Scaling → Group-128 + FP8 KV',
    nodes: [
      { id: 'calib', label: 'Activation Profiler', role: 'Detects extreme 1% salient outlier channels', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'salient', label: 'AWQ Channel Scale', role: 'Scales W·s & X/s before 4-bit rounding', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'group', label: 'Group-128 INT4', role: 'Cuts 70B weights 140 GB → 39.5 GB VRAM', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'kernel', label: 'Marlin + FP8 KV', role: 'Fused dequant GEMM + 2× KV capacity', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '3.39× · +0.6% PPL', role: 'Fits 70B on 1×H100 with lossless quality', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['calib', 'salient'],
      ['salient', 'group'],
      ['group', 'kernel'],
      ['kernel', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Decode speed scales inversely with weight bytes read from HBM. Quantizing 70B weights to FP8 or AWQ INT4 fits the model on a single 80 GB GPU while protecting the 1% salient outlier channels.',
      codeLines: [
        '# Activation-Aware Weight Quantization (AWQ) + FP8 KV-Cache',
        's = activation_rms.pow(alpha)           # Protect top 1% salient channels',
        'W_scaled = W * s                        # Equivalent: (W*s) @ (X/s) == W @ X',
        'W_q, scales = quantize_group128_int4(W_scaled)',
        'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
        '# 39.5 GB VRAM · 3.39x decode speedup · only +0.6% perplexity!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does Activation-Aware Weight Quantization (AWQ) preserve near-FP16 accuracy at 4-bit where naive per-tensor INT4 collapses perplexity (+28.5%)?',
        choices: [
          {
            id: 'protect_outliers',
            label: 'It identifies the ~1% salient channels driven by large activation outliers and rescales them with fine group-128 scales before rounding',
          },
          {
            id: 'round_zero',
            label: 'It zeroes out every weight whose magnitude is larger than 1.0',
          },
          {
            id: 'skip_scales',
            label: 'It removes all scaling factors so every layer shares one integer grid',
          },
        ],
        correctChoiceId: 'protect_outliers',
        successFeedback: 'Bullseye! Protecting just 1% activation-salient channels via per-channel scaling eliminates 4-bit collapse!',
        hintFeedback: 'Compare Naive Per-Tensor INT4 (+28.5% PPL!) vs AWQ INT4 Group-128 (+0.6% PPL)!',
      },
    },
    intermediate: {
      summary:
        'FP16 70B needs 140 GB VRAM (2+ GPUs)! Switch to FP8 W8A8 or AWQ INT4 Group-128 with outlier protection to fit on 1×80 GB H100 with PPL Loss <= 1.5%.',
      codeLines: [
        '# Fit 70B on 1x80GB H100 with < 1.5% perplexity degradation',
        'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
        '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
        'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
        '# Halves GPU count while accelerating memory-bound decode!',
        'print(f"Single H100 Fit: {vram_gb} GB")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fit 70B on 1×80 GB GPU: FP16 required 140 GB! Configure FP8 or AWQ quantization to achieve 1×80GB = FITS and PPL Loss <= 1.5%.',
        check: (params, sim) => sim.fitsSingle80Gb && sim.pplDegradePct <= 1.5,
        successFeedback: 'Single-GPU 70B serving unlocked! VRAM dropped under 80 GB with near-lossless perplexity.',
        hintFeedback: 'Switch Scheme to FP8 W8A8 or AWQ INT4 Group-128 (with Group-128 + AWQ Salient 1% ON).',
      },
    },
    advanced: {
      summary:
        'Naive Per-Tensor INT4 without outlier protection crashes perplexity (+28.5%)! Upgrade to AWQ INT4 Group-128 + Group-128 Scales + AWQ Salient 1% + FP8 KV-Cache for QUANT OPTIMAL (3.39× speedup, <= 45 GB, <= 1% PPL).',
      codeLines: [
        '# Staff 3.4x Single-GPU 70B Quantization Stack (AWQ + Group-128 + FP8 KV)',
        'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
        'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
        'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
        '# 39.5 GB VRAM · 3.39x Speedup · +0.6% PPL · QUANT OPTIMAL!',
        'assert status == "QUANT OPTIMAL"',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 4-Bit Mastery: Fix +28.5% outlier collapse to QUANT OPTIMAL (70B VRAM <= 45 GB, Decode Speed >= 3.0×, PPL Loss <= 1.0%)!',
        check: (params, sim) =>
          sim.statusLabel === 'QUANT OPTIMAL' &&
          sim.vramGb <= 45 &&
          sim.pplDegradePct <= 1.0 &&
          sim.decodeSpeedupX >= 3.0,
        successFeedback: '4-bit serving mastered! AWQ Group-128 + salient scaling + FP8 KV hit 39.5 GB, 3.39× speed, and +0.6% PPL!',
        hintFeedback: 'Select AWQ INT4 Group-128, Group-128 Fine Scales, AWQ Salient 1%, and FP8 KV-Cache.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'weights = [0.02, -0.05, 0.03, 4.80]  # 1 salient outlier!',
    runnableCode: `scale_naive = max(abs(w) for w in weights) / 7
q_naive = [round(w / scale_naive) * scale_naive for w in weights]
err = sum(abs(a - b) for a, b in zip(weights, q_naive))
print(f"Naive 4-bit total quant error={err:.3f} (outlier crushed small weights!)")`,
    expectedCheck: 'Naive 4-bit total quant error=',
  },
  simulate: simulateQuantizationServing,
};
