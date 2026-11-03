# InterviewReady AI
### Your complete UK study-abroad preparation platform

*Product overview for clients and partners · Version 1.0 · November 2026*

---

## What is InterviewReady AI?

Picture a student in Kathmandu, Lagos or Dhaka who wants to study in the UK. Today they juggle a dozen browser tabs. One for university rankings. Another for fees. A YouTube channel for IELTS tips, a WhatsApp group for visa interview questions, and a consultancy they found through a friend of a friend. Nothing talks to anything else.

InterviewReady AI pulls all of that into one place.

Students discover UK universities, compare courses and real costs, prepare for IELTS and PTE, rehearse their university and visa credibility interviews with an AI interviewer, and then connect with a verified consultancy or counsellor when they need a human. One account. One profile. One journey.

**Discover. Prepare. Connect. Apply.**

---

## Who is it for?

| Audience | What they get |
|---|---|
| **International students** | A single place to research UK universities, check whether they meet entry requirements, prepare for English tests and interviews, and book expert help. |
| **Education consultancies** | A trusted channel to reach students who are already informed and prepared, with clear lead tracking and bookings. |
| **Professional counsellors** | A profile, a booking calendar and students who arrive knowing what they need. |
| **Platform administrators** | Full control over university data, approved consultancies, recommendation rules, exam content and AI behaviour. |

---

## The six modules

### 1. UK University Finder
A proper searchable directory, not a list of names. Students filter by city, region, tuition budget, course, degree level, intake month, accommodation, IELTS and PTE scores, academic entry criteria, scholarships and study mode, and they can combine all of those at once.

> *"Show me MSc Computer Science courses in Manchester, under £18,000 a year, starting in September, with university accommodation, where my IELTS 6.5 is enough."*

Each university page covers the overview and location, the course catalogue, fees and extra costs, entry requirements per course, English test requirements, intakes and deadlines, accommodation costs, scholarships, official links, and the date each important fact was last verified.

### 2. IELTS Preparation
Practice for all four skills: Speaking, Writing, Reading and Listening. Students take short skill drills, sectional mocks and full timed mock tests. AI gives band-style feedback on speaking and writing, with specific suggestions rather than a vague score.

### 3. PTE Preparation
PTE Academic task practice with AI evaluation for speaking and writing tasks, plus full-length mock tests and progress analytics.

### 4. AI University Interview
Personalised practice for the conversations that decide so many applications: university credibility interviews, Pre-CAS interviews and UKVI credibility interviews. The AI interviewer asks follow-up questions based on the student's own course, university and finances, then scores clarity, consistency and confidence.

### 5. Professional Counselling
Students browse counsellor profiles, look at specialisations and reviews, choose a service and book a slot, online or in person where offered. Rescheduling, cancellations and payments are all handled inside the platform.

### 6. AI Consultancy Recommendations
The AI suggests consultancies that suit the student's course, budget and location. Here's the important bit: it only ever picks from consultancies that our administrators have reviewed and approved. It cannot invent one, and it cannot surface one that has been suspended.

---

## How the AI guides each student

A student fills in their profile once: academic background, preferred course, budget, English score, target intake and career goals. From there the AI can:

1. Find courses that look like a good fit for their profile and budget.
2. Explain *why* each course is a match, in plain language.
3. Point out gaps, such as an IELTS Writing score that's half a band short.
4. Recommend targeted IELTS or PTE practice to close those gaps.
5. Build a personal interview preparation plan.
6. Suggest approved consultancies or counsellors who specialise in that area.

**Example.** A student wants an MSc in Data Science in England, has a £18,000 budget, IELTS 6.0, and is aiming for September. The platform shortlists affordable courses, flags the ones that need IELTS 6.5, recommends Speaking and Writing practice, schedules credibility interview prep, and shows a few approved consultancies that handle UK postgraduate applications.

### What the AI will never do
- Guarantee admission or a visa outcome.
- Present an estimate as a confirmed university requirement.
- Recommend a consultancy that isn't approved on the platform.
- Disguise a paid listing as an objective recommendation.

Every recommendation keeps a record of the rule and reasoning behind it, so it can be audited later.

---

## Facts versus recommendations

This is the principle that runs underneath everything.

- **University facts** (fees, requirements, intakes) come from verified university sources. Each one stores the source link, the academic year and the date someone last checked it.
- **Consultancy suggestions** come only from our approved database.
- **The AI** explains and personalises those facts. It doesn't make them up.

Sponsored or featured listings are always labelled as such and kept separate from the relevance ranking.

---

## Simple, secure sign-in

No passwords to remember. Students sign in with their **mobile number and a one-time code** sent by text message, or with one tap using their **Google account**. New students are set up in under a minute, and they can link both methods so they're never locked out.

---

## Clean and easy to use

We're designing for a student on a mid-range phone with patchy mobile data, because that's who most of our users are.

- **Mobile-first.** Everything works comfortably on a small screen, with a simple bottom menu: Home, Explore, Prepare, Shortlist, Me.
- **The important numbers first.** Tuition, English score, intake, deadline and city on every course card. Details are one tap away.
- **Clear labels.** Verified facts show when they were checked. AI suggestions are marked as AI guidance. Paid listings are marked as sponsored.
- **No dead ends.** If a search finds nothing, the platform tells you which filter to relax.
- **Accessible.** Built to WCAG 2.2 AA so it works with screen readers and keyboards, with captions and text alternatives for audio.

---

## The student journey

1. **Create a profile.** Academic history, budget, English level, preferred intake.
2. **Explore universities.** Search, filter, compare and shortlist.
3. **Check eligibility.** See academic, financial and English requirements side by side with your profile.
4. **Get a preparation plan.** IELTS or PTE practice, interview prep, personalised next steps.
5. **Find an approved consultancy.** Browse verified consultancies and their counsellors.
6. **Book a counsellor.** Pick a service and a time.
7. **Track progress.** Practice scores, shortlists, bookings and recommendations in one dashboard.

---

## The admin dashboard

The admin dashboard is a first-class product, not an afterthought. University data goes stale quickly, so the people maintaining it need good tools.

| Area | What admins can do |
|---|---|
| Universities and courses | Add, import, update and verify universities, courses, fees, requirements and intakes |
| Accommodation | Manage accommodation options and costs |
| Consultancies | Approve, suspend, configure services, regions and recommendation priority |
| Counsellors | Profiles, specialisations and availability |
| Recommendation settings | Rules, weights, eligibility and sponsored placements |
| Bookings | Appointments, cancellations and disputes |
| AI configuration | Prompts, models and policies |
| Exam content | IELTS and PTE formats, question banks and scoring |
| Analytics | Users, conversions, bookings and AI cost |

Team roles include Super Admin, University Data Manager, Consultancy Manager, Counsellor and Support Staff, each seeing only what they need.

---

## Built to scale

The platform is designed from day one for **tens of thousands of students using it at the same time**, for example during results season or right before a September intake deadline.

- A modern web app (Next.js) for students, consultancies and admins, with mobile apps to follow.
- A dedicated core API (Laravel) that owns every business rule, booking and payment.
- A separate AI service (Python) for interviews, evaluations and recommendations, so a spike in AI usage never slows down search or bookings.
- PostgreSQL with vector search, Redis caching and queues, and cloud object storage for recordings and documents.
- Every module ships with automated tests, smoke tests, load tests and a security review before it goes live.

---

## Where we're starting, and where we're going

**Launch destination: United Kingdom.** UK universities, courses, fees, accommodation, intakes, UK-specific interview preparation and UK-focused consultancies.

**Next destinations:** Australia, Canada and New Zealand, switched on once their university data, admission workflows and consultancy networks are ready. The platform is already built to support multiple countries, so expansion is a configuration and data exercise rather than a rebuild.

### Release plan

| Phase | What launches |
|---|---|
| **1** | Student accounts, UK university directory, course search, filters, shortlist, university detail pages |
| **2** | Student profiling, AI university matching, approved consultancy recommendations |
| **3** | AI university interview preparation and IELTS mock tests |
| **4** | PTE preparation and professional counsellor booking |
| **5** | Advanced AI study plans, consultancy portals, analytics, new destinations |

Web comes first. Mobile apps follow once the web experience is proven.

---

*InterviewReady AI provides guidance and preparation tools. It does not guarantee university admission or visa approval. University information is sourced from official university publications and shows its last verified date; students should always confirm details with the university before applying.*
