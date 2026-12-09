/**
 * Persistent Data & AI Mastery Store (P9.1)
 *
 * Tracks visited topics and per-tier (`basic`, `intermediate`, `advanced`)
 * Predict-the-Output / Fix-the-Pipeline challenge completions in localStorage,
 * feeding 3D mastery rings on DataAIHubScene & DataAIGroupScene as well as
 * the global Achievements Codex.
 */

import { DATA_AI_GROUPS, DATA_AI_TIERS, getAllDataAITopics } from './manifest.js';

const STORAGE_KEY = 'portfolio_data_ai_mastery_v1';

function emptyStore() {
  return {
    visitedTopics: [], // ['groupId/topicId']
    solvedTiers: {}, // 'groupId/topicId' -> ['basic', 'intermediate', ...]
    loomLaunches: 0,
  };
}

function readStore() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    return {
      visitedTopics: Array.isArray(parsed?.visitedTopics) ? parsed.visitedTopics : [],
      solvedTiers:
        parsed?.solvedTiers && typeof parsed.solvedTiers === 'object'
          ? parsed.solvedTiers
          : {},
      loomLaunches: Number(parsed?.loomLaunches) || 0,
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(data) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore privacy-mode or storage errors
  }
}

class DataAIMasteryStore {
  constructor() {
    this._state = readStore();
    this._listeners = new Set();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore listener UI errors
      }
    }
  }

  recordVisit(groupId, topicId) {
    if (!groupId || !topicId) return this.getSnapshot();
    const key = `${groupId}/${topicId}`;
    if (!this._state.visitedTopics.includes(key)) {
      this._state.visitedTopics.push(key);
      writeStore(this._state);
      this._emit();
    }
    return this.getSnapshot();
  }

  recordTierSolved(groupId, topicId, tier = 'basic') {
    if (!groupId || !topicId) return { newlySolved: false, snapshot: this.getSnapshot() };
    const normTier = DATA_AI_TIERS.includes(tier) ? tier : 'basic';
    const key = `${groupId}/${topicId}`;
    if (!this._state.visitedTopics.includes(key)) {
      this._state.visitedTopics.push(key);
    }
    const existing = Array.isArray(this._state.solvedTiers[key])
      ? this._state.solvedTiers[key]
      : [];
    let newlySolved = false;
    if (!existing.includes(normTier)) {
      this._state.solvedTiers[key] = [...existing, normTier];
      newlySolved = true;
      writeStore(this._state);
      this._emit();
    }
    return { newlySolved, snapshot: this.getSnapshot() };
  }

  recordLoomLaunch() {
    this._state.loomLaunches = (this._state.loomLaunches || 0) + 1;
    writeStore(this._state);
    this._emit();
    return this.getSnapshot();
  }

  isTierSolved(groupId, topicId, tier) {
    const key = `${groupId}/${topicId}`;
    const arr = this._state.solvedTiers[key];
    return Array.isArray(arr) && arr.includes(tier);
  }

  getTopicMastery(groupId, topicId) {
    const key = `${groupId}/${topicId}`;
    const tiers = Array.isArray(this._state.solvedTiers[key])
      ? [...this._state.solvedTiers[key]]
      : [];
    return {
      visited: this._state.visitedTopics.includes(key),
      solvedTiers: tiers,
      solvedCount: tiers.length,
      totalTiers: DATA_AI_TIERS.length,
      ratio: tiers.length / DATA_AI_TIERS.length,
      mastered: tiers.length > 0,
      fullyMastered: tiers.length >= DATA_AI_TIERS.length,
    };
  }

  getGroupMastery(groupId) {
    const group = DATA_AI_GROUPS.find((g) => g.id === groupId);
    if (!group) return { masteredTopics: 0, totalTopics: 0, liveTopics: 0, ratio: 0 };
    let masteredTopics = 0;
    let solvedTierTotal = 0;
    for (const topic of group.topics) {
      const m = this.getTopicMastery(group.id, topic.id);
      if (m.mastered) masteredTopics += 1;
      solvedTierTotal += m.solvedCount;
    }
    const denom = Math.max(1, group.liveCount || group.totalCount);
    return {
      masteredTopics,
      solvedTierTotal,
      liveTopics: group.liveCount,
      totalTopics: group.totalCount,
      ratio: Math.min(1, masteredTopics / denom),
    };
  }

  getSnapshot() {
    const masteredTopics = Object.entries(this._state.solvedTiers)
      .filter(([, arr]) => Array.isArray(arr) && arr.length > 0)
      .map(([k]) => k);
    const totalTierSolves = Object.values(this._state.solvedTiers).reduce(
      (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
      0
    );
    const liveTopicsCount = getAllDataAITopics().filter((t) => t.status === 'live').length;
    return {
      visitedTopics: [...this._state.visitedTopics],
      solvedTiers: { ...this._state.solvedTiers },
      masteredTopics,
      masteredCount: masteredTopics.length,
      totalTierSolves,
      liveTopicsCount,
      loomLaunches: this._state.loomLaunches || 0,
    };
  }

  reset() {
    this._state = emptyStore();
    writeStore(this._state);
    this._emit();
  }
}

export const dataAIMastery = new DataAIMasteryStore();
