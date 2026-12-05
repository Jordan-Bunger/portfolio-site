/**
 * Global Hypergraph-Aligned Generative Ambient Soundtrack Engine
 *
 * Pure Web Audio API synthesis (zero external audio files):
 * - Shares `audioEngine.js`'s gesture-unlocked AudioContext.
 * - Independent Music On/Off toggle (opt-in by default, persisted in localStorage)
 *   separate from global SFX Mute. Turning Music On auto-unmutes global Mute for
 *   1-click ergonomics; toggling global Mute On remains a hard master kill-switch.
 * - Continuously adapts tonal center, pad voicings, warmth, and density to the
 *   active scene's `NAV_HYPEREDGES` membership, active hypergraph properties, and
 *   active visual aesthetic (all 8 aesthetics).
 * - Automatically ducks (~ -11 dB), pauses ambient motifs, and locks its harmonic
 *   bed to `hypergraphAudio.js`'s exact `rootFreq` & `scaleType` whenever foreground
 *   mathematical audio (Encyclopedia, Random Mode, Lissajous, Acoustic Loom) plays.
 */

import { audioEngine } from '../services/audioEngine.js';
import { hypergraphAudio } from './hypergraphAudio.js';
import {
  DUCKING_DEFAULTS,
  clamp01,
  pickNextMotifFrequency,
  resolveSceneHarmony,
} from '../math/ambientHarmony.js';

const STORAGE_KEY = 'portfolio_ambient_soundtrack_v1';

export const AMBIENT_DEFAULTS = Object.freeze({
  enabled: false,
  volume: 0.58,
  warmth: 0.55,
  density: 0.5,
});

const VOICE_PANS = [-0.56, -0.26, 0.0, 0.28, 0.56];
const VOICE_BASE_GAINS = [0.24, 0.19, 0.16, 0.14, 0.12];

function readSavedState() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return { ...AMBIENT_DEFAULTS };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      volume: clamp01(parsed?.volume, AMBIENT_DEFAULTS.volume),
      warmth: clamp01(parsed?.warmth, AMBIENT_DEFAULTS.warmth),
      density: clamp01(parsed?.density, AMBIENT_DEFAULTS.density),
    };
  } catch {
    return { ...AMBIENT_DEFAULTS };
  }
}

function writeSavedState(state) {
  try {
    window.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        enabled: Boolean(state.enabled),
        volume: Number(state.volume.toFixed(3)),
        warmth: Number(state.warmth.toFixed(3)),
        density: Number(state.density.toFixed(3)),
      })
    );
  } catch {
    // Ignore privacy-mode or storage-quota errors
  }
}

class AmbientSoundtrackEngine {
  constructor() {
    const saved = readSavedState();
    this.enabled = saved.enabled;
    this.volume = saved.volume;
    this.warmth = saved.warmth;
    this.density = saved.density;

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

    this.harmony = this._computeHarmony();
    this._listeners = new Set();

    // Web Audio graph handles (created lazily on first gesture-unlocked play)
    this._ctx = null;
    this._graph = null;
    this._motifTimerId = null;
    this._motifStep = 0;
    this._lastMotifIdx = -1;
    this._lastMotifPerfMs = 0;
    this._lastMotifFreq = 0;
    this._analyserBins = null;

    // Subscribe to global master Mute kill-switch
    this._unsubMute = audioEngine.subscribe((muted) => {
      if (!muted && this.enabled) {
        this._ensureGraphRunning({ fromGesture: false });
      }
      this._syncAudioParams({ immediate: false, reason: 'mute' });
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
    });
  }

  getState() {
    const muted = audioEngine.isMuted();
    const isAudible = Boolean(this.enabled && !muted && this._graph && this._ctx?.state === 'running');
    return {
      enabled: this.enabled,
      muted,
      isAudible,
      isArmed: Boolean(this.enabled && !muted && !isAudible),
      volume: this.volume,
      warmth: this.warmth,
      density: this.density,
      aestheticId: this.aestheticId,
      harmony: this.harmony,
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
    });
  }

  /**
   * Called on first user pointer/keyboard gesture so if the visitor previously
   * left Music On in localStorage, it gently fades in once AudioContext unlocks.
   */
  onUserGestureUnlock() {
    if (!this.enabled || audioEngine.isMuted()) return;
    if (!this._graph || this._ctx?.state !== 'running') {
      this._ensureGraphRunning({ fromGesture: true });
      this._syncAudioParams({ immediate: false, reason: 'unlock' });
      this._emit();
    }
  }

  setEnabled(nextEnabled, { fromGesture = true } = {}) {
    const target = Boolean(nextEnabled);

    if (target) {
      // Per UX decision: explicitly turning Music On automatically unmutes global Mute
      // for 1-click ergonomics and unlocks the shared AudioContext.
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
      this._scheduleNextMotif(1400);
    } else {
      this.enabled = false;
      this._persist();
      this._clearMotifTimer();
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

  resetControls() {
    this.volume = AMBIENT_DEFAULTS.volume;
    this.warmth = AMBIENT_DEFAULTS.warmth;
    this.density = AMBIENT_DEFAULTS.density;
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

  /**
   * Smoothly ducks the ambient bed (~ -14 dB) and pauses generative motifs
   * while P6.3 multilingual Web Speech API narration is active.
   */
  setSpeechDucking(active) {
    const next = Boolean(active);
    if (next === this._speechDucked) return next;
    this._speechDucked = next;
    if (next) {
      this._clearMotifTimer();
    } else if (this.enabled && !audioEngine.isMuted() && this._graph && this.harmony.motifsAllowed) {
      this._scheduleNextMotif(1800);
    }
    this._syncAudioParams({ immediate: false, reason: next ? 'duck-lock' : 'duck-release' });
    this._emit();
    return this._speechDucked;
  }

  _recomputeAndSync({ reason = 'scene' } = {}) {
    this.harmony = this._computeHarmony();
    this._syncAudioParams({ immediate: false, reason });
    if (this.enabled && !audioEngine.isMuted() && this._graph) {
      if (this.harmony.motifsAllowed) {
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
    this._graph = this._buildSynthesisGraph(ctx);
    this._syncAudioParams({ immediate: true, reason: 'init' });
    if (this.enabled && this.harmony.motifsAllowed) {
      this._scheduleNextMotif(1800);
    }
    return true;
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

    // Master output bus + real-time analyser for 3D Harmonic Resonator animation
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.84;
    this._analyserBins = new Uint8Array(analyser.frequencyBinCount);

    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    // Warmth lowpass filter with slow organic breathing LFO
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(h.filterCutoffHz, now);
    warmthFilter.Q.setValueAtTime(1.15, now);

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
    padDryGain.connect(masterGain);

    // Algorithmic stereo shimmer delay bus (zero external impulse responses)
    const shimmerIn = ctx.createGain();
    shimmerIn.gain.setValueAtTime(1.0, now);

    const delayL = ctx.createDelay(1.2);
    const delayR = ctx.createDelay(1.2);
    delayL.delayTime.setValueAtTime(0.37, now);
    delayR.delayTime.setValueAtTime(0.53, now);

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.setValueAtTime(0.34, now);
    fbR.gain.setValueAtTime(0.34, now);

    const wetTone = ctx.createBiquadFilter();
    wetTone.type = 'lowpass';
    wetTone.frequency.setValueAtTime(1750, now);
    wetTone.Q.setValueAtTime(0.65, now);

    const panL = this._createPanner(ctx, -0.72);
    const panR = this._createPanner(ctx, 0.72);

    const shimmerWetGain = ctx.createGain();
    shimmerWetGain.gain.setValueAtTime(h.shimmerWet, now);

    warmthFilter.connect(shimmerIn);
    shimmerIn.connect(delayL);
    shimmerIn.connect(delayR);

    // Cross-fed stereo echo tails for spacious ambient depth
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    delayL.connect(panL);
    delayR.connect(panR);
    panL.connect(wetTone);
    panR.connect(wetTone);
    wetTone.connect(shimmerWetGain);
    shimmerWetGain.connect(masterGain);

    // Sub-harmonic grounding drone (pure sine root + soft fifth triangle)
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(240, now);
    subFilter.Q.setValueAtTime(0.7, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.14 * h.subGainMult, now);
    subFilter.connect(subGain);
    subGain.connect(masterGain);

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

    // 5 persistent detuned warm analog pad voices (continuously retuned on scene transitions)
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
      masterGain,
      analyser,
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
    // Voices 0 & 1 (root + fifth) always anchor the bed; voices 2-4 blossom with density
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
    const muted = audioEngine.isMuted();

    // Target master gain combines user volume, enabled toggle, master kill-switch, and smart ducking
    const userGainCurve = Math.pow(clamp01(this.volume, 0.58), 1.35) * 0.24;
    const speechMult = this._speechDucked ? 0.2 : 1.0;
    const targetMaster = this.enabled && !muted ? userGainCurve * h.duckGain * speechMult : 0;

    let gainTc = 0.22;
    if (reason === 'mute' || reason === 'disable') gainTc = 0.08;
    else if (reason === 'enable' || reason === 'unlock') gainTc = 0.45;
    else if (reason === 'duck-lock') gainTc = DUCKING_DEFAULTS.duckAttackSec;
    else if (reason === 'duck-release') gainTc = DUCKING_DEFAULTS.duckReleaseSec;

    let pitchTc = DUCKING_DEFAULTS.sceneCrossfadeSec;
    if (reason === 'duck-lock' || reason === 'fg-retune') {
      pitchTc = DUCKING_DEFAULTS.lockRetuneSec;
    } else if (reason === 'param') {
      pitchTc = 0.18;
    }

    if (immediate) {
      g.masterGain.gain.setValueAtTime(targetMaster, now);
      g.warmthFilter.frequency.setValueAtTime(h.filterCutoffHz, now);
      g.shimmerWetGain.gain.setValueAtTime(h.shimmerWet, now);
      g.subGain.gain.setValueAtTime(0.14 * h.subGainMult * (0.7 + h.warmth * 0.45), now);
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
    g.warmthFilter.frequency.setTargetAtTime(h.filterCutoffHz, now, 0.24);
    g.warmthFilter.Q.setTargetAtTime(0.85 + h.warmth * 0.95, now, 0.25);
    g.lfoOsc.frequency.setTargetAtTime(0.045 + h.driftRate * 0.11, now, 0.4);
    g.lfoGain.gain.setTargetAtTime(h.filterCutoffHz * (0.1 + h.driftRate * 0.14), now, 0.35);
    g.shimmerWetGain.gain.setTargetAtTime(h.shimmerWet, now, 0.3);

    const subTarget = 0.135 * h.subGainMult * (0.72 + (1 - h.warmth * 0.35));
    g.subGain.gain.setTargetAtTime(subTarget, now, 0.28);
    g.subOscA.frequency.setTargetAtTime(h.subDroneHz, now, pitchTc);
    g.subOscB.frequency.setTargetAtTime(h.subDroneHz * 1.5, now, pitchTc);

    g.padVoices.forEach((v, i) => {
      const f = h.padFrequencies[i] || h.rootHz * (1 + i * 0.5);
      v.oscA.frequency.setTargetAtTime(f, now, pitchTc);
      v.oscB.frequency.setTargetAtTime(f, now, pitchTc);
      v.oscA.detune.setTargetAtTime(-h.detuneCents * (0.6 + i * 0.12), now, 0.35);
      v.oscB.detune.setTargetAtTime(h.detuneCents * (0.7 + i * 0.14), now, 0.35);
      v.voiceGain.gain.setTargetAtTime(this._voiceGainForIndex(i, h), now, 0.3);
    });
  }

  _clearMotifTimer() {
    if (this._motifTimerId !== null) {
      clearTimeout(this._motifTimerId);
      this._motifTimerId = null;
    }
  }

  _scheduleNextMotif(overrideMs = null) {
    this._clearMotifTimer();
    if (!this.enabled || !this.harmony.motifsAllowed) return;
    const baseMs = overrideMs ?? this.harmony.motifIntervalMs;
    // Gentle organic jitter around the hyperedge-derived interval
    const jitter = 0.8 + Math.random() * 0.45;
    const waitMs = Math.max(1200, Math.round(baseMs * jitter));
    this._motifTimerId = setTimeout(() => {
      this._motifTimerId = null;
      this._triggerGenerativeMotif();
      this._scheduleNextMotif();
    }, waitMs);
  }

  _triggerGenerativeMotif() {
    if (!this.enabled || audioEngine.isMuted() || !this.harmony.motifsAllowed || this._speechDucked) return;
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
   * Lightweight 60fps audio-reactive telemetry for the 3D Harmonic Resonator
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
      energy = Math.min(1, sum / (len * 145));
    }

    const motifAgeSec = (performance.now() - this._lastMotifPerfMs) / 1000;
    const motifPulse =
      isAudible && motifAgeSec >= 0 && motifAgeSec < 2.2
        ? Math.exp(-motifAgeSec * 2.1)
        : 0;

    return {
      enabled: this.enabled,
      muted,
      isAudible,
      isDucked: Boolean(this.harmony?.harmonicLocked),
      harmonicLocked: Boolean(this.harmony?.harmonicLocked),
      energy,
      motifPulse,
      volume: this.volume,
      warmth: this.warmth,
      density: this.density,
      harmony: this.harmony,
    };
  }

  _disposeGraph() {
    this._clearMotifTimer();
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
