/**
 * Global Session Navigation History Service
 *
 * Maintains a browser-style history stack (`entries`, `cursor`) across all scenes,
 * capturing optional scene state snapshots (e.g., active hypergraph ID / mode) so
 * Back / Forward / History timeline jumps restore exact prior state.
 *
 * Idempotency guarantee:
 * - `back()` is a clean no-op when `cursor <= 0` (e.g., initial Home load).
 * - `forward()` is a clean no-op when `cursor >= entries.length - 1`.
 */

let nextEntryId = 1;

const MAX_HISTORY_ENTRIES = 60;

class NavigationHistoryService {
  constructor() {
    this.entries = [];
    this.cursor = -1;
    this.listeners = new Set();
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  getSnapshot() {
    return {
      entries: this.entries.slice(),
      cursor: this.cursor,
      current: this.cursor >= 0 ? this.entries[this.cursor] : null,
      previous: this.cursor > 0 ? this.entries[this.cursor - 1] : null,
      next: this.cursor >= 0 && this.cursor < this.entries.length - 1 ? this.entries[this.cursor + 1] : null,
      canGoBack: this.canGoBack(),
      canGoForward: this.canGoForward(),
      length: this.entries.length,
    };
  }

  canGoBack() {
    return this.cursor > 0;
  }

  canGoForward() {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1;
  }

  getCurrent() {
    return this.cursor >= 0 ? this.entries[this.cursor] : null;
  }

  /**
   * Pushes a new navigation entry, truncating any stale forward branch.
   * Deduplicates consecutive identical scene+snapshot entries.
   */
  push({ sceneName, sceneInstance, label = null, accent = '#38bdf8', stateSnapshot = null }) {
    if (!sceneInstance) return this.getCurrent();

    const current = this.getCurrent();
    const snapKey = stateSnapshot ? JSON.stringify(stateSnapshot) : '';
    if (current && current.sceneName === sceneName && current._snapKey === snapKey) {
      current.label = label || current.label;
      current.stateSnapshot = stateSnapshot;
      this._notify();
      return current;
    }

    // Truncate forward stack when branching from an earlier cursor
    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1);
    }

    const entry = {
      id: nextEntryId++,
      sceneName: sceneName || sceneInstance.sceneName || 'Home',
      sceneInstance,
      label: label || sceneName || 'Home',
      accent,
      stateSnapshot,
      _snapKey: snapKey,
      timestamp: Date.now(),
    };

    this.entries.push(entry);
    if (this.entries.length > MAX_HISTORY_ENTRIES) {
      this.entries.shift();
    }
    this.cursor = this.entries.length - 1;
    this._notify();
    return entry;
  }

  /**
   * Updates the state snapshot/label on the current history entry without pushing a new step.
   */
  updateCurrentSnapshot(stateSnapshot, label = null) {
    const cur = this.getCurrent();
    if (!cur) return;
    cur.stateSnapshot = stateSnapshot;
    cur._snapKey = stateSnapshot ? JSON.stringify(stateSnapshot) : '';
    if (label) cur.label = label;
    this._notify();
  }

  /**
   * Steps backward in history. Strictly idempotent (returns null) when no prior history exists.
   */
  back() {
    if (!this.canGoBack()) return null;
    this.cursor -= 1;
    this._notify();
    return this.entries[this.cursor];
  }

  /**
   * Steps forward in history. Strictly idempotent (returns null) when no forward history exists.
   */
  forward() {
    if (!this.canGoForward()) return null;
    this.cursor += 1;
    this._notify();
    return this.entries[this.cursor];
  }

  /**
   * Jumps directly to any index in the history stack.
   */
  jumpTo(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.entries.length) {
      return null;
    }
    if (index === this.cursor) {
      return this.entries[this.cursor];
    }
    this.cursor = index;
    this._notify();
    return this.entries[this.cursor];
  }
}

export const navigationHistory = new NavigationHistoryService();
