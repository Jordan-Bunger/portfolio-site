"""Confluent Cloud Kafka Consumer (`group.id: viz-aggregator`) with Dual-Sink Writer.

Supports:
  - Continuous local execution:
      python consumer.py
  - Bounded batch/drain execution (Cloud Run Job / on-demand):
      python consumer.py --max-runtime-seconds 55 --idle-exit-seconds 10

Offsets are committed manually ONLY after both Firestore (hot path) and
BigQuery (cold path) sink writes succeed for a batch.
"""

from __future__ import annotations

import argparse
import logging
import os
import signal
import sys
import time
from pathlib import Path
from typing import Any, Optional, Protocol

from dotenv import load_dotenv
from pydantic import ValidationError

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from consumer.aggregator import ConsumedRecord, RollingWindowAggregator  # noqa: E402
from consumer.sinks import BigQuerySink, DualSinkWriter, FirestoreSink  # noqa: E402
from shared.schema import ClickstreamEvent  # noqa: E402

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv(_BACKEND_ROOT / ".env")

logger = logging.getLogger("visitors.consumer")
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

DEFAULT_TOPIC = "portfolio-clickstream"
DEFAULT_GROUP_ID = "viz-aggregator"


class KafkaMessageLike(Protocol):
    def error(self) -> Any: ...
    def value(self) -> Optional[bytes]: ...
    def partition(self) -> int: ...
    def offset(self) -> int: ...


class KafkaConsumerLike(Protocol):
    def subscribe(self, topics: list[str]) -> None: ...
    def poll(self, timeout: float = 1.0) -> Optional[KafkaMessageLike]: ...
    def commit(self, asynchronous: bool = False) -> Any: ...
    def close(self) -> None: ...


class StreamProcessor:
    """Testable micro-batch stream processor wrapping Kafka consumer + dual sinks."""

    def __init__(
        self,
        kafka_consumer: KafkaConsumerLike,
        aggregator: RollingWindowAggregator,
        sink_writer: DualSinkWriter,
        topic: str = DEFAULT_TOPIC,
        batch_size: int = 25,
        flush_interval_seconds: float = 1.0,
        poll_timeout_seconds: float = 0.5,
    ) -> None:
        self.kafka_consumer = kafka_consumer
        self.aggregator = aggregator
        self.sink_writer = sink_writer
        self.topic = topic
        self.batch_size = max(1, batch_size)
        self.flush_interval_seconds = max(0.1, flush_interval_seconds)
        self.poll_timeout_seconds = max(0.05, poll_timeout_seconds)
        self._stop_requested = False

    def request_stop(self) -> None:
        self._stop_requested = True

    def _decode_message(self, msg: KafkaMessageLike) -> Optional[ConsumedRecord]:
        raw = msg.value()
        if raw is None:
            logger.warning(
                "Skipping tombstone/empty message at P%s@%s", msg.partition(), msg.offset()
            )
            return None
        try:
            event = ClickstreamEvent.model_validate_json(raw)
        except (ValidationError, ValueError) as exc:
            logger.warning(
                "Skipping invalid ClickstreamEvent at P%s@%s: %s",
                msg.partition(),
                msg.offset(),
                exc,
            )
            return None
        return ConsumedRecord(
            event=event,
            partition=int(msg.partition()),
            offset=int(msg.offset()),
        )

    def flush_batch(self, batch: list[ConsumedRecord]) -> int:
        """Write buffered records to both sinks, then commit Kafka offsets manually."""
        if not batch:
            return 0
        telemetry = self.aggregator.snapshot()
        self.sink_writer.write(batch, telemetry)
        self.kafka_consumer.commit(asynchronous=False)
        count = len(batch)
        logger.info(
            "Committed batch of %d event(s) | offsets=%s | active=%d | eps=%.2f",
            count,
            telemetry["partition_offsets"],
            telemetry["total_active_sessions"],
            telemetry["events_per_sec"],
        )
        batch.clear()
        return count

    def run(
        self,
        max_runtime_seconds: Optional[float] = None,
        idle_exit_seconds: Optional[float] = None,
    ) -> int:
        """Consume messages until stopped, max runtime reached, or idle timeout elapsed."""
        self.kafka_consumer.subscribe([self.topic])
        start_mono = time.monotonic()
        last_activity_mono = start_mono
        last_flush_mono = start_mono
        batch: list[ConsumedRecord] = []
        total_processed = 0

        try:
            while not self._stop_requested:
                now_mono = time.monotonic()
                if max_runtime_seconds is not None and (now_mono - start_mono) >= max_runtime_seconds:
                    logger.info(
                        "Reached max-runtime-seconds (%.1fs); draining and exiting.",
                        max_runtime_seconds,
                    )
                    break

                msg = self.kafka_consumer.poll(timeout=self.poll_timeout_seconds)
                now_mono = time.monotonic()

                if msg is None:
                    if batch and (now_mono - last_flush_mono) >= self.flush_interval_seconds:
                        total_processed += self.flush_batch(batch)
                        last_flush_mono = now_mono

                    if (
                        idle_exit_seconds is not None
                        and not batch
                        and (now_mono - last_activity_mono) >= idle_exit_seconds
                    ):
                        logger.info(
                            "No messages for %.1fs (idle-exit-seconds); exiting cleanly.",
                            idle_exit_seconds,
                        )
                        break
                    continue

                err = msg.error()
                if err is not None:
                    # Handle Kafka EOF or transient broker error safely
                    err_code = err.code() if hasattr(err, "code") else None
                    if err_code is not None and getattr(err, "name", lambda: "")() == "_PARTITION_EOF":
                        continue
                    logger.error("Kafka consumer error: %s", err)
                    continue

                last_activity_mono = now_mono
                record = self._decode_message(msg)
                if record is None:
                    # Commit past unparseable poison message if no valid batch is pending
                    if not batch:
                        self.kafka_consumer.commit(asynchronous=False)
                    continue

                self.aggregator.ingest(record)
                batch.append(record)

                if len(batch) >= self.batch_size or (
                    now_mono - last_flush_mono
                ) >= self.flush_interval_seconds:
                    total_processed += self.flush_batch(batch)
                    last_flush_mono = now_mono

            if batch:
                total_processed += self.flush_batch(batch)
        finally:
            self.kafka_consumer.close()

        logger.info("Consumer exited cleanly. Total processed events: %d", total_processed)
        return total_processed


def build_kafka_consumer_from_env() -> KafkaConsumerLike:
    from confluent_kafka import Consumer

    bootstrap = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "").strip()
    api_key = os.getenv("KAFKA_API_KEY", "").strip()
    api_secret = os.getenv("KAFKA_API_SECRET", "").strip()

    if not (bootstrap and api_key and api_secret):
        raise RuntimeError(
            "KAFKA_BOOTSTRAP_SERVERS, KAFKA_API_KEY, and KAFKA_API_SECRET must be set."
        )

    config: dict[str, Any] = {
        "bootstrap.servers": bootstrap,
        "security.protocol": os.getenv("KAFKA_SECURITY_PROTOCOL", "SASL_SSL"),
        "sasl.mechanisms": os.getenv("KAFKA_SASL_MECHANISM", "PLAIN"),
        "sasl.username": api_key,
        "sasl.password": api_secret,
        "group.id": os.getenv("KAFKA_GROUP_ID", DEFAULT_GROUP_ID),
        "auto.offset.reset": os.getenv("KAFKA_AUTO_OFFSET_RESET", "latest"),
        "enable.auto.commit": False,
        "enable.partition.eof": False,
    }
    logger.info(
        "Initialized Confluent Kafka Consumer (group.id=%s, bootstrap=%s)",
        config["group.id"],
        bootstrap,
    )
    return Consumer(config)


def build_sink_writer_from_env(dry_run: bool = False) -> DualSinkWriter:
    if dry_run:
        logger.warning("Running in --dry-run mode: Firestore and BigQuery writes are disabled.")
        return DualSinkWriter(firestore_sink=None, bigquery_sink=None)

    project_id = os.getenv("GCP_PROJECT_ID", "hyperspace-393119").strip()
    enable_firestore = os.getenv("ENABLE_FIRESTORE_SINK", "true").lower() == "true"
    enable_bigquery = os.getenv("ENABLE_BIGQUERY_SINK", "true").lower() == "true"

    firestore_sink = (
        FirestoreSink(
            project_id=project_id,
            telemetry_collection=os.getenv("FIRESTORE_TELEMETRY_COLLECTION", "visitors_telemetry"),
            telemetry_doc_id=os.getenv("FIRESTORE_TELEMETRY_DOC", "live"),
            events_collection=os.getenv("FIRESTORE_EVENTS_COLLECTION", "visitors_events"),
            event_ttl_seconds=int(os.getenv("FIRESTORE_EVENT_TTL_SECONDS", "300")),
            max_stored_events=int(os.getenv("FIRESTORE_MAX_EVENTS", "50")),
        )
        if enable_firestore
        else None
    )

    bigquery_sink = (
        BigQuerySink(
            project_id=project_id,
            dataset_id=os.getenv("BIGQUERY_DATASET", "portfolio_analytics"),
            table_id=os.getenv("BIGQUERY_TABLE", "clickstream_events"),
        )
        if enable_bigquery
        else None
    )

    return DualSinkWriter(firestore_sink=firestore_sink, bigquery_sink=bigquery_sink)


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Visitors Kafka stream consumer (Firestore hot path + BigQuery cold path)."
    )
    parser.add_argument(
        "--max-runtime-seconds",
        type=float,
        default=None,
        help="Optional bounded runtime in seconds (e.g. 55 for Cloud Run Jobs). Omit to run continuously.",
    )
    parser.add_argument(
        "--idle-exit-seconds",
        type=float,
        default=None,
        help="Optional exit after N consecutive idle seconds with no messages.",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=int(os.getenv("CONSUMER_BATCH_SIZE", "25")),
        help="Maximum events per dual-sink write batch before committing offsets.",
    )
    parser.add_argument(
        "--flush-interval-seconds",
        type=float,
        default=float(os.getenv("CONSUMER_FLUSH_INTERVAL_SECONDS", "1.0")),
        help="Max seconds to hold buffered events before flushing to sinks.",
    )
    parser.add_argument(
        "--window-seconds",
        type=int,
        default=int(os.getenv("AGGREGATOR_WINDOW_SECONDS", "60")),
        help="Rolling telemetry aggregation window in seconds.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Consume and aggregate locally without writing to Firestore or BigQuery.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    topic = os.getenv("KAFKA_TOPIC", DEFAULT_TOPIC).strip() or DEFAULT_TOPIC

    kafka_consumer = build_kafka_consumer_from_env()
    aggregator = RollingWindowAggregator(topic=topic, window_seconds=args.window_seconds)
    sink_writer = build_sink_writer_from_env(dry_run=args.dry_run)

    processor = StreamProcessor(
        kafka_consumer=kafka_consumer,
        aggregator=aggregator,
        sink_writer=sink_writer,
        topic=topic,
        batch_size=args.batch_size,
        flush_interval_seconds=args.flush_interval_seconds,
    )

    def _handle_signal(signum: int, _frame: Any) -> None:
        logger.info("Received signal %d; finishing current batch and shutting down.", signum)
        processor.request_stop()

    signal.signal(signal.SIGINT, _handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_signal)

    processor.run(
        max_runtime_seconds=args.max_runtime_seconds,
        idle_exit_seconds=args.idle_exit_seconds,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
