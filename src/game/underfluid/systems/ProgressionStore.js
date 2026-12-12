/**
 * ProgressionStore — Silicon-Themed RPG Stats, 5-Spoke Crystalline Skill Hypergraph,
 * Cross-Branch Synergy Hyperedges, Endless Depth Scaling & localStorage Persistence
 *
 * Strictly private to `src/private/proto02/`.
 */

import {
  DRONE_UPGRADE_COSTS,
  EVOLUTION_TRAIT_MAP,
  GEAR_CATALOG_MAP,
  GEAR_SLOTS,
  SOCKET_CORE_MAP,
  computeRpgLoadoutModifiers,
  createDefaultRpgState,
  createItemInstance,
} from './RpgEvolutionSystem.js';

import {
  CODEX_ENTRY_MAP,
  CODEX_STAGES,
  computeCodexStats,
  createDefaultCodexState,
} from '../data/codexCatalog.js';

const STORAGE_KEY = 'proto02_profile_v1';
const SLOT_KEY_PREFIX = 'proto02_profile_slot_';
const OPTIONS_STORAGE_KEY = 'silicate_options_v1';

export const DEFAULT_GAME_OPTIONS = Object.freeze({
  masterVolume: 0.85,
  musicVolume: 0.78,
  sfxVolume: 0.85,
  voiceVolume: 0.85,
  difficulty: 'classic', // True Souls-like baseline by default; Explorer Assist 1 click away!
  graphicsQuality: 'balanced', // 'performance' | 'balanced' | 'ultra'
  mouseSensitivity: 1.0,
  invertY: false,
  showControlsHint: true,
  showWorldMarkers: true,
  showObjectivePin: false, // Opt-in single-line Active Objective Pin (clean Souls HUD by default)
  showAiTelemetry: false, // Opt-in AI & Gameplay Telemetry Showcase (pure immersion by default)
  bloomStrength: 0.72,
  fogDensity: 0.014,
  fov: 64,
  reducedMotion: false,
});

export const PROTO_LOCALES = Object.freeze(['en', 'de', 'es', 'fr', 'pt-BR', 'ja', 'zh', 'ko']);
export const VOICE_MODES = Object.freeze(['relay', 'alien', 'off']);

export const SKILL_BRANCHES = Object.freeze([
  {
    id: 'lattice',
    name: 'LATTICE',
    subtitle: 'Structural Integrity & Poise',
    colorHex: 0x34d399,
    accent: '#34d399',
    angleRad: -Math.PI * 0.5, // North (0)
    chordRatios: [1.0, 1.25, 1.5], // Major triad
    rootFreq: 196.0, // G3
  },
  {
    id: 'piezo',
    name: 'PIEZO',
    subtitle: 'Charge Capacity & Hydro-Regen',
    colorHex: 0xfde047,
    accent: '#fde047',
    angleRad: -Math.PI * 0.5 + (Math.PI * 2) / 5, // NE (1)
    chordRatios: [1.0, 1.125, 1.5], // Sus2
    rootFreq: 220.0, // A3
  },
  {
    id: 'cleavage',
    name: 'CLEAVAGE',
    subtitle: 'Fracture Power & Critical Shatter',
    colorHex: 0xfb7185,
    accent: '#fb7185',
    angleRad: -Math.PI * 0.5 + (Math.PI * 4) / 5, // SE (2)
    chordRatios: [1.0, 1.2, 1.5], // Minor triad
    rootFreq: 246.94, // B3
  },
  {
    id: 'refraction',
    name: 'REFRACTION',
    subtitle: 'Droste Momentum & Parry Reflect',
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
    angleRad: -Math.PI * 0.5 + (Math.PI * 6) / 5, // SW (3)
    chordRatios: [1.0, 1.333, 1.5], // Sus4
    rootFreq: 261.63, // C4
  },
  {
    id: 'xenogloss',
    name: 'XENOGLOSS',
    subtitle: 'Conlang Decoding & Counter-Resonance',
    colorHex: 0xc084fc,
    accent: '#c084fc',
    angleRad: -Math.PI * 0.5 + (Math.PI * 8) / 5, // NW (4)
    chordRatios: [1.0, 1.25, 1.875], // Maj7 shimmer
    rootFreq: 293.66, // D4
  },
]);

const BRANCH_BY_ID = Object.fromEntries(SKILL_BRANCHES.map((b) => [b.id, b]));

function radialPos(branchId, radius, yOffset) {
  const b = BRANCH_BY_ID[branchId];
  return [
    Number((Math.cos(b.angleRad) * radius).toFixed(3)),
    Number(yOffset.toFixed(3)),
    Number((Math.sin(b.angleRad) * radius).toFixed(3)),
  ];
}

/**
 * 16-node 5-Spoke Crystalline Hypergraph:
 *  - 1 Central Genesis Core (unlocked by default)
 *  - 5 Branches × 3 Tiers (Tier 1a Shards, Tier 1b Shards, Tier 2 Boss Core Keystone)
 */
export const SKILL_NODES = Object.freeze([
  {
    id: 'genesis',
    branchId: 'core',
    tier: 0,
    title: 'GENESIS SILICATE CORE',
    summary: 'Root crystalline matrix anchoring your five resonant stat axes.',
    effectText: 'Baseline Silicate Chassis · 100 Integrity · 100 Charge · 3 Mend Flasks',
    shardCost: 0,
    bossCoreCost: 0,
    parentId: null,
    position: [0, 0.25, 0],
    colorHex: 0x5eead4,
    accent: '#5eead4',
    deltas: {},
  },

  // --- LATTICE (Integrity / Poise / Flasks) ---
  {
    id: 'lattice_1',
    branchId: 'lattice',
    tier: 1,
    title: 'BASALT REINFORCEMENT',
    summary: 'Densifies your outer crystalline plates against abyssal impacts.',
    effectText: '+28 Max Integrity · +12% Damage Mitigation',
    shardCost: 110,
    bossCoreCost: 0,
    parentId: 'genesis',
    position: radialPos('lattice', 1.85, 0.55),
    colorHex: 0x34d399,
    accent: '#34d399',
    deltas: { maxIntegrity: 28, damageReduction: 0.12 },
  },
  {
    id: 'lattice_2',
    branchId: 'lattice',
    tier: 2,
    title: 'VITREOUS MEND MATRIX',
    summary: 'Expands piezo-mend reservoir capacity and restorative crystallization.',
    effectText: '+32 Max Integrity · +1 Mend Flask · +16 Flask Heal',
    shardCost: 260,
    bossCoreCost: 0,
    parentId: 'lattice_1',
    position: radialPos('lattice', 3.4, 1.05),
    colorHex: 0x34d399,
    accent: '#34d399',
    deltas: { maxIntegrity: 32, maxFlasks: 1, flaskHealBonus: 16 },
  },
  {
    id: 'lattice_3',
    branchId: 'lattice',
    tier: 3,
    isKeystone: true,
    title: 'MONOLITHIC AEON SHELL',
    summary: 'Boss Core Keystone · Forges Sovereign quartz armor with immense poise.',
    effectText: '+55 Max Integrity · +14% Mitigation · -35% Knockback Impulse',
    shardCost: 520,
    bossCoreCost: 1,
    parentId: 'lattice_2',
    position: radialPos('lattice', 4.95, 1.72),
    colorHex: 0x6ee7b7,
    accent: '#6ee7b7',
    deltas: { maxIntegrity: 55, damageReduction: 0.14, knockbackReduction: 0.35 },
  },

  // --- PIEZO (Charge / Regen / Dash Cost) ---
  {
    id: 'piezo_1',
    branchId: 'piezo',
    tier: 1,
    title: 'QUARTZ CAPACITOR',
    summary: 'Stores greater piezoelectric potential across your articulated fins.',
    effectText: '+25 Max Piezo-Charge · +25% Charge Regen Rate',
    shardCost: 110,
    bossCoreCost: 0,
    parentId: 'genesis',
    position: radialPos('piezo', 1.85, 0.55),
    colorHex: 0xfde047,
    accent: '#fde047',
    deltas: { maxCharge: 25, chargeRegenMult: 0.25 },
  },
  {
    id: 'piezo_2',
    branchId: 'piezo',
    tier: 2,
    title: 'CAVITATION OVERCLOCK',
    summary: 'Lowers cavitation dash consumption and shortens recharge lag.',
    effectText: '-22% Dash Cost · -30% Charge Regen Delay · +15 Max Charge',
    shardCost: 260,
    bossCoreCost: 0,
    parentId: 'piezo_1',
    position: radialPos('piezo', 3.4, 1.05),
    colorHex: 0xfde047,
    accent: '#fde047',
    deltas: { maxCharge: 15, dashCostReduction: 0.22, regenDelayReduction: 0.3 },
  },
  {
    id: 'piezo_3',
    branchId: 'piezo',
    tier: 3,
    isKeystone: true,
    title: 'PERPETUAL DYNAMO CORE',
    summary: 'Boss Core Keystone · Channels Sovereign harmonics into near-continuous thrust.',
    effectText: '+40 Max Charge · +45% Regen Rate · +12% Dash Velocity',
    shardCost: 520,
    bossCoreCost: 1,
    parentId: 'piezo_2',
    position: radialPos('piezo', 4.95, 1.72),
    colorHex: 0xfef08a,
    accent: '#fef08a',
    deltas: { maxCharge: 40, chargeRegenMult: 0.45, dashSpeedMult: 0.12 },
  },

  // --- CLEAVAGE (Fracture Damage / Crit / Stagger) ---
  {
    id: 'cleavage_1',
    branchId: 'cleavage',
    tier: 1,
    title: 'OBSIDIAN EDGE PLANES',
    summary: 'Sharpens resonant slash harmonics to shear lithic carapaces faster.',
    effectText: '+18% All Fracture Damage',
    shardCost: 110,
    bossCoreCost: 0,
    parentId: 'genesis',
    position: radialPos('cleavage', 1.85, 0.55),
    colorHex: 0xfb7185,
    accent: '#fb7185',
    deltas: { damageMult: 0.18 },
  },
  {
    id: 'cleavage_2',
    branchId: 'cleavage',
    tier: 2,
    title: 'SEISMIC RUPTURE',
    summary: 'Amplifies heavy pulses, combo finishers, and critical shatter strikes.',
    effectText: '+22% Heavy & Finisher Damage · +25% Staggered Crit Bonus',
    shardCost: 260,
    bossCoreCost: 0,
    parentId: 'cleavage_1',
    position: radialPos('cleavage', 3.4, 1.05),
    colorHex: 0xfb7185,
    accent: '#fb7185',
    deltas: { heavyDamageMult: 0.22, critBonusMult: 0.25 },
  },
  {
    id: 'cleavage_3',
    branchId: 'cleavage',
    tier: 3,
    isKeystone: true,
    title: 'CONDUIT REND',
    summary: 'Boss Core Keystone · Strikes tear along Sovereign fault lines.',
    effectText: '+30% All Fracture Damage · +0.6s Stagger Duration',
    shardCost: 520,
    bossCoreCost: 1,
    parentId: 'cleavage_2',
    position: radialPos('cleavage', 4.95, 1.72),
    colorHex: 0xfda4af,
    accent: '#fda4af',
    deltas: { damageMult: 0.3, staggerDurationBonus: 0.6 },
  },

  // --- REFRACTION (Droste Momentum / Parry Reflect / Portal Chains) ---
  {
    id: 'refraction_1',
    branchId: 'refraction',
    tier: 1,
    title: 'PRISMATIC DEFLECTION',
    summary: 'Broadens your golden parry dome and reflects piercing fracture sparks.',
    effectText: '+0.07s Parry Window · Perfect Parry Deals 24 Reflect Damage',
    shardCost: 110,
    bossCoreCost: 0,
    parentId: 'genesis',
    position: radialPos('refraction', 1.85, 0.55),
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
    deltas: { parryWindowBonus: 0.07, parryReflectDamage: 24 },
  },
  {
    id: 'refraction_2',
    branchId: 'refraction',
    tier: 2,
    title: 'STRANGE-LOOP AMPLIFIER',
    summary: 'Sustains Droste spatial momentum longer and supercharges Plunge Slams.',
    effectText: '+3.0s Droste Momentum · +30% Droste Plunge Damage',
    shardCost: 260,
    bossCoreCost: 0,
    parentId: 'refraction_1',
    position: radialPos('refraction', 3.4, 1.05),
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
    deltas: { drosteDurationBonus: 3.0, plungeDamageMult: 0.3 },
  },
  {
    id: 'refraction_3',
    branchId: 'refraction',
    tier: 3,
    isKeystone: true,
    title: 'SINGULARITY PARRY LENS',
    summary: 'Boss Core Keystone · Perfect Parries grant brief Droste Momentum directly!',
    effectText: '+0.06s Parry Window · +32 Reflect Damage · Parries Trigger 3.5s Droste Buff',
    shardCost: 520,
    bossCoreCost: 1,
    parentId: 'refraction_2',
    position: radialPos('refraction', 4.95, 1.72),
    colorHex: 0x7dd3fc,
    accent: '#7dd3fc',
    deltas: {
      parryWindowBonus: 0.06,
      parryReflectDamage: 32,
      parryGrantsDroste: true,
    },
  },

  // --- XENOGLOSS (4-Stage Alien Conlang Decoding + Counter-Resonance) ---
  {
    id: 'xenogloss_1',
    branchId: 'xenogloss',
    tier: 1,
    title: 'PHONEME SIEVE (RANK I)',
    summary: 'Cracks hostile combat verbs inside the 7 alien silicon conlangs.',
    effectText: 'XENOGLOSS Rank 1 · Decodes Combat Verbs & Widens Telegraph Readability',
    shardCost: 110,
    bossCoreCost: 0,
    parentId: 'genesis',
    position: radialPos('xenogloss', 1.85, 0.55),
    colorHex: 0xc084fc,
    accent: '#c084fc',
    deltas: { xenoglossRank: 1, telegraphReadBonus: 0.08 },
  },
  {
    id: 'xenogloss_2',
    branchId: 'xenogloss',
    tier: 2,
    title: 'RESONANT LEXICON (RANK II)',
    summary: 'Achieves full tactical fluency across all 7 species & Archivist archives.',
    effectText: 'XENOGLOSS Rank 2 · Full Tactical Translation · Weakness Cues · Archivist Lore',
    shardCost: 260,
    bossCoreCost: 0,
    parentId: 'xenogloss_1',
    position: radialPos('xenogloss', 3.4, 1.05),
    colorHex: 0xc084fc,
    accent: '#c084fc',
    deltas: { xenoglossRank: 1, shardBonusMult: 0.15 },
  },
  {
    id: 'xenogloss_3',
    branchId: 'xenogloss',
    tier: 3,
    isKeystone: true,
    title: 'HARMONIC COUNTER-RESONANCE (RANK III)',
    summary: 'Boss Core Keystone · Translating a hostile chant opens a Harmonic Counter window.',
    effectText:
      'XENOGLOSS Rank 3 · +25% Parry Window & +28% Counter Damage on Chanted Telegraphs · Deep Lore',
    shardCost: 520,
    bossCoreCost: 1,
    parentId: 'xenogloss_2',
    position: radialPos('xenogloss', 4.95, 1.72),
    colorHex: 0xe879f9,
    accent: '#e879f9',
    deltas: { xenoglossRank: 1, counterResonanceEnabled: true },
  },
]);

export const SKILL_NODE_MAP = Object.freeze(
  Object.fromEntries(SKILL_NODES.map((n) => [n.id, n]))
);

/**
 * 5 Cross-Branch Synergy Hyperedges (3-vertex hyperedges joining Genesis + 2 adjacent spokes).
 * Illuminates in 3D and grants a hybrid passive perk when both spoke parents are unlocked!
 */
export const SYNERGY_HYPEREDGES = Object.freeze([
  {
    id: 'syn_piezo_aegis',
    name: 'PIEZO-AEGIS',
    members: ['genesis', 'lattice_1', 'piezo_1'],
    requires: ['lattice_1', 'piezo_1'],
    colorHex: 0xa3e635,
    accent: '#a3e635',
    effectText: 'Perfect Parries mend +14 Integrity & refund +20 bonus Piezo-Charge.',
  },
  {
    id: 'syn_shatter_surge',
    name: 'SHATTER-SURGE',
    members: ['genesis', 'piezo_1', 'cleavage_1'],
    requires: ['piezo_1', 'cleavage_1'],
    colorHex: 0xfb923c,
    accent: '#fb923c',
    effectText: '3rd Combo & Heavy strikes surge surplus charge for +22% Fracture Damage.',
  },
  {
    id: 'syn_prismatic_cleave',
    name: 'PRISMATIC CLEAVE',
    members: ['genesis', 'cleavage_1', 'refraction_1'],
    requires: ['cleavage_1', 'refraction_1'],
    colorHex: 0xf472b6,
    accent: '#f472b6',
    effectText: 'Droste Plunge Slams & Parry Ripostes deal +25% bonus shockwave damage.',
  },
  {
    id: 'syn_resonant_echo',
    name: 'RESONANT ECHO',
    members: ['genesis', 'refraction_1', 'xenogloss_1'],
    requires: ['refraction_1', 'xenogloss_1'],
    colorHex: 0x818cf8,
    accent: '#818cf8',
    effectText: 'Portal loops extend Harmonic Counter-Resonance by +1.5s & +1.5s Droste buff.',
  },
  {
    id: 'syn_harmonic_bastion',
    name: 'HARMONIC BASTION',
    members: ['genesis', 'xenogloss_1', 'lattice_1'],
    requires: ['xenogloss_1', 'lattice_1'],
    colorHex: 0x2dd4bf,
    accent: '#2dd4bf',
    effectText: 'While an enemy chant is decoded, gain +18% Damage Mitigation.',
  },
]);

/**
 * Endless Depth scaling modifiers (Depth I -> II -> III -> ...).
 */
export function getDepthModifiers(depth = 1) {
  const d = Math.max(1, Math.floor(Number(depth) || 1));
  return {
    depth: d,
    label: `DEPTH ${toRoman(d)}`,
    integrityScale: Number((1 + 0.4 * (d - 1)).toFixed(3)),
    damageScale: Number((1 + 0.22 * (d - 1)).toFixed(3)),
    telegraphScale: Number(Math.max(0.62, 1 - 0.08 * (d - 1)).toFixed(3)),
    shardScale: Number((1 + 0.75 * (d - 1)).toFixed(3)),
  };
}

export function toRoman(num) {
  const n = Math.max(1, Math.floor(num));
  const pairs = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of pairs) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

function getSafeStorage(explicitStorage) {
  if (explicitStorage) return explicitStorage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return null;
}

export class ProgressionStore {
  constructor({ storage = null, saveSlot = 1 } = {}) {
    this._storage = getSafeStorage(storage);
    this._listeners = new Set();
    this.saveSlot = Math.max(1, Math.min(3, Number(saveSlot) || 1));
    this.state = this._defaultState();
    this.options = this._loadOptions();
    this._load();
  }

  _loadOptions() {
    if (!this._storage) return { ...DEFAULT_GAME_OPTIONS };
    try {
      const raw = this._storage.getItem(OPTIONS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_GAME_OPTIONS };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_GAME_OPTIONS,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
      };
    } catch {
      return { ...DEFAULT_GAME_OPTIONS };
    }
  }

  getOptions() {
    return { ...this.options };
  }

  updateOptions(patch = {}) {
    this.options = {
      ...this.options,
      ...patch,
    };
    if (this._storage) {
      try {
        this._storage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(this.options));
      } catch {
        // Ignore quota errors
      }
    }
    return this.getOptions();
  }

  resetOptions() {
    this.options = { ...DEFAULT_GAME_OPTIONS };
    if (this._storage) {
      try {
        this._storage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(this.options));
      } catch {
        // Ignore quota errors
      }
    }
    return this.getOptions();
  }

  _storageKeyForSlot(slot = this.saveSlot) {
    // Slot 1 retains legacy STORAGE_KEY so existing player progress & tests stay 100% compatible!
    return slot === 1 ? STORAGE_KEY : `${SLOT_KEY_PREFIX}${slot}`;
  }

  switchSaveSlot(slot) {
    const nextSlot = Math.max(1, Math.min(3, Math.floor(Number(slot) || 1)));
    if (nextSlot === this.saveSlot) return this.saveSlot;
    this.saveSlot = nextSlot;
    this.state = this._defaultState();
    this._load();
    this._emit();
    return this.saveSlot;
  }

  getSaveSlotSummaries() {
    return [1, 2, 3].map((slot) => {
      if (slot === this.saveSlot) {
        const codexStats = computeCodexStats(this.state.codex);
        const hasProgress = Boolean(
          this.state.savedAt ||
            this.state.shards > 0 ||
            this.state.bossCores > 0 ||
            this.state.unlockedNodes.length > 1 ||
            codexStats.discovered > 4
        );
        return {
          slot,
          active: true,
          empty: !hasProgress,
          hasProgress,
          shards: this.state.shards,
          bossCores: this.state.bossCores,
          strongholds: Object.values(this.state.rpg?.clearedStrongholds || {}).filter(Boolean).length,
          traits: this.state.rpg?.unlockedTraits?.length || 0,
          savedAt: this.state.savedAt || null,
          lastZone: this.state.lastZone || 'sanctuary',
          lastBiome: this.state.lastBiome || 'fluid',
          playtimeSec: this.state.playtimeSec || 0,
          codexDiscovered: codexStats.discovered,
        };
      }
      if (!this._storage) return { slot, active: false, empty: true, hasProgress: false };
      try {
        const raw = this._storage.getItem(this._storageKeyForSlot(slot));
        if (!raw) return { slot, active: false, empty: true, hasProgress: false };
        const p = JSON.parse(raw);
        const codexStats = computeCodexStats(p.codex);
        const hasProgress = Boolean(
          p.savedAt ||
            (p.shards || 0) > 0 ||
            (p.bossCores || 0) > 0 ||
            (p.unlockedNodes?.length || 0) > 1 ||
            codexStats.discovered > 4
        );
        return {
          slot,
          active: false,
          empty: !hasProgress,
          hasProgress,
          shards: p.shards || 0,
          bossCores: p.bossCores || 0,
          strongholds: Object.values(p.rpg?.clearedStrongholds || {}).filter(Boolean).length,
          traits: p.rpg?.unlockedTraits?.length || 0,
          savedAt: p.savedAt || null,
          lastZone: p.lastZone || 'sanctuary',
          lastBiome: p.lastBiome || 'fluid',
          playtimeSec: p.playtimeSec || 0,
          codexDiscovered: codexStats.discovered,
        };
      } catch {
        return { slot, active: false, empty: true, hasProgress: false };
      }
    });
  }

  saveNow({ lastZone = null, lastBiome = null, playtimeDeltaSec = 0 } = {}) {
    if (lastZone) this.state.lastZone = String(lastZone);
    if (lastBiome) this.state.lastBiome = String(lastBiome);
    if (Number.isFinite(Number(playtimeDeltaSec)) && Number(playtimeDeltaSec) > 0) {
      this.state.playtimeSec = Math.round((this.state.playtimeSec || 0) + Number(playtimeDeltaSec));
    }
    this.state.savedAt = new Date().toISOString();
    this._save();
    return {
      ok: true,
      slot: this.saveSlot,
      savedAt: this.state.savedAt,
    };
  }

  deleteSlot(slot) {
    const target = Math.max(1, Math.min(3, Math.floor(Number(slot) || 1)));
    if (this._storage) {
      try {
        this._storage.removeItem(this._storageKeyForSlot(target));
      } catch {
        // Ignore storage errors
      }
    }
    if (target === this.saveSlot) {
      const keepLocale = this.state.locale;
      const keepVoice = this.state.voiceMode;
      this.state = {
        ...this._defaultState(),
        locale: keepLocale,
        voiceMode: keepVoice,
      };
      this._emit();
    }
    return { ok: true, slot: target };
  }

  exportSlotJson(slot = this.saveSlot) {
    const target = Math.max(1, Math.min(3, Math.floor(Number(slot) || 1)));
    let payload = null;
    if (target === this.saveSlot) {
      payload = this.state;
    } else if (this._storage) {
      const raw = this._storage.getItem(this._storageKeyForSlot(target));
      if (raw) {
        try {
          payload = JSON.parse(raw);
        } catch {
          payload = null;
        }
      }
    }
    if (!payload) payload = this._defaultState();
    return JSON.stringify(
      {
        format: 'silicate-underfluid-save-v1',
        exportedAt: new Date().toISOString(),
        slot: target,
        state: payload,
      },
      null,
      2
    );
  }

  importSlotJson(slot = this.saveSlot, rawJson = '') {
    const target = Math.max(1, Math.min(3, Math.floor(Number(slot) || 1)));
    try {
      const parsed = JSON.parse(String(rawJson || ''));
      const candidate = parsed?.state && typeof parsed.state === 'object' ? parsed.state : parsed;
      if (!candidate || typeof candidate !== 'object') {
        return { ok: false, reason: 'invalid-object' };
      }
      if (!('shards' in candidate) && !('unlockedNodes' in candidate) && !('rpg' in candidate)) {
        return { ok: false, reason: 'missing-save-fields' };
      }
      const enriched = {
        ...candidate,
        savedAt: candidate.savedAt || new Date().toISOString(),
      };
      if (this._storage) {
        this._storage.setItem(this._storageKeyForSlot(target), JSON.stringify(enriched));
      }
      if (target === this.saveSlot) {
        this.state = this._defaultState();
        this._load();
        this._emit();
      }
      return { ok: true, slot: target };
    } catch {
      return { ok: false, reason: 'invalid-json' };
    }
  }

  recordCodexEncounter(entryId) {
    if (!CODEX_ENTRY_MAP[entryId]) return { changed: false, stage: 0 };
    if (!this.state.codex) this.state.codex = createDefaultCodexState();
    const cur = this.state.codex[entryId] || { stage: CODEX_STAGES.UNKNOWN, encounters: 0, defeats: 0 };
    const prevStage = cur.stage || CODEX_STAGES.UNKNOWN;
    const nextStage = Math.max(prevStage, CODEX_STAGES.ENCOUNTERED);
    const changed = nextStage > prevStage;
    this.state.codex[entryId] = {
      stage: nextStage,
      encounters: (cur.encounters || 0) + 1,
      defeats: cur.defeats || 0,
    };
    if (changed) {
      this.state.savedAt = new Date().toISOString();
      this._save();
    }
    return { changed, stage: nextStage, entry: CODEX_ENTRY_MAP[entryId] };
  }

  recordCodexDefeat(entryId) {
    if (!CODEX_ENTRY_MAP[entryId]) return { changed: false, stage: 0 };
    if (!this.state.codex) this.state.codex = createDefaultCodexState();
    const cur = this.state.codex[entryId] || { stage: CODEX_STAGES.UNKNOWN, encounters: 0, defeats: 0 };
    const prevStage = cur.stage || CODEX_STAGES.UNKNOWN;
    const nextStage = CODEX_STAGES.MASTERED;
    const changed = nextStage > prevStage;
    this.state.codex[entryId] = {
      stage: nextStage,
      encounters: Math.max(1, cur.encounters || 0),
      defeats: (cur.defeats || 0) + 1,
    };
    this.state.savedAt = new Date().toISOString();
    this._save();
    return { changed, stage: nextStage, entry: CODEX_ENTRY_MAP[entryId] };
  }

  getCodexProgress() {
    return computeCodexStats(this.state.codex);
  }

  _defaultState() {
    return {
      shards: 0,
      bossCores: 0,
      unlockedNodes: ['genesis'],
      discoveredZones: ['shallows'],
      nexusUnlocked: false,
      currentDepth: 1,
      deepestDepthCleared: 0,
      bossDefeats: 0,
      locale: 'en',
      voiceMode: 'relay', // 'relay' | 'alien' | 'off'
      archivistTalks: 0,
      savedAt: null,
      lastZone: 'sanctuary',
      lastBiome: 'fluid',
      lastPos: null, // { x, y, z, realm, yaw } for exact Continue spawn restoration
      checkpointZone: 'sanctuary', // 'sanctuary' | 'mid_trench' | 'chasm_entry' | 'chasm_rest'
      playtimeSec: 0,
      unlockedDrones: [], // Earned progressively: bulwark (Shallows/Monolith), striker (Vex-Khar), siphon (Zone 2 Checkpoint)
      zone2Unlocked: false,
      vexKharDefeated: false,
      khorVexisDefeated: false,
      midTrenchShortcutUnlocked: false,
      chasmShortcutUnlocked: false,
      claimedCaches: [],
      claimedRelics: [],
      claimedMilestones: [],
      claimedObjectiveRewards: [],
      collectedKeys: [],
      activatedPylons: [],
      unlockedGates: [],
      brokenSecrets: [],
      lootPityCount: 0,
      lootStats: { totalRolls: 0, rareDrops: 0, pityTriggers: 0, worldPickups: 0 },
      fractureDrop: null, // { x, y, z, shards, zone }
      codex: createDefaultCodexState(),
      rpg: createDefaultRpgState(),
    };
  }

  _load() {
    if (!this._storage) return;
    try {
      const raw = this._storage.getItem(this._storageKeyForSlot());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const def = this._defaultState();
      const validNodes = Array.isArray(parsed.unlockedNodes)
        ? parsed.unlockedNodes.filter((id) => Boolean(SKILL_NODE_MAP[id]))
        : ['genesis'];
      if (!validNodes.includes('genesis')) validNodes.unshift('genesis');

      const validZones = Array.isArray(parsed.discoveredZones)
        ? parsed.discoveredZones.filter((z) =>
            [
              'sanctuary',
              'shallows',
              'canyon',
              'cathedral',
              'land',
              'air',
              'chasm',
              'chasm_rest',
              'arbitral_sanctum',
            ].includes(z)
          )
        : ['sanctuary', 'shallows'];
      if (!validZones.includes('shallows')) validZones.unshift('shallows');

      const defRpg = createDefaultRpgState();
      const parsedRpg = parsed.rpg && typeof parsed.rpg === 'object' ? parsed.rpg : {};
      const mergedRpg = {
        ...defRpg,
        ...parsedRpg,
        essence: { ...defRpg.essence, ...(parsedRpg.essence || {}) },
        catalysts: { ...defRpg.catalysts, ...(parsedRpg.catalysts || {}) },
        droneTiers: { ...defRpg.droneTiers, ...(parsedRpg.droneTiers || {}) },
        clearedStrongholds: { ...defRpg.clearedStrongholds, ...(parsedRpg.clearedStrongholds || {}) },
        unlockedTraits: Array.isArray(parsedRpg.unlockedTraits)
          ? parsedRpg.unlockedTraits.filter((id) => Boolean(EVOLUTION_TRAIT_MAP[id]))
          : defRpg.unlockedTraits,
        slottedTraits: Array.isArray(parsedRpg.slottedTraits)
          ? parsedRpg.slottedTraits.filter((id) => Boolean(EVOLUTION_TRAIT_MAP[id])).slice(0, 3)
          : defRpg.slottedTraits,
        inventory:
          Array.isArray(parsedRpg.inventory) && parsedRpg.inventory.length > 0
            ? parsedRpg.inventory
            : defRpg.inventory,
        equipped: { ...defRpg.equipped, ...(parsedRpg.equipped || {}) },
        socketCores: Array.isArray(parsedRpg.socketCores) ? parsedRpg.socketCores : defRpg.socketCores,
      };

      const defCodex = createDefaultCodexState();
      const parsedCodex = parsed.codex && typeof parsed.codex === 'object' ? parsed.codex : {};
      const mergedCodex = { ...defCodex };
      for (const [entryId, rec] of Object.entries(parsedCodex)) {
        if (!CODEX_ENTRY_MAP[entryId] || !rec || typeof rec !== 'object') continue;
        mergedCodex[entryId] = {
          stage: Math.max(
            defCodex[entryId]?.stage || 0,
            Math.min(CODEX_STAGES.MASTERED, Math.floor(Number(rec.stage) || 0))
          ),
          encounters: Math.max(0, Math.floor(Number(rec.encounters) || 0)),
          defeats: Math.max(0, Math.floor(Number(rec.defeats) || 0)),
        };
      }

      this.state = {
        ...def,
        shards: Math.max(0, Math.floor(Number(parsed.shards) || 0)),
        bossCores: Math.max(0, Math.floor(Number(parsed.bossCores) || 0)),
        unlockedNodes: [...new Set(validNodes)],
        discoveredZones: [...new Set(validZones)],
        nexusUnlocked: Boolean(parsed.nexusUnlocked),
        currentDepth: Math.max(1, Math.floor(Number(parsed.currentDepth) || 1)),
        deepestDepthCleared: Math.max(0, Math.floor(Number(parsed.deepestDepthCleared) || 0)),
        bossDefeats: Math.max(0, Math.floor(Number(parsed.bossDefeats) || 0)),
        locale: PROTO_LOCALES.includes(parsed.locale) ? parsed.locale : 'en',
        voiceMode: VOICE_MODES.includes(parsed.voiceMode) ? parsed.voiceMode : 'relay',
        archivistTalks: Math.max(0, Math.floor(Number(parsed.archivistTalks) || 0)),
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null,
        lastZone: typeof parsed.lastZone === 'string' ? parsed.lastZone : 'sanctuary',
        lastBiome: typeof parsed.lastBiome === 'string' ? parsed.lastBiome : 'fluid',
        lastPos:
          parsed.lastPos &&
          typeof parsed.lastPos === 'object' &&
          Number.isFinite(Number(parsed.lastPos.x)) &&
          Number.isFinite(Number(parsed.lastPos.y)) &&
          Number.isFinite(Number(parsed.lastPos.z))
            ? {
                x: Number(parsed.lastPos.x),
                y: Number(parsed.lastPos.y),
                z: Number(parsed.lastPos.z),
                realm:
                  parsed.lastPos.realm === 'nexus'
                    ? 'nexus'
                    : 'world',
                yaw: Number.isFinite(Number(parsed.lastPos.yaw)) ? Number(parsed.lastPos.yaw) : 0,
              }
            : null,
        checkpointZone: ['sanctuary', 'mid_trench', 'chasm_entry', 'chasm_rest'].includes(parsed.checkpointZone)
          ? parsed.checkpointZone
          : 'sanctuary',
        playtimeSec: Math.max(0, Math.floor(Number(parsed.playtimeSec) || 0)),
        unlockedDrones: Array.isArray(parsed.unlockedDrones)
          ? [...new Set(parsed.unlockedDrones.filter((id) => ['bulwark', 'striker', 'siphon'].includes(id)))]
          : [],
        zone2Unlocked: Boolean(parsed.zone2Unlocked || (parsed.bossDefeats || 0) > 0),
        vexKharDefeated: Boolean(
          parsed.vexKharDefeated || parsed.zone2Unlocked || (parsed.bossDefeats || 0) > 0
        ),
        khorVexisDefeated: Boolean(parsed.khorVexisDefeated),
        midTrenchShortcutUnlocked: Boolean(parsed.midTrenchShortcutUnlocked),
        chasmShortcutUnlocked: Boolean(parsed.chasmShortcutUnlocked),
        claimedCaches: Array.isArray(parsed.claimedCaches)
          ? [...new Set(parsed.claimedCaches.filter((id) => typeof id === 'string'))]
          : [],
        claimedRelics: Array.isArray(parsed.claimedRelics)
          ? [...new Set(parsed.claimedRelics.filter((id) => typeof id === 'string'))]
          : [],
        claimedMilestones: Array.isArray(parsed.claimedMilestones)
          ? [...new Set(parsed.claimedMilestones.filter((id) => typeof id === 'string'))]
          : [],
        claimedObjectiveRewards: Array.isArray(parsed.claimedObjectiveRewards)
          ? [...new Set(parsed.claimedObjectiveRewards.filter((id) => typeof id === 'string'))]
          : [],
        collectedKeys: Array.isArray(parsed.collectedKeys)
          ? [...new Set(parsed.collectedKeys.filter((id) => typeof id === 'string'))]
          : [],
        activatedPylons: Array.isArray(parsed.activatedPylons)
          ? [...new Set(parsed.activatedPylons.filter((id) => typeof id === 'string'))]
          : [],
        unlockedGates: Array.isArray(parsed.unlockedGates)
          ? [...new Set(parsed.unlockedGates.filter((id) => typeof id === 'string'))]
          : [],
        brokenSecrets: Array.isArray(parsed.brokenSecrets)
          ? [...new Set(parsed.brokenSecrets.filter((id) => typeof id === 'string'))]
          : [],
        lootPityCount: Math.max(0, Number(parsed.lootPityCount || 0)),
        lootStats: {
          totalRolls: Math.max(0, Number(parsed.lootStats?.totalRolls || 0)),
          rareDrops: Math.max(0, Number(parsed.lootStats?.rareDrops || 0)),
          pityTriggers: Math.max(0, Number(parsed.lootStats?.pityTriggers || 0)),
          worldPickups: Math.max(0, Number(parsed.lootStats?.worldPickups || 0)),
        },
        fractureDrop:
          parsed.fractureDrop &&
          typeof parsed.fractureDrop === 'object' &&
          Number(parsed.fractureDrop.shards) > 0 &&
          Number.isFinite(Number(parsed.fractureDrop.x)) &&
          Number.isFinite(Number(parsed.fractureDrop.y)) &&
          Number.isFinite(Number(parsed.fractureDrop.z))
            ? {
                x: Number(parsed.fractureDrop.x),
                y: Number(parsed.fractureDrop.y),
                z: Number(parsed.fractureDrop.z),
                shards: Math.floor(Number(parsed.fractureDrop.shards)),
                zone: typeof parsed.fractureDrop.zone === 'string' ? parsed.fractureDrop.zone : 'shallows',
              }
            : null,
        codex: mergedCodex,
        rpg: mergedRpg,
      };
    } catch {
      this.state = this._defaultState();
    }
  }

  _save() {
    if (this._storage) {
      try {
        this._storage.setItem(this._storageKeyForSlot(), JSON.stringify(this.state));
      } catch {
        // Ignore quota errors
      }
    }
    this._emit();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    for (const fn of this._listeners) {
      try {
        fn(this.state, this.computeDerivedStats());
      } catch {
        // Keep store resilient
      }
    }
  }

  isUnlocked(nodeId) {
    return this.state.unlockedNodes.includes(nodeId);
  }

  canUnlock(nodeId) {
    const node = SKILL_NODE_MAP[nodeId];
    if (!node) return { ok: false, reason: 'unknown' };
    if (this.isUnlocked(nodeId)) return { ok: false, reason: 'unlocked' };
    if (node.parentId && !this.isUnlocked(node.parentId)) {
      return { ok: false, reason: 'parent-locked' };
    }
    if (this.state.shards < node.shardCost) {
      return { ok: false, reason: 'insufficient-shards' };
    }
    if (this.state.bossCores < node.bossCoreCost) {
      return { ok: false, reason: 'insufficient-cores' };
    }
    return { ok: true, reason: 'ready' };
  }

  unlockNode(nodeId) {
    const check = this.canUnlock(nodeId);
    if (!check.ok) return { unlocked: false, reason: check.reason, newlyLitSynergies: [] };

    const beforeSynergies = new Set(this.getActiveSynergies().map((s) => s.id));
    const node = SKILL_NODE_MAP[nodeId];
    this.state.shards -= node.shardCost;
    this.state.bossCores -= node.bossCoreCost;
    this.state.unlockedNodes = [...this.state.unlockedNodes, nodeId];

    const newlyLitSynergies = this.getActiveSynergies().filter((s) => !beforeSynergies.has(s.id));
    this._save();
    return { unlocked: true, node, newlyLitSynergies };
  }

  respec() {
    let refundedShards = 0;
    let refundedCores = 0;
    for (const id of this.state.unlockedNodes) {
      const node = SKILL_NODE_MAP[id];
      if (!node || id === 'genesis') continue;
      refundedShards += node.shardCost;
      refundedCores += node.bossCoreCost;
    }
    if (refundedShards === 0 && refundedCores === 0) {
      return { refundedShards: 0, refundedCores: 0 };
    }
    this.state.shards += refundedShards;
    this.state.bossCores += refundedCores;
    this.state.unlockedNodes = ['genesis'];
    this._save();
    return { refundedShards, refundedCores };
  }

  resetProfile() {
    const keepLocale = this.state.locale;
    const keepVoice = this.state.voiceMode;
    this.state = {
      ...this._defaultState(),
      locale: keepLocale,
      voiceMode: keepVoice,
    };
    this._save();
  }

  addShards(amount) {
    const val = Math.max(0, Math.round(Number(amount) || 0));
    if (val <= 0) return this.state.shards;
    this.state.shards += val;
    this._save();
    return this.state.shards;
  }

  setShards(amount) {
    this.state.shards = Math.max(0, Math.round(Number(amount) || 0));
    this._save();
    return this.state.shards;
  }

  unlockNexus() {
    if (this.state.nexusUnlocked) return false;
    this.state.nexusUnlocked = true;
    this._save();
    return true;
  }

  discoverZone(zoneId) {
    const allowed = [
      'sanctuary',
      'shallows',
      'canyon',
      'cathedral',
      'land',
      'air',
      'chasm',
      'chasm_rest',
      'arbitral_sanctum',
    ];
    if (!allowed.includes(zoneId)) return false;
    if (this.state.discoveredZones.includes(zoneId)) return false;
    this.state.discoveredZones = [...this.state.discoveredZones, zoneId];
    this._save();
    return true;
  }

  unlockDrone(droneId) {
    if (!['bulwark', 'striker', 'siphon'].includes(droneId)) return false;
    if (!Array.isArray(this.state.unlockedDrones)) this.state.unlockedDrones = [];
    if (this.state.unlockedDrones.includes(droneId)) return false;
    this.state.unlockedDrones = [...this.state.unlockedDrones, droneId];
    this.state.savedAt = new Date().toISOString();
    this._save();
    return true;
  }

  unlockAllDrones() {
    this.state.unlockedDrones = ['bulwark', 'striker', 'siphon'];
    this._save();
  }

  setCheckpointZone(zoneId) {
    this.state.checkpointZone = ['sanctuary', 'mid_trench', 'chasm_entry', 'chasm_rest'].includes(zoneId)
      ? zoneId
      : 'sanctuary';
    this._save();
  }

  setLastPos(pos, { realm = 'world', yaw = 0 } = {}) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) return;
    this.state.lastPos = {
      x: Number(pos.x.toFixed(2)),
      y: Number(pos.y.toFixed(2)),
      z: Number(pos.z.toFixed(2)),
      realm: realm === 'nexus' ? 'nexus' : 'world',
      yaw: Number.isFinite(yaw) ? Number(yaw.toFixed(3)) : 0,
    };
    this._save();
  }

  markMidTrenchShortcutUnlocked() {
    if (this.state.midTrenchShortcutUnlocked) return false;
    this.state.midTrenchShortcutUnlocked = true;
    this._save();
    return true;
  }

  claimCache(cacheId) {
    if (!cacheId) return false;
    if (!Array.isArray(this.state.claimedCaches)) this.state.claimedCaches = [];
    if (this.state.claimedCaches.includes(cacheId)) return false;
    this.state.claimedCaches = [...this.state.claimedCaches, cacheId];
    this._save();
    return true;
  }

  claimWorldRelic(relicId) {
    if (!relicId) return false;
    if (!Array.isArray(this.state.claimedRelics)) this.state.claimedRelics = [];
    if (this.state.claimedRelics.includes(relicId)) return false;
    this.state.claimedRelics = [...this.state.claimedRelics, relicId];
    if (!this.state.lootStats) {
      this.state.lootStats = { totalRolls: 0, rareDrops: 0, pityTriggers: 0, worldPickups: 0 };
    }
    this.state.lootStats.worldPickups += 1;
    this._save();
    return true;
  }

  collectDungeonKey(keyId) {
    if (!keyId) return false;
    if (!Array.isArray(this.state.collectedKeys)) this.state.collectedKeys = [];
    if (this.state.collectedKeys.includes(keyId)) return false;
    this.state.collectedKeys = [...this.state.collectedKeys, keyId];
    this._save();
    return true;
  }

  activateDungeonPylon(pylonId) {
    if (!pylonId) return false;
    if (!Array.isArray(this.state.activatedPylons)) this.state.activatedPylons = [];
    if (this.state.activatedPylons.includes(pylonId)) return false;
    this.state.activatedPylons = [...this.state.activatedPylons, pylonId];
    this._save();
    return true;
  }

  unlockDungeonGate(gateId) {
    if (!gateId) return false;
    if (!Array.isArray(this.state.unlockedGates)) this.state.unlockedGates = [];
    if (this.state.unlockedGates.includes(gateId)) return false;
    this.state.unlockedGates = [...this.state.unlockedGates, gateId];
    this._save();
    return true;
  }

  breakSecretWall(wallId) {
    if (!wallId) return false;
    if (!Array.isArray(this.state.brokenSecrets)) this.state.brokenSecrets = [];
    if (this.state.brokenSecrets.includes(wallId)) return false;
    this.state.brokenSecrets = [...this.state.brokenSecrets, wallId];
    this._save();
    return true;
  }

  claimDropMilestone(milestoneKey) {
    if (!milestoneKey) return false;
    if (!Array.isArray(this.state.claimedMilestones)) this.state.claimedMilestones = [];
    if (this.state.claimedMilestones.includes(milestoneKey)) return false;
    this.state.claimedMilestones = [...this.state.claimedMilestones, milestoneKey];
    this._save();
    return true;
  }

  recordLootRoll({ nextPityCount = 0, isRareOrBetter = false, wasPityTriggered = false } = {}) {
    this.state.lootPityCount = Math.max(0, Number(nextPityCount || 0));
    if (!this.state.lootStats) {
      this.state.lootStats = { totalRolls: 0, rareDrops: 0, pityTriggers: 0, worldPickups: 0 };
    }
    this.state.lootStats.totalRolls += 1;
    if (isRareOrBetter) this.state.lootStats.rareDrops += 1;
    if (wasPityTriggered) this.state.lootStats.pityTriggers += 1;
    this._save();
  }

  claimObjectiveReward(objectiveId, { shards = 0, socketCoreId = null } = {}) {
    if (!objectiveId) return false;
    if (!Array.isArray(this.state.claimedObjectiveRewards)) {
      this.state.claimedObjectiveRewards = [];
    }
    if (this.state.claimedObjectiveRewards.includes(objectiveId)) return false;
    this.state.claimedObjectiveRewards = [...this.state.claimedObjectiveRewards, objectiveId];
    if (shards > 0) this.state.shards += Math.round(shards);
    if (socketCoreId && SOCKET_CORE_MAP[socketCoreId]) {
      this.state.rpg.socketCores = [...(this.state.rpg.socketCores || []), socketCoreId];
    }
    this._save();
    return true;
  }

  markZone2Unlocked() {
    if (this.state.zone2Unlocked) return false;
    this.state.zone2Unlocked = true;
    this._save();
    return true;
  }

  markChasmShortcutUnlocked() {
    if (this.state.chasmShortcutUnlocked) return false;
    this.state.chasmShortcutUnlocked = true;
    this._save();
    return true;
  }

  markKhorVexisDefeated() {
    const first = !this.state.khorVexisDefeated;
    this.state.khorVexisDefeated = true;
    this.state.bossCores += 1;
    this.state.bossDefeats += 1;
    this.discoverZone('arbitral_sanctum');
    this.state.savedAt = new Date().toISOString();
    this._save();
    return first;
  }

  // --- RPG Equipment, Sockets, Crafting, Hybrid Evolution & Drone Upgrades ---

  addBiomeLoot({
    essenceKey = null,
    essenceAmt = 0,
    catalystKey = null,
    catalystAmt = 0,
    socketCoreId = null,
    item = null,
  } = {}) {
    const rpg = this.state.rpg;
    if (essenceKey && essenceAmt > 0 && essenceKey in rpg.essence) {
      rpg.essence[essenceKey] += Math.round(essenceAmt);
    }
    if (catalystKey && catalystAmt > 0 && catalystKey in rpg.catalysts) {
      rpg.catalysts[catalystKey] += Math.round(catalystAmt);
    }
    if (socketCoreId && SOCKET_CORE_MAP[socketCoreId]) {
      rpg.socketCores = [...(rpg.socketCores || []), socketCoreId];
    }
    if (item && item.uid) {
      rpg.inventory = [...rpg.inventory, item];
    }
    this._save();
  }

  unlockEvolutionTrait(traitId) {
    const trait = EVOLUTION_TRAIT_MAP[traitId];
    const rpg = this.state.rpg;
    if (!trait) return { ok: false, reason: 'unknown' };
    if (rpg.unlockedTraits.includes(traitId)) return { ok: false, reason: 'unlocked' };
    const avail = rpg.essence[trait.essenceKey] || 0;
    if (avail < trait.cost) return { ok: false, reason: 'insufficient-essence' };

    rpg.essence[trait.essenceKey] -= trait.cost;
    rpg.unlockedTraits = [...rpg.unlockedTraits, traitId];
    if (rpg.slottedTraits.length < 3) {
      rpg.slottedTraits = [...rpg.slottedTraits, traitId];
    }
    this._save();
    return { ok: true, trait };
  }

  toggleEvolutionSlot(traitId) {
    const rpg = this.state.rpg;
    if (!rpg.unlockedTraits.includes(traitId)) return { ok: false, reason: 'locked' };
    if (rpg.slottedTraits.includes(traitId)) {
      rpg.slottedTraits = rpg.slottedTraits.filter((id) => id !== traitId);
    } else {
      const next = [...rpg.slottedTraits, traitId];
      if (next.length > 3) next.shift();
      rpg.slottedTraits = next;
    }
    this._save();
    return { ok: true, slottedTraits: rpg.slottedTraits };
  }

  equipItem(uid) {
    const rpg = this.state.rpg;
    const item = rpg.inventory.find((it) => it.uid === uid);
    if (!item || !GEAR_SLOTS.includes(item.slot)) return { ok: false, reason: 'missing' };
    rpg.equipped[item.slot] = item.uid;
    this._save();
    return { ok: true, item };
  }

  craftGearItem(catalogId) {
    const tpl = GEAR_CATALOG_MAP[catalogId];
    const rpg = this.state.rpg;
    if (!tpl || !tpl.craftCost) return { ok: false, reason: 'not-craftable' };
    const cost = tpl.craftCost;
    if (this.state.shards < (cost.shards || 0)) return { ok: false, reason: 'insufficient-shards' };
    for (const key of ['abyssal_pearl', 'caldera_shard', 'tempest_crystal']) {
      if ((rpg.catalysts[key] || 0) < (cost[key] || 0)) {
        return { ok: false, reason: `insufficient-${key}` };
      }
    }
    this.state.shards -= cost.shards || 0;
    for (const key of ['abyssal_pearl', 'caldera_shard', 'tempest_crystal']) {
      if (cost[key]) rpg.catalysts[key] -= cost[key];
    }
    const inst = createItemInstance(catalogId);
    rpg.inventory = [...rpg.inventory, inst];
    rpg.equipped[inst.slot] = inst.uid;
    this._save();
    return { ok: true, item: inst };
  }

  craftSocketCore(coreId) {
    const core = SOCKET_CORE_MAP[coreId];
    const rpg = this.state.rpg;
    if (!core || !core.craftCost) return { ok: false, reason: 'unknown' };
    const cost = core.craftCost;
    if (this.state.shards < (cost.shards || 0)) return { ok: false, reason: 'insufficient-shards' };
    for (const key of ['abyssal_pearl', 'caldera_shard', 'tempest_crystal']) {
      if ((rpg.catalysts[key] || 0) < (cost[key] || 0)) {
        return { ok: false, reason: `insufficient-${key}` };
      }
    }
    this.state.shards -= cost.shards || 0;
    for (const key of ['abyssal_pearl', 'caldera_shard', 'tempest_crystal']) {
      if (cost[key]) rpg.catalysts[key] -= cost[key];
    }
    rpg.socketCores = [...rpg.socketCores, coreId];
    this._save();
    return { ok: true, core };
  }

  socketCoreIntoItem(itemUid, coreId) {
    const rpg = this.state.rpg;
    const item = rpg.inventory.find((it) => it.uid === itemUid);
    if (!item) return { ok: false, reason: 'missing-item' };
    if ((item.sockets?.length || 0) >= (item.maxSockets || 0)) return { ok: false, reason: 'sockets-full' };
    const idx = rpg.socketCores.indexOf(coreId);
    if (idx < 0) return { ok: false, reason: 'missing-core' };

    rpg.socketCores.splice(idx, 1);
    item.sockets = [...(item.sockets || []), coreId];
    this._save();
    return { ok: true, item };
  }

  upgradeDroneTier(droneId) {
    const rpg = this.state.rpg;
    if (!['bulwark', 'striker', 'siphon'].includes(droneId)) return { ok: false, reason: 'unknown' };
    const curTier = rpg.droneTiers[droneId] || 1;
    if (curTier >= 3) return { ok: false, reason: 'max-tier' };
    const nextTier = curTier + 1;
    const cost = DRONE_UPGRADE_COSTS[nextTier];
    const catKey =
      droneId === 'bulwark' ? 'abyssal_pearl' : droneId === 'striker' ? 'caldera_shard' : 'tempest_crystal';
    if (this.state.shards < cost.shards) return { ok: false, reason: 'insufficient-shards' };
    if ((rpg.catalysts[catKey] || 0) < cost.catalyst) return { ok: false, reason: 'insufficient-catalyst' };

    this.state.shards -= cost.shards;
    rpg.catalysts[catKey] -= cost.catalyst;
    rpg.droneTiers[droneId] = nextTier;
    this._save();
    return { ok: true, droneId, tier: nextTier };
  }

  markStrongholdCleared(biomeKey) {
    const rpg = this.state.rpg;
    if (!['fluid', 'land', 'air'].includes(biomeKey)) return false;
    if (rpg.clearedStrongholds[biomeKey]) return false;
    rpg.clearedStrongholds[biomeKey] = true;
    this._save();
    return true;
  }

  markApexDefeated() {
    this.state.rpg.apexDefeated = true;
    this.state.bossCores += 1;
    this._save();
  }

  getMaxSelectableDepth() {
    return Math.max(1, this.state.deepestDepthCleared + 1);
  }

  setCurrentDepth(depth) {
    const maxD = this.getMaxSelectableDepth();
    const clamped = Math.max(1, Math.min(maxD, Math.floor(Number(depth) || 1)));
    if (clamped !== this.state.currentDepth) {
      this.state.currentDepth = clamped;
      // Starting a new Endless Depth resets boss encounters for that Depth
      this.state.vexKharDefeated = false;
      this.state.khorVexisDefeated = false;
      this._save();
    }
    return clamped;
  }

  markVexKharDefeated() {
    this.state.vexKharDefeated = true;
    this.state.zone2Unlocked = true;
    this.state.nexusUnlocked = true;
    this.discoverZone('cathedral');
    this._save();
  }

  setFractureDrop(pos, shards, zone = 'shallows') {
    const amt = Math.max(0, Math.floor(Number(shards) || 0));
    if (!pos || amt <= 0) {
      this.clearFractureDrop();
      return;
    }
    this.state.fractureDrop = {
      x: Number(pos.x) || 0,
      y: Number(pos.y) || 0,
      z: Number(pos.z) || 0,
      shards: amt,
      zone: String(zone || 'shallows'),
    };
    this._save();
  }

  clearFractureDrop() {
    if (!this.state.fractureDrop) return;
    this.state.fractureDrop = null;
    this._save();
  }

  recordBossDefeat(depthCleared = this.state.currentDepth) {
    const d = Math.max(1, Math.floor(Number(depthCleared) || 1));
    this.state.bossDefeats += 1;
    this.state.bossCores += 1;
    this.state.nexusUnlocked = true;
    this.state.zone2Unlocked = true;
    this.state.vexKharDefeated = true;
    if (d > this.state.deepestDepthCleared) {
      this.state.deepestDepthCleared = d;
    }
    this.discoverZone('cathedral');
    this._save();
    return {
      bossCores: this.state.bossCores,
      deepestDepthCleared: this.state.deepestDepthCleared,
      nextUnlockedDepth: this.getMaxSelectableDepth(),
    };
  }

  setLocale(locale) {
    if (!PROTO_LOCALES.includes(locale)) return this.state.locale;
    this.state.locale = locale;
    this._save();
    return locale;
  }

  setVoiceMode(mode) {
    if (!VOICE_MODES.includes(mode)) return this.state.voiceMode;
    this.state.voiceMode = mode;
    this._save();
    return mode;
  }

  cycleVoiceMode() {
    const idx = (VOICE_MODES.indexOf(this.state.voiceMode) + 1) % VOICE_MODES.length;
    return this.setVoiceMode(VOICE_MODES[idx]);
  }

  getActiveSynergies(unlockedList = this.state.unlockedNodes) {
    const set = new Set(unlockedList);
    return SYNERGY_HYPEREDGES.filter((syn) => syn.requires.every((req) => set.has(req)));
  }

  getBranchRank(branchId, unlockedList = this.state.unlockedNodes) {
    const set = new Set(unlockedList);
    let rank = 0;
    for (const node of SKILL_NODES) {
      if (node.branchId === branchId && set.has(node.id)) {
        rank += 1;
      }
    }
    return rank;
  }

  /**
   * Computes live combat, locomotion, Droste, and XENOGLOSS stats.
   * Pass `overrideLevel0 = true` for standardized Any% (Base) TAS speedruns!
   */
  computeDerivedStats(overrideLevel0 = false) {
    const unlocked = overrideLevel0 ? ['genesis'] : this.state.unlockedNodes;
    const activeSynergies = this.getActiveSynergies(unlocked);
    const synIds = new Set(activeSynergies.map((s) => s.id));

    const stats = {
      maxIntegrity: 100,
      damageReduction: 0,
      knockbackReduction: 0,
      maxFlasks: 3,
      flaskHeal: 48,

      maxCharge: 100,
      chargeRegenRate: 30,
      chargeRegenDelay: 0.54,
      dashCost: 22,
      dashSpeedMult: 1.0,

      damageMult: 1.0,
      heavyDamageMult: 1.0,
      critMult: 1.75,
      staggerDurationBonus: 0,

      parryWindowBonus: 0,
      parryReflectDamage: 0,
      drosteDuration: 6.5,
      plungeDamageMult: 1.0,
      parryGrantsDroste: false,

      xenoglossRank: 0, // 0..3
      telegraphReadBonus: 0,
      shardBonusMult: 1.0,
      counterResonanceEnabled: false,

      // Synergy flags
      synergyPiezoAegis: synIds.has('syn_piezo_aegis'),
      synergyShatterSurge: synIds.has('syn_shatter_surge'),
      synergyPrismaticCleave: synIds.has('syn_prismatic_cleave'),
      synergyResonantEcho: synIds.has('syn_resonant_echo'),
      synergyHarmonicBastion: synIds.has('syn_harmonic_bastion'),
      activeSynergies,
      unlockedCount: Math.max(0, unlocked.length - 1),
    };

    let regenMultAdd = 0;
    let dashCostRed = 0;
    let regenDelayRed = 0;

    for (const id of unlocked) {
      const node = SKILL_NODE_MAP[id];
      if (!node || !node.deltas) continue;
      const d = node.deltas;
      if (d.maxIntegrity) stats.maxIntegrity += d.maxIntegrity;
      if (d.damageReduction) stats.damageReduction += d.damageReduction;
      if (d.knockbackReduction) stats.knockbackReduction += d.knockbackReduction;
      if (d.maxFlasks) stats.maxFlasks += d.maxFlasks;
      if (d.flaskHealBonus) stats.flaskHeal += d.flaskHealBonus;

      if (d.maxCharge) stats.maxCharge += d.maxCharge;
      if (d.chargeRegenMult) regenMultAdd += d.chargeRegenMult;
      if (d.dashCostReduction) dashCostRed += d.dashCostReduction;
      if (d.regenDelayReduction) regenDelayRed += d.regenDelayReduction;
      if (d.dashSpeedMult) stats.dashSpeedMult += d.dashSpeedMult;

      if (d.damageMult) stats.damageMult += d.damageMult;
      if (d.heavyDamageMult) stats.heavyDamageMult += d.heavyDamageMult;
      if (d.critBonusMult) stats.critMult += d.critBonusMult;
      if (d.staggerDurationBonus) stats.staggerDurationBonus += d.staggerDurationBonus;

      if (d.parryWindowBonus) stats.parryWindowBonus += d.parryWindowBonus;
      if (d.parryReflectDamage) stats.parryReflectDamage += d.parryReflectDamage;
      if (d.drosteDurationBonus) stats.drosteDuration += d.drosteDurationBonus;
      if (d.plungeDamageMult) stats.plungeDamageMult += d.plungeDamageMult;
      if (d.parryGrantsDroste) stats.parryGrantsDroste = true;

      if (d.xenoglossRank) stats.xenoglossRank += d.xenoglossRank;
      if (d.telegraphReadBonus) stats.telegraphReadBonus += d.telegraphReadBonus;
      if (d.shardBonusMult) stats.shardBonusMult += d.shardBonusMult;
      if (d.counterResonanceEnabled) stats.counterResonanceEnabled = true;
    }

    if (stats.synergyResonantEcho) {
      stats.drosteDuration += 1.5;
    }

    // Merge RPG Equipment + Socket Cores + 3-Slot Hybrid Evolution modifiers (skipped in Any% Level-0 TAS!)
    const rpgMods = overrideLevel0
      ? computeRpgLoadoutModifiers(null)
      : computeRpgLoadoutModifiers(this.state.rpg);

    if (!overrideLevel0) {
      // Only add non-starter RPG bonuses if player actually upgraded/slotted gear or traits,
      // keeping fresh Level-0 baseline maxIntegrity=100 / maxCharge=100 for existing progression invariants!
      const hasCustomBuild =
        (this.state.rpg?.slottedTraits?.length || 0) > 0 ||
        (this.state.rpg?.inventory?.length || 0) > 4 ||
        Object.values(this.state.rpg?.inventory || []).some((it) => (it.sockets?.length || 0) > 0);
      if (hasCustomBuild) {
        stats.maxIntegrity += rpgMods.maxIntegrity;
        stats.damageReduction += rpgMods.damageReduction;
        stats.knockbackReduction += rpgMods.knockbackReduction;
        stats.maxCharge += rpgMods.maxCharge;
        regenMultAdd += rpgMods.chargeRegenMult;
        dashCostRed += rpgMods.dashCostReduction;
        stats.dashSpeedMult += rpgMods.dashSpeedMult;
        stats.damageMult += rpgMods.damageMult;
        stats.heavyDamageMult += rpgMods.heavyDamageMult;
        stats.staggerDurationBonus += rpgMods.staggerDurationBonus;
      }
    }

    stats.rangedDamageMult = 1.0 + (overrideLevel0 ? 0 : rpgMods.rangedDamageMult);
    stats.dronePowerMult = overrideLevel0 ? 1.0 : rpgMods.dronePowerMult;
    stats.droneTiers = rpgMods.droneTiers;
    stats.biomeMods = {
      swimSpeedMult: overrideLevel0 ? 1.0 : rpgMods.swimSpeedMult,
      landSpeedMult: overrideLevel0 ? 1.0 : rpgMods.landSpeedMult,
      jumpMult: overrideLevel0 ? 1.0 : rpgMods.jumpMult,
      glideEfficiency: overrideLevel0 ? 1.0 : rpgMods.glideEfficiency,
      trueFlightUnlocked: overrideLevel0 ? false : rpgMods.trueFlightUnlocked,
      currentResistance: overrideLevel0 ? 0 : rpgMods.currentResistance,
      heavyWeightSink: overrideLevel0 ? 0 : rpgMods.heavyWeightSink,
      airMaxJumps: overrideLevel0 ? 1 : rpgMods.airMaxJumps,
    };
    stats.rigAttachments = rpgMods.rigAttachments;

    stats.chargeRegenRate = Math.round(30 * (1 + regenMultAdd));
    stats.dashCost = Math.max(10, Math.round(22 * (1 - dashCostRed)));
    stats.chargeRegenDelay = Number(Math.max(0.2, 0.54 * (1 - regenDelayRed)).toFixed(3));
    stats.damageReduction = Math.min(0.65, Number(stats.damageReduction.toFixed(3)));
    stats.knockbackReduction = Math.min(0.65, Number(stats.knockbackReduction.toFixed(3)));
    stats.xenoglossRank = Math.min(3, stats.xenoglossRank);

    return stats;
  }

  /**
   * Previews the derived stats if `nodeId` were unlocked on top of the current build.
   */
  previewStatsWithNode(nodeId) {
    if (!SKILL_NODE_MAP[nodeId] || this.isUnlocked(nodeId)) {
      return this.computeDerivedStats();
    }
    const prev = this.state.unlockedNodes;
    this.state.unlockedNodes = [...prev, nodeId];
    const nextStats = this.computeDerivedStats();
    this.state.unlockedNodes = prev;
    return nextStats;
  }
}
