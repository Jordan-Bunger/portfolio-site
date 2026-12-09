/**
 * Visitors Clickstream Service (Phase 1 Mock Fallback + Phase 2 Live Pipeline)
 *
 * Subscriber Contract (unchanged from Phase 1):
 *   - subscribe(callback) -> unsubscribeFn
 *   - unsubscribe(callback)
 *   - recordLocalEvent(fromScene, toScene, eventType = 'scene_enter')
 *   - getTelemetry()
 *   - start() / stop()
 *
 * Mode Toggle via Vite env vars:
 *   - VITE_USE_LIVE_STREAM !== 'true' (default):
 *       Runs the Phase 1 local synthetic emitter unchanged.
 *   - VITE_USE_LIVE_STREAM === 'true':
 *       * recordLocalEvent() sends non-blocking POST (`keepalive: true`) to
 *         `${VITE_PRODUCER_API_URL}/events` (Cloud Run FastAPI -> Confluent Kafka)
 *         AND optimistically emits a local `is_self: true` (gold) event to active
 *         subscribers with a ~30s deduplication window so the matching Firestore
 *         echo updates telemetry/offsets without firing a duplicate gold pulse.
 *       * subscribe() / start() attaches Firestore `onSnapshot` listeners to
 *         `visitors_telemetry/live` and `visitors_events`, highlighting the
 *         current browser's anonymized UUID `session_id` with `is_self: true`
 *         (gold) and other/synthetic sessions as `is_self: false` (cyan).
 *       * Initial and batched Firestore event snapshots are queued (up to the
 *         latest 10 events) and emitted staggered (~1.2–1.8s apart) so the 3D
 *         constellation animates smoothly even when the consumer scales to zero.
 */

import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirestoreDb } from './firebaseClient.js';

export const TOPIC_NAME = 'portfolio-clickstream';
export const PARTITION_COUNT = 3;
export const SCENES = [
  'Home',
  'About',
  'Contact',
  'Visitors',
  'Structures',
  'StructureTypeHub',
  'DataAIHub',
  'DataAIGroup',
  'DataAITopic',
  'Games',
  'PuzzleHub',
  'Arcade',
  'SilicateUnderfluid',
  'Hypergraphs',
  'SoundProof',
  'HypergraphOps',
  'RelationCube',
  'PropertyGallery',
  'Conjectures',
  'VisualProofs',
  'Favorites',
  'SiteAtlas',
  'History',
  'AchievementsHall',
];

export const SCENE_CLUSTERS = Object.freeze([
  {
    id: 'profile',
    label: 'Profile',
    accent: '#c084fc',
    scenes: ['Home', 'About', 'Contact'],
  },
  {
    id: 'projects',
    label: 'Projects',
    accent: '#22d3ee',
    scenes: ['Structures', 'StructureTypeHub', 'DataAIHub', 'DataAIGroup', 'DataAITopic', 'Games', 'PuzzleHub', 'Arcade', 'SilicateUnderfluid', 'Visitors'],
  },
  {
    id: 'workbench',
    label: 'Workbench',
    accent: '#fb7185',
    scenes: [
      'Hypergraphs',
      'SoundProof',
      'HypergraphOps',
      'RelationCube',
      'PropertyGallery',
      'Conjectures',
      'VisualProofs',
      'Favorites',
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    accent: '#34d399',
    scenes: ['SiteAtlas', 'History', 'AchievementsHall'],
  },
]);

export const DEMO_EVENT_TYPES = Object.freeze([
  'demo_start',
  'demo_biome_change',
  'demo_boss_engage',
  'demo_boss_defeat',
  'demo_player_death',
  'demo_codex_unlock',
  'demo_ai_spectate',
]);

const SUB_ROUTE_REGEX = /^[a-zA-Z0-9/_:=?&.,-]{1,160}$/;
export function sanitizeSubRoute(raw) {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.length > 160 || trimmed.includes('@') || trimmed.includes('..')) {
    return null;
  }
  return SUB_ROUTE_REGEX.test(trimmed) ? trimmed : null;
}

const CHILD_SCENES = SCENES.filter((s) => s !== 'Home');
const SYNTHETIC_SUB_ROUTES = {
  DataAIGroup: [
    '/data-ai/sql-query-internals',
    '/data-ai/transformers-attention',
    '/data-ai/retrieval-rag',
    '/data-ai/streaming-pipelines',
    '/data-ai/agents-tool-use',
  ],
  DataAITopic: [
    '/data-ai/sql-query-internals/joins-execution-plans',
    '/data-ai/transformers-attention/scaled-dot-product-attention',
    '/data-ai/retrieval-rag/hybrid-rag-pipeline',
    '/data-ai/llm-inference-serving/paged-attention',
  ],
  Structures: [
    '/structures?type=graphs',
    '/structures?type=polytopes',
    '/structures?type=topology',
    '/structures?type=data-cubes',
    '/structures?type=automata',
  ],
  About: ['?scene=about&stop=seattle', '?scene=about&stop=pittsburgh', '?scene=about&stop=berlin'],
};
const SESSION_STORAGE_KEY = 'portfolio_visitor_session_id';
const EVENTS_PER_SEC_WINDOW_MS = 10000;
const LIVE_EVENTS_LIMIT = 25;
const MAX_SEEN_EVENT_IDS = 200;
const OPTIMISTIC_DEDUP_WINDOW_MS = 30000;
const MAX_OPTIMISTIC_DEDUP_ENTRIES = 50;
const MAX_REPLAY_QUEUE_SIZE = 10;
const REPLAY_DELAY_MIN_MS = 1200;
const REPLAY_DELAY_MAX_MS = 1800;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Deterministic 32-bit FNV-1a hash mapping a session_id to Partition 0, 1, or 2.
 */
export function getPartitionForSession(sessionId) {
  let hash = 0x811c9dc5;
  const key = String(sessionId ?? '');
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % PARTITION_COUNT;
}

function generateUuidV4() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC-4122 v4 fallback for environments without crypto.randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getOrCreateLocalSessionId() {
  try {
    const existing = window.sessionStorage?.getItem(SESSION_STORAGE_KEY);
    // Automatically upgrade any legacy Phase 1 `local_*` ID to a standard UUIDv4
    if (existing && UUID_REGEX.test(existing)) {
      return existing;
    }
    const created = generateUuidV4();
    window.sessionStorage?.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return generateUuidV4();
  }
}

function emptySceneCounts() {
  const counts = {};
  for (const scene of SCENES) {
    counts[scene] = 0;
  }
  return counts;
}

export class VisitorStreamService {
  constructor(options = {}) {
    const env = import.meta.env ?? {};
    const liveFlag =
      options.useLiveStream !== undefined
        ? Boolean(options.useLiveStream)
        : String(env.VITE_USE_LIVE_STREAM ?? '').toLowerCase() === 'true';

    this.isLiveMode = liveFlag;
    this.producerApiUrl = String(
      options.producerApiUrl !== undefined
        ? options.producerApiUrl
        : env.VITE_PRODUCER_API_URL ?? ''
    )
      .trim()
      .replace(/\/+$/, '');

    this.topic = TOPIC_NAME;
    this.partitionCount = PARTITION_COUNT;
    this.partitionOffsets = [0, 0, 0];
    this.subscribers = new Set();

    this.localSessionId = getOrCreateLocalSessionId();
    this.localPartition = getPartitionForSession(this.localSessionId);

    // Phase 1 mock state
    this.sessionLocations = new Map();
    this.syntheticSessionIds = [];
    this.recentEventTimestamps = [];
    this._timerId = null;
    this._running = false;
    this._syntheticCounter = 1;

    // Phase 2 live Firestore state
    this._unsubTelemetry = null;
    this._unsubEvents = null;
    this._initialEventsLoaded = false;
    this._seenEventIds = new Set();
    this._liveEventsPerSec = 0;
    this._liveActiveByScene = emptySceneCounts();
    this._liveTopSubRoutes = [];
    this._liveTotalActiveSessions = 0;
    this._transitionCounts = new Map();
    this._subRouteCounts = new Map();

    // Optimistic local pulse deduplication & staggered Firestore replay state
    this.optimisticDedupWindowMs =
      Number.isFinite(Number(options.optimisticDedupWindowMs)) &&
      Number(options.optimisticDedupWindowMs) >= 0
        ? Number(options.optimisticDedupWindowMs)
        : OPTIMISTIC_DEDUP_WINDOW_MS;
    this.maxReplayQueueSize =
      Number.isInteger(options.maxReplayQueueSize) && options.maxReplayQueueSize > 0
        ? options.maxReplayQueueSize
        : MAX_REPLAY_QUEUE_SIZE;
    this.replayMinDelayMs =
      Number.isFinite(Number(options.replayMinDelayMs)) && Number(options.replayMinDelayMs) >= 0
        ? Number(options.replayMinDelayMs)
        : REPLAY_DELAY_MIN_MS;
    this.replayMaxDelayMs =
      Number.isFinite(Number(options.replayMaxDelayMs)) &&
      Number(options.replayMaxDelayMs) >= this.replayMinDelayMs
        ? Number(options.replayMaxDelayMs)
        : Math.max(REPLAY_DELAY_MAX_MS, this.replayMinDelayMs);

    this._recentOptimisticEvents = [];
    this._recentLiveEvents = [];
    this._replayQueue = [];
    this._replayTimerId = null;
    this._demoTelemetryLog = [];
    this._lastDemoEventMs = 0;

    if (!this.isLiveMode) {
      this._seedSyntheticSessions();
    }
  }

  _seedSyntheticSessions() {
    // Seed 14 active synthetic visitors across all 4 portfolio clusters
    const initialScenes = [
      'Home',
      'About',
      'Contact',
      'Visitors',
      'Structures',
      'DataAIHub',
      'DataAIGroup',
      'DataAITopic',
      'Games',
      'PuzzleHub',
      'Hypergraphs',
      'VisualProofs',
      'SiteAtlas',
      'AchievementsHall',
    ];

    for (const scene of initialScenes) {
      const id = `vis_${String(this._syntheticCounter++).padStart(3, '0')}`;
      this.syntheticSessionIds.push(id);
      this.sessionLocations.set(id, scene);
      const pool = SYNTHETIC_SUB_ROUTES[scene];
      if (pool && pool.length > 0) {
        const sr = pool[this._syntheticCounter % pool.length];
        this._subRouteCounts.set(sr, (this._subRouteCounts.get(sr) || 0) + 1);
      }
    }

    // Track local user starting in Home
    this.sessionLocations.set(this.localSessionId, 'Home');
  }

  /**
   * Subscribe to live clickstream events.
   * Returns an unsubscribe function for convenience.
   */
  subscribe(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('visitorStream.subscribe expects a callback function');
    }
    const hadSubscribers = this.subscribers.size > 0;
    this.subscribers.add(callback);

    if (this.isLiveMode) {
      if (!this._unsubTelemetry && !this._unsubEvents) {
        this._attachLiveListeners();
      } else if (
        !hadSubscribers &&
        this._initialEventsLoaded &&
        this._replayQueue.length === 0 &&
        this._recentLiveEvents.length > 0
      ) {
        this._enqueueReplayEvents(this._recentLiveEvents);
      }
    }

    return () => this.unsubscribe(callback);
  }

  /**
   * Remove a previously registered event callback.
   */
  unsubscribe(callback) {
    this.subscribers.delete(callback);
    if (this.subscribers.size === 0) {
      this._clearReplayQueue();
    }
  }

  /**
   * Start clickstream updates (Firestore listeners in live mode, mock emitter otherwise).
   */
  start() {
    if (this._running) return;
    this._running = true;

    if (this.isLiveMode) {
      this._attachLiveListeners();
      return;
    }

    this._scheduleNextSyntheticEvent();
  }

  /**
   * Pause mock emission or detach live Firestore listeners.
   */
  stop() {
    this._running = false;
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    this._clearReplayQueue();
    this._detachLiveListeners();
  }

  _attachLiveListeners() {
    const db = getFirestoreDb();
    if (!db) {
      console.warn(
        '[visitorStream] VITE_USE_LIVE_STREAM is true, but VITE_FIREBASE_* config is incomplete.'
      );
      return;
    }

    if (!this._unsubTelemetry) {
      const telemetryRef = doc(db, 'visitors_telemetry', 'live');
      this._unsubTelemetry = onSnapshot(
        telemetryRef,
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() || {};

          if (typeof data.topic === 'string' && data.topic.length > 0) {
            this.topic = data.topic;
          }

          const rawOffsets = data.partition_offsets || {};
          this.partitionOffsets = [0, 1, 2].map((p) => {
            const val = rawOffsets[String(p)] ?? rawOffsets[p] ?? 0;
            return Number.isFinite(Number(val)) ? Number(val) : 0;
          });

          const rawEps = Number(data.events_per_sec);
          this._liveEventsPerSec = Number.isFinite(rawEps) ? rawEps : 0;

          const active = emptySceneCounts();
          const incomingActive = data.active_by_scene || {};
          for (const scene of SCENES) {
            const count = Number(incomingActive[scene] ?? 0);
            active[scene] = Number.isFinite(count) ? count : 0;
          }
          this._liveActiveByScene = active;

          if (Array.isArray(data.top_sub_routes)) {
            this._liveTopSubRoutes = data.top_sub_routes
              .filter((item) => item && typeof item.sub_route === 'string')
              .slice(0, 12)
              .map((item) => ({
                sub_route: item.sub_route,
                count: Number(item.count) || 0,
              }));
          }

          const total = Number(data.total_active_sessions);
          this._liveTotalActiveSessions = Number.isFinite(total)
            ? total
            : Object.values(active).reduce((sum, n) => sum + n, 0);
        },
        (err) => {
          console.warn('[visitorStream] Firestore telemetry listener error:', err);
        }
      );
    }

    if (!this._unsubEvents) {
      const eventsQuery = query(
        collection(db, 'visitors_events'),
        orderBy('timestamp_ms', 'desc'),
        limit(LIVE_EVENTS_LIMIT)
      );

      this._unsubEvents = onSnapshot(
        eventsQuery,
        (snapshot) => {
          this._handleEventsSnapshot(snapshot);
        },
        (err) => {
          console.warn('[visitorStream] Firestore events listener error:', err);
        }
      );
    }
  }

  _normalizeFirestoreEvent(docSnap) {
    const data = docSnap.data() || {};
    const sessionId = String(data.session_id || '');
    const isSelf = sessionId === this.localSessionId;
    const partition = Number.isInteger(data.partition)
      ? data.partition
      : getPartitionForSession(sessionId);
    const offset = Number.isFinite(Number(data.offset)) ? Number(data.offset) : 0;

    if (partition >= 0 && partition < PARTITION_COUNT) {
      if (isSelf) {
        this.localPartition = partition;
      }
      if (offset > (this.partitionOffsets[partition] ?? 0)) {
        this.partitionOffsets[partition] = offset;
      }
    }

    return {
      session_id: sessionId,
      from_scene: SCENES.includes(data.from_scene) ? data.from_scene : null,
      to_scene: SCENES.includes(data.to_scene) ? data.to_scene : 'Home',
      sub_route: sanitizeSubRoute(data.sub_route),
      event_type: data.event_type || 'scene_enter',
      partition,
      offset,
      timestamp: Number(data.timestamp_ms) || Date.parse(data.timestamp) || Date.now(),
      is_synthetic: Boolean(data.is_synthetic),
      is_self: isSelf,
    };
  }

  _handleEventsSnapshot(snapshot) {
    if (!this._initialEventsLoaded) {
      this._initialEventsLoaded = true;

      const initialDocs = [...snapshot.docs].sort(
        (a, b) => Number(a.data()?.timestamp_ms || 0) - Number(b.data()?.timestamp_ms || 0)
      );

      const initialEvents = [];
      for (const docSnap of initialDocs) {
        this._rememberEventId(docSnap.id);
        const normalizedEvent = this._normalizeFirestoreEvent(docSnap);
        if (this._consumeMatchingOptimisticEvent(normalizedEvent)) {
          continue;
        }
        initialEvents.push(normalizedEvent);
      }

      const latestInitial = initialEvents.slice(-this.maxReplayQueueSize);
      this._recentLiveEvents = [...latestInitial];

      if (this.subscribers.size > 0 && latestInitial.length > 0) {
        this._enqueueReplayEvents(latestInitial);
      }
      return;
    }

    const addedDocs = snapshot
      .docChanges()
      .filter((change) => change.type === 'added')
      .map((change) => change.doc)
      .sort((a, b) => Number(a.data()?.timestamp_ms || 0) - Number(b.data()?.timestamp_ms || 0));

    const freshEvents = [];
    for (const docSnap of addedDocs) {
      if (this._seenEventIds.has(docSnap.id)) continue;
      this._rememberEventId(docSnap.id);

      const normalizedEvent = this._normalizeFirestoreEvent(docSnap);
      if (this._consumeMatchingOptimisticEvent(normalizedEvent)) {
        continue;
      }

      freshEvents.push(normalizedEvent);
    }

    if (freshEvents.length === 0) return;

    this._recentLiveEvents = [...this._recentLiveEvents, ...freshEvents].slice(
      -this.maxReplayQueueSize
    );

    if (this.subscribers.size === 0) return;

    // Emit a single live event immediately when idle; stagger bursts smoothly.
    if (
      freshEvents.length === 1 &&
      this._replayQueue.length === 0 &&
      this._replayTimerId === null
    ) {
      this._notifySubscribers(freshEvents[0]);
      return;
    }

    this._enqueueReplayEvents(freshEvents);
  }

  _enqueueReplayEvents(events) {
    if (!Array.isArray(events) || events.length === 0) return;

    this._replayQueue.push(...events);
    if (this._replayQueue.length > this.maxReplayQueueSize) {
      this._replayQueue = this._replayQueue.slice(-this.maxReplayQueueSize);
    }

    if (this._replayTimerId === null && this.subscribers.size > 0) {
      this._scheduleNextReplay();
    }
  }

  _nextReplayDelayMs() {
    const span = Math.max(0, this.replayMaxDelayMs - this.replayMinDelayMs);
    return this.replayMinDelayMs + Math.random() * span;
  }

  _scheduleNextReplay() {
    if (this._replayTimerId !== null) return;
    if (!this.isLiveMode || this.subscribers.size === 0 || this._replayQueue.length === 0) {
      return;
    }

    const delayMs = this._nextReplayDelayMs();
    this._replayTimerId = setTimeout(() => {
      this._replayTimerId = null;
      if (!this.isLiveMode || this.subscribers.size === 0 || this._replayQueue.length === 0) {
        return;
      }

      const nextEvent = this._replayQueue.shift();
      if (nextEvent) {
        this._notifySubscribers(nextEvent);
      }

      if (this._replayQueue.length > 0 && this.subscribers.size > 0) {
        this._scheduleNextReplay();
      }
    }, delayMs);
  }

  _clearReplayQueue() {
    if (this._replayTimerId !== null) {
      clearTimeout(this._replayTimerId);
      this._replayTimerId = null;
    }
    this._replayQueue = [];
  }

  _pruneOptimisticEvents(now = Date.now()) {
    const cutoff = now - this.optimisticDedupWindowMs;
    while (
      this._recentOptimisticEvents.length > 0 &&
      this._recentOptimisticEvents[0].recordedAt < cutoff
    ) {
      this._recentOptimisticEvents.shift();
    }
  }

  _recordOptimisticEvent(event) {
    const now = Date.now();
    this._pruneOptimisticEvents(now);
    this._recentOptimisticEvents.push({
      session_id: event.session_id,
      from_scene: event.from_scene,
      to_scene: event.to_scene,
      timestamp: event.timestamp,
      recordedAt: now,
    });
    if (this._recentOptimisticEvents.length > MAX_OPTIMISTIC_DEDUP_ENTRIES) {
      this._recentOptimisticEvents.shift();
    }
  }

  _consumeMatchingOptimisticEvent(event, now = Date.now()) {
    if (!event || !event.is_self) return false;
    this._pruneOptimisticEvents(now);

    const matchIndex = this._recentOptimisticEvents.findIndex(
      (entry) =>
        entry.session_id === event.session_id &&
        entry.from_scene === event.from_scene &&
        entry.to_scene === event.to_scene &&
        Math.abs(event.timestamp - entry.timestamp) <= this.optimisticDedupWindowMs
    );

    if (matchIndex === -1) return false;

    this._recentOptimisticEvents.splice(matchIndex, 1);
    return true;
  }

  _detachLiveListeners() {
    if (this._unsubTelemetry) {
      this._unsubTelemetry();
      this._unsubTelemetry = null;
    }
    if (this._unsubEvents) {
      this._unsubEvents();
      this._unsubEvents = null;
    }
    this._initialEventsLoaded = false;
    this._seenEventIds.clear();
    this._recentLiveEvents = [];
  }

  _rememberEventId(eventId) {
    this._seenEventIds.add(eventId);
    if (this._seenEventIds.size > MAX_SEEN_EVENT_IDS) {
      const oldest = this._seenEventIds.values().next().value;
      if (oldest !== undefined) {
        this._seenEventIds.delete(oldest);
      }
    }
  }

  _scheduleNextSyntheticEvent() {
    if (!this._running || this.isLiveMode) return;
    const delayMs = 950 + Math.random() * 1150;
    this._timerId = setTimeout(() => {
      this._timerId = null;
      if (!this._running || this.isLiveMode) return;
      this._emitSyntheticNavigation();
      this._scheduleNextSyntheticEvent();
    }, delayMs);
  }

  _pickNextScene(currentScene) {
    // Richer full-site Markov transitions across Profile, Projects, Workbench & Platform
    if (currentScene === 'Home') {
      return CHILD_SCENES[Math.floor(Math.random() * CHILD_SCENES.length)];
    }
    const hops = {
      DataAIHub: ['DataAIGroup', 'Structures', 'Home'],
      DataAIGroup: ['DataAITopic', 'DataAIHub', 'Structures'],
      DataAITopic: ['DataAIGroup', 'SoundProof', 'Structures', 'DataAIHub'],
      Structures: ['Hypergraphs', 'SoundProof', 'DataAIHub', 'Home'],
      Games: ['PuzzleHub', 'Hypergraphs', 'Home'],
      PuzzleHub: ['Hypergraphs', 'Games', 'AchievementsHall'],
      Hypergraphs: ['SoundProof', 'VisualProofs', 'Conjectures', 'HypergraphOps', 'PropertyGallery'],
      VisualProofs: ['Conjectures', 'Hypergraphs', 'RelationCube'],
      Conjectures: ['PropertyGallery', 'Hypergraphs', 'VisualProofs'],
      Visitors: ['SiteAtlas', 'DataAIHub', 'About', 'Home'],
      About: ['Contact', 'Visitors', 'AchievementsHall', 'Home'],
      SiteAtlas: ['DataAIHub', 'Structures', 'AchievementsHall', 'Home'],
      AchievementsHall: ['Games', 'DataAIHub', 'Structures', 'Home'],
    };
    const nextPool = hops[currentScene];
    if (nextPool && Math.random() < 0.72) {
      return nextPool[Math.floor(Math.random() * nextPool.length)];
    }
    return 'Home';
  }

  _recordTransitionStats(fromScene, toScene, subRoute = null) {
    if (fromScene && toScene && fromScene !== toScene) {
      let row = this._transitionCounts.get(fromScene);
      if (!row) {
        row = new Map();
        this._transitionCounts.set(fromScene, row);
      }
      row.set(toScene, (row.get(toScene) || 0) + 1);
    }
    const cleanSub = sanitizeSubRoute(subRoute);
    if (cleanSub) {
      this._subRouteCounts.set(cleanSub, (this._subRouteCounts.get(cleanSub) || 0) + 1);
      if (this._subRouteCounts.size > 48) {
        const firstKey = this._subRouteCounts.keys().next().value;
        if (firstKey !== undefined) this._subRouteCounts.delete(firstKey);
      }
    }
  }

  getTransitionMatrix() {
    return this._transitionCounts;
  }

  getTopSubRoutes(limitCount = 8) {
    if (this.isLiveMode && this._liveTopSubRoutes.length > 0) {
      return this._liveTopSubRoutes.slice(0, limitCount);
    }
    return [...this._subRouteCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limitCount)
      .map(([sub_route, count]) => ({ sub_route, count }));
  }

  _maybeRotateSyntheticPool() {
    // Gently churn synthetic session IDs while keeping pool bounded (6..11)
    const roll = Math.random();
    if (roll < 0.08 && this.syntheticSessionIds.length < 11) {
      const newId = `vis_${String(this._syntheticCounter++).padStart(3, '0')}`;
      this.syntheticSessionIds.push(newId);
      this.sessionLocations.set(newId, 'Home');
    } else if (roll > 0.93 && this.syntheticSessionIds.length > 6) {
      const removeIdx = Math.floor(Math.random() * this.syntheticSessionIds.length);
      const [removedId] = this.syntheticSessionIds.splice(removeIdx, 1);
      this.sessionLocations.delete(removedId);
    }
  }

  _emitSyntheticNavigation() {
    this._maybeRotateSyntheticPool();
    if (this.syntheticSessionIds.length === 0) return;

    const sessionId =
      this.syntheticSessionIds[Math.floor(Math.random() * this.syntheticSessionIds.length)];
    const fromScene = this.sessionLocations.get(sessionId) || 'Home';
    const toScene = this._pickNextScene(fromScene);
    const srPool = SYNTHETIC_SUB_ROUTES[toScene];
    const subRoute =
      srPool && srPool.length > 0 ? srPool[Math.floor(Math.random() * srPool.length)] : null;

    this.sessionLocations.set(sessionId, toScene);
    this._publishEvent({
      sessionId,
      fromScene,
      toScene,
      subRoute,
      eventType: 'navigation',
      isSelf: false,
    });
  }

  /**
   * Called by SceneManager on real scene transitions for the current user.
   */
  recordLocalEvent(fromScene, toScene, eventType = 'scene_enter', options = {}) {
    const normalizedTo = SCENES.includes(toScene) ? toScene : 'Home';
    const normalizedFrom = SCENES.includes(fromScene) ? fromScene : null;
    const resolvedType = eventType === 'mesh_hover' ? 'mesh_hover' : 'scene_enter';
    const cleanSubRoute = sanitizeSubRoute(options?.subRoute);

    if (
      resolvedType === 'scene_enter' &&
      normalizedFrom &&
      normalizedFrom === normalizedTo &&
      !cleanSubRoute
    ) {
      return null;
    }

    if (this.isLiveMode) {
      const now = Date.now();
      const payload = {
        session_id: this.localSessionId,
        from_scene: normalizedFrom,
        to_scene: normalizedTo,
        event_type: resolvedType,
        timestamp: new Date(now).toISOString(),
        is_synthetic: false,
      };
      if (cleanSubRoute) {
        payload.sub_route = cleanSubRoute;
      }

      if (this.producerApiUrl && typeof fetch === 'function') {
        fetch(`${this.producerApiUrl}/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          keepalive: true,
        })
          .then((res) => {
            // Rollout safety: if Producer hasn't been redeployed with P10.3 schema yet (422),
            // stay completely silent so client UX is unaffected.
            if (!res.ok && res.status !== 422 && res.status !== 429) {
              console.warn(`[visitorStream] Producer returned HTTP ${res.status}`);
            }
          })
          .catch((err) => {
            console.warn('[visitorStream] Producer POST failed:', err);
          });
      }

      const localEvent = {
        session_id: this.localSessionId,
        from_scene: normalizedFrom,
        to_scene: normalizedTo,
        sub_route: cleanSubRoute,
        event_type: resolvedType,
        partition: this.localPartition,
        offset: this.partitionOffsets[this.localPartition] ?? 0,
        timestamp: now,
        is_synthetic: false,
        is_self: true,
      };

      this._recordOptimisticEvent(localEvent);
      if (this.subscribers.size > 0) {
        this._notifySubscribers(localEvent);
      } else {
        this._recordTransitionStats(normalizedFrom, normalizedTo, cleanSubRoute);
      }

      return localEvent;
    }

    // Phase 1 mock fallback mode
    this.sessionLocations.set(this.localSessionId, normalizedTo);

    return this._publishEvent({
      sessionId: this.localSessionId,
      fromScene: normalizedFrom,
      toScene: normalizedTo,
      subRoute: cleanSubRoute,
      eventType: normalizedFrom ? 'navigation' : 'session_enter',
      isSelf: true,
    });
  }

  _notifySubscribers(event) {
    if (event) {
      this._recordTransitionStats(event.from_scene, event.to_scene, event.sub_route);
    }
    for (const callback of this.subscribers) {
      try {
        callback(event);
      } catch (err) {
        console.error('[visitorStream] subscriber error:', err);
      }
    }
  }

  _publishEvent({ sessionId, fromScene, toScene, subRoute = null, eventType, isSelf }) {
    const partition = getPartitionForSession(sessionId);
    const offset = this.partitionOffsets[partition];
    this.partitionOffsets[partition] += 1;

    const now = Date.now();
    this.recentEventTimestamps.push(now);
    this._pruneRecentTimestamps(now);

    const event = {
      session_id: sessionId,
      from_scene: fromScene,
      to_scene: toScene,
      sub_route: sanitizeSubRoute(subRoute),
      event_type: eventType,
      partition,
      offset,
      timestamp: now,
      is_self: Boolean(isSelf),
    };

    this._notifySubscribers(event);
    return event;
  }

  _pruneRecentTimestamps(now = Date.now()) {
    const cutoff = now - EVENTS_PER_SEC_WINDOW_MS;
    while (this.recentEventTimestamps.length > 0 && this.recentEventTimestamps[0] < cutoff) {
      this.recentEventTimestamps.shift();
    }
  }

  /**
   * Emits a zero-PII gameplay telemetry event from the unlisted /demo vertical slice
   * into the existing Cloud Run Producer -> Confluent Kafka -> Firestore & BigQuery pipeline.
   * Throttled client-side to stay well beneath the 30/minute per-IP producer rate limit.
   */
  recordDemoEvent(eventType, { fromScene = 'Demo', force = false } = {}) {
    if (!DEMO_EVENT_TYPES.includes(eventType)) return null;
    const now = Date.now();
    if (!force && now - this._lastDemoEventMs < 1600) {
      return null;
    }
    this._lastDemoEventMs = now;

    const normalizedFrom = fromScene === 'Demo' || SCENES.includes(fromScene) ? fromScene : null;
    const timeLabel = new Date(now).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const entry = {
      event_type: eventType,
      to_scene: 'Demo',
      partition: this.localPartition,
      timestamp: now,
      timeLabel,
      status: this.isLiveMode ? 'sending…' : 'local mock',
    };
    this._demoTelemetryLog.unshift(entry);
    if (this._demoTelemetryLog.length > 10) {
      this._demoTelemetryLog.length = 10;
    }

    if (this.isLiveMode && this.producerApiUrl && typeof fetch === 'function') {
      const payload = {
        session_id: this.localSessionId,
        from_scene: normalizedFrom,
        to_scene: 'Demo',
        event_type: eventType,
        timestamp: new Date(now).toISOString(),
        is_synthetic: false,
      };
      fetch(`${this.producerApiUrl}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      })
        .then((res) => {
          entry.status = res.ok ? `kafka ${res.status}` : `http ${res.status}`;
        })
        .catch(() => {
          entry.status = 'offline fallback';
        });
    }

    return entry;
  }

  getDemoTelemetrySnapshot() {
    return {
      mode: this.isLiveMode && Boolean(this.producerApiUrl) ? 'live' : 'mock',
      topic: this.topic,
      partition: this.localPartition,
      sessionId: this.localSessionId,
      events: this._demoTelemetryLog.map((e) => ({ ...e })),
    };
  }

  /**
   * Snapshot of live Kafka-style telemetry for the Visitors HUD.
   */
  getTelemetry() {
    if (this.isLiveMode) {
      return {
        mode: 'live',
        topic: this.topic,
        offsets: [...this.partitionOffsets],
        eventsPerSec: Number(this._liveEventsPerSec.toFixed(1)),
        activeByScene: { ...this._liveActiveByScene },
        topSubRoutes: this.getTopSubRoutes(8),
        totalActiveSessions: this._liveTotalActiveSessions,
        localSessionId: this.localSessionId,
        localPartition: this.localPartition,
      };
    }

    const now = Date.now();
    this._pruneRecentTimestamps(now);

    const activeByScene = emptySceneCounts();
    for (const scene of this.sessionLocations.values()) {
      if (Object.prototype.hasOwnProperty.call(activeByScene, scene)) {
        activeByScene[scene] += 1;
      }
    }

    return {
      mode: 'mock',
      topic: this.topic,
      offsets: [...this.partitionOffsets],
      eventsPerSec: Number(
        (this.recentEventTimestamps.length / (EVENTS_PER_SEC_WINDOW_MS / 1000)).toFixed(1)
      ),
      activeByScene,
      topSubRoutes: this.getTopSubRoutes(8),
      totalActiveSessions: this.sessionLocations.size,
      localSessionId: this.localSessionId,
      localPartition: this.localPartition,
    };
  }
}

export const visitorStream = new VisitorStreamService();
