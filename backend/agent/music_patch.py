"""Copyright-Safe Web Audio DSP & Music-Theory Parameter Patch Schema (P7.2).

Mirrors `src/math/soundtrackPatch.js` 1:1 on the Cloud Run FastAPI backend so
Gemini structured outputs (`POST /music-patch` and `steer_soundtrack` tool calls
on `POST /chat`) can ONLY emit bounded synthesis & music-theory parameters—zero
copyrighted audio waveforms, sample URLs, or unsafe filter resonance values.
"""

from __future__ import annotations

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

DECK_MODES: tuple[str, ...] = ("ambient", "rhythmic")
ROOT_NOTES: tuple[str, ...] = (
    "C",
    "C#",
    "D",
    "Eb",
    "E",
    "F",
    "F#",
    "G",
    "Ab",
    "A",
    "Bb",
    "B",
)
SCALES: tuple[str, ...] = (
    "ionian",
    "dorian",
    "phrygian",
    "lydian",
    "mixolydian",
    "aeolian",
    "pentatonic",
    "harmonic",
)
GROOVES: tuple[str, ...] = (
    "none",
    "pulse",
    "four-on-floor",
    "breakbeat",
    "euclidean",
    "arp-drive",
    "halftime",
)
ARP_PATTERNS: tuple[str, ...] = (
    "off",
    "up",
    "down",
    "updown",
    "orbital",
    "chord-stab",
)

ROOT_NOTE_ALIASES: dict[str, str] = {
    "c": "C",
    "c#": "C#",
    "db": "C#",
    "d": "D",
    "d#": "Eb",
    "eb": "Eb",
    "e": "E",
    "f": "F",
    "f#": "F#",
    "gb": "F#",
    "g": "G",
    "g#": "Ab",
    "ab": "Ab",
    "a": "A",
    "a#": "Bb",
    "bb": "Bb",
    "b": "B",
}

PATCH_BOUNDS: dict[str, tuple[float, float]] = {
    "bpm": (55.0, 160.0),
    "swing": (0.0, 0.45),
    "filterCutoffHz": (180.0, 5200.0),
    "filterQ": (0.5, 8.5),
    "shimmerWet": (0.0, 0.45),
    "drive": (0.0, 0.35),
    "stem": (0.0, 1.0),
}

DEFAULT_PATCH: dict[str, Any] = {
    "mode": "ambient",
    "followScene": False,
    "rootNote": "C",
    "scale": "ionian",
    "bpm": 96,
    "groove": "pulse",
    "arpPattern": "orbital",
    "swing": 0.08,
    "filterCutoffHz": 1180,
    "filterQ": 1.25,
    "shimmerWet": 0.2,
    "drive": 0.05,
    "stems": {
        "sub": 0.72,
        "pad": 0.86,
        "groove": 0.68,
        "shimmer": 0.54,
    },
    "label": "Custom Synth Patch",
    "moodSummary": "Validated procedural Web Audio synthesis patch.",
}


class SoundtrackStems(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sub: float = Field(default=0.72, ge=0.0, le=1.0)
    pad: float = Field(default=0.86, ge=0.0, le=1.0)
    groove: float = Field(default=0.68, ge=0.0, le=1.0)
    shimmer: float = Field(default=0.54, ge=0.0, le=1.0)


class SoundtrackPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["ambient", "rhythmic"] = "ambient"
    followScene: bool = False
    rootNote: Literal["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] = "C"
    scale: Literal[
        "ionian",
        "dorian",
        "phrygian",
        "lydian",
        "mixolydian",
        "aeolian",
        "pentatonic",
        "harmonic",
    ] = "ionian"
    bpm: int = Field(default=96, ge=55, le=160)
    groove: Literal[
        "none",
        "pulse",
        "four-on-floor",
        "breakbeat",
        "euclidean",
        "arp-drive",
        "halftime",
    ] = "pulse"
    arpPattern: Literal["off", "up", "down", "updown", "orbital", "chord-stab"] = "orbital"
    swing: float = Field(default=0.08, ge=0.0, le=0.45)
    filterCutoffHz: int = Field(default=1180, ge=180, le=5200)
    filterQ: float = Field(default=1.25, ge=0.5, le=8.5)
    shimmerWet: float = Field(default=0.2, ge=0.0, le=0.45)
    drive: float = Field(default=0.05, ge=0.0, le=0.35)
    stems: SoundtrackStems = Field(default_factory=SoundtrackStems)
    label: str = Field(default="Custom Synth Patch", min_length=1, max_length=48)
    moodSummary: str = Field(default="Validated procedural Web Audio DSP patch.", max_length=140)


class MusicPatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(..., min_length=1, max_length=320)
    current_patch: Optional[dict[str, Any]] = None
    locale: Optional[str] = Field(default=None, max_length=16)


class MusicPatchResponse(BaseModel):
    ok: bool = True
    patch: SoundtrackPatch
    warnings: list[str] = Field(default_factory=list)
    clamped: bool = False
    model: str
    latency_ms: int
    copyright_safe: bool = True


GEMINI_MUSIC_PATCH_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "mode": {"type": "STRING", "enum": list(DECK_MODES)},
        "followScene": {"type": "BOOLEAN"},
        "rootNote": {"type": "STRING", "enum": list(ROOT_NOTES)},
        "scale": {"type": "STRING", "enum": list(SCALES)},
        "bpm": {"type": "INTEGER"},
        "groove": {"type": "STRING", "enum": list(GROOVES)},
        "arpPattern": {"type": "STRING", "enum": list(ARP_PATTERNS)},
        "swing": {"type": "NUMBER"},
        "filterCutoffHz": {"type": "INTEGER"},
        "filterQ": {"type": "NUMBER"},
        "shimmerWet": {"type": "NUMBER"},
        "drive": {"type": "NUMBER"},
        "stems": {
            "type": "OBJECT",
            "properties": {
                "sub": {"type": "NUMBER"},
                "pad": {"type": "NUMBER"},
                "groove": {"type": "NUMBER"},
                "shimmer": {"type": "NUMBER"},
            },
            "required": ["sub", "pad", "groove", "shimmer"],
        },
        "label": {"type": "STRING"},
        "moodSummary": {"type": "STRING"},
    },
    "required": [
        "mode",
        "rootNote",
        "scale",
        "bpm",
        "groove",
        "arpPattern",
        "filterCutoffHz",
        "filterQ",
        "stems",
        "label",
        "moodSummary",
    ],
}

STEER_SOUNDTRACK_TOOL_DECLARATION: dict[str, Any] = {
    "name": "steer_soundtrack",
    "description": (
        "Steer the live procedural 3D Synthesizer / DJ Deck by emitting a copyright-safe, "
        "bounded Web Audio DSP & music-theory parameter patch (zero audio waveforms). "
        "Use whenever the visitor asks to change the background music style, mood, genre, "
        "tempo/BPM, key/scale, groove/drums, filter cutoff/resonance, or ambient vs rhythmic mode."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "mode": {
                "type": "STRING",
                "enum": list(DECK_MODES),
                "description": "'ambient' (beatless pads & motifs) or 'rhythmic' (16-step synth/DJ groove).",
            },
            "followScene": {
                "type": "BOOLEAN",
                "description": "True to re-sync harmony to 3D scenes; false (default) to lock this custom mood patch.",
            },
            "rootNote": {
                "type": "STRING",
                "enum": list(ROOT_NOTES),
                "description": "Root pitch class (C, C#, D, Eb, E, F, F#, G, Ab, A, Bb, B).",
            },
            "scale": {
                "type": "STRING",
                "enum": list(SCALES),
                "description": "Musical mode/scale.",
            },
            "bpm": {
                "type": "INTEGER",
                "description": "Tempo in BPM (strictly clamped 55 to 160).",
            },
            "groove": {
                "type": "STRING",
                "enum": list(GROOVES),
                "description": "16-step rhythm groove preset.",
            },
            "arpPattern": {
                "type": "STRING",
                "enum": list(ARP_PATTERNS),
                "description": "Scale-locked arpeggiator / chord-stab pattern.",
            },
            "swing": {
                "type": "NUMBER",
                "description": "16th-note swing ratio (0.0 to 0.45).",
            },
            "filterCutoffHz": {
                "type": "INTEGER",
                "description": "Lowpass filter cutoff frequency in Hz (180 to 5200).",
            },
            "filterQ": {
                "type": "NUMBER",
                "description": "Filter resonance Q (0.5 to 8.5, capped below self-oscillation).",
            },
            "shimmerWet": {
                "type": "NUMBER",
                "description": "Stereo shimmer delay wet mix (0.0 to 0.45).",
            },
            "drive": {
                "type": "NUMBER",
                "description": "Gentle analog soft-clip warmth (0.0 to 0.35).",
            },
            "stems": {
                "type": "OBJECT",
                "description": "4-stem mix levels in [0.0, 1.0]: sub, pad, groove, shimmer.",
                "properties": {
                    "sub": {"type": "NUMBER"},
                    "pad": {"type": "NUMBER"},
                    "groove": {"type": "NUMBER"},
                    "shimmer": {"type": "NUMBER"},
                },
            },
            "label": {
                "type": "STRING",
                "description": "Short 2-4 word patch title (<= 48 chars).",
            },
            "moodSummary": {
                "type": "STRING",
                "description": "Crisp 1-sentence description of the synthesized sound (<= 140 chars).",
            },
            "openDeck": {
                "type": "BOOLEAN",
                "description": "Whether to open the 3D Synth / DJ Deck overlay (default true).",
            },
        },
        "required": ["mode", "rootNote", "scale", "bpm", "groove", "filterCutoffHz"],
    },
}


def _clamp_float(raw: Any, low: float, high: float, fallback: float) -> tuple[float, bool]:
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return fallback, raw is not None
    if val != val:  # NaN check
        return fallback, True
    if val < low:
        return low, True
    if val > high:
        return high, True
    return val, False


def _normalize_root(raw: Any, fallback: str = "C") -> tuple[str, bool]:
    if not isinstance(raw, str):
        return fallback, raw is not None
    cleaned = re.sub(r"[0-9]", "", raw.strip().replace("♯", "#").replace("♭", "b")).lower()
    mapped = ROOT_NOTE_ALIASES.get(cleaned)
    if mapped:
        return mapped, False
    return fallback, True


def _normalize_scale(raw: Any, fallback: str = "ionian") -> tuple[str, bool]:
    if not isinstance(raw, str):
        return fallback, raw is not None
    cleaned = re.sub(r"[\s_-]+", "", raw.strip().lower())
    if cleaned == "major":
        return "ionian", False
    if cleaned in ("minor", "naturalminor"):
        return "aeolian", False
    if cleaned in ("harmonicseries", "justintonation"):
        return "harmonic", False
    if cleaned in SCALES:
        return cleaned, False
    return fallback, True


def _sanitize_text(raw: Any, max_len: int, fallback: str) -> str:
    if not isinstance(raw, str):
        return fallback
    cleaned = re.sub(r"\s+", " ", raw.replace("<", "").replace(">", "")).strip()[:max_len]
    return cleaned or fallback


def validate_and_clamp_soundtrack_patch(
    raw: Optional[dict[str, Any]],
    base: Optional[dict[str, Any]] = None,
) -> tuple[SoundtrackPatch, list[str], bool]:
    """Validate, allowlist, and clamp an arbitrary dict into a strict SoundtrackPatch."""
    src = raw if isinstance(raw, dict) else {}
    ref = dict(DEFAULT_PATCH)
    if isinstance(base, dict):
        ref.update({k: v for k, v in base.items() if k in DEFAULT_PATCH})

    warnings: list[str] = []
    clamped = False

    raw_mode = str(src.get("mode", ref["mode"])).strip().lower()
    if raw_mode in DECK_MODES:
        mode = raw_mode
    else:
        mode = ref["mode"] if ref["mode"] in DECK_MODES else "ambient"
        warnings.append(f"Unsupported mode '{raw_mode}', kept '{mode}'.")
        clamped = True

    root_note, root_clamped = _normalize_root(src.get("rootNote", ref["rootNote"]), str(ref["rootNote"]))
    if root_clamped:
        warnings.append(f"Unsupported rootNote '{src.get('rootNote')}', kept '{root_note}'.")
        clamped = True

    scale, scale_clamped = _normalize_scale(src.get("scale", ref["scale"]), str(ref["scale"]))
    if scale_clamped:
        warnings.append(f"Unsupported scale '{src.get('scale')}', kept '{scale}'.")
        clamped = True

    bpm_val, bpm_clamped = _clamp_float(src.get("bpm", ref["bpm"]), *PATCH_BOUNDS["bpm"], float(ref["bpm"]))
    if bpm_clamped:
        warnings.append(f"BPM clamped to {int(round(bpm_val))}.")
        clamped = True

    raw_groove = str(src.get("groove", ref["groove"])).strip().lower()
    if raw_groove in GROOVES:
        groove = raw_groove
    else:
        groove = ref["groove"] if ref["groove"] in GROOVES else "pulse"
        warnings.append(f"Unsupported groove '{raw_groove}', kept '{groove}'.")
        clamped = True

    raw_arp = str(src.get("arpPattern", ref["arpPattern"])).strip().lower()
    if raw_arp in ARP_PATTERNS:
        arp_pattern = raw_arp
    else:
        arp_pattern = ref["arpPattern"] if ref["arpPattern"] in ARP_PATTERNS else "orbital"
        warnings.append(f"Unsupported arpPattern '{raw_arp}', kept '{arp_pattern}'.")
        clamped = True

    swing_val, swing_clamped = _clamp_float(
        src.get("swing", ref["swing"]), *PATCH_BOUNDS["swing"], float(ref["swing"])
    )
    if swing_clamped:
        warnings.append(f"Swing clamped to {swing_val:.2f}.")
        clamped = True

    cutoff_val, cutoff_clamped = _clamp_float(
        src.get("filterCutoffHz", ref["filterCutoffHz"]),
        *PATCH_BOUNDS["filterCutoffHz"],
        float(ref["filterCutoffHz"]),
    )
    if cutoff_clamped:
        warnings.append(f"Filter cutoff clamped to {int(round(cutoff_val))} Hz.")
        clamped = True

    q_val, q_clamped = _clamp_float(
        src.get("filterQ", ref["filterQ"]), *PATCH_BOUNDS["filterQ"], float(ref["filterQ"])
    )
    if q_clamped:
        warnings.append(f"Filter resonance Q clamped to {q_val:.2f} for acoustic safety.")
        clamped = True

    shimmer_val, shimmer_clamped = _clamp_float(
        src.get("shimmerWet", ref["shimmerWet"]),
        *PATCH_BOUNDS["shimmerWet"],
        float(ref["shimmerWet"]),
    )
    if shimmer_clamped:
        warnings.append(f"Shimmer wet clamped to {shimmer_val:.2f}.")
        clamped = True

    drive_val, drive_clamped = _clamp_float(
        src.get("drive", ref["drive"]), *PATCH_BOUNDS["drive"], float(ref["drive"])
    )
    if drive_clamped:
        warnings.append(f"Drive clamped to {drive_val:.2f}.")
        clamped = True

    raw_stems = src.get("stems") if isinstance(src.get("stems"), dict) else {}
    ref_stems = ref.get("stems") if isinstance(ref.get("stems"), dict) else DEFAULT_PATCH["stems"]
    stems_dict: dict[str, float] = {}
    for key in ("sub", "pad", "groove", "shimmer"):
        # Support either nested stems[key] or flat key (e.g. grooveStem)
        raw_val = raw_stems.get(key)
        if raw_val is None and key in src and key != "groove":
            raw_val = src.get(key)
        if raw_val is None and key == "groove" and "grooveStem" in src:
            raw_val = src.get("grooveStem")
        fallback_stem = float(ref_stems.get(key, DEFAULT_PATCH["stems"][key]))
        val, was_clamped = _clamp_float(
            fallback_stem if raw_val is None else raw_val, 0.0, 1.0, fallback_stem
        )
        if was_clamped:
            warnings.append(f"Stem '{key}' clamped to {val:.2f}.")
            clamped = True
        stems_dict[key] = round(val, 3)

    follow_scene = bool(src["followScene"]) if isinstance(src.get("followScene"), bool) else False
    label = _sanitize_text(src.get("label"), 48, str(ref.get("label", "Custom Synth Patch")))
    mood_summary = _sanitize_text(
        src.get("moodSummary"), 140, str(ref.get("moodSummary", "Validated procedural Web Audio DSP patch."))
    )

    patch = SoundtrackPatch(
        mode=mode,  # type: ignore[arg-type]
        followScene=follow_scene,
        rootNote=root_note,  # type: ignore[arg-type]
        scale=scale,  # type: ignore[arg-type]
        bpm=int(round(bpm_val)),
        groove=groove,  # type: ignore[arg-type]
        arpPattern=arp_pattern,  # type: ignore[arg-type]
        swing=round(swing_val, 3),
        filterCutoffHz=int(round(cutoff_val)),
        filterQ=round(q_val, 2),
        shimmerWet=round(shimmer_val, 3),
        drive=round(drive_val, 3),
        stems=SoundtrackStems(**stems_dict),
        label=label,
        moodSummary=mood_summary,
    )
    return patch, warnings, clamped


def sanitize_client_steer_args(raw_args: Optional[dict[str, Any]]) -> dict[str, Any]:
    """Sanitize and clamp `steer_soundtrack` client tool arguments before returning to frontend."""
    patch, _warnings, _clamped = validate_and_clamp_soundtrack_patch(raw_args)
    out = patch.model_dump()
    if isinstance(raw_args, dict) and isinstance(raw_args.get("openDeck"), bool):
        out["openDeck"] = raw_args["openDeck"]
    else:
        out["openDeck"] = True
    return out
