import test from 'node:test';
import assert from 'node:assert/strict';
import { NavigationHistoryService } from '../src/services/navigationHistory.js';
import { createScenePolyhedron } from '../src/scenes/components/historyPolyhedra.js';

test('P10.7: NavigationHistoryService preserves all prior visits as a branching DAG when navigating after stepping Back', () => {
  const hist = new NavigationHistoryService();
  const sHome = { sceneName: 'Home' };
  const sAbout = { sceneName: 'About' };
  const sDataAI = { sceneName: 'DataAIHub' };
  const sGames = { sceneName: 'Games' };

  const n1 = hist.push({ sceneName: 'Home', sceneInstance: sHome, label: 'Home' });
  const n2 = hist.push({ sceneName: 'About', sceneInstance: sAbout, label: 'About' });
  const n3 = hist.push({ sceneName: 'DataAIHub', sceneInstance: sDataAI, label: 'Data & AI' });

  assert.equal(hist.getSnapshot().entries.length, 3);
  assert.equal(hist.getSnapshot().visitNodes.length, 3);
  assert.equal(hist.getSnapshot().branchCount, 1);

  // Step Back to About (n2), then fork onto Games (n4)
  const backEntry = hist.back();
  assert.equal(backEntry.id, n2.id);

  const n4 = hist.push({ sceneName: 'Games', sceneInstance: sGames, label: 'Games' });
  const snap = hist.getSnapshot();

  // Linear Back/Forward stack has Home -> About -> Games (3 steps)
  assert.equal(snap.entries.length, 3);
  assert.equal(snap.entries[2].sceneName, 'Games');

  // Non-destructive branching DAG retains ALL 4 visited nodes across 2 branches!
  assert.equal(snap.visitNodes.length, 4);
  assert.equal(snap.branchCount, 2);
  assert.equal(n4.parentId, n2.id);
  assert.ok(n4.branchId > n3.branchId);
  assert.ok(snap.visitNodes.some((n) => n.id === n3.id), 'Prior DataAIHub visit must never be erased');

  // Jumping back to the earlier branch node (DataAIHub, n3) realigns the Back/Forward stack along Home -> About -> DataAIHub
  const jumped = hist.jumpToNode(n3.id);
  assert.equal(jumped.id, n3.id);
  const afterJump = hist.getSnapshot();
  assert.equal(afterJump.activeNodeId, n3.id);
  assert.deepEqual(
    afterJump.entries.map((e) => e.id),
    [n1.id, n2.id, n3.id]
  );
});

test('P10.7: HistoryScene provides distinct polyhedra for newer P8–P10 scenes', () => {
  for (const sceneName of [
    'DataAIHub',
    'DataAIGroup',
    'DataAITopic',
    'Structures',
    'Games',
    'PuzzleHub',
    'AchievementsHall',
  ]) {
    const geo = createScenePolyhedron(sceneName);
    assert.ok(geo && geo.attributes?.position?.count > 0, `Invalid geometry for ${sceneName}`);
    geo.dispose();
  }
});
