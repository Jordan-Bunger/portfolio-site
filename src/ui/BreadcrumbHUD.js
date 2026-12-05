/**
 * BreadcrumbHUD — Hypergraphical Site-Hierarchy Breadcrumb Widget (P5.1)
 *
 * Mounted directly beneath `#ui-subtitle` inside `.hud-identity`.
 * Renders:
 *   - Semantic `<nav aria-label="Breadcrumb"><ol>` hierarchy trail
 *   - Active overlapping `NAV_HYPEREDGES` badges (desktop) or compact summary pill (`<=860px`)
 *   - Interactive peer-jump popover for 1-click hyperedge traversal
 *   - Live reactive localization via `i18n.js`
 */

import '../styles/breadcrumb-hud.css';
import { resolveBreadcrumbState } from '../math/siteHierarchy.js';
import { subscribeLocale, t } from '../services/i18n.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class BreadcrumbHUD {
  constructor({ onNavigateQuery } = {}) {
    this.onNavigateQuery = typeof onNavigateQuery === 'function' ? onNavigateQuery : null;
    this.sceneName = 'Home';
    this.snapshot = null;
    this._state = resolveBreadcrumbState('Home', null);
    this._openEdgeId = null; // null | edge.id | '__all__'

    this._buildDOM();
    this._unsubLocale = subscribeLocale(() => this.render());

    this._onDocClick = (e) => {
      if (!this._openEdgeId) return;
      if (this.rootEl && this.rootEl.contains(e.target)) return;
      this.closePopover();
    };
    window.addEventListener('pointerdown', this._onDocClick);
  }

  _buildDOM() {
    this.rootEl = document.getElementById('hud-breadcrumb');
    if (!this.rootEl) {
      const identity = document.querySelector('.hud-identity');
      this.rootEl = document.createElement('nav');
      this.rootEl.id = 'hud-breadcrumb';
      this.rootEl.className = 'hud-breadcrumb';
      if (identity) identity.appendChild(this.rootEl);
      else document.body.appendChild(this.rootEl);
    }
    this.render();
  }

  setScene(sceneName = 'Home', snapshot = null) {
    this.sceneName = sceneName || 'Home';
    this.snapshot = snapshot || null;
    this._state = resolveBreadcrumbState(this.sceneName, this.snapshot);
    this._openEdgeId = null;
    this.render();
  }

  closePopover() {
    if (!this._openEdgeId) return false;
    this._openEdgeId = null;
    this.render();
    return true;
  }

  isOpen() {
    return Boolean(this._openEdgeId);
  }

  render() {
    if (!this.rootEl) return;
    const { path, hyperedges } = this._state;

    // On Home, keep the landing canvas serene (still show subtle root if user opens popover,
    // or hide on Home so hero title stays ultra-clean while showing on every child scene).
    const hideOnHome = this.sceneName === 'Home' && path.length <= 1;
    this.rootEl.hidden = hideOnHome;
    if (hideOnHome) {
      this.rootEl.innerHTML = '';
      return;
    }

    this.rootEl.setAttribute('aria-label', t('crumb.ariaLabel', null, 'Site hierarchy breadcrumb'));

    const trailHtml = path
      .map((item, idx) => {
        const label = item.labelKey ? t(item.labelKey, null, item.fallbackLabel) : item.fallbackLabel;
        const sep = idx > 0 ? '<span class="hud-breadcrumb__sep" aria-hidden="true">›</span>' : '';
        if (item.isCurrent || item.query === null) {
          return `
            <li class="hud-breadcrumb__item">
              ${sep}
              <span class="hud-breadcrumb__current" aria-current="page">${escapeHtml(label)}</span>
            </li>
          `;
        }
        return `
          <li class="hud-breadcrumb__item">
            ${sep}
            <button
              type="button"
              class="hud-breadcrumb__link ${item.isCluster ? 'is-cluster' : ''}"
              data-crumb-query="${escapeHtml(item.query)}"
            >${escapeHtml(label)}</button>
          </li>
        `;
      })
      .join('');

    const visibleEdges = hyperedges.slice(0, 2);
    const extraCount = Math.max(0, hyperedges.length - visibleEdges.length);

    const edgesHtml =
      hyperedges.length > 0
        ? `
        <div class="hud-breadcrumb__edges" role="group" aria-label="${escapeHtml(
          t('crumb.hyperedgesLabel', null, 'Active hyperedges')
        )}">
          ${visibleEdges
            .map((edge) => {
              const name = t(edge.labelKey, null, edge.name);
              const isOpen = this._openEdgeId === edge.id;
              return `
                <button
                  type="button"
                  class="hud-breadcrumb__edge-chip ${isOpen ? 'is-open' : ''}"
                  style="--edge-accent:${escapeHtml(edge.accent)};"
                  data-edge-toggle="${escapeHtml(edge.id)}"
                  aria-expanded="${String(isOpen)}"
                  title="${escapeHtml(t('crumb.hyperedgeTooltip', { name }, `Hyperedge: ${name}`))}"
                >
                  <span class="hud-breadcrumb__edge-glyph" aria-hidden="true">${escapeHtml(edge.glyph)}</span>
                  <span>${escapeHtml(name)}</span>
                </button>
              `;
            })
            .join('')}
          ${
            extraCount > 0
              ? `<button
                  type="button"
                  class="hud-breadcrumb__edge-chip ${this._openEdgeId === '__all__' ? 'is-open' : ''}"
                  data-edge-toggle="__all__"
                  aria-expanded="${String(this._openEdgeId === '__all__')}"
                >+${extraCount}</button>`
              : ''
          }
        </div>
        <button
          type="button"
          class="hud-breadcrumb__edge-summary ${this._openEdgeId ? 'is-open' : ''}"
          data-edge-toggle="__all__"
          aria-expanded="${String(Boolean(this._openEdgeId))}"
          aria-label="${escapeHtml(t('crumb.hyperedgesLabel', null, 'Active hyperedges'))}"
        >
          <span class="hud-breadcrumb__edge-glyph" aria-hidden="true">∈</span>
          <span>${escapeHtml(t('crumb.trailsCompact', { count: hyperedges.length }, `${hyperedges.length} trails`))}</span>
        </button>
      `
        : '';

    let popoverHtml = '';
    if (this._openEdgeId) {
      const edgesToShow =
        this._openEdgeId === '__all__'
          ? hyperedges
          : hyperedges.filter((e) => e.id === this._openEdgeId);

      if (edgesToShow.length > 0) {
        const heading =
          edgesToShow.length === 1
            ? `${edgesToShow[0].glyph} ${t(edgesToShow[0].labelKey, null, edgesToShow[0].name)}`
            : t('crumb.hyperedgesLabel', null, 'Active hyperedges');

        const bodyHtml = edgesToShow
          .map((edge) => {
            const edgeTitle = t(edge.labelKey, null, edge.name);
            const groupHeader =
              edgesToShow.length > 1
                ? `<div class="hud-breadcrumb__pop-group-label" style="--edge-accent:${escapeHtml(edge.accent)};">${escapeHtml(edge.glyph)} ${escapeHtml(edgeTitle)}</div>`
                : '';
            const peersHtml = edge.peers
              .slice(0, 6)
              .map(
                (peer) => `
                <button
                  type="button"
                  class="hud-breadcrumb__peer-btn"
                  style="--peer-accent:${escapeHtml(peer.accent || '#38bdf8')};"
                  data-peer-query="${escapeHtml(peer.query)}"
                >
                  <span class="hud-breadcrumb__peer-dot" aria-hidden="true"></span>
                  <span class="hud-breadcrumb__peer-label">${escapeHtml(peer.title)}</span>
                  <span class="hud-breadcrumb__peer-arrow" aria-hidden="true">→</span>
                </button>
              `
              )
              .join('');
            return `${groupHeader}${peersHtml}`;
          })
          .join('');

        popoverHtml = `
          <div class="hud-breadcrumb__popover" role="region" aria-label="${escapeHtml(heading)}">
            <div class="hud-breadcrumb__pop-head">
              <span class="hud-breadcrumb__pop-title" style="--edge-accent:${escapeHtml(
                edgesToShow[0]?.accent || '#38bdf8'
              )};">${escapeHtml(heading)}</span>
              <button type="button" class="hud-breadcrumb__pop-close" data-pop-close aria-label="${escapeHtml(
                t('a11y.close', null, 'Close')
              )}">&times;</button>
            </div>
            ${bodyHtml}
          </div>
        `;
      }
    }

    this.rootEl.innerHTML = `
      <ol class="hud-breadcrumb__trail">${trailHtml}</ol>
      ${edgesHtml}
      ${popoverHtml}
    `;

    this.rootEl.querySelectorAll('[data-crumb-query]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._openEdgeId = null;
        this.onNavigateQuery?.(btn.dataset.crumbQuery || '');
      });
    });

    this.rootEl.querySelectorAll('[data-edge-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetId = btn.dataset.edgeToggle;
        this._openEdgeId = this._openEdgeId === targetId ? null : targetId;
        this.render();
      });
    });

    this.rootEl.querySelector('[data-pop-close]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closePopover();
    });

    this.rootEl.querySelectorAll('[data-peer-query]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const q = btn.dataset.peerQuery || '';
        this._openEdgeId = null;
        this.render();
        this.onNavigateQuery?.(q);
      });
    });
  }

  dispose() {
    this._unsubLocale?.();
    window.removeEventListener('pointerdown', this._onDocClick);
  }
}
