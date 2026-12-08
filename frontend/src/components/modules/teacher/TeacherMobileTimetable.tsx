import { useMemo, useState } from "react";
import { CalendarClock, Clock3, Coffee, DoorOpen, Users } from "lucide-react";
import type { Weekday } from "@/lib/configApi";
import type { ScheduleSlot } from "@/lib/timetableApi";
import { cn } from "@/lib/utils";

const DAY_LABELS: Record<Weekday, string> = {
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
  sunday: "Sun",
};
const DAY_FULL: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
const STRIPES = ["bg-[#0867cc]", "bg-[#16A34A]", "bg-[#7C3AED]", "bg-[#EA580C]", "bg-[#DB2777]", "bg-[#0891B2]"];
const WEEK: Weekday[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function minutesOf(raw?: string | null): number | null {
  if (!raw) return null;
  const t = String(raw).trim();
  const ampm = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampm) {
    let h = Number(ampm[1]);
    if (ampm[3].toUpperCase() === "PM" && h < 12) h += 12;
    if (ampm[3].toUpperCase() === "AM" && h === 12) h = 0;
    return h * 60 + Number(ampm[2]);
  }
  const m = t.match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function clock(mins: number) {
  const h = Math.floor(mins / 60) % 24;
  return `${h % 12 || 12}:${String(mins % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function timeRange(slot: ScheduleSlot) {
  const a = minutesOf(slot.startTime);
  const b = minutesOf(slot.endTime);
  if (a == null || b == null) return [slot.startTime, slot.endTime].filter(Boolean).join(" – ") || "—";
  return `${clock(a)} – ${clock(b)}`;
}

function periodNumber(slot: ScheduleSlot, fallback: number) {
  const fromLabel = String(slot.periodLabel || "").match(/\d+/);
  return fromLabel ? fromLabel[0] : String(slot.periodOrder ?? fallback);
}

function refName(ref: unknown) {
  return ref && typeof ref === "object" && "name" in ref ? String((ref as { name?: string }).name || "") : "";
}

function nowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

/** Teacher phone timetable — day chips and one card per lesson (same look as the parent app). */
export default function TeacherMobileTimetable({
  slots,
  loading,
  days,
  name,
}: {
  slots: ScheduleSlot[];
  loading: boolean;
  days: Weekday[];
  name?: string;
}) {
  const today = WEEK[new Date().getDay()];
  const [day, setDay] = useState<Weekday>(days.includes(today) ? today : days[0] || "monday");

  const byDay = useMemo(() => {
    const map = new Map<Weekday, ScheduleSlot[]>();
    for (const d of days) map.set(d, []);
    for (const s of slots) map.get(s.day as Weekday)?.push(s);
    for (const list of map.values()) {
      list.sort((a, b) => (minutesOf(a.startTime) ?? (a.periodOrder ?? 0) * 100) - (minutesOf(b.startTime) ?? (b.periodOrder ?? 0) * 100));
    }
    return map;
  }, [slots, days]);

  const lessons = byDay.get(day) || [];
  const weekTotal = [...byDay.values()].reduce((n, l) => n + l.length, 0);
  const classes = new Set(slots.map((s) => `${refName(s.class)} ${refName(s.section)}`.trim())).size;
  const isToday = day === today;
  const now = nowMinutes();

  return (
    <div className="space-y-3.5">
      <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
        <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20">
            <CalendarClock className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-white/75">My timetable</p>
            <p className="truncate text-[19px] font-extrabold">{name || "Teacher"}</p>
          </div>
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-2">
          {[
            ["This week", loading ? "…" : weekTotal],
            [DAY_FULL[day], loading ? "…" : lessons.length],
            ["Classes", loading ? "…" : classes],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-2xl bg-white/15 px-2 py-2 text-center">
              <p className="text-[20px] font-extrabold leading-none">{v}</p>
              <p className="mt-1 truncate text-[11.5px] font-bold text-white/80">{k}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Day">
        {days.map((d) => {
          const active = d === day;
          const count = byDay.get(d)?.length || 0;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDay(d)}
              className={cn(
                "flex h-14 min-w-[56px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 text-[13px] font-bold",
                active ? "bg-[#0867cc] text-white shadow-[0_6px_14px_#0867cc40]" : "border border-[#E2E8F0] bg-white text-[#64748B]",
              )}
            >
              {DAY_LABELS[d]}
              <span className={cn("mt-0.5 text-[11px] font-extrabold", active ? "text-white/85" : count ? "text-[#0867cc]" : "text-[#CBD5E1]")}>
                {count ? `${count} class${count === 1 ? "" : "es"}` : "Free"}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[84px] animate-pulse rounded-[18px] bg-white" />
          ))}
        </div>
      ) : lessons.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <Coffee className="mx-auto h-8 w-8 text-[#D97706]" />
          <p className="mt-2 text-[16px] font-extrabold text-[#08215a]">No classes on {DAY_FULL[day]}</p>
          <p className="mt-0.5 text-[13px] font-medium text-[#64748B]">You have no lessons on your timetable this day.</p>
        </div>
      ) : (
        <ul className="space-y-2.5" aria-label={`${DAY_FULL[day]} lessons`}>
          {lessons.map((slot, i) => {
            const a = minutesOf(slot.startTime);
            const b = minutesOf(slot.endTime);
            const status = !isToday || a == null || b == null ? null : now >= b ? "done" : now >= a ? "now" : null;
            const room = refName(slot.room);
            const cls = [refName(slot.class), refName(slot.section) && `Section ${refName(slot.section)}`].filter(Boolean).join(" · ");
            return (
              <li key={slot._id}>
                <article
                  className={cn(
                    "flex overflow-hidden rounded-[18px] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.06)]",
                    status === "now" && "ring-2 ring-[#16A34A]",
                    status === "done" && "opacity-60",
                  )}
                >
                  <div className={cn("flex w-[58px] shrink-0 flex-col items-center justify-center text-white", STRIPES[i % STRIPES.length])}>
                    <span className="text-[10px] font-bold tracking-[0.08em]">PER</span>
                    <span className="text-[22px] font-extrabold leading-none">{periodNumber(slot, i + 1)}</span>
                  </div>
                  <div className="min-w-0 flex-1 px-3 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-[16px] font-extrabold text-[#1F2937]">{slot.subject?.name || "Lesson"}</p>
                      {status === "now" ? (
                        <span className="shrink-0 rounded-full bg-[#16A34A] px-2.5 py-0.5 text-[11px] font-extrabold text-white">Now</span>
                      ) : status === "done" ? (
                        <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-extrabold text-[#64748B]">Done</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] font-semibold text-[#334155]">
                      <Users className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                      {cls || "Class"}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] font-semibold">
                      <span className="inline-flex items-center gap-1 text-[#0867cc]">
                        <Clock3 className="h-3.5 w-3.5 shrink-0" />
                        {timeRange(slot)}
                      </span>
                      {room ? (
                        <span className="inline-flex items-center gap-1 text-[#64748B]">
                          <DoorOpen className="h-3.5 w-3.5 shrink-0" />
                          {room}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
