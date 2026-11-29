"use client";
/**
 * Prototype persistence for the interview module (stands in for GET/POST /api/v1/interviews and the recording store).
 *  - Sessions + reports: localStorage
 *  - Answer recordings: IndexedDB, deletable per session (INT-8)
 *  - Application profile: localStorage, so retakes are prefilled
 */
import * as React from "react";
import type { ApplicationProfile, StoredSession } from "./types";

const HISTORY_KEY = "ir-interviews-v1";
const PROFILE_KEY = "ir-interview-profile-v1";
const SETUP_KEY = "ir-interview-setup";
const EVT = "ir-interviews-changed";

function read<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVT));
}

/* ---------- sessions ---------- */
export const listSessions = (): StoredSession[] => read<StoredSession[]>(HISTORY_KEY, []);
export const getSession = (id: string) => listSessions().find((s) => s.config.id === id) ?? null;
export function saveSession(s: StoredSession) {
  const rest = listSessions().filter((x) => x.config.id !== s.config.id);
  write(HISTORY_KEY, [s, ...rest].slice(0, 40));
}
export async function deleteSession(id: string) {
  write(HISTORY_KEY, listSessions().filter((x) => x.config.id !== id));
  await deleteRecordings(id);
}

export function useSessions() {
  const [items, setItems] = React.useState<StoredSession[] | null>(null);
  React.useEffect(() => {
    const load = () => setItems(listSessions());
    load();
    window.addEventListener(EVT, load);
    window.addEventListener("storage", load);
    return () => { window.removeEventListener(EVT, load); window.removeEventListener("storage", load); };
  }, []);
  return items;
}

/* ---------- application profile ---------- */
export const loadProfile = (): ApplicationProfile | null => read<ApplicationProfile | null>(PROFILE_KEY, null);
export const saveProfile = (p: ApplicationProfile) => write(PROFILE_KEY, p);

/* ---------- setup hand-off (setup page → interview room) ---------- */
export interface PendingSetup { type: StoredSession["config"]["type"]; profile: ApplicationProfile; answer_mode: StoredSession["config"]["answer_mode"]; voice_on: boolean }
export function setPendingSetup(s: PendingSetup) { try { sessionStorage.setItem(SETUP_KEY, JSON.stringify(s)); } catch { /* ignore */ } }
export function takePendingSetup(): PendingSetup | null {
  try { const raw = sessionStorage.getItem(SETUP_KEY); return raw ? (JSON.parse(raw) as PendingSetup) : null; } catch { return null; }
}
export function clearPendingSetup() { try { sessionStorage.removeItem(SETUP_KEY); } catch { /* ignore */ } }

/* ---------- recordings (IndexedDB) ---------- */
const DB = "ir-recordings";
const STORE = "answers";
function db(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}
const key = (sessionId: string, index: number) => `${sessionId}:${index}`;

export async function putRecording(sessionId: string, index: number, blob: Blob) {
  const d = await db();
  if (!d) return false;
  return new Promise<boolean>((resolve) => {
    const tx = d.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(blob, key(sessionId, index));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}
export async function getRecording(sessionId: string, index: number): Promise<Blob | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    const req = d.transaction(STORE).objectStore(STORE).get(key(sessionId, index));
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => resolve(null);
  });
}
export async function deleteRecordings(sessionId: string) {
  const d = await db();
  if (!d) return;
  await new Promise<void>((resolve) => {
    const tx = d.transaction(STORE, "readwrite");
    const range = IDBKeyRange.bound(`${sessionId}:`, `${sessionId}:￿`);
    tx.objectStore(STORE).delete(range);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
