"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { api, ApiError, type ApiUser } from "@/lib/api";

/**
 * "Sign in with Google" (Google Identity Services). Google gives the browser a signed ID token; core-api verifies it
 * (signature, audience, issuer, expiry, email verified, and our one-time nonce) before signing anyone in.
 * Hidden when NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set.
 */
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

interface Gsi {
  accounts: { id: {
    initialize(o: { client_id: string; nonce: string; callback: (r: { credential: string }) => void; ux_mode?: string; use_fedcm_for_prompt?: boolean }): void;
    renderButton(el: HTMLElement, o: Record<string, unknown>): void;
  } };
}
declare global { interface Window { google?: Gsi } }

let scriptPromise: Promise<void> | null = null;
function loadGsi() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptPromise = null; reject(new Error("gsi")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export function GoogleButton({ returnTo, onError }: { returnTo: string; onError: (msg: string) => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const router = useRouter();
  const store = useStore();
  const [busy, setBusy] = React.useState(false);
  // Latest values without re-running the effect: initialising Google twice would issue a second nonce.
  const latest = React.useRef({ returnTo, onError, store, router });
  latest.current = { returnTo, onError, store, router };

  React.useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;
    (async () => {
      try {
        const { nonce } = await api<{ nonce: string }>("/api/auth/google/start", { method: "POST", body: {} });
        await loadGsi();
        if (cancelled || !ref.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID, nonce,
          callback: async ({ credential }) => {
            setBusy(true);
            try {
              const r = await api<{ is_new_user: boolean; user?: ApiUser; prefill?: { first_name: string; last_name: string; email: string } }>(
                "/api/auth/google", { method: "POST", body: { credential } });
              const { store, router, returnTo } = latest.current;
              if (!r.is_new_user && r.user) { store.signIn(r.user); router.push(returnTo || "/dashboard"); return; }
              const q = new URLSearchParams({ via: "google", first: r.prefill?.first_name ?? "", last: r.prefill?.last_name ?? "", email: r.prefill?.email ?? "" });
              if (returnTo) q.set("return_to", returnTo);
              router.push(`/auth/finish?${q}`);
            } catch (x) {
              latest.current.onError((x as ApiError).message);
              setBusy(false);
            }
          },
        });
        window.google.accounts.id.renderButton(ref.current, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", width: ref.current.offsetWidth || 360, logo_alignment: "center", locale: "en" });
      } catch {
        if (!cancelled) latest.current.onError("Google sign-in couldn't load. Use your mobile number instead.");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (!CLIENT_ID) return null;
  return (
    <div className="relative min-h-11">
      <div ref={ref} className="flex w-full justify-center" aria-busy={busy} />
      {busy && <div className="absolute inset-0 grid place-items-center rounded-full bg-bg/80 text-sm text-muted">Signing you in…</div>}
    </div>
  );
}
