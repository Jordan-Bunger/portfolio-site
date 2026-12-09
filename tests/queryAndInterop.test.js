import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HYPERGRAPH_CATALOG,
  areIsomorphic,
  getHypergraphById,
} from '../src/math/hypergraphs.js';
import { parseHypergraphDatabase } from '../src/math/hypergraphImport.js';
import {
  filterHypergraphsByQuery,
  parseBooleanQuery,
} from '../src/math/hypergraphQuery.js';
import {
  N4_SLICE_DEFS,
  getN4SliceGallery,
} from '../src/math/hypergraphSlices4.js';
import {
  exportToBitstring,
  exportToHMetis,
  exportToJSON,
  exportToLatexTikZ,
  exportToSageHyperNetX,
} from '../src/math/hypergraphExport.js';
import {
  FORMAL_GLOSSARY,
  PROOF_CATALOG,
  buildVisualProofSteps,
} from '../src/math/visualProofs.js';
import {
  buildCanonicalQueryString,
  parseCanonicalQueryString,
  parseWordToMatrix,
} from '../src/services/deepLinkRouter.js';
import { getInvariantsForHypergraph } from '../src/math/hypergraphInvariants.js';
import { buildGalleryRelationGraph } from '../src/math/hypergraphRelations.js';

test('Compound Boolean Query Sieve parses and evaluates complex queries cleanly (zero eval)', () => {
  const q1 = filterHypergraphsByQuery(HYPERGRAPH_CATALOG, 'Helly AND NOT Linear');
  assert.equal(q1.ok, true);
  assert.ok(q1.matches.length > 0);
  for (const h of q1.matches) {
    assert.equal(h.properties.isHelly, true);
    assert.equal(h.properties.isLinear, false);
  }

  const q2 = filterHypergraphsByQuery(HYPERGRAPH_CATALOG, '|Aut(H)| >= 6');
  assert.equal(q2.ok, true);
  assert.ok(q2.matches.length >= 3); // Disjoint Triad, Non-Helly Triangle, Complete 3-Venn, etc.
  for (const h of q2.matches) {
    assert.ok(getInvariantsForHypergraph(h).aut.order >= 6);
  }

  const q3 = filterHypergraphsByQuery(HYPERGRAPH_CATALOG, 'Helly AND NOT Linear AND (tau > nu)');
  assert.equal(q3.ok, true);

  const q4 = filterHypergraphsByQuery(HYPERGRAPH_CATALOG, 'NOT Helly AND (b1 > 0)');
  assert.equal(q4.ok, true);
  assert.ok(q4.matches.length >= 1);

  // Invalid syntax returns clean error without throwing
  const bad = parseBooleanQuery('Helly AND (unknownProp > 2');
  assert.equal(bad.ok, false);
  assert.ok(bad.error.length > 0);
});

test('Bounded n = 4 On-Demand Slices produce unique non-isomorphic 4-edge T_0 specimens + Relation Overlays', () => {
  for (const def of N4_SLICE_DEFS) {
    const t0 = performance.now();
    const gallery = getN4SliceGallery(def.id);
    const dt = performance.now() - t0;
    assert.ok(gallery, `Missing slice ${def.id}`);
    assert.ok(gallery.members.length > 0, `Slice ${def.id} should be non-empty`);
    assert.ok(gallery.members.length <= def.maxCount);
    assert.ok(dt < 1000, `Slice ${def.id} took ${dt.toFixed(1)}ms (>1000ms)`);

    const sigs = new Set();
    for (const hg of gallery.members) {
      assert.equal(hg.numEdges, 4, `${def.id}: must have exactly 4 edges`);
      assert.ok(!sigs.has(hg.signature), `${def.id}: duplicate isomorphism signature`);
      sigs.add(hg.signature);
      if (def.id === 'n4-3uniform') assert.equal(hg.properties.uniformRank, 3);
      if (def.id === 'n4-sperner') assert.equal(hg.properties.isSperner, true);
      if (def.id === 'n4-linear') assert.equal(hg.properties.isLinear, true);
      if (def.id === 'n4-non-helly') assert.equal(hg.properties.isHelly, false);
      if (def.id === 'n4-non-konig') assert.equal(getInvariantsForHypergraph(hg).isKonig, false);
    }

    // Verify generalized 3D Relation Graph works on n = 4 slices!
    const relGraph = buildGalleryRelationGraph(gallery.members);
    assert.equal(relGraph.cellMeta.length, gallery.members.length);
  }
});

test('Visual Proofs Atlas generates valid 3-5 step walkthroughs for all 4 theorems + Glossary', () => {
  for (const p of PROOF_CATALOG) {
    const steps = buildVisualProofSteps(p.id);
    assert.ok(steps.length >= 3 && steps.length <= 5, `${p.id}: expected 3-5 steps, got ${steps.length}`);
    for (const s of steps) {
      assert.ok(s.title && s.algebra && s.narration && s.leftHg);
    }
  }
  const cyclicSteps = buildVisualProofSteps('gyo-acyclicity', { gyoCyclic: true });
  assert.ok(cyclicSteps.length >= 3);
  assert.ok(FORMAL_GLOSSARY.length >= 14);
});

test('Research Interop Exporters round-trip cleanly with hypergraphImport.js', () => {
  const hg = getHypergraphById('e2-overlapping');
  assert.equal(exportToBitstring(hg), '110|011');

  const hgr = exportToHMetis(hg);
  const parsedHgr = parseHypergraphDatabase(hgr, { filename: 'test.hgr' });
  assert.ok(areIsomorphic(parsedHgr.t0Record.matrix, hg.matrix), 'hMETIS round-trip must preserve isomorphism');

  const json = exportToJSON(hg, { includeInvariants: true });
  const parsedJson = parseHypergraphDatabase(json, { filename: 'test.json' });
  assert.ok(areIsomorphic(parsedJson.t0Record.matrix, hg.matrix), 'JSON round-trip must preserve isomorphism');

  const tikz = exportToLatexTikZ(hg);
  assert.ok(tikz.includes('\\begin{tikzpicture}') && tikz.includes('\\end{tikzpicture}'));

  const py = exportToSageHyperNetX(hg);
  assert.ok(py.includes('import hypernetx as hnx') && py.includes('IncidenceStructure'));
});

test('1:1 Canonical URL Deep-Link Serializer & Parser round-trips across all scenes', () => {
  assert.equal(buildCanonicalQueryString('Home', null), '');

  const hgUrl = buildCanonicalQueryString('Hypergraphs', {
    source: 'custom',
    word: '110|011',
    activeWitnessKey: 'tau',
    dualCompareOpen: true,
  });
  const hgParsed = parseCanonicalQueryString(hgUrl);
  assert.equal(hgParsed.sceneName, 'Hypergraphs');
  assert.equal(hgParsed.word, '110|011');
  assert.equal(hgParsed.witness, 'tau');
  assert.equal(hgParsed.dual, true);
  assert.deepEqual(parseWordToMatrix(hgParsed.word), [
    [1, 1, 0],
    [0, 1, 1],
  ]);

  // Shorthand gallery URL from spec
  const galParsed = parseCanonicalQueryString('?gallery=non-helly&overlay=tertiary');
  assert.equal(galParsed.sceneName, 'PropertyGallery');
  assert.equal(galParsed.gallery, 'non-helly');
  assert.equal(galParsed.overlay, 'tertiary');

  const conjUrl = buildCanonicalQueryString('Conjectures', {
    conjectureId: 'frankl',
    presetId: 'bench-fano',
  });
  const conjParsed = parseCanonicalQueryString(conjUrl);
  assert.equal(conjParsed.sceneName, 'Conjectures');
  assert.equal(conjParsed.conjecture, 'frankl');
  assert.equal(conjParsed.presetId, 'bench-fano');

  const proofUrl = buildCanonicalQueryString('VisualProofs', {
    proofId: 'berge-gilmore',
    stepIndex: 2,
  });
  const proofParsed = parseCanonicalQueryString(proofUrl);
  assert.equal(proofParsed.sceneName, 'VisualProofs');
  assert.equal(proofParsed.proof, 'berge-gilmore');
  assert.equal(proofParsed.step, 2);
});
