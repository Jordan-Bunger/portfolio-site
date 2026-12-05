import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENE_HIERARCHY_CHAINS,
  getActiveHyperedgesForScene,
  resolveBreadcrumbState,
} from '../src/math/siteHierarchy.js';
import {
  buildCanonicalQueryString,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';

const ALL_PUBLIC_SCENES = [
  'Home',
  'About',
  'Contact',
  'Visitors',
  'Games',
  'PuzzleHub',
  'Hypergraphs',
  'SoundProof',
  'HypergraphOps',
  'Favorites',
  'RelationCube',
  'PropertyGallery',
  'Conjectures',
  'VisualProofs',
  'History',
  'SiteAtlas',
];

test('All 16 public scenes have valid hierarchy chains starting at Home and ending as current', () => {
  for (const scene of ALL_PUBLIC_SCENES) {
    assert.ok(SCENE_HIERARCHY_CHAINS[scene], `Missing hierarchy chain for ${scene}`);
    const state = resolveBreadcrumbState(scene);
    assert.equal(state.path[0].id, 'home', `${scene} must root at home`);
    assert.equal(state.path[state.path.length - 1].isCurrent, true, `${scene} leaf must be current`);
    for (let i = 0; i < state.path.length - 1; i += 1) {
      assert.equal(state.path[i].isCurrent, false);
      assert.equal(typeof state.path[i].query, 'string');
    }
  }
});

test('PuzzleHub resolves semantic path Home › Projects › Games › Puzzle Hub with Games hyperedge', () => {
  const state = resolveBreadcrumbState('PuzzleHub');
  assert.deepEqual(
    state.path.map((p) => p.fallbackLabel),
    ['Home', 'Projects', 'Games', 'Puzzle Hub']
  );
  assert.ok(
    state.hyperedges.some((e) => e.id === 'trail-games'),
    'PuzzleHub must belong to Interactive Games & Puzzles hyperedge'
  );
  const gamesEdge = state.hyperedges.find((e) => e.id === 'trail-games');
  assert.ok(gamesEdge.peers.some((p) => p.id === 'games'));
});

test('Contextual sub-state crumbs append cleanly for Visitors 3D Architecture & Hypergraphs', () => {
  const archState = resolveBreadcrumbState('Visitors', { archOpen: true });
  assert.deepEqual(
    archState.path.map((p) => p.fallbackLabel),
    ['Home', 'Projects', 'Visitors', '3D Architecture']
  );
  assert.equal(archState.path[archState.path.length - 1].isSubState, true);

  const hgState = resolveBreadcrumbState('Hypergraphs', {
    hypergraphId: 'e3-03',
    name: 'Non-Helly Triangle',
  });
  assert.equal(hgState.path[hgState.path.length - 1].fallbackLabel, 'Non-Helly Triangle');
  const edges = getActiveHyperedgesForScene('Hypergraphs', { hypergraphId: 'e3-03' });
  assert.ok(edges.some((e) => e.id === 'trail-extremal'));
});

test('P2.4 Full-Site 3D Architecture canonical URL (?scene=visitors&arch=1) round-trips cleanly', () => {
  const q = buildCanonicalQueryString('Visitors', { archOpen: true });
  assert.equal(q, '?scene=visitors&arch=1');
  const parsed = parseCanonicalQueryString(q);
  assert.equal(parsed?.sceneName, 'Visitors');
  assert.equal(parsed?.arch, true);

  const qDefault = buildCanonicalQueryString('Visitors', { archOpen: false });
  assert.equal(qDefault, '?scene=visitors');
  assert.equal(parseCanonicalQueryString(qDefault)?.arch, false);
});
