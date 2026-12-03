"use client";
import * as React from "react";
import { Building2 } from "lucide-react";
import { Banner, Button, Card, Checkbox, Field, Input, useToast } from "@repo/ui";
import { api, ApiError } from "@/lib/api";

interface Found { id: string; name: string; city: string | null; logo_url?: string | null; shares: string[] }
interface Link { id: string; name: string; city: string | null; logo_url?: string | null; share_history: boolean; share_recordings: boolean; started_at: string; shares: string[] }

/**
 * Join or leave a consultancy (docs/spec/11 §4.2). The student owns their data (rule 10): the consultancy sees only what
 * is listed here, because the student agrees to it, and leaving hides it again straight away.
 */
export function ConsultancySection({ initialCode }: { initialCode?: string }) {
  const toast = useToast();
  const [link, setLink] = React.useState<Link | null | undefined>(undefined);
  const [code, setCode] = React.useState(initialCode ?? "");
  const [found, setFound] = React.useState<Found | null>(null);
  const [agree, setAgree] = React.useState(false);
  const [history, setHistory] = React.useState(false);
  const [recordings, setRecordings] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { api<{ data: Link | null }>("/api/v1/me/consultancy").then((r) => setLink(r.data)).catch(() => setLink(null)); }, []);
  const lookup = React.useCallback(async (c: string) => {
    setErr(null); setFound(null);
    try { setFound((await api<{ data: Found }>(`/api/v1/consultancies/lookup?code=${encodeURIComponent(c)}`)).data); }
    catch (e) { setErr((e as ApiError).message); }
  }, []);
  React.useEffect(() => { if (initialCode) void lookup(initialCode); }, [initialCode, lookup]);

  if (link === undefined) return null;
  return (
    <Card className="flex flex-col gap-4 p-6 sm:p-7">
      <p className="flex items-center gap-2 font-semibold"><Building2 className="size-5 text-primary" />Your consultancy</p>
      {/* An invite for a different consultancy than the current one offers a switch (one active link, D-1). */}
      {link && !(found && found.id !== link.id) ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {link.logo_url && <img src={link.logo_url} alt={`${link.name} logo`} className="h-10 w-auto max-w-40 self-start object-contain" />}
          <p className="text-sm">You're linked to <b>{link.name}</b>{link.city ? `, ${link.city}` : ""}. They can see your {link.shares.join(", ")}
            {link.share_recordings ? ", and your recordings" : ""}{link.share_history ? " (including interviews from before you joined)" : ""}.</p>
          <Button variant="secondary" size="sm" className="self-start" loading={busy} onClick={async () => {
            if (!window.confirm(`Leave ${link.name}? They will no longer see your interviews.`)) return;
            setBusy(true);
            try { await api("/api/v1/me/consultancy", { method: "DELETE" }); setLink(null); toast({ title: "You've left the consultancy" }); } finally { setBusy(false); }
          }}>Leave consultancy</Button>
        </>
      ) : !found ? (
        <>
          <p className="text-sm text-muted">If a consultancy is helping with your application, enter the code they gave you. You can leave at any time.</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field id="cc" label="Consultancy code" className="w-48"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={16} /></Field>
            <Button variant="secondary" disabled={code.trim().length < 6} onClick={() => lookup(code)}>Continue</Button>
          </div>
          {err && <p className="text-sm text-danger">{err}</p>}
        </>
      ) : (
        <>
          <Banner tone="info" title={`Share your interview results with ${found.name}?`}>
            They will see your {found.shares.join(", ")}. They will not own your account or your data, and you can stop sharing at any time by leaving.
            {link && <span className="mt-1 block font-medium">You&apos;re linked to {link.name} now. Joining {found.name} ends that link, and {link.name} will no longer see your interviews.</span>}
          </Banner>
          <label className="flex items-start gap-3 text-sm"><Checkbox checked={history} onCheckedChange={(v) => setHistory(v === true)} className="mt-0.5" />Also share interviews I took before joining</label>
          <label className="flex items-start gap-3 text-sm"><Checkbox checked={recordings} onCheckedChange={(v) => setRecordings(v === true)} className="mt-0.5" />Also share my video recordings</label>
          <label className="flex items-start gap-3 text-sm font-medium"><Checkbox checked={agree} onCheckedChange={(v) => setAgree(v === true)} className="mt-0.5" aria-label="I agree to share" />
            I agree to share the information above with {found.name}.</label>
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex gap-2">
            <Button disabled={!agree} loading={busy} onClick={async () => {
              setBusy(true); setErr(null);
              try {
                setLink((await api<{ data: Link }>("/api/v1/me/consultancy", { method: "POST", body: { code, consent: true, share_history: history, share_recordings: recordings } })).data);
                toast({ title: `You've joined ${found.name}` });
              } catch (e) { setErr((e as ApiError).message); } finally { setBusy(false); }
            }}>Join {found.name}</Button>
            <Button variant="ghost" onClick={() => setFound(null)}>Cancel</Button>
          </div>
        </>
      )}
    </Card>
  );
}
