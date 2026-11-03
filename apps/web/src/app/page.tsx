import Link from "next/link";
import { Search, ClipboardCheck, BookOpenCheck, Users, ShieldCheck, ArrowRight } from "lucide-react";
import { Accordion, AccordionItem, Badge, Button, Card } from "@repo/ui";
import { SearchBox } from "@/components/search-box";
import { HeroQuickFilters } from "@/components/landing";
import { SUBJECT_GROUPS, UNIVERSITIES } from "@/lib/mock/data";
import { ALL_ITEMS } from "@/lib/search";
import { money } from "@/lib/format";

const CITIES = ["manchester", "london", "birmingham", "leeds", "glasgow", "edinburgh"];

export default function Landing() {
  const cityCards = CITIES.map((slug) => {
    const its = ALL_ITEMS.filter((i) => i.location.city_slug === slug);
    const fees = its.map((i) => i.tuition?.amount_minor).filter((x): x is number => !!x);
    return { slug, label: its[0]?.location.city ?? slug, courses: its.length, unis: new Set(its.map((i) => i.university.slug)).size, from: fees.length ? Math.min(...fees) : null };
  });
  return (
    <>
      <section className="border-b border-border bg-gradient-to-b from-primary-soft/70 to-bg">
        <div className="container-page flex flex-col items-center gap-6 py-12 text-center sm:py-20">
          <Badge tone="primary" icon={false}>UK universities · {UNIVERSITIES.length} universities, {ALL_ITEMS.length} courses (sample data)</Badge>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Find a UK course you can actually get into, and afford</h1>
          <p className="max-w-2xl text-lg text-muted">Compare fees, entry requirements and intakes checked against official university sources. Then prepare for IELTS, PTE and your interviews in one place.</p>
          <div className="w-full max-w-2xl"><SearchBox size="lg" /></div>
          <HeroQuickFilters />
        </div>
      </section>

      <section className="container-page py-12">
        <h2 className="mb-4 text-xl font-semibold">Popular subjects</h2>
        <div className="flex flex-wrap gap-2">
          {SUBJECT_GROUPS.flatMap((g) => g.children).slice(0, 12).map((s) => (
            <Link key={s.slug} href={`/courses?subject=${s.slug}`} className="inline-flex min-h-10 items-center rounded-full border border-border px-4 text-sm font-medium hover:border-primary hover:text-primary">{s.name}</Link>
          ))}
        </div>
      </section>

      <section className="container-page pb-12">
        <h2 className="mb-4 text-xl font-semibold">Popular cities</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {cityCards.map((c) => (
            <Link key={c.slug} href={`/courses?city=${c.slug}`}>
              <Card className="flex h-full flex-col gap-1 p-4 hover:border-primary/40">
                <span className="font-semibold">{c.label}</span>
                <span className="text-sm text-muted">{c.unis} universities · {c.courses} courses</span>
                {c.from && <span className="mt-auto text-sm">from <b>{money(c.from)}</b>/yr</span>}
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-surface">
        <div className="container-page py-12">
          <h2 className="mb-6 text-xl font-semibold">How it works</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Search, t: "Discover", d: "Search courses by budget, city, intake and the English score you already have." },
              { icon: ClipboardCheck, t: "Check", d: "See exactly which requirements you meet, and where the gaps are." },
              { icon: BookOpenCheck, t: "Prepare", d: "Practise IELTS, PTE and university or UKVI interviews with AI feedback." },
              { icon: Users, t: "Connect", d: "Talk to approved consultancies and counsellors when you need a human." },
            ].map((s, i) => (
              <li key={s.t} className="flex flex-col gap-2 rounded-[12px] border border-border bg-bg p-5">
                <span className="flex items-center gap-2 text-sm font-semibold text-primary"><s.icon className="size-5" /> Step {i + 1}</span>
                <span className="text-lg font-semibold">{s.t}</span>
                <span className="text-sm text-muted">{s.d}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page py-12">
        <div className="flex flex-col items-start gap-4 rounded-[12px] border border-success/30 bg-success-soft p-6 sm:flex-row sm:items-center">
          <ShieldCheck className="size-10 shrink-0 text-success" />
          <div className="flex-1">
            <p className="font-semibold">Fees and requirements checked against official university sources</p>
            <p className="text-sm text-muted">Every fact shows when we last checked it and links to the source. If something looks wrong, tell us and we'll re-check it.</p>
          </div>
          <Button asChild variant="secondary"><Link href="/how-we-verify">See how <ArrowRight /></Link></Button>
        </div>
      </section>

      <section className="container-page pb-8">
        <h2 className="mb-2 text-xl font-semibold">Questions students ask</h2>
        <Accordion type="single" collapsible className="max-w-3xl">
          <AccordionItem value="free" title="Is InterviewReady free?"><p className="text-sm text-muted">Searching, comparing and shortlisting are free. Some practice tests and counsellor sessions are paid. You'll always see the price first.</p></AccordionItem>
          <AccordionItem value="guarantee" title="If I meet the requirements, will I get an offer?"><p className="text-sm text-muted">Not necessarily. Requirements shown are the minimums the university publishes. Universities also consider other factors, and meeting the minimums does not guarantee an offer.</p></AccordionItem>
          <AccordionItem value="cas" title="What is a CAS or Pre-CAS interview?"><p className="text-sm text-muted">A CAS (Confirmation of Acceptance for Studies) is the reference a UK university issues so you can apply for a Student visa. Many universities hold a Pre-CAS interview first to check you're a genuine student. You can practise it here.</p></AccordionItem>
          <AccordionItem value="consult" title="How do you choose which consultancies to show?"><p className="text-sm text-muted">We only show consultancies our team has reviewed and approved. Paid placements are always labelled “Sponsored” and never affect how other results are ranked.</p></AccordionItem>
        </Accordion>
      </section>
    </>
  );
}
