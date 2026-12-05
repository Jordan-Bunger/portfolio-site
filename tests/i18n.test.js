import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LOCALES,
  LOCALE_MESSAGES,
  normalizeLocale,
  i18n,
  t,
  setLocale,
  subscribeLocale,
} from '../src/services/i18n.js';

test('All 8 core locales exist with 100% key parity against en', () => {
  const expectedCodes = ['en', 'de', 'es', 'fr', 'pt-BR', 'ja', 'zh-Hans', 'ko'];
  assert.deepEqual(
    SUPPORTED_LOCALES.map((l) => l.code),
    expectedCodes
  );

  const enKeys = Object.keys(LOCALE_MESSAGES.en).sort();
  assert.ok(enKeys.length >= 50, 'Expected rich public chrome/scene dictionary');

  for (const code of expectedCodes) {
    const dict = LOCALE_MESSAGES[code];
    assert.ok(dict, `Missing dictionary for ${code}`);
    const keys = Object.keys(dict).sort();
    assert.deepEqual(keys, enKeys, `Key mismatch in locale ${code}`);
    for (const key of keys) {
      assert.ok(
        typeof dict[key] === 'string' && dict[key].trim().length > 0,
        `Empty translation for ${code}:${key}`
      );
    }
  }
});

test('normalizeLocale handles BCP-47 variants, aliases, and unknown fallbacks', () => {
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('de_DE'), 'de');
  assert.equal(normalizeLocale('pt'), 'pt-BR');
  assert.equal(normalizeLocale('pt-br'), 'pt-BR');
  assert.equal(normalizeLocale('zh'), 'zh-Hans');
  assert.equal(normalizeLocale('zh-CN'), 'zh-Hans');
  assert.equal(normalizeLocale('ja-JP'), 'ja');
  assert.equal(normalizeLocale('ko-KR'), 'ko');
  assert.equal(normalizeLocale('xx-UNKNOWN'), 'en');
});

test('t() interpolates parameters, falls back cleanly, and notifies subscribers on setLocale', () => {
  const seen = [];
  const unsub = subscribeLocale((code) => seen.push(code));

  setLocale('ja', { persist: false, syncUrl: false });
  assert.equal(i18n.getLocale(), 'ja');
  assert.equal(t('portal.hypergraphs'), 'ハイパーグラフ');
  assert.equal(
    t('games.solvedMeta', { solved: 5, total: 12, strict: 3 }),
    '5/12 クリア · 3 厳密達成'
  );
  assert.equal(t('nonexistent.key', null, 'Fallback Text'), 'Fallback Text');

  setLocale('en', { persist: false, syncUrl: false });
  assert.equal(i18n.getLocale(), 'en');
  assert.deepEqual(seen, ['ja', 'en']);
  unsub();
});
