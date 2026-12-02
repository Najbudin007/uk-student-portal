import Link from "next/link";
import { ExternalLink, Lightbulb } from "lucide-react";
import { Banner, Button, Card } from "@repo/ui";
import { getGuide } from "@/lib/server/content";

export const metadata = { title: "UK university interview guide" };
export const revalidate = 300;

/**
 * The interview guide is built from the approved question bank. A question shows a source only when that source has
 * been verified by our team, and "asked" wording only when the source itself says the question was asked (rule 18).
 */
export default async function Guide() {
  const guide = await getGuide();
  return (
    <div className="container-page flex max-w-4xl flex-col gap-10 py-8 sm:py-12">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Interview guide</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">What UK interviews ask, and what they're checking</h1>
        <p className="mt-3 text-lg text-muted">Pre-CAS and UKVI credibility interviews check that you're a genuine student who understands your course, can afford it and plans to study, not to work or settle.</p>
      </header>

      {!guide && <Banner tone="warning">The guide couldn't be loaded right now. Please try again in a minute.</Banner>}

      {guide?.tips.filter((t) => t.is_highlighted).map((t) => (
        <aside key={t.text} role="note" className="flex gap-3 rounded-[14px] border-l-4 border-warning bg-warning-soft p-4 sm:p-5">
          <Lightbulb className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div>
            <p className="text-base font-medium">{t.text}</p>
            {t.source && <p className="mt-1 text-xs text-muted">From {t.source.publisher}</p>}
          </div>
        </aside>
      ))}

      {guide?.interview_types.map((type) => (
        <section key={type.code} className="flex flex-col gap-4">
          <div>
            <h2 className="text-2xl font-semibold">{type.name}</h2>
            <p className="text-sm text-muted">Run by {type.run_by}</p>
            <p className="mt-2">{type.description}</p>
          </div>
          {type.topics.length === 0 ? (
            <p className="text-sm text-muted">Our team is still verifying the sources for these questions. They'll appear here once approved.</p>
          ) : (
            <div className="grid gap-3">
              {type.topics.map((topic) => (
                <Card key={topic.topic} className="p-5">
                  <h3 className="mb-3 font-semibold">{topic.label}</h3>
                  <ul className="flex flex-col gap-3">
                    {topic.questions.map((q) => (
                      <li key={q.text} className="flex flex-col gap-0.5 text-sm">
                        <span>“{q.text}”</span>
                        {q.source && (
                          <span className="text-xs text-muted">
                            {q.source.label}{q.source.url && <> · <a href={q.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">source<ExternalLink className="size-3" /></a></>}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </section>
      ))}

      {!!guide?.tips.filter((t) => !t.is_highlighted).length && (
        <section>
          <h2 className="mb-3 text-2xl font-semibold">Preparation tips</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {guide.tips.filter((t) => !t.is_highlighted).map((t) => <li key={t.text}>{t.text}{t.source && <span className="text-xs text-muted"> ({t.source.publisher})</span>}</li>)}
          </ul>
        </section>
      )}

      <Card className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center">
        <p className="flex-1 font-medium">Practise these out loud, against the clock, with feedback on every answer.</p>
        <Button asChild><Link href="/interviews/new">Start the free demo</Link></Button>
      </Card>
    </div>
  );
}
