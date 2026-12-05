/**
 * VisualProofsHUD — Interactive 3D Theorems & Cross-Linked Formal Glossary Panel
 */

import '../styles/visual-proofs-hud.css';
import { FORMAL_GLOSSARY, PROOF_CATALOG } from '../math/visualProofs.js';
import { copyTextToClipboard } from '../math/hypergraphExport.js';
import { subscribeLocale, t } from '../services/i18n.js';

export class VisualProofsHUD {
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

  _localizeStep(proofId, stepIndex, steps, step, gyoCyclic) {
    if (proofId === 'gyo-acyclicity') {
      if (stepIndex === 0) {
        const edges = step.leftHg?.numEdges ?? 3;
        const verts = step.leftHg?.numVertices ?? 5;
        return {
          title: t('proof.gyo-acyclicity.initTitle', { edges, verts }, step.title),
          narration: gyoCyclic
            ? t('proof.gyo-acyclicity.initCyclic', null, step.narration)
            : t('proof.gyo-acyclicity.initAcyclic', null, step.narration),
        };
      }
      const isFinal = stepIndex === steps.length - 1;
      if (isFinal) {
        if (gyoCyclic) {
          const coreMatch = String(step.narration || '').match(/\{([^}]+)\}/);
          const core = coreMatch ? `{${coreMatch[1]}}` : '{e1, e2, e3}';
          return {
            title: t('proof.gyo-acyclicity.finalCyclicTitle', { num: stepIndex + 1 }, step.title),
            narration: t('proof.gyo-acyclicity.finalCyclic', { core }, step.narration),
          };
        }
        const totalMatch = String(step.algebra || '').match(/\/(\d+)/);
        const total = totalMatch ? totalMatch[1] : String(steps.length);
        return {
          title: t('proof.gyo-acyclicity.finalAcyclicTitle', { num: stepIndex + 1 }, step.title),
          narration: t('proof.gyo-acyclicity.finalAcyclic', { total }, step.narration),
        };
      }
      const stepMatch = String(step.algebra || '').match(/Step\s+(\d+)\/(\d+)/i);
      const stNum = stepMatch ? stepMatch[1] : String(stepIndex);
      const total = stepMatch ? stepMatch[2] : String(steps.length);
      const label = step.leftWitness?.title || step.title;
      return {
        title: step.title,
        narration: t('proof.gyo-acyclicity.midNarration', { step: stNum, total, label }, step.narration),
      };
    }

    const baseKey = `proof.${proofId}.s${stepIndex}`;
    return {
      title: t(`${baseKey}.title`, null, step.title),
      narration: t(`${baseKey}.narration`, null, step.narration),
    };
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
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

    const locStep = this._localizeStep(proofId, stepIndex, steps, step, gyoCyclic);
    const theoremTitle = t(`proof.${meta.id}.title`, null, meta.title);

    const gyoToggle =
      proofId === 'gyo-acyclicity'
        ? `
        <label class="hg-checkbox-row">
          <span>${t('wb.gyoCyclicToggle', null, 'Switch to Cyclic DB Schema (See GYO Halt!)')}</span>
          <input type="checkbox" ${gyoCyclic ? 'checked' : ''} data-action="toggle-gyo-cyclic" />
        </label>
      `
        : '';

    return `
      <div class="vp-proof-tabs">${proofTabs}</div>

      <div class="vp-theorem-box">
        <span class="hg-eyebrow hg-eyebrow--violet">${theoremTitle}</span>
        <strong class="vp-theorem-formula">${meta.theorem}</strong>
      </div>

      ${gyoToggle}

      <div class="vp-step-card">
        <div class="hg-row-between">
          <span class="hg-eyebrow hg-eyebrow--cyan">${t('wb.stepCounter', { current: stepIndex + 1, total: steps.length }, `Step ${stepIndex + 1} / ${steps.length}`)}</span>
          ${step.bridgeLabel ? `<span class="hg-word-chip">${step.bridgeLabel}</span>` : ''}
        </div>
        <h3 class="vp-step-title">${locStep.title}</h3>
        <div class="vp-algebra-readout">${step.algebra}</div>
        <p class="vp-step-narration">${locStep.narration}</p>

        <div class="vp-step-dots">${stepDots}</div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn" data-action="prev-step" ${stepIndex === 0 ? 'disabled' : ''}>${t('wb.prevStep', null, '← Prev')}</button>
          <button type="button" class="hg-btn hg-btn--violet" data-action="next-step" ${stepIndex === steps.length - 1 ? 'disabled' : ''}>${t('wb.nextStep', null, 'Next →')}</button>
          <button type="button" class="hg-btn hg-btn--cyan hg-btn--full ${autoPlaying ? 'is-active' : ''}" data-action="toggle-auto">
            ${autoPlaying ? t('wb.pauseWalkthrough', null, '■ Pause Walkthrough') : t('wb.autoPlayProof', null, '▶ Auto-Play 3D Proof')}
          </button>
        </div>
      </div>

      <div class="hg-actions-grid">
        <button type="button" class="hg-btn" data-action="open-enc">${t('wb.openEncyclopedia', null, 'Inspect in Encyclopedia →')}</button>
        <button type="button" class="hg-btn hg-btn--gold" data-action="open-conj">${t('wb.openConjectures', null, 'Conjectures Lab →')}</button>
        <button type="button" class="hg-btn hg-btn--full" data-action="copy-link">${this._copyNotice || t('wb.copyProofLink', null, 'Copy Canonical Proof Link')}</button>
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
            <button type="button" class="hg-pill is-active" data-gloss-witness="${idx}">${t('wb.witness3d', null, '3D Witness →')}</button>
            ${
              item.galleryId || item.booleanQuery
                ? `<button type="button" class="hg-pill" data-gloss-grid="${idx}">${t('wb.propertyGrid3d', null, '3D Property Grid →')}</button>`
                : ''
            }
            ${
              item.proofId
                ? `<button type="button" class="hg-pill" data-gloss-proof="${item.proofId}">${t('wb.visualProofBtn', null, 'Visual Proof →')}</button>`
                : ''
            }
          </div>
        </div>
      `
    ).join('');

    return `
      <p class="vp-step-narration" style="margin:0;">${t('wb.glossaryIntro', null, 'Click any formal definition to jump directly to its live 3D witness or matching 3D Property Grid.')}</p>
      <div class="vp-glossary-list">${itemsHtml}</div>
    `;
  }

  render() {
    if (!this._mounted || !this.root || !this.state) return;
    const { hudMode } = this.state;

    this.root.innerHTML = `
      <aside class="visual-proofs-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="Interactive Definitions and Visual Proofs Atlas">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow hg-eyebrow--violet">${t('wb.visualProofsEyebrow', null, 'VISUAL-PROOF ATLAS')}</span>
            <h2 class="hg-title">${hudMode === 'glossary' ? t('wb.glossaryTitle', null, 'Formal Definitions Glossary') : t('wb.visualProofsTitle', null, 'Animated 3D Theorems')}</h2>
          </div>
          <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Atlas' : 'Collapse Atlas'}">${this.collapsed ? '+' : '−'}</button>
        </div>

        ${
          this.collapsed
            ? ''
            : `
        <div class="hg-actions-grid">
          <button type="button" class="hg-btn ${hudMode === 'proofs' ? 'hg-btn--violet is-active' : ''}" data-hud-mode="proofs">${t('wb.proofsTab', null, '3D Proofs (4)')}</button>
          <button type="button" class="hg-btn ${hudMode === 'glossary' ? 'hg-btn--cyan is-active' : ''}" data-hud-mode="glossary">${t('wb.glossaryTab', { count: FORMAL_GLOSSARY.length }, `Definitions (${FORMAL_GLOSSARY.length})`)}</button>
        </div>

        ${hudMode === 'glossary' ? this._renderGlossaryBody() : this._renderProofsBody()}`
        }
      </aside>
    `;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.render();
    });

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
