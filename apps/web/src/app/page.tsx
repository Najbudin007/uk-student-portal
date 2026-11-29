import Link from "next/link";
import {
  ArrowRight, BadgeCheck, Camera, ClipboardList, FileText, Mic, PlayCircle, ShieldAlert, Timer, Video, GraduationCap, BookOpen,
  Languages, Building2, Sparkles, Lock,
} from "lucide-react";
import { Accordion, AccordionItem, Badge, Button, Card } from "@repo/ui";
import { INTERVIEW_TYPES, QUESTION_BANK } from "@/lib/interview/destinations/gb";
import { RUBRIC } from "@/lib/interview/engine";

const CORE_TYPES = INTERVIEW_TYPES.filter((t) => t.code !== "warm_up");

export default function Landing() {
  return (
    <>
      <Hero />
      <TypesSection />
      <HowItWorks />
      <WhatWeCheck />
      <LevelsSection />
      <Faq />
      <ComingNext />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_80%_0%,var(--ai-soft),transparent_70%),radial-gradient(50%_60%_at_0%_100%,var(--primary-soft),transparent_70%)]" />
      <div className="container-page relative grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.05fr_1fr] lg:py-24">
        <div className="flex flex-col items-start gap-6">
          <Badge tone="primary" icon={false} className="gap-1.5 px-3 py-1"><GraduationCap className="size-3.5" />For Bachelor's and Master's applicants to UK universities</Badge>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.4rem]">
            Rehearse your UK university interview <span className="bg-gradient-to-r from-primary to-ai bg-clip-text text-transparent">before it counts.</span>
          </h1>
          <p className="max-w-xl text-lg text-muted">
            A realistic AI mock of the Pre-CAS, credibility and UKVI interviews: same format, same timers, questions built from your own application. Then a detailed report on exactly what to fix.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button asChild size="lg"><Link href="/interviews/new"><Mic /> Start a mock interview</Link></Button>
            <Button asChild size="lg" variant="secondary"><Link href="/interviews/demo/report"><FileText /> See a sample report</Link></Button>
          </div>
          <ul className="grid gap-2 text-sm text-muted sm:grid-cols-3 sm:gap-4">
            <li className="flex items-center gap-2"><Timer className="size-4 text-primary" />Real timers & rules</li>
            <li className="flex items-center gap-2"><ShieldAlert className="size-4 text-primary" />Catches red flags</li>
            <li className="flex items-center gap-2"><Lock className="size-4 text-primary" />Video stays on your device</li>
          </ul>
        </div>
        <RoomPreview />
      </div>
    </section>
  );
}

/** Static illustration of the interview room (not interactive). */
function RoomPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-lg lg:max-w-none">
      <div className="overflow-hidden rounded-[20px] border border-border bg-surface shadow-2xl shadow-primary/10">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs">
          <span className="font-semibold">Pre-CAS video interview</span>
          <span className="ml-auto flex items-center gap-1.5 font-medium text-danger"><span className="size-2 animate-pulse rounded-full bg-danger" />REC 01:24</span>
        </div>
        <div className="relative aspect-[4/3] bg-gradient-to-br from-[#1b2540] via-[#22305a] to-[#2b1f52]">
          <div className="absolute inset-x-0 bottom-0 top-10 flex items-end justify-center">
            <div className="flex flex-col items-center">
              <div className="size-24 rounded-full bg-white/15 sm:size-28" />
              <div className="mt-2 h-28 w-56 rounded-t-[999px] bg-white/10 sm:w-64" />
            </div>
          </div>
          <div className="absolute left-3 right-3 top-3 rounded-[12px] bg-black/55 p-3 text-white backdrop-blur sm:left-4 sm:right-4 sm:top-4 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">Question 4 of 10 · Tuition & funding</p>
            <p className="mt-1 text-sm font-medium leading-snug sm:text-base">What is your tuition fee for the first year, how much have you paid so far, and how will you pay the rest?</p>
          </div>
          <div className="absolute bottom-3 left-3 right-3 rounded-[10px] bg-black/50 px-3 py-2 text-xs text-white/90 sm:bottom-4 sm:left-4 sm:right-4 sm:text-sm">
            “My first-year tuition is £17,500. I've paid a deposit of £5,000 and my father will pay the balance…”
          </div>
          <div className="absolute right-4 top-[46%] grid size-14 place-items-center rounded-full border-4 border-white/20 text-sm font-semibold text-white sm:size-16">
            <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="white" strokeOpacity=".9" strokeWidth="3" strokeDasharray="97" strokeDashoffset="34" strokeLinecap="round" /></svg>
            1:24
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-4 py-3">
          {Array.from({ length: 10 }).map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 3 ? "bg-primary" : i === 3 ? "bg-primary/50" : "bg-border"}`} />)}
        </div>
      </div>
      <Card className="absolute -bottom-6 -left-2 hidden w-64 flex-col gap-1 p-3 text-sm shadow-xl sm:flex lg:-left-10">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-danger"><ShieldAlert className="size-4" />Red flag caught</span>
        <span>You said <b>£15,000</b>. Your application says tuition is <b>£17,500</b>.</span>
      </Card>
      <Card className="absolute -right-2 -top-5 hidden items-center gap-2 p-3 text-sm shadow-xl sm:flex lg:-right-6">
        <span className="grid size-9 place-items-center rounded-full bg-warning-soft font-semibold text-warning">68</span>
        <span className="leading-tight"><b className="block">Borderline</b><span className="text-xs text-muted">Fix 2 red flags</span></span>
      </Card>
    </div>
  );
}

function TypesSection() {
  return (
    <section className="container-page py-16 sm:py-20">
      <div className="mb-8 max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Three formats, one place</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Practise the interview you're actually facing</h2>
        <p className="mt-2 text-muted">UK universities use different formats. Each mock follows the rules the real one uses, so nothing on the day is a surprise.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {CORE_TYPES.map((t) => (
          <Card key={t.code} className="group flex flex-col gap-4 p-6 transition-shadow hover:shadow-lg">
            <div className="flex items-center justify-between">
              <span className="grid size-11 place-items-center rounded-[12px] bg-primary-soft text-primary">{t.format === "recorded" ? <Video className="size-5" /> : t.code === "uk_ukvi_credibility" ? <Building2 className="size-5" /> : <Mic className="size-5" />}</span>
              <Badge tone={t.format === "recorded" ? "primary" : "ai"} icon={false}>{t.format === "recorded" ? "Recorded" : "Live, with follow-ups"}</Badge>
            </div>
            <div>
              <h3 className="text-lg font-semibold">{t.name}</h3>
              <p className="text-sm text-muted">{t.run_by} · {t.minutes}</p>
            </div>
            <p className="text-sm">{t.explain}</p>
            <ul className="flex flex-1 flex-col gap-1.5 text-sm text-muted">
              {t.what_to_expect.map((w) => <li key={w} className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" />{w}</li>)}
            </ul>
            <Button asChild variant="secondary" className="group-hover:border-primary/50"><Link href={`/interviews/new?type=${t.code}`}>Practise this <ArrowRight /></Link></Button>
          </Card>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { icon: ClipboardList, t: "Tell us about your application", d: "Your university, course, fees, sponsor and background. The interviewer checks every answer against it, just like the real one." },
    { icon: Camera, t: "Check your camera and mic", d: "We test your setup and explain the rules: no notes, no retakes, a timer on every answer." },
    { icon: PlayCircle, t: "Do the interview for real", d: "Questions are read aloud and shown on screen. Speak your answers on camera; we transcribe them as you talk." },
    { icon: Sparkles, t: "Get your report", d: "Readiness verdict, score per criterion, every red flag, and a stronger model answer for each question." },
  ];
  return (
    <section className="border-y border-border bg-surface">
      <div className="container-page py-16 sm:py-20">
        <h2 className="mb-8 text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.t} className="relative flex flex-col gap-3 rounded-[16px] border border-border bg-bg p-6">
              <span className="text-5xl font-semibold text-primary/15">{i + 1}</span>
              <s.icon className="size-6 text-primary" />
              <span className="text-lg font-semibold">{s.t}</span>
              <span className="text-sm text-muted">{s.d}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function WhatWeCheck() {
  const flags = [
    ["Wrong or vague tuition figures", "“It's around £15,000” when your fee is £17,500"],
    ["A funding story that changes", "Father in the application, uncle in the interview"],
    ["Settlement or work-driven intent", "“I want to get PR”, “I'll work full time”"],
    ["Choices made by an agent", "“My agent chose this university”"],
    ["Not knowing your course", "Can't name a single module"],
    ["Visa-rule mistakes", "Working over 20 hours in term, bringing dependants on a taught master's"],
  ];
  return (
    <section className="container-page grid gap-10 py-16 sm:py-20 lg:grid-cols-2">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">What the AI listens for</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Scored like a compliance assessor would score you</h2>
        <p className="mt-2 text-muted">Six criteria, weighted the way credibility assessors weigh them. Communication is about clarity, not your English score.</p>
        <ul className="mt-6 flex flex-col gap-3">
          {RUBRIC.map((r) => (
            <li key={r.key} className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums text-primary">{Math.round(r.weight * 100)}%</span>
              <span className="h-2 shrink-0 rounded-full bg-gradient-to-r from-primary to-ai" style={{ width: `${r.weight * 240}px` }} />
              <span className="text-sm"><b className="font-medium">{r.label}</b></span>
            </li>
          ))}
        </ul>
      </div>
      <Card className="flex flex-col gap-1 p-6">
        <p className="mb-3 flex items-center gap-2 font-semibold"><ShieldAlert className="size-5 text-danger" />Red flags it catches</p>
        {flags.map(([t, e]) => (
          <div key={t} className="flex flex-col border-t border-border py-3 first:border-t-0">
            <span className="font-medium">{t}</span>
            <span className="text-sm text-muted">{e}</span>
          </div>
        ))}
      </Card>
    </section>
  );
}

function LevelsSection() {
  const ug = [QUESTION_BANK.why_course[2]!.text, QUESTION_BANK.academic_background[1]!.text, QUESTION_BANK.accommodation[0]!.text];
  const pg = [QUESTION_BANK.why_course[1]!.text, QUESTION_BANK.study_gap[0]!.text, QUESTION_BANK.career_plans[1]!.text];
  const clean = (q: string) => q.replace("{course}", "this course").replace("{prev_qual}", "previous qualification").replace("{completed_year}", "2024").replace("{city}", "the city").replace("{home_country}", "your country");
  return (
    <section className="border-y border-border bg-surface">
      <div className="container-page py-16 sm:py-20">
        <h2 className="text-3xl font-semibold tracking-tight">Different questions for Bachelor's and Master's</h2>
        <p className="mt-2 max-w-2xl text-muted">Undergraduates get asked about school results and why this subject. Postgraduates get asked about course switches, study gaps and career progression. The mock knows the difference.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {[{ t: "Bachelor's applicants", icon: BookOpen, qs: ug }, { t: "Master's applicants", icon: GraduationCap, qs: pg }].map((x) => (
            <Card key={x.t} className="p-6">
              <p className="mb-4 flex items-center gap-2 font-semibold"><x.icon className="size-5 text-primary" />{x.t}</p>
              <ul className="flex flex-col gap-3">
                {x.qs.map((q) => <li key={q} className="rounded-[12px] bg-surface-2 px-4 py-3 text-sm">“{clean(q)}”</li>)}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="container-page py-16 sm:py-20">
      <h2 className="mb-4 text-3xl font-semibold tracking-tight">Questions students ask</h2>
      <Accordion type="single" collapsible className="max-w-3xl">
        <AccordionItem value="same" title="Is this the same as the real interview?"><p className="text-sm text-muted">It follows the same format: an ID check, questions shown and read aloud, a short time to think, a timer on each answer and no retakes. Live and UKVI mocks add follow-up questions when an answer is vague or doesn't match your application. Each university words its questions differently, so practise the topics, not a script.</p></AccordionItem>
        <AccordionItem value="score" title="If I score “Interview-ready”, will I pass?"><p className="text-sm text-muted">Not necessarily. The score is a practice estimate of how prepared you sound. Real decisions are made by the university or the Home Office, and we can't predict them.</p></AccordionItem>
        <AccordionItem value="video" title="Where does my video go?"><p className="text-sm text-muted">Your recordings never leave your device. They're saved in your browser so you can replay your answers, and you can delete them at any time. Only the text of your answers is sent for feedback.</p></AccordionItem>
        <AccordionItem value="device" title="What do I need?"><p className="text-sm text-muted">A laptop or phone with a camera and microphone, a quiet room and a recent version of Chrome or Edge, which turn your speech into text. On other browsers you can type your answers instead.</p></AccordionItem>
        <AccordionItem value="cas" title="What is a CAS and a Pre-CAS interview?"><p className="text-sm text-muted">A CAS (Confirmation of Acceptance for Studies) is the reference number a UK university gives you to apply for a Student visa. Many universities interview applicants before issuing it, to check you're a genuine student who understands the course and can afford it.</p></AccordionItem>
      </Accordion>
    </section>
  );
}

function ComingNext() {
  return (
    <section className="container-page pb-4">
      <div className="flex flex-col gap-6 overflow-hidden rounded-[20px] bg-gradient-to-br from-primary to-ai p-8 text-white sm:p-10 lg:flex-row lg:items-center">
        <div className="flex-1">
          <h2 className="text-2xl font-semibold sm:text-3xl">Your interview is the last step before your CAS. Make it count.</h2>
          <p className="mt-2 text-white/80">Start with a 5-minute warm-up, or go straight into a full mock.</p>
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/70"><span className="font-semibold text-white/90">Coming next:</span><span className="inline-flex items-center gap-1"><Languages className="size-4" />IELTS & PTE practice</span><span className="inline-flex items-center gap-1"><Building2 className="size-4" />University & course comparison</span></p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90"><Link href="/interviews/new?type=warm_up">Try the warm-up</Link></Button>
          <Button asChild size="lg" variant="secondary" className="border-white/40 bg-transparent text-white hover:bg-white/10"><Link href="/interviews/new">Full mock interview</Link></Button>
        </div>
      </div>
    </section>
  );
}
