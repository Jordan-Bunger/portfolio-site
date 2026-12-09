/**
 * Wave 2 · Group 7 · Topic 1: Gradient Descent & LR Schedules
 * (`optimization-evaluation/gradient-descent-schedules`)
 * Pure-JS deterministic simulator for step-size stability bound η < 2/L,
 * linear warmup, cosine annealing decay, and mini-batch SGD noise.
 */

const SCHEDULES = ['Constant LR', 'Step Decay', 'Cosine Annealing'];

export function simulateGradientSchedules(rawParams = {}, tier = 'basic') {
  const lr = Math.max(0.02, Math.min(0.9, Number(rawParams.lr ?? 0.18)));
  const scheduleType = Math.max(0, Math.min(2, Math.round(Number(rawParams.scheduleType ?? 2))));
  const warmupOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.warmupOn ?? 1))));
  const sharpInit = Math.max(0, Math.min(1, Math.round(Number(rawParams.sharpInit ?? 0))));

  // Curvature Lipschitz constant L: stability requires lr < 2/L (here 2/L = 0.40 normally, 0.28 under sharp init without warmup)
  const stabilityLimit = sharpInit === 1 && warmupOn === 0 ? 0.22 : 0.42;
  const diverged = lr > stabilityLimit;

  // Convergence speed & final loss
  const tooSlow = lr < 0.05;
  const decayBonus = scheduleType === 2 ? 0.055 : scheduleType === 1 ? 0.032 : 0;
  const warmupBonus = sharpInit === 1 && warmupOn === 1 ? 0.03 : 0;
  const finalLoss = diverged
    ? 9.99
    : Number(
        Math.max(
          0.045,
          Math.min(0.95, 0.14 + (tooSlow ? 0.28 : Math.abs(lr - 0.18) * 0.45) - decayBonus - warmupBonus)
        ).toFixed(3)
      );

  const stepsToMin = diverged ? 999 : Math.round(Math.max(25, 130 - lr * 260 + (tooSlow ? 140 : 0) - scheduleType * 12));
  const statusLabel = diverged
    ? 'DIVERGED!'
    : finalLoss <= 0.085 && scheduleType === 2 && (!sharpInit || warmupOn === 1)
      ? 'COSINE OPTIMAL'
      : finalLoss <= 0.15
        ? 'CONVERGED'
        : 'SLOW CRAWL';

  const steps = [
    {
      index: 0,
      id: 'init-weights',
      label: sharpInit
        ? warmupOn
          ? 'Linear Warmup: Ramp η Gently Over Sharp Start'
          : 'NO Warmup on Sharp Curvature → Early Spike!'
        : `Initialize θ₀ · Peak η = ${lr.toFixed(2)}`,
      codeLine: 1,
      archNodeId: 'warmup',
      soundEvent: sharpInit && !warmupOn ? 'spill' : 'scan',
      activeChannels: sharpInit && !warmupOn ? [0, 4] : [0],
      intensity: sharpInit && !warmupOn ? 0.92 : 0.65,
      durationMult: 0.9,
      visualPhase: 'warmup',
      detail:
        sharpInit && !warmupOn
          ? `Early curvature L is steep (limit η <= ${stabilityLimit}) — jumping straight to full LR destabilizes weights!`
          : 'Linear warmup safely aligns early gradients before hitting peak learning rate.',
    },
    {
      index: 1,
      id: 'stability-check',
      label: diverged
        ? `UNSTABLE! η=${lr.toFixed(2)} > 2/L (${stabilityLimit}) → Overshoot!`
        : `Stable Step: η=${lr.toFixed(2)} < 2/L (${stabilityLimit})`,
      codeLine: 2,
      archNodeId: 'step',
      soundEvent: diverged ? 'spill' : 'transform',
      activeChannels: diverged ? [0, 1, 4] : [0, 1],
      intensity: diverged ? 0.96 : 0.78,
      durationMult: 1.0,
      visualPhase: 'step',
      detail: diverged
        ? 'Each gradient step bounces higher up the opposite parabola wall until weights explode to NaN!'
        : 'Step size stays strictly inside the Lipschitz stability bound 2/L.',
    },
    {
      index: 2,
      id: 'apply-schedule',
      label: `LR Schedule: ${SCHEDULES[scheduleType]}`,
      codeLine: 3,
      archNodeId: 'scheduler',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'schedule',
      detail:
        scheduleType === 2
          ? 'Smooth cosine decay η(t) = η_min + ½(η_max−η_min)(1+cos(πt/T)) settles deep into the valley floor.'
          : scheduleType === 1
            ? 'Piecewise step drops cut oscillation near the minimum.'
            : 'Constant LR keeps bouncing around the valley floor instead of settling.',
    },
    {
      index: 3,
      id: 'sgd-settle',
      label: diverged ? 'Loss Exploded to NaN!' : `Settled in ~${stepsToMin} Steps (Loss ${finalLoss})`,
      codeLine: 4,
      archNodeId: 'basin',
      soundEvent: diverged ? 'spill' : 'join',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'settle',
      detail: diverged
        ? 'Lower learning rate η or enable warmup to stay inside the convergence basin.'
        : `Smooth annealing damped mini-batch jitter down to final loss ${finalLoss}.`,
    },
    {
      index: 4,
      id: 'emit-gd',
      label: `Final Loss ${diverged ? 'NaN' : finalLoss} · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: diverged ? 'spill' : 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Schedule: ${SCHEDULES[scheduleType]} · Warmup: ${warmupOn ? 'ON' : 'OFF'} · Status: ${statusLabel}.`,
    },
  ];

  return {
    lr,
    scheduleType,
    scheduleName: SCHEDULES[scheduleType],
    warmupOn,
    sharpInit,
    stabilityLimit,
    diverged,
    finalLoss,
    stepsToMin,
    statusLabel,
    audioChannels: ['Warmup Ramp', 'Grad Step', 'Cosine Decay', 'Basin Settle', 'Loss Audit'],
    metrics: [
      { id: 'bound', label: '2/L Limit', value: `<= ${stabilityLimit}` },
      { id: 'div', label: 'Stability', value: diverged ? 'DIVERGED!' : 'STABLE' },
      { id: 'loss', label: 'Final Loss', value: diverged ? 'NaN!' : String(finalLoss) },
      { id: 'steps', label: 'Steps', value: diverged ? '∞' : String(stepsToMin) },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const GRADIENT_SCHEDULES_TOPIC = {
  id: 'gradient-descent-schedules',
  groupId: 'optimization-evaluation',
  wave: 2,
  accent: '#a78bfa',
  codeLang: 'python',
  fallbackTitle: 'Gradient Descent & LR Schedules',
  fallbackSummary:
    'Watch a 3D trajectory descend (or explode out of!) a loss bowl around the η < 2/L stability bound, using Linear Warmup and Cosine Annealing to settle cleanly at the minimum.',
  params: [
    {
      id: 'scheduleType',
      label: 'LR Schedule',
      kind: 'enum',
      options: [
        { value: 0, label: 'Constant LR' },
        { value: 1, label: 'Step Decay' },
        { value: 2, label: 'Cosine Annealing' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'warmupOn',
      label: 'Linear Warmup',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Jump to Peak)' },
        { value: 1, label: 'Enabled (Warmup Ramp)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'lr',
      label: 'Peak Learning Rate η',
      kind: 'range',
      min: 0.04,
      max: 0.84,
      step: 0.04,
      default: 0.16,
      tierDefaults: { basic: 0.16, intermediate: 0.64, advanced: 0.36 },
    },
    {
      id: 'sharpInit',
      label: 'Initial Curvature',
      kind: 'enum',
      options: [
        { value: 0, label: 'Smooth Start (L = 4.8)' },
        { value: 1, label: 'Sharp Transformer Start' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Warmup + Cosine Annealing Gradient Descent Optimization Loop',
    nodes: [
      { id: 'warmup', label: 'Linear Warmup', role: 'Protect steep early gradients from spiking', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'step', label: 'Stability Check 2/L', role: 'Ensure step size η stays inside convergence bound', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'scheduler', label: 'Cosine Scheduler', role: 'Smoothly anneal η → η_min over T steps', pos: [0, -0.2, 0], accent: '#818cf8' },
      { id: 'basin', label: 'Basin Convergence', role: 'Damp SGD noise at valley floor', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Final Loss Gate', role: 'Verify stable low-loss minimum', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['warmup', 'step'],
      ['step', 'scheduler'],
      ['scheduler', 'basin'],
      ['basin', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Gradient descent steps θ ← θ − η∇L(θ) only converge when η < 2/L (where L is the maximum curvature). Pairing Linear Warmup with Cosine Annealing lets models descend fast early and settle precisely late.',
      codeLines: [
        '# PyTorch Linear Warmup + Cosine Annealing LR Schedule',
        'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
        'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
        'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
        'for batch in loader:',
        '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'On a quadratic loss bowl with curvature L, what happens if you set a constant learning rate η strictly larger than 2 / L?',
        choices: [
          { id: 'diverge', label: 'Every step overshoots past the opposite wall with growing amplitude until loss explodes to NaN' },
          { id: 'faster', label: 'Gradient descent jumps straight to the global minimum in a single step' },
          { id: 'freeze', label: 'Gradients vanish to zero immediately and weights never move' },
        ],
        correctChoiceId: 'diverge',
        successFeedback: 'Spot on! Beyond η = 2/L, the contraction factor |1 − ηL| > 1 amplifies error exponentially on every single step.',
        hintFeedback: 'Push Peak Learning Rate η above 0.44 and watch Stability flip to DIVERGED! (NaN).',
      },
    },
    intermediate: {
      summary:
        'A constant LR of 0.64 exceeds the 2/L bound and explodes to NaN. Bring η inside the stable zone (0.12–0.24) and switch to Cosine Annealing so the iterate settles deep in the minimum.',
      codeLines: [
        '# Replace unstable constant LR with safe peak + Cosine Annealing',
        'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
        'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
        'for step in range(100):',
        '    opt.zero_grad(); loss = criterion(model(x), y)',
        '    loss.backward(); opt.step(); sched.step()',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop the NaN Explosion: Constant η = 0.64 blew past 2/L! Stabilize training to hit Stability = STABLE and Final Loss <= 0.11.',
        check: (params, sim) => !sim.diverged && sim.finalLoss <= 0.11 && sim.scheduleType >= 1,
        successFeedback: 'Smooth convergence! Staying below 2/L with LR decay drove Final Loss below 0.11.',
        hintFeedback: 'Lower Peak Learning Rate η into 0.12–0.24 and switch LR Schedule to Cosine Annealing.',
      },
    },
    advanced: {
      summary:
        'Modern Transformers start in regions of sharp initial curvature where full peak LR immediately explodes. Linear Warmup protects early steps so Cosine Annealing can reach the lowest loss basin.',
      codeLines: [
        '# Transformer-grade schedule: 5% Linear Warmup -> Cosine to 0.1x peak',
        'def lr_lambda(step):',
        '    if step < warmup_steps: return (step + 1) / warmup_steps',
        '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
        '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
        'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Transformer Schedule: Under Sharp Transformer Start, achieve Status = COSINE OPTIMAL (Final Loss <= 0.085, STABLE, Warmup ON)!',
        check: (params, sim) =>
          sim.sharpInit === 1 &&
          sim.warmupOn === 1 &&
          sim.scheduleType === 2 &&
          !sim.diverged &&
          sim.finalLoss <= 0.085 &&
          sim.statusLabel === 'COSINE OPTIMAL',
        successFeedback: 'Textbook LLM schedule! Linear Warmup + Cosine Annealing stabilized the sharp start and hit optimal loss.',
        hintFeedback: 'Keep Sharp Transformer Start; enable Linear Warmup, select Cosine Annealing, and set η around 0.16–0.20.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; L = 5.0; eta = 0.18; steps = 10`,
    runnableCode: `x = 2.0
for t in range(steps):
    lr_t = eta * 0.5 * (1 + math.cos(math.pi * t / steps))
    x -= lr_t * (L * x)
print({'stability_2_over_L': round(2/L, 3), 'final_x': round(x, 4), 'final_loss': round(0.5*L*x*x, 5)})`,
    expectedCheck: 'final_loss',
  },
  simulate: simulateGradientSchedules,
};
