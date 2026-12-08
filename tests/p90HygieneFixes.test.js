import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeCanonicalRouteInput,
  parseCanonicalQueryString,
  resolveInitialDeepLink,
} from '../src/services/deepLinkRouter.js';
import { navigatorTools } from '../src/services/navigatorTools.js';
import { a11yService } from '../src/services/a11yService.js';
import { AestheticEngine } from '../src/services/aestheticEngine.js';

function createMockRegistry() {
  const snapshots = {};
  const makeScene = (sceneName) => ({
    sceneName,
    restoreHistorySnapshot(snap) {
      snapshots[sceneName] = snap;
    },
  });
  return {
    snapshots,
    registry: {
      Home: makeScene('Home'),
      About: makeScene('About'),
      Contact: makeScene('Contact'),
      Visitors: makeScene('Visitors'),
      Structures: makeScene('Structures'),
      Games: makeScene('Games'),
      PuzzleHub: makeScene('PuzzleHub'),
      SiteAtlas: makeScene('SiteAtlas'),
    },
  };
}

test('P9.0.2: normalizeCanonicalRouteInput & parseCanonicalQueryString handle clean paths, queries, slugs, and full URLs', () => {
  assert.equal(normalizeCanonicalRouteInput('/structures'), '/structures');
  assert.equal(normalizeCanonicalRouteInput('/structures?type=data-cubes&preset=warehouse'), '/structures?type=data-cubes&preset=warehouse');
  assert.equal(normalizeCanonicalRouteInput('/games'), '/games');
  assert.equal(normalizeCanonicalRouteInput('/games/puzzles?tier=tier-binary'), '/games/puzzles?tier=tier-binary');
  assert.equal(normalizeCanonicalRouteInput('?scene=visitors&arch=1'), '?scene=visitors&arch=1');
  assert.equal(normalizeCanonicalRouteInput('scene=about&stop=berlin'), '?scene=about&stop=berlin');
  assert.equal(normalizeCanonicalRouteInput('structures'), '?scene=structures');
  assert.equal(
    normalizeCanonicalRouteInput('https://jordanbunger.info/structures?type=graphs-networks'),
    '/structures?type=graphs-networks'
  );

  const parsedClean = parseCanonicalQueryString('/structures?type=data-cubes');
  assert.equal(parsedClean.sceneName, 'Structures');
  assert.equal(parsedClean.type, 'data-cubes');

  // Even when a caller passes a pathnameOverride with an embedded query string
  const parsedSplit = parseCanonicalQueryString('', '/structures?type=polytopes');
  assert.equal(parsedSplit.sceneName, 'Structures');
  assert.equal(parsedSplit.type, 'polytopes');
});

test('P9.0.2: navigatorTools.executeToolCall("navigate") routes clean paths without falling back to Home', () => {
  const { registry, snapshots } = createMockRegistry();
  const visited = [];
  const mockSceneManager = {
    activeScene: registry.Home,
    navigateTo(target) {
      visited.push(target.sceneName);
      this.activeScene = target;
    },
  };

  navigatorTools.bind({ sceneManager: mockSceneManager, sceneRegistry: registry });

  const cases = [
    ['/structures', 'Structures'],
    ['/structures?type=data-cubes&preset=warehouse', 'Structures'],
    ['/games', 'Games'],
    ['/games/puzzles?tier=tier-binary', 'PuzzleHub'],
    ['?scene=visitors&arch=1', 'Visitors'],
    ['scene=about&stop=berlin', 'About'],
    ['structures', 'Structures'],
  ];

  const snapshotsByQuery = {};
  for (const [canonicalQuery, expectedScene] of cases) {
    const res = navigatorTools.executeToolCall('navigate', { canonicalQuery });
    assert.equal(res.ok, true, `navigate(${canonicalQuery}) should succeed`);
    assert.equal(res.sceneName, expectedScene, `navigate(${canonicalQuery}) should reach ${expectedScene}`);
    snapshotsByQuery[canonicalQuery] = snapshots[expectedScene];
  }

  assert.equal(snapshotsByQuery['/structures']?.viewMode, 'hub');
  assert.equal(snapshotsByQuery['/structures?type=data-cubes&preset=warehouse']?.viewMode, 'lab');
  assert.equal(snapshotsByQuery['/structures?type=data-cubes&preset=warehouse']?.structureId, 'data-cubes');
  assert.equal(snapshotsByQuery['/structures?type=data-cubes&preset=warehouse']?.presetId, 'warehouse');
  assert.equal(snapshotsByQuery['/games/puzzles?tier=tier-binary']?.tier, 'tier-binary');
  assert.equal(snapshotsByQuery['?scene=visitors&arch=1']?.archOpen, true);
  assert.equal(snapshotsByQuery['scene=about&stop=berlin']?.stopId, 'berlin');
  assert.equal(snapshotsByQuery['structures']?.viewMode, 'hub');
  assert.deepEqual(visited, ['Structures', 'Structures', 'Games', 'PuzzleHub', 'Visitors', 'About', 'Structures']);
});

test('P9.0.1: ?scene=visitors&arch=1 hydrates Visitors archOpen and VisitorsScene.onEnter preserves it', () => {
  const { registry, snapshots } = createMockRegistry();
  const target = resolveInitialDeepLink('?scene=visitors&arch=1', registry);
  assert.equal(target, registry.Visitors);
  assert.equal(snapshots.Visitors?.archOpen, true);

  const src = fs.readFileSync(new URL('../src/scenes/VisitorsScene.js', import.meta.url), 'utf8');
  assert.match(src, /_pendingArchOpen/, 'VisitorsScene tracks pending archOpen across exit/enter cycles');
  assert.match(src, /if\s*\(\s*shouldOpenArch\s*\)/, 'VisitorsScene.onEnter branches on shouldOpenArch');
  assert.match(src, /if\s*\(\s*!this\.isSceneActive\s*\)/, 'VisitorsScene._setArchitectureMode skips premature tweens before onEnter');
});

test('P9.0.3: a11yService suspends global single-key shortcuts for fullscreen game scenes and restores cleanly', () => {
  a11yService.setSingleKeyShortcuts(true, { persist: false });
  a11yService.setGlobalShortcutsSuspended(false);

  const keyEvent = (key) => ({ key, target: { tagName: 'BODY' } });
  assert.equal(a11yService.canHandleSingleKey(keyEvent('v')), true);
  assert.equal(a11yService.allowSingleKeyShortcuts(), true);

  a11yService.setGlobalShortcutsSuspended(true);
  assert.equal(a11yService.areGlobalShortcutsSuspended(), true);
  assert.equal(a11yService.allowSingleKeyShortcuts(), false);
  for (const key of ['v', 'k', 'm', 't', '?', 'r', ' ']) {
    assert.equal(a11yService.canHandleSingleKey(keyEvent(key)), false, `Key '${key}' must be gated while suspended`);
  }

  a11yService.setGlobalShortcutsSuspended(false);
  assert.equal(a11yService.canHandleSingleKey(keyEvent('v')), true);
  assert.equal(a11yService.allowSingleKeyShortcuts(), true);
});

test('P9.0.3: AestheticEngine skips isolated game scenes and suspends/restores canvas filter & bloom cleanly', () => {
  const fakeCanvas = { style: { filter: '' } };
  const fakeBloom = { strength: 0.65, threshold: 0.85, radius: 0.45 };
  const engine = new AestheticEngine({ canvas: fakeCanvas, bloomPass: fakeBloom });

  engine.setAesthetic('risograph');
  const risoFilter = fakeCanvas.style.filter;
  assert.notEqual(risoFilter, 'none', 'Risograph sets a non-none canvas filter');

  // Isolated scene should never be registered or mutated
  let traversed = false;
  const isolatedScene = {
    sceneName: 'Demo',
    isolatePortfolioAesthetic: true,
    hidePortfolioChrome: true,
    scene: {
      traverse() {
        traversed = true;
      },
    },
  };
  engine.registerScene(isolatedScene);
  assert.equal(engine.registeredScenes.has(isolatedScene), false);
  assert.equal(traversed, false);

  // Suspending clears canvas filter and blocks bloom overwrite
  engine.setSuspended(true);
  assert.equal(fakeCanvas.style.filter, 'none');
  fakeBloom.strength = 0.72;
  engine._applyBloomPreset();
  assert.equal(fakeBloom.strength, 0.72, 'Suspended engine must not overwrite game bloom');

  // Resuming restores the saved portfolio aesthetic filter & bloom
  engine.setSuspended(false);
  assert.equal(fakeCanvas.style.filter, risoFilter);
  assert.equal(fakeBloom.strength, engine.getCurrent().bloom.strength);

  // Clean up back to midnight
  engine.setAesthetic('midnight');
});

test('P9.0.3: SceneManager & UnderfluidSliceScene wire aesthetic isolation, input ownership, and SpatialNavPrompts layerEl', () => {
  const smSrc = fs.readFileSync(new URL('../src/SceneManager.js', import.meta.url), 'utf8');
  assert.match(smSrc, /this\.aestheticEngine\.setSuspended\(isolateAesthetic\)/);
  assert.match(smSrc, /a11yService\.setGlobalShortcutsSuspended\(sceneOwnsInput\)/);
  assert.match(smSrc, /this\.spatialPrompts\?\.layerEl/);
  assert.doesNotMatch(smSrc, /spatialPrompts\?\.labelsLayer/);

  const gameSrc = fs.readFileSync(
    new URL('../src/game/underfluid/UnderfluidSliceScene.js', import.meta.url),
    'utf8'
  );
  assert.match(gameSrc, /this\.isolatePortfolioAesthetic\s*=\s*true/);
});
