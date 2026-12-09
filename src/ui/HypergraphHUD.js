/**
 * HypergraphHUD — Encyclopedia, Matrix-Aligned Notation, Dual Comparison,
 * Interactive Sound Canonicalization Parameters, Dual-Mode Puzzle, & DB Uploader
 */

import '../styles/hypergraph-hud.css';
import {
  HYPERGRAPH_CATALOG,
  PROPERTY_ALGORITHMS,
  areIsomorphic,
  findRelatedHypergraphs,
  formatMatrixAlignedRows,
  getHypergraphById,
  matrixEquals,
  matrixToWord,
} from '../math/hypergraphs.js';
import { getEdgeColorCss } from '../math/hypergraphLayout3D.js';
import { HYPERGRAPH_DB_PRESETS, parseHypergraphDatabase } from '../math/hypergraphImport.js';
import {
  ROOT_PITCHES,
  SCALE_MODES,
  TIMBRE_PRESETS,
  hypergraphAudio,
} from '../audio/hypergraphAudio.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { achievements } from '../services/achievements.js';
import { resolveGalleryIdForProperty } from '../math/propertyGalleries.js';
import {
  INVARIANT_METADATA,
  getInvariantsForHypergraph,
} from '../math/hypergraphInvariants.js';
import {
  copyTextToClipboard,
  downloadTextFile,
  exportToBitstring,
  exportToHMetis,
  exportToJSON,
  exportToLatexTikZ,
  exportToSageHyperNetX,
  getExportFilename,
} from '../math/hypergraphExport.js';
import {
  LISSAJOUS_PRESETS,
  RANDOM_MODE_DEFAULTS,
  REPEAT_DISTRIBUTIONS,
  SPACING_MODES,
  buildCurvePreviewPoints,
  describeRepeatDistribution,
} from '../math/stochasticRhythm.js';
import {
  PUZZLE_LADDER_IDS,
  getPuzzleProgressSnapshot,
  getPuzzleStageIndex,
  markPuzzleSolved,
  puzzleProgress,
  subscribePuzzleProgress,
} from '../data/puzzleLadder.js';
import { subscribeLocale, t } from '../services/i18n.js';

function buildAlignedMatrixHTML(matrix, { activeRow = -1, activeVertices = [], edgeColors = true } = {}) {
  const { numCols, rows } = formatMatrixAlignedRows(matrix);
  if (numCols === 0 || rows.length === 0) {
    return `<div class="hg-empty-notation hg-muted-note">∅ (Empty Hypergraph · 0 vertices · 0 hyperedges)</div>`;
  }

  if (numCols > 12 || rows.length > 10) {
    return `
      <div class="hg-muted-note">
        Large incidence matrix (${rows.length} hyperedges × ${numCols} vertices).<br/>
        Canonical word preview: <code class="hg-inline-code">${matrixToWord(matrix).slice(0, 64)}${matrixToWord(matrix).length > 64 ? '…' : ''}</code>
      </div>
    `;
  }

  const gridTemplate = `14px repeat(${numCols}, minmax(26px, 1fr))`;
  const activeVertSet = new Set(activeVertices);

  const colHeaders = Array.from(
    { length: numCols },
    (_, j) =>
      `<span class="hg-col-hdr ${activeVertSet.has(j) ? 'is-active' : ''}" data-col-hover="${j}">${j + 1}</span>`
  ).join('');

  const rowMarkup = rows
    .map((r) => {
      const color = edgeColors ? getEdgeColorCss(r.rowIndex) : '#38bdf8';
      const isStep = r.rowIndex === activeRow;
      const cellsHtml = r.cells
        .map((cell) => {
          const openBrace = cell.isFirst ? '<span class="hg-brace">{</span>' : '';
          const closeBrace = cell.isLast ? '<span class="hg-brace">}</span>' : '';
          if (cell.state === 'vertex') {
            const colAct = activeVertSet.has(cell.colIndex) ? 'is-col-active' : '';
            return `<span class="hg-cell hg-cell--vertex ${colAct}" data-col-hover="${cell.colIndex}">${openBrace}${cell.vertexNumber}${closeBrace}</span>`;
          }
          if (cell.state === 'bridge') {
            return `<span class="hg-cell hg-cell--bridge" data-col-hover="${cell.colIndex}">···</span>`;
          }
          return `<span class="hg-cell hg-cell--empty">&nbsp;</span>`;
        })
        .join('');

      return `
        <div class="hg-matrix-row ${isStep ? 'is-step-active' : ''}" data-row-hover="${r.rowIndex}" style="grid-template-columns:${gridTemplate};">
          <span class="hg-row-swatch" style="background:${color};box-shadow:0 0 6px ${color};"></span>
          ${cellsHtml}
        </div>
      `;
    })
    .join('');

  return `
    <div class="hg-matrix-grid">
      <div class="hg-matrix-colheaders" style="grid-template-columns:${gridTemplate};">
        <span></span>
        ${colHeaders}
      </div>
      ${rowMarkup}
    </div>
  `;
}

export class HypergraphHUD {
  constructor({
    onSelectHypergraph,
    onToggleDual,
    onTogglePlay,
    onAuditionDual,
    onHoverRow,
    onHoverCol,
    onPuzzleStateChange,
    onPuzzleSolved,
    onLoadDatabase,
    onLayoutModeChange,
    onNavigateOps,
    onNavigateCube,
    onNavigatePropertyGrid,
    onNavigateFavorites,
    onNavigateSoundProof,
    onNavigateConjectures,
    onNavigateVisualProofs,
    onNavigateTransversalOp,
    onNavigateBooleanSieve,
    onNavigatePuzzleHub,
    onNavigateGamesHub,
    onSelectWitness,
    onRandomConfigChange,
    onToggleRandomMode,
    onResampleRandomNow,
    onLayoutChange,
  } = {}) {
    this.callbacks = {
      onSelectHypergraph,
      onToggleDual,
      onTogglePlay,
      onAuditionDual,
      onHoverRow,
      onHoverCol,
      onPuzzleStateChange,
      onPuzzleSolved,
      onLoadDatabase,
      onLayoutModeChange,
      onNavigateOps,
      onNavigateCube,
      onNavigatePropertyGrid,
      onNavigateFavorites,
      onNavigateSoundProof,
      onNavigateConjectures,
      onNavigateVisualProofs,
      onNavigateTransversalOp,
      onNavigateBooleanSieve,
      onNavigatePuzzleHub,
      onNavigateGamesHub,
      onSelectWitness,
      onRandomConfigChange,
      onToggleRandomMode,
      onResampleRandomNow,
      onLayoutChange,
    };

    this.root = null;
    this.panelEl = null;
    this.bodyEl = null;
    this._mounted = false;
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
    this.activeTab = 'encyclopedia'; // 'encyclopedia' | 'puzzle' | 'database'
    this.soundDrawerOpen = false;
    this.randomDrawerOpen = false;
    // Calm progressive disclosure defaults: secondary Workbench / Invariants / Properties drawers collapsed on load
    this.workbenchDrawerOpen = false;
    this.invariantsDrawerOpen = false;
    this.propertiesDrawerOpen = false;
    this.exportFeedback = '';
    this._exportFeedbackTimer = null;
    this.selectedPropertyKey = null;
    this.activeWitnessKey = null;
    this.witnessOverlay = null;
    this.randomState = {
      config: { ...RANDOM_MODE_DEFAULTS },
      currentLoop: 1,
      targetN: RANDOM_MODE_DEFAULTS.fixedN,
      sampleCount: 0,
    };
    this._lastTiming = null;

    this.currentHypergraph = null;
    this.dualCompareOpen = false;
    this.isPlaying = false;
    this.auditionPhase = null;
    this.activeStepRow = -1;
    this.activeStepVertices = [];

    // Puzzle state (backed by shared persistent src/data/puzzleLadder.js store)
    this.puzzleIndex = 0;
    this.puzzleMatchMode = 'isomorphic'; // 'isomorphic' | 'strict'
    this.puzzleBlindAudio = false;
    this.puzzleUserMatrix = [];
    this.puzzleFeedback = null;
    this.puzzleSolvedSet = getPuzzleProgressSnapshot().solvedSet;
    this.puzzleStrictSet = getPuzzleProgressSnapshot().strictSet;
    this._unsubPuzzleProgress = subscribePuzzleProgress((snap) => {
      this.puzzleSolvedSet = snap.solvedSet;
      this.puzzleStrictSet = snap.strictSet;
      if (this._mounted && this.activeTab === 'puzzle') {
        this._renderBody();
      }
    });

    // Database state
    this.dbParsed = null;
    this.dbUseT0 = true;
    this.dbLayoutMode = 'force-hull-3d';
    this.dbError = null;

    this._unsubBookmarks = null;
    this._unsubAudioState = null;
    this._unsubAudioParams = null;
  }

  isCollapsed() {
    return this.collapsed;
  }

  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || this.collapsed || viewportWidth <= 960) return 0;
    return (this.panelEl?.offsetWidth || Math.min(410, viewportWidth * 0.37)) + 32;
  }

  mount() {
    if (this._mounted) return;

    this.root = document.createElement('div');
    this.root.id = 'hypergraph-hud';
    this.root.className = 'hypergraph-hud';
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root.innerHTML = `
      <aside class="hypergraph-panel ${this.collapsed ? 'is-collapsed' : ''}" data-panel aria-label="Hypergraph Encyclopedia and Controls">
        <div class="hypergraph-panel__topbar">
          <div class="hypergraph-mode-tabs" role="tablist">
            <button type="button" class="hypergraph-tab-btn is-active" data-tab="encyclopedia">${t('crumb.hypergraphs', null, 'Encyclopedia')}</button>
            <button type="button" class="hypergraph-tab-btn" data-tab="puzzle">${t('wb.puzzleMode', null, 'Puzzle')}</button>
            <button type="button" class="hypergraph-tab-btn" data-tab="database">${t('wb.dbUpload', null, 'DB Engine')}</button>
          </div>
          <span class="hypergraph-collapsed-summary" data-collapsed-summary ${this.collapsed ? '' : 'hidden'}></span>
          <div class="hypergraph-topbar-actions">
            <button type="button" class="hypergraph-mini-btn hypergraph-collapsed-play" data-action="collapsed-play" title="Play / Stop Sound" ${this.collapsed ? '' : 'hidden'}>▶</button>
            <button type="button" class="hypergraph-mini-btn hypergraph-topbar-nav" data-action="quiz-me" title="Launch contextual 3-question 3D Hypergraph Tutor Quiz">🎓 Quiz</button>
            <button type="button" class="hypergraph-mini-btn hypergraph-topbar-nav" data-action="go-cube" title="${t('crumb.relationCube', null, 'Relation Cube')}">${t('crumb.relationCube', null, 'Cube')}</button>
            <button type="button" class="hypergraph-mini-btn hypergraph-topbar-nav" data-action="go-ops" title="${t('crumb.ops', null, 'Operations')}">${t('crumb.ops', null, 'Ops')}</button>
            <button type="button" class="hypergraph-mini-btn hypergraph-topbar-nav" data-action="go-favs" data-fav-btn title="${t('crumb.favorites', null, 'Favorites')}">★ 0</button>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Panel' : 'Collapse Panel'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>
        <div class="hypergraph-panel__body" data-body ${this.collapsed ? 'hidden' : ''}></div>
      </aside>
    `;

    document.body.appendChild(this.root);
    this.panelEl = this.root.querySelector('[data-panel]');
    this.bodyEl = this.root.querySelector('[data-body]');
    this.favBtnEl = this.root.querySelector('[data-fav-btn]');
    this.collapseBtnEl = this.root.querySelector('[data-action="toggle-collapse"]');
    this.collapsedSummaryEl = this.root.querySelector('[data-collapsed-summary]');
    this.collapsedPlayBtnEl = this.root.querySelector('[data-action="collapsed-play"]');
    this.tabBtns = Array.from(this.root.querySelectorAll('[data-tab]'));

    this.tabBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.collapsed) this.setCollapsed(false);
        this.setTab(btn.dataset.tab);
      });
    });

    this.collapsedPlayBtnEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePlay?.();
    });

    this.root.querySelector('[data-action="quiz-me"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.dispatchEvent(new CustomEvent('portfolio:open-tutor-quiz', { detail: { domain: 'hypergraphs' } }));
    });

    this.root.querySelector('[data-action="go-cube"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateCube?.();
    });

    this.root.querySelector('[data-action="go-ops"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateOps?.();
    });

    this.favBtnEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateFavorites?.();
    });

    this.collapseBtnEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.setCollapsed(!this.collapsed);
    });

    this._syncFavCount();
    this._syncCollapsedSummary();
    this._unsubBookmarks = hypergraphBookmarks.subscribe(() => this._syncFavCount());
    this._unsubAudioState = hypergraphAudio.subscribeState(({ isPlaying, auditionPhase }) => {
      this.isPlaying = isPlaying;
      this.auditionPhase = auditionPhase;
      this._syncCollapsedSummary();
      this._renderBody();
    });
    this._unsubAudioParams = hypergraphAudio.subscribeParams((params) => {
      if (!this.soundDrawerOpen) return;
      // Avoid replacing active range inputs mid-drag; only re-render on structural changes
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' && document.activeElement?.type === 'range') {
        this._updateCurvePreviewInPlace(params);
        return;
      }
      this._renderBody();
    });

    this._unsubLocale = subscribeLocale(() => {
      if (!this._mounted || !this.root) return;
      const setBtn = (sel, key, fb) => {
        const el = this.root.querySelector(sel);
        if (el) el.textContent = t(key, null, fb);
      };
      setBtn('[data-tab="encyclopedia"]', 'crumb.hypergraphs', 'Encyclopedia');
      setBtn('[data-tab="puzzle"]', 'wb.puzzleMode', 'Puzzle');
      setBtn('[data-tab="database"]', 'wb.dbUpload', 'DB Engine');
      setBtn('[data-action="go-cube"]', 'crumb.relationCube', 'Cube');
      setBtn('[data-action="go-ops"]', 'crumb.ops', 'Ops');
      this._renderBody();
    });

    this._mounted = true;
    this._renderBody();
  }

  _syncFavCount() {
    if (this.favBtnEl) {
      this.favBtnEl.textContent = `★ ${hypergraphBookmarks.count()}`;
    }
  }

  _syncCollapsedSummary() {
    if (this.collapsedSummaryEl) {
      const h = this.currentHypergraph || HYPERGRAPH_CATALOG[3];
      this.collapsedSummaryEl.textContent = h ? `${h.name} · ${h.word}` : 'Hypergraphs';
      this.collapsedSummaryEl.hidden = !this.collapsed;
    }
    if (this.collapsedPlayBtnEl) {
      this.collapsedPlayBtnEl.hidden = !this.collapsed;
      this.collapsedPlayBtnEl.textContent = this.isPlaying ? '■' : '▶';
    }
  }

  setCollapsed(collapsed) {
    this.collapsed = Boolean(collapsed);
    if (!this._mounted) return;
    this.panelEl.classList.toggle('is-collapsed', this.collapsed);
    this.bodyEl.hidden = this.collapsed;
    this.collapseBtnEl.textContent = this.collapsed ? '+' : '−';
    this.collapseBtnEl.setAttribute('aria-expanded', String(!this.collapsed));
    this.collapseBtnEl.title = this.collapsed ? 'Expand Panel' : 'Collapse Panel';
    this._syncCollapsedSummary();
    this.callbacks.onLayoutChange?.(true);
  }

  setTab(tab) {
    if (tab === this.activeTab) return;
    this.activeTab = tab;
    this.tabBtns?.forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));

    if (tab === 'puzzle') {
      this._initPuzzleStage(this.puzzleIndex);
    } else {
      this.callbacks.onPuzzleStateChange?.({ active: false, blindAudio: false });
    }

    this._renderBody();
    this.callbacks.onLayoutChange?.(true);
  }

  setHypergraph(
    hypergraph,
    {
      dualCompareOpen = this.dualCompareOpen,
      activeWitnessKey = this.activeWitnessKey,
      witnessOverlay = this.witnessOverlay,
    } = {}
  ) {
    this.currentHypergraph = hypergraph;
    this.dualCompareOpen = Boolean(dualCompareOpen);
    this.activeWitnessKey = activeWitnessKey || null;
    this.witnessOverlay = witnessOverlay || null;
    if (this.activeWitnessKey || this.witnessOverlay) {
      this.invariantsDrawerOpen = true;
    }
    this.activeStepRow = -1;
    this.activeStepVertices = [];
    this._syncCollapsedSummary();
    if (this._mounted) this._renderBody();
  }

  _flashExportFeedback(msg) {
    this.exportFeedback = msg;
    clearTimeout(this._exportFeedbackTimer);
    const el = this.bodyEl?.querySelector('[data-export-feedback]');
    if (el) {
      el.textContent = msg;
      el.hidden = !msg;
    }
    this._exportFeedbackTimer = setTimeout(() => {
      this.exportFeedback = '';
      const target = this.bodyEl?.querySelector('[data-export-feedback]');
      if (target) {
        target.textContent = '';
        target.hidden = true;
      }
    }, 2400);
  }

  setRandomState(state) {
    if (!state) return;
    this.randomState = state;
    if (this._mounted && this.activeTab === 'encyclopedia') {
      // Lightweight in-place status update when drawer isn't changing structure,
      // or full re-render if enabled state / distribution changed
      const statusEl = this.bodyEl?.querySelector('[data-random-live-status]');
      const btnEl = this.bodyEl?.querySelector('[data-action="toggle-random-mode"]');
      if (statusEl && btnEl && btnEl.dataset.enabled === String(state.config.enabled)) {
        statusEl.textContent = state.config.enabled
          ? `Loop ${state.currentLoop} / N=${state.targetN} · Draw #${state.sampleCount}`
          : describeRepeatDistribution(state.config);
      } else {
        this._renderBody();
      }
    }
  }

  setStepHighlight(rowIndex, activeVertices, timing = null) {
    this.activeStepRow = rowIndex;
    this.activeStepVertices = activeVertices || [];
    if (timing) this._lastTiming = timing;
    if (!this._mounted || this.activeTab !== 'encyclopedia') return;

    // Lightweight in-place DOM highlight to avoid full re-render on every musical beat
    const primaryBox = this.bodyEl?.querySelector('[data-primary-notation]');
    if (primaryBox) {
      const rows = primaryBox.querySelectorAll('[data-row-hover]');
      rows.forEach((r) => {
        const idx = Number(r.dataset.rowHover);
        r.classList.toggle('is-step-active', idx === rowIndex && this.auditionPhase !== 'H*');
      });
      const activeSet = new Set(this.activeStepVertices);
      primaryBox.querySelectorAll('[data-col-hover]').forEach((el) => {
        const c = Number(el.dataset.colHover);
        const isAct = activeSet.has(c) && this.auditionPhase !== 'H*';
        el.classList.toggle('is-active', isAct && el.classList.contains('hg-col-hdr'));
        el.classList.toggle('is-col-active', isAct && el.classList.contains('hg-cell--vertex'));
      });
    }

    const dualBox = this.bodyEl?.querySelector('[data-dual-notation]');
    if (dualBox) {
      dualBox.querySelectorAll('[data-row-hover]').forEach((r) => {
        const idx = Number(r.dataset.rowHover);
        r.classList.toggle('is-step-active', idx === rowIndex && this.auditionPhase === 'H*');
      });
    }

    // Live in-place update of Curve / Lissajous SVG tracer dot & instantaneous ms readout
    if (timing) {
      const readoutEl = this.bodyEl?.querySelector('[data-rhythm-live-readout]');
      if (readoutEl) {
        readoutEl.textContent = `${timing.durationMs} ms · ${timing.effectiveBpm} BPM (×${timing.multiplier.toFixed(2)})`;
      }
      const dotEl = this.bodyEl?.querySelector('[data-curve-tracer]');
      if (dotEl && timing.curvePoint) {
        const W = 200;
        const H = 68;
        const pad = 10;
        const cx = pad + ((timing.curvePoint.x + 1) * 0.5) * (W - pad * 2);
        const yVal =
          timing.mode === 'lissajous'
            ? timing.curvePoint.y
            : Math.max(-1, Math.min(1, Math.log2(1 / Math.max(0.18, timing.multiplier))));
        const cy = pad + ((1 - yVal) * 0.5) * (H - pad * 2);
        dotEl.setAttribute('cx', cx.toFixed(1));
        dotEl.setAttribute('cy', cy.toFixed(1));
      }
    }
  }

  openPuzzleStageById(stageId) {
    const idx = getPuzzleStageIndex(stageId);
    this.puzzleIndex = idx >= 0 ? idx : 0;
    this.activeTab = 'puzzle';
    this.collapsed = false;
    if (this.panelEl) {
      this.panelEl.classList.remove('is-collapsed');
    }
    this.tabBtns?.forEach((b) => b.classList.toggle('is-active', b.dataset.tab === 'puzzle'));
    this._initPuzzleStage(this.puzzleIndex);
    this._renderBody();
  }

  _initPuzzleStage(stageIdx) {
    const clamped = ((stageIdx % PUZZLE_LADDER_IDS.length) + PUZZLE_LADDER_IDS.length) % PUZZLE_LADDER_IDS.length;
    this.puzzleIndex = clamped;
    const target = getHypergraphById(PUZZLE_LADDER_IDS[clamped]);
    puzzleProgress.setLastStage(target.id);
    this.puzzleFeedback = null;

    if (target.numEdges === 0) {
      this.puzzleUserMatrix = [];
    } else {
      this.puzzleUserMatrix = Array.from({ length: target.numEdges }, () =>
        new Array(target.numVertices).fill(0)
      );
    }

    this.callbacks.onSelectHypergraph?.(target, { fromPuzzle: true });
    this.callbacks.onPuzzleStateChange?.({
      active: true,
      blindAudio: this.puzzleBlindAudio,
      target,
    });
  }

  _renderBody() {
    if (!this._mounted || !this.bodyEl) return;

    if (this.activeTab === 'encyclopedia') {
      this._renderEncyclopediaTab();
    } else if (this.activeTab === 'puzzle') {
      this._renderPuzzleTab();
    } else if (this.activeTab === 'database') {
      this._renderDatabaseTab();
    }
  }

  _updateCurvePreviewInPlace(params) {
    const drawer = this.bodyEl?.querySelector('[data-sound-drawer]');
    if (!drawer) return;
    const poly = drawer.querySelector('.hg-curve-line');
    if (!poly) return;
    const W = 200;
    const H = 68;
    const pad = 10;
    const preview = buildCurvePreviewPoints(params, 96);
    const polyPts = preview.points
      .map((pt) => {
        const x = pad + ((pt.x + 1) * 0.5) * (W - pad * 2);
        const y = pad + ((1 - pt.y) * 0.5) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    poly.setAttribute('points', polyPts);
    const titleEl = drawer.querySelector('[data-curve-title]');
    if (titleEl) {
      titleEl.textContent = preview.is2D
        ? `Lissajous (${params.lissajousA}:${params.lissajousB})`
        : 'Tempo Spacing Curve';
    }
  }

  _renderCurveOscilloscopeSVG(params) {
    const W = 200;
    const H = 68;
    const pad = 10;
    const preview = buildCurvePreviewPoints(params, 96);
    const polyPts = preview.points
      .map((pt) => {
        const x = pad + ((pt.x + 1) * 0.5) * (W - pad * 2);
        const y = pad + ((1 - pt.y) * 0.5) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    const lastPt = this._lastTiming?.curvePoint;
    const dotX = lastPt ? pad + ((lastPt.x + 1) * 0.5) * (W - pad * 2) : pad;
    const yVal = lastPt
      ? this._lastTiming.mode === 'lissajous'
        ? lastPt.y
        : Math.max(-1, Math.min(1, Math.log2(1 / Math.max(0.18, this._lastTiming.multiplier))))
      : 0;
    const dotY = pad + ((1 - yVal) * 0.5) * (H - pad * 2);

    return `
      <div class="hg-curve-scope">
        <div class="hg-row-between">
          <span class="hg-eyebrow hg-eyebrow--cyan" style="font-size:0.56rem;" data-curve-title>
            ${preview.is2D ? `Lissajous (${params.lissajousA}:${params.lissajousB})` : 'Tempo Spacing Curve'}
          </span>
          <span class="hg-curve-readout" data-rhythm-live-readout>
            ${this._lastTiming ? `${this._lastTiming.durationMs} ms · ${this._lastTiming.effectiveBpm} BPM (×${this._lastTiming.multiplier.toFixed(2)})` : `${Math.round(60000 / params.bpm)} ms · ${params.bpm} BPM`}
          </span>
        </div>
        <svg class="hg-curve-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
          <line x1="${pad}" y1="${H / 2}" x2="${W - pad}" y2="${H / 2}" class="hg-curve-axis" />
          ${preview.is2D ? `<line x1="${W / 2}" y1="${pad}" x2="${W / 2}" y2="${H - pad}" class="hg-curve-axis" />` : ''}
          <polyline points="${polyPts}" class="hg-curve-line" />
          <circle cx="${dotX.toFixed(1)}" cy="${dotY.toFixed(1)}" r="4.2" class="hg-curve-tracer" data-curve-tracer />
        </svg>
      </div>
    `;
  }

  _renderSoundDrawerHTML() {
    const params = hypergraphAudio.getParams();
    const scaleOptions = Object.values(SCALE_MODES)
      .map((s) => `<option value="${s.id}" ${s.id === params.scaleType ? 'selected' : ''}>${s.label}</option>`)
      .join('');
    const timbreOptions = Object.values(TIMBRE_PRESETS)
      .map((t) => `<option value="${t.id}" ${t.id === params.timbre ? 'selected' : ''}>${t.label}</option>`)
      .join('');
    const rootOptions = ROOT_PITCHES.map(
      (r) => `<option value="${r.freq}" ${Math.abs(r.freq - params.rootFreq) < 0.5 ? 'selected' : ''}>${r.label}</option>`
    ).join('');

    const spacingGroups = ['Canonical', 'Stochastic', 'Tempo Curves', 'Harmonic Curves'];
    const spacingOptGroups = spacingGroups
      .map((grp) => {
        const opts = SPACING_MODES.filter((m) => m.group === grp)
          .map((m) => `<option value="${m.id}" ${m.id === params.spacingMode ? 'selected' : ''}>${m.label}</option>`)
          .join('');
        return `<optgroup label="${grp}">${opts}</optgroup>`;
      })
      .join('');

    const activeSpacingMeta = SPACING_MODES.find((m) => m.id === params.spacingMode) || SPACING_MODES[0];
    const isNonRegular = params.spacingMode !== 'regular';
    const isCurve = ['accelerando', 'ritardando', 'sine-rubato', 'bouncing-ball', 'lissajous'].includes(
      params.spacingMode
    );
    const isLissajous = params.spacingMode === 'lissajous';

    const lissPresetBtns = LISSAJOUS_PRESETS.map(
      (lp, idx) =>
        `<button type="button" class="hg-pill ${params.lissajousA === lp.a && params.lissajousB === lp.b ? 'is-active' : ''}" data-liss-preset="${idx}">${lp.label}</button>`
    ).join('');

    const deltaPiLabel = `${(params.lissajousDelta / Math.PI).toFixed(2)}π`;

    return `
      <div class="hg-sound-drawer" data-sound-drawer ${this.soundDrawerOpen ? '' : 'hidden'}>
        <div class="hg-row-between">
          <span class="hg-eyebrow hg-eyebrow--cyan">Sound &amp; Rhythmic Curve Parameters</span>
          <button type="button" class="hg-pill" data-action="reset-audio">Reset Canonical</button>
        </div>
        <div class="hg-form-grid">
          <div class="hg-field hg-field--full">
            <label for="hg-scale-select">Scale / Pitch Mapping Mode</label>
            <select id="hg-scale-select" class="hg-select" data-audio-param="scaleType">${scaleOptions}</select>
          </div>
          <div class="hg-field">
            <label for="hg-timbre-select">Timbre</label>
            <select id="hg-timbre-select" class="hg-select" data-audio-param="timbre">${timbreOptions}</select>
          </div>
          <div class="hg-field">
            <label for="hg-root-select">Root Pitch</label>
            <select id="hg-root-select" class="hg-select" data-audio-param="rootFreq">${rootOptions}</select>
          </div>
          <div class="hg-field hg-field--full">
            <label for="hg-bpm-range">Base Tempo · <span data-bpm-val>${params.bpm}</span> BPM</label>
            <input id="hg-bpm-range" class="hg-range" type="range" min="45" max="160" step="1" value="${params.bpm}" data-audio-param="bpm" />
          </div>
          <div class="hg-field hg-field--full">
            <label for="hg-spacing-select">Step Spacing / Tempo Curve (${activeSpacingMeta.formula})</label>
            <select id="hg-spacing-select" class="hg-select" data-audio-param="spacingMode">${spacingOptGroups}</select>
          </div>
          ${
            isNonRegular
              ? `
            <div class="hg-field ${isCurve ? '' : 'hg-field--full'}">
              <label for="hg-depth-range">Modulation Depth · <span data-depth-val>${Math.round(params.spacingDepth * 100)}</span>%</label>
              <input id="hg-depth-range" class="hg-range" type="range" min="0" max="1" step="0.05" value="${params.spacingDepth}" data-audio-param="spacingDepth" />
            </div>
          `
              : ''
          }
          ${
            isCurve
              ? `
            <div class="hg-field">
              <label for="hg-rate-range">Curve Speed · <span data-rate-val>${params.curveRate.toFixed(2)}</span>×</label>
              <input id="hg-rate-range" class="hg-range" type="range" min="0.25" max="3.0" step="0.05" value="${params.curveRate}" data-audio-param="curveRate" />
            </div>
          `
              : ''
          }
          ${
            isLissajous
              ? `
            <div class="hg-field hg-field--full">
              <label>Lissajous Harmonic Presets (a : b)</label>
              <div class="hg-edge-pills">${lissPresetBtns}</div>
            </div>
            <div class="hg-field">
              <label for="hg-lissa-range">Freq a · <span data-lissa-val>${params.lissajousA}</span></label>
              <input id="hg-lissa-range" class="hg-range" type="range" min="1" max="9" step="1" value="${params.lissajousA}" data-audio-param="lissajousA" />
            </div>
            <div class="hg-field">
              <label for="hg-lissb-range">Freq b · <span data-lissb-val>${params.lissajousB}</span></label>
              <input id="hg-lissb-range" class="hg-range" type="range" min="1" max="9" step="1" value="${params.lissajousB}" data-audio-param="lissajousB" />
            </div>
            <div class="hg-field hg-field--full">
              <label for="hg-lissd-range">Phase Shift δ · <span data-lissd-val>${deltaPiLabel}</span></label>
              <input id="hg-lissd-range" class="hg-range" type="range" min="0" max="${Math.PI.toFixed(4)}" step="0.0785" value="${params.lissajousDelta}" data-audio-param="lissajousDelta" />
            </div>
          `
              : ''
          }
        </div>
        ${isNonRegular ? this._renderCurveOscilloscopeSVG(params) : ''}
        <label class="hg-checkbox-row">
          <span>Shared-Vertex Legato Sustain</span>
          <input type="checkbox" ${params.legatoSustain ? 'checked' : ''} data-audio-param="legatoSustain" />
        </label>
      </div>
    `;
  }

  _bindSoundDrawerEvents() {
    const drawer = this.bodyEl.querySelector('[data-sound-drawer]');
    if (!drawer) return;

    drawer.querySelector('[data-action="reset-audio"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hypergraphAudio.resetDefaults();
      this._renderBody();
    });

    drawer.querySelectorAll('[data-liss-preset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = LISSAJOUS_PRESETS[Number(btn.dataset.lissPreset)];
        if (preset) {
          hypergraphAudio.setParams({
            spacingMode: 'lissajous',
            lissajousA: preset.a,
            lissajousB: preset.b,
            lissajousDelta: preset.delta,
          });
          this._renderBody();
        }
      });
    });

    const numericKeys = new Set([
      'bpm',
      'rootFreq',
      'spacingDepth',
      'curveRate',
      'lissajousA',
      'lissajousB',
      'lissajousDelta',
    ]);

    drawer.querySelectorAll('[data-audio-param]').forEach((el) => {
      const key = el.dataset.audioParam;
      const evtName = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(evtName, (e) => {
        e.stopPropagation();
        let val;
        if (el.type === 'checkbox') val = el.checked;
        else if (numericKeys.has(key)) val = Number(el.value);
        else val = el.value;

        hypergraphAudio.setParams({ [key]: val });
        if (key === 'bpm') {
          const span = drawer.querySelector('[data-bpm-val]');
          if (span) span.textContent = String(val);
        } else if (key === 'spacingDepth') {
          const span = drawer.querySelector('[data-depth-val]');
          if (span) span.textContent = String(Math.round(val * 100));
        } else if (key === 'curveRate') {
          const span = drawer.querySelector('[data-rate-val]');
          if (span) span.textContent = Number(val).toFixed(2);
        } else if (key === 'lissajousA') {
          const span = drawer.querySelector('[data-lissa-val]');
          if (span) span.textContent = String(val);
        } else if (key === 'lissajousB') {
          const span = drawer.querySelector('[data-lissb-val]');
          if (span) span.textContent = String(val);
        } else if (key === 'lissajousDelta') {
          const span = drawer.querySelector('[data-lissd-val]');
          if (span) span.textContent = `${(val / Math.PI).toFixed(2)}π`;
        }
      });
    });
  }

  _renderRandomDrawerHTML() {
    const { config, currentLoop, targetN, sampleCount } = this.randomState;
    const distMeta = REPEAT_DISTRIBUTIONS.find((d) => d.id === config.distType) || REPEAT_DISTRIBUTIONS[0];

    const distOptions = REPEAT_DISTRIBUTIONS.map(
      (d) => `<option value="${d.id}" ${d.id === config.distType ? 'selected' : ''}>${d.label}</option>`
    ).join('');

    const poolOptions = [
      { id: 'catalog-nonempty', label: 'All Non-Empty T₀ Catalog (33)' },
      { id: 'catalog-all', label: 'Complete T₀ Catalog incl. ∅ (34)' },
      { id: 'catalog-3e', label: '3-Edge T₀ Only (29)' },
      { id: 'non-helly', label: 'Non-Helly Counterexamples Only' },
      { id: 'self-dual', label: 'Self-Dual Hypergraphs Only' },
      { id: 'catalog-plus-benchmarks', label: 'Catalog + Benchmarks (F₇, K₄⁽³⁾, Pasch)' },
    ]
      .map((p) => `<option value="${p.id}" ${p.id === config.pool ? 'selected' : ''}>${p.label}</option>`)
      .join('');

    let distParamsHtml = '';
    if (config.distType === 'fixed') {
      distParamsHtml = `
        <div class="hg-field hg-field--full">
          <label for="rnd-fixed-n">Repeats per Hypergraph (n) · <strong data-rnd-val="fixedN">${config.fixedN}</strong></label>
          <input id="rnd-fixed-n" class="hg-range" type="range" min="1" max="16" step="1" value="${config.fixedN}" data-rnd-param="fixedN" />
        </div>
      `;
    } else if (config.distType === 'uniform') {
      distParamsHtml = `
        <div class="hg-field">
          <label for="rnd-umin">Min a · <strong data-rnd-val="uniformMin">${config.uniformMin}</strong></label>
          <input id="rnd-umin" class="hg-range" type="range" min="1" max="10" step="1" value="${config.uniformMin}" data-rnd-param="uniformMin" />
        </div>
        <div class="hg-field">
          <label for="rnd-umax">Max b · <strong data-rnd-val="uniformMax">${config.uniformMax}</strong></label>
          <input id="rnd-umax" class="hg-range" type="range" min="1" max="16" step="1" value="${config.uniformMax}" data-rnd-param="uniformMax" />
        </div>
      `;
    } else if (config.distType === 'poisson') {
      distParamsHtml = `
        <div class="hg-field hg-field--full">
          <label for="rnd-plam">Rate λ · <strong data-rnd-val="poissonLambda">${Number(config.poissonLambda).toFixed(1)}</strong> (E[N] = ${(1 + Number(config.poissonLambda)).toFixed(1)})</label>
          <input id="rnd-plam" class="hg-range" type="range" min="0.2" max="8.0" step="0.2" value="${config.poissonLambda}" data-rnd-param="poissonLambda" />
        </div>
      `;
    } else if (config.distType === 'geometric') {
      distParamsHtml = `
        <div class="hg-field hg-field--full">
          <label for="rnd-gp">Switch Prob p · <strong data-rnd-val="geometricP">${Number(config.geometricP).toFixed(2)}</strong> (E[N] = ${(1 / Number(config.geometricP)).toFixed(1)})</label>
          <input id="rnd-gp" class="hg-range" type="range" min="0.10" max="0.90" step="0.05" value="${config.geometricP}" data-rnd-param="geometricP" />
        </div>
      `;
    } else if (config.distType === 'binomial') {
      distParamsHtml = `
        <div class="hg-field">
          <label for="rnd-bm">Trials m · <strong data-rnd-val="binomialTrials">${config.binomialTrials}</strong></label>
          <input id="rnd-bm" class="hg-range" type="range" min="1" max="14" step="1" value="${config.binomialTrials}" data-rnd-param="binomialTrials" />
        </div>
        <div class="hg-field">
          <label for="rnd-bp">Prob p · <strong data-rnd-val="binomialP">${Number(config.binomialP).toFixed(2)}</strong></label>
          <input id="rnd-bp" class="hg-range" type="range" min="0.10" max="0.90" step="0.05" value="${config.binomialP}" data-rnd-param="binomialP" />
        </div>
      `;
    } else if (config.distType === 'zipf') {
      distParamsHtml = `
        <div class="hg-field">
          <label for="rnd-zs">Exponent s · <strong data-rnd-val="zipfExponent">${Number(config.zipfExponent).toFixed(2)}</strong></label>
          <input id="rnd-zs" class="hg-range" type="range" min="0.5" max="2.6" step="0.1" value="${config.zipfExponent}" data-rnd-param="zipfExponent" />
        </div>
        <div class="hg-field">
          <label for="rnd-zk">Max K · <strong data-rnd-val="zipfMax">${config.zipfMax}</strong></label>
          <input id="rnd-zk" class="hg-range" type="range" min="3" max="20" step="1" value="${config.zipfMax}" data-rnd-param="zipfMax" />
        </div>
      `;
    }

    const liveStatusText = config.enabled
      ? `Loop ${currentLoop} / N=${targetN} · Draw #${sampleCount}`
      : describeRepeatDistribution(config);

    return `
      <div class="hg-sound-drawer hg-random-drawer" data-random-drawer ${this.randomDrawerOpen ? '' : 'hidden'}>
        <div class="hg-row-between">
          <span class="hg-eyebrow hg-eyebrow--emerald">Stochastic Hypergraph Sampler (With Replacement)</span>
          <span class="hg-word-chip" data-random-live-status>${liveStatusText}</span>
        </div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn ${config.enabled ? 'hg-btn--primary is-active' : 'hg-btn--cyan'}" data-action="toggle-random-mode" data-enabled="${String(config.enabled)}">
            ${config.enabled ? '■ Stop Random Walk' : '▶ Start Random Walk'}
          </button>
          <button type="button" class="hg-btn" data-action="resample-random">↻ Resample Now</button>
        </div>

        <div class="hg-form-grid">
          <div class="hg-field hg-field--full">
            <label for="rnd-pool-sel">Sampling Pool (With Replacement)</label>
            <select id="rnd-pool-sel" class="hg-select" data-rnd-param="pool">${poolOptions}</select>
          </div>
          <div class="hg-field hg-field--full">
            <label for="rnd-dist-sel">Repeat Count N Distribution (${distMeta.formula})</label>
            <select id="rnd-dist-sel" class="hg-select" data-rnd-param="distType">${distOptions}</select>
          </div>
          ${distParamsHtml}
        </div>
        <p class="hg-muted-note">${distMeta.description}</p>
      </div>
    `;
  }

  _bindRandomDrawerEvents() {
    const drawer = this.bodyEl.querySelector('[data-random-drawer]');
    if (!drawer) return;

    drawer.querySelector('[data-action="toggle-random-mode"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleRandomMode?.();
    });

    drawer.querySelector('[data-action="resample-random"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onResampleRandomNow?.();
    });

    const numKeys = new Set([
      'fixedN',
      'uniformMin',
      'uniformMax',
      'poissonLambda',
      'geometricP',
      'binomialTrials',
      'binomialP',
      'zipfExponent',
      'zipfMax',
    ]);

    drawer.querySelectorAll('[data-rnd-param]').forEach((el) => {
      const key = el.dataset.rndParam;
      const evtName = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(evtName, (e) => {
        e.stopPropagation();
        const val = numKeys.has(key) ? Number(el.value) : el.value;
        this.callbacks.onRandomConfigChange?.({ [key]: val });
        if (key === 'distType' || key === 'pool') {
          this._renderBody();
        } else {
          const valEl = drawer.querySelector(`[data-rnd-val="${key}"]`);
          if (valEl) {
            valEl.textContent = Number.isInteger(val) ? String(val) : Number(val).toFixed(key === 'poissonLambda' ? 1 : 2);
          }
        }
      });
    });
  }

  _renderEncyclopediaTab() {
    const h = this.currentHypergraph || HYPERGRAPH_CATALOG[3];
    const props = h.properties;
    const isCatalog = h.source === 'catalog';
    const catIdx = isCatalog ? h.catalogIndex : -1;

    const edgeTabBtns = [0, 1, 2, 3]
      .map((eCount) => {
        const count = HYPERGRAPH_CATALOG.filter((c) => c.numEdges === eCount).length;
        const active = isCatalog && h.numEdges === eCount ? 'is-active' : '';
        return `<button type="button" class="hg-pill ${active}" data-jump-edges="${eCount}">${eCount}E (${count})</button>`;
      })
      .join('');

    const propSpecs = [
      { key: 'sameV', label: '|V|', value: String(h.numVertices), tone: '' },
      { key: 'sameE', label: '|E|', value: String(h.numEdges), tone: '' },
      { key: 'cubeClass', label: 'Cube', value: props.cubeClass.label, tone: '' },
      { key: 'selfDual', label: 'Self-Dual', value: props.isSelfDual ? 'Yes' : 'No', tone: props.isSelfDual ? 'true' : 'false' },
      { key: 'connected', label: 'Connected', value: props.isConnected ? 'Yes' : 'No', tone: props.isConnected ? 'true' : 'false' },
      { key: 'sperner', label: 'Sperner', value: props.isSperner ? 'Yes' : 'No', tone: props.isSperner ? 'true' : 'false' },
      { key: 'linear', label: 'Linear', value: props.isLinear ? 'Yes' : 'No', tone: props.isLinear ? 'true' : 'false' },
      {
        key: 'uniform',
        label: 'Uniform',
        value: props.isUniform ? (props.uniformRank !== null ? `${props.uniformRank}-Unif` : 'Yes') : 'No',
        tone: props.isUniform ? 'true' : 'false',
      },
      { key: 'helly', label: 'Helly', value: props.isHelly ? 'Yes' : 'No', tone: props.isHelly ? 'true' : 'false' },
    ];

    const propsMarkup = propSpecs
      .map(
        (p) => `
          <button type="button" class="hg-prop-pill ${this.selectedPropertyKey === p.key ? 'is-selected' : ''}" data-prop-key="${p.key}" title="${PROPERTY_ALGORITHMS[p.key]?.algorithm || ''}">
            <span>${p.label}</span>
            <span class="hg-prop-val ${p.tone ? `hg-prop-val--${p.tone}` : ''}">${p.value}</span>
          </button>
        `
      )
      .join('');

    let relatedDrawerHtml = '';
    if (this.selectedPropertyKey && PROPERTY_ALGORITHMS[this.selectedPropertyKey]) {
      const algo = PROPERTY_ALGORITHMS[this.selectedPropertyKey];
      const matches = findRelatedHypergraphs(h, this.selectedPropertyKey);
      const chips = matches
        .map(
          (m) => `
            <button type="button" class="hg-related-chip ${m.id === h.id ? 'is-current' : ''}" data-select-id="${m.id}">
              ${m.name} (${m.word})
            </button>`
        )
        .join('');
      const targetGalleryId = resolveGalleryIdForProperty(this.selectedPropertyKey, h);
      relatedDrawerHtml = `
        <div class="hg-related-drawer">
          <div class="hg-row-between">
            <span class="hg-eyebrow">${algo.label} · ${matches.length} matches</span>
            <button type="button" class="hg-pill" data-action="close-related">&times;</button>
          </div>
          <div class="hg-algo-meta"><strong>Algorithm:</strong> ${algo.algorithm}</div>
          <div class="hg-actions-grid">
            <button type="button" class="hg-btn hg-btn--cyan ${this.selectedPropertyKey === 'cubeClass' ? '' : 'hg-btn--full'}" data-open-prop-grid="${targetGalleryId}">
              Open 3D Property Grid &rarr;
            </button>
            ${
              this.selectedPropertyKey === 'cubeClass'
                ? `<button type="button" class="hg-btn hg-btn--primary" data-action="open-cube-inline">3D (D/O/S) Cube &rarr;</button>`
                : ''
            }
          </div>
          <div class="hg-related-chips">${chips || '<span class="hg-muted-note">No catalog matches.</span>'}</div>
        </div>
      `;
    }

    const dualWord = h.dual?.word || '∅';
    const auditionLabel =
      this.auditionPhase === 'H'
        ? 'Auditioning H…'
        : this.auditionPhase === 'H*'
        ? 'Auditioning H*…'
        : 'Audition H vs. H*';

    const inv = getInvariantsForHypergraph(h);
    const invSpecs = [
      { key: 'nu', label: 'ν(H)', value: `${inv.nu}${inv.matching.exact ? '' : '~'}`, tone: '' },
      { key: 'tau', label: 'τ(H)', value: `${inv.tau}${inv.transversal.exact ? '' : '~'}`, tone: '' },
      { key: 'lp', label: 'ν*=τ*', value: `${inv.lp.nuStarLabel}`, tone: '' },
      {
        key: 'konig',
        label: 'Kőnig',
        value: inv.isKonig ? 'τ=ν' : `Gap ${inv.integralityGapLabel}`,
        tone: inv.isKonig ? 'true' : 'false',
      },
      {
        key: 'weakChi',
        label: 'Prop B / χ',
        value: inv.weakColoring.hasSingletonEdge
          ? 'No (|e|=1)'
          : `${inv.weakColoring.hasPropertyB ? 'Yes' : 'No'} · χ=${inv.weakColoring.value}`,
        tone: inv.weakColoring.hasPropertyB ? 'true' : 'false',
      },
      { key: 'strongChi', label: 'Strong χₛ', value: String(inv.strongColoring.value), tone: '' },
      {
        key: 'conformal',
        label: 'Conformal',
        value: inv.conformality.isConformal ? 'Yes' : 'No',
        tone: inv.conformality.isConformal ? 'true' : 'false',
      },
      {
        key: 'helly',
        label: 'Helly 3D',
        value: inv.helly.isHelly ? 'Yes' : 'Hollow',
        tone: inv.helly.isHelly ? 'true' : 'false',
      },
      {
        key: 'balanced',
        label: 'Balanced',
        value: inv.balancedness.isBalanced ? 'Yes' : 'Odd Cyc',
        tone: inv.balancedness.isBalanced ? 'true' : 'false',
      },
      {
        key: 'gyo',
        label: 'α-Acyclic',
        value: inv.gyo.isAlphaAcyclic ? 'GYO ∅' : 'Cyclic',
        tone: inv.gyo.isAlphaAcyclic ? 'true' : 'false',
      },
      { key: 'vc', label: 'VC-Dim', value: String(inv.vc.value), tone: '' },
      {
        key: 'aut',
        label: '|Aut(H)|',
        value: inv.aut.order !== null ? `${inv.aut.order}${inv.aut.exact ? '' : '+'}` : 'WL',
        tone: '',
      },
      {
        key: 'nerve',
        label: 'Nerve β',
        value: `(${inv.nerve.betti.join(',')}) · χ=${inv.nerve.eulerChar}`,
        tone: '',
      },
    ];

    const invariantsMarkup = invSpecs
      .map(
        (spec) => `
          <button type="button" class="hg-prop-pill hg-inv-pill ${this.activeWitnessKey === spec.key ? 'is-witness-active' : ''}" data-witness-key="${spec.key}" title="${INVARIANT_METADATA[spec.key]?.summary || ''}">
            <span>${spec.label}</span>
            <span class="hg-prop-val ${spec.tone ? `hg-prop-val--${spec.tone}` : ''}">${spec.value}</span>
          </button>
        `
      )
      .join('');

    const witnessBannerHtml = this.witnessOverlay
      ? `
        <div class="hg-witness-banner">
          <div class="hg-row-between">
            <strong class="hg-witness-banner__title">✦ 3D Witness: ${this.witnessOverlay.title}</strong>
            <button type="button" class="hg-pill" data-action="clear-witness">Clear</button>
          </div>
          <p class="hg-witness-banner__detail">${this.witnessOverlay.detail}</p>
        </div>
      `
      : '';

    this.bodyEl.innerHTML = `
      <div class="hg-section">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow">${isCatalog ? `T₀ CATALOG · ${catIdx + 1} / ${HYPERGRAPH_CATALOG.length}` : `${(h.source || 'CUSTOM').toUpperCase()} HYPERGRAPH`}</span>
            <h2 class="hg-title" title="${h.name}">${h.name}</h2>
          </div>
          <div class="hg-stepper">
            <button type="button" class="hypergraph-mini-btn" data-action="prev-hg" title="Previous Hypergraph">&larr;</button>
            <button type="button" class="hypergraph-mini-btn" data-action="next-hg" title="Next Hypergraph">&rarr;</button>
          </div>
        </div>
        <div class="hg-edge-pills">${edgeTabBtns}</div>
      </div>

      <div class="hg-notation-box" data-primary-notation>
        <div class="hg-notation-header">
          <span>Canonical Matrix-Aligned Form</span>
          <span class="hg-word-chip">${h.word}</span>
        </div>
        ${buildAlignedMatrixHTML(h.matrix, { activeRow: this.activeStepRow, activeVertices: this.activeStepVertices })}
      </div>

      <div class="hg-actions-grid">
        <button type="button" class="hg-btn hg-btn--primary ${this.isPlaying ? 'is-active' : ''}" data-action="toggle-play">
          ${this.isPlaying ? '■ Stop Loop' : '▶ Play Sound'}
        </button>
        <button type="button" class="hg-btn hg-btn--cyan ${this.dualCompareOpen ? 'is-active' : ''}" data-action="toggle-dual">
          Compare Dual (H*)
        </button>
        <button type="button" class="hg-btn ${this.soundDrawerOpen || hypergraphAudio.getParams().spacingMode !== 'regular' ? 'is-active' : ''}" data-action="toggle-sound-drawer">
          ${this.soundDrawerOpen ? '▾ Sound &amp; Curves' : '▸ Sound &amp; Curves'}
        </button>
        <button type="button" class="hg-btn ${this.randomState.config.enabled ? 'hg-btn--gold is-active' : ''}" data-action="toggle-random-drawer">
          ${this.randomState.config.enabled ? `● Random (${this.randomState.currentLoop}/${this.randomState.targetN})` : this.randomDrawerOpen ? '▾ Random Mode' : '▸ Random Mode'}
        </button>
        <button type="button" class="hg-btn hg-btn--full" data-action="go-soundproof">
          Acoustic Loom (Geometric Sound Proof) &rarr;
        </button>
      </div>

      ${this._renderRandomDrawerHTML()}
      ${this._renderSoundDrawerHTML()}

      <div class="hg-workbench-strip">
        <button type="button" class="hg-workbench-toggle" data-action="toggle-workbench" aria-expanded="${String(this.workbenchDrawerOpen)}">
          <span>${this.workbenchDrawerOpen ? '▾' : '▸'} Researcher Workbench &amp; Export</span>
          <span class="hg-workbench-tag">Lab · Proofs · Sieve · Export</span>
        </button>
        <div class="hg-workbench-body" ${this.workbenchDrawerOpen ? '' : 'hidden'}>
          <div class="hg-actions-grid">
            <button type="button" class="hg-btn hg-btn--gold" data-action="go-conjectures">Conjectures Lab &rarr;</button>
            <button type="button" class="hg-btn hg-btn--violet" data-action="go-proofs">Visual Proofs &rarr;</button>
            <button type="button" class="hg-btn" data-action="go-sieve">Boolean Sieve &rarr;</button>
            <button type="button" class="hg-btn" data-action="go-tr-op">Transversal Tr(H) &rarr;</button>
          </div>
          <div class="hg-export-row">
            <span class="hg-export-label">Export:</span>
            <button type="button" class="hg-pill" data-export-fmt="tikz" title="Download & copy LaTeX / TikZ figure">TikZ</button>
            <button type="button" class="hg-pill" data-export-fmt="python" title="Download & copy SageMath / HyperNetX Python">Sage/HNX</button>
            <button type="button" class="hg-pill" data-export-fmt="hgr" title="Download hMETIS .hgr file">.hgr</button>
            <button type="button" class="hg-pill" data-export-fmt="json" title="Download JSON with invariants">JSON</button>
            <button type="button" class="hg-pill" data-export-fmt="word" title="Copy canonical formal word">Word</button>
            <button type="button" class="hg-pill is-active" data-export-fmt="link" title="Copy canonical shareable deep-link URL">Copy Link</button>
          </div>
          <div class="hg-export-feedback" data-export-feedback ${this.exportFeedback ? '' : 'hidden'}>${this.exportFeedback}</div>
        </div>
      </div>

      <div class="hg-dual-card" ${this.dualCompareOpen ? '' : 'hidden'} data-dual-notation>
        <div class="hg-row-between">
          <span class="hg-eyebrow hg-eyebrow--cyan">T₀ Dual H* (Transpose Mᵀ · ${h.dual?.numVertices ?? 0}V × ${h.dual?.numEdges ?? 0}E)</span>
          <span class="hg-word-chip">${dualWord}</span>
        </div>
        ${buildAlignedMatrixHTML(h.dual?.matrix || [], { activeRow: this.auditionPhase === 'H*' ? this.activeStepRow : -1, edgeColors: true })}
        <button type="button" class="hg-btn hg-btn--cyan ${this.auditionPhase ? 'is-active' : ''}" data-action="audition-dual">
          ⇄ ${auditionLabel}
        </button>
      </div>

      <div class="hg-disclosure-strip hg-disclosure-strip--gold">
        <button type="button" class="hg-workbench-toggle" data-action="toggle-invariants" aria-expanded="${String(this.invariantsDrawerOpen)}">
          <span>${this.invariantsDrawerOpen ? '▾' : '▸'} Extremal Invariants &amp; 3D Witnesses</span>
          <span class="hg-workbench-tag">ν=${inv.nu} · τ=${inv.tau} · ${inv.isKonig ? 'Kőnig' : `Gap ${inv.integralityGapLabel}`}</span>
        </button>
        <div class="hg-workbench-body" ${this.invariantsDrawerOpen ? '' : 'hidden'}>
          ${witnessBannerHtml}
          <div class="hg-props-grid hg-inv-grid">${invariantsMarkup}</div>
        </div>
      </div>

      <div class="hg-disclosure-strip">
        <button type="button" class="hg-workbench-toggle hg-workbench-toggle--muted" data-action="toggle-properties" aria-expanded="${String(this.propertiesDrawerOpen)}">
          <span>${this.propertiesDrawerOpen ? '▾' : '▸'} Combinatorial Properties</span>
          <span class="hg-workbench-tag">${[props.isSelfDual ? 'Self-Dual' : null, props.isHelly ? 'Helly' : 'Non-Helly', props.isLinear ? 'Linear' : null].filter(Boolean).join(' · ')}</span>
        </button>
        <div class="hg-workbench-body" ${this.propertiesDrawerOpen ? '' : 'hidden'}>
          <div class="hg-props-grid">${propsMarkup}</div>
          ${relatedDrawerHtml}
        </div>
      </div>
    `;

    // Bind events
    this.bodyEl.querySelector('[data-action="prev-hg"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = catIdx >= 0 ? (catIdx - 1 + HYPERGRAPH_CATALOG.length) % HYPERGRAPH_CATALOG.length : 0;
      this.callbacks.onSelectHypergraph?.(HYPERGRAPH_CATALOG[idx]);
    });

    this.bodyEl.querySelector('[data-action="next-hg"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = catIdx >= 0 ? (catIdx + 1) % HYPERGRAPH_CATALOG.length : 0;
      this.callbacks.onSelectHypergraph?.(HYPERGRAPH_CATALOG[idx]);
    });

    this.bodyEl.querySelectorAll('[data-jump-edges]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetE = Number(btn.dataset.jumpEdges);
        const matches = HYPERGRAPH_CATALOG.filter((c) => c.numEdges === targetE);
        if (matches.length > 0) {
          const curIdx = matches.findIndex((m) => m.id === h.id);
          const next = curIdx >= 0 ? matches[(curIdx + 1) % matches.length] : matches[0];
          this.callbacks.onSelectHypergraph?.(next);
        }
      });
    });

    this.bodyEl.querySelector('[data-action="toggle-play"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePlay?.();
    });

    this.bodyEl.querySelector('[data-action="toggle-dual"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleDual?.(!this.dualCompareOpen);
    });

    this.bodyEl.querySelector('[data-action="audition-dual"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onAuditionDual?.();
    });

    this.bodyEl.querySelector('[data-action="toggle-sound-drawer"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.soundDrawerOpen = !this.soundDrawerOpen;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="toggle-random-drawer"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.randomDrawerOpen = !this.randomDrawerOpen;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="go-soundproof"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateSoundProof?.();
    });

    this.bodyEl.querySelector('[data-action="toggle-workbench"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.workbenchDrawerOpen = !this.workbenchDrawerOpen;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="toggle-invariants"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.invariantsDrawerOpen = !this.invariantsDrawerOpen;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="toggle-properties"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.propertiesDrawerOpen = !this.propertiesDrawerOpen;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="go-conjectures"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateConjectures?.();
    });

    this.bodyEl.querySelector('[data-action="go-proofs"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateVisualProofs?.();
    });

    this.bodyEl.querySelector('[data-action="go-sieve"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateBooleanSieve?.();
    });

    this.bodyEl.querySelector('[data-action="go-tr-op"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateTransversalOp?.();
    });

    this.bodyEl.querySelectorAll('[data-export-fmt]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const fmt = btn.dataset.exportFmt;
        if (fmt === 'tikz') {
          const text = exportToLatexTikZ(h, { witness: this.witnessOverlay });
          await copyTextToClipboard(text);
          downloadTextFile(getExportFilename(h, 'tex'), text, 'application/x-tex');
          this._flashExportFeedback('Copied & downloaded LaTeX / TikZ (.tex)');
          achievements.recordResearchExport?.();
        } else if (fmt === 'python') {
          const text = exportToSageHyperNetX(h);
          await copyTextToClipboard(text);
          downloadTextFile(getExportFilename(h, 'py'), text, 'text/x-python');
          this._flashExportFeedback('Copied & downloaded SageMath / HyperNetX (.py)');
          achievements.recordResearchExport?.();
        } else if (fmt === 'hgr') {
          const text = exportToHMetis(h);
          await copyTextToClipboard(text);
          downloadTextFile(getExportFilename(h, 'hgr'), text, 'text/plain');
          this._flashExportFeedback('Copied & downloaded hMETIS (.hgr)');
          achievements.recordResearchExport?.();
        } else if (fmt === 'json') {
          const text = exportToJSON(h, { includeInvariants: true });
          await copyTextToClipboard(text);
          downloadTextFile(getExportFilename(h, 'json'), text, 'application/json');
          this._flashExportFeedback('Copied & downloaded JSON + invariants');
          achievements.recordResearchExport?.();
        } else if (fmt === 'word') {
          await copyTextToClipboard(exportToBitstring(h));
          this._flashExportFeedback(`Copied canonical word: ${exportToBitstring(h)}`);
          achievements.recordResearchExport?.();
        } else if (fmt === 'link') {
          await copyTextToClipboard(window.location.href);
          this._flashExportFeedback('Copied canonical deep-link URL!');
          achievements.recordResearchExport?.();
        }
      });
    });

    this.bodyEl.querySelectorAll('[data-witness-key]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectWitness?.(btn.dataset.witnessKey);
      });
    });

    this.bodyEl.querySelector('[data-action="clear-witness"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSelectWitness?.(null);
    });

    this._bindSoundDrawerEvents();
    this._bindRandomDrawerEvents();

    // Matrix row & column hover cross-highlighting with 3D Euler meshes
    const primaryBox = this.bodyEl.querySelector('[data-primary-notation]');
    if (primaryBox) {
      primaryBox.querySelectorAll('[data-row-hover]').forEach((rowEl) => {
        const idx = Number(rowEl.dataset.rowHover);
        rowEl.addEventListener('mouseenter', () => this.callbacks.onHoverRow?.(idx));
        rowEl.addEventListener('mouseleave', () => this.callbacks.onHoverRow?.(-1));
      });
      primaryBox.querySelectorAll('[data-col-hover]').forEach((colEl) => {
        const idx = Number(colEl.dataset.colHover);
        colEl.addEventListener('mouseenter', () => this.callbacks.onHoverCol?.(idx));
        colEl.addEventListener('mouseleave', () => this.callbacks.onHoverCol?.(-1));
      });
    }

    // Property pills & related hypergraph jump chips
    this.bodyEl.querySelectorAll('[data-prop-key]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.propKey;
        this.selectedPropertyKey = this.selectedPropertyKey === key ? null : key;
        this._renderBody();
      });
    });

    this.bodyEl.querySelector('[data-action="close-related"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedPropertyKey = null;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-open-prop-grid]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigatePropertyGrid?.(e.currentTarget.dataset.openPropGrid);
    });

    this.bodyEl.querySelector('[data-action="open-cube-inline"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateCube?.();
    });

    this.bodyEl.querySelectorAll('[data-select-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = getHypergraphById(btn.dataset.selectId);
        if (target) this.callbacks.onSelectHypergraph?.(target);
      });
    });
  }

  _renderPuzzleTab() {
    const target = getHypergraphById(PUZZLE_LADDER_IDS[this.puzzleIndex]);
    const isSolved = this.puzzleSolvedSet.has(target.id);
    const isStrictSolved = this.puzzleStrictSet?.has(target.id);

    const stagePills = PUZZLE_LADDER_IDS.map((id, idx) => {
      const done = this.puzzleSolvedSet.has(id);
      const strict = this.puzzleStrictSet?.has(id);
      const act = idx === this.puzzleIndex;
      const mark = strict ? '★ ' : done ? '✓ ' : '';
      return `<button type="button" class="hg-pill ${act ? 'is-active' : ''}" data-puzzle-stage="${idx}">${mark}#${idx + 1}</button>`;
    }).join('');

    let gridMarkup = '';
    if (target.numEdges === 0) {
      gridMarkup = `
        <div class="hg-puzzle-matrix">
          <div class="hg-muted-note" style="text-align:center;padding:0.4rem;">
            Empty Hypergraph (0 × 0) — click Check Reconstruction to begin the ladder!
          </div>
        </div>
      `;
    } else {
      const rowsHtml = this.puzzleUserMatrix
        .map(
          (row, rIdx) => `
            <div class="hg-puzzle-row">
              <span class="hg-row-swatch" style="background:${getEdgeColorCss(rIdx)};width:10px;height:10px;"></span>
              ${row
                .map(
                  (cell, cIdx) => `
                    <button type="button" class="hg-puzzle-cell ${cell ? 'is-on' : ''}" data-pcell="${rIdx},${cIdx}">
                      ${cell ? '1' : '0'}
                    </button>`
                )
                .join('')}
            </div>`
        )
        .join('');
      gridMarkup = `<div class="hg-puzzle-matrix">${rowsHtml}</div>`;
    }

    const fbClass =
      this.puzzleFeedback?.type === 'success'
        ? 'hg-feedback--success'
        : this.puzzleFeedback?.type === 'hint'
        ? 'hg-feedback--hint'
        : '';

    this.bodyEl.innerHTML = `
      <div class="hg-puzzle-hub-bar">
        <button type="button" class="hg-pill" data-action="back-puzzle-hub">&larr; 3D Puzzle Hub</button>
        <button type="button" class="hg-pill" data-action="back-games-hub">Games Hub</button>
      </div>

      <div class="hg-section">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow">PROGRESSIVE DISCOVERY · STAGE ${this.puzzleIndex + 1}/${PUZZLE_LADDER_IDS.length}</span>
            <h2 class="hg-title">Reconstruct ${target.numEdges}E × ${target.numVertices}V ${isStrictSolved ? '★' : isSolved ? '✓' : ''}</h2>
          </div>
        </div>
        <div class="hg-edge-pills">${stagePills}</div>
      </div>

      <div class="hg-form-grid">
        <button type="button" class="hg-btn ${this.puzzleMatchMode === 'isomorphic' ? 'hg-btn--cyan is-active' : ''}" data-match-mode="isomorphic" title="Accepts any isomorphic row/column permutation">
          Match: Isomorphic
        </button>
        <button type="button" class="hg-btn ${this.puzzleMatchMode === 'strict' ? 'hg-btn--primary is-active' : ''}" data-match-mode="strict" title="Requires exact canonical incidence matrix M_canon">
          Match: Strict Canonical
        </button>
      </div>

      <label class="hg-checkbox-row hg-checkbox-row--card">
        <span>Ear-Only Mode (Hide 3D Spheres)</span>
        <input type="checkbox" ${this.puzzleBlindAudio ? 'checked' : ''} data-action="toggle-blind" />
      </label>

      ${gridMarkup}

      <div class="hg-actions-grid">
        <button type="button" class="hg-btn hg-btn--cyan" data-action="puzzle-hear">▶ Hear Target</button>
        <button type="button" class="hg-btn" data-action="puzzle-hear-guess">♪ Hear My Grid</button>
        <button type="button" class="hg-btn hg-btn--primary hg-btn--full" data-action="puzzle-check">✓ Check Reconstruction</button>
      </div>

      ${this.puzzleFeedback ? `<div class="hg-feedback ${fbClass}">${this.puzzleFeedback.text}</div>` : ''}

      <div class="hg-row-between">
        <button type="button" class="hg-pill" data-action="puzzle-clear">Clear Grid</button>
        <button type="button" class="hg-pill is-active" data-action="puzzle-next">Next Stage &rarr;</button>
      </div>
    `;

    this.bodyEl.querySelector('[data-action="back-puzzle-hub"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigatePuzzleHub?.();
    });

    this.bodyEl.querySelector('[data-action="back-games-hub"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateGamesHub?.();
    });

    this.bodyEl.querySelectorAll('[data-puzzle-stage]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._initPuzzleStage(Number(btn.dataset.puzzleStage));
        this._renderBody();
      });
    });

    this.bodyEl.querySelectorAll('[data-match-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.puzzleMatchMode = btn.dataset.matchMode;
        this.puzzleFeedback = null;
        this._renderBody();
      });
    });

    this.bodyEl.querySelector('[data-action="toggle-blind"]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.puzzleBlindAudio = e.target.checked;
      this.callbacks.onPuzzleStateChange?.({
        active: true,
        blindAudio: this.puzzleBlindAudio,
        target,
      });
    });

    this.bodyEl.querySelectorAll('[data-pcell]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const [r, c] = btn.dataset.pcell.split(',').map(Number);
        this.puzzleUserMatrix[r][c] = this.puzzleUserMatrix[r][c] ? 0 : 1;
        this.puzzleFeedback = null;
        this._renderBody();
      });
    });

    this.bodyEl.querySelector('[data-action="puzzle-hear"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hypergraphAudio.start(target.matrix, { fromGesture: true });
    });

    this.bodyEl.querySelector('[data-action="puzzle-hear-guess"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hypergraphAudio.start(this.puzzleUserMatrix, { fromGesture: true });
    });

    this.bodyEl.querySelector('[data-action="puzzle-check"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const exactMatch = matrixEquals(this.puzzleUserMatrix, target.matrix);
      const isoMatch = areIsomorphic(this.puzzleUserMatrix, target.matrix);

      if (this.puzzleMatchMode === 'strict') {
        if (exactMatch) {
          markPuzzleSolved(target.id, { strict: true });
          this.puzzleSolvedSet = getPuzzleProgressSnapshot().solvedSet;
          this.puzzleStrictSet = getPuzzleProgressSnapshot().strictSet;
          this.puzzleFeedback = {
            type: 'success',
            text: `Exact canonical solve! ${target.name} (${target.word}).`,
          };
          achievements.recordPuzzleSolved({ matchMode: 'strict', numEdges: target.numEdges });
          this.callbacks.onPuzzleSolved?.(target);
        } else if (isoMatch) {
          this.puzzleFeedback = {
            type: 'hint',
            text: `Isomorphic structure found (${matrixToWord(this.puzzleUserMatrix)}), but not yet in strict canonical row/column order! Permute rows/columns or switch to Isomorphic mode.`,
          };
        } else {
          this.puzzleFeedback = {
            type: 'hint',
            text: `Not yet isomorphic to target (${target.numEdges}E × ${target.numVertices}V). Listen for shared sustained vertices!`,
          };
        }
      } else if (isoMatch) {
        markPuzzleSolved(target.id, { strict: exactMatch });
        this.puzzleSolvedSet = getPuzzleProgressSnapshot().solvedSet;
        this.puzzleStrictSet = getPuzzleProgressSnapshot().strictSet;
        this.puzzleFeedback = {
          type: 'success',
          text: exactMatch
            ? `Solved (exact canonical)! ${target.name} (${target.word}).`
            : `Solved (isomorphic match to ${target.word})! ${target.name}.`,
        };
        achievements.recordPuzzleSolved({
          matchMode: exactMatch ? 'strict' : 'isomorphic',
          numEdges: target.numEdges,
        });
        this.callbacks.onPuzzleSolved?.(target);
      } else {
        this.puzzleFeedback = {
          type: 'hint',
          text: `Mismatch — try toggling shared vertices across rows and comparing target audio vs. your grid.`,
        };
      }
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="puzzle-clear"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.puzzleUserMatrix = this.puzzleUserMatrix.map((row) => row.map(() => 0));
      this.puzzleFeedback = null;
      this._renderBody();
    });

    this.bodyEl.querySelector('[data-action="puzzle-next"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._initPuzzleStage(this.puzzleIndex + 1);
      this._renderBody();
    });
  }

  _renderDatabaseTab() {
    const presetsHtml = HYPERGRAPH_DB_PRESETS.map(
      (p) => `
        <button type="button" class="hg-pill" data-db-preset="${p.id}" title="${p.description}">
          ${p.name}
        </button>`
    ).join('');

    const stats = this.dbParsed?.stats;
    const statsHtml = stats
      ? `
        <div class="hg-stats-grid">
          <div class="hg-stat-box">Format<strong>${stats.format}</strong></div>
          <div class="hg-stat-box">Raw DB<strong>${stats.rawVertices}V · ${stats.rawEdges}E</strong></div>
          <div class="hg-stat-box">T₀ Quotient<strong>${stats.t0Vertices}V · ${stats.t0Edges}E</strong></div>
          <div class="hg-stat-box">Collapsed Twins<strong>${stats.collapsedTwinClasses} classes · ${stats.duplicateEdgeGroups} dup E</strong></div>
        </div>
      `
      : '';

    this.bodyEl.innerHTML = `
      <div class="hg-section">
        <span class="hg-eyebrow hg-eyebrow--cyan">Hypergraph Database Audiovisualizer</span>
        <div class="hg-dropzone" data-dropzone>
          Drop or click to upload <strong>.json · .hgr (hMETIS) · .csv · .tsv · .nt/.nq (RDF)</strong>
          <input type="file" accept=".json,.hgr,.csv,.tsv,.txt,.nt,.nq" hidden data-file-input />
        </div>
        <div class="hg-edge-pills">${presetsHtml}</div>
      </div>

      <div class="hg-field">
        <label for="hg-db-paste">Or paste hypergraph DB data</label>
        <textarea id="hg-db-paste" class="hg-textarea" rows="3" placeholder="e.g. JSON { edges: {...} }, hMETIS .hgr, CSV edge-list, RDF quads, or 110|011" data-db-paste></textarea>
        <button type="button" class="hg-btn hg-btn--primary" data-action="parse-paste">Visualize &amp; Load DB</button>
      </div>

      ${this.dbError ? `<div class="hg-feedback hg-feedback--hint">${this.dbError}</div>` : ''}
      ${statsHtml}

      <div class="hg-section hg-section--bordered">
        <div class="hg-field">
          <label for="hg-layout-select">R³ Geometry &amp; Topology Drawing Algorithm</label>
          <select id="hg-layout-select" class="hg-select" data-db-layout>
            <option value="force-hull-3d" ${this.dbLayoutMode === 'force-hull-3d' ? 'selected' : ''}>3D Force-Directed + PCA Envelopes</option>
            <option value="spectral-3d" ${this.dbLayoutMode === 'spectral-3d' ? 'selected' : ''}>Spectral Hypergraph Laplacian R³</option>
            <option value="levi-3d" ${this.dbLayoutMode === 'levi-3d' ? 'selected' : ''}>Layered Bipartite Levi Manifold</option>
          </select>
        </div>

        <label class="hg-checkbox-row">
          <span>Apply T₀ Quotient (Collapse Twins &amp; Dup Edges)</span>
          <input type="checkbox" ${this.dbUseT0 ? 'checked' : ''} data-action="toggle-t0" />
        </label>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn hg-btn--primary ${this.isPlaying ? 'is-active' : ''}" data-action="db-play">
            ${this.isPlaying ? '■ Stop DB Audio' : '▶ Audition DB'}
          </button>
          <button type="button" class="hg-btn hg-btn--cyan" data-action="db-loom">
            Acoustic Loom &rarr;
          </button>
        </div>
      </div>
    `;

    const dropzone = this.bodyEl.querySelector('[data-dropzone]');
    const fileInput = this.bodyEl.querySelector('[data-file-input]');

    const ingestText = (text, filename = '', nameOverride = '') => {
      try {
        const parsed = parseHypergraphDatabase(text, { filename, nameOverride });
        this.dbParsed = parsed;
        this.dbError = null;
        const activeRecord = this.dbUseT0 ? parsed.t0Record : parsed.rawRecord;
        this.callbacks.onLoadDatabase?.(activeRecord, this.dbLayoutMode);
        this._renderBody();
      } catch (err) {
        this.dbError = err?.message || 'Failed to parse hypergraph database.';
        this._renderBody();
      }
    };

    dropzone?.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput?.click();
    });
    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        file.text().then((txt) => ingestText(txt, file.name));
      }
    });
    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        file.text().then((txt) => ingestText(txt, file.name));
      }
    });

    this.bodyEl.querySelectorAll('[data-db-preset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = HYPERGRAPH_DB_PRESETS.find((p) => p.id === btn.dataset.dbPreset);
        if (preset) {
          ingestText(preset.rawText, preset.id, preset.name);
        }
      });
    });

    this.bodyEl.querySelector('[data-action="parse-paste"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const txt = this.bodyEl.querySelector('[data-db-paste]')?.value || '';
      ingestText(txt, '', 'Pasted Hypergraph DB');
    });

    this.bodyEl.querySelector('[data-db-layout]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.dbLayoutMode = e.target.value;
      this.callbacks.onLayoutModeChange?.(this.dbLayoutMode);
    });

    this.bodyEl.querySelector('[data-action="toggle-t0"]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.dbUseT0 = e.target.checked;
      if (this.dbParsed) {
        const rec = this.dbUseT0 ? this.dbParsed.t0Record : this.dbParsed.rawRecord;
        this.callbacks.onLoadDatabase?.(rec, this.dbLayoutMode);
      }
    });

    this.bodyEl.querySelector('[data-action="db-play"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePlay?.();
    });

    this.bodyEl.querySelector('[data-action="db-loom"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateSoundProof?.();
    });
  }

  unmount() {
    this._unsubBookmarks?.();
    this._unsubBookmarks = null;
    this._unsubAudioState?.();
    this._unsubAudioState = null;
    this._unsubAudioParams?.();
    this._unsubAudioParams = null;

    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.panelEl = null;
    this.bodyEl = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }
}
