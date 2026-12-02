"use client";
/**
 * Answer uploads (docs/spec/12 §7.3). Each recording is kept in IndexedDB until core-api confirms it, uploads retry
 * with backoff, and the interview can't be submitted while any upload is pending, unless the student chooses
 * "submit without this recording". The browser copy is deleted as soon as the server confirms the object.
 */
import { api } from "../api";
import { resolveStorageUrl } from "./client";
import type { UploadTarget } from "./types";

const DB = "ir-uploads";
const STORE = "pending";

function db(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function keepCopy(answerId: string, blob: Blob) {
  const d = await db();
  if (!d) return;
  await new Promise<void>((res) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(blob, answerId); tx.oncomplete = () => res(); tx.onerror = () => res(); });
}

export async function dropCopy(answerId: string) {
  const d = await db();
  if (!d) return;
  await new Promise<void>((res) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(answerId); tx.oncomplete = () => res(); tx.onerror = () => res(); });
}

const csrf = () => document.cookie.split("; ").find((c) => c.startsWith("ir_csrf="))?.slice(8) ?? "";

/** PUT the recording to its (presigned or signed) URL. Retries network failures and 5xx with backoff. */
export async function upload(target: UploadTarget, blob: Blob, onProgress?: (attempt: number) => void): Promise<void> {
  const url = resolveStorageUrl(target.url);
  const sameOrigin = !/^https?:\/\//.test(url);
  let lastError = "Upload failed";
  for (let attempt = 1; attempt <= 6; attempt++) {
    onProgress?.(attempt);
    try {
      const r = await fetch(url, {
        method: "PUT", body: blob, credentials: sameOrigin ? "same-origin" : "omit",
        headers: { ...target.headers, ...(sameOrigin ? { "x-csrf-token": csrf() } : {}) },
      });
      if (r.ok) return;
      if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) {
        throw new UploadRejected(r.status === 409 ? "already_uploaded" : `rejected_${r.status}`);
      }
      lastError = `Server returned ${r.status}`;
    } catch (e) {
      if (e instanceof UploadRejected) throw e;
      lastError = "You seem to be offline";
    }
    if (!navigator.onLine) await new Promise<void>((res) => window.addEventListener("online", () => res(), { once: true }));
    await new Promise((res) => setTimeout(res, Math.min(30_000, 1000 * 2 ** (attempt - 1))));
  }
  throw new Error(lastError);
}

export class UploadRejected extends Error {}

/** The browser copy of a recording, if this device still has it (used after a reload mid-interview). */
export async function getCopy(answerId: string): Promise<Blob | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    const req = d.transaction(STORE).objectStore(STORE).get(answerId);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => resolve(null);
  });
}

/** A fresh signed upload target for an attempt that is still waiting for its recording. */
export async function uploadTargetFor(sessionId: string, answerId: string): Promise<UploadTarget | null> {
  try {
    return (await api<{ data: { upload: UploadTarget } }>(`/api/v1/interviews/${sessionId}/answers/${answerId}/upload-url`, { method: "POST" })).data.upload;
  } catch { return null; }
}
