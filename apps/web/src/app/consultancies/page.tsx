"use client";
import * as React from "react";
import Link from "next/link";
import { MapPin, Star, Wifi, Info } from "lucide-react";
import { AIGuidanceCard, Badge, Card, DisclaimerNote, SponsoredBadge, ToggleChip, Input, SectionHeading } from "@repo/ui";
import { FlagGate, PageTitle } from "@/components/domain";
import { useStore } from "@/lib/store";
import { eligibleConsultancies, getConsultancyRecommendations, type Consultancy } from "@/lib/mock-ai/consultancies";
import { useMockAI } from "@/lib/mock-ai/client";
import { ConsultancyLogo } from "@/components/consultancy-logo";

export default function Page() { return <FlagGate flag="phase2.consultancies" title="Consultancies"><Consultancies /></FlagGate>; }

function ConsultancyCard({ c, reasons, sponsored }: { c: Consultancy; reasons?: string[]; sponsored?: boolean }) {
  return (
    <Card className="relative flex flex-col gap-3 p-4 hover:border-primary/40">
      <div className="flex items-start gap-3">
        <ConsultancyLogo c={c} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-snug"><Link href={`/consultancies/${c.slug}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link></h3>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted"><span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{c.city}</span>{c.online && <span className="inline-flex items-center gap-1"><Wifi className="size-3.5" />Online</span>}<span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-warning text-warning" />{c.rating.toFixed(1)} ({c.reviews})</span></p>
        </div>
        {sponsored && <SponsoredBadge />}
      </div>
      <div className="flex flex-wrap gap-1.5"><Badge icon={false}>UK</Badge>{c.services.slice(0, 3).map((s) => <Badge key={s} icon={false}>{s}</Badge>)}</div>
      {reasons && reasons.length > 0 && (
        <AIGuidanceCard title="Why this consultancy"><ul className="list-disc pl-4">{reasons.map((r) => <li key={r}>{r}</li>)}</ul></AIGuidanceCard>
      )}
      <Badge tone="verified" className="self-start">Approved by InterviewReady</Badge>
    </Card>
  );
}

function Consultancies() {
  const { user } = useStore();
  const { data, loading } = useMockAI(async () => (user ? getConsultancyRecommendations(user) : null), [user?.id]);
  const [online, setOnline] = React.useState(false);
  const [q, setQ] = React.useState("");
  const directory = eligibleConsultancies({ country_iso2: user?.country.iso2 ?? "NP", destination: "GB", needsOnline: online }).filter((c) => !q || `${c.name} ${c.city}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="container-page flex flex-col gap-8 pb-10">
      <PageTitle title="Consultancies" sub="Every consultancy here has been reviewed and approved by our team." />
      {user ? (
        <section>
          <SectionHeading title="Recommended for you" />
          {loading || !data ? <div className="grid gap-3 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-[12px] bg-surface" />)}</div>
            : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{data.recommended.map((r) => <ConsultancyCard key={r.consultancy.id} c={r.consultancy} reasons={r.reasons} />)}</div>}
          {data && data.discarded.length > 0 && <p className="mt-2 flex items-center gap-1 text-xs text-muted"><Info className="size-3.5" />Prototype audit: AI suggested “{data.discarded.join(", ")}”, which isn't an approved consultancy, so it was removed.</p>}
        </section>
      ) : (
        <Card className="p-4 text-sm">Sign in and complete your profile to get consultancy recommendations. <Link href="/auth/sign-in" className="font-medium text-primary hover:underline">Sign in</Link></Card>
      )}

      {data && data.sponsored.length > 0 && (
        <section aria-labelledby="sponsored-h" className="rounded-[12px] border border-border bg-surface p-4">
          <div className="mb-3 flex items-center gap-2"><h2 id="sponsored-h" className="text-lg font-semibold">Sponsored</h2><SponsoredBadge /></div>
          <p className="mb-3 text-sm text-muted">These consultancies paid to appear here. They are approved like every other consultancy, and payment doesn't change our recommendations above.</p>
          <div className="grid gap-3 md:grid-cols-2">{data.sponsored.map((s) => <ConsultancyCard key={s.consultancy.id} c={s.consultancy} sponsored />)}</div>
        </section>
      )}

      <section>
        <SectionHeading title="All approved consultancies" />
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <Input aria-label="Search consultancies" placeholder="Name or city" value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" />
          <ToggleChip pressed={online} onPressedChange={setOnline}>Online counselling</ToggleChip>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{directory.map((c) => <ConsultancyCard key={c.id} c={c} />)}</div>
      </section>
      <DisclaimerNote>Consultancies are independent businesses. InterviewReady reviews them before listing but isn't responsible for their advice. No consultancy can guarantee admission or a visa.</DisclaimerNote>
    </div>
  );
}
