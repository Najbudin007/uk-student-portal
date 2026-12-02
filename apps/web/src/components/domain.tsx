"use client";
import * as React from "react";
import Link from "next/link";
import { Button, IllustrationSignIn } from "@repo/ui";
import { useStore } from "@/lib/store";

export function PageTitle({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 py-6">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** Interviews, reports and credits need a signed-in student (docs/spec/12 §5.1). */
export function SignInGate({ children, reason }: { children: React.ReactNode; reason: string }) {
  const s = useStore();
  if (!s.hydrated) return <div className="container-page py-16" />;
  if (s.user) return <>{children}</>;
  return (
    <div className="container-page flex flex-col items-center gap-4 py-20 text-center">
      <IllustrationSignIn className="w-44" />
      <h1 className="text-2xl font-semibold">Sign in to {reason}</h1>
      <p className="max-w-md text-muted">Use your mobile number or Google account. It takes less than a minute.</p>
      <Button asChild><Link href={`/auth/sign-in?return_to=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname + window.location.search : "/")}&context=${encodeURIComponent(reason)}`}>Sign in or create account</Link></Button>
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="container-page flex min-h-48 items-center justify-center text-muted" role="status">{label}</div>;
}
