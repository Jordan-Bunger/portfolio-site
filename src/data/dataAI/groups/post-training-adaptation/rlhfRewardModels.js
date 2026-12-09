/**
 * Wave 3 — Post-Training & Adaptation: RLHF & Reward Model Dynamics (`rlhf-reward-models`)
 */

export function simulateRlhfRewardModels(rawParams = {}, tier = 'basic') {
  const klBeta = Math.max(0, Math.min(2, Math.round(Number(rawParams.klBeta ?? 1))));
  const rmQuality = Math.max(0, Math.min(1, Math.round(Number(rawParams.rmQuality ?? 1))));
  const ppoClip = Math.max(0, Math.min(1, Math.round(Number(rawParams.ppoClip ?? 1))));
  const trainStepsK = Math.max(1, Math.min(20, Math.round(Number(rawParams.trainStepsK ?? 6))));

  const klDrift = Number(
    (klBeta === 0 ? 18.5 + trainStepsK * 1.4 : klBeta === 1 ? 2.4 + trainStepsK * 0.25 : 0.15).toFixed(1)
  );
  const rewardHack = klBeta === 0 || (rmQuality === 0 && trainStepsK >= 10);

  const proxyReward = Number(
    (klBeta === 2 ? 0.22 : Math.min(4.8, 0.8 + trainStepsK * (klBeta === 0 ? 0.22 : 0.09))).toFixed(2)
  );

  const trueHumanScorePct =
    klBeta === 2
      ? 64
      : rewardHack
      ? Math.max(28, Math.round(78 - klDrift * 1.6 - (rmQuality ? 0 : 12)))
      : Math.min(
          95,
          Math.round(
            68 +
              (rmQuality ? 16 : -4) +
              (ppoClip ? 9 : -14) +
              (trainStepsK >= 4 && trainStepsK <= 10 ? 2 : -5)
          )
        );

  const statusLabel = rewardHack
    ? 'REWARD HACKING!'
    : !ppoClip
    ? 'PPO COLLAPSE!'
    : klBeta === 2
    ? 'POLICY FROZEN!'
    : klBeta === 1 && rmQuality === 1 && ppoClip === 1 && trueHumanScorePct >= 93
    ? 'RLHF OPTIMAL'
    : 'POLICY TUNING';

  const steps = [
    {
      index: 0,
      id: 'pref',
      label: rmQuality ? 'Train Bradley–Terry RM on Debiased Preference Pairs (y_w > y_l)' : 'Train RM on Length-Biased Pairs (Rewards Verbose Fluff!)',
      codeLine: 1,
      archNodeId: 'pref',
      soundEvent: rmQuality ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'pref',
      detail: rmQuality
        ? 'Length-controlled preference pairs train σ(r(x,y_w) - r(x,y_l)) to score true helpfulness and accuracy.'
        : 'Length-biased preference data teaches the reward model that longer boilerplate always beats concise truth!',
    },
    {
      index: 1,
      id: 'rm',
      label: `Score Policy Rollouts via Reward Model (Proxy r = +${proxyReward})`,
      codeLine: 2,
      archNodeId: 'rm',
      soundEvent: rewardHack ? 'spill' : 'index',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'rm',
      detail: rewardHack
        ? 'Goodhart’s Law: proxy reward shoots up while actual human usefulness collapses!'
        : 'Proxy reward tracks true human preferences closely within the trust region.',
    },
    {
      index: 2,
      id: 'ppo',
      label: ppoClip ? 'Update Policy with PPO Clipped Surrogate (ε = 0.2)' : 'Unclipped Policy Gradient Step (Destabilizes Logits!)',
      codeLine: 3,
      archNodeId: 'ppo',
      soundEvent: ppoClip ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'ppo',
      detail: ppoClip
        ? 'Clipping the importance ratio r_t(θ) to [1-ε, 1+ε] prevents destructive policy jumps on outlier rewards.'
        : 'Without clipping, a single noisy advantage update collapses policy coherence!',
    },
    {
      index: 3,
      id: 'kl',
      label:
        klBeta === 0
          ? `KL Tether Snapped (β = 0 · Drift = ${klDrift} nats!)`
          : klBeta === 1
          ? `Enforce KL Tether β = 0.05 vs Frozen π_ref (Drift = ${klDrift} nats)`
          : 'Over-Tight KL β = 1.0 (Policy Frozen Near π_ref)',
      codeLine: 4,
      archNodeId: 'kl',
      soundEvent: klBeta === 1 ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'kl',
      detail:
        klBeta === 0
          ? 'With β = 0, the policy drifts into adversarial gibberish that exploits reward-model blind spots!'
          : klBeta === 1
          ? 'Subtracting β·KL(π_θ || π_ref) anchors fluent language while permitting real alignment gains.'
          : 'β = 1.0 prevents meaningful improvement over the initial SFT checkpoint.',
    },
    {
      index: 4,
      id: 'human',
      label: `Human Gold Eval: ${trueHumanScorePct}% · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'human',
      soundEvent: statusLabel === 'RLHF OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'human',
      detail: `Human Score = ${trueHumanScorePct}% · Proxy r = +${proxyReward} · KL Drift = ${klDrift} nats.`,
    },
  ];

  return {
    klBeta,
    rmQuality,
    ppoClip,
    trainStepsK,
    klDrift,
    rewardHack,
    proxyReward,
    trueHumanScorePct,
    statusLabel,
    audioChannels: ['Pref Pairs', 'Reward Model', 'PPO Clip', 'KL Tether', 'Human Gold'],
    metrics: [
      { id: 'human', label: 'Human Gold', value: `${trueHumanScorePct}%` },
      { id: 'proxy', label: 'Proxy r', value: `+${proxyReward}` },
      { id: 'kl', label: 'KL Drift', value: `${klDrift}` },
      { id: 'hack', label: 'Goodhart', value: rewardHack ? 'HACKED!' : 'Clean' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const RLHF_REWARD_TOPIC = {
  id: 'rlhf-reward-models',
  groupId: 'post-training-adaptation',
  wave: 3,
  accent: '#fbbf24',
  codeLang: 'python',
  fallbackTitle: 'RLHF & Reward Model Dynamics',
  fallbackSummary:
    'Watch an elastic 3D KL tether anchor a PPO policy to π_ref: snap the tether (β = 0) to witness Goodhart’s Law reward hacking where proxy reward soars while human quality collapses.',
  params: [
    {
      id: 'klBeta',
      label: 'KL Penalty Tether (β)',
      kind: 'enum',
      options: [
        { value: 0, label: 'β = 0.0 (No KL Tether!)' },
        { value: 1, label: 'β = 0.05 (Balanced Tether)' },
        { value: 2, label: 'β = 1.0 (Frozen Policy)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'rmQuality',
      label: 'Reward Model Calibration',
      kind: 'enum',
      options: [
        { value: 0, label: 'Noisy Length-Biased RM' },
        { value: 1, label: 'Debiased Bradley–Terry RM' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'ppoClip',
      label: 'PPO Policy Clipping',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unclipped Steps (Volatile!)' },
        { value: 1, label: 'PPO Clip ε = 0.2' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'trainStepsK',
      label: 'RL Rollout Steps (K)',
      kind: 'range',
      min: 1,
      max: 20,
      step: 1,
      default: 6,
      tierDefaults: { basic: 6, intermediate: 14, advanced: 16 },
    },
  ],
  architecture: {
    title: 'RLHF PPO Pipeline: Debiased Bradley–Terry RM + Clipped Policy + KL Anchor to π_ref',
    nodes: [
      { id: 'pref', label: 'Debiased Pref Pairs', role: 'Length-controlled human y_w > y_l pairs', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'rm', label: 'Bradley–Terry RM', role: 'Scores candidate completions r_φ(x, y)', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'ppo', label: 'PPO Clipped Policy', role: 'Trust-region ε=0.2 ratio clipping', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'kl', label: 'KL Tether β·KL(π||π₀)', role: 'Prevents Goodhart drift from SFT base', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'human', label: '95% Human Aligned', role: 'High true win-rate · Controlled KL ~3.9', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['pref', 'rm'],
      ['rm', 'ppo'],
      ['ppo', 'kl'],
      ['kl', 'human'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'RLHF trains a Bradley–Terry reward model on preference pairs, then optimizes the policy with PPO while tethering it to the frozen SFT reference via a KL penalty to prevent reward hacking.',
      defaultParams: { klBeta: 1, rmQuality: 1, ppoClip: 1, trainStepsK: 6 },
      codeLines: [
        '# RLHF total reward = proxy reward minus KL tether to frozen π_ref',
        'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
        'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
        'total_reward = rm(x, y) - beta_kl * kl_div  # Goodhart safeguard!',
        'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
        '# Keeps KL drift ~3.9 nats while lifting true human win-rate to 95%!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is the KL divergence penalty `−β · KL(π_θ || π_ref)` essential during RLHF policy optimization?',
        choices: [
          {
            id: 'kl_tether',
            label: 'It tethers the policy near fluent SFT behavior so PPO cannot exploit reward-model blind spots (Goodhart’s Law reward hacking)',
          },
          {
            id: 'higher_lr',
            label: 'It doubles the learning rate on every gradient step to finish training faster',
          },
          {
            id: 'zero_ref',
            label: 'It erases the reference SFT model weights so the policy starts from random noise',
          },
        ],
        correctChoiceId: 'kl_tether',
        successFeedback: 'Spot on! Without the KL tether, proxy reward skyrockets while real human quality collapses!',
        hintFeedback: 'Toggle KL Penalty Tether between β = 0.0 (REWARD HACKING!) and β = 0.05 (RLHF OPTIMAL)!',
      },
    },
    intermediate: {
      summary:
        'With β = 0 over 14K steps, KL drift explodes to 38.1 and human quality plunges into reward hacking! Re-engage the balanced KL tether (β = 0.05) and tame rollout steps.',
      defaultParams: { klBeta: 0, rmQuality: 1, ppoClip: 1, trainStepsK: 14 },
      codeLines: [
        '# Re-attach KL tether to stop Goodhart reward hacking',
        'beta_kl = 0.05  # Adaptive target KL <= 6.0 nats',
        'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
        'if kl_est > 6.0: beta_kl *= 1.5  # Early-stop or tighten tether',
        'assert not reward_hacked and human_gold_score >= 88',
        '# Restores true human alignment without sacrificing reward signal!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop Reward Hacking: β = 0 drove KL drift to 38.1! Re-attach the KL tether to achieve Goodhart = Clean, KL Drift <= 8, and Human Gold >= 88%.',
        check: (params, sim) =>
          !sim.rewardHack && sim.klDrift <= 8 && sim.trueHumanScorePct >= 88,
        successFeedback: 'Reward hacking halted! The KL tether brought policy drift under control and restored true quality.',
        hintFeedback: 'Set KL Penalty Tether to β = 0.05 (Balanced Tether) and keep steps moderate (4–10K).',
      },
    },
    advanced: {
      summary:
        'β = 0 + length-biased RM + unclipped PPO over 16K steps causes total Goodhart collapse! Enable Debiased RM, PPO Clip ε=0.2, β=0.05, and 4–10K steps for RLHF OPTIMAL.',
      defaultParams: { klBeta: 0, rmQuality: 0, ppoClip: 0, trainStepsK: 16 },
      codeLines: [
        '# Staff RLHF Stabilization: Debiased RM + PPO ε=0.2 + β=0.05 + Early Stop',
        'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
        'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
        'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
        'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
        '# 95% Human Gold · KL 3.9 · Clean Goodhart · RLHF OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff RLHF Recovery: Cure length-biased RM + unclipped PPO + β=0 collapse to RLHF OPTIMAL (Human Gold >= 93%, KL Drift <= 6.0)!',
        check: (params, sim) =>
          sim.statusLabel === 'RLHF OPTIMAL' &&
          sim.trueHumanScorePct >= 93 &&
          sim.klDrift <= 6.0,
        successFeedback: 'RLHF dynamics mastered! Debiased RM + PPO clipping + balanced KL tether hit 95% human gold!',
        hintFeedback: 'Enable β = 0.05, Debiased Bradley–Terry RM, PPO Clip ε = 0.2, and tune Rollout Steps to 4–10K.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'proxy_r, kl_div, beta = 1.34, 3.9, 0.05',
    runnableCode: `shaped_r = proxy_r - beta * kl_div
print(f"KL-tethered reward={shaped_r:.3f} (KL={kl_div} nats)")`,
    expectedCheck: 'KL-tethered reward=',
  },
  simulate: simulateRlhfRewardModels,
};
