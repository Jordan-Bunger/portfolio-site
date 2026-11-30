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
 *         `${VITE_PRODUCER_API_URL}/events` (Cloud Run FastAPI -> Confluent Kafka).
 *       * subscribe() / start() attaches Firestore `onSnapshot` listeners to
 *         `visitors_telemetry/live` and `visitors_events`, highlighting the
 *         current browser's anonymized UUID `session_id` with `is_self: true`
 *         (gold) and other/synthetic sessions as `is_self: false` (cyan).
 */

import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirestoreDb } from './firebaseClient.js';

export const TOPIC_NAME = 'portfolio-clickstream';
export const PARTITION_COUNT = 3;
export const SCENES = ['Home', 'About', 'Contact', 'Visitors'];

const CHILD_SCENES = ['About', 'Contact', 'Visitors'];
const SESSION_STORAGE_KEY = 'portfolio_visitor_session_id';
const EVENTS_PER_SEC_WINDOW_MS = 10000;
const LIVE_EVENTS_LIMIT = 25;
const MAX_SEEN_EVENT_IDS = 200;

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
  return {
    Home: 0,
    About: 0,
    Contact: 0,
    Visitors: 0,
  };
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
    this._liveTotalActiveSessions = 0;

    if (!this.isLiveMode) {
      this._seedSyntheticSessions();
    }
  }

  _seedSyntheticSessions() {
    // Seed 8 active synthetic visitors across all 4 spaces to avoid an empty room
    const initialScenes = [
      'Home',
      'About',
      'Contact',
      'Visitors',
      'Home',
      'About',
      'Visitors',
      'Contact',
    ];

    for (const scene of initialScenes) {
      const id = `vis_${String(this._syntheticCounter++).padStart(3, '0')}`;
      this.syntheticSessionIds.push(id);
      this.sessionLocations.set(id, scene);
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
    this.subscribers.add(callback);

    if (this.isLiveMode && !this._unsubTelemetry && !this._unsubEvents) {
      this._attachLiveListeners();
    }

    return () => this.unsubscribe(callback);
  }

  /**
   * Remove a previously registered event callback.
   */
  unsubscribe(callback) {
    this.subscribers.delete(callback);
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
          if (!this._initialEventsLoaded) {
            // Mark existing historical docs as seen so initial mount does not
            // replay an old burst of particle arcs.
            snapshot.docs.forEach((docSnap) => {
              this._rememberEventId(docSnap.id);
            });
            this._initialEventsLoaded = true;
            return;
          }

          const added = snapshot
            .docChanges()
            .filter((change) => change.type === 'added')
            .map((change) => change.doc)
            .sort((a, b) => Number(a.data()?.timestamp_ms || 0) - Number(b.data()?.timestamp_ms || 0));

          for (const docSnap of added) {
            if (this._seenEventIds.has(docSnap.id)) continue;
            this._rememberEventId(docSnap.id);

            const data = docSnap.data() || {};
            const sessionId = String(data.session_id || '');
            const isSelf = sessionId === this.localSessionId;
            const partition = Number.isInteger(data.partition)
              ? data.partition
              : getPartitionForSession(sessionId);
            const offset = Number.isFinite(Number(data.offset)) ? Number(data.offset) : 0;

            if (isSelf && partition >= 0 && partition < PARTITION_COUNT) {
              this.localPartition = partition;
            }

            const normalizedEvent = {
              session_id: sessionId,
              from_scene: SCENES.includes(data.from_scene) ? data.from_scene : null,
              to_scene: SCENES.includes(data.to_scene) ? data.to_scene : 'Home',
              event_type: data.event_type || 'scene_enter',
              partition,
              offset,
              timestamp: Number(data.timestamp_ms) || Date.parse(data.timestamp) || Date.now(),
              is_synthetic: Boolean(data.is_synthetic),
              is_self: isSelf,
            };

            this._notifySubscribers(normalizedEvent);
          }
        },
        (err) => {
          console.warn('[visitorStream] Firestore events listener error:', err);
        }
      );
    }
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
    // Portfolio topology is hub-and-spoke centered on Home
    if (currentScene === 'Home') {
      return CHILD_SCENES[Math.floor(Math.random() * CHILD_SCENES.length)];
    }
    return 'Home';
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

    this.sessionLocations.set(sessionId, toScene);
    this._publishEvent({
      sessionId,
      fromScene,
      toScene,
      eventType: 'navigation',
      isSelf: false,
    });
  }

  /**
   * Called by SceneManager on real scene transitions for the current user.
   */
  recordLocalEvent(fromScene, toScene, eventType = 'scene_enter') {
    const normalizedTo = SCENES.includes(toScene) ? toScene : 'Home';
    const normalizedFrom = SCENES.includes(fromScene) ? fromScene : null;
    const resolvedType = eventType === 'mesh_hover' ? 'mesh_hover' : 'scene_enter';

    if (resolvedType === 'scene_enter' && normalizedFrom && normalizedFrom === normalizedTo) {
      return null;
    }

    if (this.isLiveMode) {
      const payload = {
        session_id: this.localSessionId,
        from_scene: normalizedFrom,
        to_scene: normalizedTo,
        event_type: resolvedType,
        timestamp: new Date().toISOString(),
        is_synthetic: false,
      };

      if (this.producerApiUrl && typeof fetch === 'function') {
        fetch(`${this.producerApiUrl}/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch((err) => {
          console.warn('[visitorStream] Producer POST failed:', err);
        });
      }

      return {
        ...payload,
        partition: this.localPartition,
        offset: this.partitionOffsets[this.localPartition] ?? 0,
        is_self: true,
      };
    }

    // Phase 1 mock fallback mode
    this.sessionLocations.set(this.localSessionId, normalizedTo);

    return this._publishEvent({
      sessionId: this.localSessionId,
      fromScene: normalizedFrom,
      toScene: normalizedTo,
      eventType: normalizedFrom ? 'navigation' : 'session_enter',
      isSelf: true,
    });
  }

  _notifySubscribers(event) {
    for (const callback of this.subscribers) {
      try {
        callback(event);
      } catch (err) {
        console.error('[visitorStream] subscriber error:', err);
      }
    }
  }

  _publishEvent({ sessionId, fromScene, toScene, eventType, isSelf }) {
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
      totalActiveSessions: this.sessionLocations.size,
      localSessionId: this.localSessionId,
      localPartition: this.localPartition,
    };
  }
}

export const visitorStream = new VisitorStreamService();
