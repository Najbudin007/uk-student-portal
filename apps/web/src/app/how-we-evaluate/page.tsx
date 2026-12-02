import Link from "next/link";
import { Button } from "@repo/ui";
import { INDEPENDENCE } from "@/lib/legal";
import { getGuide } from "@/lib/server/content";

export const metadata = { title: "How we evaluate your answers" };

const STEPS = [
  ["Your answer is recorded and stored privately", "Each answer is uploaded to private storage. Nobody else can open it; playback links last at most 5 minutes. Recordings are deleted automatically after the retention period, and you can delete them sooner."],
  ["The sound is turned into text", "A speech-to-text service transcribes the audio of each answer. Only the audio is used. If the transcription is unsure about your words, the answer is flagged for a person to check, and it never lowers your English communication score."],
  ["Each answer is assessed on its own", "Our AI evaluator reads the question, the transcript of your answer, your earlier answers and the application you entered, and scores it against a fixed rubric. It never sees your video."],
  ["Every score needs evidence", "For each criterion the evaluator must quote your exact words. We check every quote against your transcript and reject anything you didn't say. Red flags must quote your answer and point to the part of your application or earlier answer they contradict."],
  ["Automatic checks", "Every evaluation is checked before you see it: no promises about your result, no comments on accent or appearance, no scripted answers to memorise. If a check fails, the evaluation is redone; if it fails again, it isn't used."],
  ["The score is calculated, not guessed", "The evaluator gives each criterion a level from 1 to 5. We convert levels to scores with fixed values and combine them with fixed weights. Delivery (length, pace, running out of time) is measured from your timings, so a longer answer never scores higher just for being longer."],
  ["People check the uncertain ones", "Low-confidence evaluations, unclear transcripts and anything you flag go to our review team. If they change a score, your report says \"Reviewed by our team\" and keeps the original."],
] as const;

export const revalidate = 300;

export default async function Page() {
  const rubric = (await getGuide())?.rubric;
  return (
    <article className="container-page flex max-w-[720px] flex-col gap-8 py-10">
      <header>
        <h1 className="text-3xl font-semibold">How we evaluate your answers</h1>
        <p className="mt-3 text-lg text-muted">Consistent, evidence-based feedback you can check for yourself, rather than an impressive-looking number.</p>
      </header>
      <ol className="flex flex-col gap-5">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="flex gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{i + 1}</span>
            <span><span className="block font-semibold">{t}</span><span className="text-muted">{d}</span></span>
          </li>
        ))}
      </ol>
      <section>
        <h2 className="mb-3 text-xl font-semibold">The rubric{rubric ? <span className="ml-2 text-sm font-normal text-muted">{rubric.code} v{rubric.version}</span> : null}</h2>
        {rubric ? (
          <ul className="divide-y divide-border rounded-[12px] border border-border">
            {rubric.criteria.map((c) => (
              <li key={c.key} className="flex items-center gap-3 p-3 text-sm">
                <span className="w-12 shrink-0 font-semibold tabular-nums text-primary">{Math.round(c.weight * 100)}%</span>
                <span><span className="block font-medium">{c.label}</span><span className="text-muted">{c.measures.replace(/ \(rule \d+\)/, "")}</span></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">The rubric couldn't be loaded right now.</p>}
        <p className="mt-2 text-sm text-muted">Readiness: 75 or more is "Interview-ready", 55 to 74 "Getting there", below 55 "Needs work". A serious red flag, or leaving questions unanswered, keeps you at "Getting there" at most. Every report shows the rubric version and the model that scored it.</p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">What we never do</h2>
        <ul className="list-disc pl-5 text-muted">
          <li>Predict or promise an offer, a CAS or a visa.</li>
          <li>Judge your accent, appearance, ethnicity, skin tone, gender, religion or nationality.</li>
          <li>Write answers for you to memorise. We tell you what a strong answer would cover, using your own words.</li>
          <li>Invent facts about your university or course. We only use what you entered and facts our team has verified.</li>
        </ul>
      </section>
      <p className="text-xs text-muted">{INDEPENDENCE}</p>
      <Button asChild className="self-start"><Link href="/interviews/new">Try the free demo</Link></Button>
    </article>
  );
}
