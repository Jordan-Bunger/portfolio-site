import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODEX_ENTRIES,
  CODEX_STAGES,
  computeCodexStats,
  getActiveCodexEntries,
  getCodexEntryIdForEntity,
} from '../src/game/underfluid/data/codexCatalog.js';
import {
  SANCTUARY_SPAWN_POS,
  WATER_SURFACE_Y,
  WORLD_BOUNDS,
  WORLD_FLOOR_Y,
  ZONE2_FLOOR_Y,
  ZONE2_GATE_Z,
  ZONE2_LANDMARKS,
  getAtollZoneLabel,
  getZoneFloorY,
  isInSanctuarySafeZone,
  isInZone2,
  sampleAtollGroundY,
} from '../src/game/underfluid/systems/AtollWorldMath.js';
import {
  HIDDEN_RESONANCE_CACHES,
  LEVEL1_ENCOUNTER_SPAWNS,
  LEVEL1_LANDMARKS,
  LEVEL2_ENCOUNTER_SPAWNS,
  LEVEL2_TOPOLOGY,
  TITLE_CAMERA_SHOTS,
  WORLD_RELIC_PICKUPS,
} from '../src/game/underfluid/data/levelTopology.js';
import {
  LOOT_PITY_THRESHOLD,
  rollEnemyLootDrop,
} from '../src/game/underfluid/systems/RpgEvolutionSystem.js';
import { evaluateObjectives } from '../src/game/underfluid/data/objectivesCatalog.js';
import {
  buildTelemetryExportReport,
  computeLootTableExpectedRareRate,
  telemetryReportToCsv,
} from '../src/game/underfluid/systems/telemetryExport.js';
import {
  LEVEL1_DUNGEON_GRAPH,
  LEVEL2_DUNGEON_GRAPH,
  buildDungeonWaypointRoute,
  clampPointToDungeon,
  findDungeonChamberPath,
  isGateRequirementMet,
  resolveDungeonBarriers,
  sampleTrapState,
} from '../src/game/underfluid/data/dungeonGraph.js';
import {
  NEXUS_MAP_REGION,
  WORLD_MAP_REGIONS,
  computeWorldMilestones,
  getWorldMapRegions,
} from '../src/game/underfluid/data/worldMapManifest.js';
import { TutorialGuide, TUTORIAL_STEPS } from '../src/game/underfluid/systems/TutorialGuide.js';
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
  assert.equal(isInZone2(ZONE2_GATE_Z + 20), false);
  assert.equal(isInZone2(ZONE2_GATE_Z - 30), true);
  assert.equal(getZoneFloorY(ZONE2_GATE_Z + 20), WORLD_FLOOR_Y);
  assert.equal(getZoneFloorY(ZONE2_LANDMARKS.chasmCheckpoint.z), ZONE2_FLOOR_Y);
  const midRampZ = (LEVEL2_TOPOLOGY.rampStartZ + LEVEL2_TOPOLOGY.rampEndZ) * 0.5;
  assert.ok(getZoneFloorY(midRampZ) < WORLD_FLOOR_Y && getZoneFloorY(midRampZ) > ZONE2_FLOOR_Y);
  assert.equal(getAtollZoneLabel(0, -10, ZONE2_GATE_Z - 40, 'fluid'), 'THE FRACTURE CHASM (ZONE 2)');
  assert.equal(
    getAtollZoneLabel(
      ZONE2_LANDMARKS.chasmCheckpoint.x,
      ZONE2_LANDMARKS.chasmCheckpoint.y,
      ZONE2_LANDMARKS.chasmCheckpoint.z,
      'fluid'
    ),
    'CHASM REST CHECKPOINT'
  );
  assert.equal(
    getAtollZoneLabel(
      ZONE2_LANDMARKS.arbitralSanctum.x,
      ZONE2_LANDMARKS.arbitralSanctum.y,
      ZONE2_LANDMARKS.arbitralSanctum.z,
      'fluid'
    ),
    'THE ARBITRAL SANCTUM'
  );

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

test('Phase 0: Boss defeat persistence, Fracture-Drop persistence, Act III gating, Nexus map & single-device tutorial', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });

  // Boss defeat & Fracture-Drop persist across save reloads
  assert.equal(store.state.vexKharDefeated, false);
  store.recordBossDefeat(1);
  assert.equal(store.state.vexKharDefeated, true);
  store.setFractureDrop({ x: 3.5, y: -2.0, z: -12.5 }, 420, 'canyon');

  const reloaded = new ProgressionStore({ storage, saveSlot: 1 });
  assert.equal(reloaded.state.vexKharDefeated, true);
  assert.deepEqual(reloaded.state.fractureDrop, {
    x: 3.5,
    y: -2.0,
    z: -12.5,
    shards: 420,
    zone: 'canyon',
  });
  reloaded.clearFractureDrop();
  assert.equal(reloaded.state.fractureDrop, null);

  // Advancing Endless Depth resets boss defeat flags for the new Depth
  reloaded.setCurrentDepth(2);
  assert.equal(reloaded.state.currentDepth, 2);
  assert.equal(reloaded.state.vexKharDefeated, false);
  assert.equal(reloaded.state.khorVexisDefeated, false);

  // Act III gating in Codex & 3D World Map (with floating Crystalline Nexus node)
  const sliceCodex = getActiveCodexEntries({ includeAct3: false });
  assert.equal(sliceCodex.length, 13);
  assert.equal(computeCodexStats(store.state.codex, { includeAct3: false }).total, 13);
  assert.equal(NEXUS_MAP_REGION.id, 'nexus');
  const sliceRegions = getWorldMapRegions({ includeAct3: false, includeNexus: true });
  assert.equal(sliceRegions.length, 8); // 7 Underfluid zones + Crystalline Nexus
  assert.ok(sliceRegions.some((r) => r.id === 'nexus' && r.isPocketRealm));
  for (const r of sliceRegions) {
    if (!r.isPocketRealm) {
      assert.ok(Array.isArray(r.fastTravelPos) && r.fastTravelPos.length === 3, `${r.id} needs fastTravelPos`);
    }
  }
  assert.equal(computeWorldMilestones(store.state, { includeAct3: false }).length, 4);

  // Single-device Tutorial voiceover & visual prompts never mix KB+M and Gamepad together
  const tut = new TutorialGuide();
  for (const step of TUTORIAL_STEPS) {
    const kbmVoice = tut.getVoiceLineForStep(step, 'en', 'kbm');
    const padVoice = tut.getVoiceLineForStep(step, 'en', 'gamepad');
    assert.ok(kbmVoice.length > 0 && padVoice.length > 0);
    assert.notEqual(kbmVoice, padVoice, `Step ${step.id} voiceover must differ by device`);
    assert.equal(/\b(Right Stick|Left Stick|Left Trigger|Right Trigger|D-Pad|L3|LB|RB)\b/.test(kbmVoice), false, `KB+M voice leaked gamepad term on ${step.id}: ${kbmVoice}`);
    assert.equal(/\b(Left Click|Right Click|Middle Click|Escape|Space|Shift|WASD)\b/.test(padVoice), false, `Gamepad voice leaked KB+M term on ${step.id}: ${padVoice}`);
  }
});

test('Phase 2: Expanded Level 1 (~337m) & Level 2 (~440m) topology, zero 1v1 aggro overlap, checkpoints & caches', () => {
  // 1. Macro vertical slice spans (~337m L1 + ~440m L2 = ~777m!)
  const level1Span = SANCTUARY_SPAWN_POS.z - LEVEL2_TOPOLOGY.gateZ;
  const level2Span = LEVEL2_TOPOLOGY.gateZ - WORLD_BOUNDS.minZ;
  assert.ok(level1Span >= 320, `Expected Level 1 span >= 320m, got ${level1Span}`);
  assert.ok(level2Span >= 430, `Expected Level 2 span >= 430m, got ${level2Span}`);
  assert.ok(LEVEL1_ENCOUNTER_SPAWNS.length >= 8);
  assert.ok(LEVEL2_ENCOUNTER_SPAWNS.length >= 8);

  // 2. First 3 Level 1 encounters are strictly isolated 1-on-1 duels with ZERO aggro sphere overlap!
  const introSolos = LEVEL1_ENCOUNTER_SPAWNS.slice(0, 3);
  for (let i = 0; i < introSolos.length; i += 1) {
    const a = introSolos[i];
    // Never overlaps Sanctuary Safe Zone
    assert.equal(isInSanctuarySafeZone(a.pos[0], a.pos[1], a.pos[2]), false);
    const distFromSafeMouth = Math.hypot(a.pos[0], a.pos[2] - 14.5);
    assert.ok(distFromSafeMouth > a.aggroRadius + 12, `${a.id} too close to Sanctuary exit`);
    for (let j = i + 1; j < introSolos.length; j += 1) {
      const b = introSolos[j];
      const dist = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
      assert.ok(
        dist > a.aggroRadius + b.aggroRadius,
        `Intro 1v1 aggro overlap between ${a.id} and ${b.id}: dist=${dist.toFixed(1)} <= ${a.aggroRadius + b.aggroRadius}`
      );
    }
  }

  // 3. Mid-Trench Checkpoint grotto sits safely clear of all Level 1 enemy aggro radii
  const mcp = LEVEL1_LANDMARKS.midTrenchCheckpoint;
  for (const sp of LEVEL1_ENCOUNTER_SPAWNS) {
    const d = Math.hypot(sp.pos[0] - mcp.x, sp.pos[2] - mcp.z);
    assert.ok(d > sp.aggroRadius + 10, `${sp.id} aggro encroaches on Mid-Trench Checkpoint (d=${d.toFixed(1)})`);
  }

  // 4. Zone labels along Level 1 winding cave progression read cleanly
  assert.equal(getAtollZoneLabel(34, -0.5, -72, 'fluid'), 'LUMINOUS KELP GORGE');
  assert.equal(getAtollZoneLabel(mcp.x, mcp.y, mcp.z, 'fluid'), 'MID-TRENCH CHECKPOINT');
  assert.equal(getAtollZoneLabel(20, 2.5, -214, 'fluid'), 'THERMAL CANYON');
  assert.equal(getAtollZoneLabel(0, 0, LEVEL1_LANDMARKS.vexKharArenaCenter.z, 'fluid'), 'ABYSSAL CATHEDRAL');

  // 5. All Hidden Resonance Caches & Fast Travel points lie within WORLD_BOUNDS and persist cleanly
  assert.equal(HIDDEN_RESONANCE_CACHES.length, 4);
  for (const c of HIDDEN_RESONANCE_CACHES) {
    assert.ok(c.pos[0] >= WORLD_BOUNDS.minX && c.pos[0] <= WORLD_BOUNDS.maxX);
    assert.ok(c.pos[2] >= WORLD_BOUNDS.minZ && c.pos[2] <= WORLD_BOUNDS.maxZ);
  }
  for (const r of getWorldMapRegions({ includeAct3: false, includeNexus: false })) {
    const [fx, , fz] = r.fastTravelPos;
    assert.ok(fx >= WORLD_BOUNDS.minX && fx <= WORLD_BOUNDS.maxX, `${r.id} fastTravel X out of bounds`);
    assert.ok(fz >= WORLD_BOUNDS.minZ && fz <= WORLD_BOUNDS.maxZ, `${r.id} fastTravel Z out of bounds`);
  }

  // 6. Mid-Trench checkpoint, shortcut & claimed caches persist across save reloads
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });
  store.setCheckpointZone('mid_trench');
  assert.equal(store.markMidTrenchShortcutUnlocked(), true);
  assert.equal(store.claimCache('cache-l1-kelp'), true);
  assert.equal(store.claimCache('cache-l1-kelp'), false); // idempotent
  const reloaded = new ProgressionStore({ storage, saveSlot: 1 });
  assert.equal(reloaded.state.checkpointZone, 'mid_trench');
  assert.equal(reloaded.state.midTrenchShortcutUnlocked, true);
  assert.deepEqual(reloaded.state.claimedCaches, ['cache-l1-kelp']);
});

test('Phase 3: Multi-scene non-clipping Title/Trailer shots cover L1, L2, Bosses & Nexus + opt-in AI telemetry default off', () => {
  assert.equal(DEFAULT_GAME_OPTIONS.showAiTelemetry, false);
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });
  store.updateOptions({ showAiTelemetry: true });
  assert.equal(store.getOptions().showAiTelemetry, true);

  assert.ok(TITLE_CAMERA_SHOTS.length >= 6);
  const totalDur = TITLE_CAMERA_SHOTS.reduce((s, sh) => s + sh.durationSec, 0);
  assert.ok(totalDur >= 40 && totalDur <= 55, `Expected trailer reel 40–55s, got ${totalDur}s`);

  const realms = new Set(TITLE_CAMERA_SHOTS.map((s) => s.realm));
  const palettes = new Set(TITLE_CAMERA_SHOTS.map((s) => s.palette));
  const bosses = new Set(TITLE_CAMERA_SHOTS.map((s) => s.revealBoss).filter(Boolean));
  assert.ok(realms.has('world') && realms.has('nexus'));
  assert.ok(palettes.has('fluid') && palettes.has('zone2') && palettes.has('nexus'));
  assert.ok(bosses.has('vex-khar') && bosses.has('khor-vexis'));

  // Every world camera shot must stay cleanly within WORLD_BOUNDS and above the seabed floor (zero terrain clipping!)
  for (const sh of TITLE_CAMERA_SHOTS) {
    assert.ok(sh.headline && sh.sub && sh.label);
    if (sh.realm !== 'world') continue;
    for (const pt of [sh.from, sh.to]) {
      assert.ok(pt[0] >= WORLD_BOUNDS.minX && pt[0] <= WORLD_BOUNDS.maxX, `${sh.id} X out of bounds`);
      assert.ok(pt[2] >= WORLD_BOUNDS.minZ && pt[2] <= WORLD_BOUNDS.maxZ, `${sh.id} Z out of bounds`);
      const floorY = getZoneFloorY(pt[2]);
      assert.ok(
        pt[1] > floorY + 1.5,
        `${sh.id} camera Y=${pt[1]} clips too close to seabed floorY=${floorY}`
      );
    }
  }
});

test('Phase 4 Playtest Fixes: Level 2 entry checkpoint, Continue lastPos persistence & non-blinding veil camera spacing', () => {
  // 1. Both boss arena entry positions sit >= 10m north of their Resonance Veils so camDist (9.2m) never sits behind the veil!
  const vexClearance = LEVEL1_LANDMARKS.vexKharVeilZ - LEVEL1_LANDMARKS.vexKharEntryPos.z;
  const khorClearance = LEVEL2_TOPOLOGY.khorVexisVeilZ - LEVEL2_TOPOLOGY.khorVexisEntryPos.z;
  assert.ok(vexClearance >= 10.0, `Vex-Khar veil camera clearance too tight: ${vexClearance}m`);
  assert.ok(khorClearance >= 10.5, `Khor-Vexis veil camera clearance too tight: ${khorClearance}m`);

  // 2. Level 2 entry checkpoint exists inside bounds just past Cathedral Rift Gate
  const ecp = LEVEL2_TOPOLOGY.chasmEntryCheckpoint;
  assert.ok(ecp && ecp.z < LEVEL2_TOPOLOGY.gateZ && ecp.z > LEVEL2_TOPOLOGY.chasmCheckpoint.z);

  // 3. chasm_entry checkpoint & exact Continue lastPos persist cleanly across reloads
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });
  store.setCheckpointZone('chasm_entry');
  store.setLastPos({ x: 3.25, y: -12.4, z: -412.8 }, { realm: 'world', yaw: 0.42 });

  const reloaded = new ProgressionStore({ storage, saveSlot: 1 });
  assert.equal(reloaded.state.checkpointZone, 'chasm_entry');
  assert.deepEqual(reloaded.state.lastPos, {
    x: 3.25,
    y: -12.4,
    z: -412.8,
    realm: 'world',
    yaw: 0.42,
  });
});

test('Phase 6: Hybrid Deterministic + Pity-Capped Loot Tables, World Relic Pickups & Expedition Objectives', () => {
  // 1. Deterministic first-kill boss milestone drop (Vex-Khar Relic) + single-claim behavior
  const vexDrop = rollEnemyLootDrop({
    enemyId: 'boss-vex-khar',
    zone: 1,
    isBoss: true,
    claimedMilestones: [],
    pityCount: 0,
  });
  assert.equal(vexDrop.deterministic, true);
  assert.equal(vexDrop.rarity, 'relic');
  assert.equal(vexDrop.milestoneKey, 'milestone-vex-khar');
  assert.equal(vexDrop.item?.catalogId, 'weapon_seismic_cleaver');
  assert.equal(vexDrop.socketCoreId, 'core_kinetic_surge');

  const vexRepeat = rollEnemyLootDrop({
    enemyId: 'boss-vex-khar',
    zone: 1,
    isBoss: true,
    claimedMilestones: ['milestone-vex-khar'],
    pityCount: 0,
    rng: () => 0.1,
  });
  assert.equal(vexRepeat.deterministic, false);
  assert.equal(vexRepeat.isRareOrBetter, true);

  // 2. Bad-luck protection ("pity cap") guarantees Rare+ drop on the 4th consecutive non-rare kill!
  const commonRoll = rollEnemyLootDrop({
    speciesId: 'stalker',
    zone: 1,
    pityCount: 0,
    rng: () => 0.01, // picks first weighted entry (common essence)
  });
  assert.equal(commonRoll.rarity, 'common');
  assert.equal(commonRoll.nextPityCount, 1);
  assert.equal(commonRoll.wasPityTriggered, false);

  const pityRoll = rollEnemyLootDrop({
    speciesId: 'stalker',
    zone: 1,
    pityCount: LOOT_PITY_THRESHOLD - 1,
    rng: () => 0.01,
  });
  assert.equal(pityRoll.wasPityTriggered, true);
  assert.equal(pityRoll.isRareOrBetter, true);
  assert.equal(pityRoll.nextPityCount, 0);

  // 3. Hand-placed World Relic Pickups stay strictly inside bounds & above seabed floor
  assert.equal(WORLD_RELIC_PICKUPS.length, 4);
  for (const r of WORLD_RELIC_PICKUPS) {
    assert.ok(r.pos[0] >= WORLD_BOUNDS.minX && r.pos[0] <= WORLD_BOUNDS.maxX);
    assert.ok(r.pos[2] >= WORLD_BOUNDS.minZ && r.pos[2] <= WORLD_BOUNDS.maxZ);
    assert.ok(r.pos[1] > getZoneFloorY(r.pos[2]), `${r.id} sits below seabed floor`);
  }

  // 4. ProgressionStore persists claimedRelics, lootStats, showObjectivePin (default false) & objective rewards
  assert.equal(DEFAULT_GAME_OPTIONS.showObjectivePin, false);
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });
  for (const r of WORLD_RELIC_PICKUPS) {
    assert.equal(store.claimWorldRelic(r.id), true);
  }
  assert.equal(store.claimWorldRelic(WORLD_RELIC_PICKUPS[0].id), false); // idempotent
  store.recordLootRoll({ nextPityCount: 0, isRareOrBetter: true, wasPityTriggered: true });

  const eval1 = evaluateObjectives(store.state, { codexMastered: 5, xenoglossRank: 2 });
  assert.equal(eval1.primary[0].status, 'active');
  const relicDir = eval1.optional.find((o) => o.id === 'obj-opt-relics');
  assert.equal(relicDir.claimable, true);

  const beforeShards = store.state.shards;
  assert.equal(
    store.claimObjectiveReward('obj-opt-relics', {
      shards: relicDir.rewardShards,
      socketCoreId: relicDir.rewardCoreId,
    }),
    true
  );
  assert.equal(store.state.shards, beforeShards + relicDir.rewardShards);
  assert.ok(store.state.rpg.socketCores.includes('core_kinetic_surge'));

  const reloaded = new ProgressionStore({ storage, saveSlot: 1 });
  assert.equal(reloaded.state.claimedRelics.length, 4);
  assert.equal(reloaded.state.lootStats.worldPickups, 4);
  assert.equal(reloaded.state.lootStats.pityTriggers, 1);
  const eval2 = evaluateObjectives(reloaded.state, { codexMastered: 5, xenoglossRank: 2 });
  assert.equal(eval2.optional.find((o) => o.id === 'obj-opt-relics').claimed, true);
});

test('Phase 7: Markov Pity-Cap Loot EV math & Zero-PII JSON/CSV Gameplay Telemetry Export', () => {
  // 1. Pity-adjusted Rare+ EV is strictly higher than base Rare+ probability for both zones
  const ev1 = computeLootTableExpectedRareRate(1);
  const ev2 = computeLootTableExpectedRareRate(2);
  assert.ok(ev1.baseRarePct > 40 && ev1.baseRarePct < 60);
  assert.ok(ev1.pityAdjustedRarePct > ev1.baseRarePct);
  assert.ok(ev2.pityAdjustedRarePct > ev2.baseRarePct);
  assert.ok(ev2.pityAdjustedRarePct > ev1.pityAdjustedRarePct);

  // 2. Structured zero-PII JSON report & RFC-4180 CSV flattening
  const report = buildTelemetryExportReport({
    sessionStats: { parries: 9, parryAttempts: 12, dodges: 14, kills: 16, bossKills: 2 },
    progressionState: {
      currentDepth: 1,
      shards: 1420,
      vexKharDefeated: true,
      khorVexisDefeated: true,
      lootPityCount: 1,
      lootStats: { totalRolls: 10, rareDrops: 6, pityTriggers: 1, worldPickups: 3 },
      claimedCaches: ['cache-l1-kelp', 'cache-l1-canyon'],
      claimedMilestones: ['milestone-vex-khar', 'milestone-khor-vexis'],
    },
    codexStats: { discovered: 12, mastered: 9, total: 12 },
    objectivesSummary: { completedCount: 8, totalCount: 10 },
    kafkaEvents: 47,
    rollingDps: 84,
    parryRate: 75,
  });

  assert.equal(report.schemaVersion, 'silicate-underfluid-telemetry-v1.0');
  assert.equal(report.economyAndLoot.actualRareRatePct, 60);
  assert.equal(report.economyAndLoot.pityTriggers, 1);
  assert.equal(report.economyAndLoot.worldRelicsRecovered, 3);
  assert.equal(report.streamingPipeline.kafkaDemoEventsRecorded, 47);

  const csv = telemetryReportToCsv(report);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'category,metric,value');
  assert.ok(lines.some((l) => l === 'economyAndLoot,actualRareRatePct,60'));
  assert.ok(lines.some((l) => l === 'streamingPipeline,kafkaDemoEventsRecorded,47'));
});

test('Phase 8A: Level 1 Winding Cave Dungeon Graph (containment, key-gated pathfinding, secret loop & cyclic traps)', () => {
  // 1. Before unlocking Harmonic Gate, Sanctuary can reach Sunken Keystone Vault (to fetch key),
  //    but CANNOT reach Abyssal Cathedral!
  const toKey = findDungeonChamberPath('l1-sanctuary-bowl', 'l1-keystone-vault', LEVEL1_DUNGEON_GRAPH, {
    unlockedGates: [],
    brokenSecrets: [],
  });
  assert.ok(Array.isArray(toKey) && toKey.length === 4, `Expected 4-chamber path to Keystone Vault, got ${toKey}`);

  const blockedToBoss = findDungeonChamberPath('l1-sanctuary-bowl', 'l1-cathedral', LEVEL1_DUNGEON_GRAPH, {
    unlockedGates: [],
    brokenSecrets: [],
  });
  assert.equal(blockedToBoss, null, 'Cathedral must stay sealed until Harmonic Piezo Gate is unlocked');

  // 2. Once Harmonic Piezo Gate is unlocked, a valid winding path connects Sanctuary -> Abyssal Cathedral
  const openToBoss = findDungeonChamberPath('l1-sanctuary-bowl', 'l1-cathedral', LEVEL1_DUNGEON_GRAPH, {
    unlockedGates: ['gate-l1-harmonic'],
    brokenSecrets: [],
  });
  assert.ok(Array.isArray(openToBoss) && openToBoss.includes('l1-mid-hub') && openToBoss.includes('l1-thermal-cavern'));

  // 3. Breaking the Cracked Quartz Seam reveals a direct 2-hop loop from Sunken Keystone Vault -> Sanctuary!
  const secretLoop = findDungeonChamberPath('l1-keystone-vault', 'l1-sanctuary-bowl', LEVEL1_DUNGEON_GRAPH, {
    unlockedGates: [],
    brokenSecrets: ['secret-l1-sanctuary-wall'],
  });
  assert.deepEqual(secretLoop, ['l1-keystone-vault', 'l1-sanctuary-bowl']);

  // 4. Every Level 1 enemy, key, cache, relic & midpoint lies strictly inside the cave containment union!
  const checkInside = (pos, label) => {
    const res = clampPointToDungeon(
      { x: pos[0], y: pos[1], z: pos[2] },
      LEVEL1_DUNGEON_GRAPH,
      { margin: 0.5, unlockedGates: ['gate-l1-harmonic'], brokenSecrets: ['secret-l1-sanctuary-wall'] }
    );
    assert.equal(res.inside, true, `${label} at [${pos.join(',')}] lies outside Level 1 Cave Graph!`);
  };
  for (const sp of LEVEL1_ENCOUNTER_SPAWNS) checkInside(sp.pos, `enemy ${sp.id}`);
  for (const k of LEVEL1_DUNGEON_GRAPH.keys) checkInside(k.pos, `key ${k.id}`);
  for (const c of HIDDEN_RESONANCE_CACHES.filter((x) => x.zone === 1)) checkInside(c.pos, `cache ${c.id}`);
  for (const r of WORLD_RELIC_PICKUPS.filter((x) => x.zone === 1)) checkInside(r.pos, `relic ${r.id}`);

  // 5. Out-of-bounds rock position clamps smoothly back inside the cave
  const outside = clampPointToDungeon({ x: 92, y: 0, z: -150 }, LEVEL1_DUNGEON_GRAPH);
  assert.equal(outside.inside, false);
  assert.ok(Math.hypot(outside.x - 92, outside.z + 150) > 10);

  // 6. Locked gate physically blocks crossing; unlocked gate allows clean passage
  const gate = LEVEL1_DUNGEON_GRAPH.gates[0];
  const probe = { x: gate.pos[0], y: gate.pos[1], z: gate.pos[2] };
  const blocked = resolveDungeonBarriers(probe, { x: 0, y: 0, z: -5 }, LEVEL1_DUNGEON_GRAPH, {
    unlockedGates: [],
  });
  assert.equal(blocked?.id, gate.id);
  const passThrough = resolveDungeonBarriers(
    { x: gate.pos[0], y: gate.pos[1], z: gate.pos[2] },
    { x: 0, y: 0, z: -5 },
    LEVEL1_DUNGEON_GRAPH,
    { unlockedGates: [gate.id] }
  );
  assert.equal(passThrough, null);

  // 7. Traps cycle cleanly through warn -> active -> idle
  const tr = LEVEL1_DUNGEON_GRAPH.traps[0];
  assert.equal(sampleTrapState(tr, -tr.phaseOffset + 0.2).phase, 'warn');
  assert.equal(sampleTrapState(tr, -tr.phaseOffset + tr.warnSec + 0.2).dangerous, true);
  assert.equal(sampleTrapState(tr, -tr.phaseOffset + tr.warnSec + tr.activeSec + 0.2).phase, 'idle');

  // 8. ProgressionStore persists collectedKeys, unlockedGates & brokenSecrets cleanly across save reloads
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });
  assert.equal(store.collectDungeonKey('key-l1-harmonic'), true);
  assert.equal(store.unlockDungeonGate('gate-l1-harmonic'), true);
  assert.equal(store.breakSecretWall('secret-l1-sanctuary-wall'), true);
  const reloaded = new ProgressionStore({ storage, saveSlot: 1 });
  assert.deepEqual(reloaded.state.collectedKeys, ['key-l1-harmonic']);
  assert.deepEqual(reloaded.state.unlockedGates, ['gate-l1-harmonic']);
  assert.deepEqual(reloaded.state.brokenSecrets, ['secret-l1-sanctuary-wall']);
});

test('Phase 8B + 8C: Level 2 Deep Abyssal Cave Labyrinth (2-Pylon Gate, Secret Flank, Containment & BFS Waypoint Routes)', () => {
  // 1. Before activating Twin-Fault Pylons, Chasm Entry reaches BOTH West Gallery (Pylon I) & East Sunken Pit (Pylon II),
  //    but CANNOT pass the Twin-Fault Resonance Gate to Arbitral Sanctum!
  const toWest = findDungeonChamberPath('l2-chasm-entry', 'l2-sniper-gallery', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: [],
    brokenSecrets: [],
  });
  const toEast = findDungeonChamberPath('l2-chasm-entry', 'l2-sunken-pit', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: [],
    brokenSecrets: [],
  });
  assert.ok(Array.isArray(toWest) && toWest.includes('l2-twin-crossroads'));
  assert.ok(Array.isArray(toEast) && toEast.includes('l2-twin-crossroads'));

  const blockedBoss = findDungeonChamberPath('l2-chasm-entry', 'l2-arbitral-sanctum', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: [],
    brokenSecrets: [],
  });
  assert.equal(blockedBoss, null, 'Arbitral Sanctum must remain sealed until Twin-Fault Resonance Gate is unlocked');

  // 2. Multi-pylon gate requirement evaluator requires BOTH West & East Resonance Pylons
  const l2Gate = LEVEL2_DUNGEON_GRAPH.gates[0];
  assert.equal(isGateRequirementMet(l2Gate, { activatedPylons: [] }), false);
  assert.equal(isGateRequirementMet(l2Gate, { activatedPylons: ['pylon-l2-west'] }), false);
  assert.equal(
    isGateRequirementMet(l2Gate, { activatedPylons: ['pylon-l2-west', 'pylon-l2-east'] }),
    true
  );

  // 3. Once unlocked, BFS builds full chamber path AND ordered 3D tunnel waypoints from Entry -> Arbitral Sanctum
  const fullPath = findDungeonChamberPath('l2-chasm-entry', 'l2-arbitral-sanctum', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: ['gate-l2-twin-resonance'],
    brokenSecrets: [],
  });
  assert.ok(Array.isArray(fullPath) && fullPath.includes('l2-abyssal-basin') && fullPath.includes('l2-chasm-rest'));

  const waypoints = buildDungeonWaypointRoute('l2-chasm-entry', 'l2-arbitral-sanctum', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: ['gate-l2-twin-resonance'],
    brokenSecrets: [],
  });
  assert.ok(Array.isArray(waypoints) && waypoints.length >= 15, 'Expected rich 3D curve waypoints for BFS bot');

  // 4. Breaking Cracked Obsidian Seam opens the hidden West Overlook Vault flank from Chasm Rest -> Gatekeeper Vault!
  const flankBlocked = findDungeonChamberPath('l2-chasm-rest', 'l2-obsidian-shortcut', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: ['gate-l2-twin-resonance'],
    brokenSecrets: [],
  });
  // Before breaking wall, reaching Obsidian Overlook requires going all the way around via Colonnade + Antechamber (4 chambers)
  assert.ok(Array.isArray(flankBlocked) && flankBlocked.length === 4);
  const flankOpen = findDungeonChamberPath('l2-chasm-rest', 'l2-obsidian-shortcut', LEVEL2_DUNGEON_GRAPH, {
    unlockedGates: ['gate-l2-twin-resonance'],
    brokenSecrets: ['secret-l2-obsidian-wall'],
  });
  assert.deepEqual(flankOpen, ['l2-chasm-rest', 'l2-obsidian-shortcut']);

  // 5. Every Level 2 enemy, pylon, cache, relic, checkpoint & Title/Trailer camera shot lies inside its cave graph!
  const checkL2Inside = (pos, label) => {
    const res = clampPointToDungeon(
      { x: pos[0], y: pos[1], z: pos[2] },
      LEVEL2_DUNGEON_GRAPH,
      {
        margin: 0.4,
        maxSkylightY: 4.5,
        unlockedGates: ['gate-l2-twin-resonance'],
        brokenSecrets: ['secret-l2-obsidian-wall'],
      }
    );
    assert.equal(res.inside, true, `${label} at [${pos.join(',')}] lies outside Level 2 Cave Graph!`);
  };
  for (const sp of LEVEL2_ENCOUNTER_SPAWNS) checkL2Inside(sp.pos, `L2 enemy ${sp.id}`);
  for (const py of LEVEL2_DUNGEON_GRAPH.pylons) checkL2Inside(py.pos, `L2 pylon ${py.id}`);
  for (const c of HIDDEN_RESONANCE_CACHES.filter((x) => x.zone === 2)) checkL2Inside(c.pos, `L2 cache ${c.id}`);
  for (const r of WORLD_RELIC_PICKUPS.filter((x) => x.zone === 2)) checkL2Inside(r.pos, `L2 relic ${r.id}`);
  checkL2Inside(
    [LEVEL2_TOPOLOGY.chasmEntryCheckpoint.x, LEVEL2_TOPOLOGY.chasmEntryCheckpoint.y + 1.5, LEVEL2_TOPOLOGY.chasmEntryCheckpoint.z],
    'L2 entry checkpoint'
  );
  checkL2Inside(
    [LEVEL2_TOPOLOGY.chasmCheckpoint.x, LEVEL2_TOPOLOGY.chasmCheckpoint.y, LEVEL2_TOPOLOGY.chasmCheckpoint.z],
    'L2 rest checkpoint'
  );
  checkL2Inside(
    [LEVEL2_TOPOLOGY.chasmShortcut.x, LEVEL2_TOPOLOGY.chasmShortcut.y, LEVEL2_TOPOLOGY.chasmShortcut.z],
    'L2 shortcut'
  );

  // Verify Title/Trailer camera endpoints for World shots sit cleanly inside Level 1 / Level 2 caves!
  for (const shot of TITLE_CAMERA_SHOTS.filter((s) => s.realm === 'world')) {
    const graph = shot.palette === 'zone2' ? LEVEL2_DUNGEON_GRAPH : LEVEL1_DUNGEON_GRAPH;
    const opts = {
      margin: 0.35,
      maxSkylightY: graph.zone === 2 ? 4.5 : 13.0,
      unlockedGates: ['gate-l1-harmonic', 'gate-l2-twin-resonance'],
      brokenSecrets: ['secret-l1-sanctuary-wall', 'secret-l2-obsidian-wall'],
    };
    assert.equal(
      clampPointToDungeon({ x: shot.from[0], y: shot.from[1], z: shot.from[2] }, graph, opts).inside,
      true,
      `Title shot ${shot.id} 'from' outside cave!`
    );
    assert.equal(
      clampPointToDungeon({ x: shot.to[0], y: shot.to[1], z: shot.to[2] }, graph, opts).inside,
      true,
      `Title shot ${shot.id} 'to' outside cave!`
    );
  }

  // 6. ProgressionStore persists activatedPylons across save reloads
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 2 });
  assert.equal(store.activateDungeonPylon('pylon-l2-west'), true);
  assert.equal(store.activateDungeonPylon('pylon-l2-east'), true);
  assert.equal(store.activateDungeonPylon('pylon-l2-west'), false); // idempotent
  const reloaded = new ProgressionStore({ storage, saveSlot: 2 });
  assert.deepEqual(reloaded.state.activatedPylons, ['pylon-l2-west', 'pylon-l2-east']);
});
