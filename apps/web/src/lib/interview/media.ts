"use client";
/**
 * Browser media for the interview room: camera + microphone, input level meter, speech-to-text (Web Speech API),
 * interviewer voice (speechSynthesis, en-GB), and per-answer video recording (MediaRecorder).
 * Everything stays on the device; only answer text is sent to the server for evaluation.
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
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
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

/* ---------- speech-to-text ---------- */
interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlternative; length: number }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SpeechRecognitionLike {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SREvent) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
}
type SRCtor = new () => SpeechRecognitionLike;

function srCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
export const speechRecognitionSupported = () => !!srCtor();

/**
 * Continuous dictation. Browsers end recognition after silence, so it restarts itself while active and keeps the
 * text finalised so far.
 */
export class Dictation {
  private rec: SpeechRecognitionLike | null = null;
  private active = false;
  private finalText = "";
  private interim = "";
  constructor(private onChange: (text: string, interim: string) => void, private onError?: (msg: string) => void) {}

  start() {
    const C = srCtor();
    if (!C) { this.onError?.("Speech recognition isn't available in this browser."); return; }
    this.active = true; this.finalText = ""; this.interim = "";
    this.spawn(C);
  }
  private spawn(C: SRCtor) {
    const rec = new C();
    rec.lang = "en-GB"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) this.finalText = `${this.finalText} ${r[0].transcript}`.replace(/\s+/g, " ").trim();
        else interim += r[0].transcript;
      }
      this.interim = interim;
      this.onChange(this.finalText, interim);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { this.active = false; this.onError?.("Microphone access for speech recognition was blocked."); }
      else if (e.error === "network") this.onError?.("Speech recognition needs an internet connection.");
    };
    rec.onend = () => { if (this.active) { try { this.spawn(C); } catch { /* ignore */ } } };
    this.rec = rec;
    try { rec.start(); } catch { /* already started */ }
  }
  /** Stops and returns the full transcript, including any words still being recognised. */
  stop(): string {
    this.active = false;
    try { this.rec?.stop(); } catch { /* ignore */ }
    this.rec = null;
    return `${this.finalText} ${this.interim}`.replace(/\s+/g, " ").trim();
  }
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
function mimeType() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}
export const recordingSupported = () => mimeType() !== null;

export class AnswerRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  start(stream: MediaStream) {
    const mt = mimeType();
    if (mt === null) return false;
    try {
      this.chunks = [];
      this.rec = new MediaRecorder(stream, { ...(mt ? { mimeType: mt } : {}), videoBitsPerSecond: 900_000 });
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
      rec.onstop = () => resolve(this.chunks.length ? new Blob(this.chunks, { type: rec.mimeType || "video/webm" }) : null);
      try { rec.stop(); } catch { resolve(null); }
    });
  }
}
