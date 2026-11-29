"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, Keyboard, Mic, RefreshCw, Volume2, AlertTriangle, GraduationCap, BookOpen,
  Wand2, Info,
} from "lucide-react";
import { Banner, Button, Card, Checkbox, Field, Input, NativeSelect, Segmented, Switch, Textarea, cn } from "@repo/ui";
import { FlagGate, SignInGate } from "@/components/domain";
import { CameraTile, EngineBadge, LevelMeter, TypeIcon } from "@/components/interview/ui";
import { PracticeTip } from "@/components/interview/practice-tip";
import { INTERVIEW_TYPES } from "@/lib/interview/destinations/gb";
import { interviewType } from "@/lib/interview/engine";
import { DEMO_PROFILE_PG, DEMO_PROFILE_UG, EMPTY_PROFILE } from "@/lib/interview/demo";
import { loadProfile, saveProfile, setPendingSetup } from "@/lib/interview/storage";
import { fetchEngineStatus } from "@/lib/interview/client";
import { speak, speechRecognitionSupported, useAudioLevel, useUserMedia } from "@/lib/interview/media";
import type { AnswerMode, ApplicationProfile, Engine, InterviewTypeCode, StudyLevel } from "@/lib/interview/types";
import { useStore } from "@/lib/store";

export function Setup() {
  return <SignInGate reason="start a mock interview"><FlagGate flag="phase3.interview" title="AI mock interview"><Wizard /></FlagGate></SignInGate>;
}

const STEPS = ["Interview", "Your application", "Camera & mic", "Rules"] as const;

function Wizard() {
  const sp = useSearchParams();
  const router = useRouter();
  const { user } = useStore();
  const initialType = (INTERVIEW_TYPES.some((t) => t.code === sp.get("type")) ? sp.get("type") : "uk_pre_cas_recorded") as InterviewTypeCode;
  const [step, setStep] = React.useState(0);
  const [type, setType] = React.useState<InterviewTypeCode>(initialType);
  const [profile, setProfile] = React.useState<ApplicationProfile>(EMPTY_PROFILE);
  const [mode, setMode] = React.useState<AnswerMode>("voice");
  const [voiceOn, setVoiceOn] = React.useState(true);
  const [agreed, setAgreed] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [engine, setEngine] = React.useState<{ engine: Engine; model: string | null } | null>(null);
  const top = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const saved = loadProfile();
    if (saved) setProfile({ ...EMPTY_PROFILE, ...saved });
    else if (user) setProfile({ ...EMPTY_PROFILE, full_name: `${user.first_name} ${user.last_name}`, home_country: user.country.name, level: user.preferences.degree_level === "undergraduate" ? "undergraduate" : "postgraduate" });
    fetchEngineStatus().then(setEngine);
  }, [user]);

  const t = interviewType(type);
  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const validate = () => {
    const e: Record<string, string> = {};
    const need: [keyof ApplicationProfile, string][] = [["full_name", "Enter your name"], ["home_country", "Enter your home country"], ["university", "Enter the university"], ["course", "Enter the course title"], ["city", "Enter the city you'll study in"], ["previous_qualification", "Enter your latest qualification"], ["sponsor_relation", "Who is paying? e.g. father, myself"]];
    for (const [k, msg] of need) if (!String(profile[k] ?? "").trim()) e[k] = msg;
    if (!profile.tuition_minor) e.tuition_minor = "Enter your first-year tuition fee. Interviewers always ask about it.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const start = () => {
    saveProfile(profile);
    setPendingSetup({ type, profile, answer_mode: mode, voice_on: voiceOn });
    router.push("/interviews/session");
  };

  return (
    <div ref={top} className="container-page max-w-4xl scroll-mt-20 py-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Mock interview setup</p>
          <h1 className="text-2xl font-semibold sm:text-3xl">{["Which interview are you preparing for?", "Tell us what's in your application", "Check your camera and microphone", "Before you start"][step]}</h1>
        </div>
        {engine && <EngineBadge engine={engine.engine} />}
      </div>
      <ol className="mb-8 grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-col gap-1.5">
            <span className={cn("h-1.5 rounded-full", i < step ? "bg-primary" : i === step ? "bg-primary/60" : "bg-border")} />
            <span className={cn("hidden text-xs font-medium sm:block", i === step ? "text-text" : "text-muted")} aria-current={i === step ? "step" : undefined}>{i + 1}. {s}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <StepType type={type} setType={setType} level={profile.level} setLevel={(level) => setProfile({ ...profile, level })} onNext={() => go(1)} />
      )}
      {step === 1 && (
        <StepApplication profile={profile} setProfile={setProfile} errors={errors}
          onBack={() => go(0)} onNext={() => { if (validate()) { saveProfile(profile); go(2); } else top.current?.scrollIntoView({ behavior: "smooth" }); }} />
      )}
      {step === 2 && <StepDevices mode={mode} setMode={setMode} voiceOn={voiceOn} setVoiceOn={setVoiceOn} onBack={() => go(1)} onNext={() => go(3)} />}
      {step === 3 && (
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><TypeIcon t={t} className="size-6" /></span>
            <div className="flex-1">
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-muted">{profile.course} · {profile.university} · {profile.level === "postgraduate" ? "Master's" : "Bachelor's"} · {mode === "voice" ? "Spoken answers" : "Typed answers"}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => go(0)}>Change</Button>
          </Card>
          <section>
            <h2 className="mb-3 font-semibold">The rules (the same as the real interview)</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {[
                t.id_check ? "You'll show your passport (or any photo ID) to the camera first." : "No ID check in the warm-up.",
                t.format === "recorded" ? `Each question appears on screen and is read aloud. You get ${t.prep_seconds} seconds to think, then recording starts automatically.` : "The interviewer speaks each question. Start answering when they finish. You can ask them to repeat it once.",
                `You have up to ${Math.round(t.answer_seconds / 60 * 10) / 10} minutes per answer. The recording stops at the limit.`,
                t.format === "recorded" ? "There are no retakes and you can't go back to a question." : `The interviewer may ask up to ${t.max_follow_ups} follow-up questions when an answer is vague or doesn't match your application.`,
                "Don't use notes, scripts, websites or help from anyone else. Real assessors are trained to notice.",
                "Look at the camera, sit in a quiet, well-lit room and keep this tab open. Leaving the window is noted in your report.",
              ].map((r) => <li key={r} className="flex gap-3 rounded-[12px] border border-border p-4 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{r}</li>)}
            </ul>
          </section>
          <PracticeTip />
          <Banner tone="info" title="Your privacy">Your video is recorded on this device only so you can replay it. Only the text of your answers is sent for AI feedback. You can delete everything from your reports.</Banner>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
            I understand the rules, and that the score is practice feedback, not a prediction of my real interview.
          </label>
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => go(2)}><ArrowLeft /> Back</Button>
            <Button size="lg" disabled={!agreed} onClick={start}>Start interview <ArrowRight /></Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- step 1: type ---------------- */
function StepType({ type, setType, level, setLevel, onNext }: { type: InterviewTypeCode; setType: (t: InterviewTypeCode) => void; level: StudyLevel; setLevel: (l: StudyLevel) => void; onNext: () => void }) {
  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="mb-3 font-semibold">Level of study</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["undergraduate", "Bachelor's degree", "Applying for an undergraduate course (BSc, BA, BEng, LLB…)", BookOpen], ["postgraduate", "Master's degree", "Applying for a postgraduate course (MSc, MA, MBA, LLM…)", GraduationCap]] as const).map(([v, l, d, I]) => (
            <button key={v} type="button" onClick={() => setLevel(v)} aria-pressed={level === v}
              className={cn("flex items-start gap-3 rounded-[14px] border p-4 text-left transition-colors", level === v ? "border-primary bg-primary-soft/50 ring-1 ring-primary" : "border-border hover:bg-surface")}>
              <I className={cn("mt-0.5 size-5 shrink-0", level === v ? "text-primary" : "text-muted")} />
              <span><span className="block font-semibold">{l}</span><span className="text-sm text-muted">{d}</span></span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-3 font-semibold">Interview format</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {INTERVIEW_TYPES.map((t) => (
            <button key={t.code} type="button" onClick={() => setType(t.code)} aria-pressed={type === t.code}
              className={cn("flex flex-col gap-2 rounded-[14px] border p-5 text-left transition-colors", type === t.code ? "border-primary bg-primary-soft/50 ring-1 ring-primary" : "border-border hover:bg-surface")}>
              <span className="flex items-center gap-2">
                <TypeIcon t={t} className={cn("size-5", type === t.code ? "text-primary" : "text-muted")} />
                <span className="font-semibold">{t.name}</span>
                {t.code === "uk_pre_cas_recorded" && <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-fg">Most common</span>}
              </span>
              <span className="text-xs text-muted">{t.run_by} · {t.minutes}</span>
              <span className="text-sm text-muted">{t.explain}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-start gap-2 text-sm text-muted"><Info className="mt-0.5 size-4 shrink-0" />Not sure? Your university's email inviting you to interview says whether it's recorded or live. Most Pre-CAS interviews are recorded.</p>
      </section>
      <div className="flex justify-end"><Button size="lg" onClick={onNext}>Continue <ArrowRight /></Button></div>
    </div>
  );
}

/* ---------------- step 2: application ---------------- */
function StepApplication({ profile: p, setProfile, errors, onBack, onNext }: { profile: ApplicationProfile; setProfile: (p: ApplicationProfile) => void; errors: Record<string, string>; onBack: () => void; onNext: () => void }) {
  const set = <K extends keyof ApplicationProfile>(k: K, v: ApplicationProfile[K]) => setProfile({ ...p, [k]: v });
  const text = (k: keyof ApplicationProfile, label: string, opts: { hint?: string; placeholder?: string; className?: string } = {}) => (
    <Field id={`f-${k}`} label={label} hint={opts.hint} error={errors[k]} className={opts.className}>
      <Input value={String(p[k] ?? "")} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );
  const pounds = (k: "tuition_minor" | "deposit_paid_minor" | "scholarship_minor", label: string, hint?: string) => (
    <Field id={`f-${k}`} label={label} hint={hint} error={errors[k]}>
      <Input inputMode="numeric" placeholder="£" value={p[k] == null ? "" : String(p[k]! / 100)}
        onChange={(e) => { const n = Number(e.target.value.replace(/[^\d.]/g, "")); set(k, e.target.value.trim() === "" || !Number.isFinite(n) ? null : Math.round(n * 100)); }} />
    </Field>
  );
  const fillExample = () => setProfile(p.level === "undergraduate" ? DEMO_PROFILE_UG : DEMO_PROFILE_PG);
  const ug = p.level === "undergraduate";
  return (
    <div className="flex flex-col gap-8">
      <Banner tone="info" title="Why we ask" action={<Button size="sm" variant="secondary" onClick={fillExample}><Wand2 /> Fill with example</Button>}>
        Real interviewers have your application in front of them and check that your answers match it. Use the same figures and names as your offer letter, CAS request and bank documents.
      </Banner>
      {Object.keys(errors).length > 0 && <Banner tone="danger">Please fill in the highlighted fields.</Banner>}

      <FormSection title="About you">
        {text("full_name", "Full name")}
        <div className="grid gap-4 sm:grid-cols-2">{text("home_country", "Home country", { placeholder: "e.g. Nepal" })}{text("home_city", "Home city")}</div>
      </FormSection>

      <FormSection title="Your course">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("university", "University", { placeholder: "As on your offer letter" })}
          {text("course", "Course title", { placeholder: ug ? "e.g. BSc (Hons) Business Management" : "e.g. MSc Data Science" })}
          {text("city", "City you'll study in", { placeholder: "e.g. Manchester" })}
          {text("intake", "Start date", { placeholder: "e.g. September 2027" })}
          {text("course_length", "Course length", { placeholder: ug ? "e.g. 3 years" : "e.g. 12 months" })}
        </div>
        <Field id="f-modules" label="Modules (optional, but recommended)" hint="One per line, from the course page. The interviewer checks whether you can name them.">
          <Textarea rows={4} value={p.modules.join("\n")} onChange={(e) => set("modules", e.target.value.split("\n").map((m) => m.trim()).filter(Boolean).slice(0, 20))} />
        </Field>
      </FormSection>

      <FormSection title="Money">
        <div className="grid gap-4 sm:grid-cols-3">
          {pounds("tuition_minor", "First-year tuition (£)", "International fee on your offer")}
          {pounds("deposit_paid_minor", "Deposit paid (£)")}
          {pounds("scholarship_minor", "Scholarship (£)")}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="f-funding" label="Funding source">
            <NativeSelect value={p.funding_source} onChange={(e) => set("funding_source", e.target.value as ApplicationProfile["funding_source"])}>
              <option value="family">Family</option><option value="self">My own savings</option><option value="loan">Education loan</option><option value="scholarship">Full scholarship</option><option value="mixed">A mix of these</option>
            </NativeSelect>
          </Field>
          {text("sponsor_relation", "Sponsor", { placeholder: "e.g. father, myself" })}
          {text("sponsor_occupation", "Sponsor's job", { placeholder: "e.g. runs a hardware shop" })}
        </div>
        {text("accommodation_plan", "Accommodation plan", { placeholder: "e.g. University halls, en-suite, 10 min walk" })}
      </FormSection>

      <FormSection title="Your background">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("previous_qualification", ug ? "School-leaving qualification" : "Bachelor's degree", { placeholder: ug ? "e.g. A-levels, +2 Science, WASSCE" : "e.g. BSc CSIT" })}
          {text("previous_institution", ug ? "School / college" : "University")}
          {text("previous_grade", "Result", { placeholder: "e.g. 72%, 3.4 GPA, AAB" })}
          <Field id="f-year" label="Year completed"><Input inputMode="numeric" value={p.completed_year ?? ""} onChange={(e) => { const n = parseInt(e.target.value, 10); set("completed_year", Number.isFinite(n) ? n : null); }} /></Field>
        </div>
        {text("english_test", "English test and score", { placeholder: "e.g. IELTS Academic 6.5" })}
        {!ug && text("work_experience", "Work experience", { placeholder: "Role, employer, since when" })}
        {text("gap_explanation", "What you've done since your last qualification", { hint: "Leave blank if you're finishing it now." })}
      </FormSection>

      <FormSection title="Plans and history">
        {text("career_goal", "Career goal after the course", { placeholder: "e.g. data analyst at a bank in Nepal" })}
        {text("other_universities", "Other universities you considered")}
        <div className="grid gap-3 sm:grid-cols-3">
          <ToggleRow label="Previous visa refusal" checked={p.previous_refusals} onChange={(v) => set("previous_refusals", v)} />
          <ToggleRow label="Family living in the UK" checked={p.family_in_uk} onChange={(v) => set("family_in_uk", v)} />
          <ToggleRow label="Plan to bring a partner or children" checked={p.plans_dependants} onChange={(v) => set("plans_dependants", v)} />
        </div>
        {p.previous_refusals && text("refusal_details", "Refusal details", { placeholder: "Country, year, reason given" })}
      </FormSection>

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
        <Button size="lg" onClick={onNext}>Continue <ArrowRight /></Button>
      </div>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-[16px] border border-border p-4 sm:p-6">
      <legend className="px-1 text-base font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}
function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex min-h-11 items-center justify-between gap-3 rounded-[10px] border border-border px-3 text-sm">{label}<Switch checked={checked} onCheckedChange={onChange} /></label>;
}

/* ---------------- step 3: devices ---------------- */
function StepDevices({ mode, setMode, voiceOn, setVoiceOn, onBack, onNext }: { mode: AnswerMode; setMode: (m: AnswerMode) => void; voiceOn: boolean; setVoiceOn: (v: boolean) => void; onBack: () => void; onNext: () => void }) {
  const media = useUserMedia();
  const level = useAudioLevel(media.stream);
  const [sr, setSr] = React.useState<boolean | null>(null);
  const [heard, setHeard] = React.useState(false);
  const { request, stop } = media;
  React.useEffect(() => { setSr(speechRecognitionSupported()); request(); return () => stop(); }, [request, stop]);
  React.useEffect(() => { if (level > 0.15) setHeard(true); }, [level]);
  React.useEffect(() => { if (sr === false) setMode("text"); }, [sr, setMode]);
  const camOk = media.status === "ready";
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        <CameraTile stream={media.stream} className="aspect-video rounded-[16px]">
          {camOk && <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-white"><Mic className="size-4" /><LevelMeter level={level} /></div>}
          {media.status === "requesting" && <p className="absolute inset-0 grid place-items-center text-sm text-white/80">Allow camera and microphone access…</p>}
        </CameraTile>
        <ul className="flex flex-col gap-3 text-sm">
          <Check2 ok={camOk} label="Camera" detail={camOk ? "Working. Sit centred, with light in front of you." : media.error ?? "Waiting for permission"} />
          <Check2 ok={camOk && heard} warn={camOk && !heard} label="Microphone" detail={heard ? "We can hear you." : "Say something to test it."} />
          <Check2 ok={!!sr} warn={sr === false} label="Speech to text" detail={sr ? "Supported. Your spoken answers will be transcribed." : "Not supported in this browser. Use Chrome or Edge to answer by voice, or type your answers."} />
          <li className="flex items-center justify-between gap-3 rounded-[12px] border border-border p-3">
            <span className="flex items-center gap-2"><Volume2 className="size-4 text-muted" />Interviewer voice</span>
            <span className="flex items-center gap-2"><Button size="sm" variant="secondary" onClick={() => speak("Hello. Can you hear me clearly? Please adjust your volume if needed.")}>Test</Button><Switch checked={voiceOn} onCheckedChange={setVoiceOn} aria-label="Read questions aloud" /></span>
          </li>
          {!camOk && media.status !== "requesting" && <Button variant="secondary" size="sm" onClick={media.request}><RefreshCw /> Try again</Button>}
        </ul>
      </div>
      <section>
        <h2 className="mb-2 font-semibold">How will you answer?</h2>
        <Segmented label="Answer mode" value={mode} onChange={setMode}
          options={[{ value: "voice", label: <span className="inline-flex items-center gap-1.5"><Mic className="size-4" />Speak (like the real one)</span> }, { value: "text", label: <span className="inline-flex items-center gap-1.5"><Keyboard className="size-4" />Type</span> }]} />
        {mode === "voice" && !sr && <p className="mt-2 flex items-center gap-1.5 text-sm text-warning"><AlertTriangle className="size-4" />Speaking needs Chrome or Edge. Switch browser or choose Type.</p>}
        {mode === "text" && <p className="mt-2 text-sm text-muted">Typing is good for learning the content. The real interview is spoken, so switch to Speak once you're comfortable.</p>}
      </section>
      {!camOk && <Banner tone="warning">The real interview needs a working camera. You can still practise without one: your answers just won't be recorded on video.</Banner>}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
        <Button size="lg" disabled={mode === "voice" && !sr} onClick={onNext}>Continue <ArrowRight /></Button>
      </div>
    </div>
  );
}

function Check2({ ok, warn, label, detail }: { ok: boolean; warn?: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 rounded-[12px] border border-border p-3">
      {ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" /> : warn ? <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" /> : <Camera className="mt-0.5 size-5 shrink-0 text-muted" />}
      <span><span className="block font-medium">{label}</span><span className="text-muted">{detail}</span></span>
    </li>
  );
}
