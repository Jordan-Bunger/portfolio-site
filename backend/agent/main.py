"""FastAPI Cloud Run Service for the Gemini Portfolio Guide & BigQuery Telemetry Analyst.

Exposes:
  - GET  /health — readiness & guardrail metadata
  - POST /chat   — Gemini function calling with strict per-IP slowapi rate limiting,
                   locked CORS, AST-validated read-only BigQuery SQL, grounded bio context,
                   and client-executable 3D navigation intents.
"""

from __future__ import annotations

import logging
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, field_validator
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

# Allow running from either `backend/` (`uvicorn agent.main:app`)
# or `backend/agent/` (`uvicorn main:app`).
_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from agent.gemini_client import (  # noqa: E402
    DEFAULT_GEMINI_MODEL,
    GeminiGatewayError,
    GeminiGatewayLike,
    PortfolioAgentOrchestrator,
    build_gemini_gateway_from_env,
)
from agent.music_patch import (  # noqa: E402
    MusicPatchRequest,
    MusicPatchResponse,
)
from agent.sql_guardrails import (  # noqa: E402
    BigQueryTelemetryRunner,
    build_bigquery_runner_from_env,
)
from agent.tools import ServerToolDispatcher, load_profile_context  # noqa: E402

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv(_BACKEND_ROOT / ".env")

logger = logging.getLogger("portfolio.agent")
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

BASE_ALLOWED_ORIGINS: list[str] = [
    "https://jordanbunger.info",
    "https://www.jordanbunger.info",
    "https://hyperspace-393119.web.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

DEFAULT_CHAT_RATE_LIMIT = "15/minute"
DEFAULT_GLOBAL_DAILY_LIMIT = "250/day"


def get_global_rate_limit_key() -> str:
    """Shared bucket key enforcing an instance-wide daily request budget across all IPs."""
    return "portfolio-agent-global-daily"


def get_allowed_origins() -> list[str]:
    origins = list(BASE_ALLOWED_ORIGINS)
    extra = os.getenv("CORS_EXTRA_ORIGINS", "").strip()
    if extra:
        for item in extra.split(","):
            clean = item.strip().rstrip("/")
            if clean and clean not in origins:
                origins.append(clean)
    return origins


def get_client_ip(request: Request) -> str:
    """Resolve real client IP behind Cloud Run's load balancer via X-Forwarded-For."""
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        first_ip = forwarded_for.split(",", 1)[0].strip()
        if first_ip:
            return first_ip
    return get_remote_address(request)


class ChatHistoryItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "model"]
    text: str = Field(..., min_length=1, max_length=1200)

    @field_validator("text")
    @classmethod
    def strip_text(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("History message text cannot be blank.")
        return clean


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(..., min_length=1, max_length=1000)
    history: list[ChatHistoryItem] = Field(default_factory=list, max_length=12)
    current_scene: Optional[str] = Field(default=None, max_length=64)
    active_context: Optional[dict[str, Any]] = Field(default=None)
    locale: Optional[str] = Field(default=None, max_length=16)

    @field_validator("prompt")
    @classmethod
    def strip_prompt(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Prompt cannot be blank.")
        return clean


class ToolTraceItem(BaseModel):
    tool: str
    kind: Literal["server", "client"]
    ok: bool
    args: dict[str, Any] = Field(default_factory=dict)
    sql: Optional[str] = None
    row_count: Optional[int] = None
    bytes_billed: Optional[int] = None
    latency_ms: int = 0
    summary: str = ""


class ClientActionItem(BaseModel):
    name: str
    args: dict[str, Any] = Field(default_factory=dict)


class ChatResponse(BaseModel):
    ok: bool
    answer: str
    model: str
    latency_ms: int
    tool_traces: list[ToolTraceItem] = Field(default_factory=list)
    client_actions: list[ClientActionItem] = Field(default_factory=list)


def create_app(
    *,
    gemini_gateway: Optional[GeminiGatewayLike] = None,
    bq_runner: Optional[BigQueryTelemetryRunner] = None,
    profile_context: Optional[dict[str, Any]] = None,
    model_name: Optional[str] = None,
    rate_limit: Optional[str] = None,
    global_daily_limit: Optional[str] = None,
    use_env_gateway: bool = True,
) -> FastAPI:
    """Create and configure the standalone Cloud Run Gemini Portfolio Agent FastAPI app."""
    effective_rate_limit = (
        rate_limit or os.getenv("AGENT_RATE_LIMIT") or DEFAULT_CHAT_RATE_LIMIT
    ).strip()
    effective_daily_limit = (
        global_daily_limit
        or os.getenv("AGENT_DAILY_GLOBAL_LIMIT")
        or DEFAULT_GLOBAL_DAILY_LIMIT
    ).strip()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        if gemini_gateway is not None:
            resolved_gateway: Optional[GeminiGatewayLike] = gemini_gateway
            resolved_model = (
                model_name
                or getattr(gemini_gateway, "model", None)
                or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)
            )
        elif use_env_gateway:
            resolved_gateway, env_model = build_gemini_gateway_from_env()
            resolved_model = model_name or env_model
        else:
            resolved_gateway = None
            resolved_model = model_name or DEFAULT_GEMINI_MODEL

        resolved_bq = (
            bq_runner if bq_runner is not None else build_bigquery_runner_from_env()
        )
        resolved_profile = (
            profile_context if profile_context is not None else load_profile_context()
        )
        dispatcher = ServerToolDispatcher(
            bq_runner=resolved_bq,
            profile_context=resolved_profile,
        )

        application.state.model = resolved_model
        application.state.gateway = resolved_gateway
        application.state.bq_runner = resolved_bq
        application.state.orchestrator = (
            PortfolioAgentOrchestrator(
                gateway=resolved_gateway,
                dispatcher=dispatcher,
                model=resolved_model,
            )
            if resolved_gateway is not None
            else None
        )
        yield

    application = FastAPI(
        title="Jordan Bunger Portfolio Gemini Agent",
        version="1.0.0",
        description=(
            "Scale-to-zero Cloud Run Gemini portfolio guide & read-only BigQuery telemetry analyst "
            "for jordanbunger.info."
        ),
        lifespan=lifespan,
    )

    limiter = Limiter(key_func=get_client_ip)
    application.state.limiter = limiter
    application.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=get_allowed_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @application.get("/health", status_code=status.HTTP_200_OK)
    async def health() -> dict[str, Any]:
        bq: Optional[BigQueryTelemetryRunner] = getattr(application.state, "bq_runner", None)
        return {
            "status": "ok",
            "service": "portfolio-agent",
            "model": getattr(application.state, "model", DEFAULT_GEMINI_MODEL),
            "gemini_configured": getattr(application.state, "orchestrator", None) is not None,
            "bigquery_configured": bool(bq and bq.is_configured),
            "bigquery_table": f"{bq.project_id}.{bq.dataset}.{bq.table}" if bq else None,
            "max_bytes_billed": bq.max_bytes_billed if bq else None,
            "rate_limit": effective_rate_limit,
            "global_daily_limit": effective_daily_limit,
            "thinking_budget": (
                getattr(application.state.orchestrator, "thinking_budget", None)
                if getattr(application.state, "orchestrator", None) is not None
                else None
            ),
        }

    @application.post("/chat", response_model=ChatResponse, status_code=status.HTTP_200_OK)
    @limiter.limit(effective_rate_limit)
    @limiter.limit(effective_daily_limit, key_func=get_global_rate_limit_key)
    async def chat(request: Request, body: ChatRequest) -> ChatResponse:
        orchestrator: Optional[PortfolioAgentOrchestrator] = getattr(
            application.state, "orchestrator", None
        )
        if orchestrator is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Gemini agent is not configured. Set GEMINI_API_KEY via Secret Manager or env.",
            )

        try:
            result = await orchestrator.run_chat(
                prompt=body.prompt,
                history=[item.model_dump() for item in body.history],
                current_scene=body.current_scene,
                active_context=body.active_context,
                locale=body.locale,
            )
        except GeminiGatewayError as exc:
            logger.error("Gemini upstream error: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=str(exc),
            ) from exc
        except Exception as exc:
            logger.exception("Unexpected error during /chat orchestration")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Agent execution failed: {exc}",
            ) from exc

        return ChatResponse(
            ok=True,
            answer=result.answer,
            model=result.model,
            latency_ms=result.latency_ms,
            tool_traces=[ToolTraceItem(**t) for t in result.tool_traces],
            client_actions=[ClientActionItem(**a) for a in result.client_actions],
        )

    @application.post(
        "/music-patch",
        response_model=MusicPatchResponse,
        status_code=status.HTTP_200_OK,
    )
    @limiter.limit(effective_rate_limit)
    @limiter.limit(effective_daily_limit, key_func=get_global_rate_limit_key)
    async def music_patch(request: Request, body: MusicPatchRequest) -> MusicPatchResponse:
        orchestrator: Optional[PortfolioAgentOrchestrator] = getattr(
            application.state, "orchestrator", None
        )
        if orchestrator is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Gemini agent is not configured. Set GEMINI_API_KEY via Secret Manager or env.",
            )

        try:
            result = await orchestrator.generate_music_patch(
                prompt=body.prompt,
                current_patch=body.current_patch,
                locale=body.locale,
            )
        except GeminiGatewayError as exc:
            logger.error("Gemini music-patch upstream error: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=str(exc),
            ) from exc
        except Exception as exc:
            logger.exception("Unexpected error during /music-patch orchestration")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Music patch generation failed: {exc}",
            ) from exc

        return MusicPatchResponse(
            ok=True,
            patch=result.patch,
            warnings=result.warnings,
            clamped=result.clamped,
            model=result.model,
            latency_ms=result.latency_ms,
            copyright_safe=True,
        )

    return application


app = create_app()
