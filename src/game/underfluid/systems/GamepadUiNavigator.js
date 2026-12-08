/**
 * GamepadUiNavigator — Universal Xbox / Standard Gamepad Navigation for 2D Overlays
 *
 * Allows 100% mouse-free control of Title Screen, Pause/Options, Field Codex,
 * Loadout Sanctuary, World Map, and Waypoint modals:
 *   - D-Pad / Left Stick: Move glowing focus ring across buttons, sliders, selects, tabs
 *   - A (uiConfirm):      Activate focused button or cycle <select>
 *   - B (uiCancel):       Close active modal / step back
 *   - LB / RB:            Switch modal tabs ([data-tab] / [data-cat])
 *   - D-Pad L/R on range: Adjust focused slider smoothly
 */

const FOCUS_STYLE_ID = 'silicate-gamepad-focus-style';

function ensureFocusStyles() {
  if (typeof document === 'undefined' || document.getElementById(FOCUS_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = FOCUS_STYLE_ID;
  style.textContent = `
    .gp-focus {
      outline: 2px solid #5eead4 !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 3px rgba(94, 234, 212, 0.25), 0 0 18px rgba(34, 211, 238, 0.45) !important;
    }
  `;
  document.head.appendChild(style);
}

function isElementVisible(el) {
  if (!el || el.disabled || el.hidden) return false;
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 2 && rect.height > 2;
}

export class GamepadUiNavigator {
  constructor() {
    ensureFocusStyles();
    this._activeContainer = null;
    this._focusedEl = null;
    this._repeatCooldown = 0;
    this._stickHoldAxis = null;
  }

  clearFocus() {
    if (this._focusedEl) {
      this._focusedEl.classList.remove('gp-focus');
      this._focusedEl = null;
    }
    this._activeContainer = null;
  }

  _getFocusables(container) {
    if (!container) return [];
    const raw = Array.from(
      container.querySelectorAll('button, input[type="range"], select, [tabindex="0"]')
    );
    return raw.filter((el) => isElementVisible(el));
  }

  _setFocus(el) {
    if (this._focusedEl && this._focusedEl !== el) {
      this._focusedEl.classList.remove('gp-focus');
    }
    this._focusedEl = el || null;
    if (this._focusedEl) {
      this._focusedEl.classList.add('gp-focus');
      try {
        this._focusedEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } catch {
        // ignore in non-layout envs
      }
    }
  }

  _cycleModalTab(container, delta) {
    const tabs = Array.from(container.querySelectorAll('[data-tab], [data-cat]')).filter(
      isElementVisible
    );
    if (tabs.length < 2) return false;
    // Detect active tab by brighter border or background heuristic, else find focused tab
    let curIdx = tabs.findIndex((t) => {
      const bc = t.style.borderColor || '';
      return bc.includes('0.85') || bc.includes('0.8)') || bc.includes('94, 234, 212');
    });
    if (curIdx < 0) {
      curIdx = Math.max(0, tabs.indexOf(this._focusedEl));
    }
    const nextIdx = (curIdx + delta + tabs.length) % tabs.length;
    tabs[nextIdx].click();
    return true;
  }

  /**
   * Advances gamepad navigation for the currently topmost open 2D container.
   * Returns true if input was consumed by UI navigation.
   */
  update(dt, frameInput, container, { onBack = null, onClickSound = null } = {}) {
    if (!container || !frameInput) {
      this.clearFocus();
      return false;
    }

    this._repeatCooldown = Math.max(0, this._repeatCooldown - dt);
    const actions = frameInput.actions || {};

    // Only activate focus ring when gamepad is active (or already focused)
    const padActive = frameInput.activeDevice === 'gamepad' || frameInput.gamepadConnected;
    const focusables = this._getFocusables(container);

    if (this._activeContainer !== container) {
      this.clearFocus();
      this._activeContainer = container;
      if (padActive && focusables.length > 0) {
        this._setFocus(focusables[0]);
      }
    } else if (this._focusedEl && !container.contains(this._focusedEl)) {
      // Container re-rendered DOM: restore focus to first valid item cleanly
      this._setFocus(padActive && focusables.length > 0 ? focusables[0] : null);
    } else if (!this._focusedEl && padActive && focusables.length > 0) {
      if (
        actions.dpadUp ||
        actions.dpadDown ||
        actions.dpadLeft ||
        actions.dpadRight ||
        actions.uiConfirm ||
        Math.abs(frameInput.forward) > 0.45 ||
        Math.abs(frameInput.right) > 0.45
      ) {
        this._setFocus(focusables[0]);
      }
    }

    // Back / Cancel (B button)
    if (actions.uiCancel) {
      onClickSound?.(false);
      onBack?.();
      return true;
    }

    // Tab switching with LB / RB
    if (actions.uiTabPrev) {
      if (this._cycleModalTab(container, -1)) {
        onClickSound?.(false);
        return true;
      }
    }
    if (actions.uiTabNext) {
      if (this._cycleModalTab(container, 1)) {
        onClickSound?.(false);
        return true;
      }
    }

    // Determine directional intent from D-Pad or Left Stick (with clean repeat rate)
    let dirY = 0;
    let dirX = 0;
    if (actions.dpadDown) dirY = 1;
    else if (actions.dpadUp) dirY = -1;
    else if (actions.dpadRight) dirX = 1;
    else if (actions.dpadLeft) dirX = -1;
    else if (this._repeatCooldown <= 0) {
      if (frameInput.forward < -0.55) dirY = 1;
      else if (frameInput.forward > 0.55) dirY = -1;
      else if (frameInput.right > 0.55) dirX = 1;
      else if (frameInput.right < -0.55) dirX = -1;
    }

    // Slider horizontal adjustment when an <input type="range"> is focused
    if (
      dirX !== 0 &&
      this._focusedEl &&
      this._focusedEl.tagName === 'INPUT' &&
      this._focusedEl.type === 'range'
    ) {
      const step = Number(this._focusedEl.step) || 0.05;
      const min = Number(this._focusedEl.min);
      const max = Number(this._focusedEl.max);
      const cur = Number(this._focusedEl.value);
      const next = Math.max(min, Math.min(max, Number((cur + dirX * step).toFixed(4))));
      if (next !== cur) {
        this._focusedEl.value = String(next);
        this._focusedEl.dispatchEvent(new Event('input', { bubbles: true }));
        this._repeatCooldown = 0.14;
      }
      return true;
    }

    // Move focus linearly across focusable controls
    const moveStep = dirY !== 0 ? dirY : dirX;
    if (moveStep !== 0 && focusables.length > 0) {
      const idx = focusables.indexOf(this._focusedEl);
      const nextIdx =
        idx < 0
          ? 0
          : (idx + moveStep + focusables.length) % focusables.length;
      this._setFocus(focusables[nextIdx]);
      onClickSound?.(false);
      this._repeatCooldown = 0.2;
      return true;
    }

    // Confirm / Click focused control (A button)
    if (actions.uiConfirm && this._focusedEl) {
      if (this._focusedEl.tagName === 'SELECT') {
        const opts = this._focusedEl.options;
        if (opts && opts.length > 0) {
          this._focusedEl.selectedIndex = (this._focusedEl.selectedIndex + 1) % opts.length;
          this._focusedEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        this._focusedEl.click();
      }
      onClickSound?.(true);
      return true;
    }

    return false;
  }
}
