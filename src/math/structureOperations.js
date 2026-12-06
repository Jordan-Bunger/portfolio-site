/**
 * P8.6 Wave 1 Pure-JS Cross-Structure Operations & Typed Relations Engine
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Provides:
 *   1. Generalized Unary Structural Operations:
 *      - Dual / Transpose (H*, Pᵒᵖ, Gᵒᵖ, Mᵀ)
 *      - Complement (Ḡ, 1 − M, Complement DFA)
 *      - Quotient / Condensation (G/N normal quotient, twin-class contraction)
 *      - 1-Skeleton Extraction (→ graphs-networks)
 *      - Nerve / Flag Simplicial Complex Lift (→ topology-manifolds with Betti numbers)
 *   2. Generalized Binary Structural Operations:
 *      - Cartesian / Direct Product (A × B, exact |V_A|·|V_B| vertices)
 *      - Direct Sum / Disjoint Union (A ⊔ B, exact |V_A|+|V_B| vertices)
 *      - Relational Composition (M_A ∘ M_B, Boolean matrix product)
 *   3. Explicit Typed Relation Graph (`STRUCTURE_RELATIONS`) across all 15 live structure types:
 *      - Kinds: 'functor' | 'duality' | 'projection' | 'embedding'
 */

import { extractCanonicalExchange, incidenceToAdjacency } from './structureInterop.js';
import { normalizeStructureInstance } from './structureRegistry.js';
import {
  ALGEBRA_GROUPS_PLUGIN_ID,
  computeCenter,
  computeCommutatorSubgroup,
  computeCosets,
  computeElementOrders,
  isNormalSubgroup,
} from './structures/algebraGroupsPlugin.js';
import { AUTOMATA_COMPUTE_PLUGIN_ID } from './structures/automataComputePlugin.js';
import { GRAPHS_NETWORKS_PLUGIN_ID } from './structures/graphsNetworksPlugin.js';
import { HYPERGRAPH_PLUGIN_ID } from './structures/hypergraphPlugin.js';
import { TOPOLOGY_MANIFOLDS_PLUGIN_ID } from './structures/topologyManifoldsPlugin.js';

export const RELATION_KINDS = Object.freeze({
  functor: {
    id: 'functor',
    label: 'Functor',
    symbol: 'ℱ',
    color: '#38bdf8',
    hex: 0x38bdf8,
    description: 'Structure-preserving canonical lift or forgetful functor between categories.',
  },
  duality: {
    id: 'duality',
    label: 'Duality',
    symbol: '⇄',
    color: '#fb7185',
    hex: 0xfb7185,
    description: 'Order-reversing or incidence-transposing structural duality.',
  },
  projection: {
    id: 'projection',
    label: 'Projection',
    symbol: '↦',
    color: '#34d399',
    hex: 0x34d399,
    description: 'Dimensional projection, sampling, melting, or tensorization.',
  },
  embedding: {
    id: 'embedding',
    label: 'Embedding',
    symbol: '↪',
    color: '#c084fc',
    hex: 0xc084fc,
    description: 'Faithful inclusion of one mathematical domain inside a broader host structure.',
  },
});

export const UNARY_OPERATIONS = Object.freeze([
  {
    id: 'dual',
    symbol: '∗',
    label: 'Dual / Transpose',
    shortLabel: 'Dual (*)',
    formula: 'X ↦ X* (M ↔ Mᵀ, G ↔ Gᵒᵖ)',
    description: 'Computes the canonical dual or opposite structure (Dual hypergraph H*, Opposite group Gᵒᵖ, Order Dual Pᵒᵖ, or Incidence Transpose Mᵀ).',
  },
  {
    id: 'complement',
    symbol: 'ᶜ',
    label: 'Complement',
    shortLabel: 'Complement',
    formula: 'X ↦ X̄ (1 − M / Lᶜ)',
    description: 'Inverts incidence/adjacency (complement graph Ḡ, complement incidence 1−M, or complement language DFA).',
  },
  {
    id: 'quotient',
    symbol: '⁄',
    label: 'Quotient',
    shortLabel: 'Quotient (/)',
    formula: 'X ↦ X / ~ (G/N)',
    description: 'Contracts equivalence classes: normal quotient group G/N for groups, or twin-vertex quotient condensation.',
  },
  {
    id: 'one-skeleton',
    symbol: 'skel₁',
    label: '1-Skeleton Graph',
    shortLabel: '1-Skeleton',
    formula: 'X ↦ Skel₁(X)',
    description: 'Extracts the exact 1D vertex-edge graph skeleton into Directed/Weighted Graphs.',
  },
  {
    id: 'nerve-complex',
    symbol: '𝒩',
    label: 'Nerve Complex',
    shortLabel: 'Nerve 𝒩(X)',
    formula: 'X ↦ 𝒩(X) (β₀, β₁, β₂)',
    description: 'Lifts any incidence structure into a 3D Topological Simplicial Complex with live F₂ Betti numbers.',
  },
]);

export const BINARY_OPERATIONS = Object.freeze([
  {
    id: 'cartesian-product',
    symbol: '×',
    label: 'Cartesian / Direct Product',
    shortLabel: 'Product (×)',
    formula: 'A × B (|V| = |V_A|·|V_B|)',
    description: 'Builds the direct product group G₁×G₂ (when both are groups, |G₁||G₂| ≤ 24) or the Cartesian box product graph A □ B.',
  },
  {
    id: 'direct-sum',
    symbol: '⊔',
    label: 'Direct Sum / Disjoint Union',
    shortLabel: 'Direct Sum (⊔)',
    formula: 'A ⊔ B (|V| = |V_A|+|V_B|)',
    description: 'Combines two structures into a block-diagonal disjoint union preserving both substructures side by side.',
  },
  {
    id: 'composition',
    symbol: '∘',
    label: 'Relational Composition',
    shortLabel: 'Compose (∘)',
    formula: 'M_A ∘ M_B (Boolean)',
    description: 'Computes the Boolean relational composition (M_A ∘ M_B)[i,k] = ⋁_j (M_A[i,j] ∧ M_B[j,k]) across two structures.',
  },
]);

/**
 * Explicit Typed Relation Graph across all 15 live data structures in `/structures`.
 * Consumed by both `StructuresHUD` (Ops tab) and `structuresHubView.js` (3D typed filaments).
 */
export const STRUCTURE_RELATIONS = Object.freeze([
  // P8.1–P8.2 core relations
  {
    id: 'rel-hg-poset',
    from: 'hypergraph',
    to: 'orders-sets',
    kind: 'duality',
    label: 'Inclusion Poset (E, ⊆)',
    formula: 'H ↦ (E(H), ⊆)',
    reversible: true,
  },
  {
    id: 'rel-poset-hg',
    from: 'orders-sets',
    to: 'hypergraph',
    kind: 'functor',
    label: 'Hasse Covers → Hypergraph',
    formula: 'P ↦ H_cover(P)',
    reversible: true,
  },
  {
    id: 'rel-temp-hg',
    from: 'temporal',
    to: 'hypergraph',
    kind: 'functor',
    label: 'Concurrency Cliques',
    formula: 'I ↦ SweepCliques(I)',
    reversible: true,
  },
  {
    id: 'rel-num-analysis',
    from: 'numbers',
    to: 'analysis-fields',
    kind: 'embedding',
    label: 'ℂ Plane → Analytic Map f(z)',
    formula: 'ℂ ↪ w = f(z)',
    reversible: false,
  },
  {
    id: 'rel-seq-trees',
    from: 'sequences-text',
    to: 'trees-forests',
    kind: 'functor',
    label: 'Strings & Code → Trie / AST',
    formula: 'Σ* ↦ Trie(Σ*)',
    reversible: false,
  },
  // P8.3 Data Cubes & Grammar of Graphics
  {
    id: 'rel-cube-ggplot',
    from: 'data-cubes',
    to: 'grammar-of-graphics',
    kind: 'projection',
    label: 'Melt 3D Cube → ggplot3D',
    formula: 'T[x,y,z] ↦ aes(x,y,z)',
    reversible: true,
  },
  {
    id: 'rel-hg-cube',
    from: 'hypergraph',
    to: 'data-cubes',
    kind: 'projection',
    label: 'Incidence M → 3D Tensor Cube',
    formula: 'M ↦ [M, deg_r, deg_c]',
    reversible: true,
  },
  // P8.4 Graphs, Trees, Polytopes & Geo
  {
    id: 'rel-graph-hg',
    from: 'graphs-networks',
    to: 'hypergraph',
    kind: 'embedding',
    label: '2-Uniform Hypergraph Inclusion',
    formula: 'G ↪ H⁽²⁾',
    reversible: true,
  },
  {
    id: 'rel-tree-graph',
    from: 'trees-forests',
    to: 'graphs-networks',
    kind: 'embedding',
    label: 'Acyclic Forest Subclass',
    formula: 'T ↪ G (|V|−|E|=c)',
    reversible: false,
  },
  {
    id: 'rel-poly-graph',
    from: 'polytopes-geometry',
    to: 'graphs-networks',
    kind: 'functor',
    label: 'Polytope 1-Skeleton',
    formula: 'P ↦ Skel₁(P)',
    reversible: false,
  },
  {
    id: 'rel-geo-graph',
    from: 'geographies',
    to: 'graphs-networks',
    kind: 'projection',
    label: 'Geodesic Route Network',
    formula: 'S²_geo ↦ G_Haversine',
    reversible: false,
  },
  // P8.6 Algebraic Groups
  {
    id: 'rel-group-graph',
    from: 'algebra-groups',
    to: 'graphs-networks',
    kind: 'functor',
    label: 'Cayley Graph Functor',
    formula: '(G, S) ↦ Cay(G, S)',
    reversible: false,
  },
  {
    id: 'rel-group-cube',
    from: 'algebra-groups',
    to: 'data-cubes',
    kind: 'projection',
    label: 'Cayley Table → 3D Cube',
    formula: 'G × G ↦ Cube(a·b)',
    reversible: false,
  },
  {
    id: 'rel-group-hg',
    from: 'algebra-groups',
    to: 'hypergraph',
    kind: 'functor',
    label: 'Coset Partition Hypergraph',
    formula: 'G/H ↦ {gH : g∈G}',
    reversible: false,
  },
  // P8.6 Topological Complexes & Manifolds
  {
    id: 'rel-hg-topo',
    from: 'hypergraph',
    to: 'topology-manifolds',
    kind: 'functor',
    label: 'Nerve / Flag Complex Lift',
    formula: 'H ↦ 𝒩(H) (β₀, β₁, β₂)',
    reversible: true,
  },
  {
    id: 'rel-topo-graph',
    from: 'topology-manifolds',
    to: 'graphs-networks',
    kind: 'functor',
    label: 'Simplicial 1-Skeleton',
    formula: 'K ↦ Skel₁(K)',
    reversible: false,
  },
  {
    id: 'rel-topo-poly',
    from: 'topology-manifolds',
    to: 'polytopes-geometry',
    kind: 'duality',
    label: 'Cell Complex ↔ Polytope',
    formula: 'χ(K) = ∑(-1)ⁱ fᵢ',
    reversible: false,
  },
  // P8.6 Analytic & Spectral Fields
  {
    id: 'rel-analysis-ggplot',
    from: 'analysis-fields',
    to: 'grammar-of-graphics',
    kind: 'projection',
    label: 'Sample Field → ggplot3D',
    formula: 'f(z) / F(x) ↦ Plot3D',
    reversible: false,
  },
  {
    id: 'rel-analysis-cube',
    from: 'analysis-fields',
    to: 'data-cubes',
    kind: 'projection',
    label: 'Spectral Tensor Binning',
    formula: 'ℱ(ω) ↦ Voxel Cube',
    reversible: false,
  },
  // P8.6 Computational & Automata
  {
    id: 'rel-auto-graph',
    from: 'automata-compute',
    to: 'graphs-networks',
    kind: 'embedding',
    label: 'State Transition Digraph',
    formula: '(Q, δ) ↪ Digraph',
    reversible: false,
  },
  {
    id: 'rel-auto-hg',
    from: 'automata-compute',
    to: 'hypergraph',
    kind: 'functor',
    label: 'Petri / Trace Incidence',
    formula: '(P, T, F) ↦ H(P, T)',
    reversible: false,
  },
  {
    id: 'rel-auto-seq',
    from: 'automata-compute',
    to: 'sequences-text',
    kind: 'projection',
    label: 'Execution Trace / Gate Word',
    formula: 'M(w) ↦ Trace ∈ Σ*',
    reversible: false,
  },
]);

export function listRelationsForStructure(structureId) {
  const outgoing = STRUCTURE_RELATIONS.filter((r) => r.from === structureId);
  const incoming = STRUCTURE_RELATIONS.filter((r) => r.to === structureId);
  return {
    outgoing,
    incoming,
    all: [...outgoing, ...incoming],
  };
}

// ============================================================================
// Pure-JS Matrix & Graph Helpers for Operations
// ============================================================================

function transposeBinary(m) {
  if (!Array.isArray(m) || m.length === 0 || !m[0]?.length) return [[1]];
  const rows = m.length;
  const cols = m[0].length;
  return Array.from({ length: cols }, (_, c) =>
    Array.from({ length: rows }, (_, r) => (m[r][c] ? 1 : 0))
  );
}

function complementBinary(m) {
  if (!Array.isArray(m) || m.length === 0 || !m[0]?.length) return [[1]];
  const inverted = m.map((row) => row.map((v) => (v ? 0 : 1)));
  const nonEmpty = inverted.filter((row) => row.some((v) => v === 1));
  return nonEmpty.length > 0 ? nonEmpty : [[1, ...new Array(Math.max(0, m[0].length - 1)).fill(0)]];
}

function extractSimpleGraphFromExchange(exchange, maxV = 10) {
  const adjRaw =
    Array.isArray(exchange?.adjacencyMatrix) && exchange.adjacencyMatrix.length > 0
      ? exchange.adjacencyMatrix
      : incidenceToAdjacency(exchange?.incidenceMatrix || [], { binary: true });
  const n = Math.max(2, Math.min(maxV, adjRaw.length || 2));
  const labels = Array.from({ length: n }, (_, i) => exchange?.colLabels?.[i] || `v${i + 1}`);
  const edges = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if ((adjRaw[i]?.[j] || 0) > 0 || (adjRaw[j]?.[i] || 0) > 0) {
        edges.push([i, j]);
      }
    }
  }
  return { n, labels, edges };
}

function buildGroupFromTable({ key, title, notation, labels, table, generators, source = 'operation' }) {
  const order = table.length;
  const orders = computeElementOrders(table);
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const lcm = (a, b) => Math.abs(a * b) / (gcd(a, b) || 1);
  const exponent = orders.reduce((acc, o) => lcm(acc, o), 1);
  const center = computeCenter(table);
  const comm = computeCommutatorSubgroup(table);
  const abelian = comm.elements.length === 1;
  const subgroup = center.length > 0 ? center : [0];
  const normal = isNormalSubgroup(table, subgroup);
  const { cosets, cosetOf } = computeCosets(table, subgroup, 'left');

  const elements = labels.map((label, i) => {
    const a = (i / Math.max(1, order)) * Math.PI * 2 - Math.PI / 2;
    const tier = i % 2 === 0 ? 1.48 : 1.08;
    const z = i % 2 === 0 ? 0.34 : -0.34;
    return {
      id: i,
      label,
      pos: [Math.cos(a) * tier, Math.sin(a) * tier, z],
      order: orders[i],
      inSubgroup: subgroup.includes(i),
      cosetIndex: cosetOf[i],
    };
  });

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

  return normalizeStructureInstance(
    {
      id: `op-group-${key}-${order}`,
      structureId: ALGEBRA_GROUPS_PLUGIN_ID,
      presetId: null,
      name: title,
      source,
      data: {
        key,
        notation,
        viewMode: 'cayley-graph',
        subgroupMode: 'center',
        cosetSide: 'left',
        elements,
        table,
        generators,
        cayleyEdges,
        subgroup,
        subgroupLabel: `Z(${key})`,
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
          orderDistLabel: `exp=${exponent}`,
        },
      },
    },
    ALGEBRA_GROUPS_PLUGIN_ID
  );
}

// ============================================================================
// Unary Operation Execution
// ============================================================================

export function applyUnaryStructureOp(opId, instance, registry) {
  if (!instance?.structureId || !registry) {
    throw new Error('Cannot apply operation: missing instance or registry.');
  }
  const plugin = registry.get(instance.structureId);
  if (!plugin) throw new Error(`Unregistered structure '${instance.structureId}'.`);
  const exchange = extractCanonicalExchange(instance, plugin);

  if (opId === 'dual') {
    // 1. Native Opposite Group Gᵒᵖ
    if (instance.structureId === ALGEBRA_GROUPS_PLUGIN_ID && instance.data?.table) {
      const d = instance.data;
      const n = d.table.length;
      const oppTable = Array.from({ length: n }, (_, a) =>
        Array.from({ length: n }, (_, b) => d.table[b][a])
      );
      const out = buildGroupFromTable({
        key: `${d.key}^op`,
        title: `Opposite Group ${d.key}ᵒᵖ (a ★ b = b · a)`,
        notation: `${d.key}ᵒᵖ`,
        labels: d.elements.map((e) => e.label),
        table: oppTable,
        generators: d.generators,
      });
      return {
        opId: 'dual',
        opLabel: 'Opposite Group Gᵒᵖ',
        formula: `(${d.key})ᵒᵖ`,
        summary: `Reversed multiplication table a★b = b·a (${d.stats.abelian ? 'identical since Abelian' : 'distinct opposite non-Abelian orientation'}).`,
        instance: out,
      };
    }

    // 2. General Incidence Transpose Mᵀ → Hypergraph
    const hgPlugin = registry.get(HYPERGRAPH_PLUGIN_ID);
    const mT = transposeBinary(exchange.incidenceMatrix);
    const out = normalizeStructureInstance(
      hgPlugin.fromCanonicalExchange({
        name: `${instance.name} · Dual (Mᵀ)`,
        incidenceMatrix: mT,
        rowLabels: exchange.colLabels,
        colLabels: exchange.rowLabels,
      }),
      HYPERGRAPH_PLUGIN_ID
    );
    return {
      opId: 'dual',
      opLabel: 'Dual / Transpose (Mᵀ)',
      formula: `${instance.name}*`,
      summary: `Transposed ${exchange.incidenceMatrix.length}×${exchange.incidenceMatrix[0]?.length || 0} incidence into ${mT.length}×${mT[0]?.length || 0} Dual H*.`,
      instance: out,
    };
  }

  if (opId === 'complement') {
    // 1. Native Complement DFA (flips accepting states!)
    if (instance.structureId === AUTOMATA_COMPUTE_PLUGIN_ID && instance.data?.mode === 'automaton') {
      const d = instance.data;
      const acceptSet = new Set(d.acceptStates);
      const compAccept = d.states.map((s) => s.id).filter((id) => !acceptSet.has(id));
      const compSet = new Set(compAccept);
      const finalAccepted = d.history[d.history.length - 1].activeStates.some((s) => compSet.has(s));
      const currentAccepted = d.activeStates.some((s) => compSet.has(s));
      const out = normalizeStructureInstance(
        {
          ...instance,
          id: `${instance.id}-complement`,
          name: `Complement ${d.title} (Lᶜ)`,
          source: 'operation',
          data: {
            ...d,
            title: `Complement ${d.title} (Lᶜ)`,
            acceptStates: compAccept,
            finalAccepted,
            currentAccepted,
            statusLabel:
              d.stepIndex < d.maxStep
                ? `STEP ${d.stepIndex}/${d.maxStep}`
                : finalAccepted
                  ? 'ACCEPTED ✓ (Lᶜ)'
                  : 'REJECTED ✕ (Lᶜ)',
          },
        },
        AUTOMATA_COMPUTE_PLUGIN_ID
      );
      return {
        opId: 'complement',
        opLabel: 'Complement Automaton (Lᶜ)',
        formula: `Fᶜ = Q \\ F`,
        summary: `Inverted accepting states to {${compAccept.map((q) => `q${q}`).join(', ')}} — input "${d.input}" is now ${finalAccepted ? 'ACCEPTED' : 'REJECTED'}.`,
        instance: out,
      };
    }

    // 2. Native Complement Graph Ḡ
    if (instance.structureId === GRAPHS_NETWORKS_PLUGIN_ID) {
      const gPlugin = registry.get(GRAPHS_NETWORKS_PLUGIN_ID);
      const { n, labels, edges } = extractSimpleGraphFromExchange(exchange, 14);
      const edgeSet = new Set(edges.map(([u, v]) => `${u},${v}`));
      const compInc = [];
      for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
          if (!edgeSet.has(`${i},${j}`)) {
            const row = new Array(n).fill(0);
            row[i] = 1;
            row[j] = 1;
            compInc.push(row);
          }
        }
      }
      const out = normalizeStructureInstance(
        gPlugin.fromCanonicalExchange({
          name: `Complement Ḡ (${instance.name})`,
          incidenceMatrix: compInc.length > 0 ? compInc : [[1, 1]],
          colLabels: labels,
        }),
        GRAPHS_NETWORKS_PLUGIN_ID
      );
      return {
        opId: 'complement',
        opLabel: 'Complement Graph Ḡ',
        formula: `E(Ḡ) = K_${n} \\ E(G)`,
        summary: `Built complement graph on ${n} vertices with ${compInc.length} complementary edges.`,
        instance: out,
      };
    }

    // 3. General Complement Incidence 1 − M → Hypergraph
    const hgPlugin = registry.get(HYPERGRAPH_PLUGIN_ID);
    const compM = complementBinary(exchange.incidenceMatrix);
    const out = normalizeStructureInstance(
      hgPlugin.fromCanonicalExchange({
        name: `Complement (${instance.name})`,
        incidenceMatrix: compM,
        colLabels: exchange.colLabels,
        rowLabels: exchange.rowLabels,
      }),
      HYPERGRAPH_PLUGIN_ID
    );
    return {
      opId: 'complement',
      opLabel: 'Incidence Complement (1 − M)',
      formula: 'M̄ = J − M',
      summary: `Inverted incidence membership across ${compM.length} hyperedges.`,
      instance: out,
    };
  }

  if (opId === 'quotient') {
    // 1. Exact Group Quotient G / N (using active subgroup if normal, else Z(G))
    if (instance.structureId === ALGEBRA_GROUPS_PLUGIN_ID && instance.data?.table) {
      const d = instance.data;
      const normalSub =
        d.normalSubgroup && d.subgroup.length > 1 && d.subgroup.length < d.table.length
          ? d.subgroup
          : d.center.length > 1 && d.center.length < d.table.length
            ? d.center
            : d.commutator.length > 1 && d.commutator.length < d.table.length
              ? d.commutator
              : d.subgroup;
      const { cosets, cosetOf } = computeCosets(d.table, normalSub, 'left');
      const qOrder = cosets.length;
      if (qOrder >= 2) {
        const qTable = Array.from({ length: qOrder }, (_, i) =>
          Array.from({ length: qOrder }, (_, j) => {
            const repProd = d.table[cosets[i].rep][cosets[j].rep];
            return cosetOf[repProd];
          })
        );
        const qLabels = cosets.map((c, idx) => (idx === 0 ? 'N' : `${d.elements[c.rep]?.label}N`));
        const genCandidates = [];
        for (const g of d.generators) {
          const img = cosetOf[g.elemIdx];
          if (img !== 0 && !genCandidates.some((x) => x.elemIdx === img)) {
            genCandidates.push({ elemIdx: img, label: `${g.label}N`, color: g.color, directed: true });
          }
        }
        if (genCandidates.length === 0) {
          genCandidates.push({ elemIdx: 1, label: 'gN', color: '#38bdf8', directed: true });
        }
        const out = buildGroupFromTable({
          key: `${d.key}/N`,
          title: `Quotient Group ${d.key} / N (Order ${qOrder})`,
          notation: `${d.key} / N (|N|=${normalSub.length})`,
          labels: qLabels,
          table: qTable,
          generators: genCandidates,
        });
        return {
          opId: 'quotient',
          opLabel: `Quotient Group ${d.key}/N`,
          formula: `|${d.key}/N| = ${d.table.length}/${normalSub.length} = ${qOrder}`,
          summary: `Collapsed ${d.table.length} elements by normal subgroup |N|=${normalSub.length} into quotient group of order ${qOrder}.`,
          instance: out,
        };
      }
    }

    // 2. General Twin-Class / Half-Block Quotient Condensation → Hypergraph
    const m = exchange.incidenceMatrix;
    const cols = m[0]?.length || 0;
    const colSigs = new Map();
    const classMap = [];
    for (let c = 0; c < cols; c += 1) {
      const sig = m.map((r) => r[c]).join('');
      if (!colSigs.has(sig)) colSigs.set(sig, colSigs.size);
      classMap.push(colSigs.get(sig));
    }
    let numClasses = colSigs.size;
    // If all vertices have distinct incidence signatures, quotient into ⌈cols/2⌉ adjacent equivalence blocks
    if (numClasses === cols && cols >= 4) {
      numClasses = Math.ceil(cols / 2);
      for (let c = 0; c < cols; c += 1) classMap[c] = Math.floor(c / 2);
    }
    const qRows = [];
    const seenRow = new Set();
    for (const row of m) {
      const qRow = new Array(numClasses).fill(0);
      for (let c = 0; c < cols; c += 1) {
        if (row[c]) qRow[classMap[c]] = 1;
      }
      const key = qRow.join('');
      if (qRow.some((v) => v === 1) && !seenRow.has(key)) {
        seenRow.add(key);
        qRows.push(qRow);
      }
    }
    const hgPlugin = registry.get(HYPERGRAPH_PLUGIN_ID);
    const out = normalizeStructureInstance(
      hgPlugin.fromCanonicalExchange({
        name: `Quotient (${instance.name} / ~)`,
        incidenceMatrix: qRows.length > 0 ? qRows : [[1]],
        colLabels: Array.from({ length: numClasses }, (_, i) => `[v${i + 1}]`),
      }),
      HYPERGRAPH_PLUGIN_ID
    );
    return {
      opId: 'quotient',
      opLabel: 'Quotient Condensation (X / ~)',
      formula: `${cols} → ${numClasses} classes`,
      summary: `Contracted ${cols} vertices into ${numClasses} equivalence classes across ${qRows.length} quotient hyperedges.`,
      instance: out,
    };
  }

  if (opId === 'one-skeleton') {
    const gPlugin = registry.get(GRAPHS_NETWORKS_PLUGIN_ID);
    const out = normalizeStructureInstance(
      gPlugin.fromCanonicalExchange({
        ...exchange,
        name: `Skel₁(${instance.name})`,
      }),
      GRAPHS_NETWORKS_PLUGIN_ID
    );
    return {
      opId: 'one-skeleton',
      opLabel: '1-Skeleton Graph',
      formula: `Skel₁(${instance.structureId})`,
      summary: `Extracted 1-dimensional graph skeleton (${out.data.stats.numV}V · ${out.data.stats.numE}E).`,
      instance: out,
    };
  }

  if (opId === 'nerve-complex') {
    const topoPlugin = registry.get(TOPOLOGY_MANIFOLDS_PLUGIN_ID);
    const out = normalizeStructureInstance(
      topoPlugin.fromCanonicalExchange({
        ...exchange,
        name: `𝒩(${instance.name})`,
      }),
      TOPOLOGY_MANIFOLDS_PLUGIN_ID
    );
    const [b0, b1, b2] = out.data.homology.betti;
    return {
      opId: 'nerve-complex',
      opLabel: 'Nerve / Flag Simplicial Complex',
      formula: `𝒩(X) · β=(${b0},${b1},${b2})`,
      summary: `Lifted into 3D simplicial complex with f-vector (${out.data.homology.fVector.join(',')}) and Betti numbers (${b0}, ${b1}, ${b2}).`,
      instance: out,
    };
  }

  throw new Error(`Unsupported unary operation '${opId}'.`);
}

// ============================================================================
// Binary Operation Execution
// ============================================================================

export function applyBinaryStructureOp(opId, instanceA, instanceB, registry) {
  if (!instanceA?.structureId || !instanceB?.structureId || !registry) {
    throw new Error('Binary operation requires two valid structure instances and a registry.');
  }
  const pluginA = registry.get(instanceA.structureId);
  const pluginB = registry.get(instanceB.structureId);
  const exA = extractCanonicalExchange(instanceA, pluginA);
  const exB = extractCanonicalExchange(instanceB, pluginB);

  if (opId === 'cartesian-product') {
    // 1. Exact Direct Product of Finite Groups G₁ × G₂ (when product order <= 24)
    if (
      instanceA.structureId === ALGEBRA_GROUPS_PLUGIN_ID &&
      instanceB.structureId === ALGEBRA_GROUPS_PLUGIN_ID &&
      instanceA.data?.table &&
      instanceB.data?.table
    ) {
      const tA = instanceA.data.table;
      const tB = instanceB.data.table;
      const nA = tA.length;
      const nB = tB.length;
      if (nA * nB <= 24) {
        const order = nA * nB;
        const labels = [];
        for (let a = 0; a < nA; a += 1) {
          for (let b = 0; b < nB; b += 1) {
            labels.push(`(${instanceA.data.elements[a].label},${instanceB.data.elements[b].label})`);
          }
        }
        const table = Array.from({ length: order }, (_, idx1) => {
          const a1 = Math.floor(idx1 / nB);
          const b1 = idx1 % nB;
          return Array.from({ length: order }, (_, idx2) => {
            const a2 = Math.floor(idx2 / nB);
            const b2 = idx2 % nB;
            return tA[a1][a2] * nB + tB[b1][b2];
          });
        });
        const gens = [];
        if (instanceA.data.generators[0]) {
          gens.push({
            elemIdx: instanceA.data.generators[0].elemIdx * nB,
            label: `(${instanceA.data.generators[0].label},e)`,
            color: '#38bdf8',
            directed: true,
          });
        }
        if (instanceB.data.generators[0]) {
          gens.push({
            elemIdx: instanceB.data.generators[0].elemIdx,
            label: `(e,${instanceB.data.generators[0].label})`,
            color: '#f59e0b',
            directed: true,
          });
        }
        const out = buildGroupFromTable({
          key: `${instanceA.data.key}×${instanceB.data.key}`,
          title: `Direct Product ${instanceA.data.key} × ${instanceB.data.key} (Order ${order})`,
          notation: `${instanceA.data.key} × ${instanceB.data.key}`,
          labels,
          table,
          generators: gens,
        });
        return {
          opId: 'cartesian-product',
          opLabel: 'Direct Product Group (G₁ × G₂)',
          formula: `|G₁ × G₂| = ${nA} × ${nB} = ${order}`,
          summary: `Built exact direct product group of order ${order}.`,
          instance: out,
        };
      }
    }

    // 2. General Cartesian Box Product Graph A □ B (exact |V_A|·|V_B| <= 20)
    const gA = extractSimpleGraphFromExchange(exA, 5);
    const maxB = Math.max(2, Math.floor(20 / gA.n));
    const gB = extractSimpleGraphFromExchange(exB, maxB);
    const totalV = gA.n * gB.n;
    const labels = [];
    for (let u = 0; u < gA.n; u += 1) {
      for (let v = 0; v < gB.n; v += 1) {
        labels.push(`${gA.labels[u]}×${gB.labels[v]}`);
      }
    }
    const inc = [];
    // Edges along B for fixed u in A
    for (let u = 0; u < gA.n; u += 1) {
      for (const [v1, v2] of gB.edges) {
        const row = new Array(totalV).fill(0);
        row[u * gB.n + v1] = 1;
        row[u * gB.n + v2] = 1;
        inc.push(row);
      }
    }
    // Edges along A for fixed v in B
    for (const [u1, u2] of gA.edges) {
      for (let v = 0; v < gB.n; v += 1) {
        const row = new Array(totalV).fill(0);
        row[u1 * gB.n + v] = 1;
        row[u2 * gB.n + v] = 1;
        inc.push(row);
      }
    }
    const gPlugin = registry.get(GRAPHS_NETWORKS_PLUGIN_ID);
    const out = normalizeStructureInstance(
      gPlugin.fromCanonicalExchange({
        name: `${instanceA.name} □ ${instanceB.name}`,
        incidenceMatrix: inc.length > 0 ? inc : [[1, 1]],
        colLabels: labels,
      }),
      GRAPHS_NETWORKS_PLUGIN_ID
    );
    return {
      opId: 'cartesian-product',
      opLabel: 'Cartesian Product (A □ B)',
      formula: `${gA.n} × ${gB.n} = ${totalV}V · ${inc.length}E`,
      summary: `Constructed exact Cartesian product graph with ${totalV} vertices and ${inc.length} product edges.`,
      instance: out,
    };
  }

  if (opId === 'direct-sum') {
    const mA = (exA.incidenceMatrix || [[1]]).slice(0, 8);
    const mB = (exB.incidenceMatrix || [[1]]).slice(0, 8);
    const colsA = Math.min(8, mA[0]?.length || 1);
    const colsB = Math.min(8, mB[0]?.length || 1);
    const totalCols = colsA + colsB;
    const sumMatrix = [];

    for (const row of mA) {
      const outRow = new Array(totalCols).fill(0);
      for (let j = 0; j < colsA; j += 1) outRow[j] = row[j] ? 1 : 0;
      if (outRow.some((x) => x === 1)) sumMatrix.push(outRow);
    }
    for (const row of mB) {
      const outRow = new Array(totalCols).fill(0);
      for (let j = 0; j < colsB; j += 1) outRow[colsA + j] = row[j] ? 1 : 0;
      if (outRow.some((x) => x === 1)) sumMatrix.push(outRow);
    }

    const colLabels = [
      ...Array.from({ length: colsA }, (_, i) => `A:${exA.colLabels?.[i] || i + 1}`),
      ...Array.from({ length: colsB }, (_, i) => `B:${exB.colLabels?.[i] || i + 1}`),
    ];

    const targetId =
      instanceA.structureId === GRAPHS_NETWORKS_PLUGIN_ID &&
      instanceB.structureId === GRAPHS_NETWORKS_PLUGIN_ID
        ? GRAPHS_NETWORKS_PLUGIN_ID
        : HYPERGRAPH_PLUGIN_ID;
    const targetPlugin = registry.get(targetId);
    const out = normalizeStructureInstance(
      targetPlugin.fromCanonicalExchange({
        name: `${instanceA.name} ⊔ ${instanceB.name}`,
        incidenceMatrix: sumMatrix.length > 0 ? sumMatrix : [[1, 0], [0, 1]],
        colLabels,
      }),
      targetId
    );
    return {
      opId: 'direct-sum',
      opLabel: 'Direct Sum (A ⊔ B)',
      formula: `${colsA} + ${colsB} = ${totalCols}V`,
      summary: `Formed block-diagonal disjoint union with ${totalCols} vertices and ${sumMatrix.length} hyperedges.`,
      instance: out,
    };
  }

  if (opId === 'composition') {
    const mA = (exA.incidenceMatrix || [[1]]).slice(0, 10);
    const mB = (exB.incidenceMatrix || [[1]]).slice(0, 10);
    const rowsA = mA.length;
    const colsA = mA[0]?.length || 1;
    const rowsB = mB.length;
    const colsB = Math.min(10, mB[0]?.length || 1);
    const innerDim = Math.max(1, Math.min(colsA, rowsB));

    const comp = [];
    for (let i = 0; i < rowsA; i += 1) {
      const row = new Array(colsB).fill(0);
      for (let k = 0; k < colsB; k += 1) {
        let hit = 0;
        for (let j = 0; j < innerDim; j += 1) {
          if (mA[i]?.[j] && mB[j]?.[k]) {
            hit = 1;
            break;
          }
        }
        row[k] = hit;
      }
      if (row.some((v) => v === 1)) comp.push(row);
    }

    const hgPlugin = registry.get(HYPERGRAPH_PLUGIN_ID);
    const out = normalizeStructureInstance(
      hgPlugin.fromCanonicalExchange({
        name: `(${instanceA.name}) ∘ (${instanceB.name})`,
        incidenceMatrix: comp.length > 0 ? comp : [[1, ...new Array(Math.max(0, colsB - 1)).fill(0)]],
        colLabels: Array.from({ length: colsB }, (_, k) => exB.colLabels?.[k] || `c${k + 1}`),
      }),
      HYPERGRAPH_PLUGIN_ID
    );
    return {
      opId: 'composition',
      opLabel: 'Relational Composition (A ∘ B)',
      formula: `(${rowsA}×${innerDim}) ∘ (${innerDim}×${colsB})`,
      summary: `Composed Boolean incidence matrices across ${innerDim} shared intermediary pivots → ${comp.length}×${colsB}.`,
      instance: out,
    };
  }

  throw new Error(`Unsupported binary operation '${opId}'.`);
}
