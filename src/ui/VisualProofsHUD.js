/**
 * VisualProofsHUD — Interactive 3D Theorems & Cross-Linked Formal Glossary Panel
 */

import '../styles/visual-proofs-hud.css';
import { FORMAL_GLOSSARY, PROOF_CATALOG } from '../math/visualProofs.js';
import { copyTextToClipboard } from '../math/hypergraphExport.js';

export class VisualProofsHUD {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.root = null;
    this._mounted = false;
    this.state = null;
    this._copyNotice = '';
  }

  mount() {
    if (this._mounted) return;
    this.root = document.createElement('div');
    this.root.id = 'visual-proofs-hud';
    this.root.className = 'visual-proofs-hud';
    document.body.appendChild(this.root);
    this._mounted = true;
    this.render();
  }

  setState(state) {
    this.state = state;
    if (this._mounted) this.render();
  }

  _renderProofsBody() {
    const { proofId, stepIndex, steps, gyoCyclic, autoPlaying } = this.state;
    const meta = PROOF_CATALOG.find((p) => p.id === proofId) || PROOF_CATALOG[0];
    const step = steps[stepIndex] || steps[0];

    const proofTabs = PROOF_CATALOG.map(
      (p) =>
        `<button type="button" class="vp-tab-btn ${p.id === proofId ? 'is-active' : ''}" data-proof-id="${p.id}">${p.shortTitle}</button>`
    ).join('');

    const stepDots = steps
      .map(
        (_, i) =>
          `<button type="button" class="vp-step-dot ${i === stepIndex ? 'is-active' : ''}" data-step-idx="${i}" title="Step ${i + 1}">${i + 1}</button>`
      )
      .join('');

    const gyoToggle =
      proofId === 'gyo-acyclicity'
        ? `
        <label class="hg-checkbox-row">
          <span>Switch to Cyclic DB Schema (See GYO Halt!)</span>
          <input type="checkbox" ${gyoCyclic ? 'checked' : ''} data-action="toggle-gyo-cyclic" />
        </label>
      `
        : '';

    return `
      <div class="vp-proof-tabs">${proofTabs}</div>

      <div class="vp-theorem-box">
        <span class="hg-eyebrow" style="color:${meta.accent};">${meta.title}</span>
        <strong class="vp-theorem-formula">${meta.theorem}</strong>
      </div>

      ${gyoToggle}

      <div class="vp-step-card">
        <div class="hg-row-between">
          <span class="hg-eyebrow" style="color:#7dd3fc;">Step ${stepIndex + 1} / ${steps.length}</span>
          ${step.bridgeLabel ? `<span class="hg-word-chip">${step.bridgeLabel}</span>` : ''}
        </div>
        <h3 class="vp-step-title">${step.title}</h3>
        <div class="vp-algebra-readout">${step.algebra}</div>
        <p class="vp-step-narration">${step.narration}</p>

        <div class="vp-step-dots">${stepDots}</div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn" data-action="prev-step" ${stepIndex === 0 ? 'disabled' : ''}>&larr; Prev</button>
          <button type="button" class="hg-btn hg-btn--violet" data-action="next-step" ${stepIndex === steps.length - 1 ? 'disabled' : ''}>Next &rarr;</button>
          <button type="button" class="hg-btn hg-btn--cyan hg-btn--full ${autoPlaying ? 'is-active' : ''}" data-action="toggle-auto">
            ${autoPlaying ? '■ Pause Walkthrough' : '▶ Auto-Play 3D Proof'}
          </button>
        </div>
      </div>

      <div class="hg-actions-grid">
        <button type="button" class="hg-btn" data-action="open-enc">Inspect in Encyclopedia &rarr;</button>
        <button type="button" class="hg-btn hg-btn--gold" data-action="open-conj">Conjectures Lab &rarr;</button>
        <button type="button" class="hg-btn hg-btn--full" data-action="copy-link">${this._copyNotice || 'Copy Canonical Proof Link'}</button>
      </div>
    `;
  }

  _renderGlossaryBody() {
    const itemsHtml = FORMAL_GLOSSARY.map(
      (item, idx) => `
        <div class="vp-glossary-item">
          <div class="hg-row-between">
            <strong class="vp-glossary-term">${item.term}</strong>
            <span class="hg-word-chip">${item.symbol}</span>
          </div>
          <div class="vp-glossary-def">${item.formalDef}</div>
          <p class="vp-glossary-int">${item.intuition}</p>
          <div class="vp-glossary-actions">
            <button type="button" class="hg-pill is-active" data-gloss-witness="${idx}">3D Witness &rarr;</button>
            ${
              item.galleryId || item.booleanQuery
                ? `<button type="button" class="hg-pill" data-gloss-grid="${idx}">3D Property Grid &rarr;</button>`
                : ''
            }
            ${
              item.proofId
                ? `<button type="button" class="hg-pill" data-gloss-proof="${item.proofId}">Visual Proof &rarr;</button>`
                : ''
            }
          </div>
        </div>
      `
    ).join('');

    return `
      <p class="vp-step-narration" style="margin:0;">Click any formal definition to jump directly to its live 3D witness or matching 3D Property Grid.</p>
      <div class="vp-glossary-list">${itemsHtml}</div>
    `;
  }

  render() {
    if (!this._mounted || !this.root || !this.state) return;
    const { hudMode } = this.state;

    this.root.innerHTML = `
      <aside class="visual-proofs-panel" aria-label="Interactive Definitions and Visual Proofs Atlas">
        <div class="hg-row-between">
          <div>
            <span class="hg-eyebrow" style="color:#c084fc;">VISUAL-PROOF ATLAS</span>
            <h2 class="hg-title">${hudMode === 'glossary' ? 'Formal Definitions Glossary' : 'Animated 3D Theorems'}</h2>
          </div>
        </div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn ${hudMode === 'proofs' ? 'hg-btn--violet is-active' : ''}" data-hud-mode="proofs">3D Proofs (4)</button>
          <button type="button" class="hg-btn ${hudMode === 'glossary' ? 'hg-btn--cyan is-active' : ''}" data-hud-mode="glossary">Definitions (${FORMAL_GLOSSARY.length})</button>
        </div>

        ${hudMode === 'glossary' ? this._renderGlossaryBody() : this._renderProofsBody()}
      </aside>
    `;

    this.root.querySelectorAll('[data-hud-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSetHudMode?.(btn.dataset.hudMode);
      });
    });

    this.root.querySelectorAll('[data-proof-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectProof?.(btn.dataset.proofId);
      });
    });

    this.root.querySelectorAll('[data-step-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSetStep?.(Number(btn.dataset.stepIdx));
      });
    });

    this.root.querySelector('[data-action="prev-step"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSetStep?.(this.state.stepIndex - 1);
    });

    this.root.querySelector('[data-action="next-step"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSetStep?.(this.state.stepIndex + 1);
    });

    this.root.querySelector('[data-action="toggle-auto"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleAutoplay?.();
    });

    this.root.querySelector('[data-action="toggle-gyo-cyclic"]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleGyoCyclic?.(e.target.checked);
    });

    this.root.querySelector('[data-action="open-enc"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenEncyclopedia?.();
    });

    this.root.querySelector('[data-action="open-conj"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenConjectures?.();
    });

    this.root.querySelector('[data-action="copy-link"]')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await copyTextToClipboard(window.location.href);
      this._copyNotice = '✓ Copied Proof Link!';
      this.render();
      setTimeout(() => {
        this._copyNotice = '';
        if (this._mounted) this.render();
      }, 2000);
    });

    this.root.querySelectorAll('[data-gloss-witness]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const entry = FORMAL_GLOSSARY[Number(btn.dataset.glossWitness)];
        if (entry) this.callbacks.onGlossaryInspectWitness?.(entry);
      });
    });

    this.root.querySelectorAll('[data-gloss-grid]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const entry = FORMAL_GLOSSARY[Number(btn.dataset.glossGrid)];
        if (entry) this.callbacks.onGlossaryOpenGrid?.(entry);
      });
    });

    this.root.querySelectorAll('[data-gloss-proof]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onGlossaryOpenProof?.(btn.dataset.glossProof);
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
