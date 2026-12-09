/**
 * AchievementsHUD — Trophy Codex Popover + Tactile Unlock Toast Queue
 */

import '../styles/achievements-hud.css';
import { achievements } from '../services/achievements.js';
import { a11yService, createFocusTrap } from '../services/a11yService.js';

export class AchievementsHUD {
  constructor({ onOpen = null, onEnterHall = null } = {}) {
    this.onOpen = typeof onOpen === 'function' ? onOpen : null;
    this.onEnterHall = typeof onEnterHall === 'function' ? onEnterHall : null;
    this.isOpen = false;
    this.filter = 'all'; // 'all' | 'unlocked' | 'locked'
    this._toastQueue = [];
    this._toastBusy = false;

    this._buildDOM();
    this._bindTrigger();
    this._bindKeyboard();
    this._focusTrap = createFocusTrap(this.popoverEl, {
      onEscape: () => this.setOpen(false),
      returnFocusEl: this.toggleBtn,
    });

    this._unsubSnap = achievements.subscribe((snap) => this._render(snap));
    this._unsubUnlock = achievements.onUnlock((def) => this._enqueueToast(def));
    this._render(achievements.getSnapshot());
  }

  _buildDOM() {
    this.toastStackEl = document.createElement('div');
    this.toastStackEl.className = 'achievements-toast-stack';
    this.toastStackEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(this.toastStackEl);

    this.popoverEl = document.createElement('aside');
    this.popoverEl.id = 'achievements-popover';
    this.popoverEl.className = 'achievements-popover';
    this.popoverEl.hidden = true;
    this.popoverEl.setAttribute('role', 'dialog');
    this.popoverEl.setAttribute('aria-label', 'Portfolio Achievements');

    this.popoverEl.innerHTML = `
      <div class="ach-head">
        <div>
          <span class="ach-eyebrow">EXPLORATION CODEX [K]</span>
          <h2 class="ach-title">Achievements</h2>
        </div>
        <button type="button" class="st-close-btn" data-ach-close aria-label="Close Achievements">&times;</button>
      </div>

      <div class="ach-progress-wrap">
        <div class="ach-progress-meta">
          <span data-ach-summary>0 / 50 Unlocked</span>
          <strong data-ach-pct>0%</strong>
        </div>
        <div class="ach-progress-track">
          <div class="ach-progress-fill" data-ach-bar style="width:0%"></div>
        </div>
        <button
          type="button"
          class="st-pill-btn"
          data-ach-enter-hall
          style="margin-top:8px;width:100%;justify-content:center;border-color:rgba(251,191,36,0.55);color:#fde68a;"
        >🏛 Enter 3D Hall of Achievements →</button>
      </div>

      <div class="ach-filters">
        <div class="ach-filter-pills">
          <button type="button" class="st-pill-btn is-active" data-ach-filter="all">All</button>
          <button type="button" class="st-pill-btn" data-ach-filter="unlocked">Unlocked</button>
          <button type="button" class="st-pill-btn" data-ach-filter="locked">Locked</button>
        </div>
        <button type="button" class="st-pill-btn" data-ach-reset title="Reset achievement progress">Reset</button>
      </div>

      <div class="ach-list" data-ach-list></div>
    `;

    document.body.appendChild(this.popoverEl);

    this.summaryEl = this.popoverEl.querySelector('[data-ach-summary]');
    this.pctEl = this.popoverEl.querySelector('[data-ach-pct]');
    this.barEl = this.popoverEl.querySelector('[data-ach-bar]');
    this.listEl = this.popoverEl.querySelector('[data-ach-list]');

    this.popoverEl.querySelector('[data-ach-close]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(false);
    });

    this.popoverEl.querySelectorAll('[data-ach-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.filter = btn.dataset.achFilter;
        this.popoverEl.querySelectorAll('[data-ach-filter]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.achFilter === this.filter);
        });
        this._render(achievements.getSnapshot());
      });
    });

    this.popoverEl.querySelector('[data-ach-enter-hall]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(false);
      this.onEnterHall?.();
    });

    this.popoverEl.querySelector('[data-ach-reset]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      achievements.resetAll();
    });

    this._onDocClick = (e) => {
      if (!this.isOpen) return;
      if (
        !this.popoverEl.contains(e.target) &&
        e.target !== this.toggleBtn &&
        !this.toggleBtn?.contains(e.target)
      ) {
        this.setOpen(false);
      }
    };
    window.addEventListener('click', this._onDocClick);
  }

  _bindTrigger() {
    this.toggleBtn = document.getElementById('achievements-toggle');
    this.pipEl = document.getElementById('achievements-pip');
    if (!this.toggleBtn) return;
    this.toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(!this.isOpen);
    });
  }

  _bindKeyboard() {
    this._onKeyDown = (e) => {
      if (!a11yService.canHandleSingleKey(e)) return;
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.setOpen(!this.isOpen);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  setOpen(open) {
    const next = Boolean(open);
    if (next === this.isOpen) return;
    this.isOpen = next;
    this.popoverEl.hidden = !this.isOpen;
    this.toggleBtn?.setAttribute('aria-pressed', String(this.isOpen));
    if (this.isOpen) {
      this.onOpen?.();
      this._render(achievements.getSnapshot());
      this._focusTrap?.activate(this.toggleBtn);
    } else {
      this._focusTrap?.deactivate({ restoreFocus: true });
    }
  }

  _enqueueToast(def) {
    this._toastQueue.push(def);
    if (!this._toastBusy) this._drainToastQueue();
  }

  _drainToastQueue() {
    if (this._toastQueue.length === 0) {
      this._toastBusy = false;
      return;
    }
    this._toastBusy = true;
    const def = this._toastQueue.shift();

    const el = document.createElement('div');
    el.className = `achievement-toast achievement-toast--${def.tier}`;
    el.innerHTML = `
      <span class="achievement-toast__icon" aria-hidden="true">${def.icon}</span>
      <div class="achievement-toast__body">
        <span class="achievement-toast__eyebrow">Achievement Unlocked · ${def.tier}</span>
        <span class="achievement-toast__title">${def.title}</span>
        <span class="achievement-toast__desc">${def.desc}</span>
      </div>
    `;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(true);
    });

    this.toastStackEl.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-visible'));

    setTimeout(() => {
      el.classList.remove('is-visible');
      setTimeout(() => {
        el.remove();
        this._drainToastQueue();
      }, 320);
    }, 3900);
  }

  _render(snap) {
    if (!snap) return;

    if (this.pipEl) {
      this.pipEl.textContent = String(snap.unlockedCount);
      this.pipEl.hidden = snap.unlockedCount === 0;
    }
    if (this.toggleBtn) {
      this.toggleBtn.dataset.tooltip = `Achievements (${snap.unlockedCount}/${snap.total}) [K]`;
    }

    if (this.summaryEl) {
      this.summaryEl.textContent = `${snap.unlockedCount} / ${snap.total} Unlocked`;
    }
    if (this.pctEl) {
      this.pctEl.textContent = `${snap.percent}%`;
    }
    if (this.barEl) {
      this.barEl.style.width = `${snap.percent}%`;
    }

    if (!this.listEl) return;

    const filtered = snap.items.filter((item) => {
      if (this.filter === 'unlocked') return item.unlocked;
      if (this.filter === 'locked') return !item.unlocked;
      return true;
    });

    if (filtered.length === 0) {
      this.listEl.innerHTML = `<div class="hg-feedback" style="text-align:center;">No achievements in this filter yet — keep exploring!</div>`;
      return;
    }

    this.listEl.innerHTML = filtered
      .map((item) => {
        const showBar = !item.unlocked && item.progress.target > 1;
        const pct = Math.round((item.progress.current / item.progress.target) * 100);
        return `
          <div class="ach-card ach-card--${item.tier} ${item.unlocked ? 'is-unlocked' : ''}">
            <span class="ach-card__icon" aria-hidden="true">${item.unlocked ? item.icon : '◇'}</span>
            <div class="ach-card__content">
              <div class="ach-card__top">
                <span class="ach-card__name">${item.title}</span>
                <span class="ach-card__tier">${item.unlocked ? '✓ ' : ''}${item.tier}</span>
              </div>
              <span class="ach-card__desc">${item.desc}</span>
              ${
                showBar
                  ? `
                    <div class="ach-card__mini-bar">
                      <div class="ach-card__mini-track"><div class="ach-card__mini-fill" style="width:${pct}%"></div></div>
                      <span>${item.progress.current}/${item.progress.target}</span>
                    </div>
                  `
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');
  }

  dispose() {
    window.removeEventListener('click', this._onDocClick);
    window.removeEventListener('keydown', this._onKeyDown);
    this._unsubSnap?.();
    this._unsubUnlock?.();
    this.toastStackEl?.remove();
    this.popoverEl?.remove();
  }
}
