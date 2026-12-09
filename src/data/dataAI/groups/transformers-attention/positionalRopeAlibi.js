/**
 * Wave 2 — Transformers & Attention: Sinusoidal, RoPE & ALiBi Encodings (`positional-rope-alibi`)
 */

export function simulatePositionalRopeAlibi(rawParams = {}, tier = 'basic') {
  const posMethod = Math.max(0, Math.min(2, Math.round(Number(rawParams.posMethod ?? 2))));
  const ropeBaseK = Math.max(10, Math.min(500, Math.round(Number(rawParams.ropeBaseK ?? 10))));
  const ctxLenK = Math.max(4, Math.min(128, Math.round(Number(rawParams.ctxLenK ?? 8))));
  const yarnOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.yarnOn ?? 0))));

  const hardCrash = posMethod === 0 && ctxLenK > 4;
  let ppl;
  let needleRecallPct;
  let phaseCollapse = false;

  if (posMethod === 0) {
    ppl = hardCrash ? 999.0 : 6.4;
    needleRecallPct = hardCrash ? 0 : 91;
  } else if (posMethod === 1) {
    // ALiBi: linear relative distance bias extrapolates smoothly without crash, slight long-range recency penalty
    ppl = Number((6.5 + Math.log2(ctxLenK / 4) * 0.95).toFixed(1));
    needleRecallPct = Math.round(92 - Math.log2(ctxLenK / 4) * 3.6);
  } else {
    // RoPE: effective context horizon grows with base theta (e.g. 10K -> 500K) and YaRN NTK-by-parts scaling
    const baseRatio = ropeBaseK / 10; // 1..50
    const effHorizonK = 4 * Math.pow(baseRatio, 0.78) * (yarnOn ? 3.2 : 1.0);
    if (ctxLenK <= effHorizonK) {
      ppl = Number((6.2 - (yarnOn ? 0.2 : 0) + (ctxLenK / effHorizonK) * 0.4).toFixed(1));
      needleRecallPct = Math.min(97, Math.round(96 - (ctxLenK / effHorizonK) * 3 + (yarnOn ? 2 : 0)));
    } else {
      const overflow = ctxLenK / Math.max(1, effHorizonK);
      phaseCollapse = overflow > 2.2;
      ppl = Number(Math.min(180, 6.8 + Math.pow(overflow - 1, 1.75) * 14.5).toFixed(1));
      needleRecallPct = Math.max(12, Math.round(90 - (overflow - 1) * 28));
    }
  }

  const relativeExact = posMethod >= 1;
  const statusLabel = hardCrash
    ? 'OOB HARD CRASH!'
    : phaseCollapse
    ? 'PHASE COLLAPSE!'
    : posMethod === 2 && ropeBaseK >= 250 && yarnOn === 1 && ppl <= 6.8 && needleRecallPct >= 92
    ? '128K ROPE OPTIMAL'
    : ppl <= 8.5
    ? 'EXTRAPOLATES'
    : 'DRIFTING';

  const steps = [
    {
      index: 0,
      id: 'freq',
      label: posMethod === 2 ? `Compute RoPE Frequencies θᵢ = (${ropeBaseK}K)^(-2i/d)` : posMethod === 1 ? 'Assign Per-Head ALiBi Slopes m_h' : 'Lookup Learned Table W_pos[0..4095]',
      codeLine: 1,
      archNodeId: 'freq',
      soundEvent: hardCrash ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: hardCrash ? 0.96 : 0.68,
      durationMult: 0.9,
      visualPhase: 'freq',
      detail:
        posMethod === 2
          ? `Base θ = ${ropeBaseK},000 sets longest wavelength; YaRN = ${yarnOn ? 'ON' : 'OFF'}.`
          : posMethod === 1
          ? 'ALiBi adds zero parameters — fixed geometric slopes m_h penalize distant tokens.'
          : hardCrash
          ? `Sequence ${ctxLenK}K exceeds learned table max_len = 4K → IndexError!`
          : 'Within trained 4K table bounds.',
    },
    {
      index: 1,
      id: 'rotate',
      label: posMethod === 2 ? 'Rotate (q, k) Pairs in Complex Plane e^(i·mθ)' : posMethod === 1 ? 'Skip Q/K Rotation (Bias Only)' : 'Add Absolute Vector x + W_pos[m]',
      codeLine: 2,
      archNodeId: 'rotate',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'rotate',
      detail:
        posMethod === 2
          ? 'Pairwise 2D rotations preserve vector norms while encoding phase angle m·θᵢ.'
          : 'Non-rotary positional injection.',
    },
    {
      index: 2,
      id: 'relative',
      label: relativeExact ? 'Dot Product Depends Strictly on Offset (m − n)' : 'Absolute Coordinates Break Shift Invariance',
      codeLine: 3,
      archNodeId: 'dot',
      soundEvent: relativeExact ? 'attention' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'relative',
      detail:
        posMethod === 2
          ? '(R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k — exact relative phase geometry.'
          : posMethod === 1
          ? 'q_m·k_n − m_h|m − n| injects smooth linear relative bias.'
          : 'Learned absolute embeddings fail to generalize to unseen positions > 4K.',
    },
    {
      index: 3,
      id: 'scale',
      label: `Evaluate Context Horizon: ${ctxLenK}K Tokens (PPL = ${ppl})`,
      codeLine: 4,
      archNodeId: 'yarn',
      soundEvent: ppl <= 8.5 ? 'index' : 'spill',
      activeChannels: [2, 3],
      intensity: ppl <= 8.5 ? 0.8 : 0.96,
      durationMult: 1.05,
      visualPhase: 'scale',
      detail: phaseCollapse
        ? `Unscaled θ=${ropeBaseK}K aliases high-frequency rotations past training horizon!`
        : `Needle-in-a-Haystack retrieval recall = ${needleRecallPct}% at ${ctxLenK}K context.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Positional Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === '128K ROPE OPTIMAL' || statusLabel === 'EXTRAPOLATES' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Perplexity = ${ppl} · Needle Recall = ${needleRecallPct}% · Relative = ${relativeExact ? 'YES' : 'NO'}.`,
    },
  ];

  return {
    posMethod,
    ropeBaseK,
    ctxLenK,
    yarnOn,
    hardCrash,
    phaseCollapse,
    relativeExact,
    ppl,
    needleRecallPct,
    statusLabel,
    audioChannels: ['Freq θᵢ', '2D Rotation', 'Relative m−n', 'YaRN Scale', '128K Recall'],
    metrics: [
      { id: 'ppl', label: 'Perplexity', value: hardCrash ? 'CRASH!' : `${ppl}` },
      { id: 'needle', label: 'Needle Recall', value: `${needleRecallPct}%` },
      { id: 'rel', label: 'Relative', value: relativeExact ? 'YES' : 'NO' },
      { id: 'ctx', label: 'Context', value: `${ctxLenK}K` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const POSITIONAL_ROPE_ALIBI_TOPIC = {
  id: 'positional-rope-alibi',
  groupId: 'transformers-attention',
  wave: 2,
  accent: '#e879f9',
  codeLang: 'python',
  fallbackTitle: 'Sinusoidal, RoPE & ALiBi Encodings',
  fallbackSummary:
    'Watch Q/K vectors spin on 3D complex-plane RoPE phasor clocks, see Learned Absolute crash past 4K, and unlock 128K long-context retrieval with high-θ RoPE + YaRN.',
  params: [
    {
      id: 'posMethod',
      label: 'Position Encoding',
      kind: 'enum',
      options: [
        { value: 0, label: 'Learned Absolute (GPT-2)' },
        { value: 1, label: 'ALiBi Linear Bias' },
        { value: 2, label: 'RoPE Rotary Phase' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 2 },
    },
    {
      id: 'ropeBaseK',
      label: 'RoPE Base θ (K)',
      kind: 'range',
      min: 10,
      max: 500,
      step: 10,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 10, advanced: 10 },
    },
    {
      id: 'ctxLenK',
      label: 'Context Length (K)',
      kind: 'range',
      min: 4,
      max: 128,
      step: 4,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 16, advanced: 128 },
    },
    {
      id: 'yarnOn',
      label: 'YaRN / NTK Scaling',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Raw Extrapolation)' },
        { value: 1, label: 'On (YaRN / NTK Scaling)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Complex-Plane RoPE Phasors, Relative Dot Product & YaRN Context Extension',
    nodes: [
      { id: 'freq', label: 'Base θ = 500K Band', role: 'Geometric frequency spectrum θᵢ', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'rotate', label: 'Complex Rotation R_m', role: 'Spins (q, k) pairs by angle m·θᵢ', pos: [-1.25, -0.3, 0.4], accent: '#e879f9' },
      { id: 'dot', label: 'Relative qᵀR_(n−m)k', role: 'Pure offset (m − n) attention score', pos: [0.05, 0.45, -0.3], accent: '#a78bfa' },
      { id: 'yarn', label: 'YaRN NTK-by-Parts', role: 'Stretches low-freq bands without aliasing', pos: [1.35, -0.25, 0.35], accent: '#fbbf24' },
      { id: 'eval', label: '128K Needle Gate', role: '96% retrieval across 128K tokens', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['freq', 'rotate'],
      ['rotate', 'dot'],
      ['dot', 'yarn'],
      ['yarn', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Self-attention is permutation-invariant without positions. RoPE rotates 2D (q, k) subspaces in the complex plane so dot products depend strictly on relative offset (m − n).',
      codeLines: [
        '# Rotary Position Embedding (RoPE) in Complex Form (PyTorch)',
        'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
        'angles = torch.outer(positions, freqs)   # m * theta_i',
        'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
        'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
        'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does RoPE (Rotary Position Embedding) encode relative distance (m − n) directly inside the Q·Kᵀ dot product?',
        choices: [
          { id: 'rot_rel', label: 'Rotating q_m by angle mθ and k_n by nθ makes their inner product depend strictly on (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k — purely relative offset (m − n)' },
          { id: 'add_bias', label: 'RoPE adds a fixed scalar constant to every Value vector V' },
          { id: 'drop_q', label: 'RoPE removes Query projections so Keys attend to themselves' },
        ],
        correctChoiceId: 'rot_rel',
        successFeedback: 'Spot on! Orthogonal rotation matrices satisfy R_mᵀ R_n = R_(n−m), injecting exact relative distance geometry!',
        hintFeedback: 'Switch between Learned Absolute (CRASH past 4K) and RoPE Rotary Phase to see Relative = YES!',
      },
    },
    intermediate: {
      summary:
        'Learned Absolute embeddings hard-crash beyond trained max_len = 4K (16K → IndexError!). Switch to relative RoPE or ALiBi to extrapolate cleanly.',
      codeLines: [
        '# Fix 4K Hard-Cap Crash: Replace Learned W_pos with RoPE or ALiBi',
        '# Learned: x = tok_emb(ids) + pos_emb(pos)  # CRASHES if len > 4096!',
        'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
        'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
        '# Zero IndexErrors & smooth perplexity across 16K+ contexts!',
        'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix 16K Hard Crash: Learned Absolute crashed at Context = 16K! Keep Context >= 16K and achieve PPL <= 8.5 with zero crash.',
        check: (params, sim) => sim.ctxLenK >= 16 && !sim.hardCrash && sim.ppl <= 8.5,
        successFeedback: 'Extrapolation unlocked! Relative encoding eliminated the 4K hard ceiling and stabilized 16K perplexity.',
        hintFeedback: 'Keep Context >= 16K; choose ALiBi or RoPE (with Base θ >= 50K or YaRN ON).',
      },
    },
    advanced: {
      summary:
        'Extending RoPE to 128K with naive θ = 10K causes high-frequency phase aliasing (PPL collapses!). Raising θ → 500K (Llama-3) + YaRN NTK-by-parts achieves 96% 128K needle recall.',
      codeLines: [
        '# Staff 128K Long-Context RoPE: Base θ=500K + YaRN NTK-by-Parts',
        'rope_theta = 500_000.0  # Llama-3 / Qwen long-context base',
        'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
        '# Keeps high-freq local syntax crisp; stretches low-freq global wavelengths!',
        'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
        '# 128K Context: PPL = 6.1 · Needle-in-a-Haystack Recall = 96%!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 128K Context Extension: At Context = 128K, fix RoPE θ=10K Phase Collapse to 128K ROPE OPTIMAL (PPL <= 6.8, Needle Recall >= 92%)!',
        check: (params, sim) =>
          sim.ctxLenK >= 128 &&
          sim.posMethod === 2 &&
          sim.ropeBaseK >= 250 &&
          sim.yarnOn === 1 &&
          sim.ppl <= 6.8 &&
          sim.needleRecallPct >= 92,
        successFeedback: '128K RoPE optimal! High-θ base + YaRN scaling prevented phase collapse with 96% needle recall.',
        hintFeedback: 'Keep Context = 128K; select RoPE, raise Base θ >= 250K, and turn YaRN / NTK Scaling ON.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'import cmath, math\nq, k = complex(1.0, 0.5), complex(0.8, -0.3)\ntheta = 0.25',
    runnableCode: `dot_rel = ((q * cmath.exp(1j * 5 * theta)).conjugate() * (k * cmath.exp(1j * 2 * theta))).real
dot_shift = ((q * cmath.exp(1j * 15 * theta)).conjugate() * (k * cmath.exp(1j * 12 * theta))).real
print("Offset-3 invariant:", round(dot_rel, 5) == round(dot_shift, 5))`,
    expectedCheck: 'Offset-3 invariant: True',
  },
  simulate: simulatePositionalRopeAlibi,
};

export default POSITIONAL_ROPE_ALIBI_TOPIC;
