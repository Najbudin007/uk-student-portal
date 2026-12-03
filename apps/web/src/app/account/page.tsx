"use client";
import * as React from "react";
import { Smartphone, Check, Download, Trash2, Info, LogOut, Monitor } from "lucide-react";
import { Badge, Banner, Button, Card, Checkbox, Dialog, DialogContent, Field, Input, NativeSelect, Tooltip, useToast, SkeletonList } from "@repo/ui";
import { PageTitle, SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { ConsultancySection } from "@/components/account/consultancy";
import { api, ApiError, type ApiUser } from "@/lib/api";
import { DIAL_CODES } from "../auth/countries";
import { useReauth } from "@/components/account/reauth";
import { PhoneDialog } from "@/components/account/phone-dialog";
import { GoogleIdentityButton } from "@/components/google-identity";

export default function Page() { return <SignInGate reason="manage your account"><Account /></SignInGate>; }

const TIMEZONES = ["Asia/Kathmandu", "Asia/Kolkata", "Asia/Dhaka", "Asia/Karachi", "Asia/Colombo", "Africa/Lagos", "Africa/Accra", "Europe/London"];
interface Session { id: string; device: string; ip: string | null; last_active_at: string; current: boolean }

/** Account settings (docs/spec/04 §3.1 ACC-6 to ACC-10). Everything here is saved in core-api. */
function Account() {
  const s = useStore();
  const u = s.user!;
  const toast = useToast();
  const reauth = useReauth(u);
  const [phoneDialog, setPhoneDialog] = React.useState<{ reauthToken: string | null } | null>(null);
  const [sessions, setSessions] = React.useState<Session[] | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const hasGoogle = u.sign_in_methods.includes("google");
  const hasPhone = u.sign_in_methods.includes("phone");

  const loadSessions = React.useCallback(() => {
    api<{ data: Session[] }>("/api/v1/me/sessions").then((r) => setSessions(r.data)).catch(() => setSessions([]));
  }, []);
  React.useEffect(loadSessions, [loadSessions]);

  const fail = (x: unknown) => setBanner((x as ApiError).message);
  const updated = async (user: ApiUser | null, msg: string) => { if (user) { await s.reloadUser(); toast({ title: msg }); loadSessions(); } };

  const changePhone = async () => {
    setBanner(null);
    if (!hasPhone) { setPhoneDialog({ reauthToken: null }); return; }
    const token = await reauth.confirm("change your phone number");
    if (token) setPhoneDialog({ reauthToken: token });
  };
  const unlinkGoogle = async () => {
    setBanner(null);
    const token = await reauth.confirm("unlink Google");
    if (!token) return;
    try { await updated((await api<{ data: ApiUser }>("/api/v1/me/google", { method: "DELETE", headers: { "x-reauth-token": token } })).data, "Google unlinked"); }
    catch (x) { fail(x); }
  };
  const linkGoogle = async (credential: string) => {
    setBanner(null);
    try { await updated((await api<{ data: ApiUser }>("/api/auth/google/link", { method: "POST", body: { credential } })).data, "Google account linked"); }
    catch (x) { fail(x); }
  };
  const revoke = async (id: string) => {
    try { await api(`/api/v1/me/sessions/${id}`, { method: "DELETE" }); loadSessions(); toast({ title: "Signed out of that device" }); }
    catch (x) { fail(x); }
  };
  const download = async () => {
    setBanner(null);
    const token = await reauth.confirm("download your data");
    if (!token) return;
    try {
      const data = await api<unknown>("/api/v1/me/export", { headers: { "x-reauth-token": token } });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: "interviewready-my-data.json" });
      a.click();
      URL.revokeObjectURL(url);
    } catch (x) { fail(x); }
  };
  const deleteAccount = async () => {
    setDeleteOpen(false);
    const token = await reauth.confirm("delete your account");
    if (!token) return;
    try { await api("/api/v1/me", { method: "DELETE", headers: { "x-reauth-token": token } }); window.location.assign("/"); }
    catch (x) { fail(x); }
  };

  return (
    <div className="container-page max-w-4xl">
      <PageTitle title="Account settings" sub="Your details, how you sign in, and your data." />
      <div className="mt-8 flex flex-col gap-6 pb-12">
        {banner && <Banner tone="danger">{banner}</Banner>}
        <ConsultancySection />
        <Card className="p-6 sm:p-7">
          <h2 className="mb-4 text-xl font-semibold">Sign-in methods</h2>
          <ul className="flex flex-col divide-y divide-border">
            <li className="flex flex-wrap items-center gap-3 py-3">
              <Smartphone className="size-5 text-muted" />
              <div className="flex-1"><p className="font-medium">Phone</p><p className="text-sm text-muted">{hasPhone ? u.phone_masked : "Not added"}</p></div>
              {hasPhone && <Badge tone="verified">Verified</Badge>}
              <Button size="sm" variant="secondary" onClick={changePhone}>{hasPhone ? "Change" : "Add phone"}</Button>
            </li>
            <li className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid size-5 place-items-center text-sm font-bold text-muted">G</span>
              <div className="flex-1"><p className="font-medium">Google</p><p className="text-sm text-muted">{hasGoogle ? u.email : "Not linked"}</p></div>
              {hasGoogle ? (
                <>
                  <Badge tone="verified" icon={false}><Check className="size-3.5" />Linked</Badge>
                  {hasPhone ? <Button size="sm" variant="secondary" onClick={unlinkGoogle}>Unlink</Button>
                    : <Tooltip content="Add a phone number first. You need at least one way to sign in."><span tabIndex={0}><Button size="sm" variant="secondary" disabled>Unlink</Button></span></Tooltip>}
                </>
              ) : <div className="w-full sm:w-64"><GoogleIdentityButton text="signin_with" onCredential={linkGoogle} onError={setBanner} /></div>}
            </li>
          </ul>
        </Card>

        <Details />

        <Card className="p-6 sm:p-7">
          <h2 className="mb-4 text-xl font-semibold">Devices</h2>
          {sessions === null ? <SkeletonList rows={2} label="Loading your devices" /> : (
            <ul className="flex flex-col divide-y divide-border text-sm">
              {sessions.map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-3">
                  <Monitor className="size-5 text-muted" />
                  <div className="flex-1"><p className="font-medium">{d.device}</p>
                    <p className="text-muted">{d.current ? "This device" : `Signed in ${new Date(d.last_active_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`}</p></div>
                  {!d.current && <Button size="sm" variant="ghost" onClick={() => revoke(d.id)}>Sign out</Button>}
                </li>
              ))}
            </ul>
          )}
          <Button variant="secondary" size="sm" className="mt-2" onClick={async () => { await s.signOut({ allDevices: true }); window.location.assign("/"); }}><LogOut /> Sign out of all devices</Button>
        </Card>

        <Card className="p-6 sm:p-7">
          <h2 className="mb-4 text-xl font-semibold">Your data</h2>
          <p className="mb-3 flex items-start gap-2 text-sm text-muted"><Info className="mt-0.5 size-4 shrink-0" />You own your data. Download a copy at any time, or delete your account.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={download}><Download /> Download my data</Button>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 /> Delete account</Button>
          </div>
        </Card>
      </div>

      {reauth.dialog}
      {phoneDialog && <PhoneDialog changing={hasPhone} reauthToken={phoneDialog.reauthToken}
        onDone={async (user) => { setPhoneDialog(null); await updated(user, hasPhone ? "Phone number changed. Your other devices were signed out." : "Phone number added"); }} />}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent title="Delete your account?" description="You'll be signed out everywhere and your application profiles removed straight away. Your personal details are erased after 30 days. This can't be undone.">
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">Your free demo is not given again if you create a new account later.</p>
            <Button variant="destructive" onClick={deleteAccount}>Continue</Button>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Details() {
  const s = useStore();
  const u = s.user!;
  const toast = useToast();
  const [first, setFirst] = React.useState(u.first_name);
  const [last, setLast] = React.useState(u.last_name);
  const [country, setCountry] = React.useState(u.country?.iso2 ?? "NP");
  const [tz, setTz] = React.useState(TIMEZONES.includes(u.timezone) ? u.timezone : "Asia/Kathmandu");
  const [marketing, setMarketing] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formErr, setFormErr] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    api<{ data: { marketing_opt_in: boolean } }>("/api/v1/me").then((r) => setMarketing(r.data.marketing_opt_in)).catch(() => undefined);
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setErrors({}); setFormErr(null);
    try {
      await api("/api/v1/me", { method: "PATCH", body: { first_name: first.trim(), last_name: last.trim(), country_iso2: country, timezone: tz, marketing_opt_in: marketing } });
      await s.reloadUser();
      toast({ title: "Details saved" });
    } catch (x) {
      const err = x as ApiError;
      if (err.code === "validation_failed") setErrors(err.fieldErrors()); else setFormErr(err.message);
    } finally { setSaving(false); }
  };

  return (
    <Card className="p-6 sm:p-7">
      <h2 className="mb-4 text-xl font-semibold">Personal details</h2>
      {formErr && <Banner tone="danger" className="mb-3">{formErr}</Banner>}
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
        <Field id="f" label="First name" error={errors.first_name}><Input maxLength={100} value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
        <Field id="l" label="Last name" error={errors.last_name}><Input maxLength={100} value={last} onChange={(e) => setLast(e.target.value)} /></Field>
        <Field id="c" label="Country you live in" error={errors.country_iso2}><NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>{DIAL_CODES.map((d) => <option key={d.iso2} value={d.iso2}>{d.name}</option>)}</NativeSelect></Field>
        <Field id="tz" label="Timezone" hint="Times are shown in this timezone." error={errors.timezone}><NativeSelect value={tz} onChange={(e) => setTz(e.target.value)}>{TIMEZONES.map((z) => <option key={z}>{z}</option>)}</NativeSelect></Field>
        <Field id="em" label="Email" hint={u.email ? (u.sign_in_methods.includes("google") ? "From your Google account" : "") : "Link Google to add your email"}><Input type="email" value={u.email ?? ""} readOnly className="bg-surface" /></Field>
        <label className="flex items-center gap-3 self-end pb-2 text-sm"><Checkbox checked={marketing} onCheckedChange={(v) => setMarketing(v === true)} />Send me tips and updates</label>
        <Button type="submit" className="sm:col-span-2 sm:justify-self-start" loading={saving}>Save details</Button>
      </form>
    </Card>
  );
}
