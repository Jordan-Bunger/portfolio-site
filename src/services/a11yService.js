/**
 * WCAG Accessibility, Reduced-Motion & Focus-Trap Service (P5.2)
 *
 * Centralizes:
 *  - `prefers-reduced-motion: reduce` media query sync + manual override ('auto' | 'reduce' | 'full')
 *  - WCAG 2.1.4 single-key character shortcut toggle (gates bare V/T/K/M/?/WASD while preserving
 *    modifier shortcuts like ⌘K, Alt+←/→, Shift+H, Shift+M, and Escape)
 *  - Polite `aria-live` scene transition & action announcements
 *  - Reusable keyboard focus trap for modals & popovers
 */

const STORAGE_KEY = 'portfolio_a11y_v1';

export const MOTION_MODES = Object.freeze(['auto', 'reduce', 'full']);

function readSavedPrefs() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { motionMode: 'auto', singleKeyShortcuts: true };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { motionMode: 'auto', singleKeyShortcuts: true };
    const parsed = JSON.parse(raw);
    const motionMode = MOTION_MODES.includes(parsed?.motionMode) ? parsed.motionMode : 'auto';
    const singleKeyShortcuts =
      typeof parsed?.singleKeyShortcuts === 'boolean' ? parsed.singleKeyShortcuts : true;
    return { motionMode, singleKeyShortcuts };
  } catch {
    return { motionMode: 'auto', singleKeyShortcuts: true };
  }
}

function writeSavedPrefs(prefs) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        motionMode: prefs.motionMode,
        singleKeyShortcuts: Boolean(prefs.singleKeyShortcuts),
      })
    );
  } catch {
    // Ignore storage quota/privacy errors
  }
}

/**
 * Pure helper for unit testing motion preference resolution.
 */
export function resolveEffectiveReducedMotion(motionMode = 'auto', systemPrefersReduced = false) {
  if (motionMode === 'reduce') return true;
  if (motionMode === 'full') return false;
  return Boolean(systemPrefersReduced);
}

/**
 * Pure helper enforcing WCAG 2.1.4 (Character Key Shortcuts).
 * Returns true only when single-key shortcuts are enabled and the event is not targeting an editable control.
 */
export function canTriggerSingleKeyShortcut(event, singleKeyEnabled = true) {
  if (!singleKeyEnabled) return false;
  if (!event) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target;
  const tag = target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
    return false;
  }
  return true;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function getFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hidden) return false;
    if (el.closest?.('[hidden]')) return false;
    const style = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return true;
  });
}

/**
 * Lightweight zero-dependency keyboard focus trap for dialogs and popovers.
 */
export function createFocusTrap(container, { onEscape = null, returnFocusEl = null } = {}) {
  let active = false;
  let savedFocus = returnFocusEl || null;

  const handleKeyDown = (e) => {
    if (!active || !container) return;
    if (e.key === 'Escape' && typeof onEscape === 'function') {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
      return;
    }
    if (e.key !== 'Tab') return;

    const focusables = getFocusableElements(container);
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = document.activeElement;

    if (e.shiftKey) {
      if (current === first || !container.contains(current)) {
        e.preventDefault();
        last.focus();
      }
    } else if (current === last || !container.contains(current)) {
      e.preventDefault();
      first.focus();
    }
  };

  return {
    activate(customReturnFocusEl = null) {
      if (active) return;
      active = true;
      if (customReturnFocusEl) savedFocus = customReturnFocusEl;
      else if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        savedFocus = document.activeElement;
      }
      document.addEventListener('keydown', handleKeyDown, true);
      const focusables = getFocusableElements(container);
      if (focusables.length > 0 && !container.contains(document.activeElement)) {
        requestAnimationFrame(() => {
          if (active) focusables[0]?.focus?.();
        });
      }
    },
    deactivate({ restoreFocus = true } = {}) {
      if (!active) return;
      active = false;
      document.removeEventListener('keydown', handleKeyDown, true);
      if (restoreFocus && savedFocus && typeof savedFocus.focus === 'function') {
        try {
          savedFocus.focus();
        } catch {
          // ignore if detached
        }
      }
    },
    isActive() {
      return active;
    },
  };
}

class A11yService {
  constructor() {
    const saved = readSavedPrefs();
    this._motionMode = saved.motionMode;
    this._singleKeyShortcuts = saved.singleKeyShortcuts;
    this._globalShortcutsSuspended = false;
    this._systemPrefersReduced = false;
    this._listeners = new Set();
    this._liveRegionEl = null;
    this._lastAnnouncement = '';

    this._initMediaQuery();
    this._syncDocumentAttrs();
  }

  _initMediaQuery() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    try {
      this._mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      this._systemPrefersReduced = Boolean(this._mql.matches);
      const onChange = (e) => {
        this._systemPrefersReduced = Boolean(e.matches);
        this._syncDocumentAttrs();
        this._emit();
      };
      if (typeof this._mql.addEventListener === 'function') {
        this._mql.addEventListener('change', onChange);
      } else if (typeof this._mql.addListener === 'function') {
        this._mql.addListener(onChange);
      }
    } catch {
      this._systemPrefersReduced = false;
    }
  }

  _syncDocumentAttrs() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const reduced = this.isReducedMotion();
    document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
    document.documentElement.dataset.motionMode = this._motionMode;
  }

  _ensureLiveRegion() {
    if (typeof document === 'undefined' || !document.body) return null;
    if (this._liveRegionEl && document.body.contains(this._liveRegionEl)) {
      return this._liveRegionEl;
    }
    let el = document.getElementById('a11y-live-region');
    if (!el) {
      el = document.createElement('div');
      el.id = 'a11y-live-region';
      el.className = 'sr-only';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      document.body.appendChild(el);
    }
    this._liveRegionEl = el;
    return el;
  }

  getMotionMode() {
    return this._motionMode;
  }

  isSystemReducedMotion() {
    return this._systemPrefersReduced;
  }

  isReducedMotion() {
    return resolveEffectiveReducedMotion(this._motionMode, this._systemPrefersReduced);
  }

  setMotionMode(mode, { persist = true } = {}) {
    const next = MOTION_MODES.includes(mode) ? mode : 'auto';
    if (next === this._motionMode) return next;
    this._motionMode = next;
    if (persist) {
      writeSavedPrefs({
        motionMode: this._motionMode,
        singleKeyShortcuts: this._singleKeyShortcuts,
      });
    }
    this._syncDocumentAttrs();
    this._emit();
    return this._motionMode;
  }

  allowSingleKeyShortcuts() {
    return this._singleKeyShortcuts && !this._globalShortcutsSuspended;
  }

  setGlobalShortcutsSuspended(suspended) {
    this._globalShortcutsSuspended = Boolean(suspended);
  }

  areGlobalShortcutsSuspended() {
    return this._globalShortcutsSuspended;
  }

  setSingleKeyShortcuts(enabled, { persist = true } = {}) {
    const next = Boolean(enabled);
    if (next === this._singleKeyShortcuts) return next;
    this._singleKeyShortcuts = next;
    if (persist) {
      writeSavedPrefs({
        motionMode: this._motionMode,
        singleKeyShortcuts: this._singleKeyShortcuts,
      });
    }
    this._emit();
    return this._singleKeyShortcuts;
  }

  canHandleSingleKey(event) {
    if (this._globalShortcutsSuspended) return false;
    return canTriggerSingleKeyShortcut(event, this._singleKeyShortcuts);
  }

  getState() {
    return {
      motionMode: this._motionMode,
      reducedMotion: this.isReducedMotion(),
      systemReducedMotion: this._systemPrefersReduced,
      singleKeyShortcuts: this._singleKeyShortcuts,
      lastAnnouncement: this._lastAnnouncement,
    };
  }

  announce(message, { assertive = false } = {}) {
    const clean = String(message || '').trim();
    if (!clean) return;
    this._lastAnnouncement = clean;
    const region = this._ensureLiveRegion();
    if (!region) return;
    region.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
    region.textContent = '';
    setTimeout(() => {
      if (region) region.textContent = clean;
    }, 24);
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    const snap = this.getState();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }
}

export const a11yService = new A11yService();
