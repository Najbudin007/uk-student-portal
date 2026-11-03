"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, BookmarkPlus, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Button, Chip, Dialog, DialogTrigger, DialogContent, SheetContent, EmptyState, DisclaimerNote, NativeSelect, Segmented, Switch, Input, Card, useToast, cn,
} from "@repo/ui";
import { FilterPanel } from "@/components/filters";
import { CourseCard, UniLogo, courseHref } from "@/components/domain";
import { activeFilters, EMPTY_STATE, parseSearch, searchCourses, serialiseSearch, SORT_LABEL, type SearchState, type SortKey } from "@/lib/search";
import { money, intakeLabel } from "@/lib/format";
import { useStore } from "@/lib/store";

export function CourseSearchPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const store = useStore();
  const toast = useToast();
  const [pending, startTransition] = React.useTransition();
  const state = React.useMemo(() => parseSearch(new URLSearchParams(sp.toString())), [sp]);
  const result = React.useMemo(() => searchCourses(state), [state]);
  const chips = activeFilters(state);

  const set = React.useCallback((fn: (s: SearchState) => SearchState) => {
    const next = fn(state);
    startTransition(() => router.replace(`/courses?${serialiseSearch(next)}`, { scroll: false }));
  }, [router, state]);

  // Mobile sheet works on a draft; applies on "Show n results" (10 §5).
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<SearchState>(state);
  React.useEffect(() => { if (sheetOpen) setDraft(state); }, [sheetOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const draftResult = React.useMemo(() => (sheetOpen ? searchCourses(draft) : null), [draft, sheetOpen]);

  const [saveOpen, setSaveOpen] = React.useState(false);
  const [saveName, setSaveName] = React.useState("");
  const [notify, setNotify] = React.useState(true);

  const sortValue: SortKey = state.sort ?? (state.q ? "relevance" : "tuition_asc");
  const pages = Math.ceil(result.total / result.per_page);
  const heading = state.q ? `Courses matching “${state.q}”` : "UK courses";

  return (
    <div className="container-page">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 pt-6">
        <div>
          <h1 className="text-2xl font-semibold">{heading}</h1>
          <p className="text-sm text-muted" aria-live="polite">{result.total} {state.view === "university" ? `courses at ${result.universities.length} universities` : "courses"}</p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented label="Group results" value={state.view} onChange={(v) => set((x) => ({ ...x, view: v, page: 1 }))} options={[{ value: "course", label: "Courses" }, { value: "university", label: "Universities" }]} />
        </div>
      </div>

      <div className="flex gap-8">
        <aside className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] w-[280px] shrink-0 overflow-y-auto pr-2 lg:block" aria-label="Filters">
          <FilterPanel s={state} set={set} facets={result.facets} />
        </aside>

        <section className="min-w-0 flex-1" aria-label="Results">
          <div className="sticky top-16 z-20 -mx-4 flex items-center gap-2 border-b border-border bg-bg/95 px-4 py-2 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:pt-0">
            <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
              <DialogTrigger asChild>
                <Button variant="secondary" size="sm" className="lg:hidden"><SlidersHorizontal /> Filters{chips.length ? ` (${chips.length})` : ""}</Button>
              </DialogTrigger>
              <SheetContent title="Filters" side="left" footer={
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setDraft({ ...EMPTY_STATE, q: state.q })}>Clear all</Button>
                  <Button className="flex-1" onClick={() => { set(() => draft); setSheetOpen(false); }}>Show {draftResult?.total ?? result.total} results</Button>
                </div>
              }>
                <div className="px-4">{draftResult && <FilterPanel s={draft} set={(fn) => setDraft((d) => fn(d))} facets={draftResult.facets} />}</div>
              </SheetContent>
            </Dialog>
            <label className="ml-auto flex items-center gap-2 text-sm">
              <span className="hidden text-muted sm:inline">Sort:</span>
              <NativeSelect aria-label="Sort results" className="h-9 w-auto text-sm" value={sortValue} onChange={(e) => set((x) => ({ ...x, sort: e.target.value as SortKey, page: 1 }))}>
                {(Object.keys(SORT_LABEL) as SortKey[]).filter((k) => k !== "relevance" || state.q).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
              </NativeSelect>
            </label>
            <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
              <Button variant="secondary" size="sm" onClick={() => {
                if (!store.user) { toast({ title: "Sign in to save searches and get alerts" }); return; }
                setSaveName(chips.slice(0, 3).map((c) => c.label.replace(/[“”]/g, "")).join(", ") || "My search"); setSaveOpen(true);
              }}><BookmarkPlus /> <span className="hidden sm:inline">Save search</span></Button>
              <DialogContent title="Save this search" description="Find it again under Saved searches.">
                <form className="flex flex-col gap-4" onSubmit={(e) => {
                  e.preventDefault();
                  const r = store.saveSearch(saveName || "My search", serialiseSearch({ ...state, page: 1 }), notify);
                  setSaveOpen(false);
                  toast({ title: r === "full" ? "You can save up to 20 searches" : "Search saved" });
                }}>
                  <label className="flex flex-col gap-1.5 text-sm font-medium">Name<Input value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={80} /></label>
                  <label className="flex items-center justify-between gap-3 text-sm">Email me weekly when new courses match<Switch checked={notify} onCheckedChange={setNotify} /></label>
                  <Button type="submit">Save search</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 py-3">
              {chips.map((c) => <Chip key={c.key} onRemove={() => set((x) => ({ ...c.remove(x), page: 1 }))}>{c.label}</Chip>)}
              <Button variant="link" size="sm" onClick={() => set(() => ({ ...EMPTY_STATE, view: state.view }))}>Clear all</Button>
            </div>
          )}

          <div className={cn("flex flex-col gap-3 pt-2 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
            {result.total === 0 ? (
              <EmptyState
                title={`No courses match all ${chips.length} filters`}
                body={result.suggestion ? <>Removing <b>{result.suggestion.filter.label}</b> would show {result.suggestion.count} course{result.suggestion.count > 1 ? "s" : ""}.</> : "Try a different search term."}
                action={result.suggestion ? <Button onClick={() => set((x) => ({ ...result.suggestion!.filter.remove(x), page: 1 }))}>Remove “{result.suggestion.filter.label}”</Button> : <Button variant="secondary" onClick={() => set(() => EMPTY_STATE)}>Clear all filters</Button>}
              />
            ) : state.view === "course" ? (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">{result.items.map((it) => <CourseCard key={it.course.id} item={it} />)}</div>
            ) : (
              result.universities.map(({ university: u, count, tuition_from, items }) => (
                <Card key={u.slug} className="p-4">
                  <div className="flex items-center gap-3">
                    <UniLogo logo={u.logo} name={u.name} />
                    <div className="flex-1">
                      <Link href={`/universities/${u.slug}`} className="font-semibold hover:underline">{u.name}</Link>
                      <p className="text-sm text-muted">{u.city} · {count} matching course{count > 1 ? "s" : ""}{tuition_from ? ` · from ${money(tuition_from)}/yr` : ""}</p>
                    </div>
                  </div>
                  <ul className="mt-3 divide-y divide-border border-t border-border">
                    {items.slice(0, 4).map((it) => (
                      <li key={it.course.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <Link href={courseHref(it)} className="font-medium hover:underline">{it.course.award} {it.course.title}</Link>
                        <span className="shrink-0 text-muted">{it.tuition ? money(it.tuition.amount_minor) : "—"} · {it.intake ? intakeLabel(it.intake.month, it.intake.year, true) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                  {count > 4 && <Link href={`/universities/${u.slug}?tab=courses`} className="mt-2 inline-block text-sm font-medium text-primary hover:underline">See all {count} →</Link>}
                </Card>
              ))
            )}
          </div>

          {state.view === "course" && pages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-2 py-6">
              <Button variant="secondary" size="sm" disabled={state.page <= 1} onClick={() => { set((x) => ({ ...x, page: x.page - 1 })); window.scrollTo({ top: 0 }); }}><ChevronLeft /> Previous</Button>
              <span className="text-sm text-muted">Page {state.page} of {pages}</span>
              <Button variant="secondary" size="sm" disabled={state.page >= pages} onClick={() => { set((x) => ({ ...x, page: x.page + 1 })); window.scrollTo({ top: 0 }); }}>Next <ChevronRight /></Button>
            </nav>
          )}

          <DisclaimerNote className="py-6">Entry requirements shown are minimums published by the university. Meeting them does not guarantee an offer. Sample data for prototype only.</DisclaimerNote>
        </section>
      </div>
    </div>
  );
}
