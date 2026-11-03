"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Smartphone, Check, Monitor, Download, Trash2, Info } from "lucide-react";
import { Badge, Button, Card, Dialog, DialogContent, Field, Input, NativeSelect, OtpInput, Stepper, Tooltip, useToast, Segmented } from "@repo/ui";
import { PageTitle, SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { SKILLS, cap } from "@/lib/format";
import type { Skill, TestScore } from "@/lib/mock/types";

export default function Page() { return <SignInGate reason="manage your account"><Account /></SignInGate>; }

function Account() {
  const s = useStore();
  const u = s.user!;
  const toast = useToast();
  const router = useRouter();
  const [first, setFirst] = React.useState(u.first_name);
  const [last, setLast] = React.useState(u.last_name);
  const [tz, setTz] = React.useState(u.timezone);
  const [email, setEmail] = React.useState(u.email ?? "");
  const [delOpen, setDelOpen] = React.useState(false);
  const [test, setTest] = React.useState<"ielts_academic" | "pte_academic">("ielts_academic");
  const existing = u.test_scores.find((t) => t.test === test);
  const isI = test === "ielts_academic";
  const [score, setScore] = React.useState<TestScore>(existing ?? { test, overall: isI ? 6.0 : 50, components: { listening: isI ? 6 : 50, reading: isI ? 6 : 50, writing: isI ? 6 : 50, speaking: isI ? 6 : 50 }, is_official: true });
  React.useEffect(() => { const e = u.test_scores.find((t) => t.test === test); const i = test === "ielts_academic"; setScore(e ?? { test, overall: i ? 6 : 50, components: { listening: i ? 6 : 50, reading: i ? 6 : 50, writing: i ? 6 : 50, speaking: i ? 6 : 50 }, is_official: true }); }, [test]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasGoogle = u.sign_in_methods.includes("google");
  const hasPhone = u.sign_in_methods.includes("phone");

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
              {hasPhone ? <><Badge tone="verified">Verified</Badge><Button variant="secondary" size="sm" onClick={() => toast({ title: "Prototype: we'd send a code to your new number, then confirm on the old one" })}>Change</Button></>
                : <Button size="sm" variant="secondary" onClick={() => s.updateUser({ sign_in_methods: [...u.sign_in_methods, "phone"], phone_masked: "+977 98•••••12" })}>Add phone</Button>}
            </li>
            <li className="flex items-center gap-3 py-3">
              <span className="grid size-5 place-items-center text-sm font-bold text-muted">G</span>
              <div className="flex-1"><p className="font-medium">Google</p><p className="text-sm text-muted">{hasGoogle ? u.email : "Not linked"}</p></div>
              {hasGoogle ? (
                <>
                  <Badge tone="verified" icon={false}><Check className="size-3.5" />Linked</Badge>
                  {u.sign_in_methods.length === 1 ? (
                    <Tooltip content="Add a phone number first — you need at least one way to sign in."><span tabIndex={0}><Button size="sm" variant="secondary" disabled>Unlink</Button></span></Tooltip>
                  ) : <Button size="sm" variant="secondary" onClick={() => s.updateUser({ sign_in_methods: u.sign_in_methods.filter((m) => m !== "google") })}>Unlink</Button>}
                </>
              ) : <Button size="sm" variant="secondary" onClick={() => { s.updateUser({ sign_in_methods: [...u.sign_in_methods, "google"] }); toast({ title: "Google account linked" }); }}>Link</Button>}
            </li>
          </ul>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Personal details</h2>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); s.updateUser({ first_name: first, last_name: last, timezone: tz, email: email || null }); toast({ title: "Details saved" }); }}>
            <Field id="f" label="First name"><Input value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
            <Field id="l" label="Last name"><Input value={last} onChange={(e) => setLast(e.target.value)} /></Field>
            <Field id="tz" label="Timezone" hint="Deadlines and bookings are shown in this timezone."><NativeSelect value={tz} onChange={(e) => setTz(e.target.value)}>{["Asia/Kathmandu", "Asia/Kolkata", "Asia/Dhaka", "Africa/Lagos", "Asia/Karachi", "Europe/London"].map((z) => <option key={z}>{z}</option>)}</NativeSelect></Field>
            <Field id="em" label="Email" hint={u.email ? "Verified" : "We'll send a link to verify it."}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Button type="submit" className="sm:col-span-2 sm:justify-self-start">Save details</Button>
          </form>
        </Card>

        <Card id="scores" className="scroll-mt-24 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">English test scores</h2>
            <Segmented label="Test" value={test} onChange={setTest} options={[{ value: "ielts_academic", label: "IELTS" }, { value: "pte_academic", label: "PTE" }]} />
          </div>
          <p className="mb-3 text-sm text-muted">Used to pre-fill search filters and check eligibility. Only you can see them.</p>
          <div className="flex flex-col gap-2">
            <Stepper label="Overall" value={score.overall} onChange={(v) => v !== null && setScore({ ...score, overall: v })} min={isI ? 4 : 10} max={isI ? 9 : 90} step={isI ? 0.5 : 1} />
            {SKILLS.map((sk: Skill) => <Stepper key={sk} label={cap(sk)} value={score.components[sk]} onChange={(v) => v !== null && setScore({ ...score, components: { ...score.components, [sk]: v } })} min={isI ? 4 : 10} max={isI ? 9 : 90} step={isI ? 0.5 : 1} />)}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={score.is_official} onChange={(e) => setScore({ ...score, is_official: e.target.checked })} className="size-4" />This is an official result (not an estimate)</label>
          <Button className="mt-4" onClick={() => { s.updateUser({ test_scores: [...u.test_scores.filter((t) => t.test !== test), { ...score, test }] }); toast({ title: "Score saved" }); }}>Save score</Button>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Active sessions</h2>
          <ul className="flex flex-col divide-y divide-border text-sm">
            {[["Chrome on Android · Kathmandu", "This device"], ["Safari on iPhone · Kathmandu", "Last active 2 days ago"], ["Chrome on Windows · Lalitpur", "Last active 3 weeks ago"]].map(([d, t], i) => (
              <li key={d} className="flex items-center gap-3 py-3"><Monitor className="size-5 text-muted" /><div className="flex-1"><p className="font-medium">{d}</p><p className="text-muted">{t}</p></div>{i > 0 && <Button size="sm" variant="ghost" onClick={() => toast({ title: "Signed out of that device" })}>Sign out</Button>}</li>
            ))}
          </ul>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => toast({ title: "Signed out of all other devices" })}>Sign out of all other devices</Button>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Your data</h2>
          <p className="mb-3 flex items-start gap-2 text-sm text-muted"><Info className="mt-0.5 size-4 shrink-0" />You own your data. Consultancies only see what you choose to share with them.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => toast({ title: "We'll email you a download link within 24 hours" })}><Download /> Download my data</Button>
            <Button variant="destructive" onClick={() => setDelOpen(true)}><Trash2 /> Delete account</Button>
          </div>
        </Card>
      </div>
      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent title="Delete your account?" description="This removes your profile, shortlists, practice history and bookings. You can't undo this after 30 days.">
          <div className="flex flex-col gap-4">
            <p className="text-sm">Enter the code we sent to {u.phone_masked || "your phone"} to confirm. <span className="text-muted">(Prototype: 000000)</span></p>
            <OtpInput onComplete={(c) => { if (c === "000000") { setDelOpen(false); s.signOut(); router.push("/"); toast({ title: "Account scheduled for deletion" }); } }} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
