"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { Badge, Card, cn, SkeletonPage, PageHeader, TableFrame } from "@repo/ui";
import { admin } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Run() {
  const { id } = useParams<{ id: string }>();
  const [r, setR] = React.useState<any>(null);
  React.useEffect(() => { admin<{ data: any }>(`calibration/runs/${id}`).then((x) => setR(x.data)); }, [id]);
  if (!r) return <SkeletonPage />;
  const m = r.metrics ?? {};
  const target = (t: any) => (t?.met === true ? "verified" : t?.met === false ? "disputed" : "unknown") as "verified" | "disputed" | "unknown";
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader title={<>Calibration run · {r.status}</>} lead={<>{r.model} · {r.prompt_version} · rubric {r.rubric_code} v{r.rubric_version} · {r.item_count} items · {m.errors ?? 0} errors</>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-5"><p className="text-xs text-muted">MAE overall (target ≤ 10)</p><p className="font-display text-3xl font-semibold tracking-tight tabular-nums">{m.mae_overall ?? "—"}</p><Badge tone={target(m.targets?.mae_overall)} icon={false}>{m.human_scored_items ?? 0} counsellor-scored</Badge></Card>
        <Card className="p-5"><p className="text-xs text-muted">Red-flag recall (target ≥ 0.9)</p><p className="font-display text-3xl font-semibold tracking-tight tabular-nums">{m.red_flag_recall ?? "—"}</p><Badge tone={target(m.targets?.red_flag_recall)} icon={false}>{m.golden_items ?? 0} golden items</Badge></Card>
        <Card className="p-5"><p className="text-xs text-muted">Padded answers scored higher</p><p className="font-display text-3xl font-semibold tracking-tight tabular-nums">{m.padding_pairs ? `${m.padding_pairs.rewarded} / ${m.padding_pairs.pairs}` : "—"}</p><Badge tone={target(m.targets?.no_length_reward)} icon={false}>length bias</Badge></Card>
      </div>
      {m.mae_by_criterion && (
        <Card className="p-4 text-sm"><p className="mb-2 font-medium">MAE by criterion (target ≤ 15 each)</p>
          <div className="flex flex-wrap gap-4">{Object.entries(m.mae_by_criterion).map(([k, v]) => <span key={k} className={cn((v as number) > 15 && "text-danger")}>{k}: {String(v ?? "—")}</span>)}</div>
          <p className="mt-2 text-muted">Band agreement {m.band_agreement ?? "—"} · within 10 points {m.within_10_points ?? "—"} · strong answers rated not ready: {m.strong_rated_not_ready?.join(", ") || "none"}</p>
        </Card>
      )}
      <TableFrame><table className="w-full text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="p-2">Item</th><th>AI</th><th>Human</th><th>Expected</th><th>AI red flags</th><th>Error</th></tr></thead>
        <tbody className="divide-y divide-border">{r.results.map((x: any) => (
          <tr key={x.public_id}>
            <td className="p-2">{x.key ?? x.question_text}</td><td className="tabular-nums">{x.overall ?? "—"}</td><td className="tabular-nums">{x.human_overall ?? "—"}</td>
            <td className="text-xs">{x.expected?.overall_min != null ? `${x.expected.overall_min}–${x.expected.overall_max}` : ""} {x.expected?.red_flags?.join(", ")}</td>
            <td className="text-xs">{x.red_flags?.join(", ")}</td><td className="text-xs text-danger">{x.error}</td>
          </tr>
        ))}</tbody>
      </table></TableFrame>
    </div>
  );
}
