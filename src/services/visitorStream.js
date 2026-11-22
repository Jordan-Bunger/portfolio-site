/**
 * Mock Clickstream Service (Phase 1 Frontend Prototype)
 *
 * Schema mirrors the planned Confluent Cloud Kafka topic:
 *   Topic: `portfolio-clickstream` (3 partitions keyed by `session_id`)
 *   Payload: {
 *     session_id: string,
 *     from_scene: string | null,
 *     to_scene: string,
 *     event_type: 'navigation' | 'session_enter',
 *     partition: 0 | 1 | 2,
 *     offset: number,
 *     timestamp: number,
 *     is_self: boolean
 *   }
 *
 * Phase 2 Swap Boundary:
 *   Replace the internal synthetic timer with Firestore `onSnapshot` listeners
 *   fed by the FastAPI (Cloud Run) -> Confluent Cloud Kafka -> Python
 *   `confluent-kafka` consumer pipeline, and forward `recordLocalEvent(...)`
 *   to the FastAPI producer endpoint while keeping `subscribe`, `unsubscribe`,
 *   `recordLocalEvent`, and `getTelemetry` unchanged.
 */

export const TOPIC_NAME = 'portfolio-clickstream';
export const PARTITION_COUNT = 3;
export const SCENES = ['Home', 'About', 'Contact', 'Visitors'];

const CHILD_SCENES = ['About', 'Contact', 'Visitors'];
const SESSION_STORAGE_KEY = 'portfolio_visitor_session_id';
const EVENTS_PER_SEC_WINDOW_MS = 10000;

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

function generateSessionId(prefix = 'sess') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

function getOrCreateLocalSessionId() {
  try {
    const existing = window.sessionStorage?.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created = generateSessionId('local');
    window.sessionStorage?.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return generateSessionId('local');
  }
}

export class VisitorStreamService {
  constructor() {
    this.topic = TOPIC_NAME;
    this.partitionCount = PARTITION_COUNT;
    this.partitionOffsets = [0, 0, 0];
    this.subscribers = new Set();

    this.localSessionId = getOrCreateLocalSessionId();
    this.localPartition = getPartitionForSession(this.localSessionId);

    // Map<session_id, sceneName>
    this.sessionLocations = new Map();
    this.syntheticSessionIds = [];
    this.recentEventTimestamps = [];

    this._timerId = null;
    this._running = false;
    this._syntheticCounter = 1;

    this._seedSyntheticSessions();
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
    return () => this.unsubscribe(callback);
  }

  /**
   * Remove a previously registered event callback.
   */
  unsubscribe(callback) {
    this.subscribers.delete(callback);
  }

  /**
   * Start emitting periodic synthetic visitor transitions (`is_self: false`).
   */
  start() {
    if (this._running) return;
    this._running = true;
    this._scheduleNextSyntheticEvent();
  }

  /**
   * Pause synthetic visitor emission.
   */
  stop() {
    this._running = false;
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
  }

  _scheduleNextSyntheticEvent() {
    if (!this._running) return;
    const delayMs = 950 + Math.random() * 1150;
    this._timerId = setTimeout(() => {
      this._timerId = null;
      if (!this._running) return;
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
  recordLocalEvent(fromScene, toScene) {
    const normalizedTo = SCENES.includes(toScene) ? toScene : 'Home';
    const normalizedFrom = SCENES.includes(fromScene) ? fromScene : null;

    if (normalizedFrom && normalizedFrom === normalizedTo) {
      return null;
    }

    this.sessionLocations.set(this.localSessionId, normalizedTo);

    return this._publishEvent({
      sessionId: this.localSessionId,
      fromScene: normalizedFrom,
      toScene: normalizedTo,
      eventType: normalizedFrom ? 'navigation' : 'session_enter',
      isSelf: true,
    });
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

    for (const callback of this.subscribers) {
      try {
        callback(event);
      } catch (err) {
        console.error('[visitorStream] subscriber error:', err);
      }
    }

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
    const now = Date.now();
    this._pruneRecentTimestamps(now);

    const activeByScene = {
      Home: 0,
      About: 0,
      Contact: 0,
      Visitors: 0,
    };

    for (const scene of this.sessionLocations.values()) {
      if (Object.prototype.hasOwnProperty.call(activeByScene, scene)) {
        activeByScene[scene] += 1;
      }
    }

    return {
      topic: this.topic,
      offsets: [...this.partitionOffsets],
      eventsPerSec: Number((this.recentEventTimestamps.length / (EVENTS_PER_SEC_WINDOW_MS / 1000)).toFixed(1)),
      activeByScene,
      totalActiveSessions: this.sessionLocations.size,
      localSessionId: this.localSessionId,
      localPartition: this.localPartition,
    };
  }
}

export const visitorStream = new VisitorStreamService();
