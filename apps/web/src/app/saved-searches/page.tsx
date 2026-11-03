"use client";
import Link from "next/link";
import { Bookmark, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, Switch, useToast } from "@repo/ui";
import { PageTitle, SignInGate } from "@/components/domain";
import { useStore } from "@/lib/store";
import { activeFilters, parseSearch, searchCourses } from "@/lib/search";
import { dateLong } from "@/lib/format";

export default function Page() { return <SignInGate reason="see your saved searches"><SavedSearches /></SignInGate>; }

function SavedSearches() {
  const s = useStore();
  const toast = useToast();
  return (
    <div className="container-page">
      <PageTitle title="Saved searches" sub={`${s.savedSearches.length} of 20`} />
      {s.savedSearches.length === 0 ? (
        <EmptyState icon={Bookmark} title="No saved searches" body="Run a search with filters, then tap “Save search” to get weekly alerts when new courses match." action={<Button asChild><Link href="/courses">Search courses</Link></Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {s.savedSearches.map((ss) => {
            const st = parseSearch(new URLSearchParams(ss.query));
            const r = searchCourses({ ...st, page: 1 });
            const all = searchCourses({ ...st, page: 1 });
            const fresh = all.items.filter((i) => i.published_at > ss.last_seen_at).length;
            return (
              <Card key={ss.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="font-semibold">{ss.name}</p><p className="text-sm text-muted">{r.total} courses · saved {dateLong(ss.created_at)}</p></div>
                  {fresh > 0 && <Badge tone="primary" icon={false}>{fresh} new</Badge>}
                </div>
                <div className="flex flex-wrap gap-1.5">{activeFilters(st).map((f) => <Badge key={f.key} icon={false}>{f.label}</Badge>)}</div>
                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                  <label className="flex items-center gap-2 text-sm"><Switch checked={ss.notify} onCheckedChange={() => toast({ title: "Prototype: alert setting saved" })} />Weekly email</label>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => s.deleteSavedSearch(ss.id)} aria-label={`Delete ${ss.name}`}><Trash2 /></Button>
                    <Button asChild size="sm"><Link href={`/courses?${ss.query}`} onClick={() => s.markSearchSeen(ss.id)}>Run search</Link></Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
