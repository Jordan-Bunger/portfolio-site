/**
 * Pure-JS Related-Topics Hypergraph Navigation Engine (P9.1)
 * (Zero DOM / Three.js dependencies — 100% Node unit-testable)
 *
 * Connects prerequisites, siblings, applied topics, and mathematical /structures
 * foundations into clickable 3D jump portals on every DataAIGroupScene and
 * DataAITopicScene, and supplies contextual Next Trails recommendations.
 */

import {
  DATA_AI_GROUPS,
  getAllDataAITopics,
  getCanonicalDataAIPath,
  getDataAIGroupById,
  getDataAITopicById,
} from './manifest.js';

export const RELATION_STYLES = Object.freeze({
  prerequisite: {
    id: 'prerequisite',
    label: 'Prerequisite',
    accent: '#38bdf8',
    glyph: '↙',
  },
  sibling: {
    id: 'sibling',
    label: 'Sibling',
    accent: '#a78bfa',
    glyph: '↔',
  },
  applied: {
    id: 'applied',
    label: 'Applied Next',
    accent: '#34d399',
    glyph: '↗',
  },
  structure: {
    id: 'structure',
    label: 'Math Foundation',
    accent: '#fbbf24',
    glyph: '⬡',
  },
});

/**
 * Builds explicit semantic hyperedges over all 84 Data & AI topics:
 * - 14 Group hyperedges
 * - 3 Wave hyperedges
 * - Cross-cutting Prerequisite / Applied competency hyperedges
 */
export function buildDataAITopicHyperedges() {
  const edges = [];

  for (const g of DATA_AI_GROUPS) {
    edges.push({
      id: `group:${g.id}`,
      kind: 'group',
      label: g.fallbackTitle,
      accent: g.accent,
      members: g.topics.map((t) => `${t.groupId}/${t.id}`),
    });
  }

  for (const wave of [1, 2, 3]) {
    const members = getAllDataAITopics()
      .filter((t) => t.wave === wave)
      .map((t) => `${t.groupId}/${t.id}`);
    edges.push({
      id: `wave:${wave}`,
      kind: 'wave',
      label: `Wave ${wave}`,
      accent: wave === 1 ? '#22d3ee' : wave === 2 ? '#a78bfa' : '#f472b6',
      members,
    });
  }

  // Flagship cross-wave Senior Engineer competency trail
  edges.push({
    id: 'trail:senior-flagship-spine',
    kind: 'competency',
    label: 'Senior Data & AI Flagship Spine',
    accent: '#38bdf8',
    members: [
      'sql-query-internals/joins-execution-plans',
      'transformers-attention/scaled-dot-product-attention',
      'retrieval-rag/hybrid-rag-pipeline',
    ],
  });

  return edges;
}

/**
 * Returns prioritized clickable 3D jump portals for a DataAITopicScene:
 * Prerequisite, Sibling, Applied topics + Math Foundation /structures portals.
 */
export function getRelatedPortalsForTopic(groupId, topicId, { maxPortals = 6 } = {}) {
  const topic = getDataAITopicById(groupId, topicId);
  if (!topic) return [];

  const seen = new Set([`${topic.groupId}/${topic.id}`]);
  const portals = [];

  const pushTopicRef = (refKey, relation) => {
    if (!refKey || seen.has(refKey)) return;
    const target = getDataAITopicById(refKey);
    if (!target) return;
    seen.add(refKey);
    const style = RELATION_STYLES[relation] || RELATION_STYLES.sibling;
    portals.push({
      id: `${relation}:${target.groupId}/${target.id}`,
      relation,
      relationLabel: style.label,
      glyph: style.glyph,
      accent: style.accent,
      title: target.fallbackTitle,
      groupId: target.groupId,
      topicId: target.id,
      wave: target.wave,
      status: target.status,
      primaryTier: target.primaryTier,
      query: getCanonicalDataAIPath(target.groupId, target.id),
      isStructureLink: false,
    });
  };

  for (const k of topic.related.prerequisites) pushTopicRef(k, 'prerequisite');
  for (const k of topic.related.applied) pushTopicRef(k, 'applied');
  for (const k of topic.related.siblings) pushTopicRef(k, 'sibling');

  // Sort live targets ahead of upcoming Wave beacons within each relation bucket,
  // while keeping at least one prerequisite / applied portal visible when present.
  portals.sort((a, b) => {
    const liveDelta = (b.status === 'live' ? 1 : 0) - (a.status === 'live' ? 1 : 0);
    if (liveDelta !== 0) return liveDelta;
    const order = { prerequisite: 0, applied: 1, sibling: 2 };
    return (order[a.relation] ?? 9) - (order[b.relation] ?? 9);
  });

  const sliced = portals.slice(0, Math.max(1, maxPortals - Math.min(2, topic.structureLinks.length)));

  // Append mathematical /structures foundation portals
  for (const link of topic.structureLinks.slice(0, 2)) {
    if (!link?.structureId) continue;
    const q = link.presetId
      ? `/structures?type=${encodeURIComponent(link.structureId)}&preset=${encodeURIComponent(link.presetId)}`
      : `/structures?type=${encodeURIComponent(link.structureId)}`;
    sliced.push({
      id: `structure:${link.structureId}`,
      relation: 'structure',
      relationLabel: RELATION_STYLES.structure.label,
      glyph: RELATION_STYLES.structure.glyph,
      accent: RELATION_STYLES.structure.accent,
      title: link.label || link.structureId,
      groupId: null,
      topicId: null,
      wave: 0,
      status: 'live',
      primaryTier: 'basic',
      query: q,
      isStructureLink: true,
    });
  }

  return sliced.slice(0, maxPortals);
}

/**
 * Returns clickable 3D neighbor-group jump portals for a DataAIGroupScene.
 */
export function getRelatedPortalsForGroup(groupId, { maxPortals = 5 } = {}) {
  const group = getDataAIGroupById(groupId);
  if (!group) return [];

  const seen = new Set([group.id]);
  const out = [];

  const pushGroup = (targetId, relation) => {
    if (!targetId || seen.has(targetId)) return;
    const target = getDataAIGroupById(targetId);
    if (!target) return;
    seen.add(targetId);
    const style = RELATION_STYLES[relation] || RELATION_STYLES.sibling;
    out.push({
      id: `${relation}:${target.id}`,
      relation,
      relationLabel: style.label,
      glyph: style.glyph,
      accent: target.accent || style.accent,
      title: target.fallbackTitle,
      groupId: target.id,
      wave: target.wave,
      status: target.status,
      liveCount: target.liveCount,
      totalCount: target.totalCount,
      query: getCanonicalDataAIPath(target.id),
    });
  };

  for (const id of group.relatedGroups.prerequisites) pushGroup(id, 'prerequisite');
  for (const id of group.relatedGroups.applied) pushGroup(id, 'applied');
  for (const id of group.relatedGroups.siblings) pushGroup(id, 'sibling');

  out.sort((a, b) => (b.liveCount > 0 ? 1 : 0) - (a.liveCount > 0 ? 1 : 0));
  return out.slice(0, maxPortals);
}

/**
 * Ranks contextual "Next Trails" Data & AI topics for PPR integration & HUD cards.
 */
export function rankNextDataAITopics({
  groupId = null,
  topicId = null,
  masteredKeys = [],
  topK = 3,
} = {}) {
  const mastered = new Set(masteredKeys);
  const currentKey = groupId && topicId ? `${groupId}/${topicId}` : null;
  const directPortals = currentKey
    ? getRelatedPortalsForTopic(groupId, topicId, { maxPortals: 8 }).filter((p) => !p.isStructureLink)
    : [];

  const candidates = new Map();
  for (const p of directPortals) {
    const key = `${p.groupId}/${p.topicId}`;
    const baseScore =
      (p.status === 'live' ? 1.0 : 0.25) +
      (p.relation === 'applied' ? 0.32 : p.relation === 'prerequisite' ? 0.22 : 0.18) +
      (mastered.has(key) ? -0.18 : 0.14);
    candidates.set(key, {
      ...p,
      score: Number(baseScore.toFixed(4)),
    });
  }

  // Always consider live flagship topics not yet mastered
  for (const t of getAllDataAITopics()) {
    const key = `${t.groupId}/${t.id}`;
    if (key === currentKey || t.status !== 'live') continue;
    if (!candidates.has(key)) {
      const sameGroupBoost = t.groupId === groupId ? 0.28 : 0;
      const score = 0.72 + sameGroupBoost + (mastered.has(key) ? -0.15 : 0.16);
      candidates.set(key, {
        id: `live:${key}`,
        relation: t.groupId === groupId ? 'sibling' : 'applied',
        relationLabel: t.groupId === groupId ? 'Same Group' : 'Live Flagship',
        glyph: '✦',
        accent: t.accent,
        title: t.fallbackTitle,
        groupId: t.groupId,
        topicId: t.id,
        wave: t.wave,
        status: t.status,
        primaryTier: t.primaryTier,
        query: getCanonicalDataAIPath(t.groupId, t.id),
        isStructureLink: false,
        score: Number(score.toFixed(4)),
      });
    }
  }

  return [...candidates.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
