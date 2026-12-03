import Link from "next/link";
import { ArrowRight, BadgeCheck, Building2, ExternalLink, Lightbulb, ShieldCheck, Video } from "lucide-react";
import { Banner, Button } from "@repo/ui";
import { getGuide } from "@/lib/server/content";
import { HeroFact, PageHero } from "@/components/page-hero";
import { InView } from "@/components/home/motion";

export const metadata = { title: "UK university interview guide" };
export const revalidate = 300;

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });

/**
 * The interview guide is built from the approved question bank. A question shows a source only when that source has
 * been verified by our team, and "asked" wording only when the source itself says the question was asked (rule 18).
 */
export default async function Guide() {
  const guide = await getGuide();
  const types = guide?.interview_types ?? [];
  const topics = types.reduce((n, t) => n + t.topics.length, 0);
  const questions = types.reduce((n, t) => n + t.topics.reduce((m, tp) => m + tp.questions.length, 0), 0);
  const highlighted = guide?.tips.filter((t) => t.is_highlighted) ?? [];
  const tips = guide?.tips.filter((t) => !t.is_highlighted) ?? [];
  const toc = [...types.map((t) => ({ id: t.code, label: t.name })), ...(tips.length ? [{ id: "tips", label: "Preparation tips" }] : [])];

  return (
    <>
      <PageHero title="What UK interviews ask, and what they're checking"
        lead="Pre-CAS and UKVI credibility interviews check that you're a genuine student who understands your course, can afford it and plans to study, not to work or settle.">
        {questions > 0 && (
          <div className="flex flex-wrap gap-3">
            <HeroFact value={types.length} label="interview types" />
            <HeroFact value={topics} label="topics" />
            <HeroFact value={questions} label="approved questions" />
          </div>
        )}
      </PageHero>

      <div className="container-page grid gap-12 py-12 sm:py-16 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        {toc.length > 0 && (
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24 flex flex-col gap-1">
              <p className="mb-2 text-sm font-medium">On this page</p>
              {toc.map((t) => <a key={t.id} href={`#${t.id}`} className="rounded-[10px] px-3 py-2 text-sm text-muted transition-colors hover:bg-surface hover:text-text">{t.label}</a>)}
            </div>
          </nav>
        )}

        <div className="flex min-w-0 flex-col gap-14">
          {!guide && <Banner tone="warning">The guide couldn't be loaded right now. Please try again in a minute.</Banner>}

          {highlighted.map((t) => (
            <aside key={t.text} role="note" className="flex gap-4 rounded-[20px] border border-highlight/60 bg-highlight-soft p-5 sm:p-6">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-highlight text-highlight-fg"><Lightbulb className="size-5" aria-hidden /></span>
              <div>
                <p className="text-lg font-medium text-highlight-fg dark:text-text">{t.text}</p>
                {t.source && <p className="mt-1 text-sm text-muted">From {t.source.publisher}</p>}
              </div>
            </aside>
          ))}

          {types.map((type) => (
            <InView as="section" key={type.code} id={type.code} className="flex scroll-mt-24 flex-col gap-6">
              <div className="reveal flex flex-col gap-4 rounded-[24px] border border-border bg-surface p-6 sm:flex-row sm:items-start sm:p-8">
                <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-primary text-primary-fg shadow-card">{type.code === "uk_ukvi" ? <Building2 className="size-6" /> : <Video className="size-6" />}</span>
                <div className="flex flex-col gap-2">
                  <h2 className="text-3xl font-semibold">{type.name}</h2>
                  <p className="text-sm text-muted">Who runs it: {type.run_by}</p>
                  <p className="max-w-2xl text-lg">{type.description}</p>
                </div>
              </div>

              {type.topics.length === 0 ? (
                <div className="reveal flex items-start gap-4 rounded-[20px] border border-dashed border-border p-6" style={d(100)}>
                  <ShieldCheck className="mt-0.5 size-6 shrink-0 text-muted" />
                  <div>
                    <p className="font-medium">Questions coming soon</p>
                    <p className="text-sm text-muted">Our team is still verifying the sources for these questions. They'll appear here once approved.</p>
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {type.topics.map((topic, ti) => (
                    <article key={topic.topic} className="reveal flex flex-col gap-4 rounded-[20px] border border-border bg-bg p-6 shadow-card" style={d(100 + ti * 80)}>
                      <header className="flex items-baseline justify-between gap-3">
                        <h3 className="text-xl font-semibold">{topic.label}</h3>
                        <span className="shrink-0 text-sm tabular-nums text-muted">{topic.questions.length} question{topic.questions.length === 1 ? "" : "s"}</span>
                      </header>
                      <ul className="flex flex-col divide-y divide-border">
                        {topic.questions.map((q) => (
                          <li key={q.text} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                            <span className="font-display text-[1.05rem] leading-snug">“{q.text}”</span>
                            {q.source && (
                              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                <BadgeCheck className="size-3.5 text-success" />{q.source.label}
                                {q.source.url && <a href={q.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">Source<ExternalLink className="size-3" /></a>}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </InView>
          ))}

          {tips.length > 0 && (
            <InView as="section" id="tips" className="flex scroll-mt-24 flex-col gap-6">
              <h2 className="reveal text-3xl font-semibold">Preparation tips</h2>
              <ol className="grid gap-4 sm:grid-cols-2">
                {tips.map((t, i) => (
                  <li key={t.text} className="reveal flex gap-4 rounded-[20px] border border-border bg-bg p-5 shadow-card" style={d(80 + i * 80)}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft font-display font-semibold tabular-nums text-primary">{i + 1}</span>
                    <span className="flex flex-col gap-1"><span>{t.text}</span>{t.source && <span className="text-xs text-muted">From {t.source.publisher}</span>}</span>
                  </li>
                ))}
              </ol>
            </InView>
          )}

          <section className="dark relative isolate overflow-hidden rounded-[28px] bg-[#0e1736] ring-1 ring-inset ring-white/10 p-8 text-text sm:p-12">
            <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(rgb(255_255_255/0.08)_1.2px,transparent_1.2px)] [background-size:24px_24px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex max-w-lg flex-col gap-2">
                <h2 className="text-3xl font-semibold text-white">Now say it out loud</h2>
                <p className="text-lg text-white/70">Practise these against the clock, with feedback on every answer.</p>
              </div>
              <Button asChild size="lg" className="h-13 bg-highlight px-7 text-base text-highlight-fg shadow-none hover:bg-highlight/90"><Link href="/interviews/new">Start the free demo <ArrowRight /></Link></Button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
