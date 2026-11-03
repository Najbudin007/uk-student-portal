"use client";
import * as React from "react";
import Link from "next/link";
import { Heart, Plus, ArrowUp, ArrowDown, Trash2, Download, LayoutList, KanbanSquare, AlertTriangle, Pencil } from "lucide-react";
import { Banner, Button, Card, Dialog, DialogContent, EmptyState, Input, NativeSelect, Segmented, Textarea, useToast, cn, Badge } from "@repo/ui";
import { PageTitle, UniLogo, courseHref, CompareToggle, EnglishStatusLine } from "@/components/domain";
import { itemByCourseId } from "@/lib/search";
import { courseById, universityBySlug } from "@/lib/mock/data";
import { eligibility } from "@/lib/eligibility";
import { dateLong, daysUntil, ieltsText, intakeLabel, money, relativeDays } from "@/lib/format";
import { snapshotOf, STATUS_LABEL, useStore, type ShortlistItem, type ShortlistStatus } from "@/lib/store";

const STATUSES = Object.keys(STATUS_LABEL) as ShortlistStatus[];
const STATUS_TONE: Record<ShortlistStatus, string> = { considering: "bg-surface-2", applying: "bg-primary-soft text-primary", applied: "bg-ai-soft text-ai", offer: "bg-success-soft text-success", rejected: "bg-danger-soft text-danger", withdrawn: "bg-surface-2 text-muted" };

function diff(item: ShortlistItem) {
  const now = snapshotOf(item.course_id);
  const out: { label: string; from: string; to: string }[] = [];
  if (item.snapshot.tuition_minor !== now.tuition_minor) out.push({ label: "Tuition", from: item.snapshot.tuition_minor ? money(item.snapshot.tuition_minor) : "—", to: now.tuition_minor ? money(now.tuition_minor) : "—" });
  if (item.snapshot.ielts_overall !== now.ielts_overall) out.push({ label: "IELTS", from: String(item.snapshot.ielts_overall ?? "—"), to: String(now.ielts_overall ?? "—") });
  if (item.snapshot.deadline !== now.deadline) out.push({ label: "Deadline", from: item.snapshot.deadline ? dateLong(item.snapshot.deadline) : "—", to: now.deadline ? dateLong(now.deadline) : "—" });
  return out;
}

function ItemCard({ item, listId, index, total, compact }: { item: ShortlistItem; listId: string; index: number; total: number; compact?: boolean }) {
  const s = useStore();
  const toast = useToast();
  const it = itemByCourseId(item.course_id);
  const [note, setNote] = React.useState(item.note);
  if (!it) return <Card className="p-4 opacity-60"><p className="font-medium">No longer available</p><p className="text-sm text-muted">This course has been removed by the university.</p></Card>;
  const changes = diff(item);
  const elig = s.user ? eligibility(courseById(item.course_id)!, universityBySlug(it.university.slug)!, s.user) : null;
  const dl = it.intake?.application_deadline;
  const remove = () => {
    const removed = s.removeItem(listId, item.id);
    if (removed) toast({ title: "Removed from shortlist", action: { label: "Undo", onClick: () => s.restoreItem(listId, removed) } });
  };
  return (
    <Card className="flex flex-col gap-3 p-4">
      {changes.length > 0 && (
        <Banner tone="warning" title="Changed since you saved" action={<Button size="sm" variant="ghost" onClick={() => s.updateItem(listId, item.id, { snapshot: snapshotOf(item.course_id) })}>Dismiss</Button>}>
          <ul>{changes.map((c) => <li key={c.label}>{c.label}: <s className="text-muted">{c.from}</s> → <b>{c.to}</b></li>)}</ul>
        </Banner>
      )}
      <div className="flex items-start gap-3">
        <UniLogo logo={it.university.logo} name={it.university.name} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-muted">{it.university.name}</p>
          <Link href={courseHref(it)} className="font-semibold hover:underline">{it.course.award} {it.course.title}</Link>
          <p className="text-sm text-muted">{it.location.city} · {it.tuition ? `${money(it.tuition.amount_minor)}/yr` : "Tuition not published"} · IELTS {it.english.ielts ? ieltsText(it.english.ielts.overall, null, it.english.ielts.min_component) : "—"}</p>
        </div>
        {!compact && (
          <div className="flex flex-col">
            <button className="grid size-9 place-items-center rounded-md hover:bg-surface disabled:opacity-30" disabled={index === 0} onClick={() => s.moveItem(listId, item.id, -1)} aria-label="Move up"><ArrowUp className="size-4" /></button>
            <button className="grid size-9 place-items-center rounded-md hover:bg-surface disabled:opacity-30" disabled={index === total - 1} onClick={() => s.moveItem(listId, item.id, 1)} aria-label="Move down"><ArrowDown className="size-4" /></button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect aria-label="Application status" value={item.status} onChange={(e) => s.updateItem(listId, item.id, { status: e.target.value as ShortlistStatus })} className={cn("h-9 w-auto rounded-full border-0 px-3 text-sm font-medium", STATUS_TONE[item.status])}>
          {STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
        </NativeSelect>
        {it.intake && <Badge icon={false}>{intakeLabel(it.intake.month, it.intake.year)}</Badge>}
        {dl && <span className={cn("text-sm", daysUntil(dl) <= 14 ? "font-medium text-warning" : "text-muted")}>Deadline {relativeDays(dl)} · {dateLong(dl)}</span>}
        {elig && <span className="ml-auto"><EnglishStatusLine status={elig.items.find((i) => i.kind === "english")?.status} /></span>}
      </div>
      {!compact && (
        <>
          <Textarea aria-label="Private note" placeholder="Add a private note…" className="min-h-16 text-sm" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== item.note && (s.updateItem(listId, item.id, { note }), toast({ title: "Note saved" }))} />
          <div className="flex items-center justify-between">
            <CompareToggle courseId={item.course_id} />
            <Button variant="ghost" size="sm" onClick={remove}><Trash2 /> Remove</Button>
          </div>
        </>
      )}
    </Card>
  );
}

function exportCsv(name: string, items: ShortlistItem[]) {
  const head = ["university", "course", "award", "city", "intake", "deadline", "tuition", "currency", "academic_year", "ielts", "pte", "status", "note", "last_verified"];
  const rows = items.map((i) => {
    const it = itemByCourseId(i.course_id);
    return [it?.university.name, it?.course.title, it?.course.award, it?.location.city, it?.intake ? intakeLabel(it.intake.month, it.intake.year) : "", it?.intake?.application_deadline ?? "", it?.tuition ? (it.tuition.amount_minor / 100).toFixed(0) : "", "GBP", it?.tuition?.academic_year ?? "", it?.english.ielts?.overall ?? "", it?.english.pte?.overall ?? "", i.status, i.note, it?.oldest_verified_at.slice(0, 10) ?? ""];
  });
  const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `${name.toLowerCase().replace(/\s+/g, "-")}.csv`;
  a.click();
}

export function ShortlistPage() {
  const s = useStore();
  const toast = useToast();
  const [active, setActive] = React.useState<string>("default");
  const [view, setView] = React.useState<"list" | "board">("list");
  const [newOpen, setNewOpen] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [name, setName] = React.useState("");
  if (!s.hydrated) return <div className="container-page py-16" />;

  const lists = s.user ? s.shortlists : [{ id: "guest", name: "Saved on this device", is_default: true, items: s.guestItems }];
  const list = lists.find((l) => l.id === active) ?? lists[0]!;

  return (
    <div className="container-page">
      <PageTitle title="Shortlist" sub={`${list.items.length} course${list.items.length === 1 ? "" : "s"}`} action={
        <div className="flex gap-2">
          <Segmented label="View" value={view} onChange={setView} className="hidden lg:inline-flex" options={[{ value: "list", label: <span className="inline-flex items-center gap-1"><LayoutList className="size-4" />List</span> }, { value: "board", label: <span className="inline-flex items-center gap-1"><KanbanSquare className="size-4" />Board</span> }]} />
          {list.items.length > 0 && <Button variant="secondary" size="sm" onClick={() => exportCsv(list.name, list.items)}><Download /> CSV</Button>}
        </div>
      } />
      {!s.user && (
        <Banner tone="info" title="Your shortlist is only saved on this device" className="mb-4" action={<Button asChild size="sm"><Link href="/auth/sign-in?context=keep%20your%20shortlist">Sign in</Link></Button>}>
          Sign in to keep it on every device and get deadline reminders. Guests can save up to 20 courses.
        </Banner>
      )}
      {s.user && (
        <div className="no-scrollbar mb-4 flex items-center gap-2 overflow-x-auto border-b border-border">
          {lists.map((l) => (
            <button key={l.id} onClick={() => setActive(l.id)} className={cn("-mb-px min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium", list.id === l.id ? "border-primary text-text" : "border-transparent text-muted")}>
              {l.name} <span className="text-muted">({l.items.length})</span>
            </button>
          ))}
          {lists.length < 5 && <Button variant="ghost" size="sm" onClick={() => { setName(""); setRenaming(false); setNewOpen(true); }}><Plus /> New list</Button>}
          {!list.is_default && (
            <div className="ml-auto flex shrink-0">
              <Button variant="ghost" size="sm" onClick={() => { setName(list.name); setRenaming(true); setNewOpen(true); }}><Pencil /> Rename</Button>
              <Button variant="ghost" size="sm" onClick={() => { s.deleteList(list.id); setActive("default"); toast({ title: `Deleted “${list.name}”` }); }}><Trash2 /> Delete</Button>
            </div>
          )}
        </div>
      )}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent title={renaming ? "Rename list" : "New shortlist"} description="e.g. Safe, Dream, January options">
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; if (renaming) s.renameList(list.id, name.trim()); else { const id = s.createList(name.trim()); if (id) setActive(id); } setNewOpen(false); }}>
            <Input aria-label="List name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus />
            <Button type="submit">{renaming ? "Save" : "Create list"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      {list.items.length === 0 ? (
        <EmptyState icon={Heart} title="No courses saved yet" body="Tap the heart on any course to save it here. We'll remind you before deadlines and tell you if fees or requirements change." action={<Button asChild><Link href="/courses">Find courses</Link></Button>} />
      ) : view === "board" ? (
        <div className="hidden gap-3 lg:grid lg:grid-cols-6">
          {STATUSES.map((st) => (
            <div key={st} className="flex flex-col gap-2 rounded-[12px] bg-surface p-2">
              <p className="px-1 text-sm font-semibold">{STATUS_LABEL[st]} <span className="text-muted">{list.items.filter((i) => i.status === st).length}</span></p>
              {list.items.filter((i) => i.status === st).map((i) => <ItemCard key={i.id} item={i} listId={list.id} index={0} total={1} compact />)}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {list.items.map((i, k) => <ItemCard key={i.id} item={i} listId={list.id} index={k} total={list.items.length} />)}
        </div>
      )}
      {list.items.some((i) => diff(i).length) && <p className="mt-4 flex items-center gap-2 text-sm text-muted"><AlertTriangle className="size-4 text-warning" />Some saved courses have changed. Review the highlighted items.</p>}
    </div>
  );
}
