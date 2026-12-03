/**
 * Pure-JS Visual-Proof Walkthroughs & Cross-Linked Formal Glossary Atlas
 *
 * Drives 4 animated 3-5 step 3D theorem proofs using exact live computations
 * from our invariants & operations engines:
 *  1. Berge–Gilmore Duality (H is Helly ⇔ H* is Conformal)
 *  2. Transversal Involution (Tr(Tr(H)) = min(H))
 *  3. LP Duality Sandwich (ν ≤ ν* = τ* ≤ τ & Kőnig failure for r = 3)
 *  4. GYO Acyclicity Reduction (step-by-step hypertree elimination for DBs)
 */

import {
  areIsomorphic,
  createHypergraphRecord,
  getHypergraphById,
  reduceMatrixT0,
  transposeMatrix,
} from './hypergraphs.js';
import {
  buildWitnessOverlay,
  computeGYOReduction,
  getInvariantsForHypergraph,
} from './hypergraphInvariants.js';
import {
  computeSpernerMinimization,
  computeTransversalHypergraph,
} from './hypergraphOps.js';
import { getBenchmarkById } from './conjectures.js';

export const PROOF_CATALOG = [
  {
    id: 'berge-gilmore',
    shortTitle: 'Berge–Gilmore',
    title: 'Berge–Gilmore Duality Theorem',
    theorem: 'H is Helly  ⇔  H* is Conformal',
    accent: '#c084fc',
  },
  {
    id: 'transversal-involution',
    shortTitle: 'Tr(Tr(H))',
    title: 'Transversal Involution Theorem',
    theorem: 'Tr(Tr(H)) = min(H)  (Involution on Sperner Families)',
    accent: '#34d399',
  },
  {
    id: 'lp-duality-sandwich',
    shortTitle: 'LP Sandwich',
    title: 'LP Duality Sandwich & Kőnig Breakdown',
    theorem: 'ν(H) ≤ ν*(H) = τ*(H) ≤ τ(H)  (Strict Gap at r = 3)',
    accent: '#fbbf24',
  },
  {
    id: 'gyo-acyclicity',
    shortTitle: 'GYO Acyclicity',
    title: 'GYO Hypertree Acyclicity Reduction',
    theorem: 'H is α-Acyclic (Join Tree)  ⇔  GYO(H) → ∅',
    accent: '#38bdf8',
  },
];

// Acyclic vs Cyclic relational DB schemas for GYO walkthrough
const GYO_ACYCLIC_DB = createHypergraphRecord({
  id: 'proof-gyo-acyclic',
  name: 'Acyclic DB Join Schema (Orders–Items–Users–Region)',
  matrix: [
    [1, 1, 0, 0, 0], // e1 = {user_id, order_id}
    [0, 1, 1, 1, 0], // e2 = {order_id, item_id, sku}
    [0, 0, 1, 0, 1], // e3 = {item_id, warehouse}
  ],
  vertexLabels: ['user', 'order', 'item', 'sku', 'whse'],
  edgeLabels: ['Orders', 'LineItems', 'Inventory'],
  canonicalize: false,
});

const GYO_CYCLIC_DB = createHypergraphRecord({
  id: 'proof-gyo-cyclic',
  name: 'Cyclic DB Schema (Triangle Join + Ear Tail)',
  matrix: [
    [1, 1, 0, 1, 0], // e1 = {A, B, tail1}
    [0, 1, 1, 0, 1], // e2 = {B, C, tail2}
    [1, 0, 1, 0, 0], // e3 = {A, C}
  ],
  vertexLabels: ['A', 'B', 'C', 't1', 't2'],
  edgeLabels: ['Rel_AB', 'Rel_BC', 'Rel_AC'],
  canonicalize: false,
});

// Non-Sperner specimen for Transversal Involution
const NON_SPERNER_SPECIMEN = createHypergraphRecord({
  id: 'proof-non-sperner',
  name: 'Non-Sperner Overlap + Wrapper',
  matrix: [
    [1, 1, 0], // {1, 2}
    [0, 1, 1], // {2, 3}
    [1, 1, 1], // {1, 2, 3} subsumed!
  ],
  canonicalize: false,
});

const NON_HELLY_TRI = createHypergraphRecord({
  id: 'proof-non-helly-tri',
  name: 'Non-Helly Triangle K₃',
  matrix: [
    [1, 1, 0],
    [0, 1, 1],
    [1, 0, 1],
  ],
  canonicalize: false,
});

const COMPLETE_VENN = createHypergraphRecord({
  id: 'proof-complete-venn',
  name: 'Complete 3-Venn (Helly)',
  matrix: [
    [1, 1, 1, 0, 0, 0, 1],
    [0, 1, 1, 1, 1, 0, 0],
    [0, 0, 1, 0, 1, 1, 1],
  ],
  canonicalize: false,
});

const LINEAR_3_PATH = createHypergraphRecord({
  id: 'proof-linear-3-path',
  name: 'Linear 3-Path (Kőnig r=2)',
  matrix: [
    [1, 1, 0, 0],
    [0, 1, 1, 0],
    [0, 0, 1, 1],
  ],
  canonicalize: false,
});

/**
 * Generates exact step descriptors for the chosen Visual Proof ID.
 */
export function buildVisualProofSteps(proofId, { gyoCyclic = false } = {}) {
  if (proofId === 'berge-gilmore') {
    const invTri = getInvariantsForHypergraph(NON_HELLY_TRI);
    const triDual = createHypergraphRecord({
      id: 'proof-non-helly-tri-dual',
      name: 'Dual H* (Transpose Mᵀ)',
      matrix: transposeMatrix(NON_HELLY_TRI.matrix),
      canonicalize: false,
    });
    const invTriDual = getInvariantsForHypergraph(triDual);

    const vennDual = createHypergraphRecord({
      id: 'proof-complete-venn-dual',
      name: 'Dual H* of 3-Venn (Conformal)',
      matrix: transposeMatrix(COMPLETE_VENN.matrix),
      canonicalize: false,
    });

    return [
      {
        title: '1. Non-Helly Hollow Core in H',
        algebra: 'e₁∩e₂ ≠ ∅, e₂∩e₃ ≠ ∅, e₁∩e₃ ≠ ∅,  yet  e₁∩e₂∩e₃ = ∅',
        narration:
          'Start with the Non-Helly Triangle H. Every pair of hyperedges overlaps, yet the 3-way intersection is empty—a hollow topological cycle (β₁ = 1).',
        leftHg: NON_HELLY_TRI,
        rightHg: null,
        leftWitness: buildWitnessOverlay('helly', invTri, NON_HELLY_TRI.matrix),
        rightWitness: null,
        showTwoSectionRight: false,
        cameraPos: [0, 0.25, 6.2],
        bridgeLabel: null,
      },
      {
        title: '2. Dual Transposition M ↦ Mᵀ',
        algebra: 'V(H*) = E(H),  E(H*) = { E(v) : v ∈ V(H) }',
        narration:
          'Transpose the incidence matrix: the 3 pairwise-intersecting hyperedges of H become 3 vertices of H*, and each shared vertex of H becomes an edge joining a pair in H*.',
        leftHg: NON_HELLY_TRI,
        rightHg: triDual,
        leftWitness: buildWitnessOverlay('helly', invTri, NON_HELLY_TRI.matrix),
        rightWitness: null,
        showTwoSectionRight: false,
        cameraPos: [0, 0.35, 7.6],
        bridgeLabel: 'M ↦ Mᵀ',
      },
      {
        title: '3. Reveal 2-Section Graph G₂(H*)',
        algebra: '∀ u ≠ w ∈ C, ∃ e* ∈ E(H*) with {u, w} ⊆ e*  ⇒  C is a clique in G₂(H*)',
        narration:
          'Because every pair of edges met in H, every pair of corresponding vertices in H* shares a dual edge—forming a complete clique triangle in the 2-section graph G₂(H*)!',
        leftHg: NON_HELLY_TRI,
        rightHg: triDual,
        leftWitness: null,
        rightWitness: null,
        showTwoSectionRight: true,
        cameraPos: [0.9, 0.4, 6.9],
        bridgeLabel: 'G₂(H*)',
      },
      {
        title: '4. Non-Conformal Clique Witness',
        algebra: 'e₁∩e₂∩e₃ = ∅ in H  ⇔  ∄ e* ∈ E(H*) with C ⊆ e*  ⇒  H* Not Conformal',
        narration:
          'Because H had no triple-core vertex, H* has NO hyperedge containing the entire 3-clique C = {v₁, v₂, v₃} (illuminated in rose). Thus ¬Helly(H) ⇔ ¬Conformal(H*).',
        leftHg: NON_HELLY_TRI,
        rightHg: triDual,
        leftWitness: buildWitnessOverlay('helly', invTri, NON_HELLY_TRI.matrix),
        rightWitness: buildWitnessOverlay('conformal', invTriDual, triDual.matrix),
        showTwoSectionRight: true,
        cameraPos: [0.4, 0.25, 7.4],
        bridgeLabel: '¬Helly ⇔ ¬Conf',
      },
      {
        title: '5. Converse: Fill Triple Core ⇒ Both Hold',
        algebra: '∃ v ∈ e₁∩e₂∩e₃ (Helly)  ⇔  e*_v = {1,2,3} ⊇ C (H* Conformal)',
        narration:
          'Swap to the Complete 3-Venn hypergraph! Its triple core vertex becomes the outer enclosing hyperedge {1,2,3} in H*, absorbing the 3-clique—proving Berge–Gilmore Duality.',
        leftHg: COMPLETE_VENN,
        rightHg: vennDual,
        leftWitness: {
          kind: 'proof-core',
          title: 'Triple Core Vertex',
          detail: 'Triple-core vertex in H becomes the clique-covering hyperedge in H*.',
          vertexIndices: [2],
          highlightColorHex: 0x34d399,
        },
        rightWitness: null,
        showTwoSectionRight: true,
        cameraPos: [0, 0.35, 7.8],
        bridgeLabel: 'Helly ⇔ Conf ✓',
      },
    ];
  }

  if (proofId === 'transversal-involution') {
    const minMat = computeSpernerMinimization(NON_SPERNER_SPECIMEN.matrix).matrix;
    const minHg = createHypergraphRecord({
      id: 'proof-min-h',
      name: 'min(H) = {{1,2}, {2,3}}',
      matrix: minMat,
      canonicalize: false,
    });
    const tr1Mat = computeTransversalHypergraph(NON_SPERNER_SPECIMEN.matrix).matrix;
    const tr1Hg = createHypergraphRecord({
      id: 'proof-tr1',
      name: 'Tr(H) = {{2}, {1,3}}',
      matrix: tr1Mat,
      canonicalize: false,
    });
    const tr2Mat = computeTransversalHypergraph(tr1Mat).matrix;
    const tr2Hg = createHypergraphRecord({
      id: 'proof-tr2',
      name: 'Tr(Tr(H)) = {{1,2}, {2,3}}',
      matrix: tr2Mat,
      canonicalize: false,
    });
    const isoVerified = areIsomorphic(
      reduceMatrixT0(minMat, { stripEmpty: true, dedupeEdges: true, collapseTwins: false }).matrix,
      reduceMatrixT0(tr2Mat, { stripEmpty: true, dedupeEdges: true, collapseTwins: false }).matrix
    );
    const invH = getInvariantsForHypergraph(NON_SPERNER_SPECIMEN);

    return [
      {
        title: '1. Start with Non-Sperner H & Extract min(H)',
        algebra: 'E(H) = {{1,2}, {2,3}, {1,2,3}}  →  min(H) = {{1,2}, {2,3}}',
        narration:
          'Any hitting set that hits {1,2} and {2,3} automatically hits the superset {1,2,3}. Thus Tr(H) depends ONLY on the Sperner antichain min(H).',
        leftHg: NON_SPERNER_SPECIMEN,
        rightHg: minHg,
        leftWitness: {
          kind: 'proof-subsumed',
          title: 'Subsumed Superset Edge e₃',
          detail: 'Outer edge e₃ = {1,2,3} is redundant for minimal hitting sets.',
          edgeIndices: [2],
          dimOthers: false,
          highlightColorHex: 0xfbbf24,
        },
        rightWitness: null,
        cameraPos: [0, 0.25, 7.6],
        bridgeLabel: 'min(H)',
      },
      {
        title: '2. Compute Minimal Transversals Tr(H)',
        algebra: 'Tr(H) = { {2}, {1, 3} }   (τ(H) = 1 via {v₂})',
        narration:
          'Every minimal hitting set of H either picks the shared vertex {2} (size 1, illuminated gold) or picks one vertex from each outer wing {1,3} (size 2). These form the hyperedges of Tr(H).',
        leftHg: minHg,
        rightHg: tr1Hg,
        leftWitness: buildWitnessOverlay('tau', invH, minHg.matrix),
        rightWitness: null,
        cameraPos: [0, 0.3, 7.6],
        bridgeLabel: 'Tr(·)',
      },
      {
        title: '3. Apply Transversal Operator Twice: Tr(Tr(H))',
        algebra: 'Hit {2} AND {1,3}  ⇒  minimal sets are {1,2} and {2,3}!',
        narration:
          'To minimally hit Tr(H) = {{2}, {1,3}}, every hitting set MUST take vertex 2 plus either vertex 1 or vertex 3 — reconstructing the exact original minimal edges {{1,2}, {2,3}}!',
        leftHg: tr1Hg,
        rightHg: tr2Hg,
        leftWitness: {
          kind: 'proof-tr-core',
          title: 'Mandatory Vertex v₂',
          detail: 'Hitting singleton {2} forces v₂ into every transversal of Tr(H).',
          vertexIndices: [1],
          highlightColorHex: 0x34d399,
        },
        rightWitness: null,
        cameraPos: [0, 0.3, 7.6],
        bridgeLabel: 'Tr(Tr(·))',
      },
      {
        title: '4. Exact Involution Confirmed: Tr(Tr(H)) ≅ min(H)',
        algebra: `Tr(Tr(H)) = ${tr2Hg.word}  ≅  min(H) = ${minHg.word}  (${isoVerified ? 'VERIFIED ✓' : 'DIFF'})`,
        narration:
          'Side by side, min(H) and Tr(Tr(H)) are identical! On Sperner families (where H = min(H)), the transversal operator is an exact order-2 duality involution.',
        leftHg: minHg,
        rightHg: tr2Hg,
        leftWitness: null,
        rightWitness: null,
        cameraPos: [0, 0.2, 7.4],
        bridgeLabel: '≅ EXACT ✓',
      },
    ];
  }

  if (proofId === 'lp-duality-sandwich') {
    const invPath = getInvariantsForHypergraph(LINEAR_3_PATH);
    const fano = getBenchmarkById('bench-fano').record;
    const invFano = getInvariantsForHypergraph(fano);

    return [
      {
        title: '1. Tight Sandwich on Bipartite Graphs (Kőnig–Egerváry)',
        algebra: `ν = ${invPath.nu}  =  ν* = ${invPath.lp.nuStarLabel}  =  τ* = ${invPath.lp.tauStarLabel}  =  τ = ${invPath.tau}`,
        narration:
          'On bipartite 2-graphs like Linear 3-Path, the incidence matrix is totally unimodular. Both LP optima are integral, collapsing the entire sandwich to ν = τ = 2.',
        leftHg: LINEAR_3_PATH,
        rightHg: null,
        leftWitness: buildWitnessOverlay('konig', invPath, LINEAR_3_PATH.matrix),
        rightWitness: null,
        cameraPos: [0, 0.25, 6.2],
        bridgeLabel: null,
      },
      {
        title: '2. Enter r = 3 (Fano Plane F₇): Matching ν(F₇) = 1',
        algebra: `ν(F₇) = ${invFano.nu}   (every pair of the 7 lines intersects!)`,
        narration:
          'In the 3-uniform Fano plane F₇, any two projective lines intersect in a unique point. Therefore at most ONE hyperedge can fit in any disjoint matching: ν(F₇) = 1.',
        leftHg: fano,
        rightHg: null,
        leftWitness: buildWitnessOverlay('nu', invFano, fano.matrix),
        rightWitness: null,
        cameraPos: [0, 0.3, 6.6],
        bridgeLabel: null,
      },
      {
        title: '3. Fractional Matching Relaxation ν*(F₇) = 7/3',
        algebra: `y_e = 1/3 ∀ e ∈ E  ⇒  Σ_{e∋v} y_e = 3·(1/3) = 1  ⇒  ν*(F₇) = ${invFano.lp.nuStarLabel}`,
        narration:
          'Relaxing y_e ∈ {0,1} to y_e ∈ [0,1] lets every line take weight 1/3. Since each point has degree 3, vertex loads stay ≤ 1 while total fractional matching jumps to 7/3 ≈ 2.333!',
        leftHg: fano,
        rightHg: null,
        leftWitness: buildWitnessOverlay('lp', invFano, fano.matrix),
        rightWitness: null,
        cameraPos: [0.4, 0.35, 6.5],
        bridgeLabel: null,
      },
      {
        title: '4. Strong LP Duality: τ*(F₇) = ν*(F₇) = 7/3',
        algebra: `x_v = 1/3 ∀ v ∈ V  ⇒  Σ_{v∈e} x_v = 3·(1/3) = 1  ⇒  τ*(F₇) = ${invFano.lp.tauStarLabel}`,
        narration:
          'By Strong LP Duality, assigning fractional hitting weight x_v = 1/3 to all 7 vertices covers every 3-element line with load 1, matching ν* = τ* = 7/3 exactly.',
        leftHg: fano,
        rightHg: null,
        leftWitness: {
          kind: 'proof-lp-dual',
          title: 'Uniform Dual Weights x_v = 1/3',
          detail: 'All 7 vertices carry weight 1/3, achieving exact optimal τ*(F₇) = 7/3.',
          vertexIndices: [0, 1, 2, 3, 4, 5, 6],
          highlightColorHex: 0x38bdf8,
        },
        rightWitness: null,
        cameraPos: [-0.4, 0.3, 6.5],
        bridgeLabel: null,
      },
      {
        title: '5. Integral Gap: τ(F₇) = 3  ⇒  Kőnig Fails at r = 3!',
        algebra: `1 = ν(F₇)  <  7/3 = ν* = τ*  <  3 = τ(F₇)   (Gap τ/ν = ${invFano.integralityGapLabel})`,
        narration:
          'No 2 vertices hit all 7 Fano lines—an integral hitting set requires 3 gold vertices (a line). Thus the integrality gap widens to 3×, breaking Kőnig–Egerváry for r ≥ 3.',
        leftHg: fano,
        rightHg: null,
        leftWitness: buildWitnessOverlay('tau', invFano, fano.matrix),
        rightWitness: null,
        cameraPos: [0, 0.25, 6.4],
        bridgeLabel: null,
      },
    ];
  }

  // 4. GYO Acyclicity Reduction (dynamic step-by-step trace from computeGYOReduction!)
  const dbHg = gyoCyclic ? GYO_CYCLIC_DB : GYO_ACYCLIC_DB;
  const gyo = computeGYOReduction(dbHg.matrix);
  const allVerts = Array.from({ length: dbHg.numVertices }, (_, i) => i);
  const allEdges = Array.from({ length: dbHg.numEdges }, (_, i) => i);

  const steps = [
    {
      title: `1. Initial DB Schema (${dbHg.numEdges} Relations × ${dbHg.numVertices} Attributes)`,
      algebra: `Active: ${dbHg.numEdges} edges, ${dbHg.numVertices} vertices · Goal: reduce to ∅`,
      narration: gyoCyclic
        ? 'Inspect a cyclic relational join schema (triangle Rel_AB, Rel_BC, Rel_AC plus two outer tail attributes). Let us run GYO elimination!'
        : 'Inspect an acyclic relational join schema (Orders, LineItems, Inventory). GYO iteratively peels ear attributes (degree ≤ 1) and collapses subsumed relations.',
      leftHg: dbHg,
      rightHg: null,
      leftWitness: null,
      rightWitness: null,
      cameraPos: [0, 0.25, 6.4],
      bridgeLabel: null,
    },
  ];

  // Sample up to 4 clean milestones from the exact GYO trace so walkthrough stays 4-5 crisp steps
  const totalGyo = gyo.steps.length;
  const sampleIndices = [];
  if (totalGyo <= 3) {
    for (let i = 0; i < totalGyo; i += 1) sampleIndices.push(i);
  } else {
    sampleIndices.push(0, Math.floor(totalGyo / 3), Math.floor((2 * totalGyo) / 3), totalGyo - 1);
  }

  sampleIndices.forEach((sIdx, k) => {
    const st = gyo.steps[sIdx];
    const remE = new Set(st.remainingEdges);
    const remV = new Set(st.remainingVertices);
    const hiddenEdges = allEdges.filter((e) => !remE.has(e));
    const hiddenVertices = allVerts.filter((v) => !remV.has(v));
    const isFinal = k === sampleIndices.length - 1;

    let narration;
    if (isFinal) {
      narration = gyo.isAlphaAcyclic
        ? `GYO finishes after ${totalGyo} exact reductions with ZERO residual edges or vertices — proving the schema is α-acyclic (admits a fast Yannakakis join tree)!`
        : `No ear vertices or subsumed edges remain! GYO halts on the irreducible cyclic core ({${gyo.residualEdges.map((e) => `e${e + 1}`).join(', ')}}) — proving the DB query is cyclic.`;
    } else {
      narration = `GYO Step ${st.step}/${totalGyo}: ${st.label}. Eliminated elements vanish cleanly from the 3D hypergraph while preserving join equivalence.`;
    }

    steps.push({
      title: isFinal
        ? gyo.isAlphaAcyclic
          ? `${k + 2}. Reduced to ∅ — α-Acyclic Hypertree! ✓`
          : `${k + 2}. Halted on Irreducible Cyclic Core!`
        : `${k + 2}. ${st.label}`,
      algebra: `Step ${st.step}/${totalGyo}  →  Remaining: ${st.remainingEdges.length}E × ${st.remainingVertices.length}V`,
      narration,
      leftHg: dbHg,
      rightHg: null,
      leftWitness: {
        kind: 'gyo-step',
        title: st.label,
        detail: `Remaining: ${st.remainingEdges.length} edges, ${st.remainingVertices.length} vertices.`,
        hiddenEdges,
        hiddenVertices,
        edgeIndices: isFinal && !gyo.isAlphaAcyclic ? gyo.residualEdges : [],
        vertexIndices: isFinal && !gyo.isAlphaAcyclic ? gyo.residualVertices : [],
        dimOthers: false,
        highlightColorHex: gyo.isAlphaAcyclic ? 0x34d399 : 0xff2a5f,
      },
      rightWitness: null,
      cameraPos: [0, 0.25, 6.4],
      bridgeLabel: null,
    });
  });

  return steps;
}

// ---------------------------------------------------------------------------
// Cross-Linked Formal Combinatorial Glossary
// ---------------------------------------------------------------------------

export const FORMAL_GLOSSARY = [
  {
    term: 'Helly Property',
    symbol: 'Helly(H)',
    formalDef: '∀ ℱ ⊆ E: (∀ eᵢ, eⱼ ∈ ℱ, eᵢ ∩ eⱼ ≠ ∅) ⇒ ⋂_{e ∈ ℱ} e ≠ ∅.',
    intuition: 'No hollow pairwise-intersecting cycles; dual to Conformality via Berge–Gilmore.',
    exampleId: 'e3-03', // Non-Helly Triangle (counterexample!)
    witnessKey: 'helly',
    galleryId: 'non-helly',
  },
  {
    term: 'Conformality',
    symbol: 'Conf(H)',
    formalDef: 'Every maximal clique C of the 2-section graph G₂(H) satisfies C ⊆ e for some e ∈ E.',
    intuition: 'Higher-order cliques in pairwise co-occurrence are backed by an actual hyperedge.',
    exampleId: 'e3-29', // Complete 3-Venn (non-conformal)
    witnessKey: 'conformal',
    booleanQuery: 'NOT Conformal',
  },
  {
    term: 'Matching Number',
    symbol: 'ν(H)',
    formalDef: 'ν(H) = max { |ℳ| : ℳ ⊆ E, ∀ eᵢ ≠ eⱼ ∈ ℳ, eᵢ ∩ eⱼ = ∅ }.',
    intuition: 'Maximum number of mutually disjoint hyperedges packed into H.',
    exampleId: 'e3-01', // Disjoint Triad
    witnessKey: 'nu',
    booleanQuery: 'nu >= 2',
  },
  {
    term: 'Transversal Number',
    symbol: 'τ(H)',
    formalDef: 'τ(H) = min { |T| : T ⊆ V, ∀ e ∈ E, T ∩ e ≠ ∅ }.',
    intuition: 'Smallest hitting set of vertices piercing every hyperedge.',
    exampleId: 'e3-03',
    witnessKey: 'tau',
    booleanQuery: 'tau > nu',
  },
  {
    term: 'Kőnig Property',
    symbol: 'τ(H) = ν(H)',
    formalDef: 'Min transversal equals max matching: τ(H) = ν(H) (zero integrality gap).',
    intuition: 'Holds for all bipartite graphs and balanced hypergraphs; breaks at non-Helly triangles & F₇.',
    exampleId: 'e3-03',
    witnessKey: 'konig',
    booleanQuery: 'NOT Konig',
  },
  {
    term: 'Transversal Hypergraph',
    symbol: 'Tr(H)',
    formalDef: 'E(Tr(H)) = { inclusion-minimal hitting sets T ⊆ V of H }.',
    intuition: 'Blocker dual satisfying involution Tr(Tr(H)) = min(H).',
    exampleId: 'e2-overlapping',
    witnessKey: 'tau',
    proofId: 'transversal-involution',
  },
  {
    term: 'Property B (2-Colorable)',
    symbol: 'χ(H) ≤ 2',
    formalDef: '∃ c: V → {0, 1} such that no hyperedge e ∈ E (|e| ≥ 2) is monochromatic.',
    intuition: 'Generalizes bipartiteness to hypergraphs; Fano plane F₇ is minimal non-2-colorable 3-uniform.',
    exampleId: 'e3-03',
    witnessKey: 'weakChi',
    booleanQuery: 'PropertyB',
  },
  {
    term: 'Strong Chromatic Number',
    symbol: 'χₛ(H)',
    formalDef: 'χₛ(H) = χ(G₂(H)): minimum colors so every edge e receives |e| distinct colors.',
    intuition: 'Equals r on r-partite r-uniform hypergraphs (key hypothesis of Ryser’s Conjecture).',
    exampleId: 'e3-29',
    witnessKey: 'strongChi',
    booleanQuery: 'strongchi >= 4',
  },
  {
    term: 'Balanced Hypergraph',
    symbol: 'Bal(H)',
    formalDef: 'Every odd incidence cycle (v₀,e₀,…,v₂ₖ,e₂ₖ) has an edge containing ≥ 3 cycle vertices.',
    intuition: 'Berge’s generalization of bipartite graphs; implies Kőnig property on every subhypergraph.',
    exampleId: 'e3-03',
    witnessKey: 'balanced',
    booleanQuery: 'NOT Balanced',
  },
  {
    term: 'α-Acyclicity (GYO)',
    symbol: 'GYO(H) → ∅',
    formalDef: 'H reduces to ∅ under ear-vertex deletion (deg ≤ 1) and subsumed-edge deletion (eᵢ ⊆ eⱼ).',
    intuition: 'Exact characterization of acyclic relational database join trees (Yannakakis algorithm).',
    exampleId: 'e3-29',
    witnessKey: 'gyo',
    booleanQuery: 'Acyclic',
  },
  {
    term: 'VC-Dimension',
    symbol: 'VC(H)',
    formalDef: 'max { |S| : S ⊆ V, |{ e ∩ S : e ∈ E }| = 2^|S| }.',
    intuition: 'Largest vertex subset shattered into every possible inclusion pattern by E.',
    exampleId: 'e2-overlapping',
    witnessKey: 'vc',
    booleanQuery: 'vc >= 1',
  },
  {
    term: 'Automorphism Group',
    symbol: '|Aut(H)|',
    formalDef: 'Permutations (π_V, π_E) preserving incidence M[π_E(i), π_V(j)] = M[i, j].',
    intuition: 'Measures exact combinatorial symmetry; |Aut(F₇)| = 168 with a single transitive orbit.',
    exampleId: 'e3-29',
    witnessKey: 'aut',
    booleanQuery: '|Aut(H)| >= 6',
  },
  {
    term: 'Nerve Complex N(H)',
    symbol: 'β₀, β₁, β₂',
    formalDef: 'Abstract simplicial complex whose k-simplices are (k+1)-tuples of edges with ⋂ e ≠ ∅.',
    intuition: 'Captures higher-order topology: hollow 3-cycles produce β₁ = 1; K₄⁽³⁾ produces void β₂ = 1.',
    exampleId: 'e3-03',
    witnessKey: 'nerve',
    booleanQuery: 'b1 > 0',
  },
  {
    term: 'Sperner Family',
    symbol: 'Antichain',
    formalDef: '¬∃ eᵢ ≠ eⱼ ∈ E such that eᵢ ⊆ eⱼ.',
    intuition: 'No hyperedge nests inside another (S = 0 face of the 3D D/O/S Relation Cube).',
    exampleId: 'e2-overlapping',
    witnessKey: null,
    galleryId: 'sperner',
  },
  {
    term: 'Linear Hypergraph',
    symbol: '|eᵢ ∩ eⱼ| ≤ 1',
    formalDef: 'Every pair of distinct hyperedges shares at most one vertex.',
    intuition: 'Projective geometries and Steiner systems are linear; generalizes simple graphs.',
    exampleId: 'e2-overlapping',
    witnessKey: null,
    galleryId: 'linear',
  },
  {
    term: 'T₀ Dual Hypergraph',
    symbol: 'H* (Mᵀ)',
    formalDef: 'Incidence matrix transposed M* = Mᵀ, exchanging roles of vertices and hyperedges.',
    intuition: 'Geometrically rotates the Acoustic Loom 90° (inverting time and pitch!).',
    exampleId: 'e2-overlapping',
    witnessKey: null,
    galleryId: 'self-dual',
  },
];

export function resolveGlossaryExample(entry) {
  if (entry.exampleId) return getHypergraphById(entry.exampleId);
  return getHypergraphById('e2-overlapping');
}
