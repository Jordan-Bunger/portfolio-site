/**
 * Pure-JS Copyright-Safe Soundtrack DSP Patch Schema, Groove Sequencer & Local Mood Compiler
 * (Zero DOM / WebGL / Web Audio dependencies — 100% unit-testable in Node)
 *
 * Guarantees copyright safety by construction:
 * - Natural-language mood/style prompts (both local deterministic and Gemini structured
 *   output) can ONLY emit bounded Web Audio synthesis & music-theory parameters.
 * - Zero copyrighted waveforms, sample URLs, or external audio buffers exist anywhere
 *   in the pipeline.
 * - Every field is strictly allowlisted and clamped inside safe musical/acoustic bounds
 *   (including filter resonance Q <= 8.5 to prevent Web Audio biquad self-oscillation).
 */

function clamp01(value, fallback = 0.5) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function midiToFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function foldFrequencyToRange(freq, minHz = 82.41, maxHz = 196.0) {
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

export const PATCH_BOUNDS = Object.freeze({
  bpm: Object.freeze({ min: 55, max: 160, default: 96 }),
  swing: Object.freeze({ min: 0.0, max: 0.45, default: 0.08 }),
  filterCutoffHz: Object.freeze({ min: 180, max: 5200, default: 1180 }),
  filterQ: Object.freeze({ min: 0.5, max: 8.5, default: 1.25 }),
  shimmerWet: Object.freeze({ min: 0.0, max: 0.45, default: 0.2 }),
  drive: Object.freeze({ min: 0.0, max: 0.35, default: 0.05 }),
  stem: Object.freeze({ min: 0.0, max: 1.0 }),
});

export const DECK_MODES = Object.freeze(['ambient', 'rhythmic']);

export const ROOT_NOTES = Object.freeze([
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
]);

const ROOT_NOTE_MIDI_C3 = Object.freeze({
  C: 48,
  'C#': 49,
  D: 50,
  Eb: 51,
  E: 52,
  F: 53,
  'F#': 54,
  G: 43,
  Ab: 44,
  A: 45,
  Bb: 46,
  B: 47,
});

const ROOT_NOTE_ALIASES = Object.freeze({
  c: 'C',
  'c#': 'C#',
  db: 'C#',
  d: 'D',
  'd#': 'Eb',
  eb: 'Eb',
  e: 'E',
  f: 'F',
  'f#': 'F#',
  gb: 'F#',
  g: 'G',
  'g#': 'Ab',
  ab: 'Ab',
  a: 'A',
  'a#': 'Bb',
  bb: 'Bb',
  b: 'B',
});

export const SCALE_DEFINITIONS = Object.freeze({
  ionian: {
    id: 'ionian',
    label: 'Ionian',
    chordSuffix: 'maj9',
    type: 'semitones',
    padIntervals: [0, 7, 11, 14, 16],
    scaleIntervals: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16],
  },
  dorian: {
    id: 'dorian',
    label: 'Dorian',
    chordSuffix: 'm9',
    type: 'semitones',
    padIntervals: [0, 7, 10, 14, 15],
    scaleIntervals: [0, 2, 3, 5, 7, 9, 10, 12, 14, 15],
  },
  phrygian: {
    id: 'phrygian',
    label: 'Phrygian',
    chordSuffix: 'm(♭9)',
    type: 'semitones',
    padIntervals: [0, 7, 10, 12, 15],
    scaleIntervals: [0, 1, 3, 5, 7, 8, 10, 12, 13, 15],
  },
  lydian: {
    id: 'lydian',
    label: 'Lydian',
    chordSuffix: 'maj7♯11',
    type: 'semitones',
    padIntervals: [0, 7, 11, 16, 18],
    scaleIntervals: [0, 2, 4, 6, 7, 9, 11, 12, 14, 18],
  },
  mixolydian: {
    id: 'mixolydian',
    label: 'Mixolydian',
    chordSuffix: '9sus4',
    type: 'semitones',
    padIntervals: [0, 7, 10, 14, 16],
    scaleIntervals: [0, 2, 4, 5, 7, 9, 10, 12, 14, 16],
  },
  aeolian: {
    id: 'aeolian',
    label: 'Aeolian',
    chordSuffix: 'm11',
    type: 'semitones',
    padIntervals: [0, 7, 10, 14, 17],
    scaleIntervals: [0, 2, 3, 5, 7, 8, 10, 12, 14, 15],
  },
  pentatonic: {
    id: 'pentatonic',
    label: 'Pentatonic',
    chordSuffix: '6/9',
    type: 'semitones',
    padIntervals: [0, 7, 9, 14, 16],
    scaleIntervals: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21],
  },
  harmonic: {
    id: 'harmonic',
    label: 'Harmonic Series',
    chordSuffix: 'JI',
    type: 'ratios',
    padRatios: [1, 3 / 2, 2, 9 / 4, 5 / 2],
    scaleRatios: [1, 9 / 8, 5 / 4, 3 / 2, 7 / 4, 2, 9 / 4, 5 / 2, 3, 7 / 2],
  },
});

export const SCALE_IDS = Object.freeze(Object.keys(SCALE_DEFINITIONS));

export const GROOVE_IDS = Object.freeze([
  'none',
  'pulse',
  'four-on-floor',
  'breakbeat',
  'euclidean',
  'arp-drive',
  'halftime',
]);

export const ARP_PATTERN_IDS = Object.freeze([
  'off',
  'up',
  'down',
  'updown',
  'orbital',
  'chord-stab',
]);

export const STEM_KEYS = Object.freeze(['sub', 'pad', 'groove', 'shimmer']);

/**
 * Genuine Bjorklund / Bresenham Euclidean rhythm generator E(pulses, steps).
 * Distributes `pulses` onsets as evenly as possible across `steps` slots.
 */
export function computeEuclideanPattern(pulses, steps = 16, rotation = 0) {
  const n = Math.max(1, Math.min(32, Math.round(Number(steps) || 16)));
  const k = Math.max(0, Math.min(n, Math.round(Number(pulses) || 0)));
  if (k === 0) return Array(n).fill(0);
  if (k === n) return Array(n).fill(1);

  const raw = [];
  let bucket = 0;
  for (let i = 0; i < n; i += 1) {
    bucket += k;
    if (bucket >= n) {
      bucket -= n;
      raw.push(1);
    } else {
      raw.push(0);
    }
  }
  // Ensure downbeat accent lands on index 0 before optional rotation
  const firstOne = raw.indexOf(1);
  const aligned =
    firstOne > 0 ? [...raw.slice(firstOne), ...raw.slice(0, firstOne)] : raw;

  const rot = ((Math.round(Number(rotation) || 0) % n) + n) % n;
  if (rot === 0) return aligned;
  return [...aligned.slice(n - rot), ...aligned.slice(0, n - rot)];
}

const EUCLID_KICK = computeEuclideanPattern(5, 16, 0).map((v, i) => (v ? (i === 0 ? 1.0 : 0.78) : 0));
const EUCLID_SNARE = computeEuclideanPattern(3, 16, 4).map((v) => (v ? 0.72 : 0));
const EUCLID_HAT = computeEuclideanPattern(11, 16, 2).map((v, i) => (v ? (i % 4 === 0 ? 0.52 : 0.34) : 0));

/**
 * 16-step pure-synthesis groove definitions (velocities in [0, 1]).
 */
export const GROOVE_PATTERNS = Object.freeze({
  none: Object.freeze({
    id: 'none',
    label: 'Freeform',
    padDuckDepth: 0.0,
    kick: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    hat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: [0, null, null, null, null, null, null, null, 0, null, null, null, null, null, null, null],
    arpMask: [0.7, 0, 0, 0, 0.55, 0, 0, 0, 0.65, 0, 0, 0, 0.5, 0, 0, 0],
  }),
  pulse: Object.freeze({
    id: 'pulse',
    label: 'Soft Pulse',
    padDuckDepth: 0.22,
    kick: [0.88, 0, 0, 0, 0, 0, 0.45, 0, 0.78, 0, 0, 0, 0, 0, 0.36, 0],
    snare: [0, 0, 0, 0, 0.32, 0, 0, 0, 0, 0, 0, 0, 0.36, 0, 0, 0],
    hat: [0.22, 0, 0.34, 0, 0.24, 0, 0.38, 0, 0.22, 0, 0.34, 0, 0.24, 0, 0.42, 0.18],
    bass: [0, null, null, 0, null, null, 4, null, 0, null, null, 2, null, null, 3, null],
    arpMask: [0.78, 0, 0.56, 0, 0.72, 0, 0.6, 0.44, 0.76, 0, 0.54, 0, 0.7, 0, 0.62, 0.48],
  }),
  'four-on-floor': Object.freeze({
    id: 'four-on-floor',
    label: 'Deep House',
    padDuckDepth: 0.42,
    kick: [1.0, 0, 0, 0, 0.94, 0, 0, 0, 0.98, 0, 0, 0, 0.94, 0, 0, 0.35],
    snare: [0, 0, 0, 0, 0.78, 0, 0, 0.22, 0, 0, 0, 0, 0.82, 0, 0, 0],
    hat: [0.18, 0.14, 0.64, 0.16, 0.2, 0.14, 0.68, 0.18, 0.18, 0.14, 0.64, 0.16, 0.2, 0.18, 0.72, 0.24],
    bass: [0, null, 0, null, null, 2, null, 4, 0, null, 0, null, null, 3, 2, null],
    arpMask: [0.65, 0, 0.82, 0, 0.55, 0.48, 0.78, 0, 0.65, 0, 0.84, 0, 0.58, 0.5, 0.8, 0.4],
  }),
  breakbeat: Object.freeze({
    id: 'breakbeat',
    label: 'Breakbeat',
    padDuckDepth: 0.3,
    kick: [1.0, 0, 0, 0.45, 0, 0, 0.78, 0, 0, 0, 0.92, 0, 0, 0.52, 0, 0],
    snare: [0, 0, 0, 0, 0.92, 0, 0, 0.34, 0, 0.26, 0, 0, 0.96, 0, 0, 0.42],
    hat: [0.46, 0.24, 0.52, 0.2, 0.4, 0.28, 0.58, 0.26, 0.46, 0.24, 0.54, 0.22, 0.44, 0.32, 0.62, 0.36],
    bass: [0, null, null, 0, null, null, 3, null, null, 4, 2, null, null, 0, null, 4],
    arpMask: [0.8, 0, 0.62, 0.5, 0, 0.7, 0.55, 0, 0.78, 0, 0.66, 0.52, 0, 0.72, 0.6, 0.45],
  }),
  euclidean: Object.freeze({
    id: 'euclidean',
    label: 'Euclidean 5/16',
    padDuckDepth: 0.26,
    kick: EUCLID_KICK,
    snare: EUCLID_SNARE,
    hat: EUCLID_HAT,
    bass: [0, null, null, 4, null, null, 2, null, null, 5, null, null, 3, null, 0, null],
    arpMask: computeEuclideanPattern(9, 16, 0).map((v, i) => (v ? (i % 3 === 0 ? 0.86 : 0.62) : 0)),
  }),
  'arp-drive': Object.freeze({
    id: 'arp-drive',
    label: 'Synthwave Drive',
    padDuckDepth: 0.36,
    kick: [1.0, 0, 0, 0, 0.86, 0, 0, 0, 0.98, 0, 0, 0, 0.88, 0, 0.4, 0],
    snare: [0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 0, 0, 0.92, 0, 0, 0.28],
    hat: [0.35, 0.22, 0.52, 0.24, 0.36, 0.22, 0.56, 0.26, 0.35, 0.22, 0.52, 0.24, 0.38, 0.28, 0.6, 0.32],
    bass: [0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 3, 3, 4, 4],
    arpMask: [0.92, 0.62, 0.8, 0.64, 0.88, 0.62, 0.82, 0.66, 0.9, 0.62, 0.8, 0.64, 0.88, 0.68, 0.84, 0.72],
  }),
  halftime: Object.freeze({
    id: 'halftime',
    label: 'Lo-Fi Halftime',
    padDuckDepth: 0.28,
    kick: [0.92, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0.76, 0, 0, 0, 0, 0.34],
    snare: [0, 0, 0, 0, 0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 0.28, 0],
    hat: [0.32, 0, 0.42, 0.16, 0.34, 0, 0.48, 0.2, 0.32, 0, 0.44, 0.18, 0.36, 0, 0.52, 0.22],
    bass: [0, null, null, null, null, null, 2, null, null, null, 4, null, null, 3, null, null],
    arpMask: [0.72, 0, 0, 0.54, 0, 0, 0.68, 0, 0, 0.56, 0, 0, 0.64, 0, 0.52, 0],
  }),
});

export const DEFAULT_DECK_PATCH = Object.freeze({
  mode: 'ambient',
  followScene: true,
  rootNote: 'C',
  scale: 'ionian',
  bpm: 96,
  groove: 'pulse',
  arpPattern: 'orbital',
  swing: 0.08,
  filterCutoffHz: 1180,
  filterQ: 1.25,
  shimmerWet: 0.2,
  drive: 0.05,
  stems: Object.freeze({
    sub: 0.72,
    pad: 0.86,
    groove: 0.68,
    shimmer: 0.54,
  }),
  label: 'Scene Adaptive',
  moodSummary: 'Hypergraph-aligned adaptive ambient bed.',
});

export const CURATED_VIBE_PRESETS = Object.freeze([
  Object.freeze({
    id: 'cosmic-ambient',
    prompt: 'Lush cosmic ambient pad in F lydian',
    patch: Object.freeze({
      mode: 'ambient',
      followScene: false,
      rootNote: 'F',
      scale: 'lydian',
      bpm: 74,
      groove: 'none',
      arpPattern: 'orbital',
      swing: 0.04,
      filterCutoffHz: 1480,
      filterQ: 1.1,
      shimmerWet: 0.34,
      drive: 0.03,
      stems: { sub: 0.76, pad: 0.94, groove: 0.25, shimmer: 0.82 },
      label: 'Cosmic Lydian',
      moodSummary: 'Floating F Lydian analog pads with wide stereo shimmer.',
    }),
  }),
  Object.freeze({
    id: 'lofi-rain',
    prompt: 'Warm lo-fi rainy night jazz 82 bpm',
    patch: Object.freeze({
      mode: 'rhythmic',
      followScene: false,
      rootNote: 'D',
      scale: 'dorian',
      bpm: 82,
      groove: 'halftime',
      arpPattern: 'chord-stab',
      swing: 0.26,
      filterCutoffHz: 860,
      filterQ: 1.45,
      shimmerWet: 0.22,
      drive: 0.14,
      stems: { sub: 0.74, pad: 0.82, groove: 0.72, shimmer: 0.44 },
      label: 'Rainy Lo-Fi',
      moodSummary: 'Swung D Dorian halftime groove with warm filtered chords.',
    }),
  }),
  Object.freeze({
    id: 'synthwave-drive',
    prompt: 'Neon cyberpunk synthwave 116 bpm driving arp',
    patch: Object.freeze({
      mode: 'rhythmic',
      followScene: false,
      rootNote: 'A',
      scale: 'aeolian',
      bpm: 116,
      groove: 'arp-drive',
      arpPattern: 'updown',
      swing: 0.04,
      filterCutoffHz: 2780,
      filterQ: 3.1,
      shimmerWet: 0.26,
      drive: 0.18,
      stems: { sub: 0.84, pad: 0.68, groove: 0.88, shimmer: 0.56 },
      label: 'Neon Synthwave',
      moodSummary: 'A minor 116 BPM retro pulse with resonant 16th arpeggio.',
    }),
  }),
  Object.freeze({
    id: 'deep-house',
    prompt: 'Hypnotic deep house groove 122 bpm',
    patch: Object.freeze({
      mode: 'rhythmic',
      followScene: false,
      rootNote: 'E',
      scale: 'dorian',
      bpm: 122,
      groove: 'four-on-floor',
      arpPattern: 'chord-stab',
      swing: 0.14,
      filterCutoffHz: 1840,
      filterQ: 2.35,
      shimmerWet: 0.19,
      drive: 0.12,
      stems: { sub: 0.88, pad: 0.64, groove: 0.9, shimmer: 0.42 },
      label: 'Deep House',
      moodSummary: 'Four-on-the-floor E Dorian pulse with sidechained chord stabs.',
    }),
  }),
  Object.freeze({
    id: 'idm-euclidean',
    prompt: 'Mathematical IDM euclidean polyrhythm 128 bpm',
    patch: Object.freeze({
      mode: 'rhythmic',
      followScene: false,
      rootNote: 'C',
      scale: 'phrygian',
      bpm: 128,
      groove: 'euclidean',
      arpPattern: 'orbital',
      swing: 0.1,
      filterCutoffHz: 2420,
      filterQ: 3.8,
      shimmerWet: 0.28,
      drive: 0.15,
      stems: { sub: 0.72, pad: 0.58, groove: 0.86, shimmer: 0.68 },
      label: 'Euclidean IDM',
      moodSummary: 'Bjorklund E(5,16) polyrhythms over C Phrygian orbital arps.',
    }),
  }),
  Object.freeze({
    id: 'liquid-breakbeat',
    prompt: 'Atmospheric liquid breakbeat 138 bpm',
    patch: Object.freeze({
      mode: 'rhythmic',
      followScene: false,
      rootNote: 'G',
      scale: 'mixolydian',
      bpm: 138,
      groove: 'breakbeat',
      arpPattern: 'up',
      swing: 0.08,
      filterCutoffHz: 2260,
      filterQ: 2.1,
      shimmerWet: 0.32,
      drive: 0.1,
      stems: { sub: 0.86, pad: 0.78, groove: 0.84, shimmer: 0.64 },
      label: 'Liquid Breakbeat',
      moodSummary: 'Syncopated 138 BPM breakbeat with airy G Mixolydian pads.',
    }),
  }),
]);

function clampNumber(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return { value: fallback, clamped: val !== undefined && val !== null };
  if (n < min) return { value: min, clamped: true };
  if (n > max) return { value: max, clamped: true };
  return { value: n, clamped: false };
}

function sanitizeText(raw, maxLen, fallback) {
  if (typeof raw !== 'string') return fallback;
  const clean = raw
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return clean || fallback;
}

export function normalizeRootNote(raw, fallback = 'C') {
  if (typeof raw !== 'string') return fallback;
  const clean = raw
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[0-9]/g, '')
    .toLowerCase();
  return ROOT_NOTE_ALIASES[clean] || fallback;
}

export function normalizeScaleId(raw, fallback = 'ionian') {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (clean === 'major') return 'ionian';
  if (clean === 'minor' || clean === 'naturalminor') return 'aeolian';
  if (clean === 'harmonicseries' || clean === 'justintonation') return 'harmonic';
  if (SCALE_DEFINITIONS[clean]) return clean;
  return fallback;
}

/**
 * Strictly validates, normalizes, and clamps a candidate DSP soundtrack patch.
 * Never throws; returns `{ patch, warnings, clamped }`.
 */
export function validateSoundtrackPatch(rawPatch = {}, basePatch = DEFAULT_DECK_PATCH) {
  const src = rawPatch && typeof rawPatch === 'object' ? rawPatch : {};
  const base = basePatch && typeof basePatch === 'object' ? basePatch : DEFAULT_DECK_PATCH;
  const warnings = [];
  let clamped = false;

  const rawMode = typeof src.mode === 'string' ? src.mode.trim().toLowerCase() : base.mode;
  const mode = DECK_MODES.includes(rawMode) ? rawMode : base.mode || 'ambient';
  if (src.mode !== undefined && mode !== rawMode) {
    warnings.push(`Unsupported mode '${src.mode}', kept '${mode}'.`);
    clamped = true;
  }

  const rootNote =
    src.rootNote !== undefined
      ? normalizeRootNote(src.rootNote, base.rootNote || 'C')
      : base.rootNote || 'C';
  if (src.rootNote !== undefined && normalizeRootNote(src.rootNote, '') === '') {
    warnings.push(`Unsupported rootNote '${src.rootNote}', kept '${rootNote}'.`);
    clamped = true;
  }

  const scale =
    src.scale !== undefined
      ? normalizeScaleId(src.scale, base.scale || 'ionian')
      : base.scale || 'ionian';
  if (src.scale !== undefined && normalizeScaleId(src.scale, '') === '') {
    warnings.push(`Unsupported scale '${src.scale}', kept '${scale}'.`);
    clamped = true;
  }

  const bpmRes = clampNumber(
    src.bpm ?? base.bpm,
    PATCH_BOUNDS.bpm.min,
    PATCH_BOUNDS.bpm.max,
    PATCH_BOUNDS.bpm.default
  );
  if (bpmRes.clamped) {
    warnings.push(`BPM clamped to ${Math.round(bpmRes.value)} (${PATCH_BOUNDS.bpm.min}-${PATCH_BOUNDS.bpm.max}).`);
    clamped = true;
  }

  const rawGroove = typeof src.groove === 'string' ? src.groove.trim().toLowerCase() : base.groove;
  const groove = GROOVE_IDS.includes(rawGroove) ? rawGroove : base.groove || 'pulse';
  if (src.groove !== undefined && groove !== rawGroove) {
    warnings.push(`Unsupported groove '${src.groove}', kept '${groove}'.`);
    clamped = true;
  }

  const rawArp =
    typeof src.arpPattern === 'string' ? src.arpPattern.trim().toLowerCase() : base.arpPattern;
  const arpPattern = ARP_PATTERN_IDS.includes(rawArp) ? rawArp : base.arpPattern || 'orbital';
  if (src.arpPattern !== undefined && arpPattern !== rawArp) {
    warnings.push(`Unsupported arpPattern '${src.arpPattern}', kept '${arpPattern}'.`);
    clamped = true;
  }

  const swingRes = clampNumber(
    src.swing ?? base.swing,
    PATCH_BOUNDS.swing.min,
    PATCH_BOUNDS.swing.max,
    PATCH_BOUNDS.swing.default
  );
  if (swingRes.clamped) {
    warnings.push(`Swing clamped to ${swingRes.value.toFixed(2)}.`);
    clamped = true;
  }

  const cutoffRes = clampNumber(
    src.filterCutoffHz ?? base.filterCutoffHz,
    PATCH_BOUNDS.filterCutoffHz.min,
    PATCH_BOUNDS.filterCutoffHz.max,
    PATCH_BOUNDS.filterCutoffHz.default
  );
  if (cutoffRes.clamped) {
    warnings.push(`Filter cutoff clamped to ${Math.round(cutoffRes.value)} Hz.`);
    clamped = true;
  }

  const qRes = clampNumber(
    src.filterQ ?? base.filterQ,
    PATCH_BOUNDS.filterQ.min,
    PATCH_BOUNDS.filterQ.max,
    PATCH_BOUNDS.filterQ.default
  );
  if (qRes.clamped) {
    warnings.push(`Filter resonance Q clamped to ${qRes.value.toFixed(2)} for acoustic safety.`);
    clamped = true;
  }

  const shimmerRes = clampNumber(
    src.shimmerWet ?? base.shimmerWet,
    PATCH_BOUNDS.shimmerWet.min,
    PATCH_BOUNDS.shimmerWet.max,
    PATCH_BOUNDS.shimmerWet.default
  );
  if (shimmerRes.clamped) {
    warnings.push(`Shimmer wet clamped to ${shimmerRes.value.toFixed(2)}.`);
    clamped = true;
  }

  const driveRes = clampNumber(
    src.drive ?? base.drive,
    PATCH_BOUNDS.drive.min,
    PATCH_BOUNDS.drive.max,
    PATCH_BOUNDS.drive.default
  );
  if (driveRes.clamped) {
    warnings.push(`Drive clamped to ${driveRes.value.toFixed(2)}.`);
    clamped = true;
  }

  const rawStems = src.stems && typeof src.stems === 'object' ? src.stems : {};
  const baseStems = base.stems || DEFAULT_DECK_PATCH.stems;
  const stems = {};
  for (const key of STEM_KEYS) {
    const res = clampNumber(
      rawStems[key] ?? baseStems[key],
      PATCH_BOUNDS.stem.min,
      PATCH_BOUNDS.stem.max,
      DEFAULT_DECK_PATCH.stems[key]
    );
    if (res.clamped) {
      warnings.push(`Stem '${key}' clamped to ${res.value.toFixed(2)}.`);
      clamped = true;
    }
    stems[key] = Number(res.value.toFixed(3));
  }

  const followScene =
    typeof src.followScene === 'boolean' ? src.followScene : Boolean(base.followScene);

  const patch = {
    mode,
    followScene,
    rootNote,
    scale,
    bpm: Math.round(bpmRes.value),
    groove,
    arpPattern,
    swing: Number(swingRes.value.toFixed(3)),
    filterCutoffHz: Math.round(cutoffRes.value),
    filterQ: Number(qRes.value.toFixed(2)),
    shimmerWet: Number(shimmerRes.value.toFixed(3)),
    drive: Number(driveRes.value.toFixed(3)),
    stems,
    label: sanitizeText(src.label, 48, base.label || 'Custom Patch'),
    moodSummary: sanitizeText(src.moodSummary, 140, base.moodSummary || ''),
  };

  return { patch, warnings, clamped };
}

/**
 * Derives 5-voice pad frequencies, sub drone frequency, and 10-note scale/arp pool
 * directly from a validated patch's `rootNote` and `scale`.
 */
export function buildPatchHarmonyOverride(patch) {
  const validated = validateSoundtrackPatch(patch).patch;
  const scaleDef = SCALE_DEFINITIONS[validated.scale] || SCALE_DEFINITIONS.ionian;
  const rootMidi = ROOT_NOTE_MIDI_C3[validated.rootNote] ?? 48;
  const baseRootHz = foldFrequencyToRange(midiToFrequency(rootMidi), 82.41, 174.61);
  const subDroneHz = foldFrequencyToRange(baseRootHz * 0.5, 55.0, 110.0);

  let padFrequencies;
  let motifFrequencies;
  if (scaleDef.type === 'ratios') {
    padFrequencies = scaleDef.padRatios.map((r) => Number((baseRootHz * r).toFixed(3)));
    motifFrequencies = scaleDef.scaleRatios.map((r) => Number((baseRootHz * 2 * r).toFixed(3)));
  } else {
    padFrequencies = scaleDef.padIntervals.map((st) =>
      Number((baseRootHz * Math.pow(2, st / 12)).toFixed(3))
    );
    motifFrequencies = scaleDef.scaleIntervals.map((st) =>
      Number((baseRootHz * 2 * Math.pow(2, st / 12)).toFixed(3))
    );
  }

  return {
    rootHz: Number(baseRootHz.toFixed(3)),
    subDroneHz: Number(subDroneHz.toFixed(3)),
    rootNote: validated.rootNote,
    chordLabel: `${validated.rootNote}${scaleDef.chordSuffix}`,
    modeName: scaleDef.label,
    padFrequencies,
    motifFrequencies,
  };
}

/**
 * Converts a normalized [0, 1] dial position to logarithmic filter cutoff Hz and back.
 */
export function normalizedToCutoffHz(norm) {
  const t = clamp01(norm, 0.5);
  const { min, max } = PATCH_BOUNDS.filterCutoffHz;
  return Math.round(min * Math.pow(max / min, t));
}

export function cutoffHzToNormalized(hz) {
  const { min, max } = PATCH_BOUNDS.filterCutoffHz;
  const clamped = Math.max(min, Math.min(max, Number(hz) || PATCH_BOUNDS.filterCutoffHz.default));
  return clamp01(Math.log(clamped / min) / Math.log(max / min), 0.5);
}

export function normalizedToBpm(norm) {
  const t = clamp01(norm, 0.4);
  const { min, max } = PATCH_BOUNDS.bpm;
  return Math.round(min + t * (max - min));
}

export function bpmToNormalized(bpm) {
  const { min, max } = PATCH_BOUNDS.bpm;
  const clamped = Math.max(min, Math.min(max, Number(bpm) || PATCH_BOUNDS.bpm.default));
  return clamp01((clamped - min) / (max - min), 0.4);
}

export function normalizedToFilterQ(norm) {
  const t = clamp01(norm, 0.1);
  const { min, max } = PATCH_BOUNDS.filterQ;
  return Number((min + t * (max - min)).toFixed(2));
}

export function filterQToNormalized(q) {
  const { min, max } = PATCH_BOUNDS.filterQ;
  const clamped = Math.max(min, Math.min(max, Number(q) || PATCH_BOUNDS.filterQ.default));
  return clamp01((clamped - min) / (max - min), 0.1);
}

/**
 * Resolves exact deterministic 16-step synthesis events for a step index `0..15`.
 * Supports momentary 3D tactile performance pads (`stutter`, `arpBurst`, `beatDrop`, `filterSweep`).
 */
export function resolveStepEvents(patch, stepIndex, scaleFrequencies, { padFx = null } = {}) {
  const step = ((Math.floor(Number(stepIndex) || 0) % 16) + 16) % 16;
  const pool =
    Array.isArray(scaleFrequencies) && scaleFrequencies.length > 0
      ? scaleFrequencies
      : [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
  const grooveDef = GROOVE_PATTERNS[patch?.groove] || GROOVE_PATTERNS.pulse;
  const fx = padFx && typeof padFx === 'object' ? padFx : {};

  const beatDrop = Boolean(fx.beatDrop);
  const stutter = Boolean(fx.stutter);
  const arpBurst = Boolean(fx.arpBurst);

  let kickVel = beatDrop ? 0 : grooveDef.kick[step] || 0;
  let snareVel = beatDrop ? 0 : grooveDef.snare[step] || 0;
  let hatVel = grooveDef.hat[step] || 0;

  if (stutter && !beatDrop) {
    // Momentary 16th-note beat-repeat fill
    hatVel = Math.max(hatVel, step % 2 === 0 ? 0.72 : 0.48);
    if (step % 2 === 0) snareVel = Math.max(snareVel, 0.44);
    if (step % 4 === 0) kickVel = Math.max(kickVel, 0.85);
  }

  const bassDegree = beatDrop ? null : grooveDef.bass[step];
  let bassFreq = null;
  let bassVel = 0;
  if (typeof bassDegree === 'number' && bassDegree >= 0) {
    const rawFreq = pool[bassDegree % pool.length];
    bassFreq = Number(foldFrequencyToRange(rawFreq * 0.25, 48.0, 120.0).toFixed(3));
    bassVel = step % 4 === 0 ? 0.92 : 0.72;
  }

  // Arpeggiator / chord-stab resolver
  let arpVel = grooveDef.arpMask[step] || 0;
  let arpFreq = null;
  let arpChordFreqs = null;
  const arpMode = patch?.arpPattern || 'off';

  if (arpBurst) {
    arpVel = Math.max(arpVel, step % 2 === 0 ? 0.92 : 0.72);
  }

  if (arpMode !== 'off' && arpVel > 0) {
    const n = pool.length;
    if (arpMode === 'chord-stab') {
      if (step % 4 === 0 || arpBurst) {
        arpChordFreqs = [pool[0], pool[Math.min(2, n - 1)], pool[Math.min(4, n - 1)]].map((f) =>
          Number(f.toFixed(3))
        );
        arpFreq = arpChordFreqs[0];
      } else {
        arpVel = 0;
      }
    } else {
      let idx = 0;
      if (arpMode === 'up') {
        idx = step % n;
      } else if (arpMode === 'down') {
        idx = (n - 1 - (step % n) + n) % n;
      } else if (arpMode === 'updown') {
        const span = Math.max(1, n * 2 - 2);
        const pos = step % span;
        idx = pos < n ? pos : span - pos;
      } else {
        // 'orbital': golden-ratio Weyl harmonic orbit across the scale
        idx = Math.floor((((step + 1) * 0.61803398875) % 1) * n) % n;
      }
      const octMult = arpBurst && step % 4 === 3 ? 2 : 1;
      arpFreq = Number((pool[idx] * octMult).toFixed(3));
    }
  } else {
    arpVel = 0;
  }

  // Swing shifts odd 16th steps forward proportionally to patch.swing
  const swingOffsetRatio = step % 2 === 1 ? clamp01(patch?.swing, 0) * 0.5 : 0;
  const padDuckAmount = kickVel > 0.5 ? grooveDef.padDuckDepth * kickVel : 0;

  return {
    step,
    kickVel: Number(kickVel.toFixed(3)),
    snareVel: Number(snareVel.toFixed(3)),
    hatVel: Number(hatVel.toFixed(3)),
    bassFreq,
    bassVel: Number(bassVel.toFixed(3)),
    arpFreq,
    arpChordFreqs,
    arpVel: Number(arpVel.toFixed(3)),
    swingOffsetRatio: Number(swingOffsetRatio.toFixed(4)),
    padDuckAmount: Number(padDuckAmount.toFixed(3)),
  };
}

/**
 * Pure-JS deterministic natural-language mood/style compiler (zero API, sub-millisecond).
 * Used both in Local Symbolic mode and as an instant fallback when Cloud Run / BYOK is offline.
 */
export function compileLocalSoundtrackPrompt(promptText, currentPatch = DEFAULT_DECK_PATCH) {
  const raw = String(promptText || '').trim();
  const lower = raw.toLowerCase();

  // Start from current patch so incremental tweaks ("faster", "more bass", "brighter") feel natural
  const draft = {
    ...currentPatch,
    stems: { ...(currentPatch?.stems || DEFAULT_DECK_PATCH.stems) },
    followScene: false,
  };

  let matchedPresetLabel = null;
  let matchedSummary = null;
  let matchedKeywords = 0;

  // 1. Follow-scene / reset intent
  if (/\b(follow\s*scene|scene\s*adaptive|auto\s*harmony|reset\s*(sound|music|deck|synth))\b/.test(lower)) {
    const validated = validateSoundtrackPatch({
      ...DEFAULT_DECK_PATCH,
      followScene: true,
      label: 'Scene Adaptive',
      moodSummary: 'Synced automatically to active 3D scene hyperedge trails.',
    });
    return {
      ...validated,
      source: 'local',
      matchedKeywords: 2,
    };
  }

  // 2. Genre / mood archetypes
  if (/\b(synthwave|retrowave|outrun|cyberpunk|80s|neon|blade\s*runner)\b/.test(lower)) {
    Object.assign(draft, CURATED_VIBE_PRESETS[2].patch, {
      stems: { ...CURATED_VIBE_PRESETS[2].patch.stems },
    });
    matchedPresetLabel = 'Neon Synthwave';
    matchedSummary = 'Retro A minor pulse with driving 16th arpeggio and resonant sweep.';
    matchedKeywords += 2;
  } else if (/\b(lo[\s-]?fi|rain|rainy|study|chillhop|jazz|jazzy|cafe|coffee|cozy)\b/.test(lower)) {
    Object.assign(draft, CURATED_VIBE_PRESETS[1].patch, {
      stems: { ...CURATED_VIBE_PRESETS[1].patch.stems },
    });
    matchedPresetLabel = 'Rainy Lo-Fi';
    matchedSummary = 'Warm swung D Dorian halftime beat with mellow filtered chords.';
    matchedKeywords += 2;
  } else if (/\b(deep\s*house|house|club|dance|four[\s-]on[\s-](the[\s-])?floor|disco|groove|funk)\b/.test(lower)) {
    Object.assign(draft, CURATED_VIBE_PRESETS[3].patch, {
      stems: { ...CURATED_VIBE_PRESETS[3].patch.stems },
    });
    matchedPresetLabel = 'Deep House';
    matchedSummary = 'Four-on-the-floor rhythmic pulse with sidechained chord stabs.';
    matchedKeywords += 2;
  } else if (/\b(techno|acid|rave|warehouse|industrial|trance)\b/.test(lower)) {
    Object.assign(draft, {
      mode: 'rhythmic',
      rootNote: 'F#',
      scale: 'phrygian',
      bpm: 132,
      groove: 'four-on-floor',
      arpPattern: 'up',
      swing: 0.03,
      filterCutoffHz: 2950,
      filterQ: 5.4,
      shimmerWet: 0.16,
      drive: 0.24,
      stems: { sub: 0.92, pad: 0.48, groove: 0.96, shimmer: 0.36 },
    });
    matchedPresetLabel = 'Acid Techno';
    matchedSummary = 'Driving 132 BPM F# Phrygian pulse with high-resonance acid filter.';
    matchedKeywords += 2;
  } else if (/\b(breakbeat|dnb|drum\s*(?:&|and|n)\s*bass|jungle|liquid)\b/.test(lower)) {
    Object.assign(draft, CURATED_VIBE_PRESETS[5].patch, {
      stems: { ...CURATED_VIBE_PRESETS[5].patch.stems },
    });
    matchedPresetLabel = 'Liquid Breakbeat';
    matchedSummary = 'Fast syncopated breakbeat with airy pads and crisp hats.';
    matchedKeywords += 2;
  } else if (/\b(idm|euclidean|glitch|math|polyrhythm|algorave|aphex|autechre)\b/.test(lower)) {
    Object.assign(draft, CURATED_VIBE_PRESETS[4].patch, {
      stems: { ...CURATED_VIBE_PRESETS[4].patch.stems },
    });
    matchedPresetLabel = 'Euclidean IDM';
    matchedSummary = 'Bjorklund E(5,16) polyrhythmic percussion with orbital scale arps.';
    matchedKeywords += 2;
  } else if (/\b(ambient|drone|meditat|calm|ethereal|space|cosmic|float|zen|sleep|drift)\b/.test(lower)) {
    Object.assign(draft, CURATED_VIBE_PRESETS[0].patch, {
      stems: { ...CURATED_VIBE_PRESETS[0].patch.stems },
    });
    matchedPresetLabel = 'Cosmic Ambient';
    matchedSummary = 'Beatless luminous pads with wide stereo shimmer delay.';
    matchedKeywords += 2;
  } else if (/\b(beat|beats|drum|drums|rhythmic|dj|dance|party|upbeat|energetic)\b/.test(lower)) {
    draft.mode = 'rhythmic';
    if (draft.groove === 'none') draft.groove = 'pulse';
    draft.bpm = Math.max(draft.bpm, 114);
    draft.stems.groove = Math.max(draft.stems.groove, 0.8);
    matchedPresetLabel = 'Rhythmic Pulse';
    matchedSummary = 'Upbeat rhythmic deck mode with active 16-step percussion & arp.';
    matchedKeywords += 1;
  }

  // 3. Emotional / tonal color modifiers
  if (/\b(dark|noir|moody|brooding|shadow|tense|ominous|deep|midnight)\b/.test(lower)) {
    draft.scale = /\b(phrygian|acid|tense)\b/.test(lower) ? 'phrygian' : 'aeolian';
    draft.filterCutoffHz = Math.min(draft.filterCutoffHz, 1080);
    draft.stems.sub = Math.min(1, draft.stems.sub + 0.14);
    matchedKeywords += 1;
  }
  if (/\b(bright|sunny|luminous|uplifting|dreamy|hopeful|euphoric|crystal|glass)\b/.test(lower)) {
    draft.scale = /\b(lydian|dreamy|cosmic)\b/.test(lower) ? 'lydian' : 'ionian';
    draft.filterCutoffHz = Math.max(draft.filterCutoffHz, 2450);
    draft.shimmerWet = Math.max(draft.shimmerWet, 0.3);
    draft.stems.shimmer = Math.min(1, draft.stems.shimmer + 0.16);
    matchedKeywords += 1;
  }
  if (/\b(warm|mellow|soft|velvet|muffled|tape|vintage)\b/.test(lower)) {
    draft.filterCutoffHz = Math.min(draft.filterCutoffHz, 920);
    draft.filterQ = Math.min(draft.filterQ, 1.4);
    draft.drive = Math.max(draft.drive, 0.12);
    matchedKeywords += 1;
  }
  if (/\b(acid|squelch|resonant|sharp|biting)\b/.test(lower)) {
    draft.filterQ = Math.max(draft.filterQ, 5.2);
    draft.drive = Math.max(draft.drive, 0.18);
    matchedKeywords += 1;
  }

  // 4. Explicit BPM or tempo modifiers
  const bpmMatch = lower.match(/\b(\d{2,3})\s*bpm\b|\btempo\s*(?:to|at|=)?\s*(\d{2,3})\b/);
  if (bpmMatch) {
    const num = Number(bpmMatch[1] || bpmMatch[2]);
    if (Number.isFinite(num)) {
      draft.bpm = num;
      if (num >= 80 && !/\bambient\b/.test(lower)) {
        draft.mode = 'rhythmic';
      }
      matchedKeywords += 2;
    }
  } else if (/\b(faster|speed\s*up|double\s*time|energetic)\b/.test(lower)) {
    draft.bpm = Math.min(PATCH_BOUNDS.bpm.max, (draft.bpm || 96) + 18);
    draft.mode = 'rhythmic';
    matchedKeywords += 1;
  } else if (/\b(slower|slow\s*down|half\s*time|downtempo|chill)\b/.test(lower)) {
    draft.bpm = Math.max(PATCH_BOUNDS.bpm.min, (draft.bpm || 96) - 18);
    matchedKeywords += 1;
  }

  // 5. Explicit key & scale parsing (e.g. "in F# lydian", "D minor", "C pentatonic")
  const keyScaleMatch = raw.match(
    /\b(?:in\s+)?([A-Ga-g](?:#|♯|b|♭)?)\s*(major|minor|ionian|dorian|phrygian|lydian|mixolydian|aeolian|pentatonic|harmonic)\b/i
  );
  if (keyScaleMatch) {
    draft.rootNote = normalizeRootNote(keyScaleMatch[1], draft.rootNote);
    draft.scale = normalizeScaleId(keyScaleMatch[2], draft.scale);
    matchedKeywords += 2;
  } else {
    for (const scaleId of SCALE_IDS) {
      if (new RegExp(`\\b${scaleId}\\b`, 'i').test(lower)) {
        draft.scale = scaleId;
        matchedKeywords += 1;
        break;
      }
    }
  }

  // 6. Explicit stem / arp / swing adjustments
  if (/\b(no\s*drums|beatless|ambient\s*mode|stop\s*drums)\b/.test(lower)) {
    draft.mode = 'ambient';
    draft.groove = 'none';
    matchedKeywords += 1;
  }
  if (/\b(more\s*bass|heavy\s*bass|sub\s*bass|deep\s*bass)\b/.test(lower)) {
    draft.stems.sub = 0.95;
    matchedKeywords += 1;
  }
  if (/\b(more\s*shimmer|more\s*reverb|more\s*echo|spacious)\b/.test(lower)) {
    draft.shimmerWet = 0.38;
    draft.stems.shimmer = 0.9;
    matchedKeywords += 1;
  }
  if (/\b(arp|arpeggio|arpeggiator)\b/.test(lower)) {
    if (draft.arpPattern === 'off') draft.arpPattern = 'updown';
    draft.mode = 'rhythmic';
    matchedKeywords += 1;
  }
  if (/\b(swing|swung|shuffled)\b/.test(lower)) {
    draft.swing = Math.max(draft.swing, 0.24);
    matchedKeywords += 1;
  }

  const scaleLabel = SCALE_DEFINITIONS[draft.scale]?.label || draft.scale;
  draft.label =
    matchedPresetLabel ||
    `${draft.rootNote} ${scaleLabel} · ${draft.mode === 'rhythmic' ? `${Math.round(draft.bpm)} BPM` : 'Ambient'}`;
  draft.moodSummary =
    matchedSummary ||
    `Steered ${draft.mode} synth to ${draft.rootNote} ${scaleLabel} (${Math.round(draft.bpm)} BPM, ${draft.groove}).`;

  const validated = validateSoundtrackPatch(draft, currentPatch);
  return {
    ...validated,
    source: 'local',
    matchedKeywords,
  };
}
