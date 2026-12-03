/**
 * Pure-JS Open Problems & Conjectures Combinatorial Engine
 *
 * Tests any catalog hypergraph, Operations Engine result, uploaded DB, or classic
 * extremal benchmark live against five major conjectures in hypergraph theory:
 *  1. Frankl's Union-Closed Sets Conjecture (1979) + Gilmer (0.01) & 0.38234 bounds
 *  2. Ryser's Conjecture: τ(H) ≤ (r - 1)·ν(H) for r-partite r-uniform hypergraphs
 *  3. Erdős–Lovász Property B & m(k) frontier (Fano m(3)=7, m(4)=23, m(5) open)
 *  4. Erdős–Rado Sunflower (Δ-System) & Chvátal's Conjecture
 *  5. Hypergraph Reconstruction Conjecture: exact vertex-deletion deck {H - v} & twin pairs
 */

import {
  areIsomorphic,
  canonicalSignature,
  createHypergraphRecord,
  normalizeBinaryMatrix,
  reduceMatrixT0,
} from './hypergraphs.js';
import {
  WITNESS_PALETTE,
  getInvariantsForHypergraph,
  solveStrongColoring,
} from './hypergraphInvariants.js';
import { computeUnionClosure } from './hypergraphOps.js';

export const CONJECTURE_TABS = [
  {
    id: 'frankl',
    shortLabel: 'Frankl 1979',
    title: "Frankl's Union-Closed Sets Conjecture (1979)",
    accent: '#fbbf24',
    statement:
      'In every finite union-closed family ℱ ≠ {∅}, some vertex belongs to at least 50% of all hyperedges: max_v d(v)/|ℱ| ≥ 1/2.',
  },
  {
    id: 'ryser',
    shortLabel: 'Ryser',
    title: "Ryser's Conjecture (1967)",
    accent: '#34d399',
    statement:
      'Every r-partite r-uniform hypergraph satisfies τ(H) ≤ (r − 1)·ν(H). Proven for r ≤ 3 (Aharoni 2001); wide open for r ≥ 4.',
  },
  {
    id: 'property-b',
    shortLabel: 'Property B',
    title: 'Erdős–Lovász Property B & m(k) Frontier',
    accent: '#ff2a5f',
    statement:
      'm(k) is the minimum number of edges in a k-uniform hypergraph without a proper 2-coloring (Property B).',
  },
  {
    id: 'sunflower',
    shortLabel: 'Sunflower',
    title: 'Erdős–Rado Sunflower (Δ-System) & Chvátal',
    accent: '#38bdf8',
    statement:
      'A p-sunflower is a family of p hyperedges with identical pairwise intersections (core C) and disjoint petals.',
  },
  {
    id: 'reconstruction',
    shortLabel: 'Reconstruction',
    title: 'Hypergraph Reconstruction Conjecture',
    accent: '#c084fc',
    statement:
      'Unlike Ulam’s graph conjecture, general hypergraphs are NOT reconstructible from their single-vertex deletion deck {H − v}.',
  },
];

export const PROPERTY_B_FRONTIER = [
  { k: 2, mk: '3', extremal: 'Triangle K₃', status: 'Exact (trivial)' },
  { k: 3, mk: '7', extremal: 'Fano Plane F₇', status: 'Exact (classic)' },
  { k: 4, mk: '23', extremal: 'Östergård (2014)', status: 'Exact (computer proof)' },
  { k: 5, mk: '29 ≤ m(5) ≤ 51', extremal: 'Open Frontier', status: 'OPEN PROBLEM' },
];

export const FRANKL_BOUNDS = {
  gilmer2022: 0.01,
  improved2023: 0.38234, // (3 - sqrt(5))/2 ≈ 0.381966, refined by Yu / Cambie to ~0.38234
  target: 0.5,
};

// Classic Extremal Benchmark Presets
const RAW_BENCHMARKS = [
  {
    id: 'bench-fano',
    shortName: 'Fano F₇',
    name: 'Fano Plane F₇ (PG(2,2))',
    tagline: '7V · 7E · 3-Uniform · m(3)=7 · |Aut|=168 · Non-2-Colorable',
    recommendedTab: 'property-b',
    matrix: [
      [1, 1, 1, 0, 0, 0, 0],
      [1, 0, 0, 1, 1, 0, 0],
      [1, 0, 0, 0, 0, 1, 1],
      [0, 1, 0, 1, 0, 1, 0],
      [0, 1, 0, 0, 1, 0, 1],
      [0, 0, 1, 1, 0, 0, 1],
      [0, 0, 1, 0, 1, 1, 0],
    ],
  },
  {
    id: 'bench-k43',
    shortName: 'K₄⁽³⁾',
    name: 'Complete 3-Uniform K₄⁽³⁾',
    tagline: '4V · 4E · 3-Uniform · 2-Colorable · Nerve β₂=1 (S²)',
    recommendedTab: 'reconstruction',
    matrix: [
      [1, 1, 1, 0],
      [1, 1, 0, 1],
      [1, 0, 1, 1],
      [0, 1, 1, 1],
    ],
  },
  {
    id: 'bench-pasch',
    shortName: 'Pasch',
    name: 'Pasch Configuration',
    tagline: '6V · 4E · 3-Partite 3-Uniform Linear · Ryser-Tight τ=2=(3−1)ν',
    recommendedTab: 'ryser',
    matrix: [
      [1, 1, 1, 0, 0, 0],
      [1, 0, 0, 1, 1, 0],
      [0, 1, 0, 1, 0, 1],
      [0, 0, 1, 0, 1, 1],
    ],
  },
  {
    id: 'bench-helly-unbalanced',
    shortName: 'Helly Wheel',
    name: 'Non-Balanced Helly 5-Wheel W₅⁽³⁾',
    tagline: '6V · 5E · Strictly Helly (hub v₆) yet Unbalanced (5-Cycle)',
    recommendedTab: 'sunflower',
    matrix: [
      [1, 1, 0, 0, 0, 1],
      [0, 1, 1, 0, 0, 1],
      [0, 0, 1, 1, 0, 1],
      [0, 0, 0, 1, 1, 1],
      [1, 0, 0, 0, 1, 1],
    ],
  },
  {
    id: 'bench-frankl-cube',
    shortName: 'Frankl Tight',
    name: 'Frankl 3-Atom Union-Closed Family',
    tagline: '3V · 7E · Union-Closed Boolean Lattice 2^[3]\\{∅} (max freq 4/7)',
    recommendedTab: 'frankl',
    matrix: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [1, 1, 0],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
  },
  {
    id: 'bench-k43-plus',
    shortName: 'K₄⁽³⁾ ∪ V',
    name: 'Twin-Deck Companion K₄⁽³⁾ ∪ {V}',
    tagline: '4V · 5E · Non-isomorphic twin of K₄⁽³⁾ with identical deletion deck!',
    recommendedTab: 'reconstruction',
    matrix: [
      [1, 1, 1, 0],
      [1, 1, 0, 1],
      [1, 0, 1, 1],
      [0, 1, 1, 1],
      [1, 1, 1, 1],
    ],
  },
];

export const CONJECTURE_BENCHMARKS = RAW_BENCHMARKS.map((b) => {
  const rec = createHypergraphRecord({
    id: b.id,
    name: b.name,
    matrix: b.matrix,
    source: 'benchmark',
    canonicalize: false,
    meta: {
      shortName: b.shortName,
      tagline: b.tagline,
      recommendedTab: b.recommendedTab,
    },
  });
  return {
    ...b,
    record: rec,
  };
});

const BENCHMARK_BY_ID = new Map(CONJECTURE_BENCHMARKS.map((b) => [b.id, b]));

export function getBenchmarkById(id) {
  return BENCHMARK_BY_ID.get(id) || CONJECTURE_BENCHMARKS[0];
}

// ---------------------------------------------------------------------------
// 1. Frankl's Union-Closed Sets Conjecture (1979)
// ---------------------------------------------------------------------------

export function evaluateFrankl(rawMatrix, { autoClose = true, includeEmptySet = false } = {}) {
  const m = normalizeBinaryMatrix(rawMatrix);
  const closure = autoClose
    ? computeUnionClosure(m, { maxEdges: 128 })
    : { matrix: m, addedCount: 0, alreadyClosed: computeUnionClosure(m, { maxEdges: 128 }).alreadyClosed, truncated: false };

  const closedMatrix = closure.matrix;
  const numEdges = closedMatrix.length;
  const numVerts = numEdges > 0 ? closedMatrix[0].length : 0;
  const denom = numEdges + (includeEmptySet ? 1 : 0);

  if (numEdges === 0 || numVerts === 0) {
    return {
      closedMatrix: [],
      initialEdges: m.length,
      closedEdges: 0,
      addedEdges: 0,
      alreadyClosed: true,
      truncated: false,
      frequencies: [],
      maxFrequency: 0,
      maxFrequencyRatioLabel: '0/0',
      maxVertices: [],
      satisfiesConjecture: true,
      exceedsGilmer: false,
      exceedsImproved: false,
      witness: null,
    };
  }

  const degrees = new Array(numVerts).fill(0);
  for (let i = 0; i < numEdges; i += 1) {
    for (let j = 0; j < numVerts; j += 1) {
      if (closedMatrix[i][j]) degrees[j] += 1;
    }
  }

  const maxDeg = Math.max(...degrees);
  const maxFrequency = denom > 0 ? maxDeg / denom : 0;
  const maxVertices = [];
  for (let j = 0; j < numVerts; j += 1) {
    if (degrees[j] === maxDeg) maxVertices.push(j);
  }

  const frequencies = degrees.map((deg, v) => ({
    vertex: v,
    degree: deg,
    freq: denom > 0 ? deg / denom : 0,
  }));

  return {
    closedMatrix,
    initialEdges: m.length,
    closedEdges: numEdges,
    addedEdges: closure.addedCount,
    alreadyClosed: closure.alreadyClosed,
    truncated: closure.truncated,
    denom,
    frequencies,
    maxDeg,
    maxFrequency: Number(maxFrequency.toFixed(5)),
    maxFrequencyRatioLabel: `${maxDeg}/${denom}`,
    maxVertices,
    satisfiesConjecture: maxFrequency >= FRANKL_BOUNDS.target - 1e-9,
    exceedsGilmer: maxFrequency >= FRANKL_BOUNDS.gilmer2022,
    exceedsImproved: maxFrequency >= FRANKL_BOUNDS.improved2023,
    witness: {
      kind: 'frankl',
      title: `Max Vertex Frequency = ${maxDeg}/${denom} (${(maxFrequency * 100).toFixed(1)}%)`,
      detail: `Abundant vertex witness: { ${maxVertices.map((v) => `v${v + 1}`).join(', ')} } appears in ${maxDeg} of ${denom} sets.`,
      vertexIndices: maxVertices,
      edgeIndices: [],
      dimOthers: false,
      highlightColorHex: 0xfbbf24,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Ryser's Conjecture: τ(H) ≤ (r - 1)·ν(H) for r-partite r-uniform H
// ---------------------------------------------------------------------------

export function evaluateRyser(hgOrMatrix, { witnessMode = 'both' } = {}) {
  const m = Array.isArray(hgOrMatrix) ? normalizeBinaryMatrix(hgOrMatrix) : normalizeBinaryMatrix(hgOrMatrix?.matrix || []);
  const inv = Array.isArray(hgOrMatrix) ? getInvariantsForHypergraph({ matrix: m }) : getInvariantsForHypergraph(hgOrMatrix);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;

  if (numE === 0) {
    return {
      isUniform: true,
      rank: 0,
      isRPartite: true,
      nu: 0,
      tau: 0,
      bound: 0,
      slack: 0,
      isTight: true,
      holds: true,
      hypothesesMet: true,
      statusLabel: 'Vacuous (Empty)',
      explanation: 'Empty hypergraph trivially satisfies τ = 0 ≤ 0.',
      witness: null,
    };
  }

  const sizes = m.map((r) => r.reduce((s, v) => s + v, 0));
  const minRank = Math.min(...sizes);
  const maxRank = Math.max(...sizes);
  const isUniform = minRank === maxRank;
  const r = maxRank;

  // An r-uniform hypergraph is r-partite iff its 2-section chromatic number χ_s(H) <= r
  const strong = solveStrongColoring(m);
  const isRPartite = isUniform && r >= 1 && strong.value <= r;
  const hypothesesMet = isUniform && isRPartite && r >= 2;

  const nu = inv.nu;
  const tau = inv.tau;
  const bound = Math.max(0, (r - 1) * nu);
  const slack = bound - tau;
  const holds = tau <= bound;
  const isTight = hypothesesMet && tau === bound;

  let statusLabel;
  let explanation;
  if (!isUniform) {
    statusLabel = `Non-Uniform (ranks ${minRank}..${maxRank})`;
    explanation = `Ryser requires r-uniform & r-partite H. Using max rank r=${r}, bound (r−1)ν = ${bound} vs τ = ${tau}.`;
  } else if (!isRPartite) {
    statusLabel = `Not ${r}-Partite (χₛ = ${strong.value} > ${r})`;
    explanation = `Hypotheses unmet! Like Fano F₇ (χₛ=7, τ=3 > 2·1), non-${r}-partite hypergraphs can exceed (r−1)ν.`;
  } else if (!holds) {
    statusLabel = `COUNTEREXAMPLE! τ=${tau} > ${bound}`;
    explanation = `Violation of Ryser's Conjecture!`;
  } else if (isTight) {
    statusLabel = `RYSER-TIGHT (τ = ${tau} = (${r}−1)·${nu})`;
    explanation = `Exact extremal equality achieved for ${r}-partite ${r}-uniform hypergraph (slack = 0)!`;
  } else {
    statusLabel = `Verified (slack = +${slack})`;
    explanation = `${r}-partite ${r}-uniform H satisfies τ=${tau} ≤ (${r}−1)·${nu} = ${bound}.`;
  }

  let witness = null;
  if (witnessMode === 'tau') {
    witness = {
      kind: 'ryser-tau',
      title: `Ryser Transversal Witness τ(H) = ${tau}`,
      detail: `Gold hitting-set vertices: { ${inv.transversal.witnessVertices.map((v) => `v${v + 1}`).join(', ')} }`,
      vertexIndices: inv.transversal.witnessVertices,
      edgeIndices: [],
      dimOthers: false,
      highlightColorHex: 0xfbbf24,
    };
  } else if (witnessMode === 'nu') {
    witness = {
      kind: 'ryser-nu',
      title: `Ryser Matching Witness ν(H) = ${nu}`,
      detail: `Disjoint matching edges: { ${inv.matching.witnessEdges.map((e) => `e${e + 1}`).join(', ')} }`,
      vertexIndices: [],
      edgeIndices: inv.matching.witnessEdges,
      dimOthers: true,
      highlightColorHex: 0x34d399,
    };
  } else if (witnessMode === 'partite') {
    const vertexColors = new Map();
    strong.coloring.forEach((c, v) => vertexColors.set(v, WITNESS_PALETTE[c % WITNESS_PALETTE.length]));
    witness = {
      kind: 'ryser-partite',
      title: isRPartite ? `${r}-Partite Vertex Partition (χₛ = ${strong.value})` : `Not ${r}-Partite (Needs χₛ = ${strong.value} colors)`,
      detail: `2-section coloring separates every pair of vertices sharing a hyperedge.`,
      vertexColors,
      dimOthers: false,
    };
  } else {
    witness = {
      kind: 'ryser-both',
      title: `Ryser: τ=${tau} vs (${r}−1)ν=${bound}`,
      detail: `Gold vertices = transversal {${inv.transversal.witnessVertices.map((v) => `v${v + 1}`).join(',')}} · Bright shells = matching {${inv.matching.witnessEdges.map((e) => `e${e + 1}`).join(',')}}.`,
      vertexIndices: inv.transversal.witnessVertices,
      edgeIndices: inv.matching.witnessEdges,
      dimOthers: inv.matching.witnessEdges.length > 0,
      highlightColorHex: 0xfbbf24,
    };
  }

  return {
    isUniform,
    rank: r,
    minRank,
    maxRank,
    isRPartite,
    strongChromatic: strong.value,
    nu,
    tau,
    bound,
    slack,
    isTight,
    holds,
    hypothesesMet,
    statusLabel,
    explanation,
    witness,
  };
}

// ---------------------------------------------------------------------------
// 3. Erdős–Lovász Property B (m(k))
// ---------------------------------------------------------------------------

export function evaluatePropertyB(hgOrMatrix) {
  const m = Array.isArray(hgOrMatrix) ? normalizeBinaryMatrix(hgOrMatrix) : normalizeBinaryMatrix(hgOrMatrix?.matrix || []);
  const inv = Array.isArray(hgOrMatrix) ? getInvariantsForHypergraph({ matrix: m }) : getInvariantsForHypergraph(hgOrMatrix);
  const wc = inv.weakColoring;
  const sizes = m.map((r) => r.reduce((s, v) => s + v, 0));
  const isUniform = sizes.length > 0 && sizes.every((s) => s === sizes[0]);
  const rank = isUniform ? sizes[0] : null;

  const vertexColors = new Map();
  (wc.coloring || []).forEach((c, v) => {
    vertexColors.set(v, WITNESS_PALETTE[c % WITNESS_PALETTE.length]);
  });

  const witness = wc.hasPropertyB
    ? {
        kind: 'property-b-yes',
        title: `Property B Holds (Valid 2-Coloring Found)`,
        detail: `Cyan vs. Crimson vertex 2-coloring leaves zero monochromatic hyperedges!`,
        vertexColors,
        edgeIndices: [],
        dimOthers: false,
      }
    : {
        kind: 'property-b-no',
        title: wc.hasSingletonEdge
          ? `Property B Fails (Singleton Edge |e|=1)`
          : `Non-2-Colorable! Needs χ(H) = ${wc.value} Colors`,
        detail: wc.hasSingletonEdge
          ? `Size-1 edge e${(wc.conflictEdge ?? 0) + 1} cannot contain 2 colors.`
          : `Every 2-coloring forces a monochromatic hyperedge (minimum ${wc.value}-coloring painted on vertices).`,
        vertexColors,
        edgeIndices: wc.conflictEdge !== null && wc.conflictEdge !== undefined ? [wc.conflictEdge] : [],
        dimOthers: false,
        highlightColorHex: 0xff2a5f,
      };

  return {
    hasPropertyB: wc.hasPropertyB,
    hasSingletonEdge: wc.hasSingletonEdge,
    weakChromatic: wc.value,
    isUniform,
    rank,
    numEdges: m.length,
    exact: wc.exact,
    frontier: PROPERTY_B_FRONTIER,
    witness,
  };
}

// ---------------------------------------------------------------------------
// 4. Erdős–Rado Sunflower (Δ-System) & Chvátal's Conjecture
// ---------------------------------------------------------------------------

export function evaluateSunflowerAndChvatal(rawMatrix) {
  const m = normalizeBinaryMatrix(rawMatrix);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;

  if (numE === 0 || numV === 0) {
    return {
      sunflower: { size: 0, petals: [], core: [], exact: true },
      chvatal: { maxStarSize: 0, maxStarVertex: -1, maxIntersectingSize: 0, starIsOptimal: true, exact: true },
      witness: null,
    };
  }

  const masks = m.map((row) => {
    let mask = 0n;
    for (let j = 0; j < numV; j += 1) {
      if (row[j]) mask |= 1n << BigInt(j);
    }
    return mask;
  });

  // --- A. Exact Maximum Sunflower (Δ-System) ---
  // A family F is a sunflower with core C iff ∀ e_i != e_j ∈ F, e_i ∩ e_j === C.
  // Equivalently: for every new edge e added to F, e must contain C AND (e \ C) must be disjoint from union(F \ C)!
  let bestPetals = [0];
  let bestCoreMask = masks[0];
  let sfExact = true;

  // For any pair (i, j), core C = masks[i] & masks[j] is fixed; remaining compatible edges must
  // satisfy (masks[k] & masks[i]) === C and (masks[k] & masks[j]) === C, and their petals (masks[k] & ~C)
  // must be pairwise disjoint! That reduces extending (i, j) to max independent set on petals!
  const MAX_NODES = 15000;
  let nodes = 0;
  let budgetHit = false;
  const testedCorePairs = new Set();

  const edgeCap = Math.min(numE, 26);
  if (numE > 26) sfExact = false;

  for (let i = 0; i < edgeCap && !budgetHit; i += 1) {
    for (let j = i + 1; j < edgeCap && !budgetHit; j += 1) {
      const core = masks[i] & masks[j];
      const petalI = masks[i] & ~core;
      const petalJ = masks[j] & ~core;

      // Candidate pool: all edges k containing `core` whose petal doesn't collide with petalI or petalJ
      const usedPetals = petalI | petalJ;
      const cands = [];
      for (let k = j + 1; k < edgeCap; k += 1) {
        if ((masks[k] & core) !== core) continue;
        const pk = masks[k] & ~core;
        if ((pk & usedPetals) === 0n) {
          cands.push({ idx: k, petal: pk });
        }
      }

      if (2 + cands.length <= bestPetals.length) continue;

      const sig = `${core.toString(16)}:${i}:${j}`;
      if (testedCorePairs.has(sig)) continue;
      testedCorePairs.add(sig);

      const cur = [i, j];
      function extend(startPos, curUsed) {
        if (budgetHit) return;
        nodes += 1;
        if (nodes > MAX_NODES) {
          budgetHit = true;
          sfExact = false;
          return;
        }
        if (cur.length > bestPetals.length) {
          bestPetals = cur.slice();
          bestCoreMask = core;
        }
        if (cur.length + (cands.length - startPos) <= bestPetals.length) return;
        for (let p = startPos; p < cands.length; p += 1) {
          if ((cands[p].petal & curUsed) === 0n) {
            cur.push(cands[p].idx);
            extend(p + 1, curUsed | cands[p].petal);
            cur.pop();
            if (budgetHit) return;
          }
        }
      }

      extend(0, usedPetals);
    }
  }

  const coreVerts = [];
  if (bestPetals.length >= 2) {
    for (let v = 0; v < numV; v += 1) {
      if ((bestCoreMask & (1n << BigInt(v))) !== 0n) coreVerts.push(v);
    }
  }

  // --- B. Chvátal's Conjecture Check (Max Star vs Max Intersecting Subfamily) ---
  let maxStarSize = 0;
  let maxStarVertex = -1;
  for (let v = 0; v < numV; v += 1) {
    let deg = 0;
    for (let e = 0; e < numE; e += 1) {
      if (m[e][v]) deg += 1;
    }
    if (deg > maxStarSize) {
      maxStarSize = deg;
      maxStarVertex = v;
    }
  }

  // Maximum pairwise-intersecting subfamily = maximum clique in edge-intersection graph L(H)
  let maxIntersectingSize = maxStarSize;
  let chvatalExact = numE <= 20;
  if (numE <= 20) {
    const interAdj = new Array(numE).fill(0n);
    for (let a = 0; a < numE; a += 1) {
      for (let b = a + 1; b < numE; b += 1) {
        if ((masks[a] & masks[b]) !== 0n) {
          interAdj[a] |= 1n << BigInt(b);
          interAdj[b] |= 1n << BigInt(a);
        }
      }
    }
    let chNodes = 0;
    function maxClique(curSize, candMask) {
      chNodes += 1;
      if (chNodes > 12000) {
        chvatalExact = false;
        return;
      }
      if (candMask === 0n) {
        if (curSize > maxIntersectingSize) maxIntersectingSize = curSize;
        return;
      }
      // Count remaining bits
      let rem = 0;
      let t = candMask;
      while (t > 0n) {
        t &= t - 1n;
        rem += 1;
      }
      if (curSize + rem <= maxIntersectingSize) return;
      for (let e = 0; e < numE; e += 1) {
        const bit = 1n << BigInt(e);
        if ((candMask & bit) === 0n) continue;
        candMask &= ~bit;
        maxClique(curSize + 1, candMask & interAdj[e]);
      }
    }
    maxClique(0, (1n << BigInt(numE)) - 1n);
  }

  const edgeColors = new Map();
  bestPetals.forEach((edgeIdx, pIdx) => {
    // Distinct luminous petal colors (skip gold so gold stays reserved for core vertices!)
    const petalPalette = [0x00b4ff, 0xff2a5f, 0x34d399, 0xc084fc, 0x22d3ee, 0xf97316, 0xf472b6];
    edgeColors.set(edgeIdx, petalPalette[pIdx % petalPalette.length]);
  });

  const witness = {
    kind: 'sunflower',
    title: `${bestPetals.length}-Sunflower Found · Core |C| = ${coreVerts.length}`,
    detail:
      coreVerts.length > 0
        ? `Gold core C = { ${coreVerts.map((v) => `v${v + 1}`).join(', ')} } · Colored petals = { ${bestPetals.map((e) => `e${e + 1}`).join(', ')} }.`
        : `Empty-core Δ-system (disjoint petals): { ${bestPetals.map((e) => `e${e + 1}`).join(', ')} }.`,
    vertexIndices: coreVerts,
    edgeIndices: bestPetals,
    edgeColors,
    dimOthers: bestPetals.length < numE,
    highlightColorHex: 0xfbbf24,
  };

  return {
    sunflower: {
      size: bestPetals.length,
      petals: bestPetals,
      core: coreVerts,
      exact: sfExact,
    },
    chvatal: {
      maxStarSize,
      maxStarVertex,
      maxIntersectingSize,
      starIsOptimal: maxIntersectingSize <= maxStarSize,
      exact: chvatalExact,
    },
    witness,
  };
}

// ---------------------------------------------------------------------------
// 5. Hypergraph Reconstruction Conjecture: Deletion Deck {H - v} & Twin Pairs
// ---------------------------------------------------------------------------

/**
 * Deletes vertex `colIdx` under either:
 *  - 'weak':   e \ {v} (drops empty edges & deduplicates identical resulting edges)
 *  - 'strong': { e ∈ E : v ∉ e } (induced subhypergraph on V \ {v})
 */
export function deleteVertexCard(rawMatrix, colIdx, { mode = 'weak' } = {}) {
  const m = normalizeBinaryMatrix(rawMatrix);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  if (numE === 0 || numV <= 1 || colIdx < 0 || colIdx >= numV) {
    return [];
  }

  const rows = [];
  const seen = new Set();
  for (let i = 0; i < numE; i += 1) {
    if (mode === 'strong' && m[i][colIdx]) continue;
    const row = [];
    let any = false;
    for (let j = 0; j < numV; j += 1) {
      if (j === colIdx) continue;
      const val = m[i][j];
      row.push(val);
      if (val) any = true;
    }
    if (!any) continue;
    const key = row.join('');
    if (!seen.has(key)) {
      seen.add(key);
      rows.push(row);
    }
  }
  return rows;
}

export function evaluateReconstructionDeck(hgOrMatrix, { mode = 'weak' } = {}) {
  const m = Array.isArray(hgOrMatrix) ? normalizeBinaryMatrix(hgOrMatrix) : normalizeBinaryMatrix(hgOrMatrix?.matrix || []);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const vLabels = hgOrMatrix?.vertexLabels || Array.from({ length: numV }, (_, i) => `v${i + 1}`);

  const cards = [];
  const sigGroups = new Map();

  for (let v = 0; v < numV; v += 1) {
    const rawCardMat = deleteVertexCard(m, v, { mode });
    // Strip empty columns before canonical signature so isolated vertices don't skew card isomorphism
    const cleaned = reduceMatrixT0(rawCardMat, {
      stripEmpty: true,
      dedupeEdges: true,
      collapseTwins: false,
    }).matrix;
    const sig = canonicalSignature(cleaned).signature;
    const rec = createHypergraphRecord({
      id: `deck-minus-v${v + 1}`,
      name: `H − ${vLabels[v] || `v${v + 1}`}`,
      matrix: cleaned,
      source: 'deck',
      canonicalize: cleaned.length <= 3 && (cleaned[0]?.length || 0) <= 7,
    });

    if (!sigGroups.has(sig)) {
      sigGroups.set(sig, []);
    }
    sigGroups.get(sig).push(v);

    cards.push({
      deletedVertex: v,
      deletedLabel: vLabels[v] || `v${v + 1}`,
      record: rec,
      signature: sig,
      numEdges: cleaned.length,
      numVertices: cleaned[0]?.length || 0,
    });
  }

  // Attach orbit multiplicity to each card
  const isoClasses = [...sigGroups.entries()].map(([sig, verts], idx) => ({
    classIndex: idx,
    signature: sig,
    vertices: verts,
    multiplicity: verts.length,
  }));

  cards.forEach((c) => {
    const cls = isoClasses.find((g) => g.signature === c.signature);
    c.classIndex = cls ? cls.classIndex : 0;
    c.multiplicity = cls ? cls.multiplicity : 1;
  });

  const deckMultisetSignature = cards
    .map((c) => c.signature)
    .sort()
    .join('||');

  return {
    mode,
    numVertices: numV,
    cards,
    isoClasses,
    distinctCardTypes: isoClasses.length,
    deckMultisetSignature,
  };
}

export function compareReconstructionDecks(matA, matB, { mode = 'weak' } = {}) {
  const deckA = evaluateReconstructionDeck(matA, { mode });
  const deckB = evaluateReconstructionDeck(matB, { mode });
  const isomorphic = areIsomorphic(matA, matB);
  const identicalDecks = deckA.deckMultisetSignature === deckB.deckMultisetSignature;
  return {
    mode,
    isomorphic,
    identicalDecks,
    isNonReconstructiblePair: !isomorphic && identicalDecks,
    deckA,
    deckB,
  };
}
