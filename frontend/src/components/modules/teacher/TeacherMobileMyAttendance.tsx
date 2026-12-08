import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3, UserRound } from "lucide-react";
import ParentEmptyMessage from "@/components/modules/parent/ParentEmptyMessage";
import { ParentOptionField } from "@/components/modules/parent/ParentOptionSheet";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { useAuth } from "@/hooks/useAuth";
import { resolveUploadUrl } from "@/lib/api";
import { schoolDayYmd } from "@/lib/localDate";
import { fetchStaffPeriodDay, fetchStaffPeriodMonth, type StaffPeriodRow } from "@/lib/aiAttendanceApi";
import { cn } from "@/lib/utils";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const STATUSES = [
  { value: "all", label: "All" },
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "late", label: "Late" },
  { value: "leave", label: "Leave" },
  { value: "left_early", label: "Left early" },
];
type Tab = "today" | "history";

/** Same tones as the parent app's student attendance. */
function statusLabel(s: string) {
  return { present: "Present", absent: "Absent", late: "Late", leave: "Leave", left_early: "Left early" }[s] || "Not marked";
}
function statusTone(s: string) {
  if (s === "present") return "bg-[#E5F8EC] text-[#16A34A]";
  if (s === "absent") return "bg-[#FDECEC] text-[#EF4444]";
  if (s === "late") return "bg-[#FFF4D6] text-[#D97706]";
  if (s === "leave") return "bg-[#FFF1E6] text-[#F97316]";
  if (s === "left_early") return "bg-[#F3E8FF] text-[#7C3AED]";
  return "bg-[#F1F5F9] text-[#64748B]";
}
function statusMark(s: string) {
  if (s === "present") return { mark: "P", wrap: "bg-[#DCFCE7] text-[#16A34A]", text: "text-[#14532D]" };
  if (s === "absent") return { mark: "A", wrap: "bg-[#FEE2E2] text-[#EF4444]", text: "text-[#7F1D1D]" };
  if (s === "late") return { mark: "L", wrap: "bg-[#FEF3C7] text-[#D97706]", text: "text-[#78350F]" };
  if (s === "leave") return { mark: "L", wrap: "bg-[#FFEDD5] text-[#F97316]", text: "text-[#9A3412]" };
  if (s === "left_early") return { mark: "E", wrap: "bg-[#F3E8FF] text-[#7C3AED]", text: "text-[#4C1D95]" };
  return { mark: "bar", wrap: "bg-[#F1F3F5] text-[#9AA3AE]", text: "text-[#3E4C5C]" };
}

/** One word for the whole day from its class periods. */
function dayStatus(periods: StaffPeriodRow[]) {
  const st = periods.map((p) => String(p.status || ""));
  if (!st.length) return "";
  if (st.every((s) => s === "leave")) return "leave";
  if (st.every((s) => s === "absent")) return "absent";
  if (st.some((s) => s === "late")) return "late";
  if (st.some((s) => s === "left_early")) return "left_early";
  if (st.some((s) => s === "absent")) return "absent";
  if (st.every((s) => s === "present")) return "present";
  return "";
}

function clock(hhmm?: string) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h)) return hhmm;
  return `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
function weekdayName(ymd: string) {
  return new Date(`${ymd}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });
}
function classLine(p: StaffPeriodRow) {
  return [p.subjectLabel, [p.classLabel, p.sectionLabel && `Section ${p.sectionLabel}`].filter(Boolean).join(" · ")].filter(Boolean).join(" — ");
}
function monthOptions() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { key: `${d.getFullYear()}-${d.getMonth() + 1}`, month: d.getMonth() + 1, year: d.getFullYear(), label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` };
  });
}

function DetailRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const empty = !value || value === "—";
  return (
    <div className="flex items-start justify-between gap-6 border-t border-[#F0F3F6] py-[13px]">
      <span className="shrink-0 text-[14px] font-bold text-[#0867cc]">{label}</span>
      <span className={cn("max-w-[68%] text-right text-[14px] leading-5", empty ? "font-medium text-[#C5CED6]" : strong ? "font-bold text-[#111827]" : "font-semibold text-[#1F2937]")}>
        {empty ? "-" : value}
      </span>
    </div>
  );
}

function PeriodRow({ p }: { p: StaffPeriodRow }) {
  return (
    <div className="flex items-center gap-3 border-t border-[#F0F3F6] py-3 first:border-t-0">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#0867cc]">
        <Clock3 className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-bold text-[#111827]">{classLine(p) || p.label}</span>
        <span className="block text-[12.5px] font-semibold text-[#64748B]">
          {p.label} · {clock(p.startTime)} – {clock(p.endTime)}
          {p.isExtra ? " · Extra class" : ""}
        </span>
      </span>
      <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", statusTone(String(p.status)))}>{statusLabel(String(p.status))}</span>
    </div>
  );
}

/** Teacher phone "My Attendance" — same layout as the parent app's student attendance. */
export default function TeacherMobileMyAttendance() {
  const { user } = useAuth();
  const { apiSessionId } = usePanelSession();
  const todayYmd = schoolDayYmd(new Date());
  const [ty, tm] = todayYmd.split("-").map(Number);
  const options = useMemo(() => monthOptions(), []);
  const [tab, setTab] = useState<Tab>("today");
  const [draftKey, setDraftKey] = useState(`${ty}-${tm}`);
  const [draftStatus, setDraftStatus] = useState("all");
  const [appliedKey, setAppliedKey] = useState(`${ty}-${tm}`);
  const [appliedStatus, setAppliedStatus] = useState("all");
  const applied = options.find((o) => o.key === appliedKey) || options[0];

  const dayQ = useQuery({
    queryKey: ["teacher-my-attendance-day", apiSessionId, todayYmd],
    queryFn: () => fetchStaffPeriodDay(todayYmd, apiSessionId!),
    enabled: Boolean(apiSessionId),
  });
  const monthQ = useQuery({
    queryKey: ["teacher-my-attendance-month", apiSessionId, tm, ty],
    queryFn: () => fetchStaffPeriodMonth(tm, ty, apiSessionId!),
    enabled: Boolean(apiSessionId),
  });
  const historyIsCurrent = applied.month === tm && applied.year === ty;
  const historyQ = useQuery({
    queryKey: ["teacher-my-attendance-month", apiSessionId, applied.month, applied.year],
    queryFn: () => fetchStaffPeriodMonth(applied.month, applied.year, apiSessionId!),
    enabled: Boolean(apiSessionId) && !historyIsCurrent,
  });

  const meToday = dayQ.data?.teachers?.[0];
  const meMonth = monthQ.data?.teachers?.[0];
  const todayPeriods = meToday?.periods || [];
  const status = dayStatus(todayPeriods);
  const mark = statusMark(status);
  const closed = dayQ.data?.holiday?.name || (dayQ.data?.offDay ? `${dayQ.data.offDayName || "Today"} — not a working day` : "");
  const photo = user?.profileImage ? resolveUploadUrl(user.profileImage) : "";

  const statusText = dayQ.isLoading
    ? "…"
    : closed
      ? "Day off"
      : !todayPeriods.length
        ? "No classes today"
        : status
          ? statusLabel(status)
          : "Not marked yet";

  const stats = [
    { label: "PRESENT", value: meMonth?.present ?? 0, bg: "bg-[#E6F6EB]", color: "text-[#1F9D4A]" },
    { label: "ABSENT", value: meMonth?.absent ?? 0, bg: "bg-[#FDECEC]", color: "text-[#F04444]" },
    { label: "LEAVE", value: meMonth?.leave ?? 0, bg: "bg-[#FFF1E4]", color: "text-[#F08A1E]" },
    { label: "LATE", value: meMonth?.late ?? 0, bg: "bg-[#FFF6DC]", color: "text-[#F0A020]" },
    { label: "LEFT EARLY", value: meMonth?.left_early ?? 0, bg: "bg-[#F5EEFF]", color: "text-[#7C3AED]" },
    { label: "ATTENDANCE", value: `${Math.round(meMonth?.attendancePercent ?? 0)}%`, bg: "bg-[#E7F2FC]", color: "text-[#2F6FE4]" },
  ];

  const historyTeacher = historyIsCurrent ? meMonth : historyQ.data?.teachers?.[0];
  const historySource = useMemo(() => historyTeacher?.periods || [], [historyTeacher]);
  const historyDays = useMemo(() => {
    const map = new Map<string, StaffPeriodRow[]>();
    for (const p of historySource) {
      if (appliedStatus !== "all" && p.status !== appliedStatus) continue;
      const d = String(p.day || "");
      if (!d) continue;
      if (!map.has(d)) map.set(d, []);
      map.get(d)!.push(p);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [historySource, appliedStatus]);
  const historyLoading = historyIsCurrent ? monthQ.isLoading : historyQ.isLoading;

  return (
    <div className="min-h-full bg-white pb-8 pt-3">
      <div className="mx-4 flex items-center gap-3 rounded-[18px] bg-[#FEF6DC] px-3.5 py-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white text-[#D97706]">
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-5 w-5" strokeWidth={1.75} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[18px] font-extrabold text-[#78350F]">{user?.name || "Teacher"}</p>
          <p className="mt-0.5 truncate text-[16px] font-bold text-[#92400E]">Teacher · {todayPeriods.length} class{todayPeriods.length === 1 ? "" : "es"} today</p>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 border-b border-[#EEF2F6] bg-white" role="tablist">
        {(
          [
            ["today", "Today's Attendance"],
            ["history", "History"],
          ] as const
        ).map(([key, label]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={cn("relative py-3.5 text-[15px]", active ? "font-semibold text-[#0867cc]" : "font-medium text-[#A8B3C0]")}
            >
              {label}
              {active ? <span className="absolute inset-x-7 bottom-0 h-[3px] rounded-full bg-[#0867cc]" /> : null}
            </button>
          );
        })}
      </div>

      {tab === "today" ? (
        <div className="space-y-5 px-4 pt-4">
          <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
            <div className="bg-[#0867cc] py-3.5 text-center text-[15px] font-semibold text-white">Attendance Status</div>
            <div className="px-4 pb-1 pt-6">
              <div className="mb-5 flex items-center justify-center gap-3">
                <span className={cn("grid h-[58px] w-[58px] place-items-center rounded-full", mark.wrap)}>
                  {mark.mark === "bar" ? <span className="block h-[3px] w-5 rounded-full bg-[#9AA3AE]" /> : <span className="text-xl font-bold">{mark.mark}</span>}
                </span>
                <span className={cn("text-[22px] font-extrabold tracking-tight", mark.text)}>{statusText}</span>
              </div>
              {closed ? <DetailRow label="Note" value={closed} /> : null}
              <DetailRow label="Check-in" value={clock(meToday?.checkInTime)} />
              <DetailRow label="Check-out" value={clock(meToday?.checkOutTime)} />
              <DetailRow label="Date" value={todayYmd} strong />
              <DetailRow label="Classes today" value={String(todayPeriods.length)} />
            </div>
          </section>

          {todayPeriods.length ? (
            <section>
              <p className="mb-2.5 text-[11px] font-semibold tracking-[0.12em] text-[#A8B3C0]">TODAY&apos;S CLASSES</p>
              <div className="rounded-[20px] bg-white px-4 py-1 shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
                {todayPeriods.map((p) => (
                  <PeriodRow key={p.periodKey + (p.extraClassId || "")} p={p} />
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <p className="mb-2.5 text-[11px] font-semibold tracking-[0.12em] text-[#A8B3C0]">
              THIS MONTH — {MONTHS[(tm || 1) - 1]?.toUpperCase()} {ty} · {meMonth?.totalClasses ?? 0} CLASSES
            </p>
            <div className="grid grid-cols-2 gap-3">
              {stats.map((s) => (
                <div key={s.label} className={cn("rounded-[18px] px-4 py-3.5", s.bg)}>
                  <p className={cn("text-[11px] font-bold tracking-[0.04em]", s.color)}>{s.label}</p>
                  <p className={cn("mt-1.5 text-[30px] font-extrabold leading-none", s.color)}>{monthQ.isLoading ? "…" : s.value}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-3 px-4 pt-4">
          <section className="rounded-[20px] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
            <div className="grid grid-cols-2 gap-3">
              <ParentOptionField label="MONTH" sheetTitle="Month" value={draftKey} onChange={setDraftKey} options={options.map((o) => ({ value: o.key, label: o.label }))} />
              <ParentOptionField label="STATUS" sheetTitle="Status" value={draftStatus} onChange={setDraftStatus} options={STATUSES} />
            </div>
            <button
              type="button"
              onClick={() => {
                setAppliedKey(draftKey);
                setAppliedStatus(draftStatus);
              }}
              className="mt-4 h-11 w-full rounded-xl bg-[#0870da] text-sm font-semibold text-white"
            >
              View History
            </button>
          </section>

          {historyLoading ? <div className="h-28 animate-pulse rounded-[20px] bg-white/70" /> : null}
          {!historyLoading && historyDays.length === 0 ? (
            <ParentEmptyMessage className="min-h-[40vh]">No attendance for this month.</ParentEmptyMessage>
          ) : null}
          {historyDays.map(([ymd, periods]) => {
            const st = dayStatus(periods);
            return (
              <article key={ymd} className="rounded-[20px] bg-white px-4 py-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
                <div className="mb-1 flex items-start justify-between gap-3">
                  <p className="min-w-0 text-[15px]">
                    <span className="font-bold text-[#0870da]">{weekdayName(ymd)}</span>
                    <span className="font-medium text-[#64748B]"> · {ymd}</span>
                  </p>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", statusTone(st))}>{statusLabel(st)}</span>
                </div>
                {periods.map((p) => (
                  <PeriodRow key={p.periodKey + (p.extraClassId || "")} p={p} />
                ))}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
