"""Unit tests for the Cloud Run Gemini Portfolio Agent & Read-Only BigQuery Guardrails."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Iterable, Optional

import pytest
from fastapi.testclient import TestClient

from agent.main import create_app
from agent.sql_guardrails import (
    BigQueryTelemetryRunner,
    SQLValidationError,
    build_curated_metric_sql,
    validate_readonly_bigquery_sql,
)
from agent.tools import CLIENT_TOOL_NAMES, ServerToolDispatcher, load_profile_context


class FakeBigQueryJob:
    def __init__(self, rows: list[dict[str, Any]], total_bytes_billed: int = 10_485_760) -> None:
        self._rows = rows
        self.total_bytes_billed = total_bytes_billed

    def result(self, timeout: Optional[float] = None) -> Iterable[dict[str, Any]]:
        return self._rows


class FakeBigQueryClient:
    def __init__(self, rows: Optional[list[dict[str, Any]]] = None, bytes_billed: int = 10_485_760) -> None:
        self.rows = rows if rows is not None else []
        self.bytes_billed = bytes_billed
        self.executed_queries: list[dict[str, Any]] = []

    def query(self, query: str, job_config: Any = None) -> FakeBigQueryJob:
        self.executed_queries.append({"sql": query, "job_config": job_config})
        return FakeBigQueryJob(self.rows, total_bytes_billed=self.bytes_billed)


class FakeGeminiGateway:
    """Deterministic scripted Gemini generateContent double."""

    def __init__(self, scripted_responses: list[dict[str, Any]]) -> None:
        self._responses = list(scripted_responses)
        self.requests: list[dict[str, Any]] = []

    async def generate_content(self, payload: dict[str, Any]) -> dict[str, Any]:
        self.requests.append(payload)
        if not self._responses:
            return {"candidates": [{"content": {"role": "model", "parts": [{"text": "Done."}]}}]}
        return self._responses.pop(0)


# ---------------------------------------------------------------------------
# 1. Read-Only BigQuery SQL AST Guardrails
# ---------------------------------------------------------------------------


def test_sql_guardrails_accepts_valid_select_and_cte_and_enforces_limit():
    valid = """
    WITH recent AS (
      SELECT to_scene, session_id
      FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
      WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)
    )
    SELECT to_scene, COUNT(*) AS events
    FROM recent
    GROUP BY to_scene
    ORDER BY events DESC
    """
    normalized = validate_readonly_bigquery_sql(valid)
    assert "LIMIT 50" in normalized.upper()
    assert "clickstream_events" in normalized.lower()

    # Also allows short dataset.table qualification with explicit LIMIT <= 100
    short_sql = """
    SELECT to_scene, COUNT(*) AS c
    FROM portfolio_analytics.clickstream_events
    WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)
    GROUP BY to_scene
    LIMIT 10;
    """
    normalized_short = validate_readonly_bigquery_sql(short_sql)
    assert "LIMIT 10" in normalized_short.upper()


@pytest.mark.parametrize(
    "bad_sql,expected_fragment",
    [
        ("", "empty"),
        ("DROP TABLE `hyperspace-393119.portfolio_analytics.clickstream_events`", "SELECT"),
        (
            "DELETE FROM `hyperspace-393119.portfolio_analytics.clickstream_events` WHERE DATE(timestamp) >= CURRENT_DATE()",
            "SELECT",
        ),
        (
            "INSERT INTO `hyperspace-393119.portfolio_analytics.clickstream_events` (event_id) VALUES ('1')",
            "SELECT",
        ),
        (
            "SELECT * FROM `hyperspace-393119.portfolio_analytics.clickstream_events` WHERE DATE(timestamp) >= CURRENT_DATE() LIMIT 5; DROP TABLE x",
            "multi-statement",
        ),
        (
            "SELECT * FROM `other-proj.secret.users` WHERE DATE(timestamp) >= CURRENT_DATE() LIMIT 5",
            "allowlisted",
        ),
        (
            "SELECT * FROM `hyperspace-393119.portfolio_analytics.INFORMATION_SCHEMA.TABLES` WHERE DATE(timestamp) >= CURRENT_DATE() LIMIT 5",
            "INFORMATION_SCHEMA",
        ),
        (
            "SELECT to_scene, COUNT(*) FROM `hyperspace-393119.portfolio_analytics.clickstream_events` GROUP BY to_scene LIMIT 10",
            "Partition-pruning",
        ),
        (
            "SELECT to_scene FROM `hyperspace-393119.portfolio_analytics.clickstream_events` WHERE DATE(timestamp) >= CURRENT_DATE() LIMIT 500",
            "LIMIT must be between 1 and 100",
        ),
    ],
)
def test_sql_guardrails_blocks_unsafe_or_unbounded_queries(bad_sql: str, expected_fragment: str):
    with pytest.raises(SQLValidationError) as exc_info:
        validate_readonly_bigquery_sql(bad_sql)
    assert expected_fragment.lower() in str(exc_info.value).lower()


def test_curated_metrics_build_valid_partitioned_sql_and_cap_bounds():
    for metric in ("summary", "top_scenes", "transitions", "daily_trend", "real_vs_synthetic"):
        sql = build_curated_metric_sql(metric, days=999, include_synthetic=False, limit=999)
        assert "clickstream_events" in sql
        assert "DATE(timestamp)" in sql
        assert "INTERVAL 90 DAY" in sql

    with pytest.raises(SQLValidationError):
        build_curated_metric_sql("drop_everything")


def test_bigquery_runner_applies_max_bytes_billed_and_serializes_rows():
    fake_bq = FakeBigQueryClient(
        rows=[
            {
                "total_events": 142,
                "unique_sessions": 28,
                "latest_event_utc": datetime(2026, 12, 4, 21, 0, tzinfo=timezone.utc),
            }
        ],
        bytes_billed=12_582_912,
    )
    runner = BigQueryTelemetryRunner(client=fake_bq, max_bytes_billed=50 * 1024 * 1024)
    res = runner.run_curated_metric("summary", days=7)

    assert res.ok is True
    assert res.row_count == 1
    assert res.rows[0]["total_events"] == 142
    assert res.rows[0]["latest_event_utc"] == "2026-12-04T21:00:00+00:00"
    assert res.bytes_billed == 12_582_912
    assert len(fake_bq.executed_queries) == 1

    cfg = fake_bq.executed_queries[0]["job_config"]
    max_billed = cfg["maximum_bytes_billed"] if isinstance(cfg, dict) else cfg.maximum_bytes_billed
    assert max_billed == 50 * 1024 * 1024


# ---------------------------------------------------------------------------
# 2. Grounded Profile Context Tool
# ---------------------------------------------------------------------------


def test_profile_context_is_grounded_and_handles_sections():
    ctx = load_profile_context()
    assert ctx["person"]["name"] == "Jordan Bunger"
    assert any("Highmark Health" in e["organization"] for e in ctx["experience"])
    assert "Seattle" in ctx["person"]["locations"]

    dispatcher = ServerToolDispatcher(bq_runner=BigQueryTelemetryRunner(client=None))
    ok_res = dispatcher.execute("get_profile_context", {"section": "stack"})
    assert ok_res.response_payload["ok"] is True
    assert "stack" in ok_res.response_payload["data"]
    assert ok_res.trace["tool"] == "get_profile_context"

    bad_res = dispatcher.execute("get_profile_context", {"section": "nonexistent"})
    assert bad_res.response_payload["ok"] is False


# ---------------------------------------------------------------------------
# 3. FastAPI /health, /chat Multi-Step Function Calling, CORS & Rate Limiting
# ---------------------------------------------------------------------------


def test_agent_health_returns_200_without_secrets():
    app = create_app(
        gemini_gateway=None,
        bq_runner=BigQueryTelemetryRunner(client=None),
        use_env_gateway=False,
    )
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["service"] == "portfolio-agent"
        assert body["gemini_configured"] is False
        assert body["bigquery_configured"] is False
        assert body["max_bytes_billed"] == 50 * 1024 * 1024

        # /chat cleanly reports 503 when GEMINI_API_KEY is unset
        chat_resp = client.post("/chat", json={"prompt": "Summarize traffic"})
        assert chat_resp.status_code == 503


def test_chat_executes_bigquery_tool_loop_and_returns_sql_trace_and_client_actions():
    fake_bq = FakeBigQueryClient(
        rows=[
            {
                "total_events": 84,
                "unique_sessions": 19,
                "real_events": 60,
                "synthetic_events": 24,
                "distinct_scenes": 4,
            }
        ],
        bytes_billed=10_485_760,
    )
    fake_gemini = FakeGeminiGateway(
        [
            # Round 1: Gemini requests curated BigQuery telemetry stats + 3D navigation
            {
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [
                                {
                                    "functionCall": {
                                        "name": "query_bigquery_stats",
                                        "args": {"metric": "summary", "days": 7},
                                    }
                                },
                                {
                                    "functionCall": {
                                        "name": "navigate",
                                        "args": {"canonicalQuery": "?scene=visitors"},
                                    }
                                },
                            ],
                        }
                    }
                ]
            },
            # Round 2: Gemini synthesizes final grounded answer from BigQuery rows
            {
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [
                                {
                                    "text": "Over the last 7 days BigQuery recorded 84 events across 19 unique sessions (60 real, 24 synthetic). Flying you to the Visitors constellation now."
                                }
                            ],
                        }
                    }
                ]
            },
        ]
    )

    app = create_app(
        gemini_gateway=fake_gemini,
        bq_runner=BigQueryTelemetryRunner(client=fake_bq),
        model_name="gemini-2.5-flash",
    )

    with TestClient(app) as client:
        resp = client.post(
            "/chat",
            json={
                "prompt": "Summarize live BigQuery traffic and fly to Visitors",
                "current_scene": "Home",
                "history": [
                    {"role": "user", "text": "Hi"},
                    {"role": "model", "text": "Hello! Ask me about Jordan's work or telemetry."},
                ],
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is True
        assert "84 events" in body["answer"]
        assert body["model"] == "gemini-2.5-flash"
        assert body["latency_ms"] >= 0

        # Client navigation intent matches navigatorTools.js contract
        assert body["client_actions"] == [
            {"name": "navigate", "args": {"canonicalQuery": "?scene=visitors"}}
        ]
        assert body["client_actions"][0]["name"] in CLIENT_TOOL_NAMES

        # Server SQL transparency trace present with executed SQL + bytes billed
        bq_traces = [t for t in body["tool_traces"] if t["tool"] == "query_bigquery_stats"]
        assert len(bq_traces) == 1
        assert bq_traces[0]["ok"] is True
        assert bq_traces[0]["row_count"] == 1
        assert bq_traces[0]["bytes_billed"] == 10_485_760
        assert "SELECT" in (bq_traces[0]["sql"] or "").upper()
        assert "clickstream_events" in (bq_traces[0]["sql"] or "").lower()

        # Verify Gemini received 2 requests, thinkingBudget=0, and round 2 included functionResponse for both calls
        assert len(fake_gemini.requests) == 2
        assert fake_gemini.requests[0]["generationConfig"]["thinkingConfig"] == {"thinkingBudget": 0}
        round2_contents = fake_gemini.requests[1]["contents"]
        fn_resp_names = [
            p["functionResponse"]["name"]
            for p in round2_contents[-1]["parts"]
            if "functionResponse" in p
        ]
        assert "query_bigquery_stats" in fn_resp_names
        assert "navigate" in fn_resp_names


def test_agent_chat_injects_active_locale_system_instruction():
    fake_gemini = FakeGeminiGateway(
        [
            {
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [{"text": "Jordan のデータ＆AIスタックをご案内します。"}],
                        }
                    }
                ]
            }
        ]
    )
    app = create_app(
        gemini_gateway=fake_gemini,
        bq_runner=BigQueryTelemetryRunner(client=None),
    )
    with TestClient(app) as client:
        resp = client.post(
            "/chat",
            json={
                "prompt": "Jordanの技術スタックを教えて",
                "current_scene": "Home",
                "locale": "ja",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is True
        assert len(fake_gemini.requests) == 1
        sys_text = fake_gemini.requests[0]["systemInstruction"]["parts"][0]["text"]
        assert "ACTIVE LOCALE" in sys_text
        assert "Japanese" in sys_text


def test_agent_cors_locks_to_portfolio_and_localhost():
    app = create_app(
        gemini_gateway=FakeGeminiGateway([]),
        bq_runner=BigQueryTelemetryRunner(client=None),
    )
    with TestClient(app) as client:
        for origin in ("https://jordanbunger.info", "http://localhost:5173"):
            allowed = client.options(
                "/chat",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                },
            )
            assert allowed.headers.get("access-control-allow-origin") == origin

        blocked = client.options(
            "/chat",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert blocked.headers.get("access-control-allow-origin") is None


def test_agent_rate_limit_enforces_per_ip_slowapi_quota():
    # Use a tight 3/minute limit in test to verify per-IP slowapi enforcement quickly
    scripted = [
        {"candidates": [{"content": {"role": "model", "parts": [{"text": f"Reply {i}"}]}}]}
        for i in range(6)
    ]
    app = create_app(
        gemini_gateway=FakeGeminiGateway(scripted),
        bq_runner=BigQueryTelemetryRunner(client=None),
        rate_limit="3/minute",
    )
    with TestClient(app) as client:
        for _ in range(3):
            ok_resp = client.post(
                "/chat",
                json={"prompt": "Hello"},
                headers={"X-Forwarded-For": "203.0.113.42"},
            )
            assert ok_resp.status_code == 200

        # 4th request from same IP hits 429
        limited = client.post(
            "/chat",
            json={"prompt": "Hello again"},
            headers={"X-Forwarded-For": "203.0.113.42"},
        )
        assert limited.status_code == 429

        # Different client IP still succeeds
        other_ip = client.post(
            "/chat",
            json={"prompt": "Hello from another IP"},
            headers={"X-Forwarded-For": "198.51.100.77"},
        )
        assert other_ip.status_code == 200


def test_agent_global_daily_budget_cap_blocks_across_all_ips():
    scripted = [
        {"candidates": [{"content": {"role": "model", "parts": [{"text": f"Reply {i}"}]}}]}
        for i in range(4)
    ]
    app = create_app(
        gemini_gateway=FakeGeminiGateway(scripted),
        bq_runner=BigQueryTelemetryRunner(client=None),
        rate_limit="15/minute",
        global_daily_limit="2/day",
    )
    with TestClient(app) as client:
        for idx, ip in enumerate(("203.0.113.10", "203.0.113.11")):
            resp = client.post(
                "/chat",
                json={"prompt": f"Prompt {idx}"},
                headers={"X-Forwarded-For": ip},
            )
            assert resp.status_code == 200

        # 3rd request hits global daily cap even from a brand-new IP
        capped = client.post(
            "/chat",
            json={"prompt": "Prompt 3"},
            headers={"X-Forwarded-For": "198.51.100.99"},
        )
        assert capped.status_code == 429
