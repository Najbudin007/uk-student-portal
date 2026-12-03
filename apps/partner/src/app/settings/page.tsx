"use client";
import * as React from "react";
import { Building2, Upload } from "lucide-react";
import { Banner, Button, Card, useToast, PageHeader } from "@repo/ui";
import { ApiError, partner } from "@/lib/api";
import { isRole, useMe } from "@/components/shell";

/** Branding (D-11): your logo appears on your students' dashboard as "In partnership with …". */
export default function SettingsPage() {
  const me = useMe();
  const toast = useToast();
  const [logo, setLogo] = React.useState<string | null>(me.consultancy.logo_url);
  const [busy, setBusy] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  if (!isRole(me, "consultancy_owner")) return <Banner tone="info">Only owners can change settings.</Banner>;

  const upload = async (file: File) => {
    if (file.size > 300 * 1024) { toast({ title: "Use an image of 300 KB or less." }); return; }
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
      setLogo((await partner<{ data: { logo_url: string } }>("branding/logo", { method: "POST", body: { image: dataUrl } })).data.logo_url);
      toast({ title: "Logo updated" });
    } catch (e) { toast({ title: (e as ApiError).message }); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const remove = async () => {
    try { await partner("branding/logo", { method: "DELETE" }); setLogo(null); toast({ title: "Logo removed" }); } catch (e) { toast({ title: (e as ApiError).message }); }
  };

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader title="Settings" />
      <Card className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="text-xl font-semibold">Logo</h2>
          <p className="text-sm text-muted">Shown to your students as &ldquo;In partnership with {me.consultancy.name}&rdquo;. PNG, JPEG or WebP, up to 300 KB.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="grid size-20 place-items-center rounded-md border border-border bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo ? <img src={logo} alt="Current logo" className="max-h-16 max-w-16 object-contain" /> : <Building2 className="size-6 text-muted" />}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button variant="secondary" loading={busy} onClick={() => input.current?.click()}><Upload /> {logo ? "Replace" : "Upload"}</Button>
          {logo && <Button variant="ghost" onClick={remove}>Remove</Button>}
        </div>
        <div className="rounded-md bg-surface p-3 text-sm">
          <p className="mb-1 text-xs text-muted">Preview on a student&apos;s dashboard</p>
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo && <img src={logo} alt="" className="size-6 object-contain" />}
            <span>In partnership with <b>{me.consultancy.name}</b></span>
          </div>
        </div>
      </Card>
      <Card className="p-5 text-sm">
        <h2 className="text-xl font-semibold">Consultancy details</h2>
        <p className="text-muted">Name, registration details, approval status and pricing are managed by InterviewReady. Contact support to change them.</p>
      </Card>
    </div>
  );
}
