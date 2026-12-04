import '../styles/gallery-hud.css';
import {
  RELATION_CUBE_FACES,
  RELATION_CUBE_VERTICES,
} from '../math/propertyGalleries.js';

export class RelationCubeHUD {
  constructor({
    onOpenClassGallery,
    onHoverClass,
    onToggleFace,
    onOpenAllProperties,
    onBackEncyclopedia,
  } = {}) {
    this.callbacks = {
      onOpenClassGallery,
      onHoverClass,
      onToggleFace,
      onOpenAllProperties,
      onBackEncyclopedia,
    };

    this.root = null;
    this._mounted = false;
    this.hoveredBits = null;
    this.activeFaces = new Set(['face-D', 'face-O', 'face-S']);
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'relation-cube-hud';
    this.root.className = 'gallery-hud';
    document.body.appendChild(this.root);
    this._mounted = true;
    this.render();
  }

  setHoveredBits(bits) {
    this.hoveredBits = bits || null;
    if (!this._mounted) return;
    this.root.querySelectorAll('[data-cube-bits]').forEach((btn) => {
      btn.classList.toggle('is-hovered', btn.dataset.cubeBits === this.hoveredBits);
    });
    this._renderHoverBox();
  }

  _renderHoverBox() {
    const box = this.root?.querySelector('[data-cube-hover-box]');
    if (!box) return;
    const v = RELATION_CUBE_VERTICES.find((c) => c.bits === this.hoveredBits);
    if (!v) {
      box.innerHTML = `
        <span class="gallery-hover-card__title">Click any corner chamber to inspect its 3D Grid</span>
        <span class="gallery-hover-card__meta">Each vertex holds all n = 0..3 members of its (D, O, S) class in a nested 3D lattice.</span>
      `;
      return;
    }
    box.innerHTML = `
      <span class="gallery-hover-card__title">${v.label}</span>
      <span class="gallery-hover-card__meta">${v.members.length} hypergraphs (n = 0..3) · Click to open 3D Property Grid &rarr;</span>
      <span style="font-size:0.68rem;color:#94a3b8;line-height:1.38;">${v.description}</span>
    `;
  }

  render() {
    if (!this._mounted || !this.root) return;

    const faceBtns = RELATION_CUBE_FACES.map(
      (f) => `
        <button type="button" class="gallery-axis-btn ${this.activeFaces.has(f.id) ? 'is-active' : ''}" data-face-id="${f.id}">
          <span style="color:${f.accent};font-weight:700;">${f.axis} = 1</span>
          <span style="font-size:0.56rem;opacity:0.8;">Face Hyperedge</span>
        </button>`
    ).join('');

    const vertexBtns = RELATION_CUBE_VERTICES.map(
      (v) => `
        <button type="button" class="gallery-vertex-btn ${this.hoveredBits === v.bits ? 'is-hovered' : ''}" data-cube-bits="${v.bits}" data-open-class="${v.id}">
          <span class="gallery-vertex-btn__top">
            <span style="color:${v.accent};">${v.shortLabel}</span>
            <span>${v.members.length}</span>
          </span>
          <span class="gallery-vertex-btn__sub">Open 3D Grid &rarr;</span>
        </button>`
    ).join('');

    this.root.innerHTML = `
      <aside class="gallery-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="3D Relation Cube Navigator">
        <div class="hg-row-between">
          <div class="hg-title-group">
            <span class="hg-eyebrow hg-eyebrow--cyan">3-BIT BINARY RELATION CUBE</span>
            <h2 class="hg-title">(D / O / S) Cube Hypergraph</h2>
          </div>
          <div class="hg-stepper">
            <span class="hg-word-chip">8V · 34 H</span>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Panel' : 'Collapse Panel'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>

        ${
          this.collapsed
            ? ''
            : `
        <div class="gallery-hover-card" data-cube-hover-box></div>

        <div class="hg-section">
          <span class="gallery-group-title">Toggle Cube Face Hyperedges (X=D · Y=O · Z=S)</span>
          <div class="gallery-axes-legend">${faceBtns}</div>
        </div>

        <div class="hg-section">
          <span class="gallery-group-title">8 Fundamental Classes (Click to Enter 3D Grid)</span>
          <div class="gallery-vertex-grid">${vertexBtns}</div>
        </div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn hg-btn--cyan" data-action="all-props">All Property Grids &rarr;</button>
          <button type="button" class="hg-btn" data-action="back-enc">&larr; Encyclopedia</button>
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

    if (this.collapsed) return;

    this._renderHoverBox();

    this.root.querySelectorAll('[data-face-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.faceId;
        if (this.activeFaces.has(id)) this.activeFaces.delete(id);
        else this.activeFaces.add(id);
        this.callbacks.onToggleFace?.(id, this.activeFaces.has(id));
        this.render();
      });
    });

    this.root.querySelectorAll('[data-open-class]').forEach((btn) => {
      const bits = btn.dataset.cubeBits;
      const classId = btn.dataset.openClass;
      btn.addEventListener('mouseenter', () => {
        this.setHoveredBits(bits);
        this.callbacks.onHoverClass?.(bits);
      });
      btn.addEventListener('mouseleave', () => {
        this.setHoveredBits(null);
        this.callbacks.onHoverClass?.(null);
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onOpenClassGallery?.(classId);
      });
    });

    this.root.querySelector('[data-action="all-props"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenAllProperties?.();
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
