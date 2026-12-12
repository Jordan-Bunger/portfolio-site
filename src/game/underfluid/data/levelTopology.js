/**
 * levelTopology.js — Pure-JS Declarative Vertical Slice World Topology Manifest
 *
 * Single source of truth for the expanded 15–20 minute Vertical Slice:
 *  - Level 1: ~337m Sunlit Underfluid Gauntlet (z: +25.5 -> -312.0)
 *      1A Sanctuary Tunnel (Safe) -> 1B Attunement Shallows (1v1 Stalker)
 *      -> 1C Luminous Kelp Gorge (1v1 Elevated Weaver, 1v1 Geode + Cache)
 *      -> 1D Mid-Trench Checkpoint Grotto + Droste Loop-Back Shortcut
 *      -> 1E Thermal Canyon Ridge (2v1 Skirmishes, Cache, Basalt Sentinel Miniboss)
 *      -> 1F Abyssal Cathedral (Resonance Veil -> Vex-Khar -> Rift Gate)
 *  - Level 2: ~440m Expanded Fracture Chasm (z: -312.0 -> -752.0)
 *      2A Upper Fault Gorge S-Curve (1v1 Reaper, 1v1 Void Lance, Alcove Cache)
 *      2B Pressurized Abyssal Drop (Vertical Crossfire, Solo Juggernaut)
 *      2C Chasm Rest Checkpoint Grotto + Droste Shortcut
 *      2D Arbitral Gauntlet Bridge (Vanguard Duo, Cache, Sanctum Gatekeepers)
 *      2E The Arbitral Sanctum (Resonance Veil -> Khor-Vexis)
 *
 * Zero Three.js dependencies so unit tests can assert level span, zero spawn
 * aggro-overlap, checkpoint connectivity, and fast-travel bounds deterministically.
 */

export const LEVEL1_LANDMARKS = Object.freeze({
  sanctuaryMonolith: { x: 4.5, y: -2.6, z: 6.0, name: 'SANCTUARY MONOLITH' },
  drosteEntry: { x: -10.5, y: -2.0, z: -8.0 },
  drosteExit: { x: 4.0, y: 7.2, z: -12.0 },
  kelpGorgeEntry: { x: 34.0, y: -0.5, z: -72.0, name: 'KELP FORK CAVERN' },
  midTrenchCheckpoint: { x: -26.0, y: -3.0, z: -138.0, name: 'MID-TRENCH MONOLITH' },
  midTrenchShortcut: { x: -35.5, y: -3.0, z: -136.0, name: 'DROSTE SHORTCUT TO SANCTUARY' },
  elevatedSanctuary: { x: 0.0, y: 4.2, z: -256.0, radius: 8.2, name: 'ELEVATED SENTINEL VAULT' },
  vexKharVeilZ: -268.5,
  vexKharVeilStopZ: -267.4,
  vexKharArenaCenter: { x: 0.0, y: -1.5, z: -288.0, radius: 19.0, name: 'ABYSSAL CATHEDRAL' },
  vexKharHome: { x: 0.0, y: 1.5, z: -290.0 },
  vexKharEntryPos: { x: 0.0, y: 0.5, z: -279.0 },
  conduitFracturePos: { x: 0.0, y: -0.4, z: -288.0 },
  cathedralSpirePos: { x: 0.0, y: 12.0, z: -296.0 },
});

export const LEVEL2_TOPOLOGY = Object.freeze({
  gateZ: -312.0,
  rampStartZ: -316.0,
  rampEndZ: -528.0,
  chasmEntrance: { x: 0.0, y: -3.5, z: -322.0, name: 'FRACTURE CHASM ENTRY' },
  chasmEntryCheckpoint: { x: 5.2, y: -7.4, z: -324.0, name: 'CHASM ENTRY MONOLITH' },
  chasmCheckpoint: { x: 0.0, y: -18.5, z: -562.0, name: 'CHASM REST MONOLITH' },
  chasmShortcut: { x: -9.0, y: -18.5, z: -562.0, name: 'DROSTE SHORTCUT TO SANCTUARY' },
  khorVexisVeilZ: -707.5,
  khorVexisVeilStopZ: -706.2,
  khorVexisEntryPos: { x: 0.0, y: -18.5, z: -719.0 },
  arbitralSanctum: { x: 0.0, y: -16.5, z: -730.0, radius: 22.0, name: 'THE ARBITRAL SANCTUM' },
});

/**
 * Curated Level 1 corridor segments tracing a gentle organic curve north from
 * Attunement Shallows (z = +16) to Abyssal Cathedral (z = -288).
 */
export const LEVEL1_CORRIDOR_SEGMENTS = Object.freeze([
  { z: 6, x: 0, width: 42, kind: 'shallows' },
  { z: -22, x: -2, width: 34, kind: 'shallows' },
  { z: -50, x: -3.5, width: 22, kind: 'kelp_gorge' },
  { z: -74, x: 4.5, width: 24, kind: 'kelp_gorge' },
  { z: -98, x: 5.5, width: 26, kind: 'kelp_gorge' },
  { z: -120, x: -3.0, width: 24, kind: 'kelp_gorge' },
  { z: -148, x: 0, width: 30, kind: 'mid_grotto' },
  { z: -184, x: 2.0, width: 28, kind: 'thermal_canyon' },
  { z: -214, x: -2.5, width: 30, kind: 'thermal_canyon' },
  { z: -244, x: 0, width: 32, kind: 'thermal_canyon' },
  { z: -264, x: 0, width: 22, kind: 'cathedral_approach' },
]);

/**
 * Curated Level 2 S-curve descending segments (z = -314 -> -570) + Arbitral Bridge (z = -584 -> -706).
 */
export const LEVEL2_GORGE_SEGMENTS = Object.freeze([
  { z: -326, x: 0.0, width: 16, kind: 'upper_gorge' },
  { z: -348, x: 7.5, width: 18, kind: 'upper_gorge' },
  { z: -372, x: 9.0, width: 16, kind: 'upper_gorge' },
  { z: -396, x: -6.5, width: 17, kind: 'upper_gorge' },
  { z: -422, x: -4.0, width: 22, kind: 'alcove_pocket' },
  { z: -448, x: 4.5, width: 18, kind: 'abyssal_drop' },
  { z: -474, x: 6.5, width: 20, kind: 'abyssal_drop' },
  { z: -500, x: -5.0, width: 22, kind: 'abyssal_drop' },
  { z: -526, x: 0.0, width: 24, kind: 'juggernaut_basin' },
  { z: -562, x: 0.0, width: 28, kind: 'chasm_rest' },
]);

/**
 * Level 1 Encounter Roster — Escalates from 3 strictly isolated 1-on-1 archetype
 * duels -> quiet Mid-Trench Checkpoint -> two controlled 2-enemy skirmishes -> Basalt Sentinel Miniboss.
 */
export const LEVEL1_ENCOUNTER_SPAWNS = Object.freeze([
  // 1B: Solo Shard Stalker patrolling the curving East cave entrance (isolated introductory melee duel!)
  { id: 'stalker-1', type: 'stalker', pos: [13.5, -1.6, -24.0], aggroRadius: 14.0, encounterGroup: '1b-solo-stalker' },
  // 1C: Solo Prism Weaver perched inside East Kelp Fork Cavern (isolated ranged-parry duel)
  { id: 'weaver-1', type: 'weaver', pos: [38.5, 3.2, -74.0], aggroRadius: 18.0, encounterGroup: '1c-solo-weaver' },
  // 1D: Solo Magma Geode guarding the Harmonic Keystone inside West Sunken Keystone Vault!
  { id: 'geode-1', type: 'geode', pos: [-63.0, -5.8, -96.0], aggroRadius: 14.0, encounterGroup: '1c-solo-geode' },
  // 1E: Controlled 2-enemy skirmish inside Thermal Canyon Vault (beyond the Harmonic Piezo Gate!)
  { id: 'stalker-2', type: 'stalker', pos: [14.5, -0.6, -207.0], aggroRadius: 14.5, encounterGroup: '1e-canyon-duo-a' },
  { id: 'geode-2', type: 'geode', pos: [25.5, -2.2, -217.0], aggroRadius: 14.0, encounterGroup: '1e-canyon-duo-a' },
  // 1E: Controlled 2-enemy vertical skirmish guarding the North-West Approach & Quartz Pocket
  { id: 'stalker-3', type: 'stalker', pos: [10.0, 2.0, -234.0], aggroRadius: 14.0, encounterGroup: '1e-canyon-duo-b' },
  { id: 'weaver-2', type: 'weaver', pos: [22.0, 6.2, -220.0], aggroRadius: 18.0, encounterGroup: '1e-canyon-duo-b' },
  // 1E: Elevated Sentinel Vault Miniboss (Basalt Sentinel guarding the Cathedral approach)
  { id: 'sentinel-1', type: 'sentinel', pos: [0.0, 6.8, -256.0], aggroRadius: 16.5, encounterGroup: '1e-miniboss' },
]);

/**
 * Level 2 Encounter Roster — Spread across the winding 11-chamber Fracture Chasm Cave Labyrinth:
 * Entry Bend -> Twin-Fault Crossroads -> West Sniper Gallery (Pylon I) & East Deep Sunken Pit (Pylon II)
 * -> Pressurized Abyssal Basin -> Chasm Rest Vault -> Arbitral Colonnade -> Gatekeeper Vault -> Sanctum!
 */
export const LEVEL2_ENCOUNTER_SPAWNS = Object.freeze([
  // 2A: Solo Abyssal Reaper patrolling the curving East-North descent into Twin-Fault Crossroads
  { id: 'z2-reaper-1', codexId: 'enemy-abyssal-reaper', name: 'Abyssal Reaper', archetype: 'reaper', pos: [18.0, -7.8, -368.0], baseHp: 140, baseDamage: 32, shardReward: 150, encounterGroup: '2a-solo-reaper' },
  // 2A: Solo Void Spire Lance guarding Resonance Pylon I in West Upper Sniper Gallery
  { id: 'z2-lance-1', codexId: 'enemy-void-lance', name: 'Void Spire Lance', archetype: 'lance', pos: [-34.0, -7.2, -418.0], baseHp: 115, baseDamage: 28, shardReward: 145, encounterGroup: '2a-solo-lance' },
  // 2A: Solo Abyssal Reaper guarding Resonance Pylon II in East Deep Sunken Pit
  { id: 'z2-reaper-2', codexId: 'enemy-abyssal-reaper', name: 'Abyssal Reaper', archetype: 'reaper', pos: [58.0, -20.5, -456.0], baseHp: 150, baseDamage: 34, shardReward: 165, encounterGroup: '2a-alcove-reaper' },
  // 2B: Vertical Pressurized Abyssal Basin crossfire (high sniper + low reaper beyond the 2-Pylon Gate!)
  { id: 'z2-lance-2', codexId: 'enemy-void-lance', name: 'Void Spire Lance', archetype: 'lance', pos: [22.0, -12.5, -490.0], baseHp: 120, baseDamage: 29, shardReward: 155, encounterGroup: '2b-drop-crossfire' },
  { id: 'z2-reaper-3', codexId: 'enemy-abyssal-reaper', name: 'Abyssal Reaper', archetype: 'reaper', pos: [4.5, -20.8, -498.0], baseHp: 155, baseDamage: 35, shardReward: 170, encounterGroup: '2b-drop-crossfire' },
  // 2B: Solo Fracture Juggernaut guarding the deep tunnel throat before Chasm Rest Sanctuary
  { id: 'z2-juggernaut-1', codexId: 'enemy-fracture-juggernaut', name: 'Fracture Juggernaut', archetype: 'juggernaut', pos: [3.0, -21.0, -532.0], baseHp: 245, baseDamage: 42, shardReward: 240, hitRadius: 2.2, encounterGroup: '2b-solo-juggernaut' },
  // 2D: Arbitral Colonnade Cavern Vanguard (East sweeping cavern)
  { id: 'z2-reaper-4', codexId: 'enemy-abyssal-reaper', name: 'Abyssal Reaper', archetype: 'reaper', pos: [22.0, -21.0, -622.0], baseHp: 160, baseDamage: 36, shardReward: 175, encounterGroup: '2d-bridge-vanguard' },
  { id: 'z2-lance-3', codexId: 'enemy-void-lance', name: 'Void Spire Lance', archetype: 'lance', pos: [34.0, -16.2, -634.0], baseHp: 130, baseDamage: 31, shardReward: 160, encounterGroup: '2d-bridge-vanguard' },
  // 2D: Arbitral Gatekeeper Vault (Juggernaut + Sniper right before Khor-Vexis's Resonance Veil)
  { id: 'z2-juggernaut-2', codexId: 'enemy-fracture-juggernaut', name: 'Fracture Juggernaut', archetype: 'juggernaut', pos: [0.0, -21.2, -682.0], baseHp: 265, baseDamage: 44, shardReward: 260, hitRadius: 2.2, encounterGroup: '2d-gatekeepers' },
  { id: 'z2-lance-4', codexId: 'enemy-void-lance', name: 'Void Spire Lance', archetype: 'lance', pos: [7.5, -15.5, -692.0], baseHp: 135, baseDamage: 32, shardReward: 165, encounterGroup: '2d-gatekeepers' },
]);

/**
 * Optional Hidden Resonance Caches rewarding curiosity & off-axis 3D exploration.
 */
export const HIDDEN_RESONANCE_CACHES = Object.freeze([
  { id: 'cache-l1-kelp', zone: 1, name: 'SUNLIGHT GROTTO CACHE', pos: [70.5, 5.4, -99.5], shards: 180 },
  { id: 'cache-l1-canyon', zone: 1, name: 'THERMAL VAULT CACHE', pos: [11.5, 6.8, -220.0], shards: 220 },
  { id: 'cache-l2-gorge', zone: 2, name: 'SUNKEN PIT CACHE', pos: [69.0, -15.5, -445.0], shards: 280 },
  { id: 'cache-l2-bridge', zone: 2, name: 'OBSIDIAN OVERLOOK CACHE', pos: [-28.0, -19.5, -638.0], shards: 340 },
]);

/**
 * Hand-Placed World Relic Pickups — Gleaming off-axis Gear, Socket Core & Catalyst discoveries
 * rewarding vertical 6-DOF exploration across Level 1 and Level 2!
 */
export const WORLD_RELIC_PICKUPS = Object.freeze([
  {
    id: 'relic-l1-kelp-arch',
    zone: 1,
    rarity: 'rare',
    rarityHex: 0x38bdf8,
    rarityColor: '#38bdf8',
    name: 'SUNKEN HYDRO-LENS RELIC',
    pos: [63.5, 5.0, -93.5],
    socketCoreId: 'core_hydro_lens',
    catalystKey: 'abyssal_pearl',
    catalystAmt: 1,
    essenceKey: 'hydro',
    essenceAmt: 30,
    shards: 90,
  },
  {
    id: 'relic-l1-thermal-spire',
    zone: 1,
    rarity: 'rare',
    rarityHex: 0x38bdf8,
    rarityColor: '#38bdf8',
    name: 'ABYSSAL QUARTZ SHELL CACHE',
    pos: [50.0, 4.4, -214.0],
    itemId: 'hull_abyssal_aegis',
    catalystKey: 'abyssal_pearl',
    catalystAmt: 1,
    essenceKey: 'hydro',
    essenceAmt: 25,
    shards: 110,
  },
  {
    id: 'relic-l2-drop-vault',
    zone: 2,
    rarity: 'relic',
    rarityHex: 0xc084fc,
    rarityColor: '#c084fc',
    name: 'TEMPEST ARC SYMBIONT RELIC',
    pos: [-65.0, -5.5, -451.0],
    itemId: 'weapon_tempest_lance',
    catalystKey: 'caldera_shard',
    catalystAmt: 1,
    essenceKey: 'lithic',
    essenceAmt: 35,
    shards: 160,
  },
  {
    id: 'relic-l2-bridge-pylon',
    zone: 2,
    rarity: 'relic',
    rarityHex: 0xc084fc,
    rarityColor: '#c084fc',
    name: 'AERO-VECTORED THRUSTER RELIC',
    pos: [38.5, -19.5, -618.0],
    itemId: 'prop_aero_vectored',
    socketCoreId: 'core_aegis_link',
    catalystKey: 'tempest_crystal',
    catalystAmt: 1,
    essenceKey: 'aero',
    essenceAmt: 40,
    shards: 190,
  },
]);

/**
 * Curated Non-Clipping Multi-Scene Title Screen & Trailer Camera Shots.
 * Covers Level 1, Level 2, both Boss Sanctums, and The Crystalline Nexus.
 * Update this list whenever new levels, biomes, or bosses are added!
 */
export const TITLE_CAMERA_SHOTS = Object.freeze([
  {
    id: 'vista-l1-shallows',
    label: 'LEVEL 1 · ATTUNEMENT SHALLOWS',
    headline: 'SILICATE // UNDERFLUID',
    sub: '6-DOF ABYSSAL PIEZO-SOULS VERTICAL SLICE',
    realm: 'world',
    palette: 'fluid',
    durationSec: 7.5,
    from: [-7.5, 2.8, 12.0],
    to: [5.5, 3.6, -12.0],
    lookFrom: [1.5, -1.0, -16.0],
    lookTo: [-1.0, -0.5, -48.0],
  },
  {
    id: 'vista-l1-kelp',
    label: 'LEVEL 1 · KELP FORK CAVERN',
    headline: 'WINDING UNDERWATER CAVES & PUZZLES',
    sub: 'BRANCHING GROTTOES · KEY GATES · SECRET CRYSTAL WALLS',
    realm: 'world',
    palette: 'fluid',
    durationSec: 7.0,
    from: [26.0, 2.2, -64.0],
    to: [42.0, 3.8, -78.0],
    lookFrom: [34.0, 0.5, -74.0],
    lookTo: [56.0, 3.8, -90.0],
  },
  {
    id: 'vista-l1-cathedral',
    label: 'LEVEL 1 · ABYSSAL CATHEDRAL',
    headline: 'VEX-KHAR · THE PIEZO-CONDUIT',
    sub: 'BREACH THE RESONANCE VEIL · SHATTER THE SOVEREIGN',
    realm: 'world',
    palette: 'fluid',
    durationSec: 7.5,
    revealBoss: 'vex-khar',
    from: [-9.0, 2.0, -264.0],
    to: [9.0, 4.8, -274.0],
    lookFrom: [0.0, 1.5, -290.0],
    lookTo: [0.0, 2.8, -290.0],
  },
  {
    id: 'vista-l2-chasm',
    label: 'LEVEL 2 · TWIN-FAULT CROSSROADS',
    headline: 'DESCEND INTO THE ABYSSAL LABYRINTH',
    sub: 'TWO-PYLON RESONANCE GATES · DEEP OBSIDIAN CAVERNS',
    realm: 'world',
    palette: 'zone2',
    durationSec: 7.5,
    from: [16.0, -5.8, -398.0],
    to: [30.0, -10.5, -416.0],
    lookFrom: [22.0, -11.0, -424.0],
    lookTo: [18.0, -12.5, -432.0],
  },
  {
    id: 'vista-l2-sanctum',
    label: 'LEVEL 2 · THE ARBITRAL SANCTUM',
    headline: 'KHOR-VEXIS · THE ABYSSAL ARBITER',
    sub: 'THREE-PHASE DUEL · BFS DUNGEON-CRAWLING AI',
    realm: 'world',
    palette: 'zone2',
    durationSec: 8.0,
    revealBoss: 'khor-vexis',
    from: [-7.5, -15.5, -714.0],
    to: [8.5, -14.0, -718.0],
    lookFrom: [0.0, -16.5, -730.0],
    lookTo: [0.0, -15.5, -730.0],
  },
  {
    id: 'vista-nexus',
    label: 'POCKET REALM · THE CRYSTALLINE NEXUS',
    headline: 'EVOLVE YOUR SILICATE LATTICE',
    sub: '3D HYPERGRAPH SKILL TREE · PLAYABLE NOW IN BROWSER',
    realm: 'nexus',
    palette: 'nexus',
    durationSec: 7.5,
    from: [-11.0, 3.8, 12.5],
    to: [11.0, 5.2, 10.0],
    lookFrom: [0.0, 1.2, -2.0],
    lookTo: [0.0, 1.8, -4.0],
  },
]);
