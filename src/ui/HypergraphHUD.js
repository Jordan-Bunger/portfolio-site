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

const PUZZLE_LADDER_IDS = [
  'e0-empty',
  'e1-singleton',
  'e2-disjoint',
  'e2-overlapping',
  'e2-subsetting',
  'e3-01',
  'e3-03',
  'e3-29',
];

function buildAlignedMatrixHTML(matrix, { activeRow = -1, activeVertices = [], edgeColors = true } = {}) {
  const { numCols, rows } = formatMatrixAlignedRows(matrix);
  if (numCols === 0 || rows.length === 0) {
    return `<div class="hg-empty-notation" style="font-family:var(--font-mono);font-size:0.84rem;color:#94a3b8;padding:0.35rem 0;">∅ (Empty Hypergraph · 0 vertices · 0 hyperedges)</div>`;
  }

  if (numCols > 12 || rows.length > 10) {
    return `
      <div style="font-family:var(--font-mono);font-size:0.68rem;color:#94a3b8;line-height:1.45;">
        Large incidence matrix (${rows.length} hyperedges × ${numCols} vertices).<br/>
        Canonical word preview: <code style="color:#7dd3fc;">${matrixToWord(matrix).slice(0, 64)}${matrixToWord(matrix).length > 64 ? '…' : ''}</code>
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
      onLayoutChange,
    };

    this.root = null;
    this.panelEl = null;
    this.bodyEl = null;
    this._mounted = false;
    this.collapsed = false;
    this.activeTab = 'encyclopedia'; // 'encyclopedia' | 'puzzle' | 'database'
    this.soundDrawerOpen = false;
    this.selectedPropertyKey = null;

    this.currentHypergraph = null;
    this.dualCompareOpen = false;
    this.isPlaying = false;
    this.auditionPhase = null;
    this.activeStepRow = -1;
    this.activeStepVertices = [];

    // Puzzle state
    this.puzzleIndex = 0;
    this.puzzleMatchMode = 'isomorphic'; // 'isomorphic' | 'strict'
    this.puzzleBlindAudio = false;
    this.puzzleUserMatrix = [];
    this.puzzleFeedback = null;
    this.puzzleSolvedSet = new Set();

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
    this.root.innerHTML = `
      <aside class="hypergraph-panel" data-panel aria-label="Hypergraph Encyclopedia and Controls">
        <div class="hypergraph-panel__topbar">
          <div class="hypergraph-mode-tabs" role="tablist">
            <button type="button" class="hypergraph-tab-btn is-active" data-tab="encyclopedia">Encyclopedia</button>
            <button type="button" class="hypergraph-tab-btn" data-tab="puzzle">Puzzle</button>
            <button type="button" class="hypergraph-tab-btn" data-tab="database">DB Engine</button>
          </div>
          <div class="hypergraph-topbar-actions">
            <button type="button" class="hypergraph-mini-btn" data-action="go-cube" title="Open 3D (D/O/S) Relation Cube Hypergraph">Cube</button>
            <button type="button" class="hypergraph-mini-btn" data-action="go-ops" title="Open Combinatorial Operations Engine">Ops</button>
            <button type="button" class="hypergraph-mini-btn" data-action="go-favs" data-fav-btn title="Open Favorites Gallery">★ 0</button>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" title="Collapse Panel">&minus;</button>
          </div>
        </div>
        <div class="hypergraph-panel__body" data-body></div>
      </aside>
    `;

    document.body.appendChild(this.root);
    this.panelEl = this.root.querySelector('[data-panel]');
    this.bodyEl = this.root.querySelector('[data-body]');
    this.favBtnEl = this.root.querySelector('[data-fav-btn]');
    this.collapseBtnEl = this.root.querySelector('[data-action="toggle-collapse"]');
    this.tabBtns = Array.from(this.root.querySelectorAll('[data-tab]'));

    this.tabBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setTab(btn.dataset.tab);
      });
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
      this.setCollapsed(!this.collapsed);
    });

    this._syncFavCount();
    this._unsubBookmarks = hypergraphBookmarks.subscribe(() => this._syncFavCount());
    this._unsubAudioState = hypergraphAudio.subscribeState(({ isPlaying, auditionPhase }) => {
      this.isPlaying = isPlaying;
      this.auditionPhase = auditionPhase;
      this._renderBody();
    });
    this._unsubAudioParams = hypergraphAudio.subscribeParams(() => {
      if (this.soundDrawerOpen) this._renderBody();
    });

    this._mounted = true;
    this._renderBody();
  }

  _syncFavCount() {
    if (this.favBtnEl) {
      this.favBtnEl.textContent = `★ ${hypergraphBookmarks.count()}`;
    }
  }

  setCollapsed(collapsed) {
    this.collapsed = Boolean(collapsed);
    if (!this._mounted) return;
    this.panelEl.classList.toggle('is-collapsed', this.collapsed);
    this.bodyEl.hidden = this.collapsed;
    this.collapseBtnEl.textContent = this.collapsed ? '+' : '−';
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

  setHypergraph(hypergraph, { dualCompareOpen = this.dualCompareOpen } = {}) {
    this.currentHypergraph = hypergraph;
    this.dualCompareOpen = Boolean(dualCompareOpen);
    this.activeStepRow = -1;
    this.activeStepVertices = [];
    if (this._mounted) this._renderBody();
  }

  setStepHighlight(rowIndex, activeVertices) {
    this.activeStepRow = rowIndex;
    this.activeStepVertices = activeVertices || [];
    if (!this._mounted || this.activeTab !== 'encyclopedia') return;

    // Lightweight in-place DOM highlight to avoid full re-render on every musical beat
    const primaryBox = this.bodyEl?.querySelector('[data-primary-notation]');
    if (!primaryBox) return;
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

    const dualBox = this.bodyEl?.querySelector('[data-dual-notation]');
    if (dualBox) {
      dualBox.querySelectorAll('[data-row-hover]').forEach((r) => {
        const idx = Number(r.dataset.rowHover);
        r.classList.toggle('is-step-active', idx === rowIndex && this.auditionPhase === 'H*');
      });
    }
  }

  _initPuzzleStage(stageIdx) {
    const clamped = ((stageIdx % PUZZLE_LADDER_IDS.length) + PUZZLE_LADDER_IDS.length) % PUZZLE_LADDER_IDS.length;
    this.puzzleIndex = clamped;
    const target = getHypergraphById(PUZZLE_LADDER_IDS[clamped]);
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

    return `
      <div class="hg-sound-drawer" data-sound-drawer ${this.soundDrawerOpen ? '' : 'hidden'}>
        <div class="hg-row-between">
          <span class="hg-eyebrow" style="color:#7dd3fc;">Sound Canonicalization Parameters</span>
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
            <label for="hg-bpm-range">Tempo · <span data-bpm-val>${params.bpm}</span> BPM</label>
            <input id="hg-bpm-range" class="hg-range" type="range" min="45" max="160" step="1" value="${params.bpm}" data-audio-param="bpm" />
          </div>
        </div>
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

    drawer.querySelectorAll('[data-audio-param]').forEach((el) => {
      const key = el.dataset.audioParam;
      const evtName = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(evtName, (e) => {
        e.stopPropagation();
        let val;
        if (el.type === 'checkbox') val = el.checked;
        else if (key === 'bpm' || key === 'rootFreq') val = Number(el.value);
        else val = el.value;

        hypergraphAudio.setParams({ [key]: val });
        if (key === 'bpm') {
          const span = drawer.querySelector('[data-bpm-val]');
          if (span) span.textContent = String(val);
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
          <div class="hg-related-chips">${chips || '<span style="color:#64748b;font-size:0.66rem;">No catalog matches.</span>'}</div>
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
        <button type="button" class="hg-btn" data-action="toggle-sound-drawer">
          ${this.soundDrawerOpen ? '▾ Hide Sound Params' : '▸ Sound Params'}
        </button>
        <button type="button" class="hg-btn" data-action="go-soundproof">
          Acoustic Loom &rarr;
        </button>
      </div>

      ${this._renderSoundDrawerHTML()}

      <div class="hg-dual-card" ${this.dualCompareOpen ? '' : 'hidden'} data-dual-notation>
        <div class="hg-row-between">
          <span class="hg-eyebrow" style="color:#7dd3fc;">T₀ Dual H* (Transpose Mᵀ · ${h.dual?.numVertices ?? 0}V × ${h.dual?.numEdges ?? 0}E)</span>
          <span class="hg-word-chip">${dualWord}</span>
        </div>
        ${buildAlignedMatrixHTML(h.dual?.matrix || [], { activeRow: this.auditionPhase === 'H*' ? this.activeStepRow : -1, edgeColors: true })}
        <button type="button" class="hg-btn hg-btn--cyan ${this.auditionPhase ? 'is-active' : ''}" data-action="audition-dual">
          ⇄ ${auditionLabel}
        </button>
      </div>

      <div class="hg-section hg-section--bordered">
        <span class="hg-eyebrow" style="color:#94a3b8;">Combinatorial Properties (Click to Jump &amp; View Algorithm)</span>
        <div class="hg-props-grid">${propsMarkup}</div>
        ${relatedDrawerHtml}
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

    this.bodyEl.querySelector('[data-action="go-soundproof"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNavigateSoundProof?.();
    });

    this._bindSoundDrawerEvents();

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

    const stagePills = PUZZLE_LADDER_IDS.map((id, idx) => {
      const done = this.puzzleSolvedSet.has(id);
      const act = idx === this.puzzleIndex;
      return `<button type="button" class="hg-pill ${act ? 'is-active' : ''}" data-puzzle-stage="${idx}">${done ? '✓ ' : ''}#${idx + 1}</button>`;
    }).join('');

    let gridMarkup = '';
    if (target.numEdges === 0) {
      gridMarkup = `
        <div class="hg-puzzle-matrix">
          <div style="font-family:var(--font-mono);font-size:0.74rem;color:#cbd5e1;text-align:center;padding:0.4rem;">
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
      <div class="hg-section">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow">PROGRESSIVE DISCOVERY · STAGE ${this.puzzleIndex + 1}/${PUZZLE_LADDER_IDS.length}</span>
            <h2 class="hg-title">Reconstruct ${target.numEdges}E × ${target.numVertices}V ${isSolved ? '✓' : ''}</h2>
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

      <label class="hg-checkbox-row" style="padding:0.35rem 0.5rem;border-radius:8px;background:rgba(255,255,255,0.04);">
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
          this.puzzleSolvedSet.add(target.id);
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
        this.puzzleSolvedSet.add(target.id);
        this.puzzleFeedback = {
          type: 'success',
          text: exactMatch
            ? `Solved (exact canonical)! ${target.name} (${target.word}).`
            : `Solved (isomorphic match to ${target.word})! ${target.name}.`,
        };
        achievements.recordPuzzleSolved({ matchMode: 'isomorphic', numEdges: target.numEdges });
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
        <span class="hg-eyebrow" style="color:#7dd3fc;">Hypergraph Database Audiovisualizer</span>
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
