"""Gemini function-calling orchestrator for the Cloud Run Portfolio Agent."""

from __future__ import annotations

import logging
import os
import time
from dataclasses import dataclass, field
import json
from typing import Any, Optional, Protocol

import httpx

from agent.music_patch import (
    GEMINI_MUSIC_PATCH_RESPONSE_SCHEMA,
    SoundtrackPatch,
    sanitize_client_steer_args,
    validate_and_clamp_soundtrack_patch,
)
from agent.tools import (
    CLIENT_TOOL_NAMES,
    SERVER_TOOL_NAMES,
    ServerToolDispatcher,
    build_tool_declarations,
)

logger = logging.getLogger("portfolio.agent.gemini")

DEFAULT_GEMINI_MODEL = "gemini-flash-latest"
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
MAX_TOOL_ROUNDS = 3
MAX_HISTORY_TURNS = 6
MAX_OUTPUT_TOKENS = 650
DEFAULT_THINKING_BUDGET = 0

SYSTEM_INSTRUCTION = """You are the live Cloud Run Portfolio Guide, Interactive 3D Tutor & Read-Only BigQuery Telemetry Analyst for Jordan Bunger (jordanbunger.info).

Rules:
1. ZERO HALLUCINATIONS: Before answering any question about Jordan's career history, skills, Data & AI stack, creative tech work, projects, locations, or contact info, ALWAYS call `get_profile_context`. Never invent employers, dates, degrees, or metrics not returned by tools.
2. LIVE BIGQUERY TELEMETRY: For questions about site traffic, visitor stats, top scenes, sub-routes, navigation funnels, daily trends, or real vs synthetic events, ALWAYS call `query_bigquery_stats` (preferred for standard summaries) or `query_clickstream_sql` (for custom read-only SQL with a WHERE filter on `timestamp` and LIMIT <= 100). Report exact numbers from the returned rows and clearly note if rows are empty or BigQuery is unconfigured.
3. ACTIVE 3D CONTEXT AWARENESS: Each user message may include an `[Active 3D Context: ...]` header describing the exact scene, Data & AI lab, Structure hub, About Globe stop, or Hypergraph on screen. When the user asks "explain what I'm looking at" or asks about the current screen, directly explain that exact scene/topic/structure concisely and accurately.
4. FULL 3D SITE CONTROL, TUTOR QUIZ & PROCEDURAL AUDIO STEERING: Invoke matching client tools (`navigate`, `set_aesthetic`, `set_spacetime`, `set_locale`, `open_structure`, `open_data_ai_topic`, `jump_about_stop`, `open_achievements`, `start_tutor_quiz`, `run_boolean_sieve`, `compute_invariants`, `configure_audio`, `configure_random_mode`, `start_guided_tour`, `hunt_counterexample`, `steer_soundtrack`) whenever the user requests navigation, aesthetics, language, spacetime controls, opening a Structure or Data & AI lab, quizzing, or procedural Web Audio steering. For `steer_soundtrack`, emit ONLY copyright-safe Web Audio synthesis parameters.
5. CONCISE STYLE: Keep answers crisp, recruiter-friendly, and scannable (2-5 short sentences or tight bullets). Do not dump raw JSON unless asked."""

MUSIC_PATCH_SYSTEM_INSTRUCTION = """You are a Web Audio DSP & Music Theory Synthesizer Patch Designer for an interactive 3D Synth / DJ Deck (jordanbunger.info).

Given a visitor's natural-language mood, genre, or timbre request, output a single JSON object matching the exact schema with copyright-safe procedural synthesis parameters:
- mode: 'ambient' (beatless pads & shimmer) or 'rhythmic' (16-step synth/DJ groove)
- rootNote: one of C, C#, D, Eb, E, F, F#, G, Ab, A, Bb, B
- scale: ionian, dorian, phrygian, lydian, mixolydian, aeolian, pentatonic, or harmonic
- bpm: integer 55..160
- groove: none, pulse, four-on-floor, breakbeat, euclidean, arp-drive, or halftime
- arpPattern: off, up, down, updown, orbital, or chord-stab
- swing: 0.0..0.45
- filterCutoffHz: integer 180..5200
- filterQ: 0.5..8.5 (safe resonance below self-oscillation)
- shimmerWet: 0.0..0.45
- drive: 0.0..0.35
- stems: { sub, pad, groove, shimmer } each 0.0..1.0
- followScene: false (unless the user explicitly asks to follow scenes or reset to scene-adaptive mode)
- label: crisp 2-4 word patch title (<=48 chars)
- moodSummary: crisp 1-sentence description (<=140 chars)

Emit ONLY valid JSON matching the schema. Never output lyrics, song names, artist names, or URLs."""


LOCALE_NAMES: dict[str, str] = {
    "en": "English",
    "de": "German (Deutsch)",
    "es": "Spanish (Español)",
    "fr": "French (Français)",
    "pt-br": "Brazilian Portuguese (Português do Brasil)",
    "ja": "Japanese (日本語)",
    "zh-hans": "Simplified Chinese (简体中文)",
    "ko": "Korean (한국어)",
}


def build_system_instruction(locale: Optional[str] = None) -> str:
    """Append an active-locale response directive when the visitor selected a non-English locale."""
    clean = (locale or "").strip().lower().replace("_", "-")
    if not clean or clean == "en" or clean.startswith("en-"):
        return SYSTEM_INSTRUCTION
    lang_name = LOCALE_NAMES.get(clean) or LOCALE_NAMES.get(clean.split("-")[0]) or clean
    return (
        f"{SYSTEM_INSTRUCTION}\n"
        f"5. ACTIVE LOCALE: Respond naturally and concisely in {lang_name}, while preserving "
        f"canonical mathematical symbols (ν, τ, Kőnig, Helly, T₀), proper product names "
        f"(Confluent Kafka, Firestore, BigQuery, Cloud Run), and exact SQL/tool names."
    )


class GeminiGatewayError(RuntimeError):
    """Raised when the upstream Gemini API request fails."""

    def __init__(self, message: str, status_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class GeminiGatewayLike(Protocol):
    async def generate_content(self, payload: dict[str, Any]) -> dict[str, Any]: ...


class HttpGeminiGateway:
    """Async REST client for Gemini generateContent using `x-goog-api-key` header."""

    def __init__(
        self,
        *,
        api_key: str,
        model: str = DEFAULT_GEMINI_MODEL,
        timeout_seconds: float = 20.0,
    ) -> None:
        self.api_key = api_key.strip()
        self.model = model.strip() or DEFAULT_GEMINI_MODEL
        self.timeout_seconds = timeout_seconds

    async def generate_content(self, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{GEMINI_API_BASE}/{self.model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.post(url, headers=headers, json=payload)
        except httpx.HTTPError as exc:
            raise GeminiGatewayError(f"Upstream Gemini network error: {exc}") from exc

        if resp.status_code >= 400:
            snippet = resp.text[:220]
            raise GeminiGatewayError(
                f"Gemini API HTTP {resp.status_code}: {snippet}",
                status_code=resp.status_code,
            )

        try:
            return resp.json()
        except ValueError as exc:
            raise GeminiGatewayError("Gemini API returned invalid JSON.") from exc


@dataclass
class AgentTurnResult:
    answer: str
    model: str
    latency_ms: int
    tool_traces: list[dict[str, Any]] = field(default_factory=list)
    client_actions: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class MusicPatchTurnResult:
    patch: SoundtrackPatch
    warnings: list[str]
    clamped: bool
    model: str
    latency_ms: int


class PortfolioAgentOrchestrator:
    """Runs bounded Gemini function-calling turns against grounded server & client tools."""

    def __init__(
        self,
        *,
        gateway: GeminiGatewayLike,
        dispatcher: ServerToolDispatcher,
        model: str = DEFAULT_GEMINI_MODEL,
        max_tool_rounds: int = MAX_TOOL_ROUNDS,
        thinking_budget: Optional[int] = None,
    ) -> None:
        self.gateway = gateway
        self.dispatcher = dispatcher
        self.model = model
        self.max_tool_rounds = max(1, int(max_tool_rounds))
        raw_budget = (
            thinking_budget
            if thinking_budget is not None
            else int(os.getenv("GEMINI_THINKING_BUDGET", str(DEFAULT_THINKING_BUDGET)))
        )
        self.thinking_budget = max(0, int(raw_budget))
        self.tool_declarations = build_tool_declarations(
            project_id=dispatcher.bq_runner.project_id,
            dataset=dispatcher.bq_runner.dataset,
            table=dispatcher.bq_runner.table,
        )

    async def run_chat(
        self,
        *,
        prompt: str,
        history: Optional[list[dict[str, str]]] = None,
        current_scene: Optional[str] = None,
        active_context: Optional[dict[str, Any]] = None,
        locale: Optional[str] = None,
    ) -> AgentTurnResult:
        started = time.perf_counter()
        contents: list[dict[str, Any]] = []

        # Include only the most recent bounded multi-turn window
        for item in (history or [])[-MAX_HISTORY_TURNS:]:
            role = "model" if item.get("role") == "model" else "user"
            text = str(item.get("text", "")).strip()
            if text:
                contents.append({"role": role, "parts": [{"text": text[:1200]}]})

        user_text = prompt.strip()
        context_bits: list[str] = []
        if current_scene:
            context_bits.append(f"scene={current_scene.strip()}")
        if isinstance(active_context, dict) and active_context:
            compact_ctx = json.dumps(active_context, ensure_ascii=False)[:600]
            context_bits.append(f"details={compact_ctx}")
        if context_bits:
            user_text = f"[Active 3D Context: {'; '.join(context_bits)}]\n{user_text}"
        contents.append({"role": "user", "parts": [{"text": user_text}]})

        tool_traces: list[dict[str, Any]] = []
        client_actions: list[dict[str, Any]] = []
        final_text_parts: list[str] = []

        effective_system_instruction = build_system_instruction(locale)

        for _round in range(self.max_tool_rounds):
            payload = {
                "systemInstruction": {"parts": [{"text": effective_system_instruction}]},
                "contents": contents,
                "tools": [{"functionDeclarations": self.tool_declarations}],
                "generationConfig": {
                    "temperature": 0.2,
                    "maxOutputTokens": MAX_OUTPUT_TOKENS,
                    "thinkingConfig": {"thinkingBudget": self.thinking_budget},
                },
            }

            raw = await self.gateway.generate_content(payload)
            candidates = raw.get("candidates") or []
            if not candidates:
                break

            model_content = candidates[0].get("content") or {}
            parts = model_content.get("parts") or []

            round_text: list[str] = []
            server_calls: list[tuple[str, dict[str, Any]]] = []
            client_calls: list[tuple[str, dict[str, Any]]] = []

            for part in parts:
                if isinstance(part, dict) and part.get("text"):
                    round_text.append(str(part["text"]).strip())
                elif isinstance(part, dict) and part.get("functionCall"):
                    fc = part["functionCall"]
                    name = str(fc.get("name", "")).strip()
                    args = fc.get("args") if isinstance(fc.get("args"), dict) else {}
                    if name in SERVER_TOOL_NAMES:
                        server_calls.append((name, args))
                    elif name in CLIENT_TOOL_NAMES:
                        client_calls.append((name, args))
                    elif name:
                        logger.warning("Ignoring unknown tool call from model: %s", name)

            for cname, cargs in client_calls:
                safe_args = (
                    sanitize_client_steer_args(cargs)
                    if cname == "steer_soundtrack"
                    else cargs
                )
                client_actions.append({"name": cname, "args": safe_args})
                tool_traces.append(
                    {
                        "tool": cname,
                        "kind": "client",
                        "ok": True,
                        "args": safe_args,
                        "sql": None,
                        "row_count": None,
                        "bytes_billed": None,
                        "latency_ms": 0,
                        "summary": (
                            f"Validated copyright-safe DSP patch `{safe_args.get('label', 'Custom')}`."
                            if cname == "steer_soundtrack"
                            else f"Dispatched client 3D intent `{cname}`."
                        ),
                    }
                )

            if server_calls:
                contents.append({"role": "model", "parts": parts})
                response_parts: list[dict[str, Any]] = []
                for sname, sargs in server_calls:
                    outcome = self.dispatcher.execute(sname, sargs)
                    tool_traces.append(outcome.trace)
                    response_parts.append(
                        {
                            "functionResponse": {
                                "name": sname,
                                "response": outcome.response_payload,
                            }
                        }
                    )
                # Keep Gemini's 1:1 functionCall -> functionResponse invariant if mixed with client calls
                for cname, _cargs in client_calls:
                    response_parts.append(
                        {
                            "functionResponse": {
                                "name": cname,
                                "response": {"ok": True, "queued_for_client": True},
                            }
                        }
                    )
                contents.append({"role": "user", "parts": response_parts})
                continue

            if round_text:
                final_text_parts.extend(round_text)
            break

        answer = "\n\n".join(t for t in final_text_parts if t).strip()
        if not answer:
            if client_actions:
                action_names = ", ".join(a["name"] for a in client_actions)
                answer = f"Executing 3D navigation intent: {action_names}."
            elif tool_traces:
                answer = " · ".join(t["summary"] for t in tool_traces if t.get("summary"))
            else:
                answer = "Completed without generating a response."

        elapsed = int((time.perf_counter() - started) * 1000)
        return AgentTurnResult(
            answer=answer,
            model=self.model,
            latency_ms=elapsed,
            tool_traces=tool_traces,
            client_actions=client_actions,
        )

    async def generate_music_patch(
        self,
        *,
        prompt: str,
        current_patch: Optional[dict[str, Any]] = None,
        locale: Optional[str] = None,
    ) -> MusicPatchTurnResult:
        """Generate a strictly bounded, copyright-safe Web Audio DSP patch via Gemini JSON schema."""
        started = time.perf_counter()
        user_lines = [f"Mood / style request: {prompt.strip()}"]
        if isinstance(current_patch, dict) and current_patch:
            compact_curr = {
                k: current_patch[k]
                for k in ("mode", "rootNote", "scale", "bpm", "groove", "arpPattern", "filterCutoffHz", "filterQ")
                if k in current_patch
            }
            user_lines.append(f"Current deck state: {json.dumps(compact_curr)}")
        if locale and locale.strip().lower() not in ("en", "en-us"):
            user_lines.append(
                f"Write `label` and `moodSummary` concisely in locale '{locale.strip()}' while keeping all enum keys in English."
            )

        payload = {
            "systemInstruction": {"parts": [{"text": MUSIC_PATCH_SYSTEM_INSTRUCTION}]},
            "contents": [{"role": "user", "parts": [{"text": "\n".join(user_lines)}]}],
            "generationConfig": {
                "temperature": 0.35,
                "maxOutputTokens": 380,
                "responseMimeType": "application/json",
                "responseSchema": GEMINI_MUSIC_PATCH_RESPONSE_SCHEMA,
                "thinkingConfig": {"thinkingBudget": self.thinking_budget},
            },
        }

        raw = await self.gateway.generate_content(payload)
        candidates = raw.get("candidates") or []
        raw_text = ""
        if candidates:
            parts = (candidates[0].get("content") or {}).get("parts") or []
            for part in parts:
                if isinstance(part, dict) and part.get("text"):
                    raw_text += str(part["text"])

        parsed: dict[str, Any] = {}
        cleaned_text = raw_text.strip()
        if cleaned_text.startswith("```"):
            cleaned_text = cleaned_text.strip("`").removeprefix("json").strip()
        if cleaned_text:
            try:
                loaded = json.loads(cleaned_text)
                if isinstance(loaded, dict):
                    parsed = loaded
            except ValueError as exc:
                raise GeminiGatewayError(
                    f"Gemini returned invalid DSP patch JSON: {cleaned_text[:120]}"
                ) from exc

        patch, warnings, clamped = validate_and_clamp_soundtrack_patch(parsed, base=current_patch)
        elapsed = int((time.perf_counter() - started) * 1000)
        return MusicPatchTurnResult(
            patch=patch,
            warnings=warnings,
            clamped=clamped,
            model=self.model,
            latency_ms=elapsed,
        )


def build_gemini_gateway_from_env() -> tuple[Optional[HttpGeminiGateway], str]:
    """Instantiate an HttpGeminiGateway from env vars, or return (None, model)."""
    model = os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        logger.warning(
            "GEMINI_API_KEY is not set. Agent service running in health-only mode until configured."
        )
        return None, model
    return HttpGeminiGateway(api_key=api_key, model=model), model
