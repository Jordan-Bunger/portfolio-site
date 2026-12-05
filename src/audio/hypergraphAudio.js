/**
 * Deterministic, Interactively Parameterized Canonical Hypergraph Web Audio Synthesizer
 *
 * Driven strictly by an incidence matrix M (canonical default M_canon):
 * - Columns (vertices) map to pitch frequencies via selectable Scale / Tuning Modes.
 * - Rows (hyperedges) map to looping rhythmic steps.
 * - Shared vertices across consecutive rows sustain smoothly (legato tie) without clicks.
 * - Exposes `onStep(rowIndex, activeVertexIndices, meta)` and continuous 60fps
 *   `getStepProgress()` so 3D scenes animate in exact lockstep with the audio.
 * - Shares `audioEngine`'s gesture-unlocked AudioContext and respects the global Mute toggle.
 */

import { audioEngine } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';
import { normalizeBinaryMatrix } from '../math/hypergraphs.js';
import {
  normalizeSoundproofSpec,
  soundproofSpecToIncidenceMatrix,
  transposeSoundproofSpec,
} from '../math/structureRegistry.js';
import {
  RHYTHM_CURVE_DEFAULTS,
  SPACING_MODES,
  computeStepTiming,
} from '../math/stochasticRhythm.js';

export const SCALE_MODES = {
  pentatonic: {
    id: 'pentatonic',
    label: 'Pentatonic (Canonical)',
    description: 'Consonant major pentatonic (C D E G A) — warm ambient intervals.',
    type: 'semitones',
    steps: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21],
  },
  lydian: {
    id: 'lydian',
    label: 'Lydian',
    description: 'Bright raised-4th mode (C D E F♯ G A B) — luminous glass resonance.',
    type: 'semitones',
    steps: [0, 2, 4, 6, 7, 9, 11, 12, 14, 16],
  },
  dorian: {
    id: 'dorian',
    label: 'Dorian',
    description: 'Reflective minor mode (C D E♭ F G A B♭) — atmospheric depth.',
    type: 'semitones',
    steps: [0, 2, 3, 5, 7, 9, 10, 12, 14, 15],
  },
  harmonic: {
    id: 'harmonic',
    label: 'Harmonic Series (Just)',
    description: 'Pure integer-ratio overtones (1, 9/8, 5/4, 3/2, 7/4, 2, 9/4).',
    type: 'ratios',
    steps: [1, 9 / 8, 5 / 4, 3 / 2, 7 / 4, 2, 9 / 4, 5 / 2, 3, 7 / 2],
  },
  dissonant: {
    id: 'dissonant',
    label: 'Dissonant / Chromatic',
    description: 'Minor-second & tritone cluster intervals — exposes raw tension vs. consonance.',
    type: 'semitones',
    steps: [0, 1, 6, 7, 8, 11, 13, 18, 19, 23],
  },
};

export const TIMBRE_PRESETS = {
  glass: { id: 'glass', label: 'Harmonic Glass' },
  sine: { id: 'sine', label: 'Pure Sine' },
  bell: { id: 'bell', label: 'Crystal Bell (FM)' },
  warmSaw: { id: 'warmSaw', label: 'Warm Analog Saw' },
};

export const ROOT_PITCHES = [
  { freq: 220.0, label: 'A3 (220 Hz)' },
  { freq: 261.63, label: 'C4 (261.6 Hz)' },
  { freq: 293.66, label: 'D4 (293.7 Hz)' },
  { freq: 349.23, label: 'F4 (349.2 Hz)' },
];

export const CANONICAL_AUDIO_DEFAULTS = Object.freeze({
  scaleType: 'pentatonic',
  rootFreq: 261.63,
  bpm: 78,
  timbre: 'glass',
  legatoSustain: true,
  ...RHYTHM_CURVE_DEFAULTS,
});

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function frequencyToNoteName(freq) {
  if (!Number.isFinite(freq) || freq <= 0) return '—';
  const midi = Math.round(69 + 12 * Math.log2(freq / 440));
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function getFrequencyForColumn(colIndex, params = CANONICAL_AUDIO_DEFAULTS) {
  const mode = SCALE_MODES[params.scaleType] || SCALE_MODES.pentatonic;
  const root = Number(params.rootFreq) || CANONICAL_AUDIO_DEFAULTS.rootFreq;

  if (mode.type === 'ratios') {
    const idx = colIndex % mode.steps.length;
    const octShift = Math.floor(colIndex / mode.steps.length);
    return root * mode.steps[idx] * Math.pow(2, octShift % 2);
  }

  // Fold large DB column indices smoothly across 2 octaves so pitches stay musical
  const baseLen = mode.steps.length;
  const stepIdx = colIndex % baseLen;
  const extraOctaves = Math.floor(colIndex / baseLen) % 2;
  const semitones = mode.steps[stepIdx] + extraOctaves * 12;
  return root * Math.pow(2, semitones / 12);
}

/**
 * Resolves exact voice frequency for a generalized Canonical Soundproof IR voice/channel,
 * supporting custom harmonic ratios, explicit semitone offsets, or scale-locked pitch indices.
 */
export function getFrequencyForSoundproofVoice(voice = null, channelDef = null, params = CANONICAL_AUDIO_DEFAULTS) {
  const root = Number(params.rootFreq) || CANONICAL_AUDIO_DEFAULTS.rootFreq;
  const ratio = Number(voice?.freqRatio ?? channelDef?.freqRatio);
  if (Number.isFinite(ratio) && ratio > 0) {
    return Math.max(55, Math.min(3520, root * ratio));
  }
  const semi = voice?.semitoneOffset ?? channelDef?.semitoneOffset;
  if (Number.isFinite(Number(semi))) {
    return Math.max(55, Math.min(3520, root * Math.pow(2, Number(semi) / 12)));
  }
  const pitchIdx = Number.isInteger(voice?.pitchIndex)
    ? voice.pitchIndex
    : Number.isInteger(channelDef?.pitchIndex)
    ? channelDef.pitchIndex
    : Number.isInteger(voice?.channel)
    ? voice.channel
    : 0;
  return getFrequencyForColumn(Math.max(0, pitchIdx), params);
}

class HypergraphAudioSynthesizer {
  constructor() {
    this.params = { ...CANONICAL_AUDIO_DEFAULTS };
    this.matrix = [];
    this.soundproofSpec = null;
    this.isPlaying = false;
    this.currentRowIndex = -1;
    this.activeVertices = [];
    this.stepStartPerfMs = 0;
    this.stepDurationMs = Math.round(60000 / this.params.bpm);
    this._stepCounter = 0;
    this._completedCyclePending = false;
    this.lastTiming = null;

    this._timerId = null;
    this._masterGain = null;
    this._activeVoices = new Map(); // colIndex -> { osc, overtoneOsc, gain, filter, ... }
    this._stepListeners = new Set();
    this._cycleListeners = new Set();
    this._stateListeners = new Set();
    this._paramListeners = new Set();

    // Audition H vs H* sequencing state
    this._auditionState = null;

    audioEngine.subscribe((muted) => {
      this._syncMuteGain(muted);
    });
  }

  getParams() {
    return { ...this.params };
  }

  setParams(patch = {}) {
    let changed = false;
    const next = { ...this.params };

    if (patch.scaleType && SCALE_MODES[patch.scaleType] && patch.scaleType !== next.scaleType) {
      next.scaleType = patch.scaleType;
      achievements.recordScaleChange(patch.scaleType);
      changed = true;
    }
    if (Number.isFinite(Number(patch.rootFreq))) {
      const f = Math.max(110, Math.min(880, Number(patch.rootFreq)));
      if (Math.abs(f - next.rootFreq) > 0.05) {
        next.rootFreq = f;
        changed = true;
      }
    }
    if (Number.isFinite(Number(patch.bpm))) {
      const b = Math.round(Math.max(45, Math.min(160, Number(patch.bpm))));
      if (b !== next.bpm) {
        next.bpm = b;
        changed = true;
      }
    }
    if (patch.timbre && TIMBRE_PRESETS[patch.timbre] && patch.timbre !== next.timbre) {
      next.timbre = patch.timbre;
      changed = true;
    }
    if (typeof patch.legatoSustain === 'boolean' && patch.legatoSustain !== next.legatoSustain) {
      next.legatoSustain = patch.legatoSustain;
      changed = true;
    }
    if (
      patch.spacingMode &&
      SPACING_MODES.some((m) => m.id === patch.spacingMode) &&
      patch.spacingMode !== next.spacingMode
    ) {
      next.spacingMode = patch.spacingMode;
      changed = true;
    }
    if (Number.isFinite(Number(patch.spacingDepth))) {
      const d = Number(Math.max(0, Math.min(1, Number(patch.spacingDepth))).toFixed(2));
      if (Math.abs(d - next.spacingDepth) > 0.001) {
        next.spacingDepth = d;
        changed = true;
      }
    }
    if (Number.isFinite(Number(patch.curveRate))) {
      const r = Number(Math.max(0.2, Math.min(3.5, Number(patch.curveRate))).toFixed(2));
      if (Math.abs(r - next.curveRate) > 0.001) {
        next.curveRate = r;
        changed = true;
      }
    }
    if (Number.isFinite(Number(patch.lissajousA))) {
      const a = Math.round(Math.max(1, Math.min(9, Number(patch.lissajousA))));
      if (a !== next.lissajousA) {
        next.lissajousA = a;
        changed = true;
      }
    }
    if (Number.isFinite(Number(patch.lissajousB))) {
      const b = Math.round(Math.max(1, Math.min(9, Number(patch.lissajousB))));
      if (b !== next.lissajousB) {
        next.lissajousB = b;
        changed = true;
      }
    }
    if (Number.isFinite(Number(patch.lissajousDelta))) {
      const del = Number(Math.max(0, Math.min(Math.PI, Number(patch.lissajousDelta))).toFixed(4));
      if (Math.abs(del - next.lissajousDelta) > 0.001) {
        next.lissajousDelta = del;
        changed = true;
      }
    }

    if (!changed) return this.getParams();

    const timbreChanged = next.timbre !== this.params.timbre;
    this.params = next;
    this.stepDurationMs = Math.round(60000 / this.params.bpm);

    // Smoothly retune any currently sustaining voices
    if (this.isPlaying) {
      if (timbreChanged) {
        this._releaseAllVoices(0.06);
      } else {
        const ctx = audioEngine.ensureContext({ fromGesture: false });
        if (ctx) {
          const now = ctx.currentTime;
          for (const [colIdx, voice] of this._activeVoices.entries()) {
            const chDef = this.soundproofSpec?.channels?.[colIdx] || null;
            const newFreq = this.soundproofSpec
              ? getFrequencyForSoundproofVoice(voice.voiceMeta, chDef, this.params)
              : getFrequencyForColumn(colIdx, this.params);
            voice.osc.frequency.setTargetAtTime(newFreq, now, 0.03);
            if (voice.overtoneOsc) {
              const mult = this.params.timbre === 'bell' ? 2.756 : 2;
              voice.overtoneOsc.frequency.setTargetAtTime(newFreq * mult, now, 0.03);
            }
          }
        }
      }
    }

    this._emitParamChange();
    return this.getParams();
  }

  resetDefaults() {
    return this.setParams({ ...CANONICAL_AUDIO_DEFAULTS });
  }

  subscribeStep(fn) {
    if (typeof fn !== 'function') return () => {};
    this._stepListeners.add(fn);
    return () => this._stepListeners.delete(fn);
  }

  subscribeCycle(fn) {
    if (typeof fn !== 'function') return () => {};
    this._cycleListeners.add(fn);
    return () => this._cycleListeners.delete(fn);
  }

  subscribeState(fn) {
    if (typeof fn !== 'function') return () => {};
    this._stateListeners.add(fn);
    return () => this._stateListeners.delete(fn);
  }

  subscribeParams(fn) {
    if (typeof fn !== 'function') return () => {};
    this._paramListeners.add(fn);
    return () => this._paramListeners.delete(fn);
  }

  _emitState() {
    const snap = {
      isPlaying: this.isPlaying,
      auditionPhase: this._auditionState ? this._auditionState.phase : null,
    };
    for (const fn of this._stateListeners) {
      try {
        fn(snap);
      } catch {
        // Ignore listener errors
      }
    }
  }

  _emitParamChange() {
    const snap = this.getParams();
    for (const fn of this._paramListeners) {
      try {
        fn(snap);
      } catch {
        // Ignore listener errors
      }
    }
  }

  _ensureMasterGain(ctx) {
    if (!ctx) return null;
    if (!this._masterGain || this._masterGain.context !== ctx) {
      this._masterGain = ctx.createGain();
      this._masterGain.gain.setValueAtTime(audioEngine.isMuted() ? 0 : 0.85, ctx.currentTime);
      this._masterGain.connect(ctx.destination);
    }
    return this._masterGain;
  }

  _syncMuteGain(muted) {
    if (!this._masterGain) return;
    const ctx = this._masterGain.context;
    if (!ctx) return;
    const now = ctx.currentTime;
    this._masterGain.gain.cancelScheduledValues(now);
    this._masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, now, 0.025);
  }

  setMatrix(rawMatrix, { preservePlayback = true } = {}) {
    this.soundproofSpec = null;
    this.matrix = normalizeBinaryMatrix(rawMatrix);
    this._completedCyclePending = false;
    if (!this.isPlaying || !preservePlayback) {
      this.currentRowIndex = -1;
      this.activeVertices = [];
      return;
    }
    // Keep playing seamlessly on the new matrix
    this._releaseAllVoices(0.08);
    this.currentRowIndex = -1;
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    this._tickStep();
  }

  /**
   * Loads a generalized Canonical Soundproof IR (from any P8 structure plugin),
   * synchronizing both incidence projection & custom voice ratios/durations.
   */
  setSoundproofSpec(rawSpec, { preservePlayback = true } = {}) {
    const spec = rawSpec ? normalizeSoundproofSpec(rawSpec) : null;
    this.soundproofSpec = spec;
    this.matrix = spec ? soundproofSpecToIncidenceMatrix(spec) : [];
    this._completedCyclePending = false;
    if (!this.isPlaying || !preservePlayback) {
      this.currentRowIndex = -1;
      this.activeVertices = [];
      return;
    }
    this._releaseAllVoices(0.08);
    this.currentRowIndex = -1;
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    this._tickStep();
  }

  start(rawMatrix = null, { fromGesture = true } = {}) {
    if (rawMatrix !== null) {
      this.soundproofSpec = null;
      this.matrix = normalizeBinaryMatrix(rawMatrix);
    }
    if (fromGesture) {
      audioEngine.unlock();
    }
    this._auditionState = null;
    this._completedCyclePending = false;
    this._stepCounter = 0;

    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    this._releaseAllVoices(0.05);

    this.isPlaying = true;
    this.currentRowIndex = -1;
    this.activeVertices = [];
    this._emitState();
    this._tickStep();
  }

  startSoundproof(rawSpec, { fromGesture = true } = {}) {
    const spec = rawSpec ? normalizeSoundproofSpec(rawSpec) : null;
    this.soundproofSpec = spec;
    this.matrix = spec ? soundproofSpecToIncidenceMatrix(spec) : [];
    this.start(null, { fromGesture });
  }

  toggleSoundproof(rawSpec) {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.startSoundproof(rawSpec, { fromGesture: true });
    return true;
  }

  /**
   * Auditions a structure's canonical Soundproof IR followed by its canonical Dual IR
   * (either plugin-supplied `dualSpec` or automatic 90° transpose).
   */
  auditionSoundproofDuality(
    rawSpec,
    { cyclesPerSpec = 2, onPhaseChange = null, onComplete = null } = {}
  ) {
    audioEngine.unlock();
    const primal = normalizeSoundproofSpec(rawSpec);
    const dual = transposeSoundproofSpec(primal);

    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    this._releaseAllVoices(0.06);

    const stepsP = Math.max(1, primal.steps.length) * cyclesPerSpec;
    const stepsD = Math.max(1, dual.steps.length) * cyclesPerSpec;

    this._auditionState = {
      phase: 'H',
      specPrimal: primal,
      specDual: dual,
      matrixH: soundproofSpecToIncidenceMatrix(primal),
      matrixDual: soundproofSpecToIncidenceMatrix(dual),
      remainingSteps: stepsP,
      stepsDual: stepsD,
      onPhaseChange,
      onComplete,
    };

    this.soundproofSpec = primal;
    this.matrix = this._auditionState.matrixH;
    this.isPlaying = true;
    this.currentRowIndex = -1;
    this.activeVertices = [];
    onPhaseChange?.('H');
    this._emitState();
    this._tickStep();
  }

  stop() {
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    const wasPlaying = this.isPlaying || this._auditionState !== null;
    this.isPlaying = false;
    this._auditionState = null;
    this._completedCyclePending = false;
    this.currentRowIndex = -1;
    this.activeVertices = [];
    this.lastTiming = null;
    this._releaseAllVoices(0.12);

    if (wasPlaying) {
      this._emitState();
    }
  }

  toggle(rawMatrix = null) {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start(rawMatrix, { fromGesture: true });
    return true;
  }

  /**
   * Auditions H for `cyclesPerMatrix` loops, then transitions smoothly into H*
   * for `cyclesPerMatrix` loops so visitors hear time-pitch duality directly.
   */
  auditionPair(matrixH, matrixDual, { cyclesPerMatrix = 2, onPhaseChange = null, onComplete = null } = {}) {
    audioEngine.unlock();
    const mH = normalizeBinaryMatrix(matrixH);
    const mD = normalizeBinaryMatrix(matrixDual);

    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    this._releaseAllVoices(0.06);

    const stepsH = Math.max(1, mH.length) * cyclesPerMatrix;
    const stepsD = Math.max(1, mD.length) * cyclesPerMatrix;

    this._auditionState = {
      phase: 'H',
      matrixH: mH,
      matrixDual: mD,
      remainingSteps: stepsH,
      stepsDual: stepsD,
      onPhaseChange,
      onComplete,
    };

    this.matrix = mH;
    this.isPlaying = true;
    this.currentRowIndex = -1;
    this.activeVertices = [];
    onPhaseChange?.('H');
    this._emitState();
    this._tickStep();
  }

  _createVoice(ctx, masterGain, colIndex, targetGain, voiceMeta = null) {
    const now = ctx.currentTime;
    const chDef = this.soundproofSpec?.channels?.[colIndex] || null;
    const freq = this.soundproofSpec
      ? getFrequencyForSoundproofVoice(voiceMeta, chDef, this.params)
      : getFrequencyForColumn(colIndex, this.params);
    const timbre = this.params.timbre;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      timbre === 'warmSaw' ? 1150 : timbre === 'bell' ? 2800 : 1850,
      now
    );
    filter.Q.setValueAtTime(timbre === 'warmSaw' ? 1.4 : 0.7, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetGain, now + 0.045);

    const osc = ctx.createOscillator();
    osc.type = timbre === 'warmSaw' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(filter);

    let overtoneOsc = null;
    let overtoneGain = null;

    if (timbre === 'glass' || timbre === 'bell') {
      overtoneOsc = ctx.createOscillator();
      overtoneGain = ctx.createGain();
      overtoneOsc.type = timbre === 'bell' ? 'sine' : 'triangle';
      overtoneOsc.frequency.setValueAtTime(freq * (timbre === 'bell' ? 2.756 : 2), now);
      overtoneGain.gain.setValueAtTime(timbre === 'bell' ? 0.22 : 0.14, now);
      overtoneOsc.connect(overtoneGain);
      overtoneGain.connect(filter);
      overtoneOsc.start(now);
    }

    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(now);

    return { osc, overtoneOsc, overtoneGain, filter, gain, colIndex, targetGain, voiceMeta };
  }

  _releaseVoice(voice, fadeSec = 0.14) {
    if (!voice) return;
    try {
      const ctx = voice.gain.context;
      const now = ctx.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      const stopAt = now + fadeSec + 0.03;
      voice.osc.stop(stopAt);
      if (voice.overtoneOsc) voice.overtoneOsc.stop(stopAt);
      voice.osc.onended = () => {
        try {
          voice.osc.disconnect();
          voice.overtoneOsc?.disconnect();
          voice.overtoneGain?.disconnect();
          voice.filter.disconnect();
          voice.gain.disconnect();
        } catch {
          // Ignore teardown errors
        }
      };
    } catch {
      // Ignore audio cleanup errors
    }
  }

  _releaseAllVoices(fadeSec = 0.1) {
    for (const voice of this._activeVoices.values()) {
      this._releaseVoice(voice, fadeSec);
    }
    this._activeVoices.clear();
  }

  _tickStep() {
    if (!this.isPlaying) return;

    // If the previous beat finished the final row of the hypergraph, notify cycle listeners
    // right before the next cycle begins. If a listener swaps the matrix (e.g. Random Mode),
    // `setMatrix` immediately starts row 0 of the new hypergraph, so we return cleanly!
    if (this._completedCyclePending && !this._auditionState) {
      this._completedCyclePending = false;
      let swapped = false;
      for (const fn of this._cycleListeners) {
        try {
          if (fn() === true) swapped = true;
        } catch {
          // Ignore cycle listener errors
        }
      }
      if (swapped || !this.isPlaying) return;
    }

    // Handle Audition H -> H* transition
    if (this._auditionState) {
      if (this._auditionState.remainingSteps <= 0) {
        if (this._auditionState.phase === 'H') {
          this._auditionState.phase = 'H*';
          this._auditionState.remainingSteps = this._auditionState.stepsDual;
          this.soundproofSpec = this._auditionState.specDual || null;
          this.matrix = this._auditionState.matrixDual;
          this.currentRowIndex = -1;
          this._releaseAllVoices(0.08);
          this._auditionState.onPhaseChange?.('H*');
          this._emitState();
        } else {
          const doneCb = this._auditionState.onComplete;
          this.stop();
          doneCb?.();
          return;
        }
      }
      this._auditionState.remainingSteps -= 1;
    }

    const numRows = this.soundproofSpec ? this.soundproofSpec.steps.length : this.matrix.length;
    const peekNextRow = numRows > 0 ? (this.currentRowIndex + 1) % numRows : 0;
    const stepSpec = this.soundproofSpec?.steps?.[peekNextRow] || null;
    const durationMult = stepSpec?.durationMult || 1;
    const baseMs = (60000 / this.params.bpm) * durationMult;
    const timing = computeStepTiming(baseMs, this._stepCounter, this.params);
    this._stepCounter += 1;
    this.lastTiming = timing;
    this.stepDurationMs = timing.durationMs;
    this.stepStartPerfMs = performance.now();

    if (numRows === 0) {
      // Empty structure: serene silent pulse so UI & Random Mode stay responsive
      this.currentRowIndex = 0;
      this.activeVertices = [];
      this._completedCyclePending = true;
      this._releaseAllVoices(0.1);
      this._notifyStep(0, [], { isEmpty: true, timing });
      this._timerId = setTimeout(() => this._tickStep(), this.stepDurationMs);
      return;
    }

    const nextRow = peekNextRow;
    this.currentRowIndex = nextRow;
    this._completedCyclePending = nextRow === numRows - 1;

    const activeSet = new Set();
    const activeList = [];
    const voiceMetaByCol = new Map();

    if (stepSpec) {
      for (const v of stepSpec.voices || []) {
        if (!voiceMetaByCol.has(v.channel)) {
          activeList.push(v.channel);
          voiceMetaByCol.set(v.channel, v);
        }
      }
    } else {
      const row = this.matrix[nextRow] || [];
      for (let j = 0; j < row.length; j += 1) {
        if (row[j]) activeList.push(j);
      }
    }

    // Cap simultaneous polyphony cleanly for huge uploaded DBs (up to 8 strongest spread voices)
    const soundingList =
      activeList.length <= 8
        ? activeList
        : activeList.filter((_, idx) => idx % Math.ceil(activeList.length / 8) === 0).slice(0, 8);
    soundingList.forEach((j) => activeSet.add(j));

    this.activeVertices = activeList;

    const ctx = audioEngine.ensureContext({ fromGesture: false });
    if (ctx && ctx.state === 'running') {
      const master = this._ensureMasterGain(ctx);
      this._syncMuteGain(audioEngine.isMuted());

      const voiceCount = Math.max(1, soundingList.length);
      const perVoiceGain = Math.min(0.095, 0.24 / Math.sqrt(voiceCount));
      const now = ctx.currentTime;

      // In Lissajous mode, couple the Y-axis smoothly to harmonic lowpass filter brightness!
      const baseCutoff =
        this.params.timbre === 'warmSaw' ? 1150 : this.params.timbre === 'bell' ? 2800 : 1850;
      const yMod =
        this.params.spacingMode === 'lissajous' && timing.curvePoint
          ? Math.pow(2, timing.curvePoint.y * 0.65 * (this.params.spacingDepth ?? 0.65))
          : 1.0;
      const dynamicCutoff = Math.max(380, Math.min(6200, baseCutoff * yMod));

      if (!this.params.legatoSustain) {
        // Percussive re-articulation mode: release all & re-trigger
        this._releaseAllVoices(0.045);
      } else {
        // Legato sustain mode: release only vertices no longer in this step
        for (const [colIdx, voice] of this._activeVoices.entries()) {
          if (!activeSet.has(colIdx)) {
            this._releaseVoice(voice, 0.14);
            this._activeVoices.delete(colIdx);
          }
        }
      }

      for (const colIdx of soundingList) {
        const vMeta = voiceMetaByCol.get(colIdx) || null;
        const weight = Math.max(0.2, Math.min(1.5, Number(vMeta?.weight ?? 1)));
        const weightedGain = perVoiceGain * weight;
        const existing = this._activeVoices.get(colIdx);
        if (existing && this.params.legatoSustain) {
          // Shared voice! Sustain smoothly with a gentle rhythmic breath accent
          existing.voiceMeta = vMeta;
          existing.gain.gain.cancelScheduledValues(now);
          existing.gain.gain.setTargetAtTime(weightedGain * 1.18, now, 0.03);
          existing.gain.gain.setTargetAtTime(weightedGain * 0.92, now + 0.14, 0.12);
          existing.filter.frequency.setTargetAtTime(dynamicCutoff, now, 0.06);
        } else {
          const voice = this._createVoice(ctx, master, colIdx, weightedGain, vMeta);
          voice.filter.frequency.setTargetAtTime(dynamicCutoff, now, 0.03);
          this._activeVoices.set(colIdx, voice);
        }
      }
    }

    this._notifyStep(nextRow, activeList, {
      isEmpty: false,
      auditionPhase: this._auditionState ? this._auditionState.phase : null,
      totalRows: numRows,
      timing,
    });

    this._timerId = setTimeout(() => this._tickStep(), this.stepDurationMs);
  }

  _notifyStep(rowIndex, activeVertexIndices, meta) {
    for (const fn of this._stepListeners) {
      try {
        fn(rowIndex, activeVertexIndices, meta);
      } catch {
        // Ignore visual subscriber errors
      }
    }
  }

  /**
   * Returns continuous 60fps progress in exact lockstep with the audio step clock.
   */
  getStepProgress() {
    const totalRows = Math.max(1, this.matrix.length);
    if (!this.isPlaying || this.currentRowIndex < 0) {
      return {
        isPlaying: false,
        rowIndex: -1,
        stepFraction: 0,
        loopProgress: 0,
        totalRows: this.matrix.length,
        activeVertices: [],
        auditionPhase: null,
      };
    }

    const elapsed = Math.max(0, performance.now() - this.stepStartPerfMs);
    const stepFraction = Math.min(0.999, elapsed / Math.max(this.stepDurationMs, 1));
    const loopProgress = (this.currentRowIndex + stepFraction) / totalRows;

    return {
      isPlaying: true,
      rowIndex: this.currentRowIndex,
      stepFraction,
      loopProgress,
      totalRows: this.matrix.length,
      activeVertices: this.activeVertices,
      auditionPhase: this._auditionState ? this._auditionState.phase : null,
    };
  }
}

export const hypergraphAudio = new HypergraphAudioSynthesizer();
