"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, FileText, Mic, Wallet } from "lucide-react";
import { Banner, Button, IllustrationProgress, SectionHeading } from "@repo/ui";
import { Loading, SignInGate } from "@/components/domain";
import { HistoryList, ProgressPanel } from "@/components/interview/history";
import { getProgress } from "@/lib/interview/client";
import { api } from "@/lib/api";
import type { Progress } from "@/lib/interview/types";
import { useStore } from "@/lib/store";

export default function Dashboard() {
  return <SignInGate reason="see your dashboard"><Inner /></SignInGate>;
}

function Inner() {
  const { user } = useStore();
  const [p, setP] = React.useState<Progress | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [partner, setPartner] = React.useState<{ name: string; logo_url: string | null } | null>(null);
  React.useEffect(() => { getProgress().then(setP).catch((e) => setErr(e.message)); }, []);
  // D-11: the student's consultancy, shown as "In partnership with …" (logo + name only).
  React.useEffect(() => { api<{ data: { name: string; logo_url: string | null } | null }>("/api/v1/me/consultancy").then((r) => setPartner(r.data)).catch(() => null); }, []);
  if (err) return <div className="container-page py-10"><Banner tone="danger">{err}</Banner></div>;
  if (!p) return <Loading />;

  const weakest = p.topics[0];
  const next = p.in_progress
    ? { title: "Finish your interview", body: "You have an interview in progress.", href: `/interviews/${p.in_progress}/room`, cta: "Continue" }
    : !p.free_demo_used && p.credits.demo > 0
      ? { title: "Start with the free demo", body: "Four real questions in the Pre-CAS or UKVI format, with a score and short feedback.", href: "/interviews/new", cta: "Start free demo" }
      : p.credits.interview > 0
        ? { title: weakest ? `Practise ${weakest.label.toLowerCase()}` : "Take a full mock interview", body: weakest ? `It's your lowest topic so far (${weakest.average}). Your next interview adds an extra question on it.` : "A full interview with a detailed report.", href: "/interviews/new", cta: "Start interview" }
        : { title: "Get a full mock interview", body: "Every full interview comes with a detailed, evidence-based report.", href: "/credits", cta: "Buy a credit" };

  return (
    <div className="container-page flex flex-col gap-10 py-6 sm:py-10">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">Hello, {user!.first_name}</h1>
          <p className="text-muted">{p.total_sessions ? `${p.total_sessions} interview${p.total_sessions > 1 ? "s" : ""} so far.` : "Let's get you ready for your university interview."}</p>
          {partner && (
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {partner.logo_url && <img src={partner.logo_url} alt="" className="size-6 rounded object-contain" />}
              In partnership with <span className="font-medium text-text">{partner.name}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost"><Link href="/credits"><Wallet /> {p.credits.interview} credit{p.credits.interview === 1 ? "" : "s"}</Link></Button>
          <Button asChild variant="secondary"><Link href="/interviews/new"><Mic /> New interview</Link></Button>
        </div>
      </section>

      <section aria-labelledby="next-step" className="flex items-center gap-6 rounded-[16px] bg-primary-soft p-6 sm:p-8">
        <div className="flex flex-1 flex-col items-start gap-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your next step</p>
          <h2 id="next-step" className="text-xl font-semibold sm:text-2xl">{next.title}</h2>
          <p className="max-w-lg text-muted">{next.body}</p>
          <Button asChild size="lg" className="mt-1"><Link href={next.href}>{next.cta} <ArrowRight /></Link></Button>
        </div>
        <IllustrationProgress className="hidden w-40 shrink-0 sm:block" />
      </section>

      {p.evaluating > 0 && <Banner tone="info">{p.evaluating} report{p.evaluating > 1 ? "s are" : " is"} being prepared. They'll appear below in a minute or two.</Banner>}
      <ProgressPanel p={p} />
      <section>
        <SectionHeading title="Recent interviews" action={<Link href="/interviews" className="text-sm font-medium text-primary hover:underline">See all</Link>} />
        <HistoryList limit={5} />
      </section>
      <section className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link href="/interviews/guide" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"><BookOpenCheck className="size-4" />Interview guide: topics and real questions</Link>
        <Link href="/how-we-evaluate" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"><FileText className="size-4" />How your answers are evaluated</Link>
      </section>
    </div>
  );
}
