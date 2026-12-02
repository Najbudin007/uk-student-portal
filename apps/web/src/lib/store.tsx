"use client";
/**
 * Client state: only the signed-in student, which comes from the server session (/api/auth/session, httpOnly cookies)
 * and is never stored in localStorage. Everything else (profiles, interviews, credits) is read from the API.
 */
import * as React from "react";
import { api, getSession, type ApiUser } from "./api";

interface Store {
  user: ApiUser | null;
  hydrated: boolean;
  /** Number shown while the student enters their OTP code (not persisted). */
  pendingPhone: string | null;
  setPendingPhone: (p: string | null) => void;
  signIn: (user: ApiUser) => void;
  signOut: (opts?: { allDevices?: boolean }) => Promise<void>;
  reloadUser: () => Promise<void>;
}

const Ctx = React.createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<ApiUser | null>(null);
  const [hydrated, setHydrated] = React.useState(false);
  const [pendingPhone, setPendingPhone] = React.useState<string | null>(null);

  React.useEffect(() => {
    getSession().then(setUser).catch(() => setUser(null)).finally(() => setHydrated(true));
  }, []);

  const value = React.useMemo<Store>(() => ({
    user, hydrated, pendingPhone, setPendingPhone,
    signIn: (u) => { setUser(u); setPendingPhone(null); },
    signOut: async (opts) => {
      await api("/api/auth/logout", { method: "POST", body: { all_devices: !!opts?.allDevices } }).catch(() => null);
      setUser(null);
    },
    reloadUser: async () => { setUser(await getSession().catch(() => null)); },
  }), [user, hydrated, pendingPhone]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = React.useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}
