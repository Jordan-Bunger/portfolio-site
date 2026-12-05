/**
 * PuzzleHubHUD — Collapsible Constellation Inspector & Tier Filter HUD (/games/puzzles)
 *
 * Displays live constellation progress, tier filter pills (All + 4 complexity tiers),
 * selected stage combinatorial metadata, 1-click stage launch into HypergraphScene,
 * and a clean return button back to the Games Hub (/games).
 */

import {
  PUZZLE_TIERS,
  getEnrichedPuzzleStages,
  getPuzzleProgressSnapshot,
  normalizePuzzleTierFilter,
} from '../data/puzzleLadder.js';

export class PuzzleHubHUD {
  constructor({
    onSelectTier,
    onSelectStage,
    onLaunchStage,
    onBackToGames,
  } = {}) {
    this.callbacks = {
      onSelectTier: typeof onSelectTier === 'function' ? onSelectTier : null,
      onSelectStage: typeof onSelectStage === 'function' ? onSelectStage : null,
      onLaunchStage: typeof onLaunchStage === 'function' ? onLaunchStage : null,
      onBackToGames: typeof onBackToGames === 'function' ? onBackToGames : null,
    };

    this.stages = getEnrichedPuzzleStages();
    this.progress = getPuzzleProgressSnapshot();
    this.activeTier = 'all';
    this.selectedStageId = this.progress.nextUnsolvedId || this.stages[0]?.id || 'e0-empty';
    this.collapsed = typeof window !== 'undefined' ? window.innerWidth <= 860 : false;
    this._userToggledCollapse = false;

    this._buildDOM();
    this._render();
  }

  _buildDOM() {
    this.root = document.createElement('aside');
    this.root.className = 'puzzle-hub-hud';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '3D Puzzle Constellation Inspector');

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

  setState({ tier, stageId, progress } = {}) {
    if (tier !== undefined) this.activeTier = normalizePuzzleTierFilter(tier);
    if (stageId !== undefined && stageId) this.selectedStageId = stageId;
    if (progress) this.progress = progress;
    if (!this.root.hidden) {
      this._render();
    }
  }

  _render() {
    const p = this.progress;
    const selected =
      this.stages.find((s) => s.id === this.selectedStageId) || this.stages[0];
    const isSolved = p.solvedSet.has(selected.id);
    const isStrict = p.strictSet.has(selected.id);

    this.root.classList.toggle('is-collapsed', this.collapsed);

    const tierPills = [
      `<button type="button" class="ph-pill ${this.activeTier === 'all' ? 'is-active' : ''}" data-tier="all">All (${this.stages.length})</button>`,
      ...PUZZLE_TIERS.map(
        (t) =>
          `<button type="button" class="ph-pill ${this.activeTier === t.id ? 'is-active' : ''}" data-tier="${t.id}" style="--tier-accent:${t.accent};">${t.shortLabel}</button>`
      ),
    ].join('');

    const visibleStages =
      this.activeTier === 'all'
        ? this.stages
        : this.stages.filter((s) => s.tierId === this.activeTier);

    const stageGrid = visibleStages
      .map((st) => {
        const solved = p.solvedSet.has(st.id);
        const strict = p.strictSet.has(st.id);
        const isNext = st.id === p.nextUnsolvedId && !solved;
        const isSel = st.id === selected.id;
        const glyph = strict ? '★' : solved ? '✓' : isNext ? '◎' : '';
        return `
          <button
            type="button"
            class="ph-stage-chip ${isSel ? 'is-selected' : ''} ${solved ? 'is-solved' : ''} ${strict ? 'is-strict' : ''} ${isNext ? 'is-next' : ''}"
            data-stage-select="${st.id}"
            title="Stage ${st.stageNumber}: ${st.shortTitle} (${st.numEdges}E × ${st.numVertices}V)"
          >
            <span>${String(st.stageNumber).padStart(2, '0')}</span>
            ${glyph ? `<span class="ph-stage-chip__mark">${glyph}</span>` : ''}
          </button>
        `;
      })
      .join('');

    const statusBadge = isStrict
      ? `<span class="ph-status ph-status--strict">&#9733; STRICT CANONICAL</span>`
      : isSolved
      ? `<span class="ph-status ph-status--solved">&#10003; SOLVED</span>`
      : selected.id === p.nextUnsolvedId
      ? `<span class="ph-status ph-status--next">&#9678; NEXT RECOMMENDED</span>`
      : `<span class="ph-status ph-status--unsolved">UNSOLVED</span>`;

    this.root.innerHTML = `
      <div class="ph-header">
        <div>
          <span class="ph-eyebrow">3D PUZZLE CONSTELLATION</span>
          <h2 class="ph-title">${p.solvedCount} / ${p.total} Solved</h2>
        </div>
        <div class="ph-header-actions">
          <button type="button" class="ph-back-btn" data-action="back-games">&larr; Games</button>
          <button
            type="button"
            class="ph-collapse-btn"
            data-action="toggle-collapse"
            aria-expanded="${String(!this.collapsed)}"
          >
            ${this.collapsed ? '+' : '&minus;'}
          </button>
        </div>
      </div>

      <div class="ph-body" ${this.collapsed ? 'hidden' : ''}>
        <div class="ph-progress-bar" aria-hidden="true">
          <div class="ph-progress-fill" style="width:${p.percent}%;"></div>
        </div>

        <div class="ph-tier-pills">${tierPills}</div>

        <div class="ph-stage-grid">${stageGrid}</div>

        <div class="ph-detail">
          <div class="ph-detail-top">
            <span class="ph-stage-eyebrow">STAGE ${String(selected.stageNumber).padStart(2, '0')} &middot; ${selected.tierShortLabel}</span>
            ${statusBadge}
          </div>
          <h3 class="ph-detail-title">${selected.shortTitle}</h3>
          <div class="ph-detail-meta">
            <span>${selected.numEdges}E &times; ${selected.numVertices}V</span>
            <span>&middot;</span>
            <span>${selected.family}</span>
          </div>
          <p class="ph-detail-hint">${selected.hint}</p>
          <div class="ph-detail-actions">
            <button type="button" class="ph-btn ph-btn--primary" data-action="launch-selected">
              ${isSolved ? 'Replay Stage &rarr;' : 'Launch Puzzle &rarr;'}
            </button>
            ${
              p.nextUnsolvedId && p.nextUnsolvedId !== selected.id && p.solvedCount < p.total
                ? `<button type="button" class="ph-btn" data-action="launch-next">Next Unsolved &rarr;</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', () => {
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this._render();
    });

    this.root.querySelector('[data-action="back-games"]')?.addEventListener('click', () => {
      this.callbacks.onBackToGames?.();
    });

    this.root.querySelectorAll('[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTier = btn.dataset.tier;
        this.activeTier = normalizePuzzleTierFilter(nextTier);
        this._render();
        this.callbacks.onSelectTier?.(this.activeTier);
      });
    });

    this.root.querySelectorAll('[data-stage-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.stageSelect;
        this.selectedStageId = id;
        this._render();
        this.callbacks.onSelectStage?.(id);
      });
    });

    this.root.querySelector('[data-action="launch-selected"]')?.addEventListener('click', () => {
      this.callbacks.onLaunchStage?.(selected.id);
    });

    this.root.querySelector('[data-action="launch-next"]')?.addEventListener('click', () => {
      this.callbacks.onLaunchStage?.(p.nextUnsolvedId);
    });
  }

  dispose() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
