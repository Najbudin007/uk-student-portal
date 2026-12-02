"use client";
import * as React from "react";
import { Trash2 } from "lucide-react";
import { Button, Textarea, useToast } from "@repo/ui";
import { ApiError, partner } from "@/lib/api";
import { useMe } from "@/components/shell";
import { day } from "@/lib/labels";

export type Note = { id: string; body: string; created_at: string; session_id: string | null; author_id: string; author: string };

/** Counsellor notes: private to your consultancy, but part of the student's own data export (it is about them). */
export function Notes({ studentId, sessionId, notes, canWrite, onChange }: { studentId: string; sessionId?: string; notes: Note[]; canWrite: boolean; onChange: (n: Note[]) => void }) {
  const me = useMe();
  const toast = useToast();
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const r = await partner<{ data: Note[] }>(`students/${studentId}/notes`, { method: "POST", body: { body, session_id: sessionId ?? null } });
      onChange(r.data);
      setBody("");
    } catch (e) { toast({ title: (e as ApiError).message }); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    try { await partner(`notes/${id}`, { method: "DELETE" }); onChange(notes.filter((n) => n.id !== id)); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div className="flex flex-col gap-2">
          <Textarea rows={3} maxLength={4000} aria-label="New note" placeholder={sessionId ? "Note on this interview, e.g. what to practise next" : "Note on this student"} value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted">Visible to your team. The student receives it if they download their data.</p>
            <Button size="sm" loading={busy} disabled={!body.trim()} onClick={add}>Add note</Button>
          </div>
        </div>
      )}
      {notes.length === 0 ? <p className="text-sm text-muted">No notes yet.</p> : (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-md border border-border p-3 text-sm">
              <p className="whitespace-pre-wrap">{n.body}</p>
              <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                <span className="flex-1">{n.author} · {day(n.created_at)}</span>
                {canWrite && (n.author_id === me.id || me.role === "consultancy_owner") && (
                  <Button size="icon" variant="ghost" aria-label="Delete note" onClick={() => remove(n.id)}><Trash2 className="size-4" /></Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
