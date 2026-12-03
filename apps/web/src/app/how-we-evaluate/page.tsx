import Link from "next/link";
import { ArrowRight, AudioLines, BadgeCheck, Calculator, EyeOff, Lock, Quote, ShieldCheck, Users, X } from "lucide-react";
import { Button } from "@repo/ui";
import { INDEPENDENCE } from "@/lib/legal";
import { getGuide } from "@/lib/server/content";
import { PageHero } from "@/components/page-hero";
import { InView } from "@/components/home/motion";

export const metadata = { title: "How we evaluate your answers" };
export const revalidate = 300;

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });

const STEPS = [
  [Lock, "Your answer is recorded and stored privately", "Each answer is uploaded to private storage. Nobody else can open it; playback links last at most 5 minutes. Recordings are deleted automatically after the retention period, and you can delete them sooner."],
  [AudioLines, "The sound is turned into text", "A speech-to-text service transcribes the audio of each answer. Only the audio is used. If the transcription is unsure about your words, the answer is flagged for a person to check, and it never lowers your English communication score."],
  [EyeOff, "Each answer is assessed on its own", "Our AI evaluator reads the question, the transcript of your answer, your earlier answers and the application you entered, and scores it against a fixed rubric. It never sees your video."],
  [Quote, "Every score needs evidence", "For each criterion the evaluator must quote your exact words. We check every quote against your transcript and reject anything you didn't say. Red flags must quote your answer and point to the part of your application or earlier answer they contradict."],
  [ShieldCheck, "Automatic checks", "Every evaluation is checked before you see it: no promises about your result, no comments on accent or appearance, no scripted answers to memorise. If a check fails, the evaluation is redone; if it fails again, it isn't used."],
  [Calculator, "The score is calculated, not guessed", "The evaluator gives each criterion a level from 1 to 5. We convert levels to scores with fixed values and combine them with fixed weights. Delivery (length, pace, running out of time) is measured from your timings, so a longer answer never scores higher just for being longer."],
  [Users, "People check the uncertain ones", "Low-confidence evaluations, unclear transcripts and anything you flag go to our review team. If they change a score, your report says \"Reviewed by our team\" and keeps the original."],
] as const;

const NEVER = [
  "Predict or promise an offer, a CAS or a visa.",
  "Judge your accent, appearance, ethnicity, skin tone, gender, religion or nationality.",
  "Write answers for you to memorise. We tell you what a strong answer would cover, using your own words.",
  "Invent facts about your university or course. We only use what you entered and facts our team has verified.",
];

/** Steps of the primary blue for the rubric's stacked bar: the heaviest criterion is the most saturated. */
const SHADES = [1, 0.85, 0.7, 0.55, 0.42, 0.3, 0.2];

export default async function Page() {
  const rubric = (await getGuide())?.rubric;
  const criteria = [...(rubric?.criteria ?? [])].sort((a, b) => b.weight - a.weight);
  return (
    <>
      <PageHero title="How we evaluate your answers" lead="Consistent, evidence-based feedback you can check for yourself, rather than an impressive-looking number.">
        <ul className="flex flex-wrap gap-3 text-sm">
          {([[Quote, "Every score quotes your own words"], [EyeOff, "Video is never sent to any AI model"], [Users, "People check the uncertain ones"]] as const).map(([Icon, t]) => (
            <li key={t} className="flex items-center gap-2 rounded-full border border-border bg-bg/80 px-4 py-2 font-medium shadow-card backdrop-blur"><Icon className="size-4 text-primary" />{t}</li>
          ))}
        </ul>
      </PageHero>

      <article className="container-page flex max-w-4xl flex-col gap-20 py-14 sm:py-20">
        {/* From recording to report, in order. */}
        <InView as="section" className="flex flex-col gap-8">
          <h2 className="reveal text-3xl font-semibold sm:text-4xl">From your answer to your report</h2>
          <ol className="relative flex flex-col gap-4">
            <span aria-hidden className="absolute bottom-6 left-6 top-6 w-px bg-border" />
            <span aria-hidden className="reveal-grow-y absolute bottom-6 left-6 top-6 w-px bg-primary" style={d(200)} />
            {STEPS.map(([Icon, t, body], i) => (
              <li key={t} className="reveal relative flex gap-5" style={d(150 + i * 110)}>
                <span className="relative z-10 grid size-12 shrink-0 place-items-center rounded-full border border-border bg-bg text-primary shadow-card"><Icon className="size-5" /></span>
                <div className="flex flex-1 flex-col gap-1.5 rounded-[20px] border border-border bg-bg p-5 shadow-card">
                  <span className="text-sm tabular-nums text-muted">Step {i + 1}</span>
                  <span className="text-lg font-semibold">{t}</span>
                  <span className="text-muted">{body}</span>
                </div>
              </li>
            ))}
          </ol>
        </InView>

        {/* The rubric, as weights you can see. */}
        <InView as="section" className="flex flex-col gap-6">
          <div className="reveal flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-3xl font-semibold sm:text-4xl">The rubric</h2>
            {rubric && <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-sm text-muted"><BadgeCheck className="size-4 text-success" />{rubric.code} v{rubric.version}</span>}
          </div>
          {rubric ? (
            <div className="reveal flex flex-col gap-6 rounded-[24px] border border-border bg-surface p-6 sm:p-8" style={d(100)}>
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted">How much each criterion counts towards your score</p>
                <div className="flex h-4 w-full overflow-hidden rounded-full" role="img" aria-label={criteria.map((c) => `${c.label} ${Math.round(c.weight * 100)}%`).join(", ")}>
                  {criteria.map((c, i) => (
                    <span key={c.key} className="reveal-grow h-full border-r-2 border-surface bg-primary last:border-r-0" style={{ width: `${c.weight * 100}%`, opacity: SHADES[i] ?? 0.2, ...d(300 + i * 90) }} />
                  ))}
                </div>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {criteria.map((c, i) => (
                  <li key={c.key} className="flex gap-4 rounded-[16px] bg-bg p-4 shadow-card">
                    <span className="flex w-14 shrink-0 flex-col items-start gap-1.5">
                      <span className="font-display text-2xl font-semibold tabular-nums">{Math.round(c.weight * 100)}%</span>
                      <span className="h-1.5 w-full rounded-full bg-primary" style={{ opacity: SHADES[i] ?? 0.2 }} />
                    </span>
                    <span className="flex flex-col gap-0.5"><span className="font-medium">{c.label}</span><span className="text-sm text-muted">{c.measures.replace(/ \(rule \d+\)/, "").replace(/\. Never accent$/, ", never accent")}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="text-sm text-muted">The rubric couldn't be loaded right now.</p>}

          {/* Readiness bands on the 0–100 scale. */}
          <div className="reveal flex flex-col gap-4 rounded-[24px] border border-border bg-bg p-6 shadow-card sm:p-8" style={d(200)}>
            <h3 className="text-xl font-semibold">What your score means</h3>
            <div className="flex flex-col gap-2">
              <div className="flex h-3 w-full overflow-hidden rounded-full">
                <span className="h-full bg-danger" style={{ width: "55%" }} />
                <span className="h-full border-x-2 border-bg bg-warning" style={{ width: "20%" }} />
                <span className="h-full bg-success" style={{ width: "25%" }} />
              </div>
              <div className="relative h-5 text-xs tabular-nums text-muted">
                <span className="absolute left-0">0</span>
                <span className="absolute -translate-x-1/2" style={{ left: "55%" }}>55</span>
                <span className="absolute -translate-x-1/2" style={{ left: "75%" }}>75</span>
                <span className="absolute right-0">100</span>
              </div>
            </div>
            <ul className="grid gap-3 text-sm sm:grid-cols-3">
              <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-danger" /><span><span className="font-medium">Needs work</span> <span className="text-muted">below 55</span></span></li>
              <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-warning" /><span><span className="font-medium">Getting there</span> <span className="text-muted">55 to 74</span></span></li>
              <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-success" /><span><span className="font-medium">Interview-ready</span> <span className="text-muted">75 or more</span></span></li>
            </ul>
            <p className="text-sm text-muted">Readiness: 75 or more is "Interview-ready", 55 to 74 "Getting there", below 55 "Needs work". A serious red flag, or leaving questions unanswered, keeps you at "Getting there" at most. Every report shows the rubric version and the model that scored it.</p>
          </div>
        </InView>

        {/* The guardrails: the page's one dark moment. */}
        <section className="dark relative isolate overflow-hidden rounded-[28px] bg-[#0e1736] ring-1 ring-inset ring-white/10 p-8 text-text sm:p-12">
          <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(rgb(255_255_255/0.08)_1.2px,transparent_1.2px)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom_left,black,transparent_70%)]" />
          <h2 className="mb-8 text-3xl font-semibold text-white sm:text-4xl">What we never do</h2>
          <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {NEVER.map((t) => (
              <li key={t} className="flex gap-4 border-t border-white/10 pt-5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-danger/20 text-danger"><X className="size-4" strokeWidth={2.5} /></span>
                <span className="text-white/85">{t}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-col items-start gap-6">
          <p className="max-w-2xl text-xs text-muted">{INDEPENDENCE}</p>
          <Button asChild size="lg" className="h-13 px-7 text-base"><Link href="/interviews/new">Try the free demo <ArrowRight /></Link></Button>
        </div>
      </article>
    </>
  );
}
