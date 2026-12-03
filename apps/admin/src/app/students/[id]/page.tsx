"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button, Card, Field, Input, useToast, SkeletonPage, PageHeader } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { can, useStaff } from "@/components/shell";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Student() {
  const { id } = useParams<{ id: string }>();
  const staff = useStaff();
  const toast = useToast();
  const [s, setS] = React.useState<any>(null);
  const [delta, setDelta] = React.useState("1");
  const [reason, setReason] = React.useState("");
  React.useEffect(() => { admin<{ data: any }>(`students/${id}`).then((r) => setS(r.data)); }, [id]);
  const adjust = async () => {
    try { setS((await admin<{ data: any }>(`students/${id}/credits`, { method: "POST", body: { credit_type: "interview", delta: Number(delta), reason } })).data); setReason(""); toast({ title: "Credits adjusted" }); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (!s) return <SkeletonPage />;
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader title={s.name} />
      <Card className="flex flex-col gap-3 p-5">
        <p><b>{s.credits.interview}</b> interview credits · demo {s.credits.demo}</p>
        {can(staff, "credits.adjust") && (
          <div className="flex flex-wrap items-end gap-2">
            <Field id="d" label="Change" className="w-24"><Input value={delta} onChange={(e) => setDelta(e.target.value.replace(/[^-\d]/g, ""))} /></Field>
            <Field id="r" label="Reason (required, audit-logged)" className="flex-1"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <Button disabled={reason.trim().length < 5 || !Number(delta)} onClick={adjust}>Adjust</Button>
          </div>
        )}
      </Card>
      {!!s.consultancies?.length && (
        <section className="text-sm"><h2 className="mb-3 text-xl font-semibold">Consultancies</h2>
          {s.consultancies.map((c: any) => <p key={c.id + c.started_at}><Link href={`/tenants/${c.id}`} className="text-primary hover:underline">{c.name}</Link> · {c.status} since {new Date(c.started_at).toLocaleDateString("en-GB")}{c.ended_at ? ` until ${new Date(c.ended_at).toLocaleDateString("en-GB")}` : ""}</p>)}
        </section>
      )}
      {!!s.orders?.length && (
        <section className="text-sm"><h2 className="mb-3 text-xl font-semibold">Orders</h2>
          {s.orders.map((o: any) => <p key={o.public_id}>{new Date(o.created_at).toLocaleDateString("en-GB")} · {o.currency} {(o.total_minor / 100).toLocaleString()} · {o.status}</p>)}
        </section>
      )}
      <section><h2 className="mb-3 text-xl font-semibold">Interviews</h2>
        <ul className="divide-y divide-border rounded-md border border-border text-sm">{s.sessions.map((x: any) => (
          <li key={x.public_id} className="flex gap-3 p-2"><Link className="flex-1 text-primary hover:underline" href={`/reviews/${x.public_id}`}>{x.interview_type} · {new Date(x.created_at).toLocaleDateString("en-GB")}</Link><span>{x.status}</span><span className="w-10 tabular-nums">{x.overall_score ?? "—"}</span></li>
        ))}</ul>
      </section>
      <section><h2 className="mb-3 text-xl font-semibold">Credit ledger</h2>
        <ul className="divide-y divide-border rounded-md border border-border text-xs">{s.ledger.map((l: any, i: number) => (
          <li key={i} className="flex gap-3 p-2"><span className="w-36">{new Date(l.created_at).toLocaleString("en-GB")}</span><span className="w-20">{l.credit_type}</span><span className="w-10 tabular-nums">{l.delta > 0 ? `+${l.delta}` : l.delta}</span><span className="w-32">{l.reason}</span><span className="flex-1 text-muted">{l.note}</span></li>
        ))}</ul>
      </section>
    </div>
  );
}
