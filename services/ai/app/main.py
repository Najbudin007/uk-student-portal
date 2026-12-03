"""FastAPI entry point. Internal routes are called only by core-api (bearer token), see docs/spec/13 §2.1."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field

from app import pipeline
from app.config import Settings, get_settings
from app.evaluation.engine import EvaluationFailed
from app.evaluation.schema import PROMPT_VERSION
from app.health import router as health_router
from app.llm import LLMError
from app.security import require_internal_token

internal = APIRouter(prefix="/v1", dependencies=[Depends(require_internal_token)])
SettingsDep = Annotated[Settings, Depends(get_settings)]


class AnswerRef(BaseModel):
    answer_id: int
    url: str = Field(min_length=8, max_length=4000)
    mime: str = Field(max_length=60)
    duration_ms: int = Field(ge=0)


class TranscribeRequest(BaseModel):
    answers: list[AnswerRef] = Field(max_length=60)


class TurnRequest(BaseModel):
    session_question_id: int
    answer: AnswerRef


class ItemRequest(BaseModel):
    interview_type: str
    study_level: str
    topic: str
    question: str = Field(max_length=1000)
    answer_text: str = Field(max_length=10000)
    duration_ms: int = Field(gt=0)
    answer_seconds_limit: int = 120
    profile: dict[str, Any]
    earlier_answers: list[dict[str, str]] = []
    verified_facts: dict[str, Any] = {}
    rubric: dict[str, Any]
    assessor_guidance: str | None = None


@internal.get("/ping")
async def ping() -> dict[str, str]:
    return {"status": "pong"}


@internal.get("/status")
async def status(settings: SettingsDep) -> dict[str, Any]:
    return {
        "evaluator_provider": settings.llm_provider,
        "evaluator_model": settings.evaluator_model,
        "evaluator_configured": settings.llm_configured,
        "prompt_version": PROMPT_VERSION,
        "transcription": f"deepgram/{settings.deepgram_model}",
        "transcription_configured": bool(settings.deepgram_api_key and settings.deepgram_api_key.get_secret_value()),
    }


@internal.post("/sessions/{session_id}/transcribe")
async def transcribe(session_id: int, body: TranscribeRequest, settings: SettingsDep) -> dict[str, Any]:
    try:
        return {
            "results": await pipeline.transcribe_answers(settings, session_id, [a.model_dump() for a in body.answers])
        }
    except LookupError as e:
        raise HTTPException(404, str(e)) from e


@internal.post("/sessions/{session_id}/evaluate")
async def evaluate(session_id: int, settings: SettingsDep) -> dict[str, Any]:
    try:
        return await pipeline.evaluate_session(settings, session_id)
    except LookupError as e:
        raise HTTPException(404, str(e)) from e


@internal.post("/sessions/{session_id}/turn")
async def turn(session_id: int, body: TurnRequest, settings: SettingsDep) -> dict[str, Any]:
    try:
        return await pipeline.turn(settings, session_id, body.session_question_id, body.answer.model_dump())
    except LookupError as e:
        raise HTTPException(404, str(e)) from e


@internal.post("/evaluate/answer")
async def evaluate_answer(body: ItemRequest, settings: SettingsDep) -> dict[str, Any]:
    try:
        return await pipeline.evaluate_item(settings, body.model_dump())
    except (EvaluationFailed, LLMError) as e:
        raise HTTPException(502, f"evaluation failed: {e}") from e


def create_app() -> FastAPI:
    app = FastAPI(title="InterviewReady AI service", version="0.2.0", docs_url=None, redoc_url=None)
    app.include_router(health_router)
    app.include_router(internal)
    return app


app = create_app()
