"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, FileText, Wallet } from "lucide-react";
import { Banner, Button, SectionHeading } from "@repo/ui";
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
    <div className="container-page flex flex-col gap-10 py-8 sm:py-12">
      <section className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-semibold sm:text-5xl">Hello, {user!.first_name}</h1>
          <p className="text-lg text-muted">{p.total_sessions ? `${p.total_sessions} interview${p.total_sessions > 1 ? "s" : ""} so far` : "Let's get you ready for your university interview"}</p>
          {partner && (
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {partner.logo_url && <img src={partner.logo_url} alt="" className="size-6 rounded object-contain" />}
              In partnership with <span className="font-medium text-text">{partner.name}</span>
            </p>
          )}
        </div>
        <Link href="/credits" className="group flex items-center gap-3 rounded-[16px] border border-border bg-bg px-4 py-3 shadow-card transition-colors hover:border-text/20">
          <span className="grid size-10 place-items-center rounded-[12px] bg-surface text-muted group-hover:text-text"><Wallet className="size-5" /></span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-2xl font-semibold tabular-nums">{p.credits.interview}</span>
            <span className="text-xs text-muted">interview credit{p.credits.interview === 1 ? "" : "s"}</span>
          </span>
        </Link>
      </section>

      {/* The one bold surface on the dashboard: the single next action. */}
      <section aria-labelledby="next-step" className="dark relative overflow-hidden rounded-[28px] bg-[#0e1736] ring-1 ring-inset ring-white/10 p-7 text-text sm:p-10">
        <div className="relative flex max-w-2xl flex-col items-start gap-4">
          <p className="text-sm font-medium text-white/60">Your next step</p>
          <h2 id="next-step" className="text-3xl font-semibold text-white sm:text-4xl">{next.title}</h2>
          <p className="max-w-lg text-lg text-white/70">{next.body}</p>
          <Button asChild size="lg" className="mt-2 h-13 bg-highlight px-7 text-base text-highlight-fg shadow-none hover:bg-highlight/90"><Link href={next.href}>{next.cta} <ArrowRight /></Link></Button>
        </div>
      </section>

      {p.evaluating > 0 && <Banner tone="info">{p.evaluating} report{p.evaluating > 1 ? "s are" : " is"} being prepared. They'll appear below in a minute or two.</Banner>}
      <ProgressPanel p={p} />
      <section>
        <SectionHeading title="Recent interviews" action={<Link href="/interviews" className="text-sm font-medium text-primary hover:underline">See all</Link>} />
        <HistoryList limit={5} emptyAction={false} />
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {[
          { href: "/interviews/guide", icon: BookOpenCheck, t: "Interview guide", d: "Topics and real questions, by interview type" },
          { href: "/how-we-evaluate", icon: FileText, t: "How we evaluate", d: "The criteria behind every score in your report" },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="group flex items-center gap-4 rounded-[20px] border border-border bg-bg p-5 shadow-card transition-[border-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/40">
            <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><l.icon className="size-5" /></span>
            <span className="flex flex-1 flex-col"><span className="font-medium">{l.t}</span><span className="text-sm text-muted">{l.d}</span></span>
            <ArrowRight className="size-5 text-muted transition-transform duration-200 group-hover:translate-x-1 group-hover:text-primary" />
          </Link>
        ))}
      </section>
    </div>
  );
}
