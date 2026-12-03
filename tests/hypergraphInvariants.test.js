import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HYPERGRAPH_CATALOG,
  areIsomorphic,
  reduceMatrixT0,
  transposeMatrix,
} from '../src/math/hypergraphs.js';
import {
  computeHypergraphInvariants,
  computeGYOReduction,
  solveAutomorphisms,
  solveBalancedness,
  solveConformality,
  solveFractionalLP,
  solveHellyWithWitness,
  solveMatching,
  solveNerveHomology,
  solveStrongColoring,
  solveTransversal,
  solveVCDimension,
  solveWeakColoring,
} from '../src/math/hypergraphInvariants.js';
import {
  computeSpernerMinimization,
  computeTransversalHypergraph,
  computeUnionClosure,
} from '../src/math/hypergraphOps.js';

// Classic Fano plane F_7 (7 vertices, 7 3-element lines)
const FANO_F7 = [
  [1, 1, 1, 0, 0, 0, 0],
  [1, 0, 0, 1, 1, 0, 0],
  [1, 0, 0, 0, 0, 1, 1],
  [0, 1, 0, 1, 0, 1, 0],
  [0, 1, 0, 0, 1, 0, 1],
  [0, 0, 1, 1, 0, 0, 1],
  [0, 0, 1, 0, 1, 1, 0],
];

// Complete 3-uniform hypergraph K_4^(3)
const K4_3 = [
  [1, 1, 1, 0],
  [1, 1, 0, 1],
  [1, 0, 1, 1],
  [0, 1, 1, 1],
];

// Non-Helly Triangle K_3 (3 edges, 3 vertices)
const NON_HELLY_TRIANGLE = [
  [1, 1, 0],
  [0, 1, 1],
  [1, 0, 1],
];

// Complete 3-Venn (3 edges, 7 vertices)
const COMPLETE_3_VENN = [
  [1, 1, 1, 0, 0, 0, 1],
  [0, 1, 1, 1, 1, 0, 0],
  [0, 0, 1, 0, 1, 1, 1],
];

test('Strong LP Duality ν(H) ≤ ν*(H) = τ*(H) ≤ τ(H) & valid witnesses across all 34 catalog hypergraphs', () => {
  for (const hg of HYPERGRAPH_CATALOG) {
    const inv = computeHypergraphInvariants(hg.matrix);
    assert.ok(inv.nu <= inv.lp.nuStar + 1e-6, `${hg.id}: nu <= nu*`);
    assert.ok(Math.abs(inv.lp.nuStar - inv.lp.tauStar) < 1e-5, `${hg.id}: strong LP duality nu* == tau*`);
    assert.ok(inv.lp.tauStar <= inv.tau + 1e-6, `${hg.id}: tau* <= tau`);

    // Verify matching witness edges are pairwise disjoint
    for (let a = 0; a < inv.matching.witnessEdges.length; a += 1) {
      for (let b = a + 1; b < inv.matching.witnessEdges.length; b += 1) {
        const ea = hg.matrix[inv.matching.witnessEdges[a]];
        const eb = hg.matrix[inv.matching.witnessEdges[b]];
        for (let v = 0; v < hg.numVertices; v += 1) {
          assert.ok(!(ea[v] && eb[v]), `${hg.id}: matching edges must be disjoint`);
        }
      }
    }

    // Verify transversal witness hits every edge
    const tSet = new Set(inv.transversal.witnessVertices);
    for (let e = 0; e < hg.numEdges; e += 1) {
      const hit = hg.matrix[e].some((val, v) => val === 1 && tSet.has(v));
      assert.ok(hit, `${hg.id}: transversal must hit edge ${e}`);
    }
  }
});

test('Berge–Gilmore Duality: H is Helly ⇔ H* is Conformal across all 34 catalog hypergraphs + benchmarks', () => {
  for (const hg of HYPERGRAPH_CATALOG) {
    const hellyH = solveHellyWithWitness(hg.matrix);
    assert.equal(hellyH.isHelly, hg.properties.isHelly, `${hg.id}: Helly agrees with catalog`);
    const dualConf = solveConformality(hg.dual.matrix);
    assert.equal(
      hellyH.isHelly,
      dualConf.isConformal,
      `${hg.id}: Berge-Gilmore H Helly (${hellyH.isHelly}) == H* conformal (${dualConf.isConformal})`
    );
  }

  for (const mat of [FANO_F7, K4_3, NON_HELLY_TRIANGLE, COMPLETE_3_VENN]) {
    const hellyH = solveHellyWithWitness(mat);
    const dualConf = solveConformality(transposeMatrix(mat));
    assert.equal(hellyH.isHelly, dualConf.isConformal);
  }
});

test('Transversal Involution Tr(Tr(H)) ≅ min(H) across all 33 non-empty catalog hypergraphs', () => {
  for (const hg of HYPERGRAPH_CATALOG) {
    if (hg.numEdges === 0) continue;
    const minH = computeSpernerMinimization(hg.matrix).matrix;
    const tr1 = computeTransversalHypergraph(hg.matrix).matrix;
    const tr2 = computeTransversalHypergraph(tr1).matrix;
    // Strip empty columns before comparing isomorphism (non-minimal vertices can vanish in min(H))
    const cleanMin = reduceMatrixT0(minH, { stripEmpty: true, dedupeEdges: true, collapseTwins: false }).matrix;
    const cleanTr2 = reduceMatrixT0(tr2, { stripEmpty: true, dedupeEdges: true, collapseTwins: false }).matrix;
    assert.ok(
      areIsomorphic(cleanMin, cleanTr2),
      `${hg.id}: Tr(Tr(H)) must be isomorphic to min(H)`
    );
  }
});

test('Fano plane F_7 exact invariants: ν=1, τ=3, ν*=τ*=7/3, χ=3 (non-2-colorable), |Aut|=168', () => {
  const inv = computeHypergraphInvariants(FANO_F7);
  assert.equal(inv.nu, 1);
  assert.equal(inv.tau, 3);
  assert.equal(inv.lp.nuStarLabel, '7/3');
  assert.equal(inv.lp.tauStarLabel, '7/3');
  assert.equal(inv.integralityGapLabel, '3');
  assert.equal(inv.isKonig, false);
  assert.equal(inv.weakColoring.hasPropertyB, false);
  assert.equal(inv.weakColoring.value, 3);
  assert.equal(inv.strongColoring.value, 7);
  assert.equal(inv.aut.order, 168);
  assert.equal(inv.aut.exact, true);
  assert.equal(inv.aut.vertexOrbits.length, 1);
  assert.equal(inv.aut.edgeOrbits.length, 1);
  assert.equal(inv.helly.isHelly, false);
  assert.equal(inv.conformality.isConformal, false);
});

test('K_4^(3) exact invariants: ν=1, τ=2, ν*=4/3, Property B holds (χ=2), Nerve β=(1,0,1)', () => {
  const inv = computeHypergraphInvariants(K4_3);
  assert.equal(inv.nu, 1);
  assert.equal(inv.tau, 2);
  assert.equal(inv.lp.nuStarLabel, '4/3');
  assert.equal(inv.weakColoring.hasPropertyB, true);
  assert.equal(inv.weakColoring.value, 2);
  assert.deepEqual(inv.nerve.betti, [1, 0, 1]);
  assert.equal(inv.nerve.eulerChar, 2);
  assert.equal(inv.aut.order, 24);
});

test('Nerve Complex Betti numbers: Non-Helly Triangle (S^1) vs Complete 3-Venn (Δ^2)', () => {
  const tri = solveNerveHomology(NON_HELLY_TRIANGLE);
  assert.deepEqual(tri.betti, [1, 1, 0]);
  assert.equal(tri.eulerChar, 0);

  const venn = solveNerveHomology(COMPLETE_3_VENN);
  assert.deepEqual(venn.betti, [1, 0, 0]);
  assert.equal(venn.eulerChar, 1);
});

test('Weak & Strong colorings are strictly valid on all catalog hypergraphs', () => {
  for (const hg of HYPERGRAPH_CATALOG) {
    const wc = solveWeakColoring(hg.matrix);
    if (!wc.hasSingletonEdge && hg.numEdges > 0) {
      for (const row of hg.matrix) {
        const verts = row.map((v, j) => (v ? j : -1)).filter((j) => j >= 0);
        if (verts.length >= 2) {
          const colors = new Set(verts.map((v) => wc.coloring[v]));
          assert.ok(colors.size >= 2, `${hg.id}: weak coloring must not leave edge monochromatic`);
        }
      }
    }
    const sc = solveStrongColoring(hg.matrix);
    for (const row of hg.matrix) {
      const verts = row.map((v, j) => (v ? j : -1)).filter((j) => j >= 0);
      const colors = new Set(verts.map((v) => sc.coloring[v]));
      assert.equal(colors.size, verts.length, `${hg.id}: strong coloring must color every edge distinctly`);
    }
  }
});

test('Balancedness, GYO α-acyclicity, and VC-dimension witness verification', () => {
  // Non-Helly Triangle is unbalanced (odd 3-cycle) and cyclic under GYO
  const balTri = solveBalancedness(NON_HELLY_TRIANGLE);
  assert.equal(balTri.isBalanced, false);
  assert.equal(balTri.witnessCycle.vertices.length, 3);
  assert.equal(balTri.witnessCycle.edges.length, 3);

  const gyoTri = computeGYOReduction(NON_HELLY_TRIANGLE);
  assert.equal(gyoTri.isAlphaAcyclic, false);
  assert.equal(gyoTri.residualEdges.length, 3);

  // Complete 3-Venn is Helly yet NOT conformal ({v12, v23, v13} is a non-conformal 3-clique),
  // so GYO halts cleanly on the 3E x 4V core after peeling the 3 private vertices!
  const gyoVenn = computeGYOReduction(COMPLETE_3_VENN);
  assert.equal(gyoVenn.isAlphaAcyclic, false);
  assert.equal(gyoVenn.residualEdges.length, 3);
  assert.equal(gyoVenn.residualVertices.length, 4);

  // Linear 3-Path and 3-Star Sunflower are strictly α-acyclic hypertrees
  const linear3Path = [
    [1, 1, 0, 0],
    [0, 1, 1, 0],
    [0, 0, 1, 1],
  ];
  assert.equal(computeGYOReduction(linear3Path).isAlphaAcyclic, true);

  const star3 = [
    [1, 1, 0, 0],
    [1, 0, 1, 0],
    [1, 0, 0, 1],
  ];
  assert.equal(computeGYOReduction(star3).isAlphaAcyclic, true);

  // VC-Dimension witness check: all 2^d trace patterns realized
  const powerSetMinusEmpty = computeUnionClosure([
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]).matrix; // 7 non-empty subsets of {1,2,3}: shatters any 2 vertices (00 missing for all 3!)
  const vc = solveVCDimension(powerSetMinusEmpty);
  assert.equal(vc.value, 2);
  assert.equal(vc.witnessVertices.length, 2);
  const traces = new Set(
    powerSetMinusEmpty.map((row) => vc.witnessVertices.map((v) => row[v]).join(''))
  );
  assert.equal(traces.size, 4);
});

test('Large 60x60 synthetic hypergraph DB completes under 200ms with clean guards', () => {
  const n = 60;
  const mat = Array.from({ length: n }, (_, i) => {
    const row = new Array(n).fill(0);
    row[i] = 1;
    row[(i + 1) % n] = 1;
    row[(i + 7) % n] = 1;
    return row;
  });
  const t0 = performance.now();
  const inv = computeHypergraphInvariants(mat);
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 200, `Expected < 200ms for 60x60 DB, got ${elapsed.toFixed(1)}ms`);
  assert.ok(inv.nu >= 1);
  assert.ok(inv.tau >= inv.nu);
});
