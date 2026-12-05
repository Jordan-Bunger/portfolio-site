/**
 * SiteAtlasHUD — Living Docs & Temporal Filter Panel for SiteAtlasScene
 *
 * Features:
 * - Filter pills: All · Shipped · Active · Future (with live counts)
 * - Prominent "New here? Start 2-min Tour" button launching the Hiring Manager tour
 * - Clickable semantic hyperedge chips
 * - Crisp 2-line selected-node doc card ("What it does / How to interact")
 *   + collapsible ROADMAP deliverables + 1-click "Teleport Live →" button
 * - Progressive disclosure collapse toggle & mobile bottom-sheet clearance
 */

import '../styles/site-atlas-hud.css';
import {
  ATLAS_FILTER_MODES,
  ATLAS_STATUS_META,
  SITE_ATLAS_HYPEREDGES,
  getAtlasHyperedgesForNode,
  getAtlasStats,
} from '../data/siteAtlas.js';
import { subscribeLocale, t } from '../services/i18n.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class SiteAtlasHUD {
  constructor({
    onSelectFilter,
    onSelectNode,
    onClearNode,
    onFocusHyperedge,
    onTeleport,
    onStartTour,
    onStepNode,
  } = {}) {
    this.onSelectFilter = typeof onSelectFilter === 'function' ? onSelectFilter : null;
    this.onSelectNode = typeof onSelectNode === 'function' ? onSelectNode : null;
    this.onClearNode = typeof onClearNode === 'function' ? onClearNode : null;
    this.onFocusHyperedge = typeof onFocusHyperedge === 'function' ? onFocusHyperedge : null;
    this.onTeleport = typeof onTeleport === 'function' ? onTeleport : null;
    this.onStartTour = typeof onStartTour === 'function' ? onStartTour : null;
    this.onStepNode = typeof onStepNode === 'function' ? onStepNode : null;

    this.root = null;
    this.panelEl = null;
    this.bodyEl = null;
    this.collapseBtn = null;
    this._mounted = false;
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
    this._lastState = null;
    this._stats = getAtlasStats();
    this._unsubLocale = subscribeLocale(() => {
      if (this._mounted && this._lastState) {
        this._syncStaticHeader();
        this.render(this._lastState);
      }
    });
  }

  _syncStaticHeader() {
    if (!this.root) return;
    const ey = this.root.querySelector('.atlas-panel__eyebrow');
    const ti = this.root.querySelector('.atlas-panel__title');
    if (ey) ey.textContent = t('atlas.eyebrow', null, 'PAST · PRESENT · FUTURE');
    if (ti) ti.textContent = t('atlas.title', null, '3D Site Atlas');
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }

    this.root = document.createElement('div');
    this.root.id = 'site-atlas-hud';
    this.root.className = 'atlas-hud';

    this.root.innerHTML = `
      <aside class="atlas-panel ${this.collapsed ? 'is-collapsed' : ''}" data-atlas-panel aria-label="Interactive 3D Site Atlas and Living Docs">
        <div class="atlas-panel__header">
          <div>
            <span class="atlas-panel__eyebrow">PAST · PRESENT · FUTURE</span>
            <h2 class="atlas-panel__title">3D Site Atlas</h2>
          </div>
          <div class="atlas-header-actions">
            <span class="atlas-panel__badge" data-atlas-count>${this._stats.all} nodes · ${this._stats.hyperedges}E</span>
            <button
              type="button"
              class="hypergraph-mini-btn atlas-collapse-btn"
              data-action="toggle-collapse"
              aria-expanded="${String(!this.collapsed)}"
              title="${this.collapsed ? 'Expand Atlas Panel' : 'Collapse Atlas Panel'}"
            >${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>
        <div class="atlas-panel__body" data-atlas-body ${this.collapsed ? 'hidden' : ''}></div>
      </aside>
    `;

    document.body.appendChild(this.root);
    this.panelEl = this.root.querySelector('[data-atlas-panel]');
    this.bodyEl = this.root.querySelector('[data-atlas-body]');
    this.countEl = this.root.querySelector('[data-atlas-count]');
    this.collapseBtn = this.root.querySelector('[data-action="toggle-collapse"]');

    this.collapseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this._syncCollapseUI();
    });

    this._mounted = true;
    this._syncStaticHeader();
    if (this._lastState) {
      this.render(this._lastState);
    }
  }

  _syncCollapseUI() {
    this.panelEl?.classList.toggle('is-collapsed', this.collapsed);
    if (this.bodyEl) this.bodyEl.hidden = this.collapsed;
    if (this.collapseBtn) {
      this.collapseBtn.textContent = this.collapsed ? '+' : '−';
      this.collapseBtn.setAttribute('aria-expanded', String(!this.collapsed));
      this.collapseBtn.title = this.collapsed ? 'Expand Atlas Panel' : 'Collapse Atlas Panel';
    }
  }

  render(state = {}) {
    this._lastState = state;
    if (!this._mounted || !this.bodyEl) return;

    const {
      activeFilter = 'all',
      selectedNode = null,
      focusedHyperedgeId = null,
      filteredNodes = [],
    } = state;

    // On mobile, tapping a 3D node automatically opens the card so the user sees it immediately
    if (selectedNode && this.collapsed && window.innerWidth <= 860) {
      this.collapsed = false;
      this._syncCollapseUI();
    }

    if (this.countEl) {
      this.countEl.textContent = `${filteredNodes.length}/${this._stats.all} nodes`;
    }

    const filterKeyMap = {
      all: 'atlas.filterAll',
      shipped: 'atlas.filterShipped',
      active: 'atlas.filterActive',
      future: 'atlas.filterFuture',
    };
    const filterPillsHtml = ATLAS_FILTER_MODES.map((mode) => {
      const count = this._stats[mode.id] ?? 0;
      const isActive = activeFilter === mode.id;
      const label = t(filterKeyMap[mode.id] || '', null, mode.label);
      return `
        <button
          type="button"
          class="atlas-pill ${isActive ? 'is-active' : ''}"
          data-filter="${escapeHtml(mode.id)}"
          aria-pressed="${String(isActive)}"
        >
          <span>${escapeHtml(label)}</span>
          <span class="atlas-pill__count">${count}</span>
        </button>
      `;
    }).join('');

    const hyperedgeChipsHtml = SITE_ATLAS_HYPEREDGES.map((he) => {
      const isFocused = focusedHyperedgeId === he.id;
      return `
        <button
          type="button"
          class="atlas-he-chip ${isFocused ? 'is-active' : ''}"
          data-hyperedge="${escapeHtml(he.id)}"
          style="--he-accent: ${escapeHtml(he.accent)};"
          title="${escapeHtml(he.name)} (${he.members.length} nodes)"
        >
          <span class="atlas-he-chip__dot"></span>
          <span>${escapeHtml(he.shortName)}</span>
        </button>
      `;
    }).join('');

    const bodyContentHtml = selectedNode
      ? this._renderSelectedCard(selectedNode, filteredNodes)
      : this._renderOverviewList(filteredNodes, focusedHyperedgeId);

    this.bodyEl.innerHTML = `
      <div class="atlas-tour-row">
        <button type="button" class="atlas-tour-btn" data-action="start-tour">
          <span class="atlas-tour-btn__spark" aria-hidden="true">✦</span>
          <span>${escapeHtml(t('atlas.tourCta', null, 'New here? Start 2-min Spoken Tour →'))}</span>
        </button>
      </div>

      <div class="atlas-filter-row" role="group" aria-label="Filter atlas by roadmap status">
        ${filterPillsHtml}
      </div>

      <div class="atlas-he-row" role="group" aria-label="Highlight architecture hyperedge">
        ${hyperedgeChipsHtml}
      </div>

      ${bodyContentHtml}
    `;

    // Bind events
    this.bodyEl.querySelector('[data-action="start-tour"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onStartTour?.();
    });

    this.bodyEl.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectFilter?.(btn.dataset.filter);
      });
    });

    this.bodyEl.querySelectorAll('[data-hyperedge]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onFocusHyperedge?.(btn.dataset.hyperedge);
      });
    });

    this.bodyEl.querySelector('[data-action="clear-node"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClearNode?.();
    });

    this.bodyEl.querySelector('[data-action="teleport"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (selectedNode) this.onTeleport?.(selectedNode);
    });

    this.bodyEl.querySelector('[data-action="prev-node"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onStepNode?.(-1);
    });

    this.bodyEl.querySelector('[data-action="next-node"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onStepNode?.(1);
    });

    this.bodyEl.querySelectorAll('[data-node-pick]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectNode?.(btn.dataset.nodePick);
      });
    });
  }

  _renderSelectedCard(node, filteredNodes) {
    const statusMeta = ATLAS_STATUS_META[node.status] || ATLAS_STATUS_META.shipped;
    const parentEdges = getAtlasHyperedgesForNode(node.id);
    const hasTeleport = node.canonicalQuery !== null && node.canonicalQuery !== undefined;
    const idx = filteredNodes.findIndex((n) => n.id === node.id);
    const posLabel = idx >= 0 ? `${idx + 1} / ${filteredNodes.length}` : '';

    return `
      <section class="atlas-card" style="--node-accent: ${escapeHtml(node.accent)};" aria-live="polite">
        <div class="atlas-card__top">
          <div class="atlas-card__badges">
            <span class="atlas-badge atlas-badge--${escapeHtml(node.status)}">${escapeHtml(statusMeta.badge)}</span>
            <span class="atlas-card__phase">${escapeHtml(node.phaseLabel)}</span>
          </div>
          <button type="button" class="atlas-card__close" data-action="clear-node" aria-label="Close node details">&times;</button>
        </div>

        <h3 class="atlas-card__title">${escapeHtml(node.title)}</h3>

        <dl class="atlas-doc-lines">
          <div class="atlas-doc-line">
            <dt>${escapeHtml(t('atlas.whatItDoes', null, 'What it does'))}</dt>
            <dd>${escapeHtml(node.whatItDoes)}</dd>
          </div>
          <div class="atlas-doc-line">
            <dt>${escapeHtml(t('atlas.howToInteract', null, 'How to interact'))}</dt>
            <dd>${escapeHtml(node.howToInteract)}</dd>
          </div>
        </dl>

        ${
          parentEdges.length > 0
            ? `
          <div class="atlas-card__edges">
            ${parentEdges
              .map(
                (he) => `
              <button
                type="button"
                class="atlas-card__edge-tag"
                data-hyperedge="${escapeHtml(he.id)}"
                style="--he-accent: ${escapeHtml(he.accent)};"
              >${escapeHtml(he.shortName)}</button>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }

        ${
          Array.isArray(node.deliverables) && node.deliverables.length > 0
            ? `
          <details class="atlas-card__details">
            <summary>${escapeHtml(t('atlas.roadmapChecklist', null, 'ROADMAP Deliverables'))} (${node.deliverables.length})</summary>
            <ul>
              ${node.deliverables.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
            </ul>
          </details>
        `
            : ''
        }

        <div class="atlas-card__actions">
          ${
            hasTeleport
              ? `
            <button type="button" class="atlas-btn atlas-btn--teleport" data-action="teleport">
              ${escapeHtml(t('atlas.teleportLive', null, 'Teleport Live →'))}
            </button>
          `
              : `
            <span class="atlas-future-note">Coming soon · Roadmap spec</span>
          `
          }
          ${
            node.docUrl
              ? `
            <a
              class="atlas-btn atlas-btn--doc"
              href="${escapeHtml(node.docUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >${escapeHtml(node.docLabel || 'Docs ↗')}</a>
          `
              : ''
          }
        </div>

        <div class="atlas-card__stepper">
          <button type="button" class="atlas-step-btn" data-action="prev-node" aria-label="Previous node">&larr; Prev</button>
          <span class="atlas-step-pos">${escapeHtml(posLabel)}</span>
          <button type="button" class="atlas-step-btn" data-action="next-node" aria-label="Next node">Next &rarr;</button>
        </div>
      </section>
    `;
  }

  _renderOverviewList(filteredNodes, focusedHyperedgeId) {
    const visibleNodes = focusedHyperedgeId
      ? filteredNodes.filter((n) => {
          const he = SITE_ATLAS_HYPEREDGES.find((h) => h.id === focusedHyperedgeId);
          return he ? he.members.includes(n.id) : true;
        })
      : filteredNodes;

    return `
      <div class="atlas-legend" aria-label="3D node visual key">
        <span class="atlas-legend__item">
          <span class="atlas-legend__swatch atlas-legend__swatch--solid"></span>
          Solid · Shipped
        </span>
        <span class="atlas-legend__item">
          <span class="atlas-legend__swatch atlas-legend__swatch--beacon"></span>
          Beacon · Active
        </span>
        <span class="atlas-legend__item">
          <span class="atlas-legend__swatch atlas-legend__swatch--ghost"></span>
          Wireframe · Future
        </span>
      </div>

      <p class="atlas-hint">
        Click any 3D polyhedron or item below to inspect its 2-line doc card &amp; teleport live.
      </p>

      <div class="atlas-node-list" role="list">
        ${visibleNodes
          .map((node) => {
            const statusMeta = ATLAS_STATUS_META[node.status] || ATLAS_STATUS_META.shipped;
            return `
              <button
                type="button"
                class="atlas-node-row atlas-node-row--${escapeHtml(node.status)}"
                data-node-pick="${escapeHtml(node.id)}"
                role="listitem"
              >
                <span class="atlas-node-row__dot" style="background:${escapeHtml(node.accent)};"></span>
                <span class="atlas-node-row__main">
                  <span class="atlas-node-row__title">${escapeHtml(node.shortLabel)}</span>
                  <span class="atlas-node-row__sub">${escapeHtml(node.phaseLabel)}</span>
                </span>
                <span class="atlas-node-row__tag">${escapeHtml(statusMeta.label)}</span>
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="atlas-footer-links">
        <a class="atlas-footer-link" href="./docs/" target="_blank" rel="noopener noreferrer">Full /docs/ Index ↗</a>
        <a class="atlas-footer-link" href="https://github.com/Jordan-Bunger/portfolio-site/blob/main/ROADMAP.md" target="_blank" rel="noopener noreferrer">ROADMAP.md ↗</a>
      </div>
    `;
  }

  unmount() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.panelEl = null;
    this.bodyEl = null;
    this.countEl = null;
    this.collapseBtn = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }
}
