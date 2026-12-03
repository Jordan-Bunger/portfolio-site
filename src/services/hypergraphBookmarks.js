/**
 * Hypergraph Favorites / Bookmarks Persistence Service
 *
 * Persists favorited catalog, uploaded DB, and operation-result hypergraphs in
 * localStorage with reactive pub/sub updates for the 3D Quasicrystal toggle and
 * the 3D FavoritesScene gallery.
 */

import { createHypergraphRecord, getHypergraphById } from '../math/hypergraphs.js';
import { achievements } from './achievements.js';

const STORAGE_KEY = 'portfolio_hypergraph_favorites_v1';

function readStoredFavorites() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredFavorites(items) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function serializeHypergraph(h) {
  return {
    id: h.id,
    name: h.name,
    source: h.source || 'catalog',
    matrix: h.matrix,
    word: h.word,
    signature: h.signature,
    vertexLabels: h.vertexLabels || null,
    edgeLabels: h.edgeLabels || null,
    savedAt: Date.now(),
  };
}

function hydrateBookmark(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.source === 'catalog' && raw.id) {
    const found = getHypergraphById(raw.id);
    if (found && found.id === raw.id) {
      return { ...found, savedAt: raw.savedAt || Date.now() };
    }
  }
  const rec = createHypergraphRecord({
    id: raw.id,
    name: raw.name,
    matrix: raw.matrix || [],
    source: raw.source || 'custom',
    vertexLabels: raw.vertexLabels,
    edgeLabels: raw.edgeLabels,
    canonicalize: false,
  });
  return { ...rec, savedAt: raw.savedAt || Date.now() };
}

class HypergraphBookmarksService {
  constructor() {
    this.items = readStoredFavorites().map(hydrateBookmark).filter(Boolean);
    this.listeners = new Set();
  }

  _persistAndNotify() {
    writeStoredFavorites(this.items.map(serializeHypergraph));
    const snapshot = this.getAll();
    for (const fn of this.listeners) {
      try {
        fn(snapshot);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getAll() {
    return this.items.slice();
  }

  count() {
    return this.items.length;
  }

  isFavorited(hypergraph) {
    if (!hypergraph) return false;
    return this.items.some(
      (item) =>
        item.id === hypergraph.id ||
        (hypergraph.signature && item.signature === hypergraph.signature && item.source === hypergraph.source)
    );
  }

  toggleFavorite(hypergraph) {
    if (!hypergraph) return false;
    const existingIdx = this.items.findIndex(
      (item) =>
        item.id === hypergraph.id ||
        (hypergraph.signature && item.signature === hypergraph.signature && item.source === hypergraph.source)
    );

    if (existingIdx !== -1) {
      this.items.splice(existingIdx, 1);
      this._persistAndNotify();
      return false;
    }

    const hydrated = hydrateBookmark(serializeHypergraph(hypergraph));
    if (hydrated) {
      this.items.unshift(hydrated);
      this._persistAndNotify();
      achievements.recordBookmarkAdded();
      return true;
    }
    return false;
  }

  remove(id) {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    this._persistAndNotify();
    return true;
  }

  clear() {
    if (this.items.length === 0) return;
    this.items = [];
    this._persistAndNotify();
  }
}

export const hypergraphBookmarks = new HypergraphBookmarksService();
