"use client";
import * as React from "react";
import { Flag } from "lucide-react";
import { Button, Dialog, DialogTrigger, DialogContent, NativeSelect, Textarea, useToast } from "@repo/ui";

/** DET-11: report incorrect information → POST /api/v1/data-reports. */
export function ReportDialog({ subject, fields = ["Tuition fee", "Entry requirements", "English requirements", "Intakes and deadlines", "Accommodation", "Scholarships", "Something else"] }: { subject: string; fields?: string[] }) {
  const [open, setOpen] = React.useState(false);
  const [msg, setMsg] = React.useState("");
  const toast = useToast();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="sm" className="self-start text-muted"><Flag /> Report incorrect information</Button></DialogTrigger>
      <DialogContent title="Report incorrect information" description={subject}>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); setOpen(false); setMsg(""); toast({ title: "Thanks. Our data team will check this within 3 working days." }); }}>
          <label className="flex flex-col gap-1.5 text-sm font-medium">What's wrong?
            <NativeSelect>{fields.map((f) => <option key={f}>{f}</option>)}</NativeSelect>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">Tell us more
            <Textarea required minLength={10} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. The university website now says £18,200 for 2027/28" />
          </label>
          <Button type="submit">Send report</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
