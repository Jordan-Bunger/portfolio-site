"""Gemini function declarations and server-side tool dispatcher for the Portfolio Agent.

Combines:
  1. Server-side tools executed in Cloud Run:
     - query_bigquery_stats (curated read-only BigQuery clickstream metrics)
     - query_clickstream_sql (AST-validated read-only BigQuery Standard SQL)
     - get_profile_context (grounded JSON bio/stack/projects retrieval — zero hallucinations)
  2. Client-executable 3D navigation intents matching NAVIGATOR_TOOL_DECLARATIONS
     in src/services/navigatorTools.js.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

from agent.music_patch import STEER_SOUNDTRACK_TOOL_DECLARATION
from agent.sql_guardrails import (
    BigQueryTelemetryRunner,
    CURATED_METRICS,
    DEFAULT_DATASET,
    DEFAULT_PROJECT_ID,
    DEFAULT_TABLE,
)

PROFILE_CONTEXT_PATH = Path(__file__).resolve().parent / "profile_context.json"

SERVER_TOOL_NAMES: frozenset[str] = frozenset(
    {
        "query_bigquery_stats",
        "query_clickstream_sql",
        "get_profile_context",
    }
)

CLIENT_TOOL_NAMES: frozenset[str] = frozenset(
    {
        "navigate",
        "run_boolean_sieve",
        "compute_invariants",
        "configure_audio",
        "configure_random_mode",
        "start_guided_tour",
        "hunt_counterexample",
        "steer_soundtrack",
        "set_aesthetic",
        "set_spacetime",
        "set_locale",
        "open_structure",
        "open_data_ai_topic",
        "jump_about_stop",
        "open_achievements",
        "start_tutor_quiz",
    }
)


def load_profile_context(path: Path = PROFILE_CONTEXT_PATH) -> dict[str, Any]:
    """Load the grounded JSON portfolio bio & architecture document."""
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def build_tool_declarations(
    *,
    project_id: str = DEFAULT_PROJECT_ID,
    dataset: str = DEFAULT_DATASET,
    table: str = DEFAULT_TABLE,
) -> list[dict[str, Any]]:
    """Return Gemini functionDeclarations covering server analytics/profile + 7 client 3D tools."""
    fq_table = f"{project_id}.{dataset}.{table}"
    return [
        # --- Server-side grounded tools ---
        {
            "name": "query_bigquery_stats",
            "description": (
                f"Run a fast, curated, read-only BigQuery telemetry summary against `{fq_table}` "
                "(partitioned by DATE(timestamp), clustered by to_scene, is_synthetic). "
                "Prefer this for traffic summaries, top scenes, navigation transitions, daily trends, or real vs synthetic mix."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "metric": {
                        "type": "STRING",
                        "enum": list(CURATED_METRICS),
                        "description": (
                            "Metric preset: 'summary' (overall events/sessions), 'top_scenes', "
                            "'transitions' (from_scene -> to_scene), 'daily_trend', or 'real_vs_synthetic'."
                        ),
                    },
                    "days": {
                        "type": "INTEGER",
                        "description": "Lookback window in days (1 to 90, default 7).",
                    },
                    "include_synthetic": {
                        "type": "BOOLEAN",
                        "description": "Whether to include synthetic demo/load-generator traffic (default true).",
                    },
                    "limit": {
                        "type": "INTEGER",
                        "description": "Maximum rows to return (1 to 100, default 25).",
                    },
                },
                "required": ["metric"],
            },
        },
        {
            "name": "query_clickstream_sql",
            "description": (
                f"Execute a validated read-only BigQuery Standard SQL SELECT query against `{fq_table}` "
                "for custom analytical questions not covered by query_bigquery_stats. "
                "Columns: event_id (STRING), session_id (STRING), from_scene (STRING), to_scene (STRING), "
                "sub_route (STRING, optional canonical path/slug), "
                "event_type (STRING: 'scene_enter'|'mesh_hover'), timestamp (TIMESTAMP), is_synthetic (BOOL), "
                "kafka_partition (INT64), kafka_offset (INT64). "
                "MUST be a single SELECT/CTE query with a WHERE filter on `timestamp` (e.g. DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)) and LIMIT <= 100."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "sql": {
                        "type": "STRING",
                        "description": "Read-only BigQuery Standard SQL SELECT query with partition filter on timestamp.",
                    },
                },
                "required": ["sql"],
            },
        },
        {
            "name": "get_profile_context",
            "description": (
                "Retrieve grounded, verified facts about Jordan Bunger's career history, Data & AI stack, "
                "creative tech projects, live streaming architecture, contact links, and 3D scenes. "
                "Always call this before answering questions about Jordan's background, skills, or availability."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "section": {
                        "type": "STRING",
                        "enum": [
                            "all",
                            "person",
                            "experience",
                            "stack",
                            "creative_tech",
                            "projects",
                            "contact",
                            "scenes",
                        ],
                        "description": "Which grounded section of Jordan's profile to retrieve (default 'all').",
                    },
                },
            },
        },
        # --- Client-executable 3D navigation intents (matching src/services/navigatorTools.js) ---
        {
            "name": "navigate",
            "description": (
                "Navigate the 3D portfolio directly to any scene, hypergraph, 3D witness, conjecture, or visual proof "
                "using a 1:1 canonical URL query string (e.g. '?scene=visitors', '?scene=about', '?scene=contact', "
                "'?scene=hypergraphs&id=e3-03&witness=tau', '?scene=proofs&proof=berge-gilmore&step=1', "
                "'?scene=conjectures&conjecture=frankl&preset=bench-fano', or '' for Home)."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "canonicalQuery": {
                        "type": "STRING",
                        "description": "Canonical query string starting with ? (or empty string for Home).",
                    },
                },
                "required": ["canonicalQuery"],
            },
        },
        {
            "name": "run_boolean_sieve",
            "description": (
                "Execute a compound Boolean Query Sieve over the hypergraph catalog and spawn a custom 3D Property Grid "
                "(e.g. 'Helly AND NOT Linear AND (tau > nu)', '|Aut(H)| >= 6', 'NOT Helly AND (b1 > 0)')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "query": {
                        "type": "STRING",
                        "description": "Boolean query expression over hypergraph properties and invariants.",
                    },
                },
                "required": ["query"],
            },
        },
        {
            "name": "compute_invariants",
            "description": (
                "Compute exact extremal combinatorial invariants (nu, tau, nu*=tau*, Konig, Property B, conformality, "
                "balancedness, GYO acyclicity, VC-dim, |Aut(H)|, Nerve Betti numbers) for a catalog ID or formal bitstring word."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "wordOrId": {
                        "type": "STRING",
                        "description": "Catalog ID (e.g. 'e3-03') or canonical formal word (e.g. '110|011|101').",
                    },
                },
                "required": ["wordOrId"],
            },
        },
        {
            "name": "configure_audio",
            "description": (
                "Configure live Web Audio hypergraph synthesizer parameters including scale, BPM, rhythmic spacing mode "
                "(regular, exponential, lognormal, pareto, accelerando, ritardando, sine-rubato, bouncing-ball, lissajous), "
                "and Lissajous a:b ratio."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "spacingMode": {"type": "STRING"},
                    "scaleType": {"type": "STRING"},
                    "bpm": {"type": "NUMBER"},
                    "lissajousA": {"type": "NUMBER"},
                    "lissajousB": {"type": "NUMBER"},
                    "startPlaying": {"type": "BOOLEAN"},
                },
            },
        },
        {
            "name": "configure_random_mode",
            "description": (
                "Start or configure Random Hypergraphs Mode (sampling with replacement) with a discrete repeat-count "
                "distribution for N (fixed, uniform, poisson, geometric, binomial, zipf)."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "enabled": {"type": "BOOLEAN"},
                    "distType": {"type": "STRING"},
                    "fixedN": {"type": "NUMBER"},
                    "pool": {"type": "STRING"},
                },
            },
        },
        {
            "name": "start_guided_tour",
            "description": (
                "Start an autonomous 4-stop Persona Guided 3D Tour ('hiring-manager', 'data-engineer', 'mathematician', or 'creative-tech')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "personaId": {"type": "STRING"},
                },
                "required": ["personaId"],
            },
        },
        {
            "name": "hunt_counterexample",
            "description": (
                "Launch the autonomous evolutionary Counterexample Hunter inside Conjectures Lab "
                "('max-gap', 'helly-unbalanced', 'non-konig-4e', or 'non-2-colorable')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "goalId": {"type": "STRING"},
                },
                "required": ["goalId"],
            },
        },
        STEER_SOUNDTRACK_TOOL_DECLARATION,
        {
            "name": "set_aesthetic",
            "description": (
                "Switch the site-wide 3D visual render aesthetic ('midnight', 'neon-mesh', "
                "'atelier-light', 'monochrome-noir', 'synthwave', 'blueprint', 'bioluminescent', 'risograph')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "aestheticId": {"type": "STRING"},
                },
                "required": ["aestheticId"],
            },
        },
        {
            "name": "set_spacetime",
            "description": (
                "Control 3D Spacetime camera & time physics (freeze/reverse/normal timeScale, "
                "camera mode 'orbit'|'auto-orbit'|'fly', or resetCamera)."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "timeScale": {"type": "NUMBER"},
                    "mode": {"type": "STRING"},
                    "resetCamera": {"type": "BOOLEAN"},
                },
            },
        },
        {
            "name": "set_locale",
            "description": (
                "Switch the site-wide interface & 3D label language ('en', 'de', 'es', 'fr', 'pt-BR', 'ja', 'zh-Hans', 'ko')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "locale": {"type": "STRING"},
                },
                "required": ["locale"],
            },
        },
        {
            "name": "open_structure",
            "description": (
                "Open any of the 25 3D Data Structures hubs in /structures (e.g. 'graphs', 'polytopes', "
                "'topology', 'automata', 'data-cubes', 'ggplot', 'hyperbolic-geometry', 'turing-neural') "
                "with optional presetId or tab ('inspect'|'soundproof'|'interop'|'ops')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "structureId": {"type": "STRING"},
                    "presetId": {"type": "STRING"},
                    "tab": {"type": "STRING"},
                },
                "required": ["structureId"],
            },
        },
        {
            "name": "open_data_ai_topic",
            "description": (
                "Open any Data & AI Encyclopedia group or interactive 3D lab (e.g. groupId='sql-query-internals', "
                "topicId='joins-execution-plans', optional tier='basic'|'intermediate'|'advanced', "
                "viewMode='trace'|'arch', tab='code'|'params'|'challenge'|'sandbox'|'links')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "groupId": {"type": "STRING"},
                    "topicId": {"type": "STRING"},
                    "tier": {"type": "STRING"},
                    "viewMode": {"type": "STRING"},
                    "tab": {"type": "STRING"},
                },
            },
        },
        {
            "name": "jump_about_stop",
            "description": (
                "Fly the About 3D GeoJSON Career Globe directly to a career stop "
                "('bellingham', 'bozeman', 'berlin', 'pittsburgh', 'seattle', 'bay-area')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "stopId": {"type": "STRING"},
                },
                "required": ["stopId"],
            },
        },
        {
            "name": "open_achievements",
            "description": (
                "Open the Circular 3D Hall of Achievements (/achievements), optionally filtering by category "
                "or focusing a specific achievementId."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "category": {"type": "STRING"},
                    "achievementId": {"type": "STRING"},
                },
            },
        },
        {
            "name": "start_tutor_quiz",
            "description": (
                "Launch a live 3D-reactive 3-question interactive Tutor Quiz tailored to the active scene "
                "(domain: 'auto'|'data-ai'|'hypergraphs'|'systems')."
            ),
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "domain": {"type": "STRING"},
                },
            },
        },
    ]


@dataclass
class ServerToolOutcome:
    tool: str
    args: dict[str, Any]
    response_payload: dict[str, Any]
    trace: dict[str, Any]


class ServerToolDispatcher:
    """Executes server-side grounded tools and produces structured transparency traces."""

    def __init__(
        self,
        *,
        bq_runner: BigQueryTelemetryRunner,
        profile_context: Optional[dict[str, Any]] = None,
    ) -> None:
        self.bq_runner = bq_runner
        self.profile_context = (
            profile_context if profile_context is not None else load_profile_context()
        )

    def execute(self, name: str, args: Optional[dict[str, Any]] = None) -> ServerToolOutcome:
        clean_args = dict(args or {})

        if name == "query_bigquery_stats":
            metric = str(clean_args.get("metric", "summary"))
            days = int(clean_args.get("days", 7))
            include_synthetic = bool(clean_args.get("include_synthetic", True))
            limit = int(clean_args.get("limit", 25))
            res = self.bq_runner.run_curated_metric(
                metric,
                days=days,
                include_synthetic=include_synthetic,
                limit=limit,
            )
            payload = {
                "ok": res.ok,
                "metric": metric,
                "days": max(1, min(days, 90)),
                "row_count": res.row_count,
                "rows": res.rows,
                "bytes_billed": res.bytes_billed,
                "error": res.error,
            }
            trace = {
                "tool": "query_bigquery_stats",
                "kind": "server",
                "ok": res.ok,
                "args": clean_args,
                "sql": res.sql or None,
                "row_count": res.row_count,
                "bytes_billed": res.bytes_billed,
                "latency_ms": res.latency_ms,
                "summary": res.summary,
            }
            return ServerToolOutcome(
                tool=name,
                args=clean_args,
                response_payload=payload,
                trace=trace,
            )

        if name == "query_clickstream_sql":
            sql_text = str(clean_args.get("sql", ""))
            res = self.bq_runner.run_validated_sql(sql_text)
            payload = {
                "ok": res.ok,
                "row_count": res.row_count,
                "rows": res.rows,
                "bytes_billed": res.bytes_billed,
                "error": res.error,
            }
            trace = {
                "tool": "query_clickstream_sql",
                "kind": "server",
                "ok": res.ok,
                "args": {"sql": sql_text},
                "sql": res.sql or None,
                "row_count": res.row_count,
                "bytes_billed": res.bytes_billed,
                "latency_ms": res.latency_ms,
                "summary": res.summary,
            }
            return ServerToolOutcome(
                tool=name,
                args=clean_args,
                response_payload=payload,
                trace=trace,
            )

        if name == "get_profile_context":
            started = time.perf_counter()
            section = str(clean_args.get("section", "all") or "all").strip().lower()
            if section == "all":
                data: Any = self.profile_context
                ok = True
                summary = "Loaded full grounded profile_context.json"
            elif section in self.profile_context:
                data = {section: self.profile_context[section]}
                ok = True
                summary = f"Loaded grounded profile section '{section}'"
            else:
                data = {"available_sections": sorted(self.profile_context.keys())}
                ok = False
                summary = f"Unknown profile section '{section}'"
            elapsed = int((time.perf_counter() - started) * 1000)
            payload = {"ok": ok, "section": section, "data": data}
            trace = {
                "tool": "get_profile_context",
                "kind": "server",
                "ok": ok,
                "args": {"section": section},
                "sql": None,
                "row_count": None,
                "bytes_billed": None,
                "latency_ms": elapsed,
                "summary": summary,
            }
            return ServerToolOutcome(
                tool=name,
                args=clean_args,
                response_payload=payload,
                trace=trace,
            )

        return ServerToolOutcome(
            tool=name,
            args=clean_args,
            response_payload={"ok": False, "error": f"Unknown server tool '{name}'"},
            trace={
                "tool": name,
                "kind": "server",
                "ok": False,
                "args": clean_args,
                "sql": None,
                "row_count": None,
                "bytes_billed": None,
                "latency_ms": 0,
                "summary": f"Unknown server tool '{name}'",
            },
        )
