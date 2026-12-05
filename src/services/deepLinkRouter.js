/**
 * 1:1 Canonical URL Deep-Link Router & Serializer
 *
 * Keeps `window.location.search` canonically synchronized 1:1 with the active scene
 * and its live combinatorial state via `history.replaceState` (without polluting
 * browser Back history, preserving the 3D GlobalNavDock as the spatial router).
 *
 * Examples:
 *   Home:              /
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
};

const SCENE_NAME_TO_SLUG = {
  Home: 'home',
  About: 'about',
  Contact: 'contact',
  Visitors: 'visitors',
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
};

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
 * Builds the canonical query string (starting with `?`, or `""` for Home) 1:1 from scene state.
 */
export function buildCanonicalQueryString(sceneName, snap = null) {
  if (!sceneName || sceneName === 'Home') return '';

  const p = new URLSearchParams();

  if (sceneName === 'Hypergraphs') {
    p.set('scene', 'hypergraphs');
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

  const slug = SCENE_NAME_TO_SLUG[sceneName];
  if (slug && slug !== 'home') {
    p.set('scene', slug);
    return `?${p.toString()}`;
  }

  return '';
}

/**
 * Parses an incoming query string into a canonical route descriptor.
 */
export function parseCanonicalQueryString(searchStr) {
  const p = new URLSearchParams(searchStr || '');
  if ([...p.keys()].length === 0) return null;

  const rawScene = (p.get('scene') || '').toLowerCase().trim();
  let sceneName = SCENE_SLUG_TO_NAME[rawScene] || null;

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
    }
  }

  if (!sceneName) return null;

  const rawPreset = (p.get('preset') || '').toLowerCase().trim();
  const presetId = PRESET_SHORT_ALIASES[rawPreset] || (CONJECTURE_BENCHMARKS.some((b) => b.id === rawPreset) ? rawPreset : null);

  return {
    sceneName,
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
    twin: p.get('twin') === '1' || p.get('twin') === 'true',
    proof: p.get('proof') || null,
    step: p.has('step') ? Math.max(0, Number(p.get('step')) - 1) : 0,
    mode: p.get('mode') || null,
    cyclic: p.get('cyclic') === '1' || p.get('cyclic') === 'true',
    op: p.get('op') || null,
    operands: p.get('operands') ? p.get('operands').split(',').filter(Boolean) : null,
    filter: p.get('filter') || null,
    node: p.get('node') || null,
  };
}

/**
 * Silently updates the browser URL in-place (1:1 canonical sync) via history.replaceState.
 */
export function syncBrowserUrl(sceneName, snap = null) {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const query = buildCanonicalQueryString(sceneName, snap);
    const nextUrl = `${window.location.pathname}${query}${window.location.hash || ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash || ''}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  } catch {
    // Ignore history API restrictions in sandboxed environments
  }
}

/**
 * Resolves initial URL deep-link on boot, hydrating the target scene and returning it.
 */
export function resolveInitialDeepLink(searchStr, registry) {
  const parsed = parseCanonicalQueryString(searchStr);
  if (!parsed) return registry.Home || null;

  const targetScene = registry[parsed.sceneName];
  if (!targetScene) return registry.Home || null;

  if (parsed.sceneName === 'Hypergraphs') {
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
    targetScene.setProof(parsed.proof || 'berge-gilmore', Number.isFinite(parsed.step) ? parsed.step : 0, {
      gyoCyclic: parsed.cyclic,
    });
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
  }

  return targetScene;
}
