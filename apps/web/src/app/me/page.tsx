"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Settings, LogOut, ShieldCheck, FileText, Mic, BookOpenCheck, Wallet } from "lucide-react";
import { Card } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";

export default function Page() { return <SignInGate reason="see your account"><Me /></SignInGate>; }

function Me() {
  const s = useStore();
  const router = useRouter();
  const u = s.user!;
  const links = [
    { href: "/interviews/new", label: "New mock interview", sub: "Pre-CAS, credibility or UKVI", icon: Mic },
    { href: "/interviews", label: "My interviews", sub: "Reports, recordings and progress", icon: FileText },
    { href: "/credits", label: "Credits", sub: "Balance and purchases", icon: Wallet },
    { href: "/interviews/guide", label: "Interview guide", sub: "Topics, example questions, official figures", icon: BookOpenCheck },
    { href: "/account", label: "Settings", sub: "Sign-in methods, data", icon: Settings },
    { href: "/how-we-evaluate", label: "How we evaluate answers", sub: "", icon: ShieldCheck },
  ];
  return (
    <div className="container-page flex max-w-xl flex-col gap-4 py-6">
      <div className="flex items-center gap-3">
        <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-lg font-semibold text-primary">{u.first_name[0]}{u.last_name[0]}</span>
        <div><h1 className="text-xl font-semibold">{u.first_name} {u.last_name}</h1><p className="text-sm text-muted">{u.country?.name}</p></div>
      </div>
      <Card className="divide-y divide-border">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="flex min-h-14 items-center gap-3 px-4 hover:bg-surface">
            <l.icon className="size-5 text-muted" /><span className="flex-1"><span className="block font-medium">{l.label}</span>{l.sub && <span className="text-sm text-muted">{l.sub}</span>}</span><ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
        <button onClick={async () => { await s.signOut(); window.location.assign("/"); }} className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-danger hover:bg-surface"><LogOut className="size-5" />Sign out</button>
      </Card>
    </div>
  );
}
