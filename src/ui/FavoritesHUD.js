import '../styles/favorites-hud.css';
import { getDefaultHypergraph } from '../math/hypergraphs.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';

export class FavoritesHUD {
  constructor({ onOpenEncyclopedia, onOpenLoom, onOpenOps, onRemove, onBookmarkDefault } = {}) {
    this.callbacks = {
      onOpenEncyclopedia,
      onOpenLoom,
      onOpenOps,
      onRemove,
      onBookmarkDefault,
    };
    this.root = null;
    this._mounted = false;
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
    this._lastItems = [];
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'favorites-hud';
    this.root.className = 'favorites-hud';
    document.body.appendChild(this.root);
    this._mounted = true;
    this.render(hypergraphBookmarks.getAll());
  }

  render(items) {
    if (!this._mounted || !this.root) return;
    this._lastItems = items || [];

    const listMarkup =
      items.length === 0
        ? `
          <div class="hg-feedback">
            No favorited hypergraphs yet. Click the animated <strong>3D Quasicrystal</strong> in any hypergraph scene to bookmark it here!
          </div>
          <button type="button" class="hg-btn hg-btn--primary" data-action="bookmark-default">
            ★ Bookmark Default (${getDefaultHypergraph().name})
          </button>
        `
        : `<div class="favorites-list">${items
            .map(
              (h, idx) => `
                <div class="favorite-card">
                  <div class="hg-row-between">
                    <div class="hg-title-group">
                      <span class="hg-eyebrow hg-eyebrow--gold">${(h.source || 'catalog').toUpperCase()} · ${h.numVertices}V × ${h.numEdges}E</span>
                      <strong class="favorite-card__name">${h.name}</strong>
                    </div>
                    <span class="hg-word-chip">${(h.word || '∅').slice(0, 14)}</span>
                  </div>
                  <div class="favorite-card__actions">
                    <button type="button" class="hg-pill is-active" data-open-enc="${idx}">Encyclopedia</button>
                    <button type="button" class="hg-pill" data-open-loom="${idx}">Acoustic Loom</button>
                    <button type="button" class="hg-pill" data-open-ops="${idx}">Operations</button>
                    <button type="button" class="hg-pill" data-remove-fav="${h.id}" title="Remove Bookmark">Remove</button>
                  </div>
                </div>
              `
            )
            .join('')}</div>`;

    this.root.innerHTML = `
      <aside class="favorites-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="Bookmarked Hypergraphs Gallery">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow hg-eyebrow--gold">QUASICRYSTAL VAULT</span>
            <h2 class="hg-title">Favorited Hypergraphs</h2>
          </div>
          <div class="hg-stepper">
            <span class="hg-word-chip">★ ${items.length}</span>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Vault' : 'Collapse Vault'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>
        ${this.collapsed ? '' : listMarkup}
      </aside>
    `;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.render(this._lastItems);
    });

    this.root.querySelector('[data-action="bookmark-default"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onBookmarkDefault?.();
    });
    this.root.querySelectorAll('[data-open-enc]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onOpenEncyclopedia?.(items[Number(btn.dataset.openEnc)]);
      });
    });
    this.root.querySelectorAll('[data-open-loom]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onOpenLoom?.(items[Number(btn.dataset.openLoom)]);
      });
    });
    this.root.querySelectorAll('[data-open-ops]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onOpenOps?.(items[Number(btn.dataset.openOps)]);
      });
    });
    this.root.querySelectorAll('[data-remove-fav]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onRemove?.(btn.dataset.removeFav);
      });
    });
  }

  unmount() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }
}
