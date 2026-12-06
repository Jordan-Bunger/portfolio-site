/**
 * P8.6 Wave 1 Pure-JS Plugin: Algebraic Structures (Finite Groups, 3D Cayley Graphs & Tables)
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - Cyclic Z_n (n = 3..12), Dihedral D_n (n = 3..8), Symmetric S_3 & S_4 (permutohedron),
 *     Alternating A_4 (truncated tetrahedron), and Quaternion Q_8 ({±1, ±i, ±j, ±k}).
 *   - Exact Cayley multiplication tables, generator-colored 3D Cayley graphs,
 *     canonical subgroup & left/right coset partitioning (Lagrange's Theorem |G| = [G:H]|H|),
 *     center Z(G), commutator subgroup [G, G], element orders, and exponent exp(G).
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const ALGEBRA_GROUPS_PLUGIN_ID = 'algebra-groups';

function clampInt(n, lo, hi, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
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

function lcm(a, b) {
  return Math.abs(a * b) / gcd(a, b);
}

// ============================================================================
// Pure-JS Group Theory Solvers
// ============================================================================

export function generateSubgroup(table, seedIndices) {
  const n = table.length;
  const set = new Set([0]); // Identity is always index 0
  for (const s of seedIndices || []) {
    if (Number.isInteger(s) && s >= 0 && s < n) set.add(s);
  }
  let changed = true;
  while (changed) {
    changed = false;
    const snapshot = [...set];
    for (const a of snapshot) {
      for (const b of snapshot) {
        const prod = table[a][b];
        if (!set.has(prod)) {
          set.add(prod);
          changed = true;
        }
      }
    }
  }
  return [...set].sort((a, b) => a - b);
}

export function computeInverses(table) {
  const n = table.length;
  const inv = new Array(n).fill(0);
  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b < n; b += 1) {
      if (table[a][b] === 0) {
        inv[a] = b;
        break;
      }
    }
  }
  return inv;
}

export function computeElementOrders(table) {
  const n = table.length;
  const orders = new Array(n).fill(1);
  for (let a = 0; a < n; a += 1) {
    let cur = a;
    let k = 1;
    while (cur !== 0 && k <= n) {
      cur = table[cur][a];
      k += 1;
    }
    orders[a] = k;
  }
  return orders;
}

export function computeCenter(table) {
  const n = table.length;
  const center = [];
  for (let a = 0; a < n; a += 1) {
    let commutes = true;
    for (let b = 0; b < n; b += 1) {
      if (table[a][b] !== table[b][a]) {
        commutes = false;
        break;
      }
    }
    if (commutes) center.push(a);
  }
  return center;
}

export function computeCommutatorSubgroup(table) {
  const n = table.length;
  const inv = computeInverses(table);
  const gens = [];
  let firstWitness = null;
  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b < n; b += 1) {
      const comm = table[table[table[a][b]][inv[a]]][inv[b]];
      if (comm !== 0) {
        gens.push(comm);
        if (!firstWitness) firstWitness = [a, b, comm];
      }
    }
  }
  return {
    elements: generateSubgroup(table, gens),
    witness: firstWitness,
  };
}

export function isNormalSubgroup(table, subgroup) {
  const n = table.length;
  const inv = computeInverses(table);
  const subSet = new Set(subgroup);
  for (let g = 0; g < n; g += 1) {
    for (const h of subgroup) {
      const conj = table[table[g][h]][inv[g]];
      if (!subSet.has(conj)) return false;
    }
  }
  return true;
}

export function computeCosets(table, subgroup, side = 'left') {
  const n = table.length;
  const seen = new Set();
  const cosets = [];
  const cosetOf = new Array(n).fill(0);

  for (let g = 0; g < n; g += 1) {
    if (seen.has(g)) continue;
    const members = [];
    for (const h of subgroup) {
      const elem = side === 'right' ? table[h][g] : table[g][h];
      if (!members.includes(elem)) members.push(elem);
    }
    members.sort((a, b) => a - b);
    const cosetIdx = cosets.length;
    for (const m of members) {
      seen.add(m);
      cosetOf[m] = cosetIdx;
    }
    cosets.push({ index: cosetIdx, rep: g, members });
  }
  return { cosets, cosetOf };
}

export function verifyGroupAxioms(table) {
  const n = table.length;
  if (n === 0) return { valid: false, reason: 'Empty group' };
  // Identity check (index 0)
  for (let a = 0; a < n; a += 1) {
    if (table[0][a] !== a || table[a][0] !== a) {
      return { valid: false, reason: `Identity failed at ${a}` };
    }
  }
  // Latin square / inverse check
  for (let a = 0; a < n; a += 1) {
    const rowSet = new Set(table[a]);
    if (rowSet.size !== n) return { valid: false, reason: `Non-bijective row ${a}` };
  }
  // Associativity check (exact for |G| <= 24)
  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b < n; b += 1) {
      for (let c = 0; c < n; c += 1) {
        if (table[table[a][b]][c] !== table[a][table[b][c]]) {
          return { valid: false, reason: `Associativity failed at (${a},${b},${c})` };
        }
      }
    }
  }
  return { valid: true, reason: 'Exact group axioms verified' };
}

// ============================================================================
// Concrete Group Builders (Z_n, D_n, S_3, S_4, A_4, Q_8)
// ============================================================================

function permCompose(p, q) {
  return p.map((_, i) => p[q[i]]);
}

function permKey(p) {
  return p.join(',');
}

function permSign(p) {
  let inv = 0;
  for (let i = 0; i < p.length; i += 1) {
    for (let j = i + 1; j < p.length; j += 1) {
      if (p[i] > p[j]) inv += 1;
    }
  }
  return inv % 2 === 0 ? 1 : -1;
}

function permToCycleLabel(p) {
  const n = p.length;
  const seen = new Array(n).fill(false);
  const cycles = [];
  for (let i = 0; i < n; i += 1) {
    if (seen[i] || p[i] === i) continue;
    const cyc = [];
    let cur = i;
    while (!seen[cur]) {
      seen[cur] = true;
      cyc.push(cur + 1);
      cur = p[cur];
    }
    if (cyc.length > 1) cycles.push(`(${cyc.join('')})`);
  }
  return cycles.length === 0 ? 'e' : cycles.join('');
}

function enumeratePermutations(n) {
  const result = [];
  const base = Array.from({ length: n }, (_, i) => i);
  const helper = (arr, start) => {
    if (start === arr.length) {
      result.push([...arr]);
      return;
    }
    for (let i = start; i < arr.length; i += 1) {
      [arr[start], arr[i]] = [arr[i], arr[start]];
      helper(arr, start + 1);
      [arr[start], arr[i]] = [arr[i], arr[start]];
    }
  };
  helper(base, 0);
  // Ensure identity is strictly index 0
  result.sort((a, b) => {
    const aId = a.every((v, i) => v === i) ? 0 : 1;
    const bId = b.every((v, i) => v === i) ? 0 : 1;
    if (aId !== bId) return aId - bId;
    return permKey(a).localeCompare(permKey(b));
  });
  return result;
}

/**
 * Projects a permutation of {0,1,2,3} from the 3D permutohedron hyperplane in R^4
 * onto an orthonormal 3D frame, producing the exact Truncated Octahedron for S_4!
 */
function projectPermutohedron4D(p, radius = 1.55) {
  const c = [p[0] - 1.5, p[1] - 1.5, p[2] - 1.5, p[3] - 1.5];
  // Orthonormal basis of x0 + x1 + x2 + x3 = 0
  const e1 = [1, -1, 0, 0].map((v) => v / Math.SQRT2);
  const e2 = [1, 1, -2, 0].map((v) => v / Math.sqrt(6));
  const e3 = [1, 1, 1, -3].map((v) => v / Math.sqrt(12));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const raw = [dot(c, e1), dot(c, e2), dot(c, e3)];
  const norm = Math.hypot(raw[0], raw[1], raw[2]) || 1;
  return [(raw[0] / norm) * radius, (raw[1] / norm) * radius, (raw[2] / norm) * radius];
}

export function buildFiniteGroup(presetId, params = {}) {
  if (presetId === 'cyclic-zn') {
    const n = clampInt(params.groupOrder ?? 6, 3, 12, 6);
    const elements = Array.from({ length: n }, (_, k) => ({
      id: k,
      label: String(k),
      pos: [
        Math.cos((k / n) * Math.PI * 2 - Math.PI / 2) * 1.48,
        Math.sin((k / n) * Math.PI * 2 - Math.PI / 2) * 1.48,
        Math.sin((k / n) * Math.PI * 4) * 0.22,
      ],
    }));
    const table = Array.from({ length: n }, (_, a) =>
      Array.from({ length: n }, (_, b) => (a + b) % n)
    );
    const generators = [{ elemIdx: 1, label: '+1', color: '#38bdf8', directed: true }];
    if (n >= 6 && n % 2 === 0) {
      generators.push({ elemIdx: Math.floor(n / 2), label: `+${n / 2}`, color: '#f59e0b', directed: false });
    }
    const normalMax = n % 2 === 0 ? generateSubgroup(table, [2]) : generateSubgroup(table, [0]);
    return {
      key: `Z_${n}`,
      title: `Cyclic Group ℤ_${n} (Order ${n})`,
      notation: `ℤ/${n}ℤ`,
      elements,
      table,
      generators,
      namedSubgroups: {
        'cyclic-gen': { label: `⟨2⟩`, members: generateSubgroup(table, [Math.min(2, n - 1)]) },
        'normal-max': { label: n % 2 === 0 ? `2ℤ_${n}` : `{0}`, members: normalMax },
      },
    };
  }

  if (presetId === 'dihedral-dn') {
    const n = clampInt(params.dihedralN ?? 4, 3, 8, 4);
    const order = 2 * n;
    // Affine representation: (sign, shift), f(x) = (sign*x + shift) mod n
    const specs = [];
    const elements = [];
    for (let k = 0; k < n; k += 1) {
      specs.push({ sign: 1, shift: k });
      const a = (k / n) * Math.PI * 2 - Math.PI / 2;
      elements.push({
        id: k,
        label: k === 0 ? 'e' : k === 1 ? 'r' : `r${k}`,
        pos: [Math.cos(a) * 1.52, Math.sin(a) * 1.52, 0.45],
      });
    }
    for (let k = 0; k < n; k += 1) {
      specs.push({ sign: -1, shift: k });
      const a = (k / n) * Math.PI * 2 - Math.PI / 2;
      elements.push({
        id: n + k,
        label: k === 0 ? 's' : k === 1 ? 'rs' : `r${k}s`,
        pos: [Math.cos(a) * 0.96, Math.sin(a) * 0.96, -0.45],
      });
    }
    const idxOf = (sign, shift) => (sign === 1 ? 0 : n) + (((shift % n) + n) % n);
    const table = Array.from({ length: order }, (_, i) =>
      Array.from({ length: order }, (_, j) => {
        const A = specs[i];
        const B = specs[j];
        return idxOf(A.sign * B.sign, A.sign * B.shift + A.shift);
      })
    );
    const rotSub = Array.from({ length: n }, (_, k) => k);
    return {
      key: `D_${n}`,
      title: `Dihedral Group D_${n} (Order ${order})`,
      notation: `D_${n} = ⟨r, s | r^${n}=s²=1, srs=r⁻¹⟩`,
      elements,
      table,
      generators: [
        { elemIdx: 1, label: 'r (rotate)', color: '#38bdf8', directed: true },
        { elemIdx: n, label: 's (reflect)', color: '#fb7185', directed: false },
      ],
      namedSubgroups: {
        'cyclic-gen': { label: `⟨s⟩`, members: generateSubgroup(table, [n]) },
        'normal-max': { label: `⟨r⟩ ≅ ℤ_${n}`, members: rotSub },
      },
    };
  }

  if (presetId === 'symmetric-s3') {
    const perms = enumeratePermutations(3);
    const keyToIdx = new Map(perms.map((p, i) => [permKey(p), i]));
    const table = perms.map((p) => perms.map((q) => keyToIdx.get(permKey(permCompose(p, q)))));
    const evenIdx = perms.map((p, i) => (permSign(p) === 1 ? i : -1)).filter((i) => i >= 0);
    const oddIdx = perms.map((p, i) => (permSign(p) === -1 ? i : -1)).filter((i) => i >= 0);

    const positions = new Array(6);
    evenIdx.forEach((gi, k) => {
      const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
      positions[gi] = [Math.cos(a) * 1.38, Math.sin(a) * 1.38, 0.48];
    });
    oddIdx.forEach((gi, k) => {
      const a = (k / 3) * Math.PI * 2 - Math.PI / 2 + Math.PI / 3;
      positions[gi] = [Math.cos(a) * 1.05, Math.sin(a) * 1.05, -0.48];
    });

    const genA = keyToIdx.get('1,2,0'); // (123)
    const genB = keyToIdx.get('1,0,2'); // (12)
    return {
      key: 'S_3',
      title: 'Symmetric Group S₃ (Order 6)',
      notation: 'S₃ = Sym({1,2,3})',
      elements: perms.map((p, i) => ({ id: i, label: permToCycleLabel(p), pos: positions[i] })),
      table,
      generators: [
        { elemIdx: genA, label: '(123)', color: '#38bdf8', directed: true },
        { elemIdx: genB, label: '(12)', color: '#f43f5e', directed: false },
      ],
      namedSubgroups: {
        'cyclic-gen': { label: '⟨(12)⟩ ≅ ℤ₂', members: generateSubgroup(table, [genB]) },
        'normal-max': { label: 'A₃ ≅ ℤ₃', members: evenIdx },
      },
    };
  }

  if (presetId === 'symmetric-s4') {
    const perms = enumeratePermutations(4);
    const keyToIdx = new Map(perms.map((p, i) => [permKey(p), i]));
    const table = perms.map((p) => perms.map((q) => keyToIdx.get(permKey(permCompose(p, q)))));
    const a4Idx = perms.map((p, i) => (permSign(p) === 1 ? i : -1)).filter((i) => i >= 0);

    const g12 = keyToIdx.get('1,0,2,3');
    const g23 = keyToIdx.get('0,2,1,3');
    const g34 = keyToIdx.get('0,1,3,2');
    const v4 = generateSubgroup(table, [keyToIdx.get('1,0,3,2'), keyToIdx.get('2,3,0,1')]);

    return {
      key: 'S_4',
      title: 'Symmetric Group S₄ · Permutohedron (Order 24)',
      notation: 'S₄ = Sym({1,2,3,4})',
      elements: perms.map((p, i) => ({
        id: i,
        label: permToCycleLabel(p),
        pos: projectPermutohedron4D(p, 1.62),
      })),
      table,
      generators: [
        { elemIdx: g12, label: '(12)', color: '#fb7185', directed: false },
        { elemIdx: g23, label: '(23)', color: '#38bdf8', directed: false },
        { elemIdx: g34, label: '(34)', color: '#34d399', directed: false },
      ],
      namedSubgroups: {
        'cyclic-gen': { label: 'V₄ Klein Four', members: v4 },
        'normal-max': { label: 'A₄ (Order 12)', members: a4Idx },
      },
    };
  }

  if (presetId === 'alternating-a4') {
    const allPerms = enumeratePermutations(4);
    const perms = allPerms.filter((p) => permSign(p) === 1);
    const keyToIdx = new Map(perms.map((p, i) => [permKey(p), i]));
    const table = perms.map((p) => perms.map((q) => keyToIdx.get(permKey(permCompose(p, q)))));

    // Truncated tetrahedron embedding via permutohedron projection
    const g3 = keyToIdx.get('1,2,0,3'); // (123)
    const g2 = keyToIdx.get('1,0,3,2'); // (12)(34)
    const g2b = keyToIdx.get('2,3,0,1'); // (13)(24)
    const v4 = generateSubgroup(table, [g2, g2b]);

    return {
      key: 'A_4',
      title: 'Alternating Group A₄ · Tetrahedral Rotations (Order 12)',
      notation: 'A₄ = ⟨(123), (12)(34)⟩',
      elements: perms.map((p, i) => ({
        id: i,
        label: permToCycleLabel(p),
        pos: projectPermutohedron4D(p, 1.56),
      })),
      table,
      generators: [
        { elemIdx: g3, label: '(123)', color: '#38bdf8', directed: true },
        { elemIdx: g2, label: '(12)(34)', color: '#f59e0b', directed: false },
      ],
      namedSubgroups: {
        'cyclic-gen': { label: '⟨(123)⟩ ≅ ℤ₃', members: generateSubgroup(table, [g3]) },
        'normal-max': { label: 'V₄ ⊴ A₄', members: v4 },
      },
    };
  }

  // Quaternion Group Q_8 = {1, -1, i, -i, j, -j, k, -k}
  const labels = ['1', '-1', 'i', '-i', 'j', '-j', 'k', '-k'];
  // Represent as (sign ∈ {+1,-1}, axis ∈ {0:1, 1:i, 2:j, 3:k})
  const qSpecs = [
    [1, 0], [-1, 0],
    [1, 1], [-1, 1],
    [1, 2], [-1, 2],
    [1, 3], [-1, 3],
  ];
  const baseProd = [
    [[1, 0], [1, 1], [1, 2], [1, 3]],
    [[1, 1], [-1, 0], [1, 3], [-1, 2]],
    [[1, 2], [-1, 3], [-1, 0], [1, 1]],
    [[1, 3], [1, 2], [-1, 1], [-1, 0]],
  ];
  const findQ = (s, a) => qSpecs.findIndex(([ss, aa]) => ss === s && aa === a);
  const table = qSpecs.map(([s1, a1]) =>
    qSpecs.map(([s2, a2]) => {
      const [bs, ba] = baseProd[a1][a2];
      return findQ(s1 * s2 * bs, ba);
    })
  );
  // Crisp 3D double-square cube embedding so i-cycles and j-cycles separate cleanly
  const qPos = [
    [-1.15, 0.95, 0.72],   // 1
    [1.15, -0.95, 0.72],   // -1
    [1.15, 0.95, 0.72],    // i
    [-1.15, -0.95, 0.72],  // -i
    [-0.92, 0.95, -0.78],  // j
    [0.92, -0.95, -0.78],  // -j
    [0.92, 0.95, -0.78],   // k
    [-0.92, -0.95, -0.78], // -k
  ];

  return {
    key: 'Q_8',
    title: 'Quaternion Group Q₈ (Hamiltonian · Order 8)',
    notation: 'Q₈ = {±1, ±i, ±j, ±k | i²=j²=k²=ijk=-1}',
    elements: labels.map((label, id) => ({ id, label, pos: qPos[id] })),
    table,
    generators: [
      { elemIdx: 2, label: '×i', color: '#38bdf8', directed: true },
      { elemIdx: 4, label: '×j', color: '#f59e0b', directed: true },
    ],
    namedSubgroups: {
      'cyclic-gen': { label: '⟨i⟩ ≅ ℤ₄', members: generateSubgroup(table, [2]) },
      'normal-max': { label: '⟨j⟩ ≅ ℤ₄', members: generateSubgroup(table, [4]) },
    },
  };
}

function buildGroupInstance(presetId, params = {}) {
  const raw = buildFiniteGroup(presetId, params);
  const { elements, table, generators, namedSubgroups } = raw;
  const order = elements.length;
  const orders = computeElementOrders(table);
  const exponent = orders.reduce((acc, o) => lcm(acc, o), 1);
  const center = computeCenter(table);
  const comm = computeCommutatorSubgroup(table);
  const abelian = comm.elements.length === 1;

  const subgroupMode = params.subgroupMode || 'normal-max';
  const cosetSide = params.cosetSide === 'right' ? 'right' : 'left';
  const viewMode = params.viewMode || 'cayley-graph';

  let subgroup = [0];
  let subgroupLabel = '{e}';
  if (subgroupMode === 'center') {
    subgroup = center;
    subgroupLabel = `Z(${raw.key})`;
  } else if (subgroupMode === 'commutator') {
    subgroup = comm.elements;
    subgroupLabel = `[${raw.key},${raw.key}]`;
  } else if (subgroupMode === 'cyclic-gen' && namedSubgroups['cyclic-gen']) {
    subgroup = namedSubgroups['cyclic-gen'].members;
    subgroupLabel = namedSubgroups['cyclic-gen'].label;
  } else if (subgroupMode === 'normal-max' && namedSubgroups['normal-max']) {
    subgroup = namedSubgroups['normal-max'].members;
    subgroupLabel = namedSubgroups['normal-max'].label;
  } else if (subgroupMode === 'none') {
    subgroup = elements.map((e) => e.id);
    subgroupLabel = raw.key;
  }

  const normal = isNormalSubgroup(table, subgroup);
  const { cosets, cosetOf } = computeCosets(table, subgroup, cosetSide);

  // Build Cayley graph edges: g -> g * s for each generator s
  const cayleyEdges = [];
  for (let g = 0; g < order; g += 1) {
    generators.forEach((gen, genIdx) => {
      const target = table[g][gen.elemIdx];
      if (!gen.directed && target < g) return;
      cayleyEdges.push({
        from: g,
        to: target,
        genIdx,
        genLabel: gen.label,
        color: gen.color,
        directed: gen.directed,
      });
    });
  }

  // Order distribution summary
  const orderHist = new Map();
  for (const o of orders) orderHist.set(o, (orderHist.get(o) || 0) + 1);
  const orderDistLabel = [...orderHist.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ord, cnt]) => `${cnt}×ord(${ord})`)
    .join(' · ');

  return {
    id: `${ALGEBRA_GROUPS_PLUGIN_ID}-${presetId}-${order}`,
    structureId: ALGEBRA_GROUPS_PLUGIN_ID,
    presetId,
    name: raw.title,
    source: 'preset',
    data: {
      key: raw.key,
      notation: raw.notation,
      viewMode,
      subgroupMode,
      cosetSide,
      elements: elements.map((el, i) => ({
        ...el,
        order: orders[i],
        inSubgroup: subgroup.includes(i),
        cosetIndex: cosetOf[i],
      })),
      table,
      generators,
      cayleyEdges,
      subgroup,
      subgroupLabel,
      normalSubgroup: normal,
      cosets,
      center,
      commutator: comm.elements,
      commutatorWitness: comm.witness,
      stats: {
        order,
        abelian,
        centerOrder: center.length,
        commutatorOrder: comm.elements.length,
        exponent,
        generatorCount: generators.length,
        subgroupOrder: subgroup.length,
        cosetIndex: cosets.length,
        normal,
        orderDistLabel,
      },
    },
  };
}

export const algebraGroupsPlugin = {
  id: ALGEBRA_GROUPS_PLUGIN_ID,
  name: 'Algebraic Groups & Cayley',
  shortName: 'Groups & Cayley',
  category: 'algebra-topology',
  phase: 'P8.6',
  status: 'live',
  accent: '#f59e0b',
  symbol: '𝒢',
  summary:
    'Finite groups (ℤₙ, Dₙ, S₃, S₄, A₄, Q₈) as 3D Cayley graphs & floating Cayley multiplication tables with subgroup/coset partitioning and exact algebraic invariants.',
  presets: [
    { id: 'quaternion-q8', name: 'Quaternion Group Q₈ ({±1, ±i, ±j, ±k})' },
    { id: 'dihedral-dn', name: 'Dihedral Symmetry Group Dₙ' },
    { id: 'symmetric-s3', name: 'Symmetric Group S₃ (Non-Abelian Minimal)' },
    { id: 'symmetric-s4', name: 'Symmetric Group S₄ (3D Permutohedron)' },
    { id: 'alternating-a4', name: 'Alternating Group A₄ (Tetrahedral Rotations)' },
    { id: 'cyclic-zn', name: 'Cyclic Group ℤₙ (Modular Ring)' },
  ],
  paramSchema: [
    {
      id: 'viewMode',
      label: '3D Display Mode',
      type: 'select',
      defaultValue: 'cayley-graph',
      options: [
        { value: 'cayley-graph', label: '3D Cayley Graph' },
        { value: 'cayley-table', label: '3D Cayley Table Cubes' },
        { value: 'hybrid', label: 'Hybrid (Graph + Table)' },
      ],
    },
    {
      id: 'subgroupMode',
      label: 'Subgroup & Coset Highlight',
      type: 'select',
      defaultValue: 'normal-max',
      options: [
        { value: 'normal-max', label: 'Maximal Normal Subgroup' },
        { value: 'center', label: 'Center Z(G)' },
        { value: 'commutator', label: 'Commutator [G, G]' },
        { value: 'cyclic-gen', label: 'Cyclic Generator ⟨g⟩' },
        { value: 'none', label: 'Whole Group G' },
      ],
    },
    {
      id: 'cosetSide',
      label: 'Coset Action',
      type: 'select',
      defaultValue: 'left',
      half: true,
      options: [
        { value: 'left', label: 'Left (gH)' },
        { value: 'right', label: 'Right (Hg)' },
      ],
    },
    {
      id: 'groupOrder',
      label: 'Cyclic Order n (ℤₙ)',
      type: 'range',
      min: 3,
      max: 12,
      step: 1,
      defaultValue: 6,
      half: true,
    },
    {
      id: 'dihedralN',
      label: 'Polygon Sides n (Dₙ)',
      type: 'range',
      min: 3,
      max: 8,
      step: 1,
      defaultValue: 4,
      half: true,
    },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Cayley Table CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'adjacency-csv', label: 'Cayley Graph CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('quaternion-q8', params);
  },

  getPreset(presetId, params = {}) {
    return buildGroupInstance(presetId || 'quaternion-q8', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d?.stats) return { summary: 'No group data', items: [] };
    const s = d.stats;
    const witnessTxt = d.commutatorWitness
      ? `[${d.elements[d.commutatorWitness[0]]?.label}, ${d.elements[d.commutatorWitness[1]]?.label}] = ${d.elements[d.commutatorWitness[2]]?.label}`
      : 'All pairs commute';
    return {
      summary: `${d.key} · |G|=${s.order} · ${s.abelian ? 'Abelian' : 'Non-Abelian'}`,
      items: [
        {
          key: 'order',
          label: 'Group Order |G|',
          value: String(s.order),
          badge: d.notation,
          tone: 'good',
        },
        {
          key: 'abelian',
          label: 'Commutativity',
          value: s.abelian ? 'Abelian' : 'Non-Abelian',
          badge: witnessTxt,
          tone: s.abelian ? 'good' : 'warn',
        },
        {
          key: 'center',
          label: 'Center |Z(G)|',
          value: `${s.centerOrder} / ${s.order}`,
          badge: `[G,G] order ${s.commutatorOrder}`,
        },
        {
          key: 'exponent',
          label: 'Exponent exp(G)',
          value: String(s.exponent),
          badge: s.orderDistLabel,
        },
        {
          key: 'lagrange',
          label: `Lagrange (${d.subgroupLabel})`,
          value: `${s.cosetIndex} × ${s.subgroupOrder} = ${s.order}`,
          badge: s.normal ? 'H ⊴ G (Normal)' : 'Non-Normal',
          tone: s.normal ? 'good' : 'neutral',
        },
        {
          key: 'generators',
          label: 'Cayley Generators',
          value: d.generators.map((g) => g.label).join(', '),
          badge: `${d.cayleyEdges.length} Cayley edges`,
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    const elements = d?.elements || [];
    const table = d?.table || [];
    const maxN = Math.min(elements.length, 12);
    const channels = elements.slice(0, maxN).map((el, idx) => ({
      index: idx,
      label: el.label,
      pitchIndex: idx,
      freqRatio: 1 + (el.order / Math.max(2, d.stats?.exponent || 4)) * 0.75 + idx * 0.04,
    }));

    const steps = [];
    for (let i = 0; i < maxN; i += 1) {
      const voices = [];
      // Sound each generator product g * s_k as an algebraic chord
      for (const gen of d.generators || []) {
        const prod = table[i]?.[gen.elemIdx];
        if (Number.isInteger(prod) && prod < maxN) {
          voices.push({
            channel: prod,
            weight: prod === 0 ? 1.15 : 0.88,
            label: `${elements[i].label}·${gen.label}=${elements[prod].label}`,
          });
        }
      }
      if (voices.length === 0) {
        voices.push({ channel: i % Math.max(1, maxN), weight: 0.85, label: elements[i].label });
      }
      steps.push({
        index: i,
        label: elements[i].label,
        durationMult: elements[i].inSubgroup ? 1.15 : 0.9,
        voices,
      });
    }

    return normalizeSoundproofSpec({
      structureId: ALGEBRA_GROUPS_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Cayley Soundproof`,
      axisTimeLabel: 'Group Elements g ∈ G',
      axisPitchLabel: 'Generator Products g·s ∈ G',
      dualityTheorem:
        'Transposing the Cayley action matrix exchanges left/right group multiplication (G ↔ Gᵒᵖ, identical iff G is Abelian).',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    const elements = d?.elements || [];
    const n = elements.length;
    const adj = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const e of d?.cayleyEdges || []) {
      adj[e.from][e.to] = 1;
      if (!e.directed) adj[e.to][e.from] = 1;
    }
    // Coset partition hyperedges as binary incidence matrix!
    const cosets = d?.cosets || [];
    const inc =
      cosets.length > 1
        ? cosets.map((c) => {
            const row = new Array(n).fill(0);
            for (const m of c.members) row[m] = 1;
            return row;
          })
        : (d?.cayleyEdges || []).slice(0, 24).map((e) => {
            const row = new Array(n).fill(0);
            row[e.from] = 1;
            row[e.to] = 1;
            return row;
          });

    const tableRows = [];
    for (let i = 0; i < Math.min(n, 12); i += 1) {
      const rowObj = { element: elements[i].label };
      for (let j = 0; j < Math.min(n, 12); j += 1) {
        rowObj[elements[j].label] = elements[d.table[i][j]]?.label || '';
      }
      tableRows.push(rowObj);
    }

    return {
      name: instance.name,
      structureId: ALGEBRA_GROUPS_PLUGIN_ID,
      incidenceMatrix: inc,
      adjacencyMatrix: adj,
      colLabels: elements.map((e) => e.label),
      rowLabels:
        cosets.length > 1
          ? cosets.map((c) => `${elements[c.rep]?.label}H`)
          : inc.map((_, idx) => `e${idx + 1}`),
      tableRows,
      payload: {
        presetId: instance.presetId,
        key: d.key,
        table: d.table,
        elements: elements.map((e) => e.label),
      },
    };
  },

  fromCanonicalExchange(exchange) {
    const n = clampInt(exchange?.colLabels?.length || exchange?.adjacencyMatrix?.length || 6, 3, 12, 6);
    if (exchange?.payload?.presetId) {
      return this.getPreset(exchange.payload.presetId, { groupOrder: n });
    }
    return this.getPreset('cyclic-zn', { groupOrder: n });
  },
};
