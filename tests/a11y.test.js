import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTION_MODES,
  a11yService,
  canTriggerSingleKeyShortcut,
  resolveEffectiveReducedMotion,
} from '../src/services/a11yService.js';

test('resolveEffectiveReducedMotion honors auto, reduce, and full modes cleanly', () => {
  assert.deepEqual(MOTION_MODES, ['auto', 'reduce', 'full']);
  assert.equal(resolveEffectiveReducedMotion('auto', false), false);
  assert.equal(resolveEffectiveReducedMotion('auto', true), true);
  assert.equal(resolveEffectiveReducedMotion('reduce', false), true);
  assert.equal(resolveEffectiveReducedMotion('reduce', true), true);
  assert.equal(resolveEffectiveReducedMotion('full', true), false);
  assert.equal(resolveEffectiveReducedMotion('full', false), false);
});

test('canTriggerSingleKeyShortcut enforces WCAG 2.1.4 gating & ignores inputs/modifiers', () => {
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', target: { tagName: 'BODY' } }, true), true);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', target: { tagName: 'BODY' } }, false), false);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', ctrlKey: true, target: { tagName: 'BODY' } }, true), false);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', metaKey: true, target: { tagName: 'BODY' } }, true), false);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', altKey: true, target: { tagName: 'BODY' } }, true), false);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', target: { tagName: 'INPUT' } }, true), false);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', target: { tagName: 'TEXTAREA' } }, true), false);
  assert.equal(canTriggerSingleKeyShortcut({ key: 'v', target: { tagName: 'DIV', isContentEditable: true } }, true), false);
});

test('a11yService notifies subscribers on motion mode & single-key toggles', () => {
  const events = [];
  const unsub = a11yService.subscribe((state) => events.push(state));

  a11yService.setMotionMode('reduce', { persist: false });
  assert.equal(a11yService.isReducedMotion(), true);

  a11yService.setSingleKeyShortcuts(false, { persist: false });
  assert.equal(a11yService.allowSingleKeyShortcuts(), false);

  a11yService.setMotionMode('auto', { persist: false });
  a11yService.setSingleKeyShortcuts(true, { persist: false });

  assert.ok(events.length >= 2);
  unsub();
});
