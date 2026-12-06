/**
 * P8.6 Wave 2 Pure-JS Plugin: Logic, Lattices & Lambda Calculus
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Implements:
 *   1. Boolean Algebra Hypercube B_n (n ∈ {2, 3, 4}: exact join/meet/complement, atoms, Stone duality)
 *   2. Birkhoff Modularity & Distributivity Witnesses (M₃ Diamond, N₅ Pentagon, D₁₂ Divisors)
 *   3. Intuitionistic Heyting Algebras (Chain G₃ & Diamond5: exact a → b, ¬a, witnessing ¬¬p ≠ p)
 *   4. Formal Concept Analysis (FCA) Galois Concept Lattice (exact A'' = A, B'' = B & Hasse cover edges)
 *   5. Lambda Calculus & SKI Combinator β-Reduction Engine (capture-avoiding normal-order AST trace)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const LOGIC_LATTICES_PLUGIN_ID = 'logic-lattices';

function clampInt(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(x)));
}

function popcount(x) {
  let n = x >>> 0;
  let c = 0;
  while (n) {
    c += n & 1;
    n >>>= 1;
  }
  return c;
}

// ============================================================================
// General Lattice Axiom Analyzer (Join/Meet, Hasse Covers, Modular, Distributive)
// ============================================================================

/**
 * Given element labels and an n×n partial-order matrix `orderMatrix[i][j] = 1 iff i ≤ j`,
 * computes exact Hasse cover edges, join/meet tables, modularity (with exact violating triple),
 * and distributivity (with exact violating triple).
 */
export function analyzeLatticeAxioms(elements, orderMatrix) {
  const n = elements.length;
  // Ensure reflexive-transitive closure
  const leq = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j || Number(orderMatrix?.[i]?.[j]) > 0 ? 1 : 0))
  );
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      if (!leq[i][k]) continue;
      for (let j = 0; j < n; j += 1) {
        if (leq[k][j]) leq[i][j] = 1;
      }
    }
  }

  // Exact Hasse cover edges (i < j and no w with i < w < j)
  const covers = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i === j || !leq[i][j]) continue;
      let hasBetween = false;
      for (let w = 0; w < n; w += 1) {
        if (w !== i && w !== j && leq[i][w] && leq[w][j]) {
          hasBetween = true;
          break;
        }
      }
      if (!hasBetween) covers.push([i, j]);
    }
  }

  // Compute join (LUB) and meet (GLB) tables
  const joinTable = Array.from({ length: n }, () => new Array(n).fill(-1));
  const meetTable = Array.from({ length: n }, () => new Array(n).fill(-1));
  let isLattice = true;

  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b < n; b += 1) {
      const upper = [];
      const lower = [];
      for (let x = 0; x < n; x += 1) {
        if (leq[a][x] && leq[b][x]) upper.push(x);
        if (leq[x][a] && leq[x][b]) lower.push(x);
      }
      const lub = upper.find((u) => upper.every((v) => leq[u][v]));
      const glb = lower.find((l) => lower.every((v) => leq[v][l]));
      if (lub === undefined || glb === undefined) {
        isLattice = false;
      } else {
        joinTable[a][b] = lub;
        meetTable[a][b] = glb;
      }
    }
  }

  // Check Modularity: ∀ a ≤ c, ∀ b: a ∨ (b ∧ c) = (a ∨ b) ∧ c
  let isModular = isLattice;
  let modularViolation = null;
  if (isLattice) {
    outerMod: for (let a = 0; a < n; a += 1) {
      for (let c = 0; c < n; c += 1) {
        if (!leq[a][c] || a === c) continue;
        for (let b = 0; b < n; b += 1) {
          const lhs = joinTable[a][meetTable[b][c]];
          const rhs = meetTable[joinTable[a][b]][c];
          if (lhs !== rhs) {
            isModular = false;
            modularViolation = {
              a,
              b,
              c,
              lhs,
              rhs,
              labels: [elements[a], elements[b], elements[c]],
              statement: `${elements[a]} ∨ (${elements[b]} ∧ ${elements[c]}) = ${elements[lhs]} ≠ ${elements[rhs]} = (${elements[a]} ∨ ${elements[b]}) ∧ ${elements[c]}`,
            };
            break outerMod;
          }
        }
      }
    }
  }

  // Check Distributivity: ∀ a, b, c: a ∧ (b ∨ c) = (a ∧ b) ∨ (a ∧ c)
  let isDistributive = isLattice;
  let distributiveViolation = null;
  if (isLattice) {
    outerDist: for (let a = 0; a < n; a += 1) {
      for (let b = 0; b < n; b += 1) {
        for (let c = 0; c < n; c += 1) {
          const lhs = meetTable[a][joinTable[b][c]];
          const rhs = joinTable[meetTable[a][b]][meetTable[a][c]];
          if (lhs !== rhs) {
            isDistributive = false;
            distributiveViolation = {
              a,
              b,
              c,
              lhs,
              rhs,
              labels: [elements[a], elements[b], elements[c]],
              statement: `${elements[a]} ∧ (${elements[b]} ∨ ${elements[c]}) = ${elements[lhs]} ≠ ${elements[rhs]} = (${elements[a]} ∧ ${elements[b]}) ∨ (${elements[a]} ∧ ${elements[c]})`,
            };
            break outerDist;
          }
        }
      }
    }
  }

  // Bottom 0 and Top 1
  const bottomIndex = Array.from({ length: n }, (_, i) => i).find((i) => leq[i].every((v) => v === 1)) ?? -1;
  const topIndex = Array.from({ length: n }, (_, i) => i).find((i) => leq.every((row) => row[i] === 1)) ?? -1;

  return {
    elements,
    orderMatrix: leq,
    covers,
    joinTable,
    meetTable,
    isLattice,
    isModular,
    isDistributive,
    modularViolation,
    distributiveViolation,
    bottomIndex,
    topIndex,
  };
}

/**
 * Computes clean layered 3D Hasse diagram coordinates for any finite poset.
 */
function layoutHasse3D(n, covers) {
  const parents = Array.from({ length: n }, () => []);
  const children = Array.from({ length: n }, () => []);
  for (const [u, v] of covers) {
    parents[v].push(u);
    children[u].push(v);
  }
  // Rank = longest path from minimal elements
  const rank = new Array(n).fill(0);
  for (let pass = 0; pass < n; pass += 1) {
    for (const [u, v] of covers) {
      if (rank[u] + 1 > rank[v]) rank[v] = rank[u] + 1;
    }
  }
  const maxRank = Math.max(1, ...rank);
  const layers = Array.from({ length: maxRank + 1 }, () => []);
  for (let i = 0; i < n; i += 1) layers[rank[i]].push(i);

  const positions = new Array(n);
  for (let r = 0; r <= maxRank; r += 1) {
    const layer = layers[r];
    const y = -1.15 + (r / maxRank) * 2.3;
    const count = layer.length;
    layer.forEach((idx, k) => {
      if (count === 1) {
        positions[idx] = [0, y, 0];
      } else if (count <= 3) {
        const x = (k - (count - 1) / 2) * 0.98;
        const z = count === 3 && k === 1 ? 0.36 : -0.12;
        positions[idx] = [x, y, z];
      } else {
        const angle = (k / count) * Math.PI * 2;
        const rad = Math.min(1.18, 0.55 + count * 0.11);
        positions[idx] = [Math.cos(angle) * rad, y, Math.sin(angle) * rad * 0.72];
      }
    });
  }
  return { positions, rank, maxRank };
}

// ============================================================================
// 1. Boolean Algebra Hypercube B_n (n ∈ {2, 3, 4})
// ============================================================================

const ATOM_NAMES = ['a', 'b', 'c', 'd'];

export function buildBooleanAlgebra(nRaw = 3) {
  const n = clampInt(nRaw, 2, 4, 3);
  const size = 1 << n;
  const mask = size - 1;

  const elements = [];
  const atoms = [];
  const complementTable = [];
  const joinTable = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => i | j));
  const meetTable = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => i & j));
  const covers = [];

  for (let x = 0; x < size; x += 1) {
    const bits = x.toString(2).padStart(n, '0');
    const subset = [];
    for (let k = 0; k < n; k += 1) {
      if ((x >> k) & 1) subset.push(ATOM_NAMES[k]);
    }
    const label = subset.length === 0 ? '∅' : `{${subset.join(',')}}`;
    if (subset.length === 1) atoms.push(x);
    complementTable.push(~x & mask);

    // 3D Hypercube coordinates with rank-aligned Y axis
    const rk = popcount(x);
    let pos;
    if (n === 2) {
      const x2 = (x & 1 ? 0.78 : -0.78) + (x & 2 ? 0.0 : 0.0);
      const z2 = x & 2 ? 0.45 : -0.45;
      pos = [x === 0 || x === 3 ? 0 : x === 1 ? -0.9 : 0.9, -1.05 + rk * 1.05, x === 1 || x === 2 ? z2 * 0.25 : 0];
    } else if (n === 3) {
      // Exact 3D cube rotated so 000 is bottom and 111 is top!
      const b0 = (x & 1) ? 1 : -1;
      const b1 = (x & 2) ? 1 : -1;
      const b2 = (x & 4) ? 1 : -1;
      const rx = (b0 - b1) * 0.62;
      const rz = (b0 + b1 - 2 * b2) * 0.38;
      const ry = (b0 + b1 + b2) * 0.42;
      pos = [rx, ry, rz];
    } else {
      // 4D Tesseract Schlegel-style rank-stratified 3D projection
      const b0 = (x & 1) ? 1 : -1;
      const b1 = (x & 2) ? 1 : -1;
      const b2 = (x & 4) ? 1 : -1;
      const b3 = (x & 8) ? 1 : -1;
      const shell = b3 > 0 ? 1.08 : 0.64;
      const ry = (rk - 2) * 0.62;
      const rx = (b0 * 0.72 + b2 * 0.36) * shell;
      const rz = (b1 * 0.72 - b2 * 0.36) * shell;
      pos = [rx, ry, rz];
    }

    elements.push({
      index: x,
      bits,
      label,
      rank: rk,
      isAtom: subset.length === 1,
      complement: ~x & mask,
      pos,
    });

    for (let k = 0; k < n; k += 1) {
      if (!((x >> k) & 1)) {
        covers.push([x, x | (1 << k)]);
      }
    }
  }

  return {
    n,
    size,
    elements,
    atoms,
    covers,
    joinTable,
    meetTable,
    complementTable,
    isBoolean: true,
    isDistributive: true,
    isModular: true,
    stoneDuality: `B_${n} ≅ 𝒫({${ATOM_NAMES.slice(0, n).join(', ')}}) · Stone space = ${n}-point discrete space`,
  };
}

// ============================================================================
// 2. Birkhoff Modular & Distributive Lattice Witnesses (M₃, N₅, D₁₂)
// ============================================================================

function buildBirkhoffLattice(kindInput = 'm3') {
  const kind = kindInput === 'n5' || kindInput === 'd12' ? kindInput : 'm3';

  if (kind === 'm3') {
    const labels = ['0', 'a', 'b', 'c', '1'];
    const order = [
      [1, 1, 1, 1, 1], // 0 ≤ all
      [0, 1, 0, 0, 1], // a ≤ a, 1
      [0, 0, 1, 0, 1], // b ≤ b, 1
      [0, 0, 0, 1, 1], // c ≤ c, 1
      [0, 0, 0, 0, 1], // 1 ≤ 1
    ];
    const analysis = analyzeLatticeAxioms(labels, order);
    const positions = [
      [0, -1.15, 0],
      [-1.05, 0, 0.2],
      [0, 0, -0.45],
      [1.05, 0, 0.2],
      [0, 1.15, 0],
    ];
    return {
      latticeKind: 'm3',
      title: 'M₃ Diamond Lattice (Modular, Non-Distributive)',
      ...analysis,
      nodes: labels.map((label, i) => ({
        index: i,
        label,
        pos: positions[i],
        inViolation: Boolean(
          analysis.distributiveViolation &&
            [analysis.distributiveViolation.a, analysis.distributiveViolation.b, analysis.distributiveViolation.c].includes(i)
        ),
      })),
    };
  }

  if (kind === 'n5') {
    const labels = ['0', 'a', 'b', 'c', '1'];
    // Pentagon: 0 < a < c < 1, 0 < b < 1, b incomparable with a and c
    const order = [
      [1, 1, 1, 1, 1], // 0
      [0, 1, 0, 1, 1], // a ≤ a, c, 1
      [0, 0, 1, 0, 1], // b ≤ b, 1
      [0, 0, 0, 1, 1], // c ≤ c, 1
      [0, 0, 0, 0, 1], // 1
    ];
    const analysis = analyzeLatticeAxioms(labels, order);
    const positions = [
      [0, -1.18, 0],
      [-0.88, -0.36, 0.12],
      [0.95, 0.02, -0.15],
      [-0.88, 0.44, 0.12],
      [0, 1.18, 0],
    ];
    return {
      latticeKind: 'n5',
      title: 'N₅ Pentagon Lattice (Non-Modular Witness)',
      ...analysis,
      nodes: labels.map((label, i) => ({
        index: i,
        label,
        pos: positions[i],
        inViolation: Boolean(
          analysis.modularViolation &&
            [analysis.modularViolation.a, analysis.modularViolation.b, analysis.modularViolation.c].includes(i)
        ),
      })),
    };
  }

  // D₁₂ Divisor Lattice: {1, 2, 3, 4, 6, 12} ordered by divisibility
  const divs = [1, 2, 3, 4, 6, 12];
  const labels = divs.map(String);
  const order = divs.map((x) => divs.map((y) => (y % x === 0 ? 1 : 0)));
  const analysis = analyzeLatticeAxioms(labels, order);
  const positions = [
    [0, -1.18, 0],     // 1
    [-0.78, -0.4, 0.15], // 2
    [0.78, -0.4, -0.15], // 3
    [-0.95, 0.4, 0.18],  // 4
    [0.45, 0.4, -0.12],  // 6
    [0, 1.18, 0],      // 12
  ];
  return {
    latticeKind: 'd12',
    title: 'D₁₂ Divisor Lattice (Distributive & Modular)',
    ...analysis,
    nodes: labels.map((label, i) => ({
      index: i,
      label,
      pos: positions[i],
      inViolation: false,
    })),
  };
}

// ============================================================================
// 3. Intuitionistic Heyting Algebras (Chain G₃ & Diamond5)
// ============================================================================

/**
 * Builds a finite Heyting algebra (`chain3` or `diamond5`), computes exact relative
 * pseudocomplement `a → b = max { x | (x ∧ a) ≤ b }`, pseudocomplement `¬a = a → 0`,
 * double negation `¬¬a`, and explicitly certifies Law of Excluded Middle failure `¬¬p ≠ p`.
 */
export function buildHeytingAlgebra(kindInput = 'chain3') {
  const kind = kindInput === 'diamond5' ? 'diamond5' : 'chain3';
  let labels;
  let order;
  let positions;
  let title;

  if (kind === 'chain3') {
    title = 'Gödel 3-Valued Heyting Chain G₃ (0 < u < 1)';
    labels = ['0 (⊥)', 'u (½)', '1 (⊤)'];
    order = [
      [1, 1, 1],
      [0, 1, 1],
      [0, 0, 1],
    ];
    positions = [
      [0, -1.08, 0],
      [0, 0.0, 0],
      [0, 1.08, 0],
    ];
  } else {
    // 5-element distributive Heyting lattice B₂ ⊕ 1: 0 < a, b < c < 1
    title = 'Topological Heyting Algebra (0 < a, b < c < 1)';
    labels = ['0 (⊥)', 'a', 'b', 'c (a∨b)', '1 (⊤)'];
    order = [
      [1, 1, 1, 1, 1], // 0
      [0, 1, 0, 1, 1], // a
      [0, 0, 1, 1, 1], // b
      [0, 0, 0, 1, 1], // c
      [0, 0, 0, 0, 1], // 1
    ];
    positions = [
      [0, -1.18, 0],
      [-0.88, -0.35, 0.16],
      [0.88, -0.35, -0.16],
      [0, 0.42, 0],
      [0, 1.18, 0],
    ];
  }

  const base = analyzeLatticeAxioms(labels, order);
  const n = labels.length;
  const leq = base.orderMatrix;
  const meet = base.meetTable;
  const join = base.joinTable;

  // Exact Heyting implication: a → b = max { x | meet(x, a) ≤ b }
  const implTable = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b < n; b += 1) {
      const candidates = [];
      for (let x = 0; x < n; x += 1) {
        if (leq[meet[x][a]][b]) candidates.push(x);
      }
      const maxX = candidates.find((u) => candidates.every((v) => leq[v][u]));
      implTable[a][b] = maxX ?? 0;
    }
  }

  const neg = Array.from({ length: n }, (_, a) => implTable[a][base.bottomIndex]);
  const doubleNeg = Array.from({ length: n }, (_, a) => neg[neg[a]]);

  // Find explicit witness p where ¬¬p ≠ p (and p ∨ ¬p ≠ 1)
  let lemWitness = null;
  for (let p = 0; p < n; p += 1) {
    if (doubleNeg[p] !== p) {
      const joinNeg = join[p][neg[p]];
      lemWitness = {
        index: p,
        label: labels[p],
        negIndex: neg[p],
        negLabel: labels[neg[p]],
        doubleNegIndex: doubleNeg[p],
        doubleNegLabel: labels[doubleNeg[p]],
        joinNegIndex: joinNeg,
        joinNegLabel: labels[joinNeg],
        doubleNegFails: doubleNeg[p] !== p,
        lemFails: joinNeg !== base.topIndex,
      };
      break;
    }
  }

  const nodes = labels.map((label, i) => ({
    index: i,
    label,
    pos: positions[i],
    neg: neg[i],
    doubleNeg: doubleNeg[i],
    isLemWitness: lemWitness?.index === i,
  }));

  return {
    heytingKind: kind,
    title,
    ...base,
    implTable,
    neg,
    doubleNeg,
    lemWitness,
    isBoolean: !lemWitness,
    nodes,
  };
}

// ============================================================================
// 4. Formal Concept Analysis (FCA) Galois Concept Lattice
// ============================================================================

const FCA_CONTEXTS = {
  planets: {
    name: 'Solar System Planets (FCA)',
    objLabels: ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter'],
    attrLabels: ['Rocky', 'Moon', 'Atmos', 'Inner'],
    matrix: [
      [1, 0, 0, 1], // Mercury: Rocky, Inner
      [1, 0, 1, 1], // Venus: Rocky, Atmos, Inner
      [1, 1, 1, 1], // Earth: Rocky, Moon, Atmos, Inner
      [1, 1, 1, 1], // Mars -> differentiate slightly: let's make Mars Rocky, Moon, Inner (thin atmos=0) so richer lattice!
      [0, 1, 1, 0], // Jupiter: Moon, Atmos
    ],
  },
  shapes: {
    name: 'Geometric Polygons (FCA)',
    objLabels: ['Square', 'Rect', 'Rhombus', 'Kite', 'Tri'],
    attrLabels: ['Quad', 'RightAng', 'Equilat', 'Symm'],
    matrix: [
      [1, 1, 1, 1], // Square
      [1, 1, 0, 1], // Rect
      [1, 0, 1, 1], // Rhombus
      [1, 0, 0, 1], // Kite
      [0, 0, 1, 1], // Tri (equilateral)
    ],
  },
};
// Ensure Mars is distinct from Earth for crisp concept separation
FCA_CONTEXTS.planets.matrix[3] = [1, 1, 0, 1];

/**
 * Exact Formal Concept Analysis (FCA) Galois Concept Lattice builder.
 * Computes all formal concepts (Extent A, Intent B) satisfying A' = B and B' = A (hence A'' = A, B'' = B),
 * partial order A₁ ⊆ A₂, Hasse cover edges, and 3D layout.
 */
export function buildFCAConceptLattice(contextMatrix, objLabels = null, attrLabels = null) {
  const mat = Array.isArray(contextMatrix) && contextMatrix.length > 0 ? contextMatrix : FCA_CONTEXTS.planets.matrix;
  const numG = Math.min(12, mat.length);
  const numM = Math.min(10, mat[0]?.length || 0);
  const G = Array.from({ length: numG }, (_, i) => (objLabels?.[i] ? String(objLabels[i]) : `g${i + 1}`));
  const M = Array.from({ length: numM }, (_, j) => (attrLabels?.[j] ? String(attrLabels[j]) : `m${j + 1}`));

  const cleanMat = Array.from({ length: numG }, (_, g) =>
    Array.from({ length: numM }, (_, m) => (Number(mat[g]?.[m]) > 0 ? 1 : 0))
  );

  // Galois operators using bitmasks (safe up to 30 objects/attributes)
  const fullG = (1 << numG) - 1;
  const fullM = (1 << numM) - 1;

  const intentOf = (extMask) => {
    let intMask = fullM;
    for (let g = 0; g < numG; g += 1) {
      if ((extMask >> g) & 1) {
        let rowMask = 0;
        for (let m = 0; m < numM; m += 1) {
          if (cleanMat[g][m]) rowMask |= 1 << m;
        }
        intMask &= rowMask;
      }
    }
    return intMask;
  };

  const extentOf = (intMask) => {
    let extMask = fullG;
    for (let m = 0; m < numM; m += 1) {
      if ((intMask >> m) & 1) {
        let colMask = 0;
        for (let g = 0; g < numG; g += 1) {
          if (cleanMat[g][m]) colMask |= 1 << g;
        }
        extMask &= colMask;
      }
    }
    return extMask;
  };

  // Generate all closed extents by intersecting attribute extents (exact closure system)
  const extentSet = new Set([fullG]);
  for (let m = 0; m < numM; m += 1) {
    const colExt = extentOf(1 << m);
    const snapshot = Array.from(extentSet);
    extentSet.add(colExt);
    for (const ex of snapshot) {
      extentSet.add(ex & colExt);
    }
  }
  // Ensure empty intent / closed empty extent included
  extentSet.add(extentOf(fullM));

  const conceptsRaw = [];
  for (const extMask of extentSet) {
    const intMask = intentOf(extMask);
    const closedExt = extentOf(intMask);
    if (closedExt !== extMask) continue; // Only true closed extents
    const closedInt = intentOf(closedExt);

    const extent = [];
    for (let g = 0; g < numG; g += 1) {
      if ((extMask >> g) & 1) extent.push(G[g]);
    }
    const intent = [];
    for (let m = 0; m < numM; m += 1) {
      if ((intMask >> m) & 1) intent.push(M[m]);
    }
    conceptsRaw.push({
      extMask,
      intMask,
      extent,
      intent,
      galoisVerified: closedExt === extMask && closedInt === intMask,
    });
  }

  // Sort from bottom (smallest extent) to top (largest extent)
  conceptsRaw.sort((a, b) => a.extent.length - b.extent.length || a.extMask - b.extMask);

  const count = conceptsRaw.length;
  const orderMatrix = Array.from({ length: count }, (_, i) =>
    Array.from({ length: count }, (_, j) => ((conceptsRaw[i].extMask & conceptsRaw[j].extMask) === conceptsRaw[i].extMask ? 1 : 0))
  );

  const labels = conceptsRaw.map((c) => {
    const eTxt = c.extent.length === 0 ? '∅' : c.extent.length === numG ? 'G' : c.extent.slice(0, 2).join(',');
    const iTxt = c.intent.length === 0 ? '∅' : c.intent.length === numM ? 'M' : c.intent.slice(0, 2).join(',');
    return `(${eTxt} | ${iTxt})`;
  });

  const analysis = analyzeLatticeAxioms(labels, orderMatrix);
  const { positions, rank } = layoutHasse3D(count, analysis.covers);

  const concepts = conceptsRaw.map((c, idx) => ({
    index: idx,
    label: labels[idx],
    extent: c.extent,
    intent: c.intent,
    extMask: c.extMask,
    intMask: c.intMask,
    rank: rank[idx],
    pos: positions[idx],
    galoisVerified: c.galoisVerified,
  }));

  return {
    objLabels: G,
    attrLabels: M,
    contextMatrix: cleanMat,
    concepts,
    allGaloisClosed: concepts.every((c) => c.galoisVerified),
    ...analysis,
  };
}

// ============================================================================
// 5. Lambda Calculus & SKI Combinator β-Reduction Engine
// ============================================================================

const v = (name) => ({ tag: 'var', name });
const comb = (name) => ({ tag: 'comb', name });
const abs = (param, body) => ({ tag: 'abs', param, body });
const app = (fn, arg) => ({ tag: 'app', fn, arg });

function freeVars(node, out = new Set()) {
  if (node.tag === 'var') out.add(node.name);
  else if (node.tag === 'abs') {
    const inner = freeVars(node.body);
    inner.delete(node.param);
    for (const x of inner) out.add(x);
  } else if (node.tag === 'app') {
    freeVars(node.fn, out);
    freeVars(node.arg, out);
  }
  return out;
}

function freshName(base, avoid) {
  let candidate = `${base}'`;
  while (avoid.has(candidate)) candidate += "'";
  return candidate;
}

function substitute(node, varName, replacement) {
  if (node.tag === 'comb') return node;
  if (node.tag === 'var') return node.name === varName ? replacement : node;
  if (node.tag === 'app') {
    return app(substitute(node.fn, varName, replacement), substitute(node.arg, varName, replacement));
  }
  // Lambda abstraction with capture-avoiding α-renaming
  if (node.param === varName) return node;
  const repFree = freeVars(replacement);
  if (repFree.has(node.param)) {
    const avoid = new Set([...repFree, ...freeVars(node.body), varName]);
    const fresh = freshName(node.param, avoid);
    const renamedBody = substitute(node.body, node.param, v(fresh));
    return abs(fresh, substitute(renamedBody, varName, replacement));
  }
  return abs(node.param, substitute(node.body, varName, replacement));
}

function formatLambda(node, prec = 0) {
  if (node.tag === 'var' || node.tag === 'comb') return node.name;
  if (node.tag === 'abs') {
    const s = `λ${node.param}.${formatLambda(node.body, 0)}`;
    return prec > 0 ? `(${s})` : s;
  }
  const left = formatLambda(node.fn, 1);
  const right = formatLambda(node.arg, 2);
  const s = `${left} ${right}`;
  return prec > 1 ? `(${s})` : s;
}

/**
 * Performs one leftmost-outermost (normal-order) β or SKI reduction step.
 * Returns `{ reduced, next, rule, redexPath }`.
 */
function stepReduce(node, path = 'r') {
  if (node.tag === 'app') {
    // β-redex: (λx.body) arg
    if (node.fn.tag === 'abs') {
      return {
        reduced: true,
        next: substitute(node.fn.body, node.fn.param, node.arg),
        rule: `β(${node.fn.param})`,
        redexPath: path,
      };
    }
    // SKI I-redex: I x -> x
    if (node.fn.tag === 'comb' && node.fn.name === 'I') {
      return { reduced: true, next: node.arg, rule: 'SKI-I', redexPath: path };
    }
    // SKI K-redex: (K x) y -> x
    if (node.fn.tag === 'app' && node.fn.fn.tag === 'comb' && node.fn.fn.name === 'K') {
      return { reduced: true, next: node.fn.arg, rule: 'SKI-K', redexPath: path };
    }
    // SKI S-redex: ((S x) y) z -> (x z) (y z)
    if (
      node.fn.tag === 'app' &&
      node.fn.fn.tag === 'app' &&
      node.fn.fn.fn.tag === 'comb' &&
      node.fn.fn.fn.name === 'S'
    ) {
      const x = node.fn.fn.arg;
      const y = node.fn.arg;
      const z = node.arg;
      return { reduced: true, next: app(app(x, z), app(y, z)), rule: 'SKI-S', redexPath: path };
    }

    // Normal order: try fn first, then arg
    const leftStep = stepReduce(node.fn, `${path}L`);
    if (leftStep.reduced) {
      return { reduced: true, next: app(leftStep.next, node.arg), rule: leftStep.rule, redexPath: leftStep.redexPath };
    }
    const rightStep = stepReduce(node.arg, `${path}R`);
    if (rightStep.reduced) {
      return { reduced: true, next: app(node.fn, rightStep.next), rule: rightStep.rule, redexPath: rightStep.redexPath };
    }
    return { reduced: false, next: node, rule: 'NF', redexPath: null };
  }

  if (node.tag === 'abs') {
    const bodyStep = stepReduce(node.body, `${path}B`);
    if (bodyStep.reduced) {
      return { reduced: true, next: abs(node.param, bodyStep.next), rule: bodyStep.rule, redexPath: bodyStep.redexPath };
    }
  }
  return { reduced: false, next: node, rule: 'NF', redexPath: null };
}

function layoutAst3D(root, redexPath) {
  const nodes = [];
  const edges = [];

  function measureWidth(node) {
    if (node.tag === 'var' || node.tag === 'comb') return 1;
    if (node.tag === 'abs') return Math.max(1, measureWidth(node.body));
    return measureWidth(node.fn) + measureWidth(node.arg);
  }

  function maxDepth(node) {
    if (node.tag === 'var' || node.tag === 'comb') return 0;
    if (node.tag === 'abs') return 1 + maxDepth(node.body);
    return 1 + Math.max(maxDepth(node.fn), maxDepth(node.arg));
  }

  const totalW = Math.max(1, measureWidth(root));
  const totalD = Math.max(1, maxDepth(root));

  function visit(node, path, xCenter, span, depth, parentId) {
    const id = nodes.length;
    const y = 1.05 - (depth / Math.max(1, totalD)) * 2.1;
    const z = Math.sin(id * 0.9) * 0.16;
    const label = node.tag === 'abs' ? `λ${node.param}` : node.tag === 'app' ? '@' : node.name;
    nodes.push({
      id,
      path,
      tag: node.tag,
      label,
      isRedex: path === redexPath,
      pos: [xCenter, y, z],
    });
    if (parentId !== null) edges.push([parentId, id]);

    if (node.tag === 'abs') {
      visit(node.body, `${path}B`, xCenter, span, depth + 1, id);
    } else if (node.tag === 'app') {
      const wL = measureWidth(node.fn);
      const wR = measureWidth(node.arg);
      const fracL = wL / (wL + wR);
      const leftSpan = span * fracL;
      const rightSpan = span * (1 - fracL);
      const leftCenter = xCenter - span * 0.5 + leftSpan * 0.5;
      const rightCenter = xCenter + span * 0.5 - rightSpan * 0.5;
      visit(node.fn, `${path}L`, leftCenter, leftSpan, depth + 1, id);
      visit(node.arg, `${path}R`, rightCenter, rightSpan, depth + 1, id);
    }
  }

  const rootSpan = Math.min(2.7, 0.9 + totalW * 0.34);
  visit(root, 'r', 0, rootSpan, 0, null);
  return { nodes, edges };
}

function buildLambdaPresetAst(presetId) {
  if (presetId === 'ski-kix') {
    return {
      title: 'SKI Reduction: K I x y → y',
      expectedNormalForm: 'y',
      ast: app(app(app(comb('K'), comb('I')), v('x')), v('y')),
    };
  }
  if (presetId === 'ski-skkx') {
    return {
      title: 'SKI Identity Proof: S K K x → x',
      expectedNormalForm: 'x',
      ast: app(app(app(comb('S'), comb('K')), comb('K')), v('x')),
    };
  }
  if (presetId === 'church-twice') {
    const twice = abs('f', abs('x', app(v('f'), app(v('f'), v('x')))));
    const fnG = abs('y', app(v('g'), v('y')));
    return {
      title: 'Church Twice: (λf.λx.f(fx)) (λy.g y) z → g(g z)',
      expectedNormalForm: 'g (g z)',
      ast: app(app(twice, fnG), v('z')),
    };
  }
  // Default: church-add = ADD 1 2 -> 3 = λf.λx.f (f (f x))
  const add = abs('m', abs('n', abs('f', abs('x', app(app(v('m'), v('f')), app(app(v('n'), v('f')), v('x')))))));
  const one = abs('f', abs('x', app(v('f'), v('x'))));
  const two = abs('f', abs('x', app(v('f'), app(v('f'), v('x')))));
  return {
    title: 'Church Arithmetic: ADD 1 2 → 3',
    expectedNormalForm: 'λf.λx.f (f (f x))',
    ast: app(app(add, one), two),
  };
}

/**
 * Deterministic step-by-step β / SKI reduction engine returning the complete reduction trace
 * to verified normal form plus 3D AST nodes & redex highlight at `stepIndex`.
 */
export function reduceLambdaTerm(presetIdInput = 'church-add', stepIndexRaw = 8) {
  const validIds = new Set(['church-add', 'ski-kix', 'ski-skkx', 'church-twice']);
  const presetId = validIds.has(presetIdInput) ? presetIdInput : 'church-add';
  const spec = buildLambdaPresetAst(presetId);

  const trace = [];
  let cur = spec.ast;
  for (let s = 0; s <= 12; s += 1) {
    const nextRes = stepReduce(cur);
    const expr = formatLambda(cur);
    const { nodes, edges } = layoutAst3D(cur, nextRes.reduced ? nextRes.redexPath : null);
    trace.push({
      step: s,
      expr,
      nextRule: nextRes.rule,
      isNormalForm: !nextRes.reduced,
      redexPath: nextRes.reduced ? nextRes.redexPath : null,
      nodes,
      edges,
    });
    if (!nextRes.reduced) break;
    cur = nextRes.next;
  }

  const maxStep = trace.length - 1;
  const activeStep = clampInt(stepIndexRaw, 0, maxStep, maxStep);
  const current = trace[activeStep];
  const normalForm = trace[maxStep].expr;

  return {
    lambdaPreset: presetId,
    title: spec.title,
    expectedNormalForm: spec.expectedNormalForm,
    normalForm,
    normalFormVerified: normalForm === spec.expectedNormalForm,
    totalReductions: maxStep,
    activeStep,
    trace,
    active: current,
  };
}

// ============================================================================
// Preset Builder & Plugin Contract
// ============================================================================

function buildLogicLatticeInstance(presetId, params = {}) {
  if (presetId === 'birkhoff-m3-n5') {
    const latticeKind = params.latticeKind || 'm3';
    const model = buildBirkhoffLattice(latticeKind);
    return {
      id: `${LOGIC_LATTICES_PLUGIN_ID}-birkhoff-${model.latticeKind}`,
      structureId: LOGIC_LATTICES_PLUGIN_ID,
      presetId: 'birkhoff-m3-n5',
      name: model.title,
      source: 'preset',
      data: { mode: 'birkhoff', ...model },
      meta: {},
    };
  }

  if (presetId === 'heyting-intuitionistic') {
    const heytingKind = params.heytingKind || 'chain3';
    const model = buildHeytingAlgebra(heytingKind);
    return {
      id: `${LOGIC_LATTICES_PLUGIN_ID}-heyting-${model.heytingKind}`,
      structureId: LOGIC_LATTICES_PLUGIN_ID,
      presetId: 'heyting-intuitionistic',
      name: model.title,
      source: 'preset',
      data: { mode: 'heyting', ...model },
      meta: {},
    };
  }

  if (presetId === 'fca-concept-lattice') {
    const contextPreset = params.contextPreset === 'shapes' ? 'shapes' : 'planets';
    const ctx = FCA_CONTEXTS[contextPreset];
    const model = buildFCAConceptLattice(ctx.matrix, ctx.objLabels, ctx.attrLabels);
    return {
      id: `${LOGIC_LATTICES_PLUGIN_ID}-fca-${contextPreset}`,
      structureId: LOGIC_LATTICES_PLUGIN_ID,
      presetId: 'fca-concept-lattice',
      name: ctx.name,
      source: 'preset',
      data: { mode: 'fca', contextPreset, ...model },
      meta: {},
    };
  }

  if (presetId === 'lambda-beta-tree') {
    const lambdaPreset = params.lambdaPreset || 'church-add';
    const betaStep = clampInt(params.betaStep ?? 8, 0, 8, 8);
    const model = reduceLambdaTerm(lambdaPreset, betaStep);
    return {
      id: `${LOGIC_LATTICES_PLUGIN_ID}-lambda-${model.lambdaPreset}-s${model.activeStep}`,
      structureId: LOGIC_LATTICES_PLUGIN_ID,
      presetId: 'lambda-beta-tree',
      name: `${model.title} (step ${model.activeStep}/${model.totalReductions})`,
      source: 'preset',
      data: { mode: 'lambda', ...model },
      meta: {},
    };
  }

  // Default: boolean-algebra
  const boolN = clampInt(params.boolN ?? 3, 2, 4, 3);
  const model = buildBooleanAlgebra(boolN);
  return {
    id: `${LOGIC_LATTICES_PLUGIN_ID}-boolean-B${boolN}`,
    structureId: LOGIC_LATTICES_PLUGIN_ID,
    presetId: 'boolean-algebra',
    name: `Boolean Algebra Hypercube B_${boolN} (${model.size} elements)`,
    source: 'preset',
    data: { mode: 'boolean', ...model },
    meta: {},
  };
}

export const logicLatticesPlugin = {
  id: LOGIC_LATTICES_PLUGIN_ID,
  name: 'Logic, Lattices & Lambda Calculus',
  shortName: 'Logic & Lattices',
  category: 'combinatorics-designs',
  phase: 'P8.6',
  version: '1.0.0',
  status: 'live',
  accent: '#e879f9',
  symbol: '⊢',
  summary:
    'Boolean & Heyting algebras, M₃/N₅ modularity witnesses, FCA Galois concept lattices & λ-calculus β-reduction.',

  presets: [
    {
      id: 'boolean-algebra',
      name: 'Boolean Algebra Hypercube Bₙ',
      description: '2ⁿ subsets with exact join, meet, complement, atoms & Stone duality witness.',
    },
    {
      id: 'birkhoff-m3-n5',
      name: 'Modular vs Distributive Witnesses (M₃, N₅, D₁₂)',
      description: 'Birkhoff characterization certifying M₃ non-distributive, N₅ non-modular, and D₁₂ distributive.',
    },
    {
      id: 'heyting-intuitionistic',
      name: 'Intuitionistic Heyting Algebra (¬¬p ≠ p)',
      description: 'Exact Heyting implication a → b and pseudocomplement ¬a witnessing Law of Excluded Middle failure.',
    },
    {
      id: 'fca-concept-lattice',
      name: 'FCA Galois Concept Lattice',
      description: 'Exact Galois closure (A′′ = A, B′′ = B) Formal Concept Analysis Hasse lattice.',
    },
    {
      id: 'lambda-beta-tree',
      name: 'Lambda Calculus & SKI β-Reduction Tree',
      description: 'Deterministic normal-order β/SKI reduction trace to verified normal form with 3D AST.',
    },
  ],

  paramSchema: [
    {
      id: 'boolN',
      label: 'Boolean Dimension n (Bₙ)',
      type: 'select',
      defaultValue: '3',
      options: [
        { value: '2', label: 'B₂ (4 elements)' },
        { value: '3', label: 'B₃ (8 elements · Cube)' },
        { value: '4', label: 'B₄ (16 elements · Tesseract)' },
      ],
      half: true,
    },
    {
      id: 'latticeKind',
      label: 'Birkhoff Witness Lattice',
      type: 'select',
      defaultValue: 'm3',
      options: [
        { value: 'm3', label: 'M₃ Diamond (Modular, ¬Dist)' },
        { value: 'n5', label: 'N₅ Pentagon (¬Modular)' },
        { value: 'd12', label: 'D₁₂ Divisors (Distributive)' },
      ],
      half: true,
    },
    {
      id: 'heytingKind',
      label: 'Heyting Algebra',
      type: 'select',
      defaultValue: 'chain3',
      options: [
        { value: 'chain3', label: 'Gödel Chain G₃ (0 < u < 1)' },
        { value: 'diamond5', label: 'Diamond-5 (0 < a,b < c < 1)' },
      ],
      half: true,
    },
    {
      id: 'contextPreset',
      label: 'FCA Formal Context',
      type: 'select',
      defaultValue: 'planets',
      options: [
        { value: 'planets', label: 'Solar System Planets' },
        { value: 'shapes', label: 'Geometric Polygons' },
      ],
      half: true,
    },
    {
      id: 'lambdaPreset',
      label: 'λ-Calculus / SKI Term',
      type: 'select',
      defaultValue: 'church-add',
      options: [
        { value: 'church-add', label: 'Church ADD 1 2 → 3' },
        { value: 'ski-kix', label: 'SKI: K I x y → y' },
        { value: 'ski-skkx', label: 'SKI: S K K x → x' },
        { value: 'church-twice', label: 'Church TWICE (λy.g y) z' },
      ],
      half: true,
    },
    {
      id: 'betaStep',
      label: 'β-Reduction Step',
      type: 'range',
      min: 0,
      max: 8,
      step: 1,
      defaultValue: 8,
      half: true,
    },
  ],

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Order / Concept Matrix CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('boolean-algebra', params);
  },

  getPreset(presetId, params = {}) {
    return buildLogicLatticeInstance(presetId || 'boolean-algebra', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No logic/lattice data', items: [] };

    if (d.mode === 'boolean') {
      return {
        summary: `B_${d.n} · |B|=${d.size} · ${d.atoms.length} atoms · ${d.covers.length} Hasse edges`,
        items: [
          {
            key: 'cardinality',
            label: 'Boolean Hypercube Order |Bₙ|',
            value: `2^${d.n} = ${d.size}`,
            badge: `${d.covers.length} cover edges`,
            tone: 'good',
          },
          {
            key: 'atoms',
            label: 'Atoms (Join-Irreducibles)',
            value: d.atoms.map((a) => d.elements[a].label).join(', '),
            badge: `${d.atoms.length} generators`,
            tone: 'info',
          },
          {
            key: 'stone',
            label: 'Stone Representation Theorem',
            value: `B_${d.n} ≅ 𝒫(${d.n})`,
            badge: 'Complemented distributive lattice',
          },
          {
            key: 'laws',
            label: 'Excluded Middle & De Morgan',
            value: 'a ∨ ¬a = 1, ¬¬a = a',
            badge: 'Classical Boolean logic',
          },
        ],
      };
    }

    if (d.mode === 'birkhoff') {
      const viol = d.modularViolation || d.distributiveViolation;
      return {
        summary: `${d.latticeKind.toUpperCase()} · Modular=${d.isModular} · Distributive=${d.isDistributive}`,
        items: [
          {
            key: 'modular',
            label: 'Modular Law (a ≤ c ⇒ a∨(b∧c) = (a∨b)∧c)',
            value: d.isModular ? 'Certified Modular' : 'Fails Modularity (N₅)',
            badge: d.isModular ? 'No N₅ sublattice' : `Witness (${d.modularViolation.labels.join(',')})`,
            tone: d.isModular ? 'good' : 'warn',
          },
          {
            key: 'distributive',
            label: 'Distributive Law (a∧(b∨c) = (a∧b)∨(a∧c))',
            value: d.isDistributive ? 'Certified Distributive' : 'Non-Distributive',
            badge: d.isDistributive ? 'No M₃ or N₅ sublattice' : `Witness (${d.distributiveViolation.labels.join(',')})`,
            tone: d.isDistributive ? 'good' : 'warn',
          },
          {
            key: 'witness',
            label: 'Birkhoff Sublattice Witness',
            value: viol ? viol.statement : 'All triples satisfy distributivity',
            badge: viol ? 'Exact counterexample triple' : 'Birkhoff theorem verified',
          },
          {
            key: 'covers',
            label: 'Hasse Diagram Structure',
            value: `${d.elements.length} nodes · ${d.covers.length} covers`,
            badge: 'Bounded finite lattice',
          },
        ],
      };
    }

    if (d.mode === 'heyting') {
      const w = d.lemWitness;
      return {
        summary: `${d.heytingKind} · Heyting=${d.isDistributive} · ¬¬(${w?.label})=${w?.doubleNegLabel} ≠ ${w?.label}`,
        items: [
          {
            key: 'doubleNeg',
            label: 'Double Negation Failure (¬¬p ≠ p)',
            value: w ? `¬¬(${w.label}) = ${w.doubleNegLabel} ≠ ${w.label}` : 'Classical (¬¬p = p)',
            badge: w ? `¬(${w.label}) = ${w.negLabel}` : 'Boolean',
            tone: w ? 'warn' : 'good',
          },
          {
            key: 'lem',
            label: 'Law of Excluded Middle (p ∨ ¬p)',
            value: w ? `${w.label} ∨ ¬${w.label} = ${w.joinNegLabel} ≠ 1` : 'Holds universally',
            badge: 'Intuitionistic IPC model',
            tone: w ? 'accent' : 'good',
          },
          {
            key: 'residuation',
            label: 'Residuation Adjunction',
            value: '(x ∧ a) ≤ b ⇔ x ≤ (a → b)',
            badge: `${d.elements.length}×${d.elements.length} exact implication table`,
            tone: 'info',
          },
          {
            key: 'distributive',
            label: 'Distributive Lattice Axiom',
            value: d.isDistributive ? 'Verified Distributive' : 'Non-Distributive',
            badge: 'Every finite distributive lattice is Heyting',
          },
        ],
      };
    }

    if (d.mode === 'fca') {
      return {
        summary: `${d.concepts.length} formal concepts · ${d.covers.length} Hasse edges · A′′=A verified`,
        items: [
          {
            key: 'concepts',
            label: 'Formal Concepts (Extent, Intent)',
            value: `${d.concepts.length} closed concepts`,
            badge: `${d.objLabels.length} objects × ${d.attrLabels.length} attributes`,
            tone: 'good',
          },
          {
            key: 'galois',
            label: 'Galois Closure Proof (A′′ = A, B′′ = B)',
            value: d.allGaloisClosed ? '100% Certified' : 'Incomplete',
            badge: 'Antitone Galois connection',
            tone: d.allGaloisClosed ? 'good' : 'warn',
          },
          {
            key: 'covers',
            label: 'Concept Lattice Hasse Covers',
            value: `${d.covers.length} cover links`,
            badge: d.isDistributive ? 'Distributive lattice' : d.isModular ? 'Modular lattice' : 'General complete lattice',
            tone: 'info',
          },
          {
            key: 'interop',
            label: 'Hypergraph Galois Duality',
            value: 'Incidence Matrix ↔ Concept Lattice',
            badge: 'Live Interop via fromCanonicalExchange',
          },
        ],
      };
    }

    return {
      summary: `Step ${d.activeStep}/${d.totalReductions} · ${d.active.expr} · NF=${d.normalForm}`,
      items: [
        {
          key: 'activeExpr',
          label: `Active Term (Step ${d.activeStep}/${d.totalReductions})`,
          value: d.active.expr,
          badge: d.active.isNormalForm ? 'Normal Form Reached' : `Next: ${d.active.nextRule}`,
          tone: d.active.isNormalForm ? 'good' : 'accent',
        },
        {
          key: 'normalForm',
          label: 'Verified Normal Form',
          value: d.normalForm,
          badge: d.normalFormVerified ? 'Church–Rosser confluent' : 'Reduced',
          tone: d.normalFormVerified ? 'good' : 'info',
        },
        {
          key: 'astSize',
          label: '3D AST Complexity',
          value: `${d.active.nodes.length} nodes · ${d.active.edges.length} edges`,
          badge: d.active.redexPath ? 'Redex highlighted' : 'Zero redexes',
        },
        {
          key: 'strategy',
          label: 'Reduction Strategy',
          value: 'Normal Order (Leftmost-Outermost)',
          badge: 'Capture-avoiding α/β + SKI',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'boolean') {
      const channels = Array.from({ length: d.n }, (_, i) => ({
        index: i,
        label: ATOM_NAMES[i],
        pitchIndex: i * 2,
      }));
      const steps = d.elements.slice(0, 16).map((el, idx) => {
        const voices = [];
        for (let k = 0; k < d.n; k += 1) {
          if ((el.index >> k) & 1) voices.push({ channel: k, weight: 0.95 });
        }
        if (voices.length === 0) voices.push({ channel: 0, weight: 0.3 });
        return { index: idx, label: el.label, durationMult: 0.9, voices };
      });
      return normalizeSoundproofSpec({
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        instanceId: instance.id,
        title: `Boolean B_${d.n} · Stone Duality Soundproof`,
        axisTimeLabel: 'Boolean Elements x ∈ Bₙ',
        axisPitchLabel: 'Atom Generators',
        dualityTheorem: '90° transpose swaps Boolean subset chords with Stone ultrafilter membership rows.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'birkhoff' || d?.mode === 'heyting') {
      const n = d.elements.length;
      const channels = d.elements.map((lbl, i) => ({ index: i, label: lbl, pitchIndex: i }));
      const steps = d.orderMatrix.map((row, r) => ({
        index: r,
        label: d.elements[r],
        durationMult: 1,
        voices: row.map((v, c) => (v ? { channel: c, weight: r === c ? 1.15 : 0.72 } : null)).filter(Boolean),
      }));
      return normalizeSoundproofSpec({
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Order-Dual Soundproof`,
        axisTimeLabel: 'Element x',
        axisPitchLabel: 'Principal Filter ↑x',
        dualityTheorem: '90° transpose reverses the partial order (L, ≤) ↔ (Lᵒᵖ, ≥), swapping join ∨ with meet ∧!',
        channels,
        steps,
      });
    }

    if (d?.mode === 'fca') {
      const channels = d.attrLabels.map((m, i) => ({ index: i, label: m, pitchIndex: i * 2 }));
      const steps = d.contextMatrix.map((row, r) => {
        const voices = row.map((v, c) => (v ? { channel: c, weight: 0.95 } : null)).filter(Boolean);
        if (voices.length === 0) voices.push({ channel: 0, weight: 0.35 });
        return { index: r, label: d.objLabels[r], durationMult: 1, voices };
      });
      return normalizeSoundproofSpec({
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Galois Context Soundproof`,
        axisTimeLabel: 'Formal Objects G',
        axisPitchLabel: 'Formal Attributes M',
        dualityTheorem: '90° transpose (I ↔ Iᵀ) applies the exact FCA Galois dual reversing Extent ↔ Intent!',
        channels,
        steps,
      });
    }

    // Lambda reduction trace
    const channels = [
      { index: 0, label: 'λ-Abs', pitchIndex: 0 },
      { index: 1, label: '@-App', pitchIndex: 2 },
      { index: 2, label: 'Var', pitchIndex: 4 },
      { index: 3, label: 'SKI', pitchIndex: 6 },
      { index: 4, label: 'Redex', pitchIndex: 7 },
    ];
    const steps = d.trace.map((st) => {
      const counts = { abs: 0, app: 0, var: 0, comb: 0 };
      for (const nd of st.nodes) counts[nd.tag] = (counts[nd.tag] || 0) + 1;
      const voices = [];
      if (counts.abs > 0) voices.push({ channel: 0, weight: Math.min(1.3, 0.5 + counts.abs * 0.2) });
      if (counts.app > 0) voices.push({ channel: 1, weight: Math.min(1.3, 0.5 + counts.app * 0.15) });
      if (counts.var > 0) voices.push({ channel: 2, weight: Math.min(1.3, 0.5 + counts.var * 0.15) });
      if (counts.comb > 0) voices.push({ channel: 3, weight: Math.min(1.3, 0.6 + counts.comb * 0.2) });
      if (st.redexPath) voices.push({ channel: 4, weight: 1.25 });
      if (voices.length === 0) voices.push({ channel: 2, weight: 0.8 });
      return { index: st.step, label: `β${st.step} (${st.nextRule})`, durationMult: st.isNormalForm ? 1.4 : 0.9, voices };
    });
    return normalizeSoundproofSpec({
      structureId: LOGIC_LATTICES_PLUGIN_ID,
      instanceId: instance.id,
      title: `${d.title} · β-Reduction Soundproof`,
      axisTimeLabel: 'β/SKI Reduction Steps',
      axisPitchLabel: 'AST Term Constructors',
      dualityTheorem: '90° transpose swaps sequential β-contractions with syntactic constructor lifetimes.',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (d?.mode === 'fca') {
      return {
        name: instance.name,
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        incidenceMatrix: d.contextMatrix,
        rowLabels: d.objLabels,
        colLabels: d.attrLabels,
        tableRows: d.concepts.map((c) => ({
          concept: c.label,
          extent: c.extent.join(', '),
          intent: c.intent.join(', '),
          galoisClosed: c.galoisVerified,
        })),
        payload: { presetId: 'fca-concept-lattice', contextPreset: d.contextPreset },
      };
    }
    if (d?.mode === 'boolean') {
      const inc = d.elements.map((el) => Array.from({ length: d.n }, (_, k) => (el.index >> k) & 1));
      return {
        name: instance.name,
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        incidenceMatrix: inc,
        rowLabels: d.elements.map((e) => e.label),
        colLabels: ATOM_NAMES.slice(0, d.n),
        tableRows: d.elements.map((e) => ({ element: e.label, bits: e.bits, rank: e.rank })),
        payload: { presetId: 'boolean-algebra', boolN: d.n },
      };
    }
    if (d?.mode === 'birkhoff' || d?.mode === 'heyting') {
      return {
        name: instance.name,
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        incidenceMatrix: d.orderMatrix,
        adjacencyMatrix: d.orderMatrix,
        rowLabels: d.elements,
        colLabels: d.elements,
        tableRows: d.elements.map((lbl, i) => ({
          element: lbl,
          modular: d.isModular,
          distributive: d.isDistributive,
          ...(d.neg ? { neg: d.elements[d.neg[i]], doubleNeg: d.elements[d.doubleNeg[i]] } : {}),
        })),
        payload: { presetId: instance.presetId, latticeKind: d.latticeKind, heytingKind: d.heytingKind },
      };
    }
    const spec = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: LOGIC_LATTICES_PLUGIN_ID,
      incidenceMatrix: spec.incidenceMatrix,
      rowLabels: spec.steps.map((s) => s.label),
      colLabels: spec.channels.map((c) => c.label),
      tableRows: d.trace.map((st) => ({ step: st.step, rule: st.nextRule, expr: st.expr })),
      payload: { presetId: 'lambda-beta-tree', lambdaPreset: d.lambdaPreset, betaStep: d.activeStep },
    };
  },

  fromCanonicalExchange(exchange) {
    // Exact Galois duality: convert ANY binary incidence matrix into an FCA Formal Concept Lattice!
    const inc = Array.isArray(exchange?.incidenceMatrix) ? exchange.incidenceMatrix : [];
    if (inc.length > 0 && Array.isArray(inc[0]) && inc[0].length > 0) {
      const model = buildFCAConceptLattice(inc, exchange.rowLabels, exchange.colLabels);
      return {
        id: `${LOGIC_LATTICES_PLUGIN_ID}-fca-converted-${model.concepts.length}`,
        structureId: LOGIC_LATTICES_PLUGIN_ID,
        presetId: 'fca-concept-lattice',
        name: `${exchange?.name || 'Converted'} · FCA Galois Lattice`,
        source: 'converted',
        data: { mode: 'fca', contextPreset: 'custom', ...model },
        meta: {},
      };
    }
    if (exchange?.payload?.presetId) {
      return buildLogicLatticeInstance(exchange.payload.presetId, exchange.payload);
    }
    return this.createDefault();
  },
};
