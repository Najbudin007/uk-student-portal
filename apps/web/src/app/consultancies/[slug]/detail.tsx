"use client";
import * as React from "react";
import Link from "next/link";
import { MapPin, Star, Wifi, Check, Languages } from "lucide-react";
import { Badge, Button, Card, Checkbox, Dialog, DialogContent, Textarea, useToast, DisclaimerNote } from "@repo/ui";
import { Breadcrumbs, FlagGate } from "@/components/domain";
import { ConsultancyLogo } from "@/components/consultancy-logo";
import { consultancyBySlug, COUNSELLORS } from "@/lib/mock-ai/consultancies";
import { useStore } from "@/lib/store";

export function ConsultancyDetail({ slug }: { slug: string }) {
  return <FlagGate flag="phase2.consultancies" title="Consultancies"><Inner slug={slug} /></FlagGate>;
}

function Inner({ slug }: { slug: string }) {
  const c = consultancyBySlug(slug)!;
  const s = useStore();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [msg, setMsg] = React.useState("");
  const [share, setShare] = React.useState({ name: true, contact: true, prefs: true, scores: true, shortlist: false });
  const [consent, setConsent] = React.useState(false);
  const counsellors = COUNSELLORS.filter((x) => x.consultancy_slug === slug);
  return (
    <div className="container-page max-w-4xl pb-10">
      <div className="pt-4"><Breadcrumbs items={[{ href: "/consultancies", label: "Consultancies" }, { label: c.name }]} /></div>
      <header className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center">
        <ConsultancyLogo c={c} size={64} />
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">{c.name}</h1>
          <p className="flex flex-wrap gap-x-3 text-muted"><span className="inline-flex items-center gap-1"><MapPin className="size-4" />{c.city}</span>{c.online && <span className="inline-flex items-center gap-1"><Wifi className="size-4" />Online</span>}<span className="inline-flex items-center gap-1"><Star className="size-4 fill-warning text-warning" />{c.rating.toFixed(1)} · {c.reviews} reviews</span></p>
          <Badge tone="verified" className="mt-2">Approved by InterviewReady</Badge>
        </div>
        <Button size="lg" onClick={() => (s.user ? setOpen(true) : toast({ title: "Sign in to contact consultancies" }))}>Contact</Button>
      </header>
      <div className="grid gap-6 md:grid-cols-[1fr_280px]">
        <div className="flex flex-col gap-6">
          <section><h2 className="mb-2 text-lg font-semibold">About</h2><p>{c.about}</p></section>
          <section><h2 className="mb-2 text-lg font-semibold">Services</h2><ul className="grid gap-2 sm:grid-cols-2">{c.services.map((x) => <li key={x} className="flex items-center gap-2 text-sm"><Check className="size-4 text-success" />{x}</li>)}</ul></section>
          {counsellors.length > 0 && (
            <section><h2 className="mb-2 text-lg font-semibold">Counsellors</h2>
              <div className="grid gap-3 sm:grid-cols-2">{counsellors.map((x) => <Card key={x.id} className="p-3"><p className="font-medium">{x.name}</p><p className="text-sm text-muted">{x.title}</p>{s.flags["phase4.booking"] && <Link href={`/counsellors/${x.id}`} className="mt-1 inline-block text-sm font-medium text-primary hover:underline">Book a session</Link>}</Card>)}</div>
            </section>
          )}
          <section>
            <h2 className="mb-2 text-lg font-semibold">Reviews</h2>
            {[["Ramesh K.", 5, "Helped me with my Pre-CAS interview prep. Very clear about costs."], ["Anjali P.", 4, "Good shortlisting advice. Response time could be faster."]].map(([n, r, t]) => (
              <Card key={n as string} className="mb-2 p-3 text-sm"><p className="font-medium">{n} <span className="text-warning">{"★".repeat(r as number)}</span></p><p className="text-muted">{t}</p><p className="mt-1 text-xs text-muted">Verified booking</p></Card>
            ))}
          </section>
        </div>
        <aside className="flex flex-col gap-3">
          <Card className="p-4 text-sm"><p className="mb-1 font-semibold">Offices</p>{c.offices.map((o) => <p key={o.address} className="text-muted">{o.address}, {o.city}</p>)}</Card>
          <Card className="p-4 text-sm"><p className="mb-1 flex items-center gap-1 font-semibold"><Languages className="size-4" />Languages</p><p className="text-muted">{c.languages.join(", ")}</p></Card>
          <Card className="p-4 text-sm"><p className="font-semibold">Destinations</p><p className="text-muted">United Kingdom</p></Card>
        </aside>
      </div>
      <DisclaimerNote className="mt-6">No consultancy can guarantee admission or a visa. Report any consultancy that promises one.</DisclaimerNote>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={`Contact ${c.name}`} description="Choose exactly what you share. You can withdraw consent any time in Settings.">
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!consent) return; setOpen(false); toast({ title: `Sent. ${c.name} usually replies within 1 working day.` }); }}>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">They will see:</legend>
              {([["name", "Your name"], ["contact", "Phone number and email"], ["prefs", "Study preferences (subject, level, intake, budget)"], ["scores", "English test scores"], ["shortlist", "Your shortlist"]] as const).map(([k, l]) => (
                <label key={k} className="flex items-center gap-3 text-sm"><Checkbox checked={share[k]} onCheckedChange={(v) => setShare({ ...share, [k]: v === true })} disabled={k === "name" || k === "contact"} />{l}{(k === "name" || k === "contact") && <span className="text-xs text-muted">(required to reply)</span>}</label>
              ))}
            </fieldset>
            <p className="text-xs text-muted">They will <b>not</b> see your practice results, interview recordings or other consultancies you've contacted.</p>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Message (optional)<Textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="I'm applying for MSc Data Science for September 2027…" /></label>
            <label className="flex items-start gap-3 text-sm"><Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />I agree to share the details above with {c.name}.</label>
            <Button type="submit" disabled={!consent}>Send</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
