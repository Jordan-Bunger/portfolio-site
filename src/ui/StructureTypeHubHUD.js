/**
 * StructureTypeHubHUD — Progressive-Disclosure Inspector for /structures/<type> (P11.1)
 *
 * Mirrors StructuresHUD's 8-aesthetic glassmorphic right drawer and mobile <=860px
 * auto-collapse behavior while surfacing a structure's curated presets, live audio
 * preview, unary/binary operations, typed cross-structure relations, and (for
 * `hypergraph`) direct Researcher Workbench jumps.
 */

import '../styles/structures-hud.css';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { STRUCTURE_CATEGORIES } from '../math/structures/index.js';
import { subscribeLocale, t } from '../services/i18n.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class StructureTypeHubHUD {
  constructor({
    onBackToHub,
    onSelectPreset,
    onOpenLab,
    onToggleAudio,
    onOpenSoundProof,
    onApplyUnaryOp,
    onApplyBinaryOp,
    onJumpRelation,
    onNavigateQuery,
    onLayoutChange,
  } = {}) {
    this.onBackToHub = onBackToHub;
    this.onSelectPreset = onSelectPreset;
    this.onOpenLab = onOpenLab;
    this.onToggleAudio = onToggleAudio;
    this.onOpenSoundProof = onOpenSoundProof;
    this.onApplyUnaryOp = onApplyUnaryOp;
    this.onApplyBinaryOp = onApplyBinaryOp;
    this.onJumpRelation = onJumpRelation;
    this.onNavigateQuery = onNavigateQuery;
    this.onLayoutChange = onLayoutChange;

    this.root = null;
    this._mounted = false;
    this.collapsed = typeof window !== 'undefined' ? window.innerWidth <= 860 : false;
    this._userToggledCollapse = false;

    this.layout = null;
    this.selectedPresetId = null;
    this.isPlaying = false;
    this._unsubAudio = null;
    this._unsubLocale = null;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse && typeof window !== 'undefined') {
      this.collapsed = window.innerWidth <= 860;
    }

    this.root = document.createElement('aside');
    this.root.id = 'structure-type-hub-hud';
    this.root.className = 'structures-hud structure-type-hub-hud';
    this.root.setAttribute('aria-label', 'Structure Type Hub Inspector');
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleClick(e);
    });
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.root);
    this._mounted = true;

    this._unsubAudio = hypergraphAudio.subscribeState(({ isPlaying }) => {
      this.isPlaying = Boolean(isPlaying);
      this.render();
    });
    this._unsubLocale = subscribeLocale(() => this.render());

    this.render();
  }

  unmount() {
    this._unsubAudio?.();
    this._unsubAudio = null;
    this._unsubLocale?.();
    this._unsubLocale = null;
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }

  setState({ layout, selectedPresetId } = {}) {
    if (layout) this.layout = layout;
    if (selectedPresetId !== undefined) this.selectedPresetId = selectedPresetId;
    if (this._mounted) this.render();
  }

  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || this.collapsed || viewportWidth <= 860) return 0;
    return Math.min(430, viewportWidth * 0.38) + 28;
  }

  _handleClick(e) {
    if (e.target.closest('[data-sth-collapse]')) {
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.render();
      this.onLayoutChange?.(true);
      return;
    }
    if (e.target.closest('[data-sth-back]')) {
      this.onBackToHub?.();
      return;
    }
    const openBtn = e.target.closest('[data-sth-open-preset]');
    if (openBtn) {
      this.onOpenLab?.(openBtn.dataset.sthOpenPreset);
      return;
    }
    const previewBtn = e.target.closest('[data-sth-select-preset]');
    if (previewBtn) {
      this.onSelectPreset?.(previewBtn.dataset.sthSelectPreset);
      return;
    }
    if (e.target.closest('[data-sth-audio]')) {
      this.onToggleAudio?.();
      return;
    }
    if (e.target.closest('[data-sth-soundproof]')) {
      this.onOpenSoundProof?.();
      return;
    }
    const opBtn = e.target.closest('[data-sth-op]');
    if (opBtn) {
      const opType = opBtn.dataset.sthOpType;
      const opId = opBtn.dataset.sthOp;
      const partnerId = opBtn.dataset.sthOpPartner || null;
      if (opType === 'binary') {
        this.onApplyBinaryOp?.(opId, partnerId);
      } else {
        this.onApplyUnaryOp?.(opId);
      }
      return;
    }
    const relBtn = e.target.closest('[data-sth-rel]');
    if (relBtn) {
      this.onJumpRelation?.(relBtn.dataset.sthRel);
      return;
    }
    const wbBtn = e.target.closest('[data-sth-wb]');
    if (wbBtn) {
      this.onNavigateQuery?.(wbBtn.dataset.sthWb);
    }
  }

  render() {
    if (!this._mounted || !this.root) return;
    if (!this.layout) {
      this.root.innerHTML = '';
      return;
    }

    const {
      plugin,
      presetNodes,
      operationPortals,
      relationPortals,
      workbenchPortals,
    } = this.layout;

    const categoryMeta = STRUCTURE_CATEGORIES.find((c) => c.id === plugin.category);
    const activePreset =
      presetNodes.find((p) => p.id === this.selectedPresetId) || presetNodes[0] || null;

    if (this.collapsed) {
      this.root.innerHTML = `
        <div class="structures-panel is-collapsed">
          <div class="structures-topbar">
            <span class="structures-collapsed-chip">
              <span style="color:${esc(plugin.accent)}">${esc(plugin.symbol)}</span>
              <span>${esc(plugin.shortName)}</span>
            </span>
            <button type="button" class="structures-tab-btn" data-sth-collapse aria-expanded="false">
              ${esc(t('p11.typeHub.expand', null, 'Expand +'))}
            </button>
          </div>
        </div>
      `;
      return;
    }

    const unaryOps = operationPortals.filter((o) => o.opType === 'unary');
    const binaryOps = operationPortals.filter((o) => o.opType === 'binary');

    this.root.innerHTML = `
      <div class="structures-panel">
        <div class="structures-topbar">
          <button type="button" class="structures-tab-btn" data-sth-back>
            ← ${esc(t('p11.typeHub.allStructures', null, 'All 25 Structures'))}
          </button>
          <button type="button" class="structures-tab-btn" data-sth-collapse aria-expanded="true">
            ${esc(t('p11.typeHub.minimize', null, 'Minimize −'))}
          </button>
        </div>

        <div class="structures-body sth-body">
          <div class="sth-header">
            <div class="sth-eyebrow">
              <span class="sth-cat-dot" style="background:${esc(categoryMeta?.accent || plugin.accent)}"></span>
              <span>${esc(categoryMeta?.shortLabel || plugin.category)} · ${presetNodes.length} ${esc(t('p11.typeHub.presetsCount', null, 'PRESETS'))}</span>
            </div>
            <h2 class="sth-title">
              <span class="sth-symbol" style="color:${esc(plugin.accent)}">${esc(plugin.symbol)}</span>
              ${esc(plugin.name)}
            </h2>
            <p class="sth-desc">${esc(plugin.description)}</p>
          </div>

          ${
            activePreset
              ? `
            <section class="sth-card sth-card--featured">
              <div class="sth-card__head">
                <span class="sth-badge">${esc(t('p11.typeHub.previewing', null, 'LIVE 3D PREVIEW'))}</span>
                <span class="sth-mono">#${activePreset.index + 1} / ${presetNodes.length}</span>
              </div>
              <h3 class="sth-card__title">${esc(activePreset.name)}</h3>
              <p class="sth-card__desc">${esc(activePreset.description)}</p>
              <div class="sth-actions">
                <button type="button" class="sth-btn sth-btn--primary" data-sth-open-preset="${esc(activePreset.id)}">
                  ${esc(t('p11.typeHub.openLab', null, 'Open Interactive Lab →'))}
                </button>
                <button type="button" class="sth-btn" data-sth-audio>
                  ${this.isPlaying ? '■ ' + esc(t('p11.typeHub.stopAudio', null, 'Stop')) : '▶ ' + esc(t('p11.typeHub.playSound', null, 'Sound'))}
                </button>
                <button type="button" class="sth-btn" data-sth-soundproof>
                  ♫ ${esc(t('p11.typeHub.loom', null, 'Loom'))}
                </button>
              </div>
            </section>
          `
              : ''
          }

          <section class="sth-section">
            <div class="sth-section__label">${esc(t('p11.typeHub.presetsHeading', null, 'CURATED PRESETS'))}</div>
            <div class="sth-preset-list">
              ${presetNodes
                .map(
                  (p) => `
                <div class="sth-preset-row ${activePreset?.id === p.id ? 'is-active' : ''}">
                  <button type="button" class="sth-preset-select" data-sth-select-preset="${esc(p.id)}">
                    <span class="sth-preset-idx">${String(p.index + 1).padStart(2, '0')}</span>
                    <span class="sth-preset-name">${esc(p.name)}</span>
                  </button>
                  <button type="button" class="sth-preset-go" data-sth-open-preset="${esc(p.id)}" title="Open in Lab">
                    →
                  </button>
                </div>
              `
                )
                .join('')}
            </div>
          </section>

          <section class="sth-section">
            <div class="sth-section__label">${esc(t('p11.typeHub.opsHeading', null, 'UNARY & BINARY OPERATIONS'))}</div>
            <div class="sth-chip-grid">
              ${unaryOps
                .map(
                  (op) => `
                <button type="button" class="sth-chip sth-chip--unary" data-sth-op="${esc(op.opId)}" data-sth-op-type="unary" title="${esc(op.description)}">
                  <span class="sth-chip__sym">${esc(op.symbol)}</span>
                  <span>${esc(op.shortLabel)}</span>
                </button>
              `
                )
                .join('')}
              ${binaryOps
                .map(
                  (op) => `
                <button type="button" class="sth-chip sth-chip--binary" data-sth-op="${esc(op.opId)}" data-sth-op-type="binary" data-sth-op-partner="${esc(op.partnerId || '')}" title="${esc(op.description)}">
                  <span class="sth-chip__sym">${esc(op.symbol)}</span>
                  <span>${esc(op.shortLabel)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </section>

          ${
            relationPortals.length > 0
              ? `
            <section class="sth-section">
              <div class="sth-section__label">${esc(t('p11.typeHub.relationsHeading', null, 'CROSS-STRUCTURE RELATIONS'))}</div>
              <div class="sth-rel-list">
                ${relationPortals
                  .map(
                    (rel) => `
                  <button type="button" class="sth-rel-btn" data-sth-rel="${esc(rel.targetId)}" title="${esc(rel.description)}">
                    <span class="sth-rel-kind" style="color:${esc(rel.color)};border-color:${esc(rel.color)}44">
                      ${esc(rel.kindSymbol)} ${esc(rel.kindLabel)}
                    </span>
                    <span class="sth-rel-target">${esc(rel.targetSymbol)} ${esc(rel.targetName)}</span>
                    <span class="sth-rel-arrow">→</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            </section>
          `
              : ''
          }

          ${
            workbenchPortals.length > 0
              ? `
            <section class="sth-section">
              <div class="sth-section__label">${esc(t('p11.typeHub.workbenchHeading', null, 'HYPERGRAPH RESEARCHER WORKBENCH'))}</div>
              <div class="sth-chip-grid">
                ${workbenchPortals
                  .map(
                    (wb) => `
                  <button type="button" class="sth-chip sth-chip--wb" data-sth-wb="${esc(wb.canonicalQuery)}" title="${esc(wb.description)}">
                    <span class="sth-chip__sym" style="color:${esc(wb.color)}">${esc(wb.symbol)}</span>
                    <span>${esc(wb.label)}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            </section>
          `
              : ''
          }
        </div>
      </div>
    `;
  }
}
