"use client";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { api, ApiError, type ApiUser } from "@/lib/api";
import { GoogleIdentityButton } from "@/components/google-identity";

/** Sign in or start sign-up with Google; core-api verifies the ID token and our one-time nonce. */
export function GoogleButton({ returnTo, onError }: { returnTo: string; onError: (msg: string) => void }) {
  const router = useRouter();
  const store = useStore();
  return (
    <GoogleIdentityButton onError={onError} onCredential={async (credential) => {
      try {
        const r = await api<{ is_new_user: boolean; user?: ApiUser; prefill?: { first_name: string; last_name: string; email: string } }>(
          "/api/auth/google", { method: "POST", body: { credential } });
        if (!r.is_new_user && r.user) { store.signIn(r.user); router.push(returnTo || "/dashboard"); return; }
        const q = new URLSearchParams({ via: "google", first: r.prefill?.first_name ?? "", last: r.prefill?.last_name ?? "", email: r.prefill?.email ?? "" });
        if (returnTo) q.set("return_to", returnTo);
        router.push(`/auth/finish?${q}`);
      } catch (x) {
        onError((x as ApiError).message);
      }
    }} />
  );
}
