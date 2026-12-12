/**
 * RpgEvolutionSystem — Pure-JS RPG Equipment, Socket Cores, Crafting & Hybrid Evolution
 *
 * Implements:
 *  - 3 Free Hybrid Evolution Slots (6 unlockable Fluid/Land/Air traits that cross-pollinate)
 *  - 4 Core Gear Slots ('hull' | 'weapon' | 'propulsion' | 'core') with rarities & 1-2 Core Sockets
 *  - Biome Catalysts ('abyssal_pearl' | 'caldera_shard' | 'tempest_crystal') & Essence ('hydro' | 'lithic' | 'aero')
 *  - Sanctuary Crafting Recipes (forge gear, forge Socket Cores, upgrade Helper Drone Tiers T1->T3)
 *  - Deterministic pure-JS stat + physics + 3D rig attachment resolver
 */

export const GEAR_SLOTS = Object.freeze(['hull', 'weapon', 'propulsion', 'core']);

export const RARITY_META = Object.freeze({
  common: { id: 'common', label: 'COMMON', color: '#94a3b8', colorHex: 0x94a3b8, mult: 1.0, maxSockets: 0 },
  rare: { id: 'rare', label: 'RARE', color: '#38bdf8', colorHex: 0x38bdf8, mult: 1.25, maxSockets: 1 },
  relic: { id: 'relic', label: 'RELIC', color: '#c084fc', colorHex: 0xc084fc, mult: 1.55, maxSockets: 2 },
  apex: { id: 'apex', label: 'APEX', color: '#fbbf24', colorHex: 0xfbbf24, mult: 1.9, maxSockets: 2 },
});

/**
 * 6 Hybrid Evolution Traits (2 Fluid · 2 Land · 2 Air)
 * Players unlock via Biome Essence and slot up to 3 freely in any combination!
 */
export const EVOLUTION_TRAITS = Object.freeze([
  {
    id: 'fluid_pressure_plates',
    biome: 'fluid',
    essenceKey: 'hydro',
    cost: 40,
    name: 'ABYSSAL PRESSURE PLATES',
    inBiome: '+32 Max Integrity · Deep Trench Poise',
    crossBiome: '+10% Land & Air Damage Mitigation · Faster Dive Sink',
    rigPart: 'pressurePlates',
    accent: '#22d3ee',
    mods: {
      maxIntegrity: 32,
      damageReduction: 0.1,
      knockbackReduction: 0.2,
      heavyWeightSink: 0.65,
    },
  },
  {
    id: 'fluid_hydro_jets',
    biome: 'fluid',
    essenceKey: 'hydro',
    cost: 65,
    name: 'BIO-VENT HYDRO JETS',
    inBiome: '+24% Swim Velocity · 70% Current Resistance',
    crossBiome: '+15% Dash Velocity & -15% Dash Charge Cost in ALL Biomes',
    rigPart: 'hydroJets',
    accent: '#5eead4',
    mods: {
      swimSpeedMult: 0.24,
      currentResistance: 0.7,
      dashSpeedMult: 0.15,
      dashCostReduction: 0.15,
    },
  },
  {
    id: 'land_strider_limbs',
    biome: 'land',
    essenceKey: 'lithic',
    cost: 40,
    name: 'SEISMIC STRIDER LIMBS',
    inBiome: '+26% Land Speed · +25% Jump Impulse',
    crossBiome: '+1 Mid-Air Leap & +15% Seabed/Spire Launch Kick',
    rigPart: 'striderLimbs',
    accent: '#fb923c',
    mods: {
      landSpeedMult: 0.26,
      jumpMult: 0.25,
      airMaxJumpsAdd: 1,
    },
  },
  {
    id: 'land_fracture_claws',
    biome: 'land',
    essenceKey: 'lithic',
    cost: 65,
    name: 'CHITIN FRACTURE CLAWS',
    inBiome: '+22% Melee & Heavy Fracture Power',
    crossBiome: '+20% Stagger Break on Abyssal & Sky Armored Foes',
    rigPart: 'fractureClaws',
    accent: '#f97316',
    mods: {
      damageMult: 0.22,
      heavyDamageMult: 0.18,
      staggerDurationBonus: 0.45,
    },
  },
  {
    id: 'air_glider_wings',
    biome: 'air',
    essenceKey: 'aero',
    cost: 40,
    name: 'MEMBRANE GLIDER WINGS',
    inBiome: '+40% Thermal Glide Efficiency & Air Speed',
    crossBiome: '+18% Manta-Glide Swim Speed Underwater',
    rigPart: 'gliderWings',
    accent: '#a78bfa',
    mods: {
      glideEfficiency: 0.4,
      swimSpeedMult: 0.18,
      airMaxJumpsAdd: 1,
    },
  },
  {
    id: 'air_ion_pinions',
    biome: 'air',
    essenceKey: 'aero',
    cost: 75,
    name: 'ION-DRAFT PINIONS',
    inBiome: 'Unlocks TRUE SUSTAINED FLIGHT (Hold Ascend in Air)',
    crossBiome: '+22% Ranged Pulse Power & +20% Charge Regen Everywhere',
    rigPart: 'ionPinions',
    accent: '#c084fc',
    mods: {
      trueFlightUnlocked: true,
      glideEfficiency: 0.25,
      rangedDamageMult: 0.22,
      chargeRegenMult: 0.2,
    },
  },
]);

export const EVOLUTION_TRAIT_MAP = Object.freeze(
  Object.fromEntries(EVOLUTION_TRAITS.map((t) => [t.id, t]))
);

/**
 * Socketable Biome Cores (insertable into gear with open sockets).
 */
export const SOCKET_CORES = Object.freeze([
  {
    id: 'core_hydro_lens',
    name: 'HYDRO-LENS CORE',
    biome: 'fluid',
    accent: '#22d3ee',
    summary: '+18% Swim Speed · +15 Max Charge',
    craftCost: { shards: 90, abyssal_pearl: 1 },
    mods: { swimSpeedMult: 0.18, maxCharge: 15 },
  },
  {
    id: 'core_kinetic_surge',
    name: 'CALDERA KINETIC CORE',
    biome: 'land',
    accent: '#f97316',
    summary: '+16% All Damage · +16 Max Integrity',
    craftCost: { shards: 90, caldera_shard: 1 },
    mods: { damageMult: 0.16, maxIntegrity: 16 },
  },
  {
    id: 'core_aero_dynamo',
    name: 'TEMPEST DYNAMO CORE',
    biome: 'air',
    accent: '#c084fc',
    summary: '+28% Glide Efficiency · +25% Charge Regen',
    craftCost: { shards: 90, tempest_crystal: 1 },
    mods: { glideEfficiency: 0.28, chargeRegenMult: 0.25 },
  },
  {
    id: 'core_aegis_link',
    name: 'SQUAD LINK CORE',
    biome: 'hybrid',
    accent: '#34d399',
    summary: '+25% Helper Drone Power & Shield Capacity',
    craftCost: { shards: 120, abyssal_pearl: 1, caldera_shard: 1 },
    mods: { dronePowerMult: 0.25 },
  },
]);

export const SOCKET_CORE_MAP = Object.freeze(
  Object.fromEntries(SOCKET_CORES.map((c) => [c.id, c]))
);

/**
 * Curated RPG Gear Catalog (Starter + Loot Drops + Sanctuary Craftable Relic/Apex items).
 */
export const GEAR_CATALOG = Object.freeze([
  // --- STARTER COMMON GEAR ---
  {
    id: 'hull_silica_v1',
    slot: 'hull',
    rarity: 'common',
    name: 'SILICATE MEMBRANE I',
    biome: 'fluid',
    maxSockets: 0,
    summary: '+10 Max Integrity',
    mods: { maxIntegrity: 10 },
  },
  {
    id: 'weapon_piezo_edge_v1',
    slot: 'weapon',
    rarity: 'common',
    name: 'PIEZO-EDGE SYMBIONT I',
    biome: 'fluid',
    maxSockets: 0,
    summary: '+8% Fracture Power',
    mods: { damageMult: 0.08 },
  },
  {
    id: 'prop_fin_array_v1',
    slot: 'propulsion',
    rarity: 'common',
    name: 'TRI-FOIL FIN ARRAY I',
    biome: 'fluid',
    maxSockets: 0,
    summary: '+8% Swim & Land Speed',
    mods: { swimSpeedMult: 0.08, landSpeedMult: 0.08 },
  },
  {
    id: 'core_genesis_cell_v1',
    slot: 'core',
    rarity: 'rare',
    name: 'GENESIS BIO-REACTOR',
    biome: 'fluid',
    maxSockets: 1,
    summary: '+15 Max Charge · 1 Socket · +10% Drone Power',
    mods: { maxCharge: 15, dronePowerMult: 0.1 },
  },

  // --- RARE / RELIC / APEX BIOME DROPS & CRAFTABLES ---
  {
    id: 'hull_caldera_carapace',
    slot: 'hull',
    rarity: 'relic',
    name: 'CALDERA BASALT CARAPACE',
    biome: 'land',
    maxSockets: 2,
    craftCost: { shards: 180, caldera_shard: 2 },
    summary: '+48 Max Integrity · +12% Mitigation · 2 Sockets',
    mods: { maxIntegrity: 48, damageReduction: 0.12 },
  },
  {
    id: 'hull_abyssal_aegis',
    slot: 'hull',
    rarity: 'rare',
    name: 'ABYSSAL QUARTZ SHELL',
    biome: 'fluid',
    maxSockets: 1,
    craftCost: { shards: 130, abyssal_pearl: 2 },
    summary: '+30 Max Integrity · +8% Mitigation · 1 Socket',
    mods: { maxIntegrity: 30, damageReduction: 0.08 },
  },
  {
    id: 'weapon_seismic_cleaver',
    slot: 'weapon',
    rarity: 'relic',
    name: 'SEISMIC OBSIDIAN CLEAVER',
    biome: 'land',
    maxSockets: 2,
    craftCost: { shards: 190, caldera_shard: 2 },
    summary: '+26% Fracture Damage · +20% Heavy Damage · 2 Sockets',
    mods: { damageMult: 0.26, heavyDamageMult: 0.2 },
  },
  {
    id: 'weapon_tempest_lance',
    slot: 'weapon',
    rarity: 'relic',
    name: 'TEMPEST ARC SYMBIONT',
    biome: 'air',
    maxSockets: 2,
    craftCost: { shards: 200, tempest_crystal: 2 },
    summary: '+18% Melee · +35% Ranged Pulse Damage · 2 Sockets',
    mods: { damageMult: 0.18, rangedDamageMult: 0.35 },
  },
  {
    id: 'prop_aero_vectored',
    slot: 'propulsion',
    rarity: 'relic',
    name: 'AERO-VECTORED THRUSTERS',
    biome: 'air',
    maxSockets: 1,
    craftCost: { shards: 180, tempest_crystal: 2 },
    summary: '+22% All Speed · +35% Glide · True Flight Ready · 1 Socket',
    mods: { swimSpeedMult: 0.22, landSpeedMult: 0.22, glideEfficiency: 0.35, trueFlightUnlocked: true },
  },
  {
    id: 'core_sovereign_nexus',
    slot: 'core',
    rarity: 'apex',
    name: 'SOVEREIGN TRI-BIOME REACTOR',
    biome: 'apex',
    maxSockets: 2,
    craftCost: { shards: 320, abyssal_pearl: 2, caldera_shard: 2, tempest_crystal: 2 },
    summary: '+45 Charge · +35% Regen · +40% Drone Power · 2 Sockets',
    mods: { maxCharge: 45, chargeRegenMult: 0.35, dronePowerMult: 0.4, damageMult: 0.15 },
  },
]);

export const GEAR_CATALOG_MAP = Object.freeze(
  Object.fromEntries(GEAR_CATALOG.map((g) => [g.id, g]))
);

export const DRONE_UPGRADE_COSTS = Object.freeze({
  2: { shards: 140, catalyst: 1 }, // T1 -> T2
  3: { shards: 280, catalyst: 2 }, // T2 -> T3
});

export function createDefaultRpgState() {
  const starterItems = [
    createItemInstance('hull_silica_v1'),
    createItemInstance('weapon_piezo_edge_v1'),
    createItemInstance('prop_fin_array_v1'),
    createItemInstance('core_genesis_cell_v1'),
  ];
  return {
    essence: { hydro: 25, lithic: 0, aero: 0 },
    catalysts: { abyssal_pearl: 1, caldera_shard: 0, tempest_crystal: 0 },
    unlockedTraits: [],
    slottedTraits: [], // max 3 active Hybrid Evolution slots!
    inventory: starterItems,
    equipped: {
      hull: starterItems[0].uid,
      weapon: starterItems[1].uid,
      propulsion: starterItems[2].uid,
      core: starterItems[3].uid,
    },
    socketCores: ['core_hydro_lens'], // 1 starter core ready to socket!
    droneTiers: { bulwark: 1, striker: 1, siphon: 1 },
    clearedStrongholds: { fluid: false, land: false, air: false },
    apexDefeated: false,
  };
}

let _uidSeq = 1;
export function createItemInstance(catalogId, { bonusAffix = null } = {}) {
  const tpl = GEAR_CATALOG_MAP[catalogId];
  if (!tpl) return null;
  _uidSeq += 1;
  return {
    uid: `${tpl.id}_${Date.now().toString(36)}_${_uidSeq}`,
    catalogId: tpl.id,
    slot: tpl.slot,
    rarity: tpl.rarity,
    name: tpl.name,
    biome: tpl.biome,
    maxSockets: tpl.maxSockets || 0,
    sockets: [], // array of socketCore IDs
    bonusAffix: bonusAffix || null,
  };
}

export const LOOT_PITY_THRESHOLD = 4;

/**
 * Declarative Data-Driven Enemy & Boss Loot Tables (Deterministic Milestones + Weighted Random + Pity Cap).
 * Designed for transparent economy balancing & gameplay telemetry analysis.
 */
export const ENEMY_LOOT_TABLES = Object.freeze({
  deterministicMilestones: {
    'milestone-sentinel-l1': {
      rarity: 'rare',
      itemId: 'hull_abyssal_aegis',
      socketCoreId: 'core_hydro_lens',
      catalystKey: 'abyssal_pearl',
      catalystAmt: 1,
      essenceKey: 'hydro',
      essenceAmt: 32,
      label: 'ABYSSAL QUARTZ SHELL + HYDRO-LENS CORE',
    },
    'milestone-vex-khar': {
      rarity: 'relic',
      itemId: 'weapon_seismic_cleaver',
      socketCoreId: 'core_kinetic_surge',
      catalystKey: 'caldera_shard',
      catalystAmt: 2,
      essenceKey: 'lithic',
      essenceAmt: 55,
      label: 'VEX-KHAR RELIC · SEISMIC CLEAVER + CALDERA SHARDS',
    },
    'milestone-juggernaut-l2': {
      rarity: 'relic',
      itemId: 'hull_caldera_carapace',
      socketCoreId: 'core_aegis_link',
      catalystKey: 'caldera_shard',
      catalystAmt: 1,
      essenceKey: 'lithic',
      essenceAmt: 40,
      label: 'CALDERA BASALT CARAPACE + SQUAD LINK CORE',
    },
    'milestone-khor-vexis': {
      rarity: 'apex',
      itemId: 'core_sovereign_nexus',
      socketCoreId: 'core_aero_dynamo',
      catalystKey: 'tempest_crystal',
      catalystAmt: 2,
      essenceKey: 'aero',
      essenceAmt: 65,
      label: 'ARBITER APEX CORE · SOVEREIGN TRI-BIOME REACTOR',
    },
  },
  weightedStandard: {
    zone1: [
      { id: 'essence_hydro', rarity: 'common', weight: 52, essenceKey: 'hydro', essenceAmt: 18 },
      { id: 'pearl_catalyst', rarity: 'rare', weight: 26, catalystKey: 'abyssal_pearl', catalystAmt: 1, essenceKey: 'hydro', essenceAmt: 14 },
      { id: 'core_hydro', rarity: 'rare', weight: 14, socketCoreId: 'core_hydro_lens', essenceKey: 'hydro', essenceAmt: 12 },
      { id: 'gear_abyssal', rarity: 'relic', weight: 8, itemId: 'hull_abyssal_aegis', catalystKey: 'abyssal_pearl', catalystAmt: 1 },
    ],
    zone2: [
      { id: 'essence_deep', rarity: 'common', weight: 40, essenceKey: 'lithic', essenceAmt: 24 },
      { id: 'caldera_catalyst', rarity: 'rare', weight: 28, catalystKey: 'caldera_shard', catalystAmt: 1, essenceKey: 'lithic', essenceAmt: 18 },
      { id: 'core_kinetic', rarity: 'rare', weight: 20, socketCoreId: 'core_kinetic_surge', essenceKey: 'aero', essenceAmt: 16 },
      { id: 'gear_relic_z2', rarity: 'relic', weight: 12, itemId: 'weapon_tempest_lance', catalystKey: 'tempest_crystal', catalystAmt: 1 },
    ],
  },
});

function formatLootSummary(drop) {
  const parts = [];
  if (drop.item) parts.push(`${drop.item.name}`);
  if (drop.socketCoreId && SOCKET_CORE_MAP[drop.socketCoreId]) {
    parts.push(`${SOCKET_CORE_MAP[drop.socketCoreId].name}`);
  }
  if (drop.catalystKey && drop.catalystAmt > 0) {
    parts.push(`+${drop.catalystAmt} ${drop.catalystKey.replace('_', ' ').toUpperCase()}`);
  }
  if (drop.essenceKey && drop.essenceAmt > 0) {
    parts.push(`+${drop.essenceAmt} ${drop.essenceKey.toUpperCase()} ESSENCE`);
  }
  return parts.join(' · ') || 'RESONANCE RESIDUE';
}

/**
 * Hybrid Deterministic + Weighted Probabilistic Loot Roller with Bad-Luck Protection (Pity Cap).
 */
export function rollEnemyLootDrop({
  enemyId = '',
  speciesId = '',
  zone = 1,
  isBoss = false,
  isElite = false,
  claimedMilestones = [],
  pityCount = 0,
  rng = Math.random,
} = {}) {
  const claimedSet = new Set(Array.isArray(claimedMilestones) ? claimedMilestones : []);

  // 1. Check Deterministic First-Kill Milestones
  let milestoneKey = null;
  if (enemyId === 'boss-vex-khar') milestoneKey = 'milestone-vex-khar';
  else if (enemyId === 'boss-khor-vexis') milestoneKey = 'milestone-khor-vexis';
  else if (speciesId === 'sentinel') milestoneKey = 'milestone-sentinel-l1';
  else if (speciesId === 'juggernaut') milestoneKey = 'milestone-juggernaut-l2';

  if (milestoneKey && !claimedSet.has(milestoneKey)) {
    const ms = ENEMY_LOOT_TABLES.deterministicMilestones[milestoneKey];
    if (ms) {
      const rar = RARITY_META[ms.rarity] || RARITY_META.rare;
      const item = ms.itemId ? createItemInstance(ms.itemId) : null;
      const payload = {
        rarity: rar.id,
        rarityLabel: rar.label,
        rarityHex: rar.colorHex,
        rarityColor: rar.color,
        essenceKey: ms.essenceKey || null,
        essenceAmt: ms.essenceAmt || 0,
        catalystKey: ms.catalystKey || null,
        catalystAmt: ms.catalystAmt || 0,
        socketCoreId: ms.socketCoreId || null,
        item,
        milestoneKey,
        nextPityCount: 0,
        wasPityTriggered: false,
        isRareOrBetter: true,
        deterministic: true,
        title: ms.label,
      };
      payload.detail = formatLootSummary(payload);
      return payload;
    }
  }

  // 2. Weighted Random Table with Bad-Luck Protection (Pity Cap after LOOT_PITY_THRESHOLD non-rare kills)
  const table = zone >= 2 ? ENEMY_LOOT_TABLES.weightedStandard.zone2 : ENEMY_LOOT_TABLES.weightedStandard.zone1;
  const forceRare = isBoss || isElite || pityCount + 1 >= LOOT_PITY_THRESHOLD;
  const wasPityTriggered = !isBoss && !isElite && pityCount + 1 >= LOOT_PITY_THRESHOLD;
  const pool = forceRare ? table.filter((e) => e.rarity !== 'common') : table;

  const totalWeight = pool.reduce((s, e) => s + e.weight, 0);
  let r = rng() * totalWeight;
  let picked = pool[pool.length - 1];
  for (const entry of pool) {
    r -= entry.weight;
    if (r <= 0) {
      picked = entry;
      break;
    }
  }

  const rar = RARITY_META[picked.rarity] || RARITY_META.common;
  const item = picked.itemId ? createItemInstance(picked.itemId) : null;
  const isRareOrBetter = picked.rarity !== 'common';
  const payload = {
    rarity: rar.id,
    rarityLabel: rar.label,
    rarityHex: rar.colorHex,
    rarityColor: rar.color,
    essenceKey: picked.essenceKey || null,
    essenceAmt: picked.essenceAmt || 0,
    catalystKey: picked.catalystKey || null,
    catalystAmt: picked.catalystAmt || 0,
    socketCoreId: picked.socketCoreId || null,
    item,
    milestoneKey: null,
    nextPityCount: isRareOrBetter ? 0 : pityCount + 1,
    wasPityTriggered,
    isRareOrBetter,
    deterministic: false,
    title: item
      ? item.name
      : picked.socketCoreId && SOCKET_CORE_MAP[picked.socketCoreId]
      ? SOCKET_CORE_MAP[picked.socketCoreId].name
      : picked.catalystKey
      ? `${picked.catalystKey.replace('_', ' ').toUpperCase()} DROP`
      : `${(picked.essenceKey || 'hydro').toUpperCase()} ESSENCE CRYSTAL`,
  };
  payload.detail = formatLootSummary(payload);
  return payload;
}

/**
 * Pure-JS Loot Drop Roller for biome enemies and strongholds.
 */
export function rollBiomeLootDrop(biome = 'fluid', { isElite = false, isStronghold = false } = {}) {
  const essenceKey = biome === 'land' ? 'lithic' : biome === 'air' ? 'aero' : 'hydro';
  const catalystKey =
    biome === 'land' ? 'caldera_shard' : biome === 'air' ? 'tempest_crystal' : 'abyssal_pearl';

  const essenceAmt = isStronghold ? 55 : isElite ? 26 : 14;
  const catalystAmt = isStronghold ? 2 : isElite ? 1 : 0;

  let item = null;
  if (isStronghold) {
    const pool =
      biome === 'land'
        ? ['hull_caldera_carapace', 'weapon_seismic_cleaver']
        : biome === 'air'
        ? ['weapon_tempest_lance', 'prop_aero_vectored']
        : ['hull_abyssal_aegis', 'core_genesis_cell_v1'];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    item = createItemInstance(pick);
  }

  return {
    essenceKey,
    essenceAmt,
    catalystKey,
    catalystAmt,
    item,
  };
}

/**
 * Computes combined RPG Equipment + Socket Cores + 3-Slot Hybrid Evolution modifiers
 * and 3D diegetic rig attachments.
 */
export function computeRpgLoadoutModifiers(rpgState) {
  const rpg = rpgState || createDefaultRpgState();

  const out = {
    // Combat & Vitals deltas (merged into ProgressionStore.computeDerivedStats)
    maxIntegrity: 0,
    damageReduction: 0,
    knockbackReduction: 0,
    maxCharge: 0,
    chargeRegenMult: 0,
    dashCostReduction: 0,
    dashSpeedMult: 0,
    damageMult: 0,
    heavyDamageMult: 0,
    rangedDamageMult: 0,
    staggerDurationBonus: 0,
    dronePowerMult: 1.0,

    // Biome Physics Modifiers
    swimSpeedMult: 1.0,
    landSpeedMult: 1.0,
    jumpMult: 1.0,
    glideEfficiency: 1.0,
    trueFlightUnlocked: false,
    currentResistance: 0.0,
    heavyWeightSink: 0.0,
    airMaxJumps: 1,

    // Diegetic 3D Rig Attachments for SilicatePlayer
    rigAttachments: {
      pressurePlates: false,
      hydroJets: false,
      striderLimbs: false,
      fractureClaws: false,
      gliderWings: false,
      ionPinions: false,
      hullRarityHex: 0x38bdf8,
      hullTier: 0,
      weaponRarityHex: 0x67e8f9,
      weaponTier: 0,
      propulsionRarityHex: 0x5eead4,
      propulsionTier: 0,
      coreRarityHex: 0x38bdf8,
      coreTier: 0,
    },
    droneTiers: { ...(rpg.droneTiers || { bulwark: 1, striker: 1, siphon: 1 }) },
  };

  const applyMods = (m) => {
    if (!m) return;
    if (m.maxIntegrity) out.maxIntegrity += m.maxIntegrity;
    if (m.damageReduction) out.damageReduction += m.damageReduction;
    if (m.knockbackReduction) out.knockbackReduction += m.knockbackReduction;
    if (m.maxCharge) out.maxCharge += m.maxCharge;
    if (m.chargeRegenMult) out.chargeRegenMult += m.chargeRegenMult;
    if (m.dashCostReduction) out.dashCostReduction += m.dashCostReduction;
    if (m.dashSpeedMult) out.dashSpeedMult += m.dashSpeedMult;
    if (m.damageMult) out.damageMult += m.damageMult;
    if (m.heavyDamageMult) out.heavyDamageMult += m.heavyDamageMult;
    if (m.rangedDamageMult) out.rangedDamageMult += m.rangedDamageMult;
    if (m.staggerDurationBonus) out.staggerDurationBonus += m.staggerDurationBonus;
    if (m.dronePowerMult) out.dronePowerMult += m.dronePowerMult;

    if (m.swimSpeedMult) out.swimSpeedMult += m.swimSpeedMult;
    if (m.landSpeedMult) out.landSpeedMult += m.landSpeedMult;
    if (m.jumpMult) out.jumpMult += m.jumpMult;
    if (m.glideEfficiency) out.glideEfficiency += m.glideEfficiency;
    if (m.trueFlightUnlocked) out.trueFlightUnlocked = true;
    if (m.currentResistance) out.currentResistance = Math.min(0.85, out.currentResistance + m.currentResistance);
    if (m.heavyWeightSink) out.heavyWeightSink += m.heavyWeightSink;
    if (m.airMaxJumpsAdd) out.airMaxJumps += m.airMaxJumpsAdd;
  };

  // 1. Apply 3 Free Hybrid Evolution Slots
  for (const traitId of rpg.slottedTraits || []) {
    const trait = EVOLUTION_TRAIT_MAP[traitId];
    if (!trait) continue;
    applyMods(trait.mods);
    if (trait.rigPart && trait.rigPart in out.rigAttachments) {
      out.rigAttachments[trait.rigPart] = true;
    }
  }

  // 2. Apply 4 Equipped Gear Items + their Socketed Cores
  const invMap = new Map((rpg.inventory || []).map((it) => [it.uid, it]));
  for (const slot of GEAR_SLOTS) {
    const uid = rpg.equipped?.[slot];
    const item = uid ? invMap.get(uid) : null;
    if (!item) continue;
    const tpl = GEAR_CATALOG_MAP[item.catalogId];
    if (tpl) {
      applyMods(tpl.mods);
      const rarityMeta = RARITY_META[item.rarity] || RARITY_META.common;
      const tierNum =
        item.rarity === 'apex' ? 3 : item.rarity === 'relic' ? 2 : item.rarity === 'rare' ? 1 : 0;
      if (slot === 'hull') {
        out.rigAttachments.hullRarityHex = rarityMeta.colorHex;
        out.rigAttachments.hullTier = tierNum;
      } else if (slot === 'weapon') {
        out.rigAttachments.weaponRarityHex = rarityMeta.colorHex;
        out.rigAttachments.weaponTier = tierNum;
      } else if (slot === 'propulsion') {
        out.rigAttachments.propulsionRarityHex = rarityMeta.colorHex;
        out.rigAttachments.propulsionTier = tierNum;
      } else if (slot === 'core') {
        out.rigAttachments.coreRarityHex = rarityMeta.colorHex;
        out.rigAttachments.coreTier = tierNum;
      }
    }
    for (const coreId of item.sockets || []) {
      const core = SOCKET_CORE_MAP[coreId];
      if (core) applyMods(core.mods);
    }
  }

  return out;
}
