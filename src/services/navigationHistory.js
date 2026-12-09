/**
 * Global Session Navigation History Service (Browser Stack + Non-Destructive Branching DAG, P10.7)
 *
 * Maintains:
 *  1. Browser-style linear Back/Forward stack (`entries`, `cursor`) for GlobalNavDock
 *  2. Non-destructive append-only Branching Visit DAG (`visitNodes`, `activeNodeId`)
 *     so navigating after stepping Back forks a visible secondary branch in HistoryScene
 *     instead of erasing previously visited scenes!
 */

let nextEntryId = 1;

const MAX_HISTORY_ENTRIES = 60;
const MAX_VISIT_NODES = 120;

export class NavigationHistoryService {
  constructor() {
    this.entries = [];
    this.cursor = -1;
    this.visitNodes = [];
    this.activeNodeId = null;
    this._nextBranchId = 0;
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
    const branchIds = new Set(this.visitNodes.map((n) => n.branchId));
    return {
      entries: this.entries.slice(),
      cursor: this.cursor,
      current: this.cursor >= 0 ? this.entries[this.cursor] : null,
      previous: this.cursor > 0 ? this.entries[this.cursor - 1] : null,
      next:
        this.cursor >= 0 && this.cursor < this.entries.length - 1
          ? this.entries[this.cursor + 1]
          : null,
      canGoBack: this.canGoBack(),
      canGoForward: this.canGoForward(),
      length: this.entries.length,
      visitNodes: this.visitNodes.slice(),
      activeNodeId: this.activeNodeId,
      branchCount: Math.max(1, branchIds.size),
      totalVisits: this.visitNodes.length,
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

  _getNodeById(nodeId) {
    if (nodeId == null) return null;
    return this.visitNodes.find((n) => n.id === nodeId) || null;
  }

  /**
   * Pushes a new navigation entry.
   * - Updates browser Back/Forward stack (`entries`, `cursor`)
   * - Appends non-destructively to the branching Visit DAG (`visitNodes`),
   *   forking a new branch whenever navigating from a non-leaf node!
   */
  push({ sceneName, sceneInstance, label = null, accent = '#38bdf8', stateSnapshot = null }) {
    if (!sceneInstance) return this.getCurrent();

    const current = this.getCurrent();
    const snapKey = stateSnapshot ? JSON.stringify(stateSnapshot) : '';
    if (current && current.sceneName === sceneName && current._snapKey === snapKey) {
      current.label = label || current.label;
      current.stateSnapshot = stateSnapshot;
      const activeNode = this._getNodeById(this.activeNodeId);
      if (activeNode) {
        activeNode.label = current.label;
        activeNode.stateSnapshot = stateSnapshot;
      }
      this._notify();
      return current;
    }

    const parentNode = this._getNodeById(this.activeNodeId);
    const parentHasChildren = parentNode
      ? this.visitNodes.some((n) => n.parentId === parentNode.id)
      : false;
    const isBranching = this.cursor < this.entries.length - 1 || parentHasChildren;

    // Truncate forward Back/Forward stack when branching from an earlier cursor
    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1);
    }

    const branchId = !parentNode
      ? 0
      : isBranching
      ? ++this._nextBranchId
      : parentNode.branchId;
    const depth = parentNode ? parentNode.depth + 1 : 0;

    const entry = {
      id: nextEntryId++,
      parentId: parentNode ? parentNode.id : null,
      depth,
      branchId,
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

    // Append non-destructively to the branching DAG
    this.visitNodes.push(entry);
    if (this.visitNodes.length > MAX_VISIT_NODES) {
      this.visitNodes.shift();
    }
    this.activeNodeId = entry.id;

    this._notify();
    return entry;
  }

  /**
   * Updates the state snapshot/label on the current history entry & DAG node without pushing a new step.
   */
  updateCurrentSnapshot(stateSnapshot, label = null) {
    const cur = this.getCurrent();
    if (!cur) return;
    cur.stateSnapshot = stateSnapshot;
    cur._snapKey = stateSnapshot ? JSON.stringify(stateSnapshot) : '';
    if (label) cur.label = label;
    const activeNode = this._getNodeById(this.activeNodeId);
    if (activeNode && activeNode !== cur) {
      activeNode.stateSnapshot = stateSnapshot;
      activeNode._snapKey = cur._snapKey;
      if (label) activeNode.label = label;
    }
    this._notify();
  }

  back() {
    if (!this.canGoBack()) return null;
    this.cursor -= 1;
    this.activeNodeId = this.entries[this.cursor]?.id ?? this.activeNodeId;
    this._notify();
    return this.entries[this.cursor];
  }

  forward() {
    if (!this.canGoForward()) return null;
    this.cursor += 1;
    this.activeNodeId = this.entries[this.cursor]?.id ?? this.activeNodeId;
    this._notify();
    return this.entries[this.cursor];
  }

  jumpTo(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.entries.length) {
      return null;
    }
    this.cursor = index;
    this.activeNodeId = this.entries[this.cursor]?.id ?? this.activeNodeId;
    this._notify();
    return this.entries[this.cursor];
  }

  /**
   * Jumps directly to ANY node in the non-destructive branching Visit DAG,
   * realigning the active Back/Forward stack along the root -> node lineage.
   */
  jumpToNode(nodeId) {
    const target = this._getNodeById(nodeId);
    if (!target) return null;

    // Reconstruct lineage from root -> target so Back/Forward follows this branch cleanly
    const byId = new Map(this.visitNodes.map((n) => [n.id, n]));
    const lineage = [];
    const seen = new Set();
    let cur = target;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      lineage.push(cur);
      cur = cur.parentId != null ? byId.get(cur.parentId) : null;
    }
    lineage.reverse();

    this.entries = lineage.slice(-MAX_HISTORY_ENTRIES);
    this.cursor = this.entries.length - 1;
    this.activeNodeId = target.id;
    this._notify();
    return target;
  }

  reset() {
    this.entries = [];
    this.cursor = -1;
    this.visitNodes = [];
    this.activeNodeId = null;
    this._nextBranchId = 0;
    this._notify();
  }
}

export const navigationHistory = new NavigationHistoryService();
