"use client";
/**
 * The interview room (docs/spec/12 §7). The server decides the questions and stamps every time; this page shows them,
 * records each answer, and uploads it privately in the background while the next question is shown. Live formats wait
 * for the upload so the interviewer can decide on a follow-up from the server-side transcript.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleStop, CloudUpload, IdCard, Mic, RotateCcw, Square, Volume2, VolumeX, XCircle } from "lucide-react";
import { Banner, Button, Card, cn, useToast, ShimmerText, Skeleton, SkeletonText } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { CameraTile, LevelMeter, mmss } from "@/components/interview/ui";
import { ApiError } from "@/lib/api";
import {
  beginAnswer, completeAnswer, finishSession, getSessionState, showQuestion, startSession, stopAnswer, submitAttempt, tabLeave,
} from "@/lib/interview/client";
import { AnswerRecorder, baseMime, speak, useAudioLevel, useUserMedia } from "@/lib/interview/media";
import { dropCopy, getCopy, keepCopy, upload, uploadTargetFor, UploadRejected } from "@/lib/interview/uploads";
import type { SessionQuestion, SessionState, UploadTarget } from "@/lib/interview/types";
import { INDEPENDENCE } from "@/lib/legal";

type Phase = "loading" | "id_check" | "ready" | "asking" | "prep" | "recording" | "saving" | "review" | "waiting_follow_up" | "finishing" | "error";
type UploadState = "uploading" | "done" | "failed";

export function Room({ id }: { id: string }) {
  return <SignInGate reason="take your mock interview"><RoomInner id={id} /></SignInGate>;
}

const nextQuestion = (s: SessionState): SessionQuestion | null =>
  s.questions.find((q) => !q.attempts.some((a) => a.submitted) && !(q.answer_ended_at && s.mode === "real_conditions")) ?? null;

function RoomInner({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const media = useUserMedia();
  const level = useAudioLevel(media.stream);
  const [state, setState] = React.useState<SessionState | null>(null);
  const [phase, setPhase] = React.useState<Phase>("loading");
  const [error, setError] = React.useState<string | null>(null);
  const [current, setCurrent] = React.useState<SessionQuestion | null>(null);
  const [countdown, setCountdown] = React.useState(0);
  const [elapsed, setElapsed] = React.useState(0);
  const [uploads, setUploads] = React.useState<Record<string, UploadState>>({});
  const [review, setReview] = React.useState<{ answerId: string; url: string; attempt: number } | null>(null);
  const [muted, setMuted] = React.useState(() => { try { return sessionStorage.getItem(`ir-voice:${id}`) === "0"; } catch { return false; } });
  const [idShot, setIdShot] = React.useState<string | null>(null);
  const [showText, setShowText] = React.useState(false);   // accessibility: reveal spoken-only questions
  const [stageText, setStageText] = React.useState<string | null>(null);
  const recorder = React.useRef(new AnswerRecorder());
  const active = React.useRef<{ answerId: string; target: UploadTarget; startedAt: number } | null>(null);
  const pending = React.useRef(new Map<string, Promise<void>>());
  const blobs = React.useRef(new Map<string, { blob: Blob; target: UploadTarget }>());
  const speech = React.useRef<{ cancel: () => void } | null>(null);
  const timer = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const fail = (e: unknown) => { setError(e instanceof ApiError ? e.message : "Something went wrong. Your answers so far are saved."); setPhase("error"); };
  const clearTimer = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };

  /* ---------- uploads ---------- */
  const runUpload = React.useCallback((answerId: string, target: UploadTarget, blob: Blob) => {
    const job = (async () => {
      setUploads((u) => ({ ...u, [answerId]: "uploading" }));
      try {
        await upload(target, blob);
      } catch (e) {
        if (!(e instanceof UploadRejected && e.message === "already_uploaded")) { setUploads((u) => ({ ...u, [answerId]: "failed" })); throw e; }
      }
      const r = await completeAnswer(id, answerId);
      await dropCopy(answerId);
      blobs.current.delete(answerId);
      setUploads((u) => ({ ...u, [answerId]: "done" }));
      setState((s) => (s ? { ...s, questions: r.questions } : s));
    })();
    pending.current.set(answerId, job);
    job.catch(() => undefined).finally(() => pending.current.delete(answerId));
    return job;
  }, [id]);

  /* ---------- load / resume ---------- */
  React.useEffect(() => {
    media.request();
    getSessionState(id).then(async (s) => {
      if (!["scheduled", "in_progress"].includes(s.status)) { router.replace(`/interviews/${id}/report`); return; }
      setState(s);
      if (s.status === "scheduled") { setPhase(s.template.id_check ? "id_check" : "ready"); return; }
      // Resume: answers recorded before a reload are uploaded from the browser copy, or submitted without a recording.
      for (const q of s.questions) {
        for (const a of q.attempts.filter((x) => x.status === "pending_upload")) {
          const blob = await getCopy(a.id);
          if (a.duration_ms == null) await stopAnswer(id, a.id, blob ? 60_000 : 0, s.mode === "real_conditions").catch(() => undefined);
          const target = blob ? await uploadTargetFor(id, a.id) : null;
          if (blob && target) runUpload(a.id, target, blob);
          else await completeAnswer(id, a.id, true).catch(() => undefined);
        }
      }
      setPhase("ready");
      setState(await getSessionState(id));
    }).catch(fail);
    return () => { clearTimer(); speech.current?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Leaving the tab during an answer is noted (real platforms may flag it).
  React.useEffect(() => {
    const onVis = () => { if (document.visibilityState === "hidden" && phase === "recording") tabLeave(id); };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (["recording", "saving", "finishing"].includes(phase) || pending.current.size) { e.preventDefault(); e.returnValue = ""; }
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("beforeunload", onUnload);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("beforeunload", onUnload); };
  }, [phase, id]);

  /* ---------- the question loop ---------- */
  const streamRef = React.useRef<MediaStream | null>(null);
  streamRef.current = media.stream;
  const mutedRef = React.useRef(muted);
  mutedRef.current = muted;

  const ask = async (s: SessionState) => {
    const q = nextQuestion(s);
    if (!q) { void finish(false, s); return; }
    setCurrent(q);
    setPhase("asking");
    try {
      const fresh = await showQuestion(id, q.position);
      setState(fresh);
    } catch (e) { fail(e); return; }
    const sp = speak(q.text, { muted: mutedRef.current });
    speech.current = sp;
    await sp.done;
    if (s.template.format === "recorded" && s.template.prep_seconds > 0) {
      setPhase("prep");
      setCountdown(s.template.prep_seconds);
      clearTimer();
      const end = Date.now() + s.template.prep_seconds * 1000;
      timer.current = setInterval(() => {
        const left = Math.ceil((end - Date.now()) / 1000);
        setCountdown(left);
        if (left <= 0) { clearTimer(); void record(q, s); }
      }, 250);
    } else {
      void record(q, s);
    }
  };

  const record = async (q: SessionQuestion, s: SessionState) => {
    clearTimer();
    const stream = streamRef.current;
    if (!stream) { fail(new ApiError(0, "no_media", "Your microphone isn't available. Allow access and reload the page.")); return; }
    const mime = recorder.current.prepare(stream);
    if (!mime) { fail(new ApiError(0, "no_recorder", "This browser can't record. Use a current Chrome, Edge or Safari.")); return; }
    let b;
    try { b = await beginAnswer(id, q.position, baseMime(mime)); } catch (e) { fail(e); return; }
    if (!recorder.current.start(stream)) { fail(new ApiError(0, "no_recorder", "Recording could not start.")); return; }
    active.current = { answerId: b.answer_id, target: b.upload, startedAt: Date.now() };
    setPhase("recording");
    setElapsed(0);
    timer.current = setInterval(() => {
      const secs = (Date.now() - (active.current?.startedAt ?? Date.now())) / 1000;
      setElapsed(secs);
      if (secs >= s.template.answer_seconds) void stop(s);
    }, 250);
  };

  const stop = async (s: SessionState) => {
    clearTimer();
    const a = active.current;
    if (!a) return;
    active.current = null;
    setPhase("saving");
    const blob = await recorder.current.stop();
    const duration = Math.min(Date.now() - a.startedAt, s.template.answer_seconds * 1000);
    const real = s.mode === "real_conditions";
    try { await stopAnswer(id, a.answerId, duration, real); } catch (e) { fail(e); return; }
    if (s.template.presentation?.acknowledgements && real) void speak("Thank you.", { muted: mutedRef.current });
    if (!blob) { await completeAnswer(id, a.answerId, true).catch(() => undefined); return next(s); }
    await keepCopy(a.answerId, blob);
    blobs.current.set(a.answerId, { blob, target: a.target });
    const job = runUpload(a.answerId, a.target, blob);
    if (!real) {
      setReview({ answerId: a.answerId, url: URL.createObjectURL(blob), attempt: (current?.attempts.length ?? 0) + 1 });
      setPhase("review");
      return;
    }
    if (s.template.format === "live") {
      setPhase("waiting_follow_up");
      try { await job; } catch { /* shown in the upload list; the interview continues */ }
    }
    await next(s);
  };

  const next = async (s: SessionState) => {
    try {
      const fresh = await getSessionState(id);
      setState(fresh);
      await ask(fresh);
    } catch (e) { fail(e); }
    void s;
  };

  const useThisAnswer = async () => {
    if (!review || !state) return;
    setPhase("saving");
    try {
      await pending.current.get(review.answerId);
      await submitAttempt(id, review.answerId);
      URL.revokeObjectURL(review.url);
      setReview(null);
      if (state.template.format === "live") setPhase("waiting_follow_up");
      await next(state);
    } catch (e) { fail(e); }
  };

  const recordAgain = async () => {
    if (!review || !state || !current) return;
    URL.revokeObjectURL(review.url);
    setReview(null);
    await record(current, state);
  };

  /* ---------- finishing ---------- */
  const finish = async (early: boolean, s: SessionState | null = state) => {
    if (!s) return;
    clearTimer();
    speech.current?.cancel();
    if (active.current) await stop(s);
    setPhase("finishing");
    const closing = (s.template.stages ?? []).find((st) => st.type === "closing")?.text;
    if (closing && !early) { setStageText(closing); await speak(closing, { muted: mutedRef.current }).done; }
    await Promise.allSettled([...pending.current.values()]);
    if (Object.values(uploadsRef.current).includes("failed")) return;   // the student chooses: retry or submit without
    try {
      const r = await finishSession(id, early);
      if (r.status === "abandoned") { toast({ title: "Interview ended. Answer at least 3 questions to get a report." }); router.push("/interviews"); }
      else router.push(`/interviews/${id}/report`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "uploads_pending") { setPhase("finishing"); return; }
      fail(e);
    }
  };
  const uploadsRef = React.useRef(uploads);
  uploadsRef.current = uploads;

  const retryFailed = async () => {
    const jobs: Promise<void>[] = [];
    for (const [answerId, st] of Object.entries(uploads)) {
      const b = blobs.current.get(answerId);
      if (st === "failed" && b) jobs.push(runUpload(answerId, b.target, b.blob));
    }
    const results = await Promise.allSettled(jobs);
    if (results.every((r) => r.status === "fulfilled")) await finish(false);
  };
  const submitWithout = async () => {
    for (const [answerId, st] of Object.entries(uploads)) {
      if (st !== "failed") continue;
      await completeAnswer(id, answerId, true).catch(() => undefined);
      await dropCopy(answerId);
      setUploads((u) => ({ ...u, [answerId]: "done" }));
    }
  };

  /* ---------- render ---------- */
  if (phase === "error") {
    return (
      <div className="container-page max-w-2xl py-12">
        <Banner tone="danger" title="The interview was interrupted" action={<Button size="sm" onClick={() => window.location.reload()}>Reload</Button>}>{error}</Banner>
      </div>
    );
  }
  if (!state || phase === "loading") return <div className="container-page flex flex-col gap-6 py-6 sm:py-10"><ShimmerText className="text-lg">Getting your interview ready…</ShimmerText><Skeleton className="aspect-video w-full max-w-3xl rounded-[24px]" /><SkeletonText lines={2} className="max-w-xl" /></div>;

  const t = state.template;
  const main = state.questions.filter((q) => !q.is_follow_up);
  const answeredMain = main.filter((q) => q.attempts.some((a) => a.submitted)).length;
  const uploading = Object.values(uploads).filter((u) => u === "uploading").length;
  const failed = Object.entries(uploads).filter(([, u]) => u === "failed");
  const qNumber = current ? (current.is_follow_up ? null : main.findIndex((q) => q.position === current.position) + 1) : null;

  return (
    <div className="container-page grid max-w-6xl gap-6 py-6 lg:grid-cols-[1fr_340px]">
      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-2" aria-label={`Question ${Math.min(answeredMain + 1, main.length)} of ${main.length}`}>
          <p className="text-sm text-muted"><span className="font-medium tabular-nums text-text">{answeredMain}</span> of <span className="tabular-nums">{main.length}</span> answered</p>
          <div className="flex items-center gap-1.5">
            {main.map((q, i) => <span key={q.position} className={cn("h-2 flex-1 rounded-full transition-colors duration-300", i < answeredMain ? "bg-primary" : i === answeredMain ? "bg-highlight" : "bg-border")} />)}
          </div>
        </div>

        {phase === "id_check" && (
          <Card className="flex flex-col gap-4 p-6">
            <p className="flex items-center gap-2 text-lg font-semibold"><IdCard className="size-5 text-primary" />ID check</p>
            <p className="text-sm text-muted">Real platforms start by asking you to show your passport to the camera. Practise it now. The picture stays on this screen: it is never saved or uploaded.</p>
            {idShot ? <img src={idShot} alt="Your ID check picture (not uploaded)" className="max-h-64 self-start rounded-[12px]" /> : null}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setIdShot(captureFrame())}>{idShot ? "Retake" : "Capture"}</Button>
              <Button onClick={() => { setIdShot(null); setPhase("ready"); }}>Continue</Button>
            </div>
          </Card>
        )}

        {phase === "ready" && (
          <Card className="flex flex-col gap-4 p-7">
            <p className="font-display text-2xl font-semibold">{t.name}</p>
            {t.interaction_style === "human_simulation" && <p className="text-sm text-muted">A practice simulation of a human interviewer. You are not speaking to {t.university ?? "a university"} or the Home Office.</p>}
            <p className="text-sm text-muted">{main.length} questions · up to {Math.round(t.answer_seconds / 60 * 10) / 10} min per answer · {state.mode === "practice" ? "practice mode" : "real conditions"}</p>
            {state.status === "scheduled" && <p className="text-sm">Your credit is used when the first question appears.</p>}
            <p className="text-xs text-muted">{INDEPENDENCE}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" disabled={media.status !== "ready"} onClick={async () => {
                try {
                  const s = state.status === "scheduled" ? await startSession(id) : state;
                  setState(s);
                  const intro = (s.template.stages ?? []).find((st) => st.type === "intro")?.text;
                  if (intro && s.answered === 0) {
                    setPhase("asking"); setStageText(intro);
                    await speak(intro, { muted: mutedRef.current }).done;
                    setStageText(null);
                  }
                  await ask(s);
                } catch (e) { fail(e); }
              }}>{state.status === "scheduled" ? "Begin interview" : "Continue interview"}</Button>
              {media.status !== "ready" && <Button variant="secondary" onClick={media.request}>Allow camera and microphone</Button>}
            </div>
          </Card>
        )}

        {stageText && (
          <Card className="dark flex flex-col gap-3 border-0 bg-[#0e1736] p-7 text-text ring-1 ring-inset ring-white/10 sm:p-9">
            <p className="text-sm font-medium text-white/60">{t.interviewer?.name ?? "Interviewer"}</p>
            <p className="font-display text-xl leading-snug text-white sm:text-2xl">{stageText}</p>
          </Card>
        )}

        {!stageText && current && ["asking", "prep", "recording", "saving", "review", "waiting_follow_up"].includes(phase) && (
          <Card className="dark flex flex-col gap-5 border-0 bg-[#0e1736] p-7 text-text ring-1 ring-inset ring-white/10 sm:p-9">
            <p className="text-sm font-medium text-white/60">
              {current.is_follow_up ? "Follow-up question" : `Question ${qNumber} of ${main.length}`}{current.topic ? ` · ${current.topic.replace(/_/g, " ")}` : ""}
            </p>
            {t.presentation?.show_question_text === false && !showText ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-lg font-medium text-muted">Listen to the {t.interviewer?.role ? "interviewer" : "question"}…</p>
                <Button size="sm" variant="ghost" onClick={() => setShowText(true)}>Show the question as text</Button>
              </div>
            ) : <p className="font-display text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">{current.text}</p>}
            {phase === "asking" && <p className="flex items-center gap-2 text-sm text-muted"><Volume2 className="size-4" />The interviewer is asking the question…</p>}
            {phase === "prep" && (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm">Recording starts in <b className="tabular-nums">{countdown}s</b>. Take a moment to think.</span>
                <Button size="sm" variant="secondary" onClick={() => { clearTimer(); void record(current, state); }}>Start answering now</Button>
              </div>
            )}
            {phase === "recording" && (
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-2 font-medium text-danger"><span className="size-2.5 animate-pulse rounded-full bg-danger" />Recording</span>
                {t.presentation?.show_timer !== false && <span className="tabular-nums text-muted">{mmss(t.answer_seconds - elapsed)} left</span>}
                <LevelMeter level={level} className="text-muted" />
                <Button className="ml-auto" onClick={() => void stop(state)}><Square /> Finish answer</Button>
              </div>
            )}
            {phase === "saving" && <p className="text-sm"><ShimmerText>Saving your answer…</ShimmerText></p>}
            {phase === "waiting_follow_up" && <p className="text-sm"><ShimmerText>The interviewer is considering your answer…</ShimmerText></p>}
            {phase === "review" && review && (
              <div className="flex flex-col gap-3">
                <video src={review.url} controls className="w-full max-w-lg rounded-[12px] bg-black" />
                <div className="flex flex-wrap gap-2">
                  <Button onClick={useThisAnswer}><CheckCircle2 /> Use this answer</Button>
                  {review.attempt < 3 && <Button variant="secondary" onClick={recordAgain}><RotateCcw /> Record again ({3 - review.attempt} left)</Button>}
                </div>
              </div>
            )}
          </Card>
        )}

        {phase === "finishing" && (
          <Card className="flex flex-col gap-3 p-6">
            {failed.length ? (
              <>
                <p className="flex items-center gap-2 font-semibold text-danger"><XCircle className="size-5" />{failed.length} answer{failed.length > 1 ? "s" : ""} could not be uploaded</p>
                <p className="text-sm text-muted">Check your connection and try again. If it keeps failing, you can submit without the recording for that answer; it won't be graded.</p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={retryFailed}>Try again</Button>
                  <Button variant="secondary" onClick={async () => { await submitWithout(); await finish(false); }}>Submit without those recordings</Button>
                </div>
              </>
            ) : (
              <p className="text-sm"><ShimmerText>Finishing your interview{uploading ? ` (uploading ${uploading} answer${uploading > 1 ? "s" : ""})` : ""}…</ShimmerText></p>
            )}
          </Card>
        )}
      </section>

      <aside className="flex flex-col gap-4">
        <CameraTile stream={media.stream} className="aspect-video rounded-[20px] shadow-raised">
          {phase === "recording" && <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold text-white"><span className="rec-dot size-2 rounded-full bg-danger" />REC</span>}
        </CameraTile>
        <div className="flex items-center justify-between text-sm">
          <button className="flex items-center gap-1.5 text-muted hover:text-text" onClick={() => setMuted((m) => !m)} aria-pressed={muted}>
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}{muted ? "Voice off" : "Voice on"}
          </button>
          <span className="flex items-center gap-1.5 text-muted">
            {uploading ? <><CloudUpload className="size-4" />Uploading {uploading}</> : <><Mic className="size-4" />{state.mode === "practice" ? "Practice" : "Real conditions"}</>}
          </span>
        </div>
        {!["finishing", "id_check"].includes(phase) && state.status === "in_progress" && (
          <Button variant="secondary" onClick={() => { if (window.confirm("End the interview now? Questions you haven't answered won't be graded.")) void finish(true); }}>
            <CircleStop /> End interview
          </Button>
        )}
        <p className="text-xs text-muted">Recordings are private and deleted after {state.retention_days} days. <Link href="/how-we-evaluate" className="underline" target="_blank">How we evaluate answers</Link></p>
      </aside>
    </div>
  );
}

/** Grab one frame from the self-view for the practice ID check. Stays in memory only. */
function captureFrame(): string | null {
  const v = document.querySelector<HTMLVideoElement>("aside video");
  if (!v || !v.videoWidth) return null;
  const c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext("2d")?.drawImage(v, 0, 0);
  return c.toDataURL("image/jpeg", 0.7);
}
