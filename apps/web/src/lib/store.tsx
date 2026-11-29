"use client";
/**
 * Client state. The signed-in student comes ONLY from the server session (/api/auth/session, httpOnly cookies) and is
 * never stored in localStorage. Shortlists, compare, saved searches and flags are still prototype-only (Phase 2) and
 * persisted to localStorage. Guest shortlist ≤ 20 items, merged on sign-in (ACC-11).
 */
import * as React from "react";
import { api, getSession, toStudentUser, type ApiUser } from "./api";
import { COURSES, TODAY } from "./mock/data";
import type { StudentUser } from "./mock/types";
import { itemByCourseId } from "./search";

export type ShortlistStatus = "considering" | "applying" | "applied" | "offer" | "rejected" | "withdrawn";
export const STATUS_LABEL: Record<ShortlistStatus, string> = {
  considering: "Considering", applying: "Applying", applied: "Applied", offer: "Offer", rejected: "Rejected", withdrawn: "Withdrawn",
};

export interface Snapshot { tuition_minor: number | null; ielts_overall: number | null; deadline: string | null; verified_at: string }
export interface ShortlistItem { id: string; course_id: string; status: ShortlistStatus; note: string; snapshot: Snapshot; added_at: string }
export interface Shortlist { id: string; name: string; is_default: boolean; items: ShortlistItem[] }
export interface SavedSearch { id: string; name: string; query: string; notify: boolean; created_at: string; last_seen_at: string }

/**
 * Phase 1 core = AI mock interview (always on). Everything else is Phase 2 and off by default; the code is kept and can be
 * switched on from Prototype controls.
 */
export const FLAGS = {
  "phase3.interview": "AI mock interview (core)",
  "phase2.directory": "University & course finder, shortlist, compare",
  "phase3.ielts": "IELTS practice",
  "phase4.pte": "PTE practice",
  "phase2.matching": "AI matches & profile wizard",
  "phase2.consultancies": "Consultancy recommendations",
  "phase4.booking": "Counsellor booking",
} as const;
const DEFAULT_ON: FlagKey[] = ["phase3.interview"];
export type FlagKey = keyof typeof FLAGS;

interface State {
  user: StudentUser | null;
  shortlists: Shortlist[];
  guestItems: ShortlistItem[];
  compare: string[];
  recent: string[];
  savedSearches: SavedSearch[];
  flags: Record<FlagKey, boolean>;
  pendingPhone: string | null;
}

const uid = () => Math.random().toString(36).slice(2, 10);

export function snapshotOf(courseId: string): Snapshot {
  const it = itemByCourseId(courseId);
  return { tuition_minor: it?.tuition?.amount_minor ?? null, ielts_overall: it?.english.ielts?.overall ?? null, deadline: it?.intake?.application_deadline ?? null, verified_at: it?.oldest_verified_at ?? TODAY };
}

function find(uniSlug: string, courseSlug: string) { return COURSES.find((c) => c.university_slug === uniSlug && c.slug === courseSlug)?.id; }

function demoShortlists(): Shortlist[] {
  const ids = [
    find("irwell-valley-university", "msc-computer-science"),
    find("pennine-metropolitan-university", "msc-computer-science"),
    ...COURSES.filter((c) => c.slug === "msc-data-science" && c.fees.some((f) => f.type === "tuition_international" && f.amount_minor <= 1_900_000)).slice(0, 2).map((c) => c.id),
  ].filter(Boolean) as string[];
  const statuses: ShortlistStatus[] = ["applying", "considering", "considering", "applied"];
  const items = ids.map((id, i) => {
    const snap = snapshotOf(id);
    // First item's tuition rose since it was saved, to show "Changed since you saved" (SL-5).
    if (i === 0 && snap.tuition_minor) snap.tuition_minor -= 50_000;
    return { id: uid(), course_id: id, status: statuses[i]!, note: i === 0 ? "Ask about the January scholarship deadline." : "", snapshot: snap, added_at: "2026-09-20T10:00:00Z" };
  });
  const dream = find("st-ann-s-university-manchester", "msc-computer-science");
  return [
    { id: "default", name: "My shortlist", is_default: true, items },
    { id: uid(), name: "Dream", is_default: false, items: dream ? [{ id: uid(), course_id: dream, status: "considering", note: "Need IELTS 7.0 — retake?", snapshot: snapshotOf(dream), added_at: "2026-10-02T10:00:00Z" }] : [] },
  ];
}

const INITIAL: State = {
  user: null, shortlists: [], guestItems: [], compare: [], recent: [], savedSearches: [],
  flags: Object.fromEntries(Object.keys(FLAGS).map((k) => [k, DEFAULT_ON.includes(k as FlagKey)])) as Record<FlagKey, boolean>,
  pendingPhone: null,
};
const KEY = "ir-proto-v2";

type Ctx = State & {
  hydrated: boolean;
  /** Call after the server confirmed sign-in (verify or sign-up). */
  signIn: (user: ApiUser, opts?: { demo?: boolean }) => void;
  signOut: (opts?: { allDevices?: boolean }) => Promise<void>;
  /** Re-read the signed-in student from the server. */
  reloadUser: () => Promise<void>;
  updateUser: (patch: Partial<StudentUser>) => void;
  setPendingPhone: (p: string | null) => void;
  isShortlisted: (courseId: string) => boolean;
  toggleShortlist: (courseId: string) => "added" | "removed" | "full";
  addToList: (listId: string, courseId: string) => void;
  removeItem: (listId: string, itemId: string) => ShortlistItem | undefined;
  restoreItem: (listId: string, item: ShortlistItem) => void;
  updateItem: (listId: string, itemId: string, patch: Partial<ShortlistItem>) => void;
  createList: (name: string) => string | null;
  renameList: (listId: string, name: string) => void;
  deleteList: (listId: string) => void;
  moveItem: (listId: string, itemId: string, dir: -1 | 1) => void;
  toggleCompare: (courseId: string) => "added" | "removed" | "full";
  clearCompare: () => void;
  markViewed: (courseId: string) => void;
  saveSearch: (name: string, query: string, notify: boolean) => "ok" | "full";
  deleteSavedSearch: (id: string) => void;
  markSearchSeen: (id: string) => void;
  setFlag: (k: FlagKey, v: boolean) => void;
  resetPrototype: () => void;
};

const StoreCtx = React.createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<State>(INITIAL);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    let saved: Partial<State> = {};
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) saved = JSON.parse(raw) as Partial<State>;
    } catch { /* storage unavailable — run in memory */ }
    const { user: _ignored, ...rest } = saved;   // never trust a user from localStorage
    getSession()
      .then((u) => setState({ ...INITIAL, ...rest, flags: { ...INITIAL.flags, ...rest.flags }, user: u ? toStudentUser(u) : null }))
      .catch(() => setState({ ...INITIAL, ...rest, flags: { ...INITIAL.flags, ...rest.flags }, user: null }))
      .finally(() => setHydrated(true));
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    const { user: _user, ...persisted } = state;
    try { localStorage.setItem(KEY, JSON.stringify(persisted)); } catch { /* ignore */ }
  }, [state, hydrated]);

  const update = React.useCallback((fn: (s: State) => State) => setState(fn), []);

  const ctx = React.useMemo<Ctx>(() => {
    const defaultListId = (s: State) => s.shortlists.find((l) => l.is_default)?.id ?? "default";
    const allItems = (s: State) => (s.user ? s.shortlists.flatMap((l) => l.items) : s.guestItems);
    return {
      ...state, hydrated,
      signIn: (apiUser, opts) => update((s) => {
        const user = toStudentUser(apiUser);
        const base = opts?.demo ? demoShortlists() : s.shortlists.length ? s.shortlists : [{ id: "default", name: "My shortlist", is_default: true, items: [] }];
        const def = base.find((l) => l.is_default)!;
        const existing = new Set(def.items.map((i) => i.course_id));
        const merged = s.guestItems.filter((g) => !existing.has(g.course_id));
        const shortlists = base.map((l) => (l.is_default ? { ...l, items: [...l.items, ...merged] } : l));
        const savedSearches = opts?.demo ? [
          { id: uid(), name: "MSc CS in Manchester under £18k", query: "q=computer+science&city=manchester&degree_level=postgraduate_taught&award=MSc&tuition_max=18000&intake_month=9&has_accommodation=true&ielts_overall=6.5&ielts=listening:6.0,reading:6.0,writing:6.0,speaking:6.0&sort=tuition_asc", notify: true, created_at: "2026-10-01T10:00:00Z", last_seen_at: "2026-10-20T10:00:00Z" },
          { id: uid(), name: "Data Science, England, September", query: "subject=data-science&region=london,north-west-england,west-midlands,yorkshire-and-the-humber&intake_month=9", notify: false, created_at: "2026-10-05T10:00:00Z", last_seen_at: "2026-10-30T10:00:00Z" },
        ] : s.savedSearches;
        const recent = opts?.demo ? COURSES.filter((c) => c.slug.includes("data-science")).slice(0, 6).map((c) => c.id) : s.recent;
        return { ...s, user, shortlists, guestItems: [], savedSearches, recent, pendingPhone: null };
      }),
      signOut: async (opts) => {
        await api("/api/auth/logout", { method: "POST", body: { all_devices: !!opts?.allDevices } }).catch(() => undefined);
        update((s) => ({ ...INITIAL, flags: s.flags, compare: s.compare }));
      },
      reloadUser: async () => {
        const u = await getSession().catch(() => null);
        update((s) => ({ ...s, user: u ? toStudentUser(u) : null }));
      },
      updateUser: (patch) => update((s) => (s.user ? { ...s, user: { ...s.user, ...patch } } : s)),
      setPendingPhone: (p) => update((s) => ({ ...s, pendingPhone: p })),
      isShortlisted: (id) => allItems(state).some((i) => i.course_id === id),
      toggleShortlist: (courseId) => {
        const on = allItems(state).some((i) => i.course_id === courseId);
        if (!state.user && !on && state.guestItems.length >= 20) return "full";
        update((s) => {
          if (!s.user) {
            return on ? { ...s, guestItems: s.guestItems.filter((i) => i.course_id !== courseId) }
              : { ...s, guestItems: [...s.guestItems, { id: uid(), course_id: courseId, status: "considering", note: "", snapshot: snapshotOf(courseId), added_at: new Date().toISOString() }] };
          }
          if (on) return { ...s, shortlists: s.shortlists.map((l) => ({ ...l, items: l.items.filter((i) => i.course_id !== courseId) })) };
          const def = defaultListId(s);
          return { ...s, shortlists: s.shortlists.map((l) => (l.id === def ? { ...l, items: [...l.items, { id: uid(), course_id: courseId, status: "considering", note: "", snapshot: snapshotOf(courseId), added_at: new Date().toISOString() }] } : l)) };
        });
        return on ? "removed" : "added";
      },
      addToList: (listId, courseId) => update((s) => ({ ...s, shortlists: s.shortlists.map((l) => (l.id === listId && !l.items.some((i) => i.course_id === courseId)
        ? { ...l, items: [...l.items, { id: uid(), course_id: courseId, status: "considering", note: "", snapshot: snapshotOf(courseId), added_at: new Date().toISOString() }] } : l)) })),
      removeItem: (listId, itemId) => {
        const list = state.user ? state.shortlists.find((l) => l.id === listId)?.items : state.guestItems;
        const removed = list?.find((i) => i.id === itemId);
        update((s) => s.user
          ? { ...s, shortlists: s.shortlists.map((l) => (l.id === listId ? { ...l, items: l.items.filter((i) => i.id !== itemId) } : l)) }
          : { ...s, guestItems: s.guestItems.filter((i) => i.id !== itemId) });
        return removed;
      },
      restoreItem: (listId, item) => update((s) => s.user
        ? { ...s, shortlists: s.shortlists.map((l) => (l.id === listId ? { ...l, items: [...l.items, item] } : l)) }
        : { ...s, guestItems: [...s.guestItems, item] }),
      updateItem: (listId, itemId, patch) => update((s) => s.user
        ? { ...s, shortlists: s.shortlists.map((l) => (l.id === listId ? { ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) } : l)) }
        : { ...s, guestItems: s.guestItems.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }),
      createList: (name) => {
        if (state.shortlists.length >= 5) return null;
        const id = uid();
        update((s) => ({ ...s, shortlists: [...s.shortlists, { id, name, is_default: false, items: [] }] }));
        return id;
      },
      renameList: (listId, name) => update((s) => ({ ...s, shortlists: s.shortlists.map((l) => (l.id === listId ? { ...l, name } : l)) })),
      deleteList: (listId) => update((s) => ({ ...s, shortlists: s.shortlists.filter((l) => l.id !== listId || l.is_default) })),
      moveItem: (listId, itemId, dir) => update((s) => ({ ...s, shortlists: s.shortlists.map((l) => {
        if (l.id !== listId) return l;
        const i = l.items.findIndex((x) => x.id === itemId);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= l.items.length) return l;
        const items = [...l.items];
        [items[i], items[j]] = [items[j]!, items[i]!];
        return { ...l, items };
      }) })),
      toggleCompare: (id) => {
        if (state.compare.includes(id)) { update((s) => ({ ...s, compare: s.compare.filter((x) => x !== id) })); return "removed"; }
        if (state.compare.length >= 4) return "full";
        update((s) => ({ ...s, compare: [...s.compare, id] }));
        return "added";
      },
      clearCompare: () => update((s) => ({ ...s, compare: [] })),
      markViewed: (id) => update((s) => (s.recent[0] === id ? s : { ...s, recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 10) })),
      saveSearch: (name, query, notify) => {
        if (state.savedSearches.length >= 20) return "full";
        update((s) => ({ ...s, savedSearches: [{ id: uid(), name, query, notify, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() }, ...s.savedSearches] }));
        return "ok";
      },
      deleteSavedSearch: (id) => update((s) => ({ ...s, savedSearches: s.savedSearches.filter((x) => x.id !== id) })),
      markSearchSeen: (id) => update((s) => ({ ...s, savedSearches: s.savedSearches.map((x) => (x.id === id ? { ...x, last_seen_at: new Date().toISOString() } : x)) })),
      setFlag: (k, v) => update((s) => ({ ...s, flags: { ...s.flags, [k]: v } })),
      resetPrototype: () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } setState(INITIAL); },
    };
  }, [state, hydrated, update]);

  return <StoreCtx.Provider value={ctx}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = React.useContext(StoreCtx);
  if (!c) throw new Error("useStore outside StoreProvider");
  return c;
}

/** Items in the visible shortlist(s) for the current viewer (guest or user). */
export function useAllShortlistItems() {
  const s = useStore();
  return s.user ? s.shortlists.flatMap((l) => l.items.map((i) => ({ ...i, listId: l.id }))) : s.guestItems.map((i) => ({ ...i, listId: "guest" }));
}
