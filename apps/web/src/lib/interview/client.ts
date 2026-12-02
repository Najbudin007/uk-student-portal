"use client";
/** Browser calls for interviews, all through the BFF (/api/v1/**). */
import { api } from "../api";
import type { HistoryItem, Progress, Report, SessionState, Template, University, UploadTarget } from "./types";

const base = "/api/v1";

export const getTemplates = (university?: string | null) =>
  api<{ data: Template[]; credits: { demo: number; interview: number }; retention_days: number; free_demo_used: boolean }>(
    `${base}/interview-templates${university ? `?university=${encodeURIComponent(university)}` : ""}`);
export const getUniversities = () => api<{ data: University[] }>(`${base}/universities`).then((r) => r.data);
export const requestUniversity = (body: { university_name: string; interview_kind: "ai_recorded" | "live_human" | "not_sure"; notes?: string }) =>
  api(`${base}/university-requests`, { method: "POST", body });
export const getHistory = (cursor?: string | null) =>
  api<{ data: HistoryItem[]; next_cursor: string | null }>(`${base}/interviews${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
export const getProgress = () => api<{ data: Progress }>(`${base}/me/progress`).then((r) => r.data);

export const createSession = (body: { template: string; application_profile_id: string; mode: "real_conditions" | "practice"; recording_consent: boolean }) =>
  api<{ data: SessionState }>(`${base}/interviews`, { method: "POST", body }).then((r) => r.data);
export const getSessionState = (id: string) => api<{ data: SessionState }>(`${base}/interviews/${id}`).then((r) => r.data);
export const startSession = (id: string) => api<{ data: SessionState }>(`${base}/interviews/${id}/start`, { method: "POST" }).then((r) => r.data);
export const showQuestion = (id: string, position: number) =>
  api<{ data: SessionState }>(`${base}/interviews/${id}/questions/${position}/show`, { method: "POST" }).then((r) => r.data);
export const beginAnswer = (id: string, position: number, mime: string) =>
  api<{ data: { answer_id: string; attempt: number; upload: UploadTarget } }>(`${base}/interviews/${id}/questions/${position}/answers`, { method: "POST", body: { mime } }).then((r) => r.data);
export const stopAnswer = (id: string, answer: string, durationMs: number, submit: boolean) =>
  api<{ data: { timed_out: boolean } }>(`${base}/interviews/${id}/answers/${answer}/stop`, { method: "POST", body: { duration_ms: durationMs, submit } }).then((r) => r.data);
export const completeAnswer = (id: string, answer: string, withoutRecording = false) =>
  api<{ data: { follow_up: { position: number; text: string } | null; questions: SessionState["questions"] } }>(
    `${base}/interviews/${id}/answers/${answer}/complete`, { method: "POST", body: { without_recording: withoutRecording } }).then((r) => r.data);
export const submitAttempt = (id: string, answer: string) => api(`${base}/interviews/${id}/answers/${answer}/submit`, { method: "POST" });
export const tabLeave = (id: string) => api(`${base}/interviews/${id}/tab-leave`, { method: "POST" }).catch(() => undefined);
export const finishSession = (id: string, endedEarly: boolean) =>
  api<{ data: SessionState }>(`${base}/interviews/${id}/finish`, { method: "POST", body: { ended_early: endedEarly } }).then((r) => r.data);

export const getReport = (id: string) => api<{ data: Report }>(`${base}/interviews/${id}/report`).then((r) => r.data);
export const retryEvaluation = (id: string) => api(`${base}/interviews/${id}/retry-evaluation`, { method: "POST" });
export const flagSession = (id: string, reason: string) => api(`${base}/interviews/${id}/flag`, { method: "POST", body: { reason } });
export const flagTranscript = (id: string, answer: string) => api(`${base}/interviews/${id}/answers/${answer}/transcript-flag`, { method: "POST" });
export const recordingUrl = (id: string, answer: string) =>
  api<{ data: { url: string; expires_at: string; mime: string } }>(`${base}/interviews/${id}/answers/${answer}/recording`).then((r) => r.data);
export const deleteRecording = (id: string, answer: string) => api(`${base}/interviews/${id}/answers/${answer}/recording`, { method: "DELETE" });
export const deleteRecordings = (id: string) => api(`${base}/interviews/${id}/recordings`, { method: "DELETE" });
export const deleteSession = (id: string) => api(`${base}/interviews/${id}`, { method: "DELETE" });

/** core-api returns relative signed URLs for local storage; the BFF serves them under /api/v1. S3 URLs are absolute. */
export function resolveStorageUrl(url: string) {
  return /^https?:\/\//.test(url) ? url : url.replace(/^\/api\/v1/, "/api/v1");
}
