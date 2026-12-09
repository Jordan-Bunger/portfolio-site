"""Read-only BigQuery SQL AST guardrails and safe telemetry query runner.

Enforces defense-in-depth cost and safety guarantees against
`hyperspace-393119.portfolio_analytics.clickstream_events`:
  - Single-statement SELECT / CTE / UNION queries only (via sqlglot BigQuery AST)
  - Zero DDL/DML or external query calls
  - Strict table allowlist (clickstream_events + query-local CTEs only)
  - Mandatory partition-pruning predicate referencing `timestamp` in WHERE
  - Row limit capped at <= 100 (auto-applies LIMIT 50 when omitted)
  - Hard BigQuery `maximum_bytes_billed` cap (default 50 MB) to stay $0/mo
"""

from __future__ import annotations

import logging
import os
import textwrap
import time
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Iterable, Optional, Protocol

import sqlglot
from sqlglot import exp

logger = logging.getLogger("portfolio.agent.sql")

DEFAULT_PROJECT_ID = "hyperspace-393119"
DEFAULT_DATASET = "portfolio_analytics"
DEFAULT_TABLE = "clickstream_events"
DEFAULT_MAX_BYTES_BILLED = 50 * 1024 * 1024  # 50 MB hard cap ($0/mo free tier)
DEFAULT_ROW_LIMIT = 50
MAX_ROW_LIMIT = 100
MAX_SQL_LENGTH = 4000

CURATED_METRICS = (
    "summary",
    "top_scenes",
    "top_sub_routes",
    "transitions",
    "daily_trend",
    "real_vs_synthetic",
)

FORBIDDEN_NODE_TYPES: tuple[type[exp.Expression], ...] = tuple(
    node_cls
    for node_cls in (
        getattr(exp, "Insert", None),
        getattr(exp, "Update", None),
        getattr(exp, "Delete", None),
        getattr(exp, "Merge", None),
        getattr(exp, "Create", None),
        getattr(exp, "Drop", None),
        getattr(exp, "Alter", None),
        getattr(exp, "TruncateTable", None),
        getattr(exp, "Command", None),
        getattr(exp, "Transaction", None),
        getattr(exp, "Commit", None),
        getattr(exp, "Rollback", None),
        getattr(exp, "Grant", None),
        getattr(exp, "Revoke", None),
        getattr(exp, "Set", None),
        getattr(exp, "Into", None),
        getattr(exp, "LoadData", None),
        getattr(exp, "Copy", None),
        getattr(exp, "Export", None),
        getattr(exp, "Execute", None),
    )
    if node_cls is not None
)

FORBIDDEN_FUNCTION_PREFIXES = ("external_query", "ml.", "ai.", "net.")


class SQLValidationError(ValueError):
    """Raised when a SQL query violates read-only or cost guardrails."""


def _normalize_ident(value: Optional[str]) -> str:
    return (value or "").strip().strip("`").lower()


def _extract_limit_value(limit_node: exp.Limit) -> int:
    limit_expr = limit_node.expression
    if isinstance(limit_expr, exp.Literal) and limit_expr.is_int:
        return int(limit_expr.this)
    raise SQLValidationError("LIMIT must be a positive integer literal (<= 100).")


def validate_readonly_bigquery_sql(
    sql: str,
    *,
    project_id: str = DEFAULT_PROJECT_ID,
    dataset: str = DEFAULT_DATASET,
    table: str = DEFAULT_TABLE,
    max_limit: int = MAX_ROW_LIMIT,
    default_limit: int = DEFAULT_ROW_LIMIT,
) -> str:
    """Validate and normalize a read-only BigQuery Standard SQL query.

    Returns the canonical BigQuery Standard SQL string (with LIMIT enforced) or
    raises ``SQLValidationError`` if any safety or cost rule is violated.
    """
    raw = (sql or "").strip()
    if not raw:
        raise SQLValidationError("SQL query cannot be empty.")
    if len(raw) > MAX_SQL_LENGTH:
        raise SQLValidationError(f"SQL query exceeds max length of {MAX_SQL_LENGTH} characters.")

    # Strip a single trailing semicolon; multiple statements are rejected below.
    cleaned = raw.rstrip(";").strip()
    if not cleaned:
        raise SQLValidationError("SQL query cannot be empty.")

    try:
        statements = sqlglot.parse(cleaned, read="bigquery")
    except Exception as exc:
        raise SQLValidationError(f"Invalid BigQuery SQL syntax: {exc}") from exc

    statements = [s for s in statements if s is not None]
    if len(statements) != 1:
        raise SQLValidationError("Exactly one SELECT statement is allowed (multi-statement SQL blocked).")

    stmt = statements[0]
    if not isinstance(stmt, (exp.Select, exp.Union)):
        raise SQLValidationError(
            f"Only read-only SELECT queries (optionally with CTEs/UNION) are permitted; got {type(stmt).__name__}."
        )

    allowed_project = _normalize_ident(project_id)
    allowed_dataset = _normalize_ident(dataset)
    allowed_table = _normalize_ident(table)

    # Collect query-local CTE names so references to CTEs pass table allowlisting.
    cte_names: set[str] = set()
    for cte in stmt.find_all(exp.CTE):
        alias_name = _normalize_ident(cte.alias_or_name)
        if alias_name:
            cte_names.add(alias_name)

    has_allowed_base_table = False

    for node in stmt.walk():
        if isinstance(node, FORBIDDEN_NODE_TYPES):
            raise SQLValidationError(f"Forbidden SQL operation detected: {type(node).__name__}.")

        if isinstance(node, exp.Anonymous):
            fn_name = _normalize_ident(node.name)
            if any(fn_name.startswith(prefix) for prefix in FORBIDDEN_FUNCTION_PREFIXES):
                raise SQLValidationError(f"Function '{node.name}' is not permitted.")

        if isinstance(node, exp.Table):
            catalog = _normalize_ident(node.catalog)
            db = _normalize_ident(node.db)
            name = _normalize_ident(node.name)

            # Skip empty placeholder tables (e.g. UNNEST)
            if not name and not db and not catalog:
                continue

            if "information_schema" in name or "information_schema" in db:
                raise SQLValidationError("INFORMATION_SCHEMA queries are not permitted.")

            # Query-local CTE reference (unqualified)
            if not catalog and not db and name in cte_names:
                continue

            # Must match either `project.dataset.table` or `dataset.table`
            matches_full = catalog == allowed_project and db == allowed_dataset and name == allowed_table
            matches_short = catalog == "" and db == allowed_dataset and name == allowed_table
            if not (matches_full or matches_short):
                fq = ".".join(part for part in (catalog, db, name) if part)
                raise SQLValidationError(
                    f"Table '{fq}' is not allowlisted. Only `{project_id}.{dataset}.{table}` may be queried."
                )
            has_allowed_base_table = True

    if not has_allowed_base_table:
        raise SQLValidationError(
            f"Query must read from allowlisted table `{project_id}.{dataset}.{table}`."
        )

    # Mandatory partition-pruning check: at least one WHERE clause must filter on `timestamp`
    has_timestamp_filter = False
    for where_clause in stmt.find_all(exp.Where):
        for col in where_clause.find_all(exp.Column):
            if _normalize_ident(col.name) == "timestamp":
                has_timestamp_filter = True
                break
        if has_timestamp_filter:
            break

    if not has_timestamp_filter:
        raise SQLValidationError(
            "Partition-pruning guardrail: query must include a WHERE filter on `timestamp` "
            "(e.g. `WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)`)."
        )

    # Enforce outer row limit <= max_limit (auto-inject default_limit if omitted)
    limit_node = stmt.args.get("limit")
    if limit_node is None:
        return f"{cleaned}\nLIMIT {default_limit}"

    limit_val = _extract_limit_value(limit_node)
    if limit_val <= 0 or limit_val > max_limit:
        raise SQLValidationError(f"LIMIT must be between 1 and {max_limit} (got {limit_val}).")

    return cleaned


def build_curated_metric_sql(
    metric: str = "summary",
    *,
    days: int = 7,
    include_synthetic: bool = True,
    limit: int = 25,
    project_id: str = DEFAULT_PROJECT_ID,
    dataset: str = DEFAULT_DATASET,
    table: str = DEFAULT_TABLE,
) -> str:
    """Build a parameterized, partition-pruned Standard SQL query for a curated metric."""
    clean_metric = (metric or "summary").strip().lower()
    if clean_metric not in CURATED_METRICS:
        raise SQLValidationError(
            f"Unknown metric '{metric}'. Choose one of: {', '.join(CURATED_METRICS)}."
        )

    bounded_days = max(1, min(int(days), 90))
    bounded_limit = max(1, min(int(limit), MAX_ROW_LIMIT))
    fq_table = f"`{project_id}.{dataset}.{table}`"
    synth_clause = "" if include_synthetic else "\n  AND is_synthetic = FALSE"

    if clean_metric == "summary":
        raw_sql = f"""
        SELECT
          COUNT(*) AS total_events,
          COUNT(DISTINCT session_id) AS unique_sessions,
          COUNTIF(NOT is_synthetic) AS real_events,
          COUNTIF(is_synthetic) AS synthetic_events,
          COUNT(DISTINCT to_scene) AS distinct_scenes,
          MIN(timestamp) AS first_event_utc,
          MAX(timestamp) AS latest_event_utc
        FROM {fq_table}
        WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL {bounded_days} DAY){synth_clause}
        LIMIT 1
        """
    elif clean_metric == "top_scenes":
        raw_sql = f"""
        SELECT
          to_scene,
          COUNT(*) AS total_events,
          COUNT(DISTINCT session_id) AS unique_sessions,
          COUNTIF(event_type = 'scene_enter') AS scene_enters,
          COUNTIF(event_type = 'mesh_hover') AS mesh_hovers,
          COUNTIF(NOT is_synthetic) AS real_events
        FROM {fq_table}
        WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL {bounded_days} DAY){synth_clause}
        GROUP BY to_scene
        ORDER BY total_events DESC
        LIMIT {bounded_limit}
        """
    elif clean_metric == "top_sub_routes":
        raw_sql = f"""
        SELECT
          to_scene,
          COALESCE(sub_route, to_scene) AS sub_route,
          COUNT(*) AS total_events,
          COUNT(DISTINCT session_id) AS unique_sessions
        FROM {fq_table}
        WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL {bounded_days} DAY){synth_clause}
        GROUP BY to_scene, sub_route
        ORDER BY total_events DESC
        LIMIT {bounded_limit}
        """
    elif clean_metric == "transitions":
        raw_sql = f"""
        SELECT
          COALESCE(from_scene, 'ENTRY') AS from_scene,
          to_scene,
          COUNT(*) AS transitions,
          COUNT(DISTINCT session_id) AS unique_sessions
        FROM {fq_table}
        WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL {bounded_days} DAY)
          AND event_type = 'scene_enter'{synth_clause}
        GROUP BY from_scene, to_scene
        ORDER BY transitions DESC
        LIMIT {bounded_limit}
        """
    elif clean_metric == "daily_trend":
        raw_sql = f"""
        SELECT
          DATE(timestamp) AS event_date,
          COUNT(*) AS total_events,
          COUNT(DISTINCT session_id) AS unique_sessions,
          COUNTIF(NOT is_synthetic) AS real_events,
          COUNTIF(is_synthetic) AS synthetic_events
        FROM {fq_table}
        WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL {bounded_days} DAY){synth_clause}
        GROUP BY event_date
        ORDER BY event_date DESC
        LIMIT {bounded_limit}
        """
    else:  # real_vs_synthetic
        raw_sql = f"""
        SELECT
          is_synthetic,
          event_type,
          COUNT(*) AS total_events,
          COUNT(DISTINCT session_id) AS unique_sessions
        FROM {fq_table}
        WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL {bounded_days} DAY)
        GROUP BY is_synthetic, event_type
        ORDER BY total_events DESC
        LIMIT {bounded_limit}
        """

    return validate_readonly_bigquery_sql(
        textwrap.dedent(raw_sql).strip(),
        project_id=project_id,
        dataset=dataset,
        table=table,
    )


def _json_safe(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    if isinstance(value, list):
        return [_json_safe(v) for v in value]
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    return value


class BigQueryJobLike(Protocol):
    total_bytes_billed: Optional[int]

    def result(self, timeout: Optional[float] = None) -> Iterable[Any]: ...


class BigQueryClientLike(Protocol):
    def query(self, query: str, job_config: Any = None) -> BigQueryJobLike: ...


@dataclass
class QueryExecutionResult:
    ok: bool
    sql: str
    rows: list[dict[str, Any]] = field(default_factory=list)
    row_count: int = 0
    bytes_billed: Optional[int] = None
    latency_ms: int = 0
    summary: str = ""
    error: Optional[str] = None


class BigQueryTelemetryRunner:
    """Executes validated read-only BigQuery SQL with a hard maximum_bytes_billed cap."""

    def __init__(
        self,
        *,
        client: Optional[BigQueryClientLike] = None,
        project_id: Optional[str] = None,
        dataset: Optional[str] = None,
        table: Optional[str] = None,
        max_bytes_billed: Optional[int] = None,
        timeout_seconds: float = 12.0,
    ) -> None:
        self.project_id = (project_id or os.getenv("GCP_PROJECT_ID") or DEFAULT_PROJECT_ID).strip()
        self.dataset = (dataset or os.getenv("BQ_DATASET") or DEFAULT_DATASET).strip()
        self.table = (table or os.getenv("BQ_TABLE") or DEFAULT_TABLE).strip()
        self.max_bytes_billed = int(
            max_bytes_billed
            if max_bytes_billed is not None
            else os.getenv("BQ_MAX_BYTES_BILLED", str(DEFAULT_MAX_BYTES_BILLED))
        )
        self.timeout_seconds = timeout_seconds
        self._client = client

    @property
    def is_configured(self) -> bool:
        return self._client is not None

    def run_validated_sql(self, sql: str) -> QueryExecutionResult:
        started = time.perf_counter()
        try:
            validated_sql = validate_readonly_bigquery_sql(
                sql,
                project_id=self.project_id,
                dataset=self.dataset,
                table=self.table,
            )
        except SQLValidationError as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            return QueryExecutionResult(
                ok=False,
                sql=(sql or "").strip(),
                latency_ms=elapsed,
                summary=f"SQL guardrail blocked query: {exc}",
                error=str(exc),
            )

        if self._client is None:
            elapsed = int((time.perf_counter() - started) * 1000)
            return QueryExecutionResult(
                ok=False,
                sql=validated_sql,
                latency_ms=elapsed,
                summary="BigQuery client is not configured in this environment.",
                error="BigQuery client is not configured.",
            )

        try:
            job_config = self._build_job_config()
            job = self._client.query(validated_sql, job_config=job_config)
            raw_rows = job.result(timeout=self.timeout_seconds)
            rows: list[dict[str, Any]] = []
            for idx, row in enumerate(raw_rows):
                if idx >= MAX_ROW_LIMIT:
                    break
                if isinstance(row, dict):
                    rows.append({str(k): _json_safe(v) for k, v in row.items()})
                else:
                    rows.append({str(k): _json_safe(v) for k, v in dict(row.items()).items()})

            bytes_billed = getattr(job, "total_bytes_billed", None)
            elapsed = int((time.perf_counter() - started) * 1000)
            billed_str = (
                f", {bytes_billed / (1024 * 1024):.2f} MB billed"
                if isinstance(bytes_billed, (int, float))
                else ""
            )
            return QueryExecutionResult(
                ok=True,
                sql=validated_sql,
                rows=rows,
                row_count=len(rows),
                bytes_billed=int(bytes_billed) if isinstance(bytes_billed, (int, float)) else None,
                latency_ms=elapsed,
                summary=f"Returned {len(rows)} row(s) in {elapsed}ms{billed_str}.",
            )
        except Exception as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            logger.warning("BigQuery query failed: %s", exc)
            return QueryExecutionResult(
                ok=False,
                sql=validated_sql,
                latency_ms=elapsed,
                summary=f"BigQuery execution error: {exc}",
                error=str(exc),
            )

    def run_curated_metric(
        self,
        metric: str = "summary",
        *,
        days: int = 7,
        include_synthetic: bool = True,
        limit: int = 25,
    ) -> QueryExecutionResult:
        started = time.perf_counter()
        try:
            sql = build_curated_metric_sql(
                metric,
                days=days,
                include_synthetic=include_synthetic,
                limit=limit,
                project_id=self.project_id,
                dataset=self.dataset,
                table=self.table,
            )
        except SQLValidationError as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            return QueryExecutionResult(
                ok=False,
                sql="",
                latency_ms=elapsed,
                summary=f"Invalid metric parameters: {exc}",
                error=str(exc),
            )
        return self.run_validated_sql(sql)

    def _build_job_config(self) -> Any:
        try:
            from google.cloud import bigquery

            return bigquery.QueryJobConfig(
                use_legacy_sql=False,
                maximum_bytes_billed=self.max_bytes_billed,
            )
        except Exception:
            # Fallback lightweight config object when running with mocked clients
            return {
                "use_legacy_sql": False,
                "maximum_bytes_billed": self.max_bytes_billed,
            }


def build_bigquery_runner_from_env() -> BigQueryTelemetryRunner:
    """Instantiate a keyless ADC BigQuery client when available; otherwise health-only runner."""
    project_id = os.getenv("GCP_PROJECT_ID", DEFAULT_PROJECT_ID).strip() or DEFAULT_PROJECT_ID
    dataset = os.getenv("BQ_DATASET", DEFAULT_DATASET).strip() or DEFAULT_DATASET
    table = os.getenv("BQ_TABLE", DEFAULT_TABLE).strip() or DEFAULT_TABLE
    max_bytes = int(os.getenv("BQ_MAX_BYTES_BILLED", str(DEFAULT_MAX_BYTES_BILLED)))

    if os.getenv("AGENT_DISABLE_BIGQUERY", "").strip().lower() in {"1", "true", "yes"}:
        return BigQueryTelemetryRunner(
            client=None,
            project_id=project_id,
            dataset=dataset,
            table=table,
            max_bytes_billed=max_bytes,
        )

    try:
        from google.cloud import bigquery

        client = bigquery.Client(project=project_id)
        logger.info("Initialized BigQuery read-only client for %s.%s.%s", project_id, dataset, table)
        return BigQueryTelemetryRunner(
            client=client,
            project_id=project_id,
            dataset=dataset,
            table=table,
            max_bytes_billed=max_bytes,
        )
    except Exception as exc:
        logger.warning(
            "BigQuery ADC client unavailable (%s). Telemetry SQL tools will report unconfigured until GCP ADC is active.",
            exc,
        )
        return BigQueryTelemetryRunner(
            client=None,
            project_id=project_id,
            dataset=dataset,
            table=table,
            max_bytes_billed=max_bytes,
        )
