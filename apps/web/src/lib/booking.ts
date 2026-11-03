/** Mock slot computation (08 §4B): availability − time off − bookings − holds, shown in the student's timezone. */
import { TODAY } from "./mock/data";

export interface Slot { starts_at: string; label: string; available: boolean }

export function weekSlots(counsellorId: string, weekOffset = 0, tz = "Asia/Kathmandu") {
  const seed = counsellorId.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const days: { date: string; label: string; slots: Slot[] }[] = [];
  const start = new Date(`${TODAY}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 1 + weekOffset * 7);
  for (let d = 0; d < 7; d++) {
    const day = new Date(start); day.setUTCDate(start.getUTCDate() + d);
    const iso = day.toISOString().slice(0, 10);
    const slots: Slot[] = [];
    // UK-based working hours 08:00–17:00 UTC → rendered in the student's timezone.
    for (const h of [8, 9, 10, 11, 13, 14, 15, 16]) {
      const at = new Date(`${iso}T${String(h).padStart(2, "0")}:00:00Z`);
      const free = (seed + d * 7 + h * 3) % 5 > 1 && day.getUTCDay() !== 0;
      slots.push({ starts_at: at.toISOString(), label: at.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: tz }), available: free });
    }
    days.push({ date: iso, label: day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), slots });
  }
  return days;
}

/** Cancellation policy: ≥ 24 h → full refund; < 24 h → 50%; after start → none. */
export function refundFor(amountMinor: number, startsAt: string, now = new Date(`${TODAY}T09:00:00Z`)) {
  const hours = (Date.parse(startsAt) - now.getTime()) / 3_600_000;
  if (hours >= 24) return { pct: 100, amount: amountMinor, rule: "More than 24 hours before the session: full refund" };
  if (hours > 0) return { pct: 50, amount: Math.round(amountMinor / 2), rule: "Less than 24 hours before the session: 50% refund" };
  return { pct: 0, amount: 0, rule: "After the session has started: no refund" };
}
