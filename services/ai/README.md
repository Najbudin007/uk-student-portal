# ai

FastAPI (Python 3.12). Interview follow-ups, transcription orchestration and evaluation (Phases 3–4). Only core-api calls it (`Authorization: Bearer $AI_INTERNAL_TOKEN`). It connects to Postgres as `ai_service`: read-only on core tables, write access only to AI-owned tables (rule 1).

```bash
uv sync && uv run pytest && uv run ruff check . && uv run mypy
uv run uvicorn app.main:app --reload   # GET /healthz, GET /readyz
```
