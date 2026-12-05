/**
 * ConjecturesHUD — Open Problems & Conjectures Lab Panel
 *
 * Interactive counterexample sieve HUD featuring:
 *  - 5 Conjecture Tabs (Frankl 1979, Ryser, Property B, Sunflower/Chvátal, Reconstruction)
 *  - Benchmark Preset Selector (Fano F_7, K_4^(3), Pasch, Non-Balanced Helly Wheel, Frankl Tight, Twin-Deck)
 *  - Catalog Quick-Switcher + R^3 Layout Mode toggle
 *  - Frankl visual frequency gauge with Gilmer (0.01), 0.38234 & 0.50 target markers
 *  - Reconstruction deck cards list + Twin-Deck Non-Reconstructible Comparator
 *  - One-click Deep-Link copy & Encyclopedia jump
 */

import '../styles/conjectures-hud.css';
import { HYPERGRAPH_CATALOG } from '../math/hypergraphs.js';
import {
  CONJECTURE_BENCHMARKS,
  CONJECTURE_TABS,
  FRANKL_BOUNDS,
} from '../math/conjectures.js';
import { copyTextToClipboard } from '../math/hypergraphExport.js';
import { subscribeLocale, t } from '../services/i18n.js';

export class ConjecturesHUD {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.root = null;
    this._mounted = false;
    this.state = null;
    this._copyNotice = '';
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
    this._unsubLocale = subscribeLocale(() => {
      if (this._mounted) this.render();
    });
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'conjectures-hud';
    this.root.className = 'conjectures-hud';
    document.body.appendChild(this.root);
    this._mounted = true;
    this.render();
  }

  setState(state) {
    this.state = state;
    if (this._mounted) this.render();
  }

  _renderTabBody() {
    const {
      conjectureId,
      evaluation,
      franklAutoClose,
      franklIncludeEmpty,
      ryserWitnessMode,
      deckMode,
      twinMode,
      selectedCardIdx,
    } = this.state;

    if (!evaluation) return '';

    // 1. Frankl's Union-Closed Sets Conjecture
    if (conjectureId === 'frankl') {
      const pct = Math.min(100, Math.max(0, evaluation.maxFrequency * 100));
      const gPct = FRANKL_BOUNDS.gilmer2022 * 100;
      const impPct = FRANKL_BOUNDS.improved2023 * 100;
      const targetPct = FRANKL_BOUNDS.target * 100;

      const freqBars = (evaluation.frequencies || [])
        .slice(0, 10)
        .map((f) => {
          const isMax = evaluation.maxVertices.includes(f.vertex);
          return `
            <span class="conj-freq-chip ${isMax ? 'is-max' : ''}">
              v${f.vertex + 1}: ${f.degree}/${evaluation.denom}
            </span>
          `;
        })
        .join('');

      return `
        <div class="conj-card">
          <div class="hg-row-between">
            <span class="hg-eyebrow hg-eyebrow--gold">Max Vertex Frequency</span>
            <span class="hg-word-chip">${evaluation.maxFrequencyRatioLabel} (${pct.toFixed(1)}%)</span>
          </div>

          <div class="frankl-gauge" aria-label="Frankl Frequency Gauge">
            <div class="frankl-gauge__track">
              <div class="frankl-gauge__fill ${evaluation.satisfiesConjecture ? 'is-pass' : 'is-counter'}" style="width:${pct.toFixed(1)}%;"></div>
              <span class="frankl-marker" style="left:${gPct}%;" title="Gilmer breakthrough (2022): 0.01"></span>
              <span class="frankl-marker frankl-marker--mid" style="left:${impPct.toFixed(2)}%;" title="Chase–Lovett / Sawin / Yu (2022–23): 0.38234"></span>
              <span class="frankl-marker frankl-marker--target" style="left:${targetPct}%;" title="Frankl Conjecture Target: 0.50"></span>
            </div>
            <div class="frankl-gauge__labels">
              <span>0.01 Gilmer</span>
              <span>0.38234 Bound</span>
              <strong class="frankl-target-label">0.50 Target</strong>
            </div>
          </div>

          <div class="hg-stats-grid">
            <div class="hg-stat-box">Closure Size<strong>${evaluation.closedEdges} sets (${evaluation.addedEdges > 0 ? `+${evaluation.addedEdges} unions` : 'closed'})</strong></div>
            <div class="hg-stat-box">Verdict<strong>${evaluation.satisfiesConjecture ? '✓ Holds (≥ 0.50)' : '⚠ Below 0.50!'}</strong></div>
          </div>

          <label class="hg-checkbox-row">
            <span>Apply Union-Closure Cl∪(H)</span>
            <input type="checkbox" ${franklAutoClose ? 'checked' : ''} data-action="toggle-frankl-close" />
          </label>
          <label class="hg-checkbox-row">
            <span>Include ∅ in Denominator |ℱ|</span>
            <input type="checkbox" ${franklIncludeEmpty ? 'checked' : ''} data-action="toggle-frankl-empty" />
          </label>

          <div class="conj-freq-grid">${freqBars}</div>
        </div>
      `;
    }

    // 2. Ryser's Conjecture
    if (conjectureId === 'ryser') {
      const modes = [
        { id: 'both', label: 'τ + ν Both' },
        { id: 'tau', label: 'Transversal τ' },
        { id: 'nu', label: 'Matching ν' },
        { id: 'partite', label: 'r-Partite Colors' },
      ];
      const modeBtns = modes
        .map(
          (m) =>
            `<button type="button" class="hg-pill ${ryserWitnessMode === m.id ? 'is-active' : ''}" data-ryser-witness="${m.id}">${m.label}</button>`
        )
        .join('');

      return `
        <div class="conj-card">
          <div class="conj-verdict-badge ${evaluation.isTight ? 'is-gold' : evaluation.hypothesesMet && evaluation.holds ? 'is-pass' : 'is-warn'}">
            ${evaluation.statusLabel}
          </div>
          <div class="hg-stats-grid">
            <div class="hg-stat-box">Transversal τ(H)<strong>${evaluation.tau}</strong></div>
            <div class="hg-stat-box">Ryser Bound (r−1)ν<strong>${evaluation.bound} (r=${evaluation.rank}, ν=${evaluation.nu})</strong></div>
            <div class="hg-stat-box">r-Partite Check<strong>${evaluation.isRPartite ? `Yes (χₛ=${evaluation.strongChromatic})` : `No (χₛ=${evaluation.strongChromatic})`}</strong></div>
            <div class="hg-stat-box">Slack (r−1)ν − τ<strong>${evaluation.slack >= 0 ? `+${evaluation.slack}` : evaluation.slack}</strong></div>
          </div>
          <p class="conj-note">${evaluation.explanation}</p>
          <div class="conj-freq-grid">${modeBtns}</div>
        </div>
      `;
    }

    // 3. Erdős–Lovász Property B (m(k))
    if (conjectureId === 'property-b') {
      const rows = (evaluation.frontier || [])
        .map(
          (f) => `
            <tr class="${evaluation.rank === f.k ? 'is-current-k' : ''}">
              <td>k = ${f.k}</td>
              <td><strong>${f.mk}</strong></td>
              <td>${f.extremal}</td>
              <td>${f.status}</td>
            </tr>
          `
        )
        .join('');

      return `
        <div class="conj-card">
          <div class="conj-verdict-badge ${evaluation.hasPropertyB ? 'is-pass' : 'is-warn'}">
            ${
              evaluation.hasPropertyB
                ? '✓ Property B Holds — 2-Colorable (Painted in 3D)'
                : evaluation.hasSingletonEdge
                ? '✕ Size-1 Hyperedge Blocks 2-Coloring'
                : `✕ Non-2-Colorable! Chromatic χ(H) = ${evaluation.weakChromatic}`
            }
          </div>
          <div class="hg-stats-grid">
            <div class="hg-stat-box">Uniformity<strong>${evaluation.isUniform ? `${evaluation.rank}-Uniform` : 'Non-Uniform'}</strong></div>
            <div class="hg-stat-box">Edge Count |E|<strong>${evaluation.numEdges}</strong></div>
          </div>
          <table class="conj-frontier-table">
            <thead><tr><th>k</th><th>m(k)</th><th>Extremal</th><th>Status</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    // 4. Erdős–Rado Sunflower & Chvátal
    if (conjectureId === 'sunflower') {
      const sf = evaluation.sunflower;
      const ch = evaluation.chvatal;
      return `
        <div class="conj-card">
          <div class="conj-verdict-badge is-gold">
            Largest Embedded Δ-System: ${sf.size}-Sunflower ${sf.exact ? '(Exact)' : '(Heuristic)'}
          </div>
          <div class="hg-stats-grid">
            <div class="hg-stat-box">Gold Core C<strong>${sf.core.length > 0 ? `{ ${sf.core.map((v) => `v${v + 1}`).join(', ')} }` : '∅ (Disjoint)'}</strong></div>
            <div class="hg-stat-box">Colored Petals<strong>{ ${sf.petals.map((e) => `e${e + 1}`).join(', ')} }</strong></div>
            <div class="hg-stat-box">Max Star Δ(H)<strong>${ch.maxStarSize}${ch.maxStarVertex >= 0 ? ` at v${ch.maxStarVertex + 1}` : ''}</strong></div>
            <div class="hg-stat-box">Max Intersecting<strong>${ch.maxIntersectingSize} (${ch.starIsOptimal ? 'Chvátal OK' : 'Non-Star'})</strong></div>
          </div>
          <p class="conj-note">Core vertices glow gold while sunflower petals receive distinct colors (non-sunflower edges dimmed).</p>
        </div>
      `;
    }

    // 5. Hypergraph Reconstruction Conjecture
    const cards = evaluation.cards || [];
    const cardPills = cards
      .slice(0, 12)
      .map(
        (c, idx) => `
          <button type="button" class="hg-pill ${selectedCardIdx === idx ? 'is-active' : ''}" data-deck-card="${idx}" title="Hover to pulse deleted vertex ${c.deletedLabel}; click to pin">
            H−${c.deletedLabel} (${c.numEdges}E · ×${c.multiplicity})
          </button>
        `
      )
      .join('');

    const selectedCard = selectedCardIdx >= 0 ? cards[selectedCardIdx] : null;
    const twinBlock =
      twinMode && evaluation.twinComparison
        ? `
          <div class="conj-verdict-badge is-warn">
            ✦ NON-RECONSTRUCTIBLE TWIN PAIR VERIFIED (${evaluation.twinComparison.mode.toUpperCase()})
          </div>
          <p class="conj-note">
            <strong>K₄⁽³⁾</strong> (4 edges) and <strong>K₄⁽³⁾ ∪ {V}</strong> (5 edges) are strictly <em>non-isomorphic</em>, yet their 4-card vertex-deletion decks are <strong>100% isomorphic</strong>!
          </p>
        `
        : '';

    return `
      <div class="conj-card">
        <div class="hg-actions-grid">
          <button type="button" class="hg-btn ${deckMode === 'weak' ? 'hg-btn--cyan is-active' : ''}" data-deck-mode="weak" title="e \\ {v}, dropping empty edges">Weak Deletion</button>
          <button type="button" class="hg-btn ${deckMode === 'strong' ? 'hg-btn--cyan is-active' : ''}" data-deck-mode="strong" title="{ e ∈ E : v ∉ e }">Strong Induced</button>
        </div>

        <button type="button" class="hg-btn hg-btn--violet hg-btn--full ${twinMode ? 'is-active' : ''}" data-action="toggle-twin">
          ${twinMode ? '← Back to Single 3D Deck Ring' : '✦ Compare Non-Reconstructible Twin-Deck Pair'}
        </button>

        ${twinBlock}

        ${
          !twinMode
            ? `
          <div class="hg-stats-grid">
            <div class="hg-stat-box">Deck Size |V|<strong>${cards.length} cards</strong></div>
            <div class="hg-stat-box">Distinct Iso Cards<strong>${evaluation.distinctCardTypes} orbit${evaluation.distinctCardTypes === 1 ? '' : 's'}</strong></div>
          </div>
          <div class="conj-freq-grid">${cardPills}</div>
          ${
            selectedCard
              ? `<button type="button" class="hg-btn hg-btn--gold hg-btn--full" data-load-deck-card="${selectedCardIdx}">Load ${selectedCard.record.name} as Target H &rarr;</button>`
              : `<p class="conj-note">Hover or click any orbital 3D deck card to highlight its deleted vertex on central H.</p>`
          }
        `
            : ''
        }
      </div>
    `;
  }

  render() {
    if (!this._mounted || !this.root || !this.state) return;
    const { conjectureId, hypergraph, displayHypergraph, layoutMode, witness } = this.state;
    const activeTab = CONJECTURE_TABS.find((t) => t.id === conjectureId) || CONJECTURE_TABS[0];

    const tabBtns = CONJECTURE_TABS.map(
      (t) =>
        `<button type="button" class="conj-tab-btn ${t.id === conjectureId ? 'is-active' : ''}" data-conj-tab="${t.id}">${t.shortLabel}</button>`
    ).join('');

    const benchBtns = CONJECTURE_BENCHMARKS.map(
      (b) =>
        `<button type="button" class="hg-pill ${hypergraph?.id === b.id ? 'is-active' : ''}" data-bench-id="${b.id}" title="${b.tagline}">${b.shortName}</button>`
    ).join('');

    const catalogOpts = HYPERGRAPH_CATALOG.map(
      (h) =>
        `<option value="${h.id}" ${hypergraph?.id === h.id ? 'selected' : ''}>${h.name} (${h.numEdges}E·${h.numVertices}V)</option>`
    ).join('');

    const activeTitle = t(`conj.${activeTab.id}.title`, null, activeTab.title);
    const activeStatement = t(`conj.${activeTab.id}.statement`, null, activeTab.statement);

    this.root.innerHTML = `
      <aside class="conjectures-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="Open Problems and Conjectures Lab">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow hg-eyebrow--gold">${t('wb.conjecturesEyebrow', null, 'COUNTEREXAMPLE SIEVE')}</span>
            <h2 class="hg-title">${activeTitle}</h2>
          </div>
          <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Lab' : 'Collapse Lab'}">${this.collapsed ? '+' : '−'}</button>
        </div>

        ${
          this.collapsed
            ? ''
            : `
        <div class="conj-tabs">${tabBtns}</div>
        <p class="conj-statement">${activeStatement}</p>

        <div class="hg-section">
          <span class="hg-eyebrow hg-eyebrow--muted">${t('wb.benchmarksLabel', null, 'Extremal Benchmarks')}</span>
          <div class="conj-bench-grid">${benchBtns}</div>
        </div>

        <div class="hg-form-grid">
          <div class="hg-field">
            <label for="conj-cat-sel">Or Catalog Specimen</label>
            <select id="conj-cat-sel" class="hg-select" data-cat-select>
              <option value="" ${!HYPERGRAPH_CATALOG.some((h) => h.id === hypergraph?.id) ? 'selected' : ''}>— ${hypergraph?.name || 'Custom'} —</option>
              ${catalogOpts}
            </select>
          </div>
          <div class="hg-field">
            <label for="conj-layout-sel">R³ Layout Engine</label>
            <select id="conj-layout-sel" class="hg-select" data-layout-select>
              <option value="auto" ${layoutMode === 'auto' ? 'selected' : ''}>Auto (Euler / Force)</option>
              <option value="force-hull-3d" ${layoutMode === 'force-hull-3d' ? 'selected' : ''}>Force-Hull 3D</option>
              <option value="spectral-3d" ${layoutMode === 'spectral-3d' ? 'selected' : ''}>Spectral Laplacian</option>
              <option value="levi-3d" ${layoutMode === 'levi-3d' ? 'selected' : ''}>Bipartite Levi</option>
            </select>
          </div>
        </div>

        ${this._renderTabBody()}

        ${
          witness
            ? `<div class="hg-witness-banner"><strong class="hg-witness-banner__title">✦ 3D Witness: ${witness.title}</strong><p class="hg-witness-banner__detail">${witness.detail}</p></div>`
            : ''
        }

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn hg-btn--cyan" data-action="open-enc">${t('wb.openEncyclopedia', null, 'Inspect in Encyclopedia →')}</button>
          <button type="button" class="hg-btn hg-btn--violet" data-action="open-proofs">${t('wb.visualProofBtn', null, 'Visual Proofs →')}</button>
          <button type="button" class="hg-btn hg-btn--full" data-action="copy-link">${this._copyNotice || t('wb.copyProofLink', null, 'Copy Canonical Deep-Link')}</button>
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

    this.root.querySelectorAll('[data-conj-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectConjecture?.(btn.dataset.conjTab);
      });
    });

    this.root.querySelectorAll('[data-bench-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectBenchmark?.(btn.dataset.benchId);
      });
    });

    this.root.querySelector('[data-cat-select]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      if (e.target.value) this.callbacks.onSelectCatalog?.(e.target.value);
    });

    this.root.querySelector('[data-layout-select]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onLayoutModeChange?.(e.target.value);
    });

    this.root.querySelector('[data-action="toggle-frankl-close"]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleFranklClosure?.(e.target.checked);
    });

    this.root.querySelector('[data-action="toggle-frankl-empty"]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleFranklEmpty?.(e.target.checked);
    });

    this.root.querySelectorAll('[data-ryser-witness]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSetRyserWitness?.(btn.dataset.ryserWitness);
      });
    });

    this.root.querySelectorAll('[data-deck-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSetDeckMode?.(btn.dataset.deckMode);
      });
    });

    this.root.querySelector('[data-action="toggle-twin"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleTwinMode?.();
    });

    this.root.querySelectorAll('[data-deck-card]').forEach((btn) => {
      const idx = Number(btn.dataset.deckCard);
      btn.addEventListener('mouseenter', () => this.callbacks.onHoverDeckCard?.(idx));
      btn.addEventListener('mouseleave', () => this.callbacks.onHoverDeckCard?.(-1));
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onInspectDeckCard?.(idx);
      });
    });

    this.root.querySelector('[data-load-deck-card]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onLoadDeckCardAsTarget?.(Number(e.currentTarget.dataset.loadDeckCard));
    });

    this.root.querySelector('[data-action="open-enc"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenInEncyclopedia?.(displayHypergraph || hypergraph);
    });

    this.root.querySelector('[data-action="open-proofs"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenVisualProofs?.();
    });

    this.root.querySelector('[data-action="copy-link"]')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await copyTextToClipboard(window.location.href);
      this._copyNotice = '✓ Copied Deep-Link URL!';
      this.render();
      setTimeout(() => {
        this._copyNotice = '';
        if (this._mounted) this.render();
      }, 2000);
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
