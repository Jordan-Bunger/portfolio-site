/**
 * Pure-JS Combinatorial T_0 Hypergraph Engine
 *
 * Covers:
 * - Complete 0-, 1-, 2-, and 3-edge non-isomorphic T_0 non-multihypergraphs (1 + 1 + 3 + 29 = 34)
 * - Exact permutation-invariant canonicalization (with WL structural fallback for large DBs)
 * - Contiguity-optimized canonical incidence matrix M_canon & formal-language word over {0, 1, |}
 * - T_0 Dual H* via matrix transpose M^T
 * - Exact combinatorial property evaluators with attached algorithm metadata
 * - Matrix-aligned geometric notation formatter supporting { 1 ··· 3 } dotted bridges
 */

export const DEFAULT_HYPERGRAPH_ID = 'e2-overlapping';

export const PROPERTY_ALGORITHMS = {
  sameV: {
    key: 'sameV',
    label: 'Same |V|',
    algorithm: 'Incidence Matrix Column Cardinality (O(|V|))',
    summary: 'Matches hypergraphs with the same number of distinct vertices.',
  },
  sameE: {
    key: 'sameE',
    label: 'Same |E|',
    algorithm: 'Incidence Matrix Row Cardinality (O(|E|))',
    summary: 'Matches hypergraphs with the same number of hyperedges.',
  },
  cubeClass: {
    key: 'cubeClass',
    label: 'Cube Class (D/O/S)',
    algorithm: 'Pairwise Set-Intersection Classification (O(|E|²·|V|))',
    summary:
      '3-bit signature (Disjoint, Overlapping, Subsetting) mapping H to a vertex of the fundamental relation cube.',
  },
  selfDual: {
    key: 'selfDual',
    label: 'Self-Dual',
    algorithm: 'Canonical Incidence Isomorphism (M ≅ Mᵀ)',
    summary:
      'True when H is isomorphic to its transpose dual H* under row/column permutation.',
  },
  connected: {
    key: 'connected',
    label: 'Connected',
    algorithm: 'Bipartite Incidence Graph BFS (O(|V| + |E| + ||M||))',
    summary: 'True when every vertex and hyperedge lies in a single incidence-connected component.',
  },
  sperner: {
    key: 'sperner',
    label: 'Sperner',
    algorithm: 'Pairwise Subset Exclusion / Antichain Check (O(|E|²·|V|))',
    summary: 'True when no hyperedge is a subset of any other distinct hyperedge (¬∃ i ≠ j: eᵢ ⊆ eⱼ).',
  },
  linear: {
    key: 'linear',
    label: 'Linear',
    algorithm: 'Pairwise Intersection Cardinality Check (|eᵢ ∩ eⱼ| ≤ 1)',
    summary: 'True when every pair of distinct hyperedges shares at most one vertex.',
  },
  uniform: {
    key: 'uniform',
    label: 'Uniform',
    algorithm: 'Constant Hyperedge Cardinality Scan (O(|E|))',
    summary: 'True when all hyperedges share identical cardinality k.',
  },
  helly: {
    key: 'helly',
    label: 'Helly',
    algorithm: 'Exhaustive Pairwise-Intersecting Subfamily Check (O(2^|E|·|V|))',
    summary:
      'True when every pairwise-intersecting subfamily of hyperedges has a non-empty total intersection.',
  },
};

function generatePermutations(k) {
  const result = [];
  const arr = Array.from({ length: k }, (_, i) => i);
  const used = new Array(k).fill(false);
  const current = [];

  function backtrack() {
    if (current.length === k) {
      result.push(current.slice());
      return;
    }
    for (let i = 0; i < k; i += 1) {
      if (used[i]) continue;
      used[i] = true;
      current.push(arr[i]);
      backtrack();
      current.pop();
      used[i] = false;
    }
  }

  backtrack();
  return result;
}

const PERM_CACHE = new Map();
function getPermutations(k) {
  if (!PERM_CACHE.has(k)) {
    PERM_CACHE.set(k, generatePermutations(k));
  }
  return PERM_CACHE.get(k);
}

/**
 * Clean matrix into strict 0/1 rectangular array of arrays.
 */
export function normalizeBinaryMatrix(rawMatrix) {
  if (!Array.isArray(rawMatrix) || rawMatrix.length === 0) return [];
  const numCols = Math.max(
    0,
    ...rawMatrix.map((row) => (Array.isArray(row) ? row.length : 0))
  );
  if (numCols === 0) return [];
  return rawMatrix.map((row) =>
    Array.from({ length: numCols }, (_, j) => (row && row[j] ? 1 : 0))
  );
}

export function matrixToWord(matrix) {
  if (!matrix || matrix.length === 0) return '∅';
  return matrix.map((row) => row.map((v) => (v ? '1' : '0')).join('')).join('|');
}

export function matrixToEdges(matrix) {
  if (!matrix || matrix.length === 0) return [];
  return matrix.map((row) => {
    const verts = [];
    for (let j = 0; j < row.length; j += 1) {
      if (row[j]) verts.push(j + 1);
    }
    return verts;
  });
}

export function matrixEquals(a, b) {
  const ma = normalizeBinaryMatrix(a);
  const mb = normalizeBinaryMatrix(b);
  if (ma.length !== mb.length) return false;
  if (ma.length === 0) return true;
  if (ma[0].length !== mb[0].length) return false;
  for (let i = 0; i < ma.length; i += 1) {
    for (let j = 0; j < ma[i].length; j += 1) {
      if (ma[i][j] !== mb[i][j]) return false;
    }
  }
  return true;
}

export function transposeMatrix(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) return [];
  const rows = m.length;
  const cols = m[0].length;
  const out = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      out[j][i] = m[i][j];
    }
  }
  return out;
}

/**
 * Strips empty rows and empty columns, and optionally applies T_0 quotient
 * (collapsing twin vertices / identical columns) and edge deduplication.
 */
export function reduceMatrixT0(rawMatrix, { stripEmpty = true, dedupeEdges = true, collapseTwins = true } = {}) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) {
    return {
      matrix: [],
      keptRowIndices: [],
      keptColIndices: [],
      edgeGroups: [],
      vertexGroups: [],
    };
  }

  let rows = m.length;
  let cols = m[0].length;
  let activeRows = Array.from({ length: rows }, (_, i) => i);
  let activeCols = Array.from({ length: cols }, (_, j) => j);

  if (stripEmpty) {
    activeRows = activeRows.filter((i) => m[i].some((v) => v === 1));
    activeCols = activeCols.filter((j) => activeRows.some((i) => m[i][j] === 1));
  }

  if (activeRows.length === 0 || activeCols.length === 0) {
    return {
      matrix: [],
      keptRowIndices: [],
      keptColIndices: [],
      edgeGroups: [],
      vertexGroups: [],
    };
  }

  let edgeGroups = activeRows.map((r) => [r]);
  if (dedupeEdges) {
    const seen = new Map();
    const nextGroups = [];
    for (const r of activeRows) {
      const key = activeCols.map((c) => m[r][c]).join('');
      if (seen.has(key)) {
        seen.get(key).push(r);
      } else {
        const grp = [r];
        seen.set(key, grp);
        nextGroups.push(grp);
      }
    }
    edgeGroups = nextGroups;
    activeRows = edgeGroups.map((g) => g[0]);
  }

  let vertexGroups = activeCols.map((c) => [c]);
  if (collapseTwins) {
    const seen = new Map();
    const nextGroups = [];
    for (const c of activeCols) {
      const key = activeRows.map((r) => m[r][c]).join('');
      if (seen.has(key)) {
        seen.get(key).push(c);
      } else {
        const grp = [c];
        seen.set(key, grp);
        nextGroups.push(grp);
      }
    }
    vertexGroups = nextGroups;
    activeCols = vertexGroups.map((g) => g[0]);
  }

  const reduced = activeRows.map((r) => activeCols.map((c) => m[r][c]));
  return {
    matrix: reduced,
    keptRowIndices: activeRows,
    keptColIndices: activeCols,
    edgeGroups,
    vertexGroups,
  };
}

/**
 * 4-round Weisfeiler-Lehman bipartite refinement signature for large matrices (> 6 in both dims).
 */
function weisfeilerLehmanSignature(m) {
  const rows = m.length;
  const cols = m[0].length;
  let rowColors = m.map((r) => String(r.reduce((s, v) => s + v, 0)));
  let colColors = Array.from({ length: cols }, (_, j) => {
    let deg = 0;
    for (let i = 0; i < rows; i += 1) deg += m[i][j];
    return String(deg);
  });

  for (let round = 0; round < 4; round += 1) {
    const nextRowColors = m.map((r, i) => {
      const neighbors = [];
      for (let j = 0; j < cols; j += 1) {
        if (r[j]) neighbors.push(colColors[j]);
      }
      neighbors.sort();
      return `${rowColors[i]}(${neighbors.join(',')})`;
    });

    const nextColColors = Array.from({ length: cols }, (_, j) => {
      const neighbors = [];
      for (let i = 0; i < rows; i += 1) {
        if (m[i][j]) neighbors.push(rowColors[i]);
      }
      neighbors.sort();
      return `${colColors[j]}[${neighbors.join(',')}]`;
    });

    // Compress labels deterministically
    const rowDict = new Map();
    const sortedRowUnique = [...new Set(nextRowColors)].sort();
    sortedRowUnique.forEach((lbl, idx) => rowDict.set(lbl, `r${idx}`));
    rowColors = nextRowColors.map((lbl) => rowDict.get(lbl));

    const colDict = new Map();
    const sortedColUnique = [...new Set(nextColColors)].sort();
    sortedColUnique.forEach((lbl, idx) => colDict.set(lbl, `c${idx}`));
    colColors = nextColColors.map((lbl) => colDict.get(lbl));
  }

  const rowSorted = [...rowColors].sort().join('.');
  const colSorted = [...colColors].sort().join('.');
  return `wl:${rows}x${cols}:${rowSorted}|${colSorted}`;
}

/**
 * Permutation-invariant canonical isomorphism signature.
 * Exact for min(rows, cols) <= 6 (covers all 0..3 edge hypergraphs and their duals!).
 * Note: For square matrices (rows === cols <= 6), always uses row-permutation mode so
 * canonicalSignature(M) === canonicalSignature(M^T) is exact for self-duality.
 */
export function canonicalSignature(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) return { signature: '0x0:', exact: true };
  const rows = m.length;
  const cols = m[0].length;

  if (rows <= 6 && rows <= cols) {
    const perms = getPermutations(rows);
    let best = null;
    for (const p of perms) {
      const colStrings = new Array(cols);
      for (let j = 0; j < cols; j += 1) {
        let bits = '';
        for (let r = 0; r < rows; r += 1) {
          bits += m[p[r]][j] ? '1' : '0';
        }
        colStrings[j] = bits;
      }
      colStrings.sort();
      const key = `${rows}x${cols}:${colStrings.join(',')}`;
      if (best === null || key < best) {
        best = key;
      }
    }
    return { signature: best, exact: true };
  }

  if (cols <= 6 && cols < rows) {
    const perms = getPermutations(cols);
    let best = null;
    for (const p of perms) {
      const rowStrings = new Array(rows);
      for (let i = 0; i < rows; i += 1) {
        let bits = '';
        for (let c = 0; c < cols; c += 1) {
          bits += m[i][p[c]] ? '1' : '0';
        }
        rowStrings[i] = bits;
      }
      rowStrings.sort();
      const key = `${rows}x${cols}:C:${rowStrings.join(',')}`;
      if (best === null || key < best) {
        best = key;
      }
    }
    return { signature: best, exact: true };
  }

  return { signature: weisfeilerLehmanSignature(m), exact: false };
}

export function areIsomorphic(matrixA, matrixB) {
  const sigA = canonicalSignature(matrixA);
  const sigB = canonicalSignature(matrixB);
  return sigA.signature === sigB.signature;
}

/**
 * Counts interior 0-gaps across all rows (measures deviation from Consecutive Ones Property).
 */
function countRowGaps(matrix) {
  let gaps = 0;
  for (let i = 0; i < matrix.length; i += 1) {
    const row = matrix[i];
    let first = -1;
    let last = -1;
    for (let j = 0; j < row.length; j += 1) {
      if (row[j]) {
        if (first === -1) first = j;
        last = j;
      }
    }
    if (first !== -1 && last > first) {
      for (let j = first + 1; j < last; j += 1) {
        if (!row[j]) gaps += 1;
      }
    }
  }
  return gaps;
}

/**
 * Builds a clean, contiguity-optimized canonical matrix M_canon.
 * For 2-edge classes this produces exact:
 *   Disjoint:    10|01
 *   Overlapping: 110|011
 *   Subsetting:  10|11
 * For 3-edge classes it minimizes dotted bridges ({ 1 ··· 3 }) and enforces
 * deterministic ascending edge cardinality + left-to-right staircase progression.
 */
export function canonicalizeMatrix(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) {
    return {
      matrix: [],
      edges: [],
      word: '∅',
      signature: '0x0:',
      signatureExact: true,
    };
  }

  const rows = m.length;
  const cols = m[0].length;
  const { signature, exact: signatureExact } = canonicalSignature(m);

  // Fast exact contiguity-optimal canonical ordering for small matrices (catalog & small duals)
  if (rows <= 3 && cols <= 7) {
    const rowPerms = getPermutations(rows);
    // Ideal Gray-like column preference order for 1..3 rows (minimizes interior gaps)
    const grayRank3 = {
      '100': 0,
      '110': 1,
      '111': 2,
      '010': 3,
      '011': 4,
      '001': 5,
      '101': 6,
    };
    const grayRank2 = {
      '10': 0,
      '11': 1,
      '01': 2,
    };

    const scoreCandidate = (cand) => {
      const gaps = countRowGaps(cand);
      // Prefer non-decreasing row cardinalities (smaller sets first, e.g. {1} then {1,2})
      let cardInversions = 0;
      const sizes = cand.map((r) => r.reduce((s, v) => s + v, 0));
      for (let i = 0; i < sizes.length - 1; i += 1) {
        if (sizes[i] > sizes[i + 1]) cardInversions += 1;
      }
      // Prefer staircase start columns (first 1 non-decreasing across rows)
      let startInversions = 0;
      const starts = cand.map((r) => {
        const idx = r.indexOf(1);
        return idx === -1 ? 99 : idx;
      });
      for (let i = 0; i < starts.length - 1; i += 1) {
        if (starts[i] > starts[i + 1]) startInversions += 1;
      }
      const word = matrixToWord(cand);
      // Prefer leading 1s on top row (higher binary value on earlier rows for tie-breaks)
      const invWord = word
        .split('')
        .map((ch) => (ch === '1' ? '0' : ch === '0' ? '1' : ch))
        .join('');
      return {
        gaps,
        cardInversions,
        startInversions,
        sizeKey: sizes.map((s) => String(s).padStart(2, '0')).join(','),
        invWord,
      };
    };

    const isBetterScore = (a, b) => {
      if (!b) return true;
      if (a.gaps !== b.gaps) return a.gaps < b.gaps;
      if (a.cardInversions !== b.cardInversions) return a.cardInversions < b.cardInversions;
      if (a.startInversions !== b.startInversions) return a.startInversions < b.startInversions;
      if (a.sizeKey !== b.sizeKey) return a.sizeKey < b.sizeKey;
      return a.invWord < b.invWord;
    };

    let bestMatrix = null;
    let bestScore = null;

    const testColOrder = (permutedRows, colOrder) => {
      const cand = permutedRows.map((row) => colOrder.map((c) => row[c]));
      const sc = scoreCandidate(cand);
      if (isBetterScore(sc, bestScore)) {
        bestScore = sc;
        bestMatrix = cand;
      }
    };

    for (const rp of rowPerms) {
      const permutedRows = rp.map((r) => m[r]);
      if (cols <= 5) {
        // Exact search over all column permutations (at most 120)
        const colPerms = getPermutations(cols);
        for (const cp of colPerms) {
          testColOrder(permutedRows, cp);
        }
      } else {
        // Gray-code & reverse-Gray column orderings for 6..7 columns
        const colMeta = Array.from({ length: cols }, (_, c) => {
          const bits = permutedRows.map((r) => (r[c] ? '1' : '0')).join('');
          const rank =
            rows === 3
              ? grayRank3[bits] ?? 99
              : rows === 2
              ? grayRank2[bits] ?? 99
              : parseInt(bits, 2);
          return { c, bits, rank };
        });
        const orderA = [...colMeta].sort((a, b) => a.rank - b.rank).map((x) => x.c);
        testColOrder(permutedRows, orderA);

        // Also try placing '101' between '001' and '100' rotated variants to minimize gaps
        const altRank = { '010': 0, '110': 1, '111': 2, '100': 3, '101': 4, '001': 5, '011': 6 };
        const orderB = [...colMeta]
          .sort((a, b) => (altRank[a.bits] ?? 99) - (altRank[b.bits] ?? 99))
          .map((x) => x.c);
        testColOrder(permutedRows, orderB);
      }
    }

    return {
      matrix: bestMatrix,
      edges: matrixToEdges(bestMatrix),
      word: matrixToWord(bestMatrix),
      signature,
      signatureExact,
    };
  }

  // General deterministic canonical sort for larger matrices (e.g. 4..7 edge duals or DB uploads):
  // Sort rows by size ascending then lexicographically, then sort columns by barycenter
  const rowOrder = Array.from({ length: rows }, (_, i) => i).sort((a, b) => {
    const sa = m[a].reduce((s, v) => s + v, 0);
    const sb = m[b].reduce((s, v) => s + v, 0);
    if (sa !== sb) return sa - sb;
    return m[b].join('').localeCompare(m[a].join(''));
  });
  const sortedRows = rowOrder.map((i) => m[i]);

  const colOrder = Array.from({ length: cols }, (_, j) => j).sort((a, b) => {
    let sumA = 0;
    let cntA = 0;
    let sumB = 0;
    let cntB = 0;
    for (let i = 0; i < rows; i += 1) {
      if (sortedRows[i][a]) {
        sumA += i;
        cntA += 1;
      }
      if (sortedRows[i][b]) {
        sumB += i;
        cntB += 1;
      }
    }
    const avgA = cntA ? sumA / cntA : 999;
    const avgB = cntB ? sumB / cntB : 999;
    if (Math.abs(avgA - avgB) > 1e-6) return avgA - avgB;
    return cntB - cntA;
  });

  const finalMatrix = sortedRows.map((row) => colOrder.map((c) => row[c]));
  return {
    matrix: finalMatrix,
    edges: matrixToEdges(finalMatrix),
    word: matrixToWord(finalMatrix),
    signature,
    signatureExact,
  };
}

/**
 * Evaluates all exact combinatorial properties of a hypergraph incidence matrix.
 */
export function evaluateProperties(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  const numEdges = m.length;
  const numVertices = numEdges > 0 ? m[0].length : 0;

  // 1. 3-Bit Relation Cube Class: (Disjoint, Overlapping, Subsetting)
  let hasDisjoint = false;
  let hasOverlapping = false;
  let hasSubsetting = false;
  let isLinear = true;

  for (let i = 0; i < numEdges; i += 1) {
    for (let j = i + 1; j < numEdges; j += 1) {
      let inter = 0;
      let onlyI = 0;
      let onlyJ = 0;
      for (let v = 0; v < numVertices; v += 1) {
        const a = m[i][v];
        const b = m[j][v];
        if (a && b) inter += 1;
        else if (a && !b) onlyI += 1;
        else if (!a && b) onlyJ += 1;
      }
      if (inter > 1) isLinear = false;
      if (inter === 0) {
        hasDisjoint = true;
      } else if (onlyI === 0 || onlyJ === 0) {
        hasSubsetting = true;
      } else {
        hasOverlapping = true;
      }
    }
  }

  const bits = `${hasDisjoint ? 1 : 0}${hasOverlapping ? 1 : 0}${hasSubsetting ? 1 : 0}`;
  const letters = [];
  if (hasDisjoint) letters.push('D');
  if (hasOverlapping) letters.push('O');
  if (hasSubsetting) letters.push('S');
  const cubeLabel = letters.length > 0 ? `${letters.join('+')} (${bits})` : `None (000)`;

  const cubeClass = {
    D: hasDisjoint,
    O: hasOverlapping,
    S: hasSubsetting,
    bits,
    label: cubeLabel,
    shortLabel: letters.length > 0 ? letters.join('') : '∅',
  };

  // 2. Sperner (Antichain): no edge is a subset of another distinct edge
  let isSperner = true;
  for (let i = 0; i < numEdges && isSperner; i += 1) {
    for (let j = 0; j < numEdges && isSperner; j += 1) {
      if (i === j) continue;
      let subset = true;
      for (let v = 0; v < numVertices; v += 1) {
        if (m[i][v] && !m[j][v]) {
          subset = false;
          break;
        }
      }
      if (subset) isSperner = false;
    }
  }

  // 3. Uniform: constant hyperedge cardinality
  let isUniform = true;
  let uniformRank = null;
  if (numEdges > 0) {
    const firstSize = m[0].reduce((s, v) => s + v, 0);
    uniformRank = firstSize;
    for (let i = 1; i < numEdges; i += 1) {
      const sz = m[i].reduce((s, v) => s + v, 0);
      if (sz !== firstSize) {
        isUniform = false;
        uniformRank = null;
        break;
      }
    }
  } else {
    uniformRank = 0;
  }

  // 4. Connected: BFS on the bipartite incidence graph B(H) = (V ∪ E, I)
  const visitedV = new Array(numVertices).fill(false);
  const visitedE = new Array(numEdges).fill(false);
  const components = [];

  for (let startE = 0; startE < numEdges; startE += 1) {
    if (visitedE[startE]) continue;
    const compEdges = [];
    const compVerts = [];
    const queue = [{ type: 'e', idx: startE }];
    visitedE[startE] = true;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.type === 'e') {
        compEdges.push(cur.idx);
        for (let v = 0; v < numVertices; v += 1) {
          if (m[cur.idx][v] && !visitedV[v]) {
            visitedV[v] = true;
            queue.push({ type: 'v', idx: v });
          }
        }
      } else {
        compVerts.push(cur.idx);
        for (let e = 0; e < numEdges; e += 1) {
          if (m[e][cur.idx] && !visitedE[e]) {
            visitedE[e] = true;
            queue.push({ type: 'e', idx: e });
          }
        }
      }
    }
    components.push({ edges: compEdges, vertices: compVerts });
  }
  // Account for any isolated vertices in raw uploaded DBs
  for (let v = 0; v < numVertices; v += 1) {
    if (!visitedV[v]) {
      components.push({ edges: [], vertices: [v] });
    }
  }
  const componentCount = components.length;
  const isConnected = numEdges > 0 && componentCount === 1;

  // 5. Self-Dual: exact isomorphism check M ≅ M^T
  let isSelfDual = false;
  let selfDualExact = true;
  if (numEdges === 0 && numVertices === 0) {
    isSelfDual = true;
  } else if (numEdges === numVertices) {
    const sigM = canonicalSignature(m);
    const sigMT = canonicalSignature(transposeMatrix(m));
    isSelfDual = sigM.signature === sigMT.signature;
    selfDualExact = sigM.exact && sigMT.exact;
  }

  // 6. Helly Property: every pairwise-intersecting subfamily has non-empty total intersection
  let isHelly = true;
  let hellyExact = true;

  // Precompute pairwise intersection matrix
  const adj = Array.from({ length: numEdges }, () => new Array(numEdges).fill(false));
  for (let i = 0; i < numEdges; i += 1) {
    adj[i][i] = m[i].some((v) => v === 1);
    for (let j = i + 1; j < numEdges; j += 1) {
      let intersects = false;
      for (let v = 0; v < numVertices; v += 1) {
        if (m[i][v] && m[j][v]) {
          intersects = true;
          break;
        }
      }
      adj[i][j] = intersects;
      adj[j][i] = intersects;
    }
  }

  if (numEdges <= 16) {
    // Exact exhaustive check over all pairwise-intersecting subfamilies (size >= 3)
    const totalMasks = 1 << numEdges;
    for (let mask = 1; mask < totalMasks && isHelly; mask += 1) {
      const sub = [];
      for (let i = 0; i < numEdges; i += 1) {
        if (mask & (1 << i)) sub.push(i);
      }
      if (sub.length < 3) continue;

      let pairwise = true;
      for (let a = 0; a < sub.length && pairwise; a += 1) {
        for (let b = a + 1; b < sub.length; b += 1) {
          if (!adj[sub[a]][sub[b]]) {
            pairwise = false;
            break;
          }
        }
      }
      if (!pairwise) continue;

      let hasCommon = false;
      for (let v = 0; v < numVertices; v += 1) {
        let inAll = true;
        for (let k = 0; k < sub.length; k += 1) {
          if (!m[sub[k]][v]) {
            inAll = false;
            break;
          }
        }
        if (inAll) {
          hasCommon = true;
          break;
        }
      }
      if (!hasCommon) {
        isHelly = false;
      }
    }
  } else {
    // Bounded-depth triangle/4-clique pairwise Helly heuristic for large uploaded DBs
    hellyExact = false;
    const cap = Math.min(numEdges, 64);
    for (let i = 0; i < cap && isHelly; i += 1) {
      for (let j = i + 1; j < cap && isHelly; j += 1) {
        if (!adj[i][j]) continue;
        for (let k = j + 1; k < cap && isHelly; k += 1) {
          if (!adj[i][k] || !adj[j][k]) continue;
          let common = false;
          for (let v = 0; v < numVertices; v += 1) {
            if (m[i][v] && m[j][v] && m[k][v]) {
              common = true;
              break;
            }
          }
          if (!common) isHelly = false;
        }
      }
    }
  }

  return {
    cubeClass,
    isConnected,
    componentCount,
    components,
    isSelfDual,
    selfDualExact,
    isSperner,
    isLinear,
    isUniform,
    uniformRank,
    isHelly,
    hellyExact,
  };
}

/**
 * Computes the T_0 Dual H* via matrix transpose M^T (filtering empty rows if present and canonicalizing).
 */
export function computeDual(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) {
    return {
      matrix: [],
      edges: [],
      word: '∅',
      signature: '0x0:',
      numEdges: 0,
      numVertices: 0,
      properties: evaluateProperties([]),
      catalogId: 'e0-empty',
    };
  }
  const transposed = transposeMatrix(m);
  const nonEmptyRows = transposed.filter((row) => row.some((v) => v === 1));
  const canon = canonicalizeMatrix(nonEmptyRows);
  const props = evaluateProperties(canon.matrix);
  return {
    matrix: canon.matrix,
    edges: canon.edges,
    word: canon.word,
    signature: canon.signature,
    numEdges: canon.matrix.length,
    numVertices: canon.matrix.length > 0 ? canon.matrix[0].length : 0,
    properties: props,
    catalogId: null,
  };
}

/**
 * Formats a binary matrix into fixed-column matrix-aligned geometric rows.
 * Non-contiguous hyperedges (e.g. {1, 3} skipping 2) render a clean dotted bridge:
 *   { 1 ··· 3 }
 */
export function formatMatrixAlignedRows(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  if (m.length === 0) {
    return { numCols: 0, rows: [] };
  }
  const numCols = m[0].length;
  const rows = m.map((row, rowIndex) => {
    let firstCol = -1;
    let lastCol = -1;
    for (let j = 0; j < numCols; j += 1) {
      if (row[j]) {
        if (firstCol === -1) firstCol = j;
        lastCol = j;
      }
    }

    const cells = [];
    for (let j = 0; j < numCols; j += 1) {
      let state = 'empty';
      if (row[j]) {
        state = 'vertex';
      } else if (firstCol !== -1 && j > firstCol && j < lastCol) {
        state = 'bridge';
      }
      cells.push({
        colIndex: j,
        vertexNumber: j + 1,
        state,
        isFirst: j === firstCol,
        isLast: j === lastCol,
      });
    }

    return {
      rowIndex,
      firstCol,
      lastCol,
      cells,
    };
  });

  return { numCols, rows };
}

/**
 * Generates descriptive combinatorial names for the 29 3-edge T_0 non-multihypergraphs.
 */
function describe3EdgeHypergraph(entry, existingNames) {
  const { numVertices, properties, matrix } = entry;
  const { cubeClass, isHelly, isSelfDual, isConnected, isUniform, uniformRank } = properties;

  // Check for iconic named topologies first
  if (numVertices === 7) return '3-Venn Complete';
  if (cubeClass.bits === '100' && numVertices === 3) return 'Disjoint Triad';
  if (cubeClass.bits === '001' && numVertices === 3) return 'Nested 3-Chain';
  if (!isHelly && numVertices === 3 && isUniform && uniformRank === 2) {
    return 'Non-Helly Triangle';
  }
  if (!isHelly && numVertices === 6) return '3-Venn Hollow Core';
  if (cubeClass.bits === '101' && numVertices === 2) return 'Disjoint Pair Wrapped';
  if (cubeClass.bits === '101' && numVertices === 3) {
    return isConnected ? 'Two-Inside-One (+Core)' : 'Nested Pair + Disjoint';
  }
  if (cubeClass.bits === '110' && numVertices === 4 && !isConnected) {
    return 'Overlap Pair + Disjoint';
  }
  if (cubeClass.bits === '110' && numVertices === 4 && isConnected) {
    return 'Linear 3-Path';
  }
  if (cubeClass.bits === '110' && numVertices === 5) {
    return 'Bridged Disjoint Pair';
  }
  if (cubeClass.bits === '010' && numVertices === 4) {
    // Check if triple intersection exists
    const hasTriple = Array.from({ length: numVertices }, (_, j) => j).some(
      (j) => matrix[0][j] && matrix[1][j] && matrix[2][j]
    );
    if (hasTriple && isUniform && uniformRank === 2) return '3-Star Sunflower';
    if (!isHelly) return 'Tailed Non-Helly Triangle';
    return 'Shared-Core 3-Petal';
  }
  if (cubeClass.bits === '010' && numVertices === 5 && !isHelly) {
    return 'Winged Non-Helly Triad';
  }
  if (cubeClass.bits === '010' && numVertices === 5 && isHelly) {
    return 'Helly 3-Petal Core';
  }
  if (cubeClass.bits === '010' && numVertices === 6 && isHelly) {
    return 'Near-Venn Overlap';
  }

  // Descriptive structural name fallback
  const baseByCube = {
    '011': 'Overlap + Subset',
    '111': 'Full Cube (D+O+S)',
    '010': '3-Way Overlap',
    '101': 'Disjoint + Subset',
    '110': 'Disjoint + Overlap',
  };
  let base = baseByCube[cubeClass.bits] || `3-Edge ${cubeClass.shortLabel}`;
  if (!isHelly) base += ' (Non-Helly)';
  else if (isSelfDual) base += ' (Self-Dual)';

  let candidate = `${base} · V${numVertices}`;
  if (!existingNames.has(candidate)) {
    return candidate;
  }
  let suffix = 2;
  while (existingNames.has(`${candidate} #${suffix}`)) {
    suffix += 1;
  }
  return `${candidate} #${suffix}`;
}

/**
 * Generates the complete deterministic 0-, 1-, 2-, and 3-edge T_0 catalog (34 entries).
 */
function buildCatalog() {
  const rawEntries = [];

  // 0-edge: Empty
  rawEntries.push({
    id: 'e0-empty',
    name: 'Empty Hypergraph',
    matrix: [],
  });

  // 1-edge: Singleton
  rawEntries.push({
    id: 'e1-singleton',
    name: 'Singleton',
    matrix: [[1]],
  });

  // 2-edge: All 3 non-isomorphic T_0 classes
  rawEntries.push(
    {
      id: 'e2-disjoint',
      name: 'Disjoint Pair',
      matrix: [
        [1, 0],
        [0, 1],
      ],
    },
    {
      id: 'e2-overlapping',
      name: 'Overlapping Pair',
      matrix: [
        [1, 1, 0],
        [0, 1, 1],
      ],
    },
    {
      id: 'e2-subsetting',
      name: 'Subsetting Pair',
      matrix: [
        [1, 0],
        [1, 1],
      ],
    }
  );

  // 3-edge: Exhaustive enumeration over all 2^7 subsets of the 7 non-empty 3-bit columns
  const seen3 = new Map();
  for (let mask = 1; mask < 128; mask += 1) {
    const colMasks = [];
    for (let c = 1; c <= 7; c += 1) {
      if (mask & (1 << (c - 1))) colMasks.push(c);
    }
    const matrix = [0, 1, 2].map((r) => colMasks.map((c) => ((c >> r) & 1 ? 1 : 0)));
    // Must have 3 non-zero pairwise distinct rows (non-multihypergraph, no empty edges)
    const rowKeys = matrix.map((r) => r.join(''));
    if (rowKeys.some((k) => !k.includes('1'))) continue;
    if (new Set(rowKeys).size < 3) continue;

    const canon = canonicalizeMatrix(matrix);
    if (!seen3.has(canon.signature)) {
      seen3.set(canon.signature, canon);
    }
  }

  // Deterministic ordering of the 29 3-edge classes: by |V|, then cubeClass bits, then word
  const threeEdgeCanons = [...seen3.values()]
    .map((canon) => ({
      ...canon,
      numEdges: 3,
      numVertices: canon.matrix[0].length,
      properties: evaluateProperties(canon.matrix),
    }))
    .sort((a, b) => {
      if (a.numVertices !== b.numVertices) return a.numVertices - b.numVertices;
      if (a.properties.cubeClass.bits !== b.properties.cubeClass.bits) {
        return a.properties.cubeClass.bits.localeCompare(b.properties.cubeClass.bits);
      }
      return a.word.localeCompare(b.word);
    });

  const usedNames = new Set(rawEntries.map((e) => e.name));
  threeEdgeCanons.forEach((item, idx) => {
    const id = `e3-${String(idx + 1).padStart(2, '0')}`;
    const name = describe3EdgeHypergraph(item, usedNames);
    usedNames.add(name);
    rawEntries.push({
      id,
      name,
      matrix: item.matrix,
    });
  });

  // Finalize catalog records and cross-link dual catalogIds
  const catalog = rawEntries.map((entry, index) => {
    const canon = canonicalizeMatrix(entry.matrix);
    const properties = evaluateProperties(canon.matrix);
    const dual = computeDual(canon.matrix);
    return {
      id: entry.id,
      catalogIndex: index,
      name: entry.name,
      source: 'catalog',
      numEdges: canon.matrix.length,
      numVertices: canon.matrix.length > 0 ? canon.matrix[0].length : 0,
      matrix: canon.matrix,
      edges: canon.edges,
      word: canon.word,
      signature: canon.signature,
      properties,
      dual,
    };
  });

  const sigToId = new Map(catalog.map((h) => [h.signature, h.id]));
  for (const item of catalog) {
    item.dual.catalogId = sigToId.get(item.dual.signature) || null;
  }

  return catalog;
}

export const HYPERGRAPH_CATALOG = buildCatalog();

const CATALOG_BY_ID = new Map(HYPERGRAPH_CATALOG.map((h) => [h.id, h]));
const CATALOG_BY_SIG = new Map(HYPERGRAPH_CATALOG.map((h) => [h.signature, h]));

export function getHypergraphById(id) {
  return CATALOG_BY_ID.get(id) || CATALOG_BY_ID.get(DEFAULT_HYPERGRAPH_ID);
}

export function findCatalogBySignature(signature) {
  return CATALOG_BY_SIG.get(signature) || null;
}

export function getDefaultHypergraph() {
  return getHypergraphById(DEFAULT_HYPERGRAPH_ID);
}

/**
 * Returns catalog hypergraphs sharing a structural property with the given hypergraph.
 */
export function findRelatedHypergraphs(hypergraph, filterKey) {
  if (!hypergraph) return [];
  const props = hypergraph.properties || evaluateProperties(hypergraph.matrix);

  return HYPERGRAPH_CATALOG.filter((cand) => {
    switch (filterKey) {
      case 'sameV':
        return cand.numVertices === hypergraph.numVertices;
      case 'sameE':
        return cand.numEdges === hypergraph.numEdges;
      case 'cubeClass':
        return cand.properties.cubeClass.bits === props.cubeClass.bits;
      case 'selfDual':
        return cand.properties.isSelfDual === props.isSelfDual;
      case 'connected':
        return cand.properties.isConnected === props.isConnected;
      case 'sperner':
        return cand.properties.isSperner === props.isSperner;
      case 'linear':
        return cand.properties.isLinear === props.isLinear;
      case 'uniform':
        return cand.properties.isUniform === props.isUniform;
      case 'helly':
        return cand.properties.isHelly === props.isHelly;
      default:
        return false;
    }
  });
}

/**
 * Creates a full hypergraph record from an arbitrary incidence matrix (used by DB importer & Ops engine).
 */
export function createHypergraphRecord({
  id,
  name,
  matrix,
  source = 'custom',
  vertexLabels = null,
  edgeLabels = null,
  canonicalize = true,
  meta = null,
}) {
  const norm = normalizeBinaryMatrix(matrix);
  const finalObj = canonicalize
    ? canonicalizeMatrix(norm)
    : {
        matrix: norm,
        edges: matrixToEdges(norm),
        word: matrixToWord(norm),
        ...canonicalSignature(norm),
      };

  const numEdges = finalObj.matrix.length;
  const numVertices = numEdges > 0 ? finalObj.matrix[0].length : 0;
  const properties = evaluateProperties(finalObj.matrix);
  const dual = computeDual(finalObj.matrix);
  const catalogMatch = findCatalogBySignature(finalObj.signature);
  if (dual.signature) {
    const dualMatch = findCatalogBySignature(dual.signature);
    dual.catalogId = dualMatch ? dualMatch.id : null;
  }

  return {
    id: id || `custom-${finalObj.signature.slice(0, 18)}`,
    name: name || (catalogMatch ? catalogMatch.name : `Hypergraph (${numVertices}V · ${numEdges}E)`),
    source,
    catalogMatchId: catalogMatch ? catalogMatch.id : null,
    numEdges,
    numVertices,
    matrix: finalObj.matrix,
    edges: finalObj.edges,
    word: finalObj.word,
    signature: finalObj.signature,
    properties,
    dual,
    vertexLabels:
      Array.isArray(vertexLabels) && vertexLabels.length === numVertices
        ? vertexLabels
        : Array.from({ length: numVertices }, (_, i) => String(i + 1)),
    edgeLabels:
      Array.isArray(edgeLabels) && edgeLabels.length === numEdges
        ? edgeLabels
        : Array.from({ length: numEdges }, (_, i) => `e${i + 1}`),
    meta,
  };
}
