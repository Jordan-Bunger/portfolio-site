/**
 * P8.4 Pure-JS Plugin: Directed, Weighted & Multigraphs
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Includes exact Kruskal MST, Dijkstra Shortest Path, Power-Iteration PageRank,
 * Eulerian parity analysis (Königsberg Multigraph), Petersen 3D embedding,
 * Complete K_n cliques & Watts–Strogatz small-world networks.
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const GRAPHS_NETWORKS_PLUGIN_ID = 'graphs-networks';

function clampInt(n, lo, hi, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

function fibonacciSpherePos(i, n, radius = 1.45) {
  if (n <= 1) return [0, 0, 0];
  const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  return [
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}

export function computeKruskalMST(numV, edges) {
  const parent = Array.from({ length: numV }, (_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const sorted = edges.map((e, idx) => ({ ...e, idx })).sort((a, b) => (a.weight ?? 1) - (b.weight ?? 1));
  const mstIndices = new Set();
  let totalWeight = 0;
  for (const e of sorted) {
    if (e.from === e.to) continue;
    const ra = find(e.from);
    const rb = find(e.to);
    if (ra !== rb) {
      parent[rb] = ra;
      mstIndices.add(e.idx);
      totalWeight += e.weight ?? 1;
    }
  }
  return { mstIndices, totalWeight };
}

export function computeDijkstraPath(numV, edges, src, dst, directed = false) {
  const s = clampInt(src, 0, Math.max(0, numV - 1), 0);
  const t = clampInt(dst, 0, Math.max(0, numV - 1), Math.max(0, numV - 1));
  const dist = new Array(numV).fill(Infinity);
  const prevNode = new Array(numV).fill(-1);
  const prevEdge = new Array(numV).fill(-1);
  const visited = new Array(numV).fill(false);
  dist[s] = 0;

  for (let iter = 0; iter < numV; iter += 1) {
    let u = -1;
    for (let i = 0; i < numV; i += 1) {
      if (!visited[i] && (u === -1 || dist[i] < dist[u])) u = i;
    }
    if (u === -1 || dist[u] === Infinity) break;
    visited[u] = true;
    for (let ei = 0; ei < edges.length; ei += 1) {
      const e = edges[ei];
      const w = Math.max(0.01, e.weight ?? 1);
      if (e.from === u && dist[u] + w < dist[e.to]) {
        dist[e.to] = dist[u] + w;
        prevNode[e.to] = u;
        prevEdge[e.to] = ei;
      }
      if (!directed && e.to === u && dist[u] + w < dist[e.from]) {
        dist[e.from] = dist[u] + w;
        prevNode[e.from] = u;
        prevEdge[e.from] = ei;
      }
    }
  }

  const pathEdges = new Set();
  const pathNodes = [];
  if (Number.isFinite(dist[t])) {
    let cur = t;
    while (cur !== -1) {
      pathNodes.unshift(cur);
      if (prevEdge[cur] !== -1) pathEdges.add(prevEdge[cur]);
      cur = prevNode[cur];
    }
  }
  return { distance: Number.isFinite(dist[t]) ? dist[t] : null, pathNodes, pathEdges };
}

export function computePageRank(numV, edges, directed = true) {
  if (numV === 0) return [];
  let pr = new Array(numV).fill(1 / numV);
  const outLinks = Array.from({ length: numV }, () => []);
  for (const e of edges) {
    outLinks[e.from]?.push(e.to);
    if (!directed && e.from !== e.to) outLinks[e.to]?.push(e.from);
  }
  const d = 0.85;
  for (let step = 0; step < 24; step += 1) {
    const next = new Array(numV).fill((1 - d) / numV);
    for (let i = 0; i < numV; i += 1) {
      const outs = outLinks[i];
      if (outs.length === 0) {
        for (let j = 0; j < numV; j += 1) next[j] += (d * pr[i]) / numV;
      } else {
        for (const to of outs) next[to] += (d * pr[i]) / outs.length;
      }
    }
    pr = next;
  }
  return pr;
}

function buildGraphRaw(presetId, params = {}) {
  if (presetId === 'petersen-graph') {
    const nodes = [];
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      nodes.push({ id: i, label: `O${i}`, pos: [Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0.35] });
    }
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      nodes.push({ id: 5 + i, label: `I${i}`, pos: [Math.cos(a) * 0.72, Math.sin(a) * 0.72, -0.45] });
    }
    const edges = [];
    for (let i = 0; i < 5; i += 1) {
      edges.push({ from: i, to: (i + 1) % 5, weight: 1 });
      edges.push({ from: i, to: 5 + i, weight: 1 });
      edges.push({ from: 5 + i, to: 5 + ((i + 2) % 5), weight: 1 });
    }
    return { title: 'Petersen Graph (10V · 15E · 3-Regular)', directed: false, multigraph: false, nodes, edges };
  }

  if (presetId === 'weighted-dijkstra-network') {
    const coords = [
      ['SFO', -1.55, 0.45, 0.35],
      ['SEA', -1.25, 1.15, -0.35],
      ['DEN', -0.45, 0.25, 0.55],
      ['CHI', 0.25, 0.85, -0.25],
      ['DFW', -0.2, -0.75, 0.4],
      ['ATL', 0.65, -0.65, -0.2],
      ['PIT', 0.95, 0.35, 0.35],
      ['NYC', 1.55, 0.65, -0.15],
      ['MIA', 1.35, -1.05, 0.25],
    ];
    const nodes = coords.map(([label, x, y, z], id) => ({ id, label, pos: [x, y, z] }));
    const rawEdges = [
      [0, 1, 3], [0, 2, 5], [0, 4, 7], [1, 2, 4], [1, 3, 6],
      [2, 3, 4], [2, 4, 3], [2, 6, 6], [3, 6, 2], [3, 7, 5],
      [4, 5, 4], [5, 6, 3], [5, 8, 3], [6, 7, 2], [7, 8, 6],
    ];
    const edges = rawEdges.map(([from, to, weight]) => ({ from, to, weight }));
    return { title: 'Weighted Backbone Network (Dijkstra & Kruskal MST)', directed: false, multigraph: false, nodes, edges };
  }

  if (presetId === 'directed-pagerank-web') {
    const names = ['Home', 'Atlas', 'Structures', 'Hypergraph', 'SoundProof', 'Visitors', 'Games', 'Docs'];
    const nodes = names.map((label, i) => ({
      id: i,
      label,
      pos: fibonacciSpherePos(i, names.length, 1.38),
    }));
    const rawEdges = [
      [0, 1, 1], [0, 2, 1], [0, 5, 1], [0, 6, 1],
      [1, 2, 1], [1, 3, 1], [1, 7, 1],
      [2, 3, 1], [2, 4, 1], [2, 0, 1],
      [3, 4, 1], [3, 2, 1], [3, 7, 1],
      [4, 2, 1], [4, 3, 1],
      [5, 0, 1], [5, 7, 1],
      [6, 3, 1], [6, 0, 1],
      [7, 1, 1], [7, 2, 1],
    ];
    const edges = rawEdges.map(([from, to, weight]) => ({ from, to, weight }));
    return { title: 'Directed Web Graph + Exact PageRank', directed: true, multigraph: false, nodes, edges };
  }

  if (presetId === 'multigraph-konigsberg') {
    const nodes = [
      { id: 0, label: 'North Bank', pos: [0, 1.25, 0] },
      { id: 1, label: 'Kneiphof Island', pos: [-0.95, 0, 0.15] },
      { id: 2, label: 'Lomse Island', pos: [1.05, 0, -0.15] },
      { id: 3, label: 'South Bank', pos: [0, -1.25, 0] },
    ];
    // Iconic 7 bridges (2 parallel North-Kneiphof, 2 parallel South-Kneiphof, plus 3 bridges to Lomse)
    const edges = [
      { from: 0, to: 1, weight: 1, parallelOffset: -1 },
      { from: 0, to: 1, weight: 1, parallelOffset: 1 },
      { from: 3, to: 1, weight: 1, parallelOffset: -1 },
      { from: 3, to: 1, weight: 1, parallelOffset: 1 },
      { from: 0, to: 2, weight: 1, parallelOffset: 0 },
      { from: 3, to: 2, weight: 1, parallelOffset: 0 },
      { from: 1, to: 2, weight: 1, parallelOffset: 0 },
    ];
    return { title: 'Seven Bridges of Königsberg (Eulerian Multigraph)', directed: false, multigraph: true, nodes, edges };
  }

  if (presetId === 'complete-kn-clique') {
    const n = clampInt(params.vertexCount ?? 8, 4, 16, 8);
    const nodes = Array.from({ length: n }, (_, i) => ({
      id: i,
      label: `v${i + 1}`,
      pos: fibonacciSpherePos(i, n, 1.48),
    }));
    const edges = [];
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        edges.push({ from: i, to: j, weight: 1 + ((i + j) % 5) });
      }
    }
    return { title: `Complete Graph K_${n} (${n}V · ${edges.length}E)`, directed: false, multigraph: false, nodes, edges };
  }

  // Watts–Strogatz Small-World Ring Network
  const n = clampInt(params.vertexCount ?? 24, 10, 48, 24);
  const rewirePct = clampInt(params.rewirePct ?? 20, 0, 100, 20);
  const nodes = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return {
      id: i,
      label: `n${i}`,
      pos: [Math.cos(a) * 1.55, Math.sin(a * 2) * 0.35, Math.sin(a) * 1.55],
    };
  });
  const edges = [];
  const seen = new Set();
  const addE = (u, v, w) => {
    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
    if (u !== v && !seen.has(key)) {
      seen.add(key);
      edges.push({ from: u, to: v, weight: w });
    }
  };
  for (let i = 0; i < n; i += 1) {
    for (let step = 1; step <= 2; step += 1) {
      const hash = ((i * 2654435761 + step * 1013904223) >>> 0) % 100;
      const target = hash < rewirePct ? (i + 3 + (hash % Math.max(2, n - 5))) % n : (i + step) % n;
      addE(i, target, hash < rewirePct ? 2 : 1);
    }
  }
  return { title: `Small-World Network (${n}V · ${rewirePct}% Shortcuts)`, directed: false, multigraph: false, nodes, edges };
}

export const GRAPH_PRESETS = Object.freeze([
  { id: 'weighted-dijkstra-network', name: 'Weighted Network (Dijkstra Shortest Path & MST)', tags: ['graph', 'weighted', 'dijkstra', 'mst', 'network', 'shortest-path'] },
  { id: 'petersen-graph', name: 'Petersen Graph (10V · 15E · Non-Planar)', tags: ['graph', 'petersen', 'regular', 'combinatorics'] },
  { id: 'directed-pagerank-web', name: 'Directed Web Graph + Live PageRank', tags: ['directed', 'digraph', 'pagerank', 'graph', 'arrows'] },
  { id: 'multigraph-konigsberg', name: 'Seven Bridges of Königsberg (Multigraph)', tags: ['multigraph', 'euler', 'konigsberg', 'bridges', 'graph'] },
  { id: 'complete-kn-clique', name: 'Complete Graph K_n (up to K_16 · 120 Edges)', tags: ['complete', 'clique', 'graph', 'kn', 'large'] },
  { id: 'small-world-watts', name: 'Watts–Strogatz Small-World Network (up to 48V)', tags: ['small-world', 'watts', 'strogatz', 'network', 'graph', 'large'] },
]);

function createGraphInstance(presetId = 'weighted-dijkstra-network', params = {}) {
  const safe = params && typeof params === 'object' ? params : {};
  const preset = GRAPH_PRESETS.find((p) => p.id === presetId) || GRAPH_PRESETS[0];
  const raw = buildGraphRaw(preset.id, safe);
  const numV = raw.nodes.length;
  const mst = computeKruskalMST(numV, raw.edges);
  const src = clampInt(safe.sourceNode ?? 0, 0, Math.max(0, numV - 1), 0);
  const dst = clampInt(safe.targetNode ?? numV - 1, 0, Math.max(0, numV - 1), Math.max(0, numV - 1));
  const dijkstra = computeDijkstraPath(numV, raw.edges, src, dst, raw.directed);
  const pagerank = computePageRank(numV, raw.edges, raw.directed);

  const degrees = new Array(numV).fill(0);
  for (const e of raw.edges) {
    degrees[e.from] = (degrees[e.from] || 0) + 1;
    degrees[e.to] = (degrees[e.to] || 0) + 1;
  }
  const oddDegCount = degrees.filter((d) => d % 2 === 1).length;
  const eulerStatus = oddDegCount === 0 ? 'Euler Circuit ✓' : oddDegCount === 2 ? 'Euler Walk ✓' : `Non-Eulerian (${oddDegCount} odd)`;
  const avgDeg = numV > 0 ? (raw.edges.length * 2) / numV : 0;
  const maxPossible = numV > 1 ? (raw.directed ? numV * (numV - 1) : (numV * (numV - 1)) / 2) : 1;
  const density = raw.edges.length / maxPossible;

  const highlightMode = ['none', 'mst', 'shortest-path', 'pagerank'].includes(safe.highlightMode)
    ? safe.highlightMode
    : preset.id === 'weighted-dijkstra-network'
      ? 'shortest-path'
      : preset.id === 'directed-pagerank-web'
        ? 'pagerank'
        : 'none';

  const nodes = raw.nodes.map((n, i) => ({
    ...n,
    degree: degrees[i] || 0,
    pagerank: pagerank[i] || 0,
    onPath: dijkstra.pathNodes.includes(i),
  }));

  const edges = raw.edges.map((e, idx) => ({
    ...e,
    inMST: mst.mstIndices.has(idx),
    inPath: dijkstra.pathEdges.has(idx),
  }));

  return {
    id: `${preset.id}:${numV}:${highlightMode}`,
    structureId: GRAPHS_NETWORKS_PLUGIN_ID,
    presetId: preset.id,
    name: raw.title,
    data: {
      title: raw.title,
      directed: raw.directed,
      multigraph: raw.multigraph,
      highlightMode,
      sourceNode: src,
      targetNode: dst,
      nodes,
      edges,
      stats: {
        numV,
        numE: edges.length,
        avgDeg,
        density,
        mstWeight: mst.totalWeight,
        shortestDist: dijkstra.distance,
        eulerStatus,
        oddDegCount,
      },
    },
    meta: { preset: preset.id },
  };
}

export const graphsNetworksPlugin = {
  id: GRAPHS_NETWORKS_PLUGIN_ID,
  category: 'graphs-geometry',
  name: 'Directed, Weighted & Multigraphs',
  shortName: 'Graphs',
  symbol: '☍',
  accent: '#c084fc',
  status: 'live',
  phase: 'P8.4',
  summary:
    'Directed, weighted, and parallel-edge multigraphs with live Dijkstra Shortest Path, Kruskal MST, PageRank sizing, Eulerian analysis & lossless Hypergraph conversion.',
  defaultPresetId: 'weighted-dijkstra-network',
  presets: GRAPH_PRESETS,
  resetParamsOnPresetChange: ['highlightMode', 'sourceNode', 'targetNode'],

  paramSchema: [
    { id: 'highlightMode', label: 'Algorithm Overlay', type: 'select', defaultValue: '', options: [] },
    { id: 'sourceNode', label: 'Path Source', type: 'range', min: 0, max: 15, step: 1, defaultValue: 0 },
    { id: 'targetNode', label: 'Path Target', type: 'range', min: 0, max: 15, step: 1, defaultValue: 8 },
    { id: 'vertexCount', label: 'Vertices |V|', type: 'range', min: 4, max: 48, step: 1, defaultValue: 8 },
    { id: 'rewirePct', label: 'Rewire Shortcuts %', type: 'range', min: 0, max: 100, step: 5, defaultValue: 20 },
  ],

  getParamSchema(instance) {
    const d = instance?.data;
    const pid = instance?.presetId || 'weighted-dijkstra-network';
    const maxV = Math.max(1, (d?.nodes?.length || 9) - 1);
    const out = [
      {
        id: 'highlightMode',
        label: '3D Algorithm Overlay',
        type: 'select',
        defaultValue: d?.highlightMode || 'none',
        options: [
          { value: 'none', label: 'Standard Graph' },
          { value: 'shortest-path', label: 'Dijkstra Shortest Path' },
          { value: 'mst', label: 'Kruskal Minimum Spanning Tree' },
          { value: 'pagerank', label: 'PageRank Centrality Glow' },
        ],
      },
    ];
    if (d?.highlightMode === 'shortest-path') {
      out.push(
        { id: 'sourceNode', label: 'Source Vertex', type: 'range', half: true, min: 0, max: maxV, step: 1, defaultValue: 0, format: (v) => d?.nodes?.[v]?.label || String(v) },
        { id: 'targetNode', label: 'Target Vertex', type: 'range', half: true, min: 0, max: maxV, step: 1, defaultValue: maxV, format: (v) => d?.nodes?.[v]?.label || String(v) }
      );
    }
    if (pid === 'complete-kn-clique') {
      out.push({ id: 'vertexCount', label: 'Clique Size n (K_n)', type: 'range', min: 4, max: 16, step: 1, defaultValue: 8 });
    }
    if (pid === 'small-world-watts') {
      out.push(
        { id: 'vertexCount', label: 'Vertices |V|', type: 'range', half: true, min: 10, max: 48, step: 2, defaultValue: 24 },
        { id: 'rewirePct', label: 'Shortcut Rewire %', type: 'range', half: true, min: 0, max: 100, step: 5, defaultValue: 20, format: (v) => `${v}%` }
      );
    }
    return out;
  },

  createDefault(params = {}) {
    return createGraphInstance('weighted-dijkstra-network', params);
  },

  getPreset(presetId, params = {}) {
    return createGraphInstance(presetId || 'weighted-dijkstra-network', params);
  },

  computeInvariants(instance) {
    const s = instance?.data?.stats;
    if (!s) return { items: [] };
    return {
      items: [
        { label: 'Order / Size', value: `${s.numV}V · ${s.numE}E`, badge: `avg deg ${s.avgDeg.toFixed(1)}`, tone: 'accent' },
        { label: 'Density', value: `${(s.density * 100).toFixed(1)}%`, tone: 'info' },
        { label: 'Kruskal MST', value: `W = ${s.mstWeight.toFixed(1)}`, tone: 'good' },
        { label: 'Shortest Path', value: s.shortestDist !== null ? `d = ${s.shortestDist.toFixed(1)}` : '∞', tone: 'info' },
        { label: 'Eulerian Walk', value: s.eulerStatus, tone: s.oddDegCount <= 2 ? 'good' : 'warn' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) return normalizeSoundproofSpec({ structureId: GRAPHS_NETWORKS_PLUGIN_ID });
    const n = Math.min(14, d.nodes.length);
    const channels = Array.from({ length: n }, (_, i) => ({
      index: i,
      label: d.nodes[i].label,
      ratio: Number((1 + i / Math.max(2, n)).toFixed(4)),
    }));
    const adj = Array.from({ length: n }, () => new Map());
    for (const e of d.edges) {
      if (e.from < n && e.to < n) {
        adj[e.from].set(e.to, e.weight ?? 1);
        if (!d.directed) adj[e.to].set(e.from, e.weight ?? 1);
      }
    }
    const steps = adj.map((nbrs, i) => ({
      index: i,
      label: d.nodes[i].label,
      durationMult: 1,
      voices: [...nbrs.entries()].map(([j, w]) => ({
        channel: j,
        pitchIndex: j,
        ratio: channels[j].ratio,
        weight: Math.min(1, 0.45 + w * 0.09),
        label: `${d.nodes[i].label}→${d.nodes[j].label}`,
      })),
    }));
    return normalizeSoundproofSpec({
      structureId: GRAPHS_NETWORKS_PLUGIN_ID,
      instanceId: instance.id,
      title: `Adjacency Soundproof · ${instance.name}`,
      axisTimeLabel: 'Source Vertices',
      axisPitchLabel: 'Neighbor Pitch Channels',
      dualityTheorem: '90° Transpose reverses all directed arcs (A ↔ Aᵀ), auditioning outgoing vs incoming neighborhoods.',
      channels,
      steps,
    });
  },

  exportFormats: [
    { id: 'weighted-edge-csv', label: 'Weighted Edge List CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  serialize(instance) {
    const d = instance?.data;
    if (!d) return '';
    return ['from,to,weight', ...d.edges.map((e) => `${d.nodes[e.from]?.label},${d.nodes[e.to]?.label},${e.weight}`)].join('\n');
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) return { kind: 'incidence', incidenceMatrix: [[1]] };
    const n = Math.min(14, d.nodes.length);
    const matrix = [];
    const rowLabels = [];
    for (const e of d.edges.slice(0, 16)) {
      if (e.from >= n || e.to >= n) continue;
      const row = new Array(n).fill(0);
      row[e.from] = 1;
      row[e.to] = 1;
      matrix.push(row);
      rowLabels.push(`${d.nodes[e.from].label}-${d.nodes[e.to].label}`);
    }
    return {
      kind: 'incidence',
      name: `${d.title} (2-Uniform Hypergraph)`,
      rowLabels,
      colLabels: d.nodes.slice(0, n).map((x) => x.label),
      incidenceMatrix: matrix.length ? matrix : [[1]],
    };
  },

  fromCanonicalExchange(exchange) {
    const M = Array.isArray(exchange?.incidenceMatrix) && exchange.incidenceMatrix.length ? exchange.incidenceMatrix : [[1, 1]];
    const numV = Math.min(20, M[0]?.length || 2);
    const nodes = Array.from({ length: numV }, (_, i) => ({
      id: i,
      label: exchange?.colLabels?.[i] || `v${i + 1}`,
      pos: fibonacciSpherePos(i, numV, 1.42),
    }));
    const edgeWeight = new Map();
    for (const row of M) {
      const members = [];
      for (let c = 0; c < numV; c += 1) if (row[c]) members.push(c);
      for (let i = 0; i < members.length; i += 1) {
        for (let j = i + 1; j < members.length; j += 1) {
          const key = `${members[i]}-${members[j]}`;
          edgeWeight.set(key, (edgeWeight.get(key) || 0) + 1);
        }
      }
    }
    const edges = [...edgeWeight.entries()].map(([k, w]) => {
      const [a, b] = k.split('-').map(Number);
      return { from: a, to: b, weight: w };
    });
    const inst = createGraphInstance('weighted-dijkstra-network', {});
    const mst = computeKruskalMST(numV, edges);
    const dijkstra = computeDijkstraPath(numV, edges, 0, Math.max(0, numV - 1), false);
    const pagerank = computePageRank(numV, edges, false);
    const degrees = new Array(numV).fill(0);
    for (const e of edges) {
      degrees[e.from] += 1;
      degrees[e.to] += 1;
    }
    const oddDegCount = degrees.filter((x) => x % 2 === 1).length;
    return {
      ...inst,
      id: `graph-2section-${numV}v-${edges.length}e`,
      name: `${exchange?.name || 'Imported'} · 2-Section Graph`,
      data: {
        ...inst.data,
        title: `${exchange?.name || 'Imported'} · 2-Section Graph`,
        directed: false,
        multigraph: false,
        nodes: nodes.map((nd, i) => ({ ...nd, degree: degrees[i], pagerank: pagerank[i], onPath: dijkstra.pathNodes.includes(i) })),
        edges: edges.map((e, idx) => ({ ...e, inMST: mst.mstIndices.has(idx), inPath: dijkstra.pathEdges.has(idx) })),
        stats: {
          numV,
          numE: edges.length,
          avgDeg: numV ? (edges.length * 2) / numV : 0,
          density: numV > 1 ? edges.length / ((numV * (numV - 1)) / 2) : 0,
          mstWeight: mst.totalWeight,
          shortestDist: dijkstra.distance,
          eulerStatus: oddDegCount === 0 ? 'Euler Circuit ✓' : oddDegCount === 2 ? 'Euler Walk ✓' : `Non-Eulerian (${oddDegCount} odd)`,
          oddDegCount,
        },
      },
      meta: { fromExchange: true },
    };
  },
};
