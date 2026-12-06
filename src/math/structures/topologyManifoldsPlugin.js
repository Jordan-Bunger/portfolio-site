/**
 * P8.6 Wave 1 Pure-JS Plugin: Topological Complexes & Manifolds
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - Simplicial, Vietoris–Rips & Čech Nerve Filtrations with live ε-radius slider
 *     and exact F_2 boundary-matrix Gaussian elimination computing Betti numbers (β₀, β₁, β₂)
 *     and Euler characteristic χ = f₀ - f₁ + f₂ - f₃.
 *   - Parametric 3D Manifolds & Knots: Torus T², Möbius Strip (k half-twists),
 *     Klein Bottle immersion, and Trefoil / (p, q) Torus Knots with link component count gcd(p, q).
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const TOPOLOGY_MANIFOLDS_PLUGIN_ID = 'topology-manifolds';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

// ============================================================================
// Exact F_2 Simplicial Homology Solver (∂₁, ∂₂, ∂₃ -> β₀, β₁, β₂)
// ============================================================================

/**
 * Computes exact matrix rank over GF(2) using sparse BigInt bit-row Gaussian elimination.
 */
export function rankMod2(rowsAsBigInts) {
  const basis = new Map(); // highestSetBit -> rowBigInt
  let rank = 0;
  for (let row of rowsAsBigInts) {
    while (row !== 0n) {
      // Highest bit index via binary string length
      const pivot = row.toString(2).length - 1;
      const existing = basis.get(pivot);
      if (existing !== undefined) {
        row ^= existing;
      } else {
        basis.set(pivot, row);
        rank += 1;
        break;
      }
    }
  }
  return rank;
}

/**
 * Computes exact simplicial homology Betti numbers (β₀, β₁, β₂) over F_2
 * from explicit vertices, 1-simplices (edges), 2-simplices (triangles), and 3-simplices (tetrahedra).
 */
export function computeSimplicialHomology(numVertices, edges, triangles = [], tetrahedra = []) {
  const f0 = numVertices;
  const f1 = edges.length;
  const f2 = triangles.length;
  const f3 = tetrahedra.length;

  const edgeIndex = new Map();
  edges.forEach(([u, v], idx) => {
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    edgeIndex.set(`${a},${b}`, idx);
  });

  const triIndex = new Map();
  triangles.forEach(([a, b, c], idx) => {
    const s = [a, b, c].sort((x, y) => x - y);
    triIndex.set(s.join(','), idx);
  });

  // ∂₁: C₁ -> C₀ (columns are edges, each column has 2 ones at vertices u and v)
  const colsD1 = edges.map(([u, v]) => (1n << BigInt(u)) | (1n << BigInt(v)));
  const r1 = rankMod2(colsD1);

  // ∂₂: C₂ -> C₁ (columns are triangles, each column has 3 ones at its boundary edges)
  const colsD2 = [];
  for (const [a, b, c] of triangles) {
    const s = [a, b, c].sort((x, y) => x - y);
    const e0 = edgeIndex.get(`${s[0]},${s[1]}`);
    const e1 = edgeIndex.get(`${s[0]},${s[2]}`);
    const e2 = edgeIndex.get(`${s[1]},${s[2]}`);
    let col = 0n;
    if (e0 !== undefined) col ^= 1n << BigInt(e0);
    if (e1 !== undefined) col ^= 1n << BigInt(e1);
    if (e2 !== undefined) col ^= 1n << BigInt(e2);
    if (col !== 0n) colsD2.push(col);
  }
  const r2 = rankMod2(colsD2);

  // ∂₃: C₃ -> C₂ (columns are tetrahedra, each column has 4 ones at its boundary faces)
  const colsD3 = [];
  for (const [a, b, c, d] of tetrahedra) {
    const s = [a, b, c, d].sort((x, y) => x - y);
    const faces = [
      `${s[0]},${s[1]},${s[2]}`,
      `${s[0]},${s[1]},${s[3]}`,
      `${s[0]},${s[2]},${s[3]}`,
      `${s[1]},${s[2]},${s[3]}`,
    ];
    let col = 0n;
    for (const fKey of faces) {
      const ti = triIndex.get(fKey);
      if (ti !== undefined) col ^= 1n << BigInt(ti);
    }
    if (col !== 0n) colsD3.push(col);
  }
  const r3 = rankMod2(colsD3);

  const beta0 = Math.max(0, f0 - r1);
  const beta1 = Math.max(0, f1 - r1 - r2);
  const beta2 = Math.max(0, f2 - r2 - r3);
  const euler = f0 - f1 + f2 - f3;

  return {
    fVector: [f0, f1, f2, f3],
    ranks: [r1, r2, r3],
    betti: [beta0, beta1, beta2],
    euler,
  };
}

/**
 * Builds a Vietoris–Rips (clique flag) simplicial complex at scale ε over a 3D point cloud.
 */
export function buildVietorisRipsComplex(points, epsilon) {
  const n = points.length;
  const epsSq = epsilon * epsilon + 1e-9;
  const distSq = (a, b) => {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    const dz = a[2] - b[2];
    return dx * dx + dy * dy + dz * dz;
  };

  const adj = Array.from({ length: n }, () => new Uint8Array(n));
  const edges = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (distSq(points[i], points[j]) <= epsSq) {
        adj[i][j] = 1;
        adj[j][i] = 1;
        edges.push([i, j]);
      }
    }
  }

  const triangles = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (!adj[i][j]) continue;
      for (let k = j + 1; k < n; k += 1) {
        if (adj[i][k] && adj[j][k]) {
          triangles.push([i, j, k]);
        }
      }
    }
  }

  // Include 3-simplices so large-ε complete simplices contract cleanly with exact β₂ = 0!
  const tetrahedra = [];
  if (triangles.length <= 280) {
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        if (!adj[i][j]) continue;
        for (let k = j + 1; k < n; k += 1) {
          if (!adj[i][k] || !adj[j][k]) continue;
          for (let l = k + 1; l < n; l += 1) {
            if (adj[i][l] && adj[j][l] && adj[k][l]) {
              tetrahedra.push([i, j, k, l]);
            }
          }
        }
      }
    }
  }

  const homology = computeSimplicialHomology(n, edges, triangles, tetrahedra);
  return {
    points,
    edges,
    triangles,
    tetrahedra,
    homology,
  };
}

// ============================================================================
// Parametric Manifolds & (p, q) Torus Knots
// ============================================================================

export function buildParametricSurface(kind, params = {}) {
  const uSteps = 36;
  const vSteps = 22;
  const vertices = [];
  const uLines = [];
  const vLines = [];
  const quads = [];

  if (kind === 'torus-manifold') {
    const R = clampNum(params.majorR ?? 1.18, 0.7, 1.6, 1.18);
    const r = clampNum(params.minorR ?? 0.48, 0.2, 0.75, 0.48);
    for (let iu = 0; iu <= uSteps; iu += 1) {
      const u = (iu / uSteps) * Math.PI * 2;
      for (let iv = 0; iv <= vSteps; iv += 1) {
        const v = (iv / vSteps) * Math.PI * 2;
        const x = (R + r * Math.cos(v)) * Math.cos(u);
        const y = r * Math.sin(v);
        const z = (R + r * Math.cos(v)) * Math.sin(u);
        vertices.push([x, y, z, iu / uSteps, iv / vSteps]);
      }
    }
    for (let iu = 0; iu < uSteps; iu += 1) {
      for (let iv = 0; iv < vSteps; iv += 1) {
        const a = iu * (vSteps + 1) + iv;
        const b = (iu + 1) * (vSteps + 1) + iv;
        const c = (iu + 1) * (vSteps + 1) + (iv + 1);
        const d = iu * (vSteps + 1) + (iv + 1);
        quads.push([a, b, c, d]);
      }
    }
    return {
      surfaceKind: 'torus',
      uSteps,
      vSteps,
      vertices,
      quads,
      orientable: true,
      boundaryComponents: 0,
      genus: 1,
      euler: 0,
      betti: [1, 2, 1],
      formula: `(R + r cos v) cos u, r sin v, (R + r cos v) sin u`,
    };
  }

  if (kind === 'mobius-strip') {
    const twists = clampInt(params.twists ?? 1, 1, 5, 1);
    const R = 1.25;
    const halfW = 0.48;
    const uN = 48;
    const vN = 10;
    for (let iu = 0; iu <= uN; iu += 1) {
      const u = (iu / uN) * Math.PI * 2;
      for (let iv = 0; iv <= vN; iv += 1) {
        const v = (iv / vN - 0.5) * 2 * halfW;
        const twistAngle = (twists * u) / 2;
        const rad = R + v * Math.cos(twistAngle);
        const x = rad * Math.cos(u);
        const z = rad * Math.sin(u);
        const y = v * Math.sin(twistAngle);
        vertices.push([x, y, z, iu / uN, iv / vN]);
      }
    }
    for (let iu = 0; iu < uN; iu += 1) {
      for (let iv = 0; iv < vN; iv += 1) {
        const a = iu * (vN + 1) + iv;
        const b = (iu + 1) * (vN + 1) + iv;
        const c = (iu + 1) * (vN + 1) + (iv + 1);
        const d = iu * (vN + 1) + (iv + 1);
        quads.push([a, b, c, d]);
      }
    }
    const orientable = twists % 2 === 0;
    return {
      surfaceKind: 'mobius',
      uSteps: uN,
      vSteps: vN,
      twists,
      vertices,
      quads,
      orientable,
      boundaryComponents: orientable ? 2 : 1,
      genus: orientable ? 0 : 1,
      euler: 0,
      betti: [1, 1, 0],
      formula: `R + v cos(${twists}u/2) · (cos u, sin u), y = v sin(${twists}u/2)`,
    };
  }

  // Klein Bottle (Figure-8 Immersion in R³)
  const uN = 44;
  const vN = 24;
  const r = 1.22;
  for (let iu = 0; iu <= uN; iu += 1) {
    const u = (iu / uN) * Math.PI * 2;
    for (let iv = 0; iv <= vN; iv += 1) {
      const v = (iv / vN) * Math.PI * 2;
      const cosU2 = Math.cos(u / 2);
      const sinU2 = Math.sin(u / 2);
      const sinV = Math.sin(v);
      const sin2V = Math.sin(2 * v);
      const rad = r + (cosU2 * sinV - sinU2 * sin2V) * 0.45;
      const x = rad * Math.cos(u);
      const z = rad * Math.sin(u);
      const y = (sinU2 * sinV + cosU2 * sin2V) * 0.56;
      vertices.push([x, y, z, iu / uN, iv / vN]);
    }
  }
  for (let iu = 0; iu < uN; iu += 1) {
    for (let iv = 0; iv < vN; iv += 1) {
      const a = iu * (vN + 1) + iv;
      const b = (iu + 1) * (vN + 1) + iv;
      const c = (iu + 1) * (vN + 1) + (iv + 1);
      const d = iu * (vN + 1) + (iv + 1);
      quads.push([a, b, c, d]);
    }
  }
  return {
    surfaceKind: 'klein',
    uSteps: uN,
    vSteps: vN,
    vertices,
    quads,
    orientable: false,
    boundaryComponents: 0,
    genus: 2, // Non-orientable genus (demigenus = 2 crosscaps)
    euler: 0,
    betti: [1, 2, 1], // over F_2
    formula: 'Figure-8 Klein Bottle Immersion (non-orientable closed surface, χ = 0)',
    uLines,
    vLines,
  };
}

export function buildTorusKnotCurve(pRaw = 2, qRaw = 3) {
  const p = clampInt(pRaw, 2, 7, 2);
  const q = clampInt(qRaw, 2, 9, 3);
  const components = gcd(p, q);
  const pRed = p / components;
  const qRed = q / components;
  const samplesPerComp = 96;
  const R = 1.12;
  const r = 0.46;

  const curves = [];
  for (let c = 0; c < components; c += 1) {
    const phaseOffset = (c / components) * Math.PI * 2;
    const pts = [];
    for (let i = 0; i < samplesPerComp; i += 1) {
      const t = (i / samplesPerComp) * Math.PI * 2;
      const phi = qRed * t + phaseOffset;
      const theta = pRed * t;
      const rad = R + r * Math.cos(phi);
      pts.push([rad * Math.cos(theta), r * Math.sin(phi), rad * Math.sin(theta)]);
    }
    curves.push(pts);
  }

  const crossingNumber = components === 1 ? Math.min(p * (q - 1), q * (p - 1)) : p * q;
  const isTrefoil = (p === 2 && q === 3) || (p === 3 && q === 2);

  return {
    p,
    q,
    components,
    crossingNumber,
    isTrefoil,
    R,
    r,
    curves,
    formula: `T(${p}, ${q}) · ${components === 1 ? 'Prime Torus Knot' : `${components}-Component Torus Link`}`,
  };
}

// ============================================================================
// Preset Builder
// ============================================================================

function buildTopologyInstance(presetId, params = {}) {
  if (presetId === 'vietoris-rips-circle' || presetId === 'cech-double-loop') {
    const isCech = presetId === 'cech-double-loop';
    const epsilon = clampNum(params.epsilon ?? (isCech ? 0.88 : 0.95), 0.2, 2.7, isCech ? 0.88 : 0.95);
    const points = [];
    const labels = [];

    if (!isCech) {
      // 12-point slightly perturbed 3D circle S¹ (diameter ~2.50, adjacent chord ~0.647)
      const n = 12;
      const R = 1.25;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        points.push([Math.cos(a) * R, Math.sin(a) * R, Math.sin(a * 2) * 0.14]);
        labels.push(`p${i}`);
      }
    } else {
      // 14-point Figure-8 Double Loop (2 circles sharing a pinch bridge, β₁ = 2 around ε ≈ 0.85)
      const leftN = 7;
      const rightN = 7;
      const rLoop = 0.72;
      for (let i = 0; i < leftN; i += 1) {
        const a = (i / leftN) * Math.PI * 2;
        points.push([-0.74 + Math.cos(a) * rLoop, Math.sin(a) * rLoop, Math.sin(a) * 0.14]);
        labels.push(`L${i}`);
      }
      for (let i = 0; i < rightN; i += 1) {
        const a = (i / rightN) * Math.PI * 2 + Math.PI;
        points.push([0.74 + Math.cos(a) * rLoop, Math.sin(a) * rLoop, -Math.sin(a) * 0.14]);
        labels.push(`R${i}`);
      }
    }

    const complex = buildVietorisRipsComplex(points, epsilon);
    const h = complex.homology;
    return {
      id: `${TOPOLOGY_MANIFOLDS_PLUGIN_ID}-${presetId}-${Math.round(epsilon * 100)}`,
      structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
      presetId,
      name: isCech
        ? `Čech Nerve Filtration (ε = ${epsilon.toFixed(2)})`
        : `Vietoris–Rips Filtration S¹ (ε = ${epsilon.toFixed(2)})`,
      source: 'preset',
      data: {
        mode: 'simplicial',
        showBalls: isCech || Boolean(params.showBalls),
        epsilon,
        points,
        labels,
        edges: complex.edges,
        triangles: complex.triangles,
        tetrahedra: complex.tetrahedra,
        homology: h,
        stats: {
          f0: h.fVector[0],
          f1: h.fVector[1],
          f2: h.fVector[2],
          f3: h.fVector[3],
          betti: h.betti,
          euler: h.euler,
          orientable: true,
        },
      },
    };
  }

  if (presetId === 'torus-knot') {
    const p = clampInt(params.knotP ?? 2, 2, 7, 2);
    const q = clampInt(params.knotQ ?? 3, 2, 9, 3);
    const knot = buildTorusKnotCurve(p, q);
    return {
      id: `${TOPOLOGY_MANIFOLDS_PLUGIN_ID}-knot-${p}-${q}`,
      structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
      presetId: 'torus-knot',
      name: knot.isTrefoil ? 'Trefoil Knot T(2, 3)' : `(${p}, ${q}) Torus ${knot.components === 1 ? 'Knot' : 'Link'}`,
      source: 'preset',
      data: {
        mode: 'knot',
        ...knot,
        stats: {
          betti: [knot.components, knot.components, 0],
          euler: 0,
          orientable: true,
          crossingNumber: knot.crossingNumber,
          components: knot.components,
        },
      },
    };
  }

  // Parametric manifold: Torus, Möbius Strip, or Klein Bottle
  const surf = buildParametricSurface(presetId, params);
  const nameMap = {
    'torus-manifold': 'Torus Manifold T² (Genus 1)',
    'mobius-strip': `Möbius Strip (${surf.twists} Half-Twist${surf.twists > 1 ? 's' : ''})`,
    'klein-bottle': 'Klein Bottle Immersion (Non-Orientable)',
  };
  return {
    id: `${TOPOLOGY_MANIFOLDS_PLUGIN_ID}-${presetId}`,
    structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
    presetId,
    name: nameMap[presetId] || 'Parametric Manifold',
    source: 'preset',
    data: {
      mode: 'manifold',
      ...surf,
      stats: {
        betti: surf.betti,
        euler: surf.euler,
        orientable: surf.orientable,
        boundaryComponents: surf.boundaryComponents,
        genus: surf.genus,
      },
    },
  };
}

export const topologyManifoldsPlugin = {
  id: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
  name: 'Topological Complexes & Manifolds',
  shortName: 'Topology & Knots',
  category: 'algebra-topology',
  phase: 'P8.6',
  status: 'live',
  accent: '#ec4899',
  symbol: '∮',
  summary:
    'Vietoris–Rips & Čech simplicial filtrations with live ε-radius slider & exact F₂ Betti numbers (β₀, β₁, β₂), plus Torus, Möbius, Klein Bottle & (p, q) Torus Knots.',
  presets: [
    { id: 'vietoris-rips-circle', name: 'Vietoris–Rips Filtration (S¹ Loop · Live ε)' },
    { id: 'cech-double-loop', name: 'Čech Nerve Balls (Figure-8 · β₁ = 2)' },
    { id: 'torus-knot', name: 'Trefoil & (p, q) Torus Knots' },
    { id: 'mobius-strip', name: 'Möbius Strip (Non-Orientable Surface)' },
    { id: 'klein-bottle', name: 'Klein Bottle (Figure-8 Immersion)' },
    { id: 'torus-manifold', name: 'Torus Manifold T² (S¹ × S¹)' },
  ],
  paramSchema: [
    {
      id: 'epsilon',
      label: 'Filtration Radius ε (Rips/Čech)',
      type: 'range',
      min: 0.2,
      max: 2.6,
      step: 0.05,
      defaultValue: 0.95,
    },
    {
      id: 'showBalls',
      label: 'Show ε/2 Čech Nerve Balls',
      type: 'toggle',
      defaultValue: true,
    },
    {
      id: 'knotP',
      label: 'Torus Knot p (Meridional)',
      type: 'range',
      min: 2,
      max: 7,
      step: 1,
      defaultValue: 2,
      half: true,
    },
    {
      id: 'knotQ',
      label: 'Torus Knot q (Longitudinal)',
      type: 'range',
      min: 2,
      max: 9,
      step: 1,
      defaultValue: 3,
      half: true,
    },
    {
      id: 'twists',
      label: 'Möbius Half-Twists',
      type: 'range',
      min: 1,
      max: 5,
      step: 1,
      defaultValue: 1,
      half: true,
    },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Simplices / Mesh CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'adjacency-csv', label: '1-Skeleton CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('vietoris-rips-circle', params);
  },

  getPreset(presetId, params = {}) {
    return buildTopologyInstance(presetId || 'vietoris-rips-circle', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No topological data', items: [] };

    if (d.mode === 'simplicial') {
      const [b0, b1, b2] = d.homology.betti;
      const [f0, f1, f2, f3] = d.homology.fVector;
      return {
        summary: `β=(${b0},${b1},${b2}) · χ=${d.homology.euler}`,
        items: [
          {
            key: 'betti',
            label: 'Betti Numbers (β₀, β₁, β₂)',
            value: `(${b0}, ${b1}, ${b2})`,
            badge: b1 > 0 ? `${b1} open 1-cycle${b1 > 1 ? 's' : ''}` : 'Simply connected',
            tone: b1 > 0 ? 'good' : 'neutral',
          },
          {
            key: 'euler',
            label: 'Euler Characteristic χ',
            value: String(d.homology.euler),
            badge: `f₀ - f₁ + f₂ - f₃`,
          },
          {
            key: 'fvec',
            label: 'Simplex f-Vector',
            value: `(${f0}, ${f1}, ${f2}, ${f3})`,
            badge: `${f1} edges · ${f2} triangles`,
          },
          {
            key: 'epsilon',
            label: 'Filtration Scale ε',
            value: d.epsilon.toFixed(2),
            badge: d.showBalls ? 'Čech ε/2 balls active' : 'Vietoris–Rips flag',
          },
        ],
      };
    }

    if (d.mode === 'knot') {
      return {
        summary: `T(${d.p},${d.q}) · ${d.components} comp · c=${d.crossingNumber}`,
        items: [
          {
            key: 'pq',
            label: 'Torus Knot Type',
            value: `T(${d.p}, ${d.q})`,
            badge: d.isTrefoil ? 'Trefoil 3₁' : d.components === 1 ? 'Prime Knot' : 'Torus Link',
            tone: 'good',
          },
          {
            key: 'components',
            label: 'Link Components gcd(p,q)',
            value: String(d.components),
            badge: d.components === 1 ? 'Single closed loop' : `${d.components} linked loops`,
          },
          {
            key: 'crossings',
            label: 'Min Crossing Number',
            value: String(d.crossingNumber),
            badge: `min(p(q-1), q(p-1))`,
          },
          {
            key: 'betti',
            label: 'Homology (β₀, β₁)',
            value: `(${d.components}, ${d.components})`,
            badge: 'S¹ knot complement',
          },
        ],
      };
    }

    const [b0, b1, b2] = d.betti;
    return {
      summary: `${d.orientable ? 'Orientable' : 'Non-Orientable'} · χ=${d.euler} · β=(${b0},${b1},${b2})`,
      items: [
        {
          key: 'orientability',
          label: 'Orientability',
          value: d.orientable ? 'Orientable' : 'Non-Orientable',
          badge: d.orientable ? '2-sided manifold' : '1-sided (contains Möbius)',
          tone: d.orientable ? 'good' : 'warn',
        },
        {
          key: 'betti',
          label: 'F₂ Betti (β₀, β₁, β₂)',
          value: `(${b0}, ${b1}, ${b2})`,
          badge: d.boundaryComponents === 0 ? 'Closed manifold' : `${d.boundaryComponents} boundary loop(s)`,
        },
        {
          key: 'euler',
          label: 'Euler Characteristic χ',
          value: String(d.euler),
          badge: d.orientable ? `Genus g = ${d.genus}` : `Demigenus k = ${d.genus}`,
        },
        {
          key: 'mesh',
          label: 'Parametric Patches',
          value: `${d.quads?.length || 0} quads`,
          badge: `${d.vertices?.length || 0} sampled vertices`,
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'simplicial') {
      const n = Math.min(d.points.length, 14);
      const channels = Array.from({ length: n }, (_, i) => ({
        index: i,
        label: d.labels?.[i] || `v${i}`,
        pitchIndex: i,
      }));
      const facets = d.triangles.length > 0 ? d.triangles.slice(0, 12) : d.edges.slice(0, 12);
      const steps =
        facets.length > 0
          ? facets.map((simplex, idx) => ({
              index: idx,
              label: simplex.length === 3 ? `σ²_${idx + 1}` : `σ¹_${idx + 1}`,
              durationMult: simplex.length === 3 ? 1.15 : 0.85,
              voices: simplex
                .filter((v) => v < n)
                .map((v) => ({ channel: v, weight: 0.95, label: `v${v}` })),
            }))
          : [{ index: 0, label: '0-skel', durationMult: 1, voices: [{ channel: 0, weight: 0.9 }] }];
      return normalizeSoundproofSpec({
        structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Simplicial Soundproof`,
        axisTimeLabel: 'Active Simplices σ',
        axisPitchLabel: 'Point Cloud Vertices',
        dualityTheorem:
          '90° transpose swaps simplex-incidence chords with vertex star coboundaries (∂ ↔ δ cochain duality).',
        channels,
        steps,
      });
    }

    if (d?.mode === 'knot') {
      const p = d.p || 2;
      const q = d.q || 3;
      const totalSteps = Math.min(16, Math.max(6, p * q));
      const channels = Array.from({ length: Math.min(8, p + q) }, (_, i) => ({
        index: i,
        label: `h${i + 1}`,
        pitchIndex: i,
        freqRatio: 1 + (i / Math.max(1, p)) * 0.5,
      }));
      const steps = Array.from({ length: totalSteps }, (_, s) => {
        const voices = [];
        if (s % p === 0) voices.push({ channel: s % channels.length, weight: 1.05, label: 'p-meridian' });
        if (s % q === 0) voices.push({ channel: (s + p) % channels.length, weight: 0.95, label: 'q-longitude' });
        if (voices.length === 0) voices.push({ channel: (s * p) % channels.length, weight: 0.55 });
        return { index: s, label: `t${s + 1}`, durationMult: 1, voices };
      });
      return normalizeSoundproofSpec({
        structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
        instanceId: instance.id,
        title: `T(${p},${q}) Polyrhythmic Knot Soundproof`,
        axisTimeLabel: `Torus Phase (${totalSteps} steps)`,
        axisPitchLabel: `${p}:${q} Winding Harmonics`,
        dualityTheorem: `90° transpose exchanges meridional p=${p} and longitudinal q=${q} winding cycles (T(p,q) ≅ T(q,p) ambient isotopy!).`,
        channels,
        steps,
      });
    }

    // Parametric surface: meridional × longitudinal harmonic grid
    const stepsCount = 8;
    const chanCount = 6;
    const channels = Array.from({ length: chanCount }, (_, c) => ({
      index: c,
      label: `v${c + 1}`,
      pitchIndex: c,
    }));
    const steps = Array.from({ length: stepsCount }, (_, s) => {
      const c1 = s % chanCount;
      const c2 = (d?.orientable ? s + 2 : chanCount - 1 - (s % chanCount)) % chanCount;
      return {
        index: s,
        label: `u${s + 1}`,
        durationMult: 1,
        voices: [
          { channel: c1, weight: 0.95 },
          { channel: c2, weight: 0.8 },
        ],
      };
    });
    return normalizeSoundproofSpec({
      structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Manifold Soundproof`,
      axisTimeLabel: 'u-Meridian Loop',
      axisPitchLabel: 'v-Latitude Fiber',
      dualityTheorem:
        '90° transpose exchanges longitudinal u-cycles with meridional v-fibers (Poincaré duality across surface cycles).',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (d?.mode === 'simplicial') {
      const n = d.points.length;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      for (const [u, v] of d.edges) {
        adj[u][v] = 1;
        adj[v][u] = 1;
      }
      const facets = d.triangles.length > 0 ? d.triangles.slice(0, 24) : d.edges.slice(0, 24);
      const inc = facets.map((simplex) => {
        const row = new Array(n).fill(0);
        for (const v of simplex) row[v] = 1;
        return row;
      });
      return {
        name: instance.name,
        structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        colLabels: d.labels || d.points.map((_, i) => `v${i}`),
        rowLabels: facets.map((s, i) => `σ${s.length - 1}_${i + 1}`),
        payload: {
          mode: 'simplicial',
          epsilon: d.epsilon,
          points: d.points,
          edges: d.edges,
          triangles: d.triangles,
        },
      };
    }

    // Subsampled 1-skeleton for manifolds and knots (12 vertices)
    const sampleN = 12;
    const adj = Array.from({ length: sampleN }, () => new Array(sampleN).fill(0));
    const inc = [];
    for (let i = 0; i < sampleN; i += 1) {
      const nxt = (i + 1) % sampleN;
      adj[i][nxt] = 1;
      adj[nxt][i] = 1;
      const row = new Array(sampleN).fill(0);
      row[i] = 1;
      row[nxt] = 1;
      inc.push(row);
    }
    return {
      name: instance.name,
      structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
      incidenceMatrix: inc,
      adjacencyMatrix: adj,
      colLabels: Array.from({ length: sampleN }, (_, i) => `p${i}`),
      rowLabels: inc.map((_, i) => `e${i + 1}`),
      payload: { presetId: instance.presetId, mode: d?.mode || 'manifold' },
    };
  },

  fromCanonicalExchange(exchange) {
    // Lift any hypergraph/graph incidence matrix directly into a live Simplicial / Nerve Complex!
    const inc = Array.isArray(exchange?.incidenceMatrix) ? exchange.incidenceMatrix : [];
    const numV = Math.max(3, Math.min(14, exchange?.colLabels?.length || inc[0]?.length || 8));
    const points = Array.from({ length: numV }, (_, i) => {
      const a = (i / numV) * Math.PI * 2;
      return [Math.cos(a) * 1.28, Math.sin(a) * 1.28, Math.sin(a * 2) * 0.24];
    });
    const labels = Array.from({ length: numV }, (_, i) => exchange?.colLabels?.[i] || `v${i}`);
    const edgeSet = new Set();
    const edges = [];
    const triSet = new Set();
    const triangles = [];

    const addEdge = (u, v) => {
      if (u === v || u >= numV || v >= numV) return;
      const a = Math.min(u, v);
      const b = Math.max(u, v);
      const key = `${a},${b}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push([a, b]);
      }
    };

    const addTri = (a, b, c) => {
      const s = [a, b, c].sort((x, y) => x - y);
      if (s[0] === s[1] || s[1] === s[2] || s[2] >= numV) return;
      const key = s.join(',');
      if (!triSet.has(key)) {
        triSet.add(key);
        triangles.push(s);
      }
    };

    for (const row of inc) {
      const verts = [];
      for (let j = 0; j < Math.min(numV, row.length); j += 1) {
        if (row[j] > 0) verts.push(j);
      }
      for (let a = 0; a < verts.length; a += 1) {
        for (let b = a + 1; b < verts.length; b += 1) {
          addEdge(verts[a], verts[b]);
          for (let c = b + 1; c < verts.length; c += 1) {
            addTri(verts[a], verts[b], verts[c]);
          }
        }
      }
    }

    const homology = computeSimplicialHomology(numV, edges, triangles, []);
    return {
      id: `${TOPOLOGY_MANIFOLDS_PLUGIN_ID}-nerve-${numV}`,
      structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,
      presetId: 'vietoris-rips-circle',
      name: `${exchange?.name || 'Lifted'} · Simplicial Complex`,
      source: 'converted',
      data: {
        mode: 'simplicial',
        showBalls: false,
        epsilon: 1.0,
        points,
        labels,
        edges,
        triangles,
        tetrahedra: [],
        homology,
        stats: {
          f0: homology.fVector[0],
          f1: homology.fVector[1],
          f2: homology.fVector[2],
          f3: 0,
          betti: homology.betti,
          euler: homology.euler,
          orientable: true,
        },
      },
    };
  },
};
