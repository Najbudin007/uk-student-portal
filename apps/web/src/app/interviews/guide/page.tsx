import Link from "next/link";
import { ArrowRight, ExternalLink, XCircle, CheckCircle2 } from "lucide-react";
import { Button, Card } from "@repo/ui";
import { CATEGORY_LABEL, FACTS, INTERVIEW_TYPES, QUESTION_BANK } from "@/lib/interview/destinations/gb";
import type { Category } from "@/lib/interview/types";
import { PracticeTip } from "@/components/interview/practice-tip";

export const metadata = { title: "UK university interview guide" };

const TIPS: Partial<Record<Category, string>> = {
  why_uk: "Compare concretely: course length, content, recognition. Avoid “the UK has a good education system” with nothing behind it.",
  why_university: "Name the other universities you considered and one specific reason this one won: a module, a placement, the city, the cost.",
  course_content: "Know 3–4 core modules by name, the course length, start date and how it's assessed. This is the most common gap.",
  finances: "Know your exact tuition, deposit paid, balance and who pays. Every figure must match your documents.",
  sponsor: "Know your sponsor's job, rough income and how long the money has been in the account (at least 28 days).",
  living_costs: "Know the maintenance figure for your city and a realistic monthly budget, including rent.",
  career_plans: "Name a job title, two employers in your home country and why this degree helps. “Maybe stay in the UK” is a red flag.",
  study_gap: "Explain every gap with dates and what you did. Unexplained gaps are a common reason for extra checks.",
  ties_home: "Family, property, a job offer or a business. Concrete reasons you'll return.",
  visa_rules: "Up to 20 hours a week in term time at degree level. Never say you'll need to work to afford your studies.",
};

const fill = (t: string) => t.replace(/\{first_name\}/g, "Asha").replace(/\{home_country\}/g, "your home country").replace(/\{university\}/g, "the university")
  .replace(/\{course\}/g, "this course").replace(/\{city\}/g, "the city").replace(/\{prev_qual\}/g, "previous qualification").replace(/\{completed_year\}/g, "2024");

export default function Guide() {
  const cats = Object.keys(QUESTION_BANK) as Category[];
  return (
    <div className="container-page flex max-w-4xl flex-col gap-10 py-8 sm:py-12">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Interview guide</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">What UK universities ask, and what they're checking</h1>
        <p className="mt-3 text-lg text-muted">Credibility and Pre-CAS interviews check that you're a genuine student who understands your course, can afford it and plans to study, not to work or settle. Here's every topic, with real-style questions.</p>
      </header>

      <PracticeTip />

      <section className="grid gap-3 md:grid-cols-3">
        {INTERVIEW_TYPES.filter((t) => t.code !== "warm_up").map((t) => (
          <Card key={t.code} className="flex flex-col gap-2 p-5">
            <p className="font-semibold">{t.name}</p>
            <p className="text-xs text-muted">{t.run_by} · {t.minutes}</p>
            <ul className="flex-1 list-disc pl-4 text-sm text-muted">{t.what_to_expect.map((w) => <li key={w}>{w}</li>)}</ul>
            <Link href={`/interviews/new?type=${t.code}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Practise <ArrowRight className="size-4" /></Link>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Card className="p-5"><p className="mb-2 flex items-center gap-2 font-semibold text-success"><CheckCircle2 className="size-5" />What passes</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm"><li>Direct answers first, then one specific detail</li><li>Figures and names that match your documents</li><li>Your own words, not a memorised script</li><li>A clear plan that links your past, this course and a job at home</li><li>Saying “I'm not sure” honestly rather than guessing</li></ul></Card>
        <Card className="p-5"><p className="mb-2 flex items-center gap-2 font-semibold text-danger"><XCircle className="size-5" />What fails</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm"><li>Not knowing your fee, modules or course length</li><li>A sponsor or funding story that changes</li><li>“My agent chose it for me”</li><li>Talking about settling, PR or working to pay fees</li><li>Reading from notes, or long silences</li></ul></Card>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-semibold">Topics and example questions</h2>
        <div className="flex flex-col gap-3">
          {cats.map((c) => (
            <details key={c} className="group rounded-[14px] border border-border bg-bg">
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-medium">{CATEGORY_LABEL[c]}<span className="text-xs text-muted group-open:hidden">{QUESTION_BANK[c].length} questions</span></summary>
              <div className="flex flex-col gap-3 border-t border-border p-4">
                <ul className="flex flex-col gap-2">{QUESTION_BANK[c].map((v) => <li key={v.text} className="rounded-[10px] bg-surface px-3 py-2 text-sm">“{fill(v.text)}”{v.level && <span className="ml-2 text-xs text-muted">({v.level === "postgraduate" ? "Master's" : "Bachelor's"})</span>}</li>)}</ul>
                {TIPS[c] && <p className="text-sm"><b>Tip: </b>{TIPS[c]}</p>}
              </div>
            </details>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-2xl font-semibold">Official figures to know</h2>
        <p className="mb-4 text-sm text-muted">From GOV.UK. Rules change, so always check the source before your interview.</p>
        <ul className="grid gap-2 md:grid-cols-2">
          {FACTS.map((f) => (
            <li key={f.key} className="rounded-[12px] border border-border p-4 text-sm">
              <p className="font-medium">{f.label}</p><p className="text-muted">{f.value}</p>
              <p className="mt-1 text-xs text-muted">Last verified {new Date(f.verified_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · <a className="inline-flex items-center gap-0.5 text-primary hover:underline" href={f.source_url} target="_blank" rel="noopener">Source <ExternalLink className="size-3" /></a></p>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="lg"><Link href="/interviews/new">Start a mock interview</Link></Button>
        <Button asChild size="lg" variant="secondary"><Link href="/interviews/demo/report">See a sample report</Link></Button>
      </div>
    </div>
  );
}
