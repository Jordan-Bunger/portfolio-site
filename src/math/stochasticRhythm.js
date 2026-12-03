/**
 * Pure-JS Stochastic Repeat Distributions (N) & Rhythmic Spacing / Curve Engine
 *
 * Powers:
 *  1. Random Hypergraphs Mode (sampling with replacement) where each sampled
 *     hypergraph repeats N times before switching, and N is either fixed or a
 *     random variable drawn from a user-selected discrete distribution:
 *       - Fixed (deterministic n)
 *       - Discrete Uniform U{min, max}
 *       - Shifted Poisson 1 + Pois(λ)
 *       - Geometric Geom(p) on {1, 2, ...}
 *       - Shifted Binomial 1 + Bin(m, p)
 *       - Zipf Power-Law P(N=k) ∝ k^(-s)
 *  2. Non-uniform step-spacing modes for hypergraph sound playback:
 *       - Regular (canonical constant BPM)
 *       - Stochastic spacing (Exponential / Poisson process, Log-Normal rubato,
 *         Uniform jitter, Heavy-Tailed Pareto bursts)
 *       - Speeding-up / Slowing-down curves (Accelerando, Ritardando,
 *         Sinusoidal Rubato, Elastic Bouncing Ball, Sawtooth Ramp)
 *       - Lissajous Phase Curve (a:b harmonic ratio with phase δ), outputting
 *         both rhythmic spacing modulation and live 2D (x, y) oscilloscope coordinates
 */

export const REPEAT_DISTRIBUTIONS = [
  {
    id: 'fixed',
    label: 'Fixed (Deterministic n)',
    formula: 'N = n',
    description: 'Plays each randomly sampled hypergraph exactly n times.',
  },
  {
    id: 'uniform',
    label: 'Discrete Uniform U{a, b}',
    formula: 'P(N = k) = 1 / (b − a + 1)',
    description: 'Every repeat count from min a to max b is equally likely.',
  },
  {
    id: 'poisson',
    label: 'Shifted Poisson 1 + Pois(λ)',
    formula: 'N = 1 + Pois(λ),  E[N] = 1 + λ',
    description: 'Event-count distribution clustered around mean 1 + λ with gentle right tail.',
  },
  {
    id: 'geometric',
    label: 'Geometric Geom(p)',
    formula: 'P(N = k) = (1 − p)^(k−1) · p,  E[N] = 1/p',
    description: 'Memoryless stopping: each completed loop has probability p of switching!',
  },
  {
    id: 'binomial',
    label: 'Shifted Binomial 1 + Bin(m, p)',
    formula: 'N = 1 + Bin(m, p),  E[N] = 1 + m·p',
    description: 'Symmetric bell-shaped integer repeat counts bounded in [1, 1 + m].',
  },
  {
    id: 'zipf',
    label: 'Zipf Power-Law (Heavy Tail)',
    formula: 'P(N = k) ∝ k^(−s)  for k = 1..K',
    description: 'Mostly short 1–2 loop flickers punctuated by occasional long meditative drones.',
  },
];

export const SPACING_MODES = [
  {
    id: 'regular',
    group: 'Canonical',
    label: 'Regular (Canonical)',
    formula: 'Δt = T₀',
    description: 'Exact steady canonical pulse locked to BPM.',
  },
  // Stochastic Spacing Distributions
  {
    id: 'exponential',
    group: 'Stochastic',
    label: 'Exponential (Poisson Process)',
    formula: 'Δt ~ T₀ · Exp(1)',
    description: 'Memoryless random inter-onset spacing — organic raindrop / Geiger cadence.',
  },
  {
    id: 'lognormal',
    group: 'Stochastic',
    label: 'Log-Normal Rubato',
    formula: 'Δt ~ T₀ · LogNormal(0, σ²)',
    description: 'Positive right-skewed human micro-timing fluctuations.',
  },
  {
    id: 'uniform-jitter',
    group: 'Stochastic',
    label: 'Uniform Jitter',
    formula: 'Δt ~ T₀ · U[1−α, 1+α]',
    description: 'Bounded symmetric random spacing around base tempo.',
  },
  {
    id: 'pareto',
    group: 'Stochastic',
    label: 'Pareto Heavy-Tail Bursts',
    formula: 'Δt ~ T₀ · Pareto(α)',
    description: 'Rapid clustered flurry steps interrupted by dramatic suspended pauses.',
  },
  // Deterministic Tempo Curves
  {
    id: 'accelerando',
    group: 'Tempo Curves',
    label: 'Accelerando (Speed Up)',
    formula: 'Δt(k) = T₀ · exp(−γ · u)',
    description: 'Continuously accelerates across each phrase before smoothly breathing back.',
  },
  {
    id: 'ritardando',
    group: 'Tempo Curves',
    label: 'Ritardando (Slow Down)',
    formula: 'Δt(k) = T₀ · exp(+γ · u)',
    description: 'Gradually stretches and slows down like a musical cadence.',
  },
  {
    id: 'sine-rubato',
    group: 'Tempo Curves',
    label: 'Sine Breathing Wave',
    formula: 'Δt(k) = T₀ · (1 + d·sin(ωk))',
    description: 'Smooth periodic speeding up and slowing down wave.',
  },
  {
    id: 'bouncing-ball',
    group: 'Tempo Curves',
    label: 'Bouncing Ball (Gravity)',
    formula: 'Δt(k) = T₀ · r^(k mod M)',
    description: 'Geometric acceleration mimicking an elastic ball bouncing to rest, then relaunching.',
  },
  {
    id: 'lissajous',
    group: 'Harmonic Curves',
    label: 'Lissajous Curve (a : b)',
    formula: 'x = sin(aθ + δ),  y = sin(bθ)',
    description:
      'Coupled 2D harmonic oscillator: x(θ) warps rhythmic spacing while y(θ) breathes filter brightness!',
  },
];

export const LISSAJOUS_PRESETS = [
  { label: '3:2 (Fifth)', a: 3, b: 2, delta: Math.PI / 2 },
  { label: '4:3 (Fourth)', a: 4, b: 3, delta: Math.PI / 2 },
  { label: '5:4 (Maj 3rd)', a: 5, b: 4, delta: Math.PI / 2 },
  { label: '5:3 (Maj 6th)', a: 5, b: 3, delta: Math.PI / 4 },
  { label: '7:4 (Harm 7th)', a: 7, b: 4, delta: Math.PI / 3 },
  { label: '2:1 (Figure-8)', a: 2, b: 1, delta: Math.PI / 2 },
];

export const RANDOM_MODE_DEFAULTS = Object.freeze({
  enabled: false,
  pool: 'catalog-nonempty', // 'catalog-nonempty' | 'catalog-3e' | 'non-helly' | 'self-dual' | 'catalog-plus-benchmarks'
  distType: 'fixed',
  fixedN: 2,
  uniformMin: 1,
  uniformMax: 5,
  poissonLambda: 2.0,
  geometricP: 0.4,
  binomialTrials: 6,
  binomialP: 0.45,
  zipfExponent: 1.35,
  zipfMax: 10,
});

export const RHYTHM_CURVE_DEFAULTS = Object.freeze({
  spacingMode: 'regular',
  spacingDepth: 0.65, // 0..1 intensity
  curveRate: 1.0, // 0.25..3.0 speed multiplier
  lissajousA: 3,
  lissajousB: 2,
  lissajousDelta: Math.PI / 2,
});

const MAX_REPEAT_CAP = 24;
const MIN_STEP_MS = 85;
const MAX_STEP_MS = 2800;

/**
 * Standard normal sample via Box-Muller transform (accepts injectable RNG for deterministic tests).
 */
function sampleStandardNormal(rng = Math.random) {
  let u1 = rng();
  let u2 = rng();
  if (u1 < 1e-12) u1 = 1e-12;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Samples an integer repeat count N >= 1 from the selected discrete distribution.
 */
export function sampleRepeatCount(config = RANDOM_MODE_DEFAULTS, rng = Math.random) {
  const c = { ...RANDOM_MODE_DEFAULTS, ...config };
  const clampN = (n) => Math.max(1, Math.min(MAX_REPEAT_CAP, Math.round(n)));

  switch (c.distType) {
    case 'fixed':
      return clampN(Number(c.fixedN) || 2);

    case 'uniform': {
      const lo = clampN(Math.min(Number(c.uniformMin) || 1, Number(c.uniformMax) || 4));
      const hi = clampN(Math.max(Number(c.uniformMin) || 1, Number(c.uniformMax) || 4));
      return lo + Math.floor(rng() * (hi - lo + 1));
    }

    case 'poisson': {
      // Exact Knuth algorithm for Pois(λ), shifted by +1 so N >= 1
      const lam = Math.max(0.1, Math.min(12, Number(c.poissonLambda) || 2));
      const L = Math.exp(-lam);
      let k = 0;
      let p = 1;
      do {
        k += 1;
        p *= rng();
      } while (p > L && k < MAX_REPEAT_CAP + 2);
      return clampN(1 + (k - 1));
    }

    case 'geometric': {
      // Exact inverse-CDF geometric sampler on {1, 2, ...}
      const p = Math.max(0.08, Math.min(0.95, Number(c.geometricP) || 0.4));
      const u = Math.max(1e-12, 1 - rng());
      const k = 1 + Math.floor(Math.log(u) / Math.log(1 - p));
      return clampN(k);
    }

    case 'binomial': {
      const trials = Math.max(1, Math.min(16, Math.round(Number(c.binomialTrials) || 6)));
      const p = Math.max(0.05, Math.min(0.95, Number(c.binomialP) || 0.45));
      let successes = 0;
      for (let i = 0; i < trials; i += 1) {
        if (rng() < p) successes += 1;
      }
      return clampN(1 + successes);
    }

    case 'zipf': {
      const s = Math.max(0.4, Math.min(3.0, Number(c.zipfExponent) || 1.35));
      const K = Math.max(2, Math.min(MAX_REPEAT_CAP, Math.round(Number(c.zipfMax) || 10)));
      const weights = [];
      let total = 0;
      for (let k = 1; k <= K; k += 1) {
        const w = 1 / Math.pow(k, s);
        weights.push(w);
        total += w;
      }
      let target = rng() * total;
      for (let k = 1; k <= K; k += 1) {
        target -= weights[k - 1];
        if (target <= 0) return k;
      }
      return K;
    }

    default:
      return 2;
  }
}

/**
 * Samples a single element uniformly WITH REPLACEMENT from `pool`.
 */
export function sampleWithReplacement(pool, rng = Math.random) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const idx = Math.floor(rng() * pool.length);
  return pool[Math.min(pool.length - 1, Math.max(0, idx))];
}

/**
 * Computes theoretical expectation E[N] label for UI display.
 */
export function describeRepeatDistribution(config = RANDOM_MODE_DEFAULTS) {
  const c = { ...RANDOM_MODE_DEFAULTS, ...config };
  switch (c.distType) {
    case 'fixed':
      return `N = ${Math.max(1, Math.round(c.fixedN || 2))}`;
    case 'uniform': {
      const a = Math.min(c.uniformMin, c.uniformMax);
      const b = Math.max(c.uniformMin, c.uniformMax);
      return `U{${a}, ${b}} · E[N]=${((a + b) / 2).toFixed(1)}`;
    }
    case 'poisson':
      return `1 + Pois(${Number(c.poissonLambda).toFixed(1)}) · E[N]=${(1 + Number(c.poissonLambda)).toFixed(1)}`;
    case 'geometric': {
      const p = Math.max(0.08, Math.min(0.95, Number(c.geometricP)));
      return `Geom(${p.toFixed(2)}) · E[N]=${(1 / p).toFixed(1)}`;
    }
    case 'binomial':
      return `1 + Bin(${c.binomialTrials}, ${Number(c.binomialP).toFixed(2)}) · E[N]=${(1 + c.binomialTrials * c.binomialP).toFixed(1)}`;
    case 'zipf':
      return `Zipf(s=${Number(c.zipfExponent).toFixed(2)}, K=${c.zipfMax})`;
    default:
      return 'N = 2';
  }
}

/**
 * Evaluates step timing (multiplier, clamped durationMs, and 2D curvePoint {x, y})
 * for step index `stepIndex` given base canonical step duration `baseMs`.
 */
export function computeStepTiming(baseMs, stepIndex, params = RHYTHM_CURVE_DEFAULTS, rng = Math.random) {
  const p = { ...RHYTHM_CURVE_DEFAULTS, ...params };
  const mode = p.spacingMode || 'regular';
  const depth = Math.max(0, Math.min(1, Number(p.spacingDepth ?? 0.65)));
  const rate = Math.max(0.2, Math.min(3.5, Number(p.curveRate ?? 1.0)));
  const k = Math.max(0, Number(stepIndex) || 0);

  let multiplier = 1.0;
  let curvePoint = null; // Normalized { x: [-1,1], y: [-1,1], theta }

  if (mode === 'regular' || depth < 0.001) {
    multiplier = 1.0;
    const u = (k % 16) / 16;
    curvePoint = { x: u * 2 - 1, y: 0, theta: u * Math.PI * 2 };
  } else if (mode === 'exponential') {
    const u = Math.max(1e-6, 1 - rng());
    const expSample = -Math.log(u); // mean 1
    multiplier = 1 - depth + depth * expSample;
    curvePoint = { x: ((k % 24) / 24) * 2 - 1, y: Math.max(-1, Math.min(1, multiplier - 1)), theta: k };
  } else if (mode === 'lognormal') {
    const sigma = 0.15 + depth * 0.68;
    const z = sampleStandardNormal(rng);
    multiplier = Math.exp(sigma * z - 0.5 * sigma * sigma);
    curvePoint = { x: ((k % 24) / 24) * 2 - 1, y: Math.max(-1, Math.min(1, multiplier - 1)), theta: k };
  } else if (mode === 'uniform-jitter') {
    const span = depth * 0.85;
    multiplier = 1 + (rng() * 2 - 1) * span;
    curvePoint = { x: ((k % 24) / 24) * 2 - 1, y: Math.max(-1, Math.min(1, multiplier - 1)), theta: k };
  } else if (mode === 'pareto') {
    // Bounded heavy-tail Pareto(α): fast flurries + rare long suspensions
    const alpha = 2.4 - depth * 1.1; // 1.3..2.4
    const u = Math.max(0.02, rng());
    const raw = 0.45 * Math.pow(u, -1 / alpha);
    multiplier = 1 - depth + depth * Math.min(3.2, raw);
    curvePoint = { x: ((k % 24) / 24) * 2 - 1, y: Math.max(-1, Math.min(1, (multiplier - 1) * 0.7)), theta: k };
  } else if (mode === 'accelerando') {
    const phraseLen = Math.max(4, Math.round(14 / rate));
    const u = (k % phraseLen) / Math.max(1, phraseLen - 1); // 0 -> 1
    // Starts slower, accelerates smoothly into rapid burst
    multiplier = Math.exp(depth * (0.65 - 1.55 * u));
    curvePoint = { x: u * 2 - 1, y: 1 - 2 * u, theta: u * Math.PI * 2 };
  } else if (mode === 'ritardando') {
    const phraseLen = Math.max(4, Math.round(14 / rate));
    const u = (k % phraseLen) / Math.max(1, phraseLen - 1);
    // Starts brisk, stretches out into slow cadence
    multiplier = Math.exp(depth * (-0.75 + 1.55 * u));
    curvePoint = { x: u * 2 - 1, y: 2 * u - 1, theta: u * Math.PI * 2 };
  } else if (mode === 'sine-rubato') {
    const theta = k * 0.42 * rate;
    const wave = Math.sin(theta);
    multiplier = Math.exp(depth * 0.75 * wave);
    curvePoint = { x: ((theta % (Math.PI * 2)) / (Math.PI * 2)) * 2 - 1, y: wave, theta };
  } else if (mode === 'bouncing-ball') {
    // Elastic bouncing-ball decay: intervals shrink geometrically r^j, then relaunch!
    const bounces = Math.max(5, Math.round(12 / rate));
    const j = k % bounces;
    const r = Math.pow(0.24, 1 / Math.max(1, bounces - 1));
    const geom = Math.pow(r, j) * 1.45;
    multiplier = 1 - depth + depth * geom;
    const u = j / Math.max(1, bounces - 1);
    curvePoint = { x: u * 2 - 1, y: Math.max(-1, Math.min(1, geom - 0.7)), theta: u * Math.PI * 2 };
  } else if (mode === 'lissajous') {
    const a = Math.max(1, Math.min(9, Math.round(Number(p.lissajousA) || 3)));
    const b = Math.max(1, Math.min(9, Math.round(Number(p.lissajousB) || 2)));
    const delta = Number.isFinite(Number(p.lissajousDelta)) ? Number(p.lissajousDelta) : Math.PI / 2;
    const theta = k * 0.28 * rate;
    const x = Math.sin(a * theta + delta);
    const y = Math.sin(b * theta);
    // Exponential mapping keeps rhythm musical & symmetric in log-tempo space:
    // x < 0 accelerates, x > 0 decelerates; y modulates harmonic brightness in audio engine!
    multiplier = Math.exp(depth * 0.82 * x);
    curvePoint = { x, y, theta, a, b, delta };
  }

  multiplier = Math.max(0.18, Math.min(3.2, multiplier));
  const rawMs = Math.round(baseMs * multiplier);
  const durationMs = Math.max(MIN_STEP_MS, Math.min(MAX_STEP_MS, rawMs));

  return {
    mode,
    multiplier: Number(multiplier.toFixed(4)),
    durationMs,
    effectiveBpm: Math.round(60000 / durationMs),
    curvePoint,
  };
}

/**
 * Generates polyline SVG path points for visualizing the active curve or Lissajous figure
 * cleanly inside the Sound / Random Mode HUD drawer!
 */
export function buildCurvePreviewPoints(params = RHYTHM_CURVE_DEFAULTS, samples = 96) {
  const p = { ...RHYTHM_CURVE_DEFAULTS, ...params };
  const pts = [];
  if (p.spacingMode === 'lissajous') {
    const a = Math.max(1, Math.min(9, Math.round(Number(p.lissajousA) || 3)));
    const b = Math.max(1, Math.min(9, Math.round(Number(p.lissajousB) || 2)));
    const delta = Number.isFinite(Number(p.lissajousDelta)) ? Number(p.lissajousDelta) : Math.PI / 2;
    for (let i = 0; i <= samples; i += 1) {
      const t = (i / samples) * Math.PI * 2;
      pts.push({ x: Math.sin(a * t + delta), y: Math.sin(b * t) });
    }
    return { is2D: true, points: pts };
  }

  // Deterministic curve preview across 1 phase cycle
  const detRng = () => {
    // Simple deterministic pseudo-random preview sequence for stochastic modes
    const idx = pts.length;
    const x = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < Math.min(samples, 36); i += 1) {
    const res = computeStepTiming(750, i, p, detRng);
    const x = (i / (Math.min(samples, 36) - 1)) * 2 - 1;
    // Plot instantaneous tempo speed (1 / multiplier) so upward = speeding up!
    const speed = Math.max(-1, Math.min(1, Math.log2(1 / res.multiplier)));
    pts.push({ x, y: speed });
  }
  return { is2D: false, points: pts };
}
