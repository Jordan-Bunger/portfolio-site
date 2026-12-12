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
    this._lastFocusKey = null;
    this._pendingCrossContainerKey = null;
    this._preferredX = null;
    this._repeatCooldown = 0;
    this._stickHoldAxis = null;
  }

  _getFocusKey(el) {
    if (!el || !el.dataset) return null;
    if (el.dataset.focusId) return `fid:${el.dataset.focusId}`;
    if (el.dataset.tab) return `tab:${el.dataset.tab}`;
    if (el.dataset.cat) return `cat:${el.dataset.cat}`;
    if (el.dataset.hubSwitch) return `hub:${el.dataset.hubSwitch}`;
    if (el.dataset.previewTarget) return `preview:${el.dataset.previewTarget}`;
    if (el.dataset.entry) return `entry:${el.dataset.entry}`;
    if (el.dataset.entryId) return `entry:${el.dataset.entryId}`;
    if (el.dataset.region) return `region:${el.dataset.region}`;
    if (el.dataset.unlockTrait) return `trait:${el.dataset.unlockTrait}`;
    if (el.dataset.toggleTrait) return `trait:${el.dataset.toggleTrait}`;
    if (el.dataset.equipUid) return `equip:${el.dataset.equipUid}`;
    if (el.dataset.gearSlot) return `gear-slot:${el.dataset.gearSlot}`;
    if (el.dataset.socketItem) {
      return `socket:${el.dataset.socketItem}:${el.dataset.socketCore || ''}`;
    }
    if (el.dataset.craftGear) return `craft-gear:${el.dataset.craftGear}`;
    if (el.dataset.craftCore) return `craft-core:${el.dataset.craftCore}`;
    if (el.dataset.upgradeDrone) return `drone:${el.dataset.upgradeDrone}`;
    if (el.dataset.droneStatus) return `drone:${el.dataset.droneStatus}`;
    if (el.dataset.tpBiome) return `tp-biome:${el.dataset.tpBiome}`;
    if (el.dataset.saveSlot) return `save-slot:${el.dataset.saveSlot}`;
    if (el.dataset.action) {
      return `action:${el.dataset.action}${el.dataset.regionId ? `:${el.dataset.regionId}` : ''}`;
    }
    if (el.dataset.regionId) return `region:${el.dataset.regionId}`;
    if (el.id) return `id:${el.id}`;
    return null;
  }

  clearFocus() {
    if (this._focusedEl) {
      this._focusedEl.classList.remove('gp-focus');
      this._focusedEl = null;
    }
    this._lastFocusKey = null;
    this._preferredX = null;
    this._activeContainer = null;
  }

  _getFocusables(container) {
    if (!container) return [];
    const raw = Array.from(
      container.querySelectorAll('button, input[type="range"], select, [tabindex="0"]')
    );
    return raw.filter((el) => isElementVisible(el));
  }

  _setFocus(el, { preservePreferredX = false } = {}) {
    if (this._focusedEl && this._focusedEl !== el) {
      this._focusedEl.classList.remove('gp-focus');
    }
    this._focusedEl = el || null;
    this._lastFocusKey = this._getFocusKey(this._focusedEl);
    if (this._focusedEl) {
      this._focusedEl.classList.add('gp-focus');
      if (!preservePreferredX) {
        const r = this._focusedEl.getBoundingClientRect();
        this._preferredX = (r.left + r.right) * 0.5;
      }
      try {
        this._focusedEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } catch {
        // ignore in non-layout envs
      }
    }
  }

  /**
   * Clusters visible focusable controls into horizontal visual rows (top-to-bottom,
   * left-to-right within each row) for crisp 2D spatial D-Pad / Left Stick navigation.
   */
  _buildVisualRows(focusables) {
    const items = focusables.map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        el,
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        cx: (rect.left + rect.right) * 0.5,
        cy: (rect.top + rect.bottom) * 0.5,
      };
    });

    items.sort((a, b) => a.cy - b.cy || a.cx - b.cx);

    const rows = [];
    const ROW_Y_TOLERANCE = 18;
    for (const item of items) {
      let targetRow = null;
      for (const row of rows) {
        if (Math.abs(item.cy - row.avgCy) <= ROW_Y_TOLERANCE) {
          targetRow = row;
          break;
        }
      }
      if (!targetRow) {
        targetRow = { items: [item], avgCy: item.cy };
        rows.push(targetRow);
      } else {
        targetRow.items.push(item);
        targetRow.avgCy =
          targetRow.items.reduce((sum, it) => sum + it.cy, 0) / targetRow.items.length;
      }
    }

    rows.sort((a, b) => a.avgCy - b.avgCy);
    for (const row of rows) {
      row.items.sort((a, b) => a.cx - b.cx);
    }
    return rows;
  }

  _navigate2D(focusables, dirX, dirY) {
    if (!focusables.length) return null;
    const rows = this._buildVisualRows(focusables);
    if (!rows.length) return null;

    let rowIdx = -1;
    let colIdx = -1;
    for (let r = 0; r < rows.length; r += 1) {
      const c = rows[r].items.findIndex((it) => it.el === this._focusedEl);
      if (c >= 0) {
        rowIdx = r;
        colIdx = c;
        break;
      }
    }

    if (rowIdx < 0) {
      return { el: rows[0].items[0].el, preservePreferredX: false };
    }

    const curRow = rows[rowIdx];
    const curItem = curRow.items[colIdx];

    // Left / Right: move cleanly within the current row of pills/tabs/cards
    if (dirX !== 0) {
      if (curRow.items.length <= 1) return null;
      const nextCol = (colIdx + dirX + curRow.items.length) % curRow.items.length;
      return { el: curRow.items[nextCol].el, preservePreferredX: false };
    }

    // Up / Down: jump directly from the current row/group to the next or previous row/group
    if (dirY !== 0) {
      if (rows.length <= 1) return null;
      const nextRowIdx = (rowIdx + dirY + rows.length) % rows.length;
      const nextRow = rows[nextRowIdx];
      const anchorX = this._preferredX != null ? this._preferredX : curItem.cx;

      let best = nextRow.items[0];
      let bestDist = Math.abs(best.cx - anchorX);
      for (let i = 1; i < nextRow.items.length; i += 1) {
        const d = Math.abs(nextRow.items[i].cx - anchorX);
        if (d < bestDist) {
          best = nextRow.items[i];
          bestDist = d;
        }
      }
      // Keep preferredX steady when passing through single-button rows (like right-aligned CLOSE [B])
      const preservePreferredX = nextRow.items.length === 1;
      return { el: best.el, preservePreferredX };
    }

    return null;
  }

  _cycleModalTab(container, delta) {
    let tabs = Array.from(container.querySelectorAll('[data-tab], [data-cat]')).filter(
      isElementVisible
    );
    if (tabs.length < 2) {
      tabs = Array.from(container.querySelectorAll('[data-hub-switch]')).filter(isElementVisible);
    }
    if (tabs.length < 2) return false;
    // Prefer explicit data-active="true" attribute, then brighter border heuristic, else focused tab
    let curIdx = tabs.findIndex((t) => t.dataset.active === 'true');
    if (curIdx < 0) {
      curIdx = tabs.findIndex((t) => {
        const bc = t.style.borderColor || '';
        return bc.includes('0.85') || bc.includes('0.8)') || bc.includes('94, 234, 212');
      });
    }
    if (curIdx < 0) {
      curIdx = Math.max(0, tabs.indexOf(this._focusedEl));
    }
    const nextIdx = (curIdx + delta + tabs.length) % tabs.length;
    const nextTab = tabs[nextIdx];
    const nextKey = this._getFocusKey(nextTab);
    this._lastFocusKey = nextKey;
    if (nextTab.dataset.hubSwitch) {
      this._pendingCrossContainerKey = nextKey;
    }
    nextTab.click();
    return true;
  }

  /**
   * Advances gamepad navigation for the currently topmost open 2D container.
   * Returns true if input was consumed by UI navigation.
   */
  update(dt, frameInput, container, { onBack = null, onClickSound = null, disableLeftStick = false } = {}) {
    if (!container || !frameInput) {
      this._pendingCrossContainerKey = null;
      this.clearFocus();
      return false;
    }

    this._repeatCooldown = Math.max(0, this._repeatCooldown - dt);
    const actions = frameInput.actions || {};

    // Only activate focus ring when gamepad is active (or already focused)
    const padActive = frameInput.activeDevice === 'gamepad' || frameInput.gamepadConnected;
    const focusables = this._getFocusables(container);

    if (this._activeContainer !== container) {
      const pendingKey = this._pendingCrossContainerKey;
      this._pendingCrossContainerKey = null;
      this.clearFocus();
      this._activeContainer = container;
      if (padActive && focusables.length > 0) {
        let initial = focusables.find((el) => el.dataset.autofocus === 'true') || null;
        if (initial) {
          delete initial.dataset.autofocus;
        }
        if (!initial && pendingKey) {
          initial = focusables.find((el) => this._getFocusKey(el) === pendingKey) || null;
        }
        if (!initial) {
          initial =
            focusables.find((el) => el.dataset.hubSwitch && el.dataset.active === 'true') ||
            focusables[0];
        }
        this._setFocus(initial);
      }
    } else if (this._focusedEl && !container.contains(this._focusedEl)) {
      // Container re-rendered DOM (e.g. Map sector select, Codex entry select, Loadout action/tab switch):
      // Prioritize explicit data-autofocus, then matching focus key, then active sub-tab.
      let restored = null;
      if (padActive && focusables.length > 0) {
        const autoEl = focusables.find((el) => el.dataset.autofocus === 'true');
        if (autoEl) {
          delete autoEl.dataset.autofocus;
          restored = autoEl;
        }
        if (!restored && this._lastFocusKey) {
          restored = focusables.find((el) => this._getFocusKey(el) === this._lastFocusKey) || null;
        }
        if (!restored) {
          restored =
            focusables.find((el) => (el.dataset.tab || el.dataset.cat) && el.dataset.active === 'true') ||
            focusables.find((el) => el.dataset.hubSwitch && el.dataset.active === 'true') ||
            focusables[0];
        }
      }
      this._setFocus(restored);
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
        const initial =
          focusables.find((el) => el.dataset.hubSwitch && el.dataset.active === 'true') ||
          focusables[0];
        this._setFocus(initial);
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

    // Determine directional intent from D-Pad or Left Stick (Left Stick yields to 3D Map Pan when disabled!)
    let dirY = 0;
    let dirX = 0;
    if (actions.dpadDown) dirY = 1;
    else if (actions.dpadUp) dirY = -1;
    else if (actions.dpadRight) dirX = 1;
    else if (actions.dpadLeft) dirX = -1;
    else if (!disableLeftStick && this._repeatCooldown <= 0) {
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

    // 2D Spatial Navigation: Left/Right moves within a row; Up/Down jumps cleanly between rows/groups
    if ((dirY !== 0 || dirX !== 0) && focusables.length > 0) {
      const navResult = this._navigate2D(focusables, dirX, dirY);
      if (navResult && navResult.el && navResult.el !== this._focusedEl) {
        this._setFocus(navResult.el, { preservePreferredX: navResult.preservePreferredX });
        onClickSound?.(false);
        this._repeatCooldown = 0.2;
      } else if (navResult === null) {
        this._repeatCooldown = 0.16;
      }
      return true;
    }

    // Confirm / Click focused control (A button)
    if (actions.uiConfirm && this._focusedEl) {
      if (this._focusedEl.dataset?.hubSwitch) {
        this._pendingCrossContainerKey = this._getFocusKey(this._focusedEl);
      }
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
