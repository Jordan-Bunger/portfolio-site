/**
 * Automated 3D Site Atlas, Agent Metadata, A11y Portals, Router & Schema Drift Guard (P10.6)
 *
 * Ensures every public scene registered in `src/SceneManager.js` stays 100% synchronized
 * across deepLinkRouter, A11y directory, navigationHypergraph, ambientHarmony,
 * siteHierarchy, siteAtlas, backend/agent/profile_context.json, and backend/shared/schema.py.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildCanonicalUrl,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';
import {
  SEMANTIC_PORTALS,
  SPOKEN_FULL_SITE_TOUR,
  getGroupedA11yDirectory,
} from '../src/data/a11yDirectory.js';
import {
  NAV_NODES,
  resolveCurrentNavNodeId,
} from '../src/math/navigationHypergraph.js';
import { resolveSceneHarmony } from '../src/math/ambientHarmony.js';
import { SCENE_HIERARCHY_CHAINS } from '../src/math/siteHierarchy.js';
import { SITE_ATLAS_NODES } from '../src/data/siteAtlas.js';
import { DATA_AI_GROUPS } from '../src/data/dataAI/manifest.js';
import { structureRegistry } from '../src/math/structures/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function extractSceneManagerPublicScenes() {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'src', 'SceneManager.js'), 'utf8');
  const match = src.match(/const SCENE_METADATA\s*=\s*\{([\s\S]*?)\n\};/);
  assert.ok(match, 'Could not locate SCENE_METADATA in src/SceneManager.js');
  const names = [];
  const keyRe = /^\s{2}([A-Z][A-Za-z0-9]+)\s*:\s*\{/gm;
  let m;
  while ((m = keyRe.exec(match[1])) !== null) {
    names.push(m[1]);
  }
  return names;
}

test('P10.6 Drift Guard: Every SceneManager public scene is synced across Router, A11y, PPR, Harmony, Hierarchy, Agent & Schema', () => {
  const publicScenes = extractSceneManagerPublicScenes();
  assert.ok(publicScenes.length >= 21, `Expected >= 21 SceneManager scenes, found ${publicScenes.length}`);

  const navNodeIds = new Set(NAV_NODES.map((n) => n.id));
  const a11yScenes = new Set(SEMANTIC_PORTALS.map((p) => p.sceneName));

  const profileContext = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'backend', 'agent', 'profile_context.json'), 'utf8')
  );
  const agentSceneNames = new Set((profileContext.scenes || []).map((s) => s.name));

  const schemaPy = fs.readFileSync(path.join(REPO_ROOT, 'backend', 'shared', 'schema.py'), 'utf8');

  for (const sceneName of publicScenes) {
    // 1. Canonical URL deep-link round-trip
    const canonicalUrl = buildCanonicalUrl(sceneName);
    if (sceneName !== 'Home') {
      const parsed = parseCanonicalQueryString(canonicalUrl);
      assert.equal(
        parsed?.sceneName,
        sceneName,
        `deepLinkRouter round-trip mismatch for ${sceneName} (url: ${canonicalUrl})`
      );
    }

    // 2. A11y Semantic Portals directory
    assert.ok(a11yScenes.has(sceneName), `A11yMenu SEMANTIC_PORTALS missing scene "${sceneName}"`);

    // 3. NavigationHypergraph PPR anchor
    const navId = resolveCurrentNavNodeId(sceneName);
    assert.ok(navNodeIds.has(navId), `navigationHypergraph anchor "${navId}" for ${sceneName} not in NAV_NODES`);

    // 4. Ambient Harmony profile
    const harmony = resolveSceneHarmony({ sceneName });
    assert.ok(harmony?.chordLabel && harmony?.padFrequencies?.length >= 3, `ambientHarmony failed for ${sceneName}`);

    // 5. Site Hierarchy breadcrumb chain
    assert.ok(
      Array.isArray(SCENE_HIERARCHY_CHAINS[sceneName]),
      `siteHierarchy SCENE_HIERARCHY_CHAINS missing "${sceneName}"`
    );

    // 6. Portfolio Agent grounded profile_context.json
    assert.ok(
      agentSceneNames.has(sceneName),
      `backend/agent/profile_context.json scenes[] missing "${sceneName}"`
    );

    // 7. Clickstream backend/shared/schema.py ALLOWED_SCENES
    assert.ok(
      schemaPy.includes(`"${sceneName}"`),
      `backend/shared/schema.py ALLOWED_SCENES missing "${sceneName}"`
    );
  }
});

test('P10.6 Drift Guard: A11y directory covers all 14 Data & AI groups & all 25 Structure hubs + 7-stop Spoken Guide', () => {
  const groups = getGroupedA11yDirectory();
  assert.equal(groups.length, 5);

  const a11yGroupIds = new Set(SEMANTIC_PORTALS.map((p) => p.groupId).filter(Boolean));
  for (const g of DATA_AI_GROUPS) {
    assert.ok(a11yGroupIds.has(g.id), `A11yMenu missing Data & AI group "${g.id}"`);
  }

  const a11yStructIds = new Set(SEMANTIC_PORTALS.map((p) => p.structureId).filter(Boolean));
  for (const plugin of structureRegistry.list()) {
    assert.ok(a11yStructIds.has(plugin.id), `A11yMenu missing Structure hub "${plugin.id}"`);
  }

  assert.equal(SPOKEN_FULL_SITE_TOUR.stops.length, 7);
  for (const stop of SPOKEN_FULL_SITE_TOUR.stops) {
    assert.ok(stop.caption.length > 20);
  }

  // Verify SiteAtlas includes AchievementsHall & DataAIHub
  const atlasScenes = new Set(SITE_ATLAS_NODES.map((n) => n.sceneName).filter(Boolean));
  assert.ok(atlasScenes.has('AchievementsHall'), 'SiteAtlas missing AchievementsHall node');
  assert.ok(atlasScenes.has('DataAIHub'), 'SiteAtlas missing DataAIHub node');
});
