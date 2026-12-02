"use client";
import * as React from "react";
import Link from "next/link";
import { Badge, Card, EmptyState, Input, NativeSelect, Skeleton } from "@repo/ui";
import { partner } from "@/lib/api";
import { isRole, useMe } from "@/components/shell";
import { READINESS, day, name, type Readiness } from "@/lib/labels";

type Row = { id: string; first_name: string; last_name: string; joined_at: string; interviews: number; latest_score: number | null; readiness: Readiness | null;
  university: string | null; last_interview_at: string | null; assigned_member_id: string | null; assigned_to: string | null };
type Member = { id: string; first_name: string; last_name: string; role: string };

/** Students who joined with consent (only those assigned to you if you are a counsellor). No contact details are shared. */
export default function Students() {
  const me = useMe();
  const owner = isRole(me, "consultancy_owner");
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [unis, setUnis] = React.useState<string[]>([]);
  const [team, setTeam] = React.useState<Member[]>([]);
  const [f, setF] = React.useState({ q: "", readiness: "", university: "", assigned: "" });
  React.useEffect(() => { if (owner) partner<{ data: { members: Member[] } }>("team").then((r) => setTeam(r.data.members)); }, [owner]);
  React.useEffect(() => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const t = setTimeout(() => partner<{ data: Row[]; universities: string[] }>(`students${qs ? `?${qs}` : ""}`).then((r) => { setRows(r.data); if (!f.university) setUnis(r.universities); }), 250);
    return () => clearTimeout(t);
  }, [f]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Students</h1>
        <p className="text-muted">{owner ? "Everyone who joined with your code and shares their practice." : "Students assigned to you."}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Search by name" aria-label="Search by name" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <NativeSelect className="w-auto" aria-label="Readiness" value={f.readiness} onChange={(e) => setF({ ...f, readiness: e.target.value })}>
          <option value="">Any readiness</option>
          {(Object.keys(READINESS) as Readiness[]).map((k) => <option key={k} value={k}>{READINESS[k].label}</option>)}
          <option value="none">Not evaluated yet</option>
        </NativeSelect>
        {unis.length > 0 && (
          <NativeSelect className="w-auto" aria-label="University" value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })}>
            <option value="">Any university</option>{unis.map((u) => <option key={u} value={u}>{u}</option>)}
          </NativeSelect>
        )}
        {owner && (
          <NativeSelect className="w-auto" aria-label="Counsellor" value={f.assigned} onChange={(e) => setF({ ...f, assigned: e.target.value })}>
            <option value="">Any counsellor</option><option value="none">Unassigned</option>
            {team.filter((m) => m.role !== "consultancy_viewer").map((m) => <option key={m.id} value={m.id}>{name(m)}</option>)}
          </NativeSelect>
        )}
      </div>
      {!rows ? <Skeleton className="h-64" /> : rows.length === 0 ? (
        <EmptyState title="No students match" body={owner ? "Students appear here after they join with your invite code and agree to share." : "Ask your consultancy's owner to assign students to you."} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase text-muted">
              <tr className="border-b border-border"><th className="p-3">Student</th><th>University (latest interview)</th><th>Interviews</th><th>Latest</th><th>Readiness</th>{owner && <th>Counsellor</th>}<th className="pr-3">Joined</th></tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0 hover:bg-surface">
                  <td className="p-3"><Link className="font-medium text-primary hover:underline" href={`/students/${s.id}`}>{name(s)}</Link></td>
                  <td className="text-muted">{s.university ?? "—"}</td>
                  <td className="tabular-nums">{s.interviews}</td>
                  <td className="tabular-nums">{s.latest_score ?? "—"}</td>
                  <td>{s.readiness ? <Badge tone={READINESS[s.readiness].tone} icon={false}>{READINESS[s.readiness].label}</Badge> : <span className="text-muted">—</span>}</td>
                  {owner && <td className="text-muted">{s.assigned_to ?? "Unassigned"}</td>}
                  <td className="pr-3 text-muted">{day(s.joined_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-muted">Scores and readiness are AI estimates from practice interviews. They are not a prediction of any university or visa decision.</p>
    </div>
  );
}
