"use client";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, UserPlus } from "lucide-react";
import { Badge, Button, Card, EmptyState, IllustrationProgress, ScoreBar, Skeleton, Stat } from "@repo/ui";
import { partner } from "@/lib/api";
import { isRole, useMe } from "@/components/shell";
import { READINESS, day, name, type Readiness } from "@/lib/labels";

type Dash = {
  scope: "all" | "assigned";
  students: { active: number; joined_30d: number; left_30d: number | null; evaluated: number };
  interviews: { taken: number; evaluated: number; last_30d: number };
  average_score: number | null;
  readiness: Record<Readiness, number>;
  red_flag_hotspots: { type: string; label: string; students: number; share: number }[];
  recent: { student_id: string; first_name: string; last_name: string; session_id: string; overall_score: number; readiness: Readiness; completed_at: string }[];
};

/** How the consultancy's students are doing (11 §8): counts, readiness, red-flag hotspots, latest results. */
export default function Dashboard() {
  const me = useMe();
  const [d, setD] = React.useState<Dash | null>(null);
  React.useEffect(() => { partner<{ data: Dash }>("dashboard").then((r) => setD(r.data)); }, []);
  if (!d) return <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>;

  const total = d.readiness.ready + d.readiness.borderline + d.readiness.not_ready;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Hello, {me.first_name}</h1>
        <p className="text-muted">{d.scope === "assigned" ? "Students assigned to you" : `All ${me.consultancy.name} students`} who share their practice with you.</p>
      </div>

      {d.students.active === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <IllustrationProgress className="h-28 w-auto" />
          <h2 className="text-lg font-semibold">{d.scope === "assigned" ? "No students assigned to you yet" : "No students yet"}</h2>
          <p className="max-w-md text-sm text-muted">{d.scope === "assigned" ? "Your consultancy's owner assigns students to counsellors." : "Share your invite link or code. Students choose what to share with you when they join."}</p>
          {d.scope === "all" && <Button asChild><Link href="/invite"><UserPlus /> Invite students</Link></Button>}
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4"><Stat label="Active students" value={d.students.active} sub={`+${d.students.joined_30d} in 30 days${d.students.left_30d ? ` · ${d.students.left_30d} left` : ""}`} /></Card>
            <Card className="p-4"><Stat label="Interviews taken" value={d.interviews.taken} sub={`${d.interviews.last_30d} in the last 30 days`} /></Card>
            <Card className="p-4"><Stat label="Average latest score" value={d.average_score ?? "—"} sub={<span className="inline-flex items-center gap-1"><Badge tone="ai" icon={false}>AI estimate</Badge> of {d.students.evaluated} students</span>} /></Card>
            <Card className="p-4"><Stat label="Interview-ready" value={total ? `${Math.round((d.readiness.ready / total) * 100)}%` : "—"} sub={`${d.readiness.ready} of ${total} evaluated`} /></Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="font-semibold">Readiness (latest interview)</h2>
              {total === 0 ? <p className="text-sm text-muted">No evaluated interviews yet.</p> : (Object.keys(READINESS) as Readiness[]).map((k) => (
                <ScoreBar key={k} label={READINESS[k].label} value={d.readiness[k]} max={total} display={`${d.readiness[k]} students`} />
              ))}
            </Card>
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-warning" /> Red-flag hotspots</h2>
              {d.red_flag_hotspots.length === 0 ? <p className="text-sm text-muted">No red flags in evaluated interviews.</p> : d.red_flag_hotspots.map((f) => (
                <ScoreBar key={f.type} label={f.label} value={Math.round(f.share * 100)} max={100} display={`${Math.round(f.share * 100)}% · ${f.students} students`} />
              ))}
              <p className="text-xs text-muted">Share of evaluated students with this flag in their shared interviews. Flags are AI estimates; check the transcript.</p>
            </Card>
          </div>

          {isRole(me, "consultancy_owner", "consultancy_counsellor") && (
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Latest results</h2>
              {d.recent.length === 0 ? <EmptyState title="No evaluated interviews yet" body="Results appear here once a student's interview has been evaluated." /> : (
                <ul className="divide-y divide-border">
                  {d.recent.map((r) => (
                    <li key={r.session_id}>
                      <Link href={`/students/${r.student_id}/interviews/${r.session_id}`} className="flex items-center gap-3 py-2 hover:text-primary">
                        <span className="flex-1 font-medium">{name(r)}</span>
                        <Badge tone={READINESS[r.readiness].tone} icon={false}>{READINESS[r.readiness].label}</Badge>
                        <span className="w-10 text-right tabular-nums">{r.overall_score}</span>
                        <span className="hidden w-28 text-right text-sm text-muted sm:block">{day(r.completed_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
