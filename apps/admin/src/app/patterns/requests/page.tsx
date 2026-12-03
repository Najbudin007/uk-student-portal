"use client";
import { Route } from "lucide-react";
import * as React from "react";
import { Badge, Button, useToast, SkeletonTable, EmptyState, PageHeader, TableFrame } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { date } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Requests() {
  const toast = useToast();
  const [rows, setRows] = React.useState<any[] | null>(null);
  React.useEffect(() => { admin<{ data: any[] }>("patterns/requests").then((r) => setRows(r.data)); }, []);
  const resolve = async (r: any, status: string) => {
    const note = window.prompt("Message for the student (optional):") ?? undefined;
    try { setRows((await admin<{ data: any[] }>(`patterns/requests/${r.public_id}`, { method: "POST", body: { status, response_note: note || null } })).data); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (!rows) return <SkeletonTable />;
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <PageHeader title="Students' university requests" lead="Verify the university's guidance (or counsellor input), configure its pattern, then mark the request available." />
      {!rows.length ? <EmptyState icon={Route} title="No requests" body="When a student asks for a university's interview pattern, it appears here." /> : (
        <TableFrame><table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="p-2">University</th><th>Demand</th><th>Student says</th><th>Requested</th><th>Status</th><th /></tr></thead>
          <tbody className="divide-y divide-border">{rows.map((r) => (
            <tr key={r.public_id}>
              <td className="p-2">{r.matched_university ?? r.university_name}{r.notes && <span className="block text-xs text-muted">{r.notes}</span>}</td>
              <td className="tabular-nums">{r.demand}</td><td>{r.interview_kind.replace("_", " ")}</td><td>{date(r.created_at)}</td>
              <td><Badge tone={r.status === "available" ? "verified" : r.status === "declined" ? "disputed" : "stale"} icon={false}>{r.status.replace("_", " ")}</Badge></td>
              <td className="flex gap-1 py-1">
                {r.status === "open" && <Button size="sm" variant="ghost" onClick={() => resolve(r, "in_progress")}>Start</Button>}
                {r.status !== "available" && <Button size="sm" variant="ghost" onClick={() => resolve(r, "available")}>Available</Button>}
                {r.status !== "declined" && <Button size="sm" variant="ghost" onClick={() => resolve(r, "declined")}>Decline</Button>}
              </td>
            </tr>
          ))}</tbody>
        </table></TableFrame>
      )}
    </div>
  );
}
