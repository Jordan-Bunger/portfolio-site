/**
 * P8.6 Wave 2 Pure-JS Plugin (Pack 9): Elliptic Curves & Euclidean Point Lattices
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Presets:
 *   1. ec-real-chord       — Real Elliptic Curve y² = x³ + ax + b Chord-and-Tangent Addition
 *   2. ec-finite-fp        — Finite-Field Elliptic Curve E(𝔽_p), Hasse Bound & Discrete Log Orbit
 *   3. lattice-lll-2d      — 2D Euclidean Point Lattice, Gauss/LLL Reduction & Voronoi Cell
 *   4. lattice-3d-bravais  — 3D Bravais Crystal Lattices (SC, BCC, FCC, HCP) & Packing Density
 *   5. penrose-cut-project — 5D → 2D Quasicrystal Cut-and-Project (ℤ⁵ → ℝ²)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const CRYPTO_LATTICES_PLUGIN_ID = 'crypto-lattices';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

// ============================================================================
// 1. Real Elliptic Curve y² = x³ + a x + b & Exact Chord-and-Tangent Addition
// ============================================================================

function evalCubic(a, b, x) {
  return x * x * x + a * x + b;
}

function findNearestValidX(a, b, targetX) {
  if (evalCubic(a, b, targetX) >= 0.04) return targetX;
  for (let delta = 0.05; delta <= 4.0; delta += 0.05) {
    if (evalCubic(a, b, targetX + delta) >= 0.04) return targetX + delta;
    if (evalCubic(a, b, targetX - delta) >= 0.04) return targetX - delta;
  }
  return 1.2;
}

export function evalRealEllipticAddition(aRaw = -2, bRaw = 2, xPRaw = -1.0, xQRaw = null) {
  const a = clampNum(aRaw, -3, 1, -2);
  const b = clampNum(bRaw, 0.5, 3, 2);
  const discriminant = -16 * (4 * a * a * a + 27 * b * b);
  const nonSingular = Math.abs(discriminant) > 1e-6;

  const xP = findNearestValidX(a, b, clampNum(xPRaw, -2.2, 2.2, -1.0));
  const yP = Math.sqrt(Math.max(0, evalCubic(a, b, xP)));

  let xQ;
  if (xQRaw !== null && xQRaw !== undefined && Number.isFinite(Number(xQRaw))) {
    xQ = findNearestValidX(a, b, Number(xQRaw));
  } else {
    // Pick a clean companion point Q so secant slope stays gentle and R stays well-framed
    const candidate = xP + 1.15;
    xQ = findNearestValidX(a, b, candidate > 1.85 ? xP - 1.15 : candidate);
    if (Math.abs(xQ - xP) < 0.25) xQ = findNearestValidX(a, b, xP + 0.9);
  }
  const yQ = Math.sqrt(Math.max(0, evalCubic(a, b, xQ)));

  const isDoubling = Math.abs(xQ - xP) < 1e-6;
  const lambda = isDoubling
    ? (3 * xP * xP + a) / Math.max(1e-6, 2 * yP)
    : (yQ - yP) / (xQ - xP);

  const xR = lambda * lambda - xP - xQ;
  const yNegR = yP + lambda * (xR - xP); // Third collinear intersection -R
  const yR = -yNegR; // Vertical reflection R = P + Q

  const curveResidual = Math.abs(yR * yR - evalCubic(a, b, xR));
  const onCurveVerified = curveResidual < 1e-6;

  // Sample continuous connected curve branches across x ∈ [-2.4, 2.4]
  const xMin = -2.4;
  const xMax = Math.max(2.35, Math.min(3.0, Math.abs(xR) + 0.45));
  const numSteps = 220;
  const upperBranches = [];
  const lowerBranches = [];
  let curUpper = [];
  let curLower = [];

  for (let i = 0; i <= numSteps; i += 1) {
    const x = xMin + (i / numSteps) * (xMax - xMin);
    const val = evalCubic(a, b, x);
    if (val >= 0) {
      const y = Math.sqrt(val);
      if (y <= 3.6) {
        curUpper.push([x, y]);
        curLower.push([x, -y]);
      } else {
        if (curUpper.length > 1) {
          upperBranches.push(curUpper);
          lowerBranches.push(curLower);
        }
        curUpper = [];
        curLower = [];
      }
    } else if (curUpper.length > 1) {
      upperBranches.push(curUpper);
      lowerBranches.push(curLower);
      curUpper = [];
      curLower = [];
    }
  }
  if (curUpper.length > 1) {
    upperBranches.push(curUpper);
    lowerBranches.push(curLower);
  }

  return {
    mode: 'ec-real-chord',
    title: `Real Elliptic Curve y² = x³ ${a >= 0 ? '+' : '−'} ${Math.abs(a)}x + ${b}`,
    formula: `y² = x³ ${a >= 0 ? '+' : '−'} ${Math.abs(a)}x + ${b}`,
    a,
    b,
    discriminant: round4(discriminant),
    nonSingular,
    isDoubling,
    slope: round4(lambda),
    P: { x: round4(xP), y: round4(yP), exact: [xP, yP] },
    Q: { x: round4(xQ), y: round4(yQ), exact: [xQ, yQ] },
    negR: { x: round4(xR), y: round4(yNegR), exact: [xR, yNegR] },
    R: { x: round4(xR), y: round4(yR), exact: [xR, yR] },
    curveResidual,
    onCurveVerified,
    upperBranches,
    lowerBranches,
  };
}

// ============================================================================
// 2. Finite-Field Elliptic Curve E(𝔽_p), Hasse Bound & Cyclic Orbit k·G
// ============================================================================

function mod(n, p) {
  return ((n % p) + p) % p;
}

function modInv(n, p) {
  const a0 = mod(n, p);
  if (a0 === 0) return null;
  let t = 0;
  let newT = 1;
  let r = p;
  let newR = a0;
  while (newR !== 0) {
    const q = Math.floor(r / newR);
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r > 1) return null;
  return mod(t, p);
}

function ecAddFp(P, Q, a, p) {
  if (!P) return Q;
  if (!Q) return P;
  const [x1, y1] = P;
  const [x2, y2] = Q;
  if (x1 === x2 && mod(y1 + y2, p) === 0) return null; // Point at infinity O

  let lambda;
  if (x1 === x2 && y1 === y2) {
    const denom = modInv(2 * y1, p);
    if (denom === null) return null;
    lambda = mod((3 * x1 * x1 + a) * denom, p);
  } else {
    const denom = modInv(x2 - x1, p);
    if (denom === null) return null;
    lambda = mod((y2 - y1) * denom, p);
  }
  const x3 = mod(lambda * lambda - x1 - x2, p);
  const y3 = mod(lambda * (x1 - x3) - y1, p);
  return [x3, y3];
}

export function buildFiniteEllipticCurve(pRaw = 17, a = 2, b = 2) {
  const allowed = [11, 13, 17, 23];
  const parsed = Number(pRaw);
  const p = allowed.includes(parsed) ? parsed : 17;

  const discModP = mod(-16 * (4 * a * a * a + 27 * b * b), p);
  const nonSingular = discModP !== 0;

  // Enumerate all affine rational points (x, y) ∈ 𝔽_p²
  const affinePoints = [];
  const pointSet = new Set();
  for (let x = 0; x < p; x += 1) {
    const rhs = mod(x * x * x + a * x + b, p);
    for (let y = 0; y < p; y += 1) {
      if (mod(y * y, p) === rhs) {
        affinePoints.push([x, y]);
        pointSet.add(`${x},${y}`);
      }
    }
  }

  const order = affinePoints.length + 1; // +1 for identity point at infinity O
  const hasseDelta = Math.abs(order - (p + 1));
  const hasseLimit = 2 * Math.sqrt(p);
  const hasseBoundVerified = hasseDelta <= hasseLimit + 1e-9;

  // Exhaustive group-law closure check over all affine pairs
  let closureVerified = true;
  for (let i = 0; i < affinePoints.length && closureVerified; i += 1) {
    for (let j = 0; j < affinePoints.length; j += 1) {
      const sum = ecAddFp(affinePoints[i], affinePoints[j], a, p);
      if (sum !== null && !pointSet.has(`${sum[0]},${sum[1]}`)) {
        closureVerified = false;
        break;
      }
    }
  }

  // Pick a generator G with maximal cyclic subgroup order
  let bestG = affinePoints[0] || [0, 0];
  let bestOrbit = [];
  for (const cand of affinePoints) {
    const orbit = [];
    let cur = cand;
    for (let k = 1; k <= order; k += 1) {
      if (!cur) break;
      orbit.push({ k, point: cur });
      cur = ecAddFp(cur, cand, a, p);
    }
    if (orbit.length > bestOrbit.length) {
      bestG = cand;
      bestOrbit = orbit;
    }
    if (bestOrbit.length === order - 1) break; // Full cyclic generator found!
  }

  return {
    mode: 'ec-finite-fp',
    title: `Finite-Field Elliptic Curve E(𝔽_${p}): y² ≡ x³ + ${a}x + ${b}`,
    formula: `y² ≡ x³ + ${a}x + ${b} (mod ${p})`,
    p,
    a,
    b,
    discModP,
    nonSingular,
    affinePoints,
    order,
    hasseDelta,
    hasseLimit: round4(hasseLimit),
    hasseBoundVerified,
    closureVerified,
    generator: bestG,
    generatorOrder: bestOrbit.length + 1,
    orbit: bestOrbit,
  };
}

// ============================================================================
// 3. 2D Euclidean Point Lattice, Exact Gauss/LLL Reduction & Voronoi Cell
// ============================================================================

function dot2(u, v) {
  return u[0] * v[0] + u[1] * v[1];
}

function norm2(u) {
  return Math.hypot(u[0], u[1]);
}

function det2(u, v) {
  return Math.abs(u[0] * v[1] - u[1] * v[0]);
}

// Clip a 2D convex polygon against half-plane a*x + b*y <= c
function clipPolygonHalfPlane(poly, a, b, c) {
  const out = [];
  const n = poly.length;
  if (n === 0) return out;
  const evalHP = (pt) => a * pt[0] + b * pt[1] - c;

  for (let i = 0; i < n; i += 1) {
    const A = poly[i];
    const B = poly[(i + 1) % n];
    const dA = evalHP(A);
    const dB = evalHP(B);
    const inA = dA <= 1e-9;
    const inB = dB <= 1e-9;
    if (inA && inB) {
      out.push(B);
    } else if (inA && !inB) {
      const t = dA / (dA - dB);
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
    } else if (!inA && inB) {
      const t = dA / (dA - dB);
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
      out.push(B);
    }
  }
  return out;
}

export function gaussReduceLattice2D(b1Raw = [1, 0.2], b2Raw = [3, 1], showReduced = true) {
  const b1 = [Number(b1Raw[0]) || 1, Number(b1Raw[1]) || 0];
  const b2 = [Number(b2Raw[0]) || 0, Number(b2Raw[1]) || 1];

  const rawDet = det2(b1, b2);
  const rawDefect = (norm2(b1) * norm2(b2)) / Math.max(1e-9, rawDet);

  // Exact Lagrange / Gauss 2D Lattice Reduction (= exact 2D LLL with δ = 1)
  let v1 = [...b1];
  let v2 = [...b2];
  const steps = [];

  for (let iter = 0; iter < 40; iter += 1) {
    if (dot2(v2, v2) < dot2(v1, v1) - 1e-12) {
      [v1, v2] = [v2, v1];
    }
    const denom = dot2(v1, v1);
    if (denom < 1e-12) break;
    const mu = Math.round(dot2(v1, v2) / denom);
    if (mu === 0) break;
    v2 = [v2[0] - mu * v1[0], v2[1] - mu * v1[1]];
    steps.push({ iter: iter + 1, mu, norm1: round4(norm2(v1)), norm2: round4(norm2(v2)) });
  }
  if (dot2(v2, v2) < dot2(v1, v1) - 1e-12) {
    [v1, v2] = [v2, v1];
  }

  const reducedDet = det2(v1, v2);
  const reducedDefect = (norm2(v1) * norm2(v2)) / Math.max(1e-9, reducedDet);
  const detPreserved = Math.abs(reducedDet - rawDet) < 1e-9;

  const cosTheta = Math.max(-1, Math.min(1, dot2(v1, v2) / Math.max(1e-9, norm2(v1) * norm2(v2))));
  const reducedAngleDeg = (Math.acos(cosTheta) * 180) / Math.PI;

  // Generate 2D lattice point cloud using reduced basis (guaranteed full coverage near origin)
  const points = [];
  for (let m = -3; m <= 3; m += 1) {
    for (let n = -3; n <= 3; n += 1) {
      const px = m * v1[0] + n * v2[0];
      const pz = m * v1[1] + n * v2[1];
      if (Math.hypot(px, pz) <= 3.6) {
        points.push({ m, n, x: round4(px), y: round4(pz) });
      }
    }
  }

  // Exact Voronoi / First Brillouin Zone around origin by half-plane clipping
  let voronoi = [
    [-3, -3],
    [3, -3],
    [3, 3],
    [-3, 3],
  ];
  for (let m = -2; m <= 2; m += 1) {
    for (let n = -2; n <= 2; n += 1) {
      if (m === 0 && n === 0) continue;
      const nx = m * v1[0] + n * v2[0];
      const ny = m * v1[1] + n * v2[1];
      const rhs = 0.5 * (nx * nx + ny * ny);
      voronoi = clipPolygonHalfPlane(voronoi, nx, ny, rhs);
    }
  }

  return {
    mode: 'lattice-lll-2d',
    title: '2D Euclidean Point Lattice & Gauss/LLL Reduction',
    showReduced: Boolean(showReduced),
    rawBasis: [b1.map(round4), b2.map(round4)],
    reducedBasis: [v1.map(round4), v2.map(round4)],
    rawDet: round4(rawDet),
    reducedDet: round4(reducedDet),
    detPreserved,
    rawDefect: round4(rawDefect),
    reducedDefect: round4(reducedDefect),
    shortestVector: v1.map(round4),
    svpLength: round4(norm2(v1)),
    reducedAngleDeg: round4(reducedAngleDeg),
    reductionSteps: steps,
    points,
    voronoi: voronoi.map((pt) => [round4(pt[0]), round4(pt[1])]),
  };
}

// ============================================================================
// 4. 3D Bravais Crystal Lattices & Exact Sphere Packing Density
// ============================================================================

export function buildBravaisLattice3D(kindRaw = 'fcc') {
  const kind = ['sc', 'bcc', 'fcc', 'hex'].includes(kindRaw) ? kindRaw : 'fcc';
  const sites = [];
  const cageEdges = [];
  const bonds = [];

  if (kind !== 'hex') {
    const h = 0.95; // Half cube side length (a = 2h)
    const corners = [
      [-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
      [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h],
    ];
    corners.forEach((pos, idx) => sites.push({ id: idx, pos, role: 'corner' }));
    const cubeEdgeIdx = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of cubeEdgeIdx) cageEdges.push([corners[a], corners[b]]);

    if (kind === 'bcc') {
      sites.push({ id: sites.length, pos: [0, 0, 0], role: 'body-center' });
      for (let i = 0; i < 8; i += 1) bonds.push([i, 8]);
    } else if (kind === 'fcc') {
      const faceCenters = [
        [0, 0, -h], [0, 0, h],
        [-h, 0, 0], [h, 0, 0],
        [0, -h, 0], [0, h, 0],
      ];
      faceCenters.forEach((pos) => sites.push({ id: sites.length, pos, role: 'face-center' }));
      // Nearest-neighbor bonds (distance = sqrt(2) * h)
      const nnDist = Math.SQRT2 * h;
      for (let i = 0; i < sites.length; i += 1) {
        for (let j = i + 1; j < sites.length; j += 1) {
          const d = Math.hypot(
            sites[i].pos[0] - sites[j].pos[0],
            sites[i].pos[1] - sites[j].pos[1],
            sites[i].pos[2] - sites[j].pos[2]
          );
          if (Math.abs(d - nnDist) < 0.08) bonds.push([i, j]);
        }
      }
    } else {
      // SC nearest neighbors are the 12 cube edges
      for (const [a, b] of cubeEdgeIdx) bonds.push([a, b]);
    }
  } else {
    // Hexagonal Close-Packed (HCP): bottom & top hexagons + centers + 3 mid-plane B-layer atoms
    const R = 1.05;
    const halfH = (R * Math.sqrt(8 / 3)) * 0.5;
    for (const layerY of [-halfH, halfH]) {
      const startIdx = sites.length;
      sites.push({ id: sites.length, pos: [0, layerY, 0], role: 'hex-center' });
      for (let k = 0; k < 6; k += 1) {
        const ang = (k * Math.PI) / 3;
        sites.push({
          id: sites.length,
          pos: [R * Math.cos(ang), layerY, R * Math.sin(ang)],
          role: 'corner',
        });
      }
      for (let k = 0; k < 6; k += 1) {
        const a = sites[startIdx + 1 + k].pos;
        const b = sites[startIdx + 1 + ((k + 1) % 6)].pos;
        cageEdges.push([a, b]);
        bonds.push([startIdx, startIdx + 1 + k]);
        bonds.push([startIdx + 1 + k, startIdx + 1 + ((k + 1) % 6)]);
      }
    }
    // Vertical hexagonal prism struts
    for (let k = 0; k < 6; k += 1) {
      cageEdges.push([sites[1 + k].pos, sites[8 + k].pos]);
    }
    // 3 interior B-layer atoms at y = 0 (offset by 30° at radius R / sqrt(3))
    const rMid = R / Math.sqrt(3);
    for (let k = 0; k < 3; k += 1) {
      const ang = (k * 2 * Math.PI) / 3 + Math.PI / 6;
      const midId = sites.length;
      sites.push({
        id: midId,
        pos: [rMid * Math.cos(ang), 0, rMid * Math.sin(ang)],
        role: 'mid-layer',
      });
      // Bond to nearest bottom & top layer atoms
      for (let j = 0; j < midId; j += 1) {
        const d = Math.hypot(
          sites[midId].pos[0] - sites[j].pos[0],
          sites[midId].pos[1] - sites[j].pos[1],
          sites[midId].pos[2] - sites[j].pos[2]
        );
        if (Math.abs(d - R) < 0.14) bonds.push([midId, j]);
      }
    }
  }

  const meta = {
    sc: {
      title: 'Simple Cubic (SC) Bravais Lattice',
      coordinationNumber: 6,
      atomsPerCell: 1,
      packingDensity: Math.PI / 6,
      packingFormula: 'π / 6',
      sphereRadius: 0.34,
    },
    bcc: {
      title: 'Body-Centered Cubic (BCC) Bravais Lattice',
      coordinationNumber: 8,
      atomsPerCell: 2,
      packingDensity: (Math.sqrt(3) * Math.PI) / 8,
      packingFormula: '√3·π / 8',
      sphereRadius: 0.32,
    },
    fcc: {
      title: 'Face-Centered Cubic (FCC) Close-Packed Lattice',
      coordinationNumber: 12,
      atomsPerCell: 4,
      packingDensity: Math.PI / (3 * Math.SQRT2),
      packingFormula: 'π / (3√2)',
      sphereRadius: 0.28,
    },
    hex: {
      title: 'Hexagonal Close-Packed (HCP) Crystal Lattice',
      coordinationNumber: 12,
      atomsPerCell: 6,
      packingDensity: Math.PI / (3 * Math.SQRT2),
      packingFormula: 'π / (3√2)',
      sphereRadius: 0.25,
    },
  }[kind];

  return {
    mode: 'lattice-3d-bravais',
    bravaisKind: kind,
    title: meta.title,
    coordinationNumber: meta.coordinationNumber,
    atomsPerCell: meta.atomsPerCell,
    packingDensity: round4(meta.packingDensity),
    packingPercent: round4(meta.packingDensity * 100),
    packingFormula: meta.packingFormula,
    sphereRadius: meta.sphereRadius,
    sites,
    cageEdges,
    bonds,
  };
}

// ============================================================================
// 5. 5D → 2D Quasicrystal Cut-and-Project (ℤ⁵ → ℝ² Penrose Rhombus Web)
// ============================================================================

export function buildPenroseCutProject(windowRadiusRaw = 1.25) {
  const windowRadius = round4(clampNum(windowRadiusRaw, 0.9, 1.6, 1.25));
  const phi = (1 + Math.sqrt(5)) / 2;
  const normFactor = Math.sqrt(2 / 5);

  // Orthogonal 5D basis decomposition: E_parallel (2D physical) ⊕ E_perp (2D internal) ⊕ diag
  const ePar = [];
  const ePerp = [];
  for (let k = 0; k < 5; k += 1) {
    const a1 = (2 * Math.PI * k) / 5;
    const a2 = (4 * Math.PI * k) / 5;
    ePar.push([normFactor * Math.cos(a1), normFactor * Math.sin(a1)]);
    ePerp.push([normFactor * Math.cos(a2), normFactor * Math.sin(a2)]);
  }

  const vertices = [];
  const keyToIdx = new Map();
  const R = 2;

  // Scan ℤ⁵ hypercube [-2..2]⁵ on slice Σ n_k ∈ {0, 1} within perpendicular acceptance window
  for (let n0 = -R; n0 <= R; n0 += 1) {
    for (let n1 = -R; n1 <= R; n1 += 1) {
      for (let n2 = -R; n2 <= R; n2 += 1) {
        for (let n3 = -R; n3 <= R; n3 += 1) {
          for (let n4 = -R; n4 <= R; n4 += 1) {
            const sum = n0 + n1 + n2 + n3 + n4;
            if (sum < 0 || sum > 1) continue;
            const n = [n0, n1, n2, n3, n4];
            let perpX = 0;
            let perpY = 0;
            for (let k = 0; k < 5; k += 1) {
              perpX += n[k] * ePerp[k][0];
              perpY += n[k] * ePerp[k][1];
            }
            const perpR = Math.hypot(perpX, perpY);
            if (perpR > windowRadius) continue;

            let parX = 0;
            let parY = 0;
            for (let k = 0; k < 5; k += 1) {
              parX += n[k] * ePar[k][0];
              parY += n[k] * ePar[k][1];
            }
            const physR = Math.hypot(parX, parY);
            if (physR > 2.45) continue;

            const key = n.join(',');
            const idx = vertices.length;
            keyToIdx.set(key, idx);
            vertices.push({
              id: idx,
              n,
              sliceSum: sum,
              par: [round4(parX), round4(parY)],
              perpR: round4(perpR),
              // Embed in 3D with gentle perpendicular-space elevation for visual relief
              pos: [parX * 0.72, (perpR / windowRadius - 0.5) * 0.42, parY * 0.72],
            });
          }
        }
      }
    }
  }

  // Authentic 5D unit-step edges: two projected vertices connect iff their ℤ⁵ coords differ by ±e_k
  const edges = [];
  for (const v of vertices) {
    for (let k = 0; k < 5; k += 1) {
      const nb = [...v.n];
      nb[k] += 1;
      const nbIdx = keyToIdx.get(nb.join(','));
      if (nbIdx !== undefined) {
        edges.push({ from: v.id, to: nbIdx, axis: k });
      }
    }
  }

  return {
    mode: 'penrose-cut-project',
    title: `5D → 2D Penrose Quasicrystal (r_⊥ = ${windowRadius})`,
    windowRadius,
    goldenRatio: round4(phi),
    symmetryOrder: 5,
    vertexCount: vertices.length,
    edgeCount: edges.length,
    vertices,
    edges,
    stepLength: round4(normFactor),
  };
}

// ============================================================================
// Plugin Instance Factory & Contract
// ============================================================================

function buildCryptoLatticeInstance(presetId, params = {}) {
  const pid = presetId || 'ec-real-chord';
  if (pid === 'ec-real-chord') {
    const a = clampNum(params.curveA ?? -2, -3, 1, -2);
    const b = clampNum(params.curveB ?? 2, 0.5, 3, 2);
    const px = clampNum(params.px ?? -1.0, -1.5, 1.5, -1.0);
    const data = evalRealEllipticAddition(a, b, px);
    return {
      id: `${CRYPTO_LATTICES_PLUGIN_ID}-real-a${a}-b${b}`,
      structureId: CRYPTO_LATTICES_PLUGIN_ID,
      presetId: 'ec-real-chord',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'ec-finite-fp') {
    const p = Number(params.primeP || 17);
    const data = buildFiniteEllipticCurve(p, 2, 2);
    return {
      id: `${CRYPTO_LATTICES_PLUGIN_ID}-fp-${data.p}`,
      structureId: CRYPTO_LATTICES_PLUGIN_ID,
      presetId: 'ec-finite-fp',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'lattice-lll-2d') {
    const skewFactor = clampNum(params.skewFactor ?? 3, 1, 5, 3);
    const showReduced = params.showReduced !== undefined ? Boolean(params.showReduced) : true;
    const data = gaussReduceLattice2D([1, 0.2], [skewFactor, 1], showReduced);
    return {
      id: `${CRYPTO_LATTICES_PLUGIN_ID}-lll-s${skewFactor}`,
      structureId: CRYPTO_LATTICES_PLUGIN_ID,
      presetId: 'lattice-lll-2d',
      name: `2D Lattice Gauss/LLL Reduction (skew=${skewFactor})`,
      source: 'preset',
      data,
    };
  }
  if (pid === 'lattice-3d-bravais') {
    const kind = params.bravaisKind || 'fcc';
    const data = buildBravaisLattice3D(kind);
    return {
      id: `${CRYPTO_LATTICES_PLUGIN_ID}-bravais-${data.bravaisKind}`,
      structureId: CRYPTO_LATTICES_PLUGIN_ID,
      presetId: 'lattice-3d-bravais',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  const windowRadius = clampNum(params.windowRadius ?? 1.25, 0.9, 1.6, 1.25);
  const data = buildPenroseCutProject(windowRadius);
  return {
    id: `${CRYPTO_LATTICES_PLUGIN_ID}-penrose-r${data.windowRadius}`,
    structureId: CRYPTO_LATTICES_PLUGIN_ID,
    presetId: 'penrose-cut-project',
    name: data.title,
    source: 'preset',
    data,
  };
}

export const cryptoLatticesPlugin = {
  id: CRYPTO_LATTICES_PLUGIN_ID,
  name: 'Elliptic Curves & Euclidean Point Lattices',
  shortName: 'Curves & Lattices',
  category: 'algebra-topology',
  version: '1.0.0',
  phase: 'P8.6',
  status: 'live',
  accent: '#6366f1',
  symbol: 'ℰ',
  summary:
    'Real & finite-field elliptic curves E(𝔽_p), Gauss/LLL lattice reduction, Bravais cells & Penrose quasicrystals.',

  presets: [
    {
      id: 'ec-real-chord',
      name: 'Real Elliptic Curve y² = x³ + ax + b (Chord & Tangent)',
      description: 'Non-singular Weierstrass curve with exact secant addition P + Q = R.',
    },
    {
      id: 'ec-finite-fp',
      name: 'Finite-Field Elliptic Curve E(𝔽_p) & Hasse Bound',
      description: 'Exact rational point group over 𝔽_p, Hasse bound verification & discrete-log orbit k·G.',
    },
    {
      id: 'lattice-lll-2d',
      name: '2D Euclidean Point Lattice & Gauss/LLL Reduction',
      description: 'Lagrange/Gauss basis reduction preserving |det B|, SVP length & Voronoi Brillouin cell.',
    },
    {
      id: 'lattice-3d-bravais',
      name: '3D Bravais Lattices & Sphere Packing Density',
      description: 'Simple Cubic, BCC, FCC & HCP unit cells with exact coordination & packing density.',
    },
    {
      id: 'penrose-cut-project',
      name: '5D → 2D Quasicrystal Cut-and-Project (Penrose)',
      description: 'Orthogonal projection of ℤ⁵ through a perpendicular acceptance window into aperiodic 5-fold order.',
    },
  ],

  paramSchema: [
    {
      id: 'curveA',
      label: 'Parameter a',
      type: 'range',
      min: -3,
      max: 1,
      step: 0.5,
      defaultValue: -2,
      half: true,
    },
    {
      id: 'curveB',
      label: 'Parameter b',
      type: 'range',
      min: 0.5,
      max: 3,
      step: 0.5,
      defaultValue: 2,
      half: true,
    },
    {
      id: 'px',
      label: 'Point P Coordinate x_P',
      type: 'range',
      min: -1.5,
      max: 1.5,
      step: 0.25,
      defaultValue: -1.0,
    },
  ],

  getParamSchema(instance) {
    const mode = instance?.data?.mode || 'ec-real-chord';
    if (mode === 'ec-real-chord') {
      return [
        { id: 'curveA', label: 'Coefficient a', type: 'range', min: -3, max: 1, step: 0.5, defaultValue: -2, half: true },
        { id: 'curveB', label: 'Coefficient b', type: 'range', min: 0.5, max: 3, step: 0.5, defaultValue: 2, half: true },
        { id: 'px', label: 'Point P (x_P)', type: 'range', min: -1.5, max: 1.5, step: 0.25, defaultValue: -1.0 },
      ];
    }
    if (mode === 'ec-finite-fp') {
      return [
        {
          id: 'primeP',
          label: 'Prime Field Modulus p',
          type: 'select',
          defaultValue: String(instance?.data?.p || 17),
          options: [
            { value: '11', label: '𝔽₁₁ (p = 11)' },
            { value: '13', label: '𝔽₁₃ (p = 13)' },
            { value: '17', label: '𝔽₁₇ (p = 17, Prime Order 19)' },
            { value: '23', label: '𝔽₂₃ (p = 23)' },
          ],
        },
      ];
    }
    if (mode === 'lattice-lll-2d') {
      return [
        { id: 'skewFactor', label: 'Initial Basis Skew', type: 'range', min: 1, max: 5, step: 1, defaultValue: 3, half: true },
        { id: 'showReduced', label: 'Show LLL/Gauss Reduced Basis', type: 'toggle', defaultValue: true, half: true },
      ];
    }
    if (mode === 'lattice-3d-bravais') {
      return [
        {
          id: 'bravaisKind',
          label: '3D Bravais Crystal System',
          type: 'select',
          defaultValue: instance?.data?.bravaisKind || 'fcc',
          options: [
            { value: 'sc', label: 'Simple Cubic (SC · 52.4%)' },
            { value: 'bcc', label: 'Body-Centered Cubic (BCC · 68.0%)' },
            { value: 'fcc', label: 'Face-Centered Cubic (FCC · 74.0%)' },
            { value: 'hex', label: 'Hexagonal Close-Packed (HCP · 74.0%)' },
          ],
        },
      ];
    }
    return [
      {
        id: 'windowRadius',
        label: 'Perp Acceptance Window r_⊥',
        type: 'range',
        min: 0.9,
        max: 1.6,
        step: 0.1,
        defaultValue: 1.25,
      },
    ];
  },

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Points & Vectors CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('ec-real-chord', params);
  },

  getPreset(presetId, params = {}) {
    return buildCryptoLatticeInstance(presetId || 'ec-real-chord', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No curve/lattice data', items: [] };

    if (d.mode === 'ec-real-chord') {
      return {
        summary: `${d.formula} · Δ=${d.discriminant} · R = (${d.R.x}, ${d.R.y})`,
        items: [
          {
            key: 'disc',
            label: 'Discriminant Δ = −16(4a³+27b²)',
            value: String(d.discriminant),
            badge: d.nonSingular ? 'Non-Singular' : 'Singular',
            tone: d.nonSingular ? 'good' : 'warn',
          },
          {
            key: 'sum',
            label: 'Group Sum R = P + Q',
            value: `(${d.R.x}, ${d.R.y})`,
            badge: `slope λ = ${d.slope}`,
            tone: 'accent',
          },
          {
            key: 'residual',
            label: 'Curve Identity Residual',
            value: d.curveResidual.toExponential(1),
            badge: d.onCurveVerified ? 'R ∈ E(ℝ) Exact' : 'Check',
            tone: d.onCurveVerified ? 'good' : 'warn',
          },
          {
            key: 'pq',
            label: 'Input Points P & Q',
            value: `P(${d.P.x},${d.P.y})`,
            badge: `Q(${d.Q.x},${d.Q.y})`,
            tone: 'info',
          },
        ],
      };
    }

    if (d.mode === 'ec-finite-fp') {
      return {
        summary: `|E(𝔽_${d.p})| = ${d.order} · Hasse |#E−(p+1)|=${d.hasseDelta} ≤ ${d.hasseLimit}`,
        items: [
          {
            key: 'order',
            label: 'Group Order |E(𝔽_p)|',
            value: `${d.order} pts (incl. O)`,
            badge: `Gen G=(${d.generator.join(',')})`,
            tone: 'accent',
          },
          {
            key: 'hasse',
            label: 'Hasse Bound |#E−(p+1)| ≤ 2√p',
            value: `${d.hasseDelta} ≤ ${d.hasseLimit}`,
            badge: d.hasseBoundVerified ? 'Hasse Verified' : 'Violation',
            tone: d.hasseBoundVerified ? 'good' : 'warn',
          },
          {
            key: 'closure',
            label: 'Abelian Group Closure',
            value: d.closureVerified ? 'Closed (All pairs)' : 'Failed',
            badge: `ord(G) = ${d.generatorOrder}`,
            tone: d.closureVerified ? 'good' : 'warn',
          },
          {
            key: 'disc',
            label: 'Discriminant mod p',
            value: `${d.discModP} (mod ${d.p})`,
            badge: d.nonSingular ? 'Smooth Curve' : 'Singular',
            tone: 'info',
          },
        ],
      };
    }

    if (d.mode === 'lattice-lll-2d') {
      return {
        summary: `|det B| = ${d.reducedDet} preserved · Defect ${d.rawDefect} → ${d.reducedDefect} · SVP = ${d.svpLength}`,
        items: [
          {
            key: 'det',
            label: 'Lattice Determinant |det B|',
            value: `${d.rawDet} = ${d.reducedDet}`,
            badge: d.detPreserved ? 'Unimodular Preserved' : 'Drift',
            tone: d.detPreserved ? 'good' : 'warn',
          },
          {
            key: 'defect',
            label: 'Orthogonality Defect',
            value: `${d.rawDefect} → ${d.reducedDefect}`,
            badge: `${d.reductionSteps.length} Gauss steps`,
            tone: 'accent',
          },
          {
            key: 'svp',
            label: 'Shortest Vector (SVP)',
            value: `‖v₁‖ = ${d.svpLength}`,
            badge: `v₁=(${d.shortestVector.join(', ')})`,
            tone: 'info',
          },
          {
            key: 'angle',
            label: 'Reduced Basis Angle',
            value: `${d.reducedAngleDeg}°`,
            badge: `Voronoi ${d.voronoi.length}-gon`,
            tone: 'good',
          },
        ],
      };
    }

    if (d.mode === 'lattice-3d-bravais') {
      return {
        summary: `${d.bravaisKind.toUpperCase()} · CN=${d.coordinationNumber} · Packing ${d.packingFormula} ≈ ${d.packingPercent}%`,
        items: [
          {
            key: 'packing',
            label: 'Sphere Packing Density η',
            value: `${d.packingDensity} (${d.packingPercent}%)`,
            badge: d.packingFormula,
            tone: 'good',
          },
          {
            key: 'cn',
            label: 'Coordination Number',
            value: String(d.coordinationNumber),
            badge: `${d.atomsPerCell} atoms/cell`,
            tone: 'accent',
          },
          {
            key: 'sites',
            label: 'Rendered Crystal Sites',
            value: `${d.sites.length} atoms`,
            badge: `${d.bonds.length} NN bonds`,
            tone: 'info',
          },
          {
            key: 'kepler',
            label: 'Kepler Optimality',
            value: d.packingDensity > 0.74 ? 'Optimal Close-Packed' : 'Sub-Optimal',
            badge: 'Max η = π/(3√2)',
            tone: d.packingDensity > 0.74 ? 'good' : 'neutral',
          },
        ],
      };
    }

    return {
      summary: `5-Fold Aperiodic Quasicrystal · ${d.vertexCount} vertices · ${d.edgeCount} rhombus edges · φ=${d.goldenRatio}`,
      items: [
        {
          key: 'sym',
          label: 'Forbidden Rotational Symmetry',
          value: `${d.symmetryOrder}-Fold (C₅)`,
          badge: 'Aperiodic Order',
          tone: 'good',
        },
        {
          key: 'phi',
          label: 'Golden Ratio φ = (1+√5)/2',
          value: String(d.goldenRatio),
          badge: `Window r_⊥ = ${d.windowRadius}`,
          tone: 'accent',
        },
        {
          key: 'verts',
          label: 'Projected ℤ⁵ Vertices',
          value: `${d.vertexCount} sites`,
          badge: `${d.edgeCount} unit edges`,
          tone: 'info',
        },
        {
          key: 'step',
          label: 'Projected Rhombus Edge',
          value: `√(2/5) ≈ ${d.stepLength}`,
          badge: 'de Bruijn Cut-Project',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'ec-finite-fp') {
      const orbit = d.orbit.slice(0, 10);
      const channels = Array.from({ length: 6 }, (_, c) => ({
        index: c,
        label: `x mod 6 = ${c}`,
        pitchIndex: c,
        freqRatio: 1 + c * 0.2,
      }));
      const steps = orbit.map((o, idx) => ({
        index: idx,
        label: `${o.k}G`,
        durationMult: 1,
        voices: [
          { channel: o.point[0] % 6, weight: 0.95 },
          { channel: o.point[1] % 6, weight: 0.72 },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: CRYPTO_LATTICES_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Discrete-Log Soundproof`,
        axisTimeLabel: 'Scalar Multiples k·G',
        axisPitchLabel: 'Affine Coordinates (x, y) mod 6',
        dualityTheorem: 'Point negation (x, y) ↔ (x, −y mod p) inverts the elliptic curve group law.',
        channels,
        steps,
      });
    }

    const channels = [
      { index: 0, label: 'b₁ / P', pitchIndex: 0, freqRatio: 1 },
      { index: 1, label: 'b₂ / Q', pitchIndex: 1, freqRatio: 5 / 4 },
      { index: 2, label: 'SVP / R', pitchIndex: 2, freqRatio: 3 / 2 },
      { index: 3, label: 'Dual L*', pitchIndex: 3, freqRatio: 1.618 },
    ];
    const steps = Array.from({ length: 6 }, (_, s) => ({
      index: s,
      label: `step ${s + 1}`,
      durationMult: 1,
      voices: [
        { channel: s % 4, weight: 0.95 },
        { channel: (s + 2) % 4, weight: 0.68 },
      ],
    }));
    return normalizeSoundproofSpec({
      structureId: CRYPTO_LATTICES_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Lattice Harmonic Soundproof`,
      axisTimeLabel: 'Geometric Construction Steps',
      axisPitchLabel: 'Basis & Reciprocal Harmonics',
      dualityTheorem: 'Poisson summation links a Euclidean lattice Λ to its dual reciprocal lattice Λ*.',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    const sp = this.toSoundproofSpec(instance);
    const tableRows = [];
    if (d?.mode === 'ec-real-chord') {
      tableRows.push(
        { label: 'P', x: d.P.x, y: d.P.y },
        { label: 'Q', x: d.Q.x, y: d.Q.y },
        { label: '-R', x: d.negR.x, y: d.negR.y },
        { label: 'R=P+Q', x: d.R.x, y: d.R.y }
      );
    } else if (d?.mode === 'ec-finite-fp') {
      for (const o of d.orbit.slice(0, 24)) {
        tableRows.push({ k: o.k, x: o.point[0], y: o.point[1] });
      }
    } else if (d?.mode === 'lattice-lll-2d') {
      for (const pt of d.points.slice(0, 32)) {
        tableRows.push({ m: pt.m, n: pt.n, x: pt.x, y: pt.y });
      }
    } else if (d?.mode === 'lattice-3d-bravais') {
      for (const s of d.sites) {
        tableRows.push({ id: s.id, role: s.role, x: round4(s.pos[0]), y: round4(s.pos[1]), z: round4(s.pos[2]) });
      }
    } else if (d?.mode === 'penrose-cut-project') {
      for (const v of d.vertices.slice(0, 48)) {
        tableRows.push({ id: v.id, x: v.par[0], y: v.par[1], perpR: v.perpR });
      }
    }
    return {
      name: instance.name,
      structureId: CRYPTO_LATTICES_PLUGIN_ID,
      incidenceMatrix: sp.incidenceMatrix,
      colLabels: sp.channels.map((c) => c.label),
      rowLabels: sp.steps.map((s) => s.label),
      tableRows,
      payload: { presetId: instance.presetId, mode: d?.mode },
    };
  },

  fromCanonicalExchange(exchange) {
    const preset = exchange?.payload?.presetId;
    if (preset && this.presets.some((p) => p.id === preset)) {
      return this.getPreset(preset);
    }
    const n = exchange?.colLabels?.length || 17;
    if (n <= 4) return this.getPreset('lattice-lll-2d', { skewFactor: 3, showReduced: true });
    return this.getPreset('ec-finite-fp', { primeP: '17' });
  },
};
