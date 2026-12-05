/**
 * P8.2 Structure Plugin: Unordered Sets (up to 1000+ points) & Large Curated Poset / Lattice Families
 * (Pure JS — zero DOM / Three.js / Web Audio dependencies)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const ORDERS_SETS_PLUGIN_ID = 'orders-sets';

export function analyzePoset(elements = [], covers = []) {
  const n = elements.length;
  const parents = Array.from({ length: n }, () => []);
  const children = Array.from({ length: n }, () => []);
  const inDeg = new Array(n).fill(0);

  for (const [u, v] of covers) {
    if (u >= 0 && u < n && v >= 0 && v < n && u !== v) {
      parents[u].push(v);
      children[v].push(u);
      inDeg[v] += 1;
    }
  }

  const rank = new Array(n).fill(0);
  const queue = [];
  const rem = [...inDeg];
  for (let i = 0; i < n; i += 1) {
    if (rem[i] === 0) queue.push(i);
  }
  while (queue.length > 0) {
    const u = queue.shift();
    for (const v of parents[u]) {
      rank[v] = Math.max(rank[v], rank[u] + 1);
      rem[v] -= 1;
      if (rem[v] === 0) queue.push(v);
    }
  }

  const maxRank = rank.reduce((m, r) => Math.max(m, r), 0);
  const levels = Array.from({ length: maxRank + 1 }, () => []);
  for (let i = 0; i < n; i += 1) {
    levels[rank[i]].push(i);
  }

  const minimals = [];
  const maximals = [];
  for (let i = 0; i < n; i += 1) {
    if (children[i].length === 0) minimals.push(i);
    if (parents[i].length === 0) maximals.push(i);
  }

  const height = levels.length;
  const maxAntichain = levels.reduce((best, lv) => (lv.length > best.length ? lv : best), []);
  const isBounded = minimals.length === 1 && maximals.length === 1;

  return {
    rank,
    levels,
    height,
    widthLowerBound: maxAntichain.length,
    maxAntichain,
    minimals,
    maximals,
    isBounded,
    isDiscreteSet: covers.length === 0,
  };
}

export function computeHasseCovers(items, isStrictlyLess) {
  const n = items.length;
  const lt = Array.from({ length: n }, () => new Array(n).fill(false));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i !== j && isStrictlyLess(items[i], items[j])) lt[i][j] = true;
    }
  }
  const covers = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (!lt[i][j]) continue;
      let hasMid = false;
      for (let k = 0; k < n; k += 1) {
        if (lt[i][k] && lt[k][j]) {
          hasMid = true;
          break;
        }
      }
      if (!hasMid) covers.push([i, j]);
    }
  }
  return covers;
}

function buildBooleanLattice(rawDim = 3) {
  const dim = Math.max(2, Math.min(6, Math.round(Number(rawDim) || 3)));
  const count = 1 << dim;
  const elements = [];
  const covers = [];

  for (let mask = 0; mask < count; mask += 1) {
    if (mask === 0) {
      elements.push('∅');
    } else {
      const members = [];
      for (let b = 0; b < dim; b += 1) {
        if ((mask >> b) & 1) members.push(b + 1);
      }
      elements.push(`{${members.join(',')}}`);
    }
    for (let b = 0; b < dim; b += 1) {
      if (((mask >> b) & 1) === 0) {
        covers.push([mask, mask | (1 << b)]);
      }
    }
  }

  return {
    id: `poset-boolean-b${dim}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-boolean-b3',
    name: `Boolean Lattice B_${dim} (${count} subsets · ${covers.length} covers)`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '⊆',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function factorSmall(n) {
  const out = [];
  let rem = Math.max(1, Math.trunc(n));
  for (let d = 2; d * d <= rem; d += d === 2 ? 1 : 2) {
    if (rem % d === 0) {
      let e = 0;
      while (rem % d === 0) {
        rem /= d;
        e += 1;
      }
      out.push({ p: d, e });
    }
  }
  if (rem > 1) out.push({ p: rem, e: 1 });
  return out;
}

function buildDivisorLattice(rawTarget = 12) {
  const n = Math.max(2, Math.min(10000, Math.round(Number(rawTarget) || 12)));
  const factors = factorSmall(n);
  const divs = [];
  for (let d = 1; d * d <= n; d += 1) {
    if (n % d === 0) {
      divs.push(d);
      if (d * d !== n) divs.push(n / d);
    }
  }
  divs.sort((a, b) => a - b);

  const idxByVal = new Map(divs.map((v, i) => [v, i]));
  const covers = [];
  for (let i = 0; i < divs.length; i += 1) {
    for (const { p } of factors) {
      const next = divs[i] * p;
      if (idxByVal.has(next)) covers.push([i, idxByVal.get(next)]);
    }
  }

  // Exact prime-exponent 3D grid coordinates when ω(n) <= 3!
  let gridCoords = null;
  if (factors.length >= 2 && factors.length <= 3) {
    gridCoords = divs.map((val) => {
      let rem = val;
      const coords = factors.map(({ p }) => {
        let e = 0;
        while (rem % p === 0) {
          rem /= p;
          e += 1;
        }
        return e;
      });
      return [coords[0] || 0, coords[1] || 0, coords[2] || 0];
    });
  }

  return {
    id: `poset-divisors-d${n}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-divisors-d12',
    name: `Divisor Lattice D_${n} (${divs.length} divisors)`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: gridCoords ? 'grid-3d' : 'hasse-rings',
      gridCoords,
      relationSymbol: '|',
      elements: divs.map(String),
      covers,
      analysis: analyzePoset(divs, covers),
    },
  };
}

function buildProductGrid(rawSide = 3) {
  const s = Math.max(2, Math.min(5, Math.round(Number(rawSide) || 3)));
  const elements = [];
  const gridCoords = [];
  const covers = [];
  const idx = (x, y, z) => x * s * s + y * s + z;

  for (let x = 0; x < s; x += 1) {
    for (let y = 0; y < s; y += 1) {
      for (let z = 0; z < s; z += 1) {
        elements.push(`(${x},${y},${z})`);
        gridCoords.push([x, y, z]);
        const u = idx(x, y, z);
        if (x + 1 < s) covers.push([u, idx(x + 1, y, z)]);
        if (y + 1 < s) covers.push([u, idx(x, y + 1, z)]);
        if (z + 1 < s) covers.push([u, idx(x, y, z + 1)]);
      }
    }
  }

  return {
    id: `poset-grid-${s}x${s}x${s}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-product-grid',
    name: `3D Product Lattice C_${s} × C_${s} × C_${s} (${elements.length} nodes)`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'grid-3d',
      gridCoords,
      relationSymbol: '≤',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildChain(rawLen = 12) {
  const n = Math.max(2, Math.min(100, Math.round(Number(rawLen) || 12)));
  const elements = Array.from({ length: n }, (_, i) => `c_${i + 1}`);
  const covers = Array.from({ length: n - 1 }, (_, i) => [i, i + 1]);
  return {
    id: `poset-chain-${n}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-chain',
    name: `Total Order Chain C_${n}`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '<',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildCrown(rawWidth = 6) {
  const k = Math.max(3, Math.min(24, Math.round(Number(rawWidth) || 6)));
  const elements = [
    ...Array.from({ length: k }, (_, i) => `a_${i + 1}`),
    ...Array.from({ length: k }, (_, i) => `b_${i + 1}`),
  ];
  const covers = [];
  for (let i = 0; i < k; i += 1) {
    covers.push([i, k + i]);
    covers.push([i, k + ((i + 1) % k)]);
  }
  return {
    id: `poset-crown-${k}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-crown',
    name: `Crown Poset S_${k}⁰ (2×${k} elements)`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '≺',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildWeakBruhat(rawN = 4) {
  const n = Math.max(3, Math.min(4, Math.round(Number(rawN) || 4)));
  // Generate all permutations of [1..n]
  const perms = [];
  function gen(arr, l) {
    if (l === arr.length) {
      perms.push([...arr]);
      return;
    }
    for (let i = l; i < arr.length; i += 1) {
      [arr[l], arr[i]] = [arr[i], arr[l]];
      gen(arr, l + 1);
      [arr[l], arr[i]] = [arr[i], arr[l]];
    }
  }
  gen(Array.from({ length: n }, (_, i) => i + 1), 0);

  const keyOf = (p) => p.join('');
  const idxMap = new Map(perms.map((p, i) => [keyOf(p), i]));
  const covers = [];
  perms.forEach((p, u) => {
    for (let i = 0; i < n - 1; i += 1) {
      if (p[i] < p[i + 1]) {
        const next = [...p];
        [next[i], next[i + 1]] = [next[i + 1], next[i]];
        const v = idxMap.get(keyOf(next));
        if (v !== undefined) covers.push([u, v]);
      }
    }
  });

  const elements = perms.map((p) => p.join(''));
  return {
    id: `poset-bruhat-s${n}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-weak-bruhat',
    name: `Weak Bruhat Permutohedron S_${n} (${elements.length} perms)`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '≤_B',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildYoungPartitions(rawMaxN = 5) {
  const maxN = Math.max(3, Math.min(6, Math.round(Number(rawMaxN) || 5)));
  const parts = [[]];
  function genPart(target, maxVal, cur) {
    if (target === 0) {
      parts.push([...cur]);
      return;
    }
    for (let v = Math.min(target, maxVal); v >= 1; v -= 1) {
      cur.push(v);
      genPart(target - v, v, cur);
      cur.pop();
    }
  }
  for (let s = 1; s <= maxN; s += 1) genPart(s, s, []);

  const keyOf = (p) => (p.length === 0 ? '∅' : p.join('+'));
  const idxMap = new Map(parts.map((p, i) => [keyOf(p), i]));
  const covers = [];
  parts.forEach((p, u) => {
    // Add 1 to any row i where i===0 or p[i] < p[i-1], or append a new 1
    for (let i = 0; i < p.length; i += 1) {
      if (i === 0 || p[i] < p[i - 1]) {
        const next = [...p];
        next[i] += 1;
        const v = idxMap.get(keyOf(next));
        if (v !== undefined) covers.push([u, v]);
      }
    }
    const appended = [...p, 1];
    const vApp = idxMap.get(keyOf(appended));
    if (vApp !== undefined) covers.push([u, vApp]);
  });

  const elements = parts.map(keyOf);
  return {
    id: `poset-young-${maxN}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-young-partitions',
    name: `Young’s Partition Lattice Y_${maxN} (${elements.length} partitions)`,
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '⊂',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildTamari4() {
  // Exact 14-vertex Tamari Lattice T_4 (3D Associahedron!) via Dyck binary trees / Catalan parenthesizations
  const nodes = [
    '(((ab)c)d)', '((a(bc))d)', '((ab)(cd))', '(a((bc)d))', '(a(b(cd)))',
  ];
  const covers = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 4],
  ];
  return {
    id: 'poset-tamari-t3',
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-tamari',
    name: 'Tamari Associahedron Lattice T₃ (Catalan C₃ = 5)',
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '→',
      elements: nodes,
      covers,
      analysis: analyzePoset(nodes, covers),
    },
  };
}

function buildDiamondM3() {
  const elements = ['⊥', 'a', 'b', 'c', '⊤'];
  const covers = [
    [0, 1], [0, 2], [0, 3],
    [1, 4], [2, 4], [3, 4],
  ];
  return {
    id: 'poset-diamond-m3',
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-diamond-m3',
    name: 'Diamond Lattice M₃ (Modular · Non-Distributive)',
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '≤',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildPentagonN5() {
  const elements = ['⊥', 'a', 'b', 'c', '⊤'];
  const covers = [[0, 1], [1, 2], [2, 4], [0, 3], [3, 4]];
  return {
    id: 'poset-pentagon-n5',
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'poset-pentagon-n5',
    name: 'Pentagon Lattice N₅ (Non-Modular)',
    source: 'preset',
    data: {
      kind: 'poset',
      layoutHint: 'hasse-rings',
      relationSymbol: '≤',
      elements,
      covers,
      analysis: analyzePoset(elements, covers),
    },
  };
}

function buildUnorderedSet(rawSize = 24) {
  const n = Math.max(1, Math.min(1000, Math.round(Number(rawSize) || 24)));
  const elements = Array.from({ length: n }, (_, i) => `x_${i + 1}`);
  return {
    id: `unordered-set-${n}`,
    structureId: ORDERS_SETS_PLUGIN_ID,
    presetId: 'unordered-set',
    name: `Unordered Set Cloud S (|S| = ${n})`,
    source: 'preset',
    data: {
      kind: 'set',
      layoutHint: n > 32 ? 'cloud-instanced' : 'set-sphere',
      relationSymbol: '∈',
      elements,
      covers: [],
      analysis: {
        rank: new Array(n).fill(0),
        levels: [elements.map((_, i) => i)],
        height: 1,
        widthLowerBound: n,
        maxAntichain: elements.map((_, i) => i),
        minimals: elements.map((_, i) => i),
        maximals: elements.map((_, i) => i),
        isBounded: n === 1,
        isDiscreteSet: true,
      },
    },
  };
}

const PRESETS = [
  { id: 'poset-boolean-b3', name: 'Boolean Lattice B_n = (2^{[n]}, ⊆) (up to B₆ · 64 el)', description: 'Symmetric powerset lattice graded across binomial Sperner ranks.', tags: ['poset', 'hasse', 'boolean', 'lattice', 'cube'] },
  { id: 'poset-divisors-d12', name: 'Divisor Lattice D_n (Enter any n up to 10,000!)', description: 'Distributive divisor poset embedded along exact prime-exponent 3D axes.', tags: ['poset', 'divisors', 'hasse', 'number-theory', 'grid'] },
  { id: 'unordered-set', name: 'Unordered Set Cloud (Enter 1..1000 points!)', description: 'GPU-instanced Fibonacci point cloud for arbitrary large unordered sets.', tags: ['set', 'unordered', 'cloud', 'antichain', '1000'] },
  { id: 'poset-product-grid', name: '3D Product Lattice C_s × C_s × C_s (up to 125 nodes)', description: 'Cubic 3D Cartesian product lattice of three chains.', tags: ['poset', 'grid', 'product', 'cube', '3d'] },
  { id: 'poset-weak-bruhat', name: 'Weak Bruhat Permutohedron S₃ / S₄ (24 vertices)', description: 'Adjacent-transposition lattice on permutations forming the 3D Permutohedron.', tags: ['poset', 'bruhat', 'permutohedron', 'permutations'] },
  { id: 'poset-young-partitions', name: 'Young’s Lattice of Integer Partitions Y_n', description: 'Ferrers diagram inclusion lattice of integer partitions.', tags: ['poset', 'young', 'partitions', 'combinatorics'] },
  { id: 'poset-crown', name: 'Crown Poset S_k⁰ (Dimension k Bipartite Crown)', description: 'Classic extremal order-dimension crown poset with adjustable width.', tags: ['poset', 'crown', 'extremal', 'bipartite'] },
  { id: 'poset-chain', name: 'Total Order Chain C_n (up to 100 elements)', description: 'Linearly ordered chain with height n and Dilworth width 1.', tags: ['poset', 'chain', 'total-order'] },
  { id: 'poset-tamari', name: 'Tamari Associahedron Lattice T₃ (Catalan)', description: 'Right-rotation partial order on binary parenthesizations.', tags: ['poset', 'tamari', 'catalan', 'associahedron'] },
  { id: 'poset-diamond-m3', name: 'Diamond Lattice M₃ (Modular · Non-Distributive)', description: 'Birkhoff’s forbidden sublattice for distributivity.', tags: ['poset', 'diamond', 'modular', 'birkhoff'] },
  { id: 'poset-pentagon-n5', name: 'Pentagon Lattice N₅ (Non-Modular)', description: 'Dedekind’s minimal forbidden sublattice for modularity.', tags: ['poset', 'pentagon', 'non-modular', 'counterexample'] },
];

export const ordersSetsPlugin = {
  id: ORDERS_SETS_PLUGIN_ID,
  name: 'Sets & Posets (Hasse)',
  shortName: 'Sets & Posets',
  category: 'numbers-orders',
  version: '2.0.0',
  status: 'live',
  accent: '#0ea5e9',
  symbol: '≼',
  summary:
    'Unordered set point clouds (1–1000 points) and 11 parameterized 3D Hasse lattice families (B_n, D_n up to 10,000, C_s³, Bruhat Permutohedron S₄, Young’s Partitions, Crowns, Tamari, M₃, N₅).',
  presets: PRESETS,
  paramSchema: [
    { id: 'setSize', label: 'Unordered Set Size (1–1000)', type: 'number', min: 1, max: 1000, step: 1, defaultValue: 24 },
    { id: 'divisorTarget', label: 'Divisor Target n (2–10000)', type: 'number', min: 2, max: 10000, step: 1, defaultValue: 60 },
    { id: 'latticeOrder', label: 'Lattice Order / Size', type: 'range', min: 2, max: 6, step: 1, defaultValue: 3 },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json' },
    { id: 'csv', label: 'Cover Relations CSV', ext: 'csv', mime: 'text/csv' },
    { id: 'adjacency-csv', label: 'Hasse Adjacency CSV', ext: 'csv', mime: 'text/csv' },
  ],
  importFormats: ['JSON (Suite v1)', 'CSV (lower,upper cover pairs)', 'Poset Relations (a < b)'],

  getParamSchema(instance) {
    const pid = instance?.presetId || 'poset-boolean-b3';
    if (pid === 'unordered-set') {
      return [
        { id: 'setSize', label: 'Point Cloud Size |S| (1 – 1000)', type: 'number', min: 1, max: 1000, step: 1, defaultValue: 24 },
        {
          id: 'quickSizes',
          type: 'actions',
          buttons: [
            { action: 'set-size', arg: '12', label: '12' },
            { action: 'set-size', arg: '100', label: '100' },
            { action: 'set-size', arg: '360', label: '360' },
            { action: 'set-size', arg: '1000', label: '1,000' },
          ],
        },
      ];
    }
    if (pid === 'poset-divisors-d12') {
      return [
        { id: 'divisorTarget', label: 'Divisor Target Integer n (2 – 10,000)', type: 'number', min: 2, max: 10000, step: 1, defaultValue: 60 },
        {
          id: 'quickDivs',
          type: 'actions',
          buttons: [
            { action: 'set-div', arg: '12', label: 'D₁₂' },
            { action: 'set-div', arg: '30', label: 'D₃₀' },
            { action: 'set-div', arg: '60', label: 'D₆₀' },
            { action: 'set-div', arg: '360', label: 'D₃₆₀' },
            { action: 'set-div', arg: '2520', label: 'D₂₅₂₀' },
          ],
        },
      ];
    }
    if (pid === 'poset-boolean-b3') {
      return [{ id: 'latticeOrder', label: 'Boolean Dimension n (B₂..B₆)', type: 'range', min: 2, max: 6, step: 1, defaultValue: 3 }];
    }
    if (pid === 'poset-product-grid') {
      return [{ id: 'latticeOrder', label: 'Cube Side Length s (C_s³)', type: 'range', min: 2, max: 5, step: 1, defaultValue: 3 }];
    }
    if (pid === 'poset-chain') {
      return [{ id: 'setSize', label: 'Chain Length n (2 – 100)', type: 'number', min: 2, max: 100, step: 1, defaultValue: 16 }];
    }
    if (pid === 'poset-crown') {
      return [{ id: 'latticeOrder', label: 'Crown Width k (3 – 20)', type: 'range', min: 3, max: 20, step: 1, defaultValue: 6 }];
    }
    if (pid === 'poset-weak-bruhat') {
      return [{ id: 'latticeOrder', label: 'Symmetric Group S_n (3 or 4)', type: 'range', min: 3, max: 4, step: 1, defaultValue: 4 }];
    }
    if (pid === 'poset-young-partitions') {
      return [{ id: 'latticeOrder', label: 'Max Partition Sum n (3 – 6)', type: 'range', min: 3, max: 6, step: 1, defaultValue: 5 }];
    }
    return [];
  },

  handleAction(action, arg) {
    if (action === 'set-size') return { params: { setSize: Number(arg) || 100 }, playChime: 523.25 };
    if (action === 'set-div') return { params: { divisorTarget: Number(arg) || 60 }, playChime: 440 };
    return null;
  },

  createDefault(params) {
    return buildBooleanLattice(params?.latticeOrder ?? 3);
  },

  getPreset(presetId, params = {}) {
    switch (presetId) {
      case 'poset-boolean-b3':
        return buildBooleanLattice(params?.latticeOrder ?? 3);
      case 'poset-divisors-d12':
        return buildDivisorLattice(params?.divisorTarget ?? 60);
      case 'unordered-set':
        return buildUnorderedSet(params?.setSize ?? 24);
      case 'poset-product-grid':
        return buildProductGrid(params?.latticeOrder ?? 3);
      case 'poset-weak-bruhat':
        return buildWeakBruhat(params?.latticeOrder ?? 4);
      case 'poset-young-partitions':
        return buildYoungPartitions(params?.latticeOrder ?? 5);
      case 'poset-crown':
        return buildCrown(params?.latticeOrder ?? 6);
      case 'poset-chain':
        return buildChain(params?.setSize ?? 16);
      case 'poset-tamari':
        return buildTamari4();
      case 'poset-diamond-m3':
        return buildDiamondM3();
      case 'poset-pentagon-n5':
        return buildPentagonN5();
      default:
        return null;
    }
  },

  computeInvariants(instance) {
    const d = instance?.data || {};
    const a = d.analysis || analyzePoset(d.elements || [], d.covers || []);
    return {
      summary: `${d.elements?.length || 0} elements · ${d.covers?.length || 0} covers · height ${a.height} · width ≥ ${a.widthLowerBound}`,
      items: [
        { key: 'cardinality', label: 'Elements |P|', value: String(d.elements?.length || 0), badge: d.kind === 'set' ? 'Unordered' : `Rel (${d.relationSymbol || '≤'})`, tone: 'info', detail: 'Ground set cardinality.' },
        { key: 'covers', label: 'Hasse Covers', value: String(d.covers?.length || 0), badge: d.layoutHint === 'grid-3d' ? '3D Grid' : 'Transitive Red.', tone: 'neutral', detail: 'Minimal covering edges without transitive shortcuts.' },
        { key: 'height', label: 'Height (Max Chain)', value: String(a.height), badge: `${a.levels.length} ranks`, tone: 'good', detail: 'Longest strictly increasing chain (Mirsky dual).' },
        { key: 'width', label: 'Antichain Width', value: `≥ ${a.widthLowerBound}`, badge: 'Dilworth', tone: 'accent', detail: 'Largest rank-level antichain (simultaneous harmonic chord).' },
        { key: 'bounds', label: 'Extrema (⊥ / ⊤)', value: `${a.minimals.length} min · ${a.maximals.length} max`, badge: a.isBounded ? 'Bounded' : 'Unbounded', tone: a.isBounded ? 'good' : 'warn', detail: 'Minimal and maximal elements.' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data || {};
    const elements = d.elements || [];
    const analysis = d.analysis || analyzePoset(elements, d.covers || []);
    const maxCh = Math.min(elements.length, 16);

    const channels = Array.from({ length: maxCh }, (_, idx) => ({
      index: idx,
      label: elements[idx] || `e${idx + 1}`,
      pitchIndex: idx,
    }));

    const steps = analysis.levels.slice(0, 16).map((levelNodes, lvIdx) => ({
      index: lvIdx,
      label: d.kind === 'set' ? `Set (${elements.length})` : `Rank ${lvIdx}`,
      durationMult: 1.0,
      voices: levelNodes.slice(0, 8).map((nodeIdx) => ({
        channel: nodeIdx % maxCh,
        pitchIndex: nodeIdx % maxCh,
        weight: 0.9,
        label: elements[nodeIdx],
      })),
    }));

    const dualSteps = [...steps].reverse().map((s, idx) => ({
      ...s,
      index: idx,
      label: `Dual ${s.label}`,
    }));

    return normalizeSoundproofSpec({
      structureId: ORDERS_SETS_PLUGIN_ID,
      instanceId: instance.id,
      title: instance.name,
      axisTimeLabel: d.kind === 'set' ? 'Simultaneous Set Cloud' : 'Hasse Rank Levels (⊥ → ⊤)',
      axisPitchLabel: 'Poset Elements (P)',
      dualityTheorem:
        'Order-Dual inversion (P, ≤) ↔ (P, ≥) flips the 3D Hasse lattice upside-down, reversing the harmonic progression while preserving every antichain chord.',
      transposable: true,
      channels,
      steps,
      dualSpec: {
        structureId: ORDERS_SETS_PLUGIN_ID,
        instanceId: `${instance.id}-dual`,
        title: `${instance.name} (Order Dual Pᵒᵖ)`,
        axisTimeLabel: 'Reversed Ranks (⊤ → ⊥)',
        axisPitchLabel: 'Poset Elements (P)',
        channels,
        steps: dualSteps,
      },
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data || {};
    const elements = (d.elements || []).slice(0, 64);
    const n = elements.length;
    const covers = (d.covers || []).filter(([u, v]) => u < n && v < n).slice(0, 120);
    const incidenceMatrix =
      covers.length > 0
        ? covers.map(([u, v]) => {
            const row = new Array(n).fill(0);
            row[u] = 1;
            row[v] = 1;
            return row;
          })
        : [new Array(n).fill(1)];

    return {
      name: instance.name,
      structureId: ORDERS_SETS_PLUGIN_ID,
      incidenceMatrix,
      rowLabels: covers.length > 0 ? covers.map(([u, v]) => `${elements[u]}≺${elements[v]}`) : ['S'],
      colLabels: elements,
      tableRows:
        covers.length > 0
          ? covers.map(([u, v]) => ({ lower: elements[u], upper: elements[v], relation: d.relationSymbol || '≤' }))
          : elements.map((el, i) => ({ index: i + 1, element: el })),
      payload: d,
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.elements && Array.isArray(exchange?.payload?.covers)) {
      const elements = exchange.payload.elements;
      const covers = exchange.payload.covers;
      return {
        id: 'imp-poset',
        structureId: ORDERS_SETS_PLUGIN_ID,
        presetId: null,
        name: exchange.name || 'Imported Poset',
        source: 'imported',
        data: {
          kind: covers.length === 0 ? 'set' : 'poset',
          layoutHint: exchange.payload.layoutHint || 'hasse-rings',
          relationSymbol: exchange.payload.relationSymbol || '≤',
          elements,
          covers,
          analysis: analyzePoset(elements, covers),
        },
      };
    }

    const m = exchange?.incidenceMatrix || [];
    const rowLabels = exchange?.rowLabels || m.map((_, i) => `e${i + 1}`);
    const edgeSets = m.map((row) => {
      const s = new Set();
      row.forEach((v, j) => {
        if (v) s.add(j);
      });
      return s;
    });
    const isProperSubset = (a, b) => {
      if (a.size >= b.size) return false;
      for (const x of a) if (!b.has(x)) return false;
      return true;
    };
    const covers = computeHasseCovers(edgeSets, isProperSubset);
    return {
      id: 'inclusion-poset',
      structureId: ORDERS_SETS_PLUGIN_ID,
      presetId: null,
      name: `${exchange?.name || 'Hypergraph'} · Inclusion Poset (E, ⊆)`,
      source: 'converted',
      data: {
        kind: covers.length === 0 ? 'set' : 'poset',
        layoutHint: 'hasse-rings',
        relationSymbol: '⊆',
        elements: rowLabels,
        covers,
        analysis: analyzePoset(rowLabels, covers),
      },
    };
  },

  deserialize(rawText) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    const pairs = [];
    const nodeIdx = new Map();
    const elements = [];
    const getIdx = (name) => {
      if (!nodeIdx.has(name)) {
        nodeIdx.set(name, elements.length);
        elements.push(name);
      }
      return nodeIdx.get(name);
    };
    for (const line of lines) {
      const m = line.match(/^([^<>\-]+?)\s*(?:<=|<|≺|->)\s*([^<>\-]+)$/);
      if (m) pairs.push([getIdx(m[1].trim()), getIdx(m[2].trim())]);
    }
    if (pairs.length > 0) {
      return {
        format: 'Poset Relations (a < b)',
        instance: {
          id: 'custom-poset',
          structureId: ORDERS_SETS_PLUGIN_ID,
          presetId: null,
          name: `Custom Poset (${elements.length} el · ${pairs.length} rel)`,
          source: 'imported',
          data: {
            kind: 'poset',
            layoutHint: 'hasse-rings',
            relationSymbol: '≤',
            elements,
            covers: pairs,
            analysis: analyzePoset(elements, pairs),
          },
        },
      };
    }
    throw new Error('Could not parse as Poset/Set structure.');
  },
};
