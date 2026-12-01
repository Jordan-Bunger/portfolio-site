"""FastAPI Event Producer for the Visitors Clickstream Pipeline.

Validates incoming zero-PII clickstream payloads with Pydantic v2 and produces
keyed JSON messages (key = session_id) to Confluent Cloud Kafka.
"""

from __future__ import annotations

import logging
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional, Protocol

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

# Allow running from either `backend/` (`uvicorn producer.main:app`)
# or `backend/producer/` (`uvicorn main:app`).
_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from shared.schema import ClickstreamEvent  # noqa: E402

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv(_BACKEND_ROOT / ".env")

logger = logging.getLogger("visitors.producer")
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

ALLOWED_ORIGINS: list[str] = [
    "https://jordanbunger.info",
    "https://hyperspace-393119.web.app",
    "http://localhost:5173",
]

DEFAULT_TOPIC = "portfolio-clickstream"
EVENTS_RATE_LIMIT = "30/minute"


def get_client_ip(request: Request) -> str:
    """Resolve the real client IP behind Cloud Run's load balancer.

    Reads the first IP from ``X-Forwarded-For`` when present and non-empty,
    falling back to ``slowapi.util.get_remote_address``.
    """
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        first_ip = forwarded_for.split(",", 1)[0].strip()
        if first_ip:
            return first_ip
    return get_remote_address(request)


class KafkaProducerLike(Protocol):
    """Minimal protocol matching `confluent_kafka.Producer` for testability."""

    def produce(
        self,
        topic: str,
        value: bytes,
        key: bytes,
        on_delivery: Any = None,
    ) -> None: ...

    def poll(self, timeout: float = 0) -> int: ...

    def flush(self, timeout: float = -1) -> int: ...


def build_kafka_producer_from_env() -> Optional[KafkaProducerLike]:
    """Instantiate a Confluent Cloud `confluent_kafka.Producer` from env vars.

    Returns None when credentials are unset so local `/health` checks can run
    without live Confluent Cloud secrets.
    """
    bootstrap_servers = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "").strip()
    api_key = os.getenv("KAFKA_API_KEY", "").strip()
    api_secret = os.getenv("KAFKA_API_SECRET", "").strip()

    if not (bootstrap_servers and api_key and api_secret):
        logger.warning(
            "Kafka env vars (KAFKA_BOOTSTRAP_SERVERS, KAFKA_API_KEY, KAFKA_API_SECRET) "
            "are not all set. Producer running in health-only mode until configured."
        )
        return None

    from confluent_kafka import Producer

    config: dict[str, Any] = {
        "bootstrap.servers": bootstrap_servers,
        "security.protocol": os.getenv("KAFKA_SECURITY_PROTOCOL", "SASL_SSL"),
        "sasl.mechanisms": os.getenv("KAFKA_SASL_MECHANISM", "PLAIN"),
        "sasl.username": api_key,
        "sasl.password": api_secret,
        "client.id": os.getenv("KAFKA_CLIENT_ID", "visitors-fastapi-producer"),
        "acks": "all",
        "enable.idempotence": True,
        "linger.ms": 5,
    }
    logger.info("Initialized Confluent Kafka Producer for %s", bootstrap_servers)
    return Producer(config)


def create_app(kafka_producer: Optional[KafkaProducerLike] = None) -> FastAPI:
    """Create and configure the FastAPI producer application."""
    topic_name = os.getenv("KAFKA_TOPIC", DEFAULT_TOPIC).strip() or DEFAULT_TOPIC
    flush_timeout = float(os.getenv("PRODUCER_FLUSH_TIMEOUT_SEC", "5.0"))

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        if kafka_producer is not None:
            application.state.producer = kafka_producer
            application.state.owns_producer = False
        else:
            application.state.producer = build_kafka_producer_from_env()
            application.state.owns_producer = True

        try:
            yield
        finally:
            prod = getattr(application.state, "producer", None)
            if prod is not None and getattr(application.state, "owns_producer", False):
                logger.info("Flushing Kafka producer before shutdown...")
                prod.flush(timeout=flush_timeout)

    application = FastAPI(
        title="Visitors Clickstream Producer",
        version="2.0.0",
        description="Zero-PII clickstream ingestion API for jordanbunger.info -> Confluent Cloud Kafka.",
        lifespan=lifespan,
    )

    limiter = Limiter(key_func=get_client_ip)
    application.state.limiter = limiter
    application.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @application.get("/health", status_code=status.HTTP_200_OK)
    async def health() -> dict[str, Any]:
        producer_ready = getattr(application.state, "producer", None) is not None
        return {
            "status": "ok",
            "service": "visitors-producer",
            "topic": topic_name,
            "kafka_configured": producer_ready,
        }

    @application.post("/events", status_code=status.HTTP_202_ACCEPTED)
    @limiter.limit(EVENTS_RATE_LIMIT)
    async def ingest_event(request: Request, event: ClickstreamEvent) -> dict[str, Any]:
        producer: Optional[KafkaProducerLike] = getattr(application.state, "producer", None)
        if producer is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Kafka producer is not configured. Set KAFKA_BOOTSTRAP_SERVERS, KAFKA_API_KEY, and KAFKA_API_SECRET.",
            )

        delivery_result: dict[str, Any] = {}
        delivery_error: list[Any] = []

        def on_delivery(err: Any, msg: Any) -> None:
            if err is not None:
                delivery_error.append(err)
            elif msg is not None:
                delivery_result["topic"] = msg.topic()
                delivery_result["partition"] = msg.partition()
                delivery_result["offset"] = msg.offset()

        try:
            producer.produce(
                topic=topic_name,
                key=event.to_kafka_key(),
                value=event.to_kafka_value(),
                on_delivery=on_delivery,
            )
            producer.poll(0)
            remaining = producer.flush(timeout=flush_timeout)
        except Exception as exc:
            logger.exception("Failed to produce clickstream event")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Kafka publish failed: {exc}",
            ) from exc

        if delivery_error:
            logger.error("Kafka delivery error: %s", delivery_error[0])
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Kafka delivery failed: {delivery_error[0]}",
            )

        if remaining > 0:
            logger.error("Kafka flush timed out with %d message(s) still queued", remaining)
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Timed out waiting for Kafka broker acknowledgement.",
            )

        return {
            "status": "accepted",
            "topic": delivery_result.get("topic", topic_name),
            "partition": delivery_result.get("partition"),
            "offset": delivery_result.get("offset"),
            "session_id": str(event.session_id),
        }

    return application


app = create_app()
