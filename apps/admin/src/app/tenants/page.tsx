"use client";
import { Building2 } from "lucide-react";
import * as React from "react";
import Link from "next/link";
import { Badge, Banner, Button, Card, Field, Input, cn, useToast, SkeletonTable, EmptyState, PageHeader, TableFrame } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { money } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TONE: Record<string, "verified" | "stale" | "disputed" | "unknown"> = { approved: "verified", under_review: "stale", applied: "stale", suspended: "disputed", rejected: "disputed" };

/** Tenants: one consultancy and its students (docs/spec/15 §2). Super admins only. */
export default function Tenants() {
  const toast = useToast();
  const [rows, setRows] = React.useState<any[] | null>(null);
  const [status, setStatus] = React.useState("");
  const [q, setQ] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", city: "", contact_name: "", contact_email: "", contact_phone: "", registration_number: "" });
  const [err, setErr] = React.useState<string | null>(null);
  const load = React.useCallback(() => admin<{ data: any[] }>(`tenants?status=${status}&q=${encodeURIComponent(q)}`).then((r) => setRows(r.data)).catch((e: ApiError) => setErr(e.message)), [status, q]);
  React.useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const create = async () => {
    try { await admin("tenants", { method: "POST", body: Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== "")) }); setAdding(false); toast({ title: "Consultancy added (under review)" }); load(); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  return (
    <div className="flex max-w-6xl flex-col gap-4">
      <PageHeader title="Consultancies" lead="Each consultancy is a tenant with its own students. Students join with the consultancy's code and their consent."
        actions={<><Button onClick={() => setAdding((a) => !a)}>Add consultancy</Button></>} />
      {err && <Banner tone="danger">{err}</Banner>}
      {adding && (
        <Card className="grid gap-3 p-5 sm:grid-cols-3">
          {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
            <Field key={k} id={k} label={k.replace(/_/g, " ")}><Input value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></Field>
          ))}
          <Button className="self-end" disabled={form.name.trim().length < 2} onClick={create}>Create</Button>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
        {["", "under_review", "approved", "suspended", "rejected"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn("rounded-full px-3.5 py-1.5 font-medium transition-colors text-sm", status === s ? "bg-primary text-primary-fg" : "text-muted hover:text-text")}>{s ? s.replace("_", " ") : "All"}</button>
        ))}
      </div>
      {!rows ? <SkeletonTable /> : !rows.length ? <EmptyState icon={Building2} title="No consultancies yet" body="Add a consultancy to give it a portal and an invite code for its students." /> : (
        <TableFrame><table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="p-2">Consultancy</th><th>Status</th><th>Code</th><th>Active students</th><th>Interviews</th><th>Revenue (all time)</th></tr></thead>
          <tbody className="divide-y divide-border">{rows.map((c) => (
            <tr key={c.id} className="hover:bg-surface">
              <td className="p-2"><Link href={`/tenants/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link><span className="block text-xs text-muted">{c.city}</span></td>
              <td><Badge tone={TONE[c.status] ?? "unknown"} icon={false}>{c.status.replace("_", " ")}</Badge></td>
              <td className="font-mono">{c.invite_code}</td><td className="tabular-nums">{c.active_students}</td><td className="tabular-nums">{c.interviews}</td>
              <td className="tabular-nums">{money(Number(c.revenue_minor))}</td>
            </tr>
          ))}</tbody>
        </table></TableFrame>
      )}
    </div>
  );
}
