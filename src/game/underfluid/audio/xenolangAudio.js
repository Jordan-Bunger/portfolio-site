/**
 * XenoLangEngine — Distinct Synthetic Silicon-Based Alien Languages
 *
 * Each entity archetype speaks an unmistakably non-Earth constructed language
 * with its own procedural Web Audio vocal/piezo phonology and alien glyph-phonetic script:
 *   1. player    (Silicate Chassis)   — Piezo-Lattice Pulse-Cant  (high-Q FM quartz pings)
 *   2. stalker   (Shard Stalker)      — Fracture-Click Chitter    (rapid obsidian ceramic clicks)
 *   3. sentinel  (Basalt Sentinel)    — Tectonic Sub-Bass Cant    (geological formant booms)
 *   4. weaver    (Prism Weaver)       — Refractive Phase-Choir    (shimmering polyphonic glissandi)
 *   5. geode     (Magma Geode)        — Vitrified Slag-Rumble     (crackling granular piezo-rasp)
 *   6. monolith  (Resonant Monolith)  — Harmonic Lattice Litany   (just-intonation choral fifths)
 *   7. boss      (Vex-Khar Conduit)   — Sovereign Polyphony       (dual infrasound + glass-choir tritones)
 *   8. archivist (Nexus Archivist)    — Crystalline Bell-Choral   (serene harmonic fifths & shimmer arpeggios)
 *
 * Supports 4-stage XENOGLOSS progressive decoding (Rank 0 -> 3):
 *   - Rank 0: Pure alien glyphs + raw IPA phonetics (untranslated)
 *   - Rank 1: Partial combat verb lexical crack (e.g. "[··· LUNGE]")
 *   - Rank 2: Full tactical intent + weakness hints + Archivist lore
 *   - Rank 3: Harmonic Counter-Resonance telegraph hook + deep lore
 */

const SPECIES_LEXICON = Object.freeze({
  player: {
    speaker: 'SILICATE CHASSIS',
    color: '#5eead4',
    glyphs: ['◈', '⟐', '⋮', '◇', '⟑', '⧗', '⟠'],
    syllables: ['kxʼt', 'zːq', 'tɬʼi', 'qʰɪ', 'sʼk', 'vːtʼ', 'xʼɪz'],
    phrases: {
      parry: { glyphs: '◈⟐⋮◈', phonetic: 'kxʼtɪ—zːqʰ!', verb: 'DEFLECT', intent: 'RESONANT DEFLECT' },
      attune: { glyphs: '⟠⋮◇⟠', phonetic: 'vːtʼ—qʰɪ—zː', verb: 'ALIGN', intent: 'LATTICE ALIGNED' },
      victory: { glyphs: '◈⟐⟠⋮◈', phonetic: 'kxʼt—sʼk—qʰɪː!', verb: 'SILENCED', intent: 'CONDUIT SILENCED' },
      loop: { glyphs: '⧗⟐⧗', phonetic: 'zːq—tɬʼi—zːq', verb: 'FOLD', intent: 'PHASE FOLD' },
    },
  },
  stalker: {
    speaker: 'SHARD STALKER',
    color: '#fb7185',
    glyphs: ['◬', '⸬', '⧖', '◭', '⧗', '⟁'],
    syllables: ['kʼr', 'tʼk', 'tsʼ', 'qʼx', 'kʼtʼ', 'rʼk'],
    phrases: {
      aggro: { glyphs: '◬⸬⧖◬', phonetic: 'kʼr-tʼk-kʼtʼ!', verb: 'PREY', intent: 'PREY DETECTED', tacticalHint: 'Vulnerable to Piezo-Deflect or Portal Lure' },
      telegraph: { glyphs: '⧖⧖⟁', phonetic: 'tsʼ-tsʼ-qʼxʼ!', verb: 'LUNGE', intent: 'FRACTURE LUNGE', isTelegraph: true, tacticalHint: 'Parry now to Stagger' },
      stagger: { glyphs: '◭⸬⸬', phonetic: 'rʼk—kʼr...', verb: 'CRACKED', intent: 'SHELL CRACKED' },
    },
  },
  sentinel: {
    speaker: 'BASALT SENTINEL',
    color: '#c084fc',
    glyphs: ['⬢', '⫯', '⬡', '⯄', '⫰'],
    syllables: ['ɡ͡ʁː', 'vʊm', 'dʼɔːk', 'bʁː', 'ŋɔːm'],
    phrases: {
      wake: { glyphs: '⬢⫯⬡', phonetic: 'ɡ͡ʁː—vʊm—dʼɔːk', verb: 'SEALED', intent: 'SANCTUARY SEALED', tacticalHint: 'Armor breaks via Parry or Droste Plunge' },
      shockwave: { glyphs: '⯄⫰⯄', phonetic: 'bʁː—ŋɔːm—dʼɔːk!', verb: 'SURGE', intent: 'SEISMIC SURGE', isTelegraph: true, tacticalHint: 'Deflect ring or ascend' },
      armorBreak: { glyphs: '⬡⫯⫰', phonetic: 'vʊm—ɡ͡ʁː...', verb: 'SHATTERED', intent: 'AEGIS SHATTERED' },
    },
  },
  weaver: {
    speaker: 'PRISM WEAVER',
    color: '#38bdf8',
    glyphs: ['✧', '⫼', '✦', '⧟', '⊹'],
    syllables: ['sʰɪː', 'ʎa', 'ɸɪːn', 'θeː', 'çyː'],
    phrases: {
      cast: { glyphs: '✧⫼✦⧟', phonetic: 'sʰɪː-ʎa-ɸɪːn', verb: 'VOLLEY', intent: 'REFRACTING VOLLEY', isTelegraph: true, tacticalHint: 'Parry reflects bolts back' },
      blink: { glyphs: '⊹⧟⊹', phonetic: 'θeː—çyː', verb: 'SHIFT', intent: 'PHASE SHIFT' },
      stagger: { glyphs: '✦⫼⊹', phonetic: 'ɸɪːn—ʎa...', verb: 'UNRAVELED', intent: 'PRISM UNRAVELED' },
    },
  },
  geode: {
    speaker: 'MAGMA GEODE',
    color: '#fb923c',
    glyphs: ['⬣', '⧠', '⯃', '⧡', '⬢'],
    syllables: ['χʼa', 'rːkʼ', 'tsʼʊ', 'qʼɔr', 'kʼχ'],
    phrases: {
      erupt: { glyphs: '⬣⧠⯃⬣', phonetic: 'χʼa-rːkʼ-tsʼʊ!', verb: 'VENTING', intent: 'THERMAL VENTING', isTelegraph: true, tacticalHint: 'Dash out or Piezo-Deflect blast' },
      aggro: { glyphs: '⧡⬣⧠', phonetic: 'qʼɔr—kʼχ', verb: 'AGITATED', intent: 'CRUST AGITATED' },
    },
  },
  monolith: {
    speaker: 'RESONANT MONOLITH',
    color: '#7dd3fc',
    glyphs: ['⟠', '∷', '⧓', '⟁', '⟐'],
    syllables: ['ʔɔː', 'nɪː', 'mɑː', 'vɛː', 'lʊː'],
    phrases: {
      attune: { glyphs: '⟠∷⧓∷⟠', phonetic: 'ʔɔː—nɪː—mɑː—vɛː', verb: 'ANCHORED', intent: 'MEMORY ANCHORED', deepLore: 'The First Lattice remembers every fracture before the Great Cooling.' },
      welcome: { glyphs: '⧓∷⟐', phonetic: 'lʊː—ʔɔː—nɪː', verb: 'ATTUNE', intent: 'ATTUNE HERE · NEXUS GATE', deepLore: 'Step through the harmonic fold; five axes wait to be tuned.' },
      nexusOpen: { glyphs: '⟠∷⟐∷⧓', phonetic: 'ʔɔː—vɛː—lʊː—mɑː', verb: 'NEXUS', intent: 'CRYSTALLINE NEXUS UNSEALED' },
    },
  },
  boss: {
    speaker: 'VEX-KHAR // PIEZO-CONDUIT',
    color: '#f43f5e',
    glyphs: ['❖', '⫶', '⟐', '⯌', '⫵', '◈'],
    syllables: ['qʼvɔːr', 'kʼθaː', 'zʼɪːl', 'ʁʼɔm', 'tʼχaːn'],
    phrases: {
      awaken: {
        glyphs: '❖⫶⟐⫶⯌⫶❖',
        phonetic: 'qʼvɔːr—kʼθaː—zʼɪːl—ʁʼɔm!',
        verb: 'AWAKENED',
        intent: 'CONDUIT AWAKENED',
        deepLore: 'Vex-Khar hoards the Cathedral core to hold the abyssal tide still.',
      },
      lance: {
        glyphs: '⯌⫵⟐',
        phonetic: 'tʼχaːn—zʼɪːl!',
        verb: 'SWEEP',
        intent: 'PIEZO-LANCE SWEEP',
        isTelegraph: true,
        tacticalHint: 'Dive under or Piezo-Deflect beam',
      },
      orbs: {
        glyphs: '❖⫶◈⫶❖',
        phonetic: 'kʼθaː—qʼvɔːr—kʼθaː',
        verb: 'VOLLEY',
        intent: 'RESONANT ORB VOLLEY',
        isTelegraph: true,
        tacticalHint: 'Parry orbs back to stagger Vex-Khar',
      },
      phase2: {
        glyphs: '❖⫵⯌⫵⟐⫵❖',
        phonetic: 'ʁʼɔm—qʼvɔːr—tʼχaːn—zʼɪːl!!',
        verb: 'OVERDRIVE',
        intent: 'PHASE II · OVERDRIVE',
        isTelegraph: true,
        deepLore: 'The Sovereign breaks its own containment seal rather than yield the Depth.',
      },
      vortex: {
        glyphs: '⟐⫶⫵⫶⟐',
        phonetic: 'zʼɪːl—ʁʼɔm—kʼθaː!',
        verb: 'VORTEX',
        intent: 'DROSTE VORTEX TEAR',
        isTelegraph: true,
        tacticalHint: 'Cavitation-dash away before implosion',
      },
      defeated: {
        glyphs: '❖⫶·⫶·',
        phonetic: 'qʼvɔːr... ʁʼɔm...',
        verb: 'FRACTURED',
        intent: 'CONDUIT FRACTURED',
        deepLore: 'The seal parts — deeper strata stir beneath the Cathedral floor.',
      },
    },
  },
  archivist: {
    speaker: 'RESONANT ARCHIVIST',
    color: '#a78bfa',
    glyphs: ['✦', '∷', '⟐', '⧗', '◇', '⟠'],
    syllables: ['eːl', 'vɪːn', 'θaːr', 'lɔːm', 'sɪːn', 'qɛːl'],
    phrases: {
      greet: {
        glyphs: '✦∷⟐∷◇',
        phonetic: 'eːl—vɪːn—θaːr—lɔːm',
        verb: 'NEXUS',
        intent: 'WELCOME TO THE CRYSTALLINE NEXUS · TUNE YOUR LATTICE',
        deepLore: 'Five harmonic axes bind our strata; pair adjacent spokes to ignite Synergy Hyperedges.',
      },
      lore1: {
        glyphs: '⟠∷⧗∷✦∷⟐',
        phonetic: 'θaːr—sɪːn—eːl—qɛːl',
        verb: 'SHARDS',
        intent: 'EACH DEPTH TEMPEST SHARPENS HOSTILE RESONANCE & SHARD YIELD',
        deepLore: 'When you fracture Vex-Khar, carry its Sovereign Core here to awaken Tier-II Keystones.',
      },
      lore2: {
        glyphs: '◇∷⟐∷⟠∷⧗',
        phonetic: 'vɪːn—lɔːm—qɛːl—sɪːn',
        verb: 'ECHO',
        intent: 'SPEAK OUR CONLANGS TO ANTICIPATE EVERY TELEGRAPH',
        deepLore: 'At XENOGLOSS Rank III, translating a foe’s battle-chant fractures their poise on impact.',
      },
    },
  },
});

/**
 * Pure helper implementing 4-stage XENOGLOSS progressive decoding (Ranks 0..3).
 */
export function decodeXenoSubtitle(rawPayload, xenoglossRank = 0) {
  const rank = Math.max(0, Math.min(3, Math.floor(Number(xenoglossRank) || 0)));
  const isTelegraph = Boolean(rawPayload.isTelegraph);
  const verb = rawPayload.verb || '';
  const fullIntent = rawPayload.intent || '';

  let decodedIntent = '';
  let tacticalHint = '';
  let deepLore = '';
  let counterResonanceCue = false;

  if (rank === 0) {
    decodedIntent = '';
  } else if (rank === 1) {
    decodedIntent = verb ? `[··· ${verb}]` : '';
  } else if (rank === 2) {
    decodedIntent = fullIntent;
    tacticalHint = rawPayload.tacticalHint || '';
  } else {
    decodedIntent = fullIntent;
    tacticalHint = rawPayload.tacticalHint || '';
    deepLore = rawPayload.deepLore || '';
    counterResonanceCue = isTelegraph;
  }

  return {
    ...rawPayload,
    xenoglossRank: rank,
    intent: decodedIntent,
    rawIntent: fullIntent,
    tacticalHint,
    deepLore,
    counterResonanceCue,
  };
}

export class XenoLangEngine {
  constructor(underfluidAudio, { onSubtitle = null, getXenoglossRank = null, onCounterResonance = null } = {}) {
    this.audio = underfluidAudio;
    this.onSubtitle = typeof onSubtitle === 'function' ? onSubtitle : null;
    this.getXenoglossRank = typeof getXenoglossRank === 'function' ? getXenoglossRank : () => 0;
    this.onCounterResonance = typeof onCounterResonance === 'function' ? onCounterResonance : null;
    this._cooldowns = new Map();
  }

  /**
   * Speaks a species-specific phrase both acoustically (Web Audio synthesis)
   * and visually (alien glyph + phonetic + XENOGLOSS-decoded subtitle callback).
   */
  speak(speciesId, eventKey = null, { cooldownMs = 2400, priority = false } = {}) {
    const spec = SPECIES_LEXICON[speciesId];
    if (!spec) return null;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this._cooldowns.get(speciesId) || 0;
    if (!priority && now - last < cooldownMs) return null;
    this._cooldowns.set(speciesId, now);

    const phrase =
      (eventKey && spec.phrases[eventKey]) ||
      this._generateProceduralUtterance(spec);

    this._synthesizeSpeciesSpeech(speciesId, phrase.phonetic.length);

    const rank = this.getXenoglossRank ? this.getXenoglossRank() : 0;
    const rawPayload = {
      speciesId,
      eventKey,
      speaker: spec.speaker,
      color: spec.color,
      glyphs: phrase.glyphs,
      phonetic: phrase.phonetic,
      verb: phrase.verb || '',
      intent: phrase.intent || '',
      tacticalHint: phrase.tacticalHint || '',
      deepLore: phrase.deepLore || '',
      isTelegraph: Boolean(phrase.isTelegraph),
      priority,
    };

    const decoded = decodeXenoSubtitle(rawPayload, rank);
    if (decoded.counterResonanceCue) {
      this.onCounterResonance?.(decoded);
    }
    this.onSubtitle?.(decoded);
    return decoded;
  }

  _generateProceduralUtterance(spec) {
    const count = 2 + Math.floor(Math.random() * 2);
    let glyphs = '';
    const sylls = [];
    for (let i = 0; i < count; i += 1) {
      glyphs += spec.glyphs[Math.floor(Math.random() * spec.glyphs.length)];
      sylls.push(spec.syllables[Math.floor(Math.random() * spec.syllables.length)]);
    }
    return { glyphs, phonetic: sylls.join('-'), intent: '' };
  }

  _synthesizeSpeciesSpeech(speciesId, lengthHint = 10) {
    const ctx = this.audio?.getContext?.();
    const dest = this.audio?.getVoiceDestination?.();
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const syllables = Math.max(2, Math.min(5, Math.round(lengthHint / 4)));

    if (speciesId === 'player') {
      // Piezo-Lattice Pulse-Cant: sharp crystal FM harmonic pings
      for (let i = 0; i < syllables; i += 1) {
        const t = now + i * 0.085;
        const osc = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        const g = ctx.createGain();

        const base = 740 + ((i * 211) % 520);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 1.18, t + 0.065);

        mod.type = 'triangle';
        mod.frequency.value = base * 2.41;
        modGain.gain.value = 180;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

        mod.connect(modGain);
        modGain.connect(osc.frequency);
        osc.connect(g);
        g.connect(dest);
        osc.start(t);
        mod.start(t);
        osc.stop(t + 0.13);
        mod.stop(t + 0.13);
      }
    } else if (speciesId === 'stalker') {
      // Fracture-Click Chitter: rapid high-frequency obsidian ceramic clicks
      for (let i = 0; i < syllables + 2; i += 1) {
        const t = now + i * 0.048;
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = 'square';
        const f = 1350 + ((i * 419) % 1650);
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.032);

        bp.type = 'bandpass';
        bp.frequency.value = 2100;
        bp.Q.value = 5.5;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.085, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);

        osc.connect(bp);
        bp.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.045);
      }
    } else if (speciesId === 'sentinel') {
      // Tectonic Sub-Bass Cant: deep geological formant booms
      for (let i = 0; i < Math.min(3, syllables); i += 1) {
        const t = now + i * 0.22;
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = 'sawtooth';
        const base = 74 + i * 11;
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 0.82, t + 0.2);

        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(240 + i * 65, t);
        filt.frequency.exponentialRampToValueAtTime(140, t + 0.2);
        filt.Q.value = 4.2;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

        osc.connect(filt);
        filt.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.26);
      }
    } else if (speciesId === 'weaver') {
      // Refractive Phase-Choir: polyphonic shimmering glass glissandi
      for (let i = 0; i < syllables; i += 1) {
        const t = now + i * 0.12;
        [1.0, 1.503].forEach((ratio) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          const f0 = (560 + ((i * 197) % 440)) * ratio;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f0, t);
          osc.frequency.exponentialRampToValueAtTime(f0 * (i % 2 === 0 ? 1.28 : 0.84), t + 0.14);

          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.048, t + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);

          osc.connect(g);
          g.connect(dest);
          osc.start(t);
          osc.stop(t + 0.19);
        });
      }
    } else if (speciesId === 'geode') {
      // Vitrified Slag-Rumble: gritty low-mid wave-crackle syllables
      for (let i = 0; i < syllables; i += 1) {
        const t = now + i * 0.11;
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140 + (i % 3) * 42, t);
        osc.frequency.linearRampToValueAtTime(98, t + 0.09);

        bp.type = 'bandpass';
        bp.frequency.value = 540 + i * 110;
        bp.Q.value = 3.0;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

        osc.connect(bp);
        bp.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.13);
      }
    } else if (speciesId === 'monolith') {
      // Harmonic Lattice Litany: serene just-intonation choral chord
      [220, 330, 495].forEach((f, idx) => {
        const t = now + idx * 0.09;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.055, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

        osc.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.7);
      });
    } else if (speciesId === 'boss') {
      // Sovereign Polyphony: terrifying dual-layer infrasound growl + tritone crystal choir
      for (let i = 0; i < Math.min(4, syllables); i += 1) {
        const t = now + i * 0.19;
        // Low tectonic growl
        const sub = ctx.createOscillator();
        const subF = ctx.createBiquadFilter();
        const subG = ctx.createGain();
        sub.type = 'sawtooth';
        sub.frequency.setValueAtTime(62 + (i % 2) * 8, t);
        sub.frequency.exponentialRampToValueAtTime(49, t + 0.22);
        subF.type = 'lowpass';
        subF.frequency.value = 280;
        subG.gain.setValueAtTime(0.0001, t);
        subG.gain.linearRampToValueAtTime(0.18, t + 0.03);
        subG.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        sub.connect(subF);
        subF.connect(subG);
        subG.connect(dest);
        sub.start(t);
        sub.stop(t + 0.28);

        // High tritone glass-choir overtone
        const choir = ctx.createOscillator();
        const choirG = ctx.createGain();
        choir.type = 'triangle';
        const hiF = i % 2 === 0 ? 587.33 : 830.61; // D5 / G#5 tritone
        choir.frequency.setValueAtTime(hiF, t);
        choir.frequency.exponentialRampToValueAtTime(hiF * 0.94, t + 0.24);
        choirG.gain.setValueAtTime(0.0001, t);
        choirG.gain.linearRampToValueAtTime(0.065, t + 0.025);
        choirG.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        choir.connect(choirG);
        choirG.connect(dest);
        choir.start(t);
        choir.stop(t + 0.3);
      }
    } else if (speciesId === 'archivist') {
      // Crystalline Bell-Choral: serene ascending harmonic fifths & shimmer
      [293.66, 440.0, 587.33, 880.0].forEach((freq, idx) => {
        const t = now + idx * 0.11;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        overtone.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        overtone.frequency.setValueAtTime(freq * 2.004, t);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.048, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);

        osc.connect(g);
        overtone.connect(g);
        g.connect(dest);
        osc.start(t);
        overtone.start(t);
        osc.stop(t + 0.62);
        overtone.stop(t + 0.62);
      });
    }
  }
}
