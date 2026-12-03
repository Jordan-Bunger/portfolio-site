/**
 * Pure-JS Combinatorial Hypergraph Operations Engine
 *
 * Combines 2 or more hypergraphs H_1, H_2, ... left-to-right across all standard
 * combinatorial hypergraph operations, returning exact resulting matrices, T_0
 * reductions, exact catalog matches (for <= 3 edges), and scope flags for > 3-edge
 * placeholders.
 */

import {
  createHypergraphRecord,
  normalizeBinaryMatrix,
  reduceMatrixT0,
} from './hypergraphs.js';

export const HYPERGRAPH_OPERATIONS = [
  {
    id: 'direct-sum',
    symbol: '⊕',
    name: 'Direct Sum (Disjoint Union)',
    formula: 'V = V₁ ⊔ V₂,  E = E₁ ⊔ E₂',
    description: 'Block-diagonal incidence matrix placing H₁ and H₂ in disjoint components.',
  },
  {
    id: 'vertex-amalgamation',
    symbol: '∨',
    name: 'Vertex Amalgamation (Wedge)',
    formula: 'Identify v_last(H₁) ≡ v_first(H₂)',
    description: 'Glues two hypergraphs at a shared articulation vertex (often preserves ≤3 edges).',
  },
  {
    id: 'hyperedge-join',
    symbol: '⊔∪',
    name: 'Hyperedge Join (Pairwise Union)',
    formula: 'V = V₁ ⊔ V₂,  E = { e₁ ⊔ e₂ : e₁ ∈ E₁, e₂ ∈ E₂ }',
    description: 'Forms every pairwise union of a hyperedge from H₁ with a hyperedge from H₂.',
  },
  {
    id: 'cartesian-product',
    symbol: '□',
    name: 'Cartesian Product',
    formula: 'V = V₁ × V₂,  E = { e₁ × {v₂} } ∪ { {v₁} × e₂ }',
    description: 'Grid-like hypergraph product preserving fiber copies of H₁ and H₂.',
  },
  {
    id: 'tensor-product',
    symbol: '×',
    name: 'Tensor / Kronecker Product',
    formula: 'M = M₁ ⊗ M₂,  E = { e₁ × e₂ }',
    description: 'Kronecker product of incidence matrices (direct categorical product).',
  },
  {
    id: 'strong-product',
    symbol: '⊠',
    name: 'Strong Product',
    formula: 'E(H₁ □ H₂) ∪ E(H₁ × H₂)',
    description: 'Union of Cartesian fiber hyperedges and Tensor product hyperedges.',
  },
  {
    id: 'composition',
    symbol: '[·]',
    name: 'Composition (Lexicographic)',
    formula: 'H₁[H₂]:  { e₁ × V₂ } ∪ { {v₁} × e₂ }',
    description: 'Substitutes a full copy of H₂ into every vertex of H₁.',
  },
  {
    id: 'conormal-product',
    symbol: '⋆',
    name: 'Conormal (Disjunctive) Product',
    formula: 'E = { (e₁ × V₂) ∪ (V₁ × e₂) }',
    description: 'Each combined hyperedge covers all pairs with either coordinate in its factor edge.',
  },
  {
    id: 'complete-join',
    symbol: '+',
    name: 'Complete Bipartite Join',
    formula: 'E₁ ⊔ E₂ ⊔ { {u, v} : u ∈ V₁, v ∈ V₂ }',
    description: 'Direct sum augmented with all cross-edges connecting V₁ to V₂.',
  },
  {
    id: 'aligned-union',
    symbol: '∪',
    name: 'Aligned Edge Union',
    formula: 'E = E₁ ∪ E₂ on shared vertex indices',
    description: 'Overlays hyperedges from H₁ and H₂ on a common vertex universe.',
  },
  {
    id: 'aligned-intersection',
    symbol: '∩',
    name: 'Aligned Edge Intersection',
    formula: 'E = { e₁ ∩ e₂ ≠ ∅ } on shared vertices',
    description: 'Retains non-empty pairwise intersections on aligned vertex columns.',
  },
  {
    id: 'aligned-symdiff',
    symbol: '△',
    name: 'Aligned Symmetric Difference',
    formula: 'E = E₁ △ E₂ on shared vertex indices',
    description: 'Retains hyperedges appearing in exactly one of H₁ or H₂.',
  },
];

function dims(m) {
  const rows = m.length;
  const cols = rows > 0 ? m[0].length : 0;
  return { rows, cols };
}

function opDirectSum(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (r1 === 0) return m2.map((r) => r.slice());
  if (r2 === 0) return m1.map((r) => r.slice());
  const out = [];
  for (let i = 0; i < r1; i += 1) {
    out.push([...m1[i], ...new Array(c2).fill(0)]);
  }
  for (let i = 0; i < r2; i += 1) {
    out.push([...new Array(c1).fill(0), ...m2[i]]);
  }
  return out;
}

function opVertexAmalgamation(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (r1 === 0) return m2.map((r) => r.slice());
  if (r2 === 0) return m1.map((r) => r.slice());
  const totalCols = Math.max(1, c1 + c2 - 1);
  const glueCol = c1 - 1;
  const out = [];
  for (let i = 0; i < r1; i += 1) {
    const row = new Array(totalCols).fill(0);
    for (let j = 0; j < c1; j += 1) row[j] = m1[i][j];
    out.push(row);
  }
  for (let i = 0; i < r2; i += 1) {
    const row = new Array(totalCols).fill(0);
    for (let j = 0; j < c2; j += 1) {
      row[glueCol + j] = m2[i][j];
    }
    out.push(row);
  }
  return out;
}

function opHyperedgeJoin(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (r1 === 0 || r2 === 0) return [];
  const out = [];
  for (let i = 0; i < r1; i += 1) {
    for (let k = 0; k < r2; k += 1) {
      out.push([...m1[i], ...m2[k]]);
    }
  }
  return out;
}

function opCartesianProduct(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (c1 === 0 || c2 === 0) return [];
  const totalCols = c1 * c2;
  const out = [];
  // { e_1 x {v_2} }
  for (let i = 0; i < r1; i += 1) {
    for (let v2 = 0; v2 < c2; v2 += 1) {
      const row = new Array(totalCols).fill(0);
      for (let v1 = 0; v1 < c1; v1 += 1) {
        if (m1[i][v1]) row[v1 * c2 + v2] = 1;
      }
      out.push(row);
    }
  }
  // { {v_1} x e_2 }
  for (let v1 = 0; v1 < c1; v1 += 1) {
    for (let k = 0; k < r2; k += 1) {
      const row = new Array(totalCols).fill(0);
      for (let v2 = 0; v2 < c2; v2 += 1) {
        if (m2[k][v2]) row[v1 * c2 + v2] = 1;
      }
      out.push(row);
    }
  }
  return out;
}

function opTensorProduct(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (r1 === 0 || r2 === 0) return [];
  const totalCols = c1 * c2;
  const out = [];
  for (let i = 0; i < r1; i += 1) {
    for (let k = 0; k < r2; k += 1) {
      const row = new Array(totalCols).fill(0);
      for (let v1 = 0; v1 < c1; v1 += 1) {
        if (!m1[i][v1]) continue;
        for (let v2 = 0; v2 < c2; v2 += 1) {
          if (m2[k][v2]) row[v1 * c2 + v2] = 1;
        }
      }
      out.push(row);
    }
  }
  return out;
}

function opStrongProduct(m1, m2) {
  return [...opCartesianProduct(m1, m2), ...opTensorProduct(m1, m2)];
}

function opComposition(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (c1 === 0 || c2 === 0) return [];
  const totalCols = c1 * c2;
  const out = [];
  // { e_1 x V_2 }
  for (let i = 0; i < r1; i += 1) {
    const row = new Array(totalCols).fill(0);
    for (let v1 = 0; v1 < c1; v1 += 1) {
      if (!m1[i][v1]) continue;
      for (let v2 = 0; v2 < c2; v2 += 1) {
        row[v1 * c2 + v2] = 1;
      }
    }
    out.push(row);
  }
  // { {v_1} x e_2 }
  for (let v1 = 0; v1 < c1; v1 += 1) {
    for (let k = 0; k < r2; k += 1) {
      const row = new Array(totalCols).fill(0);
      for (let v2 = 0; v2 < c2; v2 += 1) {
        if (m2[k][v2]) row[v1 * c2 + v2] = 1;
      }
      out.push(row);
    }
  }
  return out;
}

function opConormalProduct(m1, m2) {
  const { rows: r1, cols: c1 } = dims(m1);
  const { rows: r2, cols: c2 } = dims(m2);
  if (r1 === 0 || r2 === 0) return [];
  const totalCols = c1 * c2;
  const out = [];
  for (let i = 0; i < r1; i += 1) {
    for (let k = 0; k < r2; k += 1) {
      const row = new Array(totalCols).fill(0);
      for (let v1 = 0; v1 < c1; v1 += 1) {
        for (let v2 = 0; v2 < c2; v2 += 1) {
          if (m1[i][v1] || m2[k][v2]) {
            row[v1 * c2 + v2] = 1;
          }
        }
      }
      out.push(row);
    }
  }
  return out;
}

function opCompleteJoin(m1, m2) {
  const { cols: c1 } = dims(m1);
  const { cols: c2 } = dims(m2);
  const base = opDirectSum(m1, m2);
  if (c1 === 0 || c2 === 0) return base;
  const totalCols = c1 + c2;
  for (let u = 0; u < c1; u += 1) {
    for (let v = 0; v < c2; v += 1) {
      const row = new Array(totalCols).fill(0);
      row[u] = 1;
      row[c1 + v] = 1;
      base.push(row);
    }
  }
  return base;
}

function padAligned(m1, m2) {
  const { cols: c1 } = dims(m1);
  const { cols: c2 } = dims(m2);
  const maxC = Math.max(c1, c2);
  const pad = (m) =>
    m.map((r) => Array.from({ length: maxC }, (_, j) => (j < r.length ? r[j] : 0)));
  return [pad(m1), pad(m2), maxC];
}

function opAlignedUnion(m1, m2) {
  const [p1, p2] = padAligned(m1, m2);
  return [...p1, ...p2];
}

function opAlignedIntersection(m1, m2) {
  const [p1, p2, maxC] = padAligned(m1, m2);
  const out = [];
  for (let i = 0; i < p1.length; i += 1) {
    for (let k = 0; k < p2.length; k += 1) {
      const row = new Array(maxC).fill(0);
      let any = false;
      for (let j = 0; j < maxC; j += 1) {
        if (p1[i][j] && p2[k][j]) {
          row[j] = 1;
          any = true;
        }
      }
      if (any) out.push(row);
    }
  }
  return out;
}

function opAlignedSymDiff(m1, m2) {
  const [p1, p2] = padAligned(m1, m2);
  const s1 = new Set(p1.map((r) => r.join('')));
  const s2 = new Set(p2.map((r) => r.join('')));
  const out = [];
  for (const r of p1) {
    if (!s2.has(r.join(''))) out.push(r);
  }
  for (const r of p2) {
    if (!s1.has(r.join(''))) out.push(r);
  }
  return out;
}

function applyBinaryOp(opId, m1, m2) {
  switch (opId) {
    case 'direct-sum':
      return opDirectSum(m1, m2);
    case 'vertex-amalgamation':
      return opVertexAmalgamation(m1, m2);
    case 'hyperedge-join':
      return opHyperedgeJoin(m1, m2);
    case 'cartesian-product':
      return opCartesianProduct(m1, m2);
    case 'tensor-product':
      return opTensorProduct(m1, m2);
    case 'strong-product':
      return opStrongProduct(m1, m2);
    case 'composition':
      return opComposition(m1, m2);
    case 'conormal-product':
      return opConormalProduct(m1, m2);
    case 'complete-join':
      return opCompleteJoin(m1, m2);
    case 'aligned-union':
      return opAlignedUnion(m1, m2);
    case 'aligned-intersection':
      return opAlignedIntersection(m1, m2);
    case 'aligned-symdiff':
      return opAlignedSymDiff(m1, m2);
    default:
      return opDirectSum(m1, m2);
  }
}

export function getOperationMeta(opId) {
  return HYPERGRAPH_OPERATIONS.find((op) => op.id === opId) || HYPERGRAPH_OPERATIONS[0];
}

/**
 * Combines 2 or more hypergraphs left-to-right using the specified combinatorial operation.
 * Returns exact computed dimensions, optional T_0 reduction, catalog link when |E| <= 3,
 * and `requiresPlaceholder: true` when the result exceeds the exact 0–3 edge Euler scope.
 */
export function combineHypergraphs(operands, opId, { reduceT0 = true } = {}) {
  const list = Array.isArray(operands) ? operands.filter(Boolean) : [];
  const op = getOperationMeta(opId);

  if (list.length === 0) {
    return {
      operation: op,
      operands: [],
      result: createHypergraphRecord({ id: 'op-empty', name: 'Empty Result', matrix: [], source: 'operation' }),
      rawDims: { numEdges: 0, numVertices: 0 },
      inExactEulerScope: true,
      requiresPlaceholder: false,
      truncatedForSafety: false,
    };
  }

  let acc = normalizeBinaryMatrix(list[0].matrix);
  let truncatedForSafety = false;
  const SAFETY_MAX_DIM = 84;

  for (let i = 1; i < list.length; i += 1) {
    const next = normalizeBinaryMatrix(list[i].matrix);
    acc = applyBinaryOp(op.id, acc, next);
    if (acc.length > SAFETY_MAX_DIM || (acc[0]?.length || 0) > SAFETY_MAX_DIM) {
      truncatedForSafety = true;
      acc = acc.slice(0, SAFETY_MAX_DIM).map((r) => r.slice(0, SAFETY_MAX_DIM));
    }
  }

  const rawDims = {
    numEdges: acc.length,
    numVertices: acc[0]?.length || 0,
  };

  const finalMatrix = reduceT0
    ? reduceMatrixT0(acc, { stripEmpty: true, dedupeEdges: true, collapseTwins: true }).matrix
    : acc;

  const exprName = list.map((h) => h.name).join(` ${op.symbol} `);
  const canCanonicalize = finalMatrix.length <= 3 && (finalMatrix[0]?.length || 0) <= 7;

  const result = createHypergraphRecord({
    id: `op-${op.id}-${list.map((h) => h.id).join('_')}`.slice(0, 64),
    name: exprName.length > 46 ? `${op.name} Result` : exprName,
    matrix: finalMatrix,
    source: 'operation',
    canonicalize: canCanonicalize,
    meta: {
      operationId: op.id,
      operationSymbol: op.symbol,
      operandIds: list.map((h) => h.id),
      reduceT0,
      rawDims,
      truncatedForSafety,
    },
  });

  const inExactEulerScope = result.numEdges <= 3 && result.numVertices <= 7;

  return {
    operation: op,
    operands: list,
    result,
    rawDims,
    inExactEulerScope,
    requiresPlaceholder: !inExactEulerScope,
    truncatedForSafety,
  };
}

// ---------------------------------------------------------------------------
// Unary Combinatorial Hypergraph Operators: Tr(H), min(H), and Union-Closure
// ---------------------------------------------------------------------------

export const UNARY_HYPERGRAPH_OPERATIONS = [
  {
    id: 'transversal',
    symbol: 'Tr',
    name: 'Transversal Hypergraph Tr(H)',
    formula: 'E(Tr(H)) = { inclusion-minimal hitting sets T ⊆ V }',
    description:
      'Dual blocker hypergraph of minimal hitting sets; satisfies involution Tr(Tr(H)) = min(H).',
  },
  {
    id: 'sperner-min',
    symbol: 'min',
    name: 'Sperner Minimization min(H)',
    formula: 'min(H) = { e ∈ E : ¬∃ e′ ∈ E, e′ ⊂ e }',
    description:
      'Removes all subsumed superset hyperedges, yielding the inclusion-minimal Sperner antichain.',
  },
  {
    id: 'union-closure',
    symbol: 'Cl∪',
    name: 'Union-Closure Cl∪(H)',
    formula: 'Smallest family ℱ ⊇ E closed under e₁ ∪ e₂',
    description:
      'Closes the hyperedge family under pairwise set unions (central to Frankl’s 1979 Conjecture).',
  },
];

export function getUnaryOperationMeta(opId) {
  return UNARY_HYPERGRAPH_OPERATIONS.find((op) => op.id === opId) || UNARY_HYPERGRAPH_OPERATIONS[0];
}

function matrixToBitmasks(m) {
  const numV = m.length > 0 ? m[0].length : 0;
  const masks = [];
  for (let i = 0; i < m.length; i += 1) {
    let mask = 0n;
    for (let j = 0; j < numV; j += 1) {
      if (m[i][j]) mask |= 1n << BigInt(j);
    }
    if (mask !== 0n) masks.push(mask);
  }
  return { masks, numV };
}

function bitmasksToMatrix(masks, numV) {
  if (masks.length === 0 || numV === 0) return [];
  return masks.map((mask) => {
    const row = new Array(numV).fill(0);
    for (let j = 0; j < numV; j += 1) {
      if ((mask & (1n << BigInt(j))) !== 0n) row[j] = 1;
    }
    return row;
  });
}

/**
 * Computes inclusion-minimal hyperedges min(H) (Sperner reduction) on the same vertex universe.
 */
export function computeSpernerMinimization(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) return { matrix: [], removedCount: 0 };
  const { masks, numV } = matrixToBitmasks(m);
  const unique = [...new Set(masks)];
  const minimal = unique.filter(
    (mask) => !unique.some((other) => other !== mask && (other & mask) === other)
  );
  return {
    matrix: bitmasksToMatrix(minimal, numV),
    removedCount: m.length - minimal.length,
  };
}

/**
 * Exact Transversal Hypergraph Tr(H) — all inclusion-minimal hitting sets of H.
 * Uses Berge's incremental multiplication algorithm with bitmask minimality pruning.
 */
export function computeTransversalHypergraph(rawMatrix, { maxSets = 64 } = {}) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) {
    return { matrix: [], minimalSets: [], truncated: false, exact: true };
  }
  const { masks: rawMasks, numV } = matrixToBitmasks(m);
  if (rawMasks.length === 0 || numV === 0) {
    return { matrix: [], minimalSets: [], truncated: false, exact: true };
  }

  // First reduce to min(H) since Tr(H) = Tr(min(H)) and sort by ascending cardinality
  const unique = [...new Set(rawMasks)];
  const minEdges = unique
    .filter((mask) => !unique.some((other) => other !== mask && (other & mask) === other))
    .map((mask) => {
      const verts = [];
      for (let v = 0; v < numV; v += 1) {
        if ((mask & (1n << BigInt(v))) !== 0n) verts.push(v);
      }
      return { mask, verts };
    })
    .sort((a, b) => a.verts.length - b.verts.length);

  let transversals = [0n]; // Empty set hits 0 edges
  let truncated = false;
  const INTERMEDIATE_CAP = Math.max(maxSets * 4, 256);

  for (let ei = 0; ei < minEdges.length; ei += 1) {
    const { mask: eMask, verts } = minEdges[ei];
    const kept = [];
    const expanded = [];

    for (let i = 0; i < transversals.length; i += 1) {
      const t = transversals[i];
      if ((t & eMask) !== 0n) {
        kept.push(t);
      } else {
        for (let vi = 0; vi < verts.length; vi += 1) {
          expanded.push(t | (1n << BigInt(verts[vi])));
        }
      }
    }

    // Prune any expanded set that is a superset of an already-kept transversal or another expanded set
    const next = kept.slice();
    const seen = new Set(kept);
    // Sort expanded by popcount ascending so smaller sets enter first
    const popCount = (x) => {
      let c = 0;
      let y = x;
      while (y > 0n) {
        y &= y - 1n;
        c += 1;
      }
      return c;
    };
    expanded.sort((a, b) => popCount(a) - popCount(b));

    for (let i = 0; i < expanded.length; i += 1) {
      const cand = expanded[i];
      if (seen.has(cand)) continue;
      let dominated = false;
      for (let j = 0; j < next.length; j += 1) {
        if ((next[j] & cand) === next[j]) {
          dominated = true;
          break;
        }
      }
      if (!dominated) {
        next.push(cand);
        seen.add(cand);
        if (next.length >= INTERMEDIATE_CAP) {
          truncated = true;
          break;
        }
      }
    }

    transversals = next;
    if (truncated) break;
  }

  // Final minimality pass & output cap
  const finalMinimal = transversals
    .filter((t) => t !== 0n && !transversals.some((o) => o !== t && (o & t) === o))
    .slice(0, maxSets);

  if (transversals.length > maxSets) truncated = true;

  const minimalSets = finalMinimal.map((mask) => {
    const verts = [];
    for (let v = 0; v < numV; v += 1) {
      if ((mask & (1n << BigInt(v))) !== 0n) verts.push(v);
    }
    return verts;
  });

  return {
    matrix: bitmasksToMatrix(finalMinimal, numV),
    minimalSets,
    truncated,
    exact: !truncated && minEdges.length <= 16 && numV <= 24,
  };
}

/**
 * Union-Closure Cl∪(H): closes the non-empty hyperedge family under pairwise set unions.
 */
export function computeUnionClosure(rawMatrix, { maxEdges = 128 } = {}) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) {
    return { matrix: [], addedCount: 0, alreadyClosed: true, truncated: false };
  }
  const { masks, numV } = matrixToBitmasks(m);
  const seen = new Set(masks);
  const list = [...seen];
  const initialSize = list.length;
  let truncated = false;

  let head = 0;
  while (head < list.length && !truncated) {
    const cur = list[head];
    const snapLen = list.length;
    for (let i = 0; i < snapLen; i += 1) {
      const u = cur | list[i];
      if (!seen.has(u)) {
        seen.add(u);
        list.push(u);
        if (list.length >= maxEdges) {
          truncated = true;
          break;
        }
      }
    }
    head += 1;
  }

  return {
    matrix: bitmasksToMatrix(list, numV),
    addedCount: list.length - initialSize,
    alreadyClosed: list.length === initialSize,
    truncated,
  };
}

/**
 * Applies a unary combinatorial operator ('transversal' | 'sperner-min' | 'union-closure')
 * and returns a full HypergraphOps-compatible result payload.
 */
export function applyUnaryOperation(operand, opId, { reduceT0 = false } = {}) {
  const op = getUnaryOperationMeta(opId);
  if (!operand) {
    return {
      operation: op,
      operands: [],
      result: createHypergraphRecord({ id: `unary-${op.id}-empty`, name: 'Empty Result', matrix: [], source: 'operation' }),
      rawDims: { numEdges: 0, numVertices: 0 },
      inExactEulerScope: true,
      requiresPlaceholder: false,
      truncatedForSafety: false,
    };
  }

  let rawMatrix = [];
  let truncatedForSafety = false;

  if (op.id === 'transversal') {
    const res = computeTransversalHypergraph(operand.matrix, { maxSets: 64 });
    rawMatrix = res.matrix;
    truncatedForSafety = res.truncated;
  } else if (op.id === 'sperner-min') {
    rawMatrix = computeSpernerMinimization(operand.matrix).matrix;
  } else if (op.id === 'union-closure') {
    const res = computeUnionClosure(operand.matrix, { maxEdges: 128 });
    rawMatrix = res.matrix;
    truncatedForSafety = res.truncated;
  }

  const rawDims = {
    numEdges: rawMatrix.length,
    numVertices: rawMatrix[0]?.length || 0,
  };

  const finalMatrix = reduceT0
    ? reduceMatrixT0(rawMatrix, { stripEmpty: true, dedupeEdges: true, collapseTwins: true }).matrix
    : rawMatrix;

  const canCanonicalize = finalMatrix.length <= 3 && (finalMatrix[0]?.length || 0) <= 7;

  const result = createHypergraphRecord({
    id: `unary-${op.id}-${operand.id}`.slice(0, 64),
    name: `${op.symbol}(${operand.name})`,
    matrix: finalMatrix,
    source: 'operation',
    canonicalize: canCanonicalize,
    meta: {
      operationId: op.id,
      operationSymbol: op.symbol,
      unary: true,
      operandIds: [operand.id],
      reduceT0,
      rawDims,
      truncatedForSafety,
    },
  });

  const inExactEulerScope = result.numEdges <= 3 && result.numVertices <= 7;

  return {
    operation: op,
    operands: [operand],
    result,
    rawDims,
    inExactEulerScope,
    requiresPlaceholder: !inExactEulerScope,
    truncatedForSafety,
  };
}
