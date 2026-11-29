"use client";
import * as React from "react";
import { Smartphone, Check, Download, Trash2, Info, LogOut } from "lucide-react";
import { Badge, Banner, Button, Card, Checkbox, Field, Input, NativeSelect, useToast } from "@repo/ui";
import { PageTitle, SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { api, ApiError } from "@/lib/api";
import { DIAL_CODES } from "../auth/countries";

export default function Page() { return <SignInGate reason="manage your account"><Account /></SignInGate>; }

const TIMEZONES = ["Asia/Kathmandu", "Asia/Kolkata", "Asia/Dhaka", "Asia/Karachi", "Asia/Colombo", "Africa/Lagos", "Africa/Accra", "Europe/London"];

/** Account settings, saved to core-api (PATCH /me). Actions not built yet are shown as such, never simulated. */
function Account() {
  const s = useStore();
  const u = s.user!;
  const toast = useToast();
  const [first, setFirst] = React.useState(u.first_name);
  const [last, setLast] = React.useState(u.last_name);
  const [country, setCountry] = React.useState(u.country.iso2);
  const [tz, setTz] = React.useState(TIMEZONES.includes(u.timezone) ? u.timezone : "Asia/Kathmandu");
  const [marketing, setMarketing] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formErr, setFormErr] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const hasGoogle = u.sign_in_methods.includes("google");
  const hasPhone = u.sign_in_methods.includes("phone");

  React.useEffect(() => {
    api<{ data: { marketing_opt_in: boolean } }>("/api/v1/me").then((r) => setMarketing(r.data.marketing_opt_in)).catch(() => undefined);
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormErr(null);
    try {
      await api("/api/v1/me", { method: "PATCH", body: { first_name: first.trim(), last_name: last.trim(), country_iso2: country, timezone: tz, marketing_opt_in: marketing } });
      await s.reloadUser();
      toast({ title: "Details saved" });
    } catch (x) {
      const err = x as ApiError;
      if (err.code === "validation_failed") setErrors(err.fieldErrors()); else setFormErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container-page max-w-3xl">
      <PageTitle title="Account settings" />
      <div className="flex flex-col gap-6 pb-10">
        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Sign-in methods</h2>
          <ul className="flex flex-col divide-y divide-border">
            <li className="flex items-center gap-3 py-3">
              <Smartphone className="size-5 text-muted" />
              <div className="flex-1"><p className="font-medium">Phone</p><p className="text-sm text-muted">{hasPhone ? u.phone_masked : "Not added"}</p></div>
              {hasPhone && <Badge tone="verified">Verified</Badge>}
            </li>
            <li className="flex items-center gap-3 py-3">
              <span className="grid size-5 place-items-center text-sm font-bold text-muted">G</span>
              <div className="flex-1"><p className="font-medium">Google</p><p className="text-sm text-muted">{hasGoogle ? u.email : "Not linked"}</p></div>
              {hasGoogle && <Badge tone="verified" icon={false}><Check className="size-3.5" />Linked</Badge>}
            </li>
          </ul>
          <p className="mt-2 text-sm text-muted">Changing your number and linking or unlinking Google are coming soon.</p>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Personal details</h2>
          {formErr && <Banner tone="danger" className="mb-3">{formErr}</Banner>}
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
            <Field id="f" label="First name" error={errors.first_name}><Input maxLength={100} value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
            <Field id="l" label="Last name" error={errors.last_name}><Input maxLength={100} value={last} onChange={(e) => setLast(e.target.value)} /></Field>
            <Field id="c" label="Country you live in" error={errors.country_iso2}><NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>{DIAL_CODES.map((d) => <option key={d.iso2} value={d.iso2}>{d.name}</option>)}</NativeSelect></Field>
            <Field id="tz" label="Timezone" hint="Times are shown in this timezone." error={errors.timezone}><NativeSelect value={tz} onChange={(e) => setTz(e.target.value)}>{TIMEZONES.map((z) => <option key={z}>{z}</option>)}</NativeSelect></Field>
            <Field id="em" label="Email" hint={u.email ? (hasGoogle ? "From your Google account" : "Changing email is coming soon") : "Adding an email is coming soon"}><Input type="email" value={u.email ?? ""} readOnly className="bg-surface" /></Field>
            <label className="flex items-center gap-3 self-end pb-2 text-sm"><Checkbox checked={marketing} onCheckedChange={(v) => setMarketing(v === true)} />Send me tips and updates</label>
            <Button type="submit" className="sm:col-span-2 sm:justify-self-start" loading={saving}>Save details</Button>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Sessions</h2>
          <p className="mb-3 text-sm text-muted">Signed in somewhere you don't recognise? Sign out everywhere, then sign in again on this device.</p>
          <Button variant="secondary" loading={signingOut} onClick={async () => { setSigningOut(true); await s.signOut({ allDevices: true }); window.location.assign("/"); }}><LogOut /> Sign out of all devices</Button>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Your data</h2>
          <p className="mb-3 flex items-start gap-2 text-sm text-muted"><Info className="mt-0.5 size-4 shrink-0" />You own your data. Downloading your data and deleting your account are being built; until then, contact support and we'll do it for you within 30 days.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled><Download /> Download my data</Button>
            <Button variant="destructive" disabled><Trash2 /> Delete account</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
