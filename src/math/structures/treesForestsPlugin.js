/**
 * P8.4 Pure-JS Plugin: Rooted/Unrooted Trees, Prefix Tries, Heaps & Forests
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const TREES_FORESTS_PLUGIN_ID = 'trees-forests';

const DEFAULT_TRIE_WORDS = 'graph, graphoid, grid, group, tree, trie, torus, tensor, tempo';

function clampInt(n, lo, hi, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Computes exact tree/forest metrics + 3D layout coordinates (tiered cone, radial canopy, or planar).
 */
export function layoutTreeForest(nodes, edges, { layoutMode = 'cone', traversal = 'bfs' } = {}) {
  const adj = new Map();
  const childrenMap = new Map();
  const parentMap = new Map();
  for (const n of nodes) {
    adj.set(n.id, []);
    childrenMap.set(n.id, []);
  }
  for (const e of edges) {
    if (adj.has(e.from) && adj.has(e.to)) {
      adj.get(e.from).push(e.to);
      adj.get(e.to).push(e.from);
      childrenMap.get(e.from).push(e.to);
      parentMap.set(e.to, e.from);
    }
  }

  const roots = nodes.filter((n) => !parentMap.has(n.id)).map((n) => n.id);
  if (roots.length === 0 && nodes.length > 0) roots.push(nodes[0].id);

  // Depth & component assignment via BFS from each root
  const depthMap = new Map();
  const compMap = new Map();
  const bfsOrder = [];
  let maxDepth = 0;

  roots.forEach((rootId, compIdx) => {
    const q = [{ id: rootId, depth: 0 }];
    const visited = new Set([rootId]);
    while (q.length > 0) {
      const { id, depth } = q.shift();
      depthMap.set(id, depth);
      compMap.set(id, compIdx);
      bfsOrder.push(id);
      if (depth > maxDepth) maxDepth = depth;
      for (const ch of childrenMap.get(id) || []) {
        if (!visited.has(ch)) {
          visited.add(ch);
          q.push({ id: ch, depth: depth + 1 });
        }
      }
    }
  });

  // DFS Pre-Order & Post-Order
  const dfsPre = [];
  const dfsPost = [];
  const visitDfs = (id, seen) => {
    seen.add(id);
    dfsPre.push(id);
    for (const ch of childrenMap.get(id) || []) {
      if (!seen.has(ch)) visitDfs(ch, seen);
    }
    dfsPost.push(id);
  };
  const seenDfs = new Set();
  for (const r of roots) {
    if (!seenDfs.has(r)) visitDfs(r, seenDfs);
  }

  const traversalOrder =
    traversal === 'dfs-pre' ? dfsPre : traversal === 'dfs-post' ? dfsPost : bfsOrder;

  // Group nodes by component & depth for clean 3D layout
  const compCount = Math.max(1, roots.length);
  const byCompDepth = new Map();
  for (const n of nodes) {
    const c = compMap.get(n.id) ?? 0;
    const d = depthMap.get(n.id) ?? 0;
    const key = `${c}:${d}`;
    if (!byCompDepth.has(key)) byCompDepth.set(key, []);
    byCompDepth.get(key).push(n.id);
  }

  const posMap = new Map();
  const heightSpan = 2.65;
  const maxD = Math.max(1, maxDepth);

  for (let c = 0; c < compCount; c += 1) {
    const compOffsetX = compCount > 1 ? ((c / (compCount - 1)) - 0.5) * 3.4 : 0;
    const compScale = compCount > 1 ? 0.68 : 1.0;

    for (let d = 0; d <= maxDepth; d += 1) {
      const level = byCompDepth.get(`${c}:${d}`) || [];
      const count = level.length;
      const y = heightSpan * 0.5 - (d / maxD) * heightSpan;

      level.forEach((id, i) => {
        if (layoutMode === 'planar') {
          const width = Math.min(3.6, Math.max(0.8, count * 0.48)) * compScale;
          const x = compOffsetX + (count > 1 ? ((i / (count - 1)) - 0.5) * width : 0);
          posMap.set(id, [x, y, 0]);
        } else if (layoutMode === 'radial') {
          const r = d === 0 ? 0 : (0.35 + (d / maxD) * 1.65) * compScale;
          const ang = (i / Math.max(1, count)) * Math.PI * 2 + d * 0.42;
          posMap.set(id, [compOffsetX + Math.cos(ang) * r, (0.35 - (d / maxD) * 0.7), Math.sin(ang) * r]);
        } else {
          // 'cone': iconic 3D hierarchical cone
          const r = d === 0 ? 0 : (0.38 + (d / maxD) * 1.48) * compScale;
          const ang = (i / Math.max(1, count)) * Math.PI * 2 + d * 0.55;
          posMap.set(id, [compOffsetX + Math.cos(ang) * r, y, Math.sin(ang) * r]);
        }
      });
    }
  }

  let leaves = 0;
  let maxBranch = 0;
  const positionedNodes = nodes.map((n) => {
    const ch = childrenMap.get(n.id) || [];
    if (ch.length === 0) leaves += 1;
    if (ch.length > maxBranch) maxBranch = ch.length;
    return {
      ...n,
      depth: depthMap.get(n.id) ?? 0,
      component: compMap.get(n.id) ?? 0,
      isRoot: roots.includes(n.id),
      isLeaf: ch.length === 0,
      orderIndex: Math.max(0, traversalOrder.indexOf(n.id)),
      pos: posMap.get(n.id) || [0, 0, 0],
    };
  });

  return {
    nodes: positionedNodes,
    edges,
    roots,
    traversalOrder,
    stats: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      components: compCount,
      height: maxDepth,
      leaves,
      maxBranching: maxBranch,
      eulerCheck: nodes.length - edges.length === compCount,
    },
  };
}

function buildBST(nodeCount) {
  const n = clampInt(nodeCount ?? 15, 3, 63, 15);
  const nodes = [];
  const edges = [];
  const buildRange = (lo, hi, parentId) => {
    if (lo > hi) return;
    const mid = Math.floor((lo + hi) / 2);
    const id = `n${mid}`;
    nodes.push({ id, label: String(mid), value: mid });
    if (parentId) edges.push({ from: parentId, to: id });
    buildRange(lo, mid - 1, id);
    buildRange(mid + 1, hi, id);
  };
  buildRange(1, n, null);
  return { title: `Balanced AVL / BST (${n} Keys)`, nodes, edges };
}

function buildPrefixTrie(wordsText) {
  const words = String(wordsText || DEFAULT_TRIE_WORDS)
    .split(/[,\n;\s]+/)
    .map((w) => w.trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
    .slice(0, 18);
  const list = words.length ? words : ['graph', 'grid', 'tree', 'trie'];

  const nodes = [{ id: 'root', label: '∅', value: 0, isWord: false }];
  const edges = [];
  const childLookup = new Map();
  let nextId = 1;

  for (const word of list) {
    let cur = 'root';
    for (let i = 0; i < Math.min(word.length, 10); i += 1) {
      const ch = word[i];
      const key = `${cur}:${ch}`;
      let nxt = childLookup.get(key);
      if (!nxt) {
        nxt = `t${nextId++}`;
        childLookup.set(key, nxt);
        nodes.push({ id: nxt, label: ch, value: ch.charCodeAt(0) - 96, isWord: false });
        edges.push({ from: cur, to: nxt, label: ch });
      }
      cur = nxt;
    }
    const endNode = nodes.find((x) => x.id === cur);
    if (endNode) {
      endNode.isWord = true;
      endNode.label = `${endNode.label}★`;
    }
  }
  return { title: `Lexical Prefix Trie (${list.length} Words · ${nodes.length} Nodes)`, nodes, edges };
}

function buildPhylogeneticTree() {
  const nodes = [
    { id: 'struct', label: 'Structures' },
    { id: 'algebra', label: 'Algebraic' },
    { id: 'order', label: 'Order/Set' },
    { id: 'rel', label: 'Relational' },
    { id: 'geo', label: 'Geometric' },
    { id: 'num', label: '0·ℤ·ℚ·ℝ·ℂ' },
    { id: 'seq', label: 'Lists/AST' },
    { id: 'poset', label: 'Posets' },
    { id: 'time', label: 'Intervals' },
    { id: 'cube', label: 'Data Cubes' },
    { id: 'graph', label: 'Graphs' },
    { id: 'hg', label: 'Hypergraphs' },
    { id: 'tree', label: 'Trees' },
    { id: 'poly', label: '4D Polytopes' },
    { id: 'globe', label: 'Geographies' },
  ];
  const edges = [
    ['struct', 'algebra'], ['struct', 'order'], ['struct', 'rel'], ['struct', 'geo'],
    ['algebra', 'num'], ['algebra', 'seq'],
    ['order', 'poset'], ['order', 'time'],
    ['rel', 'cube'], ['rel', 'graph'], ['rel', 'hg'], ['graph', 'tree'],
    ['geo', 'poly'], ['geo', 'globe'],
  ].map(([from, to]) => ({ from, to }));
  return { title: 'Phylogenetic Cladogram of Data Structures', nodes, edges };
}

function buildRandomForest(nodeCount, treeCount) {
  const n = clampInt(nodeCount ?? 28, 6, 80, 28);
  const k = clampInt(treeCount ?? 3, 1, 5, 3);
  const rng = seededRng(n * 97 + k * 31);
  const nodes = [];
  const edges = [];
  const perTree = Math.max(2, Math.floor(n / k));

  let idNum = 1;
  for (let t = 0; t < k; t += 1) {
    const count = t === k - 1 ? Math.max(2, n - (k - 1) * perTree) : perTree;
    const localIds = [];
    for (let i = 0; i < count; i += 1) {
      const id = `f${idNum}`;
      nodes.push({ id, label: `v${idNum}`, value: idNum });
      if (i > 0) {
        const parentIdx = Math.floor(rng() * i);
        edges.push({ from: localIds[parentIdx], to: id });
      }
      localIds.push(id);
      idNum += 1;
    }
  }
  return { title: `Cayley Random Forest (${k} Trees · ${nodes.length} Nodes)`, nodes, edges };
}

function buildBinaryHeap(nodeCount) {
  const n = clampInt(nodeCount ?? 21, 5, 63, 21);
  const nodes = [];
  const edges = [];
  for (let i = 1; i <= n; i += 1) {
    const val = i * 3 + ((i * 7) % 5);
    nodes.push({ id: `h${i}`, label: String(val), value: val });
    if (i > 1) {
      const p = Math.floor(i / 2);
      edges.push({ from: `h${p}`, to: `h${i}` });
    }
  }
  return { title: `Binary Min-Heap (${n} Elements)`, nodes, edges };
}

function buildFractalTree(branchFactor, depth) {
  const b = clampInt(branchFactor ?? 3, 2, 4, 3);
  const d = clampInt(depth ?? 3, 2, 4, 3);
  const nodes = [{ id: 'r0', label: 'R', value: 0 }];
  const edges = [];
  let seq = 1;
  const expand = (parentId, curDepth) => {
    if (curDepth >= d || nodes.length >= 90) return;
    for (let i = 0; i < b; i += 1) {
      const id = `b${seq++}`;
      nodes.push({ id, label: `${curDepth + 1}.${i + 1}`, value: curDepth + 1 });
      edges.push({ from: parentId, to: id });
      expand(id, curDepth + 1);
    }
  };
  expand('r0', 0);
  return { title: `Complete ${b}-ary Tree (Depth ${d} · ${nodes.length} Nodes)`, nodes, edges };
}

export const TREE_PRESETS = Object.freeze([
  { id: 'binary-search-tree', name: 'Balanced BST / AVL Tree (up to 63 Keys)', tags: ['tree', 'bst', 'avl', 'binary', 'search'] },
  { id: 'prefix-trie', name: 'Live Editable Prefix Trie (Word Tree)', tags: ['trie', 'prefix', 'tree', 'words', 'text', 'nlp'] },
  { id: 'phylogenetic-tree', name: 'Phylogenetic Taxonomy Tree (Data Structures)', tags: ['phylogenetic', 'taxonomy', 'tree', 'cladogram', 'hierarchy'] },
  { id: 'random-cayley-forest', name: 'Cayley Multi-Tree Forest (1–5 Trees · up to 80 Nodes)', tags: ['forest', 'cayley', 'prufer', 'tree', 'random', 'large'] },
  { id: 'heap-priority-tree', name: 'Binary Min-Heap Priority Tree', tags: ['heap', 'priority', 'binary', 'tree', 'queue'] },
  { id: 'fractal-k-ary-tree', name: 'Complete k-ary Branching Tree (2–4 Branches)', tags: ['k-ary', 'fractal', 'tree', 'branching', 'complete'] },
]);

function createTreeInstance(presetId = 'binary-search-tree', params = {}) {
  const safe = params && typeof params === 'object' ? params : {};
  const preset = TREE_PRESETS.find((p) => p.id === presetId) || TREE_PRESETS[0];
  let raw;
  switch (preset.id) {
    case 'prefix-trie':
      raw = buildPrefixTrie(safe.trieWords);
      break;
    case 'phylogenetic-tree':
      raw = buildPhylogeneticTree();
      break;
    case 'random-cayley-forest':
      raw = buildRandomForest(safe.nodeCount, safe.treeCount);
      break;
    case 'heap-priority-tree':
      raw = buildBinaryHeap(safe.nodeCount);
      break;
    case 'fractal-k-ary-tree':
      raw = buildFractalTree(safe.branchFactor, safe.treeDepth);
      break;
    case 'binary-search-tree':
    default:
      raw = buildBST(safe.nodeCount);
      break;
  }
  const laid = layoutTreeForest(raw.nodes, raw.edges, {
    layoutMode: safe.layoutMode || 'cone',
    traversal: safe.traversal || 'bfs',
  });
  return {
    id: `${preset.id}:${laid.stats.nodeCount}:${safe.layoutMode || 'cone'}`,
    structureId: TREES_FORESTS_PLUGIN_ID,
    presetId: preset.id,
    name: raw.title,
    data: { ...laid, title: raw.title, layoutMode: safe.layoutMode || 'cone', traversal: safe.traversal || 'bfs' },
    meta: { preset: preset.id },
  };
}

export const treesForestsPlugin = {
  id: TREES_FORESTS_PLUGIN_ID,
  category: 'graphs-geometry',
  name: 'Trees & Forests',
  shortName: 'Trees',
  symbol: '🌿',
  accent: '#a855f7',
  status: 'live',
  phase: 'P8.4',
  summary:
    'Rooted & unrooted trees, balanced BSTs, live editable Prefix Tries, Binary Heaps, and multi-tree Cayley Forests with BFS/DFS Soundproof traversals.',
  defaultPresetId: 'binary-search-tree',
  presets: TREE_PRESETS,

  paramSchema: [
    { id: 'layoutMode', label: '3D Layout', type: 'select', defaultValue: 'cone', options: [] },
    { id: 'traversal', label: 'Soundproof Order', type: 'select', defaultValue: 'bfs', options: [] },
    { id: 'nodeCount', label: 'Node Count |V|', type: 'range', min: 5, max: 63, step: 2, defaultValue: 15 },
    { id: 'treeCount', label: 'Forest Trees (c)', type: 'range', min: 1, max: 5, step: 1, defaultValue: 3 },
    { id: 'branchFactor', label: 'Branching k', type: 'range', min: 2, max: 4, step: 1, defaultValue: 3 },
    { id: 'treeDepth', label: 'Depth h', type: 'range', min: 2, max: 4, step: 1, defaultValue: 3 },
    { id: 'trieWords', label: 'Trie Words (comma-separated)', type: 'text', defaultValue: DEFAULT_TRIE_WORDS },
  ],

  getParamSchema(instance) {
    const pid = instance?.presetId || 'binary-search-tree';
    const out = [
      {
        id: 'layoutMode',
        label: '3D Layout',
        type: 'select',
        half: true,
        defaultValue: 'cone',
        options: [
          { value: 'cone', label: '3D Tiered Cone' },
          { value: 'radial', label: 'Radial Canopy' },
          { value: 'planar', label: '2D Planar Hierarchy' },
        ],
      },
      {
        id: 'traversal',
        label: 'Soundproof Order',
        type: 'select',
        half: true,
        defaultValue: 'bfs',
        options: [
          { value: 'bfs', label: 'BFS (Level-Order)' },
          { value: 'dfs-pre', label: 'DFS Pre-Order' },
          { value: 'dfs-post', label: 'DFS Post-Order' },
        ],
      },
    ];
    if (pid === 'binary-search-tree' || pid === 'heap-priority-tree') {
      out.push({ id: 'nodeCount', label: 'Nodes |V|', type: 'range', min: 5, max: 63, step: 2, defaultValue: 15 });
    } else if (pid === 'random-cayley-forest') {
      out.push(
        { id: 'nodeCount', label: 'Total Nodes |V|', type: 'range', half: true, min: 6, max: 80, step: 2, defaultValue: 28 },
        { id: 'treeCount', label: 'Forest Trees (c)', type: 'range', half: true, min: 1, max: 5, step: 1, defaultValue: 3 }
      );
    } else if (pid === 'fractal-k-ary-tree') {
      out.push(
        { id: 'branchFactor', label: 'Branching k', type: 'range', half: true, min: 2, max: 4, step: 1, defaultValue: 3 },
        { id: 'treeDepth', label: 'Depth h', type: 'range', half: true, min: 2, max: 4, step: 1, defaultValue: 3 }
      );
    } else if (pid === 'prefix-trie') {
      out.push({
        id: 'trieWords',
        label: 'Live Trie Words (type to branch!)',
        type: 'text',
        placeholder: 'graph, grid, tree, trie, torus',
        defaultValue: DEFAULT_TRIE_WORDS,
      });
    }
    return out;
  },

  createDefault(params = {}) {
    return createTreeInstance('binary-search-tree', params);
  },

  getPreset(presetId, params = {}) {
    return createTreeInstance(presetId || 'binary-search-tree', params);
  },

  computeInvariants(instance) {
    const s = instance?.data?.stats;
    if (!s) return { items: [] };
    return {
      items: [
        { label: 'Vertices |V|', value: String(s.nodeCount), badge: `${s.components} tree(s)`, tone: 'accent' },
        { label: 'Edges |E|', value: String(s.edgeCount), badge: `|V|−c = ${s.nodeCount - s.components}`, tone: 'good' },
        { label: 'Tree Height (h)', value: String(s.height), tone: 'info' },
        { label: 'Leaf Nodes', value: String(s.leaves), badge: `max deg ${s.maxBranching}`, tone: 'neutral' },
        { label: 'Acyclic Check', value: s.eulerCheck ? 'Forest ✓' : 'Cyclic', tone: s.eulerCheck ? 'good' : 'warn' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) return normalizeSoundproofSpec({ structureId: TREES_FORESTS_PLUGIN_ID });
    const maxDepth = Math.max(1, d.stats.height + 1);
    const channels = Array.from({ length: maxDepth }, (_, depth) => ({
      index: depth,
      label: `Depth ${depth}`,
      ratio: Number((1 + depth / Math.max(2, maxDepth)).toFixed(4)),
    }));
    const nodeById = new Map(d.nodes.map((n) => [n.id, n]));
    const order = d.traversalOrder.slice(0, 24);
    const steps = order.map((id, idx) => {
      const n = nodeById.get(id);
      const ch = Math.min(maxDepth - 1, n?.depth ?? 0);
      return {
        index: idx,
        label: n?.label || id,
        durationMult: n?.isLeaf ? 1.25 : 0.9,
        voices: [{ channel: ch, pitchIndex: ch, ratio: channels[ch].ratio, weight: n?.isRoot ? 1.0 : 0.78, label: n?.label || id }],
      };
    });
    return normalizeSoundproofSpec({
      structureId: TREES_FORESTS_PLUGIN_ID,
      instanceId: instance.id,
      title: `Tree Traversal Soundproof · ${instance.name}`,
      axisTimeLabel: `${d.traversal.toUpperCase()} Node Order`,
      axisPitchLabel: 'Tree Depth Level',
      dualityTheorem: '90° Transpose swaps traversal time with tree depth, turning vertical descents into simultaneous level chords.',
      channels,
      steps,
    });
  },

  exportFormats: [
    { id: 'edge-list-csv', label: 'Tree Edge List CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  serialize(instance) {
    const d = instance?.data;
    if (!d) return '';
    return ['parent,child', ...d.edges.map((e) => `${e.from},${e.to}`)].join('\n');
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d || !d.edges.length) return { kind: 'incidence', incidenceMatrix: [[1]] };
    const nodes = d.nodes.slice(0, 14);
    const idIdx = new Map(nodes.map((n, i) => [n.id, i]));
    const matrix = [];
    const rowLabels = [];
    for (const e of d.edges.slice(0, 14)) {
      const a = idIdx.get(e.from);
      const b = idIdx.get(e.to);
      if (a === undefined || b === undefined) continue;
      const row = new Array(nodes.length).fill(0);
      row[a] = 1;
      row[b] = 1;
      matrix.push(row);
      rowLabels.push(`${e.from}-${e.to}`);
    }
    return {
      kind: 'incidence',
      name: `${d.title} (2-Uniform Hypergraph)`,
      rowLabels,
      colLabels: nodes.map((n) => n.label),
      incidenceMatrix: matrix.length ? matrix : [[1]],
    };
  },

  fromCanonicalExchange(exchange) {
    const M = Array.isArray(exchange?.incidenceMatrix) && exchange.incidenceMatrix.length ? exchange.incidenceMatrix : [[1, 1]];
    const numV = Math.min(20, M[0]?.length || 2);
    const nodes = Array.from({ length: numV }, (_, i) => ({
      id: `v${i}`,
      label: exchange?.colLabels?.[i] || `v${i + 1}`,
    }));
    // Build spanning forest from hyperedge 2-section via Union-Find
    const parent = Array.from({ length: numV }, (_, i) => i);
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    const edges = [];
    for (const row of M) {
      const members = [];
      for (let c = 0; c < numV; c += 1) if (row[c]) members.push(c);
      for (let i = 0; i < members.length - 1; i += 1) {
        const ra = find(members[i]);
        const rb = find(members[i + 1]);
        if (ra !== rb) {
          parent[rb] = ra;
          edges.push({ from: `v${members[i]}`, to: `v${members[i + 1]}` });
        }
      }
    }
    const laid = layoutTreeForest(nodes, edges, {});
    return {
      id: `spanning-forest-${numV}`,
      structureId: TREES_FORESTS_PLUGIN_ID,
      presetId: 'binary-search-tree',
      name: `${exchange?.name || 'Imported'} · Spanning Forest`,
      data: { ...laid, title: `${exchange?.name || 'Imported'} · Spanning Forest`, layoutMode: 'cone', traversal: 'bfs' },
      meta: { fromExchange: true },
    };
  },
};
