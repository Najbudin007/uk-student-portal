# 10 — UI/UX Plan

Goal: a **clean, calm, easy-to-navigate** product that a first-time international student on a mid-range Android phone with patchy 4G can use without help. Every screen should answer three questions at a glance: *Where am I? What matters here? What do I do next?*

Applies to `apps/web` (student), `apps/admin`, `apps/partner`, and later the mobile apps. Read with `04` (Phase 1 behaviour) and `05` (admin).

---

## 1. UX principles

1. **Mobile-first.** Most students arrive on phones. Design at 360 px wide first, then scale up. Every primary action reachable with a thumb.
2. **One primary action per screen.** One filled button; everything else is secondary or a link.
3. **Plain language.** "Tuition per year", not "International fee (annual)". Expand jargon on first use (CAS, Pre-CAS, UKVI) with a tooltip.
4. **Facts look like facts; AI looks like AI.** Verified data shows a small "Verified · 12 Oct 2026" tag. AI-generated text sits in a visually distinct card with an "AI guidance" label. Sponsored content always carries a "Sponsored" label. Never blur these.
5. **Progressive disclosure.** Show the 5 numbers students care about (tuition, IELTS, intake, deadline, city) first. Details sit one tap away.
6. **Never a dead end.** Empty states explain why and offer the next step. Errors say what happened and how to fix it.
7. **Forgiving.** Autosave drafts, undo for removals ("Removed from shortlist · Undo"), confirm only for destructive actions.
8. **Fast feels trustworthy.** Skeletons instead of spinners, optimistic UI for shortlist and compare, no layout shift.
9. **Accessible by default.** WCAG 2.2 AA is a release gate (see §9).
10. **Consistent.** One component library (`packages/ui`) for all three portals; same patterns everywhere.

## 2. Design system (`packages/ui`)

Built on Tailwind + shadcn/ui (Radix primitives) with design tokens as CSS variables so light/dark and future brand tweaks are a token change.

### 2.1 Tokens

Visual direction **"Highlighter"** (decided 2026-12-03): crisp white and ink navy chrome, royal blue for actions, and one bold moment per screen: a highlighter-yellow mark on the student's own quoted words or the one figure that matters, like an assessor marking a transcript. Source of truth: `packages/ui/src/styles.css`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #FFFFFF | #0A1028 | Page background |
| `--surface` | #F4F6FB | #111938 | Sidebars, bands, score panels |
| `--surface-2` | #E9EDF6 | #1A2349 | Tracks, skeleton base, active nav |
| `--border` | #DDE2EE | #263159 | Dividers, inputs, cards |
| `--text` | #0E1736 | #EEF1FA | Body text (ink) |
| `--text-muted` | #556084 | #A1AAC8 | Secondary text |
| `--primary` | #2443E0 | #7B93FF | Primary buttons, links, focus |
| `--primary-fg` | #FFFFFF | #0A1028 | Text on primary |
| `--highlight` | #FFE45C | #F5D547 | Highlighter mark and the dashboard's next-step action only (text on it is always `--highlight-fg` #0E1736) |
| `--success` | #137A3A | #4CC27A | "Meets requirement", verified, score ≥ 75 |
| `--warning` | #9A5800 | #F2B24C | "Gap", stale data, score 55–74 |
| `--danger` | #B42318 | #F97066 | Errors, destructive, red flags |
| `--ai` | #6B3FD4 | #A88BFA | AI labels only (never decoration: violet means "AI estimate") |
| `--sponsored` | #556084 | #A1AAC8 | Sponsored label (neutral on purpose) |

All text/background pairs ≥ 4.5:1 contrast, including each colour on its own `-soft` tint (checked by `packages/ui/scripts/contrast.test.mjs`).

- **Type:** Bricolage Grotesque (500–700) for h1–h3 and display figures, tracking −0.02em; Inter (variable) for everything else. Scale: 12 / 14 / 16 (body) / 18 / 20 / 24 / 30 / 36 / 48, plus a 60–68 px landing hero. Line height 1.5 body, 1.15 headings. Minimum body size 16 px on mobile. Sentence case everywhere: no uppercase or widely tracked labels.
- **Spacing:** 4-px grid (4, 8, 12, 16, 24, 32, 48, 64, 96). Page gutter 16 px mobile, 24 px tablet, 32 px desktop. Max content width 1200 px; reading width 680 px.
- **Radius:** 10 px inputs/buttons, 16 px cards, 24–28 px hero and score panels, 999 px chips and pills.
- **Elevation:** three levels: flat (bands, sidebars), card (hairline border + `--shadow-card`, a soft ink-tinted shadow), raised (`--shadow-raised`: overlays, the report preview, hover on clickable cards).
- **One dark moment per page:** an ink panel (#0E1736) for the single thing that matters most (landing "mistakes it catches", dashboard next step, guide call to action, "What we never do", sign-in side panel). Never more than one in the page content. The student portal footer is also ink, closing every page, with the wordmark as a watermark.
- **Background imagery is drawn, not photographed:** the dotted "assessor's notepad" texture, soft primary and highlighter washes (radial gradients, no blur filters), and product scenes built in code (transcript, report, interview-room signals). Loops only on live things: recording dot, voice waveform, think-time ring.
- **Icons:** Lucide, 20 px, always paired with a text label for actions (icon-only allowed for well-known toggles with `aria-label`).
- **Motion:** one curve, `--ease-out` cubic-bezier(0.22, 1, 0.36, 1); 150 ms for feedback (hover, press scale 0.98), 200–320 ms for things that enter. The highlighter mark may draw in once on load. Honours `prefers-reduced-motion`.
- **Loading:** shimmer, never spinners: `Skeleton` / `SkeletonText` / `SkeletonList` / `SkeletonTable` / `SkeletonPage` for content that is coming, `ShimmerText` for work in progress ("Saving your answer…"), and a light sweep across a busy `Button`.
- **Breakpoints:** `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

### 2.2 Core components

Button (primary / secondary / ghost / destructive; sizes sm/md/lg; loading state), Input, PhoneInput (country picker + libphonenumber formatting), OtpInput (6 boxes), Select, Combobox (async search), Checkbox, Radio, Switch, Slider (dual-thumb range), Stepper (for band scores, 0.5 steps), Chip / FilterChip (removable), Badge (Verified, Stale, Gap, Meets, Sponsored, AI, Scholarship, Placement), Card, CourseCard, UniversityCard, ConsultancyCard, CounsellorCard, FactRow (value + period + academic year + verified tag + source link), EligibilityChecklist, Tabs, Accordion, Sheet (mobile bottom/full-screen), Dialog, Toast (with Undo), Tooltip / Popover, Skeleton, EmptyState, ErrorState, Pagination, Breadcrumbs, Stat, ProgressRing, Timeline, CalendarSlotPicker, AudioRecorder, Waveform, Timer, ScoreBand, AIGuidanceCard, DisclaimerNote, Table (admin: sortable, column toggles, sticky header), DataGrid (admin bulk edit).

Each component ships with Storybook stories, a11y tests (axe), and visual regression snapshots (Chromatic or Playwright screenshots).

## 3. Navigation and information architecture

### 3.1 Student web app

**Signed-out header (desktop):** Logo · Universities · Courses · IELTS · PTE · Interview prep · Counsellors · [Sign in] [Get started]
(Phase-gated items hidden until their flag is on.)

**Signed-in header (desktop):** Logo · Search box (global) · Explore ▾ (Universities, Courses, Compare) · Prepare ▾ (IELTS, PTE, Interview) · Get help ▾ (Consultancies, Counsellors) · ♡ Shortlist (count) · 🔔 · Avatar ▾ (Profile, Bookings, Settings, Sign out)

**Mobile:** compact top bar (logo, search icon, notifications) + **bottom tab bar** with 5 tabs:

| Tab | Contents |
|---|---|
| Home | Dashboard, next steps, deadlines |
| Explore | Search courses/universities, compare |
| Prepare | IELTS, PTE, interview practice (Phase 3+; in Phase 1 shows "Coming soon" with notify-me) |
| Shortlist | Shortlists, saved searches |
| Me | Profile, bookings, settings |

The sitemap mirrors the student journey from the product overview: **Discover → Check eligibility → Prepare → Connect → Track.**

```
Home (/dashboard)
├─ Explore
│  ├─ Course search (/courses)
│  ├─ University list (/universities)
│  │   └─ University detail → Course detail
│  └─ Compare (/compare)
├─ Prepare (Phase 3+)
│  ├─ IELTS (/prep/ielts) → drills, sectional, full mock, results
│  ├─ PTE (/prep/pte)
│  └─ Interview (/interviews) → setup → live session → report
├─ Get help (Phase 2+)
│  ├─ My matches (/matches)
│  ├─ Consultancies (/consultancies) → detail → contact
│  └─ Counsellors (/counsellors) → profile → book → checkout
├─ Shortlist (/shortlist), Saved searches
└─ Me: Profile (/profile), Bookings (/bookings), Settings (/account)
```

Rules: maximum 3 levels deep; breadcrumbs on detail pages (desktop); back button always returns to the previous scroll position and filters (search state in URL, scroll restoration on).

### 3.2 Admin

Left sidebar (collapsible, grouped as in `05 §1`), top bar with country switcher, global Cmd+K search, user menu. Density: compact tables, 14 px base. Every list → detail → edit pattern is identical across entities.

### 3.3 Partner portal (Phase 5)

Left sidebar: Overview · Leads · Bookings · Counsellors · Services & availability · Profile · Performance · Settings.

## 4. Responsive layout rules

| Pattern | Mobile (< 768) | Tablet | Desktop (≥ 1024) |
|---|---|---|---|
| Search results | Full-width cards; "Filters (n)" sticky button opens full-screen sheet | Same, 2-col cards optional | Left filter rail (280 px) + results |
| Detail pages | Single column; key-facts strip scrolls horizontally; sticky bottom bar with Shortlist + Official site | Single column, wider | Main column + sticky right card (eligibility, CTAs) |
| Compare | Swipeable columns, 2 visible; row labels sticky left | 3 visible | Up to 4 side-by-side |
| Tables (admin) | Not supported below 1024 (admin is desktop-first; show a notice) | Usable | Full |
| Dialogs | Become bottom sheets | Dialog | Dialog |

Tap targets ≥ 44 × 44 px. No hover-only interactions.

## 5. Interaction patterns

- **Search-as-you-filter:** filters apply instantly on desktop (debounced 300 ms); on mobile they apply on "Show n results" with a live count in the button.
- **Active filter chips** above results, each removable, plus "Clear all".
- **Shortlist heart:** optimistic toggle, toast with Undo, count bubble in header animates once.
- **Compare tray:** appears at the bottom once 1+ courses are selected: "Compare (2/4) →".
- **Inline validation** on blur, not on every keystroke; error text under the field, linked with `aria-describedby`.
- **Loading:** shimmer skeletons matching the final layout (§2.1); keep old results visible (dimmed) while new ones load. No spinners anywhere, including buttons.
- **Empty states:** illustration-free, short copy + one action. e.g. "No courses match all 7 filters. Removing 'Accommodation' would show 14 courses. [Remove it]".
- **Errors:** friendly title, one-line cause, retry action, request ID in small text for support.
- **Notifications:** toasts for confirmations (4 s), inline banners for page-level issues, notification centre for async events (evaluation ready, deadline reminder).
- **Numbers:** money always "£17,500 / year · 2027/28"; scores "IELTS 6.5 (6.0 in each)"; dates "30 Jun 2027" in the user's locale; relative dates for deadlines ("in 23 days").

## 6. Screen specifications

### 6.1 Sign in / sign up (phone OTP + Google)

One unified flow; no separate "register" page.

**Screen A — Welcome / Sign in** (`/auth/sign-in`)
```
┌──────────────────────────────────────┐
│  [Logo]                              │
│  Sign in or create your account      │
│                                      │
│  [ G  Continue with Google        ]  │  ← secondary style, full width
│                                      │
│  ────────────  or  ────────────      │
│                                      │
│  Mobile number                       │
│  [🇳🇵 +977 ▾][ 98XXXXXXXX        ]  │  ← PhoneInput, inputmode="tel"
│  We'll text you a 6-digit code.      │
│                                      │
│  [        Send code               ]  │  ← primary
│                                      │
│  By continuing you agree to Terms    │
│  and Privacy Policy.                 │
└──────────────────────────────────────┘
```
- Country code preselected from IP (fallback GB), searchable list with flags and dial codes; remembers last used.
- Number formatted as typed; validation message only after blur or submit ("Enter a valid mobile number").
- Turnstile CAPTCHA appears inline only when the API requests it.
- If arriving from a gated action ("Sign in to save this course"), show that context line at the top and return there after sign-in.

**Screen B — Enter code** (`/auth/verify-code`)
```
  Enter the code sent to +977 98•••••12   [Change number]
  [ ][ ][ ][ ][ ][ ]
  Resend code in 0:28
  Didn't get it? [Send via WhatsApp]   (after first resend, where enabled)
```
- 6 boxes, auto-advance, backspace moves back, full paste support, `autocomplete="one-time-code"`, Web OTP API auto-fill on Android Chrome.
- Auto-submits on the 6th digit. Wrong code: boxes shake gently (respecting reduced motion), clear, message "That code didn't match. 4 tries left."
- Lock state: "Too many attempts. Try again in 59 minutes or continue with Google."

**Screen C — Finish setting up** (new users only) (`/auth/finish`)
- Fields: First name, Last name, Country you live in (prefilled from phone code), Email (optional; prefilled and locked if from Google), "Send me tips and updates" (unchecked), Terms checkbox.
- One primary button: "Create account". Then a 3-card optional onboarding: "What do you want to study?", "When do you want to start?", "Do you have an English test score?" — each skippable; answers prefill search filters.

**Account → Sign-in methods:** shows Phone (verified ✓, Change) and Google (Linked ✓ / Link). Unlink disabled with explanation if it's the only method.

### 6.2 Landing page (`/`)
Hero with one search bar ("Course or university") + 3 quick filters (Degree level, City, Intake) → `/courses`. Below: popular subjects (chips), popular cities (cards), "How it works" in 4 steps (Discover, Check, Prepare, Connect), trust strip ("Fees and requirements checked against official university sources — see how"), FAQ, footer with disclaimer.

### 6.3 Course search (`/courses`)
Layout per §4. Filter groups in this order with sensible defaults collapsed after the first three: Subject/course → Degree level → Location → Tuition → Intake → English (IELTS/PTE tabs, "Use my scores" toggle) → Accommodation → Academic → Scholarships → Study mode → More.
Result card (mobile):
```
┌ [logo] University of Northbridge        ♡ ┐
│ MSc Data Science                            │
│ Manchester · 1 year · Full-time             │
│ £17,500/yr  ·  IELTS 6.5 (6.0)  ·  Sep 27   │
│ [Scholarship] [Accommodation]  ✓ Verified   │
│ ☐ Compare                     ✔ You meet English │
└─────────────────────────────────────────────┘
```
Sort control top-right ("Sort: Lowest tuition ▾"). Result count "31 courses". Toggle "Courses / Universities".

### 6.4 University detail
Hero (name, logo, city, type, ranking with source), key stats row, tabs: Overview · Courses · Fees & costs · Accommodation · Scholarships · Sources. Courses tab = mini search scoped to the university.

### 6.5 Course detail
Per `04 §6.4`. Key-facts strip; "Your eligibility" card shows a checklist with ✓ / ! / ? icons and plain-language gaps ("Writing: you need 6.0, you have 5.5 → Practise writing"). Cost estimate as a simple stacked list with "Estimated" label and total. Sticky mobile bottom bar: [♡ Shortlist] [Official course page ↗].

### 6.6 Compare
Rows grouped: Basics · Costs · Requirements · Intakes · Accommodation · Your eligibility. "Highlight differences" toggle hides identical rows. Neutral highlights for lowest cost / earliest intake; no "winner" labels.

### 6.7 Shortlist
Tabs per shortlist (≤ 5) + "New list". Each item: compact course card + status pill dropdown (Considering → Applying → Applied → Offer / Rejected / Withdrawn) + note + deadline countdown. "Changed since you saved" banner on affected items with old → new diff. Kanban view (by status) on desktop as an alternative.

### 6.8 Dashboard (Home)
Top: greeting + profile completeness ring + "Next best step" card (one action, e.g. "Add your IELTS score to see which courses you qualify for"). Then: Upcoming deadlines, Shortlist summary, Saved searches with new results, Recently viewed. Phase 2+: AI matches carousel; Phase 3+: practice progress; Phase 4+: upcoming bookings.

### 6.9 Profile wizard (Phase 2)
6 short steps with a progress bar, one topic per step, "Save and continue later" always visible. Each step ≤ 5 fields. Summary page with edit links.

### 6.10 AI matches (Phase 2)
Tabs Strong · Possible · Reach. Each match card: course card + "Why it fits" (AI card, 2–3 bullets) + "What's missing" (gaps, with action buttons like "Practise Writing") + feedback 👍/👎. Footer note: "Recommendations are guidance, not an admission decision."

### 6.11 Consultancies (Phase 2)
"Recommended for you" section (AI-explained, approved only) and, separately, a clearly labelled "Sponsored" row. Consultancy card: logo, name, destinations, services chips, city / Online badge, rating, "Why this consultancy" (AI card). Detail page: about, services, counsellors, offices, reviews, "Contact" button that opens a consent sheet listing exactly what will be shared.

### 6.12 IELTS / PTE practice (Phase 3–4)
- Hub: skill tiles with current estimated band and target (from shortlist), "Continue where you left off", recommended drill.
- Test player: distraction-free full-screen; persistent header with section, timer (turns amber at 5 min, red at 1 min), question navigator; autosave indicator ("Saved"); no accidental exits (confirm dialog).
- Writing: split view (prompt left, editor right) on desktop; stacked on mobile; live word count.
- Speaking/PTE audio: mic check before starting; clear record/prep countdown; waveform; cannot re-record when exam rules forbid.
- Results: overall band, per-criterion bars, highlighted text with inline comments, "Improved version" toggle, next recommended drill. "Estimated, not an official score" label on every result.

### 6.13 AI interview (Phase 3)
- Setup: choose type (cards with plain explanations), pick course from shortlist, confirm context, mic/camera check, choose voice or text.
- Live: interviewer avatar (abstract, not a real person), large caption of the current question, "Your turn" indicator, live transcript toggle, elapsed time, End button. Network-quality indicator; on drop, auto-reconnect and resume.
- Report: overall score ring, criteria bars, red flags as an alert list linking to the exact transcript moment, strengths/improvements, model answers for weak questions, "Retake" and "Practise this topic" actions.

### 6.14 Counsellors and booking (Phase 4)
List with filters (specialisation, language, price, online/in-person, next available). Profile with services and an availability calendar (week view, user's timezone shown explicitly). Checkout in 3 steps: Slot (with 10-min hold countdown) → Details & what to share → Pay. Confirmation page with "Add to calendar" and meeting link. Bookings list with Reschedule / Cancel showing the refund you'd get before confirming.

### 6.15 Admin key screens
- **Directory home:** data-health cards (verified %, stale, disputed, reports) each linking to a filtered queue.
- **Course editor:** left tabbed form (Details, Intakes, Fees, Requirements, Scholarships), right live preview of the public card; every fact row has inline "Source URL", "Academic year", "Verified" controls; publish checklist blocks publish until complete.
- **Verification queue:** table grouped by university; row actions Verify / Edit & verify / Dispute; keyboard shortcuts (V, E, D, J/K to move).
- **Import wizard:** Upload → Validate (summary + error table) → Review diffs → Apply → Done (with Rollback).
- **Consultancy detail:** status timeline, approval checklist, recommendation settings, sponsored placements, performance chart.

## 7. Content and microcopy

- Voice: friendly, direct, encouraging, never salesy. Second person ("you").
- Never promise outcomes. Banned in UI copy: "guaranteed", "you will get in", "100% visa". (Lint rule over i18n files.)
- Fact labels: "Verified 12 Oct 2026", "May be out of date — check with the university", "Estimate".
- Button verbs: "Send code", "Create account", "Save to shortlist", "Compare", "Start practice", "Book session". Avoid "Submit"/"OK".
- All strings in `next-intl` message files from day one.

## 8. Performance budget (UX-visible)

LCP < 2.5 s (4G, mid-tier Android), INP < 200 ms, CLS < 0.1, route JS < 200 KB gz. Images via Next/Image (AVIF/WebP, responsive sizes), logos as SVG where possible, fonts self-hosted with `font-display: swap`. Prefetch course detail on card hover/viewport.

## 9. Accessibility

- WCAG 2.2 AA: contrast, focus visible (2 px `--primary` ring), keyboard access for everything (filters, sliders, OTP boxes, calendar, test player), skip-to-content link, landmarks, headings in order.
- Forms: labels always visible (no placeholder-only), errors announced via `aria-live`, OTP input exposed as a single labelled group.
- Timers in tests: announce at thresholds; extended-time accommodation option configurable by admins.
- Audio features: captions/transcripts for every listening item and the interviewer; text-mode alternative for interviews.
- Screen-reader tested (NVDA + Chrome, VoiceOver + Safari iOS) for sign-in, search, course detail, shortlist before Phase 1 release.

## 10. Design process and deliverables

| Step | Output | When |
|---|---|---|
| 1. User research | 8–10 interviews with students (NP, IN, NG, BD) + 3 consultancy counsellors; journey map | Before Phase 1 UI build |
| 2. Information architecture | Sitemap (§3), card-sort validation of nav labels | Week 1 |
| 3. Wireframes | Low-fi for Phase 1 screens (§6.1–6.8) mobile + desktop | Week 1–2 |
| 4. Design system | Tokens + core components in Figma and `packages/ui` (Storybook) | Week 2–3 |
| 5. Hi-fi + prototype | Clickable Figma prototype of sign-in → search → detail → shortlist | Week 3–4 |
| 6. Usability testing | 5–6 students per round, tasks: "Sign up with your phone", "Find an MSc in Manchester under £18k you can get into with IELTS 6.5", "Compare two courses", "Save one". Success target ≥ 80% unaided, SUS ≥ 75 | Week 4, repeat each phase |
| 7. Build + QA | Storybook visual tests, Playwright a11y | Ongoing |

Later phases repeat steps 3, 5 and 6 for their screens before build.

## 11. UX acceptance criteria (Phase 1)

1. A new student can sign up with phone + OTP in ≤ 60 s median in usability testing; with Google in ≤ 20 s.
2. The canonical search task (§10 step 6) is completed unaided by ≥ 80% of testers.
3. Every page passes axe with zero serious/critical issues, and keyboard-only completion of sign-in, search, shortlist works.
4. Lighthouse mobile: Performance ≥ 85, Accessibility ≥ 95 on `/`, `/courses`, course detail, `/auth/sign-in`.
5. No horizontal scroll at 360 px on any student page.
6. Every fact shown has a visible verification tag; every AI text block carries the "AI guidance" label; every sponsored item carries "Sponsored".
7. Visual regression snapshots approved for all Phase 1 screens in light and dark mode.
