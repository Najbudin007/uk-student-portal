"use client";
import Link from "next/link";
import { ArrowRight, FileText, Mic, BookOpenCheck, Languages, Building2 } from "lucide-react";
import { Badge, Button, Card, SectionHeading } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { EmptyReports, ProgressPanel, SessionList, StartCards } from "@/components/interview/progress";
import { useSessions, loadProfile } from "@/lib/interview/storage";
import { useStore } from "@/lib/store";

export default function Dashboard() {
  return <SignInGate reason="see your dashboard"><Inner /></SignInGate>;
}

function Inner() {
  const { user } = useStore();
  const sessions = useSessions();
  if (!sessions) return <div className="container-page py-20" />;
  const done = sessions.filter((s) => s.report);
  const latest = done[0];
  const profile = typeof window !== "undefined" ? loadProfile() : null;
  const next = !done.length
    ? { title: "Start with a 5-minute warm-up", body: "Get used to answering on camera against a timer before the full mock.", href: "/interviews/new?type=warm_up", cta: "Start warm-up" }
    : latest!.report!.readiness === "ready"
      ? { title: "Stay sharp with a live credibility interview", body: "Live interviewers follow up on weak answers. Practise thinking on your feet.", href: "/interviews/new?type=uk_credibility_live", cta: "Practise live" }
      : { title: `Fix your ${latest!.report!.red_flags.length ? `${latest!.report!.red_flags.length} red flag${latest!.report!.red_flags.length > 1 ? "s" : ""}` : "weakest answers"} and retake`, body: "Read the stronger answers in your last report, then try again. Questions come in a new order.", href: `/interviews/${latest!.config.id}/report`, cta: "Open last report" };

  return (
    <div className="container-page flex flex-col gap-8 py-6 sm:py-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">Hello, {user!.first_name}</h1>
          <p className="text-muted">{profile?.course ? `Preparing for ${profile.course} at ${profile.university}.` : "Let's get you ready for your university interview."}</p>
        </div>
        <Button asChild size="lg"><Link href="/interviews/new"><Mic /> New mock interview</Link></Button>
      </section>

      <Card className="flex flex-col gap-4 overflow-hidden bg-gradient-to-br from-primary to-ai p-6 text-white sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Next best step</p>
          <p className="mt-1 text-xl font-semibold">{next.title}</p>
          <p className="text-sm text-white/80">{next.body}</p>
        </div>
        <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90"><Link href={next.href}>{next.cta} <ArrowRight /></Link></Button>
      </Card>

      {done.length ? (
        <>
          <ProgressPanel sessions={sessions} />
          <section>
            <SectionHeading title="Recent reports" action={<Link href="/interviews" className="text-sm font-medium text-primary hover:underline">All reports</Link>} />
            <SessionList sessions={sessions} limit={4} />
          </section>
        </>
      ) : <EmptyReports />}

      <section><SectionHeading title="Choose a format" /><StartCards compact /></section>

      <section className="grid gap-3 md:grid-cols-2">
        <Card className="flex items-start gap-3 p-5">
          <BookOpenCheck className="mt-0.5 size-6 shrink-0 text-primary" />
          <div className="flex-1"><p className="font-semibold">Interview guide</p><p className="text-sm text-muted">Every topic you can be asked about, with example questions and the official figures to know.</p></div>
          <Button asChild variant="secondary" size="sm"><Link href="/interviews/guide">Open</Link></Button>
        </Card>
        <Card className="flex items-start gap-3 p-5">
          <FileText className="mt-0.5 size-6 shrink-0 text-primary" />
          <div className="flex-1"><p className="font-semibold">Sample report</p><p className="text-sm text-muted">See how an interview with common mistakes is marked.</p></div>
          <Button asChild variant="secondary" size="sm"><Link href="/interviews/demo/report">View</Link></Button>
        </Card>
      </section>

      <section className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className="font-medium text-text">Coming in phase 2:</span>
        <Badge icon={false} className="gap-1"><Languages className="size-3.5" />IELTS & PTE practice</Badge>
        <Badge icon={false} className="gap-1"><Building2 className="size-3.5" />University & course comparison</Badge>
      </section>
    </div>
  );
}
