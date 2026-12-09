/**
 * Pure-JS Hypergraphical Site Hierarchy & Hyperedge Membership Resolver (P5.1)
 *
 * Complements linear session history (`HistoryScene`) and the 3D `GlobalNavDock`
 * by resolving:
 *   1. Semantic taxonomy path (e.g. Home › Projects › Games › Puzzle Hub)
 *   2. Active overlapping `NAV_HYPEREDGES` memberships + peer destinations
 *   3. Optional contextual leaf labels (active hypergraph, proof, conjecture, arch view)
 */

import {
  NAV_HYPEREDGES,
  NAV_NODES,
  resolveCurrentNavNodeId,
} from './navigationHypergraph.js';

const NAV_NODE_BY_ID = new Map(NAV_NODES.map((node) => [node.id, node]));

export const HIERARCHY_NODES = Object.freeze({
  home: { id: 'home', labelKey: 'crumb.home', fallbackLabel: 'Home', query: '' },
  projects: {
    id: 'projects',
    labelKey: 'crumb.projects',
    fallbackLabel: 'Projects',
    query: '?scene=atlas',
    isCluster: true,
  },
  profile: {
    id: 'profile',
    labelKey: 'crumb.profile',
    fallbackLabel: 'Profile',
    query: '?scene=about',
    isCluster: true,
  },
  about: { id: 'about', labelKey: 'crumb.about', fallbackLabel: 'About', query: '?scene=about' },
  contact: {
    id: 'contact',
    labelKey: 'crumb.contact',
    fallbackLabel: 'Contact',
    query: '?scene=contact',
  },
  visitors: {
    id: 'visitors',
    labelKey: 'crumb.visitors',
    fallbackLabel: 'Visitors',
    query: '?scene=visitors',
  },
  games: { id: 'games', labelKey: 'crumb.games', fallbackLabel: 'Games', query: '/games' },
  puzzleHub: {
    id: 'puzzleHub',
    labelKey: 'crumb.puzzleHub',
    fallbackLabel: 'Puzzle Hub',
    query: '/games/puzzles',
  },
  arcade: {
    id: 'arcade',
    labelKey: 'crumb.arcade',
    fallbackLabel: 'Math & CS Arcade',
    query: '/games/dfa-builder',
  },
  silicateUnderfluid: {
    id: 'silicateUnderfluid',
    labelKey: 'crumb.silicateUnderfluid',
    fallbackLabel: 'Silicate // Underfluid',
    query: '/games/silicate-underfluid',
  },
  structures: {
    id: 'structures',
    labelKey: 'crumb.structures',
    fallbackLabel: 'Structures',
    query: '/structures',
  },
  structureTypeHub: {
    id: 'structureTypeHub',
    labelKey: 'crumb.structureTypeHub',
    fallbackLabel: 'Type Hub',
    query: '/structures/hypergraph',
  },
  dataAI: {
    id: 'dataAI',
    labelKey: 'crumb.dataAI',
    fallbackLabel: 'Data & AI',
    query: '/data-ai',
  },
  dataAIGroup: {
    id: 'dataAIGroup',
    labelKey: 'crumb.dataAIGroup',
    fallbackLabel: 'Topic Group',
    query: '/data-ai/sql-query-internals',
  },
  dataAITopic: {
    id: 'dataAITopic',
    labelKey: 'crumb.dataAITopic',
    fallbackLabel: 'Topic Lab',
    query: '/data-ai/sql-query-internals/joins-execution-plans',
  },
  hypergraphs: {
    id: 'hypergraphs',
    labelKey: 'crumb.hypergraphs',
    fallbackLabel: 'Hypergraphs',
    query: '?scene=hypergraphs',
  },
  soundProof: {
    id: 'soundProof',
    labelKey: 'crumb.soundProof',
    fallbackLabel: 'Sound Proof',
    query: '?scene=soundproof',
  },
  ops: {
    id: 'ops',
    labelKey: 'crumb.ops',
    fallbackLabel: 'Operations',
    query: '?scene=ops',
  },
  favorites: {
    id: 'favorites',
    labelKey: 'crumb.favorites',
    fallbackLabel: 'Favorites',
    query: '?scene=favorites',
  },
  relationCube: {
    id: 'relationCube',
    labelKey: 'crumb.relationCube',
    fallbackLabel: 'Relation Cube',
    query: '?scene=cube',
  },
  propertyGallery: {
    id: 'propertyGallery',
    labelKey: 'crumb.propertyGallery',
    fallbackLabel: 'Property Grid',
    query: '?scene=gallery',
  },
  conjectures: {
    id: 'conjectures',
    labelKey: 'crumb.conjectures',
    fallbackLabel: 'Conjectures',
    query: '?scene=conjectures',
  },
  visualProofs: {
    id: 'visualProofs',
    labelKey: 'crumb.visualProofs',
    fallbackLabel: 'Visual Proofs',
    query: '?scene=proofs',
  },
  history: {
    id: 'history',
    labelKey: 'crumb.history',
    fallbackLabel: 'History',
    query: '?scene=history',
  },
  siteAtlas: {
    id: 'siteAtlas',
    labelKey: 'crumb.siteAtlas',
    fallbackLabel: 'Site Atlas',
    query: '?scene=atlas',
  },
  achievementsHall: {
    id: 'achievementsHall',
    labelKey: 'crumb.achievementsHall',
    fallbackLabel: 'Hall of Achievements',
    query: '/achievements',
  },
});

export const SCENE_HIERARCHY_CHAINS = Object.freeze({
  Home: ['home'],
  About: ['home', 'profile', 'about'],
  Contact: ['home', 'profile', 'contact'],
  Visitors: ['home', 'projects', 'visitors'],
  Games: ['home', 'projects', 'games'],
  PuzzleHub: ['home', 'projects', 'games', 'puzzleHub'],
  Arcade: ['home', 'projects', 'games', 'arcade'],
  SilicateUnderfluid: ['home', 'projects', 'games', 'silicateUnderfluid'],
  DataAIHub: ['home', 'projects', 'dataAI'],
  DataAIGroup: ['home', 'projects', 'dataAI', 'dataAIGroup'],
  DataAITopic: ['home', 'projects', 'dataAI', 'dataAIGroup', 'dataAITopic'],
  Structures: ['home', 'projects', 'structures'],
  StructureTypeHub: ['home', 'projects', 'structures', 'structureTypeHub'],
  Hypergraphs: ['home', 'projects', 'structures', 'hypergraphs'],
  SoundProof: ['home', 'projects', 'structures', 'hypergraphs', 'soundProof'],
  HypergraphOps: ['home', 'projects', 'structures', 'hypergraphs', 'ops'],
  Favorites: ['home', 'projects', 'structures', 'hypergraphs', 'favorites'],
  RelationCube: ['home', 'projects', 'structures', 'hypergraphs', 'relationCube'],
  PropertyGallery: ['home', 'projects', 'structures', 'hypergraphs', 'propertyGallery'],
  Conjectures: ['home', 'projects', 'structures', 'hypergraphs', 'conjectures'],
  VisualProofs: ['home', 'projects', 'structures', 'hypergraphs', 'visualProofs'],
  History: ['home', 'history'],
  SiteAtlas: ['home', 'siteAtlas'],
  AchievementsHall: ['home', 'achievementsHall'],
});

export const HYPEREDGE_STYLE_META = Object.freeze({
  'trail-duality': { glyph: '⊤', accent: '#00b4ff' },
  'trail-extremal': { glyph: '△', accent: '#fbbf24' },
  'trail-systems': { glyph: '⬡', accent: '#22d3ee' },
  'trail-topology': { glyph: '◈', accent: '#c084fc' },
  'trail-algebra': { glyph: '⊕', accent: '#34d399' },
  'trail-acoustics': { glyph: '♪', accent: '#fb7185' },
  'trail-games': { glyph: '◆', accent: '#34d399' },
  'trail-data-ai': { glyph: '✦', accent: '#e879f9' },
  'trail-overview': { glyph: '✦', accent: '#38bdf8' },
});

/**
 * Resolves all active NAV_HYPEREDGES containing the current scene/snapshot node,
 * along with clickable peer destinations inside each hyperedge.
 */
export function getActiveHyperedgesForScene(sceneName = 'Home', snapshot = null) {
  const navNodeId = resolveCurrentNavNodeId(sceneName, snapshot);
  const activeEdges = [];

  for (const edge of NAV_HYPEREDGES) {
    if (!edge.members.includes(navNodeId)) continue;
    const style = HYPEREDGE_STYLE_META[edge.id] || { glyph: '∈', accent: '#38bdf8' };
    const peers = edge.members
      .filter((memberId) => memberId !== navNodeId)
      .map((memberId) => NAV_NODE_BY_ID.get(memberId))
      .filter(Boolean)
      .map((node) => ({
        id: node.id,
        sceneName: node.sceneName,
        title: node.title,
        query: node.query,
        accent: node.accent,
      }));

    activeEdges.push({
      id: edge.id,
      name: edge.name,
      labelKey: `trail.${edge.id}`,
      glyph: style.glyph,
      accent: style.accent,
      memberCount: edge.members.length,
      peers,
    });
  }

  return activeEdges;
}

/**
 * Builds the complete breadcrumb trail + hyperedge memberships for any scene & snapshot.
 */
export function resolveBreadcrumbState(sceneName = 'Home', snapshot = null) {
  const chainKeys = SCENE_HIERARCHY_CHAINS[sceneName] || ['home'];
  const path = chainKeys.map((key, idx) => {
    const node = HIERARCHY_NODES[key] || HIERARCHY_NODES.home;
    return {
      ...node,
      isCurrent: idx === chainKeys.length - 1,
    };
  });

  // Append an optional contextual leaf crumb when viewing a specific sub-state
  let subLabel = '';
  let subLabelKey = '';
  if (sceneName === 'Visitors' && snapshot?.archOpen) {
    subLabel = '3D Architecture';
    subLabelKey = 'crumb.visitorsArch';
  } else if (sceneName === 'About' && snapshot?.stopLabel) {
    subLabel = String(snapshot.stopLabel);
  } else if (sceneName === 'Structures' && snapshot?.name) {
    subLabel = String(snapshot.name);
  } else if (sceneName === 'Hypergraphs' && snapshot?.name) {
    subLabel = String(snapshot.name);
  } else if (sceneName === 'VisualProofs' && snapshot?.proofId) {
    subLabel = String(snapshot.proofId);
  } else if (sceneName === 'Conjectures' && snapshot?.conjectureId) {
    subLabel = String(snapshot.conjectureId);
  } else if (sceneName === 'DataAIGroup' && snapshot?.groupId) {
    subLabel = String(snapshot.groupId);
  } else if (sceneName === 'DataAITopic' && snapshot?.topicId) {
    subLabel = `${snapshot.topicId} (${snapshot.tier || 'basic'})`;
  }

  if (subLabel) {
    path[path.length - 1] = { ...path[path.length - 1], isCurrent: false };
    path.push({
      id: `${sceneName.toLowerCase()}-sub`,
      labelKey: subLabelKey,
      fallbackLabel: subLabel,
      query: null,
      isSubState: true,
      isCurrent: true,
    });
  }

  const navNodeId = resolveCurrentNavNodeId(sceneName, snapshot);
  const hyperedges = getActiveHyperedgesForScene(sceneName, snapshot);

  return {
    sceneName,
    navNodeId,
    path,
    hyperedges,
  };
}
