/**
 * P8.4 Pure-JS Plugin: 2D Polygons, 3D Platonic Polyhedra & nD → 3D Projected Polytopes
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Includes exact 4D→3D stereographic projection with interactive XW/YW/ZW 4D rotation planes
 * for the Tesseract {4,3,3}, 24-Cell {3,4,3}, 16-Cell {3,3,4}, 5-Cell {3,3,3},
 * all 5 Platonic solids with Schläfli dual overlays, Star Polygrams {n/k}, and n-Cubes up to 6D!
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const POLYTOPES_PLUGIN_ID = 'polytopes-geometry';

const PHI = (1 + Math.sqrt(5)) / 2;

function clampInt(n, lo, hi, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

function clampNum(n, lo, hi, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Rotates an n-dimensional point in 4D planes (XW, YW, ZW) and projects stereographically to 3D!
 */
export function projectNDTo3D(coords, { angleXW = 0, angleYW = 0, angleZW = 0, wDist = 2.8 } = {}) {
  const v = [...coords];
  while (v.length < 4) v.push(0);

  // Rotate XW
  if (angleXW) {
    const c = Math.cos(angleXW);
    const s = Math.sin(angleXW);
    const x = v[0] * c - v[3] * s;
    const w = v[0] * s + v[3] * c;
    v[0] = x;
    v[3] = w;
  }
  // Rotate YW
  if (angleYW) {
    const c = Math.cos(angleYW);
    const s = Math.sin(angleYW);
    const y = v[1] * c - v[3] * s;
    const w = v[1] * s + v[3] * c;
    v[1] = y;
    v[3] = w;
  }
  // Rotate ZW
  if (angleZW) {
    const c = Math.cos(angleZW);
    const s = Math.sin(angleZW);
    const z = v[2] * c - v[3] * s;
    const w = v[2] * s + v[3] * c;
    v[2] = z;
    v[3] = w;
  }

  // Collapse extra higher dimensions (5D, 6D) via golden-angle orthogonal projection into (x,y,z,w)
  if (v.length > 4) {
    for (let d = 4; d < v.length; d += 1) {
      const a = d * 1.18 + angleXW * 0.65;
      v[0] += v[d] * Math.cos(a) * 0.55;
      v[1] += v[d] * Math.sin(a) * 0.55;
      v[2] += v[d] * Math.cos(a * 1.618) * 0.55;
      v[3] += v[d] * Math.sin(a * 1.618) * 0.4;
    }
  }

  const denom = Math.max(0.55, wDist - v[3]);
  const scale = wDist / denom;
  return [v[0] * scale, v[1] * scale, v[2] * scale, v[3]];
}

function buildEdgesByMinDist(verts, eps = 0.06) {
  let minD2 = Infinity;
  const n = verts.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      let d2 = 0;
      for (let k = 0; k < verts[i].length; k += 1) {
        const diff = verts[i][k] - verts[j][k];
        d2 += diff * diff;
      }
      if (d2 > 1e-6 && d2 < minD2) minD2 = d2;
    }
  }
  const thresh = minD2 * (1 + eps);
  const edges = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      let d2 = 0;
      for (let k = 0; k < verts[i].length; k += 1) {
        const diff = verts[i][k] - verts[j][k];
        d2 += diff * diff;
      }
      if (d2 <= thresh) edges.push([i, j]);
    }
  }
  return edges;
}

function normalizeVertices(verts, targetRadius = 1.15) {
  let maxR = 1e-6;
  for (const v of verts) {
    const r = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    if (r > maxR) maxR = r;
  }
  const s = targetRadius / maxR;
  return verts.map((v) => v.map((x) => Number((x * s).toFixed(5))));
}

function buildHypercubeND(dim) {
  const d = clampInt(dim ?? 4, 2, 6, 4);
  const count = 1 << d;
  const raw = [];
  for (let mask = 0; mask < count; mask += 1) {
    const c = [];
    for (let b = 0; b < d; b += 1) c.push(mask & (1 << b) ? 1 : -1);
    raw.push(c);
  }
  const vertices = normalizeVertices(raw, d >= 5 ? 1.05 : 1.18);
  const edges = [];
  for (let mask = 0; mask < count; mask += 1) {
    for (let b = 0; b < d; b += 1) {
      const nb = mask ^ (1 << b);
      if (nb > mask) edges.push([mask, nb]);
    }
  }
  const schlafli = d === 2 ? '{4}' : `{4,${Array(d - 2).fill('3').join(',')}}`;
  const fVec =
    d === 2 ? [4, 4, 1]
    : d === 3 ? [8, 12, 6]
    : d === 4 ? [16, 32, 24, 8]
    : d === 5 ? [32, 80, 80, 40, 10]
    : [64, 192, 240, 160, 60, 12];
  return {
    title: d === 4 ? '4D Tesseract / Hypercube {4,3,3}' : `${d}D Hypercube ${schlafli} (${count}V · ${edges.length}E)`,
    dimension: d,
    schlafli,
    dualSymbol: d === 4 ? '{3,3,4} (16-Cell)' : `${d}D Orthoplex`,
    fVector: fVec,
    vertices,
    edges,
  };
}

function build24Cell() {
  // 24 vertices: all permutations of (±1, ±1, 0, 0)
  const raw = [];
  for (let i = 0; i < 4; i += 1) {
    for (let j = i + 1; j < 4; j += 1) {
      for (const si of [-1, 1]) {
        for (const sj of [-1, 1]) {
          const v = [0, 0, 0, 0];
          v[i] = si;
          v[j] = sj;
          raw.push(v);
        }
      }
    }
  }
  const vertices = normalizeVertices(raw, 1.15);
  const edges = buildEdgesByMinDist(vertices);
  return {
    title: '4D 24-Cell {3,4,3} (Self-Dual Polychoron)',
    dimension: 4,
    schlafli: '{3,4,3}',
    dualSymbol: '{3,4,3} (Self-Dual!)',
    fVector: [24, 96, 96, 24],
    vertices,
    edges,
  };
}

function build16Cell() {
  const raw = [
    [1, 0, 0, 0], [-1, 0, 0, 0],
    [0, 1, 0, 0], [0, -1, 0, 0],
    [0, 0, 1, 0], [0, 0, -1, 0],
    [0, 0, 0, 1], [0, 0, 0, -1],
  ];
  const vertices = normalizeVertices(raw, 1.25);
  const edges = buildEdgesByMinDist(vertices);
  return {
    title: '4D 16-Cell / Orthoplex {3,3,4}',
    dimension: 4,
    schlafli: '{3,3,4}',
    dualSymbol: '{4,3,3} (Tesseract)',
    fVector: [8, 24, 32, 16],
    vertices,
    edges,
  };
}

function build5Cell() {
  const s5 = Math.sqrt(5);
  const raw = [
    [1, 1, 1, -1 / s5],
    [1, -1, -1, -1 / s5],
    [-1, 1, -1, -1 / s5],
    [-1, -1, 1, -1 / s5],
    [0, 0, 0, 4 / s5],
  ];
  const vertices = normalizeVertices(raw, 1.28);
  const edges = buildEdgesByMinDist(vertices);
  return {
    title: '4D 5-Cell / Pentachoron {3,3,3} (4-Simplex)',
    dimension: 4,
    schlafli: '{3,3,3}',
    dualSymbol: '{3,3,3} (Self-Dual!)',
    fVector: [5, 10, 10, 5],
    vertices,
    edges,
  };
}

function buildPlatonicSolid(solidKey = 'dodecahedron') {
  if (solidKey === 'tetrahedron') {
    const raw = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    const vertices = normalizeVertices(raw, 1.35);
    return {
      title: 'Tetrahedron {3,3} (Self-Dual Platonic Solid)',
      dimension: 3,
      schlafli: '{3,3}',
      dualSymbol: '{3,3} (Self-Dual)',
      fVector: [4, 6, 4],
      vertices,
      edges: buildEdgesByMinDist(vertices),
    };
  }
  if (solidKey === 'cube') {
    const raw = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) raw.push([x, y, z]);
    const vertices = normalizeVertices(raw, 1.32);
    return {
      title: 'Hexahedron / Cube {4,3}',
      dimension: 3,
      schlafli: '{4,3}',
      dualSymbol: '{3,4} (Octahedron)',
      fVector: [8, 12, 6],
      vertices,
      edges: buildEdgesByMinDist(vertices),
    };
  }
  if (solidKey === 'octahedron') {
    const raw = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const vertices = normalizeVertices(raw, 1.38);
    return {
      title: 'Octahedron {3,4}',
      dimension: 3,
      schlafli: '{3,4}',
      dualSymbol: '{4,3} (Cube)',
      fVector: [6, 12, 8],
      vertices,
      edges: buildEdgesByMinDist(vertices),
    };
  }
  if (solidKey === 'icosahedron') {
    const raw = [];
    for (const s1 of [-1, 1]) {
      for (const s2 of [-1, 1]) {
        raw.push([0, s1, s2 * PHI]);
        raw.push([s1, s2 * PHI, 0]);
        raw.push([s2 * PHI, 0, s1]);
      }
    }
    const vertices = normalizeVertices(raw, 1.36);
    return {
      title: 'Icosahedron {3,5} (12V · 30E · 20F)',
      dimension: 3,
      schlafli: '{3,5}',
      dualSymbol: '{5,3} (Dodecahedron)',
      fVector: [12, 30, 20],
      vertices,
      edges: buildEdgesByMinDist(vertices),
    };
  }
  // Dodecahedron {5,3}
  const raw = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) raw.push([x, y, z]);
  for (const s1 of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      raw.push([0, s1 / PHI, s2 * PHI]);
      raw.push([s1 / PHI, s2 * PHI, 0]);
      raw.push([s2 * PHI, 0, s1 / PHI]);
    }
  }
  const vertices = normalizeVertices(raw, 1.36);
  return {
    title: 'Dodecahedron {5,3} (20V · 30E · 12F)',
    dimension: 3,
    schlafli: '{5,3}',
    dualSymbol: '{3,5} (Icosahedron)',
    fVector: [20, 30, 12],
    vertices,
    edges: buildEdgesByMinDist(vertices),
  };
}

function buildPolygonPolygram(sides, step) {
  const n = clampInt(sides ?? 12, 3, 24, 12);
  const k = clampInt(step ?? 5, 1, Math.max(1, Math.floor((n - 1) / 2)), 1);
  const vertices = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [Number((Math.cos(a) * 1.45).toFixed(5)), Number((Math.sin(a) * 1.45).toFixed(5)), 0];
  });
  const edges = [];
  for (let i = 0; i < n; i += 1) {
    edges.push([i, (i + k) % n]);
  }
  const sym = k === 1 ? `{${n}}` : `{${n}/${k}}`;
  return {
    title: k === 1 ? `Regular ${n}-Gon ${sym}` : `Star Polygram ${sym} (${n} Vertices)`,
    dimension: 2,
    schlafli: sym,
    dualSymbol: `${sym} (Self-Dual)`,
    fVector: [n, n, 1],
    vertices,
    edges,
  };
}

export const POLYTOPE_PRESETS = Object.freeze([
  { id: 'tesseract-4d', name: '4D Tesseract {4,3,3} (16V · 32E · Rotating 4D→3D)', tags: ['4d', 'tesseract', 'hypercube', 'polytope', 'geometry', 'schlafli'] },
  { id: 'cell-24-4d', name: '4D 24-Cell {3,4,3} (Self-Dual · 24V · 96E)', tags: ['4d', '24-cell', 'polytope', 'polychoron', 'self-dual', 'geometry'] },
  { id: 'cell-16-4d', name: '4D 16-Cell {3,3,4} (Orthoplex · Dual of Tesseract)', tags: ['4d', '16-cell', 'orthoplex', 'polytope', 'geometry'] },
  { id: 'simplex-5cell-4d', name: '4D 5-Cell {3,3,3} (Pentachoron / 4-Simplex)', tags: ['4d', '5-cell', 'simplex', 'pentachoron', 'polytope'] },
  { id: 'platonic-solids', name: '3D Platonic Solids ({3,3} · {4,3} · {3,4} · {5,3} · {3,5})', tags: ['platonic', 'polyhedra', 'dodecahedron', 'icosahedron', 'octahedron', '3d'] },
  { id: 'regular-polygon-ngon', name: '2D Regular n-Gon & Star Polygram {n/k} (3–24)', tags: ['polygon', 'star', 'polygram', '2d', 'geometry'] },
  { id: 'hypercube-nd', name: 'nD → 3D Hypercube Projection (2D to 6D · up to 64V)', tags: ['nd', '5d', '6d', 'hypercube', 'polytope', 'projection'] },
]);

function computeEulerChar(fVector) {
  return fVector.reduce((sum, count, idx) => sum + (idx % 2 === 0 ? count : -count), 0);
}

function createPolytopeInstance(presetId = 'tesseract-4d', params = {}) {
  const safe = params && typeof params === 'object' ? params : {};
  const preset = POLYTOPE_PRESETS.find((p) => p.id === presetId) || POLYTOPE_PRESETS[0];
  let raw;
  switch (preset.id) {
    case 'cell-24-4d':
      raw = build24Cell();
      break;
    case 'cell-16-4d':
      raw = build16Cell();
      break;
    case 'simplex-5cell-4d':
      raw = build5Cell();
      break;
    case 'platonic-solids':
      raw = buildPlatonicSolid(safe.platonicSolid || 'dodecahedron');
      break;
    case 'regular-polygon-ngon':
      raw = buildPolygonPolygram(safe.polySides ?? 12, safe.polyStep ?? 5);
      break;
    case 'hypercube-nd':
      raw = buildHypercubeND(safe.cubeDim ?? 5);
      break;
    case 'tesseract-4d':
    default:
      raw = buildHypercubeND(4);
      break;
  }

  const angleXW = clampNum(safe.angleXW ?? 0.55, -3.14, 3.14, 0.55);
  const angleYW = clampNum(safe.angleYW ?? 0.3, -3.14, 3.14, 0.3);
  const angleZW = clampNum(safe.angleZW ?? 0, -3.14, 3.14, 0);
  const wDist = clampNum(safe.wDist ?? 2.8, 1.8, 5.0, 2.8);
  const autoSpin4D = safe.autoSpin4D !== false;

  const projected = raw.vertices.map((v) => projectNDTo3D(v, { angleXW, angleYW, angleZW, wDist }));
  const euler = computeEulerChar(raw.fVector);
  const degree = raw.vertices.length > 0 ? Math.round((raw.edges.length * 2) / raw.vertices.length) : 0;

  return {
    id: `${preset.id}:${raw.schlafli}`,
    structureId: POLYTOPES_PLUGIN_ID,
    presetId: preset.id,
    name: raw.title,
    data: {
      ...raw,
      projected,
      angleXW,
      angleYW,
      angleZW,
      wDist,
      autoSpin4D,
      stats: {
        dimension: raw.dimension,
        numV: raw.vertices.length,
        numE: raw.edges.length,
        euler,
        degree,
        fVectorStr: `(${raw.fVector.join(', ')})`,
      },
    },
    meta: { preset: preset.id },
  };
}

export const polytopesPlugin = {
  id: POLYTOPES_PLUGIN_ID,
  category: 'graphs-geometry',
  name: 'Polygons, Polyhedra & 4D Polytopes',
  shortName: 'Polytopes',
  symbol: '◈',
  accent: '#ec4899',
  status: 'live',
  phase: 'P8.4',
  summary:
    '2D polygons & star polygrams, 3D Platonic solids, and live rotating 4D/5D/6D → 3D projected polytopes (Tesseract, 24-Cell, 16-Cell, 5-Cell) with exact Schläfli duality.',
  defaultPresetId: 'tesseract-4d',
  presets: POLYTOPE_PRESETS,

  paramSchema: [
    { id: 'autoSpin4D', label: 'Live 4D XW/YW Rotation', type: 'toggle', defaultValue: true },
    { id: 'angleXW', label: '4D Plane XW (rad)', type: 'range', min: -3.14, max: 3.14, step: 0.08, defaultValue: 0.55 },
    { id: 'angleYW', label: '4D Plane YW (rad)', type: 'range', min: -3.14, max: 3.14, step: 0.08, defaultValue: 0.3 },
    { id: 'wDist', label: '4D Camera Distance w', type: 'range', min: 1.9, max: 4.8, step: 0.1, defaultValue: 2.8 },
    { id: 'platonicSolid', label: 'Platonic Solid', type: 'select', defaultValue: 'dodecahedron', options: [] },
    { id: 'polySides', label: 'Polygon Sides n', type: 'range', min: 3, max: 24, step: 1, defaultValue: 12 },
    { id: 'polyStep', label: 'Star Step k ({n/k})', type: 'range', min: 1, max: 11, step: 1, defaultValue: 5 },
    { id: 'cubeDim', label: 'Hypercube Dimension d', type: 'range', min: 2, max: 6, step: 1, defaultValue: 5 },
  ],

  getParamSchema(instance) {
    const pid = instance?.presetId || 'tesseract-4d';
    const d = instance?.data;
    if (pid === 'platonic-solids') {
      return [
        {
          id: 'platonicSolid',
          label: 'Platonic Solid {p,q}',
          type: 'select',
          defaultValue: 'dodecahedron',
          options: [
            { value: 'tetrahedron', label: 'Tetrahedron {3,3}' },
            { value: 'cube', label: 'Cube {4,3}' },
            { value: 'octahedron', label: 'Octahedron {3,4}' },
            { value: 'dodecahedron', label: 'Dodecahedron {5,3}' },
            { value: 'icosahedron', label: 'Icosahedron {3,5}' },
          ],
        },
      ];
    }
    if (pid === 'regular-polygon-ngon') {
      return [
        { id: 'polySides', label: 'Sides n', type: 'range', half: true, min: 3, max: 24, step: 1, defaultValue: 12 },
        { id: 'polyStep', label: 'Star Step k', type: 'range', half: true, min: 1, max: 11, step: 1, defaultValue: 5 },
      ];
    }
    const out = [];
    if (pid === 'hypercube-nd') {
      out.push({ id: 'cubeDim', label: 'Dimension d (2^d vertices)', type: 'range', min: 2, max: 6, step: 1, defaultValue: 5, format: (v) => `${v}D (${1 << v}V)` });
    }
    if ((d?.dimension ?? 4) >= 4) {
      out.push(
        { id: 'autoSpin4D', label: 'Continuous 4D Plane Rotation', type: 'toggle', defaultValue: true },
        { id: 'angleXW', label: '4D XW Angle', type: 'range', half: true, min: -3.14, max: 3.14, step: 0.08, defaultValue: 0.55 },
        { id: 'angleYW', label: '4D YW Angle', type: 'range', half: true, min: -3.14, max: 3.14, step: 0.08, defaultValue: 0.3 },
        { id: 'wDist', label: '4D Perspective w', type: 'range', min: 1.9, max: 4.8, step: 0.1, defaultValue: 2.8 }
      );
    }
    return out;
  },

  createDefault(params = {}) {
    return createPolytopeInstance('tesseract-4d', params);
  },

  getPreset(presetId, params = {}) {
    return createPolytopeInstance(presetId || 'tesseract-4d', params);
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { items: [] };
    return {
      items: [
        { label: 'Schläfli Symbol', value: d.schlafli, badge: `${d.dimension}D`, tone: 'accent' },
        { label: 'f-Vector', value: d.stats.fVectorStr, tone: 'info' },
        { label: 'Euler χ', value: String(d.stats.euler), badge: d.dimension === 4 ? '4D χ=0 ✓' : d.dimension === 3 ? '3D χ=2 ✓' : '2D', tone: 'good' },
        { label: 'Dual Polytope', value: d.dualSymbol, tone: 'neutral' },
        { label: 'Vertex Degree', value: `${d.stats.degree}-regular`, badge: `${d.stats.numV}V · ${d.stats.numE}E`, tone: 'neutral' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) return normalizeSoundproofSpec({ structureId: POLYTOPES_PLUGIN_ID });
    const n = Math.min(16, d.vertices.length);
    const channels = Array.from({ length: n }, (_, i) => ({
      index: i,
      label: `v${i}`,
      ratio: Number((1 + (i % 12) / 12).toFixed(4)),
    }));
    const adj = Array.from({ length: n }, () => []);
    for (const [u, v] of d.edges) {
      if (u < n && v < n) {
        adj[u].push(v);
        adj[v].push(u);
      }
    }
    const steps = adj.map((nbrs, i) => ({
      index: i,
      label: `v${i}`,
      durationMult: 1,
      voices: nbrs.slice(0, 6).map((j) => ({
        channel: j,
        pitchIndex: j,
        ratio: channels[j].ratio,
        weight: 0.78,
        label: `e(${i},${j})`,
      })),
    }));
    return normalizeSoundproofSpec({
      structureId: POLYTOPES_PLUGIN_ID,
      instanceId: instance.id,
      title: `Polytope Skeleton Soundproof · ${d.schlafli}`,
      axisTimeLabel: 'Polytope Vertices',
      axisPitchLabel: '1-Skeleton Adjacency Channels',
      dualityTheorem: 'Symmetric polytope 1-skeletons are invariant under 90° transpose (A = Aᵀ), reflecting Schläfli regularity.',
      channels,
      steps,
    });
  },

  exportFormats: [
    { id: 'polytope-json', label: 'nD Polytope Vertices & Edges JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
  ],

  serialize(instance) {
    const d = instance?.data;
    if (!d) return '';
    return JSON.stringify(
      {
        schema: 'jordanbunger.info/polytope/v1',
        title: d.title,
        dimension: d.dimension,
        schlafli: d.schlafli,
        fVector: d.fVector,
        vertices: d.vertices,
        edges: d.edges,
      },
      null,
      2
    );
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) return { kind: 'incidence', incidenceMatrix: [[1]] };
    const n = Math.min(12, d.vertices.length);
    const matrix = [];
    for (const [u, v] of d.edges.slice(0, 16)) {
      if (u >= n || v >= n) continue;
      const row = new Array(n).fill(0);
      row[u] = 1;
      row[v] = 1;
      matrix.push(row);
    }
    return {
      kind: 'incidence',
      name: `${d.title} (1-Skeleton)`,
      rowLabels: matrix.map((_, i) => `e${i + 1}`),
      colLabels: Array.from({ length: n }, (_, i) => `v${i}`),
      incidenceMatrix: matrix.length ? matrix : [[1]],
    };
  },

  fromCanonicalExchange() {
    return createPolytopeInstance('tesseract-4d', {});
  },
};
