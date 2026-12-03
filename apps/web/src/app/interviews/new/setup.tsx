"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, Mic, RefreshCw, Volume2, AlertTriangle, Wallet, ShieldCheck } from "lucide-react";
import { Banner, Button, Card, Checkbox, Field, Input, NativeSelect, Segmented, Switch, Textarea, cn, Skeleton, SkeletonText, SkeletonList, LoadingRegion, PageHeader } from "@repo/ui";
import { SignInGate } from "@/components/domain";
import { CameraTile, LevelMeter, TypeIcon } from "@/components/interview/ui";
import { createSession, getTemplates, getUniversities, requestUniversity } from "@/lib/interview/client";
import { FIELD_MAP, MONTHS, emptyForm, fromApi, listProfiles, profileLabel, saveProfile, type ApiProfile, type FundingSource, type ProfileForm } from "@/lib/application-profiles";
import { ApiError } from "@/lib/api";
import { INDEPENDENCE } from "@/lib/legal";
import { recordingSupported, speak, useAudioLevel, useUserMedia } from "@/lib/interview/media";
import { STYLE_LABEL, TYPE_NAME, type Mode, type Template, type University } from "@/lib/interview/types";

export function Setup() {
  return <SignInGate reason="start a mock interview"><Wizard /></SignInGate>;
}

const STEPS = ["University & interview", "Your application", "Camera & mic", "Rules"] as const;

function Wizard() {
  const sp = useSearchParams();
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [templates, setTemplates] = React.useState<Template[] | null>(null);
  const [universities, setUniversities] = React.useState<University[] | null>(null);
  /** The student's university (public id), "other" when it isn't listed, or null before choosing. */
  const [uni, setUni] = React.useState<string | null>(null);
  const [meta, setMeta] = React.useState<{ credits: { demo: number; interview: number }; retention_days: number; free_demo_used: boolean } | null>(null);
  const [templateId, setTemplateId] = React.useState<string | null>(null);
  const [profiles, setProfiles] = React.useState<ApiProfile[]>([]);
  const [profile, setProfile] = React.useState<ProfileForm>(emptyForm);
  const [loadErr, setLoadErr] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [voiceOn, setVoiceOn] = React.useState(true);
  const [mode, setMode] = React.useState<Mode>("real_conditions");
  const [agreed, setAgreed] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [startErr, setStartErr] = React.useState<ApiError | null>(null);
  const top = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    Promise.all([getUniversities(), listProfiles()])
      .then(([us, ps]) => {
        setUniversities(us);
        setProfiles(ps);
        if (ps[0]) {
          setProfile(fromApi(ps[0]));
          const listed = ps[0].university?.id;
          if (listed && us.some((u) => u.id === listed)) setUni(listed);
        }
      })
      .catch((e: ApiError) => setLoadErr(e.message));
  }, []);

  // The chosen university's published patterns, then general interviews (docs/spec/15).
  React.useEffect(() => {
    if (!uni) { setTemplates(null); return; }
    setTemplates(null);
    getTemplates(uni === "other" ? null : uni)
      .then((t) => {
        setTemplates(t.data);
        setMeta({ credits: t.credits, retention_days: t.retention_days, free_demo_used: t.free_demo_used });
        const wanted = sp.get("template");
        const pick = t.data.find((x) => x.key === wanted || x.public_id === wanted) ?? t.data.find((x) => x.university_id && x.can_start)
          ?? t.data.find((x) => x.can_start) ?? t.data[0];
        setTemplateId(pick?.public_id ?? null);
      })
      .catch((e: ApiError) => setLoadErr(e.message));
  }, [uni, sp]);

  const chooseUniversity = (id: string | null) => {
    setUni(id);
    const u = universities?.find((x) => x.id === id);
    setProfile((p) => (u ? { ...p, university_ref: u.id, university: u.name } : { ...p, university_ref: null }));
  };

  const t = templates?.find((x) => x.public_id === templateId) ?? null;
  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const validate = () => {
    const e: Record<string, string> = {};
    const need: [keyof ProfileForm, string][] = [["university", "Enter the university"], ["course", "Enter the course title"], ["city", "Enter the city you'll study in"],
      ["previous_qualification", "Enter your latest qualification"], ["previous_institution", "Enter where you studied"], ["career_goal", "Interviewers always ask about your plans after the course"]];
    for (const [k, msg] of need) if (!String(profile[k] ?? "").trim()) e[k] = msg;
    if (["family", "mixed"].includes(profile.funding_source) && !profile.sponsor_relation.trim()) e.sponsor_relation = "Who is paying? e.g. father, mother";
    if (!profile.tuition_minor) e.tuition_minor = "Enter your first-year tuition fee. Interviewers always ask about it.";
    if (!profile.completed_year) e.completed_year = "Enter the year you finished";
    if (!profile.intake_month || !profile.intake_year) e.intake_month = "Choose your start date";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  /** Save to the database before moving on, so nothing the student typed is lost. */
  const saveAndContinue = async () => {
    if (!validate()) { top.current?.scrollIntoView({ behavior: "smooth" }); return; }
    setSaving(true);
    setSaveErr(null);
    try {
      const saved = await saveProfile(profile);
      setProfile(fromApi(saved));
      setProfiles((ps) => [saved, ...ps.filter((p) => p.id !== saved.id)]);
      go(2);
    } catch (x) {
      const err = x as ApiError;
      if (err.code === "validation_failed") {
        setErrors(Object.fromEntries(Object.entries(err.fieldErrors()).map(([k, v]) => [FIELD_MAP[k] ?? k, v])));
        setSaveErr("Please check the highlighted fields.");
      } else setSaveErr(err.message);
      top.current?.scrollIntoView({ behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  const start = async () => {
    if (!t || !profile.id) return;
    setStarting(true);
    setStartErr(null);
    try {
      const s = await createSession({ template: t.public_id, application_profile_id: profile.id, mode, recording_consent: agreed });
      try { sessionStorage.setItem(`ir-voice:${s.id}`, voiceOn ? "1" : "0"); } catch { /* ignore */ }
      router.push(`/interviews/${s.id}/room`);
    } catch (x) {
      setStartErr(x as ApiError);
      setStarting(false);
    }
  };

  if (loadErr) return <div className="container-page max-w-3xl py-10"><Banner tone="danger" title="We couldn't load interview options">{loadErr}</Banner></div>;
  if (!universities) return <div className="container-page flex max-w-3xl flex-col gap-6 py-6 sm:py-10"><LoadingRegion label="Loading the interview setup"><div className="flex flex-col gap-6"><Skeleton className="h-2 w-full rounded-full" /><Skeleton className="h-9 w-72 max-w-full" /><SkeletonText lines={2} /><div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-28 rounded-[16px]" /><Skeleton className="h-28 rounded-[16px]" /></div></div></LoadingRegion></div>;

  return (
    <div ref={top} className="container-page max-w-4xl scroll-mt-20 py-6 sm:py-8">
      <PageHeader className="mb-8" meta={<>Step {step + 1} of {STEPS.length} · {STEPS[step]}</>}
        title={["Which university, and which interview?", "Tell us what's in your application", "Check your camera and microphone", "Before you start"][step]}>
        <ol className="flex items-center gap-2" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2 last:flex-none" aria-current={i === step ? "step" : undefined}>
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums transition-colors duration-200",
                i < step ? "bg-primary text-primary-fg" : i === step ? "bg-[#0e1736] text-highlight ring-4 ring-primary-soft" : "border border-border bg-bg text-muted")}>
                {i < step ? <Check className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn("hidden whitespace-nowrap text-sm md:block", i === step ? "font-medium text-text" : "text-muted")}>{s}</span>
              {i < STEPS.length - 1 && <span className={cn("h-0.5 min-w-4 flex-1 rounded-full transition-colors duration-300", i < step ? "bg-primary" : "bg-border")} />}
            </li>
          ))}
        </ol>
      </PageHeader>

      {step === 0 && (
        <div className="flex flex-col gap-8">
          <StepUniversity universities={universities} value={uni} onChange={chooseUniversity} />
          {uni && (!templates || !meta
            ? <SkeletonList rows={3} label="Loading interviews" />
            : <StepTemplate templates={templates} meta={meta} value={templateId} onChange={setTemplateId} onNext={() => go(1)} />)}
        </div>
      )}
      {step === 1 && (
        <StepApplication profiles={profiles} profile={profile} setProfile={setProfile} errors={errors} saving={saving} notice={saveErr}
          onBack={() => go(0)} onNext={saveAndContinue} />
      )}
      {step === 2 && <StepDevices voiceOn={voiceOn} setVoiceOn={setVoiceOn} onBack={() => go(1)} onNext={() => go(3)} />}
      {step === 3 && t && meta && (
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><TypeIcon format={t.format} type={t.interview_type} className="size-6" /></span>
            <div className="flex-1">
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-muted">{profile.course} · {profile.university} · {profile.level === "postgraduate" ? "Master's" : "Bachelor's"}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => go(0)}>Change</Button>
          </Card>
          <section>
            <h2 className="mb-4 text-xl font-semibold">The rules (the same as the real interview)</h2>
            <ul className="flex flex-col gap-3">
              {[
                t.id_check ? "You'll show your passport (or any photo ID) to the camera first. That image is never recorded or uploaded." : "There's no ID check in this interview.",
                t.format === "recorded" ? `Each question appears on screen and is read aloud. You get ${t.prep_seconds} seconds to think, then recording starts automatically.` : "The interviewer speaks each question. Start answering when they finish. They may ask a follow-up if an answer is vague or doesn't match your application.",
                `You have up to ${Math.round((t.answer_seconds / 60) * 10) / 10} minutes per answer. Recording stops at the limit.`,
                "Don't use notes, scripts, websites or help from anyone else. Real assessors are trained to notice.",
                "Sit in a quiet, well-lit room and keep this tab open. Leaving the window during an answer is noted in your report.",
              ].map((r) => <li key={r} className="flex gap-3 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{r}</li>)}
            </ul>
          </section>
          <section>
            <h2 className="mb-3 text-xl font-semibold">Mode</h2>
            <Segmented label="Interview mode" value={mode} onChange={setMode}
              options={[{ value: "real_conditions", label: "Real conditions" }, { value: "practice", label: "Practice (re-record up to 2 times)" }]} />
            <p className="mt-2 text-sm text-muted">{mode === "real_conditions" ? "One attempt per question, no going back, like the real interview." : "Review each answer and record it again if you want. Your report says practice mode was used."}</p>
          </section>
          <Card className="flex flex-col gap-3 p-6">
            <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-primary" />Your recordings</p>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
              <li>Each answer is recorded (video and sound, or sound only without a camera) and stored privately for you to replay.</li>
              <li>We turn the sound into text with a speech-to-text service, then our AI assesses the text of each answer. Video is never sent to any AI model, and nothing is judged on your accent or appearance.</li>
              <li>Only you can see your recordings. Our team can see them only if you ask us to review this interview.</li>
              <li>Recordings are deleted automatically after {meta.retention_days} days. You can delete them earlier at any time from your report. Your transcripts and feedback are kept until you delete them.</li>
            </ul>
            <label className="flex items-start gap-3 text-sm font-medium">
              <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" aria-label="I agree to the recording terms" />
              I agree to my answers being recorded and transcribed as described, and I understand the score is practice feedback, not a prediction of my real interview.
            </label>
          </Card>
          <p className="text-xs text-muted">{INDEPENDENCE}</p>
          {startErr && <StartError err={startErr} />}
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => go(2)}><ArrowLeft /> Back</Button>
            <Button size="lg" disabled={!agreed || !profile.id} loading={starting} onClick={start}>{!starting && <>Start interview <ArrowRight /></>}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function StartError({ err }: { err: ApiError }) {
  if (err.code === "payment_required") {
    return <Banner tone="warning" title="You need an interview credit" action={<Button asChild size="sm"><Link href="/credits"><Wallet /> Buy a credit</Link></Button>}>{err.message}</Banner>;
  }
  if (err.code === "session_active") {
    const id = String(err.details.session_id ?? "");
    return <Banner tone="warning" title="You have an interview in progress" action={id ? <Button asChild size="sm"><Link href={`/interviews/${id}/room`}>Go back to it</Link></Button> : undefined}>{err.message}</Banner>;
  }
  return <Banner tone="danger">{err.message}</Banner>;
}

/* ---------------- step 1a: which university ---------------- */
function StepUniversity({ universities, value, onChange }: { universities: University[]; value: string | null; onChange: (id: string | null) => void }) {
  const [q, setQ] = React.useState("");
  const shown = universities.filter((u) => `${u.name} ${u.short_name ?? ""} ${u.former_names.join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Your university</h2>
      <p className="text-sm text-muted">Each university runs its interview differently. Choose yours to practise its format; we only show formats our team has checked against the university's guidance.</p>
      {universities.length > 6 && <Input placeholder="Search universities" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search universities" />}
      <div className="grid gap-2 sm:grid-cols-2">
        {shown.map((u) => (
          <button key={u.id} type="button" onClick={() => onChange(u.id)} aria-pressed={value === u.id}
            className={cn("flex flex-col rounded-[16px] border p-4 text-left transition-[border-color,transform,box-shadow] duration-200 ease-out", value === u.id ? "border-primary bg-primary-soft/60 shadow-card ring-2 ring-primary/30" : "border-border bg-bg shadow-card hover:-translate-y-0.5 hover:border-primary/40")}>
            <span className="font-medium">{u.name}</span>
            <span className="text-xs text-muted">{u.city}{u.former_names.length ? ` · formerly ${u.former_names[0]}` : ""}</span>
          </button>
        ))}
        <button type="button" onClick={() => onChange("other")} aria-pressed={value === "other"}
          className={cn("flex flex-col rounded-[16px] border border-dashed p-4 text-left transition-[border-color,transform,box-shadow] duration-200 ease-out", value === "other" ? "border-primary bg-primary-soft/60 shadow-card ring-2 ring-primary/30" : "border-border bg-bg shadow-card hover:-translate-y-0.5 hover:border-primary/40")}>
          <span className="font-medium">My university isn't listed</span>
          <span className="text-xs text-muted">Practise a general interview, and ask us to add yours</span>
        </button>
      </div>
      {value === "other" && <RequestUniversity />}
    </section>
  );
}

function RequestUniversity() {
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<"ai_recorded" | "live_human" | "not_sure">("not_sure");
  const [state, setState] = React.useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = React.useState<string | null>(null);
  if (state === "sent") return <Banner tone="success" title="Thanks, we've got your request">Our team will check your university's interview guidance and add it. Meanwhile you can practise a general interview below.</Banner>;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <p className="text-sm font-medium">Ask us to add your university</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field id="req-name" label="University name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Coventry University" /></Field>
        <Field id="req-kind" label="Their interview is">
          <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="not_sure">Not sure</option><option value="ai_recorded">Recorded / AI (e.g. CAS Shield)</option><option value="live_human">Live with a person</option>
          </NativeSelect>
        </Field>
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}
      <Button size="sm" className="self-start" loading={state === "sending"} disabled={name.trim().length < 3} onClick={async () => {
        setState("sending"); setErr(null);
        try { await requestUniversity({ university_name: name.trim(), interview_kind: kind }); setState("sent"); }
        catch (e) { setErr((e as ApiError).message); setState("idle"); }
      }}>Send request</Button>
    </Card>
  );
}

/* ---------------- step 1b: which interview ---------------- */
function StepTemplate({ templates, meta, value, onChange, onNext }: {
  templates: Template[]; meta: { credits: { demo: number; interview: number }; free_demo_used: boolean }; value: string | null; onChange: (id: string) => void; onNext: () => void;
}) {
  if (!templates.length) {
    return <Banner tone="info" title="No interviews are available yet">Our team is still reviewing the question bank. Please check back soon.</Banner>;
  }
  const groups: [string, Template[]][] = [
    [`${templates.find((t) => t.university)?.university ?? "Your university"}'s interview`, templates.filter((t) => t.university_id)],
    ["Free demo", templates.filter((t) => !t.university_id && t.purpose === "demo")],
    ["General interviews", templates.filter((t) => !t.university_id && t.purpose === "full")],
  ];
  const chosen = templates.find((t) => t.public_id === value);
  return (
    <div className="flex flex-col gap-8">
      <Banner tone="info">
        You have <b>{meta.credits.interview}</b> interview credit{meta.credits.interview === 1 ? "" : "s"}{meta.credits.demo > 0 ? " and your free demo" : ""}.{" "}
        <Link href="/credits" className="font-medium text-primary underline-offset-4 hover:underline">Buy credits</Link>
      </Banner>
      {groups.filter(([, ts]) => ts.length).map(([title, ts]) => (
        <section key={title}>
          <h2 className="mb-3 text-xl font-semibold">{title}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {ts.map((t) => (
              <button key={t.public_id} type="button" onClick={() => onChange(t.public_id)} aria-pressed={value === t.public_id}
                className={cn("flex flex-col gap-2 rounded-[18px] border p-5 text-left transition-[border-color,transform,box-shadow] duration-200 ease-out", value === t.public_id ? "border-primary bg-primary-soft/60 shadow-card ring-2 ring-primary/30" : "border-border bg-bg shadow-card hover:-translate-y-0.5 hover:border-primary/40")}>
                <span className="flex items-center gap-2">
                  <TypeIcon format={t.format} type={t.interview_type} className={cn("size-5", value === t.public_id ? "text-primary" : "text-muted")} />
                  <span className="font-semibold">{t.name}</span>
                </span>
                <span className="text-xs text-muted">{TYPE_NAME[t.interview_type]} · {STYLE_LABEL[t.interaction_style]} · {t.question_count} questions{t.expected_minutes ? ` · about ${t.expected_minutes} min` : ""}</span>
                <span className="text-sm text-muted">{t.guidance_summary ?? t.description}</span>
                {t.interaction_style === "human_simulation" && <span className="text-xs text-muted">A practice simulation of a human interviewer, not a call with university or Home Office staff.</span>}
                <span className={cn("mt-1 text-xs font-semibold", t.can_start ? "text-success" : "text-warning")}>
                  {t.purpose === "demo" ? (t.can_start ? "Free: your one demo" : "Free demo already used") : t.can_start ? "Uses 1 interview credit" : "Needs an interview credit"}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {chosen && !chosen.can_start && (
        <Banner tone="warning" title={chosen.purpose === "demo" ? "You've used your free demo" : "You need an interview credit"}
          action={<Button asChild size="sm"><Link href="/credits"><Wallet /> Buy a credit</Link></Button>}>
          You can still fill in your application now; you'll need a credit to start.
        </Banner>
      )}
      <div className="flex justify-end"><Button size="lg" disabled={!value} onClick={onNext}>Continue <ArrowRight /></Button></div>
    </div>
  );
}

/* ---------------- step 2: application ---------------- */
function StepApplication({ profiles, profile: p, setProfile, errors, onBack, onNext, saving, notice }: {
  profiles: ApiProfile[]; profile: ProfileForm; setProfile: (p: ProfileForm) => void; errors: Record<string, string>; onBack: () => void; onNext: () => void; saving: boolean; notice: string | null;
}) {
  const set = <K extends keyof ProfileForm>(k: K, v: ProfileForm[K]) => setProfile({ ...p, [k]: v });
  const text = (k: keyof ProfileForm, label: string, opts: { hint?: string; placeholder?: string; className?: string; max?: number } = {}) => (
    <Field id={`f-${k}`} label={label} hint={opts.hint} error={errors[k]} className={opts.className}>
      <Input value={String(p[k] ?? "")} maxLength={opts.max ?? 200} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );
  const year = new Date().getUTCFullYear();
  const pounds = (k: "tuition_minor" | "deposit_paid_minor" | "scholarship_minor", label: string, hint?: string) => (
    <Field id={`f-${k}`} label={label} hint={hint} error={errors[k]}>
      <Input inputMode="numeric" placeholder="£" value={p[k] == null ? "" : String(p[k]! / 100)}
        onChange={(e) => { const n = Number(e.target.value.replace(/[^\d]/g, "")); set(k, e.target.value.trim() === "" || !Number.isFinite(n) ? null : Math.round(n * 100)); }} />
    </Field>
  );
  const ug = p.level === "undergraduate";
  return (
    <div className="flex flex-col gap-8">
      <Banner tone="info" title="Why we ask">
        Real interviewers have your application in front of them and check that your answers match it. Use the same figures and names as your offer letter, CAS request and bank documents.
      </Banner>
      {profiles.length > 0 && (
        <Field id="f-which" label="Application">
          <NativeSelect value={p.id ?? "new"} onChange={(e) => {
            const found = profiles.find((x) => x.id === e.target.value);
            const next = found ? fromApi(found) : emptyForm();
            setProfile(p.university_ref ? { ...next, university_ref: p.university_ref, university: p.university } : next);
          }}>
            {profiles.map((x) => <option key={x.id} value={x.id}>{profileLabel(x)}</option>)}
            <option value="new">+ A different university or course</option>
          </NativeSelect>
        </Field>
      )}
      {notice ? <Banner tone="danger">{notice}</Banner> : Object.keys(errors).length > 0 && <Banner tone="danger">Please fill in the highlighted fields.</Banner>}

      <FormSection title="Level of study">
        <div className="grid gap-3 sm:grid-cols-2">
          {([["undergraduate", "Bachelor's degree", "BSc, BA, BEng, LLB…"], ["postgraduate", "Master's degree", "MSc, MA, MBA, LLM…"]] as const).map(([v, l, d]) => (
            <button key={v} type="button" onClick={() => set("level", v)} aria-pressed={p.level === v}
              className={cn("flex flex-col rounded-[16px] border p-4 text-left transition-[border-color,transform,box-shadow] duration-200 ease-out", p.level === v ? "border-primary bg-primary-soft/60 shadow-card ring-2 ring-primary/30" : "border-border bg-bg shadow-card hover:-translate-y-0.5 hover:border-primary/40")}>
              <span className="font-semibold">{l}</span><span className="text-sm text-muted">{d}</span>
            </button>
          ))}
        </div>
      </FormSection>

      <FormSection title="Your course">
        <div className="grid gap-4 sm:grid-cols-2">
          {p.university_ref
            ? <Field id="f-university" label="University" hint="From your choice in step 1"><Input value={p.university} readOnly className="bg-surface" /></Field>
            : text("university", "University", { placeholder: "As on your offer letter" })}
          {text("course", "Course title", { placeholder: ug ? "e.g. BSc (Hons) Business Management" : "e.g. MSc Data Science" })}
          {text("city", "City you'll study in", { placeholder: "e.g. Manchester" })}
          <Field id="f-intake_month" label="Start date" error={errors.intake_month ?? errors.intake_year}>
            <div className="flex gap-2">
              <NativeSelect aria-label="Start month" value={p.intake_month ?? ""} onChange={(e) => set("intake_month", e.target.value ? Number(e.target.value) : null)}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Start year" value={p.intake_year ?? ""} onChange={(e) => set("intake_year", e.target.value ? Number(e.target.value) : null)}>
                {[year, year + 1, year + 2].map((y) => <option key={y} value={y}>{y}</option>)}
              </NativeSelect>
            </div>
          </Field>
          <Field id="f-course_length_months" label="Course length (months)" hint={ug ? "e.g. 36 for 3 years" : "e.g. 12"} error={errors.course_length_months}>
            <Input inputMode="numeric" value={p.course_length_months ?? ""} onChange={(e) => { const n = parseInt(e.target.value, 10); set("course_length_months", Number.isFinite(n) ? Math.min(n, 96) : null); }} />
          </Field>
        </div>
        <Field id="f-modules" label="Modules (optional, but recommended)" hint="Up to 6, one per line, from the course page. Interviewers check whether you can name them." error={errors.modules}>
          <Textarea rows={4} value={p.modules.join("\n")} onChange={(e) => set("modules", e.target.value.split("\n").slice(0, 6))} />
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
            <NativeSelect value={p.funding_source} onChange={(e) => set("funding_source", e.target.value as FundingSource)}>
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
          {text("previous_institution", ug ? "School or college" : "University where you studied")}
          {text("previous_grade", "Result", { placeholder: "e.g. 72%, 3.4 GPA, AAB" })}
          <Field id="f-completed_year" label="Year completed" error={errors.completed_year}><Input inputMode="numeric" maxLength={4} value={p.completed_year ?? ""} onChange={(e) => { const n = parseInt(e.target.value, 10); set("completed_year", Number.isFinite(n) ? n : null); }} /></Field>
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
        {p.previous_refusals && text("refusal_details", "Refusal details", { placeholder: "Country, year, reason given", max: 300 })}
      </FormSection>

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
        <Button size="lg" onClick={onNext} loading={saving}>{!saving && <>Save and continue <ArrowRight /></>}</Button>
      </div>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-[20px] border border-border bg-bg p-5 shadow-card sm:p-7">
      <legend className="px-1 text-base font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}
function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex min-h-11 items-center justify-between gap-3 rounded-[10px] border border-border px-3 text-sm">{label}<Switch checked={checked} onCheckedChange={onChange} /></label>;
}

/* ---------------- step 3: devices ---------------- */
function StepDevices({ voiceOn, setVoiceOn, onBack, onNext }: { voiceOn: boolean; setVoiceOn: (v: boolean) => void; onBack: () => void; onNext: () => void }) {
  const media = useUserMedia();
  const level = useAudioLevel(media.stream);
  const [heard, setHeard] = React.useState(false);
  const [canRecord, setCanRecord] = React.useState<boolean | null>(null);
  const { request, stop } = media;
  React.useEffect(() => { setCanRecord(recordingSupported()); request(); return () => stop(); }, [request, stop]);
  React.useEffect(() => { if (level > 0.15) setHeard(true); }, [level]);
  const ready = media.status === "ready";
  const hasCamera = !!media.stream?.getVideoTracks().length;
  const hasMic = !!media.stream?.getAudioTracks().length;
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        <CameraTile stream={media.stream} className="aspect-video rounded-[16px]">
          {ready && <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-white"><Mic className="size-4" /><LevelMeter level={level} /></div>}
          {media.status === "requesting" && <p className="absolute inset-0 grid place-items-center text-sm text-white/80">Allow camera and microphone access…</p>}
        </CameraTile>
        <ul className="flex flex-col gap-3 text-sm">
          <Check2 ok={ready && hasCamera} warn={ready && !hasCamera} label="Camera" detail={ready ? (hasCamera ? "Working. Sit centred, with light in front of you." : "No camera found. Your answers will be recorded as sound only.") : media.error ?? "Waiting for permission"} />
          <Check2 ok={hasMic && heard} warn={hasMic && !heard} label="Microphone" detail={heard ? "We can hear you." : hasMic ? "Say something to test it." : "Waiting for permission"} />
          <Check2 ok={!!canRecord} warn={canRecord === false} label="Recording" detail={canRecord ? "Your browser can record answers." : "This browser can't record. Use a current Chrome, Edge or Safari."} />
          <li className="flex items-center justify-between gap-3 rounded-[12px] border border-border p-3">
            <span className="flex items-center gap-2"><Volume2 className="size-4 text-muted" />Interviewer voice</span>
            <span className="flex items-center gap-2"><Button size="sm" variant="secondary" onClick={() => speak("Hello. Can you hear me clearly? Please adjust your volume if needed.")}>Test</Button><Switch checked={voiceOn} onCheckedChange={setVoiceOn} aria-label="Read questions aloud" /></span>
          </li>
          {!ready && media.status !== "requesting" && <Button variant="secondary" size="sm" onClick={media.request}><RefreshCw /> Try again</Button>}
        </ul>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
        <Button size="lg" disabled={!hasMic || !canRecord} onClick={onNext}>Continue <ArrowRight /></Button>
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
