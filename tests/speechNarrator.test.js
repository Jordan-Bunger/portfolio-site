import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCALE_BCP47_PREFS,
  resolveSpeechBcp47,
  selectBestVoice,
} from '../src/services/speechNarrator.js';
import { SUPPORTED_LOCALES, LOCALE_MESSAGES } from '../src/services/i18n.js';
import { ambientSoundtrack } from '../src/audio/ambientSoundtrack.js';

test('Every supported locale has BCP-47 speech preference mappings & 4 guided tour scripts', () => {
  for (const loc of SUPPORTED_LOCALES) {
    assert.ok(Array.isArray(LOCALE_BCP47_PREFS[loc.code]), `Missing BCP-47 list for ${loc.code}`);
    assert.ok(resolveSpeechBcp47(loc.code).length >= 2);
    const dict = LOCALE_MESSAGES[loc.code];
    for (let i = 0; i < 4; i += 1) {
      assert.ok(
        typeof dict[`tour.stop.hiring.${i}`] === 'string' && dict[`tour.stop.hiring.${i}`].length > 20,
        `Missing spoken tour stop ${i} for ${loc.code}`
      );
    }
  }
});

test('ambientSoundtrack exposes clean speech auto-ducking hook', () => {
  ambientSoundtrack.setSpeechDucking(true);
  assert.equal(ambientSoundtrack.getState().isSpeechDucked, true);
  assert.equal(ambientSoundtrack.getState().isDucked, true);
  ambientSoundtrack.setSpeechDucking(false);
  assert.equal(ambientSoundtrack.getState().isSpeechDucked, false);
});

test('selectBestVoice prioritizes exact BCP-47 local voice, then language prefix, else null', () => {
  const voices = [
    { name: 'Remote EN', lang: 'en-US', localService: false },
    { name: 'Local EN', lang: 'en-US', localService: true },
    { name: 'German', lang: 'de-DE', localService: true },
    { name: 'Chinese CN', lang: 'zh-CN', localService: true },
    { name: 'Brazilian PT', lang: 'pt-BR', localService: false },
    { name: 'LatAm ES', lang: 'es-419', localService: true },
    { name: 'Japanese', lang: 'ja-JP', localService: true },
    { name: 'Korean', lang: 'ko-KR', localService: true },
  ];

  assert.equal(selectBestVoice(voices, 'en')?.name, 'Local EN');
  assert.equal(selectBestVoice(voices, 'de')?.name, 'German');
  assert.equal(selectBestVoice(voices, 'zh-Hans')?.name, 'Chinese CN');
  assert.equal(selectBestVoice(voices, 'pt-BR')?.name, 'Brazilian PT');
  assert.equal(selectBestVoice(voices, 'es')?.name, 'LatAm ES');
  assert.equal(selectBestVoice(voices, 'ja')?.name, 'Japanese');
  assert.equal(selectBestVoice(voices, 'ko')?.name, 'Korean');
  assert.equal(selectBestVoice(voices, 'fr'), null);
});
