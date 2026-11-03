"use client";
import * as React from "react";
import Link from "next/link";
import { Video, CalendarClock } from "lucide-react";
import { Badge, Button, Card, Dialog, DialogContent, Textarea, useToast, SectionHeading } from "@repo/ui";
import { FlagGate, PageTitle, SignInGate } from "@/components/domain";
import { CounsellorAvatar } from "@/components/counsellor-avatar";
import { COUNSELLORS } from "@/lib/mock-ai/consultancies";
import { refundFor } from "@/lib/booking";
import { money } from "@/lib/format";
import { useStore } from "@/lib/store";

const BOOKINGS = [
  { id: "b1", c: COUNSELLORS[0]!, service: "Pre-CAS / UKVI mock interview", at: "2026-11-08T10:15:00Z", price: 4900, status: "confirmed" as const, reschedules: 0 },
  { id: "b2", c: COUNSELLORS[4]!, service: "Full application strategy", at: "2026-11-05T08:00:00Z", price: 10800, status: "confirmed" as const, reschedules: 1 },
  { id: "b3", c: COUNSELLORS[1]!, service: "Shortlist review", at: "2026-10-20T09:00:00Z", price: 4000, status: "completed" as const, reschedules: 0 },
];

export default function Page() { return <SignInGate reason="see your bookings"><FlagGate flag="phase4.booking" title="Bookings"><Bookings /></FlagGate></SignInGate>; }

function Bookings() {
  const { user } = useStore();
  const toast = useToast();
  const [cancel, setCancel] = React.useState<(typeof BOOKINGS)[number] | null>(null);
  const [cancelled, setCancelled] = React.useState<string[]>([]);
  const tz = user!.timezone;
  const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz });
  const upcoming = BOOKINGS.filter((b) => b.status === "confirmed" && !cancelled.includes(b.id));
  const past = BOOKINGS.filter((b) => b.status === "completed");
  const r = cancel ? refundFor(cancel.price, cancel.at) : null;
  return (
    <div className="container-page max-w-3xl pb-10">
      <PageTitle title="Bookings" sub={`Times in ${tz}`} action={<Button asChild variant="secondary"><Link href="/counsellors">Book a session</Link></Button>} />
      <SectionHeading title="Upcoming" />
      <div className="mb-8 flex flex-col gap-3">
        {upcoming.map((b) => (
          <Card key={b.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <CounsellorAvatar name={b.c.name} hue={b.c.hue} size={44} />
            <div className="flex-1"><p className="font-semibold">{b.service}</p><p className="text-sm text-muted">{b.c.name} · {fmt(b.at)}</p></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" disabled={b.reschedules >= 2} onClick={() => toast({ title: "Prototype: pick a new slot on the counsellor's calendar" })}><CalendarClock /> Reschedule</Button>
              <Button size="sm" variant="ghost" onClick={() => setCancel(b)}>Cancel</Button>
              <Button size="sm"><Video /> Join</Button>
            </div>
          </Card>
        ))}
        {upcoming.length === 0 && <p className="text-sm text-muted">No upcoming sessions.</p>}
      </div>
      <SectionHeading title="Past" />
      {past.map((b) => (
        <Card key={b.id} className="flex flex-wrap items-center gap-3 p-4">
          <CounsellorAvatar name={b.c.name} hue={b.c.hue} size={44} />
          <div className="min-w-0 flex-1"><p className="font-semibold">{b.service}</p><p className="text-sm text-muted">{b.c.name} · {fmt(b.at)}</p></div>
          <Badge tone="meets">Completed</Badge>
          <Button size="sm" variant="secondary" onClick={() => toast({ title: "Thanks for your review" })}>Leave a review</Button>
        </Card>
      ))}
      <Dialog open={!!cancel} onOpenChange={(o) => !o && setCancel(null)}>
        {cancel && r && (
          <DialogContent title="Cancel this session?" description={`${cancel.service} · ${fmt(cancel.at)}`}>
            <div className="flex flex-col gap-4">
              <Card className="p-4 text-sm"><p className="text-lg font-semibold">You'll get {money(r.amount)} back</p><p className="text-muted">{r.rule} ({r.pct}% of {money(cancel.price)}).</p></Card>
              <Textarea aria-label="Reason (optional)" placeholder="Reason (optional)" />
              <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setCancel(null)}>Keep booking</Button><Button variant="destructive" className="flex-1" onClick={() => { setCancelled([...cancelled, cancel.id]); setCancel(null); toast({ title: `Cancelled. ${money(r.amount)} refund on its way.` }); }}>Cancel session</Button></div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
