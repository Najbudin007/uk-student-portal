"use client";
import Link from "next/link";
import { Mic } from "lucide-react";
import { Button, DisclaimerNote } from "@repo/ui";
import { PageTitle, SignInGate } from "@/components/domain";
import { HistoryList } from "@/components/interview/history";

export default function Page() {
  return (
    <SignInGate reason="see your interviews">
      <div className="container-page flex flex-col gap-6 pb-10">
        <PageTitle title="My interviews" sub="Every interview you've taken, with its report. Recordings are deleted automatically after the retention period."
          action={<Button asChild size="lg"><Link href="/interviews/new"><Mic /> New interview</Link></Button>} />
        <HistoryList />
        <DisclaimerNote>Practice scores show how prepared you sound. They don't predict a real interview outcome.</DisclaimerNote>
      </div>
    </SignInGate>
  );
}
