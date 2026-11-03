"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Card, Badge, Input, NativeSelect, ToggleChip, EmptyState, Button } from "@repo/ui";
import { UniLogo, PageTitle } from "@/components/domain";
import { universityList } from "@/lib/search";
import { REGIONS } from "@/lib/mock/data";
import { money, MONTHS, UNI_TYPE_LABEL } from "@/lib/format";
import type { UniversityType } from "@/lib/mock/types";

export function UniversityList() {
  const sp = useSearchParams();
  const router = useRouter();
  const q = sp.get("q") ?? "";
  const region = sp.get("region")?.split(",").filter(Boolean) ?? [];
  const type = (sp.get("type")?.split(",").filter(Boolean) ?? []) as UniversityType[];
  const accom = sp.get("has_accommodation") === "true";
  const sort = sp.get("sort") === "ranking_asc" ? "ranking_asc" : "name_asc";
  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    router.replace(`/universities?${next}`, { scroll: false });
  };
  const rows = universityList({ q, region, type, has_accommodation: accom, sort });
  return (
    <div className="container-page">
      <PageTitle title="UK universities" sub={`${rows.length} universities · sample data`} />
      <div className="flex flex-col gap-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search universities" placeholder="University name or city" defaultValue={q} className="pl-9" onChange={(e) => update({ q: e.target.value || null })} />
          </div>
          <NativeSelect aria-label="Region" className="sm:w-56" value={region[0] ?? ""} onChange={(e) => update({ region: e.target.value || null })}>
            <option value="">All regions</option>
            {REGIONS.map((r) => <option key={r.slug} value={r.slug}>{r.label}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Sort" className="sm:w-44" value={sort} onChange={(e) => update({ sort: e.target.value === "ranking_asc" ? "ranking_asc" : null })}>
            <option value="name_asc">Name A–Z</option>
            <option value="ranking_asc">Ranking</option>
          </NativeSelect>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["public", "private", "college"] as UniversityType[]).map((t) => (
            <ToggleChip key={t} pressed={type.includes(t)} onPressedChange={(v) => update({ type: (v ? [...type, t] : type.filter((x) => x !== t)).join(",") || null })}>{UNI_TYPE_LABEL[t]}</ToggleChip>
          ))}
          <ToggleChip pressed={accom} onPressedChange={(v) => update({ has_accommodation: v ? "true" : null })}>Has accommodation</ToggleChip>
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No universities match" body="Try a different name or remove a filter." action={<Button variant="secondary" onClick={() => router.replace("/universities")}>Clear filters</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ university: u, course_count, tuition_range, intake_months }) => (
            <Card key={u.slug} className="relative flex flex-col gap-3 p-4 hover:border-primary/40">
              <div className="flex items-center gap-3">
                <UniLogo logo={u.logo} name={u.name} size={44} />
                <div className="min-w-0">
                  <h2 className="font-semibold leading-snug"><Link href={`/universities/${u.slug}`} className="after:absolute after:inset-0 hover:underline">{u.name}</Link></h2>
                  <p className="text-sm text-muted">{u.city} · {u.region}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-xs text-muted">Courses</dt><dd className="font-medium">{course_count}</dd></div>
                <div><dt className="text-xs text-muted">Tuition / year</dt><dd className="font-medium">{tuition_range ? `${money(tuition_range[0])}–${money(tuition_range[1])}` : "—"}</dd></div>
                <div><dt className="text-xs text-muted">Intakes</dt><dd className="font-medium">{intake_months.map((m) => MONTHS[m - 1]).join(", ")}</dd></div>
                <div><dt className="text-xs text-muted">Ranking</dt><dd className="font-medium">{u.rankings[0] ? `#${u.rankings[0].rank}` : "—"}{u.rankings[0] && <span className="text-xs text-muted"> sample</span>}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-1.5">
                <Badge icon={false}>{UNI_TYPE_LABEL[u.type]}</Badge>
                {u.accommodation.length > 0 && <Badge icon={false}>Accommodation</Badge>}
                {u.scholarships.length > 0 && <Badge tone="primary" icon={false}>{u.scholarships.length} scholarship{u.scholarships.length > 1 ? "s" : ""}</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
