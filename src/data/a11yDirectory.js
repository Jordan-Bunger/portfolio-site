/**
 * Pure-JS Comprehensive Accessibility Portal Directory & 7-Stop Spoken Tour (P10.6)
 *
 * Dynamically pulls all 14 Data & AI domain groups and all 25 Structure hubs from
 * their canonical registries so A11yMenu, keyboard jump lists, and automated CI
 * drift guards never drift out of sync with live scenes.
 */

import { DATA_AI_GROUPS } from './dataAI/manifest.js';
import { structureRegistry } from '../math/structures/index.js';

export const CORE_PORTALS = Object.freeze([
  { sceneName: 'Home', labelKey: 'crumb.home', fallback: 'Home', query: '', glyph: '△', accent: '#38bdf8' },
  { sceneName: 'About', labelKey: 'crumb.about', fallback: 'About (GeoJSON Globe)', query: '?scene=about', glyph: '🌍', accent: '#ec4899' },
  { sceneName: 'Contact', labelKey: 'crumb.contact', fallback: 'Contact (Signal Beacon)', query: '?scene=contact', glyph: '📡', accent: '#818cf8' },
  { sceneName: 'Visitors', labelKey: 'crumb.visitors', fallback: 'Visitors (21-Scene Stream)', query: '?scene=visitors', glyph: '⬡', accent: '#22d3ee' },
  { sceneName: 'VisitorsArch', labelKey: 'crumb.visitorsArch', fallback: '3D Architecture (9V·6E)', query: '?scene=visitors&arch=1', glyph: '⬢', accent: '#34d399' },
  { sceneName: 'Games', labelKey: 'crumb.games', fallback: 'Games Hub', query: '/games', glyph: '◆', accent: '#34d399' },
  { sceneName: 'PuzzleHub', labelKey: 'crumb.puzzleHub', fallback: 'Puzzle Hub', query: '/games/puzzles', glyph: '❖', accent: '#22d3ee' },
  { sceneName: 'SilicateUnderfluid', labelKey: 'crumb.silicateUnderfluid', fallback: 'Silicate // Underfluid (Action RPG)', query: '/games/silicate-underfluid', glyph: '✧', accent: '#22d3ee' },
  { sceneName: 'Arcade', labelKey: 'crumb.arcade', fallback: 'Math & CS Arcade + Daily Gauntlet', query: '/games/dfa-builder', glyph: '⚡', accent: '#38bdf8' },
  { sceneName: 'AchievementsHall', labelKey: 'crumb.achievementsHall', fallback: 'Hall of Achievements', query: '/achievements', glyph: '🏛', accent: '#fbbf24' },
]);

export const WORKBENCH_PORTALS = Object.freeze([
  { sceneName: 'Hypergraphs', labelKey: 'crumb.hypergraphs', fallback: 'Hypergraphs', query: '?scene=hypergraphs', glyph: '◉', accent: '#ff2a5f' },
  { sceneName: 'SoundProof', labelKey: 'crumb.soundProof', fallback: 'Sound Proof', query: '?scene=soundproof', glyph: '♪', accent: '#00b4ff' },
  { sceneName: 'HypergraphOps', labelKey: 'crumb.ops', fallback: 'Operations', query: '?scene=ops', glyph: '⊕', accent: '#34d399' },
  { sceneName: 'RelationCube', labelKey: 'crumb.relationCube', fallback: 'Relation Cube', query: '?scene=cube', glyph: '⊞', accent: '#00b4ff' },
  { sceneName: 'PropertyGallery', labelKey: 'crumb.propertyGallery', fallback: 'Property Grid', query: '?scene=gallery', glyph: '▦', accent: '#38bdf8' },
  { sceneName: 'Conjectures', labelKey: 'crumb.conjectures', fallback: 'Conjectures', query: '?scene=conjectures', glyph: '⌖', accent: '#fbbf24' },
  { sceneName: 'VisualProofs', labelKey: 'crumb.visualProofs', fallback: 'Visual Proofs', query: '?scene=proofs', glyph: '⊤', accent: '#c084fc' },
  { sceneName: 'Favorites', labelKey: 'crumb.favorites', fallback: 'Favorites Vault', query: '?scene=favorites', glyph: '★', accent: '#fbbf24' },
]);

export const PLATFORM_PORTALS = Object.freeze([
  { sceneName: 'SiteAtlas', labelKey: 'crumb.siteAtlas', fallback: 'Site Atlas', query: '?scene=atlas', glyph: '?', accent: '#38bdf8' },
  { sceneName: 'History', labelKey: 'crumb.history', fallback: 'History (Branching DAG)', query: '?scene=history', glyph: '⇄', accent: '#a78bfa' },
]);

export function buildDataAIPortals() {
  const portals = [
    {
      sceneName: 'DataAIHub',
      labelKey: 'crumb.dataAI',
      fallback: 'Data & AI Hub (84 Labs)',
      query: '/data-ai',
      glyph: '✦',
      accent: '#e879f9',
    },
    {
      sceneName: 'DataAITopic',
      labelKey: 'crumb.dataAITopic',
      fallback: 'Featured Lab: SQL Joins',
      query: '/data-ai/sql-query-internals/joins-execution-plans',
      glyph: '⚡',
      accent: '#22d3ee',
    },
  ];
  for (const g of DATA_AI_GROUPS) {
    portals.push({
      sceneName: 'DataAIGroup',
      groupId: g.id,
      labelKey: null,
      fallback: g.fallbackTitle || g.shortTitle || g.title || g.id,
      query: `/data-ai/${g.id}`,
      glyph: '◈',
      accent: g.accent || '#e879f9',
    });
  }
  return portals;
}

export function buildStructurePortals() {
  const portals = [
    {
      sceneName: 'Structures',
      labelKey: 'crumb.structures',
      fallback: 'Structures Constellation (25 Hubs)',
      query: '/structures',
      glyph: '⬡',
      accent: '#38bdf8',
    },
  ];
  for (const plugin of structureRegistry.list()) {
    portals.push({
      sceneName: 'StructureTypeHub',
      structureId: plugin.id,
      labelKey: null,
      fallback: plugin.shortName || plugin.name || plugin.id,
      query: `/structures/${encodeURIComponent(plugin.id)}`,
      glyph: '◇',
      accent: plugin.accent || '#38bdf8',
    });
  }
  return portals;
}

export function getGroupedA11yDirectory() {
  const dataAIPortals = buildDataAIPortals();
  const structurePortals = buildStructurePortals();
  return [
    { id: 'core', label: 'Core Portals', defaultOpen: true, items: CORE_PORTALS },
    { id: 'data-ai', label: `Data & AI (${DATA_AI_GROUPS.length} Groups)`, defaultOpen: false, items: dataAIPortals },
    { id: 'structures', label: `3D Structures (${structurePortals.length - 1} Hubs)`, defaultOpen: false, items: structurePortals },
    { id: 'workbench', label: 'Hypergraph Workbench', defaultOpen: false, items: WORKBENCH_PORTALS },
    { id: 'platform', label: 'Platform & Guides', defaultOpen: true, items: PLATFORM_PORTALS },
  ];
}

export const SEMANTIC_PORTALS = Object.freeze([
  ...CORE_PORTALS,
  ...buildDataAIPortals(),
  ...buildStructurePortals(),
  ...WORKBENCH_PORTALS,
  ...PLATFORM_PORTALS,
]);

/**
 * Upgraded 7-stop full-site Spoken Accessibility Guide Tour (P10.6)
 * covering every flagship surface of the portfolio.
 */
export const SPOKEN_FULL_SITE_TOUR = Object.freeze({
  id: 'spoken-full',
  label: 'Full-Site Spoken Guide (7 Stops)',
  shortLabel: 'Spoken Guide',
  accent: '#38bdf8',
  description: '7-stop accessible narration across Home, About Globe, Data & AI, Structures, Visitors 9V·6E, Games, and Hall of Achievements.',
  stops: [
    {
      query: '',
      caption: '1/7 · Welcome to Jordan Bunger’s interactive 3D portfolio. On Home, the Profile and Projects hyperedges are separated cleanly in 3D space with bespoke miniatures and a recursive Droste self-portal.',
    },
    {
      query: '?scene=about',
      caption: '2/7 · About features an interactive 3D GeoJSON career globe with great-circle journey arcs across Bellingham, Bozeman, Berlin, Pittsburgh, Seattle, and the Bay Area.',
    },
    {
      query: '/data-ai',
      caption: '3/7 · The 3D Data and AI Encyclopedia spans 14 domain groups and 84 interactive step-through labs with 3D architecture blueprints and opt-in in-browser DuckDB and Pyodide execution.',
    },
    {
      query: '/structures',
      caption: '4/7 · The Unified 3D Data Structures Suite brings together 25 mathematical and computer-science audiovisualization hubs, cross-structure operations, and Canonical Soundproofs.',
    },
    {
      query: '?scene=visitors&arch=1',
      caption: '5/7 · Visitors showcases the full-site 21-scene live clickstream pipeline and 9-node, 6-hyperedge 3D architecture uniting Confluent Kafka, Cloud Run, Firestore, BigQuery, and the Gemini analyst.',
    },
    {
      query: '/games',
      caption: '6/7 · The 3D Games Hub connects playable interactive projects, including the 12-stage 3D Hypergraph Reconstruction Puzzle Constellation.',
    },
    {
      query: '/achievements',
      caption: '7/7 · Finally, the Circular 3D Hall of Achievements displays all 50 portfolio milestones across 6 galleries — click any trophy or beacon to teleport straight to its unlock scene.',
    },
  ],
});
