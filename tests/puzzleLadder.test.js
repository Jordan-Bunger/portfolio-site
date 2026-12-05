import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PUZZLE_LADDER_IDS,
  PUZZLE_STAGES,
  PUZZLE_TIERS,
  computePuzzleTierEnvelopes,
  getEnrichedPuzzleStages,
  getPuzzleProgressSnapshot,
  getPuzzleStageById,
  getPuzzleStageIndex,
  isPuzzleSolved,
  isPuzzleStrictSolved,
  markPuzzleSolved,
  resetPuzzleProgress,
  subscribePuzzleProgress,
} from '../src/data/puzzleLadder.js';
import {
  buildCanonicalUrl,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';

test('12-stage Puzzle Constellation maps to valid catalog hypergraphs with well-separated 3D positions', () => {
  assert.equal(PUZZLE_STAGES.length, 12);
  assert.equal(PUZZLE_LADDER_IDS.length, 12);
  assert.equal(PUZZLE_TIERS.length, 4);

  const enriched = getEnrichedPuzzleStages();
  const seenIds = new Set();

  for (const st of enriched) {
    assert.ok(st.id && !seenIds.has(st.id), `Duplicate stage ID: ${st.id}`);
    seenIds.add(st.id);
    assert.ok(st.hypergraph, `Missing catalog hypergraph for stage '${st.id}'`);
    assert.equal(getPuzzleStageById(st.id)?.id, st.id);
    assert.ok(getPuzzleStageIndex(st.id) >= 0);
    assert.ok(st.position.every((n) => Number.isFinite(n)));
  }

  let minDist = Infinity;
  for (let i = 0; i < enriched.length; i += 1) {
    for (let j = i + 1; j < enriched.length; j += 1) {
      const a = enriched[i].position;
      const b = enriched[j].position;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < minDist) minDist = d;
    }
  }
  assert.ok(minDist >= 1.2, `Puzzle constellation stages too close in 3D space: ${minDist.toFixed(3)}`);
});

test('Puzzle tier hyperedges cover all 12 stages and yield finite PCA 3D envelopes', () => {
  const envelopes = computePuzzleTierEnvelopes(0.84);
  assert.equal(envelopes.length, 4);

  const covered = new Set();
  for (const env of envelopes) {
    assert.ok(env.members.length >= 2);
    for (const id of env.members) {
      assert.ok(getPuzzleStageById(id), `Unknown puzzle stage '${id}' in tier '${env.id}'`);
      covered.add(id);
    }
    assert.ok(env.shape.center.every((v) => Number.isFinite(v)));
    assert.ok(env.shape.radii.every((r) => Number.isFinite(r) && r > 0.4));
  }
  assert.equal(covered.size, PUZZLE_STAGES.length);
});

test('Shared puzzle progress store tracks isomorphic/strict solves and notifies subscribers', () => {
  resetPuzzleProgress();
  let notified = 0;
  const unsub = subscribePuzzleProgress(() => {
    notified += 1;
  });

  assert.equal(getPuzzleProgressSnapshot().solvedCount, 0);
  assert.equal(getPuzzleProgressSnapshot().nextUnsolvedId, 'e0-empty');

  markPuzzleSolved('e0-empty', { strict: false });
  assert.equal(isPuzzleSolved('e0-empty'), true);
  assert.equal(isPuzzleStrictSolved('e0-empty'), false);
  assert.equal(getPuzzleProgressSnapshot().nextUnsolvedId, 'e1-singleton');

  markPuzzleSolved('e3-03', { strict: true });
  assert.equal(isPuzzleSolved('e3-03'), true);
  assert.equal(isPuzzleStrictSolved('e3-03'), true);

  const snap = getPuzzleProgressSnapshot();
  assert.equal(snap.solvedCount, 2);
  assert.equal(snap.strictCount, 1);
  assert.ok(notified >= 2);

  unsub();
  resetPuzzleProgress();
});

test('Clean /games & /games/puzzles routes round-trip cleanly alongside ?scene=... queries', () => {
  assert.equal(buildCanonicalUrl('Games'), '/games');
  assert.equal(buildCanonicalUrl('PuzzleHub'), '/games/puzzles');
  assert.equal(
    buildCanonicalUrl('PuzzleHub', { tier: 'tier-binary', stageId: 'e2-overlapping' }),
    '/games/puzzles?tier=tier-binary&stage=e2-overlapping'
  );
  assert.equal(
    buildCanonicalUrl('Hypergraphs', { tab: 'puzzle', puzzleStageId: 'e3-03' }),
    '/?scene=hypergraphs&mode=puzzle&stage=e3-03'
  );
  // Non-clean-path routes always normalize back to `/`
  assert.equal(buildCanonicalUrl('About'), '/?scene=about');
  assert.equal(buildCanonicalUrl('Home'), '/');

  const pGames = parseCanonicalQueryString('/games');
  assert.equal(pGames.sceneName, 'Games');

  const pPuzzles = parseCanonicalQueryString('/games/puzzles?tier=tier-extremal&stage=e3-29');
  assert.equal(pPuzzles.sceneName, 'PuzzleHub');
  assert.equal(pPuzzles.tier, 'tier-extremal');
  assert.equal(pPuzzles.stage, 'e3-29');

  const pLegacyGames = parseCanonicalQueryString('?scene=games');
  assert.equal(pLegacyGames.sceneName, 'Games');

  const pLegacyPuzzles = parseCanonicalQueryString('?scene=puzzles');
  assert.equal(pLegacyPuzzles.sceneName, 'PuzzleHub');

  const pStage = parseCanonicalQueryString('?scene=hypergraphs&mode=puzzle&stage=e3-03');
  assert.equal(pStage.sceneName, 'Hypergraphs');
  assert.equal(pStage.mode, 'puzzle');
  assert.equal(pStage.stage, 'e3-03');
});

test('LocalSymbolicAgent compiles Games Hub and Puzzle Constellation prompts cleanly', () => {
  const gPlans = compileNaturalLanguagePrompt('open games hub');
  assert.ok(gPlans.some((p) => p.toolCalls[0]?.args?.canonicalQuery === '/games'));

  const pPlans = compileNaturalLanguagePrompt('play hypergraph puzzles');
  assert.ok(pPlans.some((p) => p.toolCalls[0]?.args?.canonicalQuery === '/games/puzzles'));
});
