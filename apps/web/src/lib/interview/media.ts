"use client";
/**
 * Browser media for the interview room: camera + microphone, input level meter, interviewer voice (speechSynthesis,
 * en-GB) and per-answer recording (MediaRecorder). Each answer is uploaded privately and transcribed on the server
 * (docs/spec/12 §7.3); the browser does no speech recognition. The ID-check frame is never recorded or uploaded.
 */
import * as React from "react";

/* ---------- camera + microphone ---------- */
export type MediaStatus = "idle" | "requesting" | "ready" | "denied" | "unavailable";

export function useUserMedia() {
  const [stream, setStream] = React.useState<MediaStream | null>(null);
  const [status, setStatus] = React.useState<MediaStatus>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const ref = React.useRef<MediaStream | null>(null);

  const request = React.useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("unavailable"); setError("This browser can't access a camera. Try Chrome or Edge on a laptop."); return null; }
    setStatus("requesting");
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    try {
      let s: MediaStream;
      try {
        s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio });
      } catch (e) {
        // No camera (or it is busy): answers can still be recorded as audio.
        if (!["NotFoundError", "NotReadableError", "OverconstrainedError"].includes((e as DOMException)?.name)) throw e;
        s = await navigator.mediaDevices.getUserMedia({ audio });
      }
      ref.current?.getTracks().forEach((t) => t.stop());
      ref.current = s;
      setStream(s); setStatus("ready"); setError(null);
      return s;
    } catch (e) {
      const name = (e as DOMException)?.name;
      setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
      setError(name === "NotAllowedError" ? "Camera and microphone access was blocked. Allow access in your browser's address bar, then try again."
        : name === "NotFoundError" ? "No camera or microphone was found." : "Couldn't start your camera or microphone.");
      return null;
    }
  }, []);

  const stop = React.useCallback(() => { ref.current?.getTracks().forEach((t) => t.stop()); ref.current = null; setStream(null); setStatus("idle"); }, []);
  React.useEffect(() => () => { ref.current?.getTracks().forEach((t) => t.stop()); }, []);
  return { stream, status, error, request, stop };
}

/** 0..1 microphone level, updated every animation frame. */
export function useAudioLevel(stream: MediaStream | null) {
  const [level, setLevel] = React.useState(0);
  React.useEffect(() => {
    if (!stream || !stream.getAudioTracks().length) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    let raf = 0;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); src.disconnect(); ctx.close().catch(() => {}); };
  }, [stream]);
  return level;
}

/* ---------- interviewer voice ---------- */
let voiceCache: SpeechSynthesisVoice | null = null;
function pickVoice(): SpeechSynthesisVoice | null {
  if (voiceCache) return voiceCache;
  const vs = window.speechSynthesis?.getVoices() ?? [];
  voiceCache = vs.find((v) => v.lang === "en-GB" && /natural|neural|online/i.test(v.name))
    ?? vs.find((v) => v.lang === "en-GB" && /google|serena|daniel|libby|sonia|ryan/i.test(v.name))
    ?? vs.find((v) => v.lang === "en-GB") ?? vs.find((v) => v.lang.startsWith("en")) ?? null;
  return voiceCache;
}
export const ttsSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Speaks text in a British voice. Resolves when finished (or after an estimated duration if speech is unavailable). */
export function speak(text: string, opts: { muted?: boolean; rate?: number } = {}): { done: Promise<void>; cancel: () => void } {
  const estimate = Math.min(20000, 600 + text.split(/\s+/).length * 330);
  if (opts.muted || !ttsSupported() || !text) {
    let t: ReturnType<typeof setTimeout>;
    let resolve!: () => void;
    const done = new Promise<void>((r) => { resolve = r; t = setTimeout(r, opts.muted ? Math.min(estimate, 2500) : estimate); });
    return { done, cancel: () => { clearTimeout(t); resolve(); } };
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = "en-GB"; u.rate = opts.rate ?? 0.98; u.pitch = 1;
  let resolve!: () => void;
  const done = new Promise<void>((r) => { resolve = r; });
  // Chrome sometimes never fires onend; a watchdog guarantees the interview continues.
  const watchdog = setTimeout(() => resolve(), estimate * 1.6 + 2000);
  u.onend = () => { clearTimeout(watchdog); resolve(); };
  u.onerror = () => { clearTimeout(watchdog); resolve(); };
  synth.speak(u);
  return { done, cancel: () => { clearTimeout(watchdog); synth.cancel(); resolve(); } };
}
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => { voiceCache = null; pickVoice(); };
}

/* ---------- per-answer recording ---------- */
const VIDEO_TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

function mimeType(hasVideo: boolean) {
  if (typeof MediaRecorder === "undefined") return null;
  return (hasVideo ? VIDEO_TYPES : AUDIO_TYPES).find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}
export const recordingSupported = () => typeof MediaRecorder !== "undefined" && (mimeType(true) !== null || mimeType(false) !== null);

/** The container type the server is told about (no codec parameters), e.g. "video/webm". */
export const baseMime = (m: string) => m.split(";")[0]!.trim().toLowerCase();

/** Records one answer from the live stream (video + audio, or audio only when there is no camera). ~900 kbps. */
export class AnswerRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  mime: string | null = null;

  /** Returns the MIME type it will record, or null if recording isn't possible. */
  prepare(stream: MediaStream): string | null {
    this.mime = mimeType(stream.getVideoTracks().length > 0);
    return this.mime;
  }
  start(stream: MediaStream) {
    const mt = this.mime ?? this.prepare(stream);
    if (!mt) return false;
    try {
      this.chunks = [];
      this.rec = new MediaRecorder(stream, { mimeType: mt, videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 });
      this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
      this.rec.start(1000);
      return true;
    } catch { this.rec = null; return false; }
  }
  stop(): Promise<Blob | null> {
    const rec = this.rec;
    this.rec = null;
    if (!rec || rec.state === "inactive") return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = () => resolve(this.chunks.length ? new Blob(this.chunks, { type: baseMime(rec.mimeType || this.mime || "video/webm") }) : null);
      try { rec.stop(); } catch { resolve(null); }
    });
  }
}
