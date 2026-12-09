/**
 * AchievementsHallHUD — Interactive Inspector & Filter Controls for /achievements (P10.4)
 */

import '../styles/achievements-hall.css';
import { HALL_CATEGORIES } from '../math/achievementsHallLayout.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class AchievementsHallHUD {
  constructor({
    onSelectCategory = null,
    onSelectStatus = null,
    onTeleport = null,
    onFocusAchievement = null,
  } = {}) {
    this.onSelectCategory = typeof onSelectCategory === 'function' ? onSelectCategory : null;
    this.onSelectStatus = typeof onSelectStatus === 'function' ? onSelectStatus : null;
    this.onTeleport = typeof onTeleport === 'function' ? onTeleport : null;
    this.onFocusAchievement = typeof onFocusAchievement === 'function' ? onFocusAchievement : null;

    this.visible = false;
    this.collapsed = false;
    this.activeCategory = 'all';
    this.activeStatus = 'all';
    this.selectedItem = null;
    this._snapshot = null;

    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.id = 'achievements-hall-hud';
    this.root.className = 'achievements-hall-hud';
    this.root.hidden = true;

    this.root.innerHTML = `
      <aside class="ach-hall-panel" data-hall-panel aria-label="Hall of Achievements Inspector">
        <div class="ach-hall-head">
          <div>
            <span class="ach-hall-eyebrow">3D TROPHY ROTUNDA // /ACHIEVEMENTS</span>
            <h2 class="ach-hall-title">Hall of Achievements</h2>
          </div>
          <button type="button" class="ach-hall-collapse-btn" data-hall-collapse aria-expanded="true">&minus;</button>
        </div>

        <div class="ach-hall-body" data-hall-body>
          <div class="ach-hall-progress">
            <div class="ach-hall-progress__row">
              <span data-hall-summary>0 / 50 Unlocked</span>
              <strong data-hall-pct>0%</strong>
            </div>
            <div class="ach-hall-progress__track">
              <div class="ach-hall-progress__fill" data-hall-bar style="width:0%"></div>
            </div>
          </div>

          <div class="ach-hall-chips" data-hall-status-chips>
            <button type="button" class="ach-hall-chip is-active" data-status="all">All</button>
            <button type="button" class="ach-hall-chip" data-status="unlocked">Unlocked</button>
            <button type="button" class="ach-hall-chip" data-status="locked">Locked</button>
          </div>

          <div class="ach-hall-chips" data-hall-cat-chips>
            <button type="button" class="ach-hall-chip is-active" data-cat="all">All Galleries</button>
            ${HALL_CATEGORIES.map(
              (c) =>
                `<button type="button" class="ach-hall-chip" data-cat="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`
            ).join('')}
          </div>

          <div class="ach-hall-card" data-hall-card></div>

          <p class="ach-hall-hint">
            Click any 3D trophy or wireframe beacon to inspect &middot; Double-click any plinth to teleport straight to its unlock scene.
          </p>
        </div>
      </aside>
    `;

    document.body.appendChild(this.root);

    this.panelEl = this.root.querySelector('[data-hall-panel]');
    this.collapseBtn = this.root.querySelector('[data-hall-collapse]');
    this.summaryEl = this.root.querySelector('[data-hall-summary]');
    this.pctEl = this.root.querySelector('[data-hall-pct]');
    this.barEl = this.root.querySelector('[data-hall-bar]');
    this.cardEl = this.root.querySelector('[data-hall-card]');

    this.collapseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setCollapsed(!this.collapsed);
    });

    this.root.querySelectorAll('[data-status]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.activeStatus = btn.dataset.status || 'all';
        this._syncChipState();
        this.onSelectStatus?.(this.activeStatus);
      });
    });

    this.root.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.activeCategory = btn.dataset.cat || 'all';
        this._syncChipState();
        this.onSelectCategory?.(this.activeCategory);
      });
    });
  }

  _syncChipState() {
    this.root.querySelectorAll('[data-status]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.status === this.activeStatus);
    });
    this.root.querySelectorAll('[data-cat]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.cat === this.activeCategory);
    });
  }

  setCollapsed(collapsed) {
    this.collapsed = Boolean(collapsed);
    this.panelEl?.classList.toggle('is-collapsed', this.collapsed);
    if (this.collapseBtn) {
      this.collapseBtn.innerHTML = this.collapsed ? 'Hall &#9662;' : '&minus;';
      this.collapseBtn.setAttribute('aria-expanded', String(!this.collapsed));
    }
  }

  setCategory(category) {
    this.activeCategory = category || 'all';
    this._syncChipState();
  }

  setSnapshot(snap, selectedId = null) {
    this._snapshot = snap;
    if (!snap) return;

    if (this.summaryEl) {
      this.summaryEl.textContent = `${snap.unlockedCount} / ${snap.total} Unlocked`;
    }
    if (this.pctEl) {
      this.pctEl.textContent = `${snap.percent}%`;
    }
    if (this.barEl) {
      this.barEl.style.width = `${snap.percent}%`;
    }

    const nextSelected =
      (selectedId && snap.items.find((i) => i.id === selectedId)) ||
      (this.selectedItem && snap.items.find((i) => i.id === this.selectedItem.id)) ||
      snap.items.find((i) => !i.unlocked) ||
      snap.items[0] ||
      null;

    this.setSelectedItem(nextSelected);
  }

  setSelectedItem(item) {
    this.selectedItem = item || null;
    if (!this.cardEl) return;

    if (!item) {
      this.cardEl.innerHTML = `<p class="ach-hall-card__desc">Select any 3D trophy or wireframe beacon to inspect unlock requirements.</p>`;
      return;
    }

    const statusBadge = item.unlocked
      ? `<span class="ach-hall-badge ach-hall-badge--unlocked">Unlocked</span>`
      : `<span class="ach-hall-badge ach-hall-badge--locked">Locked</span>`;
    const ctaLabel = item.unlocked
      ? `Revisit ${item.targetScene} →`
      : `Go Unlock in ${item.targetScene} →`;

    this.cardEl.innerHTML = `
      <div class="ach-hall-card__top">
        <span class="ach-hall-card__icon" aria-hidden="true">${escapeHtml(item.icon)}</span>
        <div>
          <div class="ach-hall-card__badges">
            ${statusBadge}
            <span class="ach-hall-badge">${escapeHtml(item.category)}</span>
            <span class="ach-hall-badge">${escapeHtml(item.tier)}</span>
          </div>
          <h3 class="ach-hall-card__name">${escapeHtml(item.title)}</h3>
        </div>
      </div>
      <p class="ach-hall-card__desc">${escapeHtml(item.desc)}</p>
      <div class="ach-hall-card__meta">
        <span>Progress: ${item.progress?.current ?? 0} / ${item.progress?.target ?? item.target}</span>
        <span>Target: ${escapeHtml(item.targetScene || 'Home')}</span>
      </div>
      <button type="button" class="ach-hall-jump-btn" data-hall-jump>${escapeHtml(ctaLabel)}</button>
    `;

    this.cardEl.querySelector('[data-hall-jump]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onTeleport?.(item);
    });
  }

  show() {
    this.visible = true;
    this.root.hidden = false;
    if (window.innerWidth <= 860) {
      this.setCollapsed(true);
    }
  }

  hide() {
    this.visible = false;
    this.root.hidden = true;
  }

  dispose() {
    this.hide();
    this.root?.remove();
  }
}
