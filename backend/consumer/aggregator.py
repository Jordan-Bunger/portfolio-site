"""Rolling 60-second window telemetry aggregator for the Visitors consumer."""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Iterable

from shared.schema import ALLOWED_SCENES, ClickstreamEvent


@dataclass(frozen=True)
class ConsumedRecord:
    """Validated clickstream event paired with its Kafka partition and offset."""

    event: ClickstreamEvent
    partition: int
    offset: int

    @property
    def event_id(self) -> str:
        return f"{self.partition}-{self.offset}"

    def to_firestore_event_doc(self, ttl_seconds: int = 300) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        iso_ts = self.event.timestamp.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        return {
            "event_id": self.event_id,
            "session_id": str(self.event.session_id),
            "from_scene": self.event.from_scene,
            "to_scene": self.event.to_scene,
            "sub_route": self.event.sub_route,
            "event_type": self.event.event_type,
            "partition": self.partition,
            "offset": self.offset,
            "timestamp": iso_ts,
            "timestamp_ms": self.event.timestamp_ms(),
            "is_synthetic": self.event.is_synthetic,
            "expires_at": now + timedelta(seconds=ttl_seconds),
        }

    def to_transition_summary(self) -> dict[str, Any]:
        iso_ts = self.event.timestamp.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        return {
            "event_id": self.event_id,
            "session_id": str(self.event.session_id),
            "from_scene": self.event.from_scene,
            "to_scene": self.event.to_scene,
            "sub_route": self.event.sub_route,
            "event_type": self.event.event_type,
            "partition": self.partition,
            "offset": self.offset,
            "timestamp": iso_ts,
            "timestamp_ms": self.event.timestamp_ms(),
            "is_synthetic": self.event.is_synthetic,
        }


class RollingWindowAggregator:
    """Computes rolling 60-second clickstream metrics from ordered Kafka records.

    Tracks:
    - Active sessions per scene within the rolling window
    - Recent scene-to-scene transitions (bounded ring buffer)
    - Rolling events/sec over the window
    - Latest committed offset per partition (0, 1, 2) using Kafka's next-offset
      convention (`offset + 1`)
    """

    def __init__(
        self,
        topic: str = "portfolio-clickstream",
        window_seconds: int = 60,
        partitions: Iterable[int] = (0, 1, 2),
        max_recent_transitions: int = 25,
        now_fn: Callable[[], datetime] | None = None,
    ) -> None:
        if window_seconds <= 0:
            raise ValueError("window_seconds must be positive")
        self.topic = topic
        self.window_seconds = window_seconds
        self.max_recent_transitions = max_recent_transitions
        self._now_fn = now_fn or (lambda: datetime.now(timezone.utc))

        # Partition -> committed next offset (offset + 1)
        self.partition_offsets: dict[int, int] = {int(p): 0 for p in partitions}

        # Chronological queue of (event_timestamp_utc, ConsumedRecord) within window
        self._window_events: deque[tuple[datetime, ConsumedRecord]] = deque()

        # session_id -> (latest_scene, latest_event_timestamp_utc)
        self._session_state: dict[str, tuple[str, datetime]] = {}

        # Bounded recent scene-to-scene transitions (newest last)
        self._recent_transitions: deque[dict[str, Any]] = deque(maxlen=max_recent_transitions)

    def _current_time(self) -> datetime:
        now = self._now_fn()
        if now.tzinfo is None:
            return now.replace(tzinfo=timezone.utc)
        return now.astimezone(timezone.utc)

    def ingest(self, record: ConsumedRecord) -> None:
        """Ingest one validated Kafka record and update rolling state."""
        event = record.event
        event_ts = event.timestamp.astimezone(timezone.utc)
        session_key = str(event.session_id)

        # Track Kafka committed offset convention (next offset = offset + 1)
        committed_next = int(record.offset) + 1
        current_offset = self.partition_offsets.get(record.partition, 0)
        if committed_next > current_offset:
            self.partition_offsets[record.partition] = committed_next

        now = self._current_time()
        cutoff = now - timedelta(seconds=self.window_seconds)

        # Only include events that fall inside the active rolling window
        if event_ts >= cutoff:
            self._window_events.append((event_ts, record))

            prev = self._session_state.get(session_key)
            if prev is None or event_ts >= prev[1]:
                self._session_state[session_key] = (event.to_scene, event_ts)

            if event.event_type == "scene_enter":
                self._recent_transitions.append(record.to_transition_summary())

        self.prune(now)

    def prune(self, now: datetime | None = None) -> None:
        """Evict events and idle sessions older than `window_seconds`."""
        ref = now or self._current_time()
        if ref.tzinfo is None:
            ref = ref.replace(tzinfo=timezone.utc)
        else:
            ref = ref.astimezone(timezone.utc)

        cutoff = ref - timedelta(seconds=self.window_seconds)

        while self._window_events and self._window_events[0][0] < cutoff:
            self._window_events.popleft()

        expired_sessions = [
            sid for sid, (_, last_seen) in self._session_state.items() if last_seen < cutoff
        ]
        for sid in expired_sessions:
            del self._session_state[sid]

    def snapshot(self, now: datetime | None = None) -> dict[str, Any]:
        """Return a JSON/Firestore-serializable telemetry snapshot."""
        self.prune(now)

        active_by_scene: dict[str, int] = {scene: 0 for scene in ALLOWED_SCENES}
        for scene, _ in self._session_state.values():
            if scene in active_by_scene:
                active_by_scene[scene] += 1

        sub_route_counts: dict[str, int] = {}
        for _, record in self._window_events:
            sr = record.event.sub_route
            if sr:
                sub_route_counts[sr] = sub_route_counts.get(sr, 0) + 1
        top_sub_routes = [
            {"sub_route": route, "count": cnt}
            for route, cnt in sorted(sub_route_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:12]
        ]

        events_per_sec = round(len(self._window_events) / float(self.window_seconds), 2)

        return {
            "topic": self.topic,
            "window_seconds": self.window_seconds,
            "active_by_scene": active_by_scene,
            "top_sub_routes": top_sub_routes,
            "total_active_sessions": len(self._session_state),
            "events_per_sec": events_per_sec,
            "partition_offsets": {str(p): off for p, off in sorted(self.partition_offsets.items())},
            "recent_transitions": list(self._recent_transitions),
        }
