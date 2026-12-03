"use client";
import * as React from "react";
import Link from "next/link";
import { Button, IllustrationSignIn, PageHeader, SkeletonPage } from "@repo/ui";
import { useStore } from "@/lib/store";

/** Page title for student app screens: the shared PageHeader card, with space above it. */
export function PageTitle({ title, sub, action, children }: { title: string; sub?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode }) {
  return <PageHeader className="mt-6 sm:mt-8" title={title} lead={sub} actions={action}>{children}</PageHeader>;
}

/** Interviews, reports and credits need a signed-in student (docs/spec/12 §5.1). */
export function SignInGate({ children, reason }: { children: React.ReactNode; reason: string }) {
  const s = useStore();
  if (!s.hydrated) return <Loading />;
  if (s.user) return <>{children}</>;
  return (
    <div className="container-page py-10 sm:py-16">
      <div className="relative isolate mx-auto flex max-w-2xl flex-col items-center gap-5 overflow-hidden rounded-[28px] border border-border bg-surface px-6 py-14 text-center sm:px-12">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(var(--border)_1.2px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_60%_70%_at_50%_30%,black,transparent_75%)]" />
        <IllustrationSignIn className="w-40" />
        <h1 className="text-3xl font-semibold sm:text-4xl">Sign in to {reason}</h1>
        <p className="max-w-md text-lg text-muted">Use your mobile number or Google account. It takes less than a minute.</p>
        <Button asChild size="lg" className="h-13 px-7 text-base"><Link href={`/auth/sign-in?return_to=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname + window.location.search : "/")}&context=${encodeURIComponent(reason)}`}>Sign in or create account</Link></Button>
      </div>
    </div>
  );
}

/** Whole-page loading: a shimmer in the shape of a page, never a spinner (10 §5). */
export function Loading({ label = "Loading" }: { label?: string }) {
  return <div className="container-page py-6 sm:py-10"><SkeletonPage label={label} /></div>;
}
