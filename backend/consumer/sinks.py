"""Dual-sink writer for the Visitors stream consumer (Firestore hot path + BigQuery cold path)."""

from __future__ import annotations

import logging
from typing import Any, Protocol, Sequence

from consumer.aggregator import ConsumedRecord

logger = logging.getLogger("visitors.sinks")


class HotSink(Protocol):
    def write_batch(self, records: Sequence[ConsumedRecord], telemetry: dict[str, Any]) -> None: ...


class ColdSink(Protocol):
    def write_batch(self, records: Sequence[ConsumedRecord]) -> None: ...


class FirestoreSink:
    """Hot-path Firestore writer.

    1. Updates `visitors_telemetry/live` with the current rolling-window snapshot.
    2. Upserts recent events into `visitors_events/{partition}-{offset}` with an
       `expires_at` TTL field and prunes excess documents beyond `max_stored_events`
       to keep frontend reads small and predictable on the free tier.
    """

    def __init__(
        self,
        project_id: str | None = None,
        telemetry_collection: str = "visitors_telemetry",
        telemetry_doc_id: str = "live",
        events_collection: str = "visitors_events",
        event_ttl_seconds: int = 300,
        max_stored_events: int = 50,
        client: Any = None,
    ) -> None:
        if client is None:
            from google.cloud import firestore

            self._firestore_module = firestore
            self.client = firestore.Client(project=project_id or None)
        else:
            self._firestore_module = None
            self.client = client

        self.telemetry_collection = telemetry_collection
        self.telemetry_doc_id = telemetry_doc_id
        self.events_collection = events_collection
        self.event_ttl_seconds = event_ttl_seconds
        self.max_stored_events = max_stored_events

    def _server_timestamp(self) -> Any:
        if self._firestore_module is not None:
            return self._firestore_module.SERVER_TIMESTAMP
        return None

    def write_batch(self, records: Sequence[ConsumedRecord], telemetry: dict[str, Any]) -> None:
        batch = self.client.batch()

        telemetry_ref = self.client.collection(self.telemetry_collection).document(
            self.telemetry_doc_id
        )
        telemetry_payload = dict(telemetry)
        server_ts = self._server_timestamp()
        if server_ts is not None:
            telemetry_payload["updated_at"] = server_ts
        batch.set(telemetry_ref, telemetry_payload)

        events_col = self.client.collection(self.events_collection)
        for record in records:
            doc_ref = events_col.document(record.event_id)
            batch.set(doc_ref, record.to_firestore_event_doc(ttl_seconds=self.event_ttl_seconds))

        batch.commit()
        self._prune_old_events()

    def _prune_old_events(self) -> None:
        """Keep the `visitors_events` collection capped at `max_stored_events`."""
        if self.max_stored_events <= 0:
            return
        try:
            from google.cloud import firestore as fs_mod

            query = (
                self.client.collection(self.events_collection)
                .order_by("timestamp_ms", direction=fs_mod.Query.DESCENDING)
                .offset(self.max_stored_events)
                .limit(50)
            )
            stale_docs = list(query.stream())
            if not stale_docs:
                return
            delete_batch = self.client.batch()
            for doc in stale_docs:
                delete_batch.delete(doc.reference)
            delete_batch.commit()
            logger.debug("Pruned %d stale Firestore event doc(s).", len(stale_docs))
        except Exception as exc:
            # Pruning is best-effort because Firestore TTL policy also cleans up expired docs
            logger.warning("Best-effort Firestore event pruning skipped: %s", exc)


class BigQuerySink:
    """Cold-path BigQuery writer for `portfolio_analytics.clickstream_events`."""

    def __init__(
        self,
        project_id: str,
        dataset_id: str = "portfolio_analytics",
        table_id: str = "clickstream_events",
        client: Any = None,
    ) -> None:
        if client is None:
            from google.cloud import bigquery

            self.client = bigquery.Client(project=project_id or None)
        else:
            self.client = client

        self.table_fqn = f"{project_id}.{dataset_id}.{table_id}"

    def write_batch(self, records: Sequence[ConsumedRecord]) -> None:
        if not records:
            return
        rows = [
            record.event.to_bigquery_row(partition=record.partition, offset=record.offset)
            for record in records
        ]
        row_ids = [record.event_id for record in records]
        errors = self.client.insert_rows_json(self.table_fqn, rows, row_ids=row_ids)
        if errors:
            raise RuntimeError(f"BigQuery insert_rows_json failed for {self.table_fqn}: {errors}")


class DualSinkWriter:
    """Coordinates hot (Firestore) and cold (BigQuery) sink writes.

    Raises immediately if either enabled sink fails so the Kafka consumer
    does NOT commit offsets until both sinks persist the batch.
    """

    def __init__(
        self,
        firestore_sink: HotSink | None = None,
        bigquery_sink: ColdSink | None = None,
    ) -> None:
        self.firestore_sink = firestore_sink
        self.bigquery_sink = bigquery_sink

    def write(self, records: Sequence[ConsumedRecord], telemetry: dict[str, Any]) -> None:
        if self.firestore_sink is not None:
            self.firestore_sink.write_batch(records, telemetry)
        if self.bigquery_sink is not None and records:
            self.bigquery_sink.write_batch(records)
