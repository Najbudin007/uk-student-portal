"""
Server-side transcription (docs/spec/12 §7.3, decision 2026-12-02: Deepgram Nova-3).

1. Download the answer from the short-lived signed URL core-api gives us (never a public URL, rule 16).
2. Extract the audio track (mono, 16 kHz, Opus) with ffmpeg when available, so video frames never leave this service
   and the upload is small. Without ffmpeg the container is sent as is; Deepgram reads only its audio.
3. Transcribe with word-level confidence and filler words, and decide whether the transcript is trustworthy enough
   to grade (low confidence -> flagged for staff review, never lowers English communication).
"""

import asyncio
import shutil
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import Settings

FILLER_TOKENS = {"uh", "um", "uhm", "umm", "er", "erm", "ah", "hmm", "mm"}


class TranscriptionError(Exception):
    pass


@dataclass
class Transcript:
    text: str
    confidence: float | None
    low_confidence: bool
    word_count: int
    filler_count: int
    audio_seconds: float | None
    segments: list[dict[str, Any]]
    provider: str
    model: str
    request_id: str | None


async def download(url: str, max_bytes: int) -> bytes:
    async with httpx.AsyncClient(timeout=60, follow_redirects=False) as http, http.stream("GET", url) as r:
        if r.status_code != 200:
            raise TranscriptionError(f"recording download failed ({r.status_code})")
        chunks: list[bytes] = []
        size = 0
        async for chunk in r.aiter_bytes():
            size += len(chunk)
            if size > max_bytes:
                raise TranscriptionError("recording is larger than allowed")
            chunks.append(chunk)
    return b"".join(chunks)


async def extract_audio(data: bytes) -> tuple[bytes, str] | None:
    """Audio-only Ogg/Opus via ffmpeg, or None if ffmpeg is missing or fails."""
    if not shutil.which("ffmpeg"):
        return None
    proc = await asyncio.create_subprocess_exec(
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "libopus",
        "-b:a",
        "32k",
        "-f",
        "ogg",
        "pipe:1",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    out, _ = await asyncio.wait_for(proc.communicate(data), timeout=120)
    if proc.returncode != 0 or not out:
        return None
    return out, "audio/ogg"


def interpret(payload: dict[str, Any], threshold: float, model: str) -> Transcript:
    """Turn Deepgram's prerecorded response into our transcript record."""
    try:
        alt = payload["results"]["channels"][0]["alternatives"][0]
    except (KeyError, IndexError, TypeError) as e:
        raise TranscriptionError("unexpected transcription response") from e
    words = alt.get("words") or []
    text = (alt.get("transcript") or "").strip()
    confs = [float(w["confidence"]) for w in words if "confidence" in w]
    mean = (
        round(sum(confs) / len(confs), 3)
        if confs
        else (float(alt["confidence"]) if alt.get("confidence") is not None else None)
    )
    unsure_share = (sum(1 for c in confs if c < 0.5) / len(confs)) if confs else 0.0
    fillers = sum(1 for w in words if str(w.get("word", "")).lower().strip(".,") in FILLER_TOKENS)
    low = bool(text) and ((mean is not None and mean < threshold) or unsure_share > 0.15)
    segments = [
        {
            "w": w.get("punctuated_word") or w.get("word"),
            "s": w.get("start"),
            "e": w.get("end"),
            "c": w.get("confidence"),
        }
        for w in words
    ]
    meta = payload.get("metadata") or {}
    return Transcript(
        text=text,
        confidence=mean,
        low_confidence=low,
        word_count=sum(1 for w in words if str(w.get("word", "")).lower() not in FILLER_TOKENS) or len(text.split()),
        filler_count=fillers,
        audio_seconds=meta.get("duration"),
        segments=segments,
        provider="deepgram",
        model=model,
        request_id=meta.get("request_id"),
    )


async def transcribe(settings: Settings, url: str, mime: str) -> Transcript:
    if not settings.deepgram_api_key or not settings.deepgram_api_key.get_secret_value():
        raise TranscriptionError("AI_DEEPGRAM_API_KEY is not configured")
    data = await download(url, settings.max_download_bytes)
    body, content_type = data, mime
    if settings.extract_audio:
        extracted = await extract_audio(data)
        if extracted:
            body, content_type = extracted
    params = {
        "model": settings.deepgram_model,
        "language": "en",
        "smart_format": "true",
        "punctuate": "true",
        "filler_words": "true",
    }
    async with httpx.AsyncClient(timeout=settings.transcription_timeout_seconds) as http:
        r = await http.post(
            settings.deepgram_url,
            params=params,
            content=body,
            headers={
                "Authorization": f"Token {settings.deepgram_api_key.get_secret_value()}",
                "Content-Type": content_type,
            },
        )
    if r.status_code != 200:
        raise TranscriptionError(f"transcription provider returned {r.status_code}")
    return interpret(r.json(), settings.low_transcript_confidence, settings.deepgram_model)
