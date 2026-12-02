import * as React from "react";
import { cn } from "../lib/cn";

/**
 * Small, decorative inline-SVG illustrations. They're drawn only with design tokens, so they follow light/dark theme
 * and cost no network request. People are abstract shapes in brand colours: no skin tone, gender or appearance (rule 14).
 * Decorative by default (aria-hidden). Pass `title` when the picture carries meaning.
 * Not for empty states, which stay illustration-free (10 §5).
 */
type IllustrationProps = { className?: string; title?: string };

function Svg({ viewBox, className, title, children }: IllustrationProps & { viewBox: string; children: React.ReactNode }) {
  return (
    <svg viewBox={viewBox} className={cn("h-auto w-full", className)} fill="none" xmlns="http://www.w3.org/2000/svg"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true, focusable: false })}>
      {children}
    </svg>
  );
}

const Check = ({ cx, cy, r }: { cx: number; cy: number; r: number }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="var(--success)" />
    <path d={`M${cx - r * 0.45},${cy} l${r * 0.33},${r * 0.33} l${r * 0.6},${-r * 0.66}`} stroke="var(--bg)" strokeWidth={r * 0.2} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

/** Laptop video call with a question bubble and a spoken answer. Landing hero. */
export function IllustrationInterview(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 480 300" {...p}>
      <circle cx="250" cy="150" r="138" fill="var(--primary-soft)" />
      <circle cx="404" cy="62" r="40" fill="var(--ai-soft)" />
      <ellipse cx="240" cy="282" rx="170" ry="9" fill="var(--surface-2)" />
      {/* laptop */}
      <rect x="110" y="70" width="260" height="172" rx="14" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <rect x="122" y="82" width="236" height="148" rx="8" fill="var(--surface-2)" />
      <circle cx="240" cy="136" r="22" fill="var(--primary)" opacity=".85" />
      <path d="M194,230 Q194,168 240,168 Q286,168 286,230 Z" fill="var(--primary)" opacity=".5" />
      <circle cx="306" cy="99" r="5" fill="var(--danger)" />
      <rect x="316" y="96" width="24" height="6" rx="3" fill="var(--border)" />
      <rect x="138" y="198" width="204" height="22" rx="6" fill="var(--text)" opacity=".72" />
      <rect x="148" y="206" width="112" height="6" rx="3" fill="var(--bg)" opacity=".9" />
      <path d="M84,242 H396 L384,258 Q381,262 375,262 H105 Q99,262 96,258 Z" fill="var(--border)" />
      <rect x="212" y="242" width="56" height="6" rx="3" fill="var(--surface-2)" />
      {/* question bubble */}
      <rect x="34" y="34" width="128" height="58" rx="14" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <path d="M130,90 L142,106 L146,90" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" strokeLinejoin="round" />
      <rect x="128" y="88" width="20" height="4" fill="var(--bg)" />
      <circle cx="56" cy="63" r="11" fill="var(--ai)" />
      <path d="M52.5,60 q0,-4 3.5,-4 q3.5,0 3.5,3.5 q0,2.5 -3.5,3.5 v2" stroke="var(--bg)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="56" cy="69.5" r="1.4" fill="var(--bg)" />
      <rect x="74" y="54" width="72" height="7" rx="3.5" fill="var(--ai)" opacity=".45" />
      <rect x="74" y="67" width="50" height="7" rx="3.5" fill="var(--border)" />
      {/* answer bubble */}
      <rect x="326" y="196" width="128" height="58" rx="14" fill="var(--primary)" />
      <path d="M344,252 L336,268 L356,252" fill="var(--primary)" />
      <rect x="344" y="210" width="12" height="20" rx="6" fill="var(--primary-fg)" />
      <path d="M339,224 q0,10 11,10 q11,0 11,-10 M350,234 v6" stroke="var(--primary-fg)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const h = [10, 22, 14, 28, 18, 24, 12][i]!;
        return <rect key={i} x={374 + i * 10} y={225 - h / 2} width="5" height={h} rx="2.5" fill="var(--primary-fg)" opacity=".85" />;
      })}
      <Check cx={378} cy={74} r={20} />
      <circle cx="74" cy="170" r="5" fill="var(--ai)" opacity=".35" />
      <circle cx="420" cy="150" r="4" fill="var(--primary)" opacity=".35" />
      <circle cx="96" cy="128" r="3" fill="var(--primary)" opacity=".35" />
    </Svg>
  );
}

/** Phone receiving a 6-digit code. Sign-in and sign-in gates. */
export function IllustrationSignIn(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 200 140" {...p}>
      <ellipse cx="100" cy="74" rx="82" ry="60" fill="var(--primary-soft)" />
      <rect x="70" y="14" width="60" height="114" rx="12" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <rect x="90" y="22" width="20" height="4" rx="2" fill="var(--border)" />
      <rect x="80" y="42" width="66" height="30" rx="10" fill="var(--primary)" />
      {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={90 + i * 8.6 + (i > 2 ? 4 : 0)} cy="57" r="2.6" fill="var(--primary-fg)" />)}
      <rect x="80" y="84" width="40" height="5" rx="2.5" fill="var(--border)" />
      <rect x="80" y="94" width="28" height="5" rx="2.5" fill="var(--border)" />
      <Check cx={62} cy={100} r={15} />
      <circle cx="152" cy="30" r="4" fill="var(--ai)" opacity=".5" />
      <circle cx="160" cy="104" r="3" fill="var(--primary)" opacity=".4" />
    </Svg>
  );
}

/** Steps rising to a flag. "Next step" on the dashboard. */
export function IllustrationProgress(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 160 120" {...p}>
      <circle cx="80" cy="62" r="54" fill="var(--bg)" opacity=".7" />
      <rect x="24" y="103" width="112" height="3" rx="1.5" fill="var(--border)" />
      <rect x="34" y="82" width="28" height="21" rx="4" fill="var(--primary)" opacity=".3" />
      <rect x="62" y="66" width="28" height="37" rx="4" fill="var(--primary)" opacity=".55" />
      <rect x="90" y="50" width="28" height="53" rx="4" fill="var(--primary)" />
      <rect x="102" y="16" width="3" height="34" rx="1.5" fill="var(--text)" opacity=".7" />
      <path d="M105,18 L130,26 L105,34 Z" fill="var(--ai)" />
      <circle cx="40" cy="40" r="4" fill="var(--ai)" opacity=".4" />
      <circle cx="136" cy="62" r="3" fill="var(--primary)" opacity=".4" />
    </Svg>
  );
}

/* ---------- spot illustrations for "How it works" (viewBox 120×96) ---------- */

export function SpotApplication(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 120 96" {...p}>
      <circle cx="60" cy="50" r="40" fill="var(--primary-soft)" />
      <rect x="36" y="20" width="48" height="62" rx="6" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <rect x="48" y="14" width="24" height="10" rx="3" fill="var(--primary)" />
      <rect x="44" y="34" width="32" height="5" rx="2.5" fill="var(--primary)" opacity=".6" />
      <rect x="44" y="46" width="26" height="5" rx="2.5" fill="var(--border)" />
      <rect x="44" y="58" width="30" height="5" rx="2.5" fill="var(--border)" />
      <rect x="44" y="70" width="18" height="5" rx="2.5" fill="var(--border)" />
      <g transform="rotate(35 88 58)">
        <rect x="84" y="36" width="8" height="32" rx="2" fill="var(--ai)" />
        <path d="M84,68 L88,77 L92,68 Z" fill="var(--text)" opacity=".7" />
      </g>
    </Svg>
  );
}

export function SpotCamera(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 120 96" {...p}>
      <circle cx="60" cy="50" r="40" fill="var(--ai-soft)" />
      <path d="M46,68 h28 l7,14 h-42 Z" fill="var(--border)" />
      <circle cx="60" cy="44" r="24" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <circle cx="60" cy="44" r="12" fill="var(--primary)" />
      <circle cx="56" cy="40" r="3.5" fill="var(--bg)" opacity=".8" />
      <circle cx="60" cy="24" r="2" fill="var(--danger)" />
      <path d="M92,36 q6,8 0,16 M99,30 q10,14 0,28" stroke="var(--ai)" strokeWidth="3" strokeLinecap="round" />
      <path d="M28,36 q-6,8 0,16 M21,30 q-10,14 0,28" stroke="var(--ai)" strokeWidth="3" strokeLinecap="round" opacity=".5" />
    </Svg>
  );
}

export function SpotSpeak(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 120 96" {...p}>
      <circle cx="60" cy="50" r="40" fill="var(--primary-soft)" />
      <circle cx="46" cy="42" r="13" fill="var(--primary)" />
      <path d="M22,86 Q22,60 46,60 Q70,60 70,86 Z" fill="var(--primary)" opacity=".5" />
      <rect x="64" y="14" width="44" height="30" rx="10" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <path d="M72,43 L66,54 L80,43" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" strokeLinejoin="round" />
      <rect x="70" y="41" width="12" height="4" fill="var(--bg)" />
      <circle cx="77" cy="29" r="3.2" fill="var(--ai)" />
      <circle cx="86" cy="29" r="3.2" fill="var(--ai)" opacity=".7" />
      <circle cx="95" cy="29" r="3.2" fill="var(--ai)" opacity=".4" />
    </Svg>
  );
}

export function SpotReport(p: IllustrationProps) {
  return (
    <Svg viewBox="0 0 120 96" {...p}>
      <circle cx="60" cy="50" r="40" fill="var(--ai-soft)" />
      <rect x="32" y="18" width="56" height="66" rx="8" fill="var(--bg)" stroke="var(--border)" strokeWidth="2" />
      <rect x="41" y="28" width="28" height="5" rx="2.5" fill="var(--text)" opacity=".6" />
      <rect x="41" y="38" width="20" height="4" rx="2" fill="var(--border)" />
      <rect x="42" y="58" width="8" height="18" rx="2" fill="var(--border)" />
      <rect x="54" y="50" width="8" height="26" rx="2" fill="var(--primary)" opacity=".5" />
      <rect x="66" y="42" width="8" height="34" rx="2" fill="var(--primary)" />
      <Check cx={88} cy={22} r={11} />
    </Svg>
  );
}
