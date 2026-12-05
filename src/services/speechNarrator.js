/**
 * Multilingual Spoken Accessibility & Guided Audio Tour Narrator (P6.3)
 *
 * Zero external audio assets — uses Web Speech API (`speechSynthesis`) with:
 *   - Deterministic BCP-47 voice selection across all 8 locales
 *     (`en, de, es, fr, pt-BR, ja, zh-Hans, ko`)
 *   - Full integration with `audioEngine.js` master mute kill-switch
 *   - Automatic `-14 dB` ducking of `ambientSoundtrack.js` during speech
 *   - Graceful silent timer fallback when speechSynthesis or locale voices are unavailable
 */

import { audioEngine } from './audioEngine.js';
import { ambientSoundtrack } from '../audio/ambientSoundtrack.js';
import { getLocale, normalizeLocale, t } from './i18n.js';

const STORAGE_KEY = 'portfolio_speech_narrator_v1';

export const LOCALE_BCP47_PREFS = Object.freeze({
  en: ['en-US', 'en-GB', 'en'],
  de: ['de-DE', 'de-AT', 'de-CH', 'de'],
  es: ['es-ES', 'es-MX', 'es-US', 'es'],
  fr: ['fr-FR', 'fr-CA', 'fr'],
  'pt-BR': ['pt-BR', 'pt-PT', 'pt'],
  ja: ['ja-JP', 'ja'],
  'zh-Hans': ['zh-CN', 'zh-Hans', 'zh-SG', 'zh'],
  ko: ['ko-KR', 'ko'],
});

/**
 * Pure-JS voice selector for reliable unit testing & cross-browser matching.
 */
export function selectBestVoice(voices = [], localeCode = 'en') {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const norm = normalizeLocale(localeCode);
  const prefs = (LOCALE_BCP47_PREFS[norm] || [norm, 'en']).map((s) => s.toLowerCase());

  // 1. Exact BCP-47 match in preference order (prefer localService if tied)
  for (const pref of prefs) {
    const exact = voices.filter((v) => String(v?.lang || '').toLowerCase().replace(/_/g, '-') === pref);
    if (exact.length > 0) {
      return exact.find((v) => v.localService) || exact[0];
    }
  }

  // 2. Prefix match on primary language subtag (e.g. 'es' matches 'es-419')
  const base = prefs[prefs.length - 1].split('-')[0];
  const prefixMatches = voices.filter((v) => {
    const lang = String(v?.lang || '').toLowerCase().replace(/_/g, '-');
    return lang === base || lang.startsWith(`${base}-`);
  });
  if (prefixMatches.length > 0) {
    return prefixMatches.find((v) => v.localService) || prefixMatches[0];
  }

  return null;
}

export function resolveSpeechBcp47(localeCode = 'en') {
  const norm = normalizeLocale(localeCode);
  return LOCALE_BCP47_PREFS[norm]?.[0] || 'en-US';
}

function readSavedEnabled() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSavedEnabled(enabled) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

class SpeechNarratorService {
  constructor() {
    this._enabled = readSavedEnabled();
    this._speaking = false;
    this._lastText = '';
    this._charIndex = -1;
    this._listeners = new Set();
    this._boundaryListeners = new Set();
    this._safetyTimer = null;
    this._utteranceSeq = 0;

    // Master mute kill-switch immediately halts speech and releases ducking
    this._unsubMute = audioEngine.subscribe((muted) => {
      if (muted) {
        this.stop();
      }
      this._emit();
    });
  }

  isSupported() {
    return (
      typeof window !== 'undefined' &&
      typeof window.speechSynthesis !== 'undefined' &&
      typeof window.SpeechSynthesisUtterance === 'function'
    );
  }

  isEnabled() {
    return this._enabled;
  }

  isSpeaking() {
    return this._speaking;
  }

  getState() {
    return {
      supported: this.isSupported(),
      enabled: this._enabled,
      speaking: this._speaking,
      muted: audioEngine.isMuted(),
      locale: getLocale(),
      lastText: this._lastText,
      charIndex: this._charIndex,
    };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  subscribeBoundary(fn) {
    if (typeof fn !== 'function') return () => {};
    this._boundaryListeners.add(fn);
    return () => this._boundaryListeners.delete(fn);
  }

  _emitBoundary(payload) {
    for (const fn of this._boundaryListeners) {
      try {
        fn(payload);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  _emit() {
    const snap = this.getState();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  setEnabled(nextEnabled, { fromGesture = true, persist = true } = {}) {
    const target = Boolean(nextEnabled);
    if (target && fromGesture && audioEngine.isMuted()) {
      audioEngine.setMuted(false);
    }
    this._enabled = target;
    if (persist) writeSavedEnabled(target);
    if (!target) {
      this.stop();
    }
    this._emit();
    return this._enabled;
  }

  toggle({ fromGesture = true } = {}) {
    return this.setEnabled(!this._enabled, { fromGesture });
  }

  stop() {
    this._utteranceSeq += 1;
    clearTimeout(this._safetyTimer);
    this._safetyTimer = null;
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    if (this._speaking) {
      this._speaking = false;
      this._charIndex = -1;
      ambientSoundtrack.setSpeechDucking(false);
      this._emit();
    } else {
      this._charIndex = -1;
      ambientSoundtrack.setSpeechDucking(false);
    }
  }

  /**
   * Speaks text in the active locale with automatic ambient soundtrack ducking.
   * Returns true if utterance was dispatched, false if muted/unsupported/disabled.
   */
  speak(text, { locale = null, force = false, rate = 1.0, onEnd = null } = {}) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) {
      onEnd?.();
      return false;
    }
    if (!force && !this._enabled) {
      onEnd?.();
      return false;
    }
    if (audioEngine.isMuted() || !this.isSupported()) {
      onEnd?.();
      return false;
    }

    this.stop();
    const seq = ++this._utteranceSeq;
    const loc = normalizeLocale(locale || getLocale());
    const bcp47 = resolveSpeechBcp47(loc);

    try {
      const utter = new window.SpeechSynthesisUtterance(clean);
      utter.lang = bcp47;
      utter.rate = Math.min(1.35, Math.max(0.75, rate));
      utter.pitch = 1.0;
      utter.volume = 0.95;

      const voices = window.speechSynthesis.getVoices?.() || [];
      const best = selectBestVoice(voices, loc);
      if (best) {
        utter.voice = best;
        utter.lang = best.lang || bcp47;
      }

      const finish = () => {
        if (seq !== this._utteranceSeq) return;
        clearTimeout(this._safetyTimer);
        this._safetyTimer = null;
        this._speaking = false;
        this._charIndex = -1;
        ambientSoundtrack.setSpeechDucking(false);
        this._emit();
        onEnd?.();
      };

      utter.onstart = () => {
        if (seq !== this._utteranceSeq) return;
        this._speaking = true;
        this._lastText = clean;
        this._charIndex = 0;
        ambientSoundtrack.setSpeechDucking(true);
        this._emit();
        this._emitBoundary({ charIndex: 0, charLength: 0, text: clean, seq });
      };
      utter.onboundary = (event) => {
        if (seq !== this._utteranceSeq) return;
        const idx = Number.isFinite(event?.charIndex) ? event.charIndex : this._charIndex;
        const len = Number.isFinite(event?.charLength) ? event.charLength : 0;
        this._charIndex = idx;
        this._emitBoundary({ charIndex: idx, charLength: len, text: clean, seq });
      };
      utter.onend = finish;
      utter.onerror = finish;

      this._speaking = true;
      this._lastText = clean;
      ambientSoundtrack.setSpeechDucking(true);
      this._emit();

      // Safety fallback in case a browser speech engine drops `onend`
      const estMs = Math.min(28000, Math.max(5500, clean.length * 95));
      this._safetyTimer = setTimeout(finish, estMs);

      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      ambientSoundtrack.setSpeechDucking(false);
      this._speaking = false;
      this._emit();
      onEnd?.();
      return false;
    }
  }

  announceScene(sceneName, title = '', subtitle = '') {
    if (!this._enabled || audioEngine.isMuted()) return false;
    const localizedTitle = title || t(`scene.${sceneName}.title`, null, sceneName);
    const localizedSub = subtitle || t(`scene.${sceneName}.subtitle`, null, '');
    const spoken = localizedSub ? `${localizedTitle}. ${localizedSub}` : localizedTitle;
    return this.speak(spoken);
  }
}

export const speechNarrator = new SpeechNarratorService();
