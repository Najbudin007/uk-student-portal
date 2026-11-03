"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { notFound } from "next/navigation";
import { Star, ChevronLeft, ChevronRight, Globe } from "lucide-react";
import { Badge, Button, Card, Segmented, cn } from "@repo/ui";
import { Breadcrumbs, FlagGate } from "@/components/domain";
import { CounsellorAvatar } from "@/components/counsellor-avatar";
import { counsellorById, consultancyBySlug, COUNSELLOR_SERVICES } from "@/lib/mock-ai/consultancies";
import { weekSlots } from "@/lib/booking";
import { money } from "@/lib/format";
import { useStore } from "@/lib/store";

export default function Page() { return <FlagGate flag="phase4.booking" title="Counsellor booking"><Profile /></FlagGate>; }

function Profile() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useStore();
  const c = counsellorById(id);
  if (!c) notFound();
  const tz = user?.timezone ?? "Asia/Kathmandu";
  const [service, setService] = React.useState(COUNSELLOR_SERVICES[1]!.id);
  const [week, setWeek] = React.useState(0);
  const [slot, setSlot] = React.useState<string | null>(null);
  const svc = COUNSELLOR_SERVICES.find((s) => s.id === service)!;
  const days = weekSlots(c.id, week, tz);
  const cons = c.consultancy_slug ? consultancyBySlug(c.consultancy_slug) : null;
  return (
    <div className="container-page max-w-5xl pb-10">
      <div className="pt-4"><Breadcrumbs items={[{ href: "/counsellors", label: "Counsellors" }, { label: c.name }]} /></div>
      <header className="flex items-center gap-4 py-6">
        <CounsellorAvatar name={c.name} hue={c.hue} size={72} />
        <div>
          <h1 className="text-2xl font-semibold">{c.name}</h1>
          <p className="text-muted">{c.title}{cons && <> · <Link href={`/consultancies/${cons.slug}`} className="hover:underline">{cons.name}</Link></>}</p>
          <p className="mt-1 flex items-center gap-1 text-sm"><Star className="size-4 fill-warning text-warning" />{c.rating.toFixed(1)} · {c.reviews} reviews · {c.years} years' experience</p>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_420px]">
        <div className="flex flex-col gap-6">
          <section><h2 className="mb-2 text-lg font-semibold">About</h2><p>{c.bio}</p><div className="mt-2 flex flex-wrap gap-1.5">{c.specialisms.map((s) => <Badge key={s} icon={false}>{s}</Badge>)}</div></section>
          <section>
            <h2 className="mb-2 text-lg font-semibold">Services</h2>
            <div className="flex flex-col gap-2">
              {COUNSELLOR_SERVICES.map((s) => (
                <button key={s.id} onClick={() => setService(s.id)} aria-pressed={service === s.id} className={cn("flex items-center justify-between rounded-[12px] border p-3 text-left text-sm", service === s.id ? "border-primary bg-primary-soft/50" : "border-border hover:bg-surface")}>
                  <span><b>{s.name}</b><span className="block text-muted">{s.minutes} min · {c.online ? "Online" : "In person"}</span></span>
                  <span className="font-semibold">{money(Math.round(c.price_minor * s.multiplier))}</span>
                </button>
              ))}
            </div>
          </section>
          <section><h2 className="mb-2 text-lg font-semibold">Reviews</h2>
            {[["Sujan T.", "Very practical Pre-CAS mock. She asked exactly the money questions I got in the real one."], ["Fatima B.", "Helped me rewrite my personal statement in one session."]].map(([n, t]) => <Card key={n} className="mb-2 p-3 text-sm"><p className="font-medium">{n} <span className="text-warning">★★★★★</span></p><p className="text-muted">{t}</p><p className="mt-1 text-xs text-muted">Verified booking</p></Card>)}
          </section>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Choose a time</h2>
              <div className="flex"><button aria-label="Previous week" disabled={week === 0} onClick={() => setWeek(week - 1)} className="grid size-9 place-items-center rounded-md hover:bg-surface disabled:opacity-30"><ChevronLeft className="size-4" /></button><button aria-label="Next week" onClick={() => setWeek(week + 1)} className="grid size-9 place-items-center rounded-md hover:bg-surface"><ChevronRight className="size-4" /></button></div>
            </div>
            <p className="mb-3 flex items-center gap-1 text-xs text-muted"><Globe className="size-3.5" />Times shown in <b>{tz.replace("_", " ")}</b> time</p>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
              {days.map((d) => (
                <div key={d.date} className="flex w-20 shrink-0 flex-col gap-1.5">
                  <p className="text-center text-xs font-medium">{d.label}</p>
                  {d.slots.map((s) => (
                    <button key={s.starts_at} disabled={!s.available} onClick={() => setSlot(s.starts_at)} aria-pressed={slot === s.starts_at}
                      className={cn("h-9 rounded-md border text-xs font-medium", !s.available ? "border-transparent text-muted/40 line-through" : slot === s.starts_at ? "border-primary bg-primary text-primary-fg" : "border-border hover:border-primary")}>{s.label}</button>
                  ))}
                </div>
              ))}
            </div>
            <Button className="mt-3 w-full" disabled={!slot} onClick={() => router.push(`/counsellors/${c.id}/book?service=${service}&at=${encodeURIComponent(slot!)}`)}>
              {slot ? `Book · ${money(Math.round(c.price_minor * svc.multiplier))}` : "Pick a time"}
            </Button>
          </Card>
        </aside>
      </div>
    </div>
  );
}
