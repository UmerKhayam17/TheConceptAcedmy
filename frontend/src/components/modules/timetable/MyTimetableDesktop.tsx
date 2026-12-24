import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useMemo, useState } from "react";
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Clock, GraduationCap, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Weekday } from "@/lib/configApi";
import type { PeriodSlot, PeriodTemplate, ScheduleSlot } from "@/lib/timetableApi";
import { cn } from "@/lib/utils";
import AcademyPeriodSheet, { weekRowsFromSlots } from "./AcademyPeriodSheet";
import { DAY_FULL_LABELS } from "./constants";
import { addDays, classKey, classLabel, formatWeekRange, startOfWeekMonday } from "./my-schedule/dateUtils";

const periodIdOf = (s: ScheduleSlot) =>
  typeof s.periodId === "object" && s.periodId ? String((s.periodId as { _id?: string })._id || "") : String(s.periodId || "");

/** The teacher's period columns, built from their own lessons (id, label, times, order). */
function periodsFromSlots(slots: ScheduleSlot[]): PeriodSlot[] {
  const map = new Map<string, PeriodSlot>();
  slots.forEach((s) => {
    const id = periodIdOf(s);
    if (!id || map.has(id)) return;
    map.set(id, {
      _id: id,
      order: Number(s.periodOrder ?? 0) || 0,
      label: s.periodLabel || "Period",
      startTime: s.startTime || "",
      endTime: s.endTime || "",
      type: "lecture",
    });
  });
  return [...map.values()].sort((a, b) => a.order - b.order || a.startTime.localeCompare(b.startTime));
}

/**
 * Desktop "My Timetable" in the admin Section Dashboard style: breadcrumb, header, stat tiles,
 * filter card and the same Class Board–style period sheet (cells show class · section).
 */
export default function MyTimetableDesktop({
  slots,
  loading,
  days,
  templates = [],
  templateIds = [],
}: {
  slots: ScheduleSlot[];
  loading: boolean;
  days: Weekday[];
  /** Period templates of the session; the ones used by the teacher's sections give all periods. */
  templates?: PeriodTemplate[];
  templateIds?: string[];
}) {
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [viewMode, setViewMode] = useState<"week" | "day">("week");
  const todayKey = (["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as Weekday[])[new Date().getDay()];
  const [day, setDay] = useState<Weekday>(days.includes(todayKey) ? todayKey : days[0]);
  const [classFilter, setClassFilter] = useSavedFilter("my-schedule", "classFilter", "all");
  const [subjectFilter, setSubjectFilter] = useSavedFilter("my-schedule", "subjectFilter", "all");

  const classOptions = useMemo(() => {
    const m = new Map<string, string>();
    slots.forEach((s) => {
      const k = classKey(s);
      if (k && k !== ":") m.set(k, classLabel(s));
    });
    return [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [slots]);
  const subjectOptions = useMemo(() => {
    const m = new Map<string, string>();
    slots.forEach((s) => {
      if (s.subject?._id && !s.subject.deleted && s.subject._id !== "deleted") m.set(s.subject._id, s.subject.name || "Untitled");
    });
    return [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [slots]);

  const filtered = useMemo(
    () =>
      slots.filter(
        (s) => (classFilter === "all" || classKey(s) === classFilter) && (subjectFilter === "all" || s.subject?._id === subjectFilter),
      ),
    [slots, classFilter, subjectFilter],
  );
  const periods = useMemo(() => {
    const used = new Set(templateIds.filter(Boolean));
    const fromTemplates = new Map<string, PeriodSlot>();
    templates
      .filter((t) => used.has(t._id))
      .forEach((t) => (t.slots || []).filter((p) => p.type === "lecture").forEach((p) => fromTemplates.set(p._id, p)));
    // Fall back to the periods of the teacher's own lessons when templates aren't available.
    const list = fromTemplates.size ? [...fromTemplates.values()] : periodsFromSlots(slots);
    return list.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.order - b.order);
  }, [templates, templateIds, slots]);
  const dateByDay = useMemo(() => {
    const out: Partial<Record<Weekday, Date>> = {};
    const order: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
    order.forEach((d, i) => (out[d] = addDays(weekStart, i)));
    return out;
  }, [weekStart]);
  const rows = useMemo(() => {
    const all = weekRowsFromSlots(filtered, days, dateByDay);
    return viewMode === "day" ? all.filter((r) => r.key === day) : all;
  }, [filtered, days, dateByDay, viewMode, day]);

  // Stats
  const classCount = new Set(slots.map((s) => classKey(s)).filter((k) => k && k !== ":")).size;
  const subjectCount = subjectOptions.length;
  const perDay = days.map((d) => ({ d, n: slots.filter((s) => s.day === d).length }));
  const busiest = perDay.reduce((a, b) => (b.n > a.n ? b : a), { d: days[0], n: 0 });
  const tiles = [
    { label: "Lessons / week", value: slots.length, hint: "Periods you teach", Icon: CalendarDays, tone: "bg-blue-50 text-blue-600" },
    { label: "Classes", value: classCount, hint: "Class · section pairs", Icon: GraduationCap, tone: "bg-emerald-50 text-emerald-600" },
    { label: "Subjects", value: subjectCount, hint: "Subjects you teach", Icon: BookOpen, tone: "bg-violet-50 text-violet-600" },
    { label: "Busiest day", value: busiest.n ? DAY_FULL_LABELS[busiest.d] : "—", hint: busiest.n ? `${busiest.n} lesson${busiest.n === 1 ? "" : "s"}` : "No lessons yet", Icon: Clock, tone: "bg-amber-50 text-amber-600" },
  ];
  const selectCls = "mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm";

  return (
    <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      {/* Same header card as My Classes / My Subjects / Report Card */}
      <div className="rounded-xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04] px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <CalendarDays className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-tight tracking-tight text-[#1a2b4b] sm:text-xl">My Timetable</h2>
              <p className="mt-0.5 max-w-md text-xs leading-snug text-slate-500 sm:text-sm">
                Your weekly teaching schedule — every period of the day, with the subject, class · section and room.
              </p>
            </div>
          </div>
          <div className="max-w-[14rem] shrink-0 rounded-lg bg-primary/10 px-3 py-2">
            <p className="text-xs italic leading-snug text-[#1a2b4b]/80 sm:text-sm">
              <span className="mr-1 font-serif text-base not-italic leading-none text-primary">&ldquo;</span>
              Education is the key to a better tomorrow.
              <span className="ml-0.5 font-serif text-base not-italic leading-none text-primary">&rdquo;</span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="flex items-center gap-3 rounded-xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04] p-4">
            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", t.tone)}>
              <t.Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{t.label}</p>
              <p className="truncate text-xl font-bold leading-tight text-[#1a2b4b] tabular-nums">{loading ? "…" : t.value}</p>
              <p className="truncate text-xs text-slate-500">{t.hint}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-3 rounded-xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04] px-4 py-3 sm:flex sm:flex-wrap sm:items-end">
        <div className="w-full min-w-0 sm:w-auto sm:min-w-[200px]">
          <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Class</Label>
          <select aria-label="Class" className={selectCls} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="all">All my classes</option>
            {classOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div className="w-full min-w-0 sm:w-auto sm:min-w-[180px]">
          <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Subject</Label>
          <select aria-label="Subject" className={selectCls} value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="all">All subjects</option>
            {subjectOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="w-full min-w-0 sm:w-auto">
          <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">View</Label>
          <div className="mt-1 grid h-10 grid-cols-2 gap-1 rounded-lg border bg-muted/40 p-1 sm:w-48" role="tablist" aria-label="View">
            {(["week", "day"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={viewMode === m}
                onClick={() => setViewMode(m)}
                className={cn("rounded-md text-sm font-medium", viewMode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}
              >
                {m === "week" ? "Week" : "Day"}
              </button>
            ))}
          </div>
        </div>
        <ClearFiltersButton scope="my-schedule" />
        <div className="flex items-center gap-2 sm:ml-auto">
          <Button type="button" variant="outline" size="icon" className="h-10 w-10" aria-label="Previous week" onClick={() => setWeekStart((w) => addDays(w, -7))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[150px] rounded-lg border bg-background px-3 py-2 text-center text-sm font-medium">
            {formatWeekRange(weekStart, days.length)}
          </span>
          <Button type="button" variant="outline" size="icon" className="h-10 w-10" aria-label="Next week" onClick={() => setWeekStart((w) => addDays(w, 7))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {viewMode === "day" ? (
        <div className="flex flex-wrap gap-1.5">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDay(d)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                day === d ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted",
              )}
            >
              {DAY_FULL_LABELS[d].slice(0, 3)}
            </button>
          ))}
        </div>
      ) : null}

      <Card className="overflow-hidden rounded-xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]">
        {loading ? (
          <p className="p-8 text-sm text-muted-foreground">Loading your timetable…</p>
        ) : !slots.length ? (
          <p className="p-8 text-sm text-muted-foreground">No classes scheduled for you in this session.</p>
        ) : (
          <AcademyPeriodSheet
            periods={periods}
            rows={rows}
            firstColumnHeader="Day"
            showClass
            emptyMessage="No lessons match these filters."
          />
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-4 px-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-emerald-600" /> Shared / Combined Lesson
        </span>
        <span className="inline-flex items-center gap-1.5 text-violet-600">Parallel (Bio/Comp)</span>
      </div>
    </div>
  );
}
