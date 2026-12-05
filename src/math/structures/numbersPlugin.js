/**
 * P8.2 Structure Plugin: Algebraic Number Systems (0 · ℤ · ℚ · ℝ · ℂ)
 * + Infinite Zoomable Number Line Hub, Prime Factorization & Counting Block Stacks
 * (Pure JS — zero DOM / Three.js / Web Audio dependencies)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const NUMBERS_PLUGIN_ID = 'numbers';

function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2) return true;
  if (n % 2 === 0) return false;
  for (let d = 3; d * d <= n; d += 2) {
    if (n % d === 0) return false;
  }
  return true;
}

/**
 * Computes exact prime factorization, divisor count d(n), divisor sum σ(n),
 * Euler totient φ(n), Collatz stopping time, and number-theoretic stats for any integer.
 */
export function factorizeInteger(rawN) {
  const n = Math.trunc(Number(rawN) || 0);
  const absN = Math.abs(n);
  if (absN === 0) {
    return {
      n: 0,
      absN: 0,
      factors: [],
      factorizationLabel: '0 (Additive Identity)',
      classification: 'Zero',
      divisorCount: Infinity,
      divisorSum: Infinity,
      totient: 0,
      binary: '0₂',
      hex: '0x0',
      collatzSteps: 0,
    };
  }
  if (absN === 1) {
    return {
      n,
      absN: 1,
      factors: [],
      factorizationLabel: n < 0 ? '−1 (Unit)' : '1 (Unit)',
      classification: 'Unit',
      divisorCount: 1,
      divisorSum: 1,
      totient: 1,
      binary: `${n < 0 ? '-' : ''}1₂`,
      hex: `${n < 0 ? '-' : ''}0x1`,
      collatzSteps: 0,
    };
  }

  let rem = Math.min(absN, 1_000_000_000);
  const factors = [];
  for (let d = 2; d * d <= rem; d += d === 2 ? 1 : 2) {
    if (rem % d === 0) {
      let exp = 0;
      while (rem % d === 0) {
        rem /= d;
        exp += 1;
      }
      factors.push({ prime: d, exp });
    }
  }
  if (rem > 1) factors.push({ prime: rem, exp: 1 });

  let divisorCount = 1;
  let divisorSum = 1;
  let totient = absN;
  let omegaBig = 0;
  for (const { prime, exp } of factors) {
    divisorCount *= exp + 1;
    divisorSum *= (Math.pow(prime, exp + 1) - 1) / (prime - 1);
    totient = Math.round((totient / prime) * (prime - 1));
    omegaBig += exp;
  }

  const parts = factors.map(({ prime, exp }) => (exp === 1 ? String(prime) : `${prime}^${exp}`));
  const factorizationLabel = `${n < 0 ? '−(' : ''}${parts.join(' × ')}${n < 0 ? ')' : ''}`;
  const classification =
    omegaBig === 1 ? 'Prime' : omegaBig === 2 ? 'Semiprime' : 'Composite';

  // Collatz stopping steps (bounded at 500)
  let c = absN;
  let collatzSteps = 0;
  while (c > 1 && collatzSteps < 500) {
    c = c % 2 === 0 ? c / 2 : 3 * c + 1;
    collatzSteps += 1;
  }

  return {
    n,
    absN,
    factors,
    factorizationLabel,
    classification,
    divisorCount,
    divisorSum,
    totient,
    binary: `${n < 0 ? '-' : ''}${absN.toString(2)}₂`,
    hex: `${n < 0 ? '-' : ''}0x${absN.toString(16).toUpperCase()}`,
    collatzSteps,
  };
}

/**
 * Parses arbitrary user number notation:
 *   "0", "51", "-12", "3/4", "-7/3", "3.14159", "pi", "e", "phi", "3+4i", "-2-5i", "i"
 */
export function parseNumberInput(rawInput) {
  const raw = String(rawInput ?? '0').trim();
  const lower = raw.toLowerCase();

  if (!raw || lower === '0') {
    return {
      raw: '0',
      label: '0',
      re: 0,
      im: 0,
      domain: '0',
      tower: '0 ∈ ℕ₀ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ',
      isInteger: true,
      isRational: true,
      isComplexOnly: false,
      fraction: { p: 0, q: 1 },
      stats: factorizeInteger(0),
    };
  }

  // Named mathematical constants
  const CONSTANTS = {
    pi: { label: 'π', re: Math.PI },
    'π': { label: 'π', re: Math.PI },
    e: { label: 'e', re: Math.E },
    phi: { label: 'φ', re: (1 + Math.sqrt(5)) / 2 },
    'φ': { label: 'φ', re: (1 + Math.sqrt(5)) / 2 },
    tau: { label: 'τ', re: Math.PI * 2 },
    'τ': { label: 'τ', re: Math.PI * 2 },
    sqrt2: { label: '√2', re: Math.SQRT2 },
    '√2': { label: '√2', re: Math.SQRT2 },
  };
  if (CONSTANTS[lower]) {
    const c = CONSTANTS[lower];
    return {
      raw,
      label: `${c.label} ≈ ${c.re.toFixed(5)}`,
      re: c.re,
      im: 0,
      domain: 'ℝ',
      tower: `${c.label} ∈ ℝ \\ ℚ ⊂ ℂ (Irrational)`,
      isInteger: false,
      isRational: false,
      isComplexOnly: false,
      fraction: null,
      stats: null,
    };
  }

  // Complex literal: a+bi, a-bi, bi, i
  const compMatch = raw.replace(/\s+/g, '').match(/^([+-]?\d*(?:\.\d+)?)?([+-]\d*(?:\.\d+)?)i$/i);
  if (compMatch || /^[+-]?i$/i.test(raw.trim())) {
    let re = 0;
    let im = 1;
    const clean = raw.replace(/\s+/g, '').toLowerCase();
    if (clean === 'i' || clean === '+i') {
      re = 0;
      im = 1;
    } else if (clean === '-i') {
      re = 0;
      im = -1;
    } else if (compMatch) {
      re = compMatch[1] ? Number(compMatch[1]) : 0;
      const imStr = compMatch[2];
      im = imStr === '+' ? 1 : imStr === '-' ? -1 : Number(imStr);
    }
    const mod = Math.hypot(re, im);
    const argDeg = (Math.atan2(im, re) * 180) / Math.PI;
    return {
      raw,
      label: `${re}${im >= 0 ? '+' : '−'}${Math.abs(im)}i`,
      re,
      im,
      modulus: mod,
      argDeg,
      domain: im === 0 ? 'ℝ' : 'ℂ',
      tower: im === 0 ? 'ℝ ⊂ ℂ' : `ℂ (|z|=${mod.toFixed(3)}, arg=${argDeg.toFixed(1)}°)`,
      isInteger: im === 0 && Number.isInteger(re),
      isRational: im === 0,
      isComplexOnly: im !== 0,
      fraction: null,
      stats: im === 0 && Number.isInteger(re) ? factorizeInteger(re) : null,
    };
  }

  // Pure imaginary like `3i` or `-2.5i`
  const pureIm = raw.replace(/\s+/g, '').match(/^([+-]?\d+(?:\.\d+)?)i$/i);
  if (pureIm) {
    const im = Number(pureIm[1]);
    return {
      raw,
      label: `${im}i`,
      re: 0,
      im,
      modulus: Math.abs(im),
      argDeg: im >= 0 ? 90 : -90,
      domain: 'ℂ',
      tower: `ℂ (Pure Imaginary · |z|=${Math.abs(im)})`,
      isInteger: false,
      isRational: false,
      isComplexOnly: true,
      fraction: null,
      stats: null,
    };
  }

  // Exact rational fraction p/q
  const fracMatch = raw.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
  if (fracMatch) {
    let p = Number(fracMatch[1]);
    let q = Number(fracMatch[2]);
    if (q !== 0) {
      if (q < 0) {
        p = -p;
        q = -q;
      }
      const g = gcd(p, q);
      p /= g;
      q /= g;
      const val = p / q;
      const isInt = q === 1;
      return {
        raw,
        label: isInt ? String(p) : `${p}/${q}`,
        re: val,
        im: 0,
        domain: isInt ? (p >= 0 ? 'ℕ' : 'ℤ') : 'ℚ',
        tower: isInt ? `${p} ∈ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ` : `${p}/${q} ≈ ${val.toFixed(4)} ∈ ℚ ⊂ ℝ ⊂ ℂ`,
        isInteger: isInt,
        isRational: true,
        isComplexOnly: false,
        fraction: { p, q },
        stats: isInt ? factorizeInteger(p) : null,
      };
    }
  }

  // Decimal or integer
  const num = Number(raw);
  if (Number.isFinite(num)) {
    const isInt = Number.isInteger(num);
    return {
      raw,
      label: String(num),
      re: num,
      im: 0,
      domain: isInt ? (num === 0 ? '0' : num > 0 ? 'ℕ' : 'ℤ') : 'ℝ',
      tower: isInt
        ? num > 0
          ? `${num} ∈ ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ`
          : `${num} ∈ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ`
        : `${num} ∈ ℝ ⊂ ℂ`,
      isInteger: isInt,
      isRational: true,
      isComplexOnly: false,
      fraction: isInt ? { p: num, q: 1 } : null,
      stats: isInt ? factorizeInteger(num) : null,
    };
  }

  return parseNumberInput('0');
}

/**
 * Generates exact Farey sequence F_n of reduced fractions in [0, 1] with denominator <= n.
 */
export function buildFareySequence(order = 5) {
  const n = Math.max(1, Math.min(12, Math.round(Number(order) || 5)));
  const items = [];
  for (let q = 1; q <= n; q += 1) {
    for (let p = 0; p <= q; p += 1) {
      if (gcd(p, q) === 1) {
        items.push({
          p,
          q,
          value: p / q,
          label: `${p}/${q}`,
          justRatio: 1 + p / q,
        });
      }
    }
  }
  items.sort((a, b) => a.value - b.value);
  return items;
}

/**
 * Builds Cantor middle-thirds intervals up to `depth` iterations.
 */
export function buildCantorIntervals(depth = 3) {
  const d = Math.max(0, Math.min(5, Math.round(Number(depth) || 3)));
  let intervals = [{ start: 0, end: 1, level: 0 }];
  const levels = [intervals];
  for (let lv = 1; lv <= d; lv += 1) {
    const next = [];
    for (const seg of intervals) {
      const third = (seg.end - seg.start) / 3;
      next.push({ start: seg.start, end: seg.start + third, level: lv });
      next.push({ start: seg.end - third, end: seg.end, level: lv });
    }
    intervals = next;
    levels.push(intervals);
  }
  return { depth: d, leaves: intervals, levels };
}

/**
 * Stereographic projection of z = re + i*im onto the unit Riemann sphere S².
 */
export function stereographicProject(re, im) {
  const r2 = re * re + im * im;
  const denom = r2 + 1;
  return {
    x: (2 * re) / denom,
    y: (r2 - 1) / denom,
    z: (2 * im) / denom,
  };
}

/**
 * Computes visible multi-scale ruler ticks around `center` at `zoomLevel` (-2..+3).
 */
export function computeNumberLineTicks(center = 0, zoomLevel = 0) {
  const z = Math.max(-2, Math.min(3, Math.round(Number(zoomLevel) || 0)));
  // step size = 10^(-z): z=-2 -> 100, z=-1 -> 10, z=0 -> 1, z=1 -> 0.1, z=2 -> 0.01, z=3 -> 0.001
  const majorStep = Math.pow(10, -z);
  const halfSpan = majorStep * 6;
  const minVal = center - halfSpan;
  const maxVal = center + halfSpan;
  const firstTick = Math.ceil(minVal / majorStep) * majorStep;
  const ticks = [];

  for (let i = 0; i <= 14; i += 1) {
    const rawV = firstTick + i * majorStep;
    const v = Number(rawV.toFixed(Math.max(0, z + 1)));
    if (v > maxVal + majorStep * 0.01) break;
    const isInt = Math.abs(v - Math.round(v)) < 1e-7;
    const intVal = isInt ? Math.round(v) : null;
    ticks.push({
      value: v,
      label: z <= 0 ? String(Math.round(v)) : v.toFixed(z),
      isInteger: isInt,
      isZero: Math.abs(v) < 1e-9,
      isPrime: intVal !== null && isPrime(intVal),
      isNatural: intVal !== null && intVal >= 1,
    });
  }

  return { zoomLevel: z, majorStep, minVal, maxVal, halfSpan, ticks };
}

function parsePinnedList(raw) {
  const text = String(raw || '').trim();
  if (!text) return [];
  return text
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 16)
    .map((tok) => parseNumberInput(tok));
}

const PRESETS = [
  {
    id: 'number-line-hub',
    name: '∞ · Infinite Number Line Hub & Counting Blocks',
    description: 'Zoomable multi-scale number line (default 0) with arbitrary number entry (e.g. 51), prime factorization, subset filters, pins & upward/downward counting blocks.',
    tags: ['number-line', 'hub', 'blocks', 'counting', 'prime', 'factorization', 'zoom', 'infinite'],
  },
  {
    id: 'rationals-farey',
    name: 'ℚ · Farey & Stern–Brocot Tree + Number Line',
    description: 'Reduced fractions p/q ∈ [0,1] with mediant hierarchy, exact Just-Intonation Soundproofs & linked [0,1] number line.',
    tags: ['rationals', 'farey', 'stern-brocot', 'just-intonation', 'number-line'],
  },
  {
    id: 'complex-riemann',
    name: 'ℂ · Riemann Sphere S² + 2D Complex Plane',
    description: 'Roots of unity & stereographic projection connecting the 2D Complex Plane (Re × Im) directly to the Riemann Sphere.',
    tags: ['complex', 'riemann-sphere', 'complex-plane', 'stereographic', 'roots-of-unity'],
  },
  {
    id: 'integers-z',
    name: 'ℤ · Signed Lattice, Modular Ring ℤ/nℤ & Counting Blocks',
    description: 'Signed prime-highlighted 3D helix, modular residue chords, connected number line & upward/downward counting blocks.',
    tags: ['integers', 'modular', 'primes', 'lattice', 'blocks'],
  },
  {
    id: 'reals-continuum',
    name: 'ℝ · Real Continuum, Cantor Set & Number Line Pin',
    description: 'Cantor middle-thirds fractal dust, continuous harmonic wave & linked real number line locator.',
    tags: ['reals', 'continuum', 'cantor', 'intervals', 'number-line'],
  },
  {
    id: 'zero-origin',
    name: '0 · Additive Identity & Nullity',
    description: 'The singular origin 0 ∈ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ anchored on the number line with concentric vanishing harmonic shells.',
    tags: ['zero', 'identity', 'origin'],
  },
];

function buildInstance(presetId, params = {}) {
  const focusValueStr = params?.focusValue !== undefined ? String(params.focusValue) : '0';
  const focus = parseNumberInput(focusValueStr);
  const lockOnNumber = params?.lockOnNumber !== false;
  const zoomLevel = Math.max(-2, Math.min(3, Math.round(Number(params?.zoomLevel) || 0)));
  const panOffset = Number.isFinite(Number(params?.panOffset)) ? Number(params.panOffset) : 0;
  const subsetFilter = params?.subsetFilter || 'all';
  const showBlocks = params?.showBlocks !== false;
  const pinned = parsePinnedList(params?.pinnedNumbers ?? '0');
  const resolution = Math.max(3, Math.min(12, Math.round(Number(params?.resolution) || 6)));

  const center = lockOnNumber ? focus.re : focus.re + panOffset * Math.pow(10, -zoomLevel);
  const ruler = computeNumberLineTicks(center, zoomLevel);

  if (presetId === 'number-line-hub') {
    return {
      id: `number-hub-${focus.label}`,
      structureId: NUMBERS_PLUGIN_ID,
      presetId: 'number-line-hub',
      name: `Number Hub · ${focus.label}`,
      source: 'preset',
      data: {
        kind: 'number-line-hub',
        focus,
        center,
        zoomLevel,
        panOffset,
        lockOnNumber,
        subsetFilter,
        showBlocks,
        pinned,
        ruler,
      },
      meta: { domain: focus.domain, value: focus.re },
    };
  }

  if (presetId === 'zero-origin') {
    return {
      id: 'zero-origin',
      structureId: NUMBERS_PLUGIN_ID,
      presetId: 'zero-origin',
      name: '0 · Additive Identity & Nullity',
      source: 'preset',
      data: {
        kind: 'zero',
        value: 0,
        shells: 4,
        focus: parseNumberInput('0'),
        ruler: computeNumberLineTicks(0, 0),
      },
      meta: { domain: '0' },
    };
  }

  if (presetId === 'integers-z') {
    const mod = Math.max(4, Math.min(16, resolution));
    const span = mod;
    const elements = [];
    for (let k = -span; k <= span; k += 1) {
      elements.push({
        value: k,
        residue: ((k % mod) + mod) % mod,
        isPrime: k > 1 && isPrime(k),
        isEven: k % 2 === 0,
      });
    }
    return {
      id: `integers-z-m${mod}`,
      structureId: NUMBERS_PLUGIN_ID,
      presetId: 'integers-z',
      name: `ℤ · Signed Lattice (mod ${mod}) · ${focus.label}`,
      source: 'preset',
      data: {
        kind: 'integers',
        modulus: mod,
        span,
        elements,
        focus,
        showBlocks,
        ruler,
      },
      meta: { domain: 'ℤ', modulus: mod },
    };
  }

  if (presetId === 'reals-continuum') {
    const depth = Math.max(1, Math.min(4, Math.round(resolution / 2)));
    const cantor = buildCantorIntervals(depth);
    return {
      id: `reals-cantor-d${depth}`,
      structureId: NUMBERS_PLUGIN_ID,
      presetId: 'reals-continuum',
      name: `ℝ · Continuum & Cantor C_${depth} (${focus.label})`,
      source: 'preset',
      data: {
        kind: 'reals',
        interval: [0, 1],
        depth,
        cantor,
        focus,
        ruler,
      },
      meta: { domain: 'ℝ', depth },
    };
  }

  if (presetId === 'complex-riemann') {
    const nRoots = Math.max(4, Math.min(16, resolution));
    const points = [];
    for (let k = 0; k < nRoots; k += 1) {
      const theta = (k / nRoots) * Math.PI * 2;
      const re = Math.cos(theta);
      const im = Math.sin(theta);
      points.push({
        index: k,
        label: `ζ^${k}`,
        re,
        im,
        modulus: 1,
        arg: theta,
        sphere: stereographicProject(re, im),
      });
    }
    const spiral = [];
    for (let k = 0; k < nRoots; k += 1) {
      const theta = (k / nRoots) * Math.PI * 2;
      const r = 0.45 + (k / Math.max(1, nRoots - 1)) * 1.65;
      const re = r * Math.cos(theta);
      const im = r * Math.sin(theta);
      spiral.push({
        index: k,
        re,
        im,
        modulus: r,
        arg: theta,
        sphere: stereographicProject(re, im),
      });
    }
    const focusZ = focus.isComplexOnly
      ? focus
      : parseNumberInput(focusValueStr === '0' ? '1+1i' : focusValueStr);
    const focusSphere = stereographicProject(focusZ.re, focusZ.im);
    return {
      id: `complex-riemann-n${nRoots}`,
      structureId: NUMBERS_PLUGIN_ID,
      presetId: 'complex-riemann',
      name: `ℂ · Riemann Sphere (${nRoots}-th Roots) · z=${focusZ.label}`,
      source: 'preset',
      data: {
        kind: 'complex',
        nRoots,
        points,
        spiral,
        focus: focusZ,
        focusSphere,
      },
      meta: { domain: 'ℂ', nRoots },
    };
  }

  // Rationals ℚ (Farey & Stern–Brocot + Number Line)
  const order = Math.max(2, Math.min(10, Math.round(resolution)));
  const farey = buildFareySequence(order);
  return {
    id: `rationals-farey-f${order}`,
    structureId: NUMBERS_PLUGIN_ID,
    presetId: 'rationals-farey',
    name: `ℚ · Farey Tree F_${order} (${focus.label})`,
    source: 'preset',
    data: {
      kind: 'rationals',
      order,
      farey,
      focus,
      ruler: computeNumberLineTicks(0.5, 1),
    },
    meta: { domain: 'ℚ', order },
  };
}

export const numbersPlugin = {
  id: NUMBERS_PLUGIN_ID,
  name: 'Numbers (0 · ℤ · ℚ · ℝ · ℂ)',
  shortName: 'Numbers 0–ℂ',
  category: 'numbers-orders',
  version: '2.0.0',
  status: 'live',
  accent: '#38bdf8',
  symbol: 'ℚ',
  summary:
    'Infinite zoomable Number Line Hub (default 0) with arbitrary number entry, prime factorization & counting-block stacks, linked to ℤ prime helix, ℚ Farey tree, ℝ Cantor continuum & ℂ Riemann Sphere + 2D Complex Plane.',
  presets: PRESETS,
  paramSchema: [
    { id: 'focusValue', label: 'Enter Number (0, 51, -12, 3/4, π, 2+3i)', type: 'text', defaultValue: '0', placeholder: 'e.g. 51, -7, 3/4, pi, 3+4i' },
    { id: 'zoomLevel', label: 'Ruler Zoom Scale (10^-z)', type: 'range', min: -2, max: 3, step: 1, defaultValue: 0 },
    { id: 'panOffset', label: 'Pan Left / Right (Ticks)', type: 'range', min: -20, max: 20, step: 1, defaultValue: 0 },
    {
      id: 'subsetFilter',
      label: 'Subset Highlight Filter',
      type: 'select',
      defaultValue: 'all',
      options: [
        { value: 'all', label: 'All Numbers (Line + Ticks)' },
        { value: 'reals', label: 'ℝ · Reals (Continuous Line)' },
        { value: 'rationals', label: 'ℚ · Rationals (Dense Line + Sub-ticks)' },
        { value: 'integers', label: 'ℤ · Integers (Intervals of 1)' },
        { value: 'primes', label: 'ℙ · Primes Only (Gold Beacons)' },
        { value: 'naturals', label: 'ℕ · Positive Naturals (≥ 1)' },
      ],
    },
    { id: 'lockOnNumber', label: 'Lock View on Entered Number', type: 'toggle', defaultValue: true },
    { id: 'showBlocks', label: 'Show Counting Block Stack (±|n|)', type: 'toggle', defaultValue: true },
    { id: 'pinnedNumbers', label: 'Marked / Pinned Numbers (CSV)', type: 'text', defaultValue: '0', placeholder: '0, 51, -7, 3/4' },
    { id: 'resolution', label: 'Tree / Lattice / Roots Order (n)', type: 'range', min: 3, max: 12, step: 1, defaultValue: 6 },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json' },
    { id: 'csv', label: 'Values CSV', ext: 'csv', mime: 'text/csv' },
    { id: 'adjacency-csv', label: 'Neighbor Adjacency CSV', ext: 'csv', mime: 'text/csv' },
  ],
  importFormats: ['JSON (Suite v1 / Numeric Array)', 'CSV (Numbers / Fractions like 3/4)'],

  getParamSchema(instance, params) {
    const kind = instance?.data?.kind || 'number-line-hub';
    const base = [
      {
        id: 'focusValue',
        label: kind === 'complex' ? 'Focus Complex z (e.g. 1+1i, 3-2i)' : 'Enter Number (0, 51, -12, 3/4, π, 2+3i)',
        type: 'text',
        defaultValue: kind === 'complex' ? '1+1i' : '0',
        placeholder: 'e.g. 51, -12, 3/4, pi, 3+4i',
      },
      {
        id: 'hubActions',
        type: 'actions',
        buttons: [
          { action: 'pan-left', label: '◀ Left' },
          { action: 'center-focus', label: '⌖ Center' },
          { action: 'pan-right', label: 'Right ▶' },
          { action: 'pin-current', label: '📌 Pin' },
          { action: 'clear-pins', label: '✕ Pins' },
        ],
      },
    ];

    if (kind === 'number-line-hub' || kind === 'integers' || kind === 'reals') {
      base.push(
        { id: 'zoomLevel', label: 'Ruler Zoom (10^-z)', type: 'range', min: -2, max: 3, step: 1, defaultValue: 0, format: (v) => `step ${Math.pow(10, -Number(v || 0))}` },
        { id: 'panOffset', label: 'Pan Ruler (Ticks)', type: 'range', min: -20, max: 20, step: 1, defaultValue: 0 },
        this.paramSchema.find((p) => p.id === 'subsetFilter'),
        { id: 'lockOnNumber', label: 'Lock on Number', type: 'toggle', defaultValue: true, half: true },
        { id: 'showBlocks', label: 'Counting Blocks', type: 'toggle', defaultValue: true, half: true },
        { id: 'pinnedNumbers', label: 'Pinned Numbers', type: 'text', defaultValue: '0' }
      );
    }

    if (kind !== 'number-line-hub' && kind !== 'zero') {
      base.push({
        id: 'resolution',
        label: kind === 'rationals' ? 'Farey Order n' : kind === 'complex' ? 'Roots of Unity n' : 'Lattice Order n',
        type: 'range',
        min: 3,
        max: 12,
        step: 1,
        defaultValue: 6,
      });
    }

    return base;
  },

  handleAction(action, _arg, { params }) {
    const curPan = Number(params?.panOffset) || 0;
    const focusStr = String(params?.focusValue ?? '0').trim() || '0';
    if (action === 'pan-left') {
      return { params: { lockOnNumber: false, panOffset: Math.max(-20, curPan - 2) }, playChime: 392 };
    }
    if (action === 'pan-right') {
      return { params: { lockOnNumber: false, panOffset: Math.min(20, curPan + 2) }, playChime: 440 };
    }
    if (action === 'center-focus') {
      return { params: { lockOnNumber: true, panOffset: 0 }, playChime: 523.25 };
    }
    if (action === 'pin-current') {
      const existing = String(params?.pinnedNumbers || '')
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!existing.includes(focusStr)) existing.push(focusStr);
      return { params: { pinnedNumbers: existing.join(', ') }, playChime: 659.25 };
    }
    if (action === 'clear-pins') {
      return { params: { pinnedNumbers: '' }, playChime: 329.63 };
    }
    return null;
  },

  createDefault(params) {
    return buildInstance('number-line-hub', params);
  },

  getPreset(presetId, params) {
    if (!PRESETS.some((p) => p.id === presetId)) return null;
    return buildInstance(presetId, params);
  },

  computeInvariants(instance) {
    const d = instance?.data || {};
    const focus = d.focus || parseNumberInput('0');

    if (d.kind === 'number-line-hub') {
      const st = focus.stats;
      const items = [
        { key: 'tower', label: 'Number Tower', value: focus.domain, badge: focus.tower, tone: 'info', detail: focus.tower },
        {
          key: 'factor',
          label: 'Prime Factorization',
          value: st ? st.factorizationLabel : focus.isComplexOnly ? `|z| = ${focus.modulus?.toFixed(3)}` : 'Non-integer',
          badge: st ? st.classification : focus.domain,
          tone: st?.classification === 'Prime' ? 'good' : 'accent',
          detail: 'Fundamental Theorem of Arithmetic decomposition.',
        },
        {
          key: 'arith',
          label: 'Divisors · Totient',
          value: st && Number.isFinite(st.divisorCount) ? `d=${st.divisorCount} · σ=${st.divisorSum} · φ=${st.totient}` : `Re=${focus.re.toFixed(3)}`,
          badge: st ? `Collatz ${st.collatzSteps}` : `step ${d.ruler?.majorStep}`,
          tone: 'neutral',
          detail: 'Arithmetic functions d(n), σ(n), Euler φ(n) & Collatz stopping time.',
        },
        {
          key: 'bases',
          label: 'Binary · Hex',
          value: st ? `${st.binary} · ${st.hex}` : `${focus.re.toFixed(4)}`,
          badge: `${(d.pinned || []).length} pinned`,
          tone: 'good',
          detail: 'Positional base representations & active pinned markers.',
        },
      ];
      return { summary: `${focus.label} · ${items[1].value}`, items };
    }

    if (d.kind === 'zero') {
      return {
        summary: '0 · Additive Identity · Characteristic 0',
        items: [
          { key: 'value', label: 'Element', value: '0', badge: 'Identity', tone: 'info', detail: 'a + 0 = a, a · 0 = 0 across all rings.' },
          { key: 'norm', label: 'Euclidean Norm |0|', value: '0', badge: 'Absorbing', tone: 'neutral', detail: 'Unique vector of zero magnitude.' },
          { key: 'card', label: 'Cardinality', value: '1 (Singleton)', tone: 'good', detail: 'Contains only the additive identity.' },
          { key: 'duality', label: 'Invertibility', value: 'Non-unit', badge: '0⁻¹ = ∞', tone: 'warn', detail: 'Maps to South Pole on Riemann sphere S².' },
        ],
      };
    }

    if (d.kind === 'integers') {
      const primes = (d.elements || []).filter((e) => e.isPrime);
      const st = focus.stats;
      return {
        summary: `ℤ window [-${d.span}, +${d.span}] · mod ${d.modulus} · focus ${focus.label}`,
        items: [
          { key: 'focus', label: 'Focus Factorization', value: st ? st.factorizationLabel : focus.label, badge: st?.classification || 'ℤ', tone: 'accent', detail: 'Focused integer connected to the Number Line & block stack.' },
          { key: 'mod', label: 'Quotient Ring', value: `ℤ / ${d.modulus}ℤ`, badge: isPrime(d.modulus) ? 'Field 𝔽_p' : 'Composite', tone: isPrime(d.modulus) ? 'good' : 'neutral', detail: 'Residue classes determine harmonic pitch channels.' },
          { key: 'primes', label: 'Positive Primes', value: String(primes.length), badge: primes.slice(0, 5).map((p) => p.value).join(', ') || 'None', tone: 'info', detail: 'Irreducible prime elements highlighted in gold.' },
          { key: 'blocks', label: 'Counting Blocks', value: `${Math.abs(Math.trunc(focus.re))} ${focus.re < 0 ? 'down (−Y)' : 'up (+Y)'}`, tone: 'good', detail: 'Unit counting blocks stack upward for positive, downward for negative.' },
        ],
      };
    }

    if (d.kind === 'reals') {
      const leaves = d.cantor?.leaves || [];
      const totalMeasure = leaves.reduce((acc, s) => acc + (s.end - s.start), 0);
      return {
        summary: `ℝ [0,1] · Cantor C_${d.depth} · focus ${focus.label}`,
        items: [
          { key: 'segments', label: 'Cantor Segments', value: `2^${d.depth} = ${leaves.length}`, badge: `Depth ${d.depth}`, tone: 'info', detail: 'Middle-thirds iterative removal.' },
          { key: 'measure', label: 'Lebesgue Measure', value: `${totalMeasure.toFixed(4)}`, badge: `(2/3)^${d.depth}`, tone: 'warn', detail: 'Converges to 0 while remaining uncountable (2^ℵ₀).' },
          { key: 'hausdorff', label: 'Hausdorff Dim', value: 'log₃(2) ≈ 0.6309', badge: 'Fractal', tone: 'accent', detail: 'Self-similar dimension between 0D points and 1D lines.' },
          { key: 'locator', label: 'Number Line Pin', value: focus.label, badge: focus.re >= 0 && focus.re <= 1 ? 'Inside [0,1]' : 'Outside [0,1]', tone: 'good', detail: 'Focused real plotted along the connected number line.' },
        ],
      };
    }

    if (d.kind === 'complex') {
      const sp = d.focusSphere || stereographicProject(focus.re, focus.im);
      return {
        summary: `ℂ ∪ {∞} ≅ S² · ${d.nRoots}-th roots · z = ${focus.label}`,
        items: [
          { key: 'roots', label: 'Cyclic Group', value: `μ_${d.nRoots} ≅ ℤ/${d.nRoots}ℤ`, badge: `${d.nRoots} roots`, tone: 'good', detail: 'Vertices of a regular n-gon on the unit circle |z|=1.' },
          { key: 'plane', label: '2D Complex Plane', value: `(${focus.re.toFixed(2)}, ${focus.im.toFixed(2)}i)`, badge: `|z|=${Math.hypot(focus.re, focus.im).toFixed(2)}`, tone: 'info', detail: 'Plotted on the linked 2D Re×Im plane below S².' },
          { key: 'sphere', label: 'Stereographic S²', value: `(${sp.x.toFixed(2)}, ${sp.y.toFixed(2)}, ${sp.z.toFixed(2)})`, badge: 'N ↔ Plane Ray', tone: 'accent', detail: 'Exact stereographic lift onto the Riemann Sphere.' },
          { key: 'inversion', label: 'Möbius Duality', value: 'z ↔ 1/z', badge: 'N ↔ S Pole', tone: 'neutral', detail: 'Inversion reflects across the equator |z|=1.' },
        ],
      };
    }

    // Rationals ℚ
    const farey = d.farey || [];
    const maxDenom = farey.reduce((m, f) => Math.max(m, f.q), 1);
    return {
      summary: `Farey F_${d.order} · ${farey.length} reduced fractions · focus ${focus.label}`,
      items: [
        { key: 'count', label: 'Cardinality |F_n|', value: String(farey.length), badge: `Order ${d.order}`, tone: 'good', detail: 'Exact count 1 + Σ φ(k) for k=1..n.' },
        { key: 'mediant', label: 'Mediant Property', value: 'p₁q₂ − p₂q₁ = −1', badge: 'Unimodular', tone: 'info', detail: 'Adjacent Farey neighbors form SL(2,ℤ) determinants.' },
        { key: 'tuning', label: 'Acoustic Mapping', value: 'Just Ratios 1+p/q', badge: 'Pure Intonation', tone: 'accent', detail: 'Every rational maps to an exact harmonic frequency ratio.' },
        { key: 'focus', label: 'Linked Line Pin', value: focus.label, badge: focus.isRational ? '∈ ℚ' : 'Approx', tone: 'neutral', detail: 'Connected directly to the [0,1] number line ruler.' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data || {};
    const focus = d.focus || parseNumberInput('0');

    if (d.kind === 'number-line-hub') {
      // Prime-factor + binary-bit canonical Soundproof for the focused number (e.g. 51 = 3 × 17, 110011₂)!
      const st = focus.stats;
      if (st && st.absN >= 2) {
        const bits = st.absN.toString(2).split('').slice(0, 12);
        const factorPrimes = st.factors.map((f) => f.prime);
        const channels = factorPrimes.map((p, idx) => ({
          index: idx,
          label: `p=${p}`,
          freqRatio: 1 + ((p % 12) / 12),
        }));
        if (channels.length < 2) {
          channels.push({ index: channels.length, label: 'tonic', freqRatio: 1 });
        }
        const steps = bits.map((b, idx) => ({
          index: idx,
          label: `bit${bits.length - 1 - idx}=${b}`,
          durationMult: b === '1' ? 1.0 : 0.65,
          voices:
            b === '1'
              ? channels.map((ch, cIdx) => ({ channel: cIdx, freqRatio: ch.freqRatio, weight: 0.9 }))
              : [{ channel: 0, freqRatio: 1, weight: 0.35 }],
        }));
        return normalizeSoundproofSpec({
          structureId: NUMBERS_PLUGIN_ID,
          instanceId: instance.id,
          title: `Number ${focus.label} (${st.factorizationLabel})`,
          axisTimeLabel: `Binary Bits (${st.binary})`,
          axisPitchLabel: `Prime Factors (${factorPrimes.join(' × ')})`,
          dualityTheorem:
            'Every integer’s unique prime factors generate its harmonic chord while its binary bits drive its canonical rhythmic pulse.',
          transposable: true,
          channels,
          steps,
        });
      }

      // General ruler ticks scan for 0, fractions, reals, or complex numbers
      const ticks = (d.ruler?.ticks || []).slice(0, 10);
      const channels = ticks.map((tk, idx) => ({
        index: idx,
        label: tk.label,
        pitchIndex: idx,
      }));
      const steps = ticks.map((tk, idx) => ({
        index: idx,
        label: tk.label,
        durationMult: tk.isPrime ? 1.2 : 0.8,
        voices: [
          { channel: idx, pitchIndex: idx, weight: tk.isZero || tk.isPrime ? 1.05 : 0.7 },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: NUMBERS_PLUGIN_ID,
        instanceId: instance.id,
        title: `Number Line @ ${focus.label}`,
        axisTimeLabel: `Ruler Ticks (step ${d.ruler?.majorStep ?? 1})`,
        axisPitchLabel: 'Positional Scale Register',
        dualityTheorem: 'Negation x ↔ −x reflects the number line across 0 while zoom scales rescale pitch density.',
        transposable: true,
        channels: channels.length ? channels : [{ index: 0, label: '0', freqRatio: 1 }],
        steps: steps.length ? steps : [{ index: 0, label: '0', voices: [{ channel: 0, weight: 0.5 }] }],
      });
    }

    if (d.kind === 'zero') {
      return normalizeSoundproofSpec({
        structureId: NUMBERS_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Null Pulse (1 Step)',
        axisPitchLabel: 'Reference Tonic (1/1)',
        dualityTheorem: '0 is its own additive dual (−0 = 0), anchoring the silence/tonic boundary.',
        transposable: true,
        channels: [{ index: 0, label: '0 (1/1)', freqRatio: 1 }],
        steps: [{ index: 0, label: '0', durationMult: 1.5, voices: [{ channel: 0, weight: 0.45 }] }],
      });
    }

    if (d.kind === 'integers') {
      const mod = d.modulus || 6;
      const channels = Array.from({ length: mod }, (_, r) => ({
        index: r,
        label: `≡${r} (mod ${mod})`,
        pitchIndex: r,
      }));
      const slice = (d.elements || []).slice(0, 12);
      const steps = slice.map((el, idx) => ({
        index: idx,
        label: String(el.value),
        durationMult: el.isPrime ? 1.25 : 0.85,
        voices: [
          { channel: el.residue, weight: el.isPrime ? 1.15 : 0.75 },
          ...(el.isPrime ? [{ channel: (el.residue + 2) % mod, weight: 0.55 }] : []),
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: NUMBERS_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Signed Integers k ∈ ℤ',
        axisPitchLabel: `Residue Classes ℤ/${mod}ℤ`,
        dualityTheorem: 'Negation k ↔ −k mirrors positive & negative lattice steps while primes accent harmonic intervals.',
        transposable: true,
        channels,
        steps,
      });
    }

    if (d.kind === 'reals') {
      const leaves = (d.cantor?.leaves || []).slice(0, 12);
      const numBins = 8;
      const channels = Array.from({ length: numBins }, (_, i) => ({
        index: i,
        label: `${(i / numBins).toFixed(2)}`,
        freqRatio: 1 + i / numBins,
      }));
      const steps = leaves.map((seg, idx) => {
        const mid = (seg.start + seg.end) * 0.5;
        const ch = Math.min(numBins - 1, Math.floor(mid * numBins));
        return {
          index: idx,
          label: `[${seg.start.toFixed(2)},${seg.end.toFixed(2)}]`,
          durationMult: 0.75,
          voices: [{ channel: ch, weight: 0.9 }],
        };
      });
      return normalizeSoundproofSpec({
        structureId: NUMBERS_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Cantor Sub-Intervals',
        axisPitchLabel: 'Continuum [0,1] → Octave [1,2]',
        dualityTheorem: 'Self-similar scaling x ↔ 1 − x reflects the Cantor spectrum symmetrically across 1/2.',
        transposable: true,
        channels,
        steps,
      });
    }

    if (d.kind === 'complex') {
      const pts = d.points || [];
      const n = Math.max(1, pts.length);
      const channels = pts.map((p, idx) => ({
        index: idx,
        label: p.label,
        semitoneOffset: Math.round((idx / n) * 12),
      }));
      const steps = pts.map((p, idx) => ({
        index: idx,
        label: `arg ${((idx * 360) / n).toFixed(0)}°`,
        durationMult: 0.9,
        voices: [
          { channel: idx, weight: 1.0 },
          { channel: (n - idx) % n, weight: 0.6 },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: NUMBERS_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Phase Angle arg(z)',
        axisPitchLabel: 'Roots of Unity ζ^k',
        dualityTheorem: 'Complex conjugation z ↔ z̄ (and Riemann inversion z ↔ 1/z) pairs counter-rotating phase voices.',
        transposable: true,
        channels,
        steps,
      });
    }

    const farey = (d.farey || []).slice(0, 12);
    const channels = farey.map((f, idx) => ({
      index: idx,
      label: f.label,
      freqRatio: f.justRatio,
    }));
    const steps = farey.map((f, idx) => ({
      index: idx,
      label: f.label,
      durationMult: Math.max(0.55, 1.25 / Math.sqrt(f.q)),
      voices: [
        { channel: idx, weight: 1.0, freqRatio: f.justRatio },
        { channel: 0, weight: 0.45, freqRatio: 1 },
      ],
    }));

    return normalizeSoundproofSpec({
      structureId: NUMBERS_PLUGIN_ID,
      instanceId: instance.id,
      title: instance.name,
      axisTimeLabel: 'Farey Order Scan (p/q)',
      axisPitchLabel: 'Exact Just Ratios (1 + p/q)',
      dualityTheorem: 'Reciprocal inversion p/q ↔ (q−p)/q reflects the Farey tree symmetrically across 1/2 (ratio 3/2).',
      transposable: true,
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const spec = this.toSoundproofSpec(instance);
    const d = instance?.data || {};
    let tableRows = null;
    if (d.kind === 'rationals') {
      tableRows = (d.farey || []).map((f) => ({ fraction: f.label, p: f.p, q: f.q, decimal: Number(f.value.toFixed(4)), ratio: Number(f.justRatio.toFixed(4)) }));
    } else if (d.kind === 'complex') {
      tableRows = (d.points || []).map((p) => ({ label: p.label, re: Number(p.re.toFixed(4)), im: Number(p.im.toFixed(4)), sphere_x: Number(p.sphere.x.toFixed(4)), sphere_y: Number(p.sphere.y.toFixed(4)), sphere_z: Number(p.sphere.z.toFixed(4)) }));
    } else if (d.kind === 'integers') {
      tableRows = (d.elements || []).map((e) => ({ value: e.value, residue: e.residue, isPrime: e.isPrime }));
    } else if (d.kind === 'number-line-hub') {
      tableRows = (d.ruler?.ticks || []).map((t) => ({ value: t.value, label: t.label, isInteger: t.isInteger, isPrime: t.isPrime }));
    }
    return {
      name: instance.name,
      structureId: NUMBERS_PLUGIN_ID,
      incidenceMatrix: spec.incidenceMatrix,
      rowLabels: spec.steps.map((s) => s.label),
      colLabels: spec.channels.map((c) => c.label),
      tableRows,
      payload: d,
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.kind) {
      return {
        id: `imp-num-${exchange.payload.kind}`,
        structureId: NUMBERS_PLUGIN_ID,
        presetId: null,
        name: exchange.name || 'Imported Number Structure',
        source: 'imported',
        data: exchange.payload,
      };
    }
    const nCols = exchange?.colLabels?.length || exchange?.incidenceMatrix?.[0]?.length || 5;
    return buildInstance('number-line-hub', { focusValue: String(nCols) });
  },

  deserialize(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('Empty input.');
    // Single number/complex literal -> open directly on Number Line Hub!
    if (/^[+-]?(?:\d+(?:\.\d+)?|\d+\/\d+)(?:\s*[+-]\s*\d*(?:\.\d+)?i)?$|^(pi|π|e|phi|φ)$/i.test(trimmed)) {
      return {
        format: 'Number Literal',
        instance: buildInstance('number-line-hub', { focusValue: trimmed }),
      };
    }
    const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);
    const fractions = [];
    for (const tok of tokens) {
      const m = tok.match(/^(\d+)\/(\d+)$/);
      if (m && Number(m[2]) > 0) {
        const p = Number(m[1]);
        const q = Number(m[2]);
        const g = gcd(p, q);
        fractions.push({ p: p / g, q: q / g, value: p / q, label: `${p / g}/${q / g}`, justRatio: 1 + ((p / q) % 1) });
      }
    }
    if (fractions.length >= 2) {
      fractions.sort((a, b) => a.value - b.value);
      return {
        format: 'Rational Fractions List',
        instance: {
          id: 'custom-rationals',
          structureId: NUMBERS_PLUGIN_ID,
          presetId: null,
          name: `Custom ℚ (${fractions.length} fractions)`,
          source: 'imported',
          data: { kind: 'rationals', order: Math.max(...fractions.map((f) => f.q)), farey: fractions, focus: fractions[0] },
        },
      };
    }
    throw new Error('Could not parse as Numbers structure.');
  },
};
