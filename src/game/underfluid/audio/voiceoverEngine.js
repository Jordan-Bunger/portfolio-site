/**
 * VoiceoverEngine — Sequential "Translator Relay" Web Speech API Engine
 *
 * Plays a brief (~0.68s) Resonant Monolith alien Harmonic Litany chime first,
 * smoothly ducks UnderfluidAudio's ambient bed, then speaks crisp localized
 * human tutorial / Nexus onboarding guidance across 6 locales (en, de, es, ja, zh, ko).
 *
 * Split-Channel XENOGLOSS policy:
 *   - Tutorial & Nexus onboarding prompts always speak clearly at XENOGLOSS Rank 0
 *   - Enemy chants & Archivist lore stay purely alien until XENOGLOSS Rank 2+
 *   - 3-state mode: 'relay' (Alien + Voiceover, default) | 'alien' (Alien Only) | 'off'
 */

const BCP47_MAP = Object.freeze({
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  'pt-BR': 'pt-BR',
  ja: 'ja-JP',
  zh: 'zh-CN',
  ko: 'ko-KR',
});

export class VoiceoverEngine {
  constructor({ audio = null, xenolang = null, getLocale = () => 'en', getVoiceMode = () => 'relay' } = {}) {
    this.audio = audio;
    this.xenolang = xenolang;
    this.getLocale = typeof getLocale === 'function' ? getLocale : () => 'en';
    this.getVoiceMode = typeof getVoiceMode === 'function' ? getVoiceMode : () => 'relay';
    this._relayTimer = null;
    this._speaking = false;
  }

  isSupported() {
    return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  }

  cancel() {
    if (this._relayTimer) {
      clearTimeout(this._relayTimer);
      this._relayTimer = null;
    }
    this._speaking = false;
    this.audio?.setVoiceDucking?.(false);
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel races
      }
    }
  }

  _pickVoice(locale) {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices?.() || [];
    if (!voices.length) return null;

    const targetTag = (BCP47_MAP[locale] || 'en-US').toLowerCase();
    const shortLang = targetTag.split('-')[0];

    const matching = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(shortLang));
    if (!matching.length) return null;

    // Prefer natural / neural / Google / Microsoft Online voices
    const preferred = matching.find((v) =>
      /natural|neural|online|google|samantha|aria|nanami|xiaoxiao|sunhi|katja|elena/i.test(v.name)
    );
    return preferred || matching[0];
  }

  /**
   * Speaks a tutorial or Nexus onboarding line using Sequential Translator Relay:
   * brief Monolith alien litany (~680ms) -> ambient duck -> Web Speech utterance.
   */
  speakTutorial(text, { playAlienRelay = true, forceDelayMs = 680 } = {}) {
    const mode = this.getVoiceMode();
    this.cancel();

    if (mode === 'off') return false;

    if (playAlienRelay) {
      this.xenolang?.speak('monolith', 'welcome', { cooldownMs: 800, priority: false });
    }

    if (mode === 'alien' || !text || !this.isSupported()) {
      return false;
    }

    const delay = playAlienRelay ? forceDelayMs : 40;
    this._relayTimer = setTimeout(() => {
      this._relayTimer = null;
      this._speakRaw(text, { rate: 1.0, pitch: 0.94, volume: 0.88 });
    }, delay);
    return true;
  }

  /**
   * Speaks decoded Archivist lore or Boss tactical cues when XENOGLOSS Rank >= 2
   * and voiceMode === 'relay'.
   */
  speakDecodedCue(text, xenoglossRank = 0) {
    if (this.getVoiceMode() !== 'relay') return false;
    if (xenoglossRank < 2 || !text || !this.isSupported()) return false;
    if (this._speaking) return false;
    this._speakRaw(text, { rate: 1.05, pitch: 0.9, volume: 0.72 });
    return true;
  }

  _speakRaw(text, { rate = 1.0, pitch = 0.94, volume = 0.88 } = {}) {
    if (!this.isSupported()) return;
    const busScale =
      typeof this.audio?.getVoiceVolume === 'function' ? this.audio.getVoiceVolume() : 1;
    const effectiveVolume = Math.max(0, Math.min(1, volume * busScale));
    if (effectiveVolume <= 0.01) return;
    try {
      const locale = this.getLocale() || 'en';
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = BCP47_MAP[locale] || 'en-US';
      utt.rate = rate;
      utt.pitch = pitch;
      utt.volume = effectiveVolume;

      const voice = this._pickVoice(locale);
      if (voice) utt.voice = voice;

      utt.onstart = () => {
        this._speaking = true;
        this.audio?.setVoiceDucking?.(true);
      };
      const done = () => {
        this._speaking = false;
        this.audio?.setVoiceDucking?.(false);
      };
      utt.onend = done;
      utt.onerror = done;

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utt);
    } catch {
      this._speaking = false;
      this.audio?.setVoiceDucking?.(false);
    }
  }

  dispose() {
    this.cancel();
  }
}
