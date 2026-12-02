"use client";
import * as React from "react";
import Link from "next/link";
import { Badge, Button, Card, Field, Input, useToast } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TONE: Record<string, "verified" | "stale" | "unknown" | "neutral"> = { published: "verified", in_review: "stale", draft: "unknown", archived: "neutral" };

/** University interview patterns (docs/spec/15 §3). New universities are added here, without changing the engine. */
export default function Patterns() {
  const toast = useToast();
  const [unis, setUnis] = React.useState<any[] | null>(null);
  const [patterns, setPatterns] = React.useState<any[]>([]);
  const [newUni, setNewUni] = React.useState({ name: "", city: "", website_url: "" });
  const load = () => {
    admin<{ data: any[] }>("patterns/universities").then((r) => setUnis(r.data));
    admin<{ data: any[] }>("patterns").then((r) => setPatterns(r.data));
  };
  React.useEffect(load, []);
  if (!unis) return <p className="text-muted">Loading…</p>;
  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Interview patterns</h1><p className="text-sm text-muted">Students see a university's pattern only after its sources are verified and a second staff member approves it.</p></div>
        <Button asChild variant="secondary"><Link href="/patterns/requests">Student requests</Link></Button>
      </div>
      {unis.map((u) => {
        const rows = patterns.filter((p) => p.university_id === u.public_id);
        return (
          <Card key={u.public_id} className="flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <b>{u.name}</b><span className="text-xs text-muted">{u.city}</span>
              {Number(u.published) > 0 ? <Badge tone="verified" icon={false}>live for students</Badge> : <Badge tone="unknown" icon={false}>not live</Badge>}
              {Number(u.requests) > 0 && <Badge tone="primary" icon={false}>{u.requests} student request(s)</Badge>}
              <Button size="sm" variant="ghost" className="ml-auto" asChild><Link href={`/patterns/new?university=${u.public_id}`}>New pattern</Link></Button>
            </div>
            {rows.length ? (
              <ul className="text-sm">{rows.map((p) => (
                <li key={p.public_id} className="flex flex-wrap items-center gap-2 py-1">
                  <Link href={`/patterns/${p.public_id}`} className="text-primary hover:underline">{p.name}</Link>
                  <span className="text-xs text-muted">v{p.version} · {p.interview_type} · {p.interaction_style.replace("_", " ")}</span>
                  <Badge tone={TONE[p.status] ?? "neutral"} icon={false}>{p.status.replace("_", " ")}</Badge>
                  <Badge tone={p.verification_status === "verified" ? "verified" : "unknown"} icon={false}>{p.verification_status}</Badge>
                </li>
              ))}</ul>
            ) : <p className="text-sm text-muted">No pattern yet.</p>}
          </Card>
        );
      })}
      <Card className="flex flex-wrap items-end gap-2 p-4">
        <p className="w-full text-sm font-medium">Add a university</p>
        <Field id="un" label="Name"><Input value={newUni.name} onChange={(e) => setNewUni((x) => ({ ...x, name: e.target.value }))} /></Field>
        <Field id="uc" label="City"><Input value={newUni.city} onChange={(e) => setNewUni((x) => ({ ...x, city: e.target.value }))} /></Field>
        <Field id="uw" label="Website (https)"><Input value={newUni.website_url} onChange={(e) => setNewUni((x) => ({ ...x, website_url: e.target.value }))} /></Field>
        <Button disabled={newUni.name.trim().length < 3} onClick={async () => {
          try { setUnis((await admin<{ data: any[] }>("patterns/universities", { method: "POST", body: Object.fromEntries(Object.entries(newUni).filter(([, v]) => v.trim())) })).data); setNewUni({ name: "", city: "", website_url: "" }); }
          catch (e) { toast({ title: (e as ApiError).message }); }
        }}>Add</Button>
      </Card>
    </div>
  );
}
