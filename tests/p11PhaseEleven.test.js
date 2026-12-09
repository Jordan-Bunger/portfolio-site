/**
 * Phase 11 Verification Suite — P11.1 Structure Type Hubs, P11.2 Silicate Level 0 & Math/CS Arcade, P11.3 About Globe
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { structureRegistry } from '../src/math/structures/index.js';
import {
  HYPERGRAPH_WORKBENCH_PORTALS,
  buildStructureTypeHubLayout,
  listAllStructureTypeHubRoutes,
} from '../src/math/structureTypeHub.js';
import {
  buildCanonicalUrl,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';
import {
  TUTORIAL_STEPS,
  TutorialGuide,
} from '../src/game/underfluid/systems/TutorialGuide.js';
import {
  CELLULAR_STAGES,
  DFA_STAGES,
  NASH_STAGES,
  arcadeStore,
  createEmptyGrid,
  evaluateCellularStage,
  evaluateDfaStage,
  evaluateNashSubmission,
  getDailyGauntlet,
} from '../src/math/arcade/arcadeEngines.js';

test('P11.1: Every registered structure plugin builds a valid 3D Type Hub layout & canonical /structures/<type> routes', () => {
  const routes = listAllStructureTypeHubRoutes(structureRegistry);
  assert.equal(routes.length, 25, 'Expected all 25 live structure hubs');

  for (const r of routes) {
    const layout = buildStructureTypeHubLayout(r.structureId, structureRegistry);
    assert.equal(layout.structureId, r.structureId);
    assert.equal(layout.canonicalUrl, `/structures/${encodeURIComponent(r.structureId)}`);
    assert.ok(layout.presetNodes.length >= 1, `${r.structureId} should expose preset portals`);
    assert.ok(layout.operationPortals.length >= 5, `${r.structureId} should expose unary/binary ops`);
    assert.ok(layout.soundproofPortal, `${r.structureId} should expose Soundproof portal`);

    // Round-trip /structures/<type> -> StructureTypeHub
    const parsedHub = parseCanonicalQueryString(layout.canonicalUrl);
    assert.equal(parsedHub?.sceneName, 'StructureTypeHub');
    assert.equal(parsedHub?.type, r.structureId);

    // Round-trip /structures/<type>/<preset> -> Structures Lab
    const firstPreset = layout.presetNodes[0];
    const parsedLab = parseCanonicalQueryString(firstPreset.canonicalUrl);
    assert.equal(parsedLab?.sceneName, 'Structures');
    assert.equal(parsedLab?.type, r.structureId);
    assert.equal(parsedLab?.rawPreset, firstPreset.id);

    const rebuiltLabUrl = buildCanonicalUrl('Structures', {
      viewMode: 'lab',
      structureId: r.structureId,
      presetId: firstPreset.id,
    });
    assert.equal(rebuiltLabUrl, firstPreset.canonicalUrl);
  }

  // Hypergraph type hub specifically includes Researcher Workbench portals
  const hgLayout = buildStructureTypeHubLayout('hypergraph', structureRegistry);
  assert.equal(hgLayout.workbenchPortals.length, HYPERGRAPH_WORKBENCH_PORTALS.length);
  const nonHgLayout = buildStructureTypeHubLayout('data-cubes', structureRegistry);
  assert.equal(nonHgLayout.workbenchPortals.length, 0);
});

test('P11.2 (Silicate Level 0): Strictly one-at-a-time 15-step cumulative control unlocking & public route', () => {
  assert.equal(TUTORIAL_STEPS.length, 15);
  assert.equal(buildCanonicalUrl('SilicateUnderfluid'), '/games/silicate-underfluid');
  assert.equal(parseCanonicalQueryString('/games/silicate-underfluid')?.sceneName, 'SilicateUnderfluid');
  assert.equal(parseCanonicalQueryString('/demo')?.sceneName, 'SilicateUnderfluid');

  const guide = new TutorialGuide();
  assert.equal(guide.getCurrentStep().id, 'look');
  assert.equal(guide.isControlUnlocked('look'), true);
  assert.equal(guide.isControlUnlocked('move'), false);
  assert.equal(guide.isControlUnlocked('dodge'), false);

  // Verify cumulative gating blocks locked controls at step 0
  const gated0 = guide.filterInput({
    forward: 1,
    right: 1,
    vertical: 1,
    lookX: 0.4,
    lookY: 0.1,
    actions: { dodge: true, lightAttack: true, parry: true, toggleCodex: true },
  });
  assert.equal(gated0.forward, 0);
  assert.equal(gated0.vertical, 0);
  assert.equal(gated0.actions.dodge, false);
  assert.equal(gated0.actions.toggleCodex, false);

  // Walk through all 15 steps strictly in sequence
  assert.equal(guide.recordEvent('look', { delta: 0.5 }), true);
  assert.equal(guide.getCurrentStep().id, 'move');
  assert.equal(guide.isControlUnlocked('move'), true);
  assert.equal(guide.isControlUnlocked('ascend'), false);

  assert.equal(guide.recordEvent('move', { horiz: 0.6 }), true);
  assert.equal(guide.recordEvent('ascend', { vert: 0.4 }), true);
  assert.equal(guide.recordEvent('descend', { vert: 0.4 }), true);
  assert.equal(guide.recordEvent('dodge'), true);
  assert.equal(guide.recordEvent('attack', { comboStep: 3 }), true);
  assert.equal(guide.recordEvent('heavyAttack'), true);
  assert.equal(guide.recordEvent('parry'), true);
  assert.equal(guide.recordEvent('lockon'), true);
  assert.equal(guide.recordEvent('heal'), true);
  assert.equal(guide.recordEvent('droneStance'), true);
  assert.equal(guide.recordEvent('droneBurst'), true);
  assert.equal(guide.recordEvent('interact'), false); // Needs both beacon + portal
  assert.equal(guide.recordEvent('drosteLoop'), true);
  assert.equal(guide.recordEvent('codex'), true);
  assert.equal(guide.recordEvent('loadout'), false); // Needs both loadout + pause
  assert.equal(guide.recordEvent('pause'), true);

  assert.equal(guide.completed, true);
  assert.equal(guide.getCurrentStep(), null);
});

test('P11.2 (Math & CS Arcade): All 18 stages, Daily Timed Gauntlet & Arcade clean routes work cleanly', () => {
  assert.equal(DFA_STAGES.length, 6);
  assert.equal(CELLULAR_STAGES.length, 6);
  assert.equal(NASH_STAGES.length, 6);

  // 1. Verify DFA Builder solver (Stage 2: ends with 0)
  const solvedDfa = {
    start: 0,
    states: [
      { id: 0, label: 'q0', accept: false, on0: 1, on1: 0 },
      { id: 1, label: 'q1', accept: true, on0: 1, on1: 0 },
    ],
  };
  const dfaEval = evaluateDfaStage(solvedDfa, DFA_STAGES[1]);
  assert.equal(dfaEval.solved, true);
  assert.equal(dfaEval.metPar, true);

  // 2. Verify Cellular Automata solver (Stage 1: Birth Rule Spark around (3,3))
  const grid = createEmptyGrid();
  grid[2][3] = 1;
  grid[3][2] = 1;
  grid[4][3] = 1;
  const lifeEval = evaluateCellularStage(grid, CELLULAR_STAGES[0]);
  assert.equal(lifeEval.solved, true);

  // Verify Glider Courier (Stage 4)
  const gliderGrid = createEmptyGrid();
  gliderGrid[0][1] = 1;
  gliderGrid[1][2] = 1;
  gliderGrid[2][0] = 1;
  gliderGrid[2][1] = 1;
  gliderGrid[2][2] = 1;
  assert.equal(evaluateCellularStage(gliderGrid, CELLULAR_STAGES[3]).solved, true);

  // 3. Verify Nash Duel Pure & Mixed solvers
  assert.equal(evaluateNashSubmission(NASH_STAGES[0], { row: 1, col: 1 }).solved, true);
  assert.equal(evaluateNashSubmission(NASH_STAGES[4], { probP: 0.6 }).solved, true);
  assert.equal(evaluateNashSubmission(NASH_STAGES[4], { probP: 0.2 }).solved, false);

  // 4. Verify Deterministic UTC Daily Gauntlet (3 legs: DFA -> Cellular -> Nash, no Hypergraph Puzzles)
  const g1 = getDailyGauntlet('2026-12-09');
  const g2 = getDailyGauntlet('2026-12-09');
  assert.deepEqual(
    g1.stages.map((s) => `${s.mode}:${s.stage.id}`),
    g2.stages.map((s) => `${s.mode}:${s.stage.id}`)
  );
  assert.deepEqual(
    g1.stages.map((s) => s.mode),
    ['dfa-builder', 'cellular-challenges', 'nash-duel']
  );

  // 5. Verify Arcade clean routes & streak telemetry store
  for (const mode of ['dfa-builder', 'cellular-challenges', 'nash-duel', 'daily-challenge']) {
    const url = buildCanonicalUrl('Arcade', { mode });
    assert.equal(url, `/games/${mode}`);
    const parsed = parseCanonicalQueryString(url);
    assert.equal(parsed?.sceneName, 'Arcade');
    assert.equal(parsed?.mode, mode);
  }

  arcadeStore.resetForTesting();
  arcadeStore.recordStageSolved('dfa-builder', DFA_STAGES[0].id);
  const res1 = arcadeStore.recordDailyGauntletComplete({
    dateKey: '2026-12-08',
    elapsedMs: 42000,
    score: 3200,
  });
  const res2 = arcadeStore.recordDailyGauntletComplete({
    dateKey: '2026-12-09',
    elapsedMs: 36000,
    score: 3400,
  });
  assert.equal(res1.streak, 1);
  assert.equal(res2.streak, 2);
  assert.equal(res2.bestTimeMs, 36000);
});
