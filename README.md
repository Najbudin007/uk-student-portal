# InterviewReady AI — UK Student Portal

UK study-abroad platform: university and course finder, IELTS and PTE preparation, AI university/Pre-CAS/UKVI interview practice, approved-consultancy recommendations and counsellor booking.

## UI prototype (current)
A clickable prototype of the student portal runs on mock data and mock AI. No backend is needed yet.
```bash
pnpm install
pnpm --filter @repo/web dev    # http://localhost:3000, then use the "Prototype" button in the header
```
See `apps/web/README.md` for how it's built, and `docs/BRAINSTORM.md` for the open product questions.

## Docs
- `docs/client/` — client-facing product overview
- `docs/spec/` — implementation spec (start with `00-README.md`)
- `CLAUDE.md` — rules for Claude Code sessions in this repo

## Layout
```
apps/web            Next.js student portal (prototype screens, moving to the API phase by phase)
services/core-api   Laravel 12: source of truth (accounts, question bank, sessions, credits, eSewa/Khalti)
services/ai         FastAPI: follow-ups, transcription, evaluation
packages/           shared UI and config
infra/docker        Postgres and MinIO init for compose.yaml
tests/e2e           Playwright
```

## Run the stack
```bash
docker compose up --build
docker compose exec core-api php artisan migrate --seed
pnpm --filter @repo/web dev
```

Current plan: the MVP in `docs/spec/12-mvp-interview-platform.md`. Phase 0 (services, schema, CI) is described in `docs/spec/13-mvp-architecture-schema.md`.
