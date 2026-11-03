"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { NativeSelect, Button } from "@repo/ui";
import { CITIES } from "@/lib/mock/data";

export function HeroQuickFilters() {
  const router = useRouter();
  const [level, setLevel] = React.useState("");
  const [city, setCity] = React.useState("");
  const [intake, setIntake] = React.useState("");
  const go = () => {
    const sp = new URLSearchParams();
    if (level) sp.set("degree_level", level);
    if (city) sp.set("city", city);
    if (intake) sp.set("intake_month", intake);
    router.push(`/courses?${sp}`);
  };
  return (
    <div className="grid w-full max-w-2xl grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <NativeSelect aria-label="Degree level" value={level} onChange={(e) => setLevel(e.target.value)}>
        <option value="">Any degree level</option>
        <option value="foundation">Foundation</option>
        <option value="pre_masters">Pre-master's</option>
        <option value="undergraduate">Undergraduate</option>
        <option value="postgraduate_taught">Master's (taught)</option>
      </NativeSelect>
      <NativeSelect aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}>
        <option value="">Any city</option>
        {[...CITIES].sort((a, b) => a.label.localeCompare(b.label)).map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}
      </NativeSelect>
      <NativeSelect aria-label="Intake" value={intake} onChange={(e) => setIntake(e.target.value)}>
        <option value="">Any intake</option>
        <option value="1">January</option>
        <option value="5">May</option>
        <option value="9">September</option>
      </NativeSelect>
      <Button onClick={go}>Search</Button>
    </div>
  );
}
