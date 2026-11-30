"""Standalone synthetic clickstream load generator for live demos.

Sends periodic `is_synthetic: true` ClickstreamEvent payloads along the
portfolio hub-and-spoke topology (`Home <-> About | Contact | Visitors`)
either to the FastAPI producer (`--mode http`) or directly to Confluent
Cloud Kafka (`--mode kafka`).
"""

from __future__ import annotations

import argparse
import json
import os
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from uuid import UUID, uuid4

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from shared.schema import ClickstreamEvent, SceneName  # noqa: E402

CHILD_SCENES: tuple[SceneName, ...] = ("About", "Contact", "Visitors")


def pick_next_scene(current_scene: SceneName) -> SceneName:
    """Follow the hub-and-spoke portfolio topology centered on Home."""
    if current_scene == "Home":
        return random.choice(CHILD_SCENES)
    return "Home"


class SyntheticFleet:
    """Maintains a bounded pool of synthetic anonymized UUID visitor sessions."""

    def __init__(self, initial_size: int = 8, min_size: int = 6, max_size: int = 12) -> None:
        self.min_size = min_size
        self.max_size = max_size
        self.sessions: dict[UUID, SceneName] = {}
        starter_scenes: list[SceneName] = ["Home", "About", "Contact", "Visitors"]
        for i in range(initial_size):
            self.sessions[uuid4()] = starter_scenes[i % len(starter_scenes)]

    def next_event(self) -> ClickstreamEvent:
        roll = random.random()
        if roll < 0.08 and len(self.sessions) < self.max_size:
            new_id = uuid4()
            self.sessions[new_id] = "Home"
            return ClickstreamEvent(
                session_id=new_id,
                from_scene=None,
                to_scene="Home",
                event_type="scene_enter",
                timestamp=datetime.now(timezone.utc),
                is_synthetic=True,
            )

        if roll > 0.93 and len(self.sessions) > self.min_size:
            victim = random.choice(list(self.sessions.keys()))
            del self.sessions[victim]

        session_id = random.choice(list(self.sessions.keys()))
        from_scene = self.sessions[session_id]
        to_scene = pick_next_scene(from_scene)
        self.sessions[session_id] = to_scene

        return ClickstreamEvent(
            session_id=session_id,
            from_scene=from_scene,
            to_scene=to_scene,
            event_type="scene_enter",
            timestamp=datetime.now(timezone.utc),
            is_synthetic=True,
        )


def send_http(endpoint: str, event: ClickstreamEvent, timeout: float = 5.0) -> dict:
    url = endpoint.rstrip("/") + "/events"
    req = urllib.request.Request(
        url,
        data=event.to_kafka_value(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_kafka_producer():
    from dotenv import load_dotenv
    from confluent_kafka import Producer

    load_dotenv(_BACKEND_ROOT / "producer" / ".env")
    load_dotenv(_BACKEND_ROOT / ".env")

    bootstrap = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "").strip()
    api_key = os.getenv("KAFKA_API_KEY", "").strip()
    api_secret = os.getenv("KAFKA_API_SECRET", "").strip()
    if not (bootstrap and api_key and api_secret):
        raise RuntimeError(
            "KAFKA_BOOTSTRAP_SERVERS, KAFKA_API_KEY, and KAFKA_API_SECRET must be set for --mode kafka."
        )

    return Producer(
        {
            "bootstrap.servers": bootstrap,
            "security.protocol": os.getenv("KAFKA_SECURITY_PROTOCOL", "SASL_SSL"),
            "sasl.mechanisms": os.getenv("KAFKA_SASL_MECHANISM", "PLAIN"),
            "sasl.username": api_key,
            "sasl.password": api_secret,
            "client.id": "visitors-synthetic-load",
        }
    )


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Emit synthetic clickstream events for demo traffic.")
    parser.add_argument(
        "--mode",
        choices=("http", "kafka"),
        default="http",
        help="Target transport: FastAPI producer HTTP endpoint or direct Kafka topic.",
    )
    parser.add_argument(
        "--producer-url",
        default=os.getenv("PRODUCER_API_URL", "http://localhost:8000"),
        help="Base URL of FastAPI producer (used with --mode http).",
    )
    parser.add_argument(
        "--topic",
        default=os.getenv("KAFKA_TOPIC", "portfolio-clickstream"),
        help="Kafka topic name (used with --mode kafka).",
    )
    parser.add_argument("--sessions", type=int, default=8, help="Initial synthetic session pool size.")
    parser.add_argument("--interval-min", type=float, default=1.0, help="Min seconds between events.")
    parser.add_argument("--interval-max", type=float, default=2.5, help="Max seconds between events.")
    parser.add_argument("--count", type=int, default=0, help="Stop after N events (0 = run until Ctrl+C).")
    parser.add_argument("--duration", type=float, default=0.0, help="Stop after N seconds (0 = unlimited).")
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    fleet = SyntheticFleet(initial_size=args.sessions)
    kafka_producer = build_kafka_producer() if args.mode == "kafka" else None

    start_time = time.monotonic()
    sent = 0
    print(
        f"[synthetic_load] Starting in mode={args.mode} "
        f"(sessions={args.sessions}, interval={args.interval_min}-{args.interval_max}s)"
    )

    try:
        while True:
            if args.count > 0 and sent >= args.count:
                break
            if args.duration > 0 and (time.monotonic() - start_time) >= args.duration:
                break

            event = fleet.next_event()
            if args.mode == "http":
                try:
                    result = send_http(args.producer_url, event)
                    print(
                        f"[http] #{sent + 1} {str(event.session_id)[:8]} "
                        f"{event.from_scene} -> {event.to_scene} "
                        f"(P{result.get('partition')}@{result.get('offset')})"
                    )
                except urllib.error.URLError as exc:
                    print(f"[http] ERROR sending event: {exc}", file=sys.stderr)
            else:
                assert kafka_producer is not None
                kafka_producer.produce(
                    topic=args.topic,
                    key=event.to_kafka_key(),
                    value=event.to_kafka_value(),
                )
                kafka_producer.flush(timeout=5.0)
                print(
                    f"[kafka] #{sent + 1} {str(event.session_id)[:8]} "
                    f"{event.from_scene} -> {event.to_scene} -> topic={args.topic}"
                )

            sent += 1
            if args.count > 0 and sent >= args.count:
                break
            time.sleep(random.uniform(args.interval_min, args.interval_max))
    except KeyboardInterrupt:
        print("\n[synthetic_load] Stopped by user.")
    finally:
        if kafka_producer is not None:
            kafka_producer.flush(timeout=5.0)

    print(f"[synthetic_load] Sent {sent} synthetic event(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
