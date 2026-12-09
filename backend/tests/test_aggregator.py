"""Unit tests for the consumer's rolling 60-second window aggregator."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from consumer.aggregator import ConsumedRecord, RollingWindowAggregator
from shared.schema import ALLOWED_SCENES, ClickstreamEvent


class FakeClock:
    def __init__(self, start: datetime) -> None:
        self.current = start

    def __call__(self) -> datetime:
        return self.current

    def advance(self, seconds: float) -> None:
        self.current = self.current + timedelta(seconds=seconds)


def _record(
    session_id,
    from_scene,
    to_scene,
    timestamp: datetime,
    partition: int = 0,
    offset: int = 0,
    event_type: str = "scene_enter",
    is_synthetic: bool = False,
    sub_route: str | None = None,
) -> ConsumedRecord:
    return ConsumedRecord(
        event=ClickstreamEvent(
            session_id=session_id,
            from_scene=from_scene,
            to_scene=to_scene,
            sub_route=sub_route,
            event_type=event_type,
            timestamp=timestamp,
            is_synthetic=is_synthetic,
        ),
        partition=partition,
        offset=offset,
    )


def test_active_sessions_per_scene_and_navigation_updates():
    start = datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    clock = FakeClock(start)
    agg = RollingWindowAggregator(window_seconds=60, now_fn=clock)

    s1 = uuid4()
    s2 = uuid4()

    agg.ingest(_record(s1, None, "Home", start, partition=0, offset=0))
    agg.ingest(_record(s2, None, "Home", start + timedelta(seconds=2), partition=1, offset=4))
    clock.advance(5)
    agg.ingest(_record(s1, "Home", "Visitors", clock.current, partition=0, offset=1))

    snap = agg.snapshot()
    expected_counts = {scene: 0 for scene in ALLOWED_SCENES}
    expected_counts["Home"] = 1
    expected_counts["Visitors"] = 1
    assert snap["active_by_scene"] == expected_counts
    assert snap["total_active_sessions"] == 2
    assert snap["partition_offsets"] == {"0": 2, "1": 5, "2": 0}
    assert snap["events_per_sec"] == round(3 / 60.0, 2)
    assert len(snap["recent_transitions"]) == 3
    assert snap["recent_transitions"][-1]["to_scene"] == "Visitors"


def test_rolling_60s_window_expires_stale_sessions_and_events():
    start = datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    clock = FakeClock(start)
    agg = RollingWindowAggregator(window_seconds=60, now_fn=clock)

    s1 = uuid4()
    s2 = uuid4()

    agg.ingest(_record(s1, None, "About", start, partition=0, offset=10))
    clock.advance(30)
    agg.ingest(_record(s2, "Home", "Contact", clock.current, partition=2, offset=3))

    snap_mid = agg.snapshot()
    assert snap_mid["total_active_sessions"] == 2
    assert snap_mid["active_by_scene"]["About"] == 1
    assert snap_mid["active_by_scene"]["Contact"] == 1

    # Advance 35s (total 65s since s1, 35s since s2): s1 must expire, s2 remains active
    clock.advance(35)
    snap_after = agg.snapshot()
    assert snap_after["total_active_sessions"] == 1
    expected_after = {scene: 0 for scene in ALLOWED_SCENES}
    expected_after["Contact"] = 1
    assert snap_after["active_by_scene"] == expected_after
    assert snap_after["events_per_sec"] == round(1 / 60.0, 2)
    # Partition offsets remain monotonically preserved even after window expiration
    assert snap_after["partition_offsets"] == {"0": 11, "1": 0, "2": 4}


def test_mesh_hover_counts_for_throughput_but_not_scene_transitions():
    start = datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    clock = FakeClock(start)
    agg = RollingWindowAggregator(window_seconds=60, now_fn=clock)

    s1 = uuid4()
    agg.ingest(_record(s1, None, "Home", start, partition=0, offset=0, event_type="scene_enter"))
    agg.ingest(_record(s1, "Home", "About", start + timedelta(seconds=1), partition=0, offset=1, event_type="mesh_hover"))

    snap = agg.snapshot()
    assert snap["events_per_sec"] == round(2 / 60.0, 2)
    assert len(snap["recent_transitions"]) == 1


def test_recent_transitions_respects_max_cap():
    start = datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    clock = FakeClock(start)
    agg = RollingWindowAggregator(window_seconds=60, max_recent_transitions=3, now_fn=clock)

    s1 = uuid4()
    for i in range(5):
        clock.advance(1)
        agg.ingest(_record(s1, "Home", "Visitors", clock.current, partition=1, offset=i))

    snap = agg.snapshot()
    assert len(snap["recent_transitions"]) == 3
    assert [t["offset"] for t in snap["recent_transitions"]] == [2, 3, 4]


def test_demo_gameplay_events_track_active_demo_session_and_throughput():
    start = datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    clock = FakeClock(start)
    agg = RollingWindowAggregator(window_seconds=60, now_fn=clock)

    s1 = uuid4()
    agg.ingest(_record(s1, None, "Demo", start, partition=2, offset=0, event_type="demo_start"))
    agg.ingest(_record(s1, "Demo", "Demo", start + timedelta(seconds=4), partition=2, offset=1, event_type="demo_boss_engage"))

    snap = agg.snapshot()
    assert snap["active_by_scene"]["Demo"] == 1
    assert snap["total_active_sessions"] == 1
    assert snap["events_per_sec"] == round(2 / 60.0, 2)


def test_sub_route_aggregation_tracks_top_sub_routes():
    start = datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    clock = FakeClock(start)
    agg = RollingWindowAggregator(window_seconds=60, now_fn=clock)

    s1 = uuid4()
    agg.ingest(_record(s1, "Home", "DataAITopic", start, partition=0, offset=0, sub_route="data-ai:rag"))
    agg.ingest(
        _record(
            s1,
            "DataAITopic",
            "DataAITopic",
            start + timedelta(seconds=3),
            partition=0,
            offset=1,
            sub_route="data-ai:rag",
        )
    )
    agg.ingest(
        _record(
            s1,
            "DataAITopic",
            "Structures",
            start + timedelta(seconds=6),
            partition=0,
            offset=2,
            sub_route="structures:b-tree",
        )
    )

    snap = agg.snapshot()
    assert snap["top_sub_routes"] == [
        {"sub_route": "data-ai:rag", "count": 2},
        {"sub_route": "structures:b-tree", "count": 1},
    ]
    assert snap["recent_transitions"][-1]["sub_route"] == "structures:b-tree"
