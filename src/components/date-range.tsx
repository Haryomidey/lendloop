"use client";
import { useState } from "react";
import { addDays, showDay, today, type Range } from "@/lib/format";

const MAX_DAYS = 30;
const month = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const full = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const NAV = "grid size-11 place-items-center rounded-sm text-xl hover:bg-board disabled:opacity-30 disabled:hover:bg-transparent";

function shift(first: string, by: number): string {
  const d = new Date(`${first}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 10);
}

/** Pick the first day, then the last. Convex checks the dates again when the request is sent. */
export function DateRange({ booked, value, onChange }: { booked: Range[]; value: Range | null; onChange: (range: Range) => void }) {
  const now = today();
  const last = addDays(now, 365);
  const [first, setFirst] = useState(`${now.slice(0, 7)}-01`);
  const [choosingEnd, setChoosingEnd] = useState(false);
  const isBooked = (day: string) => booked.some((b) => b.startDate <= day && day <= b.endDate);
  const blank = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const days = Array.from({ length: 31 }, (_, i) => addDays(first, i)).filter((d) => d.slice(0, 7) === first.slice(0, 7));

  function pick(day: string) {
    const extends_ = choosingEnd && value && day >= value.startDate && day < addDays(value.startDate, MAX_DAYS) && !booked.some((b) => b.startDate > value.startDate && b.startDate <= day);
    onChange({ startDate: extends_ ? value.startDate : day, endDate: day });
    setChoosingEnd(!extends_);
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={NAV} aria-label="Previous month" disabled={first <= now} onClick={() => setFirst(shift(first, -1))}>←</button>
        <p className="font-semibold" aria-live="polite">{month.format(new Date(first))}</p>
        <button type="button" className={NAV} aria-label="Next month" disabled={shift(first, 1) > last} onClick={() => setFirst(shift(first, 1))}>→</button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} aria-hidden="true" className="py-1 text-sm text-soft">{d}</span>)}
        {days.map((day, i) => {
          const taken = isBooked(day);
          const chosen = !!value && value.startDate <= day && day <= value.endDate;
          const edge = chosen && (day === value.startDate || day === value.endDate);
          return (
            <button key={day} type="button" disabled={taken || day < now || day > last} aria-pressed={chosen} aria-label={`${full.format(new Date(day))}${taken ? ", booked" : ""}`} onClick={() => pick(day)} style={i === 0 ? { gridColumnStart: blank + 1 } : undefined}
              className={`h-11 tabular-nums disabled:text-soft/70 ${taken ? "line-through decoration-2" : ""} ${edge ? "bg-ink font-bold text-white" : chosen ? "bg-board font-semibold" : "enabled:hover:bg-board"}`}>{Number(day.slice(8))}</button>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-soft" aria-live="polite">{!value ? `Choose the first day. A loan can last up to ${MAX_DAYS} days.` : choosingEnd ? `From ${showDay(value.startDate)}. Now choose the last day, or keep one day.` : "Choose another day to start again."}</p>
    </div>
  );
}
