"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Timer, CheckCircle2, CalendarPlus, Video, Lock } from "lucide-react";
import { Banner, Button, Card, Checkbox, Field, Input, Textarea, Segmented, cn, DisclaimerNote } from "@repo/ui";
import { FlagGate, SignInGate } from "@/components/domain";
import { CounsellorAvatar } from "@/components/counsellor-avatar";
import { counsellorById, COUNSELLOR_SERVICES } from "@/lib/mock-ai/consultancies";
import { money } from "@/lib/format";
import { useStore } from "@/lib/store";
import { refundFor } from "@/lib/booking";

export function Book() { return <SignInGate reason="book a session"><FlagGate flag="phase4.booking" title="Counsellor booking"><Inner /></FlagGate></SignInGate>; }

const STEPS = ["Time", "Details", "Pay"];

function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const { user } = useStore();
  const c = counsellorById(id)!;
  const svc = COUNSELLOR_SERVICES.find((s) => s.id === sp.get("service")) ?? COUNSELLOR_SERVICES[0]!;
  const at = sp.get("at") ?? new Date().toISOString();
  const price = Math.round(c.price_minor * svc.multiplier);
  const tz = user!.timezone;
  const when = new Date(at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: tz });
  const [step, setStep] = React.useState(1);
  const [hold, setHold] = React.useState(600);
  const [share, setShare] = React.useState({ prefs: true, scores: true, shortlist: true, interviews: false });
  const [method, setMethod] = React.useState<"card" | "local">("card");
  const [paying, setPaying] = React.useState(false);
  const [done, setDone] = React.useState(false);
  React.useEffect(() => { if (done) return; const t = setInterval(() => setHold((h) => Math.max(0, h - 1)), 1000); return () => clearInterval(t); }, [done]);

  const ics = () => {
    const dt = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const s = new Date(at), e = new Date(s.getTime() + svc.minutes * 60000);
    const body = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART:${dt(s)}\nDTEND:${dt(e)}\nSUMMARY:${svc.name} with ${c.name}\nDESCRIPTION:Join: https://meet.example.com/ir-${c.id.slice(-6)}\nEND:VEVENT\nEND:VCALENDAR`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" })); a.download = "session.ics"; a.click();
  };

  if (done) return (
    <div className="container-page flex max-w-xl flex-col items-center gap-4 py-12 text-center">
      <CheckCircle2 className="size-14 text-success" />
      <h1 className="text-2xl font-semibold">You're booked</h1>
      <p className="text-muted">{svc.name} with {c.name}<br /><b className="text-text">{when}</b> ({tz})</p>
      <Card className="flex w-full items-center gap-3 p-4 text-left text-sm"><Video className="size-5 text-primary" /><span className="flex-1">Meeting link: <span className="font-medium text-primary">meet.example.com/ir-{c.id.slice(-6)}</span></span></Card>
      <div className="flex w-full flex-col gap-2 sm:flex-row"><Button variant="secondary" className="flex-1" onClick={ics}><CalendarPlus /> Add to calendar</Button><Button asChild className="flex-1"><Link href="/bookings">View bookings</Link></Button></div>
      <p className="text-xs text-muted">We've emailed your receipt. Reminders 24 hours and 1 hour before.</p>
    </div>
  );

  if (hold === 0) return (
    <div className="container-page max-w-xl py-12"><Banner tone="warning" title="Your hold expired">The slot was released after 10 minutes. Pick another time.</Banner><Button className="mt-4" onClick={() => router.push(`/counsellors/${c.id}`)}>Choose a time</Button></div>
  );

  const mm = `${Math.floor(hold / 60)}:${String(hold % 60).padStart(2, "0")}`;
  return (
    <div className="container-page max-w-2xl py-6">
      <ol className="mb-6 flex gap-2 text-sm" aria-label="Steps">{STEPS.map((s, i) => <li key={s} className={cn("flex flex-1 flex-col gap-1", i + 1 <= step ? "text-text" : "text-muted")}><span className={cn("h-1.5 rounded-full", i + 1 <= step ? "bg-primary" : "bg-border")} />{i + 1}. {s}</li>)}</ol>
      <Card className="mb-4 flex items-center gap-3 p-4">
        <CounsellorAvatar name={c.name} hue={c.hue} size={44} />
        <div className="flex-1 text-sm"><p className="font-semibold">{svc.name} · {svc.minutes} min</p><p className="text-muted">{c.name} · {when}</p></div>
        <span className={cn("flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium tabular-nums", hold < 120 ? "bg-warning-soft text-warning" : "bg-surface")}><Timer className="size-4" />{mm}</span>
      </Card>
      <p className="mb-4 text-xs text-muted">We're holding this slot for you for 10 minutes.</p>

      {step === 1 && (
        <div className="flex flex-col gap-4">
          <p className="text-sm">Times are shown in <b>{tz}</b>. {c.name} is in the UK, where this is {new Date(at).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Europe/London" })}.</p>
          <div className="flex gap-2"><Button variant="secondary" onClick={() => router.push(`/counsellors/${c.id}`)}>Change time</Button><Button className="flex-1" onClick={() => setStep(2)}>Continue</Button></div>
        </div>
      )}
      {step === 2 && (
        <div className="flex flex-col gap-4">
          <Field id="notes" label="What would you like help with?" hint="Optional. Helps the counsellor prepare."><Textarea defaultValue="Mock Pre-CAS interview for MSc Computer Science at Irwell Valley." /></Field>
          <fieldset className="flex flex-col gap-2 rounded-[12px] border border-border p-4">
            <legend className="px-1 text-sm font-medium">Share with {c.name}</legend>
            {([["prefs", "Study preferences"], ["scores", "English test scores"], ["shortlist", "Your shortlist"], ["interviews", "AI interview practice reports"]] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-3 text-sm"><Checkbox checked={share[k]} onCheckedChange={(v) => setShare({ ...share, [k]: v === true })} />{l}</label>
            ))}
            <p className="text-xs text-muted">Your name and email are always shared so they can run the session. You can stop sharing any time.</p>
          </fieldset>
          <div className="flex gap-2"><Button variant="secondary" onClick={() => setStep(1)}>Back</Button><Button className="flex-1" onClick={() => setStep(3)}>Continue to payment</Button></div>
        </div>
      )}
      {step === 3 && (
        <form className="flex flex-col gap-4" onSubmit={async (e) => { e.preventDefault(); setPaying(true); await new Promise((r) => setTimeout(r, 1400)); setDone(true); }}>
          <Segmented label="Payment method" value={method} onChange={setMethod} options={[{ value: "card", label: "Card" }, { value: "local", label: "eSewa / Khalti" }]} />
          {method === "card" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="cn" label="Card number" className="sm:col-span-2"><Input inputMode="numeric" defaultValue="4242 4242 4242 4242" /></Field>
              <Field id="ex" label="Expiry"><Input defaultValue="12 / 28" /></Field>
              <Field id="cvc" label="CVC"><Input defaultValue="123" /></Field>
            </div>
          ) : <Card className="p-4 text-sm text-muted">You'll be redirected to your wallet app to approve the payment (prototype).</Card>}
          <Card className="flex flex-col gap-1 p-4 text-sm">
            <div className="flex justify-between"><span>{svc.name}</span><span>{money(price)}</span></div>
            <div className="flex justify-between font-semibold"><span>Total</span><span>{money(price)}</span></div>
            <p className="text-xs text-muted">{refundFor(price, at).rule}. Reschedule up to 2 times, at least 24 hours before.</p>
          </Card>
          <div className="flex gap-2"><Button type="button" variant="secondary" onClick={() => setStep(2)}>Back</Button><Button type="submit" className="flex-1" loading={paying}><Lock /> Pay {money(price)}</Button></div>
          <DisclaimerNote>Prototype: no real payment is taken. Card details here are test values.</DisclaimerNote>
        </form>
      )}
    </div>
  );
}
