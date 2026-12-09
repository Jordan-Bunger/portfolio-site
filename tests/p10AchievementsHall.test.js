import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENT_CATALOG,
  ACHIEVEMENT_ROUTE_MAP,
  ALL_SCENES,
  MAIN_PORTAL_SCENES,
  achievements,
} from '../src/services/achievements.js';
import {
  HALL_CATEGORIES,
  computeRotundaLayout,
} from '../src/math/achievementsHallLayout.js';
import {
  buildCanonicalUrl,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';
import { resolveBreadcrumbState } from '../src/math/siteHierarchy.js';

test('P10.4: Every achievement in the Codex (50+ entries) has a valid canonical targetScene & canonicalQuery', () => {
  assert.ok(ACHIEVEMENT_CATALOG.length >= 55, `Expected >= 55 achievements, got ${ACHIEVEMENT_CATALOG.length}`);
  assert.equal(MAIN_PORTAL_SCENES.size, 6);
  assert.ok(ALL_SCENES.has('AchievementsHall'));

  const seen = new Set();
  for (const def of ACHIEVEMENT_CATALOG) {
    assert.ok(!seen.has(def.id), `Duplicate achievement id: ${def.id}`);
    seen.add(def.id);
    assert.ok(def.targetScene, `Missing targetScene for ${def.id}`);
    assert.equal(typeof def.canonicalQuery, 'string', `Missing canonicalQuery for ${def.id}`);
    assert.ok(ACHIEVEMENT_ROUTE_MAP[def.id], `Missing ACHIEVEMENT_ROUTE_MAP entry for ${def.id}`);
    // Verify canonicalQuery parses cleanly (empty string = Home)
    if (def.canonicalQuery) {
      const parsed = parseCanonicalQueryString(def.canonicalQuery);
      assert.ok(parsed?.sceneName, `Canonical query "${def.canonicalQuery}" for ${def.id} failed to parse`);
    }
  }
});

test('P10.4: Circular 3D Trophy Rotunda places all 50 milestones with zero collisions', () => {
  const layout = computeRotundaLayout(ACHIEVEMENT_CATALOG);
  assert.equal(layout.placements.length, ACHIEVEMENT_CATALOG.length);
  assert.equal(layout.sectors.length, HALL_CATEGORIES.length);

  for (let i = 0; i < layout.placements.length; i += 1) {
    const a = layout.placements[i].position;
    for (let j = i + 1; j < layout.placements.length; j += 1) {
      const b = layout.placements[j].position;
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      assert.ok(
        dist >= 0.65,
        `Rotunda plinths ${layout.placements[i].id} and ${layout.placements[j].id} overlap (${dist.toFixed(3)})`
      );
    }
  }
});

test('P10.4: /achievements deep-link round-trips cleanly & unlocks hall-curator without erasing legacy unlocks', () => {
  const url = buildCanonicalUrl('AchievementsHall', {
    category: 'Data & AI',
    achievementId: 'socratic-scholar',
  });
  assert.equal(url, '/achievements?category=Data+%26+AI&id=socratic-scholar');

  const parsed = parseCanonicalQueryString(url);
  assert.equal(parsed.sceneName, 'AchievementsHall');
  assert.equal(parsed.category, 'Data & AI');
  assert.equal(parsed.id, 'socratic-scholar');

  const hier = resolveBreadcrumbState('AchievementsHall');
  assert.equal(hier.path[0].id, 'home');
  assert.equal(hier.path[hier.path.length - 1].id, 'achievementsHall');

  // Verify preserving already-unlocked entries on grand-tour
  achievements.resetAll();
  achievements.store.unlocked['grand-tour'] = 1700000000000;
  const prog = achievements.getProgress('grand-tour');
  assert.equal(prog.current, 6);
  assert.equal(prog.target, 6);
  achievements.recordAchievementsHallVisit();
  assert.ok(achievements.store.unlocked['hall-curator']);
  achievements.recordAgentTutorQuizCompleted();
  assert.ok(achievements.store.unlocked['socratic-scholar']);
  achievements.resetAll();
});
