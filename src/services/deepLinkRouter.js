/**
 * 1:1 Canonical URL Deep-Link Router & Serializer
 *
 * Supports both clean SPA pathnames (`/games`, `/games/puzzles`) and canonical
 * query-string deep links (`/?scene=...`) via `history.replaceState` without
 * polluting browser Back history (preserving GlobalNavDock as the spatial router).
 *
 * Examples:
 *   Home:              /
 *   Structures Suite:  /structures?type=hypergraph&preset=e3-03
 *   Games Hub:         /games
 *   Puzzle Hub:        /games/puzzles
 *   Puzzle Stage:      /?scene=hypergraphs&mode=puzzle&stage=e3-03
 *   Encyclopedia:      /?scene=hypergraphs&word=110|011&witness=tau&dual=1
 *   Property Gallery:  /?gallery=non-helly&overlay=tertiary
 *   Boolean Sieve:     /?scene=gallery&query=Helly+AND+NOT+Linear&overlay=kinship
 *   Bounded n=4 Slice: /?scene=gallery&slice=n4-non-konig
 *   Conjectures Lab:   /?scene=conjectures&conjecture=frankl&preset=bench-fano
 *   Visual Proofs:     /?scene=proofs&proof=berge-gilmore&step=2
 */

import {
  createHypergraphRecord,
  getHypergraphById,
  normalizeBinaryMatrix,
} from '../math/hypergraphs.js';
import { CONJECTURE_BENCHMARKS, getBenchmarkById } from '../math/conjectures.js';

const PRESET_SHORT_ALIASES = {
  fano: 'bench-fano',
  k43: 'bench-k43',
  pasch: 'bench-pasch',
  wheel: 'bench-helly-unbalanced',
  frankl: 'bench-frankl-cube',
  twin: 'bench-k43-plus',
};

const SCENE_SLUG_TO_NAME = {
  home: 'Home',
  about: 'About',
  contact: 'Contact',
  visitors: 'Visitors',
  structures: 'Structures',
  science: 'Structures',
  'structure-type-hub': 'StructureTypeHub',
  'structures-type': 'StructureTypeHub',
  hypergraphs: 'Hypergraphs',
  soundproof: 'SoundProof',
  ops: 'HypergraphOps',
  cube: 'RelationCube',
  gallery: 'PropertyGallery',
  favorites: 'Favorites',
  history: 'History',
  conjectures: 'Conjectures',
  proofs: 'VisualProofs',
  atlas: 'SiteAtlas',
  games: 'Games',
  puzzles: 'PuzzleHub',
  'puzzle-hub': 'PuzzleHub',
  arcade: 'Arcade',
  'dfa-builder': 'Arcade',
  'cellular-challenges': 'Arcade',
  'nash-duel': 'Arcade',
  'daily-challenge': 'Arcade',
  'silicate-underfluid': 'SilicateUnderfluid',
  silicate: 'SilicateUnderfluid',
  underfluid: 'SilicateUnderfluid',
  demo: 'SilicateUnderfluid',
  'data-ai': 'DataAIHub',
  dataai: 'DataAIHub',
  'data-ai-group': 'DataAIGroup',
  'data-ai-topic': 'DataAITopic',
  achievements: 'AchievementsHall',
  'achievements-hall': 'AchievementsHall',
  trophies: 'AchievementsHall',
};

const SCENE_NAME_TO_SLUG = {
  Home: 'home',
  About: 'about',
  Contact: 'contact',
  Visitors: 'visitors',
  Structures: 'structures',
  StructureTypeHub: 'structure-type-hub',
  Hypergraphs: 'hypergraphs',
  SoundProof: 'soundproof',
  HypergraphOps: 'ops',
  RelationCube: 'cube',
  PropertyGallery: 'gallery',
  Favorites: 'favorites',
  History: 'history',
  Conjectures: 'conjectures',
  VisualProofs: 'proofs',
  SiteAtlas: 'atlas',
  Games: 'games',
  PuzzleHub: 'puzzles',
  Arcade: 'arcade',
  SilicateUnderfluid: 'silicate-underfluid',
  DataAIHub: 'data-ai',
  DataAIGroup: 'data-ai-group',
  DataAITopic: 'data-ai-topic',
  AchievementsHall: 'achievements',
};

const CLEAN_PATH_TO_SCENE = {
  '/structures': 'Structures',
  '/games': 'Games',
  '/games/puzzles': 'PuzzleHub',
  '/games/silicate-underfluid': 'SilicateUnderfluid',
  '/demo': 'SilicateUnderfluid',
  '/games/dfa-builder': 'Arcade',
  '/games/cellular-challenges': 'Arcade',
  '/games/nash-duel': 'Arcade',
  '/games/daily-challenge': 'Arcade',
  '/data-ai': 'DataAIHub',
  '/achievements': 'AchievementsHall',
};

const SCENE_TO_CLEAN_PATH = {
  Structures: '/structures',
  Games: '/games',
  PuzzleHub: '/games/puzzles',
  SilicateUnderfluid: '/games/silicate-underfluid',
  Arcade: '/games/dfa-builder',
  DataAIHub: '/data-ai',
  AchievementsHall: '/achievements',
};

/**
 * Normalizes a pathname by trimming trailing slashes (except root `/`).
 */
export function normalizePathname(pathname) {
  const raw = String(pathname || '/').trim();
  if (!raw || raw === '/') return '/';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  const trimmed = withSlash.replace(/\/+$/, '');
  return trimmed || '/';
}

/**
 * Parses a formal word like `110|011` into a binary matrix (returns null if invalid).
 */
export function parseWordToMatrix(word) {
  const compact = String(word || '').trim().replace(/\s+/g, '');
  if (!compact) return null;
  if (compact === '∅' || compact.toLowerCase() === 'empty') return [];
  if (!/^[01|]+$/.test(compact)) return null;
  const rows = compact
    .split('|')
    .filter(Boolean)
    .map((r) => r.split('').map((ch) => (ch === '1' ? 1 : 0)));
  if (rows.length === 0 || rows.length > 32 || (rows[0]?.length || 0) > 32) return null;
  return normalizeBinaryMatrix(rows);
}

/**
 * Builds the canonical query string (starting with `?`, or `""` for Home / clean paths)
 * 1:1 from scene state.
 */
export function buildCanonicalQueryString(sceneName, snap = null) {
  if (!sceneName || sceneName === 'Home') return '';

  const p = new URLSearchParams();

  if (sceneName === 'Structures') {
    if (snap?.viewMode === 'hub') {
      return '';
    }
    // When clean `/structures/<type>/<preset>` path is serialized in buildCanonicalUrl, omit duplicate type/preset params
    const usesCleanLabPath = snap?.viewMode === 'lab' && Boolean(snap?.structureId && snap?.presetId);
    if (!usesCleanLabPath) {
      if (snap?.structureId && (snap.structureId !== 'hypergraph' || snap?.viewMode === 'lab')) {
        p.set('type', snap.structureId);
      }
      if (snap?.presetId && snap.presetId !== 'e2-overlapping') {
        p.set('preset', snap.presetId);
      }
    }
    if (snap?.tab && snap.tab !== 'inspect') {
      p.set('tab', snap.tab);
    }
    if (snap?.witnessKey) {
      p.set('witness', snap.witnessKey);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'StructureTypeHub') {
    if (snap?.presetId) {
      p.set('preset', snap.presetId);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'Arcade') {
    if (Number.isInteger(snap?.stageIndex) && snap.stageIndex > 0 && snap?.mode !== 'daily-challenge') {
      p.set('stage', String(snap.stageIndex + 1));
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'SilicateUnderfluid') {
    return '';
  }

  if (sceneName === 'Games') {
    if (snap?.selectedProjectId && snap.selectedProjectId !== 'hypergraph-puzzles') {
      p.set('project', snap.selectedProjectId);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'PuzzleHub') {
    if (snap?.tier && snap.tier !== 'all') {
      p.set('tier', snap.tier);
    }
    if (snap?.stageId) {
      p.set('stage', snap.stageId);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'DataAIHub') {
    if (snap?.waveFilter && snap.waveFilter !== 'all') {
      p.set('wave', String(snap.waveFilter));
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'DataAIGroup') {
    if (snap?.tierFilter && snap.tierFilter !== 'all') {
      p.set('tier', snap.tierFilter);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'DataAITopic') {
    if (snap?.tier && snap.tier !== 'basic') {
      p.set('tier', snap.tier);
    }
    if (snap?.viewMode && snap.viewMode !== 'trace') {
      p.set('mode', snap.viewMode);
    }
    if (Number.isFinite(snap?.stepIndex) && snap.stepIndex > 0) {
      p.set('step', String(snap.stepIndex + 1));
    }
    if (snap?.tab && snap.tab !== 'code') {
      p.set('tab', snap.tab);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  if (sceneName === 'Hypergraphs') {
    p.set('scene', 'hypergraphs');
    if (snap?.tab === 'puzzle') {
      p.set('mode', 'puzzle');
      if (snap?.puzzleStageId) {
        p.set('stage', snap.puzzleStageId);
      } else if (snap?.hypergraphId) {
        p.set('stage', snap.hypergraphId);
      }
      return `?${p.toString()}`;
    }
    if (snap?.source === 'catalog' && snap?.hypergraphId) {
      p.set('id', snap.hypergraphId);
    } else if (snap?.word && snap.word.length <= 120) {
      p.set('word', snap.word);
    }
    if (snap?.activeWitnessKey) p.set('witness', snap.activeWitnessKey);
    if (snap?.dualCompareOpen) p.set('dual', '1');
    return `?${p.toString()}`;
  }

  if (sceneName === 'PropertyGallery') {
    if (snap?.query) {
      p.set('scene', 'gallery');
      p.set('query', snap.query);
      if (snap?.slice4Id) p.set('slice', snap.slice4Id);
    } else if (snap?.slice4Id) {
      p.set('scene', 'gallery');
      p.set('slice', snap.slice4Id);
    } else {
      p.set('gallery', snap?.galleryId || 'cube-010');
    }
    if (snap?.overlayMode && snap.overlayMode !== 'kinship') {
      p.set('overlay', snap.overlayMode);
    }
    return `?${p.toString()}`;
  }

  if (sceneName === 'Conjectures') {
    p.set('scene', 'conjectures');
    p.set('conjecture', snap?.conjectureId || 'frankl');
    if (snap?.presetId) {
      p.set('preset', snap.presetId);
    } else if (snap?.source === 'catalog' && snap?.hypergraphId) {
      p.set('id', snap.hypergraphId);
    } else if (snap?.word && snap.word.length <= 120) {
      p.set('word', snap.word);
    }
    if (snap?.twinMode) p.set('twin', '1');
    return `?${p.toString()}`;
  }

  if (sceneName === 'VisualProofs') {
    p.set('scene', 'proofs');
    if (snap?.hudMode === 'glossary') {
      p.set('mode', 'glossary');
    } else {
      p.set('proof', snap?.proofId || 'berge-gilmore');
      p.set('step', String((snap?.stepIndex ?? 0) + 1));
      if (snap?.gyoCyclic) p.set('cyclic', '1');
    }
    return `?${p.toString()}`;
  }

  if (sceneName === 'HypergraphOps') {
    p.set('scene', 'ops');
    if (snap?.opMode === 'unary') p.set('mode', 'unary');
    if (snap?.opId) p.set('op', snap.opId);
    if (Array.isArray(snap?.operandIds) && snap.operandIds.length > 0) {
      p.set('operands', snap.operandIds.join(','));
    }
    return `?${p.toString()}`;
  }

  if (sceneName === 'SiteAtlas') {
    p.set('scene', 'atlas');
    if (snap?.filter && snap.filter !== 'all') {
      p.set('filter', snap.filter);
    }
    if (snap?.nodeId) {
      p.set('node', snap.nodeId);
    }
    return `?${p.toString()}`;
  }

  if (sceneName === 'Visitors') {
    p.set('scene', 'visitors');
    if (snap?.archOpen) {
      p.set('arch', '1');
    }
    return `?${p.toString()}`;
  }

  if (sceneName === 'About') {
    p.set('scene', 'about');
    if (snap?.stopId) {
      p.set('stop', snap.stopId);
    }
    return `?${p.toString()}`;
  }

  if (sceneName === 'AchievementsHall') {
    if (snap?.category && snap.category !== 'all') {
      p.set('category', snap.category);
    }
    if (snap?.achievementId) {
      p.set('id', snap.achievementId);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }

  const slug = SCENE_NAME_TO_SLUG[sceneName];
  if (slug && slug !== 'home') {
    p.set('scene', slug);
    return `?${p.toString()}`;
  }

  return '';
}

/**
 * Builds the complete canonical URL (`pathname + search`) 1:1 from scene state.
 * Clean-path scenes serialize to `/games` or `/games/puzzles`, while all other
 * scenes normalize back to `/` + canonical query string.
 */
export function buildCanonicalUrl(sceneName, snap = null) {
  if (!sceneName || sceneName === 'Home') return '/';
  if (sceneName === 'StructureTypeHub') {
    const typeId = snap?.structureId || 'hypergraph';
    const query = buildCanonicalQueryString(sceneName, snap);
    return `/structures/${encodeURIComponent(typeId)}${query}`;
  }
  if (sceneName === 'Structures' && snap?.viewMode === 'lab' && snap?.structureId && snap?.presetId) {
    const query = buildCanonicalQueryString(sceneName, snap);
    return `/structures/${encodeURIComponent(snap.structureId)}/${encodeURIComponent(snap.presetId)}${query}`;
  }
  if (sceneName === 'Arcade') {
    const mode =
      ['dfa-builder', 'cellular-challenges', 'nash-duel', 'daily-challenge'].includes(snap?.mode)
        ? snap.mode
        : 'dfa-builder';
    const query = buildCanonicalQueryString(sceneName, snap);
    return `/games/${mode}${query}`;
  }
  if (sceneName === 'DataAIGroup') {
    const g = snap?.groupId || 'sql-query-internals';
    const query = buildCanonicalQueryString(sceneName, snap);
    return `/data-ai/${encodeURIComponent(g)}${query}`;
  }
  if (sceneName === 'DataAITopic') {
    const g = snap?.groupId || 'sql-query-internals';
    const t = snap?.topicId || 'joins-execution-plans';
    const query = buildCanonicalQueryString(sceneName, snap);
    return `/data-ai/${encodeURIComponent(g)}/${encodeURIComponent(t)}${query}`;
  }
  const cleanPath = SCENE_TO_CLEAN_PATH[sceneName] || '/';
  const query = buildCanonicalQueryString(sceneName, snap);
  return `${cleanPath}${query}`;
}

/**
 * Normalizes any route input (clean pathname, pathname+query, query string, bare query,
 * bare scene slug, or full URL) into a form parseCanonicalQueryString() resolves cleanly.
 */
export function normalizeCanonicalRouteInput(rawInput = '') {
  let s = String(rawInput || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      s = `${u.pathname || '/'}${u.search || ''}`;
    } catch {
      // Keep raw input if URL parsing fails
    }
  }
  if (s.startsWith('/') || s.startsWith('?')) return s;
  if (s.includes('=')) return `?${s}`;
  return `?scene=${encodeURIComponent(s)}`;
}

/**
 * Parses an incoming clean pathname and/or query string into a canonical route descriptor.
 * Accepts either:
 *   - `parseCanonicalQueryString('/games/puzzles?tier=tier-binary')`
 *   - `parseCanonicalQueryString('?scene=games')`
 *   - `parseCanonicalQueryString('?tier=tier-binary', '/games/puzzles')`
 */
export function parseCanonicalQueryString(inputStr, pathnameOverride = '') {
  let rawPath = String(pathnameOverride || '').trim();
  let rawSearch = String(inputStr || '').trim();

  // If pathnameOverride itself carries a query string (e.g. '/structures?type=data-cubes'), split it
  if (rawPath.includes('?')) {
    const pqIdx = rawPath.indexOf('?');
    if (!rawSearch) rawSearch = rawPath.slice(pqIdx);
    rawPath = rawPath.slice(0, pqIdx);
  }

  // Support passing a full relative URL like `/games/puzzles?tier=tier-binary` in a single arg
  if (rawSearch.startsWith('/')) {
    const qIdx = rawSearch.indexOf('?');
    if (qIdx >= 0) {
      rawPath = rawSearch.slice(0, qIdx);
      rawSearch = rawSearch.slice(qIdx);
    } else {
      rawPath = rawSearch;
      rawSearch = '';
    }
  }

  const normPath = rawPath ? normalizePathname(rawPath).toLowerCase() : '';
  let pathSceneName = CLEAN_PATH_TO_SCENE[normPath] || null;
  let pathGroupId = null;
  let pathTopicId = null;
  let pathStructureType = null;
  let pathStructurePreset = null;
  let pathArcadeMode = null;

  if (
    normPath === '/games/dfa-builder' ||
    normPath === '/games/cellular-challenges' ||
    normPath === '/games/nash-duel' ||
    normPath === '/games/daily-challenge'
  ) {
    pathArcadeMode = normPath.slice('/games/'.length);
  }

  if (!pathSceneName && normPath.startsWith('/structures/')) {
    const segs = normPath.slice('/structures/'.length).split('/').filter(Boolean);
    if (segs.length === 1) {
      pathSceneName = 'StructureTypeHub';
      pathStructureType = decodeURIComponent(segs[0]);
    } else if (segs.length >= 2) {
      pathSceneName = 'Structures';
      pathStructureType = decodeURIComponent(segs[0]);
      pathStructurePreset = decodeURIComponent(segs[1]);
    }
  }

  if (!pathSceneName && normPath.startsWith('/data-ai/')) {
    const segs = normPath.slice('/data-ai/'.length).split('/').filter(Boolean);
    if (segs.length === 1) {
      pathSceneName = 'DataAIGroup';
      pathGroupId = decodeURIComponent(segs[0]);
    } else if (segs.length >= 2) {
      pathSceneName = 'DataAITopic';
      pathGroupId = decodeURIComponent(segs[0]);
      pathTopicId = decodeURIComponent(segs[1]);
    }
  }

  const p = new URLSearchParams(rawSearch || '');
  const hasParams = [...p.keys()].length > 0;
  if (!hasParams && !pathSceneName) return null;

  const rawScene = (p.get('scene') || '').toLowerCase().trim();
  let sceneName = SCENE_SLUG_TO_NAME[rawScene] || pathSceneName || null;

  // Support concise shorthands like ?gallery=non-helly&overlay=tertiary or ?word=110|011
  if (!sceneName) {
    if (p.has('gallery') || p.has('query') || p.has('slice')) {
      sceneName = 'PropertyGallery';
    } else if (p.has('conjecture') || p.has('preset')) {
      sceneName = 'Conjectures';
    } else if (p.has('proof')) {
      sceneName = 'VisualProofs';
    } else if (p.has('word') || p.has('id')) {
      sceneName = 'Hypergraphs';
    } else if (p.has('stop')) {
      sceneName = 'About';
    }
  }

  if (!sceneName) return null;

  const rawPreset = (p.get('preset') || '').toLowerCase().trim();
  const presetId =
    PRESET_SHORT_ALIASES[rawPreset] ||
    (CONJECTURE_BENCHMARKS.some((b) => b.id === rawPreset) ? rawPreset : null);

  return {
    sceneName,
    pathname: normPath || '/',
    id: p.get('id') || null,
    word: p.get('word') || null,
    witness: p.get('witness') || null,
    dual: p.get('dual') === '1' || p.get('dual') === 'true',
    gallery: p.get('gallery') || null,
    slice: p.get('slice') || null,
    query: p.get('query') || null,
    overlay: p.get('overlay') || null,
    conjecture: p.get('conjecture') || null,
    presetId,
    rawPreset: pathStructurePreset || p.get('preset') || null,
    type: pathStructureType || p.get('type') || null,
    tab: p.get('tab') || null,
    twin: p.get('twin') === '1' || p.get('twin') === 'true',
    proof: p.get('proof') || null,
    step: p.has('step') ? Math.max(0, Number(p.get('step')) - 1) : 0,
    mode: pathArcadeMode || p.get('mode') || null,
    cyclic: p.get('cyclic') === '1' || p.get('cyclic') === 'true',
    op: p.get('op') || null,
    operands: p.get('operands') ? p.get('operands').split(',').filter(Boolean) : null,
    filter: p.get('filter') || null,
    node: p.get('node') || null,
    stage: p.get('stage') || null,
    tier: p.get('tier') || null,
    project: p.get('project') || null,
    arch: p.get('arch') === '1' || p.get('arch') === 'true',
    stop: p.get('stop') || null,
    category: p.get('category') || null,
    wave: p.get('wave') || null,
    group: pathGroupId || p.get('group') || null,
    topic: pathTopicId || p.get('topic') || null,
  };
}

/**
 * Silently updates the browser URL in-place (1:1 canonical sync) via history.replaceState.
 * Preserves dev-only non-public paths when a scene opts into `preserveUrlPath`.
 */
export function syncBrowserUrl(sceneName, snap = null, { preservePath = false } = {}) {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    if (preservePath) return;
    const canonical = buildCanonicalUrl(sceneName, snap);
    const activeLang = new URLSearchParams(window.location.search || '').get('lang');
    let nextCanonical = canonical;
    if (activeLang && activeLang.toLowerCase() !== 'en') {
      const sep = canonical.includes('?') ? '&' : '?';
      nextCanonical = `${canonical}${sep}lang=${encodeURIComponent(activeLang)}`;
    }
    const nextUrl = `${nextCanonical}${window.location.hash || ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash || ''}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  } catch {
    // Ignore history API restrictions in sandboxed environments
  }
}

/**
 * Resolves initial URL deep-link on boot (or internal teleport), hydrating the target scene.
 */
export function resolveInitialDeepLink(searchOrPath, registry, pathnameOverride = '') {
  const parsed = parseCanonicalQueryString(searchOrPath, pathnameOverride);
  if (!parsed) return registry.Home || null;

  const targetScene = registry[parsed.sceneName];
  if (!targetScene) return registry.Home || null;

  if (parsed.sceneName === 'StructureTypeHub') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        structureId: parsed.type || 'hypergraph',
        presetId: parsed.rawPreset || null,
      });
    }
    return targetScene;
  }

  if (parsed.sceneName === 'Arcade') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      const stageIdx = parsed.stage ? Math.max(0, Number(parsed.stage) - 1) : 0;
      targetScene.restoreHistorySnapshot({
        mode: parsed.mode || 'dfa-builder',
        stageIndex: Number.isFinite(stageIdx) ? stageIdx : 0,
      });
    }
    return targetScene;
  }

  if (parsed.sceneName === 'Structures') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      const hasExplicitStructure = Boolean(parsed.type || parsed.rawPreset || parsed.id || parsed.witness);
      targetScene.restoreHistorySnapshot({
        viewMode: hasExplicitStructure ? 'lab' : 'hub',
        structureId: parsed.type || 'hypergraph',
        presetId: parsed.rawPreset || parsed.id || null,
        tab: parsed.tab || 'inspect',
        witnessKey: parsed.witness || null,
      });
    }
    return targetScene;
  }

  if (parsed.sceneName === 'Hypergraphs') {
    if (parsed.mode === 'puzzle' && typeof targetScene.openPuzzleStage === 'function') {
      targetScene.openPuzzleStage(parsed.stage || parsed.id || 'e0-empty', {
        returnToHub: true,
      });
      return targetScene;
    }

    let hg = null;
    if (parsed.id) {
      hg = getHypergraphById(parsed.id);
    } else if (parsed.word) {
      const mat = parseWordToMatrix(parsed.word);
      if (mat) {
        hg = createHypergraphRecord({
          id: `link-${parsed.word.slice(0, 24)}`,
          name: `Deep-Link (${parsed.word})`,
          matrix: mat,
          source: 'custom',
          canonicalize: mat.length <= 3 && (mat[0]?.length || 0) <= 7,
        });
      }
    }
    if (hg) {
      targetScene.setHypergraph(hg, {
        resetLayoutMode: true,
        witnessKey: parsed.witness || null,
      });
    } else if (parsed.witness) {
      targetScene.setWitness(parsed.witness, { silent: true });
    }
    if (parsed.dual) {
      targetScene.dualCompareOpen = true;
    }
  } else if (parsed.sceneName === 'Games') {
    if (parsed.project && typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({ selectedProjectId: parsed.project });
    }
  } else if (parsed.sceneName === 'PuzzleHub') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        tier: parsed.tier || 'all',
        stageId: parsed.stage || null,
      });
    }
  } else if (parsed.sceneName === 'PropertyGallery') {
    if (parsed.overlay) {
      targetScene.overlayMode = parsed.overlay;
    }
    if (parsed.slice && !parsed.query) {
      targetScene.setN4Slice(parsed.slice);
    } else if (parsed.query) {
      targetScene.activeSlice4Id = parsed.slice || null;
      targetScene.setBooleanQuery(parsed.query);
    } else if (parsed.gallery) {
      targetScene.setGallery(parsed.gallery);
    }
  } else if (parsed.sceneName === 'Conjectures') {
    let customHg = null;
    if (parsed.presetId) {
      customHg = getBenchmarkById(parsed.presetId).record;
    } else if (parsed.id) {
      customHg = getHypergraphById(parsed.id);
    } else if (parsed.word) {
      const mat = parseWordToMatrix(parsed.word);
      if (mat) {
        customHg = createHypergraphRecord({
          id: `link-${parsed.word.slice(0, 24)}`,
          name: `Deep-Link (${parsed.word})`,
          matrix: mat,
          source: 'custom',
          canonicalize: false,
        });
      }
    }
    targetScene.setHypergraph(customHg, {
      conjectureId: parsed.conjecture || 'frankl',
      twinMode: parsed.twin,
    });
  } else if (parsed.sceneName === 'VisualProofs') {
    if (parsed.mode === 'glossary') {
      targetScene.hudMode = 'glossary';
    }
    targetScene.setProof(
      parsed.proof || 'berge-gilmore',
      Number.isFinite(parsed.step) ? parsed.step : 0,
      { gyoCyclic: parsed.cyclic }
    );
  } else if (parsed.sceneName === 'HypergraphOps') {
    targetScene.restoreHistorySnapshot({
      opMode: parsed.mode === 'unary' ? 'unary' : 'binary',
      opId: parsed.op,
      operandIds: parsed.operands,
    });
  } else if (parsed.sceneName === 'SiteAtlas') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        filter: parsed.filter || 'all',
        nodeId: parsed.node || null,
      });
    }
  } else if (parsed.sceneName === 'Visitors') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        archOpen: Boolean(parsed.arch),
      });
    }
  } else if (parsed.sceneName === 'About') {
    if (parsed.stop && typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        stopId: parsed.stop,
      });
    }
  } else if (parsed.sceneName === 'AchievementsHall') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        category: parsed.category || 'all',
        achievementId: parsed.id || null,
      });
    }
  } else if (parsed.sceneName === 'DataAIHub') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        waveFilter: parsed.wave || 'all',
      });
    }
  } else if (parsed.sceneName === 'DataAIGroup') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        groupId: parsed.group || 'sql-query-internals',
        tierFilter: parsed.tier || 'all',
      });
    }
  } else if (parsed.sceneName === 'DataAITopic') {
    if (typeof targetScene.restoreHistorySnapshot === 'function') {
      targetScene.restoreHistorySnapshot({
        groupId: parsed.group || 'sql-query-internals',
        topicId: parsed.topic || 'joins-execution-plans',
        tier: parsed.tier || null,
        viewMode: parsed.mode === 'arch' ? 'arch' : 'trace',
        stepIndex: Number.isFinite(parsed.step) ? parsed.step : 0,
        tab: parsed.tab || 'code',
      });
    }
  }

  return targetScene;
}
