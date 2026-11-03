"use client";
import * as React from "react";
import Link from "next/link";
import { Star, Wifi, MapPin, Languages } from "lucide-react";
import { Badge, Card, NativeSelect, ToggleChip, EmptyState } from "@repo/ui";
import { FlagGate, PageTitle } from "@/components/domain";
import { COUNSELLORS, consultancyBySlug } from "@/lib/mock-ai/consultancies";
import { dateLong, money } from "@/lib/format";
import { CounsellorAvatar } from "@/components/counsellor-avatar";

export default function Page() {
  const [spec, setSpec] = React.useState("");
  const [lang, setLang] = React.useState("");
  const [online, setOnline] = React.useState(false);
  const [sort, setSort] = React.useState("next");
  const specs = [...new Set(COUNSELLORS.flatMap((c) => c.specialisms))].sort();
  const langs = [...new Set(COUNSELLORS.flatMap((c) => c.languages))].sort();
  const list = COUNSELLORS.filter((c) => !c.consultancy_slug || consultancyBySlug(c.consultancy_slug))
    .filter((c) => (!spec || c.specialisms.includes(spec)) && (!lang || c.languages.includes(lang)) && (!online || c.online))
    .sort((a, b) => (sort === "price" ? a.price_minor - b.price_minor : sort === "rating" ? b.rating - a.rating : a.next_available.localeCompare(b.next_available)));
  return (
    <FlagGate flag="phase4.booking" title="Counsellor booking">
      <div className="container-page pb-10">
        <PageTitle title="Counsellors" sub="Book a 1:1 session with an approved counsellor, online or in person." />
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <NativeSelect aria-label="Specialisation" value={spec} onChange={(e) => setSpec(e.target.value)}><option value="">All specialisations</option>{specs.map((s) => <option key={s}>{s}</option>)}</NativeSelect>
          <NativeSelect aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}><option value="">Any language</option>{langs.map((s) => <option key={s}>{s}</option>)}</NativeSelect>
          <NativeSelect aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="next">Next available</option><option value="price">Lowest price</option><option value="rating">Highest rated</option></NativeSelect>
          <ToggleChip pressed={online} onPressedChange={setOnline}>Online</ToggleChip>
        </div>
        {list.length === 0 ? <EmptyState title="No counsellors match" body="Try another language or specialisation." /> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((c) => (
              <Card key={c.id} className="relative flex flex-col gap-3 p-4 hover:border-primary/40">
                <div className="flex items-center gap-3">
                  <CounsellorAvatar name={c.name} hue={c.hue} />
                  <div className="min-w-0"><h2 className="font-semibold"><Link href={`/counsellors/${c.id}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link></h2><p className="text-sm text-muted">{c.title}</p></div>
                </div>
                <p className="flex flex-wrap gap-x-3 text-sm text-muted"><span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-warning text-warning" />{c.rating.toFixed(1)} ({c.reviews})</span><span className="inline-flex items-center gap-1"><Languages className="size-3.5" />{c.languages.join(", ")}</span>{c.online && <span className="inline-flex items-center gap-1"><Wifi className="size-3.5" />Online</span>}{c.in_person_city && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{c.in_person_city}</span>}</p>
                <div className="flex flex-wrap gap-1.5">{c.specialisms.map((s) => <Badge key={s} icon={false}>{s}</Badge>)}</div>
                <div className="mt-auto flex items-center justify-between border-t border-border pt-2 text-sm"><span>from <b>{money(c.price_minor)}</b> / 30 min</span><span className="text-success">Next: {dateLong(c.next_available)}</span></div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </FlagGate>
  );
}
