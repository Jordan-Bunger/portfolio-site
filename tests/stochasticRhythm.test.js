import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPEAT_DISTRIBUTIONS,
  SPACING_MODES,
  buildCurvePreviewPoints,
  computeStepTiming,
  sampleRepeatCount,
  sampleWithReplacement,
} from '../src/math/stochasticRhythm.js';

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

test('All discrete repeat-count distributions for N produce valid integers >= 1 with expected empirical means', () => {
  const rng = mulberry32(42);

  // Fixed N
  for (let i = 0; i < 20; i += 1) {
    assert.equal(sampleRepeatCount({ distType: 'fixed', fixedN: 5 }, rng), 5);
  }

  // Uniform U{2, 6} -> E[N] = 4.0
  let sumU = 0;
  const K = 1500;
  for (let i = 0; i < K; i += 1) {
    const n = sampleRepeatCount({ distType: 'uniform', uniformMin: 2, uniformMax: 6 }, rng);
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 6);
    sumU += n;
  }
  assert.ok(Math.abs(sumU / K - 4.0) < 0.2);

  // Shifted Poisson 1 + Pois(3.0) -> E[N] = 4.0
  let sumP = 0;
  for (let i = 0; i < K; i += 1) {
    const n = sampleRepeatCount({ distType: 'poisson', poissonLambda: 3.0 }, rng);
    assert.ok(Number.isInteger(n) && n >= 1);
    sumP += n;
  }
  assert.ok(Math.abs(sumP / K - 4.0) < 0.25);

  // Geometric Geom(0.5) -> E[N] = 2.0
  let sumG = 0;
  for (let i = 0; i < K; i += 1) {
    const n = sampleRepeatCount({ distType: 'geometric', geometricP: 0.5 }, rng);
    assert.ok(Number.isInteger(n) && n >= 1);
    sumG += n;
  }
  assert.ok(Math.abs(sumG / K - 2.0) < 0.2);

  // Binomial & Zipf validity
  for (const dist of REPEAT_DISTRIBUTIONS) {
    const n = sampleRepeatCount({ distType: dist.id }, rng);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= 24);
  }
});

test('Sample with replacement covers pool and allows repeated draws', () => {
  const rng = mulberry32(1337);
  const pool = ['a', 'b', 'c'];
  const counts = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 300; i += 1) {
    const item = sampleWithReplacement(pool, rng);
    counts[item] += 1;
  }
  assert.ok(counts.a > 60 && counts.b > 60 && counts.c > 60);
});

test('All rhythmic spacing modes, tempo curves, and Lissajous phase curves stay in safe musical bounds', () => {
  const rng = mulberry32(99);
  for (const mode of SPACING_MODES) {
    for (let step = 0; step < 30; step += 1) {
      const res = computeStepTiming(750, step, { spacingMode: mode.id, spacingDepth: 0.8 }, rng);
      assert.ok(res.durationMs >= 85 && res.durationMs <= 2800, `${mode.id}: duration out of bounds`);
      assert.ok(res.curvePoint && Number.isFinite(res.curvePoint.x) && Number.isFinite(res.curvePoint.y));
    }
  }

  // Accelerando must shorten intervals across its phrase; Ritardando must lengthen them
  const acc0 = computeStepTiming(800, 0, { spacingMode: 'accelerando', spacingDepth: 0.9, curveRate: 1.0 });
  const accLast = computeStepTiming(800, 12, { spacingMode: 'accelerando', spacingDepth: 0.9, curveRate: 1.0 });
  assert.ok(accLast.durationMs < acc0.durationMs, 'Accelerando must speed up');

  const rit0 = computeStepTiming(800, 0, { spacingMode: 'ritardando', spacingDepth: 0.9, curveRate: 1.0 });
  const ritLast = computeStepTiming(800, 12, { spacingMode: 'ritardando', spacingDepth: 0.9, curveRate: 1.0 });
  assert.ok(ritLast.durationMs > rit0.durationMs, 'Ritardando must slow down');

  // Lissajous preview generates 2D harmonic curve points in [-1, 1]^2
  const lissPreview = buildCurvePreviewPoints({ spacingMode: 'lissajous', lissajousA: 3, lissajousB: 2 });
  assert.equal(lissPreview.is2D, true);
  assert.ok(lissPreview.points.length > 50);
  for (const pt of lissPreview.points) {
    assert.ok(pt.x >= -1.001 && pt.x <= 1.001 && pt.y >= -1.001 && pt.y <= 1.001);
  }
});
