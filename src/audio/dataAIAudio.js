/**
 * Data & AI Audiovisual Execution Trace Sonifier (P9.1)
 *
 * Maps live step-through SQL, ML, Transformer, and RAG execution events
 * (`scan`, `transform`, `index`, `join`, `attention`, `spill`, `emit`,
 * `challenge-pass`, `challenge-fail`) into scale-locked Web Audio voices
 * sharing `audioEngine.js`'s gesture-unlocked AudioContext and master mute.
 *
 * Automatically ducks & harmonically locks `ambientSoundtrack.js` (-11 dB)
 * during active trace playback and pairs with `buildDataAISoundproofSpec`
 * to launch any topic trace into `SoundProofScene.js`'s 3D Acoustic Loom.
 */

import { audioEngine } from '../services/audioEngine.js';

const WAVE_SCALES = Object.freeze({
  1: { rootFreq: 196.0, scaleType: 'dorian', semitones: [0, 2, 3, 5, 7, 9, 10, 12, 14] }, // G3 Dorian (Data Eng)
  2: { rootFreq: 220.0, scaleType: 'lydian', semitones: [0, 2, 4, 6, 7, 9, 11, 12, 14] }, // A3 Lydian (ML & DL)
  3: { rootFreq: 261.63, scaleType: 'pentatonic', semitones: [0, 2, 4, 7, 9, 12, 14, 16, 19] }, // C4 Pentatonic (LLMs & MLOps)
});

function semitoneToFreq(root, semi) {
  return root * Math.pow(2, semi / 12);
}

class DataAIAudioSonifier {
  constructor() {
    this._isPlaying = false;
    this._activeWave = 1;
    this._listeners = new Set();
    this._timerId = null;
  }

  subscribeState(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emitState() {
    const scale = WAVE_SCALES[this._activeWave] || WAVE_SCALES[1];
    const snap = {
      isPlaying: this._isPlaying,
      rootFreq: scale.rootFreq,
      scaleType: scale.scaleType,
    };
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  getParams() {
    const scale = WAVE_SCALES[this._activeWave] || WAVE_SCALES[1];
    return {
      rootFreq: scale.rootFreq,
      scaleType: scale.scaleType,
    };
  }

  setPlaying(active, { wave = this._activeWave } = {}) {
    const nextWave = WAVE_SCALES[wave] ? wave : 1;
    const changed = Boolean(active) !== this._isPlaying || nextWave !== this._activeWave;
    this._isPlaying = Boolean(active);
    this._activeWave = nextWave;
    if (changed) {
      this._emitState();
    }
  }

  /**
   * Plays a harmonic Web Audio motif tailored to a simulator execution step.
   */
  playStepEvent(step, { wave = 1, fromGesture = false } = {}) {
    if (!step || audioEngine.isMuted()) return;
    const ctx = audioEngine.ensureContext({ fromGesture });
    if (!ctx || ctx.state !== 'running') return;

    this._activeWave = WAVE_SCALES[wave] ? wave : 1;
    const scale = WAVE_SCALES[this._activeWave];
    const now = ctx.currentTime;
    const channels = Array.isArray(step.activeChannels) && step.activeChannels.length > 0
      ? step.activeChannels
      : [0];
    const eventType = step.soundEvent || 'transform';
    const intensity = Math.max(0.25, Math.min(1.0, Number(step.intensity ?? 0.72)));

    if (eventType === 'spill') {
      // Subtle low warning fifth/tritone pulse for disk spills or softmax saturation
      this._playVoice(ctx, scale.rootFreq * 0.75, now, {
        type: 'sawtooth',
        gain: 0.055 * intensity,
        attack: 0.015,
        release: 0.34,
        cutoff: 720,
      });
      this._playVoice(ctx, scale.rootFreq * 1.06, now + 0.04, {
        type: 'triangle',
        gain: 0.045 * intensity,
        attack: 0.015,
        release: 0.28,
        cutoff: 960,
      });
      return;
    }

    const waveShape =
      eventType === 'attention'
        ? 'sine'
        : eventType === 'join' || eventType === 'emit'
        ? 'triangle'
        : 'sine';

    channels.slice(0, 4).forEach((ch, idx) => {
      const semi = scale.semitones[Math.abs(ch) % scale.semitones.length];
      const octaveBoost = eventType === 'emit' ? 12 : eventType === 'attention' && idx > 0 ? 12 : 0;
      const freq = semitoneToFreq(scale.rootFreq, semi + octaveBoost);
      const stagger = idx * (eventType === 'attention' ? 0.038 : 0.026);
      this._playVoice(ctx, freq, now + stagger, {
        type: waveShape,
        gain: (0.052 * intensity) / Math.sqrt(channels.length),
        attack: 0.018,
        release: eventType === 'emit' ? 0.48 : 0.3,
        cutoff: eventType === 'scan' ? 1450 : 2400,
      });
    });
  }

  playChallengeResult(passed, { fromGesture = true } = {}) {
    if (audioEngine.isMuted()) return;
    if (passed) {
      audioEngine.playSolveChord?.({ fromGesture });
      return;
    }
    const ctx = audioEngine.ensureContext({ fromGesture });
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this._playVoice(ctx, 220, now, { type: 'triangle', gain: 0.055, attack: 0.01, release: 0.22, cutoff: 900 });
    this._playVoice(ctx, 196, now + 0.09, { type: 'triangle', gain: 0.05, attack: 0.01, release: 0.26, cutoff: 760 });
  }

  _playVoice(ctx, freq, startTime, { type = 'sine', gain = 0.05, attack = 0.02, release = 0.32, cutoff = 1800 } = {}) {
    try {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(55, Math.min(3500, freq)), startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, startTime);
      filter.Q.setValueAtTime(0.85, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(Math.max(0.001, gain), startTime + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + attack + release);

      osc.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + attack + release + 0.04);
    } catch {
      // Ignore Web Audio teardown races
    }
  }
}

export const dataAIAudio = new DataAIAudioSonifier();
