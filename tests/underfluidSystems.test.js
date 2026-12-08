import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODEX_ENTRIES,
  CODEX_STAGES,
  computeCodexStats,
  getCodexEntryIdForEntity,
} from '../src/game/underfluid/data/codexCatalog.js';
import {
  SANCTUARY_SPAWN_POS,
  WATER_SURFACE_Y,
  WORLD_FLOOR_Y,
  ZONE2_FLOOR_Y,
  ZONE2_LANDMARKS,
  getAtollZoneLabel,
  getZoneFloorY,
  isInSanctuarySafeZone,
  isInZone2,
  sampleAtollGroundY,
} from '../src/game/underfluid/systems/AtollWorldMath.js';
import {
  WORLD_MAP_REGIONS,
  computeWorldMilestones,
} from '../src/game/underfluid/data/worldMapManifest.js';
import { DRONE_BLUEPRINTS } from '../src/game/underfluid/systems/HelperDroneMath.js';
import {
  DEFAULT_GAME_OPTIONS,
  ProgressionStore,
} from '../src/game/underfluid/systems/ProgressionStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('Sanctuary Tunnel safe zone encloses spawn cleanly without disrupting Shallows or South Atoll Land', () => {
  // Default spawn is inside the sheltered Sanctuary Tunnel
  assert.equal(
    isInSanctuarySafeZone(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z),
    true
  );
  assert.equal(
    getAtollZoneLabel(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z, 'fluid'),
    'SANCTUARY TUNNEL (SAFE)'
  );

  // Outside the safe arch in the Attunement Shallows is NOT safe zone
  assert.equal(isInSanctuarySafeZone(0, -1.6, 10.0), false);
  assert.equal(getAtollZoneLabel(0, -1.6, 13.5, 'fluid'), 'ATTUNEMENT SHALLOWS');

  // Above water on the South Sanctuary Atoll Island remains normal Land terrain
  const landY = sampleAtollGroundY(0, 31.0);
  assert.ok(landY > WATER_SURFACE_Y);
  assert.equal(isInSanctuarySafeZone(0, landY + 1.0, 31.0), false);
});

test('Faction Visual Grammar keeps all Helper Drones strictly in cool cyan/emerald/aqua hues', () => {
  const allyColors = Object.values(DRONE_BLUEPRINTS).map((d) => d.accent.toLowerCase());
  const warmHostileColors = new Set(['#f43f5e', '#fb7185', '#f97316', '#ea580c', '#f59e0b', '#e11d48']);

  for (const hex of allyColors) {
    assert.equal(
      warmHostileColors.has(hex),
      false,
      `Helper drone color ${hex} must never collide with warm hostile palette`
    );
  }
  assert.equal(DRONE_BLUEPRINTS.bulwark.accent, '#34d399');
  assert.equal(DRONE_BLUEPRINTS.striker.accent, '#38bdf8');
  assert.equal(DRONE_BLUEPRINTS.siphon.accent, '#5eead4');
});

test('Progressive Field Codex unlocks UNKNOWN -> ENCOUNTERED -> MASTERED and persists per save slot', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });

  assert.equal(CODEX_ENTRIES.length, 19);
  const initialStats = store.getCodexProgress();
  // Player chassis + 3 starter drones start Mastered (4/19)
  assert.equal(initialStats.discovered, 4);
  assert.equal(initialStats.mastered, 4);
  assert.equal(initialStats.total, 19);

  // Entity mapping covers standard enemies, stronghold elites, Zone 2 hostiles, and all 3 bosses
  assert.equal(getCodexEntryIdForEntity({ speciesId: 'stalker' }), 'enemy-stalker');
  assert.equal(getCodexEntryIdForEntity({ id: 'sh-fluid-warden' }), 'enemy-fluid-warden');
  assert.equal(getCodexEntryIdForEntity({ id: 'boss-vex-khar' }), 'boss-vex-khar');
  assert.equal(getCodexEntryIdForEntity({ id: 'boss-aether-khar' }), 'boss-aether-khar');
  assert.equal(getCodexEntryIdForEntity({ id: 'boss-khor-vexis' }), 'boss-khor-vexis');
  assert.equal(getCodexEntryIdForEntity({ codexId: 'enemy-abyssal-reaper' }), 'enemy-abyssal-reaper');

  // Encounter unlocks Stage 1
  const enc = store.recordCodexEncounter('enemy-stalker');
  assert.equal(enc.changed, true);
  assert.equal(enc.stage, CODEX_STAGES.ENCOUNTERED);
  assert.equal(store.getCodexProgress().discovered, 5);
  assert.equal(store.getCodexProgress().mastered, 4);

  // Second encounter increments count without double-triggering unlock toast
  const enc2 = store.recordCodexEncounter('enemy-stalker');
  assert.equal(enc2.changed, false);
  assert.equal(store.state.codex['enemy-stalker'].encounters, 2);

  // Defeat upgrades to Stage 2 (Mastered)
  const def = store.recordCodexDefeat('enemy-stalker');
  assert.equal(def.changed, true);
  assert.equal(def.stage, CODEX_STAGES.MASTERED);
  assert.equal(store.getCodexProgress().mastered, 5);

  // Reloading from storage preserves Codex progress
  const reloaded = new ProgressionStore({ storage, saveSlot: 1 });
  assert.equal(computeCodexStats(reloaded.state.codex).mastered, 5);
});

test('Full Save/Load (manual save, delete slot, JSON export/import) and persistent Options work cleanly', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });

  // Options persist globally across slots
  assert.equal(store.getOptions().difficulty, DEFAULT_GAME_OPTIONS.difficulty);
  store.updateOptions({ difficulty: 'classic', invertY: true, fov: 72 });
  assert.equal(store.getOptions().invertY, true);
  assert.equal(store.getOptions().fov, 72);

  // Save metadata & progress in Slot 1
  store.addShards(777);
  store.recordCodexDefeat('boss-vex-khar');
  const saveRes = store.saveNow({ lastZone: 'cathedral', lastBiome: 'fluid', playtimeDeltaSec: 120 });
  assert.equal(saveRes.ok, true);
  assert.ok(saveRes.savedAt);

  // Export Slot 1 JSON and import it into Slot 2
  const exported = store.exportSlotJson(1);
  store.switchSaveSlot(2);
  assert.equal(store.state.shards, 0);

  const badImport = store.importSlotJson(2, '{not-valid-json');
  assert.equal(badImport.ok, false);

  const okImport = store.importSlotJson(2, exported);
  assert.equal(okImport.ok, true);
  assert.equal(store.state.shards, 777);
  assert.equal(store.state.lastZone, 'cathedral');
  assert.equal(store.state.codex['boss-vex-khar'].stage, CODEX_STAGES.MASTERED);

  // Delete Slot 2 clears it cleanly without touching Slot 1
  store.deleteSlot(2);
  assert.equal(store.state.shards, 0);
  store.switchSaveSlot(1);
  assert.equal(store.state.shards, 777);
});

test('Interconnected Zone 2 depth math, progressive drone unlocks, World Map milestones & visible gear tiers work cleanly', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });

  // Defaults lean Souls-like: Souls Classic difficulty, Balanced graphics, 0 starting drones
  assert.equal(DEFAULT_GAME_OPTIONS.difficulty, 'classic');
  assert.equal(DEFAULT_GAME_OPTIONS.graphicsQuality, 'balanced');
  assert.deepEqual(store.state.unlockedDrones, []);
  assert.equal(store.state.zone2Unlocked, false);

  // Zone 2 smooth trench descent from WORLD_FLOOR_Y (-6.2) down to ZONE2_FLOOR_Y (-25.0)
  assert.equal(isInZone2(-40), false);
  assert.equal(isInZone2(-90), true);
  assert.equal(getZoneFloorY(-40), WORLD_FLOOR_Y);
  assert.equal(getZoneFloorY(-160), ZONE2_FLOOR_Y);
  assert.ok(getZoneFloorY(-100) < WORLD_FLOOR_Y && getZoneFloorY(-100) > ZONE2_FLOOR_Y);
  assert.equal(getAtollZoneLabel(0, -10, -90, 'fluid'), 'THE FRACTURE CHASM (ZONE 2)');
  assert.equal(
    getAtollZoneLabel(
      ZONE2_LANDMARKS.chasmCheckpoint.x,
      ZONE2_LANDMARKS.chasmCheckpoint.y,
      ZONE2_LANDMARKS.chasmCheckpoint.z,
      'fluid'
    ),
    'CHASM REST CHECKPOINT'
  );
  assert.equal(getAtollZoneLabel(0, -16, -228, 'fluid'), 'THE ARBITRAL SANCTUM');

  // Progressive drone unlocking & Zone 2 milestone progression
  assert.equal(store.unlockDrone('bulwark'), true);
  assert.equal(store.unlockDrone('bulwark'), false); // idempotent
  store.recordBossDefeat(1);
  assert.equal(store.state.zone2Unlocked, true);
  assert.equal(store.unlockDrone('striker'), true);
  store.discoverZone('chasm_rest');
  assert.equal(store.unlockDrone('siphon'), true);
  store.markKhorVexisDefeated();

  assert.equal(WORLD_MAP_REGIONS.length, 9);
  const ms = computeWorldMilestones(store.state);
  assert.equal(ms.filter((m) => m.done).length, 4); // Bulwark, Vex-Khar, Chasm Rest/Siphon, Khor-Vexis

  // Equipping crafted Relic Hull visibly upgrades hullTier in derived rigAttachments
  store.addShards(500);
  store.addBiomeLoot({ catalystKey: 'caldera_shard', catalystAmt: 3 });
  const crafted = store.craftGearItem('hull_caldera_carapace');
  assert.equal(crafted.ok, true);
  const derived = store.computeDerivedStats();
  assert.equal(derived.rigAttachments.hullTier, 2);
});
