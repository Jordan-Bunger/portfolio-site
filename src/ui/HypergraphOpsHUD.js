import '../styles/hypergraph-ops-hud.css';
import { HYPERGRAPH_CATALOG } from '../math/hypergraphs.js';
import {
  HYPERGRAPH_OPERATIONS,
  UNARY_HYPERGRAPH_OPERATIONS,
} from '../math/hypergraphOps.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';

export class HypergraphOpsHUD {
  constructor({
    onModeChange,
    onOperationChange,
    onOperandChange,
    onAddOperand,
    onRemoveOperand,
    onToggleReduceT0,
    onTogglePlay,
    onOpenInEncyclopedia,
    onOpenInDBEngine,
    onOpenInLoom,
    onOpenInConjectures,
  } = {}) {
    this.callbacks = {
      onModeChange,
      onOperationChange,
      onOperandChange,
      onAddOperand,
      onRemoveOperand,
      onToggleReduceT0,
      onTogglePlay,
      onOpenInEncyclopedia,
      onOpenInDBEngine,
      onOpenInLoom,
      onOpenInConjectures,
    };

    this.root = null;
    this._mounted = false;
    this.state = null;
    this.isPlaying = false;
    this._unsubAudio = null;
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'ops-hud';
    this.root.className = 'ops-hud';
    document.body.appendChild(this.root);
    this._mounted = true;

    this._unsubAudio = hypergraphAudio.subscribeState(({ isPlaying }) => {
      this.isPlaying = isPlaying;
      this.render();
    });
    this.render();
  }

  setState(state) {
    this.state = state;
    if (this._mounted) this.render();
  }

  render() {
    if (!this._mounted || !this.root || !this.state) return;
    const { opMode = 'binary', opId, operands, reduceT0, combined } = this.state;
    const isUnary = opMode === 'unary';
    const op = combined.operation;
    const res = combined.result;

    const opList = isUnary ? UNARY_HYPERGRAPH_OPERATIONS : HYPERGRAPH_OPERATIONS;
    const opOptions = opList
      .map(
        (o) => `<option value="${o.id}" ${o.id === opId ? 'selected' : ''}>${o.symbol}  ${o.name}</option>`
      )
      .join('');

    const catalogOpts = (selectedId, currentObj) => {
      const hasInCat = HYPERGRAPH_CATALOG.some((h) => h.id === selectedId);
      const customOpt =
        !hasInCat && currentObj
          ? `<option value="${currentObj.id}" selected>${currentObj.name} (${currentObj.numEdges}E·${currentObj.numVertices}V)</option>`
          : '';
      return (
        customOpt +
        HYPERGRAPH_CATALOG.map(
          (h) =>
            `<option value="${h.id}" ${h.id === selectedId ? 'selected' : ''}>${h.name} (${h.numEdges}E·${h.numVertices}V)</option>`
        ).join('')
      );
    };

    const operandRows = operands
      .map(
        (h, idx) => `
          <div class="ops-operand-row">
            <span class="ops-operand-tag">H${idx + 1}</span>
            <select class="hg-select" data-operand-idx="${idx}">${catalogOpts(h.id, h)}</select>
            ${
              !isUnary && operands.length > 2
                ? `<button type="button" class="hypergraph-mini-btn" data-remove-op="${idx}" title="Remove Operand">&times;</button>`
                : ''
            }
          </div>
        `
      )
      .join('');

    const scopeBlock = combined.requiresPlaceholder
      ? `
        <div class="ops-placeholder-banner">
          <strong>High-Order Result (${res.numEdges}E × ${res.numVertices}V)</strong><br/>
          Beyond the 0–3 edge exact Euler catalog scope — displaying 3D holographic placeholder.
          ${combined.truncatedForSafety ? '<br/><em>Matrix capped for responsiveness.</em>' : ''}
        </div>
      `
      : `
        <div class="hg-stats-grid">
          <div class="hg-stat-box">Exact 3D Euler<strong>${res.numVertices}V · ${res.numEdges}E</strong></div>
          <div class="hg-stat-box">Canonical Word<strong>${res.word}</strong></div>
        </div>
      `;

    this.root.innerHTML = `
      <aside class="ops-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="Hypergraph Operations Engine">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow hg-eyebrow--emerald">COMBINATORIAL ALGEBRA</span>
            <h2 class="hg-title">Hypergraph Operations</h2>
          </div>
          <div class="hg-stepper">
            <span class="hg-word-chip">${op.symbol}</span>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Panel' : 'Collapse Panel'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>

        ${
          this.collapsed
            ? ''
            : `
        <div class="hg-actions-grid">
          <button type="button" class="hg-btn ${!isUnary ? 'hg-btn--cyan is-active' : ''}" data-op-mode="binary">Binary (2–4 H)</button>
          <button type="button" class="hg-btn ${isUnary ? 'hg-btn--gold is-active' : ''}" data-op-mode="unary">Unary (Tr · min · Cl∪)</button>
        </div>

        <div class="hg-field">
          <label for="ops-select">${isUnary ? 'Unary Operator' : 'Combinatorial Operation'}</label>
          <select id="ops-select" class="hg-select" data-op-select>${opOptions}</select>
        </div>

        <div class="ops-formula-box">
          <strong>${op.formula}</strong><br/>
          <span class="hg-muted-note">${op.description}</span>
        </div>

        <div class="hg-section">
          <div class="hg-row-between">
            <span class="hg-eyebrow hg-eyebrow--muted">${isUnary ? 'Input Hypergraph H' : `Operands (${operands.length} combined left-to-right)`}</span>
            ${
              !isUnary && operands.length < 4
                ? `<button type="button" class="hg-pill is-active" data-action="add-operand">+ Add H${operands.length + 1}</button>`
                : ''
            }
          </div>
          <div class="ops-operands">${operandRows}</div>
        </div>

        <label class="hg-checkbox-row">
          <span>Apply T₀ Quotient Reduction</span>
          <input type="checkbox" ${reduceT0 ? 'checked' : ''} data-action="toggle-t0" />
        </label>

        ${scopeBlock}

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn hg-btn--primary ${this.isPlaying ? 'is-active' : ''}" data-action="toggle-play">
            ${this.isPlaying ? '■ Stop Audio' : '▶ Audition Result'}
          </button>
          ${
            combined.requiresPlaceholder
              ? `<button type="button" class="hg-btn hg-btn--cyan" data-action="open-db">Preview in R³ DB &rarr;</button>`
              : `<button type="button" class="hg-btn hg-btn--cyan" data-action="open-enc">Inspect in Encyclopedia &rarr;</button>`
          }
          <button type="button" class="hg-btn hg-btn--gold" data-action="open-conjectures">
            Test in Conjectures &rarr;
          </button>
          <button type="button" class="hg-btn" data-action="open-loom">
            Acoustic Loom &rarr;
          </button>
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

    this.root.querySelectorAll('[data-op-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onModeChange?.(btn.dataset.opMode);
      });
    });
    this.root.querySelector('[data-op-select]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onOperationChange?.(e.target.value);
    });
    this.root.querySelectorAll('[data-operand-idx]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        e.stopPropagation();
        this.callbacks.onOperandChange?.(Number(sel.dataset.operandIdx), e.target.value);
      });
    });
    this.root.querySelectorAll('[data-remove-op]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onRemoveOperand?.(Number(btn.dataset.removeOp));
      });
    });
    this.root.querySelector('[data-action="add-operand"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onAddOperand?.();
    });
    this.root.querySelector('[data-action="toggle-t0"]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleReduceT0?.(e.target.checked);
    });
    this.root.querySelector('[data-action="toggle-play"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePlay?.();
    });
    this.root.querySelector('[data-action="open-enc"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenInEncyclopedia?.(res);
    });
    this.root.querySelector('[data-action="open-db"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenInDBEngine?.(res);
    });
    this.root.querySelector('[data-action="open-loom"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenInLoom?.(res);
    });
    this.root.querySelector('[data-action="open-conjectures"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenInConjectures?.(res);
    });
  }

  unmount() {
    this._unsubAudio?.();
    this._unsubAudio = null;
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
