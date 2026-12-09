/**
 * Wave 2 · Group 7 · Topic 3: Loss Landscapes & Conditioning
 * (`optimization-evaluation/loss-landscapes-conditioning`)
 * Pure-JS deterministic simulator for Hessian conditioning κ, saddle points,
 * gradient norm clipping, preconditioning (LayerNorm), and sharp vs flat minima.
 */

export function simulateLossLandscapes(rawParams = {}, tier = 'basic') {
  const gradClipOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.gradClipOn ?? 1))));
  const precondOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.precondOn ?? 1))));
  const batchSize = Math.max(16, Math.min(1024, Math.round(Number(rawParams.batchSize ?? 64))));
  const steepCliff = Math.max(0, Math.min(1, Math.round(Number(rawParams.steepCliff ?? 1))));

  // Conditioning κ drops dramatically with LayerNorm / Preconditioning
  const hessianKappa = precondOn === 1 ? 14 : 2400;
  // Steep cliff without gradient clipping causes exploding gradient norm!
  const rawGradNorm = steepCliff === 1 ? (precondOn ? 28.0 : 92.0) : 3.2;
  const effectiveGradNorm = gradClipOn === 1 ? Math.min(1.0, rawGradNorm) : rawGradNorm;
  const exploded = effectiveGradNorm > 10.0;

  // Large deterministic batches (> 256) get trapped in sharp minima; moderate/small stochastic batches escape into flat basins!
  const inFlatBasin = !exploded && batchSize <= 128 && precondOn === 1;
  const sharpTrap = !exploded && batchSize > 256;

  // Test loss reflects basin flatness (shift between train & test landscape hurts sharp minima badly!)
  const testLoss = exploded
    ? 9.99
    : Number(
        Math.max(
          0.08,
          Math.min(0.75, 0.10 + (inFlatBasin ? 0.0 : sharpTrap ? 0.16 : 0.08) + (precondOn ? 0 : 0.11))
        ).toFixed(3)
      );

  const basinLabel = exploded ? 'EXPLODED!' : inFlatBasin ? 'FLAT MINIMUM' : sharpTrap ? 'SHARP TRAP' : 'NARROW VALLEY';
  const statusLabel = inFlatBasin && !exploded && testLoss <= 0.12 ? 'FLAT & STABLE' : exploded ? 'GRAD EXPLODED' : 'SHARP/ILL-COND';

  const steps = [
    {
      index: 0,
      id: 'hessian-spectrum',
      label: precondOn
        ? `Preconditioned Hessian: κ = ${hessianKappa} (Smooth)`
        : `Ill-Conditioned Ravine: κ = ${hessianKappa}!`,
      codeLine: 1,
      archNodeId: 'hessian',
      soundEvent: precondOn ? 'scan' : 'spill',
      activeChannels: precondOn ? [0] : [0, 4],
      intensity: precondOn ? 0.68 : 0.9,
      durationMult: 0.9,
      visualPhase: 'hessian',
      detail: precondOn
        ? 'LayerNorm / RMSNorm + residual highways equalize eigenvalue spread across directions.'
        : 'Huge ratio λ_max / λ_min creates treacherous cliff walls next to flat saddle ridges!',
    },
    {
      index: 1,
      id: 'saddle-escape',
      label: batchSize <= 128
        ? `Stochastic Batch (${batchSize}) Escapes Saddle Points`
        : `Huge Batch (${batchSize}) Lacks Noise → Sharp Trap Risk`,
      codeLine: 2,
      archNodeId: 'saddle',
      soundEvent: sharpTrap ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'saddle',
      detail:
        batchSize <= 128
          ? 'Mini-batch gradient noise shakes iterates off zero-gradient saddle plateaus into wide basins.'
          : 'Ultra-large batches follow deterministic paths straight into narrow, brittle sharp minima.',
    },
    {
      index: 2,
      id: 'clip-norm',
      label: gradClipOn
        ? `Global Norm Clip (max_norm=1.0) → ‖g‖ = ${effectiveGradNorm.toFixed(1)}`
        : exploded
          ? `EXPLODING GRADIENT! ‖g‖ = ${effectiveGradNorm.toFixed(1)} → NaN!`
          : `Unclipped Grad ‖g‖ = ${effectiveGradNorm.toFixed(1)}`,
      codeLine: 3,
      archNodeId: 'clip',
      soundEvent: exploded ? 'spill' : 'index',
      activeChannels: exploded ? [1, 2, 4] : [1, 2],
      intensity: exploded ? 0.96 : 0.82,
      durationMult: 1.0,
      visualPhase: 'clip',
      detail: gradClipOn
        ? 'Rescaling g ← g · (1.0 / ‖g‖) preserves gradient direction while stopping cliff-wall catapults!'
        : 'Hitting a steep loss cliff without clipping launches parameters out of the basin into NaN.',
    },
    {
      index: 3,
      id: 'basin-width',
      label: `Basin Curvature: ${basinLabel}`,
      codeLine: 4,
      archNodeId: 'basin',
      soundEvent: inFlatBasin ? 'join' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'basin',
      detail: inFlatBasin
        ? 'Wide, flat basin tolerates train→test distribution shift with minimal generalization loss.'
        : 'Sharp basin loses accuracy rapidly when test distribution shifts slightly from training.',
    },
    {
      index: 4,
      id: 'emit-landscape',
      label: `Test Loss ${exploded ? 'NaN' : testLoss} · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'FLAT & STABLE' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `κ=${hessianKappa} · ‖g‖=${effectiveGradNorm.toFixed(1)} · Basin=${basinLabel}.`,
    },
  ];

  return {
    gradClipOn,
    precondOn,
    batchSize,
    steepCliff,
    hessianKappa,
    effectiveGradNorm,
    exploded,
    inFlatBasin,
    sharpTrap,
    testLoss,
    basinLabel,
    statusLabel,
    audioChannels: ['Hessian κ', 'Saddle Noise', 'Norm Clip', 'Flat Basin', 'Test Shift'],
    metrics: [
      { id: 'kappa', label: 'Hessian κ', value: String(hessianKappa) },
      { id: 'gnorm', label: '‖g‖ Norm', value: effectiveGradNorm.toFixed(1) },
      { id: 'basin', label: 'Basin', value: basinLabel },
      { id: 'tloss', label: 'Test Loss', value: exploded ? 'NaN!' : String(testLoss) },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const LOSS_LANDSCAPES_TOPIC = {
  id: 'loss-landscapes-conditioning',
  groupId: 'optimization-evaluation',
  wave: 2,
  accent: '#a78bfa',
  codeLang: 'python',
  fallbackTitle: 'Loss Landscapes & Conditioning',
  fallbackSummary:
    'Navigate a 3D non-convex loss terrain with Hessian cliffs, saddle points, and sharp vs. flat minima—using Gradient Clipping, LayerNorm conditioning, and stochastic batch noise.',
  params: [
    {
      id: 'gradClipOn',
      label: 'Gradient Clipping',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Cliff Risk!)' },
        { value: 1, label: 'clip_grad_norm_(1.0)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'precondOn',
      label: 'Norm / Preconditioning',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unnormalized (κ = 2400)' },
        { value: 1, label: 'LayerNorm / Residual (κ = 14)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'batchSize',
      label: 'Mini-Batch Size',
      kind: 'range',
      min: 32,
      max: 512,
      step: 32,
      default: 64,
      tierDefaults: { basic: 64, intermediate: 64, advanced: 512 },
    },
    {
      id: 'steepCliff',
      label: 'Loss Cliff Hazard',
      kind: 'enum',
      options: [
        { value: 0, label: 'Gentle Terrain' },
        { value: 1, label: 'Steep Non-Convex Cliff' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Conditioned Loss Landscape, Global Norm Clipping & Flat-Basin Navigation',
    nodes: [
      { id: 'hessian', label: 'Hessian Spectrum', role: 'Control κ = λ_max / λ_min via Norm', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'saddle', label: 'Stochastic Batch', role: 'Noise escapes saddle points & sharp pits', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'clip', label: 'Global Norm Clip', role: 'Cap ‖g‖ <= 1.0 along steep cliffs', pos: [0, -0.2, 0], accent: '#fbbf24' },
      { id: 'basin', label: 'Flat Minimum Basin', role: 'Low curvature resists train→test shift', pos: [1.35, 0.15, -0.4], accent: '#818cf8' },
      { id: 'eval', label: 'Test Generalizer', role: 'Low test loss under distribution shift', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['hessian', 'saddle'],
      ['saddle', 'clip'],
      ['clip', 'basin'],
      ['basin', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Deep neural loss landscapes are full of saddle points, steep cliffs, and minima of varying width. Gradient clipping prevents cliff explosions, while stochastic noise guides iterates into wide, flat minima.',
      codeLines: [
        '# Standard deep training stability: Global Gradient Norm Clipping',
        'loss = criterion(model(x), y)',
        'loss.backward()',
        'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
        'optimizer.step()  # Safe even along steep non-convex loss cliffs!',
        'optimizer.zero_grad(set_to_none=True)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do WIDE, FLAT minima generalize substantially better on unseen test data than equally deep, NARROW SHARP minima?',
        choices: [
          { id: 'shift', label: 'A slight horizontal shift between train and test loss surfaces shoots loss sky-high in a sharp canyon, but barely moves loss in a flat basin' },
          { id: 'lower', label: 'Sharp minima always have higher training loss than flat minima' },
          { id: 'memory', label: 'Flat minima use half as much GPU VRAM during inference' },
        ],
        correctChoiceId: 'shift',
        successFeedback: 'Spot on! Flatness acts as geometric robustness against inevitable train-to-test distribution shift.',
        hintFeedback: 'Compare Mini-Batch Size 64 (FLAT MINIMUM) vs 512 (SHARP TRAP) and watch Test Loss!',
      },
    },
    intermediate: {
      summary:
        'Hitting a steep non-convex cliff without `clip_grad_norm_(1.0)` shoots ‖g‖ past 28 and catapults weights straight to NaN. Enable global norm clipping to stay stable.',
      codeLines: [
        '# Rescale full parameter gradient vector when ‖g‖ > max_norm',
        'total_norm = torch.nn.utils.clip_grad_norm_(',
        '    model.parameters(), max_norm=1.0, norm_type=2.0',
        ')',
        'if total_norm > 5.0: log_warning("Cliff spike clipped!", total_norm)',
        'optimizer.step()',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Survive the Loss Cliff: Unclipped gradients spiked to 28.0 (EXPLODED!)! Enable protection to reach ‖g‖ <= 1.0 and Test Loss <= 0.12.',
        check: (params, sim) =>
          sim.steepCliff === 1 && !sim.exploded && sim.effectiveGradNorm <= 1.0 && sim.testLoss <= 0.12,
        successFeedback: 'Cliff tamed! Global gradient norm clipping preserved descent direction while preventing NaN catapults.',
        hintFeedback: 'Keep Steep Non-Convex Cliff active and switch Gradient Clipping to clip_grad_norm_(1.0).',
      },
    },
    advanced: {
      summary:
        'Fixing deep training end-to-end requires all three geometric pillars: LayerNorm conditioning (κ = 14), Global Norm Clipping (‖g‖ <= 1.0), and stochastic batch sizing (<= 128) to settle in a Flat Minimum.',
      codeLines: [
        '# Full geometric stability stack: Norm + Clip + Flat-Basin Batch',
        'model = PreNormResidualNet(d_model=512)  # smooths Hessian κ -> 14',
        'loader = DataLoader(ds, batch_size=64, shuffle=True)  # flat basin noise',
        'for x, y in loader:',
        '    loss = loss_fn(model(x), y); loss.backward()',
        '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Landscape Mastery: Under Steep Non-Convex Cliff, escape κ=2400 + Sharp Trap + Explosion to hit Status = FLAT & STABLE (FLAT MINIMUM, Test Loss <= 0.12)!',
        check: (params, sim) =>
          sim.steepCliff === 1 &&
          sim.gradClipOn === 1 &&
          sim.precondOn === 1 &&
          sim.inFlatBasin &&
          sim.testLoss <= 0.12 &&
          sim.statusLabel === 'FLAT & STABLE',
        successFeedback: 'Masterful navigation! Preconditioning + Norm Clipping + stochastic batch noise landed safely inside a Flat Minimum.',
        hintFeedback: 'Keep Steep Cliff ON; enable clip_grad_norm_(1.0), LayerNorm / Preconditioning, and lower Mini-Batch Size <= 128.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; g = [18.0, -22.0, 9.0]; max_norm = 1.0`,
    runnableCode: `norm = math.sqrt(sum(v*v for v in g))
clipped = [round(v * min(1.0, max_norm / norm), 4) for v in g]
print({'raw_norm': round(norm, 2), 'clipped_grad': clipped, 'clipped_norm': round(math.sqrt(sum(v*v for v in clipped)), 3)})`,
    expectedCheck: 'clipped_norm',
  },
  simulate: simulateLossLandscapes,
};
