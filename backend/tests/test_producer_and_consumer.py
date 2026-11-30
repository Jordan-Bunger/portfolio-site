"""Unit tests for FastAPI producer endpoints, CORS, and consumer manual offset commit."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from consumer.aggregator import ConsumedRecord, RollingWindowAggregator
from consumer.consumer import StreamProcessor
from consumer.sinks import DualSinkWriter
from producer.main import create_app
from shared.schema import ClickstreamEvent


class FakeDeliveryMessage:
    def __init__(self, topic: str, partition: int, offset: int) -> None:
        self._topic = topic
        self._partition = partition
        self._offset = offset

    def topic(self) -> str:
        return self._topic

    def partition(self) -> int:
        return self._partition

    def offset(self) -> int:
        return self._offset


class FakeKafkaProducer:
    def __init__(self) -> None:
        self.published: list[dict[str, Any]] = []

    def produce(self, topic: str, value: bytes, key: bytes, on_delivery: Any = None) -> None:
        idx = len(self.published)
        self.published.append({"topic": topic, "key": key, "value": value})
        if on_delivery is not None:
            on_delivery(None, FakeDeliveryMessage(topic=topic, partition=1, offset=idx))

    def poll(self, timeout: float = 0) -> int:
        return 0

    def flush(self, timeout: float = -1) -> int:
        return 0


def test_producer_health_returns_200_without_kafka_config():
    app = create_app(kafka_producer=None)
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["topic"] == "portfolio-clickstream"


def test_producer_events_publishes_keyed_json_and_validates_scenes():
    fake_producer = FakeKafkaProducer()
    app = create_app(kafka_producer=fake_producer)

    sid = str(uuid4())
    with TestClient(app) as client:
        resp = client.post(
            "/events",
            json={
                "session_id": sid,
                "from_scene": "Home",
                "to_scene": "Visitors",
                "event_type": "scene_enter",
                "is_synthetic": False,
            },
        )
        assert resp.status_code == 202
        body = resp.json()
        assert body["status"] == "accepted"
        assert body["partition"] == 1
        assert body["offset"] == 0
        assert body["session_id"] == sid

        assert len(fake_producer.published) == 1
        assert fake_producer.published[0]["key"] == sid.encode("utf-8")
        assert fake_producer.published[0]["topic"] == "portfolio-clickstream"

        # Invalid scene must be rejected with 422
        bad = client.post(
            "/events",
            json={
                "session_id": sid,
                "from_scene": "Home",
                "to_scene": "SecretAdminPage",
                "event_type": "scene_enter",
            },
        )
        assert bad.status_code == 422


def test_producer_cors_allows_portfolio_origins_and_blocks_others():
    app = create_app(kafka_producer=FakeKafkaProducer())
    with TestClient(app) as client:
        allowed = client.options(
            "/events",
            headers={
                "Origin": "https://jordanbunger.info",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert allowed.headers.get("access-control-allow-origin") == "https://jordanbunger.info"

        blocked = client.options(
            "/events",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert blocked.headers.get("access-control-allow-origin") is None


class FakeKafkaMessage:
    def __init__(self, value: bytes, partition: int, offset: int) -> None:
        self._value = value
        self._partition = partition
        self._offset = offset

    def error(self) -> Any:
        return None

    def value(self) -> Optional[bytes]:
        return self._value

    def partition(self) -> int:
        return self._partition

    def offset(self) -> int:
        return self._offset


class FakeKafkaConsumer:
    def __init__(self, messages: list[FakeKafkaMessage]) -> None:
        self._messages = list(messages)
        self.subscribed_topics: list[str] = []
        self.commit_count = 0
        self.closed = False

    def subscribe(self, topics: list[str]) -> None:
        self.subscribed_topics = list(topics)

    def poll(self, timeout: float = 1.0) -> Optional[FakeKafkaMessage]:
        if self._messages:
            return self._messages.pop(0)
        return None

    def commit(self, asynchronous: bool = False) -> None:
        assert asynchronous is False
        self.commit_count += 1

    def close(self) -> None:
        self.closed = True


class RecordingHotSink:
    def __init__(self) -> None:
        self.batches: list[tuple[list[ConsumedRecord], dict[str, Any]]] = []

    def write_batch(self, records, telemetry) -> None:
        self.batches.append((list(records), dict(telemetry)))


class RecordingColdSink:
    def __init__(self, should_fail: bool = False) -> None:
        self.should_fail = should_fail
        self.batches: list[list[ConsumedRecord]] = []

    def write_batch(self, records) -> None:
        if self.should_fail:
            raise RuntimeError("Simulated BigQuery failure")
        self.batches.append(list(records))


def test_consumer_commits_manually_only_after_dual_sink_success():
    event = ClickstreamEvent(
        session_id=uuid4(),
        from_scene="Home",
        to_scene="Visitors",
        timestamp=datetime.now(timezone.utc),
    )
    consumer = FakeKafkaConsumer([FakeKafkaMessage(event.to_kafka_value(), partition=2, offset=7)])
    hot = RecordingHotSink()
    cold = RecordingColdSink(should_fail=False)
    processor = StreamProcessor(
        kafka_consumer=consumer,
        aggregator=RollingWindowAggregator(),
        sink_writer=DualSinkWriter(firestore_sink=hot, bigquery_sink=cold),
        batch_size=1,
        poll_timeout_seconds=0.05,
    )

    processed = processor.run(max_runtime_seconds=1.0, idle_exit_seconds=0.1)
    assert processed == 1
    assert consumer.subscribed_topics == ["portfolio-clickstream"]
    assert consumer.commit_count == 1
    assert consumer.closed is True
    assert len(hot.batches) == 1
    assert len(cold.batches) == 1
    assert hot.batches[0][1]["partition_offsets"]["2"] == 8


def test_consumer_does_not_commit_when_cold_sink_fails():
    event = ClickstreamEvent(
        session_id=uuid4(),
        from_scene="Home",
        to_scene="About",
        timestamp=datetime.now(timezone.utc),
    )
    consumer = FakeKafkaConsumer([FakeKafkaMessage(event.to_kafka_value(), partition=0, offset=3)])
    hot = RecordingHotSink()
    cold = RecordingColdSink(should_fail=True)
    processor = StreamProcessor(
        kafka_consumer=consumer,
        aggregator=RollingWindowAggregator(),
        sink_writer=DualSinkWriter(firestore_sink=hot, bigquery_sink=cold),
        batch_size=1,
        poll_timeout_seconds=0.05,
    )

    with pytest.raises(RuntimeError, match="Simulated BigQuery failure"):
        processor.run(max_runtime_seconds=1.0, idle_exit_seconds=0.1)

    assert consumer.commit_count == 0
    assert consumer.closed is True
