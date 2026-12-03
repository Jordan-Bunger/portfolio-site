import test from 'node:test';
import assert from 'node:assert/strict';
import { HYPERGRAPH_CATALOG } from '../src/math/hypergraphs.js';
import {
  CONJECTURE_BENCHMARKS,
  compareReconstructionDecks,
  evaluateFrankl,
  evaluatePropertyB,
  evaluateReconstructionDeck,
  evaluateRyser,
  evaluateSunflowerAndChvatal,
  getBenchmarkById,
} from '../src/math/conjectures.js';
import { computeUnionClosure } from '../src/math/hypergraphOps.js';
import { computeHypergraphInvariants } from '../src/math/hypergraphInvariants.js';

test("Frankl's Conjecture: Union-Closure is idempotent & max_v f(v) >= 0.5 across all catalog + benchmarks", () => {
  for (const hg of HYPERGRAPH_CATALOG) {
    if (hg.numEdges === 0) continue;
    const res = evaluateFrankl(hg.matrix, { autoClose: true });
    assert.ok(res.satisfiesConjecture, `${hg.id}: expected max freq >= 0.5, got ${res.maxFrequency}`);
    const twice = computeUnionClosure(res.closedMatrix);
    assert.equal(twice.addedCount, 0, `${hg.id}: Cl(Cl(H)) must be idempotent`);
  }

  for (const b of CONJECTURE_BENCHMARKS) {
    const res = evaluateFrankl(b.matrix, { autoClose: true });
    assert.ok(res.satisfiesConjecture, `${b.id}: expected max freq >= 0.5, got ${res.maxFrequency}`);
  }
});

test("Ryser's Conjecture: Pasch is Ryser-tight (τ = 2 = (3-1)ν) and Fano F_7 is flagged non-3-partite", () => {
  const pasch = getBenchmarkById('bench-pasch');
  const ryserPasch = evaluateRyser(pasch.record);
  assert.equal(ryserPasch.isUniform, true);
  assert.equal(ryserPasch.rank, 3);
  assert.equal(ryserPasch.isRPartite, true);
  assert.equal(ryserPasch.nu, 1);
  assert.equal(ryserPasch.tau, 2);
  assert.equal(ryserPasch.isTight, true);
  assert.equal(ryserPasch.holds, true);

  const fano = getBenchmarkById('bench-fano');
  const ryserFano = evaluateRyser(fano.record);
  assert.equal(ryserFano.isUniform, true);
  assert.equal(ryserFano.isRPartite, false);
  assert.equal(ryserFano.hypothesesMet, false);
  assert.equal(ryserFano.tau, 3);
  assert.equal(ryserFano.nu, 1);
});

test('Non-Balanced Helly 5-Wheel benchmark is strictly Helly AND strictly unbalanced (5-cycle)', () => {
  const wheel = getBenchmarkById('bench-helly-unbalanced');
  const inv = computeHypergraphInvariants(wheel.matrix);
  assert.equal(inv.helly.isHelly, true);
  assert.equal(inv.balancedness.isBalanced, false);
  assert.equal(inv.balancedness.witnessCycle.vertices.length, 5);
});

test('Property B: Fano F_7 fails (m(3)=7), K_4^(3) & Pasch succeed', () => {
  assert.equal(evaluatePropertyB(getBenchmarkById('bench-fano').record).hasPropertyB, false);
  assert.equal(evaluatePropertyB(getBenchmarkById('bench-k43').record).hasPropertyB, true);
  assert.equal(evaluatePropertyB(getBenchmarkById('bench-pasch').record).hasPropertyB, true);
});

test('Erdős–Rado Sunflower solver returns strictly valid Δ-system cores across benchmarks', () => {
  for (const b of CONJECTURE_BENCHMARKS) {
    const res = evaluateSunflowerAndChvatal(b.matrix);
    const { petals, core } = res.sunflower;
    assert.ok(petals.length >= 1);
    const coreSet = new Set(core);
    for (let a = 0; a < petals.length; a += 1) {
      for (let c = a + 1; c < petals.length; c += 1) {
        const ea = b.matrix[petals[a]];
        const ec = b.matrix[petals[c]];
        const inter = [];
        for (let v = 0; v < ea.length; v += 1) {
          if (ea[v] && ec[v]) inter.push(v);
        }
        assert.deepEqual(
          inter,
          [...coreSet].sort((x, y) => x - y),
          `${b.id}: every petal pair must intersect in exact core C`
        );
      }
    }
  }
});

test('Reconstruction Conjecture: K_4^(3) and K_4^(3) ∪ {V} form a verified non-reconstructible twin-deck pair', () => {
  const k43 = getBenchmarkById('bench-k43');
  const k43Plus = getBenchmarkById('bench-k43-plus');

  const cmpWeak = compareReconstructionDecks(k43.matrix, k43Plus.matrix, { mode: 'weak' });
  assert.equal(cmpWeak.isomorphic, false);
  assert.equal(cmpWeak.identicalDecks, true);
  assert.equal(cmpWeak.isNonReconstructiblePair, true);

  const cmpStrong = compareReconstructionDecks(k43.matrix, k43Plus.matrix, { mode: 'strong' });
  assert.equal(cmpStrong.isomorphic, false);
  assert.equal(cmpStrong.identicalDecks, true);
  assert.equal(cmpStrong.isNonReconstructiblePair, true);

  const deck = evaluateReconstructionDeck(k43.record, { mode: 'weak' });
  assert.equal(deck.cards.length, 4);
  assert.equal(deck.distinctCardTypes, 1); // vertex-transitive!
});
