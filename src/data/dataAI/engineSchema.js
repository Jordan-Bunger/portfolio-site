/**
 * Pure-JS Data & AI Topic Engine Schema Validator & Canonical Soundproof IR Bridge (P9.1)
 * (Zero DOM / Three.js / Web Audio dependencies — 100% Node unit-testable)
 *
 * Guarantees every Wave 0–3 topic module satisfies:
 *  - All 3 difficulty tiers (basic, intermediate, advanced)
 *  - Deterministic step simulator with synchronized code lines, 3D visual state, & audio events
 *  - Optional P9.5+ sandbox descriptor (duckdb | pyodide) ready for lazy WASM execution
 *  - Canonical Soundproof IR projection (`buildDataAISoundproofSpec`) for SoundProofScene Loom
 */

import { normalizeSoundproofSpec } from '../../math/structureRegistry.js';
import { DATA_AI_TIERS } from './manifest.js';

export const DATA_AI_TOPIC_SCHEMA = 'jordanbunger.info/data-ai-topic/v1';

/**
 * Validates a loaded topic module definition & returns `{ valid, errors }`.
 */
export function validateDataAITopicModule(topic) {
  const errors = [];
  if (!topic || typeof topic !== 'object') {
    return { valid: false, errors: ['Topic module must be an object.'] };
  }
  if (!topic.id || !topic.groupId) {
    errors.push('Missing id or groupId.');
  }
  if (typeof topic.simulate !== 'function') {
    errors.push(`Topic ${topic.id}: missing pure-JS simulate(params, tier) function.`);
  }
  if (!Array.isArray(topic.params) || topic.params.length === 0) {
    errors.push(`Topic ${topic.id}: must declare at least 1 interactive parameter.`);
  } else {
    for (const p of topic.params) {
      if (!['enum', 'range'].includes(p.kind)) {
        errors.push(`Topic ${topic.id}: param '${p.id}' requires kind 'enum' or 'range' (got '${p.kind}').`);
      } else if (p.kind === 'enum' && (!Array.isArray(p.options) || p.options.length < 2)) {
        errors.push(`Topic ${topic.id}: enum param '${p.id}' requires >= 2 options.`);
      }
    }
  }
  if (!topic.tiers || typeof topic.tiers !== 'object') {
    errors.push(`Topic ${topic.id}: missing tiers dictionary.`);
  } else {
    for (const tier of DATA_AI_TIERS) {
      const td = topic.tiers[tier];
      if (!td) {
        errors.push(`Topic ${topic.id}: missing tier '${tier}'.`);
        continue;
      }
      if (!td.summary || !Array.isArray(td.codeLines) || td.codeLines.length < 3) {
        errors.push(`Topic ${topic.id} [${tier}]: requires summary and >= 3 codeLines.`);
      }
      if (!td.challenge || !td.challenge.type || !td.challenge.prompt) {
        errors.push(`Topic ${topic.id} [${tier}]: missing Predict/Fix challenge.`);
      } else if (td.challenge.type === 'predict') {
        const choiceIds = (td.challenge.choices || []).map((c) => c.id);
        if (!td.challenge.correctChoiceId || !choiceIds.includes(td.challenge.correctChoiceId)) {
          errors.push(`Topic ${topic.id} [${tier}]: predict challenge requires valid correctChoiceId.`);
        }
      }
    }
  }
  if (!topic.architecture || !Array.isArray(topic.architecture.nodes) || topic.architecture.nodes.length < 3) {
    errors.push(`Topic ${topic.id}: missing 3D architecture blueprint nodes.`);
  } else {
    const nodeIds = new Set(topic.architecture.nodes.map((n) => n.id));
    for (const edge of topic.architecture.edges || []) {
      if (!Array.isArray(edge) || edge.length !== 2 || !nodeIds.has(edge[0]) || !nodeIds.has(edge[1])) {
        errors.push(`Topic ${topic.id}: architecture.edges must be [fromId, toId] tuples referencing valid node ids.`);
      }
    }
  }
  if (topic.sandbox) {
    if (!['duckdb', 'pyodide'].includes(topic.sandbox.runtime)) {
      errors.push(`Topic ${topic.id}: sandbox.runtime must be 'duckdb' or 'pyodide'.`);
    }
    if (typeof topic.sandbox.runnableCode !== 'string' || !topic.sandbox.runnableCode.trim()) {
      errors.push(`Topic ${topic.id}: sandbox requires runnableCode.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Returns default parameter values map from a topic's parameter schema.
 */
export function getDefaultTopicParams(topic, tier = 'basic') {
  const out = {};
  if (!topic || !Array.isArray(topic.params)) return out;
  for (const p of topic.params) {
    const tierDefault = p.tierDefaults?.[tier];
    out[p.id] = tierDefault !== undefined ? tierDefault : p.default;
  }
  return out;
}

/**
 * Projects any Data & AI topic's deterministic execution trace into a valid
 * Canonical Soundproof IR (`normalizeSoundproofSpec`) for `SoundProofScene.js`
 * Acoustic Loom playback and 90° time–pitch transposition (`M ↔ Mᵀ`).
 */
export function buildDataAISoundproofSpec(topic, simResult, { tier = 'basic', titleOverride = null } = {}) {
  const steps = Array.isArray(simResult?.steps) ? simResult.steps : [];
  const channelLabels =
    Array.isArray(simResult?.audioChannels) && simResult.audioChannels.length > 0
      ? simResult.audioChannels
      : ['Input', 'Transform', 'Index / Attn', 'Fuse / Join', 'Emit'];

  const numChannels = Math.max(3, Math.min(8, channelLabels.length));
  const incidenceMatrix = [];
  const normalizedSteps = [];

  for (let i = 0; i < Math.max(1, steps.length); i += 1) {
    const step = steps[i] || { label: `Step ${i + 1}`, activeChannels: [0], intensity: 0.7 };
    const row = new Array(numChannels).fill(0);
    const active = Array.isArray(step.activeChannels) && step.activeChannels.length > 0
      ? step.activeChannels
      : [i % numChannels];

    const weights = [];
    const ratios = [];
    const channels = [];

    for (const chRaw of active) {
      const ch = Math.max(0, Math.min(numChannels - 1, Math.round(Number(chRaw) || 0)));
      if (!channels.includes(ch)) {
        channels.push(ch);
        row[ch] = 1;
        const w = Math.max(0.25, Math.min(1.0, Number(step.intensity ?? 0.78)));
        weights.push(Number(w.toFixed(3)));
        ratios.push(Number((1 + (ch + 1) / (numChannels + 2)).toFixed(4)));
      }
    }

    incidenceMatrix.push(row);
    normalizedSteps.push({
      label: step.label || `Step ${i + 1}`,
      channels,
      weights,
      ratios,
      durationMult: Math.max(0.55, Math.min(1.8, Number(step.durationMult ?? 1.0))),
    });
  }

  return normalizeSoundproofSpec({
    pluginId: `data-ai:${topic?.groupId || 'hub'}`,
    instanceId: `${topic?.groupId || 'data-ai'}-${topic?.id || 'topic'}-${tier}`,
    title: titleOverride || `${topic?.fallbackTitle || topic?.title || 'Data & AI Trace'} (${tier})`,
    subtitle: `Execution Trace · ${normalizedSteps.length} steps × ${numChannels} channels`,
    channelLabels: channelLabels.slice(0, numChannels),
    stepLabels: normalizedSteps.map((s) => s.label),
    incidenceMatrix,
    steps: normalizedSteps,
    transposeSupported: true,
    accent: topic?.accent || '#38bdf8',
  });
}

/**
 * Evaluates a user's answer to a topic tier's Predict-the-Output or Fix-the-Pipeline challenge.
 */
export function evaluateTopicChallenge(challenge, { choiceId = null, params = null, simResult = null } = {}) {
  if (!challenge) return { correct: false, feedback: '' };

  if (challenge.type === 'predict') {
    const correct = String(choiceId) === String(challenge.correctChoiceId);
    return {
      correct,
      feedback: correct ? challenge.successFeedback : challenge.hintFeedback,
    };
  }

  if (challenge.type === 'fix' && typeof challenge.check === 'function') {
    const ok = Boolean(challenge.check(params || {}, simResult || {}));
    return {
      correct: ok,
      feedback: ok ? challenge.successFeedback : challenge.hintFeedback,
    };
  }

  return { correct: false, feedback: challenge.hintFeedback || '' };
}
