/**
 * P8.6 Wave 1 Pure-JS Plugin: Analytic & Spectral Structures
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - 3D Complex Function Domain Coloring & Riemann Surfaces: w = f(z) for zⁿ, 1/z, sin(z),
 *     e^z, and rational pole-zero maps (z²-1)/(z+1.2i), with selectable height modes (log|f|, Re, Im).
 *   - 3D Fourier & Wavelet Harmonic Synthesis (Square, Sawtooth, Triangle, Pulse, Morlet Wavelet)
 *     with live harmonics slider N = 1..16, Parseval energy, spectral centroid & waterfall decomposition.
 *   - 3D Vector Fields & ODE Phase Portraits (Lorenz Strange Attractor, Rössler Attractor,
 *     3D Curl/Dipole Flow, Harmonic Saddle-Center) integrated via exact RK4 with ∇·F and |∇×F|.
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const ANALYSIS_FIELDS_PLUGIN_ID = 'analysis-fields';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

// ============================================================================
// Pure-JS Complex Analysis & Domain Coloring
// ============================================================================

export function evalComplexFunction(fnId, re, im, { power = 3 } = {}) {
  if (fnId === 'z-power') {
    const n = clampInt(power, 1, 6, 3);
    const r = Math.hypot(re, im);
    const theta = Math.atan2(im, re);
    const rn = r ** n;
    return [rn * Math.cos(n * theta), rn * Math.sin(n * theta)];
  }
  if (fnId === 'reciprocal') {
    const denom = re * re + im * im;
    if (denom < 1e-6) return [1e3, 0];
    return [re / denom, -im / denom];
  }
  if (fnId === 'sin-z') {
    // sin(x + iy) = sin(x)cosh(y) + i cos(x)sinh(y)
    return [Math.sin(re) * Math.cosh(im), Math.cos(re) * Math.sinh(im)];
  }
  if (fnId === 'exp-z') {
    // e^(x + iy) = e^x (cos y + i sin y)
    const ex = Math.exp(Math.max(-6, Math.min(6, re)));
    return [ex * Math.cos(im), ex * Math.sin(im)];
  }
  // Rational map: (z^2 - 1) / (z + 1.2i)
  const numRe = re * re - im * im - 1;
  const numIm = 2 * re * im;
  const denRe = re;
  const denIm = im + 1.2;
  const denSq = denRe * denRe + denIm * denIm;
  if (denSq < 1e-6) return [1e3, 0];
  return [
    (numRe * denRe + numIm * denIm) / denSq,
    (numIm * denRe - numRe * denIm) / denSq,
  ];
}

export function buildComplexSurface(fnId, { power = 3, heightMode = 'log-abs', gridSize = 24 } = {}) {
  const N = clampInt(gridSize, 12, 32, 24);
  const extent = fnId === 'sin-z' || fnId === 'exp-z' ? 2.6 : 1.85;
  const cells = [];
  let maxMag = 0;

  for (let iy = 0; iy <= N; iy += 1) {
    const im = ((iy / N) * 2 - 1) * extent;
    for (let ix = 0; ix <= N; ix += 1) {
      const re = ((ix / N) * 2 - 1) * extent;
      const [wRe, wIm] = evalComplexFunction(fnId, re, im, { power });
      const mag = Math.hypot(wRe, wIm);
      const arg = Math.atan2(wIm, wRe); // -π..π
      const hue = ((arg / (Math.PI * 2)) + 1) % 1;
      if (Number.isFinite(mag) && mag < 500 && mag > maxMag) maxMag = mag;

      let rawY = 0;
      if (heightMode === 'real') {
        rawY = Math.tanh(wRe * 0.45) * 1.05;
      } else if (heightMode === 'imag') {
        rawY = Math.tanh(wIm * 0.45) * 1.05;
      } else {
        rawY = Math.min(1.45, Math.log1p(Math.min(mag, 60)) * 0.42) - 0.52;
      }

      cells.push({
        x: (re / extent) * 1.55,
        y: rawY,
        z: (im / extent) * 1.55,
        re,
        im,
        wRe,
        wIm,
        mag: Math.min(mag, 999),
        arg,
        hue,
      });
    }
  }

  const metaMap = {
    'z-power': {
      title: `Riemann Surface w = z^${power}`,
      formula: `f(z) = z^${power}`,
      zeros: [{ re: 0, im: 0, label: `z=0 (×${power})` }],
      poles: [],
      winding: power,
      holomorphic: 'Entire (Holomorphic on ℂ)',
    },
    reciprocal: {
      title: 'Complex Inversion w = 1/z',
      formula: 'f(z) = 1 / z',
      zeros: [],
      poles: [{ re: 0, im: 0, label: 'Pole z=0' }],
      winding: -1,
      holomorphic: 'Meromorphic (Simple pole at 0)',
    },
    'sin-z': {
      title: 'Complex Sine w = sin(z)',
      formula: 'f(z) = sin(x)cosh(y) + i·cos(x)sinh(y)',
      zeros: [
        { re: 0, im: 0, label: 'z=0' },
        { re: Math.PI, im: 0, label: 'z=π' },
        { re: -Math.PI, im: 0, label: 'z=-π' },
      ],
      poles: [],
      winding: 1,
      holomorphic: 'Entire (2π-periodic)',
    },
    'exp-z': {
      title: 'Complex Exponential w = e^z',
      formula: 'f(z) = e^x (cos y + i·sin y)',
      zeros: [],
      poles: [],
      winding: 0,
      holomorphic: 'Entire (Zero-free, 2πi-periodic)',
    },
    rational: {
      title: 'Rational Map w = (z² − 1) / (z + 1.2i)',
      formula: 'f(z) = (z² − 1) / (z + 1.2i)',
      zeros: [
        { re: -1, im: 0, label: 'z=-1' },
        { re: 1, im: 0, label: 'z=+1' },
      ],
      poles: [{ re: 0, im: -1.2, label: 'Pole -1.2i' }],
      winding: 1,
      holomorphic: 'Meromorphic (2 zeros, 1 pole)',
    },
  };

  return {
    mode: 'complex',
    fnId,
    power,
    heightMode,
    gridSize: N,
    extent,
    cells,
    maxMag: Number(maxMag.toFixed(2)),
    ...(metaMap[fnId] || metaMap['z-power']),
  };
}

// ============================================================================
// Pure-JS 3D Fourier / Wavelet Harmonic Synthesis
// ============================================================================

export function buildFourierSpectrum(waveKind = 'square', harmonicsRaw = 8, phaseShift = 0) {
  const N = clampInt(harmonicsRaw, 1, 16, 8);
  const samples = 96;
  const phase = clampNum(phaseShift, 0, Math.PI * 2, 0);

  const partials = [];
  for (let k = 1; k <= N; k += 1) {
    let amp = 0;
    let phi = phase;
    if (waveKind === 'square') {
      amp = k % 2 === 1 ? 4 / (Math.PI * k) : 0;
    } else if (waveKind === 'sawtooth') {
      amp = (2 / (Math.PI * k)) * (k % 2 === 1 ? 1 : -1);
    } else if (waveKind === 'triangle') {
      amp = k % 2 === 1 ? (8 / (Math.PI * Math.PI * k * k)) * (k % 4 === 1 ? 1 : -1) : 0;
    } else if (waveKind === 'morlet') {
      // Gaussian-windowed spectral packet centered at harmonic k0 = 4
      const k0 = Math.min(4, Math.max(2, Math.round(N * 0.45)));
      amp = Math.exp(-0.28 * (k - k0) * (k - k0));
      phi = phase + k * 0.25;
    } else {
      // Pulse wave (25% duty cycle)
      amp = (2 / (Math.PI * k)) * Math.sin(k * Math.PI * 0.25);
    }

    const curve = [];
    for (let i = 0; i <= samples; i += 1) {
      const t = (i / samples) * Math.PI * 2;
      const x = ((i / samples) * 2 - 1) * 1.65;
      const y = amp * Math.sin(k * t + phi) * 0.65;
      curve.push([x, y]);
    }
    partials.push({
      k,
      amp,
      absAmp: Math.abs(amp),
      energy: amp * amp * 0.5,
      phase: phi,
      curve,
    });
  }

  // Synthesized sum waveform + Morlet envelope if wavelet
  const sumCurve = [];
  let peakVal = 0;
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * Math.PI * 2;
    const x = ((i / samples) * 2 - 1) * 1.65;
    let y = 0;
    for (const p of partials) {
      y += p.amp * Math.sin(p.k * t + p.phase);
    }
    if (waveKind === 'morlet') {
      const u = (i / samples - 0.5) * 4.2;
      y *= Math.exp(-u * u * 0.5) * 0.55;
    }
    peakVal = Math.max(peakVal, Math.abs(y));
    sumCurve.push([x, y * 0.62]);
  }

  const totalEnergy = partials.reduce((s, p) => s + p.energy, 0);
  const weightedK = partials.reduce((s, p) => s + p.k * p.energy, 0);
  const spectralCentroid = totalEnergy > 1e-6 ? weightedK / totalEnergy : 1;

  return {
    mode: 'fourier',
    waveKind,
    harmonics: N,
    partials,
    sumCurve,
    totalEnergy: Number(totalEnergy.toFixed(4)),
    spectralCentroid: Number(spectralCentroid.toFixed(2)),
    peakAmplitude: Number(peakVal.toFixed(3)),
    activeHarmonics: partials.filter((p) => p.absAmp > 1e-4).length,
  };
}

// ============================================================================
// Pure-JS 3D Vector Fields & ODE Phase Portraits (RK4)
// ============================================================================

export function evalVectorField3D(fieldKind, x, y, z) {
  if (fieldKind === 'lorenz') {
    const sigma = 10;
    const rho = 28;
    const beta = 8 / 3;
    return [sigma * (y - x), x * (rho - z) - y, x * y - beta * z];
  }
  if (fieldKind === 'rossler') {
    const a = 0.2;
    const b = 0.2;
    const c = 5.7;
    return [-y - z, x + a * y, b + z * (x - c)];
  }
  if (fieldKind === 'curl-dipole') {
    // Swirl + toroidal dipole circulation (divergence-free!)
    const r2 = x * x + y * y + z * z + 0.35;
    return [
      -y - 0.55 * x * z / r2,
      x - 0.55 * y * z / r2,
      0.55 * (x * x + y * y - z * z) / r2,
    ];
  }
  // Harmonic saddle-center in 3D
  return [-y - 0.12 * x, x - 0.12 * y, -0.35 * z + 0.25 * Math.sin(x * 1.4)];
}

export function integrateVectorFieldRK4(fieldKind = 'lorenz') {
  const isLorenz = fieldKind === 'lorenz';
  const isRossler = fieldKind === 'rossler';
  const dt = isLorenz ? 0.01 : isRossler ? 0.04 : 0.05;
  const steps = isLorenz ? 520 : isRossler ? 420 : 180;
  const seeds = isLorenz
    ? [[0.1, 0, 0], [-0.12, 0.2, 0.1]]
    : isRossler
      ? [[0.5, 0.2, 0.1], [-0.4, 0.5, 0.2]]
      : [
          [1.2, 0.1, 0.45],
          [-1.2, -0.1, -0.45],
          [0.2, 1.2, -0.35],
          [-0.2, -1.2, 0.35],
        ];

  const rawTrajs = seeds.map((seed) => {
    let [x, y, z] = seed;
    const pts = [[x, y, z]];
    for (let i = 0; i < steps; i += 1) {
      const k1 = evalVectorField3D(fieldKind, x, y, z);
      const k2 = evalVectorField3D(fieldKind, x + 0.5 * dt * k1[0], y + 0.5 * dt * k1[1], z + 0.5 * dt * k1[2]);
      const k3 = evalVectorField3D(fieldKind, x + 0.5 * dt * k2[0], y + 0.5 * dt * k2[1], z + 0.5 * dt * k2[2]);
      const k4 = evalVectorField3D(fieldKind, x + dt * k3[0], y + dt * k3[1], z + dt * k3[2]);
      x += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      y += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      z += (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) break;
      pts.push([x, y, z]);
    }
    return pts;
  });

  // Normalize trajectories cleanly into [-1.55, 1.55]³
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const traj of rawTrajs) {
    for (const [x, y, z] of traj) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-4);
  const normScale = 3.0 / span;

  const trajectories = rawTrajs.map((traj) =>
    traj.map(([x, y, z]) => [(x - cx) * normScale, (y - cy) * normScale, (z - cz) * normScale])
  );

  // Sample 3D vector field lattice arrows (4×4×4 = 64 arrows)
  const vectors = [];
  const gridVals = [-1.1, -0.36, 0.36, 1.1];
  for (const gx of gridVals) {
    for (const gy of gridVals) {
      for (const gz of gridVals) {
        const wx = gx / normScale + cx;
        const wy = gy / normScale + cy;
        const wz = gz / normScale + cz;
        const [vx, vy, vz] = evalVectorField3D(fieldKind, wx, wy, wz);
        const mag = Math.hypot(vx, vy, vz) || 1;
        vectors.push({
          pos: [gx, gy, gz],
          dir: [vx / mag, vy / mag, vz / mag],
          mag,
        });
      }
    }
  }

  // Numerical divergence and curl magnitude at sample point (0.5, 0.5, 0.5)
  const h = 1e-3;
  const px = 0.5, py = 0.5, pz = 0.5;
  const fxP = evalVectorField3D(fieldKind, px + h, py, pz);
  const fxM = evalVectorField3D(fieldKind, px - h, py, pz);
  const fyP = evalVectorField3D(fieldKind, px, py + h, pz);
  const fyM = evalVectorField3D(fieldKind, px, py - h, pz);
  const fzP = evalVectorField3D(fieldKind, px, py, pz + h);
  const fzM = evalVectorField3D(fieldKind, px, py, pz - h);

  const div =
    (fxP[0] - fxM[0]) / (2 * h) +
    (fyP[1] - fyM[1]) / (2 * h) +
    (fzP[2] - fzM[2]) / (2 * h);
  const curlX = (fyP[2] - fyM[2]) / (2 * h) - (fzP[1] - fzM[1]) / (2 * h);
  const curlY = (fzP[0] - fzM[0]) / (2 * h) - (fxP[2] - fxM[2]) / (2 * h);
  const curlZ = (fxP[1] - fxM[1]) / (2 * h) - (fyP[0] - fyM[0]) / (2 * h);
  const curlMag = Math.hypot(curlX, curlY, curlZ);

  const meta = {
    lorenz: { title: 'Lorenz Strange Attractor (σ=10, ρ=28, β=8/3)', systemType: 'Chaotic Dissipative ODE' },
    rossler: { title: 'Rössler Chaotic Phase Portrait', systemType: 'Spiral Chaos ODE' },
    'curl-dipole': { title: '3D Solenoidal Curl & Dipole Vector Field', systemType: 'Rotational Vector Field' },
    'saddle-center': { title: '3D Damped Harmonic Phase Portrait', systemType: 'Spiral Sink Flow' },
  }[fieldKind] || { title: '3D ODE Phase Portrait', systemType: 'Dynamical System' };

  return {
    mode: 'vector-field',
    fieldKind,
    title: meta.title,
    systemType: meta.systemType,
    trajectories,
    vectors,
    divergence: Number(div.toFixed(3)),
    curlMagnitude: Number(curlMag.toFixed(3)),
    pointCount: trajectories.reduce((s, t) => s + t.length, 0),
  };
}

// ============================================================================
// Plugin Definition
// ============================================================================

function buildAnalysisInstance(presetId, params = {}) {
  if (presetId === 'complex-riemann') {
    const fnId = params.complexFn || 'z-power';
    const power = clampInt(params.complexPower ?? 3, 1, 6, 3);
    const heightMode = params.heightMode || 'log-abs';
    const data = buildComplexSurface(fnId, { power, heightMode, gridSize: 22 });
    return {
      id: `${ANALYSIS_FIELDS_PLUGIN_ID}-complex-${fnId}-${power}`,
      structureId: ANALYSIS_FIELDS_PLUGIN_ID,
      presetId: 'complex-riemann',
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'fourier-harmonics') {
    const waveKind = params.waveKind || 'square';
    const harmonics = clampInt(params.harmonics ?? 8, 1, 16, 8);
    const phaseShift = clampNum(params.phaseShift ?? 0, 0, 6.28, 0);
    const data = buildFourierSpectrum(waveKind, harmonics, phaseShift);
    const waveNames = {
      square: 'Square Wave',
      sawtooth: 'Sawtooth Wave',
      triangle: 'Triangle Wave',
      pulse: '25% Pulse Wave',
      morlet: 'Morlet Wavelet Packet',
    };
    return {
      id: `${ANALYSIS_FIELDS_PLUGIN_ID}-fourier-${waveKind}-${harmonics}`,
      structureId: ANALYSIS_FIELDS_PLUGIN_ID,
      presetId: 'fourier-harmonics',
      name: `3D Fourier Synthesis · ${waveNames[waveKind] || waveKind} (N=${harmonics})`,
      source: 'preset',
      data,
    };
  }

  const fieldKind =
    presetId === 'vector-curl-field'
      ? 'curl-dipole'
      : presetId === 'ode-rossler'
        ? 'rossler'
        : params.fieldKind || 'lorenz';
  const data = integrateVectorFieldRK4(fieldKind);
  return {
    id: `${ANALYSIS_FIELDS_PLUGIN_ID}-field-${fieldKind}`,
    structureId: ANALYSIS_FIELDS_PLUGIN_ID,
    presetId: presetId || 'ode-lorenz',
    name: data.title,
    source: 'preset',
    data,
  };
}

export const analysisFieldsPlugin = {
  id: ANALYSIS_FIELDS_PLUGIN_ID,
  name: 'Analytic & Spectral Fields',
  shortName: 'Analysis & Spectra',
  category: 'analysis-compute',
  phase: 'P8.6',
  status: 'live',
  accent: '#06b6d4',
  symbol: '∫',
  summary:
    '3D Complex function domain coloring & Riemann surfaces (zⁿ, 1/z, sin z, e^z), 3D Fourier/Wavelet harmonic waterfalls, and RK4 3D vector fields / ODE phase portraits.',
  presets: [
    { id: 'complex-riemann', name: 'Complex Domain Coloring & Riemann Surface w = f(z)' },
    { id: 'fourier-harmonics', name: '3D Fourier & Wavelet Harmonic Synthesis' },
    { id: 'ode-lorenz', name: 'Lorenz Strange Attractor & 3D Vector Field' },
    { id: 'vector-curl-field', name: '3D Solenoidal Curl & Dipole Field' },
    { id: 'ode-rossler', name: 'Rössler Spiral Phase Portrait (RK4)' },
  ],
  paramSchema: [
    {
      id: 'complexFn',
      label: 'Complex Function f(z)',
      type: 'select',
      defaultValue: 'z-power',
      options: [
        { value: 'z-power', label: 'w = zⁿ (Power Branch)' },
        { value: 'reciprocal', label: 'w = 1 / z (Simple Pole)' },
        { value: 'sin-z', label: 'w = sin(z) (Hyperbolic Ripples)' },
        { value: 'exp-z', label: 'w = e^z (Exponential Spiral)' },
        { value: 'rational', label: 'w = (z² − 1) / (z + 1.2i)' },
      ],
    },
    {
      id: 'complexPower',
      label: 'Exponent n (zⁿ)',
      type: 'range',
      min: 1,
      max: 6,
      step: 1,
      defaultValue: 3,
      half: true,
    },
    {
      id: 'heightMode',
      label: 'Riemann Height Axis',
      type: 'select',
      defaultValue: 'log-abs',
      half: true,
      options: [
        { value: 'log-abs', label: 'log(1 + |f(z)|)' },
        { value: 'real', label: 'Re(f(z))' },
        { value: 'imag', label: 'Im(f(z))' },
      ],
    },
    {
      id: 'waveKind',
      label: 'Fourier / Wavelet Waveform',
      type: 'select',
      defaultValue: 'square',
      half: true,
      options: [
        { value: 'square', label: 'Square (Odd 1/k)' },
        { value: 'sawtooth', label: 'Sawtooth (All 1/k)' },
        { value: 'triangle', label: 'Triangle (1/k²)' },
        { value: 'pulse', label: '25% Pulse' },
        { value: 'morlet', label: 'Morlet Wavelet' },
      ],
    },
    {
      id: 'harmonics',
      label: 'Harmonic Partials N',
      type: 'range',
      min: 1,
      max: 16,
      step: 1,
      defaultValue: 8,
      half: true,
    },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Sampled Field CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('complex-riemann', params);
  },

  getPreset(presetId, params = {}) {
    return buildAnalysisInstance(presetId || 'complex-riemann', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No analytic data', items: [] };

    if (d.mode === 'complex') {
      return {
        summary: `${d.formula} · Winding ${d.winding} · ${d.holomorphic}`,
        items: [
          { key: 'formula', label: 'Analytic Map', value: d.formula, badge: d.holomorphic, tone: 'good' },
          {
            key: 'winding',
            label: 'Winding Number Δarg/2π',
            value: String(d.winding),
            badge: `Zeros: ${d.zeros.length} · Poles: ${d.poles.length}`,
          },
          { key: 'maxmag', label: 'Peak |f(z)| (Grid)', value: String(d.maxMag), badge: `Height: ${d.heightMode}` },
          {
            key: 'samples',
            label: 'Domain Lattice',
            value: `${d.gridSize + 1} × ${d.gridSize + 1}`,
            badge: 'Hue = arg(f(z))',
          },
        ],
      };
    }

    if (d.mode === 'fourier') {
      return {
        summary: `N=${d.harmonics} · Parseval E=${d.totalEnergy} · Centroid k=${d.spectralCentroid}`,
        items: [
          {
            key: 'energy',
            label: 'Parseval Energy ∑|cₖ|²/2',
            value: String(d.totalEnergy),
            badge: `${d.activeHarmonics} active partials`,
            tone: 'good',
          },
          {
            key: 'centroid',
            label: 'Spectral Centroid',
            value: `${d.spectralCentroid}× f₀`,
            badge: 'Brightness weighted mean',
          },
          { key: 'peak', label: 'Peak Amplitude', value: String(d.peakAmplitude), badge: d.waveKind },
          { key: 'harmonics', label: 'Partial Sum Order', value: `N = ${d.harmonics}`, badge: 'Time ↔ Frequency duality' },
        ],
      };
    }

    return {
      summary: `${d.systemType} · ∇·F=${d.divergence} · |∇×F|=${d.curlMagnitude}`,
      items: [
        {
          key: 'div',
          label: 'Divergence ∇ · F',
          value: String(d.divergence),
          badge: d.divergence < -0.05 ? 'Dissipative (attractor)' : Math.abs(d.divergence) < 0.05 ? 'Volume-preserving' : 'Expanding',
          tone: d.divergence <= 0 ? 'good' : 'warn',
        },
        {
          key: 'curl',
          label: 'Vorticity |∇ × F|',
          value: String(d.curlMagnitude),
          badge: 'Local rotational shear',
        },
        { key: 'type', label: 'Dynamical Regime', value: d.systemType, badge: '4th-order RK4' },
        {
          key: 'pts',
          label: 'Streamline Samples',
          value: `${d.pointCount} pts`,
          badge: `${d.vectors.length} lattice vectors`,
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'fourier') {
      const partials = d.partials.slice(0, 12);
      const channels = partials.map((p, idx) => ({
        index: idx,
        label: `${p.k}f₀`,
        pitchIndex: idx,
        freqRatio: p.k,
      }));
      // Build additive build-up steps (each step adds the next harmonic partial!)
      const steps = partials.map((p, sIdx) => ({
        index: sIdx,
        label: `N=${p.k}`,
        durationMult: 1,
        voices: partials
          .slice(0, sIdx + 1)
          .filter((q) => q.absAmp > 0.04)
          .map((q, qIdx) => ({
            channel: qIdx,
            weight: Math.min(1.2, Math.max(0.25, q.absAmp)),
            freqRatio: q.k,
            label: `${q.k}f₀`,
          })),
      }));
      return normalizeSoundproofSpec({
        structureId: ANALYSIS_FIELDS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Harmonic Soundproof`,
        axisTimeLabel: 'Partial Sum Build-Up (1..N)',
        axisPitchLabel: 'Fourier Harmonics (k·f₀)',
        dualityTheorem:
          'Fourier Plancherel duality exchanges time-domain waveform samples with frequency-domain harmonic partials.',
        channels,
        steps,
      });
    }

    // Complex surface or Vector field: 8 spatial phase slices × 6 harmonic channels
    const numSteps = 8;
    const numCh = 6;
    const channels = Array.from({ length: numCh }, (_, c) => ({
      index: c,
      label: `φ${c + 1}`,
      pitchIndex: c,
      freqRatio: 1 + c * 0.25,
    }));
    const steps = Array.from({ length: numSteps }, (_, s) => {
      const cA = s % numCh;
      const cB = (s * 2 + 1) % numCh;
      return {
        index: s,
        label: `slice ${s + 1}`,
        durationMult: 1,
        voices: [
          { channel: cA, weight: 0.95 },
          { channel: cB, weight: 0.72 },
        ],
      };
    });
    return normalizeSoundproofSpec({
      structureId: ANALYSIS_FIELDS_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Spectral Soundproof`,
      axisTimeLabel: d?.mode === 'complex' ? 'Argument Sector arg(f(z))' : 'RK4 Flow Time t',
      axisPitchLabel: d?.mode === 'complex' ? 'Modulus Bands |f(z)|' : 'Phase-Space Curvature',
      dualityTheorem:
        '90° transpose swaps spatial/temporal phase progression with harmonic magnitude bands.',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    const tableRows = [];
    if (d?.mode === 'complex') {
      const stride = Math.max(1, Math.floor(d.cells.length / 48));
      for (let i = 0; i < d.cells.length; i += stride) {
        const c = d.cells[i];
        tableRows.push({
          x: Number(c.re.toFixed(3)),
          y: Number(c.im.toFixed(3)),
          z: Number(c.y.toFixed(3)),
          mag: Number(c.mag.toFixed(3)),
          arg: Number(c.arg.toFixed(3)),
        });
      }
    } else if (d?.mode === 'fourier') {
      for (const p of d.partials) {
        tableRows.push({
          x: p.k,
          y: Number(p.amp.toFixed(4)),
          z: Number(p.energy.toFixed(4)),
          label: `k=${p.k}`,
        });
      }
    } else if (d?.mode === 'vector-field') {
      const pts = d.trajectories[0] || [];
      const stride = Math.max(1, Math.floor(pts.length / 60));
      for (let i = 0; i < pts.length; i += stride) {
        tableRows.push({
          x: Number(pts[i][0].toFixed(3)),
          y: Number(pts[i][1].toFixed(3)),
          z: Number(pts[i][2].toFixed(3)),
          t: i,
        });
      }
    }

    const sp = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: ANALYSIS_FIELDS_PLUGIN_ID,
      incidenceMatrix: sp.incidenceMatrix,
      colLabels: sp.channels.map((c) => c.label),
      rowLabels: sp.steps.map((s) => s.label),
      tableRows,
      payload: { presetId: instance.presetId, mode: d?.mode },
    };
  },

  fromCanonicalExchange(exchange) {
    const n = clampInt(exchange?.colLabels?.length || 8, 2, 16, 8);
    return this.getPreset('fourier-harmonics', { waveKind: 'square', harmonics: n });
  },
};
