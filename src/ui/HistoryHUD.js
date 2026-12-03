import '../styles/history-hud.css';

export class HistoryHUD {
  constructor({ onJump } = {}) {
    this.onJump = typeof onJump === 'function' ? onJump : null;
    this.root = null;
    this.listEl = null;
    this.countEl = null;
    this._mounted = false;
    this._cleanupFns = [];
  }

  mount() {
    if (this._mounted) return;
    this.root = document.createElement('div');
    this.root.id = 'history-hud';
    this.root.className = 'history-hud';

    this.root.innerHTML = `
      <aside class="history-panel" aria-label="Navigation History Timeline">
        <div class="history-panel__header">
          <div>
            <span class="history-panel__eyebrow">SESSION GRAPH</span>
            <h2 class="history-panel__title">Navigation History</h2>
          </div>
          <span class="history-panel__badge" data-count>0 steps</span>
        </div>
        <p class="history-panel__hint">
          Click any 3D breadcrumb node or timeline entry to jump directly to that exact scene &amp; hypergraph state.
        </p>
        <ol class="history-panel__list" data-list></ol>
      </aside>
    `;

    document.body.appendChild(this.root);
    this.listEl = this.root.querySelector('[data-list]');
    this.countEl = this.root.querySelector('[data-count]');
    this._mounted = true;
  }

  render(snapshot) {
    if (!this._mounted || !this.listEl) return;
    const entries = snapshot?.entries || [];
    const cursor = snapshot?.cursor ?? -1;

    if (this.countEl) {
      this.countEl.textContent = `${entries.length} ${entries.length === 1 ? 'step' : 'steps'}`;
    }

    this.listEl.innerHTML = '';
    entries.forEach((entry, idx) => {
      const li = document.createElement('li');
      const stateClass =
        idx === cursor ? 'is-current' : idx < cursor ? 'is-past' : 'is-future';
      li.className = `history-item ${stateClass}`;

      const timeStr = new Date(entry.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item__btn';
      btn.innerHTML = `
        <span class="history-item__dot" style="background:${entry.accent || '#38bdf8'};box-shadow:0 0 8px ${entry.accent || '#38bdf8'};"></span>
        <span class="history-item__meta">
          <span class="history-item__label">${idx + 1}. ${entry.label}</span>
          <span class="history-item__sub">${entry.sceneName} · ${timeStr}</span>
        </span>
        <span class="history-item__tag">${idx === cursor ? 'NOW' : idx < cursor ? 'PAST' : 'FWD'}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onJump?.(idx);
      });
      li.appendChild(btn);
      this.listEl.appendChild(li);
    });
  }

  unmount() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.listEl = null;
    this.countEl = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }
}
