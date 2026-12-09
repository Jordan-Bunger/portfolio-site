/**
 * Pure-JS Hypergraph-Aligned Ambient Harmony & Smart Ducking Engine
 * (Zero DOM / WebGL / Web Audio dependencies — 100% unit-testable in Node)
 *
 * Derives each scene's tonal center, warm pad chord voicing, harmonic density,
 * generative motif scale, aesthetic timbre tint, and smart foreground ducking /
 * scale-lock directly from:
 *  1. Active node's hyperedge membership in `NAV_HYPEREDGES` (navigationHypergraph.js)
 *  2. Active mathematical hypergraph properties (Helly, self-duality, edge/vertex density)
 *  3. Active visual aesthetic (`midnight` .. `risograph`)
 *  4. Foreground synthesizer state (`hypergraphAudio.js` — Encyclopedia / Random / Lissajous / Loom)
 */

import {
  NAV_NODES,
  NAV_HYPEREDGES,
  resolveCurrentNavNodeId,
} from './navigationHypergraph.js';
import {
  buildPatchHarmonyOverride,
  validateSoundtrackPatch,
} from './soundtrackPatch.js';

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/**
 * Scale definitions mirroring `hypergraphAudio.js` SCALE_MODES so this pure-JS math
 * module stays completely decoupled from browser Web Audio / localStorage globals.
 */
export const FOREGROUND_SCALE_DEFS = Object.freeze({
  pentatonic: {
    id: 'pentatonic',
    label: 'Pentatonic',
    type: 'semitones',
    steps: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21],
    padIntervals: [0, 7, 12, 14, 16], // Root, 5th, 8ve, 9th, 10th (warm open C6/9)
  },
  lydian: {
    id: 'lydian',
    label: 'Lydian',
    type: 'semitones',
    steps: [0, 2, 4, 6, 7, 9, 11, 12, 14, 16],
    padIntervals: [0, 7, 11, 16, 18], // Root, 5th, maj7, 10th, #11
  },
  dorian: {
    id: 'dorian',
    label: 'Dorian',
    type: 'semitones',
    steps: [0, 2, 3, 5, 7, 9, 10, 12, 14, 15],
    padIntervals: [0, 7, 10, 14, 15], // Root, 5th, m7, 9th, m10
  },
  harmonic: {
    id: 'harmonic',
    label: 'Harmonic Series',
    type: 'ratios',
    steps: [1, 9 / 8, 5 / 4, 3 / 2, 7 / 4, 2, 9 / 4, 5 / 2, 3, 7 / 2],
    padRatios: [1, 3 / 2, 2, 9 / 4, 5 / 2], // Pure just-intonation chord
  },
  dissonant: {
    id: 'dissonant',
    label: 'Chromatic',
    type: 'semitones',
    steps: [0, 1, 6, 7, 8, 11, 13, 18, 19, 23],
    padIntervals: [0, 7, 12, 13, 18], // Grounded P5 core + ethereal b9/#11 whisper
  },
});

/**
 * Musical signatures for every thematic hyperedge in `NAV_HYPEREDGES`.
 * Keys sit in a tightly consonant circle-of-fifths neighborhood (C, D, E, F, G, A)
 * so crossfading between any two scenes always resolves gracefully.
 */
export const HYPEREDGE_HARMONY_PROFILES = Object.freeze({
  'trail-overview': {
    id: 'trail-overview',
    name: 'Portfolio Highlights',
    rootMidi: 48, // C3 (130.81 Hz)
    modeName: 'Ionian',
    chordSymbol: 'Cmaj9',
    padIntervals: [0, 7, 11, 14, 16],
    motifIntervals: [0, 2, 4, 7, 9, 11, 14, 16],
    warmth: 0.56,
    density: 0.45,
    driftRate: 0.24,
    accent: '#38bdf8',
  },
  'trail-duality': {
    id: 'trail-duality',
    name: 'Duality Trail',
    rootMidi: 50, // D3 (146.83 Hz)
    modeName: 'Dorian',
    chordSymbol: 'Dm9',
    padIntervals: [0, 7, 10, 14, 17],
    motifIntervals: [0, 2, 3, 5, 7, 9, 10, 14],
    warmth: 0.52,
    density: 0.52,
    driftRate: 0.3,
    accent: '#00b4ff',
  },
  'trail-extremal': {
    id: 'trail-extremal',
    name: 'Extremal Counterexamples',
    rootMidi: 45, // A2 (110.00 Hz)
    modeName: 'Aeolian',
    chordSymbol: 'Am11',
    padIntervals: [0, 7, 10, 14, 17],
    motifIntervals: [0, 2, 3, 7, 8, 10, 12, 14],
    warmth: 0.44,
    density: 0.62,
    driftRate: 0.36,
    accent: '#fbbf24',
  },
  'trail-systems': {
    id: 'trail-systems',
    name: 'Data & Systems Architecture',
    rootMidi: 43, // G2 (98.00 Hz)
    modeName: 'Mixolydian',
    chordSymbol: 'Gsus9',
    padIntervals: [0, 7, 12, 14, 19],
    motifIntervals: [0, 2, 5, 7, 9, 10, 14, 16],
    warmth: 0.58,
    density: 0.56,
    driftRate: 0.34,
    accent: '#22d3ee',
  },
  'trail-topology': {
    id: 'trail-topology',
    name: 'Higher-Order Topology',
    rootMidi: 53, // F3 (174.61 Hz) -> sub-folded cleanly in engine
    modeName: 'Lydian',
    chordSymbol: 'Fmaj7♯11',
    padIntervals: [0, 7, 11, 16, 18],
    motifIntervals: [0, 2, 4, 6, 7, 9, 11, 14],
    warmth: 0.64,
    density: 0.5,
    driftRate: 0.26,
    accent: '#c084fc',
  },
  'trail-algebra': {
    id: 'trail-algebra',
    name: 'Combinatorial Algebra',
    rootMidi: 52, // E3 (164.81 Hz)
    modeName: 'Phrygian Sus',
    chordSymbol: 'Em9(add11)',
    padIntervals: [0, 7, 10, 14, 17],
    motifIntervals: [0, 2, 3, 5, 7, 10, 12, 15],
    warmth: 0.48,
    density: 0.56,
    driftRate: 0.32,
    accent: '#34d399',
  },
  'trail-acoustics': {
    id: 'trail-acoustics',
    name: 'Acoustic & Generative Math',
    rootMidi: 48, // C3 (130.81 Hz)
    modeName: 'Pentatonic',
    chordSymbol: 'C6/9',
    padIntervals: [0, 7, 9, 14, 16],
    motifIntervals: [0, 2, 4, 7, 9, 12, 14, 16],
    warmth: 0.65,
    density: 0.48,
    driftRate: 0.28,
    accent: '#a78bfa',
  },
  'trail-games': {
    id: 'trail-games',
    name: 'Interactive Games & Puzzles',
    rootMidi: 55, // G3 (196.00 Hz -> folded warm G2/G3)
    modeName: 'Lydian Pentatonic',
    chordSymbol: 'Gmaj9',
    padIntervals: [0, 7, 11, 14, 16],
    motifIntervals: [0, 2, 4, 6, 7, 9, 11, 14],
    warmth: 0.62,
    density: 0.54,
    driftRate: 0.3,
    accent: '#34d399',
  },
  'trail-data-ai': {
    id: 'trail-data-ai',
    name: 'Data & AI Engineering Encyclopedia',
    rootMidi: 50, // D3 (146.83 Hz)
    modeName: 'Lydian',
    chordSymbol: 'Dmaj9♯11',
    padIntervals: [0, 7, 11, 14, 18],
    motifIntervals: [0, 2, 4, 6, 7, 9, 11, 14],
    warmth: 0.6,
    density: 0.52,
    driftRate: 0.28,
    accent: '#e879f9',
  },
});

/**
 * Subtle sonic tint profiles for all 8 visual aesthetics so the generative pad
 * and glassy motifs feel organically married to the active visual atmosphere.
 */
export const AESTHETIC_TIMBRE_TINTS = Object.freeze({
  midnight: {
    id: 'midnight',
    label: 'Sapphire Glass',
    cutoffMult: 1.0,
    warmthOffset: 0.0,
    shimmerMult: 1.0,
    motifBrightness: 1.0,
    detuneCents: 6.0,
    subGainMult: 1.0,
  },
  'neon-mesh': {
    id: 'neon-mesh',
    label: 'Crystalline Vector',
    cutoffMult: 1.24,
    warmthOffset: 0.08,
    shimmerMult: 1.25,
    motifBrightness: 1.22,
    detuneCents: 4.0,
    subGainMult: 0.9,
  },
  'atelier-light': {
    id: 'atelier-light',
    label: 'Warm Vellum',
    cutoffMult: 0.84,
    warmthOffset: -0.06,
    shimmerMult: 0.72,
    motifBrightness: 0.82,
    detuneCents: 4.5,
    subGainMult: 0.92,
  },
  'monochrome-noir': {
    id: 'monochrome-noir',
    label: 'Deep Silver',
    cutoffMult: 0.72,
    warmthOffset: -0.14,
    shimmerMult: 0.62,
    motifBrightness: 0.76,
    detuneCents: 8.5,
    subGainMult: 1.15,
  },
  synthwave: {
    id: 'synthwave',
    label: 'Analog Chorus',
    cutoffMult: 1.18,
    warmthOffset: 0.06,
    shimmerMult: 1.22,
    motifBrightness: 1.14,
    detuneCents: 11.5,
    subGainMult: 1.08,
  },
  blueprint: {
    id: 'blueprint',
    label: 'Cyanotype Fifths',
    cutoffMult: 0.96,
    warmthOffset: -0.02,
    shimmerMult: 0.88,
    motifBrightness: 0.95,
    detuneCents: 3.0,
    subGainMult: 0.96,
  },
  bioluminescent: {
    id: 'bioluminescent',
    label: 'Abyssal Shimmer',
    cutoffMult: 0.9,
    warmthOffset: 0.04,
    shimmerMult: 1.32,
    motifBrightness: 1.08,
    detuneCents: 9.0,
    subGainMult: 1.12,
  },
  risograph: {
    id: 'risograph',
    label: 'Matte Ink',
    cutoffMult: 0.78,
    warmthOffset: -0.1,
    shimmerMult: 0.58,
    motifBrightness: 0.78,
    detuneCents: 3.8,
    subGainMult: 0.88,
  },
});

export const DUCKING_DEFAULTS = Object.freeze({
  duckedGainMult: 0.28, // ~ -11 dB attenuation when foreground audio plays
  unduckedGainMult: 1.0,
  duckAttackSec: 0.24,
  duckReleaseSec: 0.95,
  sceneCrossfadeSec: 0.72,
  lockRetuneSec: 0.3,
});

export function clamp01(value, fallback = 0.5) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function midiToFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidi(freq) {
  if (!Number.isFinite(freq) || freq <= 0) return 48;
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteName(midi) {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function frequencyToNoteLabel(freq) {
  if (!Number.isFinite(freq) || freq <= 0) return 'C3';
  return midiToNoteName(frequencyToMidi(freq));
}

/**
 * Folds a frequency by octaves into a warm ambient pad fundamental range `[minHz, maxHz]`.
 */
export function foldFrequencyToRange(freq, minHz = 82.41, maxHz = 196.0) {
  if (!Number.isFinite(freq) || freq <= 0) return 130.81;
  let f = freq;
  let guard = 0;
  while (f > maxHz && guard < 8) {
    f *= 0.5;
    guard += 1;
  }
  while (f < minHz && guard < 16) {
    f *= 2;
    guard += 1;
  }
  return f;
}

/**
 * Returns the visual aesthetic timbre tint for an aesthetic ID.
 */
export function getAestheticTimbreTint(aestheticId = 'midnight') {
  return AESTHETIC_TIMBRE_TINTS[aestheticId] || AESTHETIC_TIMBRE_TINTS.midnight;
}

/**
 * Computes normalized hyperedge memberships for a `NAV_NODES` vertex using
 * inverse-cardinality specificity weighting:
 *   w_eff(e) = weight(e) / sqrt(|e|)
 *
 * This mirrors Zhou–Huang–Schölkopf hyperedge normalization so specialized trails
 * (e.g. Duality Trail, Extremal Counterexamples) take harmonic lead over broad hubs
 * while still blending all shared trails smoothly.
 */
export function getHyperedgeMemberships(nodeId) {
  const hits = [];
  for (const edge of NAV_HYPEREDGES) {
    if (!edge.members.includes(nodeId)) continue;
    const size = Math.max(1, edge.members.length);
    const rawWeight = (edge.weight || 1.0) / Math.sqrt(size);
    const profile =
      HYPEREDGE_HARMONY_PROFILES[edge.id] || HYPEREDGE_HARMONY_PROFILES['trail-overview'];
    hits.push({
      id: edge.id,
      name: edge.name,
      weight: edge.weight || 1.0,
      cardinality: size,
      rawWeight,
      profile,
    });
  }

  if (hits.length === 0) {
    const fallback = HYPEREDGE_HARMONY_PROFILES['trail-overview'];
    return [
      {
        id: fallback.id,
        name: fallback.name,
        weight: 1.0,
        cardinality: 1,
        rawWeight: 1.0,
        normalizedWeight: 1.0,
        profile: fallback,
      },
    ];
  }

  const total = hits.reduce((acc, h) => acc + h.rawWeight, 0) || 1;
  hits.sort((a, b) => b.rawWeight - a.rawWeight);

  return hits.map((h) => ({
    ...h,
    normalizedWeight: Number((h.rawWeight / total).toFixed(4)),
  }));
}

/**
 * Derives a warm, consonant ambient chord & motif palette locked directly to
 * `hypergraphAudio.js`'s active `rootFreq` and `scaleType`.
 */
export function buildForegroundLockedHarmony({
  rootFreq = 261.63,
  scaleType = 'pentatonic',
} = {}) {
  const scale = FOREGROUND_SCALE_DEFS[scaleType] || FOREGROUND_SCALE_DEFS.pentatonic;
  const padRootHz = foldFrequencyToRange(rootFreq * 0.5, 82.41, 185.0);
  const subDroneHz = foldFrequencyToRange(padRootHz * 0.5, 55.0, 110.0);

  let padFrequencies;
  let motifFrequencies;
  if (scale.type === 'ratios') {
    padFrequencies = scale.padRatios.map((r) => Number((padRootHz * r).toFixed(3)));
    motifFrequencies = scale.steps.slice(0, 8).map((r) => Number((padRootHz * 2 * r).toFixed(3)));
  } else {
    padFrequencies = scale.padIntervals.map((st) =>
      Number((padRootHz * Math.pow(2, st / 12)).toFixed(3))
    );
    motifFrequencies = scale.steps.slice(0, 8).map((st) =>
      Number((padRootHz * 2 * Math.pow(2, st / 12)).toFixed(3))
    );
  }

  const rootNote = frequencyToNoteLabel(rootFreq);
  const padRootNote = frequencyToNoteLabel(padRootHz);

  return {
    rootHz: Number(padRootHz.toFixed(3)),
    subDroneHz: Number(subDroneHz.toFixed(3)),
    rootNote,
    padRootNote,
    chordLabel: `${rootNote} ${scale.label}`,
    modeName: scale.label,
    scaleType: scale.id,
    padFrequencies,
    motifFrequencies,
  };
}

/**
 * Resolves the complete harmonic, timbre, and ducking state for the ambient soundtrack.
 */
export function resolveSceneHarmony({
  sceneName = 'Home',
  snapshot = null,
  hypergraph = null,
  aestheticId = 'midnight',
  foregroundAudio = null, // { isPlaying: boolean, rootFreq?: number, scaleType?: string }
  userWarmth = 0.55,
  userDensity = 0.5,
  customPatch = null, // Optional P7 validated DSP patch when followScene === false
} = {}) {
  const navNodeId = resolveCurrentNavNodeId(sceneName, snapshot);
  const navNode = NAV_NODES.find((n) => n.id === navNodeId) || NAV_NODES[0];
  const memberships = getHyperedgeMemberships(navNodeId);
  const primary = memberships[0];
  const primaryProfile = primary.profile;

  // Weighted blend of warmth, density, and drift across all containing hyperedges
  let blendedWarmth = 0;
  let blendedDensity = 0;
  let blendedDrift = 0;
  for (const m of memberships) {
    blendedWarmth += m.profile.warmth * m.normalizedWeight;
    blendedDensity += m.profile.density * m.normalizedWeight;
    blendedDrift += m.profile.driftRate * m.normalizedWeight;
  }

  // Merge secondary hyperedge color tone into the 5th pad voice when a node sits at
  // the intersection of 2+ hyperedges (makes multi-trail hubs harmonically richer!).
  const padIntervals = [...primaryProfile.padIntervals];
  const motifSet = new Set(primaryProfile.motifIntervals);

  if (memberships.length > 1) {
    const secondary = memberships[1];
    const semiDelta = ((secondary.profile.rootMidi - primaryProfile.rootMidi) % 12 + 12) % 12;
    // Pick a consonant upper extension from the secondary hyperedge (avoiding harsh m2 clashes)
    const consonantExtensions = [2, 4, 5, 7, 9, 11];
    const mappedExt = semiDelta === 0 ? 14 : 12 + semiDelta;
    if (consonantExtensions.includes(semiDelta) && !padIntervals.includes(mappedExt)) {
      padIntervals[padIntervals.length - 1] = mappedExt;
    }
    for (const iv of secondary.profile.motifIntervals.slice(0, 4)) {
      const shifted = (iv + semiDelta) % 12;
      if (consonantExtensions.includes(shifted) || shifted === 0) {
        motifSet.add(shifted + 12);
      }
    }
  }

  // Active mathematical hypergraph property modulation (subtle, musical)
  let mathColorTag = null;
  if (hypergraph) {
    const props = hypergraph.properties || {};
    const numEdges = Number(hypergraph.numEdges) || 0;
    const numVertices = Number(hypergraph.numVertices) || 0;

    if (props.isHelly === false) {
      // Non-Helly hollow core -> add suspended 4th/11th openness
      padIntervals[3] = 17;
      blendedDrift = Math.min(0.6, blendedDrift + 0.06);
      mathColorTag = 'Non-Helly Sus11';
    } else if (props.isSelfDual) {
      // Self-dual symmetry -> pure open fifth / ninth mirror
      padIntervals[2] = 12;
      padIntervals[3] = 14;
      mathColorTag = 'Self-Dual Mirror';
    }

    if (numEdges > 0 && numVertices > 0) {
      const structuralRatio = Math.min(1, (numEdges + numVertices) / 14);
      blendedDensity = clamp01(blendedDensity * 0.72 + structuralRatio * 0.28, blendedDensity);
    }
  }

  const baseRootHz = foldFrequencyToRange(midiToFrequency(primaryProfile.rootMidi), 87.31, 174.61);
  const subDroneHz = foldFrequencyToRange(baseRootHz * 0.5, 55.0, 110.0);

  let padFrequencies = padIntervals.map((st) =>
    Number((baseRootHz * Math.pow(2, st / 12)).toFixed(3))
  );
  let motifFrequencies = Array.from(motifSet)
    .sort((a, b) => a - b)
    .map((st) => Number((baseRootHz * 2 * Math.pow(2, st / 12)).toFixed(3)));

  let rootHz = Number(baseRootHz.toFixed(3));
  let finalSubHz = Number(subDroneHz.toFixed(3));
  let chordLabel = primaryProfile.chordSymbol;
  let modeName = primaryProfile.modeName;
  let harmonicLocked = false;
  let patchLocked = false;
  let duckGain = DUCKING_DEFAULTS.unduckedGainMult;
  let motifsAllowed = true;

  // Optional P7 custom prompt/manual patch lock (yields to foreground harmonic lock if workbench plays)
  if (customPatch && customPatch.followScene === false) {
    const cleanPatch = validateSoundtrackPatch(customPatch).patch;
    const override = buildPatchHarmonyOverride(cleanPatch);
    rootHz = override.rootHz;
    finalSubHz = override.subDroneHz;
    padFrequencies = override.padFrequencies;
    motifFrequencies = override.motifFrequencies;
    chordLabel = override.chordLabel;
    modeName = override.modeName;
    patchLocked = true;
  }

  // Smart Complementary Ducking & Harmonic Lock whenever foreground audio plays
  if (foregroundAudio?.isPlaying) {
    const locked = buildForegroundLockedHarmony({
      rootFreq: foregroundAudio.rootFreq,
      scaleType: foregroundAudio.scaleType,
    });
    rootHz = locked.rootHz;
    finalSubHz = locked.subDroneHz;
    padFrequencies = locked.padFrequencies;
    motifFrequencies = locked.motifFrequencies;
    chordLabel = locked.chordLabel;
    modeName = locked.modeName;
    harmonicLocked = true;
    duckGain = DUCKING_DEFAULTS.duckedGainMult;
    motifsAllowed = false;
  }

  // Blend hyperedge character with user 3D dial settings + active visual aesthetic tint
  const tint = getAestheticTimbreTint(aestheticId);
  const uWarmth = clamp01(userWarmth, 0.55);
  const uDensity = clamp01(userDensity, 0.5);

  const effectiveWarmth = clamp01(blendedWarmth * 0.35 + uWarmth * 0.65 + tint.warmthOffset, 0.55);
  const effectiveDensity = clamp01(blendedDensity * 0.32 + uDensity * 0.68, 0.5);

  // Filter cutoff sweeps smoothly from warm muffled 320 Hz up to luminous 2600 Hz
  // (or uses the validated P7 patch cutoff directly when active, softened during foreground lock)
  const baseCutoffHz =
    customPatch && Number.isFinite(customPatch.filterCutoffHz)
      ? Math.max(180, Math.min(5200, customPatch.filterCutoffHz)) * (0.86 + tint.cutoffMult * 0.14)
      : 320 * Math.pow(2600 / 320, effectiveWarmth) * tint.cutoffMult;
  const maxCutoffCap = customPatch ? 5200 : 3400;
  const minCutoffFloor = customPatch ? 180 : 260;
  const filterCutoffHz = Math.round(
    Math.max(
      minCutoffFloor,
      Math.min(maxCutoffCap, harmonicLocked ? baseCutoffHz * 0.72 : baseCutoffHz)
    )
  );
  const filterQ =
    customPatch && Number.isFinite(customPatch.filterQ)
      ? Math.max(0.5, Math.min(8.5, Number(customPatch.filterQ)))
      : Number((0.85 + effectiveWarmth * 0.95).toFixed(2));
  const effectiveShimmerWet =
    customPatch && Number.isFinite(customPatch.shimmerWet)
      ? Number(Math.max(0, Math.min(0.45, customPatch.shimmerWet)).toFixed(3))
      : Number(Math.min(0.32, (0.11 + effectiveDensity * 0.12) * tint.shimmerMult).toFixed(3));

  // Generative motif interval range (ms): sparse & meditative (higher density -> more frequent)
  const motifIntervalMs = Math.round(9200 - effectiveDensity * 5600);

  return {
    sceneName,
    navNodeId,
    navNodeTitle: navNode?.title || sceneName,
    accent: primaryProfile.accent || navNode?.accent || '#38bdf8',
    primaryTrailId: primary.id,
    primaryTrailName: primary.name,
    trails: memberships.map((m) => ({
      id: m.id,
      name: m.name,
      weight: m.normalizedWeight,
      accent: m.profile.accent,
    })),
    rootHz,
    subDroneHz: finalSubHz,
    rootNote: frequencyToNoteLabel(rootHz),
    chordLabel,
    modeName,
    mathColorTag,
    padFrequencies,
    motifFrequencies,
    warmth: Number(effectiveWarmth.toFixed(3)),
    density: Number(effectiveDensity.toFixed(3)),
    driftRate: Number(blendedDrift.toFixed(3)),
    filterCutoffHz,
    filterQ,
    motifIntervalMs,
    aestheticId: tint.id,
    aestheticTimbreLabel: tint.label,
    detuneCents: tint.detuneCents,
    shimmerWet: effectiveShimmerWet,
    motifBrightness: tint.motifBrightness,
    subGainMult: tint.subGainMult,
    harmonicLocked,
    patchLocked,
    duckGain,
    motifsAllowed,
  };
}

/**
 * Deterministic voice-leading picker for sparse generative ambient motifs.
 * Favors small stepwise or fifth leaps within `motifFrequencies` so phrases feel composed.
 */
export function pickNextMotifFrequency(motifFrequencies, prevIndex = -1, stepSeed = 0) {
  if (!Array.isArray(motifFrequencies) || motifFrequencies.length === 0) {
    return { index: 0, frequency: 261.63, octaveBoost: 1 };
  }
  const n = motifFrequencies.length;
  // Deterministic golden-ratio Weyl hash in [0, 1)
  const u = (((Math.abs(stepSeed) + 1) * 0.61803398875) % 1 + 1) % 1;

  let nextIdx;
  if (prevIndex < 0 || prevIndex >= n) {
    nextIdx = Math.floor(u * n) % n;
  } else {
    // Musical intervals: -2, -1, +1, +2, +3 (prefer smooth melodic motion)
    const leaps = [-2, -1, 1, 2, 3, -1, 1];
    const leap = leaps[Math.floor(u * leaps.length) % leaps.length];
    nextIdx = ((prevIndex + leap) % n + n) % n;
  }

  // Occasional upper-octave crystalline shimmer on 1 out of 5 phrases
  const octaveBoost = u > 0.8 ? 2 : 1;
  const freq = motifFrequencies[nextIdx] * octaveBoost;

  return {
    index: nextIdx,
    frequency: Number(freq.toFixed(3)),
    octaveBoost,
  };
}
