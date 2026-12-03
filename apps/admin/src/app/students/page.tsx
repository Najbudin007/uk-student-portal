"use client";
import * as React from "react";
import Link from "next/link";
import { Input, SkeletonTable, PageHeader, TableFrame } from "@repo/ui";
import { admin } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Students() {
  const [q, setQ] = React.useState("");
  const [rows, setRows] = React.useState<any[] | null>(null);
  const [tenant, setTenant] = React.useState("");
  const [tenants, setTenants] = React.useState<any[]>([]);
  React.useEffect(() => { admin<{ data: any[] }>("tenants").then((r) => setTenants(r.data)).catch(() => setTenants([])); }, []);
  React.useEffect(() => {
    const t = setTimeout(() => admin<{ data: any[] }>(`students?q=${encodeURIComponent(q)}&consultancy=${tenant}`).then((r) => setRows(r.data)), 300);
    return () => clearTimeout(t);
  }, [q, tenant]);
  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <PageHeader title="Students" />
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-sm" placeholder="Search by name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        {tenants.length > 0 && (
          <select aria-label="Consultancy" className="h-11 rounded-md border border-border bg-bg px-2 text-sm" value={tenant} onChange={(e) => setTenant(e.target.value)}>
            <option value="">All consultancies</option><option value="none">Direct (no consultancy)</option>
            {tenants.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </div>
      {!rows ? <SkeletonTable /> : (
        <TableFrame><table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="p-2">Name</th><th>Consultancy</th><th>Phone</th><th>Email</th><th>Credits</th><th>Status</th></tr></thead>
          <tbody className="divide-y divide-border">{rows.map((s) => (
            <tr key={s.id}><td className="p-2"><Link className="text-primary hover:underline" href={`/students/${s.id}`}>{s.name}</Link></td><td>{s.consultancy ?? <span className="text-muted">Direct</span>}</td><td>{s.phone_masked}</td><td>{s.email}</td><td>{s.credits.interview} (+{s.credits.demo} demo)</td><td>{s.status}</td></tr>
          ))}</tbody>
        </table></TableFrame>
      )}
    </div>
  );
}
