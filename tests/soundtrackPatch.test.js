import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ARP_PATTERN_IDS,
  CURATED_VIBE_PRESETS,
  DEFAULT_DECK_PATCH,
  GROOVE_IDS,
  PATCH_BOUNDS,
  ROOT_NOTES,
  SCALE_IDS,
  STEM_KEYS,
  bpmToNormalized,
  buildPatchHarmonyOverride,
  compileLocalSoundtrackPrompt,
  computeEuclideanPattern,
  cutoffHzToNormalized,
  filterQToNormalized,
  normalizeRootNote,
  normalizeScaleId,
  normalizedToBpm,
  normalizedToCutoffHz,
  normalizedToFilterQ,
  resolveStepEvents,
  validateSoundtrackPatch,
} from '../src/math/soundtrackPatch.js';
import { DUCKING_DEFAULTS, resolveSceneHarmony } from '../src/math/ambientHarmony.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';

test('validateSoundtrackPatch strictly clamps all DSP bounds, normalizes enharmonics, and strips unsafe text', () => {
  const { patch, warnings, clamped } = validateSoundtrackPatch({
    mode: 'RHYTHMIC',
    rootNote: 'G♭4',
    scale: 'Natural Minor',
    bpm: 999,
    groove: 'invalid-groove',
    arpPattern: 'updown',
    swing: 0.99,
    filterCutoffHz: 25000,
    filterQ: 42, // Unsafe resonance must clamp to <= 8.5
    shimmerWet: 5.0,
    drive: 2.0,
    stems: { sub: -0.5, pad: 1.7, groove: 0.8, shimmer: 'nan' },
    label: '<b>Hyper</b>   Synth   Patch',
    moodSummary: '<script>alert(1)</script> Deep pulsing chord',
    followScene: false,
  });

  assert.equal(clamped, true);
  assert.ok(warnings.length >= 6);
  assert.equal(patch.mode, 'rhythmic');
  assert.equal(patch.rootNote, 'F#');
  assert.equal(patch.scale, 'aeolian');
  assert.equal(patch.bpm, PATCH_BOUNDS.bpm.max);
  assert.equal(patch.groove, DEFAULT_DECK_PATCH.groove);
  assert.equal(patch.arpPattern, 'updown');
  assert.equal(patch.swing, PATCH_BOUNDS.swing.max);
  assert.equal(patch.filterCutoffHz, PATCH_BOUNDS.filterCutoffHz.max);
  assert.equal(patch.filterQ, PATCH_BOUNDS.filterQ.max);
  assert.equal(patch.shimmerWet, PATCH_BOUNDS.shimmerWet.max);
  assert.equal(patch.drive, PATCH_BOUNDS.drive.max);
  assert.equal(patch.stems.sub, 0);
  assert.equal(patch.stems.pad, 1);
  assert.equal(patch.stems.groove, 0.8);
  assert.ok(patch.stems.shimmer >= 0 && patch.stems.shimmer <= 1);
  assert.ok(!patch.label.includes('<') && !patch.moodSummary.includes('<'));
});

test('All 6 curated vibe presets validate cleanly with zero clamping warnings', () => {
  assert.equal(CURATED_VIBE_PRESETS.length, 6);
  for (const preset of CURATED_VIBE_PRESETS) {
    const { patch, warnings, clamped } = validateSoundtrackPatch(preset.patch);
    assert.equal(clamped, false, `Preset '${preset.id}' triggered unexpected clamping: ${warnings.join('; ')}`);
    assert.equal(warnings.length, 0);
    assert.ok(ROOT_NOTES.includes(patch.rootNote));
    assert.ok(SCALE_IDS.includes(patch.scale));
    assert.ok(GROOVE_IDS.includes(patch.groove));
    assert.ok(ARP_PATTERN_IDS.includes(patch.arpPattern));
    for (const k of STEM_KEYS) {
      assert.ok(patch.stems[k] >= 0 && patch.stems[k] <= 1);
    }
  }
});

test('Bjorklund Euclidean rhythm generator distributes pulses evenly across 16 steps', () => {
  const e5 = computeEuclideanPattern(5, 16, 0);
  assert.equal(e5.length, 16);
  assert.equal(e5.reduce((a, b) => a + b, 0), 5);
  assert.equal(e5[0], 1);

  const e3 = computeEuclideanPattern(3, 16, 4);
  assert.equal(e3.length, 16);
  assert.equal(e3.reduce((a, b) => a + b, 0), 3);

  assert.deepEqual(computeEuclideanPattern(0, 8), [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(computeEuclideanPattern(8, 8), [1, 1, 1, 1, 1, 1, 1, 1]);
});

test('resolveStepEvents covers all grooves, arp modes, swing timing, and 3D live FX pads deterministically', () => {
  const harmony = buildPatchHarmonyOverride({ rootNote: 'A', scale: 'aeolian' });
  assert.equal(harmony.padFrequencies.length, 5);
  assert.ok(harmony.motifFrequencies.length >= 8);

  for (const groove of GROOVE_IDS) {
    for (const arpPattern of ARP_PATTERN_IDS) {
      const patch = validateSoundtrackPatch({
        mode: 'rhythmic',
        groove,
        arpPattern,
        swing: 0.24,
      }).patch;

      for (let step = 0; step < 16; step += 1) {
        const ev = resolveStepEvents(patch, step, harmony.motifFrequencies);
        assert.equal(ev.step, step);
        assert.ok(ev.kickVel >= 0 && ev.kickVel <= 1);
        assert.ok(ev.snareVel >= 0 && ev.snareVel <= 1);
        assert.ok(ev.hatVel >= 0 && ev.hatVel <= 1);
        if (step % 2 === 0) assert.equal(ev.swingOffsetRatio, 0);
        else assert.ok(ev.swingOffsetRatio > 0 && ev.swingOffsetRatio <= 0.225);
      }
    }
  }

  // Beat Drop pad mutes kick, snare, and bass immediately
  const housePatch = validateSoundtrackPatch({
    mode: 'rhythmic',
    groove: 'four-on-floor',
    arpPattern: 'up',
  }).patch;
  const dropped = resolveStepEvents(housePatch, 0, harmony.motifFrequencies, {
    padFx: { beatDrop: true },
  });
  assert.equal(dropped.kickVel, 0);
  assert.equal(dropped.snareVel, 0);
  assert.equal(dropped.bassVel, 0);

  // Stutter & Arp Burst pads inject live energy
  const stuttered = resolveStepEvents(housePatch, 2, harmony.motifFrequencies, {
    padFx: { stutter: true, arpBurst: true },
  });
  assert.ok(stuttered.snareVel > 0);
  assert.ok(stuttered.arpVel >= 0.9);
});

test('resolveSceneHarmony respects P7 customPatch lock while still yielding to foreground harmonic lock & ducking', () => {
  const customPatch = validateSoundtrackPatch({
    mode: 'rhythmic',
    followScene: false,
    rootNote: 'F#',
    scale: 'phrygian',
    bpm: 130,
    filterCutoffHz: 3100,
    filterQ: 4.5,
  }).patch;

  const customHarmony = resolveSceneHarmony({
    sceneName: 'Home',
    customPatch,
  });
  assert.equal(customHarmony.patchLocked, true);
  assert.equal(customHarmony.harmonicLocked, false);
  assert.equal(customHarmony.modeName, 'Phrygian');
  assert.ok(customHarmony.chordLabel.startsWith('F#'));
  assert.equal(customHarmony.filterQ, 4.5);

  // Foreground Hypergraph audio always takes priority and ducks -11 dB
  const lockedOverCustom = resolveSceneHarmony({
    sceneName: 'Home',
    customPatch,
    foregroundAudio: { isPlaying: true, rootFreq: 261.63, scaleType: 'lydian' },
  });
  assert.equal(lockedOverCustom.harmonicLocked, true);
  assert.equal(lockedOverCustom.duckGain, DUCKING_DEFAULTS.duckedGainMult);
  assert.equal(lockedOverCustom.modeName, 'Lydian');
  assert.equal(lockedOverCustom.motifsAllowed, false);
});

test('Local mood compiler & ⌘K LocalSymbolicAgent compile natural-language prompts to bounded steer_soundtrack patches', () => {
  const sw = compileLocalSoundtrackPrompt('dark cyberpunk synthwave 118 bpm in A minor');
  assert.equal(sw.patch.mode, 'rhythmic');
  assert.equal(sw.patch.bpm, 118);
  assert.equal(sw.patch.rootNote, 'A');
  assert.equal(sw.patch.scale, 'aeolian');
  assert.equal(sw.patch.followScene, false);

  const lofi = compileLocalSoundtrackPrompt('warm rainy lo-fi jazz 84 bpm');
  assert.equal(lofi.patch.mode, 'rhythmic');
  assert.equal(lofi.patch.bpm, 84);
  assert.equal(lofi.patch.groove, 'halftime');
  assert.ok(lofi.patch.swing >= 0.2);

  const reset = compileLocalSoundtrackPrompt('follow scene adaptive harmony');
  assert.equal(reset.patch.followScene, true);
  assert.equal(reset.patch.mode, 'ambient');

  // Extreme BPM request is safely clamped
  const clamped = compileLocalSoundtrackPrompt('hyper speed techno 320 bpm');
  assert.equal(clamped.patch.bpm, PATCH_BOUNDS.bpm.max);
  assert.equal(clamped.clamped, true);

  // ⌘K LocalSymbolicAgent routes music steering prompts cleanly to steer_soundtrack
  const plans = compileNaturalLanguagePrompt('make the music deep house 122 bpm');
  assert.ok(plans.length >= 1);
  assert.equal(plans[0].toolCalls[0].name, 'steer_soundtrack');
  assert.equal(plans[0].toolCalls[0].args.bpm, 122);
  assert.equal(plans[0].toolCalls[0].args.groove, 'four-on-floor');
});

test('Normalized 3D ring dial conversions round-trip accurately within bounds', () => {
  assert.equal(normalizeRootNote('d♯'), 'Eb');
  assert.equal(normalizeScaleId('Major'), 'ionian');

  const hz = normalizedToCutoffHz(cutoffHzToNormalized(1800));
  assert.ok(Math.abs(hz - 1800) <= 5);

  const bpm = normalizedToBpm(bpmToNormalized(124));
  assert.equal(bpm, 124);

  const q = normalizedToFilterQ(filterQToNormalized(4.5));
  assert.ok(Math.abs(q - 4.5) <= 0.05);
});
