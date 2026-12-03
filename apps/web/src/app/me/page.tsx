"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Settings, LogOut, ShieldCheck, FileText, Mic, BookOpenCheck, Wallet } from "lucide-react";
import { PageHeader } from "@repo/ui";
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
    { href: "/how-we-evaluate", label: "How we evaluate answers", sub: "The rubric and the checks behind every score", icon: ShieldCheck },
  ];
  return (
    <div className="container-page flex max-w-4xl flex-col gap-6 pb-12">
      <PageHeader className="mt-6 sm:mt-8" title={`${u.first_name} ${u.last_name}`} lead={u.country?.name}
        meta={<span className="grid size-14 place-items-center rounded-full bg-[#0e1736] font-display text-xl font-semibold text-highlight shadow-card">{u.first_name[0]}{u.last_name[0]}</span>} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="group flex h-full items-center gap-4 rounded-[20px] border border-border bg-bg p-4 shadow-card transition-[border-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/40">
              <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><l.icon className="size-5" /></span>
              <span className="flex-1"><span className="block font-medium">{l.label}</span>{l.sub && <span className="text-sm text-muted">{l.sub}</span>}</span>
              <ChevronRight className="size-5 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          </li>
        ))}
      </ul>
      <button onClick={async () => { await s.signOut(); window.location.assign("/"); }} className="flex h-12 items-center justify-center gap-2 self-start rounded-[12px] border border-border px-5 font-medium text-danger transition-colors hover:bg-danger-soft"><LogOut className="size-5" />Sign out</button>
    </div>
  );
}
