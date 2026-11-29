from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app import health
from app.config import Settings, get_settings
from app.main import create_app


@pytest.fixture
def settings() -> Settings:
    return Settings(internal_token=SecretStr("test-token"), dependency_timeout_seconds=0.5)


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as c:
        yield c


def test_healthz(client: TestClient) -> None:
    assert client.get("/healthz").json() == {"status": "ok"}


def test_internal_routes_reject_missing_and_wrong_tokens(client: TestClient) -> None:
    assert client.get("/v1/ping").status_code == 401
    assert client.get("/v1/ping", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert client.get("/v1/ping", headers={"Authorization": "Basic test-token"}).status_code == 401
    assert client.get("/v1/ping", headers={"Authorization": "Bearer test-token"}).json() == {"status": "pong"}


def test_unset_token_never_authorises(settings: Settings) -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings.model_copy(update={"internal_token": SecretStr("")})
    with TestClient(app) as c:
        assert c.get("/v1/ping", headers={"Authorization": "Bearer "}).status_code == 401


def test_readyz_reports_each_dependency(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def ok(_: Settings) -> str:
        return "ok"

    async def down(_: Settings) -> str:
        return "error"

    monkeypatch.setattr(health, "check_database", ok)
    monkeypatch.setattr(health, "check_redis", ok)
    r = client.get("/readyz")
    assert r.status_code == 200 and r.json() == {"status": "ok", "checks": {"database": "ok", "redis": "ok"}}

    monkeypatch.setattr(health, "check_redis", down)
    r = client.get("/readyz")
    assert r.status_code == 503 and r.json()["checks"] == {"database": "ok", "redis": "error"}
