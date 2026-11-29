"""Liveness and readiness checks."""

import asyncio
from typing import Annotated, Literal

import psycopg
import redis.asyncio as aioredis
from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel

from app.config import Settings, get_settings

router = APIRouter()

CheckState = Literal["ok", "error"]


class Health(BaseModel):
    status: Literal["ok"] = "ok"


class Readiness(BaseModel):
    status: Literal["ok", "degraded"]
    checks: dict[str, CheckState]


async def check_database(settings: Settings) -> CheckState:
    try:
        async with await psycopg.AsyncConnection.connect(
            settings.database_url.get_secret_value(), connect_timeout=max(1, int(settings.dependency_timeout_seconds))
        ) as conn:
            await conn.execute("SELECT 1")
        return "ok"
    except Exception:  # any failure means "not ready"
        return "error"


async def check_redis(settings: Settings) -> CheckState:
    client = aioredis.from_url(settings.redis_url, socket_connect_timeout=settings.dependency_timeout_seconds)
    try:
        await client.ping()
        return "ok"
    except Exception:
        return "error"
    finally:
        await client.aclose()


@router.get("/healthz", response_model=Health)
async def healthz() -> Health:
    return Health()


@router.get("/readyz", response_model=Readiness)
async def readyz(response: Response, settings: Annotated[Settings, Depends(get_settings)]) -> Readiness:
    timeout = settings.dependency_timeout_seconds + 1
    try:
        db, cache = await asyncio.wait_for(asyncio.gather(check_database(settings), check_redis(settings)), timeout)
    except TimeoutError:
        db, cache = "error", "error"
    checks: dict[str, CheckState] = {"database": db, "redis": cache}
    ok = all(v == "ok" for v in checks.values())
    if not ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return Readiness(status="ok" if ok else "degraded", checks=checks)
