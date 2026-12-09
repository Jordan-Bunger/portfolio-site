/**
 * Wave 3 — Post-Training & Adaptation: DPO & GRPO Alignment (`dpo-grpo-alignment`)
 */

export function simulateDpoGrpo(rawParams = {}, tier = 'basic') {
  const algoMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.algoMode ?? 2))));
  const betaTemp = Math.max(0, Math.min(2, Math.round(Number(rawParams.betaTemp ?? 1))));
  const groupSizeG = Math.max(2, Math.min(16, Math.round(Number(rawParams.groupSizeG ?? 8))));
  const verifierOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.verifierOn ?? 1))));

  const modelsInVram = algoMode === 0 ? 4 : 2;
  const vramMultX = algoMode === 0 ? 2.1 : 1.0;

  const reasoningGainPct =
    algoMode === 2
      ? Math.min(96, Math.max(40, Math.round(58 + (verifierOn ? 24 : -12) + (groupSizeG >= 6 ? 12 : -6) + (betaTemp === 1 ? 2 : -10))))
      : algoMode === 1
      ? Math.min(89, Math.max(42, Math.round(62 + (verifierOn ? 18 : -14) + (betaTemp === 1 ? 9 : -12))))
      : Math.min(86, Math.max(40, Math.round(60 + (verifierOn ? 16 : -10) + (betaTemp === 1 ? 10 : -12))));

  const marginStability = betaTemp === 1 && verifierOn === 1 ? 'Stable' : betaTemp === 0 ? 'Collapsed!' : 'Weak';

  const statusLabel = !verifierOn
    ? 'NOISY SIGNAL!'
    : betaTemp === 0
    ? 'BETA COLLAPSE!'
    : algoMode === 0
    ? '4-MODEL VRAM HEAVY!'
    : algoMode === 2 && betaTemp === 1 && verifierOn === 1 && groupSizeG >= 8 && reasoningGainPct >= 94
    ? 'GRPO OPTIMAL'
    : algoMode === 1 && betaTemp === 1 && verifierOn === 1 && reasoningGainPct >= 88
    ? 'DPO OPTIMAL'
    : 'ALIGN TUNING';

  const steps = [
    {
      index: 0,
      id: 'rollout',
      label:
        algoMode === 2
          ? `Sample G = ${groupSizeG} Reasoning Rollouts per Prompt (GRPO Group)`
          : algoMode === 1
          ? 'Load Offline Preference Pairs (y_w, y_l) for Closed-Form DPO'
          : 'Run 4-Model PPO Loop (Policy + Ref + Reward + Value Critic!)',
      codeLine: 1,
      archNodeId: 'rollout',
      soundEvent: algoMode === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.75,
      durationMult: 0.9,
      visualPhase: 'rollout',
      detail:
        algoMode === 2
          ? `GRPO samples a group of G=${groupSizeG} completions and normalizes rewards within the group — zero learned value critic!`
          : algoMode === 1
          ? 'DPO skips online RL rollouts and value critics entirely by optimizing log-odds directly on preference pairs.'
          : 'Full PPO keeps 4 full LLM copies resident in GPU memory (2.1× VRAM overhead).',
    },
    {
      index: 1,
      id: 'ref',
      label: `Keep Only ${modelsInVram} Models in VRAM (${vramMultX.toFixed(1)}× Footprint vs Critic-Free)`,
      codeLine: 2,
      archNodeId: 'ref',
      soundEvent: modelsInVram === 2 ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'ref',
      detail:
        modelsInVram === 2
          ? 'Eliminating the Value Critic cuts alignment VRAM in half while removing critic-estimation variance.'
          : 'Training a separate Value network doubles memory and adds bootstrapping instability.',
    },
    {
      index: 2,
      id: 'adv',
      label: verifierOn
        ? algoMode === 2
          ? 'Score Group via Exact Verifier & Normalize A_i = (r_i − μ) / σ'
          : 'Compute Clean Implicit Reward Margin r̂ = β·log(π/π_ref)'
        : 'Noisy Unverified Labels / Heuristic Rewards (Misaligned!)',
      codeLine: 3,
      archNodeId: 'adv',
      soundEvent: verifierOn ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'adv',
      detail: verifierOn
        ? 'Exact math/code verifiers (GRPO) or clean preference pairs (DPO) yield hack-resistant learning signals.'
        : 'Corrupted preference pairs or weak heuristics push probability mass onto wrong reasoning chains!',
    },
    {
      index: 3,
      id: 'loss',
      label:
        betaTemp === 1
          ? 'Optimize Margin with Balanced β = 0.1 (Stable Policy Shift)'
          : betaTemp === 0
          ? 'Over-Sharp β = 0.01 (Likelihood Collapse on Both y_w & y_l!)'
          : 'Over-Damped β = 1.0 (Minimal Policy Adaptation)',
      codeLine: 4,
      archNodeId: 'loss',
      soundEvent: betaTemp === 1 ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'loss',
      detail:
        betaTemp === 0
          ? 'Too-small β collapses log-probabilities across the board and destroys generation fluency!'
          : 'β = 0.1 balances preference margin growth against KL fidelity to π_ref.',
    },
    {
      index: 4,
      id: 'eval',
      label: `Alignment Eval: ${statusLabel} (Reasoning ${reasoningGainPct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'GRPO OPTIMAL' || statusLabel === 'DPO OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Reasoning = ${reasoningGainPct}% · Models = ${modelsInVram} · Margin = ${marginStability} · Group G = ${groupSizeG}.`,
    },
  ];

  return {
    algoMode,
    betaTemp,
    groupSizeG,
    verifierOn,
    modelsInVram,
    vramMultX,
    reasoningGainPct,
    marginStability,
    statusLabel,
    audioChannels: ['Group Rollout', 'Critic-Free', 'Advantage A_i', 'Beta Margin', 'Reason Gate'],
    metrics: [
      { id: 'gain', label: 'Reasoning', value: `${reasoningGainPct}%` },
      { id: 'mods', label: 'VRAM Models', value: `${modelsInVram}` },
      { id: 'grp', label: 'Group G', value: `${groupSizeG}` },
      { id: 'marg', label: 'Margin', value: marginStability },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const DPO_GRPO_TOPIC = {
  id: 'dpo-grpo-alignment',
  groupId: 'post-training-adaptation',
  wave: 3,
  accent: '#fbbf24',
  codeLang: 'python',
  fallbackTitle: 'DPO & GRPO Alignment',
  fallbackSummary:
    'Explore critic-free alignment in 3D: compare 4-model PPO against closed-form DPO preference margins and GRPO group-relative advantage normalization over G verifiable rollouts.',
  params: [
    {
      id: 'algoMode',
      label: 'Alignment Algorithm',
      kind: 'enum',
      options: [
        { value: 0, label: 'PPO + Value Critic (4 Models)' },
        { value: 1, label: 'DPO (Closed-Form Pairs)' },
        { value: 2, label: 'GRPO (Group-Relative RL)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 2 },
    },
    {
      id: 'betaTemp',
      label: 'KL / Margin Temperature β',
      kind: 'enum',
      options: [
        { value: 0, label: 'β = 0.01 (Collapse!)' },
        { value: 1, label: 'β = 0.1 (Balanced)' },
        { value: 2, label: 'β = 1.0 (Under-Shift)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'groupSizeG',
      label: 'GRPO Group Size G',
      kind: 'range',
      min: 2,
      max: 16,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 4, advanced: 2 },
    },
    {
      id: 'verifierOn',
      label: 'Preference / Verifier Signal',
      kind: 'enum',
      options: [
        { value: 0, label: 'Noisy Unverified Labels' },
        { value: 1, label: 'Clean Pairs / Exact Verifier' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Critic-Free Alignment: DPO Implicit Reward & GRPO Group-Relative Verifiable RL',
    nodes: [
      { id: 'rollout', label: 'G = 8 Rollout Group', role: 'Samples diverse CoT candidates per prompt', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'ref', label: '2-Model VRAM (No Critic)', role: 'Drops Value LLM — 50% alignment memory', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'adv', label: 'Group Norm A_i=(r-μ)/σ', role: 'Exact math/code verifier scores rollouts', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'loss', label: 'Balanced β = 0.1 Gate', role: 'Prevents likelihood collapse vs π_ref', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '96% Reasoning Gain', role: 'Hack-resistant verifiable RL alignment', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['rollout', 'ref'],
      ['ref', 'adv'],
      ['adv', 'loss'],
      ['loss', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'DPO derives a closed-form preference loss directly from the policy and π_ref, while GRPO replaces PPO’s giant Value Critic with group-normalized advantages A_i = (r_i − μ) / σ over G verifiable rollouts.',
      defaultParams: { algoMode: 2, betaTemp: 1, groupSizeG: 8, verifierOn: 1 },
      codeLines: [
        '# GRPO critic-free group advantage + DPO closed-form loss',
        'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
        'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
        'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
        'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
        '# Zero Value Critic network -> 50% VRAM & 96% verifiable reasoning!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What key architectural bottleneck of classic PPO-RLHF do both DPO and GRPO eliminate?',
        choices: [
          {
            id: 'critic_free',
            label: 'They remove the separate learned Value Critic network (halving alignment VRAM and cutting critic-estimation variance)',
          },
          {
            id: 'no_ref_model',
            label: 'They remove the transformer attention heads during fine-tuning',
          },
          {
            id: 'supervised_only',
            label: 'They replace gradient descent with k-nearest-neighbor lookup tables',
          },
        ],
        correctChoiceId: 'critic_free',
        successFeedback: 'Spot on! Dropping the Value Critic halves alignment VRAM and powers modern reasoning models via GRPO!',
        hintFeedback: 'Compare VRAM Models for PPO (4 Models) vs DPO / GRPO (2 Models)!',
      },
    },
    intermediate: {
      summary:
        '4-model PPO eats 2.1× alignment VRAM! Switch to critic-free DPO or GRPO (2 models) while keeping Reasoning >= 85%.',
      defaultParams: { algoMode: 0, betaTemp: 1, groupSizeG: 4, verifierOn: 1 },
      codeLines: [
        '# Replace 4-model PPO with 2-model critic-free DPO or GRPO',
        'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
        'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
        'assert models_in_vram == 2  # Policy + Frozen Reference only!',
        'assert eval.reasoning_gain_pct >= 85',
        '# Cuts alignment VRAM in half while lifting reasoning accuracy!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Drop the Heavy Value Critic: PPO needs 4 models in VRAM! Switch to critic-free alignment to achieve VRAM Models = 2 and Reasoning >= 85%.',
        check: (params, sim) => sim.modelsInVram === 2 && sim.reasoningGainPct >= 85,
        successFeedback: 'Critic eliminated! You halved alignment VRAM while keeping reasoning quality >= 85%.',
        hintFeedback: 'Switch Alignment Algorithm to DPO or GRPO (with Group Size G >= 8 for GRPO).',
      },
    },
    advanced: {
      summary:
        'GRPO with G = 2, β = 0.01, and noisy rewards collapses! Restore Exact Verifier, β = 0.1, and Group Size G >= 8 to hit GRPO OPTIMAL (96% Reasoning).',
      defaultParams: { algoMode: 2, betaTemp: 0, groupSizeG: 2, verifierOn: 0 },
      codeLines: [
        '# Staff GRPO Reasoning Recipe (G >= 8, β = 0.1, Exact Verifier)',
        'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
        'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
        'A = (r - mean(r)) / (std(r) + 1e-8)  # Stable baseline at G >= 8',
        'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
        '# 96% Reasoning · 2 Models VRAM · Stable Margin · GRPO OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff GRPO Tuning: Fix G=2 noisy β-collapse to GRPO OPTIMAL (Reasoning >= 94%, VRAM Models = 2, Margin = Stable)!',
        check: (params, sim) =>
          sim.statusLabel === 'GRPO OPTIMAL' &&
          sim.reasoningGainPct >= 94 &&
          sim.modelsInVram === 2,
        successFeedback: 'GRPO mastered! G >= 8 rollouts + exact verifier + β=0.1 achieved 96% reasoning with zero value critic!',
        hintFeedback: 'Keep GRPO, set β = 0.1, enable Clean Pairs / Exact Verifier, and raise Group Size G >= 8.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'rewards = [1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 1.0]',
    runnableCode: `mu = sum(rewards)/len(rewards)
std = (sum((r-mu)**2 for r in rewards)/len(rewards))**0.5
adv = [round((r-mu)/(std+1e-8), 2) for r in rewards]
print(f"GRPO G={len(rewards)} adv={adv[:4]}")`,
    expectedCheck: 'GRPO G=8',
  },
  simulate: simulateDpoGrpo,
};
