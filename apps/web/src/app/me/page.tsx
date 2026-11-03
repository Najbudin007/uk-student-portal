"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, UserCog, Settings, CalendarDays, Bookmark, LogOut, ShieldCheck } from "lucide-react";
import { Card } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { completeness } from "@/lib/profile";

export default function Page() { return <SignInGate reason="see your account"><Me /></SignInGate>; }

function Me() {
  const s = useStore();
  const router = useRouter();
  const u = s.user!;
  const links = [
    { href: "/profile", label: "Profile", sub: `${completeness(u).pct}% complete`, icon: UserCog },
    ...(s.flags["phase4.booking"] ? [{ href: "/bookings", label: "Bookings", sub: "1 upcoming", icon: CalendarDays }] : []),
    { href: "/saved-searches", label: "Saved searches", sub: `${s.savedSearches.length} saved`, icon: Bookmark },
    { href: "/account", label: "Settings", sub: "Sign-in methods, scores, data", icon: Settings },
    { href: "/how-we-verify", label: "How we verify data", sub: "", icon: ShieldCheck },
  ];
  return (
    <div className="container-page flex max-w-xl flex-col gap-4 py-6">
      <div className="flex items-center gap-3">
        <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-lg font-semibold text-primary">{u.first_name[0]}{u.last_name[0]}</span>
        <div><h1 className="text-xl font-semibold">{u.first_name} {u.last_name}</h1><p className="text-sm text-muted">{u.country.name}</p></div>
      </div>
      <Card className="divide-y divide-border">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="flex min-h-14 items-center gap-3 px-4 hover:bg-surface">
            <l.icon className="size-5 text-muted" /><span className="flex-1"><span className="block font-medium">{l.label}</span>{l.sub && <span className="text-sm text-muted">{l.sub}</span>}</span><ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
        <button onClick={() => { s.signOut(); router.push("/"); }} className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-danger hover:bg-surface"><LogOut className="size-5" />Sign out</button>
      </Card>
    </div>
  );
}
