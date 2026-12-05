import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AVATAR_STATES,
  computeAvatarAudioModulation,
  resolveAvatarAestheticPalette,
  resolveAvatarState,
  sanitizeCaptionText,
  segmentCaptionForHighlight,
  shouldShowCaptionCard,
} from '../src/math/holographicAgentState.js';
import { AESTHETICS } from '../src/services/aestheticEngine.js';
import { ACHIEVEMENT_CATALOG } from '../src/services/achievements.js';
import { LOCALE_MESSAGES, SUPPORTED_LOCALES } from '../src/services/i18n.js';

test('resolveAvatarState enforces deterministic priority: thinking > speaking > listening > idle', () => {
  assert.equal(resolveAvatarState({}), 'idle');
  assert.equal(resolveAvatarState({ isListening: true }), 'listening');
  assert.equal(resolveAvatarState({ isListening: true, isSpeaking: true }), 'speaking');
  assert.equal(
    resolveAvatarState({ isListening: true, isSpeaking: true, isThinking: true }),
    'thinking'
  );
});

test('sanitizeCaptionText strips inline markdown and collapses whitespace cleanly', () => {
  const raw = 'Called **`query_bigquery_stats`** with [Visitors](https://jordanbunger.info/?scene=visitors)  \n  ready.';
  assert.equal(sanitizeCaptionText(raw), 'Called query_bigquery_stats with Visitors ready.');
});

test('segmentCaptionForHighlight splits active spoken words for Latin and CJK captions', () => {
  const enSeg = segmentCaptionForHighlight('Inspecting live BigQuery clickstream metrics.', 11);
  assert.equal(enSeg.before, 'Inspecting ');
  assert.equal(enSeg.active, 'live');
  assert.equal(enSeg.after, ' BigQuery clickstream metrics.');

  const jaText = 'ハイパーグラフの双対性と音声ツアーを確認します。';
  const jaSeg = segmentCaptionForHighlight(jaText, 8);
  assert.equal(jaSeg.before, jaText.slice(0, 8));
  assert.equal(jaSeg.active, jaText.slice(8, 10));
  assert.equal(jaSeg.after, jaText.slice(10));

  const longText = 'word '.repeat(80).trim();
  const windowed = segmentCaptionForHighlight(longText, 200, { maxChars: 90 });
  assert.equal(windowed.truncated, true);
  assert.ok(windowed.active.length > 0);
  assert.ok((windowed.before + windowed.active + windowed.after).length <= 100);
});

test('shouldShowCaptionCard coordinates contextual visibility without duplicating active tour banner', () => {
  assert.equal(shouldShowCaptionCard({ mode: 'minimized', state: 'idle', captionText: '' }), false);
  assert.equal(shouldShowCaptionCard({ mode: 'minimized', state: 'thinking' }), true);
  assert.equal(
    shouldShowCaptionCard({ mode: 'minimized', state: 'speaking', captionText: 'Hello world' }),
    true
  );
  // Suppresses minimized floating card while tour banner is already displaying the same stop caption
  assert.equal(
    shouldShowCaptionCard({
      mode: 'minimized',
      state: 'speaking',
      captionText: 'Tour stop 1',
      tourBannerVisible: true,
    }),
    false
  );
  // Always visible when maximized
  assert.equal(
    shouldShowCaptionCard({ mode: 'maximized', state: 'idle', tourBannerVisible: true }),
    true
  );
  // Respects user dismissal while minimized
  assert.equal(
    shouldShowCaptionCard({
      mode: 'minimized',
      state: 'speaking',
      captionText: 'Hello',
      dismissed: true,
    }),
    false
  );
});

test('resolveAvatarAestheticPalette covers all 8 aesthetics with crisp ink tuning on Light & Risograph', () => {
  assert.equal(AESTHETICS.length, 8);
  for (const aesthetic of AESTHETICS) {
    for (const state of AVATAR_STATES) {
      const pal = resolveAvatarAestheticPalette(aesthetic.id, state);
      assert.equal(pal.aestheticId, aesthetic.id);
      assert.equal(pal.state, state);
      assert.ok(Number.isInteger(pal.primaryHex));
      assert.ok(Number.isInteger(pal.edgeHex));
      if (aesthetic.id === 'atelier-light' || aesthetic.id === 'risograph') {
        assert.equal(pal.isLight, true);
        assert.ok(pal.wireOpacity >= 0.85, `Expected strong ink wireframe on ${aesthetic.id}`);
        assert.ok(pal.emissiveScale <= 0.5, `Expected restrained emissive on ${aesthetic.id}`);
      } else {
        assert.equal(pal.isLight, false);
      }
    }
  }
});

test('computeAvatarAudioModulation reacts to speech impulses and calms motion under reducedMotion', () => {
  const idleMod = computeAvatarAudioModulation({ state: 'idle', elapsedTime: 1.5 });
  const speakLow = computeAvatarAudioModulation({
    state: 'speaking',
    elapsedTime: 1.5,
    boundaryPulse: 0,
  });
  const speakPulse = computeAvatarAudioModulation({
    state: 'speaking',
    elapsedTime: 1.5,
    boundaryPulse: 1.0,
  });
  const thinkMod = computeAvatarAudioModulation({ state: 'thinking', elapsedTime: 1.5 });

  assert.ok(speakPulse.energy > speakLow.energy, 'onboundary pulse should boost speaking energy');
  assert.ok(speakPulse.visorAmp > idleMod.visorAmp, 'speaking visor amplitude should exceed idle');
  assert.ok(thinkMod.haloSpeed > idleMod.haloSpeed, 'thinking should accelerate orbital halo spin');

  const reducedSpeak = computeAvatarAudioModulation({
    state: 'speaking',
    elapsedTime: 1.5,
    boundaryPulse: 1.0,
    reducedMotion: true,
  });
  assert.equal(reducedSpeak.bobY, 0);
  assert.equal(reducedSpeak.headNod, 0);
  assert.equal(reducedSpeak.haloSpeed, 0);
  assert.equal(reducedSpeak.scanSpeed, 0);
  assert.equal(reducedSpeak.pulseScale, 1);
  assert.ok(reducedSpeak.energy > 0.4, 'reduced motion should preserve calm state luminance');
});

test('Holographic Envoy achievement & all 8-locale avatar UI keys exist', () => {
  const ach = ACHIEVEMENT_CATALOG.find((a) => a.id === 'holographic-agent');
  assert.ok(ach, 'Expected holographic-agent achievement in ACHIEVEMENT_CATALOG');
  assert.equal(ach.target, 1);

  const requiredKeys = [
    'avatar.eyebrow',
    'avatar.stateIdle',
    'avatar.stateListening',
    'avatar.stateThinking',
    'avatar.stateSpeaking',
    'avatar.quickTour',
    'avatar.openConsole',
  ];
  for (const loc of SUPPORTED_LOCALES) {
    const dict = LOCALE_MESSAGES[loc.code];
    for (const key of requiredKeys) {
      assert.ok(
        typeof dict[key] === 'string' && dict[key].trim().length > 0,
        `Missing ${key} for locale ${loc.code}`
      );
    }
  }
});
