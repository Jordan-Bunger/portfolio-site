import test from 'node:test';
import assert from 'node:assert/strict';

import { NAV_NODES, NAV_HYPEREDGES } from '../src/math/navigationHypergraph.js';
import {
  AESTHETIC_TIMBRE_TINTS,
  DUCKING_DEFAULTS,
  FOREGROUND_SCALE_DEFS,
  HYPEREDGE_HARMONY_PROFILES,
  buildForegroundLockedHarmony,
  foldFrequencyToRange,
  getAestheticTimbreTint,
  getHyperedgeMemberships,
  pickNextMotifFrequency,
  resolveSceneHarmony,
} from '../src/math/ambientHarmony.js';

const ALL_SCENES = [
  'Home',
  'About',
  'Contact',
  'Visitors',
  'Hypergraphs',
  'SoundProof',
  'HypergraphOps',
  'RelationCube',
  'PropertyGallery',
  'Conjectures',
  'VisualProofs',
  'Favorites',
  'History',
  'SiteAtlas',
  'Games',
  'PuzzleHub',
];

const ALL_AESTHETICS = [
  'midnight',
  'neon-mesh',
  'atelier-light',
  'monochrome-noir',
  'synthwave',
  'blueprint',
  'bioluminescent',
  'risograph',
];

test('Every NAV_HYPEREDGES trail has a complete, musically valid harmony profile', () => {
  for (const edge of NAV_HYPEREDGES) {
    const profile = HYPEREDGE_HARMONY_PROFILES[edge.id];
    assert.ok(profile, `Missing harmony profile for hyperedge '${edge.id}'`);
    assert.equal(profile.id, edge.id);
    assert.ok(Number.isFinite(profile.rootMidi) && profile.rootMidi >= 36 && profile.rootMidi <= 64);
    assert.ok(Array.isArray(profile.padIntervals) && profile.padIntervals.length === 5);
    assert.ok(Array.isArray(profile.motifIntervals) && profile.motifIntervals.length >= 6);
    assert.ok(profile.warmth > 0 && profile.warmth < 1);
    assert.ok(profile.density > 0 && profile.density < 1);
  }
});

test('Every NAV_NODES vertex resolves to normalized hyperedge memberships summing to 1.0', () => {
  for (const node of NAV_NODES) {
    const memberships = getHyperedgeMemberships(node.id);
    assert.ok(memberships.length >= 1, `Node '${node.id}' must belong to >= 1 hyperedge`);
    const weightSum = memberships.reduce((acc, m) => acc + m.normalizedWeight, 0);
    assert.ok(
      Math.abs(weightSum - 1.0) < 1e-3,
      `Normalized hyperedge weights for '${node.id}' summed to ${weightSum}`
    );
    // Ordered descending by inverse-cardinality effective weight
    for (let i = 1; i < memberships.length; i += 1) {
      assert.ok(memberships[i - 1].rawWeight >= memberships[i].rawWeight);
    }
  }
});

test('All 16 scenes derive valid hypergraph-aligned voicings and distinct thematic trails', () => {
  const trailByScene = new Map();

  for (const sceneName of ALL_SCENES) {
    const h = resolveSceneHarmony({ sceneName });
    assert.equal(h.sceneName, sceneName);
    assert.ok(h.padFrequencies.length === 5, `Expected 5 pad voices for ${sceneName}`);
    assert.ok(h.motifFrequencies.length >= 6, `Expected >= 6 motif notes for ${sceneName}`);
    for (const f of [...h.padFrequencies, ...h.motifFrequencies, h.rootHz, h.subDroneHz]) {
      assert.ok(Number.isFinite(f) && f >= 50 && f <= 2600, `Out-of-range frequency ${f} on ${sceneName}`);
    }
    assert.ok(h.filterCutoffHz >= 260 && h.filterCutoffHz <= 3400);
    assert.equal(h.harmonicLocked, false);
    assert.equal(h.duckGain, DUCKING_DEFAULTS.unduckedGainMult);
    assert.equal(h.motifsAllowed, true);
    trailByScene.set(sceneName, h.primaryTrailId);
  }

  // Spot-check key thematic trail mappings from NAV_HYPEREDGES
  assert.equal(trailByScene.get('Home'), 'trail-overview');
  assert.equal(trailByScene.get('Visitors'), 'trail-systems');
  assert.equal(trailByScene.get('SoundProof'), 'trail-duality');
  assert.equal(trailByScene.get('Conjectures'), 'trail-extremal');
  assert.equal(trailByScene.get('RelationCube'), 'trail-topology');
  assert.equal(trailByScene.get('HypergraphOps'), 'trail-algebra');
  assert.equal(trailByScene.get('Games'), 'trail-games');
  assert.equal(trailByScene.get('PuzzleHub'), 'trail-games');
});

test('Active mathematical hypergraph properties modulate chord color and density safely', () => {
  const base = resolveSceneHarmony({ sceneName: 'Hypergraphs' });
  const nonHelly = resolveSceneHarmony({
    sceneName: 'Hypergraphs',
    snapshot: { hypergraphId: 'e3-03' },
    hypergraph: { numEdges: 3, numVertices: 3, properties: { isHelly: false, isSelfDual: false } },
  });
  const selfDual = resolveSceneHarmony({
    sceneName: 'Hypergraphs',
    hypergraph: { numEdges: 4, numVertices: 4, properties: { isHelly: true, isSelfDual: true } },
  });

  assert.equal(nonHelly.mathColorTag, 'Non-Helly Sus11');
  assert.equal(selfDual.mathColorTag, 'Self-Dual Mirror');
  assert.notDeepEqual(nonHelly.padFrequencies, base.padFrequencies);
  assert.notDeepEqual(selfDual.padFrequencies, nonHelly.padFrequencies);
  assert.ok(nonHelly.driftRate > base.driftRate);
});

test('All 8 visual aesthetics provide distinct timbre tints within safe filter bounds', () => {
  const seenLabels = new Set();
  for (const id of ALL_AESTHETICS) {
    const tint = getAestheticTimbreTint(id);
    assert.equal(tint.id, id);
    assert.ok(AESTHETIC_TIMBRE_TINTS[id]);
    seenLabels.add(tint.label);

    const h = resolveSceneHarmony({
      sceneName: 'Home',
      aestheticId: id,
      userWarmth: 0.6,
      userDensity: 0.55,
    });
    assert.equal(h.aestheticId, id);
    assert.ok(h.filterCutoffHz >= 260 && h.filterCutoffHz <= 3400);
    assert.ok(h.shimmerWet > 0 && h.shimmerWet <= 0.35);
  }
  assert.equal(seenLabels.size, 8);

  const neon = resolveSceneHarmony({ sceneName: 'Home', aestheticId: 'neon-mesh' });
  const noir = resolveSceneHarmony({ sceneName: 'Home', aestheticId: 'monochrome-noir' });
  assert.ok(neon.filterCutoffHz > noir.filterCutoffHz, 'Neon Mesh should be brighter than Monochrome Noir');
});

test('Smart ducking & harmonic lock retunes cleanly to hypergraphAudio across all 5 scales and releases on stop', () => {
  const roots = [220.0, 261.63, 293.66, 349.23];

  for (const scaleType of Object.keys(FOREGROUND_SCALE_DEFS)) {
    for (const rootFreq of roots) {
      const locked = resolveSceneHarmony({
        sceneName: 'Conjectures',
        foregroundAudio: { isPlaying: true, rootFreq, scaleType },
      });

      assert.equal(locked.harmonicLocked, true);
      assert.equal(locked.duckGain, DUCKING_DEFAULTS.duckedGainMult);
      assert.equal(locked.motifsAllowed, false);
      assert.equal(locked.padFrequencies.length, 5);

      // Verify locked pad fundamental is an exact power-of-2 octave multiple of foreground rootFreq
      const expectedRoot = foldFrequencyToRange(rootFreq * 0.5, 82.41, 185.0);
      assert.ok(
        Math.abs(locked.rootHz - expectedRoot) < 0.05,
        `Locked root ${locked.rootHz} Hz did not match folded foreground root ${expectedRoot} Hz`
      );
      assert.ok(
        Math.abs(locked.padFrequencies[0] - expectedRoot) < 0.05,
        'Lowest pad voice must anchor the foreground root'
      );

      const direct = buildForegroundLockedHarmony({ rootFreq, scaleType });
      assert.deepEqual(locked.padFrequencies, direct.padFrequencies);
    }
  }

  // Releasing foreground playback restores unducked scene hyperedge harmony
  const released = resolveSceneHarmony({
    sceneName: 'Conjectures',
    foregroundAudio: { isPlaying: false, rootFreq: 349.23, scaleType: 'lydian' },
  });
  assert.equal(released.harmonicLocked, false);
  assert.equal(released.duckGain, DUCKING_DEFAULTS.unduckedGainMult);
  assert.equal(released.motifsAllowed, true);
  assert.equal(released.primaryTrailId, 'trail-extremal');
});

test('Deterministic motif picker stays strictly within the active scale frequencies (or octave shimmer)', () => {
  const h = resolveSceneHarmony({ sceneName: 'VisualProofs', snapshot: { proofId: 'berge-gilmore' } });
  const allowed = new Set();
  for (const f of h.motifFrequencies) {
    allowed.add(Number(f.toFixed(2)));
    allowed.add(Number((f * 2).toFixed(2)));
  }

  let prevIdx = -1;
  for (let step = 0; step < 32; step += 1) {
    const pick = pickNextMotifFrequency(h.motifFrequencies, prevIdx, step);
    assert.ok(pick.index >= 0 && pick.index < h.motifFrequencies.length);
    assert.ok(
      allowed.has(Number(pick.frequency.toFixed(2))),
      `Motif frequency ${pick.frequency} is outside active scale pool`
    );
    prevIdx = pick.index;
  }
});
