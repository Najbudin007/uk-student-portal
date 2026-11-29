import type { Metadata } from "next";
import { Badge } from "@repo/ui";
export const metadata: Metadata = { title: "How we verify data" };

export default function Page() {
  return (
    <article className="container-page max-w-[680px] py-10">
      <h1 className="text-3xl font-semibold">How we verify data</h1>
      <p className="mt-3 text-lg text-muted">Fees and requirements change every year. Here's how we keep them accurate, and how you can tell how fresh each fact is.</p>
      <h2 className="mt-8 text-xl font-semibold">Where facts come from</h2>
      <p className="mt-2">Our data team checks every fee, entry requirement, English requirement, intake, deadline and accommodation cost against the university's official website or prospectus. We store the link, the academic year and the date we checked.</p>
      <h2 className="mt-8 text-xl font-semibold">What the labels mean</h2>
      <ul className="mt-3 flex flex-col gap-3">
        <li className="flex items-start gap-3"><Badge tone="verified">Verified 12 Oct 2026</Badge><span>Checked against the official source on that date.</span></li>
        <li className="flex items-start gap-3"><Badge tone="stale">May be out of date</Badge><span>Last checked more than 180 days ago. Confirm with the university.</span></li>
        <li className="flex items-start gap-3"><Badge tone="disputed">Under review</Badge><span>Someone reported this may be wrong. We're re-checking it.</span></li>
        <li className="flex items-start gap-3"><Badge tone="unknown" icon={false}>Estimate</Badge><span>Calculated from guidance, such as living costs. Not a quote.</span></li>
      </ul>
      <h2 id="ai" className="mt-8 scroll-mt-24 text-xl font-semibold">How our AI works</h2>
      <p className="mt-2">Our AI explains and personalises verified facts. It never invents a university, course, requirement or consultancy. Anything written by AI carries an <Badge tone="ai">AI guidance</Badge> label, and it never promises an offer or a visa.</p>
      <h3 className="mt-6 font-semibold">In mock interviews</h3>
      <ul className="mt-2 list-disc pl-5">
        <li>The interviewer and the marking use Anthropic's Claude model. Questions come from a bank written around the topics UK universities publish, then are personalised using what you entered about your application.</li>
        <li>Every answer also goes through fixed rule checks (fee figures, sponsor consistency, settlement or work intent, work-hour and dependant rules), so serious red flags are caught even if the AI misses them.</li>
        <li>The overall score and the readiness verdict are calculated from fixed weights, not by the AI, so the same marks always give the same verdict.</li>
        <li>Your video and audio stay on your device. Only the text of your answers is sent for marking.</li>
        <li>If the AI service isn't available, an offline practice engine marks your interview using the same rules and labels the report clearly.</li>
      </ul>
      <h2 id="sponsored" className="mt-8 scroll-mt-24 text-xl font-semibold">Sponsored listings</h2>
      <p className="mt-2">Some consultancies pay for extra visibility. Those listings always show <Badge tone="sponsored">Sponsored</Badge>, appear in a separate section, and never change how recommendations are ranked. We only show consultancies our team has reviewed and approved.</p>
    </article>
  );
}
