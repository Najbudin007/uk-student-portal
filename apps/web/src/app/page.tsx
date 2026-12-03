import Link from "next/link";
import { ArrowRight, Building2, Lock, Timer, Mic, Video } from "lucide-react";
import { Accordion, AccordionItem, Button, Mark } from "@repo/ui";
import { HeroVisual } from "@/components/home/hero-visual";
import { HowItWorks } from "@/components/home/how-it-works";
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

/** Section title, left-aligned, with an optional lead line. */
function Heading({ title, lead, invert }: { title: string; lead?: string; invert?: boolean }) {
  return (
    <div className="mb-10 flex max-w-2xl flex-col gap-3 sm:mb-12">
      <h2 className="text-3xl font-semibold sm:text-4xl">{title}</h2>
      {lead && <p className={invert ? "text-lg text-white/70" : "text-lg text-muted"}>{lead}</p>}
    </div>
  );
}

function Hero() {
  const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });
  return (
    <section className="relative isolate overflow-hidden">
      {/* Background: an assessor's dotted notepad, with a soft blue wash behind the report and a highlighter tint below. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(var(--border)_1.2px,transparent_1.2px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_75%_70%_at_65%_45%,black_20%,transparent_75%)]" />
      <div aria-hidden className="absolute -right-40 -top-40 -z-10 size-[44rem] rounded-full bg-[radial-gradient(closest-side,var(--primary-soft),transparent)]" />
      <div aria-hidden className="absolute left-[-14rem] top-[28%] -z-10 size-[34rem] rounded-full bg-[radial-gradient(closest-side,var(--highlight-soft),transparent)] opacity-70" />

      <div className="container-page grid items-center gap-12 pb-20 pt-10 sm:pt-16 lg:grid-cols-[1fr_minmax(0,34rem)] lg:gap-10 lg:pb-28 lg:pt-20">
        <div className="flex flex-col items-start gap-7">
          <p className="enter inline-flex items-center gap-2 rounded-full border border-border bg-bg/80 px-3 py-1.5 text-sm font-medium text-muted shadow-card backdrop-blur" style={d(0)}>
            <span className="size-2 rounded-full bg-success" />For Bachelor's and Master's applicants to UK universities
          </p>
          <h1 className="enter text-[2.75rem] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[4.25rem]" style={d(80)}>
            Rehearse your UK university interview before it counts
          </h1>
          <p className="enter max-w-xl text-lg text-muted sm:text-xl" style={d(180)}>
            Practise the Pre-CAS, credibility or UKVI interview with an AI interviewer. Then see exactly what to fix.
          </p>
          <div className="enter flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center" style={d(280)}>
            <Button asChild size="lg" className="h-13 px-7 text-base shadow-raised"><Link href="/interviews/new"><Mic /> Start a mock interview</Link></Button>
            <Button asChild size="lg" variant="ghost" className="h-13"><Link href="/interviews/guide">Read the interview guide <ArrowRight /></Link></Button>
          </div>
          <ul className="enter flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted" style={d(380)}>
            <li className="flex items-center gap-2"><Timer className="size-4" />Real timers and rules</li>
            <li className="flex items-center gap-2"><Lock className="size-4" />Private recordings, deleted automatically</li>
          </ul>
        </div>
        <HeroVisual />
      </div>
    </section>
  );
}

function Formats({ types }: { types: GuideType[] }) {
  return (
    <section className="container-page py-16 sm:py-24">
      <Heading title="Pick the interview you're facing" lead="Not sure? Your university's invitation email says whether it's a Pre-CAS interview or a UKVI one." />
      <div className="grid gap-4 md:grid-cols-2">
        {types.map((t) => (
          <Link key={t.code} href="/interviews/new"
            className="group flex flex-col gap-4 rounded-[24px] border border-border bg-bg p-7 shadow-card transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised">
            <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-primary">{t.code === "uk_ukvi" ? <Building2 className="size-6" /> : <Video className="size-6" />}</span>
            <h3 className="text-2xl font-semibold">{t.name}</h3>
            <p className="text-sm text-muted">Who runs it: {t.run_by}</p>
            <p className="flex-1">{t.description}</p>
            <span className="inline-flex items-center gap-1.5 font-medium text-primary">Practise this <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** The one dark section: what assessors doubt, with the student's own words under the highlighter. */
function RedFlags() {
  const flags: [string, string, string?][] = [
    ["Vague tuition figures", "It's around £15,000", "when your fee is £17,500"],
    ["A funding story that changes", "My uncle is paying", "when your application says your father"],
    ["Work or settlement as the goal", "I want to get PR"],
    ["Choices made by an agent", "My agent chose this university"],
    ["Not knowing your course", "I don't remember the modules"],
    ["Visa-rule mistakes", "I'll work full time", "while studying, beyond the 20-hour term-time limit"],
  ];
  return (
    <section className="container-page">
      <div className="dark rounded-[28px] bg-[#0e1736] ring-1 ring-inset ring-white/10 px-6 py-14 text-text sm:px-12 sm:py-20">
        <Heading invert title="The mistakes it catches" lead="The things that make assessors doubt an applicant. Communication is scored on clarity, never on accent." />
        <ul className="grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {flags.map(([t, quote, context]) => (
            <li key={t} className="flex flex-col gap-3 border-t border-white/10 pt-5">
              <span className="text-sm font-medium text-white/60">{t}</span>
              <p className="font-display text-xl leading-snug text-white"><Mark>“{quote}”</Mark></p>
              {context && <span className="text-sm text-white/60">{context}</span>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="container-page grid gap-8 py-16 sm:py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
      <div className="flex flex-col gap-3">
        <h2 className="text-3xl font-semibold sm:text-4xl">Questions students ask</h2>
        <p className="text-lg text-muted">Something else? The <Link href="/interviews/guide" className="font-medium text-primary hover:underline">interview guide</Link> covers each topic in detail.</p>
      </div>
      <Accordion type="single" collapsible>
        <AccordionItem value="same" title="Is this the same as the real interview?"><p className="text-muted">It follows the same format: an ID check, questions shown and read aloud, a short time to think, a timer on each answer and no retakes. Live and UKVI mocks add follow-up questions when an answer is vague or doesn't match your application. Each university words its questions differently, so practise the topics, not a script.</p></AccordionItem>
        <AccordionItem value="levels" title="Are the questions different for Bachelor's and Master's?"><p className="text-muted">Yes. Undergraduates are asked about school results and why they chose the subject. Postgraduates are asked about course switches, study gaps and career progression. You choose your level when you set up the interview.</p></AccordionItem>
        <AccordionItem value="score" title="If I score “Interview-ready”, will I pass?"><p className="text-muted">Not necessarily. The score is a practice estimate of how prepared you sound. Real decisions are made by the university or the Home Office, and we can't predict them.</p></AccordionItem>
        <AccordionItem value="video" title="Where does my video go?"><p className="text-muted">Each answer is stored privately so you can replay it; only you can see it, and it's deleted automatically after 90 days (or sooner if you delete it). We turn the sound into text for feedback. Video is never sent to any AI model.</p></AccordionItem>
        <AccordionItem value="device" title="What do I need?"><p className="text-muted">A laptop or phone with a microphone (and ideally a camera), a quiet room and a current version of Chrome, Edge or Safari.</p></AccordionItem>
        <AccordionItem value="cas" title="What is a CAS and a Pre-CAS interview?"><p className="text-muted">A CAS (Confirmation of Acceptance for Studies) is the reference number a UK university gives you to apply for a Student visa. Many universities interview applicants before issuing it, to check you're a genuine student who understands the course and can afford it.</p></AccordionItem>
      </Accordion>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="container-page pb-4">
      <div className="flex flex-col items-start gap-6 rounded-[28px] bg-primary px-6 py-12 text-primary-fg sm:flex-row sm:items-center sm:justify-between sm:px-12 sm:py-14">
        <div className="flex max-w-xl flex-col gap-3">
          <h2 className="text-3xl font-semibold sm:text-4xl">Not sure where to begin?</h2>
          <p className="text-lg text-primary-fg/80">Start with the free 4-question demo. It gets you used to answering on camera against a timer, and shows you a real score.</p>
        </div>
        <Button asChild size="lg" className="h-13 bg-bg px-7 text-base text-text shadow-raised hover:bg-surface"><Link href="/interviews/new">Start the free demo</Link></Button>
      </div>
    </section>
  );
}
