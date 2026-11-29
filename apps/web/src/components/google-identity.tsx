"use client";
import * as React from "react";
import { api } from "@/lib/api";

/**
 * "Sign in with Google" button (Google Identity Services). Gets a one-time nonce from the BFF, renders Google's button
 * and hands the ID token (credential) to onCredential. The server verifies it; this component trusts nothing.
 * Renders nothing when NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set.
 */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

interface Gsi {
  accounts: { id: {
    initialize(o: { client_id: string; nonce: string; callback: (r: { credential: string }) => void }): void;
    renderButton(el: HTMLElement, o: Record<string, unknown>): void;
  } };
}
declare global { interface Window { google?: Gsi } }

let scriptPromise: Promise<void> | null = null;
function loadGsi() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client?hl=en";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptPromise = null; reject(new Error("gsi")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export function GoogleIdentityButton({ onCredential, onError, text = "continue_with" }: {
  onCredential: (credential: string) => Promise<void>;
  onError: (msg: string) => void;
  text?: "continue_with" | "signin_with";
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [busy, setBusy] = React.useState(false);
  // Latest callbacks without re-running the effect: initialising twice would issue a second nonce.
  const latest = React.useRef({ onCredential, onError });
  latest.current = { onCredential, onError };

  React.useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    (async () => {
      try {
        const { nonce } = await api<{ nonce: string }>("/api/auth/google/start", { method: "POST", body: {} });
        await loadGsi();
        if (cancelled || !ref.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID, nonce,
          callback: async ({ credential }) => {
            setBusy(true);
            try { await latest.current.onCredential(credential); } finally { setBusy(false); }
          },
        });
        window.google.accounts.id.renderButton(ref.current, { type: "standard", theme: "outline", size: "large", text, shape: "pill",
          width: ref.current.offsetWidth || 320, logo_alignment: "center", locale: "en" });
      } catch {
        if (!cancelled) latest.current.onError("Google sign-in couldn't load. Please try again later.");
      }
    })();
    return () => { cancelled = true; };
  }, [text]);

  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <div className="relative min-h-11">
      <div ref={ref} className="flex w-full justify-center" aria-busy={busy} />
      {busy && <div className="absolute inset-0 grid place-items-center rounded-full bg-bg/80 text-sm text-muted">Checking with Google…</div>}
    </div>
  );
}
