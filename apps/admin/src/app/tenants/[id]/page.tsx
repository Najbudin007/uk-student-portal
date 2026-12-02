"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge, Banner, Button, Card, useToast } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { date, money } from "@/lib/format";
import { RevenueSummary } from "@/components/revenue";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Tenant() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const [c, setC] = React.useState<any>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => { admin<{ data: any }>(`tenants/${id}`).then((x) => setC(x.data)).catch((e: ApiError) => setErr(e.message)); }, [id]);
  const setStatus = async (status: string) => {
    const reason = window.prompt(`Reason for "${status.replace("_", " ")}" (kept in the history):`);
    if (!reason || reason.trim().length < 3) return;
    try { setC((await admin<{ data: any }>(`tenants/${id}/status`, { method: "POST", body: { status, reason } })).data); toast({ title: `Consultancy ${status}` }); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (err) return <Banner tone="danger">{err}</Banner>;
  if (!c) return <p className="text-muted">Loading…</p>;
  const joinLink = `${process.env.NEXT_PUBLIC_STUDENT_APP_URL ?? "http://localhost:3000"}/join/${c.invite_code}`;
  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{c.name}</h1>
          <p className="text-sm text-muted">{[c.city, c.contact_name, c.contact_email, c.contact_phone, c.registration_number].filter(Boolean).join(" · ")}</p>
        </div>
        <Badge tone={c.status === "approved" ? "verified" : c.status === "suspended" || c.status === "rejected" ? "disputed" : "stale"} icon={false}>{c.status.replace("_", " ")}</Badge>
      </header>
      <Card className="flex flex-wrap items-center gap-3 p-4 text-sm">
        <span>Invite code <b className="font-mono">{c.invite_code}</b></span>
        <span className="text-muted">Join link: <code>{joinLink}</code></span>
        <Button size="sm" variant="ghost" onClick={async () => { if (window.confirm("Issue a new code? The old one stops working; linked students stay linked.")) setC((await admin<{ data: any }>(`tenants/${id}/invite-code`, { method: "POST" })).data); }}>New code</Button>
        <span className="ml-auto flex gap-2">
          {c.status !== "approved" && <Button size="sm" onClick={() => setStatus("approved")}>Approve</Button>}
          {c.status === "approved" && <Button size="sm" variant="secondary" onClick={() => setStatus("suspended")}>Suspend</Button>}
          {c.status !== "rejected" && c.status !== "approved" && <Button size="sm" variant="ghost" onClick={() => setStatus("rejected")}>Reject</Button>}
        </span>
      </Card>
      {c.status === "suspended" && <Banner tone="warning">Suspended: new students can't join. Linked students keep their account, history and credits.</Banner>}
      <section>
        <h2 className="mb-2 font-semibold">Revenue (last 30 days) · all time {money(c.revenue_all_time_minor)}</h2>
        <RevenueSummary r={c.revenue} showTenants={false} />
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Students ({c.students.filter((s: any) => s.status === "active").length} active)</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted"><tr><th className="p-2">Student</th><th>Link</th><th>Since</th><th>Shares</th><th>Interviews</th><th>Latest score</th></tr></thead>
          <tbody className="divide-y divide-border">{c.students.map((s: any) => (
            <tr key={s.id + s.started_at}>
              <td className="p-2"><Link href={`/students/${s.id}`} className="text-primary hover:underline">{s.first_name} {s.last_name}</Link></td>
              <td>{s.status}{s.ended_at ? ` (left ${date(s.ended_at)})` : ""}</td><td>{date(s.started_at)}</td>
              <td className="text-xs text-muted">results{s.share_history ? ", history" : ""}{s.share_recordings ? ", recordings" : ""}</td>
              <td className="tabular-nums">{s.interviews}</td><td className="tabular-nums">{s.latest_score ?? "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
      <section className="text-sm">
        <h2 className="mb-2 font-semibold">Status history</h2>
        {c.history.map((h: any, i: number) => <p key={i} className="text-muted">{date(h.created_at)} · {h.from_status ?? "—"} → {h.to_status} · {h.first_name ?? "system"}: {h.reason}</p>)}
      </section>
    </div>
  );
}
