import '../styles/history-hud.css';
import { renderToolTransparencyPillsHtml } from './CommandNavigatorHUD.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class HistoryHUD {
  constructor({ onJump, onJumpNode } = {}) {
    this.onJump = typeof onJump === 'function' ? onJump : null;
    this.onJumpNode = typeof onJumpNode === 'function' ? onJumpNode : null;
    this.root = null;
    this.listEl = null;
    this.countEl = null;
    this._mounted = false;
    this.collapsed = window.innerWidth <= 860;
    this._userToggledCollapse = false;
    this._cleanupFns = [];
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse) {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('div');
    this.root.id = 'history-hud';
    this.root.className = 'history-hud';

    this.root.innerHTML = `
      <aside class="history-panel ${this.collapsed ? 'is-collapsed' : ''}" data-history-panel aria-label="Navigation History Timeline">
        <div class="history-panel__header">
          <div>
            <span class="history-panel__eyebrow">SESSION GRAPH</span>
            <h2 class="history-panel__title">Navigation History</h2>
          </div>
          <div class="hg-stepper">
            <span class="history-panel__badge" data-count>0 steps</span>
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand History' : 'Collapse History'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>
        <p class="history-panel__hint" data-history-hint ${this.collapsed ? 'hidden' : ''}>
          Click any 3D breadcrumb node or timeline entry to jump directly to that exact scene &amp; hypergraph state.
        </p>
        <ol class="history-panel__list" data-list ${this.collapsed ? 'hidden' : ''}></ol>
        <div class="history-panel__agent-traces" data-agent-traces hidden></div>
      </aside>
    `;

    document.body.appendChild(this.root);
    this.panelEl = this.root.querySelector('[data-history-panel]');
    this.hintEl = this.root.querySelector('[data-history-hint]');
    this.listEl = this.root.querySelector('[data-list]');
    this.agentTracesEl = this.root.querySelector('[data-agent-traces]');
    this.countEl = this.root.querySelector('[data-count]');
    this.collapseBtn = this.root.querySelector('[data-action="toggle-collapse"]');
    this.collapseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.panelEl?.classList.toggle('is-collapsed', this.collapsed);
      if (this.hintEl) this.hintEl.hidden = this.collapsed;
      if (this.listEl) this.listEl.hidden = this.collapsed;
      if (this.agentTracesEl) {
        this.agentTracesEl.hidden = this.collapsed || !this.agentTracesEl.dataset.hasTraces;
      }
      if (this.collapseBtn) {
        this.collapseBtn.textContent = this.collapsed ? '+' : '−';
        this.collapseBtn.setAttribute('aria-expanded', String(!this.collapsed));
      }
    });
    this._mounted = true;
  }

  render(snapshot, agentTraces = []) {
    if (!this._mounted || !this.listEl) return;
    const visitNodes = snapshot?.visitNodes?.length ? snapshot.visitNodes : snapshot?.entries || [];
    const activeNodeId = snapshot?.activeNodeId ?? snapshot?.entries?.[snapshot.cursor]?.id ?? null;
    const branchCount = snapshot?.branchCount || 1;
    const activeStackIds = new Set((snapshot?.entries || []).map((e) => e.id));

    if (this.countEl) {
      const branchLabel = branchCount > 1 ? ` · ${branchCount} branches` : '';
      this.countEl.textContent = `${visitNodes.length} ${visitNodes.length === 1 ? 'visit' : 'visits'}${branchLabel}`;
    }

    this.listEl.innerHTML = '';
    visitNodes.forEach((entry, idx) => {
      const li = document.createElement('li');
      const isCurrent = entry.id === activeNodeId;
      const isOffBranch = activeStackIds.size > 0 && !activeStackIds.has(entry.id);
      const stateClass = isCurrent ? 'is-current' : isOffBranch ? 'is-future' : 'is-past';
      li.className = `history-item ${stateClass}`;

      const timeStr = new Date(entry.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const branchTag = (entry.branchId ?? 0) > 0 ? `B${entry.branchId}` : isCurrent ? 'NOW' : 'MAIN';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item__btn';
      btn.innerHTML = `
        <span class="history-item__dot" style="background:${entry.accent || '#38bdf8'};box-shadow:0 0 8px ${entry.accent || '#38bdf8'};"></span>
        <span class="history-item__meta">
          <span class="history-item__label">${idx + 1}. ${escapeHtml(entry.label)}</span>
          <span class="history-item__sub">${escapeHtml(entry.sceneName)} · ${timeStr}</span>
        </span>
        <span class="history-item__tag">${isCurrent ? 'NOW' : branchTag}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (entry.id != null && this.onJumpNode) {
          this.onJumpNode(entry.id);
        } else {
          this.onJump?.(idx);
        }
      });
      li.appendChild(btn);
      this.listEl.appendChild(li);
    });

    if (this.agentTracesEl) {
      const recent = Array.isArray(agentTraces) ? agentTraces.slice(-4).reverse() : [];
      if (recent.length === 0) {
        delete this.agentTracesEl.dataset.hasTraces;
        this.agentTracesEl.hidden = true;
        this.agentTracesEl.innerHTML = '';
      } else {
        this.agentTracesEl.dataset.hasTraces = '1';
        this.agentTracesEl.hidden = this.collapsed;
        this.agentTracesEl.innerHTML = `
          <div class="history-agent-traces__title">AGENT TOOL TRACES</div>
          <div class="history-agent-traces__list">
            ${recent
              .map((tr) => {
                const pills = renderToolTransparencyPillsHtml(tr.toolTraces || []);
                const fallbackNote = tr.fallback ? ' · fallback' : '';
                return `
                  <div class="history-agent-trace-card">
                    <div class="history-agent-trace-card__head">
                      <span class="history-agent-trace-card__goal">${escapeHtml(tr.goal)}</span>
                      <span class="history-agent-trace-card__provider">${escapeHtml(tr.provider)}${fallbackNote}</span>
                    </div>
                    ${pills}
                  </div>
                `;
              })
              .join('')}
          </div>
        `;
      }
    }
  }

  unmount() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.listEl = null;
    this.agentTracesEl = null;
    this.countEl = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }
}
