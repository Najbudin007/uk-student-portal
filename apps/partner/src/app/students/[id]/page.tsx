"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { Badge, Card, EmptyState, NativeSelect, Skeleton, useToast } from "@repo/ui";
import { ApiError, partner } from "@/lib/api";
import { Notes, type Note } from "@/components/notes";
import { READINESS, day, name, type Readiness } from "@/lib/labels";

type Interview = { id: string; status: string; pipeline_state: string; interview_type_name: string; template: string | null; university: string | null;
  started_at: string; overall_score: number | null; readiness: Readiness | null; evaluated_at: string | null };
type Student = { id: string; first_name: string; last_name: string; joined_at: string; share_history: boolean; share_recordings: boolean;
  assigned_member_id: string | null; interviews: Interview[]; notes: Note[]; can: { assign: boolean; note: boolean } };

export default function StudentPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const [s, setS] = React.useState<Student | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [team, setTeam] = React.useState<{ id: string; first_name: string; last_name: string; role: string }[]>([]);
  React.useEffect(() => {
    partner<{ data: Student }>(`students/${id}`).then((r) => {
      setS(r.data);
      if (r.data.can.assign) partner<{ data: { members: typeof team } }>("team").then((t) => setTeam(t.data.members.filter((m) => m.role !== "consultancy_viewer")));
    }).catch((e) => setErr((e as ApiError).message));
  }, [id]);
  const assign = async (member: string) => {
    try { setS((await partner<{ data: Student }>(`students/${id}/assignment`, { method: "PATCH", body: { member_id: member || null } })).data); toast({ title: "Assignment saved" }); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (err) return <EmptyState title="Student not available" body="They may have left your consultancy or stopped sharing, or they aren't assigned to you." />;
  if (!s) return <Skeleton className="h-64" />;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/students" className="inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft className="size-4" /> Students</Link>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">{name(s)}</h1>
          <p className="text-sm text-muted">Joined {day(s.joined_at)}</p>
        </div>
        {s.can.assign && (
          <label className="flex flex-col gap-1 text-sm">Counsellor
            <NativeSelect value={s.assigned_member_id ?? ""} onChange={(e) => assign(e.target.value)}>
              <option value="">Unassigned</option>{team.map((m) => <option key={m.id} value={m.id}>{name(m)}</option>)}
            </NativeSelect>
          </label>
        )}
      </div>
      <Card className="flex flex-wrap gap-x-6 gap-y-2 p-4 text-sm">
        <span className="font-medium">What {s.first_name} shares with you:</span>
        <span>Scores, red flags, feedback and transcripts</span>
        <span className="inline-flex items-center gap-1">{s.share_history ? <Eye className="size-4" /> : <EyeOff className="size-4" />}{s.share_history ? "Including interviews from before joining" : "Only interviews since joining"}</span>
        <span className="inline-flex items-center gap-1">{s.share_recordings ? <Eye className="size-4" /> : <EyeOff className="size-4" />}{s.share_recordings ? "Recordings" : "No recordings"}</span>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Interviews</h2>
        {s.interviews.length === 0 ? <EmptyState title="No shared interviews yet" body="Interviews appear here once the student practises." /> : (
          <Card className="divide-y divide-border p-0">
            {s.interviews.map((i) => (
              <Link key={i.id} href={`/students/${id}/interviews/${i.id}`} className="flex flex-wrap items-center gap-3 p-3 hover:bg-surface">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{i.template ?? i.interview_type_name}</p>
                  <p className="text-xs text-muted">{i.university ? `${i.university} · ` : ""}{day(i.started_at)}</p>
                </div>
                {i.readiness ? <Badge tone={READINESS[i.readiness].tone} icon={false}>{READINESS[i.readiness].label}</Badge>
                  : <Badge tone="unknown" icon={false}>{i.pipeline_state === "failed" ? "Couldn't evaluate" : i.status === "evaluated" ? "Evaluated" : "Being evaluated"}</Badge>}
                <span className="w-10 text-right tabular-nums">{i.overall_score ?? "—"}</span>
              </Link>
            ))}
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Notes</h2>
        <Notes studentId={id} notes={s.notes} canWrite={s.can.note} onChange={(notes) => setS({ ...s, notes })} />
      </section>
    </div>
  );
}
