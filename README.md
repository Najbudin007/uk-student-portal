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

## Planned layout
```
apps/web  apps/admin  apps/partner   Next.js + TypeScript
services/core-api                     Laravel (source of truth)
services/ai                           FastAPI (AI service)
packages/  infra/  tests/
```
Phase 1 (current): student accounts (phone OTP + Google sign-in), UK university directory, search and filters, shortlist, detail pages.
# uk-student-portal
