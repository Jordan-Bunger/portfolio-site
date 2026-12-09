/**
 * Wave 2 · Group 8 · Topic 6: RNNs, LSTMs & State-Space Models
 * (`deep-learning/recurrent-ssm-sequences`)
 * Pure-JS deterministic simulator comparing Vanilla RNN (BPTT vanishing & O(T) serial),
 * LSTM (gated cell state, still O(T) serial), and Selective SSM / Mamba (O(log T) parallel scan + O(1) infer).
 */

const SEQ_ARCHS = [
  'Vanilla RNN (Serial · Vanishes)',
  'LSTM / GRU (Gated · Serial)',
  'Selective SSM / Mamba (Scan)',
];

export function simulateRecurrentSsm(rawParams = {}, tier = 'basic') {
  const seqArch = Math.max(0, Math.min(2, Math.round(Number(rawParams.seqArch ?? 2))));
  const selectiveGate = Math.max(0, Math.min(1, Math.round(Number(rawParams.selectiveGate ?? 1))));
  const seqLen = Math.max(128, Math.min(8192, Math.round(Number(rawParams.seqLen ?? 4096))));

  // Training parallelism: RNN/LSTM have nonlinear h_t -> strictly sequential O(T); SSM uses parallel associative prefix scan!
  const trainParallel = seqArch === 2;
  const trainSpeedX = seqArch === 2 ? Number(Math.min(48, Math.round(seqLen / 96)).toFixed(0)) : 1;

  // Long-range associative recall over seqLen tokens
  let longRecallPct;
  if (seqArch === 0) {
    longRecallPct = Math.max(4, Math.round(45 / Math.log2(seqLen / 32)));
  } else if (seqArch === 1) {
    longRecallPct = Math.max(42, Math.round(84 - Math.log2(seqLen / 128) * 5));
  } else {
    // Selective SSM (input-dependent Δ(x), B(x), C(x)) filters irrelevant filler tokens cleanly!
    longRecallPct = selectiveGate === 1 ? 94 : 74;
  }

  // Constant O(1) recurrent inference state (vs O(T) KV cache in standard Attention!)
  const inferMem = 'O(1) State';
  const statusLabel =
    seqArch === 0
      ? 'BPTT VANISHED!'
      : seqArch === 2 && selectiveGate === 1 && longRecallPct >= 92
        ? 'MAMBA OPTIMAL'
        : seqArch === 2
          ? 'LTI SSM (STATIC)'
          : 'SERIAL O(T)';

  const steps = [
    {
      index: 0,
      id: 'ingest-seq',
      label: `Sequence Horizon T = ${seqLen} Tokens (${SEQ_ARCHS[seqArch].split(' (')[0]})`,
      codeLine: 1,
      archNodeId: 'seq',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.68,
      durationMult: 0.9,
      visualPhase: 'seq',
      detail: `Processing ${seqLen}-token sequence with long-range key→value dependency across full horizon.`,
    },
    {
      index: 1,
      id: 'gate-select',
      label:
        seqArch === 2
          ? selectiveGate
            ? 'Input-Selective Δ(x), B(x), C(x) Filters Filler Tokens!'
            : 'Static LTI SSM (Cannot Selectively Forget Noise!)'
          : seqArch === 1
            ? 'LSTM Forget/Input Gates Protect Cell State cₜ'
            : 'Vanilla RNN tanh(Wh + Ux): BPTT Gradients Vanish!',
      codeLine: 2,
      archNodeId: 'gate',
      soundEvent: seqArch === 0 || (seqArch === 2 && !selectiveGate) ? 'spill' : 'transform',
      activeChannels: seqArch === 0 ? [0, 1, 4] : [0, 1],
      intensity: seqArch === 0 ? 0.94 : 0.8,
      durationMult: 1.0,
      visualPhase: 'gate',
      detail:
        seqArch === 2 && selectiveGate
          ? 'Mamba makes step size Δ(x) input-dependent so important tokens write into state h while noise is ignored!'
          : seqArch === 1
            ? 'Additive cell state highway cₜ = fₜ⊙cₜ₋₁ + iₜ⊙gₜ fights vanishing gradients.'
            : 'Repeated matrix multiplies erase tokens older than ~20 steps!',
    },
    {
      index: 2,
      id: 'parallel-scan',
      label: trainParallel
        ? `Parallel Associative Prefix Scan (${trainSpeedX}× Faster Train!)`
        : `Serial BPTT Bottleneck: O(${seqLen}) Sequential Steps (1×)!`,
      codeLine: 3,
      archNodeId: 'scan',
      soundEvent: trainParallel ? 'index' : 'spill',
      activeChannels: trainParallel ? [1, 2] : [1, 2, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'scan',
      detail: trainParallel
        ? 'Linear state recurrence hₜ = Āₜhₜ₋₁ + B̄ₜxₜ is associative → parallel GPU scan tree in O(log T) depth!'
        : 'Nonlinear hₜ₋₁ dependency forces GPU cores to wait step-by-step across all T tokens.',
    },
    {
      index: 3,
      id: 'infer-step',
      label: `Autoregressive Decode: Constant ${inferMem} · Recall ${longRecallPct}%`,
      codeLine: 4,
      archNodeId: 'infer',
      soundEvent: longRecallPct >= 88 ? 'join' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'infer',
      detail: 'Unlike O(T) Attention KV-cache, recurrent SSM steps update a fixed-size compressed state hₜ in O(1) memory!',
    },
    {
      index: 4,
      id: 'emit-ssm',
      label: `Recall ${longRecallPct}% · Train ${trainSpeedX}× (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'MAMBA OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Arch: ${SEQ_ARCHS[seqArch]} · Parallel: ${trainParallel} · Status: ${statusLabel}.`,
    },
  ];

  return {
    seqArch,
    seqArchName: SEQ_ARCHS[seqArch],
    selectiveGate,
    seqLen,
    trainParallel,
    trainSpeedX,
    longRecallPct,
    inferMem,
    statusLabel,
    audioChannels: ['Token Stream', 'Selective Gate', 'Prefix Scan', 'O(1) Decode', 'Long Recall'],
    metrics: [
      { id: 'par', label: 'Train Scan', value: trainParallel ? `PARALLEL ${trainSpeedX}x` : 'SERIAL 1x!' },
      { id: 'mem', label: 'Infer Mem', value: inferMem },
      { id: 'rec', label: 'Long Recall', value: `${longRecallPct}%` },
      { id: 'len', label: 'Context T', value: String(seqLen) },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const RECURRENT_SSM_TOPIC = {
  id: 'recurrent-ssm-sequences',
  groupId: 'deep-learning',
  wave: 2,
  accent: '#c084fc',
  codeLang: 'python',
  fallbackTitle: 'RNNs, LSTMs & State-Space Models',
  fallbackSummary:
    'Contrast serial 3D RNN/LSTM chains against a glowing parallel Prefix-Scan Tree in Selective State-Space Models (Mamba) with input-selective gating and O(1) inference state.',
  params: [
    {
      id: 'seqArch',
      label: 'Sequence Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'Vanilla RNN (Vanishes!)' },
        { value: 1, label: 'LSTM / GRU (Serial O(T))' },
        { value: 2, label: 'Selective SSM / Mamba' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'selectiveGate',
      label: 'SSM Input Selectivity',
      kind: 'enum',
      options: [
        { value: 0, label: 'Static LTI (S4)' },
        { value: 1, label: 'Selective Δ(x), B(x), C(x)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'seqLen',
      label: 'Sequence Length (T)',
      kind: 'range',
      min: 256,
      max: 8192,
      step: 256,
      default: 4096,
      tierDefaults: { basic: 4096, intermediate: 2048, advanced: 8192 },
    },
  ],
  architecture: {
    title: 'Selective State-Space Model (Mamba): Parallel Prefix Scan & O(1) State',
    nodes: [
      { id: 'seq', label: 'Long Token Stream', role: '8K+ token horizon with sparse key cues', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'gate', label: 'Selective Δ(x), B, C', role: 'Content-aware state write & forget', pos: [-1.3, 0.1, 0.45], accent: '#c084fc' },
      { id: 'scan', label: 'Parallel Prefix Scan', role: 'O(log T) GPU tree over associative recurrences', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'infer', label: 'O(1) Fixed State hₜ', role: 'Zero growing KV-cache at decode time', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Long-Context Engine', role: 'Fast training + linear O(T) scaling', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['seq', 'gate'],
      ['gate', 'scan'],
      ['scan', 'infer'],
      ['infer', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Vanilla RNNs forget early tokens and cannot parallelize across time; LSTMs add gating but stay sequential O(T). Modern Selective SSMs (Mamba) train via parallel associative scans AND decode in O(1) memory.',
      codeLines: [
        '# Selective State-Space recurrence: h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
        'delta = F.softplus(proj_dt(x))   # input-dependent selective step size!',
        'A_bar = torch.exp(delta * A)     # content-aware state decay',
        'B_bar = delta * proj_B(x)        # content-aware input write',
        'h = parallel_associative_scan(A_bar, B_bar * x)  # O(log T) GPU scan!',
        'y = (h * proj_C(x)).sum(-1)      # O(1) state memory at decode time!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What architectural breakthrough lets Selective State-Space Models (Mamba) train in parallel across 4,096 tokens like a Transformer while still decoding in O(1) constant memory like an RNN?',
        choices: [
          { id: 'assoc', label: 'Because the recurrence hₜ = Āₜhₜ₋₁ + B̄ₜxₜ is linear in hₜ₋₁, it is associative—enabling O(log T) parallel prefix-scan training and O(1) recurrent stepping at inference' },
          { id: 'drop_h', label: 'SSMs delete the hidden state completely during training' },
          { id: 'kv', label: 'SSMs store an O(T²) attention matrix at inference' },
        ],
        correctChoiceId: 'assoc',
        successFeedback: 'Spot on! Associative linear recurrence bridges parallel GPU training with constant-memory autoregressive decoding!',
        hintFeedback: 'Switch Sequence Architecture from LSTM to Selective SSM / Mamba and watch Train Scan jump from SERIAL 1x! to PARALLEL!',
      },
    },
    intermediate: {
      summary:
        'At 2,048 tokens, a Vanilla RNN vanishes to ~8% recall and crawls sequentially on GPUs. Upgrading to a Selective SSM unlocks parallel training and > 90% recall.',
      codeLines: [
        '# Replace serial Vanilla RNN with hardware-aware Selective SSM',
        'from mamba_ssm import Mamba',
        'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
        'y = layer(x_2048)  # Parallel fused GPU scan + O(1) inference state!',
        '# Eliminates O(T) serial BPTT bottleneck cleanly',
        'assert y.shape == x_2048.shape',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Break the Serial BPTT Wall: Vanilla RNN vanished at T = 2048 (Recall ~8%, Serial 1x)! Achieve Train Scan = PARALLEL and Long Recall >= 90%.',
        check: (params, sim) =>
          sim.seqLen >= 2048 && sim.trainParallel && sim.longRecallPct >= 90,
        successFeedback: 'Parallel scan unlocked! Selective SSM broke the serial BPTT wall with 94% long-range recall.',
        hintFeedback: 'Keep Sequence Length >= 2048; switch Sequence Architecture to Selective SSM / Mamba with Selectivity ON.',
      },
    },
    advanced: {
      summary:
        'On 8,192-token streams, static LTI state-space models (S4) struggle to filter noisy filler tokens, while LSTMs stall serially. Combine Selective SSM + input-dependent Δ(x), B(x), C(x) gating.',
      codeLines: [
        '# Staff 8K Streaming Sequence: Selective Mamba vs Hybrid Attention',
        'for step_block in hybrid_mamba_transformer_stack:',
        '    # 6:1 ratio of Mamba layers (O(1) state) to Attention layers!',
        '    x = step_block(x)  # Parallel 8K scan + 94% associative recall',
        '# Slashes inference KV-cache VRAM ~6x on long-context workloads!',
        'print("8K streaming decode: O(1) state per Mamba layer")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 8K Streaming Benchmark: At T = 8192, upgrade Serial LSTM / Static SSM to Status = MAMBA OPTIMAL (PARALLEL >= 40x, Long Recall >= 92%)!',
        check: (params, sim) =>
          sim.seqLen >= 8192 &&
          sim.seqArch === 2 &&
          sim.selectiveGate === 1 &&
          sim.trainParallel &&
          sim.trainSpeedX >= 40 &&
          sim.longRecallPct >= 92 &&
          sim.statusLabel === 'MAMBA OPTIMAL',
        successFeedback: 'Mamba-optimal 8K engine! Parallel associative scan + input-selective gating achieved 48× train speedup and 94% recall.',
        hintFeedback: 'Keep Sequence Length = 8192; select Selective SSM / Mamba AND Selective Δ(x), B(x), C(x).',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `A = [0.9, 0.5, 0.9, 0.8]; Bx = [1.0, 0.0, 2.0, 0.5]`,
    runnableCode: `h = 0.0; states = []
for a, b in zip(A, Bx):
    h = round(a * h + b, 3); states.append(h)
print({'recurrent_states': states, 'final_state': states[-1]})`,
    expectedCheck: 'final_state',
  },
  simulate: simulateRecurrentSsm,
};
