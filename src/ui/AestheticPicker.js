/**
 * Top-Right Aesthetic Picker Popover + [V] Quick-Cycle Shortcut
 */

import { audioEngine } from '../services/audioEngine.js';
import { a11yService, createFocusTrap } from '../services/a11yService.js';

export class AestheticPicker {
  constructor(aestheticEngine, { onOpen = null } = {}) {
    this.engine = aestheticEngine;
    this.onOpen = typeof onOpen === 'function' ? onOpen : null;
    this.isOpen = false;

    this._buildPopover();
    this._bindTrigger();
    this._bindKeyboard();
    this._focusTrap = createFocusTrap(this.popoverEl, {
      onEscape: () => this.setOpen(false),
      returnFocusEl: this.toggleBtn,
    });

    this._unsub = this.engine.subscribe((cur) => this._syncUI(cur));
    this._syncUI(this.engine.getCurrent());
  }

  _buildPopover() {
    this.popoverEl = document.createElement('div');
    this.popoverEl.id = 'aesthetic-popover';
    this.popoverEl.className = 'aesthetic-popover';
    this.popoverEl.hidden = true;
    this.popoverEl.setAttribute('role', 'dialog');
    this.popoverEl.setAttribute('aria-label', 'Select Visual Aesthetic');

    const optionsHtml = this.engine
      .getAll()
      .map(
        (a) => `
          <button type="button" class="aesthetic-option" data-aesthetic-id="${a.id}">
            <span class="aesthetic-swatches" aria-hidden="true">
              ${a.swatches.map((hex) => `<span class="aesthetic-swatch" style="background:${hex};"></span>`).join('')}
            </span>
            <span class="aesthetic-option__meta">
              <span class="aesthetic-option__name">${a.name}</span>
              <span class="aesthetic-option__desc">${a.tagline}</span>
            </span>
          </button>
        `
      )
      .join('');

    const count = this.engine.getAll().length;
    this.popoverEl.innerHTML = `
      <div class="aesthetic-popover__head">
        <span class="aesthetic-popover__eyebrow">RENDER AESTHETIC (${count})</span>
        <span class="aesthetic-popover__hint">[V] Cycle</span>
      </div>
      ${optionsHtml}
    `;

    document.body.appendChild(this.popoverEl);

    this.popoverEl.querySelectorAll('[data-aesthetic-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audioEngine.unlock();
        audioEngine.playConfirmChime();
        this.engine.setAesthetic(btn.dataset.aestheticId);
      });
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
    this.toggleBtn = document.getElementById('aesthetic-toggle');
    if (!this.toggleBtn) return;
    this.toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(!this.isOpen);
    });
  }

  _bindKeyboard() {
    this._onKeyDown = (e) => {
      if (!a11yService.canHandleSingleKey(e)) return;
      if (e.key.toLowerCase() === 'v') {
        e.preventDefault();
        audioEngine.unlock();
        audioEngine.playNote(523.25, { fromGesture: true });
        this.engine.cycleNext();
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
      this._focusTrap?.activate(this.toggleBtn);
    } else {
      this._focusTrap?.deactivate({ restoreFocus: true });
    }
  }

  _syncUI(current) {
    if (this.toggleBtn && current) {
      this.toggleBtn.dataset.tooltip = `Style: ${current.shortName} [V]`;
    }
    this.popoverEl?.querySelectorAll('[data-aesthetic-id]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.aestheticId === current?.id);
    });
  }

  dispose() {
    window.removeEventListener('click', this._onDocClick);
    window.removeEventListener('keydown', this._onKeyDown);
    this._unsub?.();
    if (this.popoverEl && this.popoverEl.parentNode) {
      this.popoverEl.parentNode.removeChild(this.popoverEl);
    }
  }
}
