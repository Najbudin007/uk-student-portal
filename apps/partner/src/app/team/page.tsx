"use client";
import * as React from "react";
import { Copy, Trash2 } from "lucide-react";
import { Badge, Banner, Button, Card, Field, Input, NativeSelect, Skeleton, useToast } from "@repo/ui";
import { ApiError, partner, type Role } from "@/lib/api";
import { day, name } from "@/lib/labels";

type Member = { id: string; role: Role; first_name: string; last_name: string; email: string; joined_at: string; last_login_at: string | null; assigned_students: number };
type Invite = { id: string; email: string; role: Role; expires_at: string };
type Team = { members: Member[]; invites: Invite[]; can_manage: boolean; me: string };

const ROLES: { value: Role; label: string; body: string }[] = [
  { value: "consultancy_owner", label: "Owner", body: "Everything: team, assignments, invite code, branding, all students." },
  { value: "consultancy_counsellor", label: "Counsellor", body: "Students assigned to them: reports, transcripts and notes." },
  { value: "consultancy_viewer", label: "Viewer", body: "Dashboard numbers only, no individual students." },
];
const roleLabel = (r: Role) => ROLES.find((x) => x.value === r)?.label ?? r;

export default function TeamPage() {
  const toast = useToast();
  const [t, setT] = React.useState<Team | null>(null);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<Role>("consultancy_counsellor");
  const [link, setLink] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const load = React.useCallback(() => partner<{ data: Team }>("team").then((r) => setT(r.data)), []);
  React.useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); await load(); toast({ title: ok }); } catch (e) { toast({ title: (e as ApiError).message }); }
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { const r = await partner<{ data: { url: string } }>("team/invites", { method: "POST", body: { email, role } }); setLink(r.data.url); setEmail(""); await load(); }
    catch (x) { toast({ title: (x as ApiError).message }); } finally { setBusy(false); }
  };
  if (!t) return <Skeleton className="h-80" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Team</h1>
        <p className="text-muted">Everyone signs in with their own email, password and authenticator app.</p>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs uppercase text-muted"><tr className="border-b border-border"><th className="p-3">Name</th><th>Role</th><th>Students</th><th>Last sign-in</th>{t.can_manage && <th className="pr-3" />}</tr></thead>
          <tbody>
            {t.members.map((m) => (
              <tr key={m.id} className="border-b border-border last:border-0">
                <td className="p-3"><p className="font-medium">{name(m)}{m.id === t.me && <span className="text-muted"> (you)</span>}</p><p className="text-xs text-muted">{m.email}</p></td>
                <td>
                  {t.can_manage && m.id !== t.me ? (
                    <NativeSelect className="w-auto" aria-label={`Role for ${name(m)}`} value={m.role} onChange={(e) => run(() => partner(`team/members/${m.id}`, { method: "PATCH", body: { role: e.target.value } }), "Role updated")}>
                      {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </NativeSelect>
                  ) : <Badge tone="neutral" icon={false}>{roleLabel(m.role)}</Badge>}
                </td>
                <td className="tabular-nums">{m.role === "consultancy_viewer" ? "—" : m.assigned_students}</td>
                <td className="text-muted">{day(m.last_login_at)}</td>
                {t.can_manage && (
                  <td className="pr-3 text-right">
                    {m.id !== t.me && <Button size="icon" variant="ghost" aria-label={`Remove ${name(m)}`} onClick={() => { if (window.confirm(`Remove ${name(m)} from the team? Their students become unassigned.`)) void run(() => partner(`team/members/${m.id}`, { method: "DELETE" }), "Removed from the team"); }}><Trash2 className="size-4" /></Button>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {t.can_manage && (
        <>
          <Card className="flex flex-col gap-4 p-5">
            <h2 className="font-semibold">Invite a team member</h2>
            <form onSubmit={invite} className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
              <Field id="email" label="Work email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
              <Field id="role" label="Role"><NativeSelect value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</NativeSelect></Field>
              <Button type="submit" loading={busy}>Send invite</Button>
            </form>
            <p className="text-xs text-muted">{ROLES.find((r) => r.value === role)?.body}</p>
            {link && (
              <Banner tone="success" title="Invite sent" action={<Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(link).then(() => toast({ title: "Link copied" }))}><Copy /> Copy link</Button>}>
                We emailed the link. You can also send it yourself; it works once and expires in 7 days. <code className="mt-1 block break-all text-xs">{link}</code>
              </Banner>
            )}
          </Card>
          {t.invites.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-2 font-semibold">Pending invites</h2>
              <ul className="divide-y divide-border text-sm">
                {t.invites.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2">
                    <span className="flex-1">{i.email} <span className="text-muted">· {roleLabel(i.role)} · expires {day(i.expires_at)}</span></span>
                    <Button size="sm" variant="ghost" onClick={() => run(() => partner(`team/invites/${i.id}`, { method: "DELETE" }), "Invite cancelled")}>Cancel</Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
