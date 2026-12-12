/**
 * Underfluid Web Audio Engine — Convolver Reverb, Depth-Modulated LPF & Lithic/Piezo Foley
 *
 * Shares the portfolio's gesture-unlocked AudioContext via `audioEngine` (respects global Mute).
 */

import { audioEngine } from '../../../services/audioEngine.js';

function createUnderfluidImpulseResponse(ctx, durationSec = 2.6, decay = 2.8) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const buffer = ctx.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const white = Math.random() * 2 - 1;
      // Smooth low-pass submerged diffusion tail
      lp = lp * 0.86 + white * 0.14;
      data[i] = lp * env * 0.85;
    }
  }
  return buffer;
}

export class UnderfluidAudio {
  constructor() {
    this._initialized = false;
    this._ctx = null;
    this._masterGain = null;
    this._musicGain = null;
    this._sfxGain = null;
    this._depthFilter = null;
    this._convolver = null;
    this._wetGain = null;
    this._dryGain = null;
    this._bedNodes = null;
    this._active = false;

    // Independent user-tunable volume scalars (0..1)
    this._masterVolume = 0.85;
    this._musicVolume = 0.78;
    this._sfxVolume = 0.85;
    this._voiceVolume = 0.85;

    // Procedural Title Theme Sequencer (D Lydian / Dorian crystalline bioluminescent theme)
    this._titleThemeActive = false;
    this._titleThemeTimer = null;
    this._titleThemeStep = 0;
    this._titlePadNodes = null;

    // Upbeat Celebratory Underfluid Credits Theme (D Major / Lydian sparkling quartz-bell groove)
    this._creditsThemeActive = false;
    this._creditsTimer = null;
    this._creditsStep = 0;

    // Adaptive Multi-Layer Exploration / Combat / Nexus / Per-Boss Score Engine
    this._adaptiveTimer = null;
    this._adaptiveStep = 0;
    this._musicZone = 'zone1'; // 'zone1' | 'zone2' | 'nexus'
    this._combatTension = 0; // 0 (calm exploration) .. 1 (active combat)
    this._targetCombatTension = 0;
    this._activeBossId = null; // 'boss-vex-khar' | 'boss-aether-khar' | 'boss-khor-vexis'

    // Stressful 2-Phase Procedural Boss Music Sequencer (7/8 dark Phrygian lithic score)
    this._bossPhase = 0; // 0 = off, 1 = Phase I (134 BPM), 2 = Phase II Overdrive (154 BPM)
    this._bossTimer = null;
    this._bossStep = 0;
    this._realmMode = 'world'; // 'world' | 'nexus'
    this._voiceDucked = false;
    this._cutsceneDucked = false;
  }

  setCutsceneDucking(active) {
    this._cutsceneDucked = Boolean(active);
    if (this._ctx && this._musicGain) {
      const now = this._ctx.currentTime;
      const target = this._cutsceneDucked ? this._musicVolume * 0.08 : this._musicVolume;
      this._musicGain.gain.setTargetAtTime(target, now, 0.14);
    }
  }

  getContext() {
    return this._ensureGraph();
  }

  /**
   * Returns a live MediaStream tapped from _masterGain so the Hybrid Trailer
   * MediaRecorder can capture synchronized procedural Web Audio alongside 60fps WebGL!
   */
  getCaptureStream() {
    const ctx = this._ensureGraph();
    if (!ctx || !this._masterGain || typeof ctx.createMediaStreamDestination !== 'function') {
      return null;
    }
    if (!this._captureDest) {
      this._captureDest = ctx.createMediaStreamDestination();
      this._masterGain.connect(this._captureDest);
    }
    return this._captureDest.stream;
  }

  getVoiceDestination() {
    this._ensureGraph();
    return this._voiceGain || this._depthFilter;
  }

  getVoiceVolume() {
    if (audioEngine.isMuted()) return 0;
    return Math.max(0, Math.min(1, this._voiceVolume * this._masterVolume));
  }

  isGlobalMuted() {
    return audioEngine.isMuted();
  }

  unmuteForGame() {
    if (audioEngine.isMuted()) {
      audioEngine.setMuted(false);
    }
    return this._ensureGraph();
  }

  _ensureGraph() {
    if (audioEngine.isMuted()) return null;
    const ctx = audioEngine.ensureContext({ fromGesture: true });
    if (!ctx) return null;

    if (!this._initialized || this._ctx !== ctx) {
      this._ctx = ctx;

      this._depthFilter = ctx.createBiquadFilter();
      this._depthFilter.type = 'lowpass';
      this._depthFilter.frequency.value = 1400;
      this._depthFilter.Q.value = 1.1;

      this._dryGain = ctx.createGain();
      this._dryGain.gain.value = 0.78;

      this._convolver = ctx.createConvolver();
      this._convolver.buffer = createUnderfluidImpulseResponse(ctx, 2.5, 2.6);

      this._wetGain = ctx.createGain();
      this._wetGain.gain.value = 0.42;

      this._masterGain = ctx.createGain();
      this._masterGain.gain.value = 0.48 * this._masterVolume;

      this._musicGain = ctx.createGain();
      this._musicGain.gain.value = this._musicVolume;
      this._musicGain.connect(this._masterGain);

      this._voiceGain = ctx.createGain();
      this._voiceGain.gain.value = this._voiceVolume;
      this._voiceGain.connect(this._masterGain);

      this._sfxGain = ctx.createGain();
      this._sfxGain.gain.value = this._sfxVolume;

      this._depthFilter.connect(this._dryGain);
      this._depthFilter.connect(this._convolver);
      this._convolver.connect(this._wetGain);

      this._dryGain.connect(this._sfxGain);
      this._wetGain.connect(this._sfxGain);
      this._sfxGain.connect(this._masterGain);
      this._masterGain.connect(ctx.destination);

      this._initialized = true;
    }

    return ctx;
  }

  setVolumes({ master, music, sfx, voice } = {}) {
    if (Number.isFinite(Number(master))) {
      this._masterVolume = Math.max(0, Math.min(1, Number(master)));
    }
    if (Number.isFinite(Number(music))) {
      this._musicVolume = Math.max(0, Math.min(1, Number(music)));
    }
    if (Number.isFinite(Number(sfx))) {
      this._sfxVolume = Math.max(0, Math.min(1, Number(sfx)));
    }
    if (Number.isFinite(Number(voice))) {
      this._voiceVolume = Math.max(0, Math.min(1, Number(voice)));
    }
    if (this._ctx) {
      const now = this._ctx.currentTime;
      this._masterGain?.gain.setTargetAtTime(0.48 * this._masterVolume, now, 0.04);
      this._musicGain?.gain.setTargetAtTime(this._musicVolume, now, 0.04);
      this._sfxGain?.gain.setTargetAtTime(this._sfxVolume, now, 0.04);
      this._voiceGain?.gain.setTargetAtTime(this._voiceVolume, now, 0.04);
    }
  }

  getVolumes() {
    return {
      master: this._masterVolume,
      music: this._musicVolume,
      sfx: this._sfxVolume,
      voice: this._voiceVolume,
    };
  }

  /**
   * Starts the luminous procedural Title Screen theme (D Lydian / Dorian crystalline arpeggio + sub-pad).
   */
  startTitleTheme() {
    if (this._titleThemeActive) return true;
    const ctx = this._ensureGraph();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    this._titleThemeActive = true;
    this._titleThemeStep = 0;

    // Warm resonant chordal sub-pad routed into convolver + music bus
    const now = ctx.currentTime;
    const padA = ctx.createOscillator();
    const padB = ctx.createOscillator();
    const padC = ctx.createOscillator();
    padA.type = 'sine';
    padB.type = 'triangle';
    padC.type = 'sine';
    padA.frequency.value = 73.42; // D2
    padB.frequency.value = 110.0; // A2
    padC.frequency.value = 146.83; // D3

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    padFilter.Q.value = 0.8;

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.exponentialRampToValueAtTime(0.11, now + 1.6);

    padA.connect(padFilter);
    padB.connect(padFilter);
    padC.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(this._musicGain);
    if (this._convolver) {
      const padWet = ctx.createGain();
      padWet.gain.value = 0.35;
      padGain.connect(padWet);
      padWet.connect(this._convolver);
    }

    padA.start(now);
    padB.start(now);
    padC.start(now);
    this._titlePadNodes = { padA, padB, padC, padFilter, padGain };

    // 82 BPM eighth-note grid (~365ms per step)
    const stepMs = Math.round((60 / 82 / 2) * 1000);
    this._tickTitleTheme();
    this._titleThemeTimer = setInterval(() => this._tickTitleTheme(), stepMs);
    return true;
  }

  stopTitleTheme() {
    this._titleThemeActive = false;
    if (this._titleThemeTimer) {
      clearInterval(this._titleThemeTimer);
      this._titleThemeTimer = null;
    }
    if (this._titlePadNodes && this._ctx) {
      const now = this._ctx.currentTime;
      const { padA, padB, padC, padGain } = this._titlePadNodes;
      try {
        padGain.gain.cancelScheduledValues(now);
        padGain.gain.setValueAtTime(Math.max(padGain.gain.value, 0.0001), now);
        padGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        padA.stop(now + 0.46);
        padB.stop(now + 0.46);
        padC.stop(now + 0.46);
      } catch {
        // ignore stop race
      }
      this._titlePadNodes = null;
    }
  }

  _tickTitleTheme() {
    if (!this._titleThemeActive || audioEngine.isMuted()) return;
    const ctx = this._ensureGraph();
    if (!ctx || !this._musicGain) return;

    const now = ctx.currentTime;
    const step = this._titleThemeStep;
    this._titleThemeStep += 1;

    // 4-bar luminous progression: Dm9 -> Cmaj7 -> Bbmaj7#11 -> A7sus4 (each bar = 8 eighth-notes)
    const barIdx = Math.floor(step / 8) % 4;
    const barStep = step % 8;

    const chords = [
      { root: 73.42, fifth: 110.0, top: 146.83, arp: [293.66, 329.63, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63], lead: 659.25 },
      { root: 65.41, fifth: 98.0, top: 130.81, arp: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63], lead: 587.33 },
      { root: 58.27, fifth: 87.31, top: 116.54, arp: [233.08, 293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 293.66], lead: 523.25 },
      { root: 55.0, fifth: 82.41, top: 110.0, arp: [220.0, 293.66, 329.63, 440.0, 493.88, 440.0, 329.63, 293.66], lead: 659.25 },
    ];
    const ch = chords[barIdx];

    if (barStep === 0 && this._titlePadNodes) {
      this._titlePadNodes.padA.frequency.setTargetAtTime(ch.root, now, 0.28);
      this._titlePadNodes.padB.frequency.setTargetAtTime(ch.fifth, now, 0.28);
      this._titlePadNodes.padC.frequency.setTargetAtTime(ch.top, now, 0.28);
    }

    // Quartz-harp crystalline arpeggio note
    const arpFreq = ch.arp[barStep];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = barStep % 2 === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(arpFreq, now);
    const vel = barStep === 0 || barStep === 4 ? 0.085 : 0.052;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vel, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    osc.connect(g);
    g.connect(this._musicGain);
    if (this._convolver) {
      const send = ctx.createGain();
      send.gain.value = 0.45;
      g.connect(send);
      send.connect(this._convolver);
    }
    osc.start(now);
    osc.stop(now + 0.9);

    // Sparse luminous lead bell motif on beats 1 and 6
    if (barStep === 0 || (barIdx % 2 === 1 && barStep === 5)) {
      const leadFreq = barStep === 0 ? ch.lead : ch.lead * 1.12246;
      const bell = ctx.createOscillator();
      const bellOver = ctx.createOscillator();
      const bg = ctx.createGain();
      bell.type = 'sine';
      bellOver.type = 'sine';
      bell.frequency.setValueAtTime(leadFreq, now);
      bellOver.frequency.setValueAtTime(leadFreq * 2.0, now);

      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.048, now + 0.06);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

      bell.connect(bg);
      const overG = ctx.createGain();
      overG.gain.value = 0.22;
      bellOver.connect(overG);
      overG.connect(bg);
      bg.connect(this._musicGain);
      bell.start(now);
      bellOver.start(now);
      bell.stop(now + 1.9);
      bellOver.stop(now + 1.9);
    }
  }

  playUiClick(confirm = false) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = confirm ? [523.25, 783.99] : [440];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      g.gain.setValueAtTime(0.0001, now + idx * 0.04);
      g.gain.linearRampToValueAtTime(0.06, now + idx * 0.04 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.04 + 0.14);
      osc.connect(g);
      g.connect(this._sfxGain || this._masterGain);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.16);
    });
  }

  playCodexUnlock() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(g);
      g.connect(this._sfxGain || this._masterGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  playPracticeChime(pitchMult = 1.0) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0 * pitchMult, 587.33 * pitchMult, 783.99 * pitchMult].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      g.gain.setValueAtTime(0.0001, now + idx * 0.02);
      g.gain.linearRampToValueAtTime(0.075 / (idx + 1), now + idx * 0.02 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.02 + 0.55);
      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(now + idx * 0.02);
      osc.stop(now + idx * 0.02 + 0.58);
    });
  }

  startAmbience() {
    this._active = true;
    const ctx = this._ensureGraph();
    if (!ctx) return;
    if (!this._bedNodes) {
      // Subtle abyssal current sub-drone (filtered low-frequency stereo rumble)
      const now = ctx.currentTime;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.value = 55.0; // A1
      oscB.frequency.value = 82.41; // E2

      const bedFilter = ctx.createBiquadFilter();
      bedFilter.type = 'lowpass';
      bedFilter.frequency.value = 210;

      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(0.0001, now);
      bedGain.gain.exponentialRampToValueAtTime(0.07, now + 1.2);

      oscA.connect(bedFilter);
      oscB.connect(bedFilter);
      bedFilter.connect(bedGain);
      bedGain.connect(this._musicGain);

      oscA.start(now);
      oscB.start(now);
      this._bedNodes = { oscA, oscB, bedFilter, bedGain };
    }
    this._startAdaptiveLoop();
  }

  stopAmbience() {
    this._active = false;
    this.setBossMusicPhase(0);
    this._stopAdaptiveLoop();
    if (!this._bedNodes || !this._ctx) return;
    const now = this._ctx.currentTime;
    const { oscA, oscB, bedGain } = this._bedNodes;
    try {
      bedGain.gain.cancelScheduledValues(now);
      bedGain.gain.setValueAtTime(Math.max(bedGain.gain.value, 0.0001), now);
      bedGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      oscA.stop(now + 0.38);
      oscB.stop(now + 0.38);
    } catch {
      // ignore stop race
    }
    this._bedNodes = null;
  }

  /**
   * Modulates acoustic filter, reverb wetness & ambient drone per biome:
   *  - Fluid: muffled submerged low-pass (480 -> 2200 Hz) + lush wet convolver
   *  - Land:  crisp full-spectrum volcanic clarity (7200 Hz) + dry punch
   *  - Air:   luminous stratospheric airiness (14500 Hz) + soaring harmonic shimmer
   */
  updateDepth(playerY, biome = 'fluid') {
    if (!this._depthFilter || !this._ctx || !this._active) return;
    const now = this._ctx.currentTime;
    let targetCutoff = 1400;
    let targetWet = 0.42;
    let droneFreqA = 55.0;
    let droneFreqB = 82.41;

    if (biome === 'land') {
      targetCutoff = 7400;
      targetWet = 0.16;
      droneFreqA = 65.41; // C2
      droneFreqB = 98.0; // G2
    } else if (biome === 'air') {
      targetCutoff = 14800;
      targetWet = 0.34;
      droneFreqA = 110.0; // A2
      droneFreqB = 164.81; // E3
    } else {
      const norm = Math.max(0, Math.min(1, (playerY + 8) / 22));
      targetCutoff = 480 * Math.pow(2400 / 480, norm);
      targetWet = 0.44;
    }

    this._depthFilter.frequency.setTargetAtTime(targetCutoff, now, 0.18);
    this._wetGain?.gain.setTargetAtTime(targetWet, now, 0.22);
    if (this._bedNodes) {
      this._bedNodes.oscA.frequency.setTargetAtTime(droneFreqA, now, 0.45);
      this._bedNodes.oscB.frequency.setTargetAtTime(droneFreqB, now, 0.45);
    }
  }

  playSurfaceBreach(enteringFluid = false) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.38);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(enteringFluid ? 1400 : 360, now);
    bp.frequency.exponentialRampToValueAtTime(enteringFluid ? 220 : 2200, now + 0.36);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(bp);
    bp.connect(g);
    g.connect(this._sfxGain);
    src.start(now);
  }

  playDroneTelemetry(downed = false) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = downed ? [520, 340, 220] : [587.33, 880];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = downed ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(downed ? 0.14 : 0.1, now + idx * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
      osc.connect(g);
      g.connect(this._sfxGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
  }

  playDash() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Cavitation filtered noise burst
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.7);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.exponentialRampToValueAtTime(190, now + 0.26);
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this._depthFilter);
    src.start(now);
  }

  playPiezoStrike(heavy = false) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = heavy ? 196 : 330;
    // Inharmonic quartz/ceramic modal partial ratios
    const partials = [1.0, 2.756, 5.404];

    partials.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(base * ratio, now);
      osc.frequency.exponentialRampToValueAtTime(base * ratio * 0.88, now + (heavy ? 0.42 : 0.22));

      const g = ctx.createGain();
      const peak = (heavy ? 0.14 : 0.1) / (idx + 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.44 : 0.24));

      osc.connect(g);
      g.connect(this._musicGain);
      osc.start(now);
      osc.stop(now + (heavy ? 0.46 : 0.26));
    });
  }

  playLithicHit(stagger = false) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;

    const freqs = stagger ? [146.8, 415.3, 880, 1480] : [220, 606, 1188];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.32);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc.connect(g);
      g.connect(this._musicGain);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  playTelegraph(heavy = false) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = heavy ? 0.78 : 0.52;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 185 : 370, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 520 : 980, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(this._depthFilter);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playShockwave() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.75);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

    osc.connect(g);
    g.connect(this._depthFilter);
    osc.start(now);
    osc.stop(now + 0.84);
  }

  playFloraChime(pitchMult = 1.0) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33 * pitchMult, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(g);
    g.connect(this._depthFilter);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  playPortalLoop() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [196.0, 293.66, 440.0, 659.25];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, now + 0.55);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.075 / (idx * 0.4 + 1), now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

      osc.connect(g);
      g.connect(this._musicGain);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  playAttune() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 329.63, 440, 554.37, 659.25].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.06, now + idx * 0.07 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 1.1);

      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 1.15);
    });
  }

  playParry() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp high-Q resonant crystal deflect ring + sub harmonic confirmation
    [523.25, 783.99, 1318.5, 2093.0].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, now + 0.42);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14 / (idx * 0.55 + 1), now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

      osc.connect(g);
      g.connect(this._musicGain);
      osc.start(now);
      osc.stop(now + 0.52);
    });
  }

  playComboStep(kind) {
    const heavy = kind === 'heavy' || kind === 'plunge' || kind === 'light-3';
    this.playPiezoStrike(heavy);
  }

  playShardPickup() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 987.77, 1318.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.05);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.05);
      g.gain.linearRampToValueAtTime(0.07, now + idx * 0.05 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.35);

      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.38);
    });
  }

  /**
   * Starts, intensifies, or stops the stressful procedural 7/8 Souls-like Boss Score:
   *  - Phase 0: Off (returns to abyssal ambience)
   *  - Phase 1: 134 BPM 7/8 Phrygian sub-bass ostinato + anxious brass-synth swells + lithic timpani
   *  - Phase 2: 154 BPM Overdrive — double-time pulse, dissonant tritone/b9 glass-choir stabs!
   */
  setBossMusicPhase(phase) {
    const next = phase === 2 ? 2 : phase === 1 ? 1 : 0;
    if (next === this._bossPhase) return;
    this._bossPhase = next;

    if (this._bossTimer) {
      clearInterval(this._bossTimer);
      this._bossTimer = null;
    }
    if (next === 0) return;

    const bpm = next === 2 ? 154 : 134;
    const eighthMs = Math.round((60 / bpm / 2) * 1000);
    this._bossStep = 0;

    const tick = () => {
      if (!this._active || this._bossPhase === 0) {
        if (this._bossTimer) clearInterval(this._bossTimer);
        this._bossTimer = null;
        return;
      }
      this._triggerBossMusicStep(this._bossStep, this._bossPhase);
      this._bossStep = (this._bossStep + 1) % 28; // 4 bars of tense 7/8 time!
    };

    tick();
    this._bossTimer = setInterval(tick, eighthMs);
  }

  _triggerBossMusicStep(step, phase) {
    const ctx = this._ensureGraph();
    if (!ctx || !this._depthFilter) return;
    const now = ctx.currentTime;
    const barStep = step % 7; // 7/8 grouped as 2 + 2 + 3!
    const barIdx = Math.floor(step / 7);

    // 1. Driving 7/8 Phrygian Sub-Bass Ostinato (D1 -> Eb1 -> C1 -> Db1 tension!)
    const roots = [73.42, 77.78, 65.41, 69.3]; // D2, Eb2, C2, Db2 (folded low)
    const root = roots[barIdx % roots.length];
    const bassMult = barStep === 6 ? 1.0595 : barStep === 4 ? 1.498 : 1.0; // b2 & P5 accents
    const bassFreq = root * 0.5 * bassMult;

    if (barStep === 0 || barStep === 2 || barStep === 4 || (phase === 2 && barStep === 6)) {
      const bass = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassFreq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(phase === 2 ? 420 : 300, now);
      filt.frequency.exponentialRampToValueAtTime(110, now + 0.22);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(phase === 2 ? 0.17 : 0.13, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      bass.connect(filt);
      filt.connect(g);
      g.connect(this._musicGain);
      bass.start(now);
      bass.stop(now + 0.28);
    }

    // 2. Relentless Abyssal War-Drum / Lithic Kick on 1, 3, 5 (plus syncopated 6 in Phase 2)
    if (barStep === 0 || barStep === 2 || barStep === 4 || (phase === 2 && (barStep === 5 || barStep === 6))) {
      const kick = ctx.createOscillator();
      const kg = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(barStep === 0 ? 118 : 92, now);
      kick.frequency.exponentialRampToValueAtTime(34, now + 0.14);

      const amp = barStep === 0 ? 0.24 : 0.14;
      kg.gain.setValueAtTime(amp, now);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

      kick.connect(kg);
      kg.connect(this._musicGain);
      kick.start(now);
      kick.stop(now + 0.19);
    }

    // 3. Anxious Piezo-String / Glass-Choir Dissonant Swells on bar downbeats
    if (barStep === 0) {
      const chordIntervals =
        phase === 2
          ? [0, 1, 6, 13] // minor 2nd + tritone + b9 terror!
          : [0, 7, 8, 13]; // dark Phrygian b6 / b9 tension
      chordIntervals.forEach((st, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(root * 2 * Math.pow(2, st / 12), now);
        osc.detune.value = (i - 1.5) * 7;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = phase === 2 ? 1150 : 780;
        filt.Q.value = 1.6;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(phase === 2 ? 0.048 : 0.034, now + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

        osc.connect(filt);
        filt.connect(g);
        g.connect(this._musicGain);
        osc.start(now);
        osc.stop(now + 1.1);
      });
    }

    // 4. Staccato Crystalline Anxiety Arpeggio (Phase 1 offbeats, Phase 2 relentless 8ths)
    if (phase === 2 || barStep === 1 || barStep === 3 || barStep === 5 || barStep === 6) {
      const scale = [0, 1, 3, 6, 7, 8, 10, 12]; // Phrygian-Diminished hybrid
      const note = scale[(step * 3 + barIdx) % scale.length];
      const f = root * 4 * Math.pow(2, note / 12);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(phase === 2 ? 0.042 : 0.025, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(g);
      g.connect(this._musicGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  playBossDefeatedChord() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Grand radiant Dmaj9 resolution after stressful Phrygian battle
    [146.83, 220.0, 293.66, 369.99, 440.0, 659.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.06);

      g.gain.setValueAtTime(0.0001, now + i * 0.06);
      g.gain.linearRampToValueAtTime(0.085 / (i * 0.3 + 1), now + i * 0.06 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 2.6);

      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 2.7);
    });
  }

  /**
   * Switches ambient resonance smoothly between hostile Abyssal World and calm Crystalline Nexus.
   */
  setRealmMode(mode = 'world') {
    this._realmMode = mode === 'nexus' ? 'nexus' : 'world';
    if (this._realmMode === 'nexus') {
      this.setBossMusicPhase(0);
    }
    if (!this._bedNodes || !this._ctx) return;
    const now = this._ctx.currentTime;
    const { oscA, oscB, bedFilter, bedGain } = this._bedNodes;
    if (this._realmMode === 'nexus') {
      oscA.frequency.setTargetAtTime(110.0, now, 0.35); // A2 warm sanctuary drone
      oscB.frequency.setTargetAtTime(164.81, now, 0.35); // E3 radiant fifth
      bedFilter.frequency.setTargetAtTime(420, now, 0.35);
      bedGain.gain.setTargetAtTime(this._voiceDucked ? 0.025 : 0.055, now, 0.25);
    } else {
      oscA.frequency.setTargetAtTime(55.0, now, 0.35);
      oscB.frequency.setTargetAtTime(82.41, now, 0.35);
      bedFilter.frequency.setTargetAtTime(210, now, 0.35);
      bedGain.gain.setTargetAtTime(this._voiceDucked ? 0.025 : 0.07, now, 0.25);
    }
  }

  /**
   * Ducks ambient bed softly while spoken Translator Relay narration is active.
   */
  setVoiceDucking(ducked) {
    this._voiceDucked = Boolean(ducked);
    if (!this._bedNodes || !this._ctx) return;
    const now = this._ctx.currentTime;
    const baseGain = this._realmMode === 'nexus' ? 0.055 : 0.07;
    this._bedNodes.bedGain.gain.setTargetAtTime(
      this._voiceDucked ? baseGain * 0.32 : baseGain,
      now,
      0.14
    );
  }

  /**
   * Crisp high-crystal glint cue played when a nearby hostile enters its parryable strike window.
   */
  playParryCue() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1760, 2637.02].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + idx * 0.025 + 0.14);

      g.gain.setValueAtTime(0.0001, now + idx * 0.025);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.065 : 0.042, now + idx * 0.025 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + 0.19);

      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.21);
    });
  }

  /**
   * Auditions a branch-specific harmonic chord when hovering a crystal in SkillLattice3D.
   */
  playSkillChord(rootFreq = 220, ratios = [1, 1.25, 1.5], tier = 1) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const octaveMult = tier >= 3 ? 1.5 : tier === 2 ? 1.25 : 1.0;

    ratios.forEach((ratio, idx) => {
      const t = now + idx * 0.032;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(rootFreq * ratio * octaveMult, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.052 / (idx * 0.25 + 1), t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  /**
   * Plays a crystalline unlock fanfare (richer for Keystones or newly lit Synergy Hyperedges).
   */
  playSkillUnlock({ isKeystone = false, synergyLit = false } = {}) {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = synergyLit
      ? [261.63, 329.63, 392.0, 523.25, 659.25, 783.99]
      : isKeystone
      ? [220.0, 330.0, 440.0, 554.37, 659.25]
      : [293.66, 440.0, 587.33];

    freqs.forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075 / (idx * 0.18 + 1), t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (synergyLit || isKeystone ? 1.35 : 0.72));

      osc.connect(g);
      g.connect(this._depthFilter);
      osc.start(t);
      osc.stop(t + 1.4);
    });
  }

  /**
   * Adaptive Soundtrack Context Controller:
   *  - zone: 'zone1' | 'zone2' | 'nexus'
   *  - inCombat: smoothly raises/relaxes combat percussion & tension layers
   *  - bossId / bossPhase: engages distinct per-boss score for Vex-Khar, Aether-Khar, or Khor-Vexis
   */
  setMusicContext({ zone = 'zone1', inCombat = false, bossId = null, bossPhase = 0 } = {}) {
    this._musicZone = zone || 'zone1';
    this._targetCombatTension = inCombat && zone !== 'nexus' ? 1.0 : 0.0;
    this._activeBossId = bossPhase > 0 ? bossId : null;
    if (bossPhase > 0 && bossId === 'boss-vex-khar') {
      this.setBossMusicPhase(bossPhase);
    } else if (bossPhase === 0 && this._bossPhase !== 0) {
      this.setBossMusicPhase(0);
    } else if (bossPhase > 0 && bossId !== 'boss-vex-khar') {
      // Non-Vex-Khar bosses run inside the adaptive loop with bespoke time signatures!
      this.setBossMusicPhase(0);
      this._bossTrackPhase = bossPhase;
    } else {
      this._bossTrackPhase = 0;
    }
  }

  _startAdaptiveLoop() {
    if (this._adaptiveTimer) return;
    this._adaptiveStep = 0;
    // 108 BPM eighth-note pulse (~278ms)
    this._adaptiveTimer = setInterval(() => this._tickAdaptiveScore(), 278);
  }

  _stopAdaptiveLoop() {
    if (this._adaptiveTimer) {
      clearInterval(this._adaptiveTimer);
      this._adaptiveTimer = null;
    }
  }

  _tickAdaptiveScore() {
    if (!this._active || this._titleThemeActive || this._bossPhase > 0 || audioEngine.isMuted()) {
      return;
    }
    const ctx = this._ensureGraph();
    if (!ctx || !this._musicGain) return;

    // Smoothly ramp combat tension up fast (1.2s) and relax slowly (3.5s) after leaving combat
    const rate = this._targetCombatTension > this._combatTension ? 0.16 : 0.06;
    this._combatTension += (this._targetCombatTension - this._combatTension) * rate;
    if (this._combatTension < 0.02) this._combatTension = 0;

    const now = ctx.currentTime;
    const step = this._adaptiveStep;
    this._adaptiveStep += 1;
    const dest = this._musicGain;
    const duck = this._voiceDucked ? 0.45 : 1.0;

    // 1. BESPOKE BOSS THEME: AETHER-KHAR (5/4 Tri-Biome Cross-Phase Orchestral Synth)
    if (this._activeBossId === 'boss-aether-khar') {
      const barStep = step % 10; // 5/4 eighth notes
      const phase = this._bossTrackPhase || 1;
      const roots = phase === 3 ? [110, 130.81, 146.83] : phase === 2 ? [87.31, 98.0, 110.0] : [73.42, 82.41, 98.0];
      const root = roots[Math.floor(step / 10) % roots.length];
      if (barStep === 0 || barStep === 4 || barStep === 7) {
        this._musicNote(ctx, dest, root, 'sawtooth', 0.095 * duck, 0.24, 380 + phase * 220);
      }
      const scale = phase === 3 ? [0, 2, 4, 7, 9, 12, 14] : [0, 2, 3, 7, 8, 10, 12];
      const note = root * 4 * Math.pow(2, scale[(step * 2 + barStep) % scale.length] / 12);
      this._musicNote(ctx, dest, note, phase === 3 ? 'triangle' : 'sine', (0.042 + phase * 0.012) * duck, 0.22);
      if (barStep === 0 || barStep === 6) {
        this._musicDrum(ctx, dest, 95 + phase * 18, 0.14 * duck);
      }
      return;
    }

    // 2. BESPOKE BOSS THEME: KHOR-VEXIS (Zone 2 Boss — Relentless 6/8 Doom-Baroque Organ Duel)
    if (this._activeBossId === 'boss-khor-vexis') {
      const barStep = step % 6; // 6/8 driving waltz-of-doom
      const phase = this._bossTrackPhase || 1;
      const barIdx = Math.floor(step / 6) % 4;
      const roots = [61.74, 58.27, 55.0, 49.0]; // B1 -> Bb1 -> A1 -> G1 ominous descent
      const root = roots[barIdx] * (phase >= 3 ? 1.05946 : 1.0);
      // Heavy 6/8 downbeat & beat-4 timpani + organ bass
      if (barStep === 0 || barStep === 3) {
        this._musicDrum(ctx, dest, barStep === 0 ? 78 : 108, 0.17 * duck);
        this._musicNote(ctx, dest, root, 'sawtooth', 0.11 * duck, 0.42, 340 + phase * 140);
        this._musicNote(ctx, dest, root * 1.498, 'triangle', 0.065 * duck, 0.36);
      }
      // Relentless baroque harpsichord-crystal triplet ostinato
      const phryg = [0, 1, 4, 7, 8, 12, 13, 16];
      const mel = root * 4 * Math.pow(2, phryg[(barStep + barIdx * 2) % phryg.length] / 12);
      this._musicNote(ctx, dest, mel, 'triangle', (0.045 + phase * 0.012) * duck, 0.18);
      if (phase >= 2 && barStep === 5) {
        this._musicNote(ctx, dest, mel * 1.5, 'sine', 0.042 * duck, 0.16);
      }
      return;
    }

    // 3. CRYSTALLINE NEXUS SAFE ZONE THEME (Warm, serene A Maj9 / Lydian Sanctuary Harp)
    if (this._musicZone === 'nexus') {
      const barStep = step % 8;
      const barIdx = Math.floor(step / 8) % 4;
      const chords = [
        [220.0, 277.18, 329.63, 415.3, 493.88], // Amaj9
        [196.0, 246.94, 293.66, 369.99, 440.0], // Gmaj9
        [185.0, 220.0, 277.18, 329.63, 415.3], // F#m9
        [164.81, 220.0, 246.94, 329.63, 392.0], // Esus4
      ];
      const ch = chords[barIdx];
      if (barStep === 0) {
        this._musicNote(ctx, dest, ch[0] * 0.5, 'sine', 0.08 * duck, 1.8);
        this._musicNote(ctx, dest, ch[2] * 0.5, 'triangle', 0.045 * duck, 1.8);
      }
      if (barStep === 0 || barStep === 3 || barStep === 6) {
        const f = ch[(barStep + barIdx) % ch.length];
        this._musicNote(ctx, dest, f, 'sine', 0.052 * duck, 1.35);
      }
      return;
    }

    // 4. ZONE 2: THE FRACTURE CHASM (Brooding F# Phrygian/Locrian -> Aggressive Combat Tension)
    if (this._musicZone === 'zone2') {
      const barStep = step % 8;
      const barIdx = Math.floor(step / 8) % 4;
      const roots = [46.25, 49.0, 43.65, 41.2]; // F#1, G1, F1, E1 dark chasm pulse
      const root = roots[barIdx];
      const scale = [0, 1, 3, 6, 7, 8, 10, 12]; // Phrygian-Locrian tension

      if (barStep === 0) {
        this._musicNote(ctx, dest, root, 'triangle', (0.07 + this._combatTension * 0.05) * duck, 1.4, 240);
      }
      // Haunting abyssal sonar chime in calm exploration
      if (barStep === 2 || barStep === 6) {
        const f = root * 8 * Math.pow(2, scale[(barIdx * 3 + barStep) % scale.length] / 12);
        this._musicNote(ctx, dest, f, 'sine', (0.032 + this._combatTension * 0.02) * duck, 0.75);
      }
      // Escalating combat layer (crossfades smoothly with _combatTension)
      if (this._combatTension > 0.08) {
        const t = this._combatTension * duck;
        if (barStep === 0 || barStep === 3 || barStep === 5) {
          this._musicDrum(ctx, dest, barStep === 0 ? 74 : 112, 0.14 * t);
        }
        if (barStep % 2 === 1) {
          const arp = root * 4 * Math.pow(2, scale[(step * 3) % scale.length] / 12);
          this._musicNote(ctx, dest, arp, 'sawtooth', 0.048 * t, 0.16, 620);
        }
      }
      return;
    }

    // 5. ZONE 1: ATTUNEMENT BASIN (Moody D Dorian Exploration -> Driving Combat Layer)
    const barStep = step % 8;
    const barIdx = Math.floor(step / 8) % 4;
    const roots = [73.42, 65.41, 58.27, 65.41]; // D2 -> C2 -> Bb1 -> C2
    const root = roots[barIdx];
    const dorian = [0, 2, 3, 5, 7, 9, 10, 12];

    if (barStep === 0) {
      this._musicNote(ctx, dest, root, 'sine', (0.065 + this._combatTension * 0.035) * duck, 1.45);
    }
    if (barStep === 0 || barStep === 3 || barStep === 5) {
      const f = root * 4 * Math.pow(2, dorian[(barIdx * 2 + barStep) % dorian.length] / 12);
      this._musicNote(ctx, dest, f, 'triangle', (0.036 + this._combatTension * 0.018) * duck, 0.68);
    }
    // Combat tension layer: rhythmic pulse + tense bass ostinato
    if (this._combatTension > 0.08) {
      const t = this._combatTension * duck;
      if (barStep === 0 || barStep === 4 || barStep === 6) {
        this._musicDrum(ctx, dest, barStep === 0 ? 84 : 118, 0.13 * t);
      }
      if (barStep % 2 === 0) {
        const pulse = root * 2 * Math.pow(2, dorian[(step + barIdx) % 5] / 12);
        this._musicNote(ctx, dest, pulse, 'sawtooth', 0.045 * t, 0.17, 520);
      }
    }
  }

  _musicNote(ctx, dest, freq, type, peakGain, duration, filterHz = null) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0005, peakGain), now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    if (filterHz) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterHz;
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    if (this._convolver && duration >= 0.45) {
      const send = ctx.createGain();
      send.gain.value = 0.28;
      g.connect(send);
      send.connect(this._convolver);
    }
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  _musicDrum(ctx, dest, startHz, peakGain) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0005, peakGain), now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Iconic Souls-like Death Shatter Chord (deep crystal fracture + tolling sub-drop).
   */
  playDeathChord() {
    const ctx = this._ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Heavy descending dissonant sub-drop + crystalline glass shatter
    [110.0, 103.83, 73.42, 55.0].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i < 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      osc.frequency.exponentialRampToValueAtTime(f * 0.58, now + 2.4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, now);
      lp.frequency.exponentialRampToValueAtTime(110, now + 2.3);
      g.gain.setValueAtTime(0.0001, now + i * 0.05);
      g.gain.linearRampToValueAtTime(0.11 / (i * 0.25 + 1), now + i * 0.05 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this._sfxGain);
      osc.start(now + i * 0.05);
      osc.stop(now + 2.6);
    });
  }

  /**
   * Upbeat, Celebratory Underfluid Credits Score (122 BPM bright D Major / Lydian quartz arpeggios,
   * warm submerged chord swells, buoyant hydro-pulse groove & shimmering harmonic bells).
   */
  startCreditsTheme() {
    const ctx = this._ensureGraph();
    if (!ctx) return false;
    this.stopTitleTheme();
    this._stopAdaptiveLoop();
    this.setBossMusicPhase(0);
    if (this._creditsThemeActive) return true;
    this._creditsThemeActive = true;
    this._creditsStep = 0;

    // 122 BPM eighth-note pulse (~246ms per step)
    const tick = () => {
      if (!this._creditsThemeActive || !this._ctx || !this._musicGain) return;
      const dest = this._musicGain;
      const step = this._creditsStep;
      this._creditsStep += 1;

      const barStep = step % 8;
      const barIdx = Math.floor(step / 8) % 4;
      // Uplifting I -> V -> vi -> IV/Lydian progression (D -> A -> Bm -> Gmaj7#11)
      const roots = [146.83, 110.0, 123.47, 98.0];
      const root = roots[barIdx];
      const chords = [
        [0, 4, 7, 11, 14], // Dmaj9
        [0, 4, 7, 12, 16], // A add9
        [0, 3, 7, 10, 14], // Bm9
        [0, 4, 7, 11, 18], // Gmaj7#11 (bright aquatic Lydian sparkle!)
      ];
      const chord = chords[barIdx];

      // Buoyant warm underwater kick & upbeat syncopated pulse
      if (barStep === 0 || barStep === 4) {
        this._musicDrum(this._ctx, dest, 92, 0.11);
      }
      if (barStep === 2 || barStep === 6) {
        this._musicDrum(this._ctx, dest, 148, 0.048);
      }

      // Warm sustained submerged chord bloom on beat 1
      if (barStep === 0) {
        this._musicNote(this._ctx, dest, root * 0.5, 'sine', 0.085, 1.85);
        this._musicNote(this._ctx, dest, root * Math.pow(2, chord[1] / 12), 'triangle', 0.045, 1.65, 950);
        this._musicNote(this._ctx, dest, root * Math.pow(2, chord[3] / 12), 'sine', 0.038, 1.65);
      }

      // Shimmering upbeat crystalline quartz marimba arpeggio
      const arpNote = root * 2 * Math.pow(2, chord[(step + barIdx) % chord.length] / 12);
      this._musicNote(this._ctx, dest, arpNote, 'triangle', 0.052, 0.38, 1800);

      // Sparkling high bell harmonic accents on upbeat off-beats
      if (barStep === 1 || barStep === 3 || barStep === 6) {
        const bell = root * 4 * Math.pow(2, chord[(barStep + barIdx) % chord.length] / 12);
        this._musicNote(this._ctx, dest, bell, 'sine', 0.028, 0.65);
      }
    };

    tick();
    this._creditsTimer = setInterval(tick, 246);
    return true;
  }

  stopCreditsTheme() {
    this._creditsThemeActive = false;
    if (this._creditsTimer) {
      clearInterval(this._creditsTimer);
      this._creditsTimer = null;
    }
  }

  dispose() {
    this.stopTitleTheme();
    this.stopCreditsTheme();
    this._stopAdaptiveLoop();
    this.stopAmbience();
  }
}
