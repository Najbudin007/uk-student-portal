"""FastAPI entry point. Interview planning and evaluation routes arrive in Phases 3–4 (docs/spec/12 §13)."""

from fastapi import APIRouter, Depends, FastAPI

from app.health import router as health_router
from app.security import require_internal_token

internal = APIRouter(prefix="/v1", dependencies=[Depends(require_internal_token)])


@internal.get("/ping")
async def ping() -> dict[str, str]:
    return {"status": "pong"}


def create_app() -> FastAPI:
    app = FastAPI(title="InterviewReady AI service", version="0.1.0", docs_url=None, redoc_url=None)
    app.include_router(health_router)
    app.include_router(internal)
    return app


app = create_app()
