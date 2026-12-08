import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  Home,
  Megaphone,
  Menu,
  NotebookPen,
  UserRound,
  UsersRound,
} from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { isAllSessions } from "@/lib/configApi";
import { resolveUploadUrl } from "@/lib/api";
import { fetchMyTeacherSchedule, fetchTeacherAssignments } from "@/lib/timetableApi";
import { fetchAcademyStudents } from "@/lib/studentManagementApi";
import { fetchAppointmentSummary } from "@/lib/appointmentsApi";
import { groupAssignmentsIntoClasses, toScheduleRows, weekdayFromDate, type ScheduleRow } from "@/lib/teacherDashboard";
import { PromoCarousel, type PromoSlide } from "@/components/modules/parent/ParentMobileHome";
import { cn } from "@/lib/utils";
import { useTeacherNav } from "./useTeacherNav";

const SLIDES: PromoSlide[] = [
  {
    label: "Teacher's Note",
    title: (
      <>
        Teach Today.
        <br />
        Inspire Tomorrow.
      </>
    ),
    body: "Every lesson you give shapes a future.",
  },
  {
    label: "Daily Reminder",
    title: (
      <>
        Small Lessons.
        <br />
        Big Impact.
      </>
    ),
    body: "Consistency in class builds confident students.",
  },
  {
    label: "Classroom Tip",
    title: (
      <>
        Listen First.
        <br />
        Then Guide.
      </>
    ),
    body: "Students learn best when they feel heard.",
  },
];

type Tile = { id: string; label: string; Icon: LucideIcon; color: string; ink: string };
const TILES: Tile[] = [
  { id: "my-classes", label: "My Classes", Icon: BookOpen, color: "#c9f2d5", ink: "#005a4e" },
  { id: "attendance", label: "Attendance", Icon: ClipboardCheck, color: "#ffe1a3", ink: "#eb5300" },
  { id: "class-tests", label: "Tests & Marks", Icon: NotebookPen, color: "#c7e1f7", ink: "#125bc7" },
  { id: "timetable-mine", label: "Timetable", Icon: CalendarClock, color: "#e9c1f4", ink: "#5b20c5" },
  { id: "announcements", label: "Notice Board", Icon: Megaphone, color: "#f8c8d6", ink: "#d9165b" },
  { id: "parent-meetings", label: "Meetings", Icon: CalendarDays, color: "#d6f0bb", ink: "#087645" },
];

type Row = { id: string; label: string; hint: string; Icon: LucideIcon; wrap: string; icon: string };
const ROWS: Row[] = [
  { id: "term-results", label: "Exams", hint: "Mid-term & final exam marks", Icon: GraduationCap, wrap: "bg-[#DBEAFE]", icon: "text-[#0867cc]" },
  { id: "date-sheet", label: "Date Sheet", hint: "Upcoming test & exam dates", Icon: FileText, wrap: "bg-[#E0E7FF]", icon: "text-[#4338CA]" },
  { id: "report-card", label: "Report Card", hint: "Students' result cards", Icon: FileText, wrap: "bg-[#D1FAE5]", icon: "text-[#047857]" },
  { id: "my-students", label: "My Students", hint: "Students in your classes", Icon: UsersRound, wrap: "bg-[#FCE7F3]", icon: "text-[#BE185D]" },
  { id: "academic-calendar", label: "Academic Calendar", hint: "Holidays, events & important dates", Icon: CalendarRange, wrap: "bg-[#FEF3C7]", icon: "text-[#B45309]" },
  { id: "staff-attendance", label: "My Attendance", hint: "Your check-in & check-out record", Icon: Clock, wrap: "bg-[#BBF7D0]", icon: "text-[#16A34A]" },
];

function getGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Karachi", hour: "numeric", hourCycle: "h23" }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function todayLabel() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "2-digit", month: "short" })
    .format(new Date())
    .replace(",", "");
}

const STATUS_CHIP: Record<ScheduleRow["status"], { text: string; cls: string }> = {
  ongoing: { text: "Now", cls: "bg-[#16A34A] text-white" },
  upcoming: { text: "Next", cls: "bg-[#DBEAFE] text-[#0867cc]" },
  completed: { text: "Done", cls: "bg-[#F1F5F9] text-[#64748B]" },
};

function TodayClasses({ rows, loading, href }: { rows: ScheduleRow[]; loading: boolean; href?: string }) {
  return (
    <section className="mt-4 overflow-hidden rounded-[24px] border border-[#d7e6f5] bg-white shadow-[0_8px_20px_#194a8120]">
      <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
        <p className="text-[16px] font-extrabold text-[#08215a]">Today&apos;s Classes</p>
        {href ? (
          <Link to={href} className="text-[13px] font-bold text-[#0867cc]">
            Full timetable
          </Link>
        ) : null}
      </div>
      {loading ? (
        <div className="mx-4 mb-4 h-16 animate-pulse rounded-2xl bg-[#F1F5F9]" />
      ) : rows.length === 0 ? (
        <p className="px-4 pb-4 text-[13.5px] font-medium text-[#64748B]">No classes on your timetable today.</p>
      ) : (
        <ul className="pb-1.5">
          {rows.map((row, i) => {
            const chip = STATUS_CHIP[row.status];
            return (
              <li
                key={row.id}
                className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-[#EEF2F6]", row.status === "ongoing" && "bg-[#F0FDF4]")}
              >
                <span className="w-[74px] shrink-0 text-[12.5px] font-bold leading-tight text-[#334155]">{row.timeLabel}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-extrabold text-[#08215a]">{row.subject}</span>
                  <span className="block truncate text-[12.5px] font-semibold text-[#0863c5]">
                    {row.classLabel}
                    {row.room && row.room !== "—" ? ` · ${row.room}` : ""}
                  </span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold", chip.cls)}>{chip.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function TeacherMobileHome({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const { setOpenMobile } = useSidebar();
  const nav = useTeacherNav();
  const { sessionId, apiSessionId } = usePanelSession();
  const hasSession = Boolean(apiSessionId) && !isAllSessions(sessionId);
  const [greeting, setGreeting] = useState(getGreeting);
  useEffect(() => {
    const timer = window.setInterval(() => setGreeting(getGreeting()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const scheduleQ = useQuery({
    queryKey: ["teacher-dashboard-schedule", apiSessionId],
    queryFn: () => fetchMyTeacherSchedule(apiSessionId!),
    enabled: hasSession,
    retry: false,
    staleTime: 60_000,
  });
  const assignmentsQ = useQuery({
    queryKey: ["teacher-dashboard-assignments", apiSessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId: apiSessionId! }),
    enabled: hasSession,
    retry: false,
    staleTime: 60_000,
  });
  const studentsQ = useQuery({
    queryKey: ["teacher-mobile-student-count", apiSessionId],
    queryFn: () => fetchAcademyStudents({ page: 1, limit: 1, status: "active", sessionId: apiSessionId }),
    enabled: hasSession,
    retry: false,
    staleTime: 60_000,
  });
  const meetingsQ = useQuery({
    queryKey: ["appointments", "summary"],
    queryFn: fetchAppointmentSummary,
    enabled: nav.has("parent-meetings"),
    retry: false,
    staleTime: 30_000,
  });

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  }, []);
  const todayRows = useMemo(() => {
    const day = weekdayFromDate(today);
    return toScheduleRows((scheduleQ.data?.slots || []).filter((s) => s.day === day), today);
  }, [scheduleQ.data?.slots, today]);
  const classCount = useMemo(() => groupAssignmentsIntoClasses(assignmentsQ.data || [], {}).length, [assignmentsQ.data]);
  const studentCount = studentsQ.data?.pagination?.total ?? studentsQ.data?.students?.length;
  const pendingMeetings = meetingsQ.data?.pending || 0;

  const photo = avatarUrl ? resolveUploadUrl(avatarUrl) : "";
  const profileHref = nav.get("profile")?.href;
  const tiles = TILES.filter((t) => nav.has(t.id));
  const rows = ROWS.filter((r) => nav.has(r.id));
  const stats = [
    { label: "Classes today", value: hasSession ? todayRows.length : "—" },
    { label: "My classes", value: hasSession ? classCount : "—" },
    { label: "Students", value: hasSession && studentCount != null ? studentCount : "—" },
  ];

  return (
    <div className="min-h-full overflow-x-hidden bg-[linear-gradient(180deg,#e7f4ff_0%,#f7fbff_78%)] pb-6 text-[#081c4d]">
      <header className="relative h-[320px] overflow-hidden bg-[radial-gradient(circle_at_70%_24%,#1674ee80,transparent_34%),linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] px-[19px] pt-[calc(var(--safe-top)+0.35rem)] text-white">
        <div className="pointer-events-none absolute -left-[34px] -top-[70px] h-[124px] w-[252px] -rotate-[10deg] rounded-[0_0_80%_45%] bg-[linear-gradient(145deg,#2995ff99,#086ce300)]" />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 430 260" preserveAspectRatio="none" aria-hidden>
          <path d="M-8 207c104 5 186 17 277-22 70-30 107-82 172-107v182H-8v-53Z" fill="#062d91" fillOpacity=".72" />
          <path d="M-8 256c103-25 188-8 277-50 68-32 107-88 172-110v164H-8v-4Z" fill="#ffb900" />
          <path d="M-8 260c105-20 192-8 278-42 75-30 105-78 171-102v144H-8Z" fill="#ffd52a" />
          <path d="M-8 260c111-12 198-5 280-32 70-23 105-71 169-91v123H-8Z" fill="#f8fcff" />
          <path d="M204 260c69-6 111-20 149-46 32-22 55-31 88-39v85H204Z" fill="#dbeeff" />
        </svg>
        <div
          className="pointer-events-none absolute right-[91px] top-[15px] h-[59px] w-[60px] opacity-[0.56]"
          style={{ backgroundImage: "radial-gradient(circle,#48b9ff 2.2px,transparent 2.8px)", backgroundSize: "14px 14px" }}
        />

        <nav className="relative z-[3] flex items-start justify-between" aria-label="Dashboard actions">
          <button
            type="button"
            onClick={() => setOpenMobile(true)}
            aria-label="Open menu"
            className="grid h-12 w-12 place-items-center rounded-[15px] border-0 bg-[linear-gradient(145deg,#4aa4ff,#1262d8_65%,#0751c5)] text-white shadow-[inset_0_1px_3px_#ffffff70,0_7px_14px_#001d6b45]"
          >
            <Menu className="h-[22px] w-[22px]" strokeWidth={2.1} />
          </button>
          <Link
            to={profileHref || "/panel/teacher"}
            aria-label="My profile"
            className="grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-white bg-[linear-gradient(145deg,#b439ef,#5e17d3_58%,#30129c)] text-white shadow-[inset_0_1px_3px_#ffffff80,0_7px_16px_#11115b4f]"
          >
            {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-6 w-6" strokeWidth={1.8} />}
          </Link>
        </nav>

        <div className="relative z-[2] mt-3.5">
          <p className="m-0 text-[13px] font-extrabold uppercase tracking-[0.105em]">{greeting}</p>
          <h1
            className="mt-0.5 max-w-full break-words text-[clamp(29px,8.6vw,38px)] font-extrabold uppercase leading-[1.03] tracking-[-0.045em]"
            style={{ textShadow: "0 3px 9px #001a6940" }}
          >
            {name || "Teacher"}
          </h1>
          <p className="mt-1.5 flex items-center gap-2 text-[16px] font-bold">
            <Home className="h-[17px] w-[17px]" strokeWidth={1.7} />
            The Concept Academy
          </p>
          <div className="mt-2.5 flex gap-2.5">
            <span className="inline-flex min-h-[29px] items-center rounded-full bg-white px-3.5 py-1 text-[12px] font-extrabold text-[#1154b7] shadow-[0_4px_9px_#041e7040]">
              Teacher
            </span>
            <span className="inline-flex min-h-[29px] items-center rounded-full border border-white/10 bg-[#4e90e5a8] px-3.5 py-1 text-[12px] font-extrabold text-white">
              {todayLabel()}
            </span>
          </div>
        </div>
      </header>

      <PromoCarousel slides={SLIDES} ariaLabel="Teacher tips carousel" />

      <section className="px-4 pb-2">
        {!hasSession ? (
          <p className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
            No academic session is selected, so your classes can&apos;t be loaded yet.
          </p>
        ) : null}

        <div className="grid grid-cols-3 gap-2.5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-[20px] border border-[#d7e6f5] bg-white px-2 py-3 text-center shadow-[0_5px_12px_#194a8115]">
              <p className="text-[24px] font-extrabold leading-none text-[#0863c5]">{s.value}</p>
              <p className="mt-1 text-[11.5px] font-bold text-[#64748B]">{s.label}</p>
            </div>
          ))}
        </div>

        {tiles.length ? (
          <div className="mt-4 grid grid-cols-3 gap-x-[15px] gap-y-2.5">
            {tiles.map((tile) => {
              const style = {
                "--tile": tile.color,
                "--ink": tile.ink,
                background: `linear-gradient(145deg,#ffffff70,${tile.color})`,
              } as CSSProperties;
              const badge = tile.id === "parent-meetings" ? pendingMeetings : 0;
              return (
                <Link
                  key={tile.id}
                  to={nav.get(tile.id)!.href}
                  style={style}
                  className="relative flex aspect-[1.08] min-w-0 flex-col items-center justify-center rounded-[23px] border border-[color-mix(in_srgb,var(--tile)_72%,#5380aa)] px-1 py-2 shadow-[inset_0_1px_2px_#fff,0_6px_12px_#163b7028]"
                >
                  {badge > 0 ? (
                    <span className="absolute right-2 top-2 grid h-[20px] min-w-[20px] place-items-center rounded-full bg-[#F04444] px-1 text-[11px] font-bold text-white">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  ) : null}
                  <tile.Icon className="h-11 w-11" style={{ color: tile.ink }} strokeWidth={2.4} />
                  <span className="mt-1.5 whitespace-nowrap text-center text-[clamp(11px,3.4vw,15px)] font-extrabold leading-none text-[#091944]">
                    {tile.label}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : null}

        {hasSession ? (
          <TodayClasses rows={todayRows} loading={scheduleQ.isLoading} href={nav.get("timetable-mine")?.href} />
        ) : null}

        {rows.length ? (
          <section className="mt-4 overflow-hidden rounded-[24px] border border-[#d7e6f5] bg-white shadow-[0_8px_20px_#194a8120]">
            {rows.map((row, index) => (
              <Link
                key={row.id}
                to={nav.get(row.id)!.href}
                className={cn("flex w-full items-center gap-3.5 px-4 py-4 text-left active:bg-[#F8FAFC]", index > 0 && "border-t border-[#EEF2F6]")}
              >
                <span className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-[16px]", row.wrap)}>
                  <row.Icon className={cn("h-7 w-7", row.icon)} strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-extrabold leading-tight text-[#08215a]">{row.label}</span>
                  <span className="mt-0.5 block truncate text-[13px] font-medium leading-tight text-[#64748B]">{row.hint}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#94A3B8]" />
              </Link>
            ))}
          </section>
        ) : null}
      </section>
    </div>
  );
}
