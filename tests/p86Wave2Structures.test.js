import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CELLULAR_FRACTALS_PLUGIN_ID,
  COMBINATORICS_MATROIDS_PLUGIN_ID,
  CRYPTO_LATTICES_PLUGIN_ID,
  GAMES_OPTIMIZATION_PLUGIN_ID,
  HYPERBOLIC_GEOMETRY_PLUGIN_ID,
  LOGIC_LATTICES_PLUGIN_ID,
  RINGS_CATEGORIES_PLUGIN_ID,
  SPATIAL_PROBABILISTIC_PLUGIN_ID,
  STOCHASTIC_INFO_PLUGIN_ID,
  STRUCTURE_CATEGORIES,
  TURING_NEURAL_PLUGIN_ID,
  cellularFractalsPlugin,
  combinatoricsMatroidsPlugin,
  cryptoLatticesPlugin,
  gamesOptimizationPlugin,
  hyperbolicGeometryPlugin,
  logicLatticesPlugin,
  ringsCategoriesPlugin,
  spatialProbabilisticPlugin,
  stochasticInfoPlugin,
  structureRegistry,
  turingNeuralPlugin,
} from '../src/math/structures/index.js';
import {
  SOUNDPROOF_IR_SCHEMA,
  transposeSoundproofSpec,
  validateStructurePlugin,
} from '../src/math/structureRegistry.js';
import {
  BINARY_OPERATIONS,
  STRUCTURE_RELATIONS,
  UNARY_OPERATIONS,
  applyBinaryStructureOp,
  applyUnaryStructureOp,
  listRelationsForStructure,
} from '../src/math/structureOperations.js';
import {
  analyzeLinearOperator3D,
  buildExtensionField,
  buildModularRing,
  buildPrimeField,
  verifyCategorySquare,
} from '../src/math/structures/ringsCategoriesPlugin.js';
import {
  computeGaussBonnetDefect,
  mobiusTranslate,
  poincareDistance,
} from '../src/math/structures/hyperbolicGeometryPlugin.js';
import {
  buildFanoMatroid,
  buildGraphicMatroidK4,
  buildLatinMOLS,
  buildSteinerDesign,
  computeHookLengths,
  computeRSK,
} from '../src/math/structures/combinatoricsMatroidsPlugin.js';
import {
  runAttentionHead,
  runAutodiffScalar,
  runXorBackprop,
  simulateTuringMachine,
} from '../src/math/structures/turingNeuralPlugin.js';
import {
  encodeDecodeHamming74,
  solveAbsorbingMarkov,
  solveBayesianCausalDAG,
  solveErgodicMarkov,
} from '../src/math/structures/stochasticInfoPlugin.js';
import {
  buildFractalGeometryData,
  simulateElementaryCA,
} from '../src/math/structures/cellularFractalsPlugin.js';
import {
  buildFCAConceptLattice,
  buildHeytingAlgebra,
  reduceLambdaTerm,
} from '../src/math/structures/logicLatticesPlugin.js';
import {
  integrateReplicatorRPS,
  solve2x2BimatrixNash,
  solveMinimaxAlphaBeta,
  solvePrimalDualLP,
} from '../src/math/structures/gamesOptimizationPlugin.js';
import {
  buildFiniteEllipticCurve,
  evalRealEllipticAddition,
  gaussReduceLattice2D,
} from '../src/math/structures/cryptoLatticesPlugin.js';
import {
  buildBloomFilter,
  buildOctreeAndQuery,
} from '../src/math/structures/spatialProbabilisticPlugin.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';
import { searchRegisteredStructures } from '../src/math/structureSearch.js';
import { ACHIEVEMENT_CATALOG } from '../src/services/achievements.js';
import { P8_STRUCTURES_MESSAGES } from '../src/data/locales/p8Structures.js';

const WAVE2_PLUGINS = [
  ringsCategoriesPlugin,
  hyperbolicGeometryPlugin,
  combinatoricsMatroidsPlugin,
  turingNeuralPlugin,
  stochasticInfoPlugin,
  cellularFractalsPlugin,
  logicLatticesPlugin,
  gamesOptimizationPlugin,
  cryptoLatticesPlugin,
  spatialProbabilisticPlugin,
];

test('All 10 P8.6 Wave 2 plugins pass strict contract validation across all 54 presets & Soundproof IR', () => {
  let presetCount = 0;
  for (const plugin of WAVE2_PLUGINS) {
    const check = validateStructurePlugin(plugin);
    assert.equal(check.ok, true, `${plugin.id} validation errors: ${check.errors.join('; ')}`);
    assert.equal(structureRegistry.has(plugin.id), true);

    for (const preset of plugin.presets) {
      presetCount += 1;
      const inst = structureRegistry.resolveInstance(plugin.id, preset.id);
      assert.ok(inst && inst.data, `Failed to instantiate ${plugin.id}/${preset.id}`);

      const inv = plugin.computeInvariants(inst);
      assert.ok(Array.isArray(inv.items) && inv.items.length >= 4, `${plugin.id}/${preset.id} invariants`);

      const sp = structureRegistry.buildSoundproof(inst);
      assert.equal(sp.schema, SOUNDPROOF_IR_SCHEMA);
      assert.ok(sp.steps.length >= 1, `${plugin.id}/${preset.id} must emit >= 1 step`);
      assert.ok(sp.channels.length >= 1, `${plugin.id}/${preset.id} must emit >= 1 channel`);

      const dual = transposeSoundproofSpec(sp);
      assert.ok(dual.steps.length >= 1 && dual.channels.length >= 1);
    }
  }
  assert.equal(presetCount, 54);
});

test('Wave 2 Core 1 (Rings, Fields & Categories): exact φ(n), GF(p), Frobenius, ℝ³ SVD & Commutativity', () => {
  const z12 = buildModularRing(12);
  assert.equal(z12.units.length, 4); // φ(12) = 4
  assert.equal(z12.isField, false);
  assert.ok(z12.zeroDivisors.length > 0);

  const gf7 = buildPrimeField(7);
  assert.equal(gf7.axiomsVerified, true);
  assert.equal(gf7.allNonzeroInvertible, true);
  assert.equal(gf7.primitiveRoot, 3);

  const gf8 = buildExtensionField('gf8');
  assert.equal(gf8.q, 8);
  assert.equal(gf8.allNonzeroInvertible, true);
  assert.equal(gf8.frobeniusOrderVerified, true);

  const proj = analyzeLinearOperator3D([
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 0],
  ]);
  assert.equal(proj.rank, 2);
  assert.equal(proj.nullity, 1);
  assert.ok(Math.abs(proj.det) < 1e-6);

  const sq = verifyCategorySquare('category-square', false);
  const sqOp = verifyCategorySquare('category-square', true);
  assert.equal(sq.commutes, true);
  assert.equal(sqOp.commutes, true);
});

test('Wave 2 Core 2 (Hyperbolic Geometry): Gauss–Bonnet defect & Poincaré Möbius isometry invariance', () => {
  const sph = computeGaussBonnetDefect(3, 5);
  const euc = computeGaussBonnetDefect(6, 3);
  const hyp = computeGaussBonnetDefect(7, 3);
  assert.equal(sph.curvatureSign, 1);
  assert.equal(euc.curvatureSign, 0);
  assert.equal(hyp.curvatureSign, -1);
  assert.ok(hyp.hyperbolicArea > 0);

  const z1 = [0.22, 0.14];
  const z2 = [-0.31, 0.28];
  const a = [0.35, -0.25];
  const d0 = poincareDistance(z1, z2);
  const d1 = poincareDistance(mobiusTranslate(z1, a), mobiusTranslate(z2, a));
  assert.ok(Math.abs(d0 - d1) < 1e-6, `Möbius isometry drift: |${d0} - ${d1}|`);
});

test('Wave 2 Core 3 (Combinatorics, Matroids & Tableaux): M(K4), F7, Hook-Length, MOLS & Steiner BIBDs', () => {
  const mk4 = buildGraphicMatroidK4(false);
  assert.equal(mk4.rank, 3);
  assert.equal(mk4.bases.length, 16);
  assert.equal(mk4.circuits.length, 7);

  const f7 = buildFanoMatroid(false);
  assert.equal(f7.rank, 3);
  assert.equal(f7.bases.length, 28);
  assert.equal(f7.threeCircuits.length, 7);
  assert.equal(f7.fourCircuits.length, 7);

  const rsk = computeRSK([3, 1, 4, 2, 5]);
  assert.deepEqual(rsk.shape, [3, 2]);
  const hooks = computeHookLengths([3, 2]);
  assert.equal(hooks.fLambda, 5);

  for (const n of [3, 4, 5]) {
    const mols = buildLatinMOLS(n);
    assert.equal(mols.distinctPairCount, n * n);
    assert.equal(mols.isOrthogonal, true);
  }

  const sts7 = buildSteinerDesign('sts7');
  const sts9 = buildSteinerDesign('sts9');
  assert.equal(sts7.v * sts7.r, sts7.b * sts7.k);
  assert.equal(sts9.v * sts9.r, sts9.b * sts9.k);
  assert.equal(sts7.isValidBIBD, true);
  assert.equal(sts9.isValidBIBD, true);
});

test('Wave 2 Core 4 (Turing & Neural): BB(3), Binary Inc, Palindrome, Autodiff, XOR Backprop & Attention', () => {
  const bb3 = simulateTuringMachine('tm-busy-beaver-3', '', 50);
  assert.equal(bb3.halted, true);
  assert.equal(bb3.onesCount, 6);

  const inc = simulateTuringMachine('tm-binary-inc', '10111', 60);
  assert.equal(inc.halted, true);
  assert.equal(inc.outputTape, '11000');

  const palYes = simulateTuringMachine('tm-palindrome', '10101', 120);
  const palNo = simulateTuringMachine('tm-palindrome', '10110', 120);
  assert.equal(palYes.verdict, 'ACCEPT');
  assert.equal(palNo.verdict, 'REJECT');

  const ad = runAutodiffScalar(1.2, 0.8);
  const eps = 1e-6;
  const f = (x, y) => Math.sin(x * y) + x * x - y;
  const numDx = (f(1.2 + eps, 0.8) - f(1.2 - eps, 0.8)) / (2 * eps);
  const numDy = (f(1.2, 0.8 + eps) - f(1.2, 0.8 - eps)) / (2 * eps);
  assert.ok(Math.abs(ad.dfdx - numDx) < 1e-5);
  assert.ok(Math.abs(ad.dfdy - numDy) < 1e-5);

  const xor0 = runXorBackprop(1, 0, 0);
  const xor15 = runXorBackprop(1, 0, 15);
  assert.ok(xor15.mse < xor0.mse, `Expected XOR backprop loss drop: ${xor0.mse} → ${xor15.mse}`);

  const attn = runAttentionHead(1.0);
  for (const row of attn.weights) {
    const sum = row.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-5);
  }
  for (const rs of attn.rowSums) {
    assert.ok(Math.abs(rs - 1) < 1e-6);
  }
});

test('Wave 2 Bonus 5–7 (Stochastic, Fractals & Logic): Markov, Hamming [7,4], Menger, M3/N5, Heyting & FCA', () => {
  const mk = solveErgodicMarkov(0.55, 20);
  assert.ok(mk.residualNorm < 1e-5);

  const abs = solveAbsorbingMarkov(0.5);
  assert.ok(Math.abs(abs.expectedSteps[1] - 4) < 1e-5);

  const dagObs = solveBayesianCausalDAG('observe', false);
  const dagDo = solveBayesianCausalDAG('do-sprinkler-1', false);
  assert.equal(dagObs.isSevered, false);
  assert.equal(dagDo.isSevered, true);

  for (let flip = 0; flip <= 7; flip += 1) {
    const ham = encodeDecodeHamming74([1, 0, 1, 1], flip);
    assert.equal(ham.syndromePos, flip);
    assert.equal(ham.recoveredExact, true);
  }

  const ca = simulateElementaryCA(90, 17, 10);
  assert.equal(ca.rows.length, 10);
  const menger = buildFractalGeometryData('menger', 2);
  assert.equal(menger.count, 400);
  assert.ok(Math.abs(menger.hausdorffDim - Math.log(20) / Math.log(3)) < 1e-4);

  const m3 = logicLatticesPlugin.getPreset('birkhoff-m3-n5', { latticeKind: 'm3' });
  const n5 = logicLatticesPlugin.getPreset('birkhoff-m3-n5', { latticeKind: 'n5' });
  assert.equal(m3.data.isModular, true);
  assert.equal(m3.data.isDistributive, false);
  assert.equal(n5.data.isModular, false);

  const heyt = buildHeytingAlgebra('chain3');
  assert.equal(heyt.isBoolean, false);
  assert.ok(heyt.lemWitness);

  const fca = buildFCAConceptLattice(
    [
      [1, 1, 0],
      [1, 0, 1],
      [0, 1, 1],
    ],
    ['o1', 'o2', 'o3'],
    ['a1', 'a2', 'a3']
  );
  assert.ok(fca.concepts.length >= 5);
  assert.equal(fca.allGaloisClosed, true);

  const lam = reduceLambdaTerm('ski-kix', 8);
  assert.equal(lam.normalFormVerified, true);
});

test('Wave 2 Bonus 8–10 (Game Theory, Crypto & Spatial CS): Nash, LP Strong Duality, E(𝔽_p), LLL, Octree & Bloom', () => {
  const pd = solve2x2BimatrixNash('prisoners');
  assert.ok(pd.pureEquilibria.length >= 1);
  assert.equal(pd.bestResponseVerified, true);

  const rps = integrateReplicatorRPS(0.0);
  assert.equal(rps.simplexInvariantHold, true);
  assert.ok(rps.maxSimplexSumError < 1e-6);

  const mm = solveMinimaxAlphaBeta('classic-3ply');
  assert.equal(mm.minimaxValue, mm.alphaBetaValue);
  assert.ok(mm.prunedLeaves > 0);

  const lp = solvePrimalDualLP('resource-alloc');
  assert.ok(Math.abs(lp.primalOpt - lp.dualOpt) < 1e-6);
  assert.equal(lp.strongDualityVerified, true);

  const realEc = evalRealEllipticAddition(-2, 2, -1.0, 0.5);
  assert.ok(realEc.curveResidual < 1e-5);
  assert.equal(realEc.onCurveVerified, true);

  const fpEc = buildFiniteEllipticCurve(17, 2, 2);
  assert.equal(fpEc.hasseBoundVerified, true);
  assert.equal(fpEc.closureVerified, true);

  const lll = gaussReduceLattice2D([1, 0.2], [4, 1]);
  assert.ok(Math.abs(lll.rawDet - lll.reducedDet) < 1e-6);
  assert.equal(lll.detPreserved, true);

  const oct = buildOctreeAndQuery(0.7, 0.2);
  assert.equal(oct.octreeHits, oct.bruteForceHits);
  assert.equal(oct.exactMatch, true);

  for (const key of ['hypergraph', 'matroid', 'galois', 'turing', 'markov', 'octree']) {
    const bf = buildBloomFilter(24, 3, key);
    assert.equal(bf.bloomSaysPresent, true, `Bloom filter false negative on inserted key '${key}'`);
  }
});

test('Platform Integration: 25 live hubs across 8 categories, Wave 2 Ops, Tensor (⊗), Relations, ⌘K & 44 Achievements', () => {
  const live = structureRegistry.list({ status: 'live' });
  assert.equal(live.length, 25);
  assert.equal(STRUCTURE_CATEGORIES.length, 8);
  assert.equal(UNARY_OPERATIONS.length, 5);
  assert.equal(BINARY_OPERATIONS.length, 4);

  // Every single one of the 25 live hubs participates in at least one typed relation
  for (const plugin of live) {
    const rels = listRelationsForStructure(plugin.id);
    assert.ok(rels.all.length >= 1, `Hub '${plugin.id}' must appear in STRUCTURE_RELATIONS`);
  }
  assert.ok(STRUCTURE_RELATIONS.length >= 50);

  // Native Wave 2 Duals & Quotient
  const f7 = combinatoricsMatroidsPlugin.getPreset('matroid-fano', {});
  const f7Dual = applyUnaryStructureOp('dual', f7, structureRegistry);
  assert.equal(f7Dual.instance.structureId, COMBINATORICS_MATROIDS_PLUGIN_ID);
  assert.equal(f7Dual.instance.data.rank, 4);

  const cat = ringsCategoriesPlugin.getPreset('category-square', {});
  const catOp = applyUnaryStructureOp('dual', cat, structureRegistry);
  assert.equal(catOp.instance.structureId, RINGS_CATEGORIES_PLUGIN_ID);
  assert.equal(catOp.instance.data.opposite, true);

  const z12 = ringsCategoriesPlugin.getPreset('ring-zn', { modulus: 12 });
  const z12Quot = applyUnaryStructureOp('quotient', z12, structureRegistry);
  assert.equal(z12Quot.instance.structureId, RINGS_CATEGORIES_PLUGIN_ID);
  assert.equal(z12Quot.instance.data.n, 6);

  // Binary Tensor / Kronecker Product (A ⊗ B)
  const kron = applyBinaryStructureOp('tensor-product', z12, f7, structureRegistry);
  assert.equal(kron.opId, 'tensor-product');
  assert.ok(kron.instance && kron.instance.structureId);

  // Search & ⌘K NL Navigator cover all 10 Wave 2 hubs
  const queries = [
    ['show galois finite field', RINGS_CATEGORIES_PLUGIN_ID],
    ['open poincare hyperbolic tiling', HYPERBOLIC_GEOMETRY_PLUGIN_ID],
    ['inspect fano matroid and young tableau', COMBINATORICS_MATROIDS_PLUGIN_ID],
    ['run busy beaver turing machine', TURING_NEURAL_PLUGIN_ID],
    ['explore markov chain and hamming syndrome', STOCHASTIC_INFO_PLUGIN_ID],
    ['open menger sponge fractal', CELLULAR_FRACTALS_PLUGIN_ID],
    ['show heyting logic lattice', LOGIC_LATTICES_PLUGIN_ID],
    ['solve nash equilibrium and simplex lp', GAMES_OPTIMIZATION_PLUGIN_ID],
    ['visualize elliptic curve and penrose quasicrystal', CRYPTO_LATTICES_PLUGIN_ID],
    ['inspect 3d octree and bloom filter', SPATIAL_PROBABILISTIC_PLUGIN_ID],
  ];
  for (const [prompt, expectedType] of queries) {
    const plans = compileNaturalLanguagePrompt(prompt);
    assert.ok(
      plans.some((p) => p.toolCalls?.some((c) => c.args?.canonicalQuery?.includes(`type=${expectedType}`))),
      `Expected NL Navigator prompt "${prompt}" to target ${expectedType}`
    );
  }

  assert.ok(searchRegisteredStructures(structureRegistry, 'busy beaver').results.length >= 1);
  assert.ok(searchRegisteredStructures(structureRegistry, 'hyperbolic AND farey').results.length >= 1);

  // 44 unique Achievements & 8-locale parity for Wave 2 keys
  const ids = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
  assert.ok(ACHIEVEMENT_CATALOG.length >= 44);
  assert.equal(ids.size, ACHIEVEMENT_CATALOG.length);
  for (const locale of ['en', 'de', 'es', 'fr', 'pt-BR', 'ja', 'zh-Hans', 'ko']) {
    assert.ok(P8_STRUCTURES_MESSAGES[locale]['structures.allCategories']);
  }
});
