# Brainstorm notes from the UI prototype

Things that came up while building the clickable prototype (`apps/web`) against the spec. Each one is a product decision for us to make. None of them have been decided in code beyond a sensible placeholder.

## Product questions the prototype raised

1. **Near-miss results.** Asha (IELTS 6.5, writing 5.5) gets **zero** Data Science results once her scores are applied, because every course needs writing 6.0. The spec excludes gaps from results (`04 §5.3`). Should we show a separate "Half a band short" section with a "Practise writing" action? That would connect Discover to Prepare. It may be the strongest product lever we have.
2. **Can a match with a hard gap be "Strong"?** With the default rule weights (`06 §2`), a course with an English gap still scores 78, which is "Strong". Should a mandatory-requirement gap cap the band at "Possible"?
3. **Living costs.** `04 §6.2` says the cost estimate's living line *excludes rent*, but the example `living_cost_guidance` (£1,100/month for Manchester) looks like an all-in figure. The prototype uses ~£600/month excluding rent. Which source do we use, and do we also show the UKVI maintenance figure students must prove?
4. **Interview score format.** A 0–100 "practice score" may read as a pass probability. Bands might be safer for rule 6 ("Needs work / Getting there / Interview-ready"), with the number available on tap.
5. **Foundation and pathway routes (persona Tunde).** Phase 1 has no way to show "Foundation year → BSc" progression or a combined cost. Do we model progression links between courses?
6. **Counsellor pricing currency.** Students in Nepal or Nigeria would pay in GBP. Currency conversion is Phase 5, but booking is Phase 4. Do we need local-currency display (labelled approximate) for bookings?
7. **"Rolling" deadlines.** Some intakes have no deadline. How do we sort and remind for these? The prototype shows "Rolling admissions — apply early" and sorts them last.
8. **University-level English guidance.** When only general guidance exists, courses are excluded from English filters by default (`04 §5.3`). About 4% of courses disappear for users who set a score. Should "include unknown" be the default, with a clear label?
9. **What guests can do.** The prototype lets guests search, shortlist (≤ 20, on this device), compare and read everything. Saved searches, eligibility and AI features ask for sign-in. Is that the right line?
10. **Profile completeness.** Which fields count, and does 100% mean "ready for matching"? The prototype uses 7 checks: name, country, English score, qualification, budget, preferences, intake.
11. **Consent sheet.** Name and contact are forced on when contacting a consultancy. Should students be able to contact anonymously first, through an in-platform message?
12. **Sponsored scope.** The spec only defines sponsored *consultancies*. Will universities or courses ever be sponsored? If so, it needs the same separation rules.

## Spec deviations (deliberate, for the prototype)

- **Build order:** UI first, with mock data and mock AI, at the user's request. This differs from the build order in `00 §5` (backend module by module).
- **Definition of Done (`00 §7`)** doesn't apply yet: no backend, tests, load or security work.
- **i18n:** strings are inline, not in `next-intl` (`10 §7`). Move them once copy is agreed.
- **Domain components** (CourseCard etc.) live in `apps/web` rather than `packages/ui`, because they depend on API types that don't exist yet.
- **Rankings** use a placeholder publisher ("Sample League Table") and are labelled sample.

## Suggested next steps

1. Walk through the prototype together and settle the questions above.
2. Usability test the canonical tasks from `10 §10` step 6 on the prototype. It's realistic enough for 5–6 students.
3. Freeze Phase 1 copy, then move strings to `next-intl`.
4. Start the backend at step 0/1.1 in `00 §5`, replacing `src/lib/*` mocks one endpoint at a time.
