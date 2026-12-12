/**
 * codexCatalog.js — Pure-JS Progressive Field Codex (Encyclopedia) Registry
 *
 * Covers 15 entries across 4 categories:
 *  - player  (1): Silicate Organism Chassis
 *  - drones  (3): Bulwark-01, Striker-02, Siphon-03
 *  - enemies (9): 4 Underfluid Lithics + 5 Tri-Biome Stronghold Guardians
 *  - bosses  (2): Vex-Khar (Piezo-Conduit) & Aether-Khar (Tri-Biome Sovereign)
 *
 * Progressive unlock stages:
 *  - 0 (UNKNOWN):     Classified silhouette (`???`)
 *  - 1 (ENCOUNTERED): Unlocked on proximity / aggro — reveals name, habitat, lore & tactics
 *  - 2 (MASTERED):    Unlocked on defeat (or default for Player & Drones) — full stats, drops & 3D preview
 */

export const CODEX_STAGES = Object.freeze({
  UNKNOWN: 0,
  ENCOUNTERED: 1,
  MASTERED: 2,
});

export const CODEX_CATEGORIES = Object.freeze([
  { id: 'all', label: 'ALL' },
  { id: 'player', label: 'CHASSIS' },
  { id: 'drones', label: 'DRONES' },
  { id: 'enemies', label: 'HOSTILES' },
  { id: 'bosses', label: 'BOSSES' },
]);

export const CODEX_ENTRIES = Object.freeze([
  // --- PLAYER CHASSIS (1) ---
  {
    id: 'player-silicate',
    category: 'player',
    faction: 'ally',
    defaultStage: CODEX_STAGES.MASTERED,
    name: 'SILICATE ORGANISM',
    subtitle: 'Tri-Biome Piezo-Crystalline Protagonist',
    biome: 'Fluid / Land / Air',
    accent: '#5eead4',
    colorHex: 0x5eead4,
    coreHex: 0x0c2438,
    shape: 'player',
    stats: { integrity: '100+', mobility: '6-DOF Swim / Sprint / Glide', weapon: '3-Hit Piezo-Slash & Parry' },
    lore: 'A non-humanoid silicon-based symbiote engineered to traverse dense abyssal currents, volcanic basalt terraces, and upper stratospheric wind-shears seamlessly.',
    tactics: 'Chain 3-hit combos, trigger Perfect Parries [E] against golden telegraphs to shatter enemy poise, and plunge through Droste portals for massive momentum slams.',
    drops: 'Evolves via 3 Hybrid Biome Traits & 5-Spoke Skill Lattice',
  },

  // --- HELPER DRONES (3) ---
  {
    id: 'drone-bulwark',
    category: 'drones',
    faction: 'ally',
    defaultStage: CODEX_STAGES.MASTERED,
    name: 'BULWARK-01',
    subtitle: 'Aegis Defense Companion',
    biome: 'Squad Slot 1',
    accent: '#34d399',
    colorHex: 0x34d399,
    coreHex: 0x0d2b24,
    shape: 'bulwark',
    stats: { integrity: '140 HP / 65 SHD', role: 'Interception & Taunt', combo: 'Fortress Dome (85% DR)' },
    lore: 'Hexagonal crystalline shield projector that physically interposes itself between the Silicate chassis and incoming lithic strikes.',
    tactics: 'Switch to AEGIS stance [2] during boss barrages so Bulwark absorbs 60% of incoming damage. Trigger Squad Combo [V] in Aegis to deploy a 5s Fortress Dome.',
    drops: 'Upgrades T1 -> T3 with Abyssal Pearls',
  },
  {
    id: 'drone-striker',
    category: 'drones',
    faction: 'ally',
    defaultStage: CODEX_STAGES.MASTERED,
    name: 'STRIKER-02',
    subtitle: 'Flank Bio-Plasma Interceptor',
    biome: 'Squad Slot 2',
    accent: '#38bdf8',
    colorHex: 0x38bdf8,
    coreHex: 0x0d2238,
    shape: 'striker',
    stats: { integrity: '90 HP / 35 SHD', role: 'High-DPS Flank Fire', combo: 'Crossfire Barrage' },
    lore: 'Swept-wing offensive silicate drone calibrated to orbit staggered hostiles and fire high-velocity bio-plasma darts at exposed crystal fault lines.',
    tactics: 'Use FLANK stance [3] to multiply damage against staggered foes by 1.35x, or unleash Crossfire Barrage [V] to melt boss armor windows.',
    drops: 'Upgrades T1 -> T3 with Caldera Shards',
  },
  {
    id: 'drone-siphon',
    category: 'drones',
    faction: 'ally',
    defaultStage: CODEX_STAGES.MASTERED,
    name: 'SIPHON-03',
    subtitle: 'Restorative Support Prism',
    biome: 'Squad Slot 3',
    accent: '#5eead4',
    colorHex: 0x5eead4,
    coreHex: 0x0d2b30,
    shape: 'siphon',
    stats: { integrity: '105 HP / 45 SHD', role: 'Healing Tether & Charge', combo: 'Bio-Overcharge Pulse' },
    lore: 'Harmonic octahedron prism that beams regenerative resonance to whichever squad member has the lowest integrity while accelerating Piezo-Charge recovery.',
    tactics: 'Keep Siphon alive during extended fights. Press [R] near any downed drone beacon to perform a mid-combat field repair.',
    drops: 'Upgrades T1 -> T3 with Tempest Crystals',
  },

  // --- UNDERFLUID HOSTILES (4) ---
  {
    id: 'enemy-stalker',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'SHARD STALKER',
    subtitle: 'Agile Tetrahedral Predator',
    biome: 'Attunement Shallows (Fluid)',
    accent: '#f43f5e',
    colorHex: 0xf43f5e,
    coreHex: 0x26121d,
    shape: 'stalker',
    stats: { integrity: '80 HP', threat: 'Fast Lunge', weakness: 'Parry [E] / Droste Ring' },
    lore: 'Territorial hunter patrolling the outer Attunement Shallows with three orbiting crystalline cutting plates that spin rapidly before a linear strike.',
    tactics: 'Watch for its golden lunge flash and tap [E] for an instant Perfect Parry stagger, or bait it through the Droste portal ring.',
    drops: '65 Resonance Shards · Hydro Essence',
  },
  {
    id: 'enemy-weaver',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'PRISM WEAVER',
    subtitle: 'Artillery Refractive Hostile',
    biome: 'Thermal Canyon (Fluid)',
    accent: '#f59e0b',
    colorHex: 0xf59e0b,
    coreHex: 0x2e1218,
    shape: 'weaver',
    stats: { integrity: '70 HP', threat: 'Homing Solar Shards', weakness: 'Projectile Parry Reflect' },
    lore: 'Elevated crystalline turret hovering above canyon ridges, weaving tracking solar-amber shards that punish stationary swimmers.',
    tactics: 'Parry [E] right before its homing shard hits you to reflect it straight back for 45 burst damage and an instant stagger.',
    drops: '95 Resonance Shards · Hydro Essence',
  },
  {
    id: 'enemy-geode',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'MAGMA GEODE',
    subtitle: 'Superheated Canyon Brute',
    biome: 'Thermal Canyon (Fluid)',
    accent: '#f97316',
    colorHex: 0xf97316,
    coreHex: 0x30140d,
    shape: 'geode',
    stats: { integrity: '135 HP', threat: 'Close-Range Thermal Burst', weakness: 'Ranged Pulse [X] / Heavy [RMB]' },
    lore: 'Dense volcanic shell containing pressurized superheated mineral plasma. Approaches steadily before venting a scorching radial eruption.',
    tactics: 'Dash backward [Shift] when its core swells orange, then punish its recovery window with a Heavy Shatter-Pulse [RMB] or Striker volley.',
    drops: '115 Resonance Shards · Hydro / Lithic Essence',
  },
  {
    id: 'enemy-sentinel',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'BASALT SENTINEL',
    subtitle: 'Armored Sanctuary Guardian',
    biome: 'Elevated Sanctuary (Fluid)',
    accent: '#ea580c',
    colorHex: 0xea580c,
    coreHex: 0x2b1412,
    shape: 'sentinel',
    stats: { integrity: '200 HP', threat: 'Radial Shockwave', weakness: 'Heavy Armor Break / Plunge Slam' },
    lore: 'Four rotating basalt shield plates encase this ancient warden, reducing standard melee damage until its outer lattice is shattered.',
    tactics: 'Break its orbiting shields with a Perfect Parry [E] or a Droste Plunge Slam from above to expose its vulnerable inner core.',
    drops: '220 Resonance Shards · High Poise Loot',
  },

  // --- TRI-BIOME STRONGHOLD GUARDIANS (5 · ACT III ROADMAPPED) ---
  {
    id: 'enemy-fluid-warden',
    act: 3,
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'ABYSSAL VENT WARDEN',
    subtitle: 'Hydro Stronghold Elite',
    biome: 'Abyssal Vent Stronghold (Fluid)',
    accent: '#e11d48',
    colorHex: 0xe11d48,
    coreHex: 0x2d0f18,
    shape: 'warden',
    stats: { integrity: '170 HP (Elite)', threat: 'Pressurized Vent Barrage', weakness: 'Flank Stance + Heavy Stagger' },
    lore: 'Elite scarlet crystal monolith anchoring the deep eastern hydrothermal vent. Guards rare Abyssal Pearls used to evolve underwater traits.',
    tactics: 'Use the surrounding hydro-current to flank while Bulwark intercepts projectiles. Defeating it unseals the Hydro Stronghold.',
    drops: '165 Shards · Abyssal Pearl Catalyst · Rare Gear',
  },
  {
    id: 'enemy-land-crusher',
    act: 3,
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'CALDERA RIDGE CRUSHER',
    subtitle: 'Volcanic Stronghold Elite',
    biome: 'Caldera Ridge Stronghold (Land)',
    accent: '#f97316',
    colorHex: 0xf97316,
    coreHex: 0x2d1410,
    shape: 'crusher',
    stats: { integrity: '195 HP (Elite)', threat: 'Seismic Charge & Slams', weakness: 'Jump-Dodge + Aerial Plunge' },
    lore: 'Quadruped volcanic carapace prowling the high Caldera plateau. Its armored strides fracture solid basalt along the ridge.',
    tactics: 'Jump [Space] over ground shockwaves and punish its slow turning arc. Defeating it yields Caldera Shards for Land evolutions.',
    drops: '185 Shards · Caldera Shard Catalyst · Rare Gear',
  },
  {
    id: 'enemy-land-skirmisher',
    act: 3,
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'BASALT SKIRMISHER',
    subtitle: 'Atoll Ridge Patrol Unit',
    biome: 'Caldera Ridge (Land)',
    accent: '#fb923c',
    colorHex: 0xfb923c,
    coreHex: 0x251a1c,
    shape: 'crusher',
    stats: { integrity: '105 HP', threat: 'Flanking Rush', weakness: 'Light 3-Hit Combo' },
    lore: 'Lighter four-legged scout that screens the Caldera Ridge Crusher and harasses intruders climbing from the Atoll beach.',
    tactics: 'Clear Skirmishers first with Striker focus-fire before engaging the Ridge Crusher.',
    drops: '90 Shards · Lithic Essence',
  },
  {
    id: 'enemy-air-ray',
    act: 3,
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'TEMPEST SPIRE RAY',
    subtitle: 'Stratospheric Stronghold Elite',
    biome: 'Sky Spire Stronghold (Air)',
    accent: '#f43f5e',
    colorHex: 0xf43f5e,
    coreHex: 0x2e1018,
    shape: 'ray',
    stats: { integrity: '185 HP (Elite)', threat: 'High-Altitude Swoop & Volley', weakness: 'Ranged Pulse [X] & Thermal Lift' },
    lore: 'Wide-winged crimson predator soaring across the upper Sky Spires, riding wind-shear rings to rain down heated shards.',
    tactics: 'Ride thermal updrafts to maintain altitude advantage and command Striker [V] while pelting it with Ranged Pulses [X].',
    drops: '205 Shards · Tempest Crystal Catalyst · Rare Gear',
  },
  {
    id: 'enemy-air-interceptor',
    act: 3,
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'ION GALE INTERCEPTOR',
    subtitle: 'Sky Spire Escort Flyer',
    biome: 'Sky Spires (Air)',
    accent: '#f59e0b',
    colorHex: 0xf59e0b,
    coreHex: 0x2b1214,
    shape: 'ray',
    stats: { integrity: '100 HP', threat: 'Fast Aerial Volley', weakness: 'Parry Reflect / Striker Lock' },
    lore: 'Nimble solar-amber glider patrolling the jetstream approaches to the Sky Spire Stronghold.',
    tactics: 'Lock on with [Tab] so your glide attacks and drone volleys stay glued to its evasive flight path.',
    drops: '95 Shards · Aero Essence',
  },

  // --- ZONE 2: THE FRACTURE CHASM HOSTILES (3) ---
  {
    id: 'enemy-abyssal-reaper',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'ABYSSAL REAPER',
    subtitle: 'Zone 2 Twin-Scythe Ambusher',
    biome: 'The Fracture Chasm (Zone 2)',
    accent: '#e11d48',
    colorHex: 0xe11d48,
    coreHex: 0x240b14,
    shape: 'reaper',
    stats: { integrity: '145 HP', threat: 'High-Velocity Scythe Lunge (34 DMG)', weakness: 'Strict Parry Timing [E]' },
    lore: 'Predatory obsidian hunter adapted to the crushing pressures of the Fracture Chasm. Strikes far faster and harder than Shallows Stalkers.',
    tactics: 'Never trade blows blindly—parry its brief golden flash to expose a lethal stagger window.',
    drops: '155 Shards · Deep Hydro Essence',
  },
  {
    id: 'enemy-void-lance',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'VOID SPIRE LANCE',
    subtitle: 'Zone 2 High-Velocity Sniper',
    biome: 'The Fracture Chasm (Zone 2)',
    accent: '#f59e0b',
    colorHex: 0xf59e0b,
    coreHex: 0x240b14,
    shape: 'lance',
    stats: { integrity: '120 HP', threat: 'Fast Plasma Bolts (28 DMG)', weakness: 'Deflect [E] Returns 55 DMG' },
    lore: 'Elongated canyon sentinel perched along deep S-curve ledges, firing rapid solar-amber lances down narrow trenches.',
    tactics: 'Use canyon pillars for cover or time a Perfect Parry [E] to ricochet its lance straight back.',
    drops: '150 Shards · Hydro / Lithic Essence',
  },
  {
    id: 'enemy-fracture-juggernaut',
    category: 'enemies',
    faction: 'hostile',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'FRACTURE JUGGERNAUT',
    subtitle: 'Zone 2 Armored Bridge Colossus',
    biome: 'Arbitral Bridge (Zone 2)',
    accent: '#f97316',
    colorHex: 0xf97316,
    coreHex: 0x240b14,
    shape: 'juggernaut',
    stats: { integrity: '245 HP (Armored)', threat: '42 DMG Seismic Detonation', weakness: 'Heavy Shatter / Plunge Slam' },
    lore: 'Massive four-plated colossus guarding the narrow Arbitral Bridge before Khor-Vexis. Shrugs off light strikes until its poise is cracked.',
    tactics: 'Break its armor with Heavy Shatter-Pulses [RMB/RT], then unleash Striker focus fire while staggered.',
    drops: '240 Shards · Rare Relic Gear',
  },

  // --- BOSSES (2) ---
  {
    id: 'boss-vex-khar',
    category: 'bosses',
    faction: 'boss',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'VEX-KHAR, THE PIEZO-CONDUIT',
    subtitle: '2-Phase Abyssal Cathedral Sovereign',
    biome: 'Abyssal Cathedral (z = -290)',
    accent: '#fde047',
    colorHex: 0xf43f5e,
    coreHex: 0x1d0b1a,
    shape: 'vex-khar',
    stats: { integrity: '440 HP (2 Phases)', threat: 'Piezo-Lance, Orbs & Droste Vortex', weakness: 'Orb Reflect + Phase II Parry' },
    lore: 'Ancient quartz-obsidian leviathan crowned in golden resonant rings, guarding the deep cathedral conduit. Enters crimson Overdrive below 50% integrity.',
    tactics: 'Reflect its 3-orb volleys [E] for huge stagger windows, dash perpendicular to the sweeping Piezo-Lance, and save Fortress Dome for its Phase II Vortex.',
    drops: '1500 Shards · +1 Boss Core · Unlocks Next Endless Depth',
  },
  {
    id: 'boss-aether-khar',
    act: 3,
    category: 'bosses',
    faction: 'boss',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'AETHER-KHAR, TRI-BIOME SOVEREIGN',
    subtitle: '3-Phase Cross-Biome Apex Boss',
    biome: 'East Convergence (Fluid -> Land -> Air)',
    accent: '#fbbf24',
    colorHex: 0xf97316,
    coreHex: 0x2a0f18,
    shape: 'aether-khar',
    stats: { integrity: '640 HP (3 Phases)', threat: 'Biome-Shifting Arsenal', weakness: 'Hybrid Evolution + Full Squad' },
    lore: 'The apex silicate sovereign of the entire atoll. Begins underwater, breaches onto the volcanic terrace at 66% HP, and unfurls molten-gold sky wings at 33% HP.',
    tactics: 'Follow its phase transitions via the East Convergence thermal plume. Bring upgraded drones and Hybrid Evolution traits for aerial Phase III.',
    drops: '900 Shards · +1 Boss Core · All 3 Biome Catalysts',
  },
  {
    id: 'boss-khor-vexis',
    category: 'bosses',
    faction: 'boss',
    defaultStage: CODEX_STAGES.UNKNOWN,
    name: 'KHOR-VEXIS, THE ABYSSAL ARBITER',
    subtitle: '3-Phase Zone 2 Final Sovereign',
    biome: 'The Arbitral Sanctum (Zone 2 · z = -720)',
    accent: '#fde047',
    colorHex: 0xe11d48,
    coreHex: 0x1c0612,
    shape: 'khor-vexis',
    stats: { integrity: '760 HP (3 Phases)', threat: '3-Hit Cleave Chains, Spears & Detonations', weakness: 'Parry Combos + Spear Reflect' },
    lore: 'Ancient dual-bladed judge entombed at the bottom of the Fracture Chasm. Tests every core Souls discipline with relentless multi-hit combos and arena-wide shockwaves.',
    tactics: 'Parry [E/LB] the opening cleave or reflect its golden Arbiter Spears to stagger it out of Phase II/III Overdrive.',
    drops: '2600 Shards · +1 Boss Core · Arbiter Mastery',
  },
]);

export const CODEX_ENTRY_MAP = Object.freeze(
  Object.fromEntries(CODEX_ENTRIES.map((e) => [e.id, e]))
);

/**
 * Maps an in-game entity instance (enemy/boss/drone) to its canonical Codex ID.
 */
export function getCodexEntryIdForEntity(entity) {
  if (!entity) return null;
  if (entity.codexId && CODEX_ENTRY_MAP[entity.codexId]) return entity.codexId;
  if (entity.id === 'boss-vex-khar') return 'boss-vex-khar';
  if (entity.id === 'boss-aether-khar') return 'boss-aether-khar';
  if (entity.id === 'boss-khor-vexis') return 'boss-khor-vexis';
  if (entity.id === 'sh-fluid-warden') return 'enemy-fluid-warden';
  if (entity.id === 'sh-land-crusher') return 'enemy-land-crusher';
  if (entity.id === 'sh-land-skirmisher') return 'enemy-land-skirmisher';
  if (entity.id === 'sh-air-sovereign-ray') return 'enemy-air-ray';
  if (entity.id === 'sh-air-interceptor') return 'enemy-air-interceptor';
  if (entity.speciesId === 'stalker') return 'enemy-stalker';
  if (entity.speciesId === 'weaver') return 'enemy-weaver';
  if (entity.speciesId === 'geode') return 'enemy-geode';
  if (entity.speciesId === 'sentinel') return 'enemy-sentinel';
  return null;
}

export function createDefaultCodexState() {
  const map = {};
  for (const entry of CODEX_ENTRIES) {
    map[entry.id] = {
      stage: entry.defaultStage,
      encounters: entry.defaultStage >= CODEX_STAGES.ENCOUNTERED ? 1 : 0,
      defeats: entry.defaultStage >= CODEX_STAGES.MASTERED ? 1 : 0,
    };
  }
  return map;
}

export function getActiveCodexEntries({ includeAct3 = true } = {}) {
  if (includeAct3) return CODEX_ENTRIES;
  return CODEX_ENTRIES.filter((entry) => entry.act !== 3);
}

export function computeCodexStats(codexMap = {}, { includeAct3 = true } = {}) {
  const entries = getActiveCodexEntries({ includeAct3 });
  let discovered = 0;
  let mastered = 0;
  for (const entry of entries) {
    const rec = codexMap[entry.id];
    const stage = rec ? Number(rec.stage || 0) : entry.defaultStage;
    if (stage >= CODEX_STAGES.ENCOUNTERED) discovered += 1;
    if (stage >= CODEX_STAGES.MASTERED) mastered += 1;
  }
  return {
    discovered,
    mastered,
    total: entries.length,
  };
}
