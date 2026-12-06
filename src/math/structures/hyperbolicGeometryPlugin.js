/**
 * P8.6 Wave 2 Pure-JS Plugin: Non-Euclidean & Hyperbolic Geometry
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - Poincaré Disk {p, q} regular hyperbolic tilings ({7,3}, {5,4}, {4,5}) via exact
 *     hyperbolic circle inversion across orthogonal geodesic arcs & BFS deduplication.
 *   - Isometric Möbius translations T_a(z) = (z - a) / (1 - conj(a)z) preserving
 *     exact Poincaré hyperbolic distance d_ℍ(z₁, z₂).
 *   - Minkowski Hyperboloid Model ℍ² ⊂ ℝ^{2,1} (t = √(1 + x² + y²)) with stereographic
 *     projection rays down to the Poincaré disk at t = 0.
 *   - Ideal Triangle & Ford-Circle Horocycle Tiling {∞, 3} indexed by Farey fractions p/q.
 *   - Gauss–Bonnet Curvature Comparator across Spherical {3,5} (K=+1), Euclidean {6,3} (K=0),
 *     and Hyperbolic {7,3} (K=-1).
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const HYPERBOLIC_GEOMETRY_PLUGIN_ID = 'hyperbolic-geometry';

const MAX_TILING_POLYGONS = 85;

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

function fmtPi(rad) {
  const ratio = rad / Math.PI;
  if (Math.abs(ratio) < 1e-6) return '0';
  const sign = ratio < 0 ? '−' : '';
  const absR = Math.abs(ratio);
  for (const denom of [1, 2, 3, 4, 5, 6, 8, 10, 12]) {
    const num = Math.round(absR * denom);
    if (Math.abs(absR - num / denom) < 1e-4) {
      if (denom === 1) return num === 1 ? `${sign}π` : `${sign}${num}π`;
      return num === 1 ? `${sign}π/${denom}` : `${sign}${num}π/${denom}`;
    }
  }
  return `${sign}${absR.toFixed(3)}π`;
}

// ============================================================================
// Core Exact Hyperbolic Geometry Primitives
// ============================================================================

/**
 * Exact Poincaré disk hyperbolic metric:
 *   d_ℍ(z₁, z₂) = acosh(1 + 2|z₁ - z₂|² / ((1 - |z₁|²)(1 - |z₂|²)))
 */
export function poincareDistance(z1, z2) {
  const x1 = Number(z1?.[0]) || 0;
  const y1 = Number(z1?.[1]) || 0;
  const x2 = Number(z2?.[0]) || 0;
  const y2 = Number(z2?.[1]) || 0;
  const dx = x1 - x2;
  const dy = y1 - y2;
  const diffSq = dx * dx + dy * dy;
  if (diffSq < 1e-24) return 0;
  const n1 = Math.min(0.99999999, x1 * x1 + y1 * y1);
  const n2 = Math.min(0.99999999, x2 * x2 + y2 * y2);
  const denom = Math.max(1e-14, (1 - n1) * (1 - n2));
  const arg = Math.max(1, 1 + (2 * diffSq) / denom);
  return Math.acosh(arg);
}

/**
 * Exact isometric Möbius translation on the Poincaré disk:
 *   T_a(z) = (z - a) / (1 - conj(a) * z)
 * Strictly preserves poincareDistance(T_a(z₁), T_a(z₂)) === poincareDistance(z₁, z₂).
 */
export function mobiusTranslate(z, a) {
  const zx = Number(z?.[0]) || 0;
  const zy = Number(z?.[1]) || 0;
  let ax = Number(a?.[0]) || 0;
  let ay = Number(a?.[1]) || 0;
  const aNorm = Math.hypot(ax, ay);
  if (aNorm >= 0.99) {
    ax = (ax / aNorm) * 0.985;
    ay = (ay / aNorm) * 0.985;
  }
  if (aNorm < 1e-12) return [zx, zy];

  // Numerator: z - a
  const numRe = zx - ax;
  const numIm = zy - ay;
  // Denominator: 1 - conj(a) * z = (1 - (ax*zx + ay*zy)) + i*(ay*zx - ax*zy)
  const denRe = 1 - (ax * zx + ay * zy);
  const denIm = ay * zx - ax * zy;
  const denSq = Math.max(1e-14, denRe * denRe + denIm * denIm);

  return [(numRe * denRe + numIm * denIm) / denSq, (numIm * denRe - numRe * denIm) / denSq];
}

/**
 * Computes exact Gauss–Bonnet angular defect & curvature signature for Schläfli {p, q}.
 */
export function computeGaussBonnetDefect(p, q) {
  if (!Number.isFinite(p) || p === Infinity) {
    // Ideal {∞, q} triangle tiling
    return {
      p: Infinity,
      q: Number(q) || 3,
      curvatureSign: -1,
      interiorAngle: 0,
      angleSum: 0,
      euclideanSum: Math.PI,
      defect: -Math.PI,
      hyperbolicArea: Math.PI,
    };
  }
  const pVal = Math.max(3, Math.round(Number(p) || 7));
  const qVal = Math.max(3, Math.round(Number(q) || 3));
  const discriminant = (pVal - 2) * (qVal - 2) - 4;
  const curvatureSign = discriminant > 0 ? -1 : discriminant < 0 ? 1 : 0;
  const interiorAngle = (2 * Math.PI) / qVal;
  const angleSum = pVal * interiorAngle;
  const euclideanSum = (pVal - 2) * Math.PI;
  const defect = angleSum - euclideanSum; // < 0 hyperbolic, 0 Euclidean, > 0 spherical
  const hyperbolicArea = euclideanSum - angleSum; // > 0 iff (p-2)(q-2) > 4

  return {
    p: pVal,
    q: qVal,
    curvatureSign,
    interiorAngle,
    angleSum,
    euclideanSum,
    defect,
    hyperbolicArea,
  };
}

/**
 * Exact inverse stereographic lift from Poincaré disk (x, y) to Minkowski hyperboloid ℍ² ⊂ ℝ^{2,1}:
 *   X = 2x / (1 - r²), Y = 2y / (1 - r²), t = (1 + r²) / (1 - r²) = √(1 + X² + Y²)
 */
function liftToHyperboloid(z) {
  const x = z[0];
  const y = z[1];
  const r2 = Math.min(0.95, x * x + y * y);
  const denom = Math.max(0.05, 1 - r2);
  const hx = (2 * x) / denom;
  const hy = (2 * y) / denom;
  const ht = Math.sqrt(1 + hx * hx + hy * hy);
  return [hx, hy, ht];
}

/**
 * Computes the Euclidean circle orthogonal to the unit circle passing through z1 and z2.
 * Returns null if z1, z2, and the origin are collinear (geodesic is a straight diameter).
 */
function orthogonalGeodesicCircle(z1, z2) {
  const [x1, y1] = z1;
  const [x2, y2] = z2;
  const det = x1 * y2 - y1 * x2;
  if (Math.abs(det) < 1e-7) return null;
  const b1 = (x1 * x1 + y1 * y1 + 1) * 0.5;
  const b2 = (x2 * x2 + y2 * y2 + 1) * 0.5;
  const cx = (b1 * y2 - b2 * y1) / det;
  const cy = (x1 * b2 - x2 * b1) / det;
  const r2 = cx * cx + cy * cy - 1;
  if (r2 <= 1e-10) return null;
  return { cx, cy, r2, r: Math.sqrt(r2) };
}

/**
 * Exact hyperbolic reflection (circle inversion) of point z across the geodesic through (z1, z2).
 */
function reflectAcrossGeodesic(z, z1, z2) {
  const circle = orthogonalGeodesicCircle(z1, z2);
  if (!circle) {
    // Geodesic is a diameter through origin along unit vector u
    const dx = z2[0] - z1[0];
    const dy = z2[1] - z1[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const dot = z[0] * ux + z[1] * uy;
    return [2 * dot * ux - z[0], 2 * dot * uy - z[1]];
  }
  const dx = z[0] - circle.cx;
  const dy = z[1] - circle.cy;
  const d2 = Math.max(1e-12, dx * dx + dy * dy);
  const scale = circle.r2 / d2;
  return [circle.cx + dx * scale, circle.cy + dy * scale];
}

/**
 * Samples smooth curved geodesic arc points in the Poincaré disk between z1 and z2.
 */
function sampleGeodesicArc(z1, z2, segments = 8) {
  const circle = orthogonalGeodesicCircle(z1, z2);
  const pts = [];
  if (!circle) {
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      pts.push([z1[0] + (z2[0] - z1[0]) * t, z1[1] + (z2[1] - z1[1]) * t]);
    }
    return pts;
  }
  const a1 = Math.atan2(z1[1] - circle.cy, z1[0] - circle.cx);
  const a2 = Math.atan2(z2[1] - circle.cy, z2[0] - circle.cx);
  let da = a2 - a1;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const a = a1 + da * t;
    pts.push([circle.cx + circle.r * Math.cos(a), circle.cy + circle.r * Math.sin(a)]);
  }
  return pts;
}

// ============================================================================
// 1. Regular Hyperbolic {p, q} Tiling Builder (Poincaré Disk & Hyperboloid)
// ============================================================================

export function buildHyperbolicTiling(pInput = 7, qInput = 3, depthInput = 2, panXInput = 0, panYInput = 0) {
  const p = clampInt(pInput, 3, 12, 7);
  const q = clampInt(qInput, 3, 12, 3);
  const depth = clampInt(depthInput, 0, 3, 2);
  let panX = clampNum(panXInput, -0.55, 0.55, 0);
  let panY = clampNum(panYInput, -0.55, 0.55, 0);
  const panNorm = Math.hypot(panX, panY);
  if (panNorm > 0.72) {
    panX = (panX / panNorm) * 0.72;
    panY = (panY / panNorm) * 0.72;
  }
  const panVec = [panX, panY];

  const gb = computeGaussBonnetDefect(p, q);
  if (gb.curvatureSign !== -1) {
    // Fallback to {7, 3} if non-hyperbolic parameters were passed directly
    return buildHyperbolicTiling(7, 3, depth, panX, panY);
  }

  // Exact Euclidean circumradius of central regular {p, q} tile in Poincaré disk:
  //   r_e = sqrt(cos(π/p + π/q) / cos(π/p - π/q))
  const alpha = Math.PI / p;
  const beta = Math.PI / q;
  const rEuclid = Math.sqrt(Math.max(1e-6, Math.cos(alpha + beta) / Math.cos(alpha - beta)));
  const hyperbolicRadius = 2 * Math.atanh(rEuclid);

  const centralVerts = Array.from({ length: p }, (_, k) => {
    const theta = (k / p) * Math.PI * 2;
    return [rEuclid * Math.cos(theta), rEuclid * Math.sin(theta)];
  });

  // Exact edge length of regular {p, q} polygon (constant across every tile by isometry!)
  const edgeLengthHyperbolic = poincareDistance(centralVerts[0], centralVerts[1]);

  // BFS via exact circle inversion across every polygon edge
  const rawTiles = [{ id: 0, shell: 0, center: [0, 0], vertices: centralVerts }];
  const dualEdgeSet = new Set();
  const dualPairs = [];

  const findExistingTile = (c) => {
    for (let i = 0; i < rawTiles.length; i += 1) {
      const dx = rawTiles[i].center[0] - c[0];
      const dy = rawTiles[i].center[1] - c[1];
      if (dx * dx + dy * dy < 1e-4) return i;
    }
    return -1;
  };

  let cursor = 0;
  while (cursor < rawTiles.length) {
    const tile = rawTiles[cursor];
    cursor += 1;
    if (tile.shell >= depth) continue;

    for (let e = 0; e < p; e += 1) {
      const v1 = tile.vertices[e];
      const v2 = tile.vertices[(e + 1) % p];
      const nextCenter = reflectAcrossGeodesic(tile.center, v1, v2);
      if (nextCenter[0] * nextCenter[0] + nextCenter[1] * nextCenter[1] >= 0.988) continue;

      const existingIdx = findExistingTile(nextCenter);
      if (existingIdx >= 0) {
        const key = `${Math.min(tile.id, existingIdx)}-${Math.max(tile.id, existingIdx)}`;
        if (!dualEdgeSet.has(key)) {
          dualEdgeSet.add(key);
          dualPairs.push([tile.id, existingIdx]);
        }
        continue;
      }

      if (rawTiles.length >= MAX_TILING_POLYGONS) continue;

      // Reflect all vertices and preserve CCW orientation (reflection flips winding -> reverse)
      const nextVerts = tile.vertices.map((v) => reflectAcrossGeodesic(v, v1, v2)).reverse();
      const newId = rawTiles.length;
      rawTiles.push({
        id: newId,
        shell: tile.shell + 1,
        center: nextCenter,
        vertices: nextVerts,
      });
      const key = `${Math.min(tile.id, newId)}-${Math.max(tile.id, newId)}`;
      dualEdgeSet.add(key);
      dualPairs.push([tile.id, newId]);
    }
  }

  // Apply isometric Möbius pan to every tile & pre-sample curved geodesic boundary arcs
  const edgeDedup = new Map();
  const uniqueEdges = [];
  const tiles = rawTiles.map((rt) => {
    const center = mobiusTranslate(rt.center, panVec);
    const vertices = rt.vertices.map((v) => mobiusTranslate(v, panVec));
    const boundaryArcs = [];
    const polygonSampled = [];

    for (let e = 0; e < p; e += 1) {
      const a = vertices[e];
      const b = vertices[(e + 1) % p];
      const arc = sampleGeodesicArc(a, b, 7);
      boundaryArcs.push(arc);
      for (let s = 0; s < arc.length - 1; s += 1) polygonSampled.push(arc[s]);

      // Quantized key to avoid drawing shared geodesic edges twice
      const k1 = `${Math.round(a[0] * 400)},${Math.round(a[1] * 400)}`;
      const k2 = `${Math.round(b[0] * 400)},${Math.round(b[1] * 400)}`;
      const eKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (!edgeDedup.has(eKey)) {
        edgeDedup.set(eKey, true);
        uniqueEdges.push({
          from: a,
          to: b,
          shell: rt.shell,
          arc,
          hyperboloidArc: arc.map((pt) => liftToHyperboloid(pt)),
        });
      }
    }

    return {
      id: rt.id,
      shell: rt.shell,
      center,
      hyperboloidCenter: liftToHyperboloid(center),
      vertices,
      hyperboloidVertices: vertices.map((v) => liftToHyperboloid(v)),
      boundaryArcs,
      polygonSampled,
      hyperbolicDistFromOrigin: poincareDistance([0, 0], center),
    };
  });

  // Pre-sample {q, p} dual tiling geodesic arcs connecting adjacent tile centers
  const dualEdges = dualPairs.map(([i, j]) => {
    const c1 = tiles[i].center;
    const c2 = tiles[j].center;
    const arc = sampleGeodesicArc(c1, c2, 7);
    return {
      from: i,
      to: j,
      arc,
      hyperboloidArc: arc.map((pt) => liftToHyperboloid(pt)),
    };
  });

  // Shell counts for exponential hyperbolic growth verification
  const shellCounts = [];
  for (const t of tiles) {
    shellCounts[t.shell] = (shellCounts[t.shell] || 0) + 1;
  }

  return {
    p,
    q,
    schlafli: `{${p}, ${q}}`,
    dualSchlafli: `{${q}, ${p}}`,
    depth,
    pan: panVec,
    panHyperbolicShift: poincareDistance([0, 0], panVec),
    rEuclid,
    hyperbolicRadius,
    edgeLengthHyperbolic,
    gaussBonnet: gb,
    tiles,
    edges: uniqueEdges,
    dualEdges,
    shellCounts,
  };
}

// ============================================================================
// 2. Ideal Triangle & Ford-Circle Horocycle Tiling {∞, 3} (Farey Boundary)
// ============================================================================

/**
 * Cayley map from upper half-plane w = (u, v) to Poincaré disk z = (w - i) / (w + i).
 * Maps ∞ -> (1, 0), 0 -> (-1, 0), 1 -> (0, -1), -1 -> (0, 1), i -> (0, 0).
 */
function cayleyToDisk(u, v) {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return [1, 0];
  const numRe = u;
  const numIm = v - 1;
  const denRe = u;
  const denIm = v + 1;
  const denSq = Math.max(1e-14, denRe * denRe + denIm * denIm);
  return [(numRe * denRe + numIm * denIm) / denSq, (numIm * denRe - numRe * denIm) / denSq];
}

function circumcircle2D(p1, p2, p3) {
  const [ax, ay] = p1;
  const [bx, by] = p2;
  const [cx, cy] = p3;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-10) return null;
  const a2 = ax * ax + ay * ay;
  const b2 = bx * bx + by * by;
  const c2 = cx * cx + cy * cy;
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
  const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy);
  return { cx: ux, cy: uy, r };
}

function buildFordHorocycle(num, den) {
  if (den === 0) {
    // ∞ = 1/0: line Im(w) = 1 maps to circle centered at (0.5, 0), radius 0.5, tangent at (1, 0)
    return {
      label: '∞',
      num: 1,
      den: 0,
      boundaryPoint: [1, 0],
      center: [0.5, 0],
      radius: 0.5,
    };
  }
  const x = num / den;
  const radUHP = 1 / (2 * den * den);
  const z0 = cayleyToDisk(x, 0);
  const zTop = cayleyToDisk(x, 2 * radUHP);
  const zSide = cayleyToDisk(x + radUHP, radUHP);
  const circ = circumcircle2D(z0, zTop, zSide) || { cx: z0[0] * 0.9, cy: z0[1] * 0.9, r: 0.1 };
  return {
    label: den === 1 ? String(num) : `${num}/${den}`,
    num,
    den,
    boundaryPoint: z0,
    center: [circ.cx, circ.cy],
    radius: circ.r,
  };
}

export function buildIdealFareyTiling(depthInput = 2) {
  const depth = clampInt(depthInput, 1, 3, 2);
  const fracMap = new Map();

  const registerFrac = (num, den) => {
    const key = den === 0 ? '1/0' : `${num}/${den}`;
    if (!fracMap.has(key)) {
      fracMap.set(key, { key, ...buildFordHorocycle(num, den) });
    }
    return fracMap.get(key);
  };

  // Start with the 4 fundamental Farey sectors around ∂𝔻²:
  // ∞ = 1/0, 0 = 0/1, 1 = 1/1, -1 = -1/1
  const fInfPos = { n: 1, d: 0 };
  const fInfNeg = { n: -1, d: 0 };
  const fZero = { n: 0, d: 1 };
  const fOne = { n: 1, d: 1 };
  const fNegOne = { n: -1, d: 1 };

  const idealTriangles = [];
  const edgeDedup = new Set();
  const geodesicEdges = [];

  const addGeodesic = (fa, fb, shell) => {
    const ka = fa.d === 0 ? '1/0' : `${fa.n}/${fa.d}`;
    const kb = fb.d === 0 ? '1/0' : `${fb.n}/${fb.d}`;
    const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    if (edgeDedup.has(key)) return;
    edgeDedup.add(key);
    const za = registerFrac(fa.n, fa.d).boundaryPoint;
    const zb = registerFrac(fb.n, fb.d).boundaryPoint;
    geodesicEdges.push({
      fromLabel: ka,
      toLabel: kb,
      shell,
      arc: sampleGeodesicArc(za, zb, 14),
    });
  };

  const addTriangle = (f1, f2, f3, shell) => {
    const z1 = registerFrac(f1.n, f1.d).boundaryPoint;
    const z2 = registerFrac(f2.n, f2.d).boundaryPoint;
    const z3 = registerFrac(f3.n, f3.d).boundaryPoint;
    addGeodesic(f1, f2, shell);
    addGeodesic(f2, f3, shell);
    addGeodesic(f3, f1, shell);
    const a12 = sampleGeodesicArc(z1, z2, 9);
    const a23 = sampleGeodesicArc(z2, z3, 9);
    const a31 = sampleGeodesicArc(z3, z1, 9);
    const polygonSampled = [
      ...a12.slice(0, -1),
      ...a23.slice(0, -1),
      ...a31.slice(0, -1),
    ];
    // Hyperbolic barycenter (average of arc midpoints pulled slightly toward center)
    const m1 = a12[Math.floor(a12.length / 2)];
    const m2 = a23[Math.floor(a23.length / 2)];
    const m3 = a31[Math.floor(a31.length / 2)];
    const center = [(m1[0] + m2[0] + m3[0]) / 3, (m1[1] + m2[1] + m3[1]) / 3];
    idealTriangles.push({
      id: idealTriangles.length,
      shell,
      fractions: [
        f1.d === 0 ? '∞' : f1.d === 1 ? String(f1.n) : `${f1.n}/${f1.d}`,
        f2.d === 0 ? '∞' : f2.d === 1 ? String(f2.n) : `${f2.n}/${f2.d}`,
        f3.d === 0 ? '∞' : f3.d === 1 ? String(f3.n) : `${f3.n}/${f3.d}`,
      ],
      center,
      vertices: [z1, z2, z3],
      polygonSampled,
    });
    return idealTriangles.length - 1;
  };

  const dualTreeEdges = [];
  const subdivideSector = (leftF, rightF, parentTriId, level) => {
    if (level > depth) return;
    const med = { n: leftF.n + rightF.n, d: leftF.d + rightF.d };
    const triId = addTriangle(leftF, med, rightF, level);
    if (parentTriId >= 0) {
      dualTreeEdges.push({
        from: parentTriId,
        to: triId,
        arc: sampleGeodesicArc(idealTriangles[parentTriId].center, idealTriangles[triId].center, 7),
      });
    }
    subdivideSector(leftF, med, triId, level + 1);
    subdivideSector(med, rightF, triId, level + 1);
  };

  // Two root ideal triangles meeting along the diameter (0, ∞)
  const rootPos = addTriangle(fZero, fOne, fInfPos, 0);
  const rootNeg = addTriangle(fInfNeg, fNegOne, fZero, 0);
  dualTreeEdges.push({
    from: rootPos,
    to: rootNeg,
    arc: sampleGeodesicArc(idealTriangles[rootPos].center, idealTriangles[rootNeg].center, 7),
  });

  // Recursively subdivide all 4 outer Farey intervals via mediants
  subdivideSector(fZero, fOne, rootPos, 1);
  subdivideSector(fOne, fInfPos, rootPos, 1);
  subdivideSector(fInfNeg, fNegOne, rootNeg, 1);
  subdivideSector(fNegOne, fZero, rootNeg, 1);

  const horocycles = [...fracMap.values()];
  const gb = computeGaussBonnetDefect(Infinity, 3);

  return {
    schlafli: '{∞, 3}',
    dualSchlafli: '{3, ∞}',
    depth,
    gaussBonnet: gb,
    tiles: idealTriangles,
    edges: geodesicEdges,
    horocycles,
    dualEdges: dualTreeEdges,
    totalHyperbolicArea: idealTriangles.length * Math.PI,
  };
}

// ============================================================================
// 3. Curvature Trichotomy Helpers (Spherical {3,5} & Euclidean {6,3})
// ============================================================================

function buildSphericalIcosahedron() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ];
  const radius = 1.48;
  const vertices = rawVerts.map(([x, y, z]) => {
    const n = Math.hypot(x, y, z);
    return [(x / n) * radius, (y / n) * radius, (z / n) * radius];
  });
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const edgeSet = new Set();
  const edges = [];
  for (const [a, b, c] of faces) {
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = `${Math.min(u, v)}-${Math.max(u, v)}`;
      if (!edgeSet.has(k)) {
        edgeSet.add(k);
        // Sample great-circle spherical geodesic arc on S²
        const pA = vertices[u];
        const pB = vertices[v];
        const arc = [];
        for (let s = 0; s <= 8; s += 1) {
          const t = s / 8;
          const mx = pA[0] * (1 - t) + pB[0] * t;
          const my = pA[1] * (1 - t) + pB[1] * t;
          const mz = pA[2] * (1 - t) + pB[2] * t;
          const mn = Math.hypot(mx, my, mz) || 1;
          arc.push([(mx / mn) * radius, (my / mn) * radius, (mz / mn) * radius]);
        }
        edges.push({ from: u, to: v, arc });
      }
    }
  }
  return {
    curvatureK: 1,
    schlafli: '{3, 5}',
    gaussBonnet: computeGaussBonnetDefect(3, 5),
    radius,
    vertices,
    faces,
    edges,
    eulerCharacteristic: 2,
  };
}

function buildEuclideanHexTiling(rings = 2) {
  const hexRadius = 0.38;
  const dx = hexRadius * 1.5;
  const dy = hexRadius * Math.sqrt(3);
  const tiles = [];

  for (let q = -rings; q <= rings; q += 1) {
    for (let r = -rings; r <= rings; r += 1) {
      const s = -q - r;
      const shell = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      if (shell > rings) continue;
      const cx = dx * q;
      const cy = dy * (r + q * 0.5);
      const vertices = Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2;
        return [cx + Math.cos(a) * hexRadius, cy + Math.sin(a) * hexRadius];
      });
      tiles.push({
        id: tiles.length,
        shell,
        center: [cx, cy],
        vertices,
      });
    }
  }

  return {
    curvatureK: 0,
    schlafli: '{6, 3}',
    gaussBonnet: computeGaussBonnetDefect(6, 3),
    tiles,
    hexRadius,
  };
}

// ============================================================================
// Parameter Schema & Instance Builder
// ============================================================================

const PARAM_DEFS = {
  depth: {
    id: 'depth',
    label: 'BFS Tiling Shell Depth',
    type: 'range',
    min: 1,
    max: 3,
    step: 1,
    defaultValue: 2,
    half: true,
  },
  showDual: {
    id: 'showDual',
    label: 'Show Dual {q, p} Overlay',
    type: 'toggle',
    defaultValue: false,
    half: true,
  },
  panX: {
    id: 'panX',
    label: 'Möbius Isometric Pan X',
    type: 'range',
    min: -0.55,
    max: 0.55,
    step: 0.05,
    defaultValue: 0,
    half: true,
  },
  panY: {
    id: 'panY',
    label: 'Möbius Isometric Pan Y',
    type: 'range',
    min: -0.55,
    max: 0.55,
    step: 0.05,
    defaultValue: 0,
    half: true,
  },
  curvatureK: {
    id: 'curvatureK',
    label: 'Gaussian Curvature K',
    type: 'select',
    defaultValue: '-1',
    options: [
      { value: '1', label: 'K = +1 · Spherical {3, 5} (Excess > 0)' },
      { value: '0', label: 'K = 0 · Euclidean {6, 3} (Flat Defect = 0)' },
      { value: '-1', label: 'K = −1 · Hyperbolic {7, 3} (Defect < 0)' },
    ],
  },
};

function buildInstance(presetId, params = {}) {
  const pid = presetId || 'poincare-7-3';
  const depth = clampInt(params.depth ?? 2, 1, 3, 2);
  const panX = clampNum(params.panX ?? 0, -0.55, 0.55, 0);
  const panY = clampNum(params.panY ?? 0, -0.55, 0.55, 0);
  const showDual = Boolean(params.showDual);

  if (pid === 'poincare-5-4') {
    const tiling = buildHyperbolicTiling(5, 4, depth, panX, panY);
    return {
      id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-5-4-d${depth}`,
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      presetId: 'poincare-5-4',
      name: 'Right-Angled Pentagonal Tiling {5, 4}',
      source: 'preset',
      data: { mode: 'poincare-disk', showDual, ...tiling },
      meta: { p: 5, q: 4, depth, panX, panY, showDual },
    };
  }

  if (pid === 'poincare-4-5') {
    const tiling = buildHyperbolicTiling(4, 5, depth, panX, panY);
    return {
      id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-4-5-d${depth}`,
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      presetId: 'poincare-4-5',
      name: 'Order-5 Square Tiling {4, 5} (Dual of {5,4})',
      source: 'preset',
      data: { mode: 'poincare-disk', showDual, ...tiling },
      meta: { p: 4, q: 5, depth, panX, panY, showDual },
    };
  }

  if (pid === 'hyperboloid-lift') {
    const liftDepth = clampInt(params.depth ?? 2, 1, 3, 2);
    const tiling = buildHyperbolicTiling(7, 3, liftDepth, panX, panY);
    return {
      id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-hyperboloid-d${liftDepth}`,
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      presetId: 'hyperboloid-lift',
      name: 'Minkowski Hyperboloid Model ℍ² ⊂ ℝ^{2,1}',
      source: 'preset',
      data: { mode: 'hyperboloid-lift', showDual, ...tiling },
      meta: { p: 7, q: 3, depth: liftDepth, panX, panY, showDual },
    };
  }

  if (pid === 'ideal-farey-tiling') {
    const farey = buildIdealFareyTiling(depth);
    return {
      id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-farey-d${depth}`,
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      presetId: 'ideal-farey-tiling',
      name: 'Ideal Triangle & Horocycle Tiling {∞, 3}',
      source: 'preset',
      data: { mode: 'ideal-farey', showDual, ...farey },
      meta: { depth, showDual },
    };
  }

  if (pid === 'curvature-trichotomy') {
    const kVal = ['1', '0', '-1'].includes(String(params.curvatureK))
      ? Number(params.curvatureK)
      : -1;
    if (kVal === 1) {
      const sph = buildSphericalIcosahedron();
      return {
        id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-curvature-pos`,
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        presetId: 'curvature-trichotomy',
        name: 'Gauss–Bonnet Curvature · Spherical S² {3, 5} (K = +1)',
        source: 'preset',
        data: { mode: 'curvature-spherical', ...sph },
        meta: { curvatureK: '1' },
      };
    }
    if (kVal === 0) {
      const euc = buildEuclideanHexTiling(2);
      return {
        id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-curvature-zero`,
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        presetId: 'curvature-trichotomy',
        name: 'Gauss–Bonnet Curvature · Euclidean ℝ² {6, 3} (K = 0)',
        source: 'preset',
        data: { mode: 'curvature-euclidean', ...euc },
        meta: { curvatureK: '0' },
      };
    }
    const hyp = buildHyperbolicTiling(7, 3, 2, 0, 0);
    return {
      id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-curvature-neg`,
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      presetId: 'curvature-trichotomy',
      name: 'Gauss–Bonnet Curvature · Hyperbolic ℍ² {7, 3} (K = −1)',
      source: 'preset',
      data: { mode: 'poincare-disk', curvatureK: -1, showDual: false, ...hyp },
      meta: { curvatureK: '-1' },
    };
  }

  // Default: 'poincare-7-3'
  const tiling = buildHyperbolicTiling(7, 3, depth, panX, panY);
  return {
    id: `${HYPERBOLIC_GEOMETRY_PLUGIN_ID}-7-3-d${depth}`,
    structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
    presetId: 'poincare-7-3',
    name: 'Heptagonal Hyperbolic Tiling {7, 3}',
    source: 'preset',
    data: { mode: 'poincare-disk', showDual, ...tiling },
    meta: { p: 7, q: 3, depth, panX, panY, showDual },
  };
}

export const hyperbolicGeometryPlugin = {
  id: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
  name: 'Non-Euclidean & Hyperbolic Geometry',
  shortName: 'Hyperbolic ℍ²',
  category: 'graphs-geometry',
  version: '1.0.0',
  phase: 'P8.6',
  status: 'live',
  accent: '#ec4899',
  symbol: 'ℍ',
  summary:
    'Poincaré disk {p,q} tilings, Minkowski hyperboloid ℍ², isometric Möbius pans & Gauss–Bonnet curvature.',
  presets: [
    { id: 'poincare-7-3', name: 'Heptagonal Hyperbolic Tiling {7, 3}' },
    { id: 'poincare-5-4', name: 'Right-Angled Pentagonal Tiling {5, 4} (90° Corners)' },
    { id: 'poincare-4-5', name: 'Order-5 Square Tiling {4, 5} (Dual of {5,4})' },
    { id: 'hyperboloid-lift', name: 'Minkowski Hyperboloid Model ℍ² ⊂ ℝ^{2,1}' },
    { id: 'ideal-farey-tiling', name: 'Ideal Triangle & Horocycle Tiling {∞, 3}' },
    { id: 'curvature-trichotomy', name: 'Gauss–Bonnet Curvature Comparator (K = +1, 0, −1)' },
  ],
  paramSchema: Object.values(PARAM_DEFS),
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Tile Centers CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  getParamSchema(instance) {
    const pid = instance?.presetId || 'poincare-7-3';
    if (pid === 'curvature-trichotomy') return [PARAM_DEFS.curvatureK];
    if (pid === 'ideal-farey-tiling') return [PARAM_DEFS.depth, PARAM_DEFS.showDual];
    return [PARAM_DEFS.depth, PARAM_DEFS.showDual, PARAM_DEFS.panX, PARAM_DEFS.panY];
  },

  createDefault(params = {}) {
    return this.getPreset('poincare-7-3', params);
  },

  getPreset(presetId, params = {}) {
    return buildInstance(presetId || 'poincare-7-3', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No geometric data', items: [] };

    const gb = d.gaussBonnet;
    if (d.mode === 'curvature-spherical') {
      return {
        summary: `K=+1 · S² {3,5} · Excess +π/5 per triangle · χ=2`,
        items: [
          {
            key: 'curvature',
            label: 'Gaussian Curvature K',
            value: 'K = +1 (Spherical S²)',
            badge: 'Positive curvature · (p−2)(q−2) < 4',
            tone: 'good',
          },
          {
            key: 'angle-sum',
            label: 'Triangle Angle Sum',
            value: `${fmtPi(gb.angleSum)} (${Math.round((gb.angleSum * 180) / Math.PI)}°)`,
            badge: `Euclidean = π (180°)`,
          },
          {
            key: 'excess',
            label: 'Gauss–Bonnet Excess',
            value: `+${fmtPi(gb.defect)}`,
            badge: `20 × π/5 = 4π = 2πχ(S²)`,
            tone: 'good',
          },
          {
            key: 'corner',
            label: 'Interior Vertex Angle',
            value: `${Math.round((gb.interiorAngle * 180) / Math.PI)}°`,
            badge: `5 equilateral triangles / vertex`,
          },
          {
            key: 'topology',
            label: 'Icosahedron Mesh',
            value: `12V · 30E · 20F`,
            badge: `Euler χ = 12 − 30 + 20 = 2`,
          },
        ],
      };
    }

    if (d.mode === 'curvature-euclidean') {
      return {
        summary: `K=0 · ℝ² {6,3} · Defect 0 · ${d.tiles.length} hexagons`,
        items: [
          {
            key: 'curvature',
            label: 'Gaussian Curvature K',
            value: 'K = 0 (Flat ℝ²)',
            badge: 'Zero curvature · (6−2)(3−2) = 4',
            tone: 'info',
          },
          {
            key: 'angle-sum',
            label: 'Hexagon Angle Sum',
            value: `${fmtPi(gb.angleSum)} (720°)`,
            badge: `Exact Euclidean (6−2)π`,
          },
          {
            key: 'defect',
            label: 'Gauss–Bonnet Defect',
            value: '0',
            badge: 'Parallel postulate holds uniquely',
            tone: 'good',
          },
          {
            key: 'corner',
            label: 'Interior Corner Angle',
            value: '120° (2π/3)',
            badge: '3 hexagons per vertex',
          },
          {
            key: 'growth',
            label: 'Polynomial Growth',
            value: `${d.tiles.length} tiles`,
            badge: 'Shell counts: 1, 6, 12 (linear)',
          },
        ],
      };
    }

    if (d.mode === 'ideal-farey') {
      return {
        summary: `{∞, 3} · ${d.tiles.length} ideal triangles · ${d.horocycles.length} Ford horocycles`,
        items: [
          {
            key: 'schlafli',
            label: 'Ideal Tiling Symbol',
            value: '{∞, 3}',
            badge: 'All vertices on ∂𝔻² at infinity',
            tone: 'good',
          },
          {
            key: 'area',
            label: 'Ideal Triangle Area',
            value: 'π (Exact Constant)',
            badge: `Total area = ${d.tiles.length}π`,
            tone: 'good',
          },
          {
            key: 'defect',
            label: 'Gauss–Bonnet Defect',
            value: '−π (0° + 0° + 0°)',
            badge: 'Maximum hyperbolic triangle area',
          },
          {
            key: 'horocycles',
            label: 'Tangent Ford Horocycles',
            value: String(d.horocycles.length),
            badge: 'Farey neighbors |ad − bc| = 1',
          },
          {
            key: 'dual',
            label: 'Dual Infinite Tree {3, ∞}',
            value: `${d.dualEdges.length} edges`,
            badge: 'PSL(2, ℤ) modular group Cayley tree',
          },
        ],
      };
    }

    // Poincaré Disk {p, q} or Minkowski Hyperboloid Lift
    const degCorner = Math.round((gb.interiorAngle * 180) / Math.PI * 10) / 10;
    const isHyperboloid = d.mode === 'hyperboloid-lift';
    return {
      summary: `${d.schlafli} · K=−1 · Area=${fmtPi(gb.hyperbolicArea)} · ${d.tiles.length} tiles`,
      items: [
        {
          key: 'schlafli',
          label: isHyperboloid ? 'Minkowski Model ℍ²' : 'Schläfli Tiling {p, q}',
          value: isHyperboloid ? `t²−x²−y²=1 · ${d.schlafli}` : `${d.schlafli} (K = −1)`,
          badge: `Dual: ${d.dualSchlafli} · (p−2)(q−2)=${(d.p - 2) * (d.q - 2)} > 4`,
          tone: 'good',
        },
        {
          key: 'gb-defect',
          label: 'Gauss–Bonnet Defect',
          value: fmtPi(gb.defect),
          badge: `Corner ${degCorner}° · Sum ${fmtPi(gb.angleSum)} < ${fmtPi(gb.euclideanSum)}`,
          tone: 'warn',
        },
        {
          key: 'hyp-area',
          label: 'Tile Hyperbolic Area',
          value: `${fmtPi(gb.hyperbolicArea)} (${gb.hyperbolicArea.toFixed(3)})`,
          badge: `Edge length d_ℍ = ${d.edgeLengthHyperbolic.toFixed(3)}`,
        },
        {
          key: 'growth',
          label: 'Exponential Shell Growth',
          value: `${d.tiles.length} tiles`,
          badge: `Shells: ${(d.shellCounts || []).join(' → ')}`,
          tone: 'info',
        },
        {
          key: 'isometry',
          label: 'Möbius Isometric Shift',
          value: `d_ℍ(0, a) = ${d.panHyperbolicShift.toFixed(3)}`,
          badge: isHyperboloid ? 'Stereographic ray lift active' : 'All distances strictly invariant',
          tone: 'good',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) {
      return normalizeSoundproofSpec({
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        instanceId: 'default',
        title: 'Hyperbolic Soundproof',
        channels: [
          { index: 0, label: 's0', freqRatio: 1 },
          { index: 1, label: 's1', freqRatio: 1.5 },
        ],
        steps: [
          { index: 0, label: 't0', voices: [{ channel: 0, weight: 1 }] },
          { index: 1, label: 't1', voices: [{ channel: 1, weight: 1 }] },
        ],
      });
    }

    if (d.mode === 'curvature-spherical') {
      const channels = Array.from({ length: 6 }, (_, i) => ({
        index: i,
        label: `v${i + 1}`,
        pitchIndex: i,
        freqRatio: 1 + i * 0.16,
      }));
      const steps = d.faces.slice(0, 10).map((face, idx) => ({
        index: idx,
        label: `F${idx + 1}`,
        durationMult: 1,
        voices: face.map((v) => ({ channel: v % 6, weight: 0.9, label: `v${v}` })),
      }));
      return normalizeSoundproofSpec({
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        instanceId: instance.id,
        title: 'Spherical {3, 5} Soundproof',
        axisTimeLabel: 'Spherical Triangles',
        axisPitchLabel: 'Icosahedral Harmonics',
        dualityTheorem: 'Spherical duality {3, 5} ↔ {5, 3} exchanges icosahedron faces with dodecahedron vertices.',
        channels,
        steps,
      });
    }

    if (d.mode === 'curvature-euclidean') {
      const channels = Array.from({ length: 6 }, (_, i) => ({
        index: i,
        label: `h${i + 1}`,
        pitchIndex: i,
        freqRatio: 1 + (i / 6) * 0.75,
      }));
      const steps = d.tiles.slice(0, 10).map((t, idx) => ({
        index: idx,
        label: `hex${idx}`,
        durationMult: t.shell === 0 ? 1.2 : 0.95,
        voices: [
          { channel: idx % 6, weight: 0.95 },
          { channel: (idx + 2) % 6, weight: 0.78 },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        instanceId: instance.id,
        title: 'Euclidean {6, 3} Honeycomb Soundproof',
        axisTimeLabel: 'Hexagonal Shells',
        axisPitchLabel: 'Flat 6-Fold Harmonics',
        dualityTheorem: 'Euclidean duality {6, 3} ↔ {3, 6} exchanges hexagonal faces with triangular lattice vertices.',
        channels,
        steps,
      });
    }

    // Hyperbolic {p, q}, Hyperboloid, or Ideal Farey {∞, 3}
    const p = Number.isFinite(d.p) ? d.p : 6;
    const q = Number.isFinite(d.q) ? d.q : 3;
    const chanCount = Math.min(8, Math.max(3, p));
    const channels = Array.from({ length: chanCount }, (_, c) => ({
      index: c,
      label: `sec${c + 1}`,
      pitchIndex: c,
      freqRatio: 1 + (c / chanCount) * 0.95,
    }));

    const tiles = (d.tiles || []).slice(0, 14);
    const steps = tiles.map((tile, idx) => {
      const angle = Math.atan2(tile.center[1], tile.center[0]);
      const sector = (((Math.floor(((angle + Math.PI) / (Math.PI * 2)) * chanCount)) % chanCount) + chanCount) % chanCount;
      const shellCh = (tile.shell * 2) % chanCount;
      return {
        index: idx,
        label: `T${idx}(s${tile.shell})`,
        durationMult: tile.shell === 0 ? 1.25 : 0.85,
        voices: [
          { channel: sector, weight: 1.0, label: `θ-sec ${sector}` },
          { channel: shellCh, weight: 0.78, label: `shell ${tile.shell}` },
        ],
      };
    });

    const dualChCount = Math.min(8, Math.max(3, q));
    const dualChannels = Array.from({ length: dualChCount }, (_, c) => ({
      index: c,
      label: `v${c + 1}`,
      pitchIndex: c,
      freqRatio: 1 + (c / dualChCount) * 0.9,
    }));
    const dualSteps = Array.from({ length: Math.min(10, Math.max(3, d.dualEdges?.length || 4)) }, (_, idx) => {
      const de = d.dualEdges?.[idx];
      return {
        index: idx,
        label: `e*${idx + 1}`,
        durationMult: 0.95,
        voices: [
          { channel: (de ? de.from : idx) % dualChCount, weight: 0.92 },
          { channel: (de ? de.to : idx + 1) % dualChCount, weight: 0.84 },
        ],
      };
    });

    return normalizeSoundproofSpec({
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      instanceId: instance.id,
      title: `${d.schlafli} Hyperbolic Soundproof`,
      axisTimeLabel: 'Hyperbolic BFS Shells',
      axisPitchLabel: `Angular Sectors & Curvature (${d.schlafli})`,
      dualityTheorem: `Hyperbolic Schläfli duality ${d.schlafli} ↔ ${d.dualSchlafli} swaps polygon faces with vertex stars.`,
      channels,
      steps,
      dualSpec: {
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        instanceId: `${instance.id}-dual`,
        title: `Dual ${d.dualSchlafli} Hyperbolic Soundproof`,
        axisTimeLabel: 'Dual Geodesic Edges',
        axisPitchLabel: `Vertex-Star Harmonics (${d.dualSchlafli})`,
        channels: dualChannels,
        steps: dualSteps,
      },
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) {
      return {
        name: 'Empty Hyperbolic Structure',
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        incidenceMatrix: [[1, 0], [0, 1]],
        rowLabels: ['r1', 'r2'],
        colLabels: ['c1', 'c2'],
        tableRows: [],
        payload: {},
      };
    }

    if (d.mode === 'curvature-spherical') {
      const n = d.vertices.length;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      for (const e of d.edges) {
        adj[e.from][e.to] = 1;
        adj[e.to][e.from] = 1;
      }
      const inc = d.faces.map((f) => {
        const row = new Array(n).fill(0);
        for (const v of f) row[v] = 1;
        return row;
      });
      return {
        name: instance.name,
        structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        rowLabels: d.faces.map((_, i) => `F${i + 1}`),
        colLabels: d.vertices.map((_, i) => `v${i + 1}`),
        tableRows: d.vertices.map((v, i) => ({ vertex: `v${i + 1}`, x: +v[0].toFixed(3), y: +v[1].toFixed(3), z: +v[2].toFixed(3) })),
        payload: { presetId: 'curvature-trichotomy', curvatureK: '1' },
      };
    }

    const tiles = (d.tiles || []).slice(0, 24);
    const n = tiles.length;
    const adj = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const de of d.dualEdges || []) {
      if (de.from < n && de.to < n) {
        adj[de.from][de.to] = 1;
        adj[de.to][de.from] = 1;
      }
    }
    const maxShell = Math.max(1, ...tiles.map((t) => t.shell));
    const inc = Array.from({ length: maxShell + 1 }, (_, sh) =>
      tiles.map((t) => (t.shell === sh ? 1 : 0))
    );
    return {
      name: instance.name,
      structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,
      incidenceMatrix: inc,
      adjacencyMatrix: adj,
      rowLabels: Array.from({ length: maxShell + 1 }, (_, sh) => `shell-${sh}`),
      colLabels: tiles.map((t) => `T${t.id}`),
      tableRows: tiles.map((t) => ({
        tile: `T${t.id}`,
        shell: t.shell,
        cx: +t.center[0].toFixed(4),
        cy: +t.center[1].toFixed(4),
      })),
      payload: {
        presetId: instance.presetId,
        depth: d.depth ?? 2,
        panX: d.pan?.[0] ?? 0,
        panY: d.pan?.[1] ?? 0,
        showDual: Boolean(d.showDual),
      },
    };
  },

  fromCanonicalExchange(exchange) {
    const p = exchange?.payload || {};
    if (p.presetId) {
      return this.getPreset(p.presetId, p);
    }
    return this.getPreset('poincare-7-3', { depth: 2 });
  },
};
