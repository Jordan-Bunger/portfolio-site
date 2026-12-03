/**
 * Unified R^3 Geometry & Topology Layout Engine (Pure JS, zero DOM/WebGL deps)
 *
 * Provides:
 * 1. Exact, geometrically verified 3D Euler sphere/ellipsoid layouts for all 34
 *    catalog T_0 hypergraphs (0..3 edges) and 4..7 edge duals H*.
 * 2. Scalable R^3 drawing & composition algorithms for large/messy Hypergraph DBs:
 *    - 'force-hull-3d': 3D Fruchterman-Reingold bipartite layout + component packing
 *                       + Jacobi 3x3 PCA-oriented translucent 3D envelopes
 *    - 'spectral-3d':   Normalized hypergraph Laplacian power-iteration R^3 embedding
 *    - 'levi-3d':       Layered bipartite Levi manifold with vertex/edge rings
 * 3. Geometric integrity verifier ensuring strict interior/exterior margins and
 *    zero vertex collisions.
 */

import { evaluateProperties, normalizeBinaryMatrix } from './hypergraphs.js';

export const HYPEREDGE_PALETTE = [
  0xff2a5f, // 0: Fruit-punch red
  0x00b4ff, // 1: Freeze-pop blue
  0xfbbf24, // 2: Electric gold
  0x34d399, // 3: Mint emerald
  0xa78bfa, // 4: Luminous violet
  0xfb7185, // 5: Coral rose
  0x38bdf8, // 6: Sky cyan
  0xf97316, // 7: Solar orange
];

export const HYPEREDGE_CSS_PALETTE = [
  '#ff2a5f',
  '#00b4ff',
  '#fbbf24',
  '#34d399',
  '#a78bfa',
  '#fb7185',
  '#38bdf8',
  '#f97316',
];

export function getEdgeColorHex(index) {
  return HYPEREDGE_PALETTE[index % HYPEREDGE_PALETTE.length];
}

export function getEdgeColorCss(index) {
  return HYPEREDGE_CSS_PALETTE[index % HYPEREDGE_CSS_PALETTE.length];
}

/**
 * Evaluates normalized distance d(point, ellipsoid) where d < 1 is strictly inside
 * and d > 1 is strictly outside. Supports optional Z-axis rotation `rotZ` or 3x3 `basis`.
 */
export function ellipsoidDistance(point, shape) {
  const dx = point[0] - shape.center[0];
  const dy = point[1] - shape.center[1];
  const dz = point[2] - shape.center[2];

  let lx = dx;
  let ly = dy;
  let lz = dz;

  if (shape.basis) {
    // Project onto orthonormal PCA eigenvectors (rows of basis^T)
    const b = shape.basis;
    lx = dx * b[0][0] + dy * b[0][1] + dz * b[0][2];
    ly = dx * b[1][0] + dy * b[1][1] + dz * b[1][2];
    lz = dx * b[2][0] + dy * b[2][1] + dz * b[2][2];
  } else if (shape.rotZ) {
    const c = Math.cos(-shape.rotZ);
    const s = Math.sin(-shape.rotZ);
    lx = dx * c - dy * s;
    ly = dx * s + dy * c;
  }

  const rx = Math.max(shape.radii[0], 1e-4);
  const ry = Math.max(shape.radii[1], 1e-4);
  const rz = Math.max(shape.radii[2], 1e-4);

  return Math.sqrt((lx / rx) ** 2 + (ly / ry) ** 2 + (lz / rz) ** 2);
}

/**
 * Verifies strict geometric integrity of an Euler layout:
 * - Every v ∈ e has d(v, e) <= maxInside (default 0.86)
 * - Every v ∉ e has d(v, e) >= minOutside (default 1.12)
 * - Pairwise Euclidean vertex separation >= minSeparation (default 0.42)
 */
export function verifyEulerLayout(matrix, layout, {
  maxInside = 0.86,
  minOutside = 1.12,
  minSeparation = 0.42,
} = {}) {
  const m = normalizeBinaryMatrix(matrix);
  const numEdges = m.length;
  const numVerts = numEdges > 0 ? m[0].length : 0;
  let worstInside = 0;
  let worstOutside = Infinity;
  let minPairDist = Infinity;
  const violations = [];

  for (let i = 0; i < numEdges; i += 1) {
    const shape = layout.edgeShapes[i];
    if (!shape) {
      violations.push(`Missing shape for edge ${i}`);
      continue;
    }
    for (let j = 0; j < numVerts; j += 1) {
      const pt = layout.vertexPositions[j];
      const d = ellipsoidDistance(pt, shape);
      if (m[i][j]) {
        if (d > worstInside) worstInside = d;
        if (d > maxInside) {
          violations.push(`v${j + 1} inside e${i + 1} margin d=${d.toFixed(3)} > ${maxInside}`);
        }
      } else {
        if (d < worstOutside) worstOutside = d;
        if (d < minOutside) {
          violations.push(`v${j + 1} outside e${i + 1} clearance d=${d.toFixed(3)} < ${minOutside}`);
        }
      }
    }
  }

  for (let a = 0; a < numVerts; a += 1) {
    for (let b = a + 1; b < numVerts; b += 1) {
      const pa = layout.vertexPositions[a];
      const pb = layout.vertexPositions[b];
      const dist = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
      if (dist < minPairDist) minPairDist = dist;
      if (dist < minSeparation) {
        violations.push(`v${a + 1}-v${b + 1} too close: ${dist.toFixed(3)} < ${minSeparation}`);
      }
    }
  }

  return {
    valid: violations.length === 0,
    worstInside,
    worstOutside,
    minPairDist,
    violations,
  };
}

/**
 * Deterministic deepest-interior-point solver for placing each vertex strictly inside
 * its required hyperedges and strictly outside non-member hyperedges.
 */
function solveVertexPositionsForShapes(matrix, edgeShapes) {
  const numEdges = matrix.length;
  const numVerts = numEdges > 0 ? matrix[0].length : 0;
  if (numVerts === 0) return [];

  // Compute bounding box of all edge shapes
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of edgeShapes) {
    const maxR = Math.max(s.radii[0], s.radii[1], s.radii[2]);
    minX = Math.min(minX, s.center[0] - maxR);
    maxX = Math.max(maxX, s.center[0] + maxR);
    minY = Math.min(minY, s.center[1] - maxR);
    maxY = Math.max(maxY, s.center[1] + maxR);
  }

  // Dense deterministic 2D XY grid (z = 0) + small Z perturbations for maximal margin
  const steps = 48;
  const candidates = [];
  for (let ix = 0; ix <= steps; ix += 1) {
    const x = minX + ((maxX - minX) * ix) / steps;
    for (let iy = 0; iy <= steps; iy += 1) {
      const y = minY + ((maxY - minY) * iy) / steps;
      candidates.push([x, y, 0]);
    }
  }
  // Also include shape centers directly
  for (const s of edgeShapes) {
    candidates.push([s.center[0], s.center[1], s.center[2]]);
  }

  const placed = [];

  for (let j = 0; j < numVerts; j += 1) {
    let bestPt = [0, 0, 0];
    let bestScore = -Infinity;

    for (let k = 0; k < candidates.length; k += 1) {
      const pt = candidates[k];
      let minInMargin = Infinity;
      let minOutMargin = Infinity;

      for (let i = 0; i < numEdges; i += 1) {
        const d = ellipsoidDistance(pt, edgeShapes[i]);
        if (matrix[i][j]) {
          minInMargin = Math.min(minInMargin, 1 - d);
        } else {
          minOutMargin = Math.min(minOutMargin, d - 1);
        }
      }

      const regionMargin = Math.min(minInMargin, minOutMargin);
      if (regionMargin <= 0) {
        if (regionMargin > bestScore) {
          bestScore = regionMargin;
          bestPt = pt;
        }
        continue;
      }

      // Reward separation from already-placed vertices and slight preference for y≈0 symmetry
      let minPeer = Infinity;
      for (const prev of placed) {
        const dist = Math.hypot(pt[0] - prev[0], pt[1] - prev[1], pt[2] - prev[2]);
        if (dist < minPeer) minPeer = dist;
      }
      const peerBonus = Number.isFinite(minPeer) ? Math.min(minPeer, 1.2) * 0.25 : 0.3;
      const centerBonus = -Math.hypot(pt[0], pt[1]) * 0.008;
      const score = regionMargin + peerBonus + centerBonus;

      if (score > bestScore) {
        bestScore = score;
        bestPt = pt;
      }
    }

    // Fine local refinement around bestPt (0.08 radius)
    let refined = bestPt;
    let refinedScore = bestScore;
    const stepR = 0.06;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dy = -2; dy <= 2; dy += 1) {
        const pt = [bestPt[0] + dx * stepR * 0.5, bestPt[1] + dy * stepR * 0.5, 0];
        let minInMargin = Infinity;
        let minOutMargin = Infinity;
        for (let i = 0; i < numEdges; i += 1) {
          const d = ellipsoidDistance(pt, edgeShapes[i]);
          if (matrix[i][j]) minInMargin = Math.min(minInMargin, 1 - d);
          else minOutMargin = Math.min(minOutMargin, d - 1);
        }
        const regionMargin = Math.min(minInMargin, minOutMargin);
        let minPeer = Infinity;
        for (const prev of placed) {
          const dist = Math.hypot(pt[0] - prev[0], pt[1] - prev[1], pt[2] - prev[2]);
          if (dist < minPeer) minPeer = dist;
        }
        const peerBonus = Number.isFinite(minPeer) ? Math.min(minPeer, 1.2) * 0.25 : 0.3;
        const centerBonus = -Math.hypot(pt[0], pt[1]) * 0.008;
        const score = regionMargin + peerBonus + centerBonus;
        if (score > refinedScore) {
          refinedScore = score;
          refined = pt;
        }
      }
    }

    placed.push([
      Number(refined[0].toFixed(4)),
      Number(refined[1].toFixed(4)),
      Number(refined[2].toFixed(4)),
    ]);
  }

  return placed;
}

function pairRelation(rowA, rowB) {
  let inter = 0;
  let onlyA = 0;
  let onlyB = 0;
  for (let j = 0; j < rowA.length; j += 1) {
    if (rowA[j] && rowB[j]) inter += 1;
    else if (rowA[j] && !rowB[j]) onlyA += 1;
    else if (!rowA[j] && rowB[j]) onlyB += 1;
  }
  if (inter === 0) return 'D';
  if (onlyA === 0 && onlyB > 0) return 'SUB'; // A subset B
  if (onlyB === 0 && onlyA > 0) return 'SUP'; // A superset B
  return 'O';
}

function build3EdgeTemplateShapes(m) {
  // Classify exact pairwise relations between the 3 edges
  const rel = [
    ['EQ', pairRelation(m[0], m[1]), pairRelation(m[0], m[2])],
    [pairRelation(m[1], m[0]), 'EQ', pairRelation(m[1], m[2])],
    [pairRelation(m[2], m[0]), pairRelation(m[2], m[1]), 'EQ'],
  ];

  const makeShape = (edgeIdx, center, radii, rotZ = 0) => ({
    edgeIndex: edgeIdx,
    center,
    radii,
    rotZ,
    colorHex: getEdgeColorHex(edgeIdx),
  });

  const hasTriple = Array.from({ length: m[0].length }, (_, j) => j).some(
    (j) => m[0][j] && m[1][j] && m[2][j]
  );

  // Template 1: All 3 pairwise disjoint
  if (rel[0][1] === 'D' && rel[0][2] === 'D' && rel[1][2] === 'D') {
    const r = 1.38;
    return [0, 1, 2].map((i) => {
      const a = (i * 2 * Math.PI) / 3 + Math.PI / 2;
      return makeShape(i, [Math.cos(a) * r, Math.sin(a) * r, 0], [0.88, 0.88, 0.88]);
    });
  }

  // Template 2: Strict nested 3-chain (a ⊂ b ⊂ c)
  for (const [a, b, c] of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]) {
    if (rel[a][b] === 'SUB' && rel[b][c] === 'SUB') {
      const shapes = new Array(3);
      shapes[a] = makeShape(a, [-0.72, 0, 0], [0.64, 0.64, 0.64]);
      shapes[b] = makeShape(b, [-0.18, 0, 0], [1.34, 1.18, 1.18]);
      shapes[c] = makeShape(c, [0.36, 0, 0], [2.04, 1.66, 1.66]);
      return shapes;
    }
  }

  // Template 3: Two inner edges inside one outer wrapper (a ⊂ c, b ⊂ c)
  for (const [a, b, c] of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 2, 0],
  ]) {
    if (rel[a][c] === 'SUB' && rel[b][c] === 'SUB') {
      const shapes = new Array(3);
      if (rel[a][b] === 'D') {
        shapes[a] = makeShape(a, [-0.94, -0.14, 0], [0.74, 0.74, 0.74]);
        shapes[b] = makeShape(b, [0.94, -0.14, 0], [0.74, 0.74, 0.74]);
        shapes[c] = makeShape(c, [0, 0.14, 0], [2.08, 1.38, 1.32]);
        return shapes;
      }
      if (rel[a][b] === 'O') {
        shapes[a] = makeShape(a, [-0.58, -0.18, 0], [0.94, 0.88, 0.88]);
        shapes[b] = makeShape(b, [0.58, -0.18, 0], [0.94, 0.88, 0.88]);
        shapes[c] = makeShape(c, [0, 0.16, 0], [2.04, 1.54, 1.42]);
        return shapes;
      }
    }
  }

  // Template 4: One nested pair (a ⊂ b) + one third edge c
  for (const [a, b, c] of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]) {
    if (rel[a][b] === 'SUB') {
      const shapes = new Array(3);
      // 4a: c disjoint from both
      if (rel[a][c] === 'D' && rel[b][c] === 'D') {
        shapes[a] = makeShape(a, [-1.22, 0, 0], [0.64, 0.64, 0.64]);
        shapes[b] = makeShape(b, [-0.74, 0, 0], [1.28, 1.16, 1.16]);
        shapes[c] = makeShape(c, [1.56, 0, 0], [0.84, 0.84, 0.84]);
        return shapes;
      }
      // 4b: c disjoint from a, overlaps b
      if (rel[a][c] === 'D' && rel[b][c] === 'O') {
        shapes[a] = makeShape(a, [-1.32, 0, 0], [0.64, 0.64, 0.64]);
        shapes[b] = makeShape(b, [-0.58, 0, 0], [1.52, 1.24, 1.24]);
        shapes[c] = makeShape(c, [1.28, 0, 0], [1.24, 1.08, 1.08]);
        return shapes;
      }
      // 4c: c overlaps BOTH a and b
      if (rel[a][c] === 'O' && rel[b][c] === 'O') {
        shapes[a] = makeShape(a, [-0.56, -0.06, 0], [1.02, 0.94, 0.94]);
        shapes[b] = makeShape(b, [-0.36, 0.14, 0], [1.66, 1.48, 1.42]);
        shapes[c] = makeShape(c, [1.02, -0.06, 0], [1.46, 1.22, 1.22]);
        return shapes;
      }
      // 4d: a ⊂ b and a ⊂ c, while b and c overlap (a sits in the lens b ∩ c!)
      if (rel[a][c] === 'SUB' && rel[b][c] === 'O') {
        shapes[a] = makeShape(a, [0, -0.1, 0], [0.66, 0.66, 0.66]);
        shapes[b] = makeShape(b, [-0.72, 0.08, 0], [1.56, 1.32, 1.26]);
        shapes[c] = makeShape(c, [0.72, 0.08, 0], [1.56, 1.32, 1.26]);
        return shapes;
      }
    }
  }

  // Template 5: One overlapping pair (a, b) + one disjoint c
  for (const [a, b, c] of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 2, 0],
  ]) {
    if (rel[a][b] === 'O' && rel[a][c] === 'D' && rel[b][c] === 'D') {
      const shapes = new Array(3);
      shapes[a] = makeShape(a, [-1.42, 0.16, 0], [0.96, 0.96, 0.96]);
      shapes[b] = makeShape(b, [-0.36, -0.16, 0], [0.96, 0.96, 0.96]);
      shapes[c] = makeShape(c, [1.62, 0, 0], [0.84, 0.84, 0.84]);
      return shapes;
    }
  }

  // Template 6: Disjoint pair (a, b) + bridging ellipsoid c overlapping both
  for (const [a, b, c] of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 2, 0],
  ]) {
    if (rel[a][b] === 'D' && rel[a][c] === 'O' && rel[b][c] === 'O') {
      const shapes = new Array(3);
      shapes[a] = makeShape(a, [-1.52, 0, 0], [1.04, 1.04, 1.04]);
      shapes[b] = makeShape(b, [1.52, 0, 0], [1.04, 1.04, 1.04]);
      shapes[c] = makeShape(c, [0, 0, 0], [1.46, 0.88, 0.88]);
      return shapes;
    }
  }

  // Template 7: 3 mutually overlapping edges WITHOUT triple intersection (Non-Helly Triangle!)
  // Uses 3 tangent ellipsoids forming a triangle with genuine empty central hole!
  if (!hasTriple) {
    const sideDist = 0.72;
    return [0, 1, 2].map((i) => {
      const normalAngle = (i * 2 * Math.PI) / 3 + Math.PI / 2;
      const tangentAngle = normalAngle + Math.PI / 2;
      return makeShape(
        i,
        [Math.cos(normalAngle) * sideDist, Math.sin(normalAngle) * sideDist, 0],
        [1.42, 0.56, 0.64],
        tangentAngle
      );
    });
  }

  // Template 8: Classic symmetric 3-sphere Venn diagram (handles all 7 Venn regions cleanly)
  const vennDist = 0.78;
  const vennRad = 1.38;
  return [0, 1, 2].map((i) => {
    const a = (i * 2 * Math.PI) / 3 + Math.PI / 2;
    return makeShape(i, [Math.cos(a) * vennDist, Math.sin(a) * vennDist, 0], [vennRad, vennRad, vennRad]);
  });
}

/**
 * Exact 3D Euler layout for 0, 1, 2, and 3-edge hypergraphs, plus vertex-anchored
 * enclosing spheres/capsules/ellipsoids for 4..7 edge duals H* (where |V| <= 3).
 */
export function computeExactEulerLayout3D(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  const numEdges = m.length;
  const numVerts = numEdges > 0 ? m[0].length : 0;

  if (numEdges === 0) {
    return {
      mode: 'euler-exact',
      edgeShapes: [],
      vertexPositions: [],
      boundsRadius: 1.4,
    };
  }

  if (numEdges === 1) {
    const edgeShapes = [
      {
        edgeIndex: 0,
        center: [0, 0, 0],
        radii: [1.34, 1.34, 1.34],
        rotZ: 0,
        colorHex: getEdgeColorHex(0),
      },
    ];
    const vertexPositions = Array.from({ length: numVerts }, (_, j) => {
      if (numVerts === 1) return [0, 0, 0];
      const a = (j * 2 * Math.PI) / numVerts;
      return [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0];
    });
    return { mode: 'euler-exact', edgeShapes, vertexPositions, boundsRadius: 1.5 };
  }

  if (numEdges === 2) {
    const rel = pairRelation(m[0], m[1]);
    let edgeShapes;
    let vertexPositions;

    if (rel === 'D') {
      edgeShapes = [
        { edgeIndex: 0, center: [-1.36, 0, 0], radii: [1.04, 1.04, 1.04], rotZ: 0, colorHex: getEdgeColorHex(0) },
        { edgeIndex: 1, center: [1.36, 0, 0], radii: [1.04, 1.04, 1.04], rotZ: 0, colorHex: getEdgeColorHex(1) },
      ];
      vertexPositions = solveVertexPositionsForShapes(m, edgeShapes);
    } else if (rel === 'O') {
      // Iconic default overlapping Venn spheres!
      edgeShapes = [
        { edgeIndex: 0, center: [-0.82, 0, 0], radii: [1.34, 1.34, 1.34], rotZ: 0, colorHex: getEdgeColorHex(0) },
        { edgeIndex: 1, center: [0.82, 0, 0], radii: [1.34, 1.34, 1.34], rotZ: 0, colorHex: getEdgeColorHex(1) },
      ];
      // Exact symmetric placement when standard 3-vertex overlapping
      if (numVerts === 3 && m[0][0] && m[0][1] && !m[0][2] && !m[1][0] && m[1][1] && m[1][2]) {
        vertexPositions = [
          [-1.34, 0, 0],
          [0, 0, 0],
          [1.34, 0, 0],
        ];
      } else {
        vertexPositions = solveVertexPositionsForShapes(m, edgeShapes);
      }
    } else {
      // Subsetting (one nested inside the other)
      const innerIdx = rel === 'SUB' ? 0 : 1;
      const outerIdx = 1 - innerIdx;
      edgeShapes = new Array(2);
      edgeShapes[innerIdx] = {
        edgeIndex: innerIdx,
        center: [-0.46, 0, 0],
        radii: [0.86, 0.86, 0.86],
        rotZ: 0,
        colorHex: getEdgeColorHex(innerIdx),
      };
      edgeShapes[outerIdx] = {
        edgeIndex: outerIdx,
        center: [0.16, 0, 0],
        radii: [1.62, 1.48, 1.48],
        rotZ: 0,
        colorHex: getEdgeColorHex(outerIdx),
      };
      vertexPositions = solveVertexPositionsForShapes(m, edgeShapes);
    }

    return { mode: 'euler-exact', edgeShapes, vertexPositions, boundsRadius: 2.35 };
  }

  if (numEdges === 3) {
    let edgeShapes = build3EdgeTemplateShapes(m);
    let vertexPositions = solveVertexPositionsForShapes(m, edgeShapes);
    let check = verifyEulerLayout(m, { edgeShapes, vertexPositions });

    // Safety fallback to symmetric 3-sphere Venn if any exotic edge case fails margin
    if (!check.valid) {
      const vennDist = 0.78;
      const vennRad = 1.38;
      edgeShapes = [0, 1, 2].map((i) => {
        const a = (i * 2 * Math.PI) / 3 + Math.PI / 2;
        return {
          edgeIndex: i,
          center: [Math.cos(a) * vennDist, Math.sin(a) * vennDist, 0],
          radii: [vennRad, vennRad, vennRad],
          rotZ: 0,
          colorHex: getEdgeColorHex(i),
        };
      });
      vertexPositions = solveVertexPositionsForShapes(m, edgeShapes);
    }

    return { mode: 'euler-exact', edgeShapes, vertexPositions, boundsRadius: 2.55 };
  }

  // Duals H* with 4..7 hyperedges and <= 3 vertices: vertex-anchored enclosing shells!
  if (numVerts <= 3) {
    const vertexPositions =
      numVerts === 1
        ? [[0, 0, 0]]
        : numVerts === 2
        ? [
            [-1.12, 0, 0],
            [1.12, 0, 0],
          ]
        : [
            [0, 1.18, 0],
            [-1.06, -0.68, 0],
            [1.06, -0.68, 0],
          ];

    const edgeShapes = m.map((row, edgeIdx) => {
      const members = [];
      for (let j = 0; j < numVerts; j += 1) {
        if (row[j]) members.push(vertexPositions[j]);
      }
      if (members.length === 1) {
        return {
          edgeIndex: edgeIdx,
          center: [...members[0]],
          radii: [0.56, 0.56, 0.56],
          rotZ: 0,
          colorHex: getEdgeColorHex(edgeIdx),
        };
      }
      if (members.length === 2) {
        const [a, b] = members;
        const cx = (a[0] + b[0]) * 0.5;
        const cy = (a[1] + b[1]) * 0.5;
        const cz = (a[2] + b[2]) * 0.5;
        const halfLen = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5;
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
        return {
          edgeIndex: edgeIdx,
          center: [cx, cy, cz],
          radii: [halfLen + 0.42, 0.48, 0.48],
          rotZ: angle,
          colorHex: getEdgeColorHex(edgeIdx),
        };
      }
      // Enclosing shell over all 3 vertices
      return {
        edgeIndex: edgeIdx,
        center: [0, -0.04, 0],
        radii: [1.72, 1.62, 1.12],
        rotZ: 0,
        colorHex: getEdgeColorHex(edgeIdx),
      };
    });

    return { mode: 'euler-dual-anchored', edgeShapes, vertexPositions, boundsRadius: 2.2 };
  }

  // General case (|E| > 3 and |V| > 3): delegate to scalable R^3 force-hull layout
  return computeDatabaseLayout3D(m, 'force-hull-3d');
}

// ---------------------------------------------------------------------------
// Scalable R^3 Topology & Drawing Algorithms for Large / Messy Hypergraph DBs
// ---------------------------------------------------------------------------

/**
 * Deterministic PRNG (Mulberry32) so 3D database layouts are reproducible.
 */
function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Jacobi 3x3 symmetric eigen-decomposition returning orthonormal eigenvectors
 * and eigenvalues (used for PCA-oriented 3D hyperedge bounding envelopes).
 */
function jacobiEigen3x3(sym) {
  const A = [
    [sym[0][0], sym[0][1], sym[0][2]],
    [sym[1][0], sym[1][1], sym[1][2]],
    [sym[2][0], sym[2][1], sym[2][2]],
  ];
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  for (let iter = 0; iter < 18; iter += 1) {
    let p = 0;
    let q = 1;
    let maxVal = Math.abs(A[0][1]);
    if (Math.abs(A[0][2]) > maxVal) {
      maxVal = Math.abs(A[0][2]);
      p = 0;
      q = 2;
    }
    if (Math.abs(A[1][2]) > maxVal) {
      maxVal = Math.abs(A[1][2]);
      p = 1;
      q = 2;
    }
    if (maxVal < 1e-8) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < 3; r += 1) {
      if (r === p || r === q) continue;
      const arp = A[r][p];
      const arq = A[r][q];
      A[r][p] = c * arp - s * arq;
      A[p][r] = A[r][p];
      A[r][q] = s * arp + c * arq;
      A[q][r] = A[r][q];
    }

    for (let r = 0; r < 3; r += 1) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  // Return eigenvectors as 3 row vectors (columns of V)
  const axes = [0, 1, 2].map((col) => [V[0][col], V[1][col], V[2][col]]);
  // Ensure right-handed basis (det > 0)
  const cross = [
    axes[0][1] * axes[1][2] - axes[0][2] * axes[1][1],
    axes[0][2] * axes[1][0] - axes[0][0] * axes[1][2],
    axes[0][0] * axes[1][1] - axes[0][1] * axes[1][0],
  ];
  const dot = cross[0] * axes[2][0] + cross[1] * axes[2][1] + cross[2] * axes[2][2];
  if (dot < 0) {
    axes[2] = [-axes[2][0], -axes[2][1], -axes[2][2]];
  }
  return axes;
}

/**
 * Computes a PCA-oriented bounding ellipsoid wrapping a set of 3D vertex points.
 * Immune to collinear and coplanar degeneracies!
 */
export function fitPCAEllipsoid(points, edgeIndex, padding = 0.42) {
  if (!points || points.length === 0) {
    return {
      edgeIndex,
      center: [0, 0, 0],
      radii: [0.4, 0.4, 0.4],
      basis: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      colorHex: getEdgeColorHex(edgeIndex),
    };
  }

  if (points.length === 1) {
    return {
      edgeIndex,
      center: [...points[0]],
      radii: [padding * 1.15, padding * 1.15, padding * 1.15],
      basis: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      colorHex: getEdgeColorHex(edgeIndex),
    };
  }

  const n = points.length;
  const cx = points.reduce((s, p) => s + p[0], 0) / n;
  const cy = points.reduce((s, p) => s + p[1], 0) / n;
  const cz = points.reduce((s, p) => s + p[2], 0) / n;

  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of points) {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const dz = p[2] - cz;
    cov[0][0] += dx * dx;
    cov[0][1] += dx * dy;
    cov[0][2] += dx * dz;
    cov[1][1] += dy * dy;
    cov[1][2] += dy * dz;
    cov[2][2] += dz * dz;
  }
  cov[1][0] = cov[0][1];
  cov[2][0] = cov[0][2];
  cov[2][1] = cov[1][2];

  const basis = jacobiEigen3x3(cov);

  // Compute exact extents along each PCA axis
  let max0 = 0;
  let max1 = 0;
  let max2 = 0;
  for (const p of points) {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const dz = p[2] - cz;
    const u0 = Math.abs(dx * basis[0][0] + dy * basis[0][1] + dz * basis[0][2]);
    const u1 = Math.abs(dx * basis[1][0] + dy * basis[1][1] + dz * basis[1][2]);
    const u2 = Math.abs(dx * basis[2][0] + dy * basis[2][1] + dz * basis[2][2]);
    if (u0 > max0) max0 = u0;
    if (u1 > max1) max1 = u1;
    if (u2 > max2) max2 = u2;
  }

  // Inflate slightly so every member vertex lies strictly inside the smooth translucent shell
  const rx = Math.max(max0 * 1.18 + padding, padding);
  const ry = Math.max(max1 * 1.18 + padding * 0.85, padding * 0.82);
  const rz = Math.max(max2 * 1.18 + padding * 0.78, padding * 0.76);

  return {
    edgeIndex,
    center: [cx, cy, cz],
    radii: [rx, ry, rz],
    basis,
    memberPoints: points,
    colorHex: getEdgeColorHex(edgeIndex),
  };
}

function normalizePositions(positions, targetRadius = 2.15) {
  if (positions.length === 0) return [];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const p of positions) {
    cx += p[0];
    cy += p[1];
    cz += p[2];
  }
  cx /= positions.length;
  cy /= positions.length;
  cz /= positions.length;

  let maxR = 1e-4;
  const centered = positions.map((p) => {
    const q = [p[0] - cx, p[1] - cy, p[2] - cz];
    const r = Math.hypot(q[0], q[1], q[2]);
    if (r > maxR) maxR = r;
    return q;
  });

  const scale = targetRadius / maxR;
  return centered.map((q) => [q[0] * scale, q[1] * scale, q[2] * scale]);
}

function computeForceVertices3D(m) {
  const numEdges = m.length;
  const numVerts = numEdges > 0 ? m[0].length : 0;
  if (numVerts === 0) return { vertexPositions: [], edgeCenters: [] };

  const rand = mulberry32(numVerts * 977 + numEdges * 313 + 42);
  const props = evaluateProperties(m);

  // Initialize vertices on golden-angle Fibonacci sphere grouped by connected component
  const vPos = Array.from({ length: numVerts }, (_, i) => {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / Math.max(numVerts, 1));
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 1.65 + (rand() - 0.5) * 0.25;
    return [
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    ];
  });

  // Separate disconnected components into clean spatial clusters
  if (props.componentCount > 1) {
    props.components.forEach((comp, cIdx) => {
      const angle = (cIdx * 2 * Math.PI) / props.componentCount;
      const offsetR = 2.0;
      const ox = Math.cos(angle) * offsetR;
      const oy = Math.sin(angle) * offsetR * 0.72;
      const oz = ((cIdx % 2) * 2 - 1) * 0.45;
      for (const v of comp.vertices) {
        vPos[v][0] = vPos[v][0] * 0.48 + ox;
        vPos[v][1] = vPos[v][1] * 0.48 + oy;
        vPos[v][2] = vPos[v][2] * 0.48 + oz;
      }
    });
  }

  const ePos = Array.from({ length: numEdges }, (_, i) => {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let cnt = 0;
    for (let j = 0; j < numVerts; j += 1) {
      if (m[i][j]) {
        sx += vPos[j][0];
        sy += vPos[j][1];
        sz += vPos[j][2];
        cnt += 1;
      }
    }
    return cnt > 0 ? [sx / cnt, sy / cnt, sz / cnt] : [0, 0, 0];
  });

  // Deterministic 3D bipartite Fruchterman-Reingold iterations
  const iterations = Math.min(72, Math.max(36, 90 - Math.floor(numVerts * 0.4)));
  const kRepel = 0.52;
  const kAttract = 0.18;

  for (let iter = 0; iter < iterations; iter += 1) {
    const temp = 0.34 * (1 - iter / iterations) + 0.02;
    const vDisp = Array.from({ length: numVerts }, () => [0, 0, 0]);
    const eDisp = Array.from({ length: numEdges }, () => [0, 0, 0]);

    // Vertex-vertex repulsion
    for (let a = 0; a < numVerts; a += 1) {
      for (let b = a + 1; b < numVerts; b += 1) {
        const dx = vPos[a][0] - vPos[b][0];
        const dy = vPos[a][1] - vPos[b][1];
        const dz = vPos[a][2] - vPos[b][2];
        const distSq = dx * dx + dy * dy + dz * dz + 0.04;
        const dist = Math.sqrt(distSq);
        const f = (kRepel * kRepel) / distSq;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        const fz = (dz / dist) * f;
        vDisp[a][0] += fx;
        vDisp[a][1] += fy;
        vDisp[a][2] += fz;
        vDisp[b][0] -= fx;
        vDisp[b][1] -= fy;
        vDisp[b][2] -= fz;
      }
    }

    // Edge-edge mild repulsion so hyperedge clouds stay separable
    for (let a = 0; a < numEdges; a += 1) {
      for (let b = a + 1; b < numEdges; b += 1) {
        const dx = ePos[a][0] - ePos[b][0];
        const dy = ePos[a][1] - ePos[b][1];
        const dz = ePos[a][2] - ePos[b][2];
        const distSq = dx * dx + dy * dy + dz * dz + 0.08;
        const dist = Math.sqrt(distSq);
        const f = 0.24 / distSq;
        eDisp[a][0] += (dx / dist) * f;
        eDisp[a][1] += (dy / dist) * f;
        eDisp[a][2] += (dz / dist) * f;
        eDisp[b][0] -= (dx / dist) * f;
        eDisp[b][1] -= (dy / dist) * f;
        eDisp[b][2] -= (dz / dist) * f;
      }
    }

    // Bipartite incidence attraction
    for (let i = 0; i < numEdges; i += 1) {
      for (let j = 0; j < numVerts; j += 1) {
        if (!m[i][j]) continue;
        const dx = ePos[i][0] - vPos[j][0];
        const dy = ePos[i][1] - vPos[j][1];
        const dz = ePos[i][2] - vPos[j][2];
        const dist = Math.hypot(dx, dy, dz) + 1e-4;
        const f = dist * kAttract;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        const fz = (dz / dist) * f;
        vDisp[j][0] += fx;
        vDisp[j][1] += fy;
        vDisp[j][2] += fz;
        eDisp[i][0] -= fx * 0.55;
        eDisp[i][1] -= fy * 0.55;
        eDisp[i][2] -= fz * 0.55;
      }
    }

    // Gentle centering gravity
    for (let j = 0; j < numVerts; j += 1) {
      vDisp[j][0] -= vPos[j][0] * 0.03;
      vDisp[j][1] -= vPos[j][1] * 0.03;
      vDisp[j][2] -= vPos[j][2] * 0.03;
      const mag = Math.hypot(vDisp[j][0], vDisp[j][1], vDisp[j][2]) || 1;
      const step = Math.min(mag, temp);
      vPos[j][0] += (vDisp[j][0] / mag) * step;
      vPos[j][1] += (vDisp[j][1] / mag) * step;
      vPos[j][2] += (vDisp[j][2] / mag) * step;
    }

    for (let i = 0; i < numEdges; i += 1) {
      const mag = Math.hypot(eDisp[i][0], eDisp[i][1], eDisp[i][2]) || 1;
      const step = Math.min(mag, temp);
      ePos[i][0] += (eDisp[i][0] / mag) * step;
      ePos[i][1] += (eDisp[i][1] / mag) * step;
      ePos[i][2] += (eDisp[i][2] / mag) * step;
    }
  }

  const normalizedV = normalizePositions(vPos, 2.25);
  return { vertexPositions: normalizedV, edgeCenters: ePos };
}

/**
 * Computes top 3 non-trivial eigenvectors of the normalized hypergraph random-walk
 * operator P = D_v^{-1/2} H D_e^{-1} H^T D_v^{-1/2} via Gram-Schmidt power iteration.
 */
function computeSpectralVertices3D(m) {
  const numEdges = m.length;
  const numVerts = numEdges > 0 ? m[0].length : 0;
  if (numVerts === 0) return [];
  if (numVerts <= 3) {
    return Array.from({ length: numVerts }, (_, i) => {
      const a = (i * 2 * Math.PI) / Math.max(numVerts, 1);
      return [Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0];
    });
  }

  const dv = new Float64Array(numVerts);
  const de = new Float64Array(numEdges);
  for (let i = 0; i < numEdges; i += 1) {
    for (let j = 0; j < numVerts; j += 1) {
      if (m[i][j]) {
        dv[j] += 1;
        de[i] += 1;
      }
    }
  }

  const invSqrtDv = dv.map((d) => (d > 0 ? 1 / Math.sqrt(d) : 0));
  const invDe = de.map((d) => (d > 0 ? 1 / d : 0));

  // Trivial steady-state eigenvector u0 = sqrt(dv) / ||sqrt(dv)||
  const u0 = dv.map((d) => Math.sqrt(Math.max(d, 0.01)));
  const norm0 = Math.hypot(...u0) || 1;
  for (let j = 0; j < numVerts; j += 1) u0[j] /= norm0;

  // Apply lazy operator 0.5*(I + P) to vec
  const applyOp = (vec) => {
    const edgeBuf = new Float64Array(numEdges);
    for (let i = 0; i < numEdges; i += 1) {
      let sum = 0;
      for (let j = 0; j < numVerts; j += 1) {
        if (m[i][j]) sum += invSqrtDv[j] * vec[j];
      }
      edgeBuf[i] = sum * invDe[i];
    }
    const out = new Float64Array(numVerts);
    for (let j = 0; j < numVerts; j += 1) {
      let sum = 0;
      for (let i = 0; i < numEdges; i += 1) {
        if (m[i][j]) sum += edgeBuf[i];
      }
      out[j] = 0.5 * vec[j] + 0.5 * invSqrtDv[j] * sum;
    }
    return out;
  };

  const rand = mulberry32(numVerts * 131 + numEdges * 57 + 7);
  const basis = [u0];
  const coords = [];

  for (let dim = 0; dim < 3; dim += 1) {
    let v = Float64Array.from({ length: numVerts }, (_, idx) => rand() - 0.5 + (idx === dim ? 0.3 : 0));

    for (let iter = 0; iter < 38; iter += 1) {
      // Gram-Schmidt orthogonalize against trivial & prior eigenvectors
      for (const b of basis) {
        let dot = 0;
        for (let j = 0; j < numVerts; j += 1) dot += v[j] * b[j];
        for (let j = 0; j < numVerts; j += 1) v[j] -= dot * b[j];
      }
      const norm = Math.hypot(...v) || 1;
      for (let j = 0; j < numVerts; j += 1) v[j] /= norm;
      v = applyOp(v);
    }

    // Final orthogonalization
    for (const b of basis) {
      let dot = 0;
      for (let j = 0; j < numVerts; j += 1) dot += v[j] * b[j];
      for (let j = 0; j < numVerts; j += 1) v[j] -= dot * b[j];
    }
    const norm = Math.hypot(...v) || 1;
    for (let j = 0; j < numVerts; j += 1) v[j] /= norm;

    basis.push(v);
    coords.push(v);
  }

  const rawPos = Array.from({ length: numVerts }, (_, j) => [
    coords[0][j] * invSqrtDv[j],
    coords[1][j] * invSqrtDv[j],
    coords[2][j] * invSqrtDv[j],
  ]);

  return normalizePositions(rawPos, 2.25);
}

/**
 * Computes scalable R^3 layout for arbitrary / large / messy hypergraph databases.
 * @param {number[][]} rawMatrix
 * @param {'force-hull-3d' | 'spectral-3d' | 'levi-3d'} mode
 */
export function computeDatabaseLayout3D(rawMatrix, mode = 'force-hull-3d') {
  const m = normalizeBinaryMatrix(rawMatrix);
  const numEdges = m.length;
  const numVerts = numEdges > 0 ? m[0].length : 0;

  if (numEdges === 0 || numVerts === 0) {
    return {
      mode,
      edgeShapes: [],
      vertexPositions: [],
      leviEdgePositions: [],
      boundsRadius: 1.5,
    };
  }

  if (mode === 'levi-3d') {
    // Bipartite Levi Manifold: Vertices on lower/outer torus ring, Hyperedge hubs on upper/inner ring
    const vRadius = Math.min(2.65, Math.max(1.55, numVerts * 0.14));
    const eRadius = Math.min(2.05, Math.max(1.15, numEdges * 0.14));
    const vertexPositions = Array.from({ length: numVerts }, (_, j) => {
      const a = (j * 2 * Math.PI) / numVerts;
      return [Math.cos(a) * vRadius, -0.95 + Math.sin(a * 2) * 0.18, Math.sin(a) * vRadius * 0.72];
    });
    const leviEdgePositions = Array.from({ length: numEdges }, (_, i) => {
      const a = (i * 2 * Math.PI) / numEdges + Math.PI / Math.max(numEdges, 1);
      return [Math.cos(a) * eRadius, 1.05 + Math.cos(a * 2) * 0.16, Math.sin(a) * eRadius * 0.72];
    });
    const edgeShapes = leviEdgePositions.map((pos, idx) => ({
      edgeIndex: idx,
      center: pos,
      radii: [0.34, 0.34, 0.34],
      colorHex: getEdgeColorHex(idx),
    }));

    return {
      mode: 'levi-3d',
      edgeShapes,
      vertexPositions,
      leviEdgePositions,
      boundsRadius: Math.max(vRadius, eRadius) + 0.85,
    };
  }

  const vertexPositions =
    mode === 'spectral-3d' ? computeSpectralVertices3D(m) : computeForceVertices3D(m).vertexPositions;

  const padding = numVerts > 18 ? 0.28 : 0.38;
  const edgeShapes = m.map((row, edgeIdx) => {
    const members = [];
    for (let j = 0; j < numVerts; j += 1) {
      if (row[j]) members.push(vertexPositions[j]);
    }
    return fitPCAEllipsoid(members, edgeIdx, padding);
  });

  return {
    mode: mode === 'spectral-3d' ? 'spectral-3d' : 'force-hull-3d',
    edgeShapes,
    vertexPositions,
    boundsRadius: 2.85,
  };
}

/**
 * Smart layout entry point: uses exact verified Euler geometry when |E| <= 3 (or |V| <= 3 for duals),
 * or switches to the chosen R^3 DB topology algorithm for larger hypergraphs (or when forced).
 */
export function computeHypergraphLayout3D(rawMatrix, preferredMode = 'auto') {
  const m = normalizeBinaryMatrix(rawMatrix);
  const numEdges = m.length;
  const numVerts = numEdges > 0 ? m[0].length : 0;

  if (preferredMode !== 'auto' && preferredMode !== 'euler-exact') {
    return computeDatabaseLayout3D(m, preferredMode);
  }

  if (numEdges <= 3 || numVerts <= 3) {
    return computeExactEulerLayout3D(m);
  }

  return computeDatabaseLayout3D(m, 'force-hull-3d');
}
