import '../styles/gallery-hud.css';
import { PROPERTY_GALLERIES } from '../math/propertyGalleries.js';

export class PropertyGalleryHUD {
  constructor({
    onSelectGallery,
    onSelectHypergraph,
    onOpenRelationCube,
    onBackEncyclopedia,
  } = {}) {
    this.callbacks = {
      onSelectGallery,
      onSelectHypergraph,
      onOpenRelationCube,
      onBackEncyclopedia,
    };

    this.root = null;
    this._mounted = false;
    this.gallery = null;
    this.gridDims = [0, 0, 0];
    this.hoveredHg = null;
  }

  mount() {
    if (this._mounted) return;
    this.root = document.createElement('div');
    this.root.id = 'property-gallery-hud';
    this.root.className = 'gallery-hud';
    document.body.appendChild(this.root);
    this._mounted = true;
    this.render();
  }

  setGallery(gallery, gridDims) {
    this.gallery = gallery;
    this.gridDims = gridDims || [0, 0, 0];
    this.hoveredHg = null;
    if (this._mounted) this.render();
  }

  setHoveredHypergraph(hg) {
    this.hoveredHg = hg || null;
    if (!this._mounted) return;
    this._renderHoverCard();
  }

  _renderHoverCard() {
    const box = this.root?.querySelector('[data-pg-hover-box]');
    if (!box) return;
    const h = this.hoveredHg;
    if (!h) {
      box.innerHTML = `
        <span class="gallery-hover-card__title">Hover or click any 3D cell to inspect</span>
        <span class="gallery-hover-card__meta">3D Grid: ${this.gridDims.join(' × ')} · Orbit or WASD+QE to fly through layers</span>
      `;
      return;
    }
    box.innerHTML = `
      <span class="gallery-hover-card__title">${h.name}</span>
      <span class="gallery-hover-card__meta">${h.word} · ${h.numVertices}V × ${h.numEdges}E · Cube ${h.properties.cubeClass.label}</span>
      <span style="font-size:0.66rem;color:#94a3b8;">Click to open in Hypergraph Encyclopedia &rarr;</span>
    `;
  }

  render() {
    if (!this._mounted || !this.root || !this.gallery) return;
    const g = this.gallery;

    // Group navigable property scenes cleanly
    const groups = ['Relation Cube (D/O/S)', 'Combinatorial Properties', 'Catalog Slices (n = 0..3)'];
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

    this.root.innerHTML = `
      <aside class="gallery-panel" aria-label="3D Property Grid Gallery">
        <div class="hg-row-between">
          <div>
            <span class="hg-eyebrow" style="color:${g.accent};">${g.group.toUpperCase()}</span>
            <h2 class="hg-title">${g.title}</h2>
          </div>
          <span class="hg-word-chip">${g.members.length} H</span>
        </div>

        <div class="hg-algo-meta"><strong>Algorithm:</strong> ${g.algorithm}</div>
        <p style="margin:0;font-size:0.72rem;color:#94a3b8;line-height:1.4;">${g.description}</p>

        <div class="gallery-hover-card" data-pg-hover-box></div>

        <div class="hg-actions-grid">
          <button type="button" class="hg-btn hg-btn--cyan" data-action="open-cube">&larr; 3D (D/O/S) Cube</button>
          <button type="button" class="hg-btn" data-action="back-enc">&larr; Encyclopedia</button>
        </div>

        ${sectionsHtml}
      </aside>
    `;

    this._renderHoverCard();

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
