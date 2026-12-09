"""Unit tests for the shared zero-PII Pydantic v2 ClickstreamEvent schema."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from pydantic import ValidationError

from shared.schema import ALLOWED_SCENES, ClickstreamEvent


def test_valid_scene_enter_event_serializes_cleanly():
    sid = uuid4()
    ts = datetime(2026, 11, 22, 19, 30, 0, tzinfo=timezone.utc)
    event = ClickstreamEvent(
        session_id=sid,
        from_scene="Home",
        to_scene="Visitors",
        event_type="scene_enter",
        timestamp=ts,
        is_synthetic=False,
    )

    assert event.session_id == sid
    assert event.from_scene == "Home"
    assert event.to_scene == "Visitors"
    assert event.to_kafka_key() == str(sid).encode("utf-8")

    payload = json.loads(event.to_kafka_value().decode("utf-8"))
    assert payload == {
        "session_id": str(sid),
        "from_scene": "Home",
        "to_scene": "Visitors",
        "sub_route": None,
        "event_type": "scene_enter",
        "timestamp": "2026-11-22T19:30:00Z",
        "is_synthetic": False,
    }


def test_valid_sub_route_and_pii_rejection():
    ev = ClickstreamEvent(
        session_id=uuid4(),
        from_scene="DataAIHub",
        to_scene="DataAITopic",
        sub_route="/data-ai/sql-query-internals/joins-execution-plans",
    )
    assert ev.sub_route == "/data-ai/sql-query-internals/joins-execution-plans"
    row = ev.to_bigquery_row(partition=1, offset=7)
    assert row["sub_route"] == "/data-ai/sql-query-internals/joins-execution-plans"

    for bad_sub in ("user@example.com", "/data-ai/../secret", "space not allowed"):
        with pytest.raises(ValidationError):
            ClickstreamEvent(
                session_id=uuid4(),
                from_scene="Home",
                to_scene="DataAIHub",
                sub_route=bad_sub,
            )


def test_valid_initial_entry_allows_null_from_scene():
    event = ClickstreamEvent(
        session_id=uuid4(),
        from_scene=None,
        to_scene="Home",
        event_type="scene_enter",
        is_synthetic=True,
    )
    assert event.from_scene is None
    assert event.to_scene == "Home"
    assert event.is_synthetic is True


def test_valid_mesh_hover_event_and_timezone_normalization():
    est = timezone(timedelta(hours=-5))
    local_ts = datetime(2026, 11, 22, 14, 0, 0, tzinfo=est)
    event = ClickstreamEvent(
        session_id=uuid4(),
        from_scene="Home",
        to_scene="About",
        event_type="mesh_hover",
        timestamp=local_ts,
    )
    assert event.timestamp == datetime(2026, 11, 22, 19, 0, 0, tzinfo=timezone.utc)
    row = event.to_bigquery_row(partition=2, offset=15)
    assert row["event_id"] == "2-15"
    assert row["timestamp"] == "2026-11-22T19:00:00Z"
    assert row["kafka_partition"] == 2
    assert row["kafka_offset"] == 15


@pytest.mark.parametrize("scene", ALLOWED_SCENES)
def test_all_allowed_scenes_are_accepted(scene: str):
    event = ClickstreamEvent(session_id=uuid4(), from_scene=scene, to_scene=scene)
    assert event.to_scene == scene


@pytest.mark.parametrize("bad_scene", ["Admin", "Login", "home", "", "Settings"])
def test_invalid_to_scene_is_rejected(bad_scene: str):
    with pytest.raises(ValidationError):
        ClickstreamEvent(session_id=uuid4(), from_scene="Home", to_scene=bad_scene)  # type: ignore[arg-type]


@pytest.mark.parametrize("bad_scene", ["Unknown", "about", "Blog"])
def test_invalid_from_scene_is_rejected(bad_scene: str):
    with pytest.raises(ValidationError):
        ClickstreamEvent(session_id=uuid4(), from_scene=bad_scene, to_scene="Home")  # type: ignore[arg-type]


def test_invalid_event_type_is_rejected():
    with pytest.raises(ValidationError):
        ClickstreamEvent(
            session_id=uuid4(),
            from_scene="Home",
            to_scene="Contact",
            event_type="click_button",  # type: ignore[arg-type]
        )


def test_invalid_session_uuid_is_rejected():
    with pytest.raises(ValidationError):
        ClickstreamEvent(
            session_id="not-a-valid-uuid",  # type: ignore[arg-type]
            from_scene="Home",
            to_scene="Visitors",
        )


def test_extra_pii_fields_are_forbidden():
    with pytest.raises(ValidationError):
        ClickstreamEvent.model_validate(
            {
                "session_id": str(uuid4()),
                "from_scene": "Home",
                "to_scene": "Visitors",
                "event_type": "scene_enter",
                "email": "user@example.com",
            }
        )


@pytest.mark.parametrize(
    "event_type",
    [
        "demo_start",
        "demo_biome_change",
        "demo_boss_engage",
        "demo_boss_defeat",
        "demo_player_death",
        "demo_codex_unlock",
        "demo_ai_spectate",
    ],
)
def test_demo_gameplay_telemetry_events_serialize_for_bigquery(event_type: str):
    sid = uuid4()
    event = ClickstreamEvent(
        session_id=sid,
        from_scene="Demo",
        to_scene="Demo",
        event_type=event_type,
        is_synthetic=False,
    )
    row = event.to_bigquery_row(partition=1, offset=42)
    assert row["to_scene"] == "Demo"
    assert row["event_type"] == event_type
    assert row["event_id"] == "1-42"
