import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCheck, ChevronLeft, ChevronRight, GraduationCap, Hash, Search, UserRound } from "lucide-react";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { useSessionScope } from "@/components/modules/timetable/SessionBar";
import { useToast } from "@/hooks/use-toast";
import { localTodayYmd } from "@/lib/localDate";
import type { ModuleActionCaps } from "@/lib/permissions";
import { fetchTeacherAssignments, type TeacherAssignment } from "@/lib/timetableApi";
import {
  fetchAcademyAttendanceDay,
  fetchAcademyAttendanceDaySummary,
  markAcademyAttendance,
  resolveUploadUrl,
  type AcademyAttendanceDay,
  type AcademyAttendanceGroupSummary,
  type AcademyStudent,
} from "@/lib/studentManagementApi";
import { cn } from "@/lib/utils";
import { MARK_BUTTONS, statusBadgeClass, statusDotClass } from "@/components/modules/attendanceTheme";

type Status = "present" | "absent" | "late" | "leave";
type ClassRow = { key: string; classId: string; className: string; sectionId: string; sectionName: string; subjects: string[] };

const LABEL: Record<Status, string> = { present: "Present", late: "Late", absent: "Absent", leave: "Leave" };
const THEMES = [
  "linear-gradient(135deg,#0739ac,#0873ed)",
  "linear-gradient(135deg,#005a4e,#0f9d7a)",
  "linear-gradient(135deg,#5b20c5,#8b5cf6)",
  "linear-gradient(135deg,#c2410c,#f59e0b)",
  "linear-gradient(135deg,#be185d,#ec4899)",
];

const refId = (r: unknown) => (r && typeof r === "object" ? String((r as { _id?: string })._id || "") : String(r || ""));
const refName = (r: unknown) => (r && typeof r === "object" ? String((r as { name?: string }).name || "") : "");
const classTitle = (n: string) => (/^class\b/i.test(n) ? n : `Class ${n}`);

function groupByClass(assignments: TeacherAssignment[]): ClassRow[] {
  const map = new Map<string, ClassRow>();
  for (const a of assignments) {
    const key = `${refId(a.class)}:${refId(a.section)}`;
    let row = map.get(key);
    if (!row) {
      row = { key, classId: refId(a.class), className: refName(a.class), sectionId: refId(a.section), sectionName: refName(a.section), subjects: [] };
      map.set(key, row);
    }
    const subject = refName(a.subject);
    if (subject && !row.subjects.includes(subject)) row.subjects.push(subject);
  }
  return [...map.values()].sort((a, b) => `${a.className} ${a.sectionName}`.localeCompare(`${b.className} ${b.sectionName}`));
}

function prettyDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
}

function recordMap(day?: AcademyAttendanceDay) {
  const m = new Map<string, Status>();
  for (const r of day?.records || []) {
    const sid = refId(r.studentId as unknown);
    if (sid) m.set(sid, r.status);
  }
  return m;
}

function useDay(row: ClassRow | null, date: string) {
  return useQuery({
    queryKey: ["academy-attendance-day", date, "teacher-mobile", row?.classId, row?.sectionId],
    queryFn: () => fetchAcademyAttendanceDay({ date, classId: row!.classId, sectionId: row!.sectionId || undefined }),
    enabled: Boolean(row),
    staleTime: 15_000,
  });
}

function shiftYmd(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Date bar: tap opens the system calendar; arrows step a day (never past today). */
function DateBar({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const today = localTodayYmd();
  const inputRef = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };
  const isToday = date >= today;
  return (
    <div className="flex h-14 items-center gap-1.5 rounded-2xl border border-[#d7e6f5] bg-white px-1.5 shadow-[0_5px_12px_#194a8112]">
      <button
        type="button"
        onClick={() => onChange(shiftYmd(date, -1))}
        aria-label="Previous day"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#0867cc] active:bg-[#EFF6FF]"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={openPicker}
        aria-label="Choose attendance date"
        className="relative flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-left active:bg-[#F8FAFC]"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#0867cc]">
          <CalendarDays className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-[#94A3B8]">{isToday ? "Today" : "Date"}</span>
          <span className="block truncate text-[14.5px] font-extrabold text-[#08215a]">{prettyDate(date)}</span>
        </span>
        <input
          ref={inputRef}
          type="date"
          value={date}
          max={today}
          onChange={(e) => e.target.value && onChange(e.target.value > today ? today : e.target.value)}
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
        />
      </button>
      <button
        type="button"
        onClick={() => onChange(shiftYmd(date, 1))}
        disabled={isToday}
        aria-label="Next day"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#0867cc] active:bg-[#EFF6FF] disabled:text-[#CBD5E1]"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}

function ClassCard({
  row,
  index,
  info,
  loading,
  onOpen,
}: {
  row: ClassRow;
  index: number;
  info?: AcademyAttendanceGroupSummary;
  loading: boolean;
  onOpen: () => void;
}) {
  const dayQ = { isLoading: loading && !info };
  const total = info?.total ?? 0;
  const marked = info?.marked ?? 0;
  const s = info?.summary;
  const pct = total ? Math.round((Math.min(marked, total) / total) * 100) : 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative w-full overflow-hidden rounded-[24px] p-4 text-left text-white shadow-[0_10px_24px_#123f8238] active:scale-[0.99]"
      style={{ background: THEMES[index % THEMES.length] }}
    >
      <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
      <div className="relative flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20">
          <GraduationCap className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[21px] font-extrabold leading-tight">{classTitle(row.className)}</span>
          <span className="mt-0.5 block text-[14px] font-bold text-white/85">Section {row.sectionName || "—"}</span>
        </span>
        <ChevronRight className="mt-3 h-5 w-5 shrink-0 text-white/80" />
      </div>
      <div className="relative mt-3">
        <div className="flex items-center justify-between text-[12.5px] font-bold">
          <span>{dayQ.isLoading ? "Loading…" : `${Math.min(marked, total)}/${total} marked`}</span>
          <span>{dayQ.isLoading ? "" : `${pct}%`}</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/25">
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="relative mt-3 grid grid-cols-4 gap-1.5 border-t border-white/20 pt-3 text-center">
        {(
          [
            ["Present", s?.present, "present"],
            ["Late", s?.late, "late"],
            ["Absent", s?.absent, "absent"],
            ["Leave", s?.leave, "leave"],
          ] as const
        ).map(([k, v, st]) => (
          <span key={k} className="rounded-xl bg-white py-1.5 text-[#0F172A]">
            <span className="block text-[17px] font-extrabold leading-none">{dayQ.isLoading ? "…" : v ?? 0}</span>
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
              <span className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(st))} aria-hidden />
              {k}
            </span>
          </span>
        ))}
      </div>
    </button>
  );
}

function Avatar({ s }: { s: AcademyStudent }) {
  const photo = s.photoImage ? resolveUploadUrl(s.photoImage) : "";
  const init = (s.studentName || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#DBEAFE] bg-[#EFF6FF] text-[14px] font-extrabold text-[#0863c5]">
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : init}
    </span>
  );
}

function ClassAttendance({
  row,
  index,
  date,
  setDate,
  canMark,
}: {
  row: ClassRow;
  index: number;
  date: string;
  setDate: (d: string) => void;
  canMark: boolean;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const dayQ = useDay(row, date);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState<Record<string, Status>>({});

  const day = dayQ.data;
  const saved = useMemo(() => recordMap(day), [day]);
  const statusOf = (id: string): Status | undefined => pending[id] || saved.get(id);
  const offIds = useMemo(() => new Set([...(day?.offDayStudentIds || []), ...(day?.holidayStudentIds || [])]), [day]);
  const students = useMemo(() => {
    const list = [...(day?.students || [])].sort((a, b) =>
      String(a.rollNumber || a.studentName).localeCompare(String(b.rollNumber || b.studentName), undefined, { numeric: true }),
    );
    const q = search.trim().toLowerCase();
    return q ? list.filter((s) => [s.studentName, s.rollNumber, s.fatherName].some((v) => String(v || "").toLowerCase().includes(q))) : list;
  }, [day?.students, search]);

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, leave: 0, unmarked: 0 };
    for (const s of day?.students || []) {
      const st = pending[s._id] || saved.get(s._id);
      if (st) c[st] += 1;
      else if (!offIds.has(s._id)) c.unmarked += 1;
    }
    return c;
  }, [day?.students, pending, saved, offIds]);

  const markMut = useMutation({
    mutationFn: (entries: { studentId: string; status: Status }[]) => markAcademyAttendance({ date, entries }),
    onMutate: (entries) => setPending((p) => ({ ...p, ...Object.fromEntries(entries.map((e) => [e.studentId, e.status])) })),
    onSuccess: async (_d, entries) => {
      await qc.invalidateQueries({ queryKey: ["academy-attendance-day", date] });
      qc.invalidateQueries({ queryKey: ["academy-attendance-summary"] });
      setPending((p) => {
        const next = { ...p };
        entries.forEach((e) => delete next[e.studentId]);
        return next;
      });
      if (entries.length > 1) toast({ title: `${entries.length} students marked present` });
    },
    onError: (e: Error, entries) => {
      setPending((p) => {
        const next = { ...p };
        entries.forEach((en) => delete next[en.studentId]);
        return next;
      });
      toast({ title: "Could not save attendance", description: e.message, variant: "destructive" });
    },
  });

  const closed = day?.holiday ? `Holiday: ${day.holidayName || "school closed"}` : day?.offDay ? `${day.offDayName || "This day"} is not a working day` : "";
  const unmarkedIds = (day?.students || []).filter((s) => !statusOf(s._id) && !offIds.has(s._id)).map((s) => s._id);
  const total = day?.students?.length ?? 0;

  return (
    <div className="space-y-3.5">
      <section className="relative overflow-hidden rounded-[24px] p-4 text-white shadow-[0_10px_24px_#123f8238]" style={{ background: THEMES[index % THEMES.length] }}>
        <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
        <h2 className="relative text-[24px] font-extrabold leading-tight">{classTitle(row.className)}</h2>
        <p className="relative text-[14px] font-bold text-white/85">
          Section {row.sectionName || "—"} · {total} students
        </p>
        <div className="relative mt-3 grid grid-cols-5 gap-1.5 text-center">
          {(
            [
              ["Present", counts.present, "present"],
              ["Late", counts.late, "late"],
              ["Absent", counts.absent, "absent"],
              ["Leave", counts.leave, "leave"],
              ["Left", counts.unmarked, ""],
            ] as const
          ).map(([k, v, st]) => (
            <span key={k} className="rounded-xl bg-white py-1.5 text-[#0F172A]">
              <span className="block text-[17px] font-extrabold leading-none">{dayQ.isLoading ? "…" : v}</span>
              <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
                <span className={cn("h-1.5 w-1.5 rounded-full", st ? statusDotClass(st) : "bg-slate-300")} aria-hidden />
                {k}
              </span>
            </span>
          ))}
        </div>
      </section>

      <DateBar date={date} onChange={(d) => { setPending({}); setDate(d); }} />

      {closed ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] font-semibold text-amber-800">{closed} — attendance can&apos;t be marked.</p>
      ) : null}
      {!canMark ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[13px] font-semibold text-slate-600">You can view attendance here but not mark it.</p>
      ) : null}

      {canMark && !closed && unmarkedIds.length > 0 ? (
        <button
          type="button"
          disabled={markMut.isPending}
          onClick={() => markMut.mutate(unmarkedIds.map((studentId) => ({ studentId, status: "present" as const })))}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-[15px] font-extrabold text-primary-foreground shadow-[0_8px_18px_rgba(15,23,42,0.18)] disabled:opacity-60"
        >
          <CheckCheck className="h-5 w-5" />
          Mark remaining {unmarkedIds.length} present
        </button>
      ) : null}

      <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
        <Search className="h-5 w-5 text-[#94A3B8]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or roll no…"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
        />
      </label>

      {dayQ.isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[104px] animate-pulse rounded-[20px] bg-white" />
          ))}
        </div>
      ) : dayQ.isError ? (
        <p className="rounded-2xl bg-red-50 px-4 py-6 text-center text-[14px] font-semibold text-red-700">{(dayQ.error as Error)?.message || "Could not load attendance."}</p>
      ) : students.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <UserRound className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">{search ? "No student matches your search" : "No students in this class"}</p>
        </div>
      ) : (
        <ul className="space-y-2.5" aria-label="Students">
          {students.map((s) => {
            const st = statusOf(s._id);
            const off = offIds.has(s._id);
            const disabled = !canMark || Boolean(closed) || off;
            return (
              <li key={s._id} className="rounded-[20px] border border-[#E2E8F0] bg-white px-3.5 py-3 shadow-[0_5px_14px_rgba(15,23,42,0.05)]">
                <div className="flex items-center gap-3">
                  <Avatar s={s} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words leading-snug text-[15.5px] font-extrabold text-[#08215a]">{s.studentName}</span>
                    {s.fatherName ? (
                      <span className="block break-words leading-snug text-[12.5px] font-medium text-[#64748B]">Father: {s.fatherName}</span>
                    ) : null}
                    <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] font-semibold text-[#64748B]">
                      <Hash className="h-3.5 w-3.5 shrink-0" />
                      {s.rollNumber || "No roll number"}
                    </span>
                  </span>
                  <span
                    data-status-badge
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-bold",
                      statusBadgeClass(off ? "off" : st || ""),
                    )}
                  >
                    <span className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(off ? "off" : st || ""))} aria-hidden />
                    {off ? "Off day" : st ? LABEL[st] : "Not marked"}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5" role="group" aria-label={`Mark ${s.studentName}`}>
                  {MARK_BUTTONS.map((btn) => (
                    <button
                      key={btn.status}
                      type="button"
                      disabled={disabled}
                      aria-pressed={st === btn.status}
                      aria-label={LABEL[btn.status]}
                      onClick={() => st !== btn.status && markMut.mutate([{ studentId: s._id, status: btn.status }])}
                      className={cn(
                        "h-10 rounded-xl border text-[14px] font-bold transition-colors disabled:opacity-40",
                        st === btn.status ? btn.on : btn.off,
                      )}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Teacher phone attendance: assigned classes as cards → tap a class → mark each student. */
export default function TeacherMobileAttendance({ caps }: { caps: ModuleActionCaps }) {
  const { sessionId, apiSessionId } = usePanelSession();
  const { writable } = useSessionScope(sessionId);
  const canMark = writable && (caps.canCreate || caps.canEdit);
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(localTodayYmd());

  const assignmentsQ = useQuery({
    queryKey: ["my-teacher-assignments", apiSessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId: apiSessionId! }),
    enabled: Boolean(apiSessionId),
    staleTime: 60_000,
  });
  const rows = useMemo(() => groupByClass(assignmentsQ.data || []), [assignmentsQ.data]);
  // One request for every class card (instead of one per class).
  const summaryQ = useQuery({
    queryKey: ["academy-attendance-day", date, "teacher-mobile-summary", rows.map((r) => r.key).join(",")],
    queryFn: () =>
      fetchAcademyAttendanceDaySummary({
        date,
        groups: rows.map((r) => ({ classId: r.classId, sectionId: r.sectionId || undefined })),
      }),
    enabled: rows.length > 0,
    staleTime: 15_000,
  });
  const openKey = params.get("class") || "";
  const index = rows.findIndex((r) => r.key === openKey);

  const setClass = (key: string | null) => {
    const next = new URLSearchParams(params);
    if (key) next.set("class", key);
    else next.delete("class");
    setParams(next);
    document.querySelector("main")?.scrollTo({ top: 0 });
  };

  return (
    <div className="px-4 py-4">
      {index >= 0 ? (
        <ClassAttendance row={rows[index]} index={index} date={date} setDate={setDate} canMark={canMark} />
      ) : (
        <div className="space-y-3.5">
          <DateBar date={date} onChange={setDate} />
          {assignmentsQ.isLoading ? (
            <div className="h-40 animate-pulse rounded-[24px] bg-white" />
          ) : rows.length === 0 ? (
            <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
              <GraduationCap className="mx-auto h-8 w-8 text-[#94A3B8]" />
              <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">No classes assigned to you yet</p>
            </div>
          ) : (
            rows.map((row, i) => (
              <ClassCard
                key={row.key}
                row={row}
                index={i}
                info={summaryQ.data?.find((g) => g.classId === row.classId && (g.sectionId || "") === (row.sectionId || ""))}
                loading={summaryQ.isLoading}
                onOpen={() => setClass(row.key)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
