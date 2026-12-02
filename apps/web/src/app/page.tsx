import Link from "next/link";
import { ArrowRight, Building2, Lock, ShieldAlert, Timer, Mic, Video } from "lucide-react";
import {
  Accordion, AccordionItem, Button, IllustrationInterview, SpotApplication, SpotCamera, SpotReport, SpotSpeak,
} from "@repo/ui";
import { getGuide, type GuideType } from "@/lib/server/content";

export const revalidate = 300;

export default async function Landing() {
  const guide = await getGuide();
  return (
    <>
      <Hero />
      <HowItWorks />
      {!!guide?.interview_types.length && <Formats types={guide.interview_types} />}
      <RedFlags />
      <Faq />
      <ClosingCta />
    </>
  );
}

function Hero() {
  return (
    <section className="container-page grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:py-24">
      <div className="flex flex-col items-start gap-6">
        <p className="text-sm font-medium text-muted">For Bachelor's and Master's applicants to UK universities</p>
        <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
          Rehearse your UK university interview <span className="text-primary">before it counts.</span>
        </h1>
        <p className="max-w-lg text-lg text-muted">
          Practise the Pre-CAS, credibility or UKVI interview with an AI interviewer. Then see exactly what to fix.
        </p>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
          <Button asChild size="lg"><Link href="/interviews/new"><Mic /> Start a mock interview</Link></Button>
          <Button asChild size="lg" variant="ghost"><Link href="/interviews/guide">Read the interview guide <ArrowRight /></Link></Button>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
          <li className="flex items-center gap-1.5"><Timer className="size-4" />Real timers and rules</li>
          <li className="flex items-center gap-1.5"><Lock className="size-4" />Private recordings, deleted automatically</li>
        </ul>
      </div>
      <IllustrationInterview className="mx-auto max-w-md lg:max-w-none" />
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { Art: SpotApplication, t: "Add your application", d: "University, course, fees and sponsor. Your answers are checked against them." },
    { Art: SpotCamera, t: "Check camera and mic", d: "A quick test, then the rules: no notes, no retakes, a timer on each answer." },
    { Art: SpotSpeak, t: "Answer out loud", d: "Questions are read aloud and shown on screen. You answer on camera." },
    { Art: SpotReport, t: "Read your report", d: "A score for each criterion, backed by quotes from your answers, plus red flags and what to fix." },
  ];
  return (
    <section className="bg-surface">
      <div className="container-page py-16 sm:py-20">
        <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <ol className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {steps.map((s, i) => (
            <li key={s.t} className="flex flex-col items-center gap-3 text-center">
              <s.Art className="w-28" />
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">Step {i + 1}</span>
              <span className="text-lg font-semibold">{s.t}</span>
              <span className="max-w-64 text-sm text-muted">{s.d}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Formats({ types }: { types: GuideType[] }) {
  return (
    <section className="container-page py-16 sm:py-20">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pick the interview you're facing</h2>
        <p className="mt-2 text-muted">Not sure? Your university's invitation email says whether it's a Pre-CAS interview or a UKVI one.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {types.map((t) => (
          <Link key={t.code} href="/interviews/new"
            className="group flex flex-col gap-3 rounded-[12px] border border-border p-6 transition-colors hover:border-primary/50 hover:bg-surface">
            <span className="grid size-10 place-items-center rounded-full bg-primary-soft text-primary">{t.code === "uk_ukvi" ? <Building2 className="size-5" /> : <Video className="size-5" />}</span>
            <h3 className="text-lg font-semibold">{t.name}</h3>
            <p className="text-sm text-muted">Run by {t.run_by}</p>
            <p className="flex-1 text-sm">{t.description}</p>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">Practise this <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function RedFlags() {
  const flags = [
    ["Vague tuition figures", "“It's around £15,000” when your fee is £17,500"],
    ["A funding story that changes", "Father in the application, uncle in the interview"],
    ["Work or settlement as the goal", "“I want to get PR”, “I'll work full time”"],
    ["Choices made by an agent", "“My agent chose this university”"],
    ["Not knowing your course", "Can't name a single module"],
    ["Visa-rule mistakes", "Working over 20 hours a week in term time"],
  ];
  return (
    <section className="bg-surface">
      <div className="container-page py-16 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">The mistakes it catches</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted">The things that make assessors doubt an applicant. Communication is scored on clarity, never on accent.</p>
          <ul className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {flags.map(([t, e]) => (
              <li key={t} className="flex gap-3">
                <ShieldAlert className="mt-0.5 size-5 shrink-0 text-danger" />
                <span><span className="block font-medium">{t}</span><span className="text-sm text-muted">{e}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="container-page py-16 sm:py-20">
      <h2 className="mb-6 text-center text-2xl font-semibold tracking-tight sm:text-3xl">Questions students ask</h2>
      <Accordion type="single" collapsible className="mx-auto max-w-2xl">
        <AccordionItem value="same" title="Is this the same as the real interview?"><p className="pb-3 text-sm text-muted">It follows the same format: an ID check, questions shown and read aloud, a short time to think, a timer on each answer and no retakes. Live and UKVI mocks add follow-up questions when an answer is vague or doesn't match your application. Each university words its questions differently, so practise the topics, not a script.</p></AccordionItem>
        <AccordionItem value="levels" title="Are the questions different for Bachelor's and Master's?"><p className="pb-3 text-sm text-muted">Yes. Undergraduates are asked about school results and why they chose the subject. Postgraduates are asked about course switches, study gaps and career progression. You choose your level when you set up the interview.</p></AccordionItem>
        <AccordionItem value="score" title="If I score “Interview-ready”, will I pass?"><p className="pb-3 text-sm text-muted">Not necessarily. The score is a practice estimate of how prepared you sound. Real decisions are made by the university or the Home Office, and we can't predict them.</p></AccordionItem>
        <AccordionItem value="video" title="Where does my video go?"><p className="pb-3 text-sm text-muted">Each answer is stored privately so you can replay it; only you can see it, and it's deleted automatically after 90 days (or sooner if you delete it). We turn the sound into text for feedback. Video is never sent to any AI model.</p></AccordionItem>
        <AccordionItem value="device" title="What do I need?"><p className="pb-3 text-sm text-muted">A laptop or phone with a microphone (and ideally a camera), a quiet room and a current version of Chrome, Edge or Safari.</p></AccordionItem>
        <AccordionItem value="cas" title="What is a CAS and a Pre-CAS interview?"><p className="pb-3 text-sm text-muted">A CAS (Confirmation of Acceptance for Studies) is the reference number a UK university gives you to apply for a Student visa. Many universities interview applicants before issuing it, to check you're a genuine student who understands the course and can afford it.</p></AccordionItem>
      </Accordion>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="container-page pb-4">
      <div className="flex flex-col items-center gap-4 rounded-[16px] bg-primary-soft px-6 py-12 text-center">
        <h2 className="text-2xl font-semibold tracking-tight">Not sure where to begin?</h2>
        <p className="max-w-md text-muted">Start with the free 4-question demo. It gets you used to answering on camera against a timer, and shows you a real score.</p>
        <Button asChild size="lg"><Link href="/interviews/new">Start the free demo</Link></Button>
      </div>
    </section>
  );
}
