const MUTE_STORAGE_KEY = 'portfolio_audio_muted';

export const NOTE_FREQUENCIES = {
  ABOUT: 261.6,    // C4
  CONTACT: 329.6,  // E4
  VISITORS: 392.0, // G4
  BACK: 220.0,     // A3
  ABOUT_NODES: [293.66, 329.63, 392.0, 440.0], // D4, E4, G4, A4
};

function readSavedMutedState() {
  try {
    return window.localStorage?.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeSavedMutedState(muted) {
  try {
    window.localStorage?.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = readSavedMutedState();
    this.listeners = new Set();
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    return this.ctx;
  }

  unlock() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    const next = Boolean(muted);
    if (next === this.muted) return;
    this.muted = next;
    writeSavedMutedState(next);

    if (!next) {
      this.unlock();
    }

    for (const listener of this.listeners) {
      try {
        listener(this.muted);
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Plays a soft ambient harmonic chord tone with a click-free attack/release envelope.
   */
  playNote(frequency) {
    if (this.muted || !Number.isFinite(frequency) || frequency <= 0) return;

    const ctx = this._ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const attack = 0.045;
    const release = 0.5;
    const totalDuration = attack + release + 0.04;

    // Gentle low-pass filter keeps overtones soft and atmospheric
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(0.7, now);

    // Master envelope
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.075, now + attack);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);

    // Fundamental sine oscillator
    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(frequency, now);

    // Subtle upper-octave triangle shimmer
    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(frequency * 2, now);
    shimmerGain.gain.setValueAtTime(0.14, now);

    fundamental.connect(filter);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    fundamental.start(now);
    shimmer.start(now);
    fundamental.stop(now + totalDuration);
    shimmer.stop(now + totalDuration);

    fundamental.onended = () => {
      try {
        fundamental.disconnect();
        shimmer.disconnect();
        shimmerGain.disconnect();
        filter.disconnect();
        masterGain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };
  }
}

export const audioEngine = new AudioEngine();
