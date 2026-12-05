import '../styles/soundproof-hud.css';
import { SCALE_MODES, hypergraphAudio } from '../audio/hypergraphAudio.js';

export class SoundProofHUD {
  constructor({ onTogglePlay, onTranspose, onBackToHypergraph } = {}) {
    this.onTogglePlay = onTogglePlay;
    this.onTranspose = onTranspose;
    this.onBackToHypergraph = onBackToHypergraph;

    this.root = null;
    this._mounted = false;
    this.hypergraph = null;
    this.soundproofSpec = null;
    this.returnButtonLabel = '← Encyclopedia';
    this.isTransposed = false;
    this.isPlaying = false;
    this.activeRow = -1;
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;

    this._unsubAudioState = null;
    this._unsubAudioParams = null;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'soundproof-hud';
    this.root.className = 'soundproof-hud';
    document.body.appendChild(this.root);
    this._mounted = true;

    this._unsubAudioState = hypergraphAudio.subscribeState(({ isPlaying }) => {
      this.isPlaying = isPlaying;
      this.render();
    });
    this._unsubAudioParams = hypergraphAudio.subscribeParams((params) => {
      // Avoid tearing down DOM while user drags BPM range slider on touch/mouse
      if (document.activeElement?.dataset?.spBpm !== undefined) {
        const sp = this.root?.querySelector('[data-sp-bpm-val]');
        if (sp && params?.bpm !== undefined) sp.textContent = String(params.bpm);
        return;
      }
      this.render();
    });

    this.render();
  }

  setState({ hypergraph, soundproofSpec, returnButtonLabel, isTransposed, isPlaying }) {
    if (hypergraph !== undefined) this.hypergraph = hypergraph;
    if (soundproofSpec !== undefined) this.soundproofSpec = soundproofSpec;
    if (returnButtonLabel !== undefined) this.returnButtonLabel = returnButtonLabel;
    if (isTransposed !== undefined) this.isTransposed = Boolean(isTransposed);
    if (isPlaying !== undefined) this.isPlaying = Boolean(isPlaying);
    if (this._mounted) this.render();
  }

  setActiveRow(rowIndex) {
    this.activeRow = rowIndex;
    if (!this._mounted || !this.root) return;
    this.root.querySelectorAll('[data-word-row]').forEach((el) => {
      const r = Number(el.dataset.wordRow);
      el.classList.toggle('is-row-active', r === rowIndex);
    });
  }

  _buildWordSymbolsHTML(matrix) {
    if (!matrix || matrix.length === 0) {
      return `<span class="sp-sym">∅</span>`;
    }
    const maxRows = Math.min(matrix.length, 10);
    const maxCols = Math.min(matrix[0]?.length || 0, 12);
    const parts = [];
    for (let i = 0; i < maxRows; i += 1) {
      if (i > 0) parts.push(`<span class="sp-sym sp-sym--sep">|</span>`);
      for (let j = 0; j < maxCols; j += 1) {
        const bit = matrix[i][j] ? 1 : 0;
        const act = i === this.activeRow ? 'is-row-active' : '';
        parts.push(
          `<span class="sp-sym ${bit ? 'sp-sym--one' : ''} ${act}" data-word-row="${i}">${bit}</span>`
        );
      }
      if ((matrix[0]?.length || 0) > maxCols) {
        parts.push(`<span class="sp-sym">…</span>`);
      }
    }
    if (matrix.length > maxRows) {
      parts.push(`<span class="sp-sym sp-sym--sep">| …</span>`);
    }
    return parts.join('');
  }

  render() {
    if (!this._mounted || !this.root) return;
    const h = this.hypergraph;
    const spec = this.soundproofSpec;
    const activeMatrix = spec?.incidenceMatrix || (this.isTransposed ? h?.dual?.matrix || [] : h?.matrix || []);
    const params = hypergraphAudio.getParams();
    const axisCaption = spec
      ? `X = ${spec.axisPitchLabel} · Y = ${spec.axisTimeLabel}`
      : 'X = Pitch Strings · Y = Phase Rings · 90° Rotation = Duality';
    const titleText = spec
      ? spec.title
      : `${h?.name || 'Acoustic Loom'}${this.isTransposed ? ' (Dual H*)' : ''}`;
    const backBtnText = this.returnButtonLabel || '← Encyclopedia';

    const scaleOpts = Object.values(SCALE_MODES)
      .map((s) => `<option value="${s.id}" ${s.id === params.scaleType ? 'selected' : ''}>${s.label}</option>`)
      .join('');

    this.root.innerHTML = `
      <aside class="soundproof-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="Acoustic Loom Controls">
        <div class="sp-header">
          <span class="sp-badge ${this.isTransposed ? 'is-dual' : ''}">
            ${this.isTransposed ? 'TRANSPOSED Mᵀ · DUAL H*' : 'ORIGINAL M · PRIMAL H'}
          </span>
          <div class="hg-stepper">
            <span class="hg-word-chip">${activeMatrix.length}E × ${activeMatrix[0]?.length || 0}V</span>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Panel' : 'Collapse Panel'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>

        ${
          this.collapsed
            ? ''
            : `
        <div>
          <h2 class="sp-title">${titleText}</h2>
          <p class="sp-caption">${axisCaption}</p>
        </div>

        <div class="sp-word-box">
          <span class="sp-word-label">Live Formal Language Word {0, 1, |}</span>
          <div class="sp-word-stream">${this._buildWordSymbolsHTML(activeMatrix)}</div>
        </div>

        <button type="button" class="sp-transpose-btn" data-action="transpose">
          ⟳ Transpose M ↔ Mᵀ (Rotate Loom 90°)
        </button>

        <div class="sp-controls-row">
          <button type="button" class="hg-btn hg-btn--primary ${this.isPlaying ? 'is-active' : ''}" data-action="toggle-play">
            ${this.isPlaying ? '■ Pause Loom' : '▶ Play Loom'}
          </button>
          <button type="button" class="hg-btn" data-action="back-hg">
            ${backBtnText}
          </button>
        </div>

        <div class="hg-form-grid">
          <div class="hg-field hg-field--full">
            <label for="sp-scale">Scale / Mode</label>
            <select id="sp-scale" class="hg-select" data-sp-scale>${scaleOpts}</select>
          </div>
          <div class="hg-field hg-field--full">
            <label for="sp-bpm">Scan Tempo · <span data-sp-bpm-val>${params.bpm}</span> BPM</label>
            <input id="sp-bpm" class="hg-range" type="range" min="45" max="160" value="${params.bpm}" data-sp-bpm />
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

    this.root.querySelector('[data-action="transpose"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onTranspose?.();
    });
    this.root.querySelector('[data-action="toggle-play"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onTogglePlay?.();
    });
    this.root.querySelector('[data-action="back-hg"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onBackToHypergraph?.();
    });
    this.root.querySelector('[data-sp-scale]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      hypergraphAudio.setParams({ scaleType: e.target.value });
    });
    this.root.querySelector('[data-sp-bpm]')?.addEventListener('input', (e) => {
      e.stopPropagation();
      const v = Number(e.target.value);
      hypergraphAudio.setParams({ bpm: v });
      const sp = this.root.querySelector('[data-sp-bpm-val]');
      if (sp) sp.textContent = String(v);
    });
  }

  unmount() {
    this._unsubAudioState?.();
    this._unsubAudioState = null;
    this._unsubAudioParams?.();
    this._unsubAudioParams = null;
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
