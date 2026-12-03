/**
 * Pure-JS Combinatorial Extremal Invariants & Live 3D Witness Solver
 *
 * Computes exact numerical invariants AND 3D-highlightable witness substructures
 * with clean size guards and deterministic fallbacks for large uploaded DBs:
 *  - Maximum Matching ν(H) + witness disjoint edge set
 *  - Minimum Transversal / Hitting Set τ(H) + witness vertex set
 *  - Fractional LP Relaxation ν*(H) = τ*(H), integrality gap τ/ν, Kőnig check
 *  - Weak Chromatic Number χ(H) / Property B + explicit vertex coloring
 *  - Strong Chromatic Number χ_s(H) + 2-section vertex coloring
 *  - Conformality (Berge–Gilmore dual of Helly) + witness non-conformal clique
 *  - Helly Property + minimal hollow-core witness subfamily
 *  - Balancedness + shortest unbalanced odd-cycle witness
 *  - α-Acyclicity / GYO-Reduction step-by-step trace
 *  - VC-Dimension + largest shattered vertex subset witness
 *  - Automorphism Group |Aut(H)| + vertex & hyperedge orbit partitions
 *  - Topological Nerve Complex N(H) Betti numbers (β₀, β₁, β₂) & Euler χ_top
 */

import {
  canonicalSignature,
  normalizeBinaryMatrix,
} from './hypergraphs.js';

export const WITNESS_PALETTE = [
  0x00b4ff, // cyan
  0xff2a5f, // crimson
  0xfbbf24, // gold
  0x34d399, // emerald
  0xc084fc, // violet
  0xf97316, // orange
  0x22d3ee, // aqua
  0xf472b6, // pink
  0xa3e635, // lime
  0x818cf8, // indigo
];

export const WITNESS_CSS_PALETTE = [
  '#00b4ff',
  '#ff2a5f',
  '#fbbf24',
  '#34d399',
  '#c084fc',
  '#f97316',
  '#22d3ee',
  '#f472b6',
  '#a3e635',
  '#818cf8',
];

export const INVARIANT_METADATA = {
  nu: {
    key: 'nu',
    symbol: 'ν(H)',
    label: 'Matching ν',
    witnessType: 'edges',
    summary: 'Maximum number of pairwise-disjoint hyperedges; illuminates the witness matching shells.',
  },
  tau: {
    key: 'tau',
    symbol: 'τ(H)',
    label: 'Transversal τ',
    witnessType: 'vertices',
    summary: 'Minimum hitting-set size meeting every hyperedge; illuminates gold transversal vertices.',
  },
  lp: {
    key: 'lp',
    symbol: 'ν*=τ*',
    label: 'Fractional LP',
    witnessType: 'fractional',
    summary: 'Strong LP duality relaxation ν(H) ≤ ν*(H) = τ*(H) ≤ τ(H) with integrality gap τ/ν.',
  },
  konig: {
    key: 'konig',
    symbol: 'τ=ν',
    label: 'Kőnig',
    witnessType: 'both',
    summary: 'Holds when minimum transversal equals maximum matching (τ = ν); highlights both witnesses.',
  },
  weakChi: {
    key: 'weakChi',
    symbol: 'χ(H)',
    label: 'Weak χ / Prop B',
    witnessType: 'vertex-coloring',
    summary: 'Minimum colors avoiding monochromatic edges (|e| ≥ 2). Property B holds iff 2-colorable.',
  },
  strongChi: {
    key: 'strongChi',
    symbol: 'χₛ(H)',
    label: 'Strong χₛ',
    witnessType: 'vertex-coloring',
    summary: 'Chromatic number of 2-section G₂(H): vertices sharing any hyperedge receive distinct colors.',
  },
  conformal: {
    key: 'conformal',
    symbol: 'Conf',
    label: 'Conformal',
    witnessType: 'vertices',
    summary: 'Every maximal clique of 2-section G₂(H) lies in a hyperedge (Berge–Gilmore dual of Helly).',
  },
  helly: {
    key: 'helly',
    symbol: 'Helly',
    label: 'Helly Witness',
    witnessType: 'edges',
    summary: 'Illuminates a minimal pairwise-intersecting hollow subfamily when Helly fails.',
  },
  balanced: {
    key: 'balanced',
    symbol: 'Bal',
    label: 'Balanced',
    witnessType: 'cycle',
    summary: 'Every odd incidence cycle has an edge containing ≥ 3 cycle vertices; highlights unbalanced cycle.',
  },
  gyo: {
    key: 'gyo',
    symbol: 'GYO',
    label: 'α-Acyclic (GYO)',
    witnessType: 'gyo',
    summary: 'Graham–Yu–Özsoyoğlu hypertree acyclicity reduction; highlights any irreducible cyclic core.',
  },
  vc: {
    key: 'vc',
    symbol: 'VC',
    label: 'VC-Dim',
    witnessType: 'vertices',
    summary: 'Largest vertex subset S shattered into all 2^|S| trace patterns by hyperedges.',
  },
  aut: {
    key: 'aut',
    symbol: '|Aut|',
    label: 'Symmetry |Aut|',
    witnessType: 'orbits',
    summary: 'Exact automorphism group order; paints vertex & hyperedge equivalence orbits.',
  },
  nerve: {
    key: 'nerve',
    symbol: 'N(H)',
    label: 'Nerve β₀,β₁,β₂',
    witnessType: 'nerve',
    summary: 'Simplicial Nerve Complex Betti numbers (components, loops, voids) and Euler characteristic.',
  },
};

// ---------------------------------------------------------------------------
// Helpers: Matrix Extraction & Rational Formatting
// ---------------------------------------------------------------------------

function extractMatrix(input) {
  if (!input) return [];
  if (Array.isArray(input)) return normalizeBinaryMatrix(input);
  if (Array.isArray(input.matrix)) return normalizeBinaryMatrix(input.matrix);
  return [];
}

function getNonEmptyEdgeRows(m) {
  const active = [];
  for (let i = 0; i < m.length; i += 1) {
    let any = false;
    for (let j = 0; j < m[i].length; j += 1) {
      if (m[i][j]) {
        any = true;
        break;
      }
    }
    if (any) active.push(i);
  }
  return active;
}

/**
 * Snaps a floating-point LP objective value to a clean rational string (e.g. '7/3', '3/2', '2').
 */
export function formatRational(val, maxDen = 60, tol = 1e-6) {
  if (!Number.isFinite(val)) return '—';
  if (Math.abs(val) < tol) return '0';
  const rounded = Math.round(val);
  if (Math.abs(val - rounded) < tol) return String(rounded);

  let bestNum = rounded;
  let bestDen = 1;
  let bestErr = Math.abs(val - rounded);

  for (let d = 2; d <= maxDen; d += 1) {
    const n = Math.round(val * d);
    const err = Math.abs(val - n / d);
    if (err < bestErr - 1e-12) {
      bestErr = err;
      bestNum = n;
      bestDen = d;
      if (err < tol) break;
    }
  }

  if (bestErr < tol && bestDen > 1) {
    return `${bestNum}/${bestDen}`;
  }
  return Number(val.toFixed(3)).toString();
}

function buildEdgeBitmasks(m) {
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const masks = new Array(numE);
  for (let i = 0; i < numE; i += 1) {
    let mask = 0n;
    for (let j = 0; j < numV; j += 1) {
      if (m[i][j]) mask |= 1n << BigInt(j);
    }
    masks[i] = mask;
  }
  return masks;
}

function buildTwoSectionAdj(m) {
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const adj = Array.from({ length: numV }, () => new Set());
  for (let i = 0; i < numE; i += 1) {
    const verts = [];
    for (let j = 0; j < numV; j += 1) {
      if (m[i][j]) verts.push(j);
    }
    for (let a = 0; a < verts.length; a += 1) {
      for (let b = a + 1; b < verts.length; b += 1) {
        adj[verts[a]].add(verts[b]);
        adj[verts[b]].add(verts[a]);
      }
    }
  }
  return adj;
}

// ---------------------------------------------------------------------------
// 1. Maximum Matching ν(H) — Exact Branch-and-Bound + Greedy 2-Opt Fallback
// ---------------------------------------------------------------------------

export function solveMatching(rawInput) {
  const m = extractMatrix(rawInput);
  const activeRows = getNonEmptyEdgeRows(m);
  const k = activeRows.length;
  if (k === 0) {
    return { value: 0, witnessEdges: [], exact: true };
  }

  const edgeMasks = buildEdgeBitmasks(m);
  // Build conflict adjacency (edge a conflicts with edge b iff they share a vertex)
  const conflictMask = new Array(k).fill(0n);
  const conflictDeg = new Array(k).fill(0);
  for (let a = 0; a < k; a += 1) {
    for (let b = a + 1; b < k; b += 1) {
      if ((edgeMasks[activeRows[a]] & edgeMasks[activeRows[b]]) !== 0n) {
        conflictMask[a] |= 1n << BigInt(b);
        conflictMask[b] |= 1n << BigInt(a);
        conflictDeg[a] += 1;
        conflictDeg[b] += 1;
      }
    }
  }

  // Greedy min-conflict-degree initial solution
  const order = Array.from({ length: k }, (_, i) => i).sort((a, b) => conflictDeg[a] - conflictDeg[b]);
  let bestLocal = [];
  let blocked = 0n;
  for (const idx of order) {
    if ((blocked & (1n << BigInt(idx))) === 0n) {
      bestLocal.push(idx);
      blocked |= (1n << BigInt(idx)) | conflictMask[idx];
    }
  }

  if (k > 24) {
    // 1-to-2 swap local search improvement for large DBs
    let improved = true;
    while (improved) {
      improved = false;
      const inSet = new Set(bestLocal);
      for (let pos = 0; pos < bestLocal.length && !improved; pos += 1) {
        const u = bestLocal[pos];
        let otherMask = 0n;
        for (const w of bestLocal) {
          if (w !== u) otherMask |= (1n << BigInt(w)) | conflictMask[w];
        }
        const avail = [];
        for (let c = 0; c < k; c += 1) {
          if (!inSet.has(c) && (otherMask & (1n << BigInt(c))) === 0n) {
            avail.push(c);
          }
        }
        for (let i = 0; i < avail.length && !improved; i += 1) {
          for (let j = i + 1; j < avail.length; j += 1) {
            if ((conflictMask[avail[i]] & (1n << BigInt(avail[j]))) === 0n) {
              bestLocal.splice(pos, 1, avail[i], avail[j]);
              improved = true;
              break;
            }
          }
        }
      }
    }
    return {
      value: bestLocal.length,
      witnessEdges: bestLocal.map((i) => activeRows[i]).sort((a, b) => a - b),
      exact: false,
    };
  }

  // Exact branch-and-bound max independent set with greedy clique-cover upper bound
  const MAX_NODES = 25000;
  let nodes = 0;
  let budgetHit = false;
  const current = [];

  function cliqueCoverUpperBound(candList) {
    // Partition candidates into cliques of conflict graph; at most 1 edge per clique can be chosen
    const cliques = [];
    for (let i = 0; i < candList.length; i += 1) {
      const u = candList[i];
      const uBit = 1n << BigInt(u);
      let placed = false;
      for (let c = 0; c < cliques.length; c += 1) {
        // u fits into clique c iff u conflicts with every element already in clique c
        if ((cliques[c].allNeighbors & uBit) === uBit) {
          cliques[c].allNeighbors &= conflictMask[u];
          placed = true;
          break;
        }
      }
      if (!placed) {
        cliques.push({ allNeighbors: conflictMask[u] });
      }
    }
    return cliques.length;
  }

  function search(candList) {
    if (budgetHit) return;
    nodes += 1;
    if (nodes > MAX_NODES) {
      budgetHit = true;
      return;
    }

    if (candList.length === 0) {
      if (current.length > bestLocal.length) {
        bestLocal = current.slice();
      }
      return;
    }

    if (current.length + candList.length <= bestLocal.length) return;
    if (current.length + cliqueCoverUpperBound(candList) <= bestLocal.length) return;

    const u = candList[0];
    const uConflict = conflictMask[u];

    // Branch 1: Include u
    current.push(u);
    const nextWith = [];
    for (let i = 1; i < candList.length; i += 1) {
      const w = candList[i];
      if ((uConflict & (1n << BigInt(w))) === 0n) nextWith.push(w);
    }
    search(nextWith);
    current.pop();

    // Branch 2: Exclude u
    search(candList.slice(1));
  }

  search(order);

  return {
    value: bestLocal.length,
    witnessEdges: bestLocal.map((i) => activeRows[i]).sort((a, b) => a - b),
    exact: !budgetHit,
  };
}

// ---------------------------------------------------------------------------
// 2. Minimum Transversal / Hitting Set τ(H) — Exact Branch-and-Bound
// ---------------------------------------------------------------------------

export function solveTransversal(rawInput) {
  const m = extractMatrix(rawInput);
  const activeRows = getNonEmptyEdgeRows(m);
  const numV = m.length > 0 ? m[0].length : 0;
  if (activeRows.length === 0 || numV === 0) {
    return { value: 0, witnessVertices: [], exact: true };
  }

  // Keep only inclusion-minimal hyperedges (supersets are automatically hit!)
  const edgeMasksAll = buildEdgeBitmasks(m);
  const minimalMasks = [];
  for (const r of activeRows) {
    const mask = edgeMasksAll[r];
    let dominated = false;
    for (const other of activeRows) {
      if (other === r) continue;
      const om = edgeMasksAll[other];
      if (om !== mask && (om & mask) === om) {
        dominated = true;
        break;
      }
    }
    if (!dominated && !minimalMasks.includes(mask)) {
      minimalMasks.push(mask);
    }
  }

  const edgeVerts = minimalMasks.map((mask) => {
    const verts = [];
    for (let v = 0; v < numV; v += 1) {
      if ((mask & (1n << BigInt(v))) !== 0n) verts.push(v);
    }
    return verts;
  });

  // Greedy max-coverage + redundancy pruning for tight initial upper bound
  function greedyHittingSet() {
    const uncovered = new Set(minimalMasks.map((_, i) => i));
    const chosen = [];
    while (uncovered.size > 0) {
      let bestV = -1;
      let bestCov = -1;
      for (let v = 0; v < numV; v += 1) {
        const bit = 1n << BigInt(v);
        let cov = 0;
        for (const ei of uncovered) {
          if ((minimalMasks[ei] & bit) !== 0n) cov += 1;
        }
        if (cov > bestCov) {
          bestCov = cov;
          bestV = v;
        }
      }
      if (bestV === -1 || bestCov === 0) break;
      chosen.push(bestV);
      const bit = 1n << BigInt(bestV);
      for (const ei of [...uncovered]) {
        if ((minimalMasks[ei] & bit) !== 0n) uncovered.delete(ei);
      }
    }
    // Prune any redundant vertex
    const pruned = chosen.slice();
    for (let i = pruned.length - 1; i >= 0; i -= 1) {
      const testMask = pruned.reduce(
        (acc, v, idx) => (idx === i ? acc : acc | (1n << BigInt(v))),
        0n
      );
      if (minimalMasks.every((em) => (em & testMask) !== 0n)) {
        pruned.splice(i, 1);
      }
    }
    return pruned.sort((a, b) => a - b);
  }

  let bestSol = greedyHittingSet();

  if (numV > 26 || minimalMasks.length > 40) {
    return { value: bestSol.length, witnessVertices: bestSol, exact: false };
  }

  const MAX_NODES = 30000;
  let nodes = 0;
  let budgetHit = false;
  const current = [];

  function lowerBoundDisjoint(uncoveredIdx) {
    let usedV = 0n;
    let disjointCount = 0;
    // Process smaller edges first for stronger packing bound
    for (let i = 0; i < uncoveredIdx.length; i += 1) {
      const em = minimalMasks[uncoveredIdx[i]];
      if ((em & usedV) === 0n) {
        disjointCount += 1;
        usedV |= em;
      }
    }
    return disjointCount;
  }

  function search(uncoveredIdx) {
    if (budgetHit) return;
    nodes += 1;
    if (nodes > MAX_NODES) {
      budgetHit = true;
      return;
    }

    if (uncoveredIdx.length === 0) {
      if (current.length < bestSol.length) {
        bestSol = current.slice().sort((a, b) => a - b);
      }
      return;
    }

    if (current.length + 1 >= bestSol.length) {
      // Can we cover all remaining with 1 vertex?
      let common = minimalMasks[uncoveredIdx[0]];
      for (let i = 1; i < uncoveredIdx.length; i += 1) {
        common &= minimalMasks[uncoveredIdx[i]];
        if (common === 0n) return;
      }
      if (common !== 0n) {
        for (let v = 0; v < numV; v += 1) {
          if ((common & (1n << BigInt(v))) !== 0n) {
            bestSol = [...current, v].sort((a, b) => a - b);
            return;
          }
        }
      }
      return;
    }

    if (current.length + lowerBoundDisjoint(uncoveredIdx) >= bestSol.length) return;

    // Pick uncovered edge with minimum cardinality (unit edges force immediate branch)
    let pivotEdge = uncoveredIdx[0];
    let minLen = edgeVerts[pivotEdge].length;
    for (let i = 1; i < uncoveredIdx.length; i += 1) {
      const ei = uncoveredIdx[i];
      if (edgeVerts[ei].length < minLen) {
        minLen = edgeVerts[ei].length;
        pivotEdge = ei;
        if (minLen === 1) break;
      }
    }

    // Order candidate vertices in pivotEdge by descending coverage of uncoveredIdx
    const candidates = edgeVerts[pivotEdge]
      .map((v) => {
        const bit = 1n << BigInt(v);
        let cov = 0;
        for (let i = 0; i < uncoveredIdx.length; i += 1) {
          if ((minimalMasks[uncoveredIdx[i]] & bit) !== 0n) cov += 1;
        }
        return { v, cov };
      })
      .sort((a, b) => b.cov - a.cov);

    for (const { v } of candidates) {
      const bit = 1n << BigInt(v);
      current.push(v);
      const nextUncovered = [];
      for (let i = 0; i < uncoveredIdx.length; i += 1) {
        const ei = uncoveredIdx[i];
        if ((minimalMasks[ei] & bit) === 0n) nextUncovered.push(ei);
      }
      search(nextUncovered);
      current.pop();
      if (budgetHit) return;
    }
  }

  const allIdx = Array.from({ length: minimalMasks.length }, (_, i) => i).sort(
    (a, b) => edgeVerts[a].length - edgeVerts[b].length
  );
  search(allIdx);

  return {
    value: bestSol.length,
    witnessVertices: bestSol,
    exact: !budgetHit,
  };
}

// ---------------------------------------------------------------------------
// 3. Fractional LP Relaxation ν*(H) = τ*(H) — Exact Tableau Simplex (Bland's Rule)
// ---------------------------------------------------------------------------

export function solveFractionalLP(rawInput) {
  const m = extractMatrix(rawInput);
  const activeRows = getNonEmptyEdgeRows(m);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;

  if (activeRows.length === 0 || numV === 0) {
    return {
      nuStar: 0,
      tauStar: 0,
      nuStarLabel: '0',
      tauStarLabel: '0',
      yWeights: new Array(numE).fill(0),
      xWeights: new Array(numV).fill(0),
      exact: true,
    };
  }

  const k = activeRows.length;

  // Guard for large uploaded DBs: fast primal-dual multiplicative-weights estimate
  if (k > 30 || numV > 30) {
    const y = new Array(k).fill(0);
    const x = new Array(numV).fill(0);
    const degV = new Array(numV).fill(0);
    for (let i = 0; i < k; i += 1) {
      const r = activeRows[i];
      for (let j = 0; j < numV; j += 1) {
        if (m[r][j]) degV[j] += 1;
      }
    }
    const maxDeg = Math.max(1, ...degV);
    const minCard = Math.max(
      1,
      Math.min(...activeRows.map((r) => m[r].reduce((s, v) => s + v, 0)))
    );
    for (let i = 0; i < k; i += 1) y[i] = 1 / maxDeg;
    for (let j = 0; j < numV; j += 1) x[j] = 1 / minCard;
    const nuEst = y.reduce((s, v) => s + v, 0);
    const tauEst = x.reduce((s, v) => s + v, 0);
    const yFull = new Array(numE).fill(0);
    activeRows.forEach((r, i) => {
      yFull[r] = y[i];
    });
    return {
      nuStar: Number(nuEst.toFixed(4)),
      tauStar: Number(tauEst.toFixed(4)),
      nuStarLabel: formatRational(nuEst),
      tauStarLabel: formatRational(tauEst),
      yWeights: yFull,
      xWeights: x,
      exact: false,
    };
  }

  // Exact Simplex for max sum(y_i) s.t. M^T y + s = 1, y >= 0, s >= 0
  // Variables: 0..k-1 are y_i; k..k+numV-1 are slacks s_j; last col (k+numV) is RHS.
  const totalCols = k + numV + 1;
  const tab = Array.from({ length: numV + 1 }, () => new Float64Array(totalCols));
  const basis = new Int32Array(numV);

  for (let j = 0; j < numV; j += 1) {
    for (let i = 0; i < k; i += 1) {
      tab[j][i] = m[activeRows[i]][j];
    }
    tab[j][k + j] = 1;
    tab[j][totalCols - 1] = 1;
    basis[j] = k + j;
  }

  // Objective row: z - sum(y_i) = 0
  for (let i = 0; i < k; i += 1) {
    tab[numV][i] = -1;
  }

  const EPS = 1e-9;
  const MAX_PIVOTS = 600;
  let pivots = 0;
  let exact = true;

  while (pivots < MAX_PIVOTS) {
    // Bland's rule: first column with reduced cost < -EPS
    let enterCol = -1;
    for (let c = 0; c < k + numV; c += 1) {
      if (tab[numV][c] < -EPS) {
        enterCol = c;
        break;
      }
    }
    if (enterCol === -1) break;

    // Min ratio test with Bland tie-breaking (smallest basic variable index)
    let leaveRow = -1;
    let minRatio = Infinity;
    for (let r = 0; r < numV; r += 1) {
      const coeff = tab[r][enterCol];
      if (coeff > EPS) {
        const ratio = tab[r][totalCols - 1] / coeff;
        if (
          ratio < minRatio - EPS ||
          (Math.abs(ratio - minRatio) <= EPS && (leaveRow === -1 || basis[r] < basis[leaveRow]))
        ) {
          minRatio = ratio;
          leaveRow = r;
        }
      }
    }

    if (leaveRow === -1) {
      exact = false;
      break;
    }

    // Pivot on (leaveRow, enterCol)
    const piv = tab[leaveRow][enterCol];
    for (let c = 0; c < totalCols; c += 1) {
      tab[leaveRow][c] /= piv;
    }
    for (let r = 0; r <= numV; r += 1) {
      if (r === leaveRow) continue;
      const factor = tab[r][enterCol];
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = 0; c < totalCols; c += 1) {
        tab[r][c] -= factor * tab[leaveRow][c];
      }
    }
    basis[leaveRow] = enterCol;
    pivots += 1;
  }

  if (pivots >= MAX_PIVOTS) exact = false;

  const yFull = new Array(numE).fill(0);
  for (let r = 0; r < numV; r += 1) {
    if (basis[r] < k) {
      yFull[activeRows[basis[r]]] = Math.max(0, tab[r][totalCols - 1]);
    }
  }

  const xWeights = new Array(numV).fill(0);
  for (let j = 0; j < numV; j += 1) {
    xWeights[j] = Math.max(0, tab[numV][k + j]);
  }

  const nuStar = Math.max(0, tab[numV][totalCols - 1]);
  const tauStar = xWeights.reduce((s, v) => s + v, 0);

  return {
    nuStar: Number(nuStar.toFixed(6)),
    tauStar: Number(tauStar.toFixed(6)),
    nuStarLabel: formatRational(nuStar),
    tauStarLabel: formatRational(tauStar),
    yWeights: yFull.map((v) => Number(v.toFixed(6))),
    xWeights: xWeights.map((v) => Number(v.toFixed(6))),
    exact,
  };
}

// ---------------------------------------------------------------------------
// 4. Weak Chromatic Number χ(H) & Property B + Strong Chromatic χ_s(H)
// ---------------------------------------------------------------------------

export function solveWeakColoring(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  if (numE === 0 || numV === 0) {
    return {
      value: 0,
      hasPropertyB: true,
      hasSingletonEdge: false,
      coloring: [],
      conflictEdge: null,
      exact: true,
    };
  }

  let hasSingletonEdge = false;
  let firstSingletonEdge = -1;
  const multiEdges = [];
  for (let i = 0; i < numE; i += 1) {
    const verts = [];
    for (let j = 0; j < numV; j += 1) {
      if (m[i][j]) verts.push(j);
    }
    if (verts.length === 1) {
      hasSingletonEdge = true;
      if (firstSingletonEdge === -1) firstSingletonEdge = i;
    } else if (verts.length >= 2) {
      multiEdges.push({ edgeIdx: i, verts });
    }
  }

  if (multiEdges.length === 0) {
    return {
      value: hasSingletonEdge ? null : 1,
      hasPropertyB: !hasSingletonEdge,
      hasSingletonEdge,
      coloring: new Array(numV).fill(0),
      conflictEdge: hasSingletonEdge ? firstSingletonEdge : null,
      exact: true,
    };
  }

  // Vertex incident edge lists + degree ordering
  const vEdges = Array.from({ length: numV }, () => []);
  multiEdges.forEach((me, idx) => {
    for (const v of me.verts) vEdges[v].push(idx);
  });

  const order = Array.from({ length: numV }, (_, v) => v).sort(
    (a, b) => vEdges[b].length - vEdges[a].length
  );

  function tryKColor(k, maxNodes) {
    const colors = new Int32Array(numV).fill(-1);
    let nodes = 0;
    let budgetHit = false;
    let lastConflictEdge = multiEdges[0].edgeIdx;

    function checkValidAfter(v, color) {
      const incident = vEdges[v];
      for (let i = 0; i < incident.length; i += 1) {
        const me = multiEdges[incident[i]];
        let allSame = true;
        for (let j = 0; j < me.verts.length; j += 1) {
          const u = me.verts[j];
          if (colors[u] !== color) {
            allSame = false;
            break;
          }
        }
        if (allSame) {
          lastConflictEdge = me.edgeIdx;
          return false;
        }
      }
      return true;
    }

    function dfs(pos, maxColorUsed) {
      if (budgetHit) return false;
      nodes += 1;
      if (nodes > maxNodes) {
        budgetHit = true;
        return false;
      }
      if (pos === numV) return true;

      const v = order[pos];
      if (vEdges[v].length === 0) {
        colors[v] = 0;
        const ok = dfs(pos + 1, maxColorUsed);
        if (!ok) colors[v] = -1;
        return ok;
      }

      const limit = Math.min(k - 1, maxColorUsed + 1);
      for (let c = 0; c <= limit; c += 1) {
        colors[v] = c;
        if (checkValidAfter(v, c)) {
          if (dfs(pos + 1, Math.max(maxColorUsed, c))) return true;
        }
        colors[v] = -1;
        if (budgetHit) return false;
      }
      return false;
    }

    const found = dfs(0, -1);
    return {
      found,
      coloring: found ? Array.from(colors) : null,
      budgetHit,
      lastConflictEdge,
    };
  }

  // Greedy conflict-minimizing fallback for large DBs
  if (numV > 22 || multiEdges.length > 40) {
    const colors = new Array(numV).fill(-1);
    let usedK = 2;
    for (const v of order) {
      let assigned = -1;
      for (let c = 0; c < usedK; c += 1) {
        colors[v] = c;
        const ok = vEdges[v].every((ei) => {
          const verts = multiEdges[ei].verts;
          return verts.some((u) => colors[u] !== c);
        });
        if (ok) {
          assigned = c;
          break;
        }
      }
      if (assigned === -1) {
        colors[v] = usedK;
        usedK += 1;
      }
    }
    const twoColorable = !hasSingletonEdge && usedK <= 2;
    return {
      value: hasSingletonEdge ? null : usedK,
      hasPropertyB: twoColorable,
      hasSingletonEdge,
      coloring: colors,
      conflictEdge: hasSingletonEdge ? firstSingletonEdge : null,
      exact: false,
    };
  }

  // Exact search k = 2, 3, ...
  let conflictEdge = hasSingletonEdge ? firstSingletonEdge : null;
  for (let k = 2; k <= numV; k += 1) {
    const res = tryKColor(k, 30000);
    if (res.found) {
      return {
        value: hasSingletonEdge ? null : k,
        nonTrivialChromatic: k,
        hasPropertyB: !hasSingletonEdge && k <= 2,
        hasSingletonEdge,
        coloring: res.coloring,
        conflictEdge: k > 2 ? conflictEdge : hasSingletonEdge ? firstSingletonEdge : null,
        exact: true,
      };
    }
    if (k === 2) conflictEdge = res.lastConflictEdge;
    if (res.budgetHit) {
      return {
        value: hasSingletonEdge ? null : k + 1,
        hasPropertyB: false,
        hasSingletonEdge,
        coloring: Array.from({ length: numV }, (_, i) => i % (k + 1)),
        conflictEdge,
        exact: false,
      };
    }
  }

  return {
    value: hasSingletonEdge ? null : numV,
    hasPropertyB: false,
    hasSingletonEdge,
    coloring: Array.from({ length: numV }, (_, i) => i),
    conflictEdge,
    exact: true,
  };
}

export function solveStrongColoring(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  if (numV === 0) {
    return { value: 0, coloring: [], exact: true };
  }

  const adj = buildTwoSectionAdj(m);
  const adjArr = adj.map((s) => [...s]);
  const maxEdgeSize = Math.max(1, ...m.map((r) => r.reduce((s, v) => s + v, 0)));

  // Greedy DSATUR coloring (gives exact optimal on many small graphs + tight upper bound)
  function greedyDsatur() {
    const colors = new Int32Array(numV).fill(-1);
    const sat = Array.from({ length: numV }, () => new Set());
    let maxColor = -1;

    for (let step = 0; step < numV; step += 1) {
      let bestV = -1;
      let bestSat = -1;
      let bestDeg = -1;
      for (let v = 0; v < numV; v += 1) {
        if (colors[v] !== -1) continue;
        const s = sat[v].size;
        const d = adjArr[v].length;
        if (s > bestSat || (s === bestSat && d > bestDeg)) {
          bestSat = s;
          bestDeg = d;
          bestV = v;
        }
      }
      let c = 0;
      while (sat[bestV].has(c)) c += 1;
      colors[bestV] = c;
      if (c > maxColor) maxColor = c;
      for (const nb of adjArr[bestV]) {
        if (colors[nb] === -1) sat[nb].add(c);
      }
    }
    return { k: maxColor + 1, coloring: Array.from(colors) };
  }

  const greedy = greedyDsatur();
  if (greedy.k === maxEdgeSize) {
    // Matches clique lower bound → provably optimal!
    return { value: greedy.k, coloring: greedy.coloring, exact: true };
  }

  if (numV > 20) {
    return { value: greedy.k, coloring: greedy.coloring, exact: false };
  }

  let bestK = greedy.k;
  let bestColoring = greedy.coloring;
  const colors = new Int32Array(numV).fill(-1);
  const MAX_NODES = 25000;
  let nodes = 0;
  let budgetHit = false;

  function dsaturExact(coloredCount, usedColors) {
    if (budgetHit) return;
    nodes += 1;
    if (nodes > MAX_NODES) {
      budgetHit = true;
      return;
    }
    if (usedColors >= bestK) return;
    if (coloredCount === numV) {
      bestK = usedColors;
      bestColoring = Array.from(colors);
      return;
    }

    // Pick uncolored vertex with highest saturation degree
    let bestV = -1;
    let bestSat = -1;
    let bestDeg = -1;
    let bestForbidden = null;

    for (let v = 0; v < numV; v += 1) {
      if (colors[v] !== -1) continue;
      const forb = new Set();
      for (const nb of adjArr[v]) {
        if (colors[nb] !== -1) forb.add(colors[nb]);
      }
      const s = forb.size;
      const d = adjArr[v].length;
      if (s > bestSat || (s === bestSat && d > bestDeg)) {
        bestSat = s;
        bestDeg = d;
        bestV = v;
        bestForbidden = forb;
      }
    }

    const limit = Math.min(usedColors, bestK - 1);
    for (let c = 0; c <= limit; c += 1) {
      if (bestForbidden.has(c)) continue;
      colors[bestV] = c;
      dsaturExact(coloredCount + 1, Math.max(usedColors, c + 1));
      colors[bestV] = -1;
      if (budgetHit || bestK === maxEdgeSize) return;
    }
  }

  dsaturExact(0, 0);

  return {
    value: bestK,
    coloring: bestColoring,
    exact: !budgetHit,
  };
}

// ---------------------------------------------------------------------------
// 5. Conformality & Helly with Explicit 3D Witness Substructures
// ---------------------------------------------------------------------------

function bronKerboschMaximalCliques(adjMasks, n, maxCliques = 512) {
  const cliques = [];
  let truncated = false;
  const allMask = (1n << BigInt(n)) - 1n;

  function bitCount(x) {
    let c = 0;
    let t = x;
    while (t > 0n) {
      t &= t - 1n;
      c += 1;
    }
    return c;
  }

  function bk(R, P, X) {
    if (truncated) return;
    if (P === 0n && X === 0n) {
      cliques.push(R);
      if (cliques.length >= maxCliques) truncated = true;
      return;
    }
    // Pivot u ∈ P ∪ X maximizing |P ∩ N(u)|
    const PX = P | X;
    let pivot = -1;
    let bestOverlap = -1;
    for (let i = 0; i < n; i += 1) {
      if ((PX & (1n << BigInt(i))) === 0n) continue;
      const ov = bitCount(P & adjMasks[i]);
      if (ov > bestOverlap) {
        bestOverlap = ov;
        pivot = i;
      }
    }
    let candidates = pivot >= 0 ? P & ~adjMasks[pivot] : P;
    let curP = P;
    let curX = X;

    for (let v = 0; v < n; v += 1) {
      const vBit = 1n << BigInt(v);
      if ((candidates & vBit) === 0n) continue;
      bk(R | vBit, curP & adjMasks[v], curX & adjMasks[v]);
      if (truncated) return;
      curP &= ~vBit;
      curX |= vBit;
    }
  }

  bk(0n, allMask, 0n);
  return { cliques, truncated };
}

function maskToIndices(mask, limit) {
  const out = [];
  for (let i = 0; i < limit; i += 1) {
    if ((mask & (1n << BigInt(i))) !== 0n) out.push(i);
  }
  return out;
}

export function solveConformality(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  if (numV === 0) {
    return { isConformal: true, witnessClique: null, exact: true };
  }

  const edgeMasks = buildEdgeBitmasks(m);
  const adjSet = buildTwoSectionAdj(m);

  if (numV <= 24) {
    const adjMasks = Array.from({ length: numV }, (_, v) => {
      let mask = 0n;
      for (const nb of adjSet[v]) mask |= 1n << BigInt(nb);
      return mask;
    });
    const { cliques, truncated } = bronKerboschMaximalCliques(adjMasks, numV, 512);
    for (const cMask of cliques) {
      const contained = edgeMasks.some((em) => (cMask & em) === cMask);
      if (!contained) {
        return {
          isConformal: false,
          witnessClique: maskToIndices(cMask, numV),
          exact: true,
        };
      }
    }
    return { isConformal: true, witnessClique: null, exact: !truncated };
  }

  // Large DB heuristic: greedy clique expansion from every edge pair
  const cap = Math.min(numV, 60);
  for (let u = 0; u < cap; u += 1) {
    const clique = [u];
    for (const v of adjSet[u]) {
      if (clique.every((w) => adjSet[w].has(v))) {
        clique.push(v);
      }
    }
    let cMask = 0n;
    for (const v of clique) cMask |= 1n << BigInt(v);
    const contained = edgeMasks.some((em) => (cMask & em) === cMask);
    if (!contained) {
      return {
        isConformal: false,
        witnessClique: clique.sort((a, b) => a - b),
        exact: false,
      };
    }
  }
  return { isConformal: true, witnessClique: null, exact: false };
}

export function solveHellyWithWitness(rawInput) {
  const m = extractMatrix(rawInput);
  const activeRows = getNonEmptyEdgeRows(m);
  const k = activeRows.length;
  if (k < 3) {
    return { isHelly: true, witnessEdges: null, exact: true };
  }

  const edgeMasks = buildEdgeBitmasks(m);
  const adjMasks = new Array(k).fill(0n);
  for (let a = 0; a < k; a += 1) {
    for (let b = a + 1; b < k; b += 1) {
      if ((edgeMasks[activeRows[a]] & edgeMasks[activeRows[b]]) !== 0n) {
        adjMasks[a] |= 1n << BigInt(b);
        adjMasks[b] |= 1n << BigInt(a);
      }
    }
  }

  function shrinkToMinimalWitness(localList) {
    const subset = localList.slice();
    for (let i = subset.length - 1; i >= 0; i -= 1) {
      if (subset.length <= 3) break;
      let inter = ~0n;
      for (let j = 0; j < subset.length; j += 1) {
        if (j === i) continue;
        inter &= edgeMasks[activeRows[subset[j]]];
      }
      if (inter === 0n) {
        subset.splice(i, 1);
      }
    }
    return subset.map((i) => activeRows[i]).sort((a, b) => a - b);
  }

  if (k <= 24) {
    const { cliques, truncated } = bronKerboschMaximalCliques(adjMasks, k, 512);
    let bestWitness = null;
    for (const cMask of cliques) {
      const idxs = maskToIndices(cMask, k);
      if (idxs.length < 3) continue;
      let inter = edgeMasks[activeRows[idxs[0]]];
      for (let i = 1; i < idxs.length; i += 1) {
        inter &= edgeMasks[activeRows[idxs[i]]];
        if (inter === 0n) break;
      }
      if (inter === 0n) {
        const w = shrinkToMinimalWitness(idxs);
        if (!bestWitness || w.length < bestWitness.length) {
          bestWitness = w;
          if (bestWitness.length === 3) break;
        }
      }
    }
    if (bestWitness) {
      return { isHelly: false, witnessEdges: bestWitness, exact: true };
    }
    return { isHelly: true, witnessEdges: null, exact: !truncated };
  }

  // Bounded 3-clique Helly probe for large DBs
  const cap = Math.min(k, 64);
  for (let a = 0; a < cap; a += 1) {
    for (let b = a + 1; b < cap; b += 1) {
      if ((adjMasks[a] & (1n << BigInt(b))) === 0n) continue;
      const ab = edgeMasks[activeRows[a]] & edgeMasks[activeRows[b]];
      for (let c = b + 1; c < cap; c += 1) {
        if ((adjMasks[a] & (1n << BigInt(c))) === 0n) continue;
        if ((adjMasks[b] & (1n << BigInt(c))) === 0n) continue;
        if ((ab & edgeMasks[activeRows[c]]) === 0n) {
          return {
            isHelly: false,
            witnessEdges: [activeRows[a], activeRows[b], activeRows[c]].sort((x, y) => x - y),
            exact: false,
          };
        }
      }
    }
  }
  return { isHelly: true, witnessEdges: null, exact: false };
}

// ---------------------------------------------------------------------------
// 6. Balancedness & Shortest Unbalanced Odd-Cycle Witness
// ---------------------------------------------------------------------------

export function solveBalancedness(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  if (numE < 3 || numV < 3) {
    return { isBalanced: true, witnessCycle: null, exact: true };
  }

  const edgeMasks = buildEdgeBitmasks(m);
  // Precompute vertices per edge (only edges with >= 2 vertices can be on a cycle)
  const edgeVerts = [];
  const vertEdges = Array.from({ length: numV }, () => []);
  for (let e = 0; e < numE; e += 1) {
    const vs = [];
    for (let v = 0; v < numV; v += 1) {
      if (m[e][v]) vs.push(v);
    }
    edgeVerts.push(vs);
    if (vs.length >= 2) {
      for (const v of vs) vertEdges[v].push(e);
    }
  }

  const maxOddLen = numV <= 14 && numE <= 14 ? Math.min(numV, numE) : Math.min(5, numV, numE);
  const MAX_STATES = 25000;
  let states = 0;
  let budgetHit = false;

  // Iterative deepening on odd cycle length L = 3, 5, 7, ...
  for (let L = 3; L <= maxOddLen; L += 2) {
    const cycleV = new Array(L);
    const cycleE = new Array(L);

    function dfs(step, startV, usedVMask, usedEMask, prevEdgesUnionMask) {
      if (budgetHit) return false;
      states += 1;
      if (states > MAX_STATES) {
        budgetHit = true;
        return false;
      }

      const curV = cycleV[step];

      if (step === L - 1) {
        // Need closing edge e containing curV and startV, and NO other vertex in cycleV[1..L-2]
        const forbiddenVerts = usedVMask & ~(1n << BigInt(curV)) & ~(1n << BigInt(startV));
        for (const e of vertEdges[curV]) {
          const eBit = 1n << BigInt(e);
          if ((usedEMask & eBit) !== 0n) continue;
          const em = edgeMasks[e];
          if ((em & (1n << BigInt(startV))) === 0n) continue;
          if ((em & forbiddenVerts) !== 0n) continue;
          cycleE[step] = e;
          return true;
        }
        return false;
      }

      const forbiddenForEdge = usedVMask & ~(1n << BigInt(curV));
      for (const e of vertEdges[curV]) {
        const eBit = 1n << BigInt(e);
        if ((usedEMask & eBit) !== 0n) continue;
        const em = edgeMasks[e];
        // Edge e must not hit any earlier vertex in the cycle (besides curV)
        if ((em & forbiddenForEdge) !== 0n) continue;

        cycleE[step] = e;
        const nextEdgesUnion = prevEdgesUnionMask | em;
        const vertsInE = edgeVerts[e];

        for (let i = 0; i < vertsInE.length; i += 1) {
          const nextV = vertsInE[i];
          // Canonical symmetry break: startV is the minimum vertex index in the cycle
          if (nextV <= startV) continue;
          const nvBit = 1n << BigInt(nextV);
          if ((usedVMask & nvBit) !== 0n) continue;
          // Crucially: NO earlier edge e_0..e_{step-1} may contain nextV!
          if ((prevEdgesUnionMask & nvBit) !== 0n) continue;

          cycleV[step + 1] = nextV;
          if (dfs(step + 1, startV, usedVMask | nvBit, usedEMask | eBit, nextEdgesUnion)) {
            return true;
          }
          if (budgetHit) return false;
        }
      }
      return false;
    }

    for (let startV = 0; startV <= numV - L; startV += 1) {
      if (vertEdges[startV].length < 2) continue;
      cycleV[0] = startV;
      if (dfs(0, startV, 1n << BigInt(startV), 0n, 0n)) {
        return {
          isBalanced: false,
          witnessCycle: {
            vertices: cycleV.slice(),
            edges: cycleE.slice(),
          },
          exact: true,
        };
      }
      if (budgetHit) break;
    }
    if (budgetHit) break;
  }

  return {
    isBalanced: true,
    witnessCycle: null,
    exact: !budgetHit && numV <= 14 && numE <= 14,
  };
}

// ---------------------------------------------------------------------------
// 7. α-Acyclicity / GYO-Reduction (Always Exact Polynomial Trace)
// ---------------------------------------------------------------------------

export function computeGYOReduction(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;

  const activeEdges = new Set(Array.from({ length: numE }, (_, i) => i));
  const activeVerts = new Set(Array.from({ length: numV }, (_, j) => j));
  const steps = [];

  if (numE === 0 && numV === 0) {
    return {
      isAlphaAcyclic: true,
      steps: [],
      residualEdges: [],
      residualVertices: [],
      exact: true,
    };
  }

  const snapshot = () => ({
    remainingEdges: [...activeEdges].sort((a, b) => a - b),
    remainingVertices: [...activeVerts].sort((a, b) => a - b),
  });

  let changed = true;
  while (changed && (activeEdges.size > 0 || activeVerts.size > 0)) {
    changed = false;

    // Rule A: Remove any hyperedge that is now empty over activeVerts
    for (const e of [...activeEdges]) {
      let hasV = false;
      for (const v of activeVerts) {
        if (m[e][v]) {
          hasV = true;
          break;
        }
      }
      if (!hasV) {
        activeEdges.delete(e);
        steps.push({
          step: steps.length + 1,
          rule: 'empty-edge',
          removedEdge: e,
          label: `Drop empty edge e${e + 1}`,
          ...snapshot(),
        });
        changed = true;
        break;
      }
    }
    if (changed) continue;

    // Rule B: Remove an ear vertex (belongs to at most 1 remaining hyperedge)
    for (const v of [...activeVerts]) {
      let count = 0;
      let owner = -1;
      for (const e of activeEdges) {
        if (m[e][v]) {
          count += 1;
          owner = e;
          if (count > 1) break;
        }
      }
      if (count <= 1) {
        activeVerts.delete(v);
        steps.push({
          step: steps.length + 1,
          rule: 'ear-vertex',
          removedVertex: v,
          ownerEdge: owner,
          label:
            owner >= 0
              ? `Peel ear vertex v${v + 1} (only in e${owner + 1})`
              : `Peel isolated vertex v${v + 1}`,
          ...snapshot(),
        });
        changed = true;
        break;
      }
    }
    if (changed) continue;

    // Rule C: Remove a subsumed hyperedge e_i ⊆ e_j
    const edgeList = [...activeEdges];
    for (let a = 0; a < edgeList.length && !changed; a += 1) {
      const ei = edgeList[a];
      for (let b = 0; b < edgeList.length; b += 1) {
        if (a === b) continue;
        const ej = edgeList[b];
        let subset = true;
        for (const v of activeVerts) {
          if (m[ei][v] && !m[ej][v]) {
            subset = false;
            break;
          }
        }
        if (subset) {
          activeEdges.delete(ei);
          steps.push({
            step: steps.length + 1,
            rule: 'subsumed-edge',
            removedEdge: ei,
            subsumedByEdge: ej,
            label: `Collapse e${ei + 1} ⊆ e${ej + 1}`,
            ...snapshot(),
          });
          changed = true;
          break;
        }
      }
    }
  }

  const residualEdges = [...activeEdges].sort((a, b) => a - b);
  const residualVertices = [...activeVerts].sort((a, b) => a - b);

  return {
    isAlphaAcyclic: residualEdges.length === 0 && residualVertices.length === 0,
    steps,
    residualEdges,
    residualVertices,
    exact: true,
  };
}

// ---------------------------------------------------------------------------
// 8. VC-Dimension + Largest Shattered Vertex Subset Witness
// ---------------------------------------------------------------------------

export function solveVCDimension(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;

  if (numE <= 1 || numV === 0) {
    return { value: 0, witnessVertices: [], exact: true };
  }

  const maxPossibleD = Math.min(numV, Math.floor(Math.log2(numE)));
  if (maxPossibleD <= 0) {
    return { value: 0, witnessVertices: [], exact: true };
  }

  // Candidate vertex pool (exact for |V| <= 24, top-20 informative vertices for large DBs)
  let pool;
  const exact = numV <= 24;
  if (exact) {
    pool = Array.from({ length: numV }, (_, j) => j);
  } else {
    // Vertices closest to degree |E|/2 maximize shattering potential
    const half = numE / 2;
    pool = Array.from({ length: numV }, (_, j) => {
      let deg = 0;
      for (let i = 0; i < numE; i += 1) deg += m[i][j];
      return { j, score: Math.abs(deg - half) };
    })
      .sort((a, b) => a.score - b.score)
      .slice(0, 20)
      .map((x) => x.j);
  }

  function isShattered(subset) {
    const d = subset.length;
    const needed = 1 << d;
    const seen = new Uint8Array(needed);
    let count = 0;
    for (let i = 0; i < numE; i += 1) {
      let code = 0;
      for (let b = 0; b < d; b += 1) {
        if (m[i][subset[b]]) code |= 1 << b;
      }
      if (!seen[code]) {
        seen[code] = 1;
        count += 1;
        if (count === needed) return true;
      }
    }
    return false;
  }

  // Search from largest possible d down to 1
  for (let d = Math.min(maxPossibleD, pool.length); d >= 1; d -= 1) {
    const chosen = new Array(d);
    let checks = 0;
    const MAX_CHECKS = 15000;
    let found = null;

    function comb(startIdx, depth) {
      if (found || checks > MAX_CHECKS) return;
      if (depth === d) {
        checks += 1;
        if (isShattered(chosen)) {
          found = chosen.slice().sort((a, b) => a - b);
        }
        return;
      }
      const limit = pool.length - (d - depth);
      for (let i = startIdx; i <= limit; i += 1) {
        chosen[depth] = pool[i];
        comb(i + 1, depth + 1);
        if (found || checks > MAX_CHECKS) return;
      }
    }

    comb(0, 0);
    if (found) {
      return { value: d, witnessVertices: found, exact: exact && checks <= MAX_CHECKS };
    }
  }

  return { value: 0, witnessVertices: [], exact };
}

// ---------------------------------------------------------------------------
// 9. Automorphism Group |Aut(H)| & Exact Vertex / Edge Orbit Partitions
// ---------------------------------------------------------------------------

class UnionFind {
  constructor(n) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x) {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
  groups() {
    const map = new Map();
    for (let i = 0; i < this.parent.length; i += 1) {
      const r = this.find(i);
      if (!map.has(r)) map.set(r, []);
      map.get(r).push(i);
    }
    return [...map.values()].sort((a, b) => a[0] - b[0]);
  }
}

export function solveAutomorphisms(rawInput) {
  const m = extractMatrix(rawInput);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;

  if (numE === 0 && numV === 0) {
    return {
      order: 1,
      exact: true,
      vertexOrbits: [],
      edgeOrbits: [],
      vertexOrbitIndex: [],
      edgeOrbitIndex: [],
    };
  }

  // Bipartite graph nodes: 0..numV-1 are vertices, numV..numV+numE-1 are edges
  const N = numV + numE;
  const adj = Array.from({ length: N }, () => []);
  const adjSet = Array.from({ length: N }, () => new Set());
  for (let e = 0; e < numE; e += 1) {
    for (let v = 0; v < numV; v += 1) {
      if (m[e][v]) {
        const eNode = numV + e;
        adj[v].push(eNode);
        adj[eNode].push(v);
        adjSet[v].add(eNode);
        adjSet[eNode].add(v);
      }
    }
  }

  // Equitable bipartite color refinement (1-WL)
  function refine(colors) {
    let cur = colors.slice();
    for (let round = 0; round < N + 2; round += 1) {
      const sigs = new Array(N);
      for (let u = 0; u < N; u += 1) {
        const nbCols = adj[u].map((w) => cur[w]).sort((a, b) => a - b);
        sigs[u] = `${cur[u]}:${nbCols.join(',')}`;
      }
      const unique = [...new Set(sigs)].sort();
      const map = new Map();
      unique.forEach((s, idx) => map.set(s, idx));
      const next = sigs.map((s) => map.get(s));
      const prevDistinct = new Set(cur).size;
      cur = next;
      if (unique.length === prevDistinct || unique.length === N) break;
    }
    return cur;
  }

  // Initial partition separates vertices (0) from edges (1) and by degree
  const initColors = Array.from({ length: N }, (_, u) => (u < numV ? 0 : 1));
  const baseColors = refine(initColors);

  const buildOrbitsFromGroups = (vGroups, eGroups) => {
    const vOrbitIdx = new Array(numV).fill(0);
    vGroups.forEach((grp, idx) => {
      for (const v of grp) vOrbitIdx[v] = idx;
    });
    const eOrbitIdx = new Array(numE).fill(0);
    eGroups.forEach((grp, idx) => {
      for (const e of grp) eOrbitIdx[e] = idx;
    });
    return {
      vertexOrbits: vGroups,
      edgeOrbits: eGroups,
      vertexOrbitIndex: vOrbitIdx,
      edgeOrbitIndex: eOrbitIdx,
    };
  };

  // Guard for large DBs: return WL structural orbit approximation
  if (N > 24) {
    const vMap = new Map();
    for (let v = 0; v < numV; v += 1) {
      const c = baseColors[v];
      if (!vMap.has(c)) vMap.set(c, []);
      vMap.get(c).push(v);
    }
    const eMap = new Map();
    for (let e = 0; e < numE; e += 1) {
      const c = baseColors[numV + e];
      if (!eMap.has(c)) eMap.set(c, []);
      eMap.get(c).push(e);
    }
    return {
      order: null,
      exact: false,
      ...buildOrbitsFromGroups(
        [...vMap.values()].sort((a, b) => a[0] - b[0]),
        [...eMap.values()].sort((a, b) => a[0] - b[0])
      ),
    };
  }

  // Exact partition-refinement automorphism search (dual-coloring paired refinement)
  function cellsOf(colors) {
    const map = new Map();
    for (let u = 0; u < N; u += 1) {
      const c = colors[u];
      if (!map.has(c)) map.set(c, []);
      map.get(c).push(u);
    }
    return map;
  }

  function partitionSignature(colors) {
    const counts = new Map();
    for (let u = 0; u < N; u += 1) {
      counts.set(colors[u], (counts.get(colors[u]) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([c, cnt]) => `${c}=${cnt}`)
      .join(';');
  }

  const ufV = new UnionFind(numV);
  const ufE = new UnionFind(numE);
  let order = 0;
  let nodes = 0;
  let budgetHit = false;
  const MAX_AUT = 40320;
  const MAX_NODES = 60000;

  function verifyAndRecord(refColors, imgColors) {
    // Both partitions are discrete (unique color per node)
    const refByColor = new Int32Array(N);
    const imgByColor = new Int32Array(N);
    for (let u = 0; u < N; u += 1) {
      refByColor[refColors[u]] = u;
      imgByColor[imgColors[u]] = u;
    }
    const perm = new Int32Array(N);
    for (let c = 0; c < N; c += 1) {
      const src = refByColor[c];
      const dst = imgByColor[c];
      // Must preserve vertex vs edge bipartition
      if ((src < numV) !== (dst < numV)) return;
      perm[src] = dst;
    }
    // Verify exact adjacency preservation
    for (let v = 0; v < numV; v += 1) {
      const pv = perm[v];
      for (let i = 0; i < adj[v].length; i += 1) {
        if (!adjSet[pv].has(perm[adj[v][i]])) return;
      }
    }
    order += 1;
    for (let v = 0; v < numV; v += 1) ufV.union(v, perm[v]);
    for (let e = 0; e < numE; e += 1) ufE.union(e, perm[numV + e] - numV);
  }

  function search(refColors, imgColors) {
    if (budgetHit) return;
    nodes += 1;
    if (nodes > MAX_NODES || order >= MAX_AUT) {
      budgetHit = true;
      return;
    }

    const refCells = cellsOf(refColors);
    // Find smallest non-singleton cell in refColors
    let targetColor = -1;
    let minSize = Infinity;
    for (const [c, members] of refCells.entries()) {
      if (members.length > 1 && members.length < minSize) {
        minSize = members.length;
        targetColor = c;
      }
    }

    if (targetColor === -1) {
      verifyAndRecord(refColors, imgColors);
      return;
    }

    const refMembers = refCells.get(targetColor);
    const imgCells = cellsOf(imgColors);
    const imgMembers = imgCells.get(targetColor);
    if (!imgMembers || imgMembers.length !== refMembers.length) return;

    // Fix refMembers[0] into its own unique color
    const freshColor = N + nodes;
    const nextRef = refColors.slice();
    nextRef[refMembers[0]] = freshColor;
    const refinedRef = refine(nextRef);
    const refSig = partitionSignature(refinedRef);

    for (let i = 0; i < imgMembers.length; i += 1) {
      const cand = imgMembers[i];
      const nextImg = imgColors.slice();
      nextImg[cand] = freshColor;
      const refinedImg = refine(nextImg);
      if (partitionSignature(refinedImg) !== refSig) continue;
      search(refinedRef, refinedImg);
      if (budgetHit) return;
    }
  }

  search(baseColors, baseColors);

  return {
    order,
    exact: !budgetHit,
    ...buildOrbitsFromGroups(ufV.groups(), ufE.groups()),
  };
}

// ---------------------------------------------------------------------------
// 10. Topological Nerve Complex N(H): Betti (β₀, β₁, β₂) & Euler χ_top
// ---------------------------------------------------------------------------

/**
 * Exact GF(2) matrix rank via BigInt bitset Gaussian elimination.
 * `cols` is an array of BigInt bitmasks (one per column of the boundary matrix).
 */
function gf2Rank(cols) {
  const basis = new Map(); // highestBit -> vector
  let rank = 0;

  for (let i = 0; i < cols.length; i += 1) {
    let v = cols[i];
    while (v !== 0n) {
      // Find MSB index quickly via bit-length
      const msb = v.toString(2).length - 1;
      const piv = basis.get(msb);
      if (piv !== undefined) {
        v ^= piv;
      } else {
        basis.set(msb, v);
        rank += 1;
        break;
      }
    }
  }
  return rank;
}

export function solveNerveHomology(rawInput) {
  const m = extractMatrix(rawInput);
  const activeRows = getNonEmptyEdgeRows(m);
  const k = activeRows.length;
  if (k === 0) {
    return {
      betti: [0, 0, 0],
      eulerChar: 0,
      fVector: [0],
      exact: true,
    };
  }

  const edgeMasks = activeRows.map((r) => {
    let mask = 0n;
    for (let j = 0; j < m[r].length; j += 1) {
      if (m[r][j]) mask |= 1n << BigInt(j);
    }
    return mask;
  });

  // 0-simplices
  const f0 = k;

  // 1-simplices: (a < b) with e_a ∩ e_b != ∅
  const s1 = [];
  const s1Index = new Map();
  const d1Cols = [];
  for (let a = 0; a < k; a += 1) {
    for (let b = a + 1; b < k; b += 1) {
      const inter = edgeMasks[a] & edgeMasks[b];
      if (inter !== 0n) {
        const idx = s1.length;
        s1.push([a, b, inter]);
        s1Index.set(`${a},${b}`, idx);
        d1Cols.push((1n << BigInt(a)) | (1n << BigInt(b)));
      }
    }
  }

  const rankD1 = gf2Rank(d1Cols);
  const b0 = f0 - rankD1;

  // Guard for very large DBs
  if (k > 22 || s1.length > 220) {
    return {
      betti: [b0, Math.max(0, s1.length - rankD1), 0],
      eulerChar: f0 - s1.length,
      fVector: [f0, s1.length],
      exact: false,
    };
  }

  // 2-simplices: (a < b < c) with e_a ∩ e_b ∩ e_c != ∅
  const s2 = [];
  const s2Index = new Map();
  const d2Cols = [];
  for (let idx = 0; idx < s1.length; idx += 1) {
    const [a, b, abInter] = s1[idx];
    for (let c = b + 1; c < k; c += 1) {
      const inter = abInter & edgeMasks[c];
      if (inter !== 0n) {
        const s2Idx = s2.length;
        s2.push([a, b, c, inter]);
        s2Index.set(`${a},${b},${c}`, s2Idx);
        const iAB = s1Index.get(`${a},${b}`);
        const iAC = s1Index.get(`${a},${c}`);
        const iBC = s1Index.get(`${b},${c}`);
        d2Cols.push((1n << BigInt(iAB)) | (1n << BigInt(iAC)) | (1n << BigInt(iBC)));
      }
    }
  }

  // 3-simplices: (a < b < c < d) with 4-way intersection != ∅ (capped at 600)
  const MAX_S3 = 600;
  const s3 = [];
  const d3Cols = [];
  let truncated3 = false;
  for (let idx = 0; idx < s2.length && !truncated3; idx += 1) {
    const [a, b, c, abcInter] = s2[idx];
    for (let d = c + 1; d < k; d += 1) {
      if ((abcInter & edgeMasks[d]) !== 0n) {
        s3.push([a, b, c, d]);
        const iABC = s2Index.get(`${a},${b},${c}`);
        const iABD = s2Index.get(`${a},${b},${d}`);
        const iACD = s2Index.get(`${a},${c},${d}`);
        const iBCD = s2Index.get(`${b},${c},${d}`);
        d3Cols.push(
          (1n << BigInt(iABC)) |
            (1n << BigInt(iABD)) |
            (1n << BigInt(iACD)) |
            (1n << BigInt(iBCD))
        );
        if (s3.length >= MAX_S3) {
          truncated3 = true;
          break;
        }
      }
    }
  }

  const rankD2 = gf2Rank(d2Cols);
  const rankD3 = gf2Rank(d3Cols);

  const b1 = Math.max(0, s1.length - rankD1 - rankD2);
  const b2 = Math.max(0, s2.length - rankD2 - rankD3);

  // Exact Euler characteristic via maximal vertex stars when vertex degrees <= 12
  let eulerChar = f0 - s1.length + s2.length - s3.length;
  let fVector = [f0, s1.length, s2.length, s3.length];
  let exactEuler = !truncated3;

  const numV = m[0]?.length || 0;
  const starMasks = [];
  let maxDeg = 0;
  for (let v = 0; v < numV; v += 1) {
    let sm = 0n;
    let deg = 0;
    for (let i = 0; i < k; i += 1) {
      if (m[activeRows[i]][v]) {
        sm |= 1n << BigInt(i);
        deg += 1;
      }
    }
    if (deg > maxDeg) maxDeg = deg;
    if (deg > 0) starMasks.push(sm);
  }

  if (maxDeg > 4 && maxDeg <= 11 && k <= 20) {
    // Enumerate exact unique faces across all vertex stars
    const allFaces = new Set();
    for (const sm of starMasks) {
      const bits = maskToIndices(sm, k);
      const total = 1 << bits.length;
      for (let sub = 1; sub < total; sub += 1) {
        let fMask = 0n;
        for (let b = 0; b < bits.length; b += 1) {
          if (sub & (1 << b)) fMask |= 1n << BigInt(bits[b]);
        }
        allFaces.add(fMask);
      }
    }
    const counts = [];
    for (const fm of allFaces) {
      let sz = 0;
      let t = fm;
      while (t > 0n) {
        t &= t - 1n;
        sz += 1;
      }
      counts[sz - 1] = (counts[sz - 1] || 0) + 1;
    }
    fVector = counts.map((c) => c || 0);
    eulerChar = fVector.reduce((acc, c, dim) => acc + (dim % 2 === 0 ? c : -c), 0);
    exactEuler = true;
  } else if (maxDeg > 11) {
    exactEuler = false;
  } else {
    // Trim trailing zero dimensions for clean readout
    while (fVector.length > 1 && fVector[fVector.length - 1] === 0) {
      fVector.pop();
    }
  }

  return {
    betti: [b0, b1, b2],
    eulerChar,
    fVector,
    exact: !truncated3 && exactEuler,
  };
}

// ---------------------------------------------------------------------------
// Unified Cached Invariants Facade + 3D Witness Overlay Builder
// ---------------------------------------------------------------------------

const INVARIANTS_CACHE = new Map();
const MAX_CACHE_ENTRIES = 256;

export function computeHypergraphInvariants(rawInput) {
  const m = extractMatrix(rawInput);
  const matching = solveMatching(m);
  const transversal = solveTransversal(m);
  const lp = solveFractionalLP(m);
  const weakColoring = solveWeakColoring(m);
  const strongColoring = solveStrongColoring(m);
  const conformality = solveConformality(m);
  const helly = solveHellyWithWitness(m);
  const balancedness = solveBalancedness(m);
  const gyo = computeGYOReduction(m);
  const vc = solveVCDimension(m);
  const aut = solveAutomorphisms(m);
  const nerve = solveNerveHomology(m);

  const nu = matching.value;
  const tau = transversal.value;
  const integralityGap = nu > 0 ? Number((tau / nu).toFixed(4)) : 1;
  const isKonig = tau === nu;

  return {
    nu,
    tau,
    matching,
    transversal,
    lp,
    integralityGap,
    integralityGapLabel: nu > 0 ? formatRational(tau / nu) : '1',
    isKonig,
    weakColoring,
    strongColoring,
    conformality,
    helly,
    balancedness,
    gyo,
    vc,
    aut,
    nerve,
  };
}

export function getInvariantsForHypergraph(hg) {
  if (!hg) return computeHypergraphInvariants([]);
  const key = hg.signature || canonicalSignature(hg.matrix || []).signature;
  if (INVARIANTS_CACHE.has(key)) {
    return INVARIANTS_CACHE.get(key);
  }
  const result = computeHypergraphInvariants(hg.matrix || []);
  if (INVARIANTS_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = INVARIANTS_CACHE.keys().next().value;
    INVARIANTS_CACHE.delete(oldestKey);
  }
  INVARIANTS_CACHE.set(key, result);
  return result;
}

/**
 * Translates an invariant key + computed invariants into a standardized 3D witness
 * overlay payload consumed by `HypergraphMeshBuilder.updateVisuals({ witness })`.
 */
export function buildWitnessOverlay(invariantKey, inv, matrix = []) {
  if (!invariantKey || !inv) return null;

  switch (invariantKey) {
    case 'nu':
      return {
        kind: 'nu',
        title: `Maximum Matching ν(H) = ${inv.nu}`,
        detail:
          inv.matching.witnessEdges.length > 0
            ? `Disjoint witness hyperedges: { ${inv.matching.witnessEdges.map((e) => `e${e + 1}`).join(', ')} }`
            : 'Empty hypergraph (no hyperedges).',
        edgeIndices: inv.matching.witnessEdges,
        vertexIndices: [],
        dimOthers: inv.matching.witnessEdges.length > 0,
        highlightColorHex: 0x34d399,
      };

    case 'tau':
      return {
        kind: 'tau',
        title: `Minimum Transversal τ(H) = ${inv.tau}`,
        detail:
          inv.transversal.witnessVertices.length > 0
            ? `Gold hitting-set vertices: { ${inv.transversal.witnessVertices.map((v) => `v${v + 1}`).join(', ')} }`
            : 'No hyperedges to hit (τ = 0).',
        vertexIndices: inv.transversal.witnessVertices,
        edgeIndices: [],
        dimOthers: false,
        highlightColorHex: 0xfbbf24,
      };

    case 'lp': {
      const edgeWeights = new Map();
      inv.lp.yWeights.forEach((w, idx) => {
        if (w > 1e-4) edgeWeights.set(idx, w);
      });
      const activeVerts = [];
      inv.lp.xWeights.forEach((w, idx) => {
        if (w > 1e-4) activeVerts.push(idx);
      });
      return {
        kind: 'lp',
        title: `LP Relaxation ν* = τ* = ${inv.lp.nuStarLabel}  (Gap τ/ν = ${inv.integralityGapLabel})`,
        detail: `Sandwich: ν=${inv.nu} ≤ ν*=${inv.lp.nuStarLabel} = τ*=${inv.lp.tauStarLabel} ≤ τ=${inv.tau}. Active fractional weights illuminated.`,
        vertexIndices: activeVerts,
        edgeIndices: [...edgeWeights.keys()],
        edgeWeights,
        dimOthers: false,
        highlightColorHex: 0x38bdf8,
      };
    }

    case 'konig':
      return {
        kind: 'konig',
        title: inv.isKonig
          ? `Kőnig Property Holds (τ = ν = ${inv.tau})`
          : `Non-Kőnig Gap: τ = ${inv.tau} > ν = ${inv.nu}`,
        detail: `Gold vertices = min transversal {${inv.transversal.witnessVertices.map((v) => `v${v + 1}`).join(',')}} · Highlighted shells = max matching {${inv.matching.witnessEdges.map((e) => `e${e + 1}`).join(',')}}.`,
        vertexIndices: inv.transversal.witnessVertices,
        edgeIndices: inv.matching.witnessEdges,
        dimOthers: inv.matching.witnessEdges.length > 0,
        highlightColorHex: 0xfbbf24,
      };

    case 'weakChi': {
      const vertexColors = new Map();
      (inv.weakColoring.coloring || []).forEach((c, v) => {
        vertexColors.set(v, WITNESS_PALETTE[c % WITNESS_PALETTE.length]);
      });
      const conflictEdges =
        inv.weakColoring.conflictEdge !== null && inv.weakColoring.conflictEdge !== undefined
          ? [inv.weakColoring.conflictEdge]
          : [];
      const title = inv.weakColoring.hasSingletonEdge
        ? `Property B: No (contains size-1 edge)`
        : `Weak Chromatic χ(H) = ${inv.weakColoring.value} · Property B: ${inv.weakColoring.hasPropertyB ? 'Yes (2-Colorable)' : 'No'}`;
      return {
        kind: 'weakChi',
        title,
        detail: inv.weakColoring.hasSingletonEdge
          ? `Size-1 edge e${(inv.weakColoring.conflictEdge ?? 0) + 1} blocks strict 2-coloring; non-trivial coloring painted on spheres.`
          : `Vertex color classes painted directly on 3D spheres (${inv.weakColoring.value} color${inv.weakColoring.value === 1 ? '' : 's'}).`,
        vertexColors,
        edgeIndices: conflictEdges,
        dimOthers: false,
        highlightColorHex: 0xff2a5f,
      };
    }

    case 'strongChi': {
      const vertexColors = new Map();
      (inv.strongColoring.coloring || []).forEach((c, v) => {
        vertexColors.set(v, WITNESS_PALETTE[c % WITNESS_PALETTE.length]);
      });
      return {
        kind: 'strongChi',
        title: `Strong Chromatic Number χₛ(H) = ${inv.strongColoring.value}`,
        detail: `2-section clique coloring: no two co-edge vertices share a color (${inv.strongColoring.value} colors).`,
        vertexColors,
        edgeIndices: [],
        dimOthers: false,
        highlightColorHex: 0xc084fc,
      };
    }

    case 'conformal':
      return {
        kind: 'conformal',
        title: inv.conformality.isConformal
          ? 'Conformal Hypergraph (Dual H* is Helly)'
          : 'Non-Conformal — Witness 2-Section Clique Found',
        detail: inv.conformality.isConformal
          ? 'Every maximal clique of 2-section G₂(H) is contained inside an existing hyperedge.'
          : `Maximal 2-section clique { ${inv.conformality.witnessClique.map((v) => `v${v + 1}`).join(', ')} } is not contained in any hyperedge!`,
        vertexIndices: inv.conformality.witnessClique || [],
        edgeIndices: [],
        dimOthers: false,
        highlightColorHex: 0xfb7185,
      };

    case 'helly':
      return {
        kind: 'helly',
        title: inv.helly.isHelly
          ? 'Helly Property Holds (No Hollow Subfamily)'
          : 'Non-Helly — Hollow Pairwise-Intersecting Witness',
        detail: inv.helly.isHelly
          ? 'Every pairwise-intersecting subfamily of hyperedges has a non-empty common core.'
          : `Subfamily { ${inv.helly.witnessEdges.map((e) => `e${e + 1}`).join(', ')} } intersects pairwise yet has empty total intersection!`,
        vertexIndices: [],
        edgeIndices: inv.helly.witnessEdges || [],
        dimOthers: Boolean(inv.helly.witnessEdges?.length),
        highlightColorHex: 0xfb7185,
      };

    case 'balanced':
      return {
        kind: 'balanced',
        title: inv.balancedness.isBalanced
          ? 'Balanced Hypergraph (No Odd Unbalanced Cycle)'
          : `Unbalanced — Odd Cycle Length ${inv.balancedness.witnessCycle?.vertices?.length || 3}`,
        detail: inv.balancedness.isBalanced
          ? 'Every odd incidence cycle has an edge spanning ≥ 3 cycle vertices (implies Kőnig & 2-colorable).'
          : `Odd cycle vertices { ${inv.balancedness.witnessCycle.vertices.map((v) => `v${v + 1}`).join(' → ')} } via edges { ${inv.balancedness.witnessCycle.edges.map((e) => `e${e + 1}`).join(', ')} }.`,
        vertexIndices: inv.balancedness.witnessCycle?.vertices || [],
        edgeIndices: inv.balancedness.witnessCycle?.edges || [],
        dimOthers: Boolean(inv.balancedness.witnessCycle),
        highlightColorHex: 0xf97316,
      };

    case 'gyo':
      return {
        kind: 'gyo',
        title: inv.gyo.isAlphaAcyclic
          ? `α-Acyclic Hypertree (GYO reduces to ∅ in ${inv.gyo.steps.length} steps)`
          : `Cyclic Hypergraph DB (GYO halts with ${inv.gyo.residualEdges.length}E × ${inv.gyo.residualVertices.length}V core)`,
        detail: inv.gyo.isAlphaAcyclic
          ? 'Graham–Yu–Özsoyoğlu ear/subsumption elimination completely reduces H (acyclic join schema).'
          : `Irreducible cyclic core highlighted: edges { ${inv.gyo.residualEdges.map((e) => `e${e + 1}`).join(', ')} }, vertices { ${inv.gyo.residualVertices.map((v) => `v${v + 1}`).join(', ')} }.`,
        vertexIndices: inv.gyo.residualVertices,
        edgeIndices: inv.gyo.residualEdges,
        dimOthers: !inv.gyo.isAlphaAcyclic,
        highlightColorHex: 0x22d3ee,
      };

    case 'vc':
      return {
        kind: 'vc',
        title: `VC-Dimension = ${inv.vc.value}`,
        detail:
          inv.vc.witnessVertices.length > 0
            ? `Shattered vertex subset S = { ${inv.vc.witnessVertices.map((v) => `v${v + 1}`).join(', ')} } realizes all ${1 << inv.vc.value} trace subsets.`
            : 'No non-empty vertex subset is shattered by E.',
        vertexIndices: inv.vc.witnessVertices,
        edgeIndices: [],
        dimOthers: false,
        highlightColorHex: 0xfbbf24,
      };

    case 'aut': {
      const vertexColors = new Map();
      (inv.aut.vertexOrbitIndex || []).forEach((orb, v) => {
        vertexColors.set(v, WITNESS_PALETTE[orb % WITNESS_PALETTE.length]);
      });
      const edgeColors = new Map();
      (inv.aut.edgeOrbitIndex || []).forEach((orb, e) => {
        edgeColors.set(e, WITNESS_PALETTE[orb % WITNESS_PALETTE.length]);
      });
      return {
        kind: 'aut',
        title: `Automorphism Group |Aut(H)| = ${inv.aut.order ?? 'WL est.'}${inv.aut.exact ? '' : '+'}`,
        detail: `${inv.aut.vertexOrbits.length} vertex orbit${inv.aut.vertexOrbits.length === 1 ? '' : 's'} · ${inv.aut.edgeOrbits.length} edge orbit${inv.aut.edgeOrbits.length === 1 ? '' : 's'} painted by symmetry class.`,
        vertexColors,
        edgeColors,
        dimOthers: false,
        highlightColorHex: 0xa78bfa,
      };
    }

    case 'nerve': {
      const [b0, b1, b2] = inv.nerve.betti;
      // Highlight hollow-core edges if β₁ > 0 and non-Helly, otherwise all edges lightly
      const highlightEdges = !inv.helly.isHelly && inv.helly.witnessEdges ? inv.helly.witnessEdges : [];
      return {
        kind: 'nerve',
        title: `Nerve N(H): β = (${b0}, ${b1}, ${b2}) · χ_top = ${inv.nerve.eulerChar}`,
        detail: `f-vector = [${inv.nerve.fVector.join(', ')}] · ${b0} comp · ${b1} 1-cycle${b1 === 1 ? '' : 's'} · ${b2} 2-void${b2 === 1 ? '' : 's'}.`,
        vertexIndices: [],
        edgeIndices: highlightEdges,
        dimOthers: highlightEdges.length > 0,
        highlightColorHex: 0x38bdf8,
      };
    }

    default:
      return null;
  }
}
