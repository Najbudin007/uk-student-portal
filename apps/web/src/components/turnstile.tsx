"use client";
import * as React from "react";

/** Cloudflare Turnstile widget (docs/spec/04 §3.4). Shown only when the server asks for it (428 captcha_required). */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

interface TurnstileApi { render(el: HTMLElement, o: { sitekey: string; callback: (token: string) => void; "error-callback"?: () => void; theme?: string }): string; remove(id: string): void }
declare global { interface Window { turnstile?: TurnstileApi } }

let loading: Promise<void> | null = null;
function load() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("turnstile")); };
    document.head.appendChild(s);
  });
  return loading;
}

export function Turnstile({ onToken, onError }: { onToken: (token: string) => void; onError: (msg: string) => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef({ onToken, onError });
  latest.current = { onToken, onError };
  React.useEffect(() => {
    if (!TURNSTILE_SITE_KEY) { latest.current.onError("Too many attempts from this network. Please try again in a few minutes."); return; }
    let id: string | null = null;
    load().then(() => {
      if (ref.current && window.turnstile) id = window.turnstile.render(ref.current, { sitekey: TURNSTILE_SITE_KEY, callback: (t) => latest.current.onToken(t),
        "error-callback": () => latest.current.onError("The check couldn't load. Please try again.") });
    }).catch(() => latest.current.onError("The check couldn't load. Please try again."));
    return () => { if (id && window.turnstile) window.turnstile.remove(id); };
  }, []);
  return <div ref={ref} className="min-h-16" />;
}
