/**
 * Global Hypergraph-Aligned Interactive Synthesizer & DJ Deck Audio Engine (P3 + P7)
 *
 * Pure Web Audio API synthesis (zero external audio files or copyrighted waveforms):
 * - Shares `audioEngine.js`'s gesture-unlocked AudioContext.
 * - Independent Music On/Off toggle separate from global SFX Mute (turning Music On
 *   auto-unmutes global Mute in 1 click; global Mute remains the hard master kill-switch).
 * - Supports both:
 *     1. Ambient Mode   — 5-voice detuned analog pad, sub-harmonic drone, warmth filter LFO,
 *                         cross-fed stereo shimmer delay, and sparse glassy motifs.
 *     2. Rhythmic Mode  — Sample-accurate lookahead 16-step Web Audio sequencer driving
 *                         4 independent stems (Sub / Pad / Groove / Shimmer) with synthesized
 *                         kick, snare, hi-hat, sub-bass, scale-locked arpeggiator/chord stabs,
 *                         sidechain pad pumping, and 4 live 3D tactile performance FX pads.
 * - Seamlessly co-controlled by manual 3D deck hardware AND validated copyright-safe
 *   natural-language DSP patches (local keyword compiler or Cloud Run Gemini structured tool).
 * - Preserves automatic -11 dB foreground Hypergraph harmonic lock/ducking (`hypergraphAudio.js`)
 *   and -14 dB multilingual speech ducking (`speechNarrator.js`).
 */

import { audioEngine } from '../services/audioEngine.js';
import { hypergraphAudio } from './hypergraphAudio.js';
import { dataAIAudio } from './dataAIAudio.js';
import {
  DUCKING_DEFAULTS,
  clamp01,
  pickNextMotifFrequency,
  resolveSceneHarmony,
} from '../math/ambientHarmony.js';
import {
  CURATED_VIBE_PRESETS,
  DEFAULT_DECK_PATCH,
  STEM_KEYS,
  compileLocalSoundtrackPrompt,
  cutoffHzToNormalized,
  normalizedToCutoffHz,
  resolveStepEvents,
  validateSoundtrackPatch,
} from '../math/soundtrackPatch.js';

const STORAGE_KEY_V1 = 'portfolio_ambient_soundtrack_v1';
const STORAGE_KEY_V2 = 'portfolio_ambient_soundtrack_v2';

export const AMBIENT_DEFAULTS = Object.freeze({
  enabled: false,
  volume: 0.58,
  warmth: 0.55,
  density: 0.5,
});

const VOICE_PANS = [-0.56, -0.26, 0.0, 0.28, 0.56];
const VOICE_BASE_GAINS = [0.24, 0.19, 0.16, 0.14, 0.12];
const SEQUENCER_LOOKAHEAD_MS = 25;
const SEQUENCER_SCHEDULE_AHEAD_SEC = 0.11;

function readSavedState() {
  try {
    const rawV2 = window.localStorage?.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      const { patch } = validateSoundtrackPatch(parsed?.patch || DEFAULT_DECK_PATCH, DEFAULT_DECK_PATCH);
      return {
        enabled: Boolean(parsed?.enabled),
        volume: clamp01(parsed?.volume, AMBIENT_DEFAULTS.volume),
        warmth: clamp01(parsed?.warmth, AMBIENT_DEFAULTS.warmth),
        density: clamp01(parsed?.density, AMBIENT_DEFAULTS.density),
        patch,
      };
    }

    const rawV1 = window.localStorage?.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      const warmth = clamp01(parsed?.warmth, AMBIENT_DEFAULTS.warmth);
      const { patch } = validateSoundtrackPatch(
        { ...DEFAULT_DECK_PATCH, filterCutoffHz: normalizedToCutoffHz(warmth) },
        DEFAULT_DECK_PATCH
      );
      return {
        enabled: Boolean(parsed?.enabled),
        volume: clamp01(parsed?.volume, AMBIENT_DEFAULTS.volume),
        warmth,
        density: clamp01(parsed?.density, AMBIENT_DEFAULTS.density),
        patch,
      };
    }
  } catch {
    // Ignore privacy-mode or malformed storage
  }
  return {
    ...AMBIENT_DEFAULTS,
    patch: validateSoundtrackPatch(DEFAULT_DECK_PATCH).patch,
  };
}

function writeSavedState(state) {
  try {
    window.localStorage?.setItem(
      STORAGE_KEY_V2,
      JSON.stringify({
        enabled: Boolean(state.enabled),
        volume: Number(state.volume.toFixed(3)),
        warmth: Number(state.warmth.toFixed(3)),
        density: Number(state.density.toFixed(3)),
        patch: state.patch,
      })
    );
  } catch {
    // Ignore privacy-mode or storage-quota errors
  }
}

function createSoftClipCurve(amount = 0.08) {
  const samples = 1024;
  const curve = new Float32Array(samples);
  const k = Math.max(0.01, amount) * 18;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

class AmbientSoundtrackEngine {
  constructor() {
    const saved = readSavedState();
    this.enabled = saved.enabled;
    this.volume = saved.volume;
    this.warmth = saved.warmth;
    this.density = saved.density;
    this.patch = saved.patch;

    this.sceneContext = {
      sceneName: 'Home',
      snapshot: null,
      hypergraph: null,
    };
    this.aestheticId = 'midnight';
    this.foregroundState = {
      isPlaying: Boolean(hypergraphAudio.isPlaying),
      ...hypergraphAudio.getParams(),
    };
    this._speechDucked = false;
    this._suspended = false;

    // Live 3D tactile performance pads (momentary or toggled FX states)
    this._padFx = {
      sweep: false,
      stutter: false,
      arpBurst: false,
      drop: false,
    };
    this._lastPromptMeta = null;

    this.harmony = this._computeHarmony();
    this._listeners = new Set();

    // Web Audio graph handles (created lazily on first gesture-unlocked play)
    this._ctx = null;
    this._graph = null;
    this._noiseBuffer = null;

    // Ambient motif scheduler
    this._motifTimerId = null;
    this._motifStep = 0;
    this._lastMotifIdx = -1;
    this._lastMotifPerfMs = 0;
    this._lastMotifFreq = 0;

    // Lookahead 16-step rhythmic sequencer state
    this._seqTimerId = null;
    this._nextStepTime = 0;
    this._currentStep = 0;
    this._visualStep = 0;
    this._lastBeatPerfMs = 0;
    this._lastStepPerfMs = 0;
    this._analyserBins = null;

    // Subscribe to global master Mute kill-switch
    this._unsubMute = audioEngine.subscribe((muted) => {
      if (!muted && this.enabled && !this._suspended) {
        this._ensureGraphRunning({ fromGesture: false });
      }
      this._syncAudioParams({ immediate: false, reason: 'mute' });
      this._syncSequencerLifecycle();
      this._emit();
    });

    // Subscribe to foreground Hypergraph Synthesizer / Acoustic Loom playback & tuning
    this._unsubFgState = hypergraphAudio.subscribeState((snap) => {
      this.foregroundState = {
        ...this.foregroundState,
        isPlaying: Boolean(snap?.isPlaying),
        ...hypergraphAudio.getParams(),
      };
      this._recomputeAndSync({ reason: snap?.isPlaying ? 'duck-lock' : 'duck-release' });
    });

    this._unsubFgParams = hypergraphAudio.subscribeParams((params) => {
      this.foregroundState = {
        ...this.foregroundState,
        isPlaying: Boolean(hypergraphAudio.isPlaying),
        ...params,
      };
      if (this.foregroundState.isPlaying) {
        this._recomputeAndSync({ reason: 'fg-retune' });
      }
    });

    // Subscribe to foreground Data & AI execution trace sonifier (P9.1)
    this._unsubDataAIState = dataAIAudio.subscribeState((snap) => {
      const hgPlaying = Boolean(hypergraphAudio.isPlaying);
      if (hgPlaying) return;
      this.foregroundState = {
        ...this.foregroundState,
        isPlaying: Boolean(snap?.isPlaying),
        rootFreq: snap?.rootFreq || this.foregroundState.rootFreq,
        scaleType: snap?.scaleType || this.foregroundState.scaleType,
      };
      this._recomputeAndSync({ reason: snap?.isPlaying ? 'data-ai-duck-lock' : 'data-ai-duck-release' });
    });
  }

  _computeHarmony() {
    return resolveSceneHarmony({
      sceneName: this.sceneContext.sceneName,
      snapshot: this.sceneContext.snapshot,
      hypergraph: this.sceneContext.hypergraph,
      aestheticId: this.aestheticId,
      foregroundAudio: this.foregroundState,
      userWarmth: this.warmth,
      userDensity: this.density,
      customPatch: this.patch,
    });
  }

  getState() {
    const muted = audioEngine.isMuted();
    const isAudible = Boolean(
      this.enabled && !muted && !this._suspended && this._graph && this._ctx?.state === 'running'
    );
    return {
      enabled: this.enabled,
      muted,
      suspended: this._suspended,
      isAudible,
      isArmed: Boolean(this.enabled && !muted && !this._suspended && !isAudible),
      volume: this.volume,
      warmth: this.warmth,
      density: this.density,
      aestheticId: this.aestheticId,
      harmony: this.harmony,
      patch: {
        ...this.patch,
        stems: { ...this.patch.stems },
      },
      padFx: { ...this._padFx },
      currentStep: this._visualStep,
      lastPromptMeta: this._lastPromptMeta,
      isDucked: Boolean(this.harmony?.harmonicLocked || this._speechDucked),
      isSpeechDucked: Boolean(this._speechDucked),
      harmonicLocked: Boolean(this.harmony?.harmonicLocked),
    };
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emit() {
    const snap = this.getState();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  _persist() {
    writeSavedState({
      enabled: this.enabled,
      volume: this.volume,
      warmth: this.warmth,
      density: this.density,
      patch: this.patch,
    });
  }

  onUserGestureUnlock() {
    if (!this.enabled || this._suspended || audioEngine.isMuted()) return;
    if (!this._graph || this._ctx?.state !== 'running') {
      this._ensureGraphRunning({ fromGesture: true });
      this._syncAudioParams({ immediate: false, reason: 'unlock' });
      this._syncSequencerLifecycle();
      this._emit();
    }
  }

  /**
   * Temporarily suspends site ambient music & sequencer without altering the user's
   * persisted enabled preference (used when entering isolated fullscreen game scenes).
   */
  setSuspended(suspended) {
    const next = Boolean(suspended);
    if (next === this._suspended) return this._suspended;
    this._suspended = next;
    if (next) {
      this._clearMotifTimer();
      this._stopSequencer();
      this._syncAudioParams({ immediate: false, reason: 'suspend' });
    } else if (this.enabled && !audioEngine.isMuted()) {
      this._ensureGraphRunning({ fromGesture: false });
      this._syncAudioParams({ immediate: false, reason: 'enable' });
      this._syncSequencerLifecycle();
      if (this.harmony.motifsAllowed && this.patch.mode === 'ambient' && !this._speechDucked) {
        this._scheduleNextMotif(1600);
      }
    }
    this._emit();
    return this._suspended;
  }

  setEnabled(nextEnabled, { fromGesture = true } = {}) {
    const target = Boolean(nextEnabled);

    if (target) {
      if (fromGesture) {
        if (audioEngine.isMuted()) {
          audioEngine.setMuted(false);
        } else {
          audioEngine.unlock();
        }
      }
      this.enabled = true;
      this._persist();
      this._ensureGraphRunning({ fromGesture });
      this._syncAudioParams({ immediate: false, reason: 'enable' });
      this._syncSequencerLifecycle();
      if (this.patch.mode === 'ambient') {
        this._scheduleNextMotif(1400);
      }
    } else {
      this.enabled = false;
      this._persist();
      this._clearMotifTimer();
      this._stopSequencer();
      this._syncAudioParams({ immediate: false, reason: 'disable' });
    }

    this._emit();
    return this.enabled;
  }

  toggle({ fromGesture = true } = {}) {
    return this.setEnabled(!this.enabled, { fromGesture });
  }

  setVolume(value) {
    const next = clamp01(value, this.volume);
    if (Math.abs(next - this.volume) < 0.002) return this.volume;
    this.volume = next;
    this._persist();
    this._syncAudioParams({ immediate: false, reason: 'param' });
    this._emit();
    return this.volume;
  }

  setWarmth(value) {
    const next = clamp01(value, this.warmth);
    if (Math.abs(next - this.warmth) < 0.002) return this.warmth;
    this.warmth = next;
    this.patch = validateSoundtrackPatch(
      { ...this.patch, filterCutoffHz: normalizedToCutoffHz(next) },
      this.patch
    ).patch;
    this._persist();
    this._recomputeAndSync({ reason: 'param' });
    return this.warmth;
  }

  setDensity(value) {
    const next = clamp01(value, this.density);
    if (Math.abs(next - this.density) < 0.002) return this.density;
    this.density = next;
    this._persist();
    this._recomputeAndSync({ reason: 'param' });
    return this.density;
  }

  // --- P7.1 Synth & DJ Deck Co-Control API ---

  applyPatch(rawPatch, { source = 'manual', autoPlay = false, prompt = '' } = {}) {
    const { patch, warnings, clamped } = validateSoundtrackPatch(rawPatch, this.patch);
    this.patch = patch;
    this.warmth = cutoffHzToNormalized(patch.filterCutoffHz);
    if (prompt || source !== 'manual') {
      this._lastPromptMeta = {
        source,
        prompt: String(prompt || '').trim(),
        label: patch.label,
        moodSummary: patch.moodSummary,
        warnings,
        clamped,
        timestamp: Date.now(),
      };
    }
    this._persist();

    if (autoPlay && !this.enabled) {
      this.setEnabled(true, { fromGesture: true });
    }
    this._recomputeAndSync({ reason: 'patch' });
    return { patch: this.patch, warnings, clamped };
  }

  setMode(mode) {
    const nextMode = mode === 'rhythmic' ? 'rhythmic' : 'ambient';
    if (nextMode === this.patch.mode) return this.patch.mode;
    const nextGroove =
      nextMode === 'rhythmic' && this.patch.groove === 'none' ? 'pulse' : this.patch.groove;
    this.applyPatch({ mode: nextMode, groove: nextGroove }, { source: 'manual' });
    return this.patch.mode;
  }

  setBpm(bpm) {
    this.applyPatch({ bpm }, { source: 'manual' });
    return this.patch.bpm;
  }

  setGroove(groove) {
    const nextMode = groove !== 'none' ? 'rhythmic' : this.patch.mode;
    this.applyPatch({ groove, mode: nextMode }, { source: 'manual' });
    return this.patch.groove;
  }

  setArpPattern(arpPattern) {
    this.applyPatch({ arpPattern }, { source: 'manual' });
    return this.patch.arpPattern;
  }

  setFilterCutoff(cutoffHz) {
    this.applyPatch({ filterCutoffHz: cutoffHz }, { source: 'manual' });
    return this.patch.filterCutoffHz;
  }

  setFilterQ(filterQ) {
    this.applyPatch({ filterQ }, { source: 'manual' });
    return this.patch.filterQ;
  }

  setSwing(swing) {
    this.applyPatch({ swing }, { source: 'manual' });
    return this.patch.swing;
  }

  setShimmerWet(shimmerWet) {
    this.applyPatch({ shimmerWet }, { source: 'manual' });
    return this.patch.shimmerWet;
  }

  setRootAndScale(rootNote, scale) {
    this.applyPatch(
      {
        rootNote: rootNote ?? this.patch.rootNote,
        scale: scale ?? this.patch.scale,
        followScene: false,
      },
      { source: 'manual' }
    );
    return { rootNote: this.patch.rootNote, scale: this.patch.scale };
  }

  setFollowScene(followScene) {
    const next = Boolean(followScene);
    this.applyPatch(
      {
        followScene: next,
        label: next ? 'Scene Adaptive' : this.patch.label,
      },
      { source: 'manual' }
    );
    return this.patch.followScene;
  }

  setStemLevel(stemKey, level) {
    if (!STEM_KEYS.includes(stemKey)) return 0;
    const clamped = clamp01(level, this.patch.stems[stemKey]);
    if (Math.abs(clamped - this.patch.stems[stemKey]) < 0.002) return clamped;
    this.patch = validateSoundtrackPatch(
      {
        ...this.patch,
        stems: { ...this.patch.stems, [stemKey]: clamped },
      },
      this.patch
    ).patch;
    this._persist();
    this._syncAudioParams({ immediate: false, reason: 'param' });
    this._emit();
    return this.patch.stems[stemKey];
  }

  applyVibePreset(presetId, { autoPlay = true } = {}) {
    const preset = CURATED_VIBE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return null;
    return this.applyPatch(preset.patch, {
      source: 'preset',
      autoPlay,
      prompt: preset.prompt,
    });
  }

  applyLocalPrompt(promptText, { autoPlay = true } = {}) {
    const compiled = compileLocalSoundtrackPrompt(promptText, this.patch);
    const applied = this.applyPatch(compiled.patch, {
      source: 'local',
      autoPlay,
      prompt: promptText,
    });
    return {
      ...applied,
      source: 'local',
      matchedKeywords: compiled.matchedKeywords,
    };
  }

  /**
   * Activates or releases one of the 4 live 3D tactile modulation pads:
   * `'sweep' | 'stutter' | 'arpBurst' | 'drop'`
   */
  setPadFx(padId, active) {
    if (!(padId in this._padFx)) return false;
    const next = Boolean(active);
    if (this._padFx[padId] === next) return next;
    this._padFx[padId] = next;

    // In Ambient mode, triggering Arp Burst immediately plays a shimmering 4-note cascade!
    if (next && padId === 'arpBurst' && this.patch.mode === 'ambient' && this.enabled) {
      this._triggerAmbientArpCascade();
    }

    this._syncAudioParams({ immediate: false, reason: 'pad-fx' });
    this._emit();
    return next;
  }

  togglePadFx(padId) {
    if (!(padId in this._padFx)) return false;
    return this.setPadFx(padId, !this._padFx[padId]);
  }

  resetControls() {
    this.volume = AMBIENT_DEFAULTS.volume;
    this.warmth = AMBIENT_DEFAULTS.warmth;
    this.density = AMBIENT_DEFAULTS.density;
    this.patch = validateSoundtrackPatch(DEFAULT_DECK_PATCH).patch;
    this._padFx = { sweep: false, stutter: false, arpBurst: false, drop: false };
    this._lastPromptMeta = null;
    this._persist();
    this._recomputeAndSync({ reason: 'param' });
  }

  setSceneContext({ sceneName = 'Home', snapshot = null, hypergraph = null } = {}) {
    this.sceneContext = { sceneName, snapshot, hypergraph };
    this._recomputeAndSync({ reason: 'scene' });
  }

  setAesthetic(aestheticId = 'midnight') {
    if (!aestheticId || aestheticId === this.aestheticId) return;
    this.aestheticId = aestheticId;
    this._recomputeAndSync({ reason: 'aesthetic' });
  }

  setSpeechDucking(active) {
    const next = Boolean(active);
    if (next === this._speechDucked) return next;
    this._speechDucked = next;
    if (next) {
      this._clearMotifTimer();
    } else if (
      this.enabled &&
      !audioEngine.isMuted() &&
      this._graph &&
      this.harmony.motifsAllowed &&
      this.patch.mode === 'ambient'
    ) {
      this._scheduleNextMotif(1800);
    }
    this._syncAudioParams({ immediate: false, reason: next ? 'duck-lock' : 'duck-release' });
    this._syncSequencerLifecycle();
    this._emit();
    return this._speechDucked;
  }

  _recomputeAndSync({ reason = 'scene' } = {}) {
    this.harmony = this._computeHarmony();
    this._syncAudioParams({ immediate: false, reason });
    this._syncSequencerLifecycle();

    if (this.enabled && !this._suspended && !audioEngine.isMuted() && this._graph) {
      if (this.harmony.motifsAllowed && this.patch.mode === 'ambient' && !this._speechDucked) {
        if (!this._motifTimerId) {
          this._scheduleNextMotif(2200);
        }
      } else {
        this._clearMotifTimer();
      }
    }
    this._emit();
  }

  _ensureGraphRunning({ fromGesture = false } = {}) {
    const ctx = audioEngine.ensureContext({ fromGesture });
    if (!ctx) return false;
    if (ctx.state === 'suspended' && !audioEngine.isMuted()) {
      ctx.resume().catch(() => {});
    }
    if (this._graph && this._ctx === ctx) {
      return true;
    }

    this._disposeGraph();
    this._ctx = ctx;
    this._noiseBuffer = this._createNoiseBuffer(ctx);
    this._graph = this._buildSynthesisGraph(ctx);
    this._syncAudioParams({ immediate: true, reason: 'init' });
    this._syncSequencerLifecycle();
    if (this.enabled && this.harmony.motifsAllowed && this.patch.mode === 'ambient') {
      this._scheduleNextMotif(1800);
    }
    return true;
  }

  _createNoiseBuffer(ctx) {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _createPanner(ctx, panValue) {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(panValue, ctx.currentTime);
      return p;
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(1, ctx.currentTime);
    return g;
  }

  _buildSynthesisGraph(ctx) {
    const now = ctx.currentTime;
    const h = this.harmony;
    const p = this.patch;

    // Master safety dynamics compressor -> soft clipper -> masterGain -> analyser -> destination
    const masterSum = ctx.createGain();
    masterSum.gain.setValueAtTime(1.0, now);

    const driveShaper =
      typeof ctx.createWaveShaper === 'function' ? ctx.createWaveShaper() : null;
    if (driveShaper) {
      driveShaper.curve = createSoftClipCurve(p.drive);
      driveShaper.oversample = '2x';
    }

    const compressor =
      typeof ctx.createDynamicsCompressor === 'function'
        ? ctx.createDynamicsCompressor()
        : null;
    if (compressor) {
      compressor.threshold.setValueAtTime(-12, now);
      compressor.knee.setValueAtTime(18, now);
      compressor.ratio.setValueAtTime(4, now);
      compressor.attack.setValueAtTime(0.005, now);
      compressor.release.setValueAtTime(0.14, now);
    }

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.82;
    this._analyserBins = new Uint8Array(analyser.frequencyBinCount);

    let chainNode = masterSum;
    if (driveShaper) {
      chainNode.connect(driveShaper);
      chainNode = driveShaper;
    }
    if (compressor) {
      chainNode.connect(compressor);
      chainNode = compressor;
    }
    chainNode.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    // 4 Independent Stem Buses (Sub / Pad / Groove / Shimmer)
    const subBusGain = ctx.createGain();
    subBusGain.gain.setValueAtTime(p.stems.sub, now);
    subBusGain.connect(masterSum);

    const padBusGain = ctx.createGain();
    padBusGain.gain.setValueAtTime(p.stems.pad, now);
    const padSidechainGain = ctx.createGain();
    padSidechainGain.gain.setValueAtTime(1.0, now);
    padSidechainGain.connect(padBusGain);
    padBusGain.connect(masterSum);

    const grooveBusGain = ctx.createGain();
    grooveBusGain.gain.setValueAtTime(p.stems.groove, now);
    grooveBusGain.connect(masterSum);

    const shimmerBusGain = ctx.createGain();
    shimmerBusGain.gain.setValueAtTime(p.stems.shimmer, now);
    shimmerBusGain.connect(masterSum);

    // Warmth lowpass filter with slow organic breathing LFO (also modulated by 3D Sweep pad)
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(h.filterCutoffHz, now);
    warmthFilter.Q.setValueAtTime(h.filterQ || 1.25, now);

    const lfoOsc = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(0.068, now);
    lfoGain.gain.setValueAtTime(h.filterCutoffHz * 0.14, now);
    lfoOsc.connect(lfoGain);
    lfoGain.connect(warmthFilter.frequency);
    lfoOsc.start(now);

    const padDryGain = ctx.createGain();
    padDryGain.gain.setValueAtTime(0.86, now);
    warmthFilter.connect(padDryGain);
    padDryGain.connect(padSidechainGain);

    // Algorithmic stereo shimmer delay bus (zero external impulse responses)
    const shimmerIn = ctx.createGain();
    shimmerIn.gain.setValueAtTime(1.0, now);

    const delayL = ctx.createDelay(1.2);
    const delayR = ctx.createDelay(1.2);
    delayL.delayTime.setValueAtTime(0.37, now);
    delayR.delayTime.setValueAtTime(0.53, now);

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.setValueAtTime(0.36, now);
    fbR.gain.setValueAtTime(0.36, now);

    const wetTone = ctx.createBiquadFilter();
    wetTone.type = 'lowpass';
    wetTone.frequency.setValueAtTime(2100, now);
    wetTone.Q.setValueAtTime(0.65, now);

    const panL = this._createPanner(ctx, -0.72);
    const panR = this._createPanner(ctx, 0.72);

    const shimmerWetGain = ctx.createGain();
    shimmerWetGain.gain.setValueAtTime(h.shimmerWet, now);

    warmthFilter.connect(shimmerIn);
    shimmerIn.connect(delayL);
    shimmerIn.connect(delayR);

    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    delayL.connect(panL);
    delayR.connect(panR);
    panL.connect(wetTone);
    panR.connect(wetTone);
    wetTone.connect(shimmerWetGain);
    shimmerWetGain.connect(shimmerBusGain);

    // Groove filter bus (shared by rhythmic arp/plucks so 3D cutoff & Q sculpt the whole deck!)
    const grooveFilter = ctx.createBiquadFilter();
    grooveFilter.type = 'lowpass';
    grooveFilter.frequency.setValueAtTime(Math.min(5200, h.filterCutoffHz * 1.35), now);
    grooveFilter.Q.setValueAtTime(h.filterQ || 1.25, now);
    grooveFilter.connect(grooveBusGain);
    const grooveShimmerSend = ctx.createGain();
    grooveShimmerSend.gain.setValueAtTime(0.34, now);
    grooveFilter.connect(grooveShimmerSend);
    grooveShimmerSend.connect(shimmerIn);

    // Sub-harmonic grounding drone (pure sine root + soft fifth triangle -> subBusGain)
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(240, now);
    subFilter.Q.setValueAtTime(0.7, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.14 * h.subGainMult, now);
    subFilter.connect(subGain);
    subGain.connect(subBusGain);

    const subOscA = ctx.createOscillator();
    subOscA.type = 'sine';
    subOscA.frequency.setValueAtTime(h.subDroneHz, now);
    subOscA.connect(subFilter);
    subOscA.start(now);

    const subOscB = ctx.createOscillator();
    const subOscBGain = ctx.createGain();
    subOscB.type = 'triangle';
    subOscB.frequency.setValueAtTime(h.subDroneHz * 1.5, now);
    subOscBGain.gain.setValueAtTime(0.28, now);
    subOscB.connect(subOscBGain);
    subOscBGain.connect(subFilter);
    subOscB.start(now);

    // 5 persistent detuned warm analog pad voices
    const padVoices = [];
    for (let i = 0; i < 5; i += 1) {
      const freq = h.padFrequencies[i] || h.rootHz * (1 + i * 0.5);
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(this._voiceGainForIndex(i, h), now);

      const panner = this._createPanner(ctx, VOICE_PANS[i] || 0);

      const oscA = ctx.createOscillator();
      oscA.type = i === 0 ? 'sine' : 'triangle';
      oscA.frequency.setValueAtTime(freq, now);
      oscA.detune.setValueAtTime(-h.detuneCents * (0.6 + i * 0.12), now);

      const oscB = ctx.createOscillator();
      const oscBGain = ctx.createGain();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(freq, now);
      oscB.detune.setValueAtTime(h.detuneCents * (0.7 + i * 0.14), now);
      oscBGain.gain.setValueAtTime(0.65, now);

      oscA.connect(voiceGain);
      oscB.connect(oscBGain);
      oscBGain.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(warmthFilter);

      oscA.start(now);
      oscB.start(now);

      padVoices.push({ oscA, oscB, oscBGain, voiceGain, panner });
    }

    return {
      masterSum,
      driveShaper,
      compressor,
      masterGain,
      analyser,
      subBusGain,
      padBusGain,
      padSidechainGain,
      grooveBusGain,
      grooveFilter,
      grooveShimmerSend,
      shimmerBusGain,
      warmthFilter,
      lfoOsc,
      lfoGain,
      padDryGain,
      shimmerIn,
      delayL,
      delayR,
      fbL,
      fbR,
      wetTone,
      panL,
      panR,
      shimmerWetGain,
      subFilter,
      subGain,
      subOscA,
      subOscB,
      subOscBGain,
      padVoices,
    };
  }

  _voiceGainForIndex(idx, harmony) {
    const base = VOICE_BASE_GAINS[idx] || 0.1;
    if (idx <= 1) {
      return base * (0.85 + harmony.density * 0.25);
    }
    const threshold = (idx - 2) * 0.22;
    const bloom = clamp01((harmony.density - threshold + 0.28) / 0.72, 0.5);
    return base * (0.28 + bloom * 0.85);
  }

  _syncAudioParams({ immediate = false, reason = 'param' } = {}) {
    if (!this._graph || !this._ctx) return;
    const g = this._graph;
    const now = this._ctx.currentTime;
    const h = this.harmony;
    const p = this.patch;
    const muted = audioEngine.isMuted();

    const userGainCurve = Math.pow(clamp01(this.volume, 0.58), 1.35) * 0.28;
    const speechMult = this._speechDucked ? 0.2 : 1.0;
    const targetMaster =
      this.enabled && !muted && !this._suspended ? userGainCurve * h.duckGain * speechMult : 0;

    // Live 3D Pad FX offsets (Sweep lifts cutoff+Q; Drop opens shimmer & softens sub drone)
    const sweepLift = this._padFx.sweep ? 2.15 : 1.0;
    const dropFilterLift = this._padFx.drop ? 1.45 : 1.0;
    const effectiveCutoff = Math.max(
      180,
      Math.min(5400, h.filterCutoffHz * sweepLift * dropFilterLift)
    );
    const effectiveQ = Math.max(
      0.5,
      Math.min(8.5, (h.filterQ || p.filterQ || 1.25) + (this._padFx.sweep ? 2.4 : 0))
    );
    const effectiveShimmer = Math.min(
      0.48,
      h.shimmerWet + (this._padFx.drop ? 0.14 : 0) + (this._padFx.stutter ? 0.08 : 0)
    );

    // Tempo-synced stereo delay in rhythmic mode (dotted 8th & quarter) vs ambient golden times
    const beatSec = 60 / Math.max(55, Math.min(160, p.bpm || 96));
    const targetDelayL = p.mode === 'rhythmic' ? Math.min(1.1, beatSec * 0.75) : 0.37;
    const targetDelayR = p.mode === 'rhythmic' ? Math.min(1.1, beatSec * 0.5) : 0.53;

    // Sub drone sits slightly gentler in rhythmic mode to leave headroom for bass & kick
    const subDroneScale = p.mode === 'rhythmic' ? 0.45 : 1.0;
    const subTarget =
      0.135 * h.subGainMult * subDroneScale * (this._padFx.drop ? 0.25 : 1.0) * (0.72 + (1 - h.warmth * 0.35));

    if (g.driveShaper && (reason === 'patch' || reason === 'init' || reason === 'param')) {
      g.driveShaper.curve = createSoftClipCurve(p.drive);
    }

    let gainTc = 0.22;
    if (reason === 'mute' || reason === 'disable' || reason === 'suspend') gainTc = 0.06;
    else if (reason === 'enable' || reason === 'unlock') gainTc = 0.45;
    else if (reason === 'duck-lock') gainTc = DUCKING_DEFAULTS.duckAttackSec;
    else if (reason === 'duck-release') gainTc = DUCKING_DEFAULTS.duckReleaseSec;
    else if (reason === 'pad-fx') gainTc = 0.09;

    let pitchTc = DUCKING_DEFAULTS.sceneCrossfadeSec;
    if (reason === 'duck-lock' || reason === 'fg-retune') {
      pitchTc = DUCKING_DEFAULTS.lockRetuneSec;
    } else if (reason === 'param' || reason === 'patch') {
      pitchTc = 0.22;
    }

    if (immediate) {
      g.masterGain.gain.setValueAtTime(targetMaster, now);
      g.subBusGain.gain.setValueAtTime(p.stems.sub, now);
      g.padBusGain.gain.setValueAtTime(p.stems.pad, now);
      g.grooveBusGain.gain.setValueAtTime(p.stems.groove, now);
      g.shimmerBusGain.gain.setValueAtTime(p.stems.shimmer, now);
      g.warmthFilter.frequency.setValueAtTime(effectiveCutoff, now);
      g.warmthFilter.Q.setValueAtTime(effectiveQ, now);
      g.grooveFilter.frequency.setValueAtTime(Math.min(5400, effectiveCutoff * 1.35), now);
      g.grooveFilter.Q.setValueAtTime(effectiveQ, now);
      g.delayL.delayTime.setValueAtTime(targetDelayL, now);
      g.delayR.delayTime.setValueAtTime(targetDelayR, now);
      g.shimmerWetGain.gain.setValueAtTime(effectiveShimmer, now);
      g.subGain.gain.setValueAtTime(subTarget, now);
      g.subOscA.frequency.setValueAtTime(h.subDroneHz, now);
      g.subOscB.frequency.setValueAtTime(h.subDroneHz * 1.5, now);
      g.padVoices.forEach((v, i) => {
        const f = h.padFrequencies[i] || h.rootHz * (1 + i * 0.5);
        v.oscA.frequency.setValueAtTime(f, now);
        v.oscB.frequency.setValueAtTime(f, now);
        v.voiceGain.gain.setValueAtTime(this._voiceGainForIndex(i, h), now);
      });
      return;
    }

    g.masterGain.gain.setTargetAtTime(targetMaster, now, gainTc);
    g.subBusGain.gain.setTargetAtTime(p.stems.sub, now, 0.08);
    g.padBusGain.gain.setTargetAtTime(p.stems.pad, now, 0.08);
    g.grooveBusGain.gain.setTargetAtTime(p.stems.groove, now, 0.08);
    g.shimmerBusGain.gain.setTargetAtTime(p.stems.shimmer, now, 0.08);

    const filterTc = reason === 'pad-fx' ? 0.1 : 0.22;
    g.warmthFilter.frequency.setTargetAtTime(effectiveCutoff, now, filterTc);
    g.warmthFilter.Q.setTargetAtTime(effectiveQ, now, filterTc);
    g.grooveFilter.frequency.setTargetAtTime(Math.min(5400, effectiveCutoff * 1.35), now, filterTc);
    g.grooveFilter.Q.setTargetAtTime(effectiveQ, now, filterTc);

    g.lfoOsc.frequency.setTargetAtTime(0.045 + h.driftRate * 0.11, now, 0.4);
    g.lfoGain.gain.setTargetAtTime(
      effectiveCutoff * (this._padFx.sweep ? 0.04 : 0.1 + h.driftRate * 0.12),
      now,
      0.3
    );

    g.delayL.delayTime.setTargetAtTime(targetDelayL, now, 0.25);
    g.delayR.delayTime.setTargetAtTime(targetDelayR, now, 0.25);
    g.shimmerWetGain.gain.setTargetAtTime(effectiveShimmer, now, 0.2);

    g.subGain.gain.setTargetAtTime(subTarget, now, 0.22);
    g.subOscA.frequency.setTargetAtTime(h.subDroneHz, now, pitchTc);
    g.subOscB.frequency.setTargetAtTime(h.subDroneHz * 1.5, now, pitchTc);

    g.padVoices.forEach((v, i) => {
      const f = h.padFrequencies[i] || h.rootHz * (1 + i * 0.5);
      v.oscA.frequency.setTargetAtTime(f, now, pitchTc);
      v.oscB.frequency.setTargetAtTime(f, now, pitchTc);
      v.oscA.detune.setTargetAtTime(-h.detuneCents * (0.6 + i * 0.12), now, 0.35);
      v.oscB.detune.setTargetAtTime(h.detuneCents * (0.7 + i * 0.14), now, 0.35);
      v.voiceGain.gain.setTargetAtTime(this._voiceGainForIndex(i, h), now, 0.28);
    });
  }

  // =========================================================================
  // Lookahead 16-Step Rhythmic Sequencer & Pure Web Audio Drum / Bass / Arp Voices
  // =========================================================================

  _shouldRunSequencer() {
    return Boolean(
      this.enabled &&
        !this._suspended &&
        !audioEngine.isMuted() &&
        this._graph &&
        this._ctx &&
        this.patch.mode === 'rhythmic' &&
        !this.harmony?.harmonicLocked &&
        !this._speechDucked
    );
  }

  _syncSequencerLifecycle() {
    if (this._shouldRunSequencer()) {
      if (this._seqTimerId === null) {
        this._startSequencer();
      }
    } else if (this._seqTimerId !== null) {
      this._stopSequencer();
    }
  }

  _startSequencer() {
    if (!this._ctx || this._seqTimerId !== null) return;
    this._currentStep = 0;
    this._nextStepTime = this._ctx.currentTime + 0.05;
    this._seqTimerId = setInterval(() => this._sequencerTick(), SEQUENCER_LOOKAHEAD_MS);
  }

  _stopSequencer() {
    if (this._seqTimerId !== null) {
      clearInterval(this._seqTimerId);
      this._seqTimerId = null;
    }
  }

  _sequencerTick() {
    if (!this._shouldRunSequencer() || !this._ctx || this._ctx.state !== 'running') return;

    const now = this._ctx.currentTime;
    // Recover cleanly if tab was backgrounded and nextStepTime fell behind
    if (this._nextStepTime < now - 0.2) {
      this._nextStepTime = now + 0.03;
    }

    const sixteenthSec = 60 / Math.max(55, Math.min(160, this.patch.bpm || 96)) / 4;
    let safety = 0;
    while (this._nextStepTime < now + SEQUENCER_SCHEDULE_AHEAD_SEC && safety < 8) {
      const stepIdx = this._currentStep;
      const ev = resolveStepEvents(this.patch, stepIdx, this.harmony.motifFrequencies, {
        padFx: this._padFx,
      });
      const scheduledTime = this._nextStepTime + ev.swingOffsetRatio * sixteenthSec;
      this._scheduleStepAudio(ev, scheduledTime, sixteenthSec);

      this._visualStep = stepIdx;
      this._lastStepPerfMs = performance.now();
      if (stepIdx % 4 === 0 || ev.kickVel > 0.65) {
        this._lastBeatPerfMs = this._lastStepPerfMs;
      }

      this._nextStepTime += sixteenthSec;
      this._currentStep = (this._currentStep + 1) % 16;
      safety += 1;
    }
  }

  _scheduleStepAudio(ev, time, sixteenthSec) {
    if (!this._ctx || !this._graph) return;
    const ctx = this._ctx;
    const g = this._graph;

    // 1. Pad sidechain pumping on strong kicks
    if (ev.padDuckAmount > 0.04) {
      const dip = Math.max(0.45, 1.0 - ev.padDuckAmount);
      g.padSidechainGain.gain.cancelScheduledValues(time);
      g.padSidechainGain.gain.setValueAtTime(1.0, time);
      g.padSidechainGain.gain.linearRampToValueAtTime(dip, time + 0.015);
      g.padSidechainGain.gain.exponentialRampToValueAtTime(1.0, time + sixteenthSec * 2.2);
    }

    // 2. Procedural Analog Kick Drum -> grooveBusGain + subBusGain punch
    if (ev.kickVel > 0.02) {
      this._triggerKick(ctx, time, ev.kickVel);
    }

    // 3. Procedural Snare / Rimshot -> grooveBusGain
    if (ev.snareVel > 0.02) {
      this._triggerSnare(ctx, time, ev.snareVel);
    }

    // 4. Procedural Metallic Filtered Hi-Hat -> grooveBusGain
    if (ev.hatVel > 0.02) {
      this._triggerHat(ctx, time, ev.hatVel);
    }

    // 5. Rhythmic Sub-Bass Pluck -> subBusGain
    if (ev.bassFreq && ev.bassVel > 0.02) {
      this._triggerBassNote(ctx, time, ev.bassFreq, ev.bassVel, sixteenthSec);
    }

    // 6. Scale-Locked Arpeggiator / Chord Stab -> grooveFilter
    if (ev.arpVel > 0.02) {
      if (Array.isArray(ev.arpChordFreqs) && ev.arpChordFreqs.length > 0) {
        this._triggerChordStab(ctx, time, ev.arpChordFreqs, ev.arpVel, sixteenthSec);
      } else if (ev.arpFreq) {
        this._triggerArpNote(ctx, time, ev.arpFreq, ev.arpVel, sixteenthSec);
      }
    }
  }

  _triggerKick(ctx, time, vel) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);

    const peak = 0.44 * vel;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(env);
    env.connect(this._graph.grooveBusGain);
    osc.start(time);
    osc.stop(time + 0.26);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }

  _triggerSnare(ctx, time, vel) {
    // Filtered noise burst + subtle pitched body
    if (this._noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, time);
      bp.Q.setValueAtTime(1.1, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(0.24 * vel, time + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

      noise.connect(bp);
      bp.connect(env);
      env.connect(this._graph.grooveBusGain);
      noise.start(time);
      noise.stop(time + 0.16);
      noise.onended = () => {
        try {
          noise.disconnect();
          bp.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      };
    }

    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, time);
    body.frequency.exponentialRampToValueAtTime(125, time + 0.06);
    bodyEnv.gain.setValueAtTime(0.0001, time);
    bodyEnv.gain.linearRampToValueAtTime(0.14 * vel, time + 0.003);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

    body.connect(bodyEnv);
    bodyEnv.connect(this._graph.grooveBusGain);
    body.start(time);
    body.stop(time + 0.11);
    body.onended = () => {
      try {
        body.disconnect();
        bodyEnv.disconnect();
      } catch {
        // ignore
      }
    };
  }

  _triggerHat(ctx, time, vel) {
    if (!this._noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, time);
    hp.Q.setValueAtTime(0.9, time);

    const env = ctx.createGain();
    const decay = vel > 0.6 ? 0.085 : 0.042;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.11 * vel, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    noise.connect(hp);
    hp.connect(env);
    env.connect(this._graph.grooveBusGain);
    noise.start(time);
    noise.stop(time + decay + 0.02);
    noise.onended = () => {
      try {
        noise.disconnect();
        hp.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }

  _triggerBassNote(ctx, time, freq, vel, sixteenthSec) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(680, this.harmony.filterCutoffHz * 0.55), time);
    lp.frequency.exponentialRampToValueAtTime(160, time + sixteenthSec * 1.9);
    lp.Q.setValueAtTime(1.6, time);

    const env = ctx.createGain();
    const dur = Math.max(0.11, sixteenthSec * 1.95);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.2 * vel, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(this._graph.subBusGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
    osc.onended = () => {
      try {
        osc.disconnect();
        lp.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }

  _triggerArpNote(ctx, time, freq, vel, sixteenthSec) {
    const osc = ctx.createOscillator();
    osc.type = this.patch.drive > 0.14 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const pan = this._createPanner(ctx, ((this._currentStep % 5) - 2) * 0.24);
    const env = ctx.createGain();
    const dur = Math.max(0.09, sixteenthSec * (1.2 + this.density * 0.9));
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.13 * vel, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(env);
    env.connect(pan);
    pan.connect(this._graph.grooveFilter);
    osc.start(time);
    osc.stop(time + dur + 0.03);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
        pan.disconnect();
      } catch {
        // ignore
      }
    };
  }

  _triggerChordStab(ctx, time, freqs, vel, sixteenthSec) {
    const dur = Math.max(0.16, sixteenthSec * 2.4);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.12 * vel, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    env.connect(this._graph.grooveFilter);

    const oscs = freqs.map((f, idx) => {
      const o = ctx.createOscillator();
      o.type = idx === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, time);
      o.detune.setValueAtTime((idx - 1) * 5, time);
      o.connect(env);
      o.start(time);
      o.stop(time + dur + 0.03);
      return o;
    });

    if (oscs[0]) {
      oscs[0].onended = () => {
        try {
          oscs.forEach((o) => o.disconnect());
          env.disconnect();
        } catch {
          // ignore
        }
      };
    }
  }

  _triggerAmbientArpCascade() {
    if (!this._ctx || !this._graph || this._ctx.state !== 'running') return;
    const ctx = this._ctx;
    const pool = this.harmony.motifFrequencies || [261.63, 329.63, 392.0, 523.25];
    const now = ctx.currentTime;
    const stepGap = 0.11;
    for (let i = 0; i < 4; i += 1) {
      const freq = pool[i % pool.length] * (i === 3 ? 2 : 1);
      this._triggerArpNote(ctx, now + i * stepGap, freq, 0.8 - i * 0.12, 0.24);
    }
    this._lastMotifPerfMs = performance.now();
  }

  // =========================================================================
  // Ambient Generative Motif Scheduler (Preserved from P3)
  // =========================================================================

  _clearMotifTimer() {
    if (this._motifTimerId !== null) {
      clearTimeout(this._motifTimerId);
      this._motifTimerId = null;
    }
  }

  _scheduleNextMotif(overrideMs = null) {
    this._clearMotifTimer();
    if (!this.enabled || !this.harmony.motifsAllowed || this.patch.mode !== 'ambient') return;
    const baseMs = overrideMs ?? this.harmony.motifIntervalMs;
    const jitter = 0.8 + Math.random() * 0.45;
    const waitMs = Math.max(1200, Math.round(baseMs * jitter));
    this._motifTimerId = setTimeout(() => {
      this._motifTimerId = null;
      this._triggerGenerativeMotif();
      this._scheduleNextMotif();
    }, waitMs);
  }

  _triggerGenerativeMotif() {
    if (
      !this.enabled ||
      audioEngine.isMuted() ||
      !this.harmony.motifsAllowed ||
      this._speechDucked ||
      this.patch.mode !== 'ambient'
    ) {
      return;
    }
    if (this.density < 0.08) return;
    if (!this._graph || !this._ctx || this._ctx.state !== 'running') return;

    const ctx = this._ctx;
    const h = this.harmony;
    const pick = pickNextMotifFrequency(h.motifFrequencies, this._lastMotifIdx, this._motifStep);
    this._lastMotifIdx = pick.index;
    this._motifStep += 1;
    this._lastMotifPerfMs = performance.now();
    this._lastMotifFreq = pick.frequency;

    const now = ctx.currentTime;
    const attack = 0.065;
    const release = 2.2 + (1 - h.density * 0.4) * 1.4;
    const peakGain = (0.045 + h.density * 0.048) * (pick.octaveBoost > 1 ? 0.68 : 1.0);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      Math.min(4400, h.filterCutoffHz * 1.75 * h.motifBrightness),
      now
    );
    filter.Q.setValueAtTime(0.8, now);

    const pan = this._createPanner(ctx, (Math.random() - 0.5) * 1.1);

    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(pick.frequency, now);

    const harmonic = ctx.createOscillator();
    const harmonicGain = ctx.createGain();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(pick.frequency * 2, now);
    harmonicGain.gain.setValueAtTime(0.18 * h.motifBrightness, now);

    fund.connect(filter);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(pan);
    pan.connect(this._graph.warmthFilter);
    pan.connect(this._graph.shimmerIn);

    const stopAt = now + attack + release + 0.08;
    fund.start(now);
    harmonic.start(now);
    fund.stop(stopAt);
    harmonic.stop(stopAt);

    fund.onended = () => {
      try {
        fund.disconnect();
        harmonic.disconnect();
        harmonicGain.disconnect();
        filter.disconnect();
        env.disconnect();
        pan.disconnect();
      } catch {
        // Ignore teardown errors
      }
    };
  }

  /**
   * Lightweight 60fps audio-reactive & beat-synced telemetry for the 3D Synth / DJ Deck
   * and SoundProofScene companion orb.
   */
  getVisualTelemetry() {
    const muted = audioEngine.isMuted();
    const isAudible = Boolean(this.enabled && !muted && this._graph && this._ctx?.state === 'running');
    let energy = 0;
    if (isAudible && this._graph?.analyser && this._analyserBins) {
      this._graph.analyser.getByteFrequencyData(this._analyserBins);
      let sum = 0;
      const len = Math.min(24, this._analyserBins.length);
      for (let i = 0; i < len; i += 1) {
        sum += this._analyserBins[i];
      }
      energy = Math.min(1, sum / (len * 140));
    }

    const nowMs = performance.now();
    const motifAgeSec = (nowMs - this._lastMotifPerfMs) / 1000;
    const motifPulse =
      isAudible && motifAgeSec >= 0 && motifAgeSec < 2.2
        ? Math.exp(-motifAgeSec * 2.1)
        : 0;

    const beatAgeSec = (nowMs - this._lastBeatPerfMs) / 1000;
    const beatPulse =
      isAudible && this.patch.mode === 'rhythmic' && beatAgeSec >= 0 && beatAgeSec < 0.75
        ? Math.exp(-beatAgeSec * 6.5)
        : 0;

    return {
      enabled: this.enabled,
      muted,
      isAudible,
      isDucked: Boolean(this.harmony?.harmonicLocked || this._speechDucked),
      isSpeechDucked: Boolean(this._speechDucked),
      harmonicLocked: Boolean(this.harmony?.harmonicLocked),
      energy,
      motifPulse,
      beatPulse,
      currentStep: this._visualStep,
      volume: this.volume,
      warmth: this.warmth,
      density: this.density,
      harmony: this.harmony,
      patch: this.patch,
      padFx: this._padFx,
    };
  }

  _disposeGraph() {
    this._clearMotifTimer();
    this._stopSequencer();
    if (!this._graph) return;
    const g = this._graph;
    try {
      g.lfoOsc.stop();
      g.subOscA.stop();
      g.subOscB.stop();
      for (const v of g.padVoices) {
        v.oscA.stop();
        v.oscB.stop();
      }
      g.masterGain.disconnect();
      g.analyser.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    this._graph = null;
  }

  dispose() {
    this._disposeGraph();
    this._unsubMute?.();
    this._unsubFgState?.();
    this._unsubFgParams?.();
    this._listeners.clear();
  }
}

export const ambientSoundtrack = new AmbientSoundtrackEngine();
