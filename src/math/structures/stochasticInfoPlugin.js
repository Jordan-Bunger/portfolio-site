/**
 * P8.6 Wave 2 Pure-JS Plugin: Probability, Markov Chains & Information Theory
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Implements:
 *   1. Ergodic 3-State Markov Chain & Stationary Simplex Δ² (exact stationary π, spectral gap, entropy rate)
 *   2. Absorbing Markov Chain (Gambler's Ruin, exact N = (I - Q)⁻¹, t = N·1, B = N·R)
 *   3. Bayesian Causal DAG & do(X) Interventions (exact joint enumeration, graph mutilation, causal ATE)
 *   4. Shannon Entropy, KL-Divergence & Hamming [7,4] Syndrome Cube (exact H·r mod 2 single-bit correction)
 *   5. 2D vs 3D Pólya Random Walk (seeded lattice trajectory, return count, MSD, Pólya recurrence prob)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const STOCHASTIC_INFO_PLUGIN_ID = 'stochastic-info';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

function log2Safe(x) {
  return x > 1e-15 ? Math.log2(x) : 0;
}

/**
 * Exact small linear system solver A·x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A, b) {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const a = Math.abs(M[r][col]);
      if (a > maxAbs) {
        maxAbs = a;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const diag = M[col][col];
    if (Math.abs(diag) < 1e-14) {
      return new Array(n).fill(0);
    }
    for (let j = col; j <= n; j += 1) M[col][j] /= diag;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j += 1) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Exact matrix inverse via Gauss-Jordan elimination.
 */
function invertMatrix(A) {
  const n = A.length;
  const M = A.map((row, i) => {
    const aug = new Array(n).fill(0);
    aug[i] = 1;
    return [...row, ...aug];
  });
  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const a = Math.abs(M[r][col]);
      if (a > maxAbs) {
        maxAbs = a;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const diag = M[col][col];
    for (let j = 0; j < 2 * n; j += 1) M[col][j] /= diag;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = 0; j < 2 * n; j += 1) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row.slice(n));
}

function matDet3(M) {
  return (
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
    M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
    M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
  );
}

// ============================================================================
// 1. Ergodic 3-State Markov Chain & Stationary Simplex Δ²
// ============================================================================

const SIMPLEX_CORNERS = [
  [-1.25, -0.78, 0.25], // State S0 (left-front)
  [1.25, -0.78, 0.25],  // State S1 (right-front)
  [0.0, 1.28, -0.35],   // State S2 (top-back)
];

function barycentricTo3D(probs) {
  const [p0, p1, p2] = probs;
  return [
    p0 * SIMPLEX_CORNERS[0][0] + p1 * SIMPLEX_CORNERS[1][0] + p2 * SIMPLEX_CORNERS[2][0],
    p0 * SIMPLEX_CORNERS[0][1] + p1 * SIMPLEX_CORNERS[1][1] + p2 * SIMPLEX_CORNERS[2][1],
    p0 * SIMPLEX_CORNERS[0][2] + p1 * SIMPLEX_CORNERS[1][2] + p2 * SIMPLEX_CORNERS[2][2],
  ];
}

/**
 * Builds an irreducible aperiodic 3×3 row-stochastic matrix P parameterized by `bias`,
 * solves exact stationary vector π (πP = π, Σπ_i = 1), power-iteration trajectory p_0..p_k,
 * exact spectral gap 1 - |λ₂|, and Shannon entropy rate H(X).
 */
export function solveErgodicMarkov(biasRaw = 0.55, stepsRaw = 16) {
  const bias = clampNum(biasRaw, 0.1, 0.85, 0.55);
  const steps = clampInt(stepsRaw, 0, 24, 16);

  const P = [
    [1 - bias, 0.7 * bias, 0.3 * bias],
    [0.35 - 0.15 * bias, 0.45 - 0.2 * bias, 0.2 + 0.35 * bias],
    [0.35 + 0.25 * bias, 0.35 - 0.15 * bias, 0.3 - 0.1 * bias],
  ];

  // Solve (P^T - I) π = 0 with normalization Σ π_i = 1
  const A = [
    [P[0][0] - 1, P[1][0], P[2][0]],
    [P[0][1], P[1][1] - 1, P[2][1]],
    [1, 1, 1],
  ];
  const pi = solveLinearSystem(A, [0, 0, 1]);

  // Residual ||πP - π||₂
  const piP = [0, 0, 0];
  for (let j = 0; j < 3; j += 1) {
    for (let i = 0; i < 3; i += 1) {
      piP[j] += pi[i] * P[i][j];
    }
  }
  const residualNorm = Math.hypot(piP[0] - pi[0], piP[1] - pi[1], piP[2] - pi[2]);

  // Exact non-trivial eigenvalues from λ² - (tr(P) - 1)λ + det(P) = 0
  const tr = P[0][0] + P[1][1] + P[2][2];
  const det = matDet3(P);
  const bCoeff = tr - 1;
  const disc = bCoeff * bCoeff - 4 * det;
  let lambda2Abs = 0;
  let eigenvalues = [1, 0, 0];
  if (disc >= 0) {
    const sq = Math.sqrt(disc);
    const l2 = (bCoeff + sq) / 2;
    const l3 = (bCoeff - sq) / 2;
    lambda2Abs = Math.max(Math.abs(l2), Math.abs(l3));
    eigenvalues = [1, l2, l3];
  } else {
    lambda2Abs = Math.sqrt(Math.max(0, det));
    eigenvalues = [1, bCoeff / 2, bCoeff / 2];
  }
  const spectralGap = Math.max(0, 1 - lambda2Abs);

  // Entropy rate H(X) = -Σ_i π_i Σ_j P_ij log2(P_ij)
  let entropyRate = 0;
  for (let i = 0; i < 3; i += 1) {
    let rowH = 0;
    for (let j = 0; j < 3; j += 1) {
      rowH -= P[i][j] * log2Safe(P[i][j]);
    }
    entropyRate += pi[i] * rowH;
  }

  // Power iteration trajectories from corner p_0 = [1, 0, 0]
  const trajectory = [];
  let cur = [1, 0, 0];
  for (let k = 0; k <= steps; k += 1) {
    const distToPi = Math.hypot(cur[0] - pi[0], cur[1] - pi[1], cur[2] - pi[2]);
    trajectory.push({
      step: k,
      dist: [...cur],
      pos: barycentricTo3D(cur),
      distToPi,
    });
    const next = [0, 0, 0];
    for (let j = 0; j < 3; j += 1) {
      for (let i = 0; i < 3; i += 1) {
        next[j] += cur[i] * P[i][j];
      }
    }
    cur = next;
  }

  return {
    bias,
    steps,
    stateLabels: ['S₀ (Sun)', 'S₁ (Cloud)', 'S₂ (Rain)'],
    P,
    stationary: pi,
    stationaryPos: barycentricTo3D(pi),
    simplexCorners: SIMPLEX_CORNERS,
    residualNorm,
    lambda2Abs,
    spectralGap,
    eigenvalues,
    entropyRate,
    trajectory,
    activeDist: trajectory[trajectory.length - 1].dist,
  };
}

// ============================================================================
// 2. Absorbing Markov Chain (5-State Gambler's Ruin)
// ============================================================================

/**
 * Exact 5-state Gambler's Ruin absorbing chain: states {0, 1, 2, 3, 4}
 * with 0 (Ruin) and 4 (Goal) absorbing, transient states T = {1, 2, 3}.
 * Computes fundamental matrix N = (I - Q)⁻¹, expected steps t = N·1,
 * and absorption probabilities B = N·R.
 */
export function solveAbsorbingMarkov(pWinRaw = 0.5) {
  const p = clampNum(pWinRaw, 0.2, 0.8, 0.5);
  const q = 1 - p;

  // Transient states T = [1, 2, 3], Absorbing states A = [0, 4]
  const Q = [
    [0, p, 0],
    [q, 0, p],
    [0, q, 0],
  ];
  const R = [
    [q, 0],
    [0, 0],
    [0, p],
  ];
  const IminusQ = [
    [1 - Q[0][0], -Q[0][1], -Q[0][2]],
    [-Q[1][0], 1 - Q[1][1], -Q[1][2]],
    [-Q[2][0], -Q[2][1], 1 - Q[2][2]],
  ];

  const N = invertMatrix(IminusQ);

  // Expected steps to absorption t = N · 1
  const expectedSteps = N.map((row) => row[0] + row[1] + row[2]);

  // Absorption probabilities B = N · R (3×2: [P(absorb at 0), P(absorb at 4)])
  const B = N.map((row) => [
    row[0] * R[0][0] + row[1] * R[1][0] + row[2] * R[2][0],
    row[0] * R[0][1] + row[1] * R[1][1] + row[2] * R[2][1],
  ]);

  // Full 5×5 transition matrix P in state order 0,1,2,3,4
  const P = [
    [1, 0, 0, 0, 0],
    [q, 0, p, 0, 0],
    [0, q, 0, p, 0],
    [0, 0, q, 0, p],
    [0, 0, 0, 0, 1],
  ];

  const states = [0, 1, 2, 3, 4].map((s) => {
    const isAbsorbing = s === 0 || s === 4;
    const tIdx = s - 1;
    return {
      index: s,
      label: s === 0 ? '$0 (Ruin)' : s === 4 ? '$4 (Goal)' : `$${s}`,
      isAbsorbing,
      expectedSteps: isAbsorbing ? 0 : expectedSteps[tIdx],
      probRuin: s === 0 ? 1 : s === 4 ? 0 : B[tIdx][0],
      probGoal: s === 4 ? 1 : s === 0 ? 0 : B[tIdx][1],
      pos: [(s - 2) * 0.82, isAbsorbing ? -0.35 : 0.2 + expectedSteps[tIdx] * 0.14, 0],
    };
  });

  return {
    pWin: p,
    pLose: q,
    Q,
    R,
    N,
    B,
    P,
    expectedSteps,
    states,
  };
}

// ============================================================================
// 3. Bayesian Causal DAG & do(X) Interventions
// ============================================================================

const CPT_SEASON = 0.55; // P(Z=1 [Dry])
const CPT_RAIN = [0.75, 0.15]; // P(R=1 | Z=0), P(R=1 | Z=1)
const CPT_SPRINKLER = [0.1, 0.8]; // P(S=1 | Z=0), P(S=1 | Z=1)
const CPT_WET = [
  [0.02, 0.88], // R=0: S=0, S=1
  [0.92, 0.99], // R=1: S=0, S=1
];

function enumerateCausalJoint(doMode, evidenceWet = false) {
  const rows = [];
  let zNorm = 0;
  for (let z = 0; z <= 1; z += 1) {
    const pZ = z === 1 ? CPT_SEASON : 1 - CPT_SEASON;
    for (let r = 0; r <= 1; r += 1) {
      const pR = r === 1 ? CPT_RAIN[z] : 1 - CPT_RAIN[z];
      for (let s = 0; s <= 1; s += 1) {
        let pS;
        if (doMode === 'do-sprinkler-1') {
          pS = s === 1 ? 1 : 0;
        } else if (doMode === 'do-sprinkler-0') {
          pS = s === 0 ? 1 : 0;
        } else {
          pS = s === 1 ? CPT_SPRINKLER[z] : 1 - CPT_SPRINKLER[z];
        }
        for (let w = 0; w <= 1; w += 1) {
          if (evidenceWet && w !== 1) continue;
          const pW = w === 1 ? CPT_WET[r][s] : 1 - CPT_WET[r][s];
          const prob = pZ * pR * pS * pW;
          rows.push({ z, r, s, w, prob });
          zNorm += prob;
        }
      }
    }
  }
  if (zNorm > 1e-15) {
    for (const row of rows) row.prob /= zNorm;
  }
  const marginals = { Z: 0, R: 0, S: 0, W: 0 };
  for (const row of rows) {
    if (row.z) marginals.Z += row.prob;
    if (row.r) marginals.R += row.prob;
    if (row.s) marginals.S += row.prob;
    if (row.w) marginals.W += row.prob;
  }
  return { rows, marginals, evidenceProb: zNorm };
}

/**
 * Exact full-joint Bayesian Causal DAG solver for Season (Z) -> {Rain (R), Sprinkler (S)} -> WetGrass (W).
 * Accepts doSprinkler: null/'observe' | 1/true/'do-sprinkler-1' | 0/false/'do-sprinkler-0'.
 */
export function solveBayesianCausalDAG(doSprinkler = 'observe', evidenceWet = false) {
  let intervention = 'observe';
  if (doSprinkler === 1 || doSprinkler === true || doSprinkler === 'do-sprinkler-1') {
    intervention = 'do-sprinkler-1';
  } else if (doSprinkler === 0 || doSprinkler === false || doSprinkler === 'do-sprinkler-0') {
    intervention = 'do-sprinkler-0';
  }
  const evWet = Boolean(evidenceWet);

  const active = enumerateCausalJoint(intervention, evWet);
  const obs = enumerateCausalJoint('observe', false);
  const do1 = enumerateCausalJoint('do-sprinkler-1', false);
  const do0 = enumerateCausalJoint('do-sprinkler-0', false);

  // Observational P(W=1 | S=1) and P(W=1 | S=0)
  let pWS1 = 0;
  let pS1 = 0;
  let pWS0 = 0;
  let pS0 = 0;
  for (const row of obs.rows) {
    if (row.s === 1) {
      pS1 += row.prob;
      if (row.w === 1) pWS1 += row.prob;
    } else {
      pS0 += row.prob;
      if (row.w === 1) pWS0 += row.prob;
    }
  }
  const obsDiff = pWS1 / Math.max(1e-12, pS1) - pWS0 / Math.max(1e-12, pS0);
  const pWetDo1 = do1.marginals.W;
  const pWetDo0 = do0.marginals.W;
  const ate = pWetDo1 - pWetDo0;
  const confoundingBias = obsDiff - ate;
  const isSevered = intervention !== 'observe';

  const nodes = [
    { id: 'Z', label: 'Season (Dry)', prob: active.marginals.Z, pos: [0, 1.15, 0], intervened: false, evidence: false },
    { id: 'R', label: 'Rain', prob: active.marginals.R, pos: [-1.1, 0.08, 0.15], intervened: false, evidence: false },
    { id: 'S', label: 'Sprinkler', prob: active.marginals.S, pos: [1.1, 0.08, -0.15], intervened: isSevered, evidence: false },
    { id: 'W', label: 'Wet Grass', prob: active.marginals.W, pos: [0, -1.05, 0], intervened: false, evidence: evWet },
  ];

  const edges = [
    { from: 0, to: 1, label: 'Z → R', severed: false },
    { from: 0, to: 2, label: 'Z → S', severed: isSevered },
    { from: 1, to: 3, label: 'R → W', severed: false },
    { from: 2, to: 3, label: 'S → W', severed: false },
  ];

  return {
    intervention,
    evidenceWet: evWet,
    isSevered,
    marginals: active.marginals,
    jointRows: active.rows,
    pWetDo1,
    pWetDo0,
    ate,
    obsDiff,
    confoundingBias,
    nodes,
    edges,
  };
}

// ============================================================================
// 4. Shannon Entropy, KL-Divergence & Hamming [7,4] Syndrome Cube
// ============================================================================

// Standard 3×7 parity-check matrix H where column j (1-indexed j=1..7) is the 3-bit binary of j
export const HAMMING74_H = [
  [1, 0, 1, 0, 1, 0, 1], // bit 0 (weight 1): positions 1, 3, 5, 7
  [0, 1, 1, 0, 0, 1, 1], // bit 1 (weight 2): positions 2, 3, 6, 7
  [0, 0, 0, 1, 1, 1, 1], // bit 2 (weight 4): positions 4, 5, 6, 7
];

/**
 * Encodes a 4-bit message (array of 4 bits or integer 0..15) into a 7-bit Hamming [7,4] codeword,
 * flips 1-indexed `flipBit` (1..7, or 0 for clean), computes exact syndrome s = H·r mod 2,
 * recovers the exact flipped position and corrected codeword, plus binary entropy H(p) & KL-divergence curve.
 */
export function encodeDecodeHamming74(msgBitsInput = [1, 0, 1, 1], flipBitRaw = 3) {
  let msgBits;
  let msgNibble;
  if (Array.isArray(msgBitsInput)) {
    msgBits = [0, 1, 2, 3].map((i) => (Number(msgBitsInput[i]) ? 1 : 0));
    msgNibble = (msgBits[0] << 3) | (msgBits[1] << 2) | (msgBits[2] << 1) | msgBits[3];
  } else {
    msgNibble = clampInt(msgBitsInput ?? 11, 0, 15, 11);
    msgBits = [(msgNibble >> 3) & 1, (msgNibble >> 2) & 1, (msgNibble >> 1) & 1, msgNibble & 1];
  }

  const flipBit = clampInt(flipBitRaw ?? 3, 0, 7, 3);
  const [d0, d1, d2, d3] = msgBits;

  // Data bits at 1-indexed positions 3, 5, 6, 7 (0-indexed 2, 4, 5, 6)
  // Parity bits at 1-indexed positions 1, 2, 4 (0-indexed 0, 1, 3)
  const p1 = d0 ^ d1 ^ d3;
  const p2 = d0 ^ d2 ^ d3;
  const p4 = d1 ^ d2 ^ d3;
  const codeword = [p1, p2, d0, p4, d1, d2, d3];

  const received = [...codeword];
  if (flipBit >= 1 && flipBit <= 7) {
    received[flipBit - 1] ^= 1;
  }

  // Exact 3-bit syndrome s = H · r mod 2
  const syndrome = HAMMING74_H.map((row) => {
    let acc = 0;
    for (let j = 0; j < 7; j += 1) acc ^= row[j] & received[j];
    return acc;
  });
  const syndromePos = syndrome[0] + syndrome[1] * 2 + syndrome[2] * 4;

  const corrected = [...received];
  if (syndromePos >= 1 && syndromePos <= 7) {
    corrected[syndromePos - 1] ^= 1;
  }
  const decodedMsg = [corrected[2], corrected[4], corrected[5], corrected[6]];
  const recoveredExact = codeword.every((b, idx) => b === corrected[idx]);

  // Binary entropy H(p) and KL-divergence D_KL(Bern(p) || Bern(qRef))
  const qRef = 0.25;
  const entropyCurve = [];
  for (let i = 1; i <= 19; i += 1) {
    const p = i / 20;
    const h = -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
    const kl = p * Math.log2(p / qRef) + (1 - p) * Math.log2((1 - p) / (1 - qRef));
    entropyCurve.push({ p, h, kl });
  }

  // Codeword bit entropy
  const weight = codeword.reduce((acc, b) => acc + b, 0);
  const pOne = weight / 7;
  const codewordEntropy = pOne > 0 && pOne < 1 ? -(pOne * Math.log2(pOne) + (1 - pOne) * Math.log2(1 - pOne)) : 0;

  return {
    msgNibble,
    msgBits,
    codeword,
    received,
    flipBit,
    H: HAMMING74_H,
    syndrome,
    syndromePos,
    corrected,
    decodedMsg,
    recoveredExact,
    hammingWeight: weight,
    codeRate: 4 / 7,
    minDistance: 3,
    codewordEntropy,
    qRef,
    entropyCurve,
    bitRoles: ['p₁', 'p₂', 'd₁', 'p₄', 'd₂', 'd₃', 'd₄'],
  };
}

// ============================================================================
// 5. 2D vs 3D Pólya Random Walk
// ============================================================================

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic seeded 2D or 3D integer-lattice Pólya random walk.
 * Computes full trajectory, return-to-origin count, mean-squared displacement,
 * and exact Pólya recurrence probability (1.0 in 2D vs 0.3405 in 3D).
 */
export function simulatePolyaWalk(dimInput = '3d', stepsRaw = 60) {
  const is2D = dimInput === '2d' || dimInput === 2 || dimInput === '2';
  const dim = is2D ? 2 : 3;
  const steps = clampInt(stepsRaw, 10, 200, 60);
  const rng = mulberry32(is2D ? 202602 : 202603);

  const dirs = is2D
    ? [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
      ]
    : [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];

  let x = 0;
  let y = 0;
  let z = 0;
  const points = [[0, 0, 0]];
  const visited = new Set(['0,0,0']);
  let returnsToOrigin = 0;
  let sumR2 = 0;
  let maxCoord = 1;

  for (let t = 1; t <= steps; t += 1) {
    const d = dirs[Math.floor(rng() * dirs.length)];
    x += d[0];
    y += d[1];
    z += d[2];
    points.push([x, y, z]);
    visited.add(`${x},${y},${z}`);
    if (x === 0 && y === 0 && z === 0) returnsToOrigin += 1;
    const r2 = x * x + y * y + z * z;
    sumR2 += r2;
    maxCoord = Math.max(maxCoord, Math.abs(x), Math.abs(y), Math.abs(z));
  }

  const finalPoint = points[points.length - 1];
  const finalDist = Math.hypot(finalPoint[0], finalPoint[1], finalPoint[2]);
  const meanSquaredDisplacement = sumR2 / Math.max(1, steps);
  const polyaReturnProb = is2D ? 1.0 : 0.3405;

  // Normalized 3D coordinates for clean viewport framing
  const normScale = 1.45 / Math.max(2, maxCoord);
  const renderPoints = points.map(([px, py, pz]) => [px * normScale, py * normScale, pz * normScale]);

  return {
    dim,
    walkDim: is2D ? '2d' : '3d',
    steps,
    points,
    renderPoints,
    normScale,
    returnsToOrigin,
    distinctSites: visited.size,
    finalPoint,
    finalDist,
    meanSquaredDisplacement,
    polyaReturnProb,
    isRecurrent: is2D,
  };
}

// ============================================================================
// Preset Builder & Plugin Contract
// ============================================================================

function buildStochasticInstance(presetId, params = {}) {
  if (presetId === 'markov-absorbing') {
    const pWin = clampNum(params.pWin ?? 0.5, 0.2, 0.8, 0.5);
    const model = solveAbsorbingMarkov(pWin);
    return {
      id: `${STOCHASTIC_INFO_PLUGIN_ID}-absorbing-${Math.round(pWin * 100)}`,
      structureId: STOCHASTIC_INFO_PLUGIN_ID,
      presetId: 'markov-absorbing',
      name: `Gambler's Ruin Absorbing Chain (p = ${pWin.toFixed(2)})`,
      source: 'preset',
      data: { mode: 'absorbing', ...model },
      meta: {},
    };
  }

  if (presetId === 'bayesian-causal-dag') {
    const intervention = params.intervention || 'observe';
    const evidenceWet = Boolean(params.evidenceWet);
    const model = solveBayesianCausalDAG(intervention, evidenceWet);
    const labelMap = {
      observe: 'Observational P(Z,R,S,W)',
      'do-sprinkler-1': 'Causal Intervention do(Sprinkler = 1)',
      'do-sprinkler-0': 'Causal Intervention do(Sprinkler = 0)',
    };
    return {
      id: `${STOCHASTIC_INFO_PLUGIN_ID}-causal-${intervention}-${evidenceWet ? 1 : 0}`,
      structureId: STOCHASTIC_INFO_PLUGIN_ID,
      presetId: 'bayesian-causal-dag',
      name: labelMap[model.intervention] || 'Bayesian Causal DAG',
      source: 'preset',
      data: { mode: 'causal', ...model },
      meta: {},
    };
  }

  if (presetId === 'shannon-kl-hamming') {
    const flipBit = clampInt(params.flipBit ?? 3, 0, 7, 3);
    const msgNibble = clampInt(params.msgNibble ?? 11, 0, 15, 11);
    const model = encodeDecodeHamming74(msgNibble, flipBit);
    return {
      id: `${STOCHASTIC_INFO_PLUGIN_ID}-hamming-${msgNibble}-f${flipBit}`,
      structureId: STOCHASTIC_INFO_PLUGIN_ID,
      presetId: 'shannon-kl-hamming',
      name: `Hamming [7,4] Syndrome Cube (msg=${model.msgBits.join('')}, flip=${flipBit})`,
      source: 'preset',
      data: { mode: 'hamming', ...model },
      meta: {},
    };
  }

  if (presetId === 'random-walk-polya') {
    const walkDim = params.walkDim === '2d' ? '2d' : '3d';
    const walkSteps = clampInt(params.walkSteps ?? 60, 20, 120, 60);
    const model = simulatePolyaWalk(walkDim, walkSteps);
    return {
      id: `${STOCHASTIC_INFO_PLUGIN_ID}-polya-${walkDim}-${walkSteps}`,
      structureId: STOCHASTIC_INFO_PLUGIN_ID,
      presetId: 'random-walk-polya',
      name: `Pólya ${walkDim.toUpperCase()} Random Walk (${walkSteps} steps)`,
      source: 'preset',
      data: { mode: 'polya', ...model },
      meta: {},
    };
  }

  // Default: markov-simplex
  const bias = clampNum(params.bias ?? 0.55, 0.1, 0.85, 0.55);
  const iterStep = clampInt(params.iterStep ?? 16, 0, 24, 16);
  const model = solveErgodicMarkov(bias, iterStep);
  return {
    id: `${STOCHASTIC_INFO_PLUGIN_ID}-simplex-${Math.round(bias * 100)}-k${iterStep}`,
    structureId: STOCHASTIC_INFO_PLUGIN_ID,
    presetId: 'markov-simplex',
    name: `Ergodic Markov Simplex Δ² (bias = ${bias.toFixed(2)})`,
    source: 'preset',
    data: { mode: 'simplex', ...model },
    meta: {},
  };
}

export const stochasticInfoPlugin = {
  id: STOCHASTIC_INFO_PLUGIN_ID,
  name: 'Probability, Markov Chains & Information Theory',
  shortName: 'Markov & Info',
  category: 'stochastic-emergence',
  phase: 'P8.6',
  version: '1.0.0',
  status: 'live',
  accent: '#10b981',
  symbol: 'ℙ',
  summary:
    'Markov stationary simplex Δ², Bayesian causal do-calculus, Shannon entropy, Hamming [7,4] codes & Pólya random walks.',

  presets: [
    {
      id: 'markov-simplex',
      name: 'Ergodic 3-State Markov Simplex Δ²',
      description: 'Row-stochastic chain P, exact stationary π, spectral gap 1 - |λ₂|, and power-iteration trajectory.',
    },
    {
      id: 'markov-absorbing',
      name: 'Absorbing Chain (Gambler’s Ruin)',
      description: '5-state ruin/goal ladder with fundamental matrix N = (I - Q)⁻¹, t = N·1 & B = N·R.',
    },
    {
      id: 'bayesian-causal-dag',
      name: 'Bayesian Causal DAG & do(X)',
      description: 'Season → {Rain, Sprinkler} → WetGrass with graph mutilation & exact causal ATE.',
    },
    {
      id: 'shannon-kl-hamming',
      name: 'Shannon Entropy, KL & Hamming [7,4]',
      description: 'Exact parity-check syndrome H·r mod 2 single-bit recovery + binary entropy & KL curves.',
    },
    {
      id: 'random-walk-polya',
      name: '2D vs 3D Pólya Random Walk',
      description: 'Recurrent 2D (p = 1.0) vs transient 3D (p ≈ 0.3405) lattice random walks.',
    },
  ],

  paramSchema: [
    {
      id: 'bias',
      label: 'Markov Drift Bias',
      type: 'range',
      min: 0.1,
      max: 0.85,
      step: 0.05,
      defaultValue: 0.55,
      half: true,
    },
    {
      id: 'iterStep',
      label: 'Power Iteration Step k',
      type: 'range',
      min: 0,
      max: 24,
      step: 1,
      defaultValue: 16,
      half: true,
    },
    {
      id: 'pWin',
      label: 'Gambler Win Prob p',
      type: 'range',
      min: 0.2,
      max: 0.8,
      step: 0.05,
      defaultValue: 0.5,
      half: true,
    },
    {
      id: 'intervention',
      label: 'Causal do(Sprinkler)',
      type: 'select',
      defaultValue: 'observe',
      options: [
        { value: 'observe', label: 'Observe (No do)' },
        { value: 'do-sprinkler-1', label: 'do(Sprinkler = 1)' },
        { value: 'do-sprinkler-0', label: 'do(Sprinkler = 0)' },
      ],
    },
    {
      id: 'evidenceWet',
      label: 'Condition on WetGrass = 1',
      type: 'toggle',
      defaultValue: false,
    },
    {
      id: 'flipBit',
      label: 'Hamming Channel Flip Bit',
      type: 'range',
      min: 0,
      max: 7,
      step: 1,
      defaultValue: 3,
      half: true,
    },
    {
      id: 'msgNibble',
      label: 'Hamming 4-Bit Message',
      type: 'range',
      min: 0,
      max: 15,
      step: 1,
      defaultValue: 11,
      half: true,
    },
    {
      id: 'walkDim',
      label: 'Pólya Lattice Dimension',
      type: 'select',
      defaultValue: '3d',
      options: [
        { value: '2d', label: '2D Recurrent (p = 1.0)' },
        { value: '3d', label: '3D Transient (p ≈ 0.3405)' },
      ],
      half: true,
    },
    {
      id: 'walkSteps',
      label: 'Pólya Walk Steps',
      type: 'range',
      min: 20,
      max: 120,
      step: 10,
      defaultValue: 60,
      half: true,
    },
  ],

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Transition / Probability CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('markov-simplex', params);
  },

  getPreset(presetId, params = {}) {
    return buildStochasticInstance(presetId || 'markov-simplex', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No stochastic data', items: [] };

    if (d.mode === 'simplex') {
      const piStr = `(${d.stationary.map((x) => x.toFixed(3)).join(', ')})`;
      return {
        summary: `π = ${piStr} · gap = ${d.spectralGap.toFixed(3)} · H = ${d.entropyRate.toFixed(3)} bits`,
        items: [
          {
            key: 'stationary',
            label: 'Stationary Vector π',
            value: piStr,
            badge: `‖πP - π‖ = ${d.residualNorm.toExponential(1)}`,
            tone: d.residualNorm < 1e-6 ? 'good' : 'warn',
          },
          {
            key: 'spectralGap',
            label: 'Spectral Gap 1 - |λ₂|',
            value: d.spectralGap.toFixed(4),
            badge: `|λ₂| = ${d.lambda2Abs.toFixed(4)}`,
            tone: 'info',
          },
          {
            key: 'entropyRate',
            label: 'Entropy Rate H(X)',
            value: `${d.entropyRate.toFixed(4)} bits/step`,
            badge: 'Shannon–McMillan–Breiman',
          },
          {
            key: 'mixing',
            label: `Step p_${d.steps} Distance to π`,
            value: d.trajectory[d.trajectory.length - 1].distToPi.toExponential(2),
            badge: 'Exponential convergence',
          },
        ],
      };
    }

    if (d.mode === 'absorbing') {
      const tStr = `[${d.expectedSteps.map((x) => x.toFixed(2)).join(', ')}]`;
      return {
        summary: `p=${d.pWin.toFixed(2)} · E[steps]=${tStr} · P(Goal|$2)=${(d.B[1][1] * 100).toFixed(1)}%`,
        items: [
          {
            key: 'expectedSteps',
            label: 'Expected Steps t = N·1',
            value: tStr,
            badge: 'From states $1, $2, $3',
            tone: 'info',
          },
          {
            key: 'probGoal',
            label: 'P(Reach $4 | Start $2)',
            value: `${(d.B[1][1] * 100).toFixed(2)}%`,
            badge: `P(Ruin) = ${(d.B[1][0] * 100).toFixed(2)}%`,
            tone: d.B[1][1] >= 0.5 ? 'good' : 'warn',
          },
          {
            key: 'fundamentalDiag',
            label: 'Fundamental Trace tr(N)',
            value: (d.N[0][0] + d.N[1][1] + d.N[2][2]).toFixed(3),
            badge: 'N = (I - Q)⁻¹ exact',
          },
          {
            key: 'absorbingCount',
            label: 'State Partition',
            value: '2 Absorbing / 3 Transient',
            badge: 'A={0,4}, T={1,2,3}',
          },
        ],
      };
    }

    if (d.mode === 'causal') {
      return {
        summary: `ATE = ${(d.ate >= 0 ? '+' : '') + d.ate.toFixed(3)} · P(Wet) = ${d.marginals.W.toFixed(3)}`,
        items: [
          {
            key: 'ate',
            label: 'Causal ATE P(W|do(1)) - P(W|do(0))',
            value: `${d.ate >= 0 ? '+' : ''}${d.ate.toFixed(4)}`,
            badge: `do(1)=${d.pWetDo1.toFixed(3)} vs do(0)=${d.pWetDo0.toFixed(3)}`,
            tone: 'good',
          },
          {
            key: 'confounding',
            label: 'Observational Diff vs Causal ATE',
            value: `${d.obsDiff >= 0 ? '+' : ''}${d.obsDiff.toFixed(4)}`,
            badge: `Confounding bias ${d.confoundingBias.toFixed(3)}`,
            tone: Math.abs(d.confoundingBias) > 0.05 ? 'warn' : 'neutral',
          },
          {
            key: 'graphMutilation',
            label: 'Graph Surgery (do-Calculus)',
            value: d.isSevered ? 'Edge Z → S Severed' : 'Intact DAG (Observe)',
            badge: d.evidenceWet ? 'Conditioned on W=1' : 'Prior / Interventional',
            tone: d.isSevered ? 'accent' : 'info',
          },
          {
            key: 'marginals',
            label: 'Active Marginals (Z, R, S, W)',
            value: `${d.marginals.Z.toFixed(2)}, ${d.marginals.R.toFixed(2)}, ${d.marginals.S.toFixed(2)}, ${d.marginals.W.toFixed(2)}`,
            badge: 'Exact 16-state joint sum',
          },
        ],
      };
    }

    if (d.mode === 'hamming') {
      return {
        summary: `code=${d.codeword.join('')} · syn=${d.syndrome.join('')} (bit ${d.syndromePos}) · d_min=3`,
        items: [
          {
            key: 'syndrome',
            label: 'Syndrome s = H·r mod 2',
            value: `[${d.syndrome.join('')}] → Bit ${d.syndromePos}`,
            badge: d.syndromePos === 0 ? 'Zero error (clean)' : `Located exact bit #${d.syndromePos}`,
            tone: d.recoveredExact ? 'good' : 'warn',
          },
          {
            key: 'codeword',
            label: 'Encoded → Corrected [7,4]',
            value: `${d.codeword.join('')} → ${d.corrected.join('')}`,
            badge: d.recoveredExact ? '100% single-error recovery' : 'Unrecovered',
            tone: d.recoveredExact ? 'good' : 'warn',
          },
          {
            key: 'rateDist',
            label: 'Code Rate & Min Distance',
            value: `R = 4/7 (${(d.codeRate * 100).toFixed(1)}%) · d = 3`,
            badge: 'Perfect 1-error correcting',
            tone: 'info',
          },
          {
            key: 'entropy',
            label: 'Codeword Binary Entropy H(p)',
            value: `${d.codewordEntropy.toFixed(3)} bits`,
            badge: `Weight w = ${d.hammingWeight}/7`,
          },
        ],
      };
    }

    return {
      summary: `${d.walkDim.toUpperCase()} Walk · ${d.steps} steps · Returns=${d.returnsToOrigin} · P_ret=${d.polyaReturnProb}`,
      items: [
        {
          key: 'polyaProb',
          label: 'Pólya Return Probability',
          value: d.isRecurrent ? '1.0000 (Recurrent)' : '0.3405 (Transient)',
          badge: d.isRecurrent ? '2D always returns a.s.' : '3D escapes with prob 0.6595',
          tone: d.isRecurrent ? 'good' : 'accent',
        },
        {
          key: 'returns',
          label: 'Origin Returns Observed',
          value: String(d.returnsToOrigin),
          badge: `${d.distinctSites} distinct lattice sites`,
        },
        {
          key: 'msd',
          label: 'Mean Squared Displacement',
          value: d.meanSquaredDisplacement.toFixed(2),
          badge: `Final |r| = ${d.finalDist.toFixed(2)}`,
          tone: 'info',
        },
        {
          key: 'endpoint',
          label: 'Terminal Lattice Site',
          value: `(${d.finalPoint.join(', ')})`,
          badge: `${d.steps} unit lattice steps`,
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'simplex') {
      const channels = d.stateLabels.map((lbl, idx) => ({
        index: idx,
        label: lbl,
        pitchIndex: idx * 2,
      }));
      const sampleSteps = d.trajectory.slice(0, 12);
      const steps = sampleSteps.map((pt, idx) => ({
        index: idx,
        label: `k=${pt.step}`,
        durationMult: 1,
        voices: pt.dist
          .map((prob, ch) => ({ channel: ch, weight: Math.max(0.15, prob * 1.4), label: `p=${prob.toFixed(2)}` }))
          .filter((v) => v.weight > 0.2),
      }));
      return normalizeSoundproofSpec({
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Stationary Soundproof`,
        axisTimeLabel: 'Power Iteration Step k',
        axisPitchLabel: 'Markov States {S₀, S₁, S₂}',
        dualityTheorem: '90° transpose swaps temporal mixing trajectories with state-occupancy harmonic profiles (P ↔ Pᵀ).',
        channels,
        steps,
      });
    }

    if (d?.mode === 'absorbing') {
      const channels = d.states.map((s) => ({ index: s.index, label: s.label, pitchIndex: s.index }));
      const steps = d.P.map((row, r) => ({
        index: r,
        label: d.states[r].label,
        durationMult: d.states[r].isAbsorbing ? 1.3 : 0.9,
        voices: row
          .map((prob, c) => (prob > 0 ? { channel: c, weight: Math.max(0.3, prob * 1.2) } : null))
          .filter(Boolean),
      }));
      return normalizeSoundproofSpec({
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Transition Soundproof`,
        axisTimeLabel: 'Origin State',
        axisPitchLabel: 'Destination State',
        dualityTheorem: '90° transpose reverses forward transition probabilities into backward hitting-time equations.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'causal') {
      const channels = d.nodes.map((n, i) => ({ index: i, label: n.id, pitchIndex: i * 2 }));
      const activeRows = d.jointRows.filter((r) => r.prob > 0.02).slice(0, 10);
      const steps =
        activeRows.length > 0
          ? activeRows.map((row, idx) => {
              const bits = [row.z, row.r, row.s, row.w];
              const voices = bits
                .map((b, ch) => (b ? { channel: ch, weight: Math.min(1.5, 0.4 + row.prob * 3.2) } : null))
                .filter(Boolean);
              if (voices.length === 0) voices.push({ channel: 0, weight: 0.35 });
              return { index: idx, label: `${row.z}${row.r}${row.s}${row.w}`, durationMult: 1, voices };
            })
          : [{ index: 0, label: '0000', durationMult: 1, voices: [{ channel: 0, weight: 0.6 }] }];
      return normalizeSoundproofSpec({
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Causal Joint Soundproof`,
        axisTimeLabel: 'High-Probability Worlds',
        axisPitchLabel: 'Causal Nodes (Z, R, S, W)',
        dualityTheorem: '90° transpose contrasts observational worlds against interventional do(S) marginals.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'hamming') {
      const channels = d.bitRoles.map((lbl, i) => ({ index: i, label: `${lbl}(#${i + 1})`, pitchIndex: i }));
      const steps = [
        {
          index: 0,
          label: 'Codeword',
          durationMult: 1,
          voices: d.codeword.map((b, i) => (b ? { channel: i, weight: 1.0 } : null)).filter(Boolean),
        },
        {
          index: 1,
          label: 'Received',
          durationMult: 1,
          voices: d.received.map((b, i) => (b ? { channel: i, weight: i + 1 === d.flipBit ? 1.4 : 0.85 } : null)).filter(Boolean),
        },
        ...d.H.map((row, r) => ({
          index: r + 2,
          label: `Parity H${r + 1}`,
          durationMult: 0.9,
          voices: row.map((b, i) => (b ? { channel: i, weight: d.syndrome[r] ? 1.25 : 0.65 } : null)).filter(Boolean),
        })),
        {
          index: 5,
          label: 'Corrected',
          durationMult: 1.2,
          voices: d.corrected.map((b, i) => (b ? { channel: i, weight: 1.05 } : null)).filter(Boolean),
        },
      ].map((s) => (s.voices.length > 0 ? s : { ...s, voices: [{ channel: 0, weight: 0.35 }] }));
      return normalizeSoundproofSpec({
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Parity-Check Soundproof`,
        axisTimeLabel: 'Encode / Check / Correct',
        axisPitchLabel: '7-Bit Codeword Channels',
        dualityTheorem: '90° transpose swaps generator matrix G codewords with dual parity-check matrix H syndromes (G·Hᵀ = 0).',
        channels,
        steps,
      });
    }

    // Pólya walk
    const channels = [
      { index: 0, label: '+X', pitchIndex: 0 },
      { index: 1, label: '-X', pitchIndex: 1 },
      { index: 2, label: '+Y', pitchIndex: 3 },
      { index: 3, label: '-Y', pitchIndex: 4 },
      { index: 4, label: '+Z', pitchIndex: 6 },
      { index: 5, label: '-Z', pitchIndex: 7 },
    ];
    const pts = d?.points || [[0, 0, 0]];
    const stride = Math.max(1, Math.floor((pts.length - 1) / 14));
    const steps = [];
    for (let i = 1; i < pts.length && steps.length < 14; i += stride) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dy = pts[i][1] - pts[i - 1][1];
      const dz = pts[i][2] - pts[i - 1][2];
      let ch = 0;
      if (dx > 0) ch = 0;
      else if (dx < 0) ch = 1;
      else if (dy > 0) ch = 2;
      else if (dy < 0) ch = 3;
      else if (dz > 0) ch = 4;
      else ch = 5;
      steps.push({ index: steps.length, label: `t=${i}`, durationMult: 0.85, voices: [{ channel: ch, weight: 1.0 }] });
    }
    return normalizeSoundproofSpec({
      structureId: STOCHASTIC_INFO_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Lattice Walk Soundproof`,
      axisTimeLabel: 'Walk Steps t',
      axisPitchLabel: 'Cardinal Lattice Directions',
      dualityTheorem: '90° transpose projects random-walk step paths onto directional recurrence histograms.',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (d?.mode === 'simplex') {
      const inc = d.P.map((row) => row.map((v) => (v >= 0.25 ? 1 : 0)));
      return {
        name: instance.name,
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: d.P,
        rowLabels: d.stateLabels,
        colLabels: d.stateLabels,
        tableRows: d.P.map((row, i) => ({
          state: d.stateLabels[i],
          p0: Number(row[0].toFixed(4)),
          p1: Number(row[1].toFixed(4)),
          p2: Number(row[2].toFixed(4)),
          stationary: Number(d.stationary[i].toFixed(4)),
        })),
        payload: { presetId: instance.presetId, bias: d.bias, steps: d.steps },
      };
    }
    if (d?.mode === 'absorbing') {
      const inc = d.P.map((row) => row.map((v) => (v > 0 ? 1 : 0)));
      const labels = d.states.map((s) => s.label);
      return {
        name: instance.name,
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: d.P,
        rowLabels: labels,
        colLabels: labels,
        tableRows: d.states.map((s) => ({
          state: s.label,
          expectedSteps: Number(s.expectedSteps.toFixed(3)),
          probRuin: Number(s.probRuin.toFixed(4)),
          probGoal: Number(s.probGoal.toFixed(4)),
        })),
        payload: { presetId: instance.presetId, pWin: d.pWin },
      };
    }
    if (d?.mode === 'hamming') {
      return {
        name: instance.name,
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        incidenceMatrix: d.H,
        rowLabels: ['H₁', 'H₂', 'H₃'],
        colLabels: d.bitRoles,
        tableRows: d.bitRoles.map((r, i) => ({
          bit: i + 1,
          role: r,
          codeword: d.codeword[i],
          received: d.received[i],
          corrected: d.corrected[i],
        })),
        payload: { presetId: instance.presetId, msgNibble: d.msgNibble, flipBit: d.flipBit },
      };
    }
    if (d?.mode === 'causal') {
      const n = d.nodes.length;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      for (const e of d.edges) {
        if (!e.severed) adj[e.from][e.to] = 1;
      }
      const labels = d.nodes.map((nd) => nd.id);
      return {
        name: instance.name,
        structureId: STOCHASTIC_INFO_PLUGIN_ID,
        incidenceMatrix: adj,
        adjacencyMatrix: adj,
        rowLabels: labels,
        colLabels: labels,
        tableRows: d.nodes.map((nd) => ({ node: nd.label, marginal: Number(nd.prob.toFixed(4)) })),
        payload: { presetId: instance.presetId, intervention: d.intervention, evidenceWet: d.evidenceWet },
      };
    }
    const pts = d?.points || [[0, 0, 0]];
    const inc = pts.slice(0, 12).map(([x, y, z]) => [x >= 0 ? 1 : 0, y >= 0 ? 1 : 0, z >= 0 ? 1 : 0]);
    return {
      name: instance.name,
      structureId: STOCHASTIC_INFO_PLUGIN_ID,
      incidenceMatrix: inc,
      rowLabels: inc.map((_, i) => `t${i}`),
      colLabels: ['+X', '+Y', '+Z'],
      tableRows: pts.slice(0, 20).map(([x, y, z], t) => ({ t, x, y, z })),
      payload: { presetId: instance.presetId, walkDim: d?.walkDim || '3d', walkSteps: d?.steps || 60 },
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.presetId) {
      return buildStochasticInstance(exchange.payload.presetId, exchange.payload);
    }
    // Derive Markov drift bias from density of incoming matrix
    const mat = Array.isArray(exchange?.adjacencyMatrix)
      ? exchange.adjacencyMatrix
      : Array.isArray(exchange?.incidenceMatrix)
      ? exchange.incidenceMatrix
      : [];
    let ones = 0;
    let total = 0;
    for (const row of mat) {
      if (!Array.isArray(row)) continue;
      for (const v of row) {
        if (Number(v) > 0) ones += 1;
        total += 1;
      }
    }
    const density = total > 0 ? ones / total : 0.55;
    const bias = clampNum(0.15 + density * 0.65, 0.1, 0.85, 0.55);
    const inst = buildStochasticInstance('markov-simplex', { bias, iterStep: 16 });
    return {
      ...inst,
      name: `${exchange?.name || 'Converted'} · Markov Simplex Δ²`,
      source: 'converted',
    };
  },
};
