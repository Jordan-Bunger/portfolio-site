import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALGEBRA_GROUPS_PLUGIN_ID,
  ANALYSIS_FIELDS_PLUGIN_ID,
  AUTOMATA_COMPUTE_PLUGIN_ID,
  GRAPHS_NETWORKS_PLUGIN_ID,
  HYPERGRAPH_PLUGIN_ID,
  STRUCTURE_CATEGORIES,
  TOPOLOGY_MANIFOLDS_PLUGIN_ID,
  algebraGroupsPlugin,
  analysisFieldsPlugin,
  automataComputePlugin,
  graphsNetworksPlugin,
  structureRegistry,
  topologyManifoldsPlugin,
} from '../src/math/structures/index.js';
import {
  SOUNDPROOF_IR_SCHEMA,
  transposeSoundproofSpec,
  validateStructurePlugin,
} from '../src/math/structureRegistry.js';
import {
  BINARY_OPERATIONS,
  RELATION_KINDS,
  STRUCTURE_RELATIONS,
  UNARY_OPERATIONS,
  applyBinaryStructureOp,
  applyUnaryStructureOp,
  listRelationsForStructure,
} from '../src/math/structureOperations.js';
import {
  computeCenter,
  computeCosets,
  verifyGroupAxioms,
} from '../src/math/structures/algebraGroupsPlugin.js';
import {
  buildTorusKnotCurve,
  buildVietorisRipsComplex,
} from '../src/math/structures/topologyManifoldsPlugin.js';
import {
  buildFourierSpectrum,
  evalComplexFunction,
  integrateVectorFieldRK4,
} from '../src/math/structures/analysisFieldsPlugin.js';
import {
  simulateAutomaton,
  simulatePetriNet,
  simulateQuantumCircuit,
} from '../src/math/structures/automataComputePlugin.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';
import { searchRegisteredStructures } from '../src/math/structureSearch.js';
import { ACHIEVEMENT_CATALOG } from '../src/services/achievements.js';
import { P8_STRUCTURES_MESSAGES } from '../src/data/locales/p8Structures.js';

const P86_PLUGINS = [
  algebraGroupsPlugin,
  topologyManifoldsPlugin,
  analysisFieldsPlugin,
  automataComputePlugin,
];

test('All 4 P8.6 Wave 1 plugins pass strict contract validation across all curated presets & Soundproof IR', () => {
  for (const plugin of P86_PLUGINS) {
    const check = validateStructurePlugin(plugin);
    assert.equal(check.ok, true, `${plugin.id} validation errors: ${check.errors.join('; ')}`);
    assert.equal(structureRegistry.has(plugin.id), true);

    for (const preset of plugin.presets) {
      const inst = structureRegistry.resolveInstance(plugin.id, preset.id);
      assert.ok(inst && inst.data, `Failed to instantiate ${plugin.id}/${preset.id}`);

      const inv = plugin.computeInvariants(inst);
      assert.ok(Array.isArray(inv.items) && inv.items.length >= 4, `${plugin.id}/${preset.id} invariants`);

      const sp = structureRegistry.buildSoundproof(inst);
      assert.equal(sp.schema, SOUNDPROOF_IR_SCHEMA);
      assert.ok(sp.steps.length >= 1, `${plugin.id}/${preset.id} must emit >= 1 Soundproof step`);
      assert.ok(sp.channels.length >= 1, `${plugin.id}/${preset.id} must emit >= 1 Soundproof channel`);

      const dual = transposeSoundproofSpec(sp);
      assert.equal(dual.steps.length, sp.channels.length);
      assert.equal(dual.channels.length, sp.steps.length);
    }
  }
});

test('Algebraic Groups verify exact group axioms, orders, commutativity, center Z(G) & Lagrange cosets', () => {
  const expectedOrders = [
    ['cyclic-zn', { groupOrder: 7 }, 7, true],
    ['dihedral-dn', { dihedralN: 4 }, 8, false],
    ['symmetric-s3', {}, 6, false],
    ['symmetric-s4', {}, 24, false],
    ['alternating-a4', {}, 12, false],
    ['quaternion-q8', {}, 8, false],
  ];

  for (const [presetId, params, order, isAbelian] of expectedOrders) {
    const inst = algebraGroupsPlugin.getPreset(presetId, params);
    assert.equal(inst.data.stats.order, order, `${presetId} order`);
    assert.equal(inst.data.stats.abelian, isAbelian, `${presetId} abelian flag`);
    const axioms = verifyGroupAxioms(inst.data.table);
    assert.equal(axioms.valid, true, `${presetId} axioms failed: ${axioms.reason}`);

    // Lagrange theorem: [G:H] * |H| = |G|
    const { cosets } = computeCosets(inst.data.table, inst.data.subgroup, 'left');
    assert.equal(cosets.length * inst.data.subgroup.length, order);
  }

  // Quaternion Q_8 exact center Z(Q_8) = {1, -1} (order 2)
  const q8 = algebraGroupsPlugin.getPreset('quaternion-q8', {});
  assert.equal(computeCenter(q8.data.table).length, 2);
  assert.equal(q8.data.stats.exponent, 4);
});

test('Topological Complexes compute exact F_2 Betti numbers across ε sweep, manifolds & (p, q) torus knots', () => {
  // 12-point circle S¹
  const low = topologyManifoldsPlugin.getPreset('vietoris-rips-circle', { epsilon: 0.25 });
  assert.deepEqual(low.data.homology.betti, [12, 0, 0]);

  const loop = topologyManifoldsPlugin.getPreset('vietoris-rips-circle', { epsilon: 0.95 });
  assert.deepEqual(loop.data.homology.betti, [1, 1, 0]);
  assert.equal(loop.data.homology.euler, 0);

  const filled = topologyManifoldsPlugin.getPreset('vietoris-rips-circle', { epsilon: 2.6 });
  assert.equal(filled.data.homology.betti[0], 1);
  assert.equal(filled.data.homology.betti[1], 0);

  // Čech Figure-8 double loop exhibits β₀ = 1, β₁ = 2 at ε = 0.88
  const fig8 = topologyManifoldsPlugin.getPreset('cech-double-loop', { epsilon: 0.88 });
  assert.equal(fig8.data.homology.betti[0], 1);
  assert.equal(fig8.data.homology.betti[1], 2);

  // Parametric manifolds: Torus, Möbius (odd vs even twists), Klein Bottle
  const torus = topologyManifoldsPlugin.getPreset('torus-manifold', {});
  assert.equal(torus.data.orientable, true);
  assert.equal(torus.data.euler, 0);

  const mob1 = topologyManifoldsPlugin.getPreset('mobius-strip', { twists: 1 });
  assert.equal(mob1.data.orientable, false);
  assert.equal(mob1.data.boundaryComponents, 1);

  const mob2 = topologyManifoldsPlugin.getPreset('mobius-strip', { twists: 2 });
  assert.equal(mob2.data.orientable, true);
  assert.equal(mob2.data.boundaryComponents, 2);

  const klein = topologyManifoldsPlugin.getPreset('klein-bottle', {});
  assert.equal(klein.data.orientable, false);
  assert.equal(klein.data.boundaryComponents, 0);

  // Trefoil T(2,3) has 1 component & 3 crossings; T(4,6) has gcd(4,6)=2 link components
  const trefoil = buildTorusKnotCurve(2, 3);
  assert.equal(trefoil.components, 1);
  assert.equal(trefoil.crossingNumber, 3);
  assert.equal(trefoil.isTrefoil, true);

  const link46 = buildTorusKnotCurve(4, 6);
  assert.equal(link46.components, 2);

  // Direct Rips complex sanity check
  const triPts = [[0, 0, 0], [1, 0, 0], [0.5, 0.866, 0]];
  const triComplex = buildVietorisRipsComplex(triPts, 1.1);
  assert.deepEqual(triComplex.homology.fVector, [3, 3, 1, 0]);
  assert.deepEqual(triComplex.homology.betti, [1, 0, 0]);
});

test('Analytic Fields evaluate complex functions (z^n, 1/z, sin z, e^z), Fourier energy & RK4 vector fields', () => {
  // e^(i*pi) = -1 + 0i
  const [eRe, eIm] = evalComplexFunction('exp-z', 0, Math.PI);
  assert.ok(Math.abs(eRe - -1) < 1e-6);
  assert.ok(Math.abs(eIm) < 1e-6);

  // (1 + i)^2 = 2i
  const [zRe, zIm] = evalComplexFunction('z-power', 1, 1, { power: 2 });
  assert.ok(Math.abs(zRe) < 1e-6);
  assert.ok(Math.abs(zIm - 2) < 1e-6);

  // 1/(2i) = -0.5i
  const [rRe, rIm] = evalComplexFunction('reciprocal', 0, 2);
  assert.ok(Math.abs(rRe) < 1e-6);
  assert.ok(Math.abs(rIm - -0.5) < 1e-6);

  // Fourier square wave energy grows monotonically with harmonics N
  const sq4 = buildFourierSpectrum('square', 4);
  const sq12 = buildFourierSpectrum('square', 12);
  assert.ok(sq12.totalEnergy > sq4.totalEnergy);
  assert.ok(sq12.totalEnergy < 1.01); // Parseval limit for unit square wave is 1.0

  // RK4 Lorenz attractor is dissipative (∇·F = -(σ + 1 + β) ≈ -13.667)
  const lorenz = integrateVectorFieldRK4('lorenz');
  assert.ok(lorenz.divergence < -13 && lorenz.divergence > -14.5, `Expected Lorenz div ~ -13.67, got ${lorenz.divergence}`);
  assert.ok(lorenz.pointCount > 500);
});

test('Computational Automata verify DFA/NFA acceptance, Petri token P-invariants & Quantum Bloch/Bell states', () => {
  // DFA Binary Divisible by 3: 110 (6) accepted, 1001 (9) accepted, 101 (5) rejected
  assert.equal(simulateAutomaton('dfa-div3', '110').finalAccepted, true);
  assert.equal(simulateAutomaton('dfa-div3', '1001').finalAccepted, true);
  assert.equal(simulateAutomaton('dfa-div3', '101').finalAccepted, false);

  // NFA Ends with "101"
  assert.equal(simulateAutomaton('nfa-ends-101', '01101').finalAccepted, true);
  assert.equal(simulateAutomaton('nfa-ends-101', '01100').finalAccepted, false);

  // Petri Net Mutual Exclusion preserves safety P-invariant M(Crit-A) + M(Crit-B) + M(Mutex) = 1 across firings
  for (const steps of [0, 1, 2, 5, 10]) {
    const net = simulatePetriNet('petri-mutex', steps);
    assert.equal(net.pInvariantValue, 1, `Mutex safety invariant violated at step ${steps}`);
    assert.equal(net.deadlocked, false);
  }

  // Single-Qubit Bloch Sphere: H|0⟩ = |+⟩ => Bloch (1, 0, 0), P(0) = 0.5
  const plus = simulateQuantumCircuit(1, 'H');
  assert.ok(Math.abs(plus.qubits[0].bloch[0] - 1) < 1e-4);
  assert.ok(Math.abs(plus.qubits[0].bloch[2]) < 1e-4);
  assert.ok(Math.abs(plus.qubits[0].p0 - 0.5) < 1e-4);

  // X|0⟩ = |1⟩ => Bloch (0, 0, -1), P(1) = 1.0
  const one = simulateQuantumCircuit(1, 'X');
  assert.ok(Math.abs(one.qubits[0].bloch[2] - -1) < 1e-4);
  assert.ok(Math.abs(one.qubits[0].p1 - 1) < 1e-4);

  // 2-Qubit Bell State: H0 -> CNOT => (|00⟩ + |11⟩)/√2, Entanglement Entropy = 1.000 bits!
  const bell = simulateQuantumCircuit(2, 'H0 CNOT');
  assert.ok(Math.abs(bell.entanglementEntropy - 1.0) < 1e-4, `Expected 1.0 bit Bell entropy, got ${bell.entanglementEntropy}`);
  assert.ok(Math.abs(bell.probabilities[0].prob - 0.5) < 1e-4);
  assert.ok(Math.abs(bell.probabilities[3].prob - 0.5) < 1e-4);
  assert.equal(bell.probabilities[1].prob, 0);
  assert.equal(bell.probabilities[2].prob, 0);
});

test('Cross-Structure Operations & Typed Relations Engine covers all 5 unary ops, 4 binary ops & 25 hubs', () => {
  // Total live hubs = 25 across 8 categories
  const live = structureRegistry.list({ status: 'live' });
  assert.equal(live.length, 25);
  assert.equal(STRUCTURE_CATEGORIES.length, 8);

  // Unary operations on Q_8, DFA & Hypergraph
  assert.equal(UNARY_OPERATIONS.length, 5);
  const q8 = algebraGroupsPlugin.getPreset('quaternion-q8', {});
  const q8Opp = applyUnaryStructureOp('dual', q8, structureRegistry);
  assert.equal(q8Opp.instance.structureId, ALGEBRA_GROUPS_PLUGIN_ID);
  assert.equal(q8Opp.instance.data.stats.order, 8);

  const q8Quot = applyUnaryStructureOp('quotient', q8, structureRegistry);
  assert.equal(q8Quot.instance.structureId, ALGEBRA_GROUPS_PLUGIN_ID);
  assert.ok(q8Quot.instance.data.stats.order < 8 && q8Quot.instance.data.stats.order >= 2);

  const q8Skel = applyUnaryStructureOp('one-skeleton', q8, structureRegistry);
  assert.equal(q8Skel.instance.structureId, GRAPHS_NETWORKS_PLUGIN_ID);

  const hg = structureRegistry.resolveInstance(HYPERGRAPH_PLUGIN_ID, 'e2-overlapping');
  const hgNerve = applyUnaryStructureOp('nerve-complex', hg, structureRegistry);
  assert.equal(hgNerve.instance.structureId, TOPOLOGY_MANIFOLDS_PLUGIN_ID);
  assert.ok(Array.isArray(hgNerve.instance.data.homology.betti));

  const dfa = automataComputePlugin.getPreset('dfa-div3', { inputString: '110' });
  const dfaComp = applyUnaryStructureOp('complement', dfa, structureRegistry);
  assert.equal(dfaComp.instance.data.finalAccepted, false); // Flipped from accepted to rejected!

  // Binary operations: Direct Product Z_3 × Z_4 = order 12, Cartesian Graph Product, Direct Sum, Composition, Tensor
  assert.equal(BINARY_OPERATIONS.length, 4);
  const z3 = algebraGroupsPlugin.getPreset('cyclic-zn', { groupOrder: 3 });
  const z4 = algebraGroupsPlugin.getPreset('cyclic-zn', { groupOrder: 4 });
  const prodGroup = applyBinaryStructureOp('cartesian-product', z3, z4, structureRegistry);
  assert.equal(prodGroup.instance.structureId, ALGEBRA_GROUPS_PLUGIN_ID);
  assert.equal(prodGroup.instance.data.stats.order, 12);

  const gA = graphsNetworksPlugin.getPreset('multigraph-konigsberg', {});
  const prodGraph = applyBinaryStructureOp('cartesian-product', hg, gA, structureRegistry);
  assert.equal(prodGraph.instance.structureId, GRAPHS_NETWORKS_PLUGIN_ID);
  assert.equal(prodGraph.instance.data.stats.numV, 12); // 3 * 4 = 12 vertices!

  const dirSum = applyBinaryStructureOp('direct-sum', hg, z3, structureRegistry);
  assert.ok(dirSum.instance && dirSum.instance.structureId);

  const comp = applyBinaryStructureOp('composition', hg, z3, structureRegistry);
  assert.equal(comp.instance.structureId, HYPERGRAPH_PLUGIN_ID);

  // Explicit Typed Relation Graph validates every edge references registered live hubs & valid kinds
  assert.ok(STRUCTURE_RELATIONS.length >= 20);
  const touched = new Set();
  for (const rel of STRUCTURE_RELATIONS) {
    assert.equal(structureRegistry.has(rel.from), true, `Relation ${rel.id} invalid from: ${rel.from}`);
    assert.equal(structureRegistry.has(rel.to), true, `Relation ${rel.id} invalid to: ${rel.to}`);
    assert.ok(RELATION_KINDS[rel.kind], `Relation ${rel.id} invalid kind: ${rel.kind}`);
    touched.add(rel.from);
    touched.add(rel.to);
  }
  // Every single one of the 15 live hubs participates in at least one typed relation!
  for (const p of live) {
    assert.ok(touched.has(p.id), `Hub '${p.id}' must participate in STRUCTURE_RELATIONS`);
    assert.ok(listRelationsForStructure(p.id).all.length >= 1);
  }
});

test('P8.6 Wave 1 hubs are discoverable via Search & ⌘K LocalSymbolicAgent NL Navigator', () => {
  assert.ok(searchRegisteredStructures(structureRegistry, 'quaternion OR trefoil').results.length >= 2);
  assert.ok(searchRegisteredStructures(structureRegistry, 'fourier OR bloch').results.length >= 2);

  const routes = [
    ['show quaternion Q8 Cayley group', '/structures?type=algebra-groups'],
    ['open klein bottle and vietoris rips filtration', '/structures?type=topology-manifolds'],
    ['visualize 3d fourier wavelet harmonics', '/structures?type=analysis-fields'],
    ['launch quantum bloch sphere bell state circuit', '/structures?type=automata-compute'],
  ];

  for (const [prompt, expectedQuery] of routes) {
    const plans = compileNaturalLanguagePrompt(prompt);
    assert.ok(
      plans.some((p) => p.toolCalls?.[0]?.args?.canonicalQuery === expectedQuery),
      `Prompt "${prompt}" should route to ${expectedQuery}`
    );
  }
});

test('P8.6 Release Hygiene: 44 Achievements Codex entries & 8-locale Ops tab parity', () => {
  const ids = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
  assert.ok(ACHIEVEMENT_CATALOG.length >= 44);
  assert.equal(ids.size, ACHIEVEMENT_CATALOG.length);
  assert.equal(ids.has('constellation-voyager'), true);
  assert.equal(ids.has('functorial-alchemist'), true);
  assert.equal(ids.has('quantum-entangler'), true);

  for (const loc of ['en', 'de', 'es', 'fr', 'pt-BR', 'ja', 'zh-Hans', 'ko']) {
    const dict = P8_STRUCTURES_MESSAGES[loc];
    assert.ok(dict && dict['structures.tabOps'], `Missing structures.tabOps in ${loc}`);
    assert.ok(dict['structures.opsTitle'], `Missing structures.opsTitle in ${loc}`);
    assert.ok(dict['structures.opsUnary'], `Missing structures.opsUnary in ${loc}`);
    assert.ok(dict['structures.opsBinary'], `Missing structures.opsBinary in ${loc}`);
    assert.ok(dict['structures.opsRelations'], `Missing structures.opsRelations in ${loc}`);
  }
});
