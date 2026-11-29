"use client";
/**
 * The interview room. Simulates the real platforms:
 *  recorded: ID check → briefing → [question shown + read aloud → think timer → auto-start recording → answer timer] × N
 *  live:     ID check → interviewer greeting → [question spoken → answer timer → interviewer decides on a follow-up] × N
 * No going back, hard time limits, leaving the window is counted. Answers are transcribed live (Web Speech API) or typed.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, PhoneOff, Repeat, Square, ArrowRight, IdCard, Camera, Volume2, VolumeX, AlertTriangle, Keyboard, Mic } from "lucide-react";
import { Banner, Button, Dialog, DialogContent, Textarea, cn, useToast } from "@repo/ui";
import { FlagGate, SignInGate } from "@/components/domain";
import { CameraTile, EngineBadge, LevelMeter, mmss } from "@/components/interview/ui";
import { CATEGORY_LABEL, CLOSING, OPENING } from "@/lib/interview/destinations/gb";
import { interviewType, words } from "@/lib/interview/engine";
import { fetchEvaluation, fetchPlan, fetchTurn } from "@/lib/interview/client";
import { AnswerRecorder, Dictation, speak, useAudioLevel, useUserMedia } from "@/lib/interview/media";
import { clearPendingSetup, putRecording, saveSession, takePendingSetup, type PendingSetup } from "@/lib/interview/storage";
import type { Category, Engine, Exchange, PlannedQuestion, SessionConfig } from "@/lib/interview/types";

export default function Page() { return <SignInGate reason="take a mock interview"><FlagGate flag="phase3.interview" title="AI mock interview"><Room /></FlagGate></SignInGate>; }

type Phase = "loading" | "id_check" | "briefing" | "asking" | "preparing" | "answering" | "thinking" | "closing" | "evaluating";
interface Current { question_id: string; category: Category; text: string; is_follow_up: boolean }

const newId = () => `iv${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function Room() {
  const router = useRouter();
  const toast = useToast();
  const media = useUserMedia();
  const level = useAudioLevel(media.stream);

  const [setup, setSetup] = React.useState<PendingSetup | null>(null);
  const [config, setConfig] = React.useState<SessionConfig | null>(null);
  const [phase, setPhaseState] = React.useState<Phase>("loading");
  const [current, setCurrent] = React.useState<Current | null>(null);
  const [exchanges, setExchanges] = React.useState<Exchange[]>([]);
  const [remaining, setRemaining] = React.useState(0);
  const [elapsed, setElapsed] = React.useState(0);
  const [live, setLive] = React.useState({ text: "", interim: "" });
  const [draft, setDraft] = React.useState("");
  const [muted, setMuted] = React.useState(false);
  const [leftWindow, setLeftWindow] = React.useState(0);
  const [returnedWarning, setReturnedWarning] = React.useState(false);
  const [endOpen, setEndOpen] = React.useState(false);
  const [idShot, setIdShot] = React.useState<string | null>(null);
  const [srError, setSrError] = React.useState<string | null>(null);
  const [planEngine, setPlanEngine] = React.useState<Engine>("local");

  // Refs mirror state for timer callbacks and async flow.
  const phaseRef = React.useRef<Phase>("loading");
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  /** Read through a function so TypeScript doesn't narrow the mutable ref across awaits. */
  const phaseNow = (): Phase => phaseRef.current;
  const configRef = React.useRef<SessionConfig | null>(null);
  const exchangesRef = React.useRef<Exchange[]>([]);
  const currentRef = React.useRef<Current | null>(null);
  const planCursor = React.useRef(0);
  const followUps = React.useRef(0);
  const deadline = React.useRef(0);
  const onExpire = React.useRef<(() => void) | null>(null);
  const answerStart = React.useRef(0);
  const prepStart = React.useRef(0);
  const prepMs = React.useRef(0);
  const repeatUsed = React.useRef(false);
  const finishing = React.useRef(false);
  const dictation = React.useRef<Dictation | null>(null);
  const recorder = React.useRef(new AnswerRecorder());
  const tts = React.useRef<{ cancel: () => void } | null>(null);
  const draftRef = React.useRef("");
  const leftRef = React.useRef(0);
  const mutedRef = React.useRef(false);
  const started = React.useRef(false);
  const planPromise = React.useRef<Promise<{ plan: PlannedQuestion[]; engine: Engine }> | null>(null);
  const videoForShot = React.useRef<HTMLVideoElement | null>(null);

  const t = setup ? interviewType(setup.type) : null;
  const inProgress = ["asking", "preparing", "answering", "thinking"].includes(phase);

  /* ---------- boot ---------- */
  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    const s = takePendingSetup();
    if (!s) { router.replace("/interviews/new"); return; }
    setSetup(s);
    setMuted(!s.voice_on); mutedRef.current = !s.voice_on;
    const id = newId();
    planPromise.current = fetchPlan(s.type, s.profile, id);
    planPromise.current.then(({ plan, engine }) => {
      const cfg: SessionConfig = { id, type: s.type, profile: s.profile, answer_mode: s.answer_mode, started_at: new Date().toISOString(), plan, engine };
      configRef.current = cfg; setConfig(cfg); setPlanEngine(engine);
    });
    media.request();
    setPhase(interviewType(s.type).id_check ? "id_check" : "briefing");
  }, [router, media]);

  /* ---------- clocks ---------- */
  React.useEffect(() => {
    const iv = setInterval(() => {
      if (["asking", "preparing", "answering", "thinking"].includes(phaseRef.current)) setElapsed((e) => e + 0.25);
      if (phaseRef.current === "preparing" || phaseRef.current === "answering") {
        const left = Math.max(0, (deadline.current - Date.now()) / 1000);
        setRemaining(left);
        if (left <= 0 && onExpire.current) { const f = onExpire.current; onExpire.current = null; f(); }
      }
    }, 250);
    return () => clearInterval(iv);
  }, []);

  /* ---------- integrity: leaving the window, refresh ---------- */
  React.useEffect(() => {
    const vis = () => {
      if (document.visibilityState === "hidden" && ["preparing", "answering", "asking"].includes(phaseRef.current)) { leftRef.current += 1; setLeftWindow(leftRef.current); }
      if (document.visibilityState === "visible" && leftRef.current > 0) setReturnedWarning(true);
    };
    const unload = (e: BeforeUnloadEvent) => { if (["asking", "preparing", "answering", "thinking", "evaluating"].includes(phaseRef.current)) { e.preventDefault(); e.returnValue = ""; } };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("beforeunload", unload);
    return () => { document.removeEventListener("visibilitychange", vis); window.removeEventListener("beforeunload", unload); tts.current?.cancel(); dictation.current?.stop(); };
  }, []);

  /* ---------- flow ---------- */
  const say = async (text: string) => {
    tts.current?.cancel();
    const h = speak(text, { muted: mutedRef.current });
    tts.current = h;
    await h.done;
  };

  const ask = async (q: Current, preface = "") => {
    currentRef.current = q; setCurrent(q);
    repeatUsed.current = false;
    setLive({ text: "", interim: "" }); setDraft(""); draftRef.current = "";
    setPhase("asking");
    await say(`${preface ? `${preface} ` : ""}${q.text}`);
    if (phaseNow() !== "asking") return;
    const tt = interviewType(configRef.current!.type);
    if (tt.format === "recorded" && tt.prep_seconds > 0) startPrep(tt.prep_seconds);
    else { prepMs.current = 0; startAnswer(); }
  };

  const startPrep = (sec: number) => {
    prepStart.current = Date.now();
    deadline.current = Date.now() + sec * 1000;
    setRemaining(sec);
    onExpire.current = () => { prepMs.current = Date.now() - prepStart.current; startAnswer(); };
    setPhase("preparing");
  };
  const skipPrep = () => { if (phaseRef.current !== "preparing") return; onExpire.current = null; prepMs.current = Date.now() - prepStart.current; startAnswer(); };

  const startAnswer = () => {
    const tt = interviewType(configRef.current!.type);
    finishing.current = false;
    answerStart.current = Date.now();
    deadline.current = Date.now() + tt.answer_seconds * 1000;
    setRemaining(tt.answer_seconds);
    onExpire.current = () => { void finishAnswer(true); };
    if (media.stream) recorder.current.start(media.stream);
    if (configRef.current!.answer_mode === "voice") {
      setSrError(null);
      dictation.current = new Dictation((text, interim) => setLive({ text, interim }), (msg) => setSrError(msg));
      dictation.current.start();
    }
    setPhase("answering");
  };

  const finishAnswer = async (timedOut = false) => {
    if (finishing.current || phaseRef.current !== "answering") return;
    finishing.current = true;
    onExpire.current = null;
    const cfg = configRef.current!;
    const q = currentRef.current!;
    const text = cfg.answer_mode === "voice" ? (dictation.current?.stop() ?? "") : draftRef.current.trim();
    dictation.current = null;
    setPhase("thinking");
    const blob = await recorder.current.stop();
    const index = exchangesRef.current.length;
    const saved = blob ? await putRecording(cfg.id, index, blob) : false;
    const ex: Exchange = {
      index, question_id: q.question_id, category: q.category, question: q.text, is_follow_up: q.is_follow_up, answer: text,
      answer_ms: Date.now() - answerStart.current, prep_ms: prepMs.current, timed_out: timedOut, has_recording: saved,
    };
    const history = exchangesRef.current;
    exchangesRef.current = [...history, ex];
    setExchanges(exchangesRef.current);

    const tt = interviewType(cfg.type);
    if (tt.format === "live") {
      const r = await fetchTurn(cfg.type, cfg.profile, history, ex, followUps.current);
      if (phaseNow() !== "thinking") return;
      if (r.follow_up) {
        followUps.current += 1;
        await ask({ question_id: `${q.question_id}f`, category: q.category, text: r.follow_up, is_follow_up: true });
        return;
      }
    } else {
      await new Promise((res) => setTimeout(res, 700));
      if (phaseNow() !== "thinking") return;
    }
    next();
  };

  const next = () => {
    const cfg = configRef.current!;
    if (planCursor.current >= cfg.plan.length) { void close(); return; }
    const q = cfg.plan[planCursor.current++]!;
    const tt = interviewType(cfg.type);
    const ack = tt.format === "live" && planCursor.current > 1 ? ["Thank you.", "Okay.", "I see. Thank you.", "Right."][planCursor.current % 4] : "";
    void ask({ question_id: q.id, category: q.category, text: q.text, is_follow_up: false }, ack);
  };

  const begin = async () => {
    const { plan } = await planPromise.current!;
    const cfg = configRef.current!;
    planCursor.current = 0;
    if (!plan.length) return;
    const tt = interviewType(cfg.type);
    const first = cfg.plan[planCursor.current++]!;
    await ask({ question_id: first.id, category: first.category, text: first.text, is_follow_up: false }, tt.format === "live" ? OPENING.live(tt, cfg.profile) : "");
  };

  const close = async (early = false) => {
    const cfg = configRef.current!;
    onExpire.current = null;
    dictation.current?.stop(); dictation.current = null;
    await recorder.current.stop();
    setPhase("closing");
    if (!early) await say(CLOSING[interviewType(cfg.type).format]);
    setPhase("evaluating");
    const ex = exchangesRef.current;
    const report = await fetchEvaluation(cfg, ex, leftRef.current);
    saveSession({ config: cfg, exchanges: ex, report, status: early ? "ended_early" : "completed", ended_at: new Date().toISOString() });
    clearPendingSetup();
    media.stop();
    router.replace(`/interviews/${cfg.id}/report`);
  };

  const repeat = async () => {
    const q = currentRef.current;
    if (!q || repeatUsed.current || phaseRef.current !== "answering") return;
    onExpire.current = null;
    dictation.current?.stop(); dictation.current = null;
    await recorder.current.stop();
    setLive({ text: "", interim: "" });
    setPhase("asking");
    await say(`Of course. ${q.text}`);
    repeatUsed.current = true;
    startAnswer();
  };

  const endEarly = () => {
    setEndOpen(false);
    const answered = exchangesRef.current.filter((e) => e.answer.trim()).length;
    // Change phase before cancelling speech so a pending ask() doesn't start the next timer.
    onExpire.current = null;
    setPhase(answered >= 3 ? "closing" : "loading");
    tts.current?.cancel();
    if (answered >= 3) void close(true);
    else { dictation.current?.stop(); void recorder.current.stop(); clearPendingSetup(); media.stop(); router.push("/interviews"); }
  };

  const toggleMute = () => { mutedRef.current = !mutedRef.current; setMuted(mutedRef.current); if (mutedRef.current) window.speechSynthesis?.cancel(); };

  const captureId = () => {
    const v = videoForShot.current ?? document.querySelector<HTMLVideoElement>("[data-id-cam] video");
    if (!v || !v.videoWidth) { setIdShot("skipped"); return; }
    const c = document.createElement("canvas");
    c.width = 480; c.height = Math.round((480 * v.videoHeight) / v.videoWidth);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    setIdShot(c.toDataURL("image/jpeg", 0.7));
  };

  /* ---------- render ---------- */
  if (!setup || !t) return <div className="container-page py-20" />;

  if (phase === "evaluating" || phase === "closing") return <EvaluatingScreen closing={phase === "closing"} engine={planEngine} />;

  if (phase === "id_check") {
    return (
      <div className="container-page flex max-w-3xl flex-col gap-5 py-8">
        <div>
          <p className="text-sm text-muted">{t.name} · Step 1</p>
          <h1 className="text-2xl font-semibold">Identity check</h1>
          <p className="mt-1 text-muted">Hold the photo page of your passport next to your face so both are clearly visible. The real interview starts the same way.</p>
        </div>
        <div data-id-cam>
          <CameraTile stream={media.stream} className="aspect-video rounded-[16px]">
            <div className="pointer-events-none absolute inset-6 grid grid-cols-2 gap-6 sm:inset-10">
              <div className="rounded-[50%] border-2 border-dashed border-white/60" />
              <div className="flex items-center"><div className="aspect-[1.42] w-full rounded-[10px] border-2 border-dashed border-white/60" /></div>
            </div>
            {idShot && idShot !== "skipped" && <img src={idShot} alt="Captured ID check frame" className="absolute bottom-3 right-3 w-36 rounded-[8px] border-2 border-white shadow-lg" />}
          </CameraTile>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted"><IdCard className="size-4" />Practice only: the image is not saved or sent anywhere.</p>
        {media.error && <Banner tone="warning">{media.error} You can continue without the camera.</Banner>}
        <div className="flex flex-wrap justify-end gap-2">
          {!idShot ? <Button size="lg" onClick={captureId}><Camera /> Capture</Button>
            : <><Button variant="secondary" onClick={() => setIdShot(null)}>Retake</Button><Button size="lg" onClick={() => setPhase("briefing")}>Continue <ArrowRight /></Button></>}
        </div>
      </div>
    );
  }

  if (phase === "briefing" || phase === "loading") {
    const ready = !!config;
    return (
      <div className="container-page flex max-w-3xl flex-col items-center gap-6 py-12 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-gradient-to-br from-primary to-ai text-white">{t.format === "live" ? <Mic className="size-7" /> : <Camera className="size-7" />}</span>
        <div>
          <h1 className="text-2xl font-semibold">{t.format === "live" ? `${t.interviewer.name} is ready to start` : "Your interview is ready"}</h1>
          <p className="mx-auto mt-2 max-w-lg text-muted">
            {t.format === "recorded"
              ? `${config?.plan.length ?? "…"} questions. Each question is shown and read aloud, then you have ${t.prep_seconds} seconds to think. Recording starts automatically and you have up to ${t.answer_seconds / 60} minutes to answer. You can finish an answer early.`
              : `About ${config?.plan.length ?? "…"} questions plus follow-ups. The interviewer will speak each question. Start answering when they finish. You can ask them to repeat a question once.`}
          </p>
        </div>
        <ul className="flex flex-wrap justify-center gap-2 text-sm text-muted">
          <li className="rounded-full border border-border px-3 py-1">{setup.answer_mode === "voice" ? "Spoken answers" : "Typed answers"}</li>
          <li className="rounded-full border border-border px-3 py-1">{t.answer_seconds / 60} min per answer</li>
          {config && <li><EngineBadge engine={config.engine} /></li>}
        </ul>
        <Button size="lg" disabled={!ready} loading={!ready} onClick={() => void begin()}>{ready ? "Begin interview" : "Preparing your questions…"}</Button>
      </div>
    );
  }

  const cfg = config!;
  const baseIndex = Math.min(planCursor.current, cfg.plan.length);
  const pct = phase === "preparing" ? remaining / t.prep_seconds : phase === "answering" ? remaining / t.answer_seconds : 1;
  const transcript = `${live.text} ${live.interim}`.trim();
  const answerSecs = phase === "answering" ? Math.round(t.answer_seconds - remaining) : 0;
  const quiet = setup.answer_mode === "voice" && phase === "answering" && answerSecs > 8 && !transcript;

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col bg-surface">
      <div className="border-b border-border bg-bg">
        <div className="container-page flex h-14 items-center gap-3 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
          {phase === "answering" && <span className="flex items-center gap-1.5 font-semibold text-danger"><span className="size-2 animate-pulse rounded-full bg-danger" />REC</span>}
          <span className="tabular-nums text-muted">{mmss(elapsed)}</span>
          <button onClick={toggleMute} className="grid size-9 place-items-center rounded-md hover:bg-surface" aria-label={muted ? "Turn interviewer voice on" : "Mute interviewer voice"}>{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button>
          <Button variant="destructive" size="sm" aria-label="End interview" onClick={() => setEndOpen(true)}><PhoneOff /> <span className="hidden sm:inline">End</span></Button>
        </div>
        <div className="container-page flex gap-1 pb-2" aria-label={`Question ${baseIndex} of ${cfg.plan.length}`}>
          {cfg.plan.map((q, i) => <span key={q.id} className={cn("h-1 flex-1 rounded-full", i < baseIndex - 1 ? "bg-primary" : i === baseIndex - 1 ? "bg-primary/60" : "bg-border")} />)}
        </div>
      </div>

      {returnedWarning && inProgress && (
        <div className="container-page pt-3"><Banner tone="warning" action={<Button size="sm" variant="ghost" onClick={() => setReturnedWarning(false)}>OK</Button>}>You left the interview window {leftWindow} time{leftWindow > 1 ? "s" : ""}. Real platforms can record this. It will appear in your report.</Banner></div>
      )}

      <div className="container-page grid flex-1 gap-5 py-5 lg:grid-cols-[1fr_360px]">
        <section className="flex min-w-0 flex-col gap-4">
          {/* Question */}
          <div className="rounded-[16px] border border-border bg-bg p-4 sm:p-5" aria-live="polite">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {current?.is_follow_up ? "Follow-up question" : `Question ${baseIndex} of ${cfg.plan.length}`}{current && ` · ${CATEGORY_LABEL[current.category]}`}
            </p>
            <p className={cn("mt-1.5 text-lg font-medium leading-snug sm:text-xl", phase === "asking" && "animate-fade-in")}>
              {t.format === "live" && phase === "asking" ? <span className="text-muted">{t.interviewer.name} is speaking…</span> : null}
              {(t.format === "recorded" || phase !== "asking") && current?.text}
            </p>
            {t.format === "live" && phase === "asking" && <p className="mt-1 text-base">{current?.text}</p>}
          </div>

          {/* Stage */}
          <div className="relative overflow-hidden rounded-[16px]">
            {t.format === "live" ? (
              <div className="relative grid aspect-[4/3] place-items-center bg-gradient-to-br sm:aspect-video from-[#16203a] via-[#1d2b52] to-[#2a1f50]">
                <div className="flex flex-col items-center gap-3 text-white">
                  <span className="relative grid size-24 place-items-center sm:size-28">
                    {phase === "asking" && <span className="absolute inset-0 animate-ping rounded-full bg-white/15" />}
                    <span className={cn("relative grid size-full place-items-center rounded-full bg-gradient-to-br from-ai to-primary text-2xl font-semibold ring-4 transition", phase === "asking" ? "ring-white/60" : "ring-white/10")}>
                      {t.interviewer.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2)}
                    </span>
                  </span>
                  <span className="text-center"><span className="block font-medium">{t.interviewer.name}</span><span className="text-xs text-white/60">{t.interviewer.role} · AI interviewer</span></span>
                  {phase === "thinking" && <span className="flex items-center gap-2 text-sm text-white/70"><Loader2 className="size-4 animate-spin" />Making notes…</span>}
                </div>
                <CameraTile stream={media.stream} className="absolute right-3 top-3 aspect-video w-24 rounded-[10px] border border-white/20 sm:bottom-3 sm:top-auto sm:w-48" />
              </div>
            ) : (
              <CameraTile stream={media.stream} className="aspect-video">
                {phase === "preparing" && <div className="absolute inset-0 grid place-items-center bg-black/45 text-white"><div className="text-center"><p className="text-sm uppercase tracking-wider text-white/70">Thinking time</p><p className="text-6xl font-semibold tabular-nums" role="timer">{Math.ceil(remaining)}</p><p className="mt-1 text-sm text-white/70">Recording starts automatically</p></div></div>}
                {phase === "thinking" && <div className="absolute inset-0 grid place-items-center bg-black/45 text-white"><span className="flex items-center gap-2"><Loader2 className="size-5 animate-spin" />Saving your answer…</span></div>}
              </CameraTile>
            )}
            {phase === "answering" && <TimerRing pct={pct} label={mmss(Math.ceil(remaining))} danger={phase === "answering" && remaining < 15} className="absolute left-3 top-3" />}
            {phase === "answering" && setup.answer_mode === "voice" && <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-white"><Mic className="size-4" /><LevelMeter level={level} /></div>}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {phase === "preparing" && <Button size="lg" onClick={skipPrep}>Start answering now</Button>}
            {phase === "answering" && <Button size="lg" onClick={() => void finishAnswer(false)}><Square className="fill-current" /> Finish answer</Button>}
            {phase === "answering" && t.format === "live" && !repeatUsed.current && answerSecs < 20 && <Button variant="secondary" onClick={() => void repeat()}><Repeat /> Ask to repeat</Button>}
            {phase === "asking" && <span className="flex items-center gap-2 text-sm text-muted"><Volume2 className="size-4" />{t.format === "live" ? "Listen to the question…" : "Read the question…"}</span>}
            {phase === "answering" && <span className="ml-auto text-sm text-muted">{t.answer_seconds / 60} min limit · the answer stops at 0:00</span>}
          </div>
          {quiet && <Banner tone="warning">We can't hear any speech yet. Check your microphone, or speak a little louder.</Banner>}
          {srError && <Banner tone="danger">{srError}</Banner>}
        </section>

        {/* Answer panel */}
        <aside className="flex min-h-64 flex-col rounded-[16px] border border-border bg-bg">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 text-sm font-medium">
            <span className="flex items-center gap-2">{setup.answer_mode === "voice" ? <><Mic className="size-4" />Your answer (live transcript)</> : <><Keyboard className="size-4" />Your answer</>}</span>
            {phase === "answering" && <span className="text-xs tabular-nums text-muted">{words(setup.answer_mode === "voice" ? transcript : draft)} words</span>}
          </div>
          <div className="flex flex-1 flex-col p-4">
            {setup.answer_mode === "text" ? (
              <Textarea
                aria-label="Type your answer"
                value={draft}
                disabled={phase !== "answering"}
                autoFocus
                onChange={(e) => { setDraft(e.target.value); draftRef.current = e.target.value; }}
                onPaste={(e) => { e.preventDefault(); toast({ title: "Pasting is disabled. Answer in your own words, as in the real interview." }); }}
                placeholder={phase === "answering" ? "Type your answer as you would say it…" : phase === "preparing" ? "You can start typing when the thinking time ends." : ""}
                className="min-h-56 flex-1 resize-none"
              />
            ) : (
              <p className="flex-1 whitespace-pre-wrap text-sm leading-relaxed">
                {live.text}{live.interim && <span className="text-muted"> {live.interim}</span>}
                {!transcript && <span className="text-muted">{phase === "answering" ? "Start speaking. Your words will appear here." : "Your words will appear here while you answer."}</span>}
              </p>
            )}
          </div>
          <div className="border-t border-border px-4 py-3 text-xs text-muted">
            {t.format === "recorded" ? "Look at the camera, not the screen. Answer directly first, then add one specific detail." : "Answer the question asked. If you don't know something, say so honestly rather than guessing."}
          </div>
        </aside>
      </div>

      <Dialog open={endOpen} onOpenChange={setEndOpen}>
        <DialogContent title="End the interview now?" description={exchanges.filter((e) => e.answer.trim()).length >= 3 ? "You'll get a report on the answers you've given so far. In a real interview you can't stop and restart." : "Answer at least 3 questions to get a report. If you leave now, nothing is saved."}>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setEndOpen(false)}>Keep going</Button>
            <Button variant="destructive" className="flex-1" onClick={endEarly}>{exchanges.filter((e) => e.answer.trim()).length >= 3 ? "End and get report" : "Leave"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TimerRing({ pct, label, danger, className }: { pct: number; label: string; danger?: boolean; className?: string }) {
  const c = 2 * Math.PI * 22;
  return (
    <div className={cn("relative grid size-16 place-items-center rounded-full bg-black/55 text-white", className)} role="timer" aria-label={`${label} remaining`}>
      <svg viewBox="0 0 50 50" className="absolute inset-0 -rotate-90"><circle cx="25" cy="25" r="22" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" /><circle cx="25" cy="25" r="22" fill="none" stroke={danger ? "#f97066" : "white"} strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct)))} className="transition-[stroke-dashoffset] duration-200" /></svg>
      <span className={cn("text-sm font-semibold tabular-nums", danger && "text-[#f97066]")}>{label}</span>
    </div>
  );
}

function EvaluatingScreen({ closing, engine }: { closing: boolean; engine: Engine }) {
  const steps = ["Checking answers against your application", "Looking for red flags and contradictions", "Scoring each criterion", "Writing stronger model answers", "Building your prep plan"];
  const [i, setI] = React.useState(0);
  React.useEffect(() => { if (closing) return; const iv = setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), engine === "claude" ? 4500 : 700); return () => clearInterval(iv); }, [closing, engine, steps.length]);
  return (
    <div className="container-page flex flex-col items-center gap-5 py-24 text-center" aria-live="polite">
      <Loader2 className="size-10 animate-spin text-ai" />
      <p className="text-xl font-semibold">{closing ? "Interview complete" : "Preparing your report"}</p>
      {!closing && <ul className="flex flex-col gap-1.5 text-sm text-muted">{steps.map((s, k) => <li key={s} className={cn("transition-opacity", k <= i ? "text-text" : "opacity-40")}>{k < i ? "✓" : k === i ? "…" : "·"} {s}</li>)}</ul>}
      {!closing && engine === "claude" && <p className="text-xs text-muted">This usually takes 20–60 seconds. Please keep this page open.</p>}
      {closing && <p className="flex items-center gap-2 text-sm text-muted"><AlertTriangle className="size-4" />Please keep this page open.</p>}
    </div>
  );
}
