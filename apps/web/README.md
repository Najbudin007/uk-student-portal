# apps/web — student portal (UI prototype)

Clickable prototype of every student-facing screen (Phase 1 in depth, Phases 2–4 as working prototypes), built **before the backend** so we can review and brainstorm the product. Everything runs on mock data and mock AI; nothing calls a server.

## Run

```bash
pnpm install          # from the repo root
pnpm --filter @repo/web dev     # http://localhost:3000
# or a production build (faster, no hot-reload):
pnpm --filter @repo/web build && pnpm --filter @repo/web start
```

If the dev server ever shows a hydration warning after you edit `src/lib/mock/data.ts`, restart it. The dataset is generated when the module loads, and hot reload doesn't always re-run it on the server.

## Prototype controls

The **⚗ Prototype** button in the header lets you:
- sign in as **Asha** (Nepal, BSc CSIT 72%, IELTS 6.5 with writing 5.5, £18k budget), or sign out to test guest mode
- switch Phase 2–4 feature flags off to see the **Phase 1 launch** experience
- toggle light/dark theme, reset all local data, and jump to any screen

Real sign-in also works: any valid-length phone number, code `000000`. "Continue with Google" simulates a new Google user.

## Where things live

| Path | What |
|---|---|
| `src/lib/mock/types.ts` | Types mirroring the API resources in `docs/spec/04` (snake_case, `amount_minor`, provenance on every fact). Replace with `packages/api-client` types later. |
| `src/lib/mock/data.ts` | Seeded, deterministic dataset: 21 fictional universities, ~200 courses, including the exact `manchester_msc_cs` fixture from `09 §6.2`. IDs are derived from slugs, so they stay stable when you edit data. |
| `src/lib/search.ts` | Stand-in for `GET /search/courses`: same filter semantics as `04 §5.3` (component-level English matching, NULL-tuition exclusion, disjunctive facets, "remove this filter" suggestion), URL-encoded state, autocomplete. |
| `src/lib/eligibility.ts` | Stand-in for `/courses/{id}/eligibility` and `/cost-estimate`. |
| `src/lib/store.tsx` | Session, shortlists (guest ≤ 20, merged on sign-in), compare (≤ 4), saved searches, recently viewed, flags, all in `localStorage`. |
| `src/lib/mock-ai/` | **Mock AI agents**, one per future ai-service endpoint, returning the same JSON shapes with simulated latency and streaming: `matching.ts` (rule scoring + explanations), `consultancies.ts` (approval-gated query, separate sponsored query), `guidance.ts`, `ielts.ts` (writing rubric heuristics, reading, speaking), `interview.ts` (personalised planner, follow-up engine, contradiction detection, rubric report). `client.ts` holds the shared guardrails: banned-phrase filter and entity validator. |
| `src/components/` | App shell, domain cards (CourseCard, FactMeta, EligibilityChecklist…), filters, test player. |
| `packages/ui` | Design tokens (`10 §2.1`, light + dark) and primitives on Radix. |

### Swapping in the real backend
Each `src/lib/*` / `src/lib/mock-ai/*` function has the same input/output shape as the planned endpoint. Replace a function body with an API-client call; the screens should not need changes.

## Things the mock AI is built to show

- **Matches** inject a fake course ("Royal Imperial Institute"). The entity validator drops it and shows it in the audit trail. The "AI service down" toggle falls back to rule-based reasons.
- **Consultancies** inject "Fake Global Education Ltd". It's dropped. A *suspended* consultancy holds an active sponsored placement, and the approval gate removes it. Suspended, pending and rejected consultancies return 404.
- **Interview**: give a wrong tuition figure, name a different sponsor than you declared, say you want to settle in the UK, or say "my agent chose it". The interviewer follows up and the report flags it.
- **IELTS writing**: insert the sample essay or write your own. Feedback is criterion-level, with clickable highlights and an "improved version" toggle.

## E2E tests

`tests/e2e` holds a Playwright suite (166 tests). It renders every screen as guest and signed in, at 360 px and desktop, and fails on runtime errors or horizontal scroll. It also covers key flows: the canonical Manchester search, guest-shortlist merge on sign-up, the compare cap, empty-state suggestions, the eligibility gap, dropping AI-invented entities, interviewer follow-ups, and estimate labels.

```bash
pnpm --filter @repo/e2e test                       # builds and starts the app itself
CHROME_PATH=/usr/bin/google-chrome BASE_URL=http://localhost:3000 pnpm --filter @repo/e2e test   # reuse a running app and installed Chrome
```
Without `CHROME_PATH`, run `npx playwright install chromium` once first.

## Not yet done (prototype scope)
- Strings aren't in `next-intl` message files yet (`10 §7` requires this from day one). Do it when copy settles.
- No Storybook or Vitest component tests yet. The Playwright suite lives in `tests/e2e` (see below).
- The mock dataset ships in the client bundle (~200 KB first-load JS). It goes away once the real API exists.
- Admin (`apps/admin`) and partner portals are not started.
