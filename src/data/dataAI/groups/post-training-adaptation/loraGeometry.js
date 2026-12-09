/**
 * Wave 3 — Post-Training & Adaptation: LoRA Low-Rank Adapter Geometry (`lora-geometry`)
 */

export function simulateLoraGeometry(rawParams = {}, tier = 'basic') {
  const rankR = Math.max(0, Math.min(3, Math.round(Number(rawParams.rankR ?? 1))));
  const targetModules = Math.max(0, Math.min(1, Math.round(Number(rawParams.targetModules ?? 1))));
  const alphaRatio = Math.max(0, Math.min(2, Math.round(Number(rawParams.alphaRatio ?? 1))));
  const mergeWeights = Math.max(0, Math.min(1, Math.round(Number(rawParams.mergeWeights ?? 1))));

  const rankValue = [1, 16, 128, 4096][rankR];
  const trainablePct =
    rankR === 3 ? 100 : Number(([0.04, 0.42, 3.35][rankR] * (targetModules ? 2.1 : 1.0)).toFixed(2));
  const vramGb =
    rankR === 3 ? 112 : Number((18 + [0.4, 2.2, 14.5][rankR] * (targetModules ? 1.6 : 1.0)).toFixed(1));
  const inferOverheadPct = mergeWeights || rankR === 3 ? 0 : 18;

  const adaptQualityPct = Math.min(
    97,
    Math.max(
      40,
      Math.round(
        (rankR === 0 ? 64 : rankR === 1 ? 86 : 90) +
          (targetModules ? 9 : 0) +
          (alphaRatio === 1 ? 2 : alphaRatio === 0 ? -12 : -22)
      )
    )
  );

  const statusLabel =
    alphaRatio === 2
      ? 'SCALE DIVERGE!'
      : rankR === 3
      ? 'FULL FT VRAM OOM!'
      : !mergeWeights
      ? 'LATENCY OVERHEAD!'
      : rankR === 1 && targetModules === 1 && alphaRatio === 1 && mergeWeights === 1 && adaptQualityPct >= 95
      ? 'LORA OPTIMAL'
      : 'ADAPTER TUNING';

  const steps = [
    {
      index: 0,
      id: 'frozen',
      label: rankR === 3 ? 'Unfreeze All 7B Base Weights (112 GB Optimizer VRAM!)' : 'Freeze Base Weight Matrix W₀ (Zero Optimizer States on W₀)',
      codeLine: 1,
      archNodeId: 'frozen',
      soundEvent: rankR === 3 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'frozen',
      detail:
        rankR === 3
          ? 'Full fine-tuning stores FP32 master weights + Adam m/v moments (~16 bytes/param), blowing past 80 GB GPUs!'
          : 'Freezing W₀ eliminates Adam optimizer states for 99%+ of parameters.',
    },
    {
      index: 1,
      id: 'loraA',
      label: `Project Down via A ∈ ℝ^{r×d} (Rank r = ${rankR === 3 ? 'Full' : rankValue})`,
      codeLine: 2,
      archNodeId: 'loraA',
      soundEvent: rankR === 0 ? 'spill' : 'index',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'loraA',
      detail:
        rankR === 0
          ? 'Rank r=1 starves adapter capacity on complex domain reasoning (only 64–73% quality).'
          : `Rank r=${rankValue} captures task-specific updates inside a compact low-rank subspace (${trainablePct}% params).`,
    },
    {
      index: 2,
      id: 'loraB',
      label: targetModules ? 'Up-Project B Across All Linear Layers (Attn + MLP)' : 'Up-Project B on Q/V Attention Only (Misses MLP Capacity)',
      codeLine: 3,
      archNodeId: 'loraB',
      soundEvent: targetModules ? 'transform' : 'scan',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'loraB',
      detail: targetModules
        ? 'Adapting Q/K/V/O plus MLP gate/up/down projections matches full fine-tuning quality at <1% parameters.'
        : 'Targeting only Q/V leaves feed-forward knowledge layers untouched, capping adaptation quality.',
    },
    {
      index: 3,
      id: 'scale',
      label:
        alphaRatio === 2
          ? 'Apply Over-Scaled α/r = 16.0 (Gradient Explosion!)'
          : alphaRatio === 1
          ? 'Apply Balanced Scaling ΔW = (α/r) · B·A (α/r = 2.0)'
          : 'Apply Under-Scaled α/r = 0.125 (Sluggish Updates)',
      codeLine: 4,
      archNodeId: 'scale',
      soundEvent: alphaRatio === 2 ? 'spill' : 'attention',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'scale',
      detail:
        alphaRatio === 2
          ? 'Excessive α/r amplifies initial adapter updates and destabilizes attention logits!'
          : 'B is zero-initialized so ΔW = 0 at step 0, preserving the base model cleanly.',
    },
    {
      index: 4,
      id: 'merge',
      label: mergeWeights
        ? `Fold W' = W₀ + (α/r)BA → 0% Latency · ${statusLabel}`
        : `Runtime Unmerged Branch (+${inferOverheadPct}% Latency) · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'merge',
      soundEvent: statusLabel === 'LORA OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'merge',
      detail: `Quality = ${adaptQualityPct}% · Trainable = ${trainablePct}% · VRAM = ${vramGb} GB · Overhead = +${inferOverheadPct}%.`,
    },
  ];

  return {
    rankR,
    rankValue,
    targetModules,
    alphaRatio,
    mergeWeights,
    trainablePct,
    vramGb,
    inferOverheadPct,
    adaptQualityPct,
    statusLabel,
    audioChannels: ['Frozen W₀', 'Down-Proj A', 'Up-Proj B', 'Scale α/r', 'Weight Merge'],
    metrics: [
      { id: 'qual', label: 'Adapt Qual', value: `${adaptQualityPct}%` },
      { id: 'params', label: 'Trainable', value: `${trainablePct}%` },
      { id: 'vram', label: 'VRAM', value: `${vramGb} GB` },
      { id: 'lat', label: 'Infer +ms', value: `+${inferOverheadPct}%` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const LORA_GEOMETRY_TOPIC = {
  id: 'lora-geometry',
  groupId: 'post-training-adaptation',
  wave: 3,
  accent: '#fbbf24',
  codeLang: 'python',
  fallbackTitle: 'LoRA Low-Rank Adapter Geometry',
  fallbackSummary:
    'Visualize a frozen base weight slab W₀ flanked by a low-rank bottleneck A → B: tune rank r, target all linear modules, balance α/r scaling, and merge ΔW = BA for zero inference latency.',
  params: [
    {
      id: 'rankR',
      label: 'Adapter Rank r',
      kind: 'enum',
      options: [
        { value: 0, label: 'Rank r = 1 (Underfit)' },
        { value: 1, label: 'Rank r = 16 (Sweet Spot)' },
        { value: 2, label: 'Rank r = 128 (Heavy)' },
        { value: 3, label: 'Full Fine-Tune (100% W)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 3, advanced: 0 },
    },
    {
      id: 'targetModules',
      label: 'Target Projections',
      kind: 'enum',
      options: [
        { value: 0, label: 'Q / V Attention Only' },
        { value: 1, label: 'All Linear (Attn + MLP)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'alphaRatio',
      label: 'Scaling Factor α / r',
      kind: 'enum',
      options: [
        { value: 0, label: 'α/r = 0.125 (Weak)' },
        { value: 1, label: 'α/r = 2.0 (Balanced)' },
        { value: 2, label: 'α/r = 16.0 (Diverge!)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 2 },
    },
    {
      id: 'mergeWeights',
      label: 'Deployment Merge',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unmerged Side Branch (+18%)' },
        { value: 1, label: 'Merged W₀ + BA (0% Overhead)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'LoRA Low-Rank Adaptation: Frozen W₀ + (α/r)·B·A → Zero-Overhead Merge',
    nodes: [
      { id: 'frozen', label: 'Frozen Base W₀', role: '4096×4096 base weights · 0 optimizer RAM', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'loraA', label: 'Down-Proj A (r×d)', role: 'Gaussian init projects into rank-16 core', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'loraB', label: 'Up-Proj B (d×r)', role: 'Zero-init targets all Attn + MLP linears', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'scale', label: 'Scale Beam (α/r)', role: 'Balanced α=32, r=16 stabilizes updates', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'merge', label: "Merged W' (0% +ms)", role: 'Folds BA into W₀ for zero serving latency', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['frozen', 'merge'],
      ['frozen', 'loraA'],
      ['loraA', 'loraB'],
      ['loraB', 'scale'],
      ['scale', 'merge'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'LoRA freezes the huge pretrained matrix W₀ and learns a tiny low-rank update ΔW = (α/r)·B·A (with r ≪ d), cutting trainable parameters by ~99% and merging into W₀ with zero serving latency.',
      defaultParams: { rankR: 1, targetModules: 1, alphaRatio: 1, mergeWeights: 1 },
      codeLines: [
        '# LoRA forward + zero-overhead weight merge for serving',
        'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
        'B = nn.Parameter(torch.zeros(d_out, r))  # Zero-init -> ΔW=0 at step 0',
        'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
        'W_merged = W0 + (alpha / r) * (B @ A)   # Single matmul at inference!',
        '# 0.88% trainable params · 21.5 GB VRAM · 0% inference overhead!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does LoRA achieve near-full fine-tuning quality with <1% trainable parameters and 0% inference latency overhead?',
        choices: [
          {
            id: 'low_rank_ba',
            label: 'It freezes W₀, trains low-rank factors B·A (r ≪ d) on linear layers, and folds (α/r)BA directly back into W₀ before deployment',
          },
          {
            id: 'prune_w',
            label: 'It deletes 99% of weights inside W₀ permanently during training',
          },
          {
            id: 'extra_layers',
            label: 'It appends 16 extra transformer blocks that run sequentially at inference',
          },
        ],
        correctChoiceId: 'low_rank_ba',
        successFeedback: 'Bullseye! Low-rank factorization compresses optimizer states and folds cleanly into W₀ with zero extra matmuls!',
        hintFeedback: 'Compare Full Fine-Tune (112 GB VRAM!) vs Rank r=16 + Merged W₀ + BA (21.5 GB, +0% latency)!',
      },
    },
    intermediate: {
      summary:
        'Full fine-tuning needs 112 GB VRAM for a 7B model! Switch to LoRA rank r=16 across All Linear (Attn + MLP) layers to cut VRAM under 26 GB while keeping quality >= 90%.',
      defaultParams: { rankR: 3, targetModules: 0, alphaRatio: 1, mergeWeights: 1 },
      codeLines: [
        '# Replace 112 GB Full FT with All-Linear LoRA (r=16, alpha=32)',
        'cfg = LoraConfig(',
        '    r=16, lora_alpha=32, lora_dropout=0.05,',
        '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
        ')',
        '# Cuts VRAM 112 GB -> 21.5 GB while matching full-FT accuracy!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure Full-FT VRAM OOM: 112 GB blew up a single GPU! Switch to LoRA targeting All Linear modules to achieve VRAM <= 26 GB and Adapt Qual >= 90%.',
        check: (params, sim) =>
          params.rankR < 3 && sim.vramGb <= 26 && sim.adaptQualityPct >= 90,
        successFeedback: 'VRAM slashed 5×! All-linear LoRA fits comfortably on a single 24 GB GPU at 97% quality.',
        hintFeedback: 'Set Adapter Rank to r = 16 and Target Projections to All Linear (Attn + MLP).',
      },
    },
    advanced: {
      summary:
        'Rank r=1 on Q/V only with α/r = 16.0 and unmerged serving diverges and adds +18% latency! Tune to r=16, All Linear, α/r=2.0, and Merged W₀ + BA for LORA OPTIMAL.',
      defaultParams: { rankR: 0, targetModules: 0, alphaRatio: 2, mergeWeights: 0 },
      codeLines: [
        '# Staff LoRA Production Tuning & Weight Merge Verification',
        'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
        'trainer.train()  # Balanced alpha/r = 2.0 prevents logit divergence',
        'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
        'assert infer_overhead_pct == 0 and adapt_quality >= 95',
        '# 97% Quality · 0.88% Trainable · 21.5 GB VRAM · 0% Serving Overhead!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff LoRA Stabilization: Fix rank-1 divergence + 18% serving overhead to LORA OPTIMAL (Adapt Qual >= 95%, Infer +ms = +0%, VRAM <= 26 GB)!',
        check: (params, sim) =>
          sim.statusLabel === 'LORA OPTIMAL' &&
          sim.inferOverheadPct === 0 &&
          sim.adaptQualityPct >= 95 &&
          sim.vramGb <= 26,
        successFeedback: 'LoRA geometry mastered! r=16 across all linears with α/r=2.0 and merged weights hit 97% quality & 0% overhead!',
        hintFeedback: 'Pick Rank r = 16, All Linear (Attn + MLP), α/r = 2.0, and Merged W₀ + BA.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'd, r, alpha = 4096, 16, 32',
    runnableCode: `full_params = d * d
lora_params = 2 * d * r
print(f"Trainable ratio={(lora_params/full_params)*100:.2f}%, scale={alpha/r:.1f}")`,
    expectedCheck: 'scale=2.0',
  },
  simulate: simulateLoraGeometry,
};
