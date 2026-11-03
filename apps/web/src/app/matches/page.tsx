"use client";
import * as React from "react";
import Link from "next/link";
import { ThumbsUp, ThumbsDown, RefreshCw, Info, ChevronDown } from "lucide-react";
import { AIGuidanceCard, Badge, Button, Card, DisclaimerNote, EmptyState, Switch, Tabs, TabsContent, TabsList, TabsTrigger, useToast, cn, Banner } from "@repo/ui";
import { CourseCard, FlagGate, PageTitle, SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { getMatches, type Band, type Match } from "@/lib/mock-ai/matching";
import { useMockAI } from "@/lib/mock-ai/client";

export default function Page() {
  return <SignInGate reason="see your matches"><FlagGate flag="phase2.matching" title="AI course matches"><Matches /></FlagGate></SignInGate>;
}

function MatchCard({ m }: { m: Match }) {
  const toast = useToast();
  const [vote, setVote] = React.useState<0 | 1 | -1>(0);
  const [why, setWhy] = React.useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Badge tone={m.band === "strong" ? "meets" : m.band === "possible" ? "primary" : "gap"} icon={false}>Match score {m.score}</Badge>
        <button className="inline-flex items-center gap-1 text-xs text-muted hover:text-text" onClick={() => setWhy((v) => !v)} aria-expanded={why}>How is this scored? <ChevronDown className={cn("size-3.5 transition-transform", why && "rotate-180")} /></button>
      </div>
      {why && (
        <Card className="p-3 text-xs">
          <p className="mb-2 text-muted">Scored by rules, not by AI. AI only writes the explanation.</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1">{m.contributions.map((c) => <li key={c.rule} className="flex justify-between"><span>{c.label} <span className="text-muted">×{c.weight}</span></span><span className="tabular-nums">{Math.round(c.score * 100)}</span></li>)}</ul>
        </Card>
      )}
      <CourseCard item={m.item} dense />
      {m.explanation_basis === "ai_explained" ? (
        <AIGuidanceCard title="Why it fits">
          <ul className="list-disc pl-4">{m.why_match.map((w) => <li key={w}>{w}</li>)}</ul>
        </AIGuidanceCard>
      ) : (
        <Card className="p-3 text-sm"><p className="mb-1 text-xs font-semibold uppercase text-muted">Why it fits · rule-based</p><ul className="list-disc pl-4">{m.why_match.map((w) => <li key={w}>{w}</li>)}</ul></Card>
      )}
      {m.gaps.length > 0 && (
        <Card className="border-warning/30 bg-warning-soft/50 p-3 text-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-warning">What's missing · {m.eligibility.items.some((i) => i.status === "unknown") ? "Check with the university" : "Verified requirement"}</p>
          <ul className="list-disc pl-4">{m.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
          <div className="mt-2 flex flex-wrap gap-2">{m.next_steps.map((n) => <Button key={n.href} asChild size="sm" variant="secondary"><Link href={n.href}>{n.label}</Link></Button>)}</div>
        </Card>
      )}
      <div className="flex items-center gap-2 text-sm text-muted">
        Is this match useful?
        <button aria-pressed={vote === 1} aria-label="Useful" onClick={() => { setVote(1); toast({ title: "Thanks for the feedback" }); }} className={cn("grid size-10 place-items-center rounded-full hover:bg-surface", vote === 1 && "text-success")}><ThumbsUp className="size-4" /></button>
        <button aria-pressed={vote === -1} aria-label="Not useful" onClick={() => { setVote(-1); toast({ title: "Thanks — we'll show fewer like this" }); }} className={cn("grid size-10 place-items-center rounded-full hover:bg-surface", vote === -1 && "text-danger")}><ThumbsDown className="size-4" /></button>
      </div>
    </div>
  );
}

function Matches() {
  const { user } = useStore();
  const [aiDown, setAiDown] = React.useState(false);
  const { data, loading, refresh } = useMockAI(() => getMatches(user!, { aiDown }), [user?.preferences, aiDown]);
  const [band, setBand] = React.useState<Band>("strong");
  const byBand = (b: Band) => data?.matches.filter((m) => m.band === b) ?? [];
  return (
    <div className="container-page">
      <PageTitle title="Your matches" sub="Courses picked for your profile, explained in plain language." action={
        <div className="flex items-center gap-2">
          <Button asChild variant="secondary" size="sm"><Link href="/profile">Edit profile</Link></Button>
          <Button variant="secondary" size="sm" onClick={refresh} loading={loading}><RefreshCw /> Refresh</Button>
        </div>
      } />
      <label className="mb-4 flex items-center gap-2 rounded-[8px] border border-dashed border-border p-2 text-xs text-muted"><Switch checked={aiDown} onCheckedChange={setAiDown} />Prototype: simulate AI service down (matches still load with rule-based reasons)</label>
      {aiDown && <Banner tone="info" className="mb-4">AI explanations are temporarily unavailable. Matches below use rule-based reasons only.</Banner>}
      {loading || !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-96 animate-pulse rounded-[12px] bg-surface" />)}</div>
      ) : (
        <Tabs value={band} onValueChange={(v) => setBand(v as Band)}>
          <TabsList>
            {(["strong", "possible", "reach"] as Band[]).map((b) => <TabsTrigger key={b} value={b}>{b[0]!.toUpperCase() + b.slice(1)} ({byBand(b).length})</TabsTrigger>)}
          </TabsList>
          {(["strong", "possible", "reach"] as Band[]).map((b) => (
            <TabsContent key={b} value={b} className="py-4">
              {byBand(b).length === 0 ? <EmptyState title={`No ${b} matches`} body="Try widening your budget, subjects or intake in your profile." action={<Button asChild variant="secondary"><Link href="/profile">Edit profile</Link></Button>} />
                : <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">{byBand(b).map((m) => <MatchCard key={m.id} m={m} />)}</div>}
            </TabsContent>
          ))}
        </Tabs>
      )}
      {data && (
        <details className="mb-4 rounded-[12px] border border-border p-3 text-xs text-muted">
          <summary className="flex cursor-pointer items-center gap-1"><Info className="size-3.5" />Audit trail (prototype view of recommendation_logs)</summary>
          <p className="mt-2">Log <code>{data.log_id}</code> · {data.candidate_count} candidates · rules: subject_fit, eligibility, budget_fit, location_pref, intake_fit, data_verified.</p>
          {data.discarded.length > 0 && <p className="mt-1 text-danger">Discarded AI-invented entities: {data.discarded.join(", ")}</p>}
        </details>
      )}
      <DisclaimerNote className="pb-6">Recommendations are guidance, not an admission decision.</DisclaimerNote>
    </div>
  );
}
