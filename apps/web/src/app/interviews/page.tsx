"use client";
import Link from "next/link";
import { Mic } from "lucide-react";
import { Button, DisclaimerNote, SectionHeading } from "@repo/ui";
import { FlagGate, PageTitle, SignInGate } from "@/components/domain";
import { EmptyReports, ProgressPanel, SessionList, StartCards } from "@/components/interview/progress";
import { useSessions } from "@/lib/interview/storage";

export default function Page() {
  return <SignInGate reason="practise mock interviews"><FlagGate flag="phase3.interview" title="AI mock interview"><Hub /></FlagGate></SignInGate>;
}

function Hub() {
  const sessions = useSessions();
  if (!sessions) return <div className="container-page py-20" />;
  const hasReports = sessions.some((s) => s.report);
  return (
    <div className="container-page flex flex-col gap-10 pb-10">
      <PageTitle title="My mock interviews" sub="Your reports and progress. Each retake draws questions in a new order, just like the real platforms."
        action={<Button asChild size="lg"><Link href="/interviews/new"><Mic /> New interview</Link></Button>} />
      {hasReports ? (
        <>
          <ProgressPanel sessions={sessions} />
          <section><SectionHeading title="Reports" /><SessionList sessions={sessions} /></section>
        </>
      ) : <EmptyReports />}
      <section><SectionHeading title="Practise another format" /><StartCards compact /></section>
      <DisclaimerNote>Reports are saved on this device. Practice scores show how prepared you sound. They don't predict a real interview outcome.</DisclaimerNote>
    </div>
  );
}
