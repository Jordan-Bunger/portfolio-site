/**
 * P8.6 Wave 2 Pure-JS Plugin: Combinatorial Designs, Matroids & Young Tableaux
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - Graphic Matroid M(K₄) & Dual M(K₄)* with exact spanning-tree bases, circuits, greedy basis & 3D PCA Base Polytope
 *   - Fano Matroid F₇ & Dual F₇* (𝔽₂-representable binary non-graphic matroid, 28 bases, 7 Fano 3-circuits)
 *   - Uniform Matroid U_{r,n} & Hypersimplex Δ(r,n) (e.g. Δ(2,4) = 3D Octahedron)
 *   - Young Diagrams, exact Hook-Length Formula f^λ = n! / Π h(i,j), conjugate λ' & Robinson–Schensted (RSK) bumping
 *   - Latin Squares & Mutually Orthogonal Latin Squares (MOLS) over 𝔽_3, 𝔽_4, 𝔽_5 with full transversal witness
 *   - Steiner Triple Systems & Balanced Incomplete Block Designs S(2,3,7) (Fano) & S(2,3,9) (AG(2,3))
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const COMBINATORICS_MATROIDS_PLUGIN_ID = 'combinatorics-matroids';

function clampInt(v, lo, hi, fallback) {
  const x = Math.round(Number(v));
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function factorial(n) {
  let acc = 1;
  for (let i = 2; i <= n; i += 1) acc *= i;
  return acc;
}

function nChooseK(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i += 1) {
    r = (r * (n - i + 1)) / i;
  }
  return Math.round(r);
}

function combinations(n, k) {
  const out = [];
  const cur = [];
  function rec(start) {
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i <= n - (k - cur.length); i += 1) {
      cur.push(i);
      rec(i + 1);
      cur.pop();
    }
  }
  if (k >= 0 && k <= n) rec(0);
  return out;
}

// ============================================================================
// Exact Jacobi Symmetric Eigendecomposition for 3D PCA Base Polytope Projection
// ============================================================================

function jacobiEigenSymmetric(matrix) {
  const n = matrix.length;
  const A = matrix.map((row) => [...row]);
  const V = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  for (let iter = 0; iter < 60; iter += 1) {
    let p = 0;
    let q = 1;
    let maxVal = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const v = Math.abs(A[i][j]);
        if (v > maxVal) {
          maxVal = v;
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-11) break;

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

    for (let k = 0; k < n; k += 1) {
      if (k !== p && k !== q) {
        const akp = A[k][p];
        const akq = A[k][q];
        A[k][p] = c * akp - s * akq;
        A[p][k] = A[k][p];
        A[k][q] = s * akp + c * akq;
        A[q][k] = A[k][q];
      }
    }
    for (let k = 0; k < n; k += 1) {
      const vkp = V[k][p];
      const vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }

  const pairs = Array.from({ length: n }, (_, i) => ({
    value: A[i][i],
    vector: Array.from({ length: n }, (_, r) => V[r][i]),
  }));
  pairs.sort((a, b) => b.value - a.value);
  return pairs;
}

function projectBasesTo3D(bases, n) {
  if (bases.length === 0) return [];
  if (bases.length === 1) return [[0, 0, 0]];

  const indicators = bases.map((b) => {
    const vec = new Array(n).fill(0);
    for (const e of b) vec[e] = 1;
    return vec;
  });

  const mean = new Array(n).fill(0);
  for (const v of indicators) {
    for (let i = 0; i < n; i += 1) mean[i] += v[i];
  }
  for (let i = 0; i < n; i += 1) mean[i] /= indicators.length;

  const centered = indicators.map((v) => v.map((val, i) => val - mean[i]));

  // Add tiny deterministic tie-breaking bias along distinct dimensions so degenerate
  // eigenspaces orient cleanly and reproducibly across platforms.
  const cov = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const v of centered) {
    for (let i = 0; i < n; i += 1) {
      for (let j = i; j < n; j += 1) {
        cov[i][j] += v[i] * v[j];
      }
    }
  }
  for (let i = 0; i < n; i += 1) {
    cov[i][i] += (n - i) * 1e-9;
    for (let j = 0; j < i; j += 1) cov[i][j] = cov[j][i];
  }

  const eigen = jacobiEigenSymmetric(cov);
  const basisVecs = [
    eigen[0]?.vector || new Array(n).fill(0),
    eigen[1]?.vector || new Array(n).fill(0),
    eigen[2]?.vector || new Array(n).fill(0),
  ];

  // Canonical sign convention for each eigenvector
  for (const bv of basisVecs) {
    const lead = bv.find((x) => Math.abs(x) > 1e-6) ?? 1;
    if (lead < 0) {
      for (let i = 0; i < bv.length; i += 1) bv[i] = -bv[i];
    }
  }

  const rawPts = centered.map((v) => [
    v.reduce((s, val, i) => s + val * basisVecs[0][i], 0),
    v.reduce((s, val, i) => s + val * basisVecs[1][i], 0),
    v.reduce((s, val, i) => s + val * basisVecs[2][i], 0),
  ]);

  let maxNorm = 0;
  for (const [x, y, z] of rawPts) {
    const r = Math.hypot(x, y, z);
    if (r > maxNorm) maxNorm = r;
  }
  const scale = maxNorm > 1e-6 ? 1.32 / maxNorm : 1;
  return rawPts.map(([x, y, z]) => [
    Number((x * scale).toFixed(4)),
    Number((y * scale).toFixed(4)),
    Number((z * scale).toFixed(4)),
  ]);
}

// ============================================================================
// General Matroid Engine (Dual, Circuits, Greedy Min-Weight Basis, Polytope)
// ============================================================================

function computeMatroidCircuits(n, bases) {
  const basisMasks = bases.map((b) => b.reduce((m, e) => m | (1 << e), 0));
  const total = 1 << n;
  const isIndep = new Uint8Array(total);

  for (let mask = 0; mask < total; mask += 1) {
    for (let i = 0; i < basisMasks.length; i += 1) {
      if ((mask & basisMasks[i]) === mask) {
        isIndep[mask] = 1;
        break;
      }
    }
  }

  const circuits = [];
  for (let mask = 1; mask < total; mask += 1) {
    if (isIndep[mask]) continue;
    let minimal = true;
    for (let bit = 0; bit < n; bit += 1) {
      if (mask & (1 << bit)) {
        if (!isIndep[mask ^ (1 << bit)]) {
          minimal = false;
          break;
        }
      }
    }
    if (minimal) {
      const elems = [];
      for (let bit = 0; bit < n; bit += 1) {
        if (mask & (1 << bit)) elems.push(bit);
      }
      circuits.push(elems);
    }
  }
  circuits.sort((a, b) => a.length - b.length || a[0] - b[0]);
  return circuits;
}

function computeGreedyBasis(n, bases, weights) {
  const basisMasks = bases.map((b) => b.reduce((m, e) => m | (1 << e), 0));
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => weights[a] - weights[b] || a - b);
  let chosenMask = 0;
  const chosen = [];
  for (const e of order) {
    const nextMask = chosenMask | (1 << e);
    if (basisMasks.some((bm) => (nextMask & bm) === nextMask)) {
      chosenMask = nextMask;
      chosen.push(e);
    }
  }
  chosen.sort((a, b) => a - b);
  const basisIndex = basisMasks.indexOf(chosenMask);
  const totalWeight = chosen.reduce((s, e) => s + weights[e], 0);
  return { elements: chosen, basisIndex, totalWeight };
}

function computeExchangeEdges(bases) {
  const masks = bases.map((b) => b.reduce((m, e) => m | (1 << e), 0));
  const edges = [];
  for (let i = 0; i < masks.length; i += 1) {
    for (let j = i + 1; j < masks.length; j += 1) {
      let diff = masks[i] ^ masks[j];
      let pop = 0;
      while (diff) {
        diff &= diff - 1;
        pop += 1;
      }
      if (pop === 2) {
        edges.push([i, j]);
      }
    }
  }
  return edges;
}

function assembleMatroidData({
  kind,
  title,
  dual,
  elements,
  weights,
  primalBases,
  representableOver,
  isGraphic,
  isBinary,
  extra = {},
}) {
  const n = elements.length;
  const bases = dual
    ? primalBases.map((b) => {
        const s = new Set(b);
        const comp = [];
        for (let i = 0; i < n; i += 1) if (!s.has(i)) comp.push(i);
        return comp;
      })
    : primalBases.map((b) => [...b]);

  const rank = bases[0]?.length ?? 0;
  const circuits = computeMatroidCircuits(n, bases);
  const threeCircuits = circuits.filter((c) => c.length === 3);
  const fourCircuits = circuits.filter((c) => c.length === 4);
  const greedyBasis = computeGreedyBasis(n, bases, weights);
  const polytopePositions = projectBasesTo3D(bases, n);
  const exchangeEdges = computeExchangeEdges(bases);

  const basisLabels = bases.map((b) => `{${b.map((i) => elements[i]).join(',')}}`);

  return {
    mode: 'matroid',
    kind,
    title,
    dual: Boolean(dual),
    groundSize: n,
    rank,
    corank: n - rank,
    elements,
    weights,
    bases,
    basisLabels,
    baseCount: bases.length,
    circuits,
    circuitCount: circuits.length,
    threeCircuits,
    fourCircuits,
    greedyBasis,
    polytopePositions,
    exchangeEdges,
    exchangeEdgeCount: exchangeEdges.length,
    representableOver,
    isGraphic: Boolean(isGraphic),
    isBinary: Boolean(isBinary),
    ...extra,
  };
}

// ============================================================================
// 1. Graphic Matroid M(K₄) & Dual M(K₄)*
// ============================================================================

export function buildGraphicMatroidK4(dual = false) {
  const elements = ['e0', 'e1', 'e2', 'e3', 'e4', 'e5'];
  const edgePairs = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 3],
  ];
  const weights = [2, 5, 3, 6, 4, 1];

  // Spanning trees of K₄: 3-edge subsets connecting all 4 vertices
  const primalBases = combinations(6, 3).filter((triple) => {
    const parent = [0, 1, 2, 3];
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    for (const eIdx of triple) {
      const [u, v] = edgePairs[eIdx];
      const ru = find(u);
      const rv = find(v);
      if (ru === rv) return false;
      parent[ru] = rv;
    }
    return true;
  });

  return assembleMatroidData({
    kind: 'graphic-k4',
    title: dual ? 'Dual Graphic Matroid M(K₄)*' : 'Graphic Matroid M(K₄) & Base Polytope',
    dual,
    elements,
    weights,
    primalBases,
    representableOver: 'All fields (Regular / Graphic)',
    isGraphic: true,
    isBinary: true,
    extra: {
      edgePairs,
      graphVertices: 4,
      selfDualPlanar: true,
    },
  });
}

// ============================================================================
// 2. Fano Matroid F₇ & Dual F₇*
// ============================================================================

export function buildFanoMatroid(dual = false) {
  const elements = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7'];
  // 7 nonzero vectors of 𝔽₂³
  const f2Vectors = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 1, 0],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  const weights = [1, 2, 3, 5, 4, 6, 7];

  const detMod2 = (a, b, c) => {
    const d =
      a[0] * (b[1] * c[2] - b[2] * c[1]) -
      a[1] * (b[0] * c[2] - b[2] * c[0]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);
    return Math.abs(d) % 2;
  };

  const primalBases = combinations(7, 3).filter(
    ([i, j, k]) => detMod2(f2Vectors[i], f2Vectors[j], f2Vectors[k]) === 1
  );

  const fanoLines = combinations(7, 3).filter(
    ([i, j, k]) => detMod2(f2Vectors[i], f2Vectors[j], f2Vectors[k]) === 0
  );

  return assembleMatroidData({
    kind: 'fano-f7',
    title: dual ? 'Dual Fano Matroid F₇* (Rank 4)' : 'Fano Matroid F₇ (𝔽₂-Binary, Non-Graphic)',
    dual,
    elements,
    weights,
    primalBases,
    representableOver: 'char 2 fields only (𝔽₂)',
    isGraphic: false,
    isBinary: true,
    extra: {
      f2Vectors,
      fanoLines,
      fanoLineCount: fanoLines.length,
    },
  });
}

// ============================================================================
// 3. Uniform Matroid U_{r,n} & Hypersimplex Δ(r,n)
// ============================================================================

export function buildUniformMatroid(rRaw = 2, nRaw = 4) {
  const n = clampInt(nRaw, 4, 6, 4);
  const r = clampInt(rRaw, 1, Math.min(4, n), 2);
  const elements = Array.from({ length: n }, (_, i) => `e${i + 1}`);
  const weights = Array.from({ length: n }, (_, i) => i + 1);
  const primalBases = combinations(n, r);

  const shapeHint =
    r === 2 && n === 4
      ? '3D Regular Octahedron Δ(2,4)'
      : r === 1 || r === n - 1
        ? `${n - 1}D Simplex Δ(${r},${n})`
        : `Hypersimplex Δ(${r},${n})`;

  return assembleMatroidData({
    kind: 'uniform',
    title: `Uniform Matroid U_{${r},${n}} · ${shapeHint}`,
    dual: false,
    elements,
    weights,
    primalBases,
    representableOver: r === 2 && n >= 4 ? 'Fields with |𝔽| ≥ n-1 (non-binary)' : 'All sufficiently large fields',
    isGraphic: !(r === 2 && n >= 4),
    isBinary: !(r === 2 && n >= 4 && r <= n - 2),
    extra: {
      shapeHint,
      expectedBases: nChooseK(n, r),
      expectedCircuits: nChooseK(n, r + 1),
    },
  });
}

// ============================================================================
// 4. Young Diagrams, Hook-Length Formula & Robinson–Schensted (RSK) Bumping
// ============================================================================

function parsePermutation(rawInput) {
  let nums;
  if (Array.isArray(rawInput)) {
    nums = rawInput.map(Number).filter((x) => Number.isFinite(x));
  } else {
    nums = String(rawInput ?? '3,1,4,2,5')
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((x) => Number.isFinite(x));
  }
  if (nums.length < 2) nums = [3, 1, 4, 2, 5];
  if (nums.length > 9) nums = nums.slice(0, 9);

  // Rank-standardize into a clean permutation of 1..n preserving relative order
  const indexed = nums.map((val, idx) => ({ val, idx }));
  indexed.sort((a, b) => a.val - b.val || a.idx - b.idx);
  const perm = new Array(nums.length);
  indexed.forEach((item, rank) => {
    perm[item.idx] = rank + 1;
  });
  return perm;
}

export function computeHookLengths(shapeRaw) {
  const shape = (Array.isArray(shapeRaw) ? shapeRaw : [3, 2])
    .map((v) => Math.max(0, Math.round(Number(v))))
    .filter((v) => v > 0)
    .sort((a, b) => b - a);
  if (shape.length === 0) {
    return { shape: [], conjugate: [], n: 0, hooks: [], hookProduct: 1, fLambda: 1, cells: [] };
  }

  const n = shape.reduce((a, b) => a + b, 0);
  const maxCol = shape[0];
  const conjugate = Array.from({ length: maxCol }, (_, c) =>
    shape.reduce((cnt, rowLen) => cnt + (rowLen > c ? 1 : 0), 0)
  );

  const hooks = [];
  const cells = [];
  let hookProduct = 1;

  for (let i = 0; i < shape.length; i += 1) {
    const hRow = [];
    for (let j = 0; j < shape[i]; j += 1) {
      const arm = shape[i] - j - 1;
      const leg = conjugate[j] - i - 1;
      const h = arm + leg + 1;
      hRow.push(h);
      hookProduct *= h;
      cells.push({ row: i, col: j, arm, leg, hook: h });
    }
    hooks.push(hRow);
  }

  const fLambda = Math.round(factorial(n) / hookProduct);
  return { shape, conjugate, n, hooks, hookProduct, fLambda, cells };
}

function transposeTableau(tab) {
  if (!tab.length) return [];
  const maxCols = tab[0].length;
  const out = Array.from({ length: maxCols }, () => []);
  for (let r = 0; r < tab.length; r += 1) {
    for (let c = 0; c < tab[r].length; c += 1) {
      out[c].push(tab[r][c]);
    }
  }
  return out;
}

export function computeRSK(permInput, conjugateFlag = false) {
  const perm = parsePermutation(permInput);
  const P = [];
  const Q = [];
  const bumpSteps = [];

  for (let step = 0; step < perm.length; step += 1) {
    let val = perm[step];
    let r = 0;
    const bumpedPath = [];
    let placed = false;

    while (r < P.length) {
      const row = P[r];
      let bumpCol = -1;
      for (let c = 0; c < row.length; c += 1) {
        if (row[c] > val) {
          bumpCol = c;
          break;
        }
      }
      if (bumpCol === -1) {
        row.push(val);
        Q[r].push(step + 1);
        bumpedPath.push({ row: r, col: row.length - 1, placed: val });
        placed = true;
        break;
      } else {
        const bumped = row[bumpCol];
        row[bumpCol] = val;
        bumpedPath.push({ row: r, col: bumpCol, placed: val, bumped });
        val = bumped;
        r += 1;
      }
    }

    if (!placed) {
      P.push([val]);
      Q.push([step + 1]);
      bumpedPath.push({ row: P.length - 1, col: 0, placed: val });
    }

    bumpSteps.push({
      step: step + 1,
      input: perm[step],
      path: bumpedPath,
      shapeAfter: P.map((row) => row.length),
    });
  }

  const displayP = conjugateFlag ? transposeTableau(P) : P;
  const displayQ = conjugateFlag ? transposeTableau(Q) : Q;
  const baseShape = P.map((row) => row.length);
  const activeShape = displayP.map((row) => row.length);
  const hookInfo = computeHookLengths(activeShape);

  // Verify Standard Young Tableau condition (strictly increasing rows & columns)
  const isSYT = (tab) => {
    for (let r = 0; r < tab.length; r += 1) {
      for (let c = 0; c < tab[r].length; c += 1) {
        if (c > 0 && tab[r][c] <= tab[r][c - 1]) return false;
        if (r > 0 && tab[r][c] <= tab[r - 1][c]) return false;
      }
    }
    return true;
  };

  // Build 3D stacked-cube coordinates (French/English hybrid stepped sculpture)
  const colsMax = activeShape[0] || 1;
  const rowsMax = activeShape.length || 1;
  const spacing = 0.44;
  const cubes3D = [];
  for (let r = 0; r < displayP.length; r += 1) {
    for (let c = 0; c < displayP[r].length; c += 1) {
      const pVal = displayP[r][c];
      const qVal = displayQ[r][c];
      const hVal = hookInfo.hooks[r][c];
      const x = (c - (colsMax - 1) / 2) * spacing;
      const y = ((rowsMax - 1) / 2 - r) * spacing;
      const height = 0.24 + (hVal / Math.max(1, hookInfo.n)) * 0.65;
      cubes3D.push({
        row: r,
        col: c,
        pVal,
        qVal,
        hook: hVal,
        inCornerHook: r === 0 || c === 0,
        pos: [Number(x.toFixed(4)), Number(y.toFixed(4)), Number((height * 0.5).toFixed(4))],
        height: Number(height.toFixed(4)),
      });
    }
  }

  return {
    mode: 'young-rsk',
    title: conjugateFlag
      ? `Conjugate Young Tableau λ' = (${activeShape.join(',')})`
      : `RSK Young Tableau λ = (${activeShape.join(',')})`,
    perm,
    permString: perm.join(','),
    conjugateMode: Boolean(conjugateFlag),
    P: displayP,
    Q: displayQ,
    primalP: P,
    primalQ: Q,
    shape: activeShape,
    primalShape: baseShape,
    conjugateShape: hookInfo.conjugate,
    n: hookInfo.n,
    hooks: hookInfo.hooks,
    hookProduct: hookInfo.hookProduct,
    fLambda: hookInfo.fLambda,
    validSYT: isSYT(displayP) && isSYT(displayQ),
    longestIncreasingSubseq: P[0]?.length ?? 0,
    longestDecreasingSubseq: P.length,
    bumpSteps,
    cubes3D,
  };
}

// ============================================================================
// 5. Latin Squares & Mutually Orthogonal Latin Squares (MOLS)
// ============================================================================

const GF4_MUL = [
  [0, 0, 0, 0],
  [0, 1, 2, 3],
  [0, 2, 3, 1],
  [0, 3, 1, 2],
];

export function buildLatinMOLS(nRaw = 4) {
  const nParsed = Number(nRaw);
  const n = nParsed === 3 || nParsed === 4 || nParsed === 5 ? nParsed : 4;

  const L1 = Array.from({ length: n }, () => new Array(n).fill(0));
  const L2 = Array.from({ length: n }, () => new Array(n).fill(0));

  if (n === 4) {
    // Affine construction over 𝔽₄: L1 = i ⊕ j, L2 = (α·i) ⊕ j
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        L1[i][j] = i ^ j;
        L2[i][j] = GF4_MUL[2][i] ^ j;
      }
    }
  } else {
    // Affine construction over prime field 𝔽_p (p = 3 or 5): L1 = i + j, L2 = i + 2j (mod p)
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        L1[i][j] = (i + j) % n;
        L2[i][j] = (i + 2 * j) % n;
      }
    }
  }

  const verifyLatin = (sq) => {
    for (let i = 0; i < n; i += 1) {
      const rowSet = new Set(sq[i]);
      const colSet = new Set();
      for (let j = 0; j < n; j += 1) colSet.add(sq[j][i]);
      if (rowSet.size !== n || colSet.size !== n) return false;
    }
    return true;
  };

  const pairSet = new Set();
  const cells = [];
  const transversal = [];

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const a = L1[i][j];
      const b = L2[i][j];
      pairSet.add(`${a},${b}`);
      const isTransversal = b === 0;
      if (isTransversal) transversal.push({ row: i, col: j, sym1: a, sym2: b });
      cells.push({ row: i, col: j, sym1: a, sym2: b, isTransversal });
    }
  }

  const isLatin1 = verifyLatin(L1);
  const isLatin2 = verifyLatin(L2);
  const distinctPairCount = pairSet.size;
  const isOrthogonal = isLatin1 && isLatin2 && distinctPairCount === n * n;

  // Verify transversal hits all n rows, n cols, and n distinct symbols in L1
  const transValid =
    transversal.length === n &&
    new Set(transversal.map((t) => t.row)).size === n &&
    new Set(transversal.map((t) => t.col)).size === n &&
    new Set(transversal.map((t) => t.sym1)).size === n;

  return {
    mode: 'latin-mols',
    title: `Graeco–Latin MOLS Pair (${n}×${n} over 𝔽_${n})`,
    n,
    fieldLabel: n === 4 ? '𝔽₄ = 𝔽₂[α]/(α²+α+1)' : `𝔽_${n} (ℤ/${n}ℤ)`,
    L1,
    L2,
    cells,
    isLatin1,
    isLatin2,
    distinctPairCount,
    totalPairs: n * n,
    isOrthogonal,
    transversal,
    transversalValid: transValid,
    maxMolsBound: n - 1,
  };
}

// ============================================================================
// 6. Steiner Triple Systems & Balanced Incomplete Block Designs (BIBD)
// ============================================================================

export function buildSteinerDesign(kindRaw = 'sts7') {
  const kind = kindRaw === 'sts9' ? 'sts9' : 'sts7';

  let v;
  let blocks;
  let name;
  let pointPositions;

  if (kind === 'sts7') {
    v = 7;
    name = 'Steiner Triple System S(2,3,7) · Fano Plane';
    blocks = [
      [0, 1, 3],
      [1, 2, 4],
      [2, 3, 5],
      [3, 4, 6],
      [0, 4, 5],
      [1, 5, 6],
      [0, 2, 6],
    ];
    // 3D crown constellation: 6 points on tilted hexagon + 1 elevated apex point
    pointPositions = [
      [0, 0.25, 0.72],
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const z = i % 2 === 0 ? -0.22 : 0.22;
        return [Number((Math.cos(a) * 1.25).toFixed(4)), Number((Math.sin(a) * 1.25).toFixed(4)), z];
      }),
    ];
  } else {
    v = 9;
    name = 'Steiner Triple System S(2,3,9) · Affine Plane AG(2,3)';
    blocks = [
      // Horizontal parallel class
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      // Vertical parallel class
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      // Diagonal +1 parallel class
      [0, 4, 8],
      [1, 5, 6],
      [2, 3, 7],
      // Diagonal +2 parallel class
      [0, 5, 7],
      [1, 3, 8],
      [2, 4, 6],
    ];
    // 3×3 saddle lattice in 3D so all 12 triangular facets have clean non-degenerate geometry
    pointPositions = [];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const x = (c - 1) * 1.05;
        const y = (1 - r) * 1.05;
        const z = ((r - 1) * (r - 1) - (c - 1) * (c - 1)) * 0.32 + (r === 1 && c === 1 ? 0.42 : 0);
        pointPositions.push([Number(x.toFixed(4)), Number(y.toFixed(4)), Number(z.toFixed(4))]);
      }
    }
  }

  const b = blocks.length;
  const k = blocks[0].length;
  const degrees = new Array(v).fill(0);
  const incidenceMatrix = blocks.map((blk) => {
    const row = new Array(v).fill(0);
    for (const p of blk) {
      row[p] = 1;
      degrees[p] += 1;
    }
    return row;
  });

  const r = degrees[0];
  const regularReplications = degrees.every((d) => d === r);

  // Pairwise balance check across all C(v, 2) pairs
  let pairMin = Infinity;
  let pairMax = -Infinity;
  for (let i = 0; i < v; i += 1) {
    for (let j = i + 1; j < v; j += 1) {
      let count = 0;
      for (const blk of blocks) {
        if (blk.includes(i) && blk.includes(j)) count += 1;
      }
      if (count < pairMin) pairMin = count;
      if (count > pairMax) pairMax = count;
    }
  }

  const lambda = pairMin === pairMax ? pairMin : -1;
  const vrEqualsBk = v * r === b * k;
  const lambdaIdentity = lambda * (v - 1) === r * (k - 1);
  const fisherInequality = b >= v;
  const isValidBIBD =
    regularReplications && pairMin === 1 && pairMax === 1 && vrEqualsBk && lambdaIdentity && fisherInequality;

  return {
    mode: 'steiner-bibd',
    kind,
    title: name,
    v,
    b,
    r,
    k,
    lambda,
    points: Array.from({ length: v }, (_, i) => `p${i + 1}`),
    pointPositions,
    blocks,
    blockLabels: blocks.map((blk, i) => `B${i + 1}:{${blk.map((p) => p + 1).join(',')}}`),
    degrees,
    incidenceMatrix,
    pairBalanceMin: pairMin,
    pairBalanceMax: pairMax,
    vrEqualsBk,
    lambdaIdentity,
    fisherInequality,
    isValidBIBD,
    symmetricDesign: b === v,
  };
}

// ============================================================================
// Plugin Instance Factory & Definition
// ============================================================================

function buildCombinatoricsInstance(presetId, params = {}) {
  if (presetId === 'matroid-graphic-k4') {
    const dual = Boolean(params.dualMode);
    const data = buildGraphicMatroidK4(dual);
    return {
      id: `${COMBINATORICS_MATROIDS_PLUGIN_ID}-${presetId}${dual ? '-dual' : ''}`,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'matroid-fano') {
    const dual = Boolean(params.dualMode);
    const data = buildFanoMatroid(dual);
    return {
      id: `${COMBINATORICS_MATROIDS_PLUGIN_ID}-${presetId}${dual ? '-dual' : ''}`,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'matroid-uniform') {
    const n = clampInt(params.groundN ?? 4, 4, 6, 4);
    const r = clampInt(params.rankR ?? 2, 1, Math.min(4, n), 2);
    const data = buildUniformMatroid(r, n);
    return {
      id: `${COMBINATORICS_MATROIDS_PLUGIN_ID}-uniform-${r}-${n}`,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'young-tableau-rsk') {
    const permText = params.permText !== undefined && params.permText !== '' ? params.permText : '3,1,4,2,5';
    const conjugate = Boolean(params.conjugate);
    const data = computeRSK(permText, conjugate);
    return {
      id: `${COMBINATORICS_MATROIDS_PLUGIN_ID}-${presetId}`,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'latin-mols') {
    const n = Number(params.latinN ?? 4);
    const data = buildLatinMOLS(n);
    return {
      id: `${COMBINATORICS_MATROIDS_PLUGIN_ID}-latin-${data.n}`,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'steiner-bibd') {
    const kind = params.designKind || 'sts7';
    const data = buildSteinerDesign(kind);
    return {
      id: `${COMBINATORICS_MATROIDS_PLUGIN_ID}-${data.kind}`,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  return buildCombinatoricsInstance('matroid-graphic-k4', params);
}

export const combinatoricsMatroidsPlugin = {
  id: COMBINATORICS_MATROIDS_PLUGIN_ID,
  name: 'Matroids, Young Tableaux & Block Designs',
  shortName: 'Matroids & Tableaux',
  category: 'combinatorics-designs',
  version: '1.0.0',
  status: 'live',
  accent: '#f43f5e',
  symbol: '⊞',
  summary:
    'Graphic/Fano/Uniform matroids & base polytopes, RSK Young tableaux, MOLS Latin squares & Steiner BIBD designs.',
  presets: [
    {
      id: 'matroid-graphic-k4',
      name: 'Graphic Matroid M(K₄) & 3D Base Polytope',
      description: '16 spanning-tree bases, 7 circuits, greedy basis witness & basis-exchange polytope.',
    },
    {
      id: 'matroid-fano',
      name: 'Fano Matroid F₇ (Binary Non-Graphic)',
      description: '28 bases over 𝔽₂³, 7 Fano 3-circuits, dual F₇* rank 4.',
    },
    {
      id: 'matroid-uniform',
      name: 'Uniform Matroid U_{r,n} & Hypersimplex Δ(r,n)',
      description: 'Parametric uniform matroid & 3D projected hypersimplex (Δ(2,4) = Octahedron).',
    },
    {
      id: 'young-tableau-rsk',
      name: 'Young Diagrams, Hook-Length & RSK Tableaux',
      description: 'Exact Robinson–Schensted bumping (P, Q), Hook-Length f^λ & conjugate λ\'.',
    },
    {
      id: 'latin-mols',
      name: 'Latin Squares & Mutually Orthogonal MOLS',
      description: 'Finite-field Graeco–Latin pairs (L₁, L₂) with n² distinct pairs & full transversal.',
    },
    {
      id: 'steiner-bibd',
      name: 'Steiner Triple Systems & BIBD (S(2,3,7) / S(2,3,9))',
      description: 'Pairwise-balanced triple systems verifying vr=bk, λ(v-1)=r(k-1) & Fisher b≥v.',
    },
  ],
  resetParamsOnPresetChange: ['dualMode', 'rankR', 'groundN', 'permText', 'conjugate', 'latinN', 'designKind'],
  paramSchema: [],

  getParamSchema(instance) {
    const presetId = instance?.presetId || 'matroid-graphic-k4';
    if (presetId === 'matroid-graphic-k4' || presetId === 'matroid-fano') {
      return [
        {
          id: 'dualMode',
          label: 'Dual Matroid M* (Complement Bases)',
          type: 'toggle',
          defaultValue: false,
        },
      ];
    }
    if (presetId === 'matroid-uniform') {
      return [
        {
          id: 'rankR',
          label: 'Rank r',
          type: 'range',
          min: 1,
          max: 4,
          step: 1,
          defaultValue: 2,
          half: true,
        },
        {
          id: 'groundN',
          label: 'Ground Size n',
          type: 'range',
          min: 4,
          max: 6,
          step: 1,
          defaultValue: 4,
          half: true,
        },
      ];
    }
    if (presetId === 'young-tableau-rsk') {
      return [
        {
          id: 'permText',
          label: 'Permutation σ (2–9 ints)',
          type: 'text',
          defaultValue: instance?.data?.permString || '3,1,4,2,5',
          placeholder: 'e.g. 3,1,4,2,5',
        },
        {
          id: 'conjugate',
          label: "Conjugate Partition λ' (Transpose P, Q)",
          type: 'toggle',
          defaultValue: false,
        },
      ];
    }
    if (presetId === 'latin-mols') {
      return [
        {
          id: 'latinN',
          label: 'Order n (Finite Field 𝔽_n)',
          type: 'select',
          defaultValue: '4',
          options: [
            { value: '3', label: 'n = 3 · 𝔽₃ (9 pairs)' },
            { value: '4', label: 'n = 4 · 𝔽₄ (16 pairs)' },
            { value: '5', label: 'n = 5 · 𝔽₅ (25 pairs)' },
          ],
        },
      ];
    }
    return [
      {
        id: 'designKind',
        label: 'Steiner System S(2,3,v)',
        type: 'select',
        defaultValue: 'sts7',
        options: [
          { value: 'sts7', label: 'S(2,3,7) · Fano Plane (7 pts, 7 blocks)' },
          { value: 'sts9', label: 'S(2,3,9) · Affine Plane AG(2,3) (9 pts, 12 blocks)' },
        ],
      },
    ];
  },

  getLiveReadout(instance) {
    const d = instance?.data;
    if (!d) return null;
    if (d.mode === 'matroid') {
      const gb = d.greedyBasis.elements.map((i) => d.elements[i]).join(',');
      return {
        primary: `r = ${d.rank} · |ℬ| = ${d.baseCount} bases`,
        secondary: `Greedy Min Basis: {${gb}} (w = ${d.greedyBasis.totalWeight})`,
        extra: `${d.circuitCount} circuits · ${d.exchangeEdgeCount} basis-exchange edges`,
      };
    }
    if (d.mode === 'young-rsk') {
      return {
        primary: `λ = (${d.shape.join(', ')}) · f^λ = ${d.fLambda}`,
        secondary: `σ = [${d.perm.join(', ')}] → LIS=${d.longestIncreasingSubseq}, LDS=${d.longestDecreasingSubseq}`,
        extra: `Π h(i,j) = ${d.hookProduct} · λ' = (${d.conjugateShape.join(', ')})`,
      };
    }
    if (d.mode === 'latin-mols') {
      return {
        primary: `${d.distinctPairCount}/${d.totalPairs} Distinct Graeco–Latin Pairs`,
        secondary: `Field ${d.fieldLabel} · Transversal: ${d.transversal.length}/${d.n} cells`,
        extra: d.isOrthogonal ? 'Certified Mutually Orthogonal (L₁ ⊥ L₂)' : 'Orthogonality failed',
      };
    }
    return {
      primary: `BIBD (${d.v}, ${d.b}, ${d.r}, ${d.k}, λ=${d.lambda})`,
      secondary: `vr = ${d.v * d.r} = bk · λ(v−1) = ${d.lambda * (d.v - 1)} = r(k−1)`,
      extra: `Fisher b=${d.b} ≥ v=${d.v} · ${d.symmetricDesign ? 'Symmetric Design' : 'Affine Design'}`,
    };
  },

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Combinatorial Incidence CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'adjacency-csv', label: 'Exchange / Block Graph CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('matroid-graphic-k4', params);
  },

  getPreset(presetId, params = {}) {
    return buildCombinatoricsInstance(presetId || 'matroid-graphic-k4', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No combinatorial data', items: [] };

    if (d.mode === 'matroid') {
      const gbStr = `{${d.greedyBasis.elements.map((i) => d.elements[i]).join(',')}}`;
      return {
        summary: `Rank ${d.rank} · ${d.baseCount} bases · ${d.circuitCount} circuits`,
        items: [
          {
            key: 'bases',
            label: 'Bases |ℬ| & Rank',
            value: `${d.baseCount} (r=${d.rank})`,
            badge: d.dual ? `Dual M* (n=${d.groundSize})` : `Primal M (n=${d.groundSize})`,
            tone: 'good',
          },
          {
            key: 'circuits',
            label: 'Circuits |𝒞|',
            value:
              d.kind === 'fano-f7' && !d.dual
                ? `${d.threeCircuits.length} lines (${d.circuitCount} tot)`
                : String(d.circuitCount),
            badge:
              d.kind === 'graphic-k4'
                ? `${d.threeCircuits.length} 3-cycles + ${d.fourCircuits.length} 4-cycles`
                : d.kind === 'fano-f7'
                  ? d.dual
                    ? `${d.fourCircuits.length} 4-cocircuits`
                    : `${d.threeCircuits.length} Fano 3-circuits`
                  : `C(${d.groundSize},${d.rank + 1}) = ${d.expectedCircuits}`,
            tone: 'info',
          },
          {
            key: 'greedy',
            label: 'Greedy Min Basis',
            value: gbStr,
            badge: `Weight ${d.greedyBasis.totalWeight} · ${d.exchangeEdgeCount} edges`,
            tone: 'accent',
            witnessKey: 'greedy-basis',
          },
          {
            key: 'repr',
            label: 'Representability',
            value: d.isGraphic ? 'Graphic & Binary' : d.isBinary ? 'Binary (Non-Graphic)' : 'Non-Binary',
            badge: d.representableOver,
            tone: d.isBinary ? 'good' : 'warn',
          },
        ],
      };
    }

    if (d.mode === 'young-rsk') {
      return {
        summary: `λ=(${d.shape.join(',')}) · f^λ=${d.fLambda} · n=${d.n}`,
        items: [
          {
            key: 'hook-formula',
            label: 'Hook-Length f^λ',
            value: `${d.fLambda} SYT`,
            badge: `${d.n}! / ${d.hookProduct} = ${d.fLambda}`,
            tone: 'good',
            witnessKey: 'corner-hook',
          },
          {
            key: 'shape',
            label: 'Partition λ ↔ λ\'',
            value: `(${d.shape.join(',')})`,
            badge: `Conjugate λ' = (${d.conjugateShape.join(',')})`,
            tone: 'accent',
          },
          {
            key: 'schensted',
            label: 'Schensted LIS / LDS',
            value: `LIS ${d.longestIncreasingSubseq} · LDS ${d.longestDecreasingSubseq}`,
            badge: `Row₁ = ${d.longestIncreasingSubseq}, Col₁ = ${d.longestDecreasingSubseq}`,
            tone: 'info',
          },
          {
            key: 'syt-valid',
            label: 'RSK Bijection Check',
            value: d.validSYT ? 'Valid SYT (P, Q)' : 'Invalid',
            badge: `${d.bumpSteps.length} bumping steps`,
            tone: d.validSYT ? 'good' : 'warn',
          },
        ],
      };
    }

    if (d.mode === 'latin-mols') {
      return {
        summary: `${d.n}×${d.n} MOLS · ${d.distinctPairCount}/${d.totalPairs} distinct pairs`,
        items: [
          {
            key: 'mols-pairs',
            label: 'Distinct Pairs (L₁,L₂)',
            value: `${d.distinctPairCount} / ${d.totalPairs}`,
            badge: d.isOrthogonal ? '100% Orthogonal MOLS' : 'Collision detected',
            tone: d.isOrthogonal ? 'good' : 'warn',
          },
          {
            key: 'latin-check',
            label: 'Row/Col Latin Axiom',
            value: d.isLatin1 && d.isLatin2 ? 'Verified ✓' : 'Failed',
            badge: `Order n = ${d.n} (${d.fieldLabel})`,
            tone: d.isLatin1 && d.isLatin2 ? 'good' : 'warn',
          },
          {
            key: 'transversal',
            label: 'Full Transversal',
            value: `${d.transversal.length} cells`,
            badge: d.transversalValid ? 'L₂=0 transversal certified' : 'Incomplete',
            tone: 'accent',
            witnessKey: 'transversal',
          },
          {
            key: 'bound',
            label: 'Max MOLS Bound',
            value: `N(${d.n}) = ${d.maxMolsBound}`,
            badge: `Complete affine plane AG(2,${d.n})`,
            tone: 'info',
          },
        ],
      };
    }

    return {
      summary: `S(2,${d.k},${d.v}) · ${d.b} blocks · λ=${d.lambda}`,
      items: [
        {
          key: 'bibd-params',
          label: 'BIBD (v,b,r,k,λ)',
          value: `(${d.v},${d.b},${d.r},${d.k},${d.lambda})`,
          badge: d.isValidBIBD ? 'Balanced BIBD ✓' : 'Imbalanced',
          tone: d.isValidBIBD ? 'good' : 'warn',
        },
        {
          key: 'vr-bk',
          label: 'Counting vr = bk',
          value: `${d.v * d.r} = ${d.b * d.k}`,
          badge: d.vrEqualsBk ? 'Exact identity ✓' : 'Mismatch',
          tone: d.vrEqualsBk ? 'good' : 'warn',
        },
        {
          key: 'lambda-id',
          label: 'Pairwise λ(v−1)=r(k−1)',
          value: `${d.lambda * (d.v - 1)} = ${d.r * (d.k - 1)}`,
          badge: `Every pair in [${d.pairBalanceMin}, ${d.pairBalanceMax}] block`,
          tone: d.lambdaIdentity ? 'good' : 'warn',
        },
        {
          key: 'fisher',
          label: "Fisher's Inequality",
          value: `b=${d.b} ≥ v=${d.v}`,
          badge: d.symmetricDesign ? 'Symmetric (b = v)' : 'Resolvable Affine Plane',
          tone: d.fisherInequality ? 'info' : 'warn',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;

    if (d?.mode === 'matroid') {
      const channels = d.elements.map((el, idx) => ({
        index: idx,
        label: el,
        pitchIndex: idx,
      }));
      const visBases = d.bases.slice(0, 16);
      const steps = visBases.map((b, idx) => ({
        index: idx,
        label: `B${idx + 1}`,
        durationMult: idx === d.greedyBasis.basisIndex ? 1.4 : 1,
        voices: b.map((eIdx) => ({
          channel: eIdx,
          weight: idx === d.greedyBasis.basisIndex ? 1.15 : 0.85,
          label: d.elements[eIdx],
        })),
      }));
      return normalizeSoundproofSpec({
        structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Basis Incidence Loom`,
        axisTimeLabel: 'Matroid Bases ℬ',
        axisPitchLabel: 'Ground Elements E',
        dualityTheorem:
          '90° transpose swaps matroid bases with ground-element membership; matroid duality M ↔ M* complements every chord.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'young-rsk') {
      const maxCols = d.shape[0] || 1;
      const channels = Array.from({ length: maxCols }, (_, c) => ({
        index: c,
        label: `col ${c + 1}`,
        pitchIndex: c,
      }));
      const steps = d.P.map((row, r) => ({
        index: r,
        label: `row ${r + 1}`,
        durationMult: 1,
        voices: row.map((val, c) => ({
          channel: c,
          weight: 0.65 + 0.35 * (d.hooks[r][c] / Math.max(1, d.n)),
          label: String(val),
        })),
      }));
      return normalizeSoundproofSpec({
        structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Young Diagram Loom`,
        axisTimeLabel: 'Diagram Rows λ_i',
        axisPitchLabel: 'Diagram Columns λ\'_j',
        dualityTheorem:
          "90° geometric transpose IS Young partition conjugation λ ↔ λ' (swapping rows and columns while preserving f^λ = f^{λ'}!).",
        channels,
        steps,
      });
    }

    if (d?.mode === 'latin-mols') {
      const channels = Array.from({ length: d.n }, (_, s) => ({
        index: s,
        label: `sym ${s}`,
        pitchIndex: s,
      }));
      const steps = d.L1.map((row, r) => ({
        index: r,
        label: `R${r + 1}`,
        durationMult: 1,
        voices: row.map((sym1, c) => ({
          channel: sym1,
          weight: d.L2[r][c] === 0 ? 1.2 : 0.75,
          label: `(${sym1},${d.L2[r][c]})`,
        })),
      }));
      return normalizeSoundproofSpec({
        structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Graeco–Latin Polyphony`,
        axisTimeLabel: 'Latin Square Rows',
        axisPitchLabel: 'Orthogonal Symbol Channels',
        dualityTheorem:
          '90° transpose swaps rows and columns while preserving the Latin bijection and orthogonal transversal accents.',
        channels,
        steps,
      });
    }

    // Steiner BIBD
    const channels = d.points.map((pt, idx) => ({
      index: idx,
      label: pt,
      pitchIndex: idx,
    }));
    const steps = d.blocks.map((blk, idx) => ({
      index: idx,
      label: `B${idx + 1}`,
      durationMult: 1,
      voices: blk.map((pIdx) => ({ channel: pIdx, weight: 0.95, label: d.points[pIdx] })),
    }));
    return normalizeSoundproofSpec({
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      instanceId: instance.id,
      title: `${d.title} · Block–Point Incidence`,
      axisTimeLabel: `Steiner Blocks (b=${d.b})`,
      axisPitchLabel: `Design Points (v=${d.v})`,
      dualityTheorem:
        '90° transpose builds the dual design D* exchanging points and blocks (self-dual for symmetric S(2,3,7) Fano plane!).',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (d?.mode === 'matroid') {
      const inc = d.bases.map((b) => {
        const row = new Array(d.groundSize).fill(0);
        for (const e of b) row[e] = 1;
        return row;
      });
      const nB = d.bases.length;
      const adj = Array.from({ length: nB }, () => new Array(nB).fill(0));
      for (const [u, v] of d.exchangeEdges) {
        adj[u][v] = 1;
        adj[v][u] = 1;
      }
      return {
        name: d.title,
        structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        colLabels: d.elements,
        rowLabels: d.basisLabels,
        payload: { presetId: instance.presetId, dualMode: d.dual, rank: d.rank, groundSize: d.groundSize },
      };
    }

    if (d?.mode === 'steiner-bibd') {
      return {
        name: d.title,
        structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
        incidenceMatrix: d.incidenceMatrix,
        colLabels: d.points,
        rowLabels: d.blockLabels,
        payload: { presetId: instance.presetId, designKind: d.kind },
      };
    }

    const sp = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,
      incidenceMatrix: sp.incidenceMatrix,
      colLabels: sp.channels.map((c) => c.label),
      rowLabels: sp.steps.map((s) => s.label),
      payload: {
        presetId: instance.presetId,
        permString: d?.permString,
        latinN: d?.n,
      },
    };
  },

  fromCanonicalExchange(exchange) {
    const p = exchange?.payload || {};
    if (p.presetId) {
      return this.getPreset(p.presetId, {
        dualMode: p.dualMode,
        rankR: p.rank,
        groundN: p.groundSize,
        permText: p.permString,
        latinN: p.latinN,
        designKind: p.designKind,
      });
    }
    return this.getPreset('matroid-graphic-k4', {});
  },
};
