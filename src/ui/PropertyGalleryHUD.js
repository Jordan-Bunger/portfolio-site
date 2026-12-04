import '../styles/gallery-hud.css';
import { PROPERTY_GALLERIES } from '../math/propertyGalleries.js';
import { OVERLAY_MODES } from '../math/hypergraphRelations.js';
import { PRESET_BOOLEAN_QUERIES } from '../math/hypergraphQuery.js';
import { N4_SLICE_DEFS } from '../math/hypergraphSlices4.js';
import { copyTextToClipboard } from '../math/hypergraphExport.js';

export class PropertyGalleryHUD {
  constructor({
    onSelectGallery,
    onSelectSlice4,
    onRunBooleanQuery,
    onClearBooleanQuery,
    onExportGalleryJSON,
    onSelectHypergraph,
    onOpenRelationCube,
    onBackEncyclopedia,
    onSetOverlayMode,
    onToggleTwoStep,
    onSetOverlayScope,
    onHoverGroupKey,
    onPinIndex,
    onClearPin,
  } = {}) {
    this.callbacks = {
      onSelectGallery,
      onSelectSlice4,
      onRunBooleanQuery,
      onClearBooleanQuery,
      onExportGalleryJSON,
      onSelectHypergraph,
      onOpenRelationCube,
      onBackEncyclopedia,
      onSetOverlayMode,
      onToggleTwoStep,
      onSetOverlayScope,
      onHoverGroupKey,
      onPinIndex,
      onClearPin,
    };

    this.root = null;
    this._mounted = false;
    this.gallery = null;
    this.gridDims = [0, 0, 0];

    this.relationGraph = null;
    this.overlayMode = 'kinship';
    this.showTwoStep = false;
    this.overlayScope = 'all';
    this.pinnedIndex = -1;
    this.pinnedHg = null;
    this.hoveredIndex = -1;
    this.hoveredHg = null;
    this.lastHoveredIndex = -1;
    this.diff = null;
    this.activeQuery = '';
    this.queryError = null;
    this._exportNotice = '';
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
    this.sieveOpen = false;
    this.slicesOpen = false;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'property-gallery-hud';
    this.root.className = 'gallery-hud';
    document.body.appendChild(this.root);
    this._mounted = true;
    this.render();
  }

  openSieve() {
    this.collapsed = false;
    this.sieveOpen = true;
    if (this._mounted) this.render();
  }

  setGallery(gallery, gridDims, overlayState = {}) {
    this.gallery = gallery;
    this.gridDims = gridDims || [0, 0, 0];
    if (overlayState.relationGraph !== undefined) this.relationGraph = overlayState.relationGraph;
    if (overlayState.overlayMode !== undefined) this.overlayMode = overlayState.overlayMode;
    if (overlayState.showTwoStep !== undefined) this.showTwoStep = overlayState.showTwoStep;
    if (overlayState.overlayScope !== undefined) this.overlayScope = overlayState.overlayScope;
    if (overlayState.pinnedIndex !== undefined) this.pinnedIndex = overlayState.pinnedIndex;
    if (overlayState.pinnedHg !== undefined) this.pinnedHg = overlayState.pinnedHg;
    if (overlayState.hoveredIndex !== undefined) {
      this.hoveredIndex = overlayState.hoveredIndex;
      if (this.hoveredIndex >= 0) this.lastHoveredIndex = this.hoveredIndex;
    }
    if (overlayState.hoveredHg !== undefined) this.hoveredHg = overlayState.hoveredHg;
    if (overlayState.diff !== undefined) this.diff = overlayState.diff;
    if (overlayState.activeQuery !== undefined) {
      this.activeQuery = overlayState.activeQuery;
      if (this.activeQuery) this.sieveOpen = true;
    }
    if (overlayState.queryError !== undefined) {
      this.queryError = overlayState.queryError;
      if (this.queryError) this.sieveOpen = true;
    }
    if (gallery?.id?.startsWith?.('n4-')) {
      this.slicesOpen = true;
    }
    if (this._mounted) this.render();
  }

  setHoverState({ hoveredIndex = -1, hoveredHg = null, diff = null } = {}) {
    this.hoveredIndex = hoveredIndex;
    if (hoveredIndex >= 0) this.lastHoveredIndex = hoveredIndex;
    this.hoveredHg = hoveredHg || null;
    this.diff = diff || null;
    if (!this._mounted) return;
    this._renderHoverCard();
  }

  _renderHoverCard() {
    const box = this.root?.querySelector('[data-pg-hover-box]');
    if (!box) return;

    const h = this.hoveredHg;
    const pinned = this.pinnedHg;
    const diff = this.diff;
    const cellMeta =
      this.hoveredIndex >= 0 ? this.relationGraph?.cellMeta?.[this.hoveredIndex] : null;

    // Pin-and-Diff active view
    if (pinned) {
      const comparingOther = h && diff && !diff.sameSpecimen;
      const kinshipBadgeClass =
        diff?.kinship?.type === 'parent1' || diff?.kinship?.type === 'parent2'
          ? 'is-parent'
          : diff?.kinship?.type === 'child1' || diff?.kinship?.type === 'child2'
            ? 'is-child'
            : diff?.kinship?.type === 'same-core' || diff?.isDualPair
              ? 'is-match'
              : '';

      const diffBody = comparingOther
        ? `
          <div class="pg-diff-target">
            <span class="pg-diff-tag">B</span>
            <span class="gallery-hover-card__title">${h.name}</span>
            <span class="pg-diff-word">${h.word}</span>
          </div>
          <div class="pg-diff-verdict ${kinshipBadgeClass}">
            <strong>${diff.kinship.headline}</strong>
            <span>${diff.kinship.detail}</span>
          </div>
          <div class="pg-diff-checks">
            <span class="pg-check ${diff.sameBinary ? 'is-yes' : 'is-no'}">2-ary: ${diff.sameBinary ? 'SAME' : 'DIFF'}</span>
            <span class="pg-check ${diff.sameTertiary ? 'is-yes' : 'is-no'}">3-ary: ${diff.sameTertiary ? 'SAME' : 'DIFF'}</span>
            ${diff.sameOverlapCore ? '<span class="pg-check is-core">Overlap Core: SAME</span>' : ''}
            ${diff.isDualPair ? '<span class="pg-check is-dual">Dual B ≅ A*</span>' : ''}
          </div>
          <span class="pg-diff-summary">${diff.verdict}</span>
        `
        : `
          <span class="gallery-hover-card__meta">Hover any other 3D cell to compare kinship, 2-ary &amp; 3-ary profiles</span>
          <span class="pg-diff-summary">Differing Venn-region vertices pulse bright cyan directly on the 3D Euler models.</span>
        `;

      box.classList.add('is-pinned');
      box.innerHTML = `
        <div class="pg-pin-header">
          <span class="pg-pin-label"><span class="pg-diff-tag is-a">A</span> ${pinned.name}</span>
          <button type="button" class="pg-mini-btn" data-action="clear-pin">Unpin</button>
        </div>
        <span class="gallery-hover-card__meta">${pinned.word} · ${pinned.numVertices}V × ${pinned.numEdges}E</span>
        ${diffBody}
      `;

      box.querySelector('[data-action="clear-pin"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onClearPin?.();
      });
      return;
    }

    box.classList.remove('is-pinned');

    if (!h) {
      const canPinLast =
        this.lastHoveredIndex >= 0 &&
        this.lastHoveredIndex < (this.gallery?.members?.length || 0);
      const pinIdx = canPinLast ? this.lastHoveredIndex : 0;
      const pinTarget = this.gallery?.members?.[pinIdx];
      box.innerHTML = `
        <div class="pg-pin-header">
          <span class="gallery-hover-card__title">Hover or click any 3D cell</span>
          ${
            pinTarget
              ? `<button type="button" class="pg-mini-btn" data-action="pin-quick" data-pin-idx="${pinIdx}" title="Pin ${pinTarget.name} as Reference A">Pin ${canPinLast ? 'Last' : '#1'}</button>`
              : ''
          }
        </div>
        <span class="gallery-hover-card__meta">3D Grid: ${this.gridDims.join(' × ')} · Shift+Click or [P] to Pin &amp; Diff</span>
      `;
      box.querySelector('[data-action="pin-quick"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(e.currentTarget.dataset.pinIdx);
        this.callbacks.onPinIndex?.(idx);
      });
      return;
    }

    box.innerHTML = `
      <div class="pg-pin-header">
        <span class="gallery-hover-card__title">${h.name}</span>
        <span class="pg-hint-badge">Shift+Click / [P] Pin</span>
      </div>
      <span class="gallery-hover-card__meta">${h.word} · ${h.numVertices}V × ${h.numEdges}E · Cube ${h.properties.cubeClass.label}</span>
      ${
        cellMeta
          ? `<div class="pg-meta-tags">
              <span class="pg-meta-tag" style="border-color:${cellMeta.binary?.color || '#38bdf8'};">${cellMeta.binary?.shortLabel || ''}</span>
              <span class="pg-meta-tag" style="border-color:${cellMeta.tertiary?.color || '#c084fc'};">${cellMeta.tertiary?.shortLabel || ''}</span>
            </div>`
          : ''
      }
      <span style="font-size:0.65rem;color:#94a3b8;">Click to open in Encyclopedia · Shift+Click to Pin as Diff Ref A</span>
    `;
  }

  _buildOverlaySubpanelHtml() {
    const mode = this.overlayMode;
    const rg = this.relationGraph;
    if (mode === 'off' || !rg) return '';

    const scopeHtml = `
      <div class="pg-overlay-subrow">
        <div class="pg-seg-group">
          <button type="button" class="pg-mini-btn ${this.overlayScope === 'all' ? 'is-active' : ''}" data-pg-scope="all">All</button>
          <button type="button" class="pg-mini-btn ${this.overlayScope === 'focused' ? 'is-active' : ''}" data-pg-scope="focused">Focused</button>
        </div>
        ${
          mode === 'kinship'
            ? `<button type="button" class="pg-mini-btn ${this.showTwoStep ? 'is-active' : ''}" data-action="toggle-two-step">${this.showTwoStep ? '✓ ' : ''}±2 Vertices (${rg.kinship2.length})</button>`
            : ''
        }
      </div>
    `;

    if (mode === 'kinship') {
      return `
        ${scopeHtml}
        <div class="pg-legend-note">
          <span><i class="pg-dot" style="background:#fbbf24;"></i> +1V Parent</span>
          <span><i class="pg-dot" style="background:#22d3ee;"></i> −1V Child</span>
          <span>${rg.kinship1.length} ±1V covers</span>
        </div>
      `;
    }

    if (mode === 'binary' || mode === 'tertiary') {
      const groups = mode === 'binary' ? rg.binaryGroups : rg.tertiaryGroups;
      const pills = groups
        .map(
          (grp) => `
            <span class="pg-group-chip" data-pg-group-key="${grp.key}" title="${grp.label} — ${grp.description}">
              <i class="pg-dot" style="background:${grp.color};"></i>
              ${grp.shortLabel} (${grp.memberIndices.length})
            </span>
          `
        )
        .join('');
      return `
        ${scopeHtml}
        <div class="pg-group-legend">${pills}</div>
      `;
    }

    if (mode === 'duals') {
      return `
        <div class="pg-legend-note">
          <span><i class="pg-dot" style="background:#fbbf24;"></i> ${rg.selfDualIndices.length} Self-Dual Crowns</span>
          <span><i class="pg-dot" style="background:#c084fc;"></i> ${rg.dualPairs.length} Dual Pairs (H↔H*)</span>
        </div>
      `;
    }

    return '';
  }

  render() {
    if (!this._mounted || !this.root || !this.gallery) return;
    const g = this.gallery;

    const overlayTabsHtml = OVERLAY_MODES.map(
      (m) => `
        <button type="button" class="pg-overlay-btn ${m.id === this.overlayMode ? 'is-active' : ''}" data-pg-overlay="${m.id}" title="${m.description}">
          ${m.shortLabel}
        </button>
      `
    ).join('');

    const groups = [
      'Relation Cube (D/O/S)',
      'Combinatorial Properties',
      'Catalog Slices (n = 0..3)',
    ];
    const sectionsHtml = groups
      .map((grpName) => {
        const items = PROPERTY_GALLERIES.filter((x) => x.group === grpName);
        const chips = items
          .map(
            (item) => `
              <button type="button" class="hg-pill ${item.id === g.id ? 'is-active' : ''}" data-pg-id="${item.id}" title="${item.title}">
                ${item.shortLabel} (${item.members.length})
              </button>`
          )
          .join('');
        return `
          <div class="hg-section">
            <span class="gallery-group-title">${grpName}</span>
            <div class="gallery-prop-chips">${chips}</div>
          </div>
        `;
      })
      .join('');

    const n4Chips = N4_SLICE_DEFS.map(
      (s) => `
        <button type="button" class="hg-pill ${s.id === g.id ? 'is-active' : ''}" data-pg-slice4="${s.id}" title="${s.description}">
          ${s.shortLabel}
        </button>`
    ).join('');

    const presetQueryChips = PRESET_BOOLEAN_QUERIES.map(
      (pq) => `
        <button type="button" class="hg-pill ${this.activeQuery === pq.query ? 'is-active' : ''}" data-pg-preset-q="${pq.query.replace(/"/g, '&quot;')}" title="${pq.query}">
          ${pq.label}
        </button>`
    ).join('');

    this.root.innerHTML = `
      <aside class="gallery-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="3D Property Grid Gallery">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow hg-eyebrow--cyan">${g.group.toUpperCase()}</span>
            <h2 class="hg-title">${g.title}</h2>
          </div>
          <div class="hg-stepper">
            <span class="hg-word-chip">${g.members.length} H</span>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Panel' : 'Collapse Panel'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>

        ${
          this.collapsed
            ? ''
            : `
        <div class="pg-sieve-box">
          <button type="button" class="hg-workbench-toggle pg-sieve-toggle" data-action="toggle-sieve" aria-expanded="${String(this.sieveOpen)}">
            <span>${this.sieveOpen ? '▾' : '▸'} Boolean Query Sieve</span>
            <span class="hg-workbench-tag">${this.activeQuery ? 'Active' : 'Filter 3D Lattice'}</span>
          </button>
          <div class="pg-sieve-body" ${this.sieveOpen ? '' : 'hidden'}>
            <form class="pg-sieve-form" data-sieve-form>
              <input
                id="pg-boolean-query-input"
                class="pg-sieve-input"
                type="text"
                placeholder="e.g. Helly AND NOT Linear AND (tau > nu)"
                value="${(this.activeQuery || '').replace(/"/g, '&quot;')}"
                autocomplete="off"
                spellcheck="false"
              />
              <button type="submit" class="pg-mini-btn is-active">Run</button>
              ${this.activeQuery ? `<button type="button" class="pg-mini-btn" data-action="clear-query">Reset</button>` : ''}
            </form>
            ${this.queryError ? `<div class="pg-sieve-error">${this.queryError}</div>` : ''}
            <div class="gallery-prop-chips">${presetQueryChips}</div>
          </div>
        </div>

        <div class="pg-overlay-box">
          <div class="pg-overlay-box__header">
            <span class="gallery-group-title" style="margin:0;">3D Relation Overlays</span>
            <span class="pg-grid-lock-tag">Grid Fixed</span>
          </div>
          <div class="pg-overlay-tabs">${overlayTabsHtml}</div>
          ${this._buildOverlaySubpanelHtml()}
        </div>

        <div class="gallery-hover-card" data-pg-hover-box></div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn hg-btn--cyan" data-action="open-cube">&larr; 3D (D/O/S) Cube</button>
          <button type="button" class="hg-btn" data-action="back-enc">&larr; Encyclopedia</button>
          <button type="button" class="hg-btn" data-action="export-grid-json">Export Set (JSON)</button>
          <button type="button" class="hg-btn" data-action="copy-grid-link">${this._exportNotice || 'Copy Deep-Link'}</button>
        </div>

        <div class="hg-algo-meta"><strong>Algorithm:</strong> ${g.algorithm}</div>
        <p class="hg-muted-note">${g.description}</p>

        <div class="hg-disclosure-strip">
          <button type="button" class="hg-workbench-toggle hg-workbench-toggle--muted" data-action="toggle-slices" aria-expanded="${String(this.slicesOpen)}">
            <span>${this.slicesOpen ? '▾' : '▸'} Bounded n = 4 Slices &amp; Catalog Grids</span>
            <span class="hg-workbench-tag">${N4_SLICE_DEFS.length} Slices</span>
          </button>
          <div class="hg-workbench-body" ${this.slicesOpen ? '' : 'hidden'}>
            <div class="hg-section">
              <span class="gallery-group-title">Bounded n = 4 Slices (On-Demand)</span>
              <div class="gallery-prop-chips">${n4Chips}</div>
            </div>
            ${sectionsHtml}
          </div>
        </div>`
        }
      </aside>
    `;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.render();
    });

    this.root.querySelector('[data-action="toggle-sieve"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sieveOpen = !this.sieveOpen;
      this.render();
    });

    this.root.querySelector('[data-action="toggle-slices"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.slicesOpen = !this.slicesOpen;
      this.render();
    });

    if (this.collapsed) return;

    this._renderHoverCard();

    // Boolean Query Sieve form & preset chips
    this.root.querySelector('[data-sieve-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const val = this.root.querySelector('#pg-boolean-query-input')?.value || '';
      this.callbacks.onRunBooleanQuery?.(val);
    });

    this.root.querySelector('[data-action="clear-query"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onClearBooleanQuery?.();
    });

    this.root.querySelectorAll('[data-pg-preset-q]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onRunBooleanQuery?.(btn.dataset.pgPresetQ);
      });
    });

    // Bounded n = 4 Slices
    this.root.querySelectorAll('[data-pg-slice4]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectSlice4?.(btn.dataset.pgSlice4);
      });
    });

    // Export JSON & Copy Deep-Link
    this.root.querySelector('[data-action="export-grid-json"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onExportGalleryJSON?.();
      this._exportNotice = '✓ Exported JSON';
      this.render();
      setTimeout(() => {
        this._exportNotice = '';
        if (this._mounted) this.render();
      }, 2000);
    });

    this.root.querySelector('[data-action="copy-grid-link"]')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await copyTextToClipboard(window.location.href);
      this._exportNotice = '✓ Link Copied!';
      this.render();
      setTimeout(() => {
        this._exportNotice = '';
        if (this._mounted) this.render();
      }, 2000);
    });

    // Overlay mode buttons
    this.root.querySelectorAll('[data-pg-overlay]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSetOverlayMode?.(btn.dataset.pgOverlay);
      });
    });

    // Overlay scope buttons
    this.root.querySelectorAll('[data-pg-scope]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSetOverlayScope?.(btn.dataset.pgScope);
      });
    });

    // ±2 vertex toggle
    this.root.querySelector('[data-action="toggle-two-step"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleTwoStep?.();
    });

    // Equivalence group legend hover highlighting
    this.root.querySelectorAll('[data-pg-group-key]').forEach((chip) => {
      chip.addEventListener('mouseenter', () => {
        this.callbacks.onHoverGroupKey?.(chip.dataset.pgGroupKey);
      });
      chip.addEventListener('mouseleave', () => {
        this.callbacks.onHoverGroupKey?.(null);
      });
    });

    // Gallery navigation buttons
    this.root.querySelectorAll('[data-pg-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectGallery?.(btn.dataset.pgId);
      });
    });

    this.root.querySelector('[data-action="open-cube"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenRelationCube?.();
    });

    this.root.querySelector('[data-action="back-enc"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onBackEncyclopedia?.();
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
