"use client";
import * as React from "react";
import { Copy, Download, RefreshCw } from "lucide-react";
import { Button, Card, Skeleton, Stat, useToast } from "@repo/ui";
import { ApiError, partner } from "@/lib/api";
import { useMe } from "@/components/shell";
import { Qr, qrDataUrl } from "@/components/qr";

type Invite = { code: string; url: string; joined_total: number; active: number; joined_30d: number; left_total: number; shared: string[]; can_rotate: boolean };

/** How students join: a link, a QR code to print or post, or the code typed in their account (11 §4.1). */
export default function InvitePage() {
  const me = useMe();
  const toast = useToast();
  const [d, setD] = React.useState<Invite | null>(null);
  React.useEffect(() => { partner<{ data: Invite }>("student-invite").then((r) => setD(r.data)); }, []);
  const copy = async (text: string, what: string) => { await navigator.clipboard.writeText(text).catch(() => null); toast({ title: `${what} copied` }); };
  const download = async () => {
    const a = document.createElement("a");
    a.href = await qrDataUrl(d!.url);
    a.download = `${me.consultancy.name.replace(/[^A-Za-z0-9]+/g, "-")}-interviewready-qr.png`;
    a.click();
  };
  const rotate = async () => {
    if (!window.confirm("Make a new code? The old link and code stop working for new students. Students who already joined stay with you.")) return;
    try { setD((await partner<{ data: Invite }>("student-invite/rotate", { method: "POST" })).data); toast({ title: "New code ready" }); }
    catch (e) { toast({ title: (e as ApiError).message }); }
  };
  if (!d) return <Skeleton className="h-80" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Invite students</h1>
        <p className="text-muted">Students join with your link or code, then choose what to share with you. You only see students who agree.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <Card className="flex flex-col gap-4 p-5">
          <div>
            <p className="text-sm text-muted">Invite link</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded bg-surface-2 px-2 py-1.5 text-sm">{d.url}</code>
              <Button size="sm" variant="secondary" onClick={() => copy(d.url, "Link")}><Copy /> Copy</Button>
            </div>
          </div>
          <div>
            <p className="text-sm text-muted">Code (students enter it under Account › Consultancy)</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono text-2xl font-semibold tracking-[0.2em]">{d.code}</span>
              <Button size="sm" variant="secondary" onClick={() => copy(d.code, "Code")}><Copy /> Copy</Button>
              {d.can_rotate && <Button size="sm" variant="ghost" onClick={rotate}><RefreshCw /> New code</Button>}
            </div>
          </div>
          <div className="rounded-md bg-surface p-3 text-sm">
            <p className="font-medium">What students are asked to share with you</p>
            <ul className="mt-1 list-disc pl-5 text-muted">{d.shared.map((s) => <li key={s}>{s}</li>)}<li>recordings, and interviews from before joining, only if they tick those boxes</li></ul>
            <p className="mt-2 text-muted">Phone numbers and emails are never shared. Students can stop sharing at any time.</p>
          </div>
        </Card>
        <Card className="flex flex-col items-center gap-3 p-5">
          <Qr value={d.url} size={200} label={`QR code for ${d.url}`} />
          <Button size="sm" variant="secondary" onClick={download}><Download /> Download QR</Button>
        </Card>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="p-4"><Stat label="Sharing now" value={d.active} /></Card>
        <Card className="p-4"><Stat label="Joined (30 days)" value={d.joined_30d} /></Card>
        <Card className="p-4"><Stat label="Joined (all time)" value={d.joined_total} /></Card>
        <Card className="p-4"><Stat label="Stopped sharing" value={d.left_total} /></Card>
      </div>
    </div>
  );
}
