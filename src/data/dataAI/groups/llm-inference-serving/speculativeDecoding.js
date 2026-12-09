/**
 * Wave 3 — LLM Inference & Serving: Speculative Decoding & Verification (`speculative-decoding`)
 */

export function simulateSpeculativeDecoding(rawParams = {}, tier = 'basic') {
  const draftPolicy = Math.max(0, Math.min(2, Math.round(Number(rawParams.draftPolicy ?? 2))));
  const gammaK = Math.max(1, Math.min(12, Math.round(Number(rawParams.gammaK ?? 5))));
  const exactVerify = Math.max(0, Math.min(1, Math.round(Number(rawParams.exactVerify ?? 1))));

  const acceptRate = draftPolicy === 0 ? 1.0 : draftPolicy === 1 ? 0.25 : 0.82;
  const expectedTokensPerStep =
    draftPolicy === 0
      ? 1.0
      : Number(((1 - Math.pow(acceptRate, gammaK + 1)) / (1 - acceptRate)).toFixed(2));
  const draftOverheadRatio = draftPolicy === 0 ? 0 : Number((gammaK * 0.08).toFixed(2));
  const wallSpeedupX =
    draftPolicy === 0 ? 1.0 : Number((expectedTokensPerStep / (1 + draftOverheadRatio)).toFixed(2));
  const lossless = draftPolicy === 0 || exactVerify === 1;

  const statusLabel = !lossless
    ? 'DISTRIBUTION DRIFT!'
    : draftPolicy === 0
    ? 'BASELINE 1.0×'
    : wallSpeedupX < 1.25
    ? 'DRAFT OVERHEAD!'
    : draftPolicy === 2 && exactVerify === 1 && wallSpeedupX >= 2.5
    ? 'SPECULATIVE OPTIMAL'
    : 'SPEC TUNING';

  const steps = [
    {
      index: 0,
      id: 'draft',
      label:
        draftPolicy === 0
          ? 'Autoregressive Baseline (No Draft · 1 Token per Target Pass)'
          : `Fast Draft Model Proposes γ = ${gammaK} Candidate Tokens (α = ${acceptRate})`,
      codeLine: 1,
      archNodeId: 'draft',
      soundEvent: draftPolicy === 1 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.75,
      durationMult: 0.9,
      visualPhase: 'draft',
      detail:
        draftPolicy === 2
          ? `A tiny aligned draft head (or EAGLE) generates γ=${gammaK} tokens cheaply in ~${Math.round(draftOverheadRatio * 100)}% of one target step.`
          : draftPolicy === 1
          ? 'An unaligned draft guesses wrong 75% of the time, wasting draft compute!'
          : 'Standard decoding streams all 70B target weights once per single output token.',
    },
    {
      index: 1,
      id: 'target',
      label: `Target 70B Verifies All ${draftPolicy === 0 ? 1 : gammaK} Draft Tokens in ONE Parallel Forward Pass`,
      codeLine: 2,
      archNodeId: 'target',
      soundEvent: 'index',
      activeChannels: [0, 1],
      intensity: 0.84,
      durationMult: 0.95,
      visualPhase: 'target',
      detail: 'Because decode is memory-bandwidth-bound, verifying 5 tokens in parallel costs almost the exact same HBM latency as generating 1!',
    },
    {
      index: 2,
      id: 'verify',
      label: exactVerify
        ? 'Apply Exact Modified Rejection Sampling (Mathematically Lossless!)'
        : 'Skip Exact Rejection Correction (Alters Output Distribution!)',
      codeLine: 3,
      archNodeId: 'verify',
      soundEvent: exactVerify ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'verify',
      detail: exactVerify
        ? 'Accept token with prob min(1, p(x)/q(x)); on rejection, resample from norm(max(0, p(x) − q(x))) — provably identical to target p(x)!'
        : 'Accepting draft guesses heuristically degrades target model quality and breaks temperature sampling!',
    },
    {
      index: 3,
      id: 'bonus',
      label: `Emit ${expectedTokensPerStep} Expected Tokens (Incl. Free Target Bonus Token)`,
      codeLine: 4,
      archNodeId: 'bonus',
      soundEvent: wallSpeedupX >= 2.2 ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'bonus',
      detail:
        gammaK > 8
          ? `γ=${gammaK} drafts too far ahead — draft overhead (${draftOverheadRatio}×) erodes net speedup!`
          : `Expected accepted length E[L] = (1 − α^{γ+1}) / (1 − α) = ${expectedTokensPerStep} tokens per target pass.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Speculative Result: ${wallSpeedupX}× Lossless Speedup · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'SPECULATIVE OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Speedup = ${wallSpeedupX}× · Accept α = ${acceptRate} · E[Tok/Step] = ${expectedTokensPerStep} · Lossless = ${lossless ? 'YES' : 'DRIFT!'}.`,
    },
  ];

  return {
    draftPolicy,
    gammaK,
    exactVerify,
    acceptRate,
    expectedTokensPerStep,
    draftOverheadRatio,
    wallSpeedupX,
    lossless,
    statusLabel,
    audioChannels: ['Draft γ', 'Parallel Verify', 'Exact Reject', 'Bonus Token', 'Speedup Gate'],
    metrics: [
      { id: 'spd', label: 'Wall Speedup', value: `${wallSpeedupX}×` },
      { id: 'tok', label: 'E[Tok/Step]', value: `${expectedTokensPerStep}` },
      { id: 'acc', label: 'Accept α', value: `${Math.round(acceptRate * 100)}%` },
      { id: 'loss', label: 'Exact Target', value: lossless ? 'Lossless' : 'DRIFT!' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const SPECULATIVE_DECODING_TOPIC = {
  id: 'speculative-decoding',
  groupId: 'llm-inference-serving',
  wave: 3,
  accent: '#f59e0b',
  codeLang: 'python',
  fallbackTitle: 'Speculative Decoding & Verification',
  fallbackSummary:
    'Watch a fast 3D Draft stream propose γ tokens verified in a single parallel Target forward pass: tune acceptance α and lookahead γ to hit 2.7×+ provably lossless speedup.',
  params: [
    {
      id: 'draftPolicy',
      label: 'Draft Proposal Model',
      kind: 'enum',
      options: [
        { value: 0, label: 'None (Autoregressive 1.0×)' },
        { value: 1, label: 'Unaligned Weak Draft (α = 0.25)' },
        { value: 2, label: 'Aligned Small / EAGLE (α = 0.82)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'gammaK',
      label: 'Speculative Lookahead (γ)',
      kind: 'range',
      min: 1,
      max: 12,
      step: 1,
      default: 5,
      tierDefaults: { basic: 5, intermediate: 4, advanced: 12 },
    },
    {
      id: 'exactVerify',
      label: 'Verification Sampling',
      kind: 'enum',
      options: [
        { value: 0, label: 'Greedy Approx (Drift!)' },
        { value: 1, label: 'Exact Modified Rejection' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Lossless Speculative Decoding: Fast Draft γ → 1 Parallel Target Pass → Exact Rejection',
    nodes: [
      { id: 'draft', label: 'Aligned Draft (γ=5)', role: 'Fast small/EAGLE head proposes 5 tokens', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'target', label: '1× Target Verify Pass', role: 'Scores all γ+1 positions in 1 HBM sweep', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'verify', label: 'Exact Rejection Gate', role: 'Accepts min(1, p/q) — 0% quality drift', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'bonus', label: 'Free Bonus Token', role: 'Emits 3.87 expected tokens per step', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '2.76× Lossless Speed', role: 'Exact target p(x) distribution preserved', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['draft', 'target'],
      ['target', 'verify'],
      ['verify', 'bonus'],
      ['bonus', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Speculative decoding exploits decode’s spare Tensor Core FLOPs: a tiny draft model proposes γ tokens, and the large target model verifies all γ tokens in ONE parallel pass with exact rejection sampling.',
      codeLines: [
        '# Lossless Speculative Decoding with Exact Modified Rejection Sampling',
        'draft_toks, q = draft_model.propose(ctx, gamma=5)',
        'p = target_model.forward_parallel(ctx + draft_toks)  # 1 HBM sweep!',
        'for x_i, p_i, q_i in zip(draft_toks, p, q):',
        '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
        '    else: emit(sample(norm(relu(p_i - q_i)))); break  # Exact p(x)!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why can Speculative Decoding accelerate a 70B LLM by 2.5–3× with ZERO mathematical degradation in output quality?',
        choices: [
          {
            id: 'parallel_verify',
            label: 'Verifying γ draft tokens in parallel rides the same HBM weight sweep as 1 token, and modified rejection sampling guarantees the exact target distribution p(x)',
          },
          {
            id: 'lower_precision',
            label: 'It converts the target model into 1-bit binary weights on every step',
          },
          {
            id: 'skip_target',
            label: 'It only runs the target model once every 100 generated tokens without checking intermediate outputs',
          },
        ],
        correctChoiceId: 'parallel_verify',
        successFeedback: 'Spot on! Parallel verification fills idle Tensor Cores while rejection sampling preserves p(x) exactly!',
        hintFeedback: 'Compare Autoregressive 1.0× vs Aligned Small / EAGLE γ=5 + Exact Modified Rejection (2.76× Lossless)!',
      },
    },
    intermediate: {
      summary:
        'Autoregressive decoding is stuck at 1.0× (1 token per full HBM sweep)! Activate the Aligned Draft model with Exact Rejection to reach >= 2.2× Lossless Speedup.',
      codeLines: [
        '# Enable Aligned Draft Speculation (EAGLE / Distilled 1B Draft)',
        'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
        'out = engine.generate(prompt, exact_rejection=True)',
        'assert out.lossless and out.wall_speedup_x >= 2.2',
        '# Nearly 3x faster single-stream interactive latency!',
        'print(f"Lossless Speedup={out.wall_speedup_x}x")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Break the 1.0× Autoregressive Wall: Enable aligned speculative decoding to reach Exact Target = Lossless and Wall Speedup >= 2.2×.',
        check: (params, sim) => sim.lossless && sim.wallSpeedupX >= 2.2,
        successFeedback: 'Speculative acceleration active! You hit >2.5× provably lossless decode speedup.',
        hintFeedback: 'Switch Draft Proposal Model to Aligned Small / EAGLE (α = 0.82) and keep Exact Modified Rejection ON.',
      },
    },
    advanced: {
      summary:
        'An unaligned weak draft (α=0.25) with excessive lookahead γ=12 and approximate verification causes Distribution Drift AND drops speedup to 0.68× (slower than baseline)! Tune to Aligned Draft, γ=4–7, Exact Rejection for SPECULATIVE OPTIMAL.',
      codeLines: [
        '# Staff Speculative Tuning: Sweet-Spot Lookahead γ=5 + Exact Rejection',
        'alpha = measure_draft_acceptance(draft, target)  # Must be >= 0.75!',
        'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
        'assert gamma_opt in range(4, 8) and exact_rejection is True',
        'assert wall_speedup_x >= 2.6 and lossless is True',
        '# 2.76x Wall Speedup · 3.87 E[Tok/Step] · Lossless · SPECULATIVE OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Speculative Tuning: Cure weak-draft 0.68× slowdown & distribution drift to SPECULATIVE OPTIMAL (Lossless, Wall Speedup >= 2.6×)!',
        check: (params, sim) =>
          sim.statusLabel === 'SPECULATIVE OPTIMAL' && sim.lossless && sim.wallSpeedupX >= 2.6,
        successFeedback: 'Speculative decoding mastered! Aligned draft + γ=4–7 + exact rejection hit 2.76× lossless speedup!',
        hintFeedback: 'Pick Aligned Small / EAGLE, enable Exact Modified Rejection, and tune Lookahead γ to 4–7.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'alpha, gamma, c = 0.82, 5, 0.08',
    runnableCode: `exp_tok = (1 - alpha**(gamma + 1)) / (1 - alpha)
speedup = exp_tok / (1 + gamma * c)
print(f"E[tokens]={exp_tok:.2f}, Net Speedup={speedup:.2f}x")`,
    expectedCheck: 'Net Speedup=',
  },
  simulate: simulateSpeculativeDecoding,
};
