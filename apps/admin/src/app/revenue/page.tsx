"use client";
import * as React from "react";
import { Banner, Field, Input } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { RevenueSummary } from "@/components/revenue";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Revenue() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = React.useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = React.useState(today);
  const [r, setR] = React.useState<any>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => { admin<{ data: any }>(`revenue?from=${from}&to=${to}`).then((x) => setR(x.data)).catch((e: ApiError) => setErr(e.message)); }, [from, to]);
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <div><h1 className="text-2xl font-semibold">Revenue</h1><p className="text-sm text-muted">Only payments confirmed with eSewa count. Each payment is credited to the student's consultancy at the time they paid.</p></div>
      <div className="flex gap-3">
        <Field id="from" label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field id="to" label="To"><Input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      {err && <Banner tone="danger">{err}</Banner>}
      {r ? <RevenueSummary r={r} /> : <p className="text-muted">Loading…</p>}
    </div>
  );
}
