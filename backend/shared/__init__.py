"""Shared schemas and constants for the Visitors clickstream pipeline."""

from .schema import ALLOWED_SCENES, ClickstreamEvent, EventType, SceneName

__all__ = ["ALLOWED_SCENES", "ClickstreamEvent", "EventType", "SceneName"]
