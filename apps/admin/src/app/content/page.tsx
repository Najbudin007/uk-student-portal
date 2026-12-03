"use client";
import * as React from "react";
import { ExternalLink, LibraryBig } from "lucide-react";
import { Badge, Banner, Button, Card, cn, useToast, SkeletonTable, EmptyState, PageHeader } from "@repo/ui";
import { admin, ApiError } from "@/lib/api";
import { can, useStaff } from "@/components/shell";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tab = "sources" | "questions" | "templates";

/**
 * Question bank workflow (docs/spec/12 §3.2): verify each source by opening it and confirming the publisher and wording;
 * then approve the questions it covers (the database refuses approval without a verified source); then publish
 * templates once every slot has enough approved questions.
 */
export default function Content() {
  const [tab, setTab] = React.useState<Tab>("sources");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Question bank" lead="Students only see approved questions, and only see a source badge when that source is verified." />
      <div className="inline-flex w-fit gap-1 rounded-full border border-border bg-bg p-1 text-sm shadow-card">{(["sources", "questions", "templates"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={cn("rounded-full px-3.5 py-1.5 font-medium transition-colors capitalize", tab === t ? "bg-primary text-primary-fg" : "text-muted hover:text-text")}>{t}</button>)}</div>
      {tab === "sources" ? <Sources /> : tab === "questions" ? <Questions /> : <Templates />}
    </div>
  );
}

function Sources() {
  const staff = useStaff();
  const toast = useToast();
  const [rows, setRows] = React.useState<any[] | null>(null);
  const load = () => admin<{ data: any[] }>("content/sources").then((r) => setRows(r.data));
  React.useEffect(() => { void load(); }, []);
  const verify = async (s: any, status: string) => {
    const note = window.prompt(status === "verified" ? "What did you check? (e.g. 'Opened URL 2 Dec 2026; publisher and wording match')" : "Why?");
    if (!note || note.trim().length < 5) return;
    try { setRows((await admin<{ data: any[] }>(`content/sources/${s.public_id}/verify`, { method: "POST", body: { status, note } })).data); toast({ title: `Source ${status}` }); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (!rows) return <SkeletonTable />;
  return (
    <div className="flex flex-col gap-3">
      {rows.map((s) => (
        <Card key={s.public_id} className="flex flex-col gap-2 p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <b>{s.title}</b>
            <Badge tone={s.verification_status === "verified" ? "verified" : s.verification_status === "disputed" ? "disputed" : "unknown"} icon={false}>{s.verification_status}</Badge>
            <Badge tone="neutral" icon={false}>{s.source_type.replace(/_/g, " ")}</Badge>
            {s.reports_asked && <Badge tone="primary" icon={false}>says questions were asked</Badge>}
            <span className="text-muted">{s.interview_types.join(", ")} · {s.question_count} questions</span>
          </div>
          <p className="text-muted">{s.publisher_name ?? "Publisher unknown"}{s.document_version ? ` · ${s.document_version}` : ""}{s.reported_period ? ` · ${s.reported_period}` : ""}</p>
          <p className="italic text-muted">{s.claim}</p>
          {s.source_url && <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline">{s.source_url}<ExternalLink className="size-3" /></a>}
          {s.verification_note && <p className="text-xs text-muted">Note: {s.verification_note}{s.verified_by ? ` (${s.verified_by})` : ""}</p>}
          {can(staff, "question_sources.verify") && (
            <div className="flex gap-2">
              {s.verification_status !== "verified" && <Button size="sm" onClick={() => verify(s, "verified")}>Mark verified</Button>}
              {s.verification_status !== "disputed" && <Button size="sm" variant="secondary" onClick={() => verify(s, "disputed")}>Dispute</Button>}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

function Questions() {
  const staff = useStaff();
  const toast = useToast();
  const [status, setStatus] = React.useState("in_review");
  const [rows, setRows] = React.useState<any[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const load = React.useCallback(() => admin<{ data: any[] }>(`content/questions?status=${status}`).then((r) => setRows(r.data)).catch((e: ApiError) => setErr(e.message)), [status]);
  React.useEffect(() => { setRows(null); void load(); }, [load]);
  const setQ = async (q: any, next: string) => {
    try { await admin(`content/questions/${q.public_id}/status`, { method: "POST", body: { status: next } }); toast({ title: `Question ${next}` }); load(); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  const edit = async (q: any) => {
    const text = window.prompt("New wording (creates a new version and sends the question back to review):", q.text);
    if (!text || text === q.text) return;
    try { await admin(`content/questions/${q.public_id}`, { method: "PATCH", body: { text } }); toast({ title: "New version saved" }); load(); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="inline-flex w-fit gap-1 rounded-full border border-border bg-bg p-1 text-sm shadow-card">{["in_review", "approved", "retired", "draft"].map((s) => <button key={s} onClick={() => setStatus(s)} className={cn("rounded-full px-3.5 py-1.5 font-medium transition-colors", status === s ? "bg-surface-2 font-medium" : "hover:bg-surface")}>{s.replace("_", " ")}</button>)}</div>
      {err && <Banner tone="danger">{err}</Banner>}
      {!rows ? <SkeletonTable /> : !rows.length ? <EmptyState icon={LibraryBig} title="No questions match" body="Try another filter, or add a question." /> : rows.map((q) => (
        <Card key={q.public_id} className="flex flex-col gap-2 p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2"><Badge tone="neutral" icon={false}>{q.topic_label}</Badge><span className="text-muted">{q.interview_types.join(", ")} · v{q.version} · asked {q.times_asked}× · avg {q.average_score ?? "—"}</span></div>
          <p className="font-medium">{q.text}</p>
          <ul className="text-xs text-muted">{q.sources.map((s: any, i: number) => <li key={i}>{s.title} ({s.status}, {s.match}, for {s.types}): “{s.source_text}”</li>)}</ul>
          {can(staff, "interview_content.manage") && (
            <div className="flex flex-wrap gap-2">
              {q.status !== "approved" && <Button size="sm" disabled={!q.can_approve} onClick={() => setQ(q, "approved")}>{q.can_approve ? "Approve" : "Approve (needs a verified source)"}</Button>}
              {q.status !== "retired" && <Button size="sm" variant="secondary" onClick={() => setQ(q, "retired")}>Retire</Button>}
              <Button size="sm" variant="ghost" onClick={() => edit(q)}>Edit wording</Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

function Templates() {
  const staff = useStaff();
  const toast = useToast();
  const [rows, setRows] = React.useState<any[] | null>(null);
  React.useEffect(() => { admin<{ data: any[] }>("content/templates").then((r) => setRows(r.data)); }, []);
  const set = async (t: any, status: string) => {
    try { setRows((await admin<{ data: any[] }>(`content/templates/${t.public_id}/status`, { method: "POST", body: { status } })).data); toast({ title: `Template ${status}` }); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (!rows) return <SkeletonTable />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {rows.map((t) => (
        <Card key={t.public_id} className="flex flex-col gap-2 p-4 text-sm">
          <div className="flex items-center gap-2"><b>{t.name}</b><Badge tone={t.status === "published" ? "verified" : "unknown"} icon={false}>{t.status}</Badge></div>
          <p className="text-muted">{t.interview_type} · {t.format} · {t.purpose} · {t.question_count} questions · {t.answer_seconds}s per answer</p>
          <ul className="text-xs">{t.slots.map((s: any) => <li key={s.topic} className={s.approved_pool < s.question_count ? "text-danger" : "text-muted"}>{s.topic}: needs {s.question_count}, {s.approved_pool} approved</li>)}</ul>
          {can(staff, "interview_content.manage") && (
            <div className="flex gap-2">
              {t.status !== "published" && <Button size="sm" disabled={!t.ready} onClick={() => set(t, "published")}>{t.ready ? "Publish" : "Publish (not enough approved questions)"}</Button>}
              {t.status === "published" && <Button size="sm" variant="secondary" onClick={() => set(t, "draft")}>Unpublish</Button>}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
