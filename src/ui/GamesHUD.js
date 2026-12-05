/**
 * GamesHUD — Collapsible Glassmorphic Overlay for the 3D Games Hub (/games)
 *
 * Presents the logically ordered playable project roster:
 *  01. Hypergraph Puzzle Constellation (live progress bar + 1-click launch)
 *  02. CLASSIFIED // PROTOTYPE 02 (strictly sealed/redacted public card)
 *
 * Auto-collapses on mobile/narrow screens (<= 860px) and obeys all 8 aesthetics.
 */

import { PRIVATE_PROTOTYPE_ENABLED } from 'virtual:private-prototype';
import { getPuzzleProgressSnapshot } from '../data/puzzleLadder.js';

export class GamesHUD {
  constructor({
    onSelectProject,
    onEnterPuzzleHub,
    onLaunchPrivatePrototype,
  } = {}) {
    this.callbacks = {
      onSelectProject: typeof onSelectProject === 'function' ? onSelectProject : null,
      onEnterPuzzleHub: typeof onEnterPuzzleHub === 'function' ? onEnterPuzzleHub : null,
      onLaunchPrivatePrototype:
        typeof onLaunchPrivatePrototype === 'function' ? onLaunchPrivatePrototype : null,
    };

    this.selectedProjectId = 'hypergraph-puzzles';
    this.progress = getPuzzleProgressSnapshot();
    this.collapsed = typeof window !== 'undefined' ? window.innerWidth <= 860 : false;
    this._userToggledCollapse = false;

    this._buildDOM();
    this._render();
  }

  _buildDOM() {
    this.root = document.createElement('aside');
    this.root.className = 'games-hud';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Games Hub Controls');

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => e.stopPropagation());
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    document.body.appendChild(this.root);
  }

  show() {
    this.progress = getPuzzleProgressSnapshot();
    if (!this._userToggledCollapse && typeof window !== 'undefined') {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root.hidden = false;
    this._render();
  }

  hide() {
    this.root.hidden = true;
  }

  setSelectedProject(projectId) {
    if (!projectId) return;
    this.selectedProjectId = projectId;
    this._render();
  }

  setProgress(progressSnap) {
    this.progress = progressSnap || getPuzzleProgressSnapshot();
    if (!this.root.hidden) {
      this._render();
    }
  }

  _render() {
    const p = this.progress;
    const isPuzzles = this.selectedProjectId === 'hypergraph-puzzles';

    this.root.classList.toggle('is-collapsed', this.collapsed);

    const devButtonMarkup =
      PRIVATE_PROTOTYPE_ENABLED && !isPuzzles
        ? `<button type="button" class="games-hud__btn games-hud__btn--dev" data-action="launch-dev-proto">[LOCAL DEV] Launch Private Build &rarr;</button>`
        : '';

    const detailCard = isPuzzles
      ? `
        <div class="games-hud__detail">
          <div class="games-hud__detail-top">
            <span class="games-hud__badge games-hud__badge--live">PLAYABLE</span>
            <span class="games-hud__meta">${p.solvedCount}/${p.total} SOLVED &middot; ${p.strictCount} STRICT</span>
          </div>
          <h3 class="games-hud__detail-title">Hypergraph Puzzle Constellation</h3>
          <p class="games-hud__detail-desc">
            Reconstruct canonical T<sub>0</sub> hypergraph incidence matrices by sight and Web Audio resonance across 12 progressively structured 3D stages.
          </p>
          <div class="games-hud__progress-track" aria-hidden="true">
            <div class="games-hud__progress-fill" style="width:${p.percent}%;"></div>
          </div>
          <button type="button" class="games-hud__btn games-hud__btn--primary" data-action="enter-puzzles">
            Enter 3D Puzzle Hub &rarr;
          </button>
        </div>
      `
      : `
        <div class="games-hud__detail games-hud__detail--sealed">
          <div class="games-hud__detail-top">
            <span class="games-hud__badge games-hud__badge--sealed">SEALED // RESTRICTED</span>
            <span class="games-hud__meta">STATUS: PRIVATE R&amp;D</span>
          </div>
          <h3 class="games-hud__detail-title">CLASSIFIED // PROTOTYPE 02</h3>
          <p class="games-hud__detail-desc">
            Unannounced interactive 3D project currently sealed in private development. Public telemetry, specifications, and release window remain redacted.
          </p>
          <div class="games-hud__redacted-bar" aria-hidden="true">
            <span>CLEARANCE LOCKED</span>
            <span>&#x2588;&#x2588;&#x2588;&#x2588;&#x2588;&#x2588;&#x2588;</span>
          </div>
          ${devButtonMarkup}
        </div>
      `;

    this.root.innerHTML = `
      <div class="games-hud__header">
        <div>
          <span class="games-hud__eyebrow">PLAYABLE HYPERGRAPH</span>
          <h2 class="games-hud__title">Games Hub</h2>
        </div>
        <button
          type="button"
          class="games-hud__collapse-btn"
          data-action="toggle-collapse"
          aria-expanded="${String(!this.collapsed)}"
          title="${this.collapsed ? 'Expand Games Hub panel' : 'Collapse Games Hub panel'}"
        >
          ${this.collapsed ? 'Expand +' : 'Minimize &minus;'}
        </button>
      </div>
      <div class="games-hud__body" ${this.collapsed ? 'hidden' : ''}>
        <div class="games-hud__roster" role="tablist" aria-label="Playable projects">
          <button
            type="button"
            class="games-hud__item ${isPuzzles ? 'is-active' : ''}"
            data-project="hypergraph-puzzles"
            role="tab"
            aria-selected="${String(isPuzzles)}"
          >
            <span class="games-hud__idx">01</span>
            <span class="games-hud__item-text">
              <strong>Hypergraph Puzzles</strong>
              <small>${p.solvedCount}/${p.total} stages solved</small>
            </span>
            <span class="games-hud__dot games-hud__dot--live"></span>
          </button>

          <button
            type="button"
            class="games-hud__item ${!isPuzzles ? 'is-active' : ''}"
            data-project="prototype-02"
            role="tab"
            aria-selected="${String(!isPuzzles)}"
          >
            <span class="games-hud__idx">02</span>
            <span class="games-hud__item-text">
              <strong>CLASSIFIED // PROTOTYPE 02</strong>
              <small>Sealed &middot; In Development</small>
            </span>
            <span class="games-hud__dot games-hud__dot--sealed"></span>
          </button>
        </div>

        ${detailCard}
      </div>
    `;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', () => {
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this._render();
    });

    this.root.querySelectorAll('[data-project]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.project;
        this.selectedProjectId = id;
        this._render();
        this.callbacks.onSelectProject?.(id);
      });
    });

    this.root.querySelector('[data-action="enter-puzzles"]')?.addEventListener('click', () => {
      this.callbacks.onEnterPuzzleHub?.();
    });

    this.root.querySelector('[data-action="launch-dev-proto"]')?.addEventListener('click', () => {
      this.callbacks.onLaunchPrivatePrototype?.();
    });
  }

  dispose() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
