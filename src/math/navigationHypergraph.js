/**
 * Pure-JS Navigation Hypergraph & Personalized Hypergraph PageRank (PPR) Engine
 *
 * Models the entire 3D portfolio & Hypergraph Researcher Workbench as a weighted
 * Navigation Hypergraph N = (V_destinations, E_thematic_trails) and computes
 * contextual "Where to Go Next" rankings via:
 *  1. Zhou–Huang–Schölkopf Hypergraph Random Walk Personalized PageRank (PPR)
 *  2. Live Crowd Transition Matrix P_crowd(v | u) fed read-only from visitorStream
 *  3. Contextual Mathematical Triggers (active hypergraph properties/witnesses)
 *  4. UCB-style Novelty Damping (steers visitors toward unseen scenes/theorems)
 */

export const NAV_NODES = [
  {
    id: 'home',
    sceneName: 'Home',
    title: 'Home Hypergraph',
    shortDesc: '3D tetrahedral hub with Projects & Profile hyperedges',
    query: '',
    accent: '#38bdf8',
    tags: ['home', 'start', 'hub', 'pyramid', 'tetrahedron'],
  },
  {
    id: 'about',
    sceneName: 'About',
    title: 'About Jordan',
    shortDesc: 'Career, Data & AI engineering stack, creative systems',
    query: '?scene=about',
    accent: '#ec4899',
    tags: ['about', 'bio', 'resume', 'career', 'stack', 'experience'],
  },
  {
    id: 'contact',
    sceneName: 'Contact',
    title: 'Contact & Channels',
    shortDesc: 'Direct channels, GitHub, LinkedIn & availability',
    query: '?scene=contact',
    accent: '#818cf8',
    tags: ['contact', 'email', 'hire', 'linkedin', 'github'],
  },
  {
    id: 'visitors',
    sceneName: 'Visitors',
    title: 'Live Clickstream Pipeline',
    shortDesc: 'Real-time Confluent Kafka → Cloud Run → Firestore & BigQuery',
    query: '?scene=visitors',
    accent: '#22d3ee',
    tags: ['visitors', 'kafka', 'bigquery', 'firestore', 'streaming', 'pipeline', 'data'],
  },
  {
    id: 'structures',
    sceneName: 'Structures',
    title: '3D Data Structures Suite',
    shortDesc: 'Unified pluggable 3D audiovisualization lab, Canonical Soundproofs & interop',
    query: '/structures',
    accent: '#38bdf8',
    tags: ['structures', 'data structures', 'suite', 'registry', 'soundproof', 'interop', 'lab'],
  },
  {
    id: 'hypergraphs',
    sceneName: 'Hypergraphs',
    title: 'Hypergraph Encyclopedia',
    shortDesc: '3D T₀ catalog, live 3D invariant witnesses & Random/Lissajous audio',
    query: '?scene=hypergraphs&id=e2-overlapping',
    accent: '#ff2a5f',
    tags: ['hypergraphs', 'encyclopedia', 'catalog', 'witness', 'audio', 'lissajous'],
  },
  {
    id: 'hg-non-helly',
    sceneName: 'Hypergraphs',
    title: 'Non-Helly Triangle (τ Witness)',
    shortDesc: 'Pairwise-overlapping hollow core with gold hitting-set witness',
    query: '?scene=hypergraphs&id=e3-03&witness=tau',
    accent: '#fb7185',
    tags: ['non-helly', 'triangle', 'hollow', 'tau', 'witness', 'counterexample'],
  },
  {
    id: 'hg-venn',
    sceneName: 'Hypergraphs',
    title: 'Complete 3-Venn (Aut Orbits)',
    shortDesc: 'All 7 Venn regions with exact |Aut(H)| = 6 symmetry orbits',
    query: '?scene=hypergraphs&id=e3-29&witness=aut',
    accent: '#a78bfa',
    tags: ['venn', 'automorphism', 'symmetry', 'orbits', 'complete'],
  },
  {
    id: 'soundproof',
    sceneName: 'SoundProof',
    title: 'Acoustic Loom (M ↔ Mᵀ)',
    shortDesc: '90° geometric proof of time–pitch inversion duality',
    query: '?scene=soundproof',
    accent: '#00b4ff',
    tags: ['soundproof', 'acoustic', 'loom', 'duality', 'transpose', 'music', 'pitch'],
  },
  {
    id: 'ops',
    sceneName: 'HypergraphOps',
    title: 'Combinatorial Operations',
    shortDesc: 'Direct Sum, Cartesian, Tensor & Unary Tr(H) / Union-Closure',
    query: '?scene=ops&op=direct-sum',
    accent: '#34d399',
    tags: ['ops', 'operations', 'algebra', 'product', 'transversal', 'tr'],
  },
  {
    id: 'ops-transversal',
    sceneName: 'HypergraphOps',
    title: 'Transversal Operator Tr(H)',
    shortDesc: 'Compute exact minimal hitting-set hypergraph Tr(H) in 3D',
    query: '?scene=ops&mode=unary&op=transversal&operands=e2-overlapping',
    accent: '#34d399',
    tags: ['transversal', 'tr', 'hitting set', 'blocker', 'unary'],
  },
  {
    id: 'cube',
    sceneName: 'RelationCube',
    title: '3D (D / O / S) Relation Cube',
    shortDesc: 'All 8 binary relation classes arranged as a 3D cube hypergraph',
    query: '?scene=cube',
    accent: '#00b4ff',
    tags: ['cube', 'relation', 'disjoint', 'overlapping', 'subsetting'],
  },
  {
    id: 'gallery-non-helly',
    sceneName: 'PropertyGallery',
    title: 'Non-Helly 3D Grid + Nerve',
    shortDesc: '3D lattice of hollow-core hypergraphs with 3-ary Nerve overlay',
    query: '?gallery=non-helly&overlay=tertiary',
    accent: '#fb7185',
    tags: ['gallery', 'grid', 'non-helly', 'nerve', 'overlay'],
  },
  {
    id: 'gallery-n4-konig',
    sceneName: 'PropertyGallery',
    title: 'Bounded n=4 Non-Kőnig Slice',
    shortDesc: '4-edge T₀ hypergraphs with integrality gap τ(H) > ν(H)',
    query: '?scene=gallery&slice=n4-non-konig',
    accent: '#fbbf24',
    tags: ['n4', 'slice', 'non-konig', 'gap', '4-edge'],
  },
  {
    id: 'gallery-aut',
    sceneName: 'PropertyGallery',
    title: 'Boolean Sieve: |Aut(H)| ≥ 6',
    shortDesc: 'Custom 3D lattice of high-symmetry hypergraphs via Boolean query',
    query: '?scene=gallery&query=%7CAut%28H%29%7C+%3E%3D+6',
    accent: '#34d399',
    tags: ['sieve', 'boolean', 'query', 'symmetry', 'aut'],
  },
  {
    id: 'conj-frankl',
    sceneName: 'Conjectures',
    title: "Frankl's Conjecture (1979)",
    shortDesc: 'Live union-closure gauge vs Gilmer (0.01), 0.38234 & 0.50 target',
    query: '?scene=conjectures&conjecture=frankl&preset=bench-fano',
    accent: '#fbbf24',
    tags: ['frankl', 'union-closed', 'fano', 'gilmer', 'conjecture'],
  },
  {
    id: 'conj-ryser',
    sceneName: 'Conjectures',
    title: "Ryser's Conjecture (Pasch)",
    shortDesc: 'Test τ ≤ (r−1)ν tightness on 3-partite Pasch & Fano F₇',
    query: '?scene=conjectures&conjecture=ryser&preset=bench-pasch',
    accent: '#34d399',
    tags: ['ryser', 'pasch', 'partite', 'transversal', 'matching'],
  },
  {
    id: 'conj-recon',
    sceneName: 'Conjectures',
    title: 'Reconstruction Twin-Deck',
    shortDesc: 'Side-by-side non-isomorphic K₄⁽³⁾ pair with identical decks',
    query: '?scene=conjectures&conjecture=reconstruction&twin=1',
    accent: '#c084fc',
    tags: ['reconstruction', 'deck', 'twin', 'k43', 'counterexample'],
  },
  {
    id: 'proof-berge',
    sceneName: 'VisualProofs',
    title: 'Berge–Gilmore 3D Proof',
    shortDesc: '5-step animated proof: H is Helly ⇔ H* is Conformal',
    query: '?scene=proofs&proof=berge-gilmore&step=1',
    accent: '#c084fc',
    tags: ['proof', 'berge', 'gilmore', 'helly', 'conformal', 'duality'],
  },
  {
    id: 'proof-lp',
    sceneName: 'VisualProofs',
    title: 'LP Sandwich & Kőnig Gap',
    shortDesc: 'Why ν ≤ ν* = τ* ≤ τ breaks Kőnig–Egerváry at r = 3 (Fano F₇)',
    query: '?scene=proofs&proof=lp-duality-sandwich&step=1',
    accent: '#fbbf24',
    tags: ['lp', 'sandwich', 'konig', 'fano', 'fractional', 'proof'],
  },
  {
    id: 'proof-gyo',
    sceneName: 'VisualProofs',
    title: 'GYO Database Acyclicity',
    shortDesc: 'Step-by-step animated ear elimination for relational join trees',
    query: '?scene=proofs&proof=gyo-acyclicity&step=1',
    accent: '#38bdf8',
    tags: ['gyo', 'acyclic', 'database', 'hypertree', 'join', 'sql', 'proof'],
  },
  {
    id: 'favorites',
    sceneName: 'Favorites',
    title: 'Quasicrystal Vault',
    shortDesc: 'Your bookmarked hypergraphs, DB uploads & operation results',
    query: '?scene=favorites',
    accent: '#fbbf24',
    tags: ['favorites', 'bookmarks', 'vault', 'saved'],
  },
  {
    id: 'history',
    sceneName: 'History',
    title: '3D Session History',
    shortDesc: 'Spatial hypergraph trail of your navigation & agent runs',
    query: '?scene=history',
    accent: '#a78bfa',
    tags: ['history', 'timeline', 'trail', 'session'],
  },
  {
    id: 'atlas',
    sceneName: 'SiteAtlas',
    title: '3D Site Atlas & Living Docs',
    shortDesc: 'Past · Present · Future 3D map synced with ROADMAP.md + 1-click teleport',
    query: '?scene=atlas',
    accent: '#38bdf8',
    tags: ['atlas', 'roadmap', 'docs', 'map', 'help', 'past', 'present', 'future', 'guide'],
  },
  {
    id: 'games',
    sceneName: 'Games',
    title: '3D Games Hub',
    shortDesc: 'Playable 3D hypergraph puzzles & interactive projects constellation',
    query: '/games',
    accent: '#34d399',
    tags: ['games', 'play', 'arcade', 'playable', 'puzzles', 'interactive'],
  },
  {
    id: 'puzzle-hub',
    sceneName: 'PuzzleHub',
    title: '3D Hypergraph Puzzle Constellation',
    shortDesc: '12-stage 3D combinatorial reconstruction ladder across 4 complexity tiers',
    query: '/games/puzzles',
    accent: '#22d3ee',
    tags: ['puzzles', 'puzzle', 'constellation', 'ladder', 'challenge', 'reconstruct', 'game'],
  },
  {
    id: 'silicate-underfluid',
    sceneName: 'SilicateUnderfluid',
    title: 'Silicate // Underfluid (3D Action RPG)',
    shortDesc: 'Tri-biome bio-tech action RPG with standalone 15-step Level 0 Calibration Chamber',
    query: '/games/silicate-underfluid',
    accent: '#22d3ee',
    tags: ['silicate', 'underfluid', 'game', 'rpg', 'action', 'level 0', 'tutorial', 'demo'],
  },
  {
    id: 'arcade',
    sceneName: 'Arcade',
    title: 'Math & CS Arcade + Daily Gauntlet',
    shortDesc: 'DFA Builder, Game of Life Challenges, Nash Equilibrium Duel & Daily Timed Gauntlet',
    query: '/games/dfa-builder',
    accent: '#38bdf8',
    tags: ['arcade', 'dfa', 'game of life', 'cellular', 'nash', 'daily', 'gauntlet', 'games'],
  },
  {
    id: 'structure-type-hub',
    sceneName: 'StructureTypeHub',
    title: 'Per-Type 3D Structure Hub',
    shortDesc: 'Intermediate 3D preset, operations & typed relation hub for every structure type',
    query: '/structures/hypergraph',
    accent: '#38bdf8',
    tags: ['structure hub', 'type hub', 'presets', 'structures', 'relations'],
  },
  {
    id: 'data-ai',
    sceneName: 'DataAIHub',
    title: '3D Data & AI Encyclopedia',
    shortDesc: 'Senior Data & AI 3D hub across 14 groups, 84 topics, step traces & challenges',
    query: '/data-ai',
    accent: '#e879f9',
    tags: ['data', 'ai', 'encyclopedia', 'sql', 'ml', 'llm', 'rag', 'transformers', 'attention', 'mlops'],
  },
  {
    id: 'data-ai-sql',
    sceneName: 'DataAITopic',
    title: 'SQL Joins & Execution Plans (3D)',
    shortDesc: 'Hash, Sort-Merge & Nested-Loop 3D trace with Grace spill & query plan blueprint',
    query: '/data-ai/sql-query-internals/joins-execution-plans',
    accent: '#22d3ee',
    tags: ['sql', 'joins', 'hash join', 'execution plan', 'query', 'work_mem', 'database'],
  },
  {
    id: 'data-ai-attention',
    sceneName: 'DataAITopic',
    title: 'Scaled Dot-Product Attention (3D)',
    shortDesc: 'Live Q/K/V 3D Neural Attention Lattice, 1/√d_k scaling, causal mask & KV-cache',
    query: '/data-ai/transformers-attention/scaled-dot-product-attention',
    accent: '#e879f9',
    tags: ['attention', 'transformer', 'qkv', 'softmax', 'kv-cache', 'multi-head', 'deep learning'],
  },
  {
    id: 'data-ai-rag',
    sceneName: 'DataAITopic',
    title: 'Hybrid Retrieval & RAG Pipeline (3D)',
    shortDesc: 'Dense HNSW + Sparse BM25 Reciprocal Rank Fusion & Cross-Encoder reranking',
    query: '/data-ai/retrieval-rag/hybrid-rag-pipeline',
    accent: '#f472b6',
    tags: ['rag', 'retrieval', 'hnsw', 'bm25', 'rrf', 'rerank', 'vector', 'embeddings'],
  },
  {
    id: 'data-ai-streaming',
    sceneName: 'DataAIGroup',
    title: 'Streaming & Event Pipelines (3D)',
    shortDesc: 'Kafka partitions, watermarks, windows, exactly-once & CDC Outbox 3D labs',
    query: '/data-ai/streaming-pipelines',
    accent: '#22d3ee',
    tags: ['kafka', 'streaming', 'watermarks', 'cdc', 'outbox', 'event-time', 'pipelines'],
  },
  {
    id: 'data-ai-agents',
    sceneName: 'DataAIGroup',
    title: 'Agents & Tool Use (3D)',
    shortDesc: 'ReAct loops, structured tool schemas, memory, AST guardrails & multi-agent labs',
    query: '/data-ai/agents-tool-use',
    accent: '#c084fc',
    tags: ['agents', 'react', 'tools', 'guardrails', 'memory', 'planning', 'multi-agent'],
  },
  {
    id: 'data-ai-inference',
    sceneName: 'DataAIGroup',
    title: 'LLM Inference & Serving (3D)',
    shortDesc: 'Prefill vs decode, FP8/INT4 quantization, PagedAttention & speculative decoding',
    query: '/data-ai/llm-inference-serving',
    accent: '#fbbf24',
    tags: ['llm', 'inference', 'paged-attention', 'quantization', 'batching', 'serving'],
  },
  {
    id: 'struct-graphs',
    sceneName: 'Structures',
    title: 'Graphs & Networks (3D)',
    shortDesc: 'Dijkstra shortest path, Kruskal MST, PageRank & Watts–Strogatz small worlds',
    query: '/structures?type=graphs',
    accent: '#38bdf8',
    tags: ['graphs', 'networks', 'dijkstra', 'mst', 'pagerank', 'structures'],
  },
  {
    id: 'struct-polytopes',
    sceneName: 'Structures',
    title: '4D–6D Polytopes & Tesseract',
    shortDesc: 'Live rotating 4D Tesseract, self-dual 24-Cell & Platonic solids in 3D projection',
    query: '/structures?type=polytopes',
    accent: '#f43f5e',
    tags: ['polytopes', 'tesseract', '4d', '24-cell', 'geometry', 'structures'],
  },
  {
    id: 'struct-topology',
    sceneName: 'Structures',
    title: 'Topology & Simplicial Filtrations',
    shortDesc: 'Vietoris–Rips filtrations with live ε Betti numbers, Torus, Möbius & Klein bottle',
    query: '/structures?type=topology',
    accent: '#ec4899',
    tags: ['topology', 'betti', 'manifolds', 'vietoris-rips', 'klein', 'structures'],
  },
  {
    id: 'struct-automata',
    sceneName: 'Structures',
    title: 'Automata, Petri Nets & Qubits',
    shortDesc: 'Step-through DFA/NFA, animated Petri nets & Bloch sphere quantum circuits',
    query: '/structures?type=automata',
    accent: '#c084fc',
    tags: ['automata', 'dfa', 'petri', 'quantum', 'bloch', 'qubits', 'structures'],
  },
  {
    id: 'struct-cubes',
    sceneName: 'Structures',
    title: '3D Data Cubes & Tensors',
    shortDesc: 'Physical 3-indexed OLAP data cubes with interactive Pivot, Slice, Dice & Roll-Up',
    query: '/structures?type=data-cubes',
    accent: '#34d399',
    tags: ['olap', 'cubes', 'tensors', 'slice', 'dice', 'pivot', 'structures'],
  },
  {
    id: 'achievements-hall',
    sceneName: 'AchievementsHall',
    title: '3D Hall of Achievements',
    shortDesc: 'Circular 3D trophy rotunda with 1-click teleport to every unlockable milestone',
    query: '/achievements',
    accent: '#fbbf24',
    tags: ['achievements', 'trophies', 'hall', 'badges', 'codex', 'milestones'],
  },
];

export const NAV_HYPEREDGES = [
  {
    id: 'trail-duality',
    name: 'Duality Trail',
    weight: 1.5,
    members: ['structures', 'structure-type-hub', 'struct-topology', 'hypergraphs', 'soundproof', 'proof-berge', 'ops-transversal', 'hg-non-helly'],
  },
  {
    id: 'trail-extremal',
    name: 'Extremal Counterexamples',
    weight: 1.3,
    members: ['hg-non-helly', 'conj-frankl', 'conj-ryser', 'proof-lp', 'gallery-n4-konig', 'struct-polytopes'],
  },
  {
    id: 'trail-systems',
    name: 'Data & Systems Architecture',
    weight: 1.25,
    members: ['visitors', 'data-ai-streaming', 'data-ai-sql', 'struct-cubes', 'proof-gyo', 'hypergraphs', 'about', 'contact', 'atlas'],
  },
  {
    id: 'trail-topology',
    name: 'Higher-Order Topology',
    weight: 1.15,
    members: ['cube', 'gallery-non-helly', 'conj-recon', 'hg-venn', 'gallery-aut', 'struct-topology', 'struct-polytopes'],
  },
  {
    id: 'trail-algebra',
    name: 'Combinatorial Algebra',
    weight: 1.1,
    members: ['ops', 'ops-transversal', 'conj-frankl', 'conj-ryser', 'gallery-n4-konig', 'struct-graphs', 'struct-automata'],
  },
  {
    id: 'trail-acoustics',
    name: 'Acoustic & Generative Math',
    weight: 1.1,
    members: ['structures', 'struct-automata', 'hypergraphs', 'soundproof', 'hg-venn', 'favorites', 'history'],
  },
  {
    id: 'trail-games',
    name: 'Interactive Games & Puzzles',
    weight: 1.2,
    members: ['games', 'puzzle-hub', 'silicate-underfluid', 'arcade', 'achievements-hall', 'hypergraphs', 'soundproof', 'favorites'],
  },
  {
    id: 'trail-data-ai',
    name: 'Data & AI Engineering Encyclopedia',
    weight: 1.2,
    members: [
      'data-ai',
      'data-ai-sql',
      'data-ai-attention',
      'data-ai-rag',
      'data-ai-streaming',
      'data-ai-agents',
      'data-ai-inference',
      'visitors',
      'structures',
      'struct-graphs',
      'struct-cubes',
      'soundproof',
    ],
  },
  {
    id: 'trail-overview',
    name: 'Portfolio Highlights',
    weight: 1.0,
    members: [
      'home',
      'atlas',
      'achievements-hall',
      'about',
      'visitors',
      'structures',
      'data-ai',
      'hypergraphs',
      'games',
      'conj-frankl',
      'proof-berge',
      'contact',
    ],
  },
];

const NODE_INDEX = new Map(NAV_NODES.map((n, idx) => [n.id, idx]));

/**
 * Builds the row-stochastic Zhou–Huang–Schölkopf hypergraph random walk matrix P_hg.
 */
export function buildHypergraphTransitionMatrix() {
  const N = NAV_NODES.length;
  const vertexDeg = new Float64Array(N);

  const edgeIdxLists = NAV_HYPEREDGES.map((e) => ({
    weight: e.weight || 1,
    indices: e.members.map((id) => NODE_INDEX.get(id)).filter((idx) => idx !== undefined),
  }));

  for (const e of edgeIdxLists) {
    for (const u of e.indices) {
      vertexDeg[u] += e.weight;
    }
  }

  const P = Array.from({ length: N }, () => new Float64Array(N));
  for (const e of edgeIdxLists) {
    const k = e.indices.length;
    if (k < 2) continue;
    const invDegE = 1 / (k - 1);
    for (const u of e.indices) {
      if (vertexDeg[u] <= 0) continue;
      const stepW = (e.weight / vertexDeg[u]) * invDegE;
      for (const v of e.indices) {
        if (u === v) continue;
        P[u][v] += stepW;
      }
    }
  }

  return P;
}

const HYPERGRAPH_P = buildHypergraphTransitionMatrix();

/**
 * Maps active scene + snapshot to its closest anchor node ID in NAV_NODES.
 */
export function resolveCurrentNavNodeId(sceneName, snap = null) {
  if (!sceneName || sceneName === 'Home') return 'home';
  if (sceneName === 'About') return 'about';
  if (sceneName === 'Contact') return 'contact';
  if (sceneName === 'Visitors') return 'visitors';
  if (sceneName === 'Structures') {
    if (snap?.structureId === 'graphs') return 'struct-graphs';
    if (snap?.structureId === 'polytopes') return 'struct-polytopes';
    if (snap?.structureId === 'topology') return 'struct-topology';
    if (snap?.structureId === 'automata') return 'struct-automata';
    if (snap?.structureId === 'data-cubes') return 'struct-cubes';
    return 'structures';
  }
  if (sceneName === 'SoundProof') return 'soundproof';
  if (sceneName === 'RelationCube') return 'cube';
  if (sceneName === 'Favorites') return 'favorites';
  if (sceneName === 'History') return 'history';
  if (sceneName === 'SiteAtlas') return 'atlas';
  if (sceneName === 'AchievementsHall') return 'achievements-hall';
  if (sceneName === 'StructureTypeHub') return 'structure-type-hub';
  if (sceneName === 'SilicateUnderfluid') return 'silicate-underfluid';
  if (sceneName === 'Arcade') return 'arcade';
  if (sceneName === 'Games') return 'games';
  if (sceneName === 'PuzzleHub') return 'puzzle-hub';
  if (sceneName === 'DataAIHub') return 'data-ai';
  if (sceneName === 'DataAIGroup') {
    if (snap?.groupId === 'streaming-pipelines') return 'data-ai-streaming';
    if (snap?.groupId === 'agents-tool-use') return 'data-ai-agents';
    if (snap?.groupId === 'llm-inference-serving') return 'data-ai-inference';
    return 'data-ai';
  }
  if (sceneName === 'DataAITopic') {
    if (snap?.groupId === 'sql-query-internals') return 'data-ai-sql';
    if (snap?.topicId === 'scaled-dot-product-attention') return 'data-ai-attention';
    if (snap?.topicId === 'hybrid-rag-pipeline') return 'data-ai-rag';
    if (snap?.groupId === 'streaming-pipelines') return 'data-ai-streaming';
    if (snap?.groupId === 'agents-tool-use') return 'data-ai-agents';
    if (snap?.groupId === 'llm-inference-serving') return 'data-ai-inference';
    return 'data-ai';
  }

  if (sceneName === 'Hypergraphs') {
    if (snap?.hypergraphId === 'e3-03') return 'hg-non-helly';
    if (snap?.hypergraphId === 'e3-29') return 'hg-venn';
    return 'hypergraphs';
  }
  if (sceneName === 'HypergraphOps') {
    return snap?.opId === 'transversal' ? 'ops-transversal' : 'ops';
  }
  if (sceneName === 'PropertyGallery') {
    if (snap?.slice4Id === 'n4-non-konig') return 'gallery-n4-konig';
    if (snap?.query) return 'gallery-aut';
    return 'gallery-non-helly';
  }
  if (sceneName === 'Conjectures') {
    if (snap?.conjectureId === 'ryser') return 'conj-ryser';
    if (snap?.conjectureId === 'reconstruction') return 'conj-recon';
    return 'conj-frankl';
  }
  if (sceneName === 'VisualProofs') {
    if (snap?.proofId === 'lp-duality-sandwich') return 'proof-lp';
    if (snap?.proofId === 'gyo-acyclicity') return 'proof-gyo';
    return 'proof-berge';
  }
  return 'home';
}

/**
 * Computes Personalized Hypergraph PageRank via power iteration:
 *   r_{t+1} = (1 - α) * s + α * (r_t * P_hg)
 */
export function computeHypergraphPPR(restartVec, { damping = 0.72, iterations = 28 } = {}) {
  const N = NAV_NODES.length;
  // Normalize restart vector
  let sSum = 0;
  for (let i = 0; i < N; i += 1) sSum += Math.max(0, restartVec[i] || 0);
  const s = new Float64Array(N);
  if (sSum > 0) {
    for (let i = 0; i < N; i += 1) s[i] = Math.max(0, restartVec[i] || 0) / sSum;
  } else {
    s.fill(1 / N);
  }

  let r = Float64Array.from(s);
  const next = new Float64Array(N);

  for (let iter = 0; iter < iterations; iter += 1) {
    next.fill(0);
    for (let u = 0; u < N; u += 1) {
      const ru = r[u];
      if (ru < 1e-12) continue;
      const row = HYPERGRAPH_P[u];
      for (let v = 0; v < N; v += 1) {
        next[v] += ru * row[v];
      }
    }
    let l1Diff = 0;
    for (let i = 0; i < N; i += 1) {
      const val = (1 - damping) * s[i] + damping * next[i];
      l1Diff += Math.abs(val - r[i]);
      r[i] = val;
    }
    if (l1Diff < 1e-7) break;
  }

  return r;
}

function findSharedTrailName(nodeAId, nodeBId) {
  for (const e of NAV_HYPEREDGES) {
    if (e.members.includes(nodeAId) && e.members.includes(nodeBId)) {
      return e.name;
    }
  }
  for (const e of NAV_HYPEREDGES) {
    if (e.members.includes(nodeBId)) return e.name;
  }
  return 'Hypergraph Walk';
}

/**
 * Ranks the Top `limit` contextual "Where to Go Next" destinations using:
 *   Hybrid Score = 0.62 * HypergraphPPR + 0.18 * CrowdTransition + 0.20 * ContextBoost - NoveltyPenalty
 */
export function rankNextDestinations({
  currentScene = 'Home',
  currentSnapshot = null,
  currentHypergraph = null,
  historyEntries = [],
  crowdTransitions = null, // Map<fromSceneName, Map<toSceneName, count>>
  crowdSubRoutes = null, // Array<{ sub_route, count }> | Map<subRoute, count>
  limit = 3,
} = {}) {
  const N = NAV_NODES.length;
  const curId = resolveCurrentNavNodeId(currentScene, currentSnapshot);
  const curIdx = NODE_INDEX.get(curId) ?? 0;

  // 1. Build personalized restart vector seeded on active node + recent history
  const restart = new Float64Array(N);
  restart[curIdx] += 1.0;

  const recent = (historyEntries || []).slice(-3);
  recent.forEach((entry, idx) => {
    const rId = resolveCurrentNavNodeId(entry.sceneName, entry.stateSnapshot);
    const rIdx = NODE_INDEX.get(rId);
    if (rIdx !== undefined && rIdx !== curIdx) {
      restart[rIdx] += 0.22 * (idx + 1);
    }
  });

  // 2. Contextual mathematical triggers from active hypergraph / scene state
  const contextBoost = new Float64Array(N);
  const boost = (id, amount) => {
    const idx = NODE_INDEX.get(id);
    if (idx !== undefined) {
      contextBoost[idx] += amount;
      restart[idx] += amount * 0.45;
    }
  };

  if (currentScene === 'Home') {
    // On Home, spotlight deeper Workbench trails that aren't directly one of the 4 base portals
    boost('proof-berge', 0.45);
    boost('conj-frankl', 0.42);
    boost('gallery-aut', 0.35);
    boost('soundproof', 0.28);
  }

  if (currentHypergraph) {
    const props = currentHypergraph.properties || {};
    if (props.isHelly === false) {
      boost('proof-berge', 0.72);
      boost('gallery-non-helly', 0.62);
      boost('proof-lp', 0.35);
    }
    if (currentHypergraph.source === 'database') {
      boost('proof-gyo', 0.78);
      boost('visitors', 0.48);
    }
    if (props.isSelfDual) {
      boost('soundproof', 0.68);
    }
    if (currentHypergraph.numEdges >= 4 || currentHypergraph.source === 'benchmark') {
      boost('conj-ryser', 0.55);
      boost('conj-recon', 0.52);
    }
  }

  if (currentScene === 'Visitors') {
    boost('proof-gyo', 0.62);
    boost('hypergraphs', 0.45);
    boost('about', 0.38);
  } else if (currentScene === 'About') {
    boost('visitors', 0.55);
    boost('hypergraphs', 0.55);
    boost('contact', 0.42);
  } else if (currentScene === 'Conjectures') {
    boost('proof-lp', 0.58);
    boost('gallery-n4-konig', 0.54);
    boost('ops-transversal', 0.36);
  } else if (currentScene === 'VisualProofs') {
    boost('conj-frankl', 0.52);
    boost('gallery-non-helly', 0.48);
    boost('soundproof', 0.44);
  } else if (currentScene === 'Structures') {
    boost('struct-graphs', 0.48);
    boost('struct-polytopes', 0.45);
    boost('struct-topology', 0.44);
    boost('hypergraphs', 0.56);
    boost('soundproof', 0.52);
  } else if (currentScene === 'Games') {
    boost('puzzle-hub', 0.72);
    boost('achievements-hall', 0.5);
    boost('hypergraphs', 0.44);
  } else if (currentScene === 'PuzzleHub') {
    boost('hypergraphs', 0.58);
    boost('achievements-hall', 0.48);
    boost('games', 0.42);
  } else if (currentScene === 'AchievementsHall') {
    boost('data-ai', 0.54);
    boost('structures', 0.52);
    boost('games', 0.48);
  } else if (currentScene === 'DataAIHub' || currentScene === 'DataAIGroup') {
    boost('data-ai-sql', 0.58);
    boost('data-ai-attention', 0.56);
    boost('data-ai-rag', 0.54);
    boost('data-ai-streaming', 0.5);
    boost('data-ai-agents', 0.48);
    boost('struct-cubes', 0.42);
  } else if (currentScene === 'DataAITopic') {
    boost('data-ai-sql', 0.46);
    boost('data-ai-attention', 0.46);
    boost('data-ai-rag', 0.46);
    boost('data-ai-inference', 0.44);
    boost('soundproof', 0.46);
    boost('struct-graphs', 0.42);
  }

  const ppr = computeHypergraphPPR(restart);

  // 3. Empirical Crowd Transition probabilities from read-only visitorStream telemetry
  const crowdProb = new Float64Array(N);
  const fromRow = crowdTransitions?.get?.(currentScene);
  if (fromRow && fromRow.size > 0) {
    let totalCount = 0;
    for (const c of fromRow.values()) totalCount += c;
    if (totalCount > 0) {
      for (let i = 0; i < N; i += 1) {
        const sc = NAV_NODES[i].sceneName;
        const cnt = fromRow.get(sc) || 0;
        crowdProb[i] = cnt / totalCount;
      }
    }
  }

  // 3b. Granular live sub-route crowd boost for Structure hubs & Data & AI groups/topics
  if (crowdSubRoutes) {
    const entries = Array.isArray(crowdSubRoutes)
      ? crowdSubRoutes.map((r) => [r?.sub_route, Number(r?.count) || 0])
      : crowdSubRoutes instanceof Map
      ? [...crowdSubRoutes.entries()]
      : [];
    const totalSub = entries.reduce((acc, [, c]) => acc + Math.max(0, c), 0);
    if (totalSub > 0) {
      for (const [sr, cnt] of entries) {
        if (!sr || cnt <= 0) continue;
        const share = cnt / totalSub;
        for (let i = 0; i < N; i += 1) {
          const q = NAV_NODES[i].query || '';
          if (q && (q === sr || sr.startsWith(q) || q.startsWith(sr))) {
            crowdProb[i] = Math.min(1, crowdProb[i] + share * 0.65);
          }
        }
      }
    }
  }

  // 4. Session visit counts for UCB-style exploration novelty damping
  const sceneVisits = new Map();
  const nodeVisits = new Map();
  for (const entry of historyEntries || []) {
    sceneVisits.set(entry.sceneName, (sceneVisits.get(entry.sceneName) || 0) + 1);
    const nId = resolveCurrentNavNodeId(entry.sceneName, entry.stateSnapshot);
    nodeVisits.set(nId, (nodeVisits.get(nId) || 0) + 1);
  }

  // Score all candidate nodes (excluding current node and redundant same-scene home)
  const scored = [];
  for (let i = 0; i < N; i += 1) {
    const node = NAV_NODES[i];
    if (node.id === curId) continue;
    if (node.sceneName === 'Home') continue; // Dedicated Home button already exists in top-left!
    if (node.sceneName === 'History' && (historyEntries?.length || 0) < 3) continue;
    if (currentScene === 'Home' && ['about', 'contact', 'visitors', 'structures', 'hypergraphs', 'games', 'data-ai'].includes(node.id)) {
      // On Home, the primary portals are already front-and-center in 3D!
      continue;
    }

    const vCount = nodeVisits.get(node.id) || 0;
    const scCount = sceneVisits.get(node.sceneName) || 0;
    const noveltyPenalty = Math.min(0.42, vCount * 0.16 + Math.max(0, scCount - 1) * 0.06);
    const sameSceneDiscount = node.sceneName === currentScene ? 0.12 : 0;

    // Normalize PPR magnitude to [0, 1] scale (typical values ~0.02..0.22)
    const pprNorm = Math.min(1, ppr[i] * 5.2);
    const score =
      0.62 * pprNorm +
      0.18 * crowdProb[i] +
      0.2 * Math.min(1, contextBoost[i]) -
      noveltyPenalty -
      sameSceneDiscount;

    const trailName = findSharedTrailName(curId, node.id);
    const reasonTag =
      contextBoost[i] >= 0.5
        ? `Contextual · ${trailName}`
        : crowdProb[i] >= 0.25
        ? `Crowd + ${trailName}`
        : trailName;

    scored.push({
      ...node,
      score: Number(Math.max(0, score).toFixed(3)),
      ppr: Number(ppr[i].toFixed(4)),
      crowdProb: Number(crowdProb[i].toFixed(3)),
      trailName,
      reason: `${reasonTag} · PPR ${pprNorm.toFixed(2)}`,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Diversify: avoid recommending 2 destinations from the exact same scene in the top 3
  const picked = [];
  const usedScenes = new Set();
  for (const cand of scored) {
    if (usedScenes.has(cand.sceneName) && scored.length > limit + 2) continue;
    picked.push(cand);
    usedScenes.add(cand.sceneName);
    if (picked.length >= limit) break;
  }

  return picked;
}
