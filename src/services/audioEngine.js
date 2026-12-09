const MUTE_STORAGE_KEY = 'portfolio_audio_muted';

export const NOTE_FREQUENCIES = {
  ABOUT: 261.63,       // C4
  CONTACT: 329.63,     // E4
  VISITORS: 392.0,     // G4
  HYPERGRAPHS: 493.88, // B4 (completes Cmaj7 across the Home portals)
  STRUCTURES: 493.88,  // B4 (apex portal harmonic pitch for unified Data Structures Suite)
  GAMES: 659.25,       // E5 (extends PROJECTS chord to radiant Cmaj9)
  DATA_AI: 587.33,     // D5 (harmonic 9th for Data & AI Neural Attention Lattice)
  PUZZLE_HUB: 523.25,  // C5
  BACK: 220.0,         // A3
  FORWARD: 293.66,     // D4
  HISTORY: 349.23,     // F4
  PORTAL: 587.33,      // D5
  ABOUT_NODES: [293.66, 329.63, 392.0, 440.0], // D4, E4, G4, A4
  CONFIRM_CHIME: [329.63, 493.88],             // E4 -> B4 soft ascending fifth
  SOLVE_CHORD: [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9 celebratory swell
  FAVORITE_ON: [440.0, 659.25],                // A4 -> E5 crystalline fifth
  FAVORITE_OFF: [392.0, 293.66],               // G4 -> D4 soft release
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
    this._userUnlocked = false;
  }

  /**
   * Returns the shared AudioContext only after a real user gesture has occurred
   * (or when `fromGesture: true`), preventing Chrome autoplay console warnings.
   */
  ensureContext({ fromGesture = false } = {}) {
    if (fromGesture) {
      this._userUnlocked = true;
    }
    if (!this._userUnlocked && !this.ctx) {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended' && (fromGesture || this._userUnlocked) && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._userUnlocked = true;
    if (this.muted) return null;
    return this.ensureContext({ fromGesture: true });
  }

  isUnlocked() {
    return this._userUnlocked;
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
    this._userUnlocked = true;
    this.setMuted(!this.muted);
    return this.muted;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _scheduleTone(
    ctx,
    frequency,
    startTime,
    { peakGain = 0.075, attack = 0.045, release = 0.5, cutoff = 1650 } = {}
  ) {
    const totalDuration = attack + release + 0.04;

    // Gentle low-pass filter keeps overtones soft and atmospheric
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);
    filter.Q.setValueAtTime(0.7, startTime);

    // Master envelope
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, startTime);
    masterGain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + attack + release);

    // Fundamental sine oscillator
    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(frequency, startTime);

    // Subtle upper-octave triangle shimmer
    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(frequency * 2, startTime);
    shimmerGain.gain.setValueAtTime(0.14, startTime);

    fundamental.connect(filter);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    fundamental.start(startTime);
    shimmer.start(startTime);
    fundamental.stop(startTime + totalDuration);
    shimmer.stop(startTime + totalDuration);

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

  /**
   * Plays a soft ambient harmonic chord tone with a click-free attack/release envelope.
   */
  playNote(frequency, { fromGesture = false } = {}) {
    if (this.muted || !Number.isFinite(frequency) || frequency <= 0) return;

    const ctx = this.ensureContext({ fromGesture });
    if (!ctx || ctx.state !== 'running') return;

    this._scheduleTone(ctx, frequency, ctx.currentTime);
  }

  /**
   * Plays a gentle two-note ascending confirmation chime (respecting mute state).
   */
  playConfirmChime() {
    if (this.muted) return;
    const ctx = this.ensureContext({ fromGesture: true });
    if (!ctx) return;

    const now = ctx.currentTime;
    const [firstFreq, secondFreq] = NOTE_FREQUENCIES.CONFIRM_CHIME;
    this._scheduleTone(ctx, firstFreq, now, { peakGain: 0.06, attack: 0.025, release: 0.34 });
    this._scheduleTone(ctx, secondFreq, now + 0.085, {
      peakGain: 0.072,
      attack: 0.03,
      release: 0.52,
    });
  }

  /**
   * Plays a celebratory Cmaj9 arpeggiated swell for Puzzle Mode solves.
   */
  playSolveChord() {
    if (this.muted) return;
    const ctx = this.ensureContext({ fromGesture: true });
    if (!ctx) return;

    const now = ctx.currentTime;
    NOTE_FREQUENCIES.SOLVE_CHORD.forEach((freq, idx) => {
      this._scheduleTone(ctx, freq, now + idx * 0.065, {
        peakGain: 0.052,
        attack: 0.03,
        release: 0.85,
        cutoff: 2200,
      });
    });
  }

  /**
   * Plays a crystalline chime when toggling the 3D Quasicrystal Favorite button.
   */
  playFavoriteChime(favorited = true) {
    if (this.muted) return;
    const ctx = this.ensureContext({ fromGesture: true });
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = favorited ? NOTE_FREQUENCIES.FAVORITE_ON : NOTE_FREQUENCIES.FAVORITE_OFF;
    notes.forEach((freq, idx) => {
      this._scheduleTone(ctx, freq, now + idx * 0.07, {
        peakGain: favorited ? 0.058 : 0.044,
        attack: 0.02,
        release: favorited ? 0.48 : 0.3,
        cutoff: favorited ? 2400 : 1400,
      });
    });
  }

  /**
   * Plays a tactile ascending harmonic fanfare when unlocking an achievement.
   */
  playAchievementChime(tier = 'common') {
    if (this.muted) return;
    const ctx = this.ensureContext({ fromGesture: false });
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const chords = {
      common: [392.0, 493.88, 587.33],                // G4 -> B4 -> D5
      rare: [329.63, 440.0, 523.25, 659.25],          // E4 -> A4 -> C5 -> E5
      epic: [261.63, 392.0, 493.88, 587.33, 783.99],  // C4 -> G4 -> B4 -> D5 -> G5
      mythic: [261.63, 329.63, 392.0, 493.88, 587.33, 783.99, 987.77],
    };
    const notes = chords[tier] || chords.common;
    notes.forEach((freq, idx) => {
      this._scheduleTone(ctx, freq, now + idx * 0.058, {
        peakGain: tier === 'mythic' ? 0.055 : 0.048,
        attack: 0.02,
        release: 0.56,
        cutoff: 2600,
      });
    });
  }
}

export const audioEngine = new AudioEngine();
