import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  ChevronRight,
  Hourglass,
  MapPin,
  MousePointerClick,
  Search,
  Users,
  Video,
} from "lucide-react";
import ParentMobilePageHeader from "@/components/modules/parent/ParentMobilePageHeader";
import ParentChildSelectBanner, {
  classSectionLine,
  useParentSelectedChild,
} from "@/components/modules/parent/ParentChildSelectBanner";
import PanelStatCard from "@/components/modules/PanelStatCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  WEEKDAYS,
  WEEKDAY_SHORT,
  bookAppointment,
  cancelAppointment,
  fetchAppointments,
  fetchDaySlots,
  fetchMeetingTeachers,
  to12h,
  useAppointmentLiveRefresh,
  type Appointment,
  type MeetingTeacher,
  type MeetingSlot,
  type Weekday,
} from "@/lib/appointmentsApi";
import { localTodayYmd } from "@/lib/localDate";
import { cn } from "@/lib/utils";
import { AppointmentCard, Avatar, EmptyState, NoteDialog, RescheduledNote, SegTabs, StatusPill } from "./AppointmentShared";

const DAYS_AHEAD = 21;

function ymdPlus(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localTodayYmd(d);
}

function weekdayOf(ymd: string): Weekday {
  const [y, m, d] = ymd.split("-").map(Number);
  const js = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return WEEKDAYS[(js + 6) % 7];
}

function dayChip(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return {
    dow: WEEKDAY_SHORT[weekdayOf(ymd)],
    day: d,
    month: date.toLocaleDateString("en-GB", { month: "short" }),
  };
}

const SLOT_REASON: Record<string, string> = {
  booked: "Booked",
  in_class: "In class",
  past: "Passed",
};

type Tab = "book" | "mine";

/** Phone layout below 768px (same breakpoint as the other parent pages). Read synchronously to avoid a desktop flash. */
function usePhoneLayout() {
  const query = "(max-width: 767px)";
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return phone;
}

/** All booking state, queries and actions, shared by the phone and desktop layouts. */
function useParentMeetings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  useAppointmentLiveRefresh();

  const childState = useParentSelectedChild();
  const { selected: child, selectedStudentId } = childState;
  const [tab, setTab] = useState<Tab>("book");
  const [teacher, setTeacher] = useState<MeetingTeacher | null>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<MeetingSlot | null>(null);
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"in_person" | "online">("in_person");
  const [cancelId, setCancelId] = useState<string | null>(null);

  // Reset the flow when the parent switches child.
  useEffect(() => {
    setTeacher(null);
    setDate("");
    setSlot(null);
  }, [selectedStudentId]);

  const teachersQ = useQuery({
    queryKey: ["appointments", "teachers", selectedStudentId],
    queryFn: () => fetchMeetingTeachers(selectedStudentId),
    enabled: Boolean(selectedStudentId),
  });

  const mineQ = useQuery({
    queryKey: ["appointments", "mine"],
    queryFn: () => fetchAppointments(),
  });

  const dates = useMemo(() => {
    if (!teacher) return [];
    const out: string[] = [];
    for (let i = 0; i <= DAYS_AHEAD; i += 1) {
      const ymd = ymdPlus(i);
      if (teacher.availableDays.includes(weekdayOf(ymd))) out.push(ymd);
    }
    return out;
  }, [teacher]);

  useEffect(() => {
    if (teacher && dates.length && !dates.includes(date)) setDate(dates[0]);
  }, [teacher, dates, date]);

  useEffect(() => {
    if (teacher) setMode(teacher.mode === "online" ? "online" : "in_person");
  }, [teacher]);

  const slotsQ = useQuery({
    queryKey: ["appointment-slots", teacher?._id, date],
    queryFn: () => fetchDaySlots(teacher!._id, date),
    enabled: Boolean(teacher && date),
  });

  const book = useMutation({
    mutationFn: () =>
      bookAppointment({
        teacher: teacher!._id,
        student: selectedStudentId,
        date,
        startTime: slot!.startTime,
        reason: reason.trim(),
        mode,
      }),
    onSuccess: () => {
      toast({
        title: "Request sent",
        description: `${teacher?.name} has been notified. You'll get a notification when they respond.`,
      });
      setSlot(null);
      setReason("");
      setTeacher(null);
      setTab("mine");
      qc.invalidateQueries({ queryKey: ["appointments"] });
      qc.invalidateQueries({ queryKey: ["appointment-slots"] });
    },
    onError: (err: Error) => {
      toast({ title: "Could not book", description: err.message, variant: "destructive" });
      qc.invalidateQueries({ queryKey: ["appointment-slots"] });
      setSlot(null);
    },
  });

  const cancel = useMutation({
    mutationFn: ({ id, why }: { id: string; why: string }) => cancelAppointment(id, why),
    onSuccess: () => {
      toast({ title: "Meeting cancelled", description: "The teacher has been notified." });
      setCancelId(null);
      qc.invalidateQueries({ queryKey: ["appointments"] });
      qc.invalidateQueries({ queryKey: ["appointment-slots"] });
    },
    onError: (err: Error) => toast({ title: "Could not cancel", description: err.message, variant: "destructive" }),
  });

  const today = localTodayYmd();
  const mine = mineQ.data || [];
  const upcoming = mine
    .filter((a) => a.date >= today && (a.status === "pending" || a.status === "approved"))
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const history = mine
    .filter((a) => !upcoming.includes(a))
    .sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));

  const canSubmit = Boolean(teacher && date && slot && reason.trim().length >= 3 && !book.isPending);

  const chooseTeacher = (t: MeetingTeacher | null) => {
    setTeacher(t);
    setSlot(null);
    if (!t) setDate("");
  };
  const chooseDate = (ymd: string) => {
    setDate(ymd);
    setSlot(null);
  };

  return {
    ...childState,
    child,
    today,
    tab,
    setTab,
    teacher,
    chooseTeacher,
    date,
    chooseDate,
    dates,
    slot,
    setSlot,
    reason,
    setReason,
    mode,
    setMode,
    cancelId,
    setCancelId,
    teachersQ,
    mineQ,
    slotsQ,
    book,
    cancel,
    mine,
    upcoming,
    history,
    canSubmit,
  };
}

type Meetings = ReturnType<typeof useParentMeetings>;

export default function ParentAppointments() {
  const m = useParentMeetings();
  const phone = usePhoneLayout();
  return (
    <>
      {phone ? <PhoneMeetings m={m} /> : <DesktopMeetings m={m} />}
      <NoteDialog
        open={Boolean(m.cancelId)}
        title="Cancel this meeting?"
        description="The teacher will be notified."
        placeholder="Reason (optional)"
        confirmLabel="Cancel meeting"
        destructive
        busy={m.cancel.isPending}
        onClose={() => m.setCancelId(null)}
        onConfirm={(why) => m.cancelId && m.cancel.mutate({ id: m.cancelId, why })}
      />
    </>
  );
}

// ─── shared bits ─────────────────────────────────────────────────────────────

function meetsOnLabel(t: MeetingTeacher) {
  return t.acceptingBookings
    ? `Meets on ${WEEKDAYS.filter((d) => t.availableDays.includes(d)).map((d) => WEEKDAY_SHORT[d]).join(", ")}`
    : "No free periods in the timetable";
}

function ModePicker({ m }: { m: Meetings }) {
  if (m.teacher?.mode !== "both") return null;
  return (
    <div className="flex gap-2">
      {(["in_person", "online"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => m.setMode(mode)}
          className={cn(
            "flex-1 rounded-xl border px-3 py-2 text-[13px] font-bold",
            m.mode === mode ? "border-[#0867cc] bg-[#DBEAFE] text-[#0867cc]" : "border-[#E2E8F0] text-[#475569]",
          )}
        >
          {mode === "in_person" ? "In person" : "Online"}
        </button>
      ))}
    </div>
  );
}

function SlotButton({ s, active, onSelect }: { s: MeetingSlot; active: boolean; onSelect: (s: MeetingSlot) => void }) {
  return (
    <button
      type="button"
      disabled={!s.available}
      onClick={() => onSelect(s)}
      className={cn(
        "relative flex h-12 flex-col items-center justify-center rounded-xl border text-[13px] font-bold transition",
        s.available
          ? active
            ? "border-[#0867cc] bg-[#0867cc] text-white"
            : "border-[#BFDBFE] bg-white text-[#0867cc] hover:bg-[#EFF6FF]"
          : "cursor-not-allowed border-[#E2E8F0] bg-[#F1F5F9] text-[#94A3B8]",
      )}
    >
      <span className={cn(!s.available && "line-through")}>{to12h(s.startTime)}</span>
      {!s.available && s.reason ? (
        <span className="text-[10px] font-semibold leading-none">{SLOT_REASON[s.reason]}</span>
      ) : s.period ? (
        <span className={cn("text-[10px] font-medium leading-none", active ? "text-white/80" : "text-[#64748B]")}>{s.period}</span>
      ) : null}
      {active ? <CheckCircle2 className="absolute right-1.5 top-1.5 h-3.5 w-3.5" /> : null}
    </button>
  );
}

function SlotGrid({
  slots,
  selected,
  onSelect,
}: {
  slots: MeetingSlot[];
  selected: MeetingSlot | null;
  onSelect: (s: MeetingSlot) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {slots.map((s) => (
        <SlotButton key={s.startTime} s={s} active={selected?.startTime === s.startTime} onSelect={onSelect} />
      ))}
    </div>
  );
}

/** Slot status for the selected date: loading / closed / grid (+ "all taken" hint). */
function SlotsArea({ m, grouped }: { m: Meetings; grouped?: boolean }) {
  const { slotsQ } = m;
  if (slotsQ.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    );
  }
  if (slotsQ.isError) {
    return <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title="Could not load times" hint={(slotsQ.error as Error).message} />;
  }
  if (slotsQ.data?.closedReason) {
    return <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title={slotsQ.data.closedReason} hint="Please choose another date." />;
  }
  const slots = slotsQ.data?.slots || [];
  const allTaken = slots.length > 0 && !slots.some((s) => s.available);
  return (
    <>
      {grouped ? <GroupedSlots slots={slots} selected={m.slot} onSelect={m.setSlot} /> : <SlotGrid slots={slots} selected={m.slot} onSelect={m.setSlot} />}
      {allTaken ? (
        <p className="mt-2 px-1 text-[12.5px] font-semibold text-[#B45309]">All slots on this day are taken. Please choose another date.</p>
      ) : null}
    </>
  );
}

/** Desktop: one row per timetable period, its meeting slots beside it. */
function GroupedSlots({
  slots,
  selected,
  onSelect,
}: {
  slots: MeetingSlot[];
  selected: MeetingSlot | null;
  onSelect: (s: MeetingSlot) => void;
}) {
  const groups: { period: string; slots: MeetingSlot[] }[] = [];
  slots.forEach((s) => {
    const key = s.period || "Free time";
    const last = groups[groups.length - 1];
    if (last && last.period === key) last.slots.push(s);
    else groups.push({ period: key, slots: [s] });
  });
  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
      {groups.map((g) => {
        const first = g.slots[0];
        const last = g.slots[g.slots.length - 1];
        const open = g.slots.filter((s) => s.available).length;
        return (
          <div key={g.period + first.startTime} className="flex items-center gap-4 px-4 py-3">
            <div className="w-36 shrink-0">
              <p className="text-[13.5px] font-bold text-[#0F172A]">{g.period}</p>
              <p className="text-[12px] text-slate-500">
                {to12h(first.startTime)} – {to12h(last.endTime)}
              </p>
              <p className={cn("text-[11.5px] font-semibold", open ? "text-[#059669]" : "text-slate-400")}>
                {open ? `${open} open` : g.slots.every((s) => s.reason === "in_class") ? "Teacher in class" : "Full"}
              </p>
            </div>
            <div className="grid flex-1 grid-cols-3 gap-2 xl:grid-cols-4">
              {g.slots.map((s) => (
                <SlotButton key={s.startTime} s={s} active={selected?.startTime === s.startTime} onSelect={onSelect} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── phone layout (unchanged mobile design) ──────────────────────────────────

function PhoneMeetings({ m }: { m: Meetings }) {
  const navigate = useNavigate();
  const { teacher, child, teachersQ, mineQ, mine, upcoming, history, dates, date, today, slot } = m;

  const bookingView = !teacher ? (
    <section className="space-y-3">
      <p className="px-1 text-[13px] font-semibold text-[#64748B]">
        Choose a teacher{child ? ` of ${child.studentName}` : ""} to see when they are free.
      </p>
      {teachersQ.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-[20px] bg-white" />
          ))}
        </div>
      ) : teachersQ.isError ? (
        <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title="Could not load teachers" hint={(teachersQ.error as Error).message} />
      ) : !(teachersQ.data || []).length ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No teachers found"
          hint="Teachers appear here once they are assigned to your child's class."
        />
      ) : (
        (teachersQ.data || []).map((t) => (
          <button
            key={t._id}
            type="button"
            disabled={!t.acceptingBookings}
            onClick={() => m.chooseTeacher(t)}
            className={cn(
              "flex w-full items-center gap-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 text-left shadow-[0_6px_18px_rgba(15,23,42,0.05)] transition active:scale-[0.99]",
              !t.acceptingBookings && "opacity-60",
            )}
          >
            <Avatar src={t.profileImage} className="h-12 w-12" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15.5px] font-extrabold text-[#0F172A]">{t.name}</span>
              <span className="block truncate text-[12.5px] font-semibold text-[#64748B]">
                {t.subjects.length ? t.subjects.join(", ") : t.designation || "Teacher"}
              </span>
              <span
                className={cn(
                  "mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold",
                  t.acceptingBookings ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#F1F5F9] text-[#64748B]",
                )}
              >
                {meetsOnLabel(t)}
              </span>
            </span>
            {t.acceptingBookings ? <ChevronRight className="h-5 w-5 text-[#94A3B8]" /> : null}
          </button>
        ))
      )}
    </section>
  ) : (
    <section className="space-y-4">
      <div className="flex items-center gap-3 rounded-[20px] bg-white p-3.5 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
        <button
          type="button"
          aria-label="Choose another teacher"
          onClick={() => m.chooseTeacher(null)}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#DBEAFE] text-[#1F2937]"
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <Avatar src={teacher.profileImage} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold text-[#0F172A]">{teacher.name}</p>
          <p className="truncate text-[12.5px] font-semibold text-[#64748B]">
            {teacher.subjects.join(", ") || "Teacher"}
            {teacher.location ? ` · ${teacher.location}` : ""}
          </p>
        </div>
      </div>
      {teacher.note ? (
        <p className="rounded-2xl bg-[#FEF6DC] px-3.5 py-2.5 text-[13px] font-medium text-[#78350F]">{teacher.note}</p>
      ) : null}

      <div>
        <h3 className="mb-2 px-1 text-[14px] font-extrabold text-[#0F172A]">1. Pick a date</h3>
        {dates.length ? (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {dates.map((ymd) => (
              <DateChip key={ymd} ymd={ymd} today={today} active={ymd === date} onClick={() => m.chooseDate(ymd)} />
            ))}
          </div>
        ) : (
          <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title="No upcoming meeting days" />
        )}
      </div>

      {date ? (
        <div>
          <h3 className="mb-2 px-1 text-[14px] font-extrabold text-[#0F172A]">2. Pick a time</h3>
          <SlotsArea m={m} />
        </div>
      ) : null}

      {slot ? (
        <div className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
          <h3 className="text-[14px] font-extrabold text-[#0F172A]">3. What would you like to discuss?</h3>
          <Textarea
            value={m.reason}
            onChange={(e) => m.setReason(e.target.value)}
            placeholder={`e.g. ${child?.studentName || "My child"}'s progress in ${teacher.subjects[0] || "class"}`}
            maxLength={500}
            rows={3}
            className="rounded-xl"
          />
          <ModePicker m={m} />
          <div className="rounded-xl bg-[#F1F5F9] px-3 py-2 text-[13px] font-semibold text-[#334155]">
            {dayChip(date).dow}, {dayChip(date).day} {dayChip(date).month} · {to12h(slot.startTime)} – {to12h(slot.endTime)}
          </div>
          <Button
            className="h-12 w-full rounded-xl bg-[#0867cc] text-[15px] font-bold hover:bg-[#0757ad]"
            disabled={!m.canSubmit}
            onClick={() => m.book.mutate()}
          >
            {m.book.isPending ? "Sending…" : "Send meeting request"}
          </Button>
          <p className="text-center text-[12px] text-[#64748B]">The teacher will confirm or suggest another time.</p>
        </div>
      ) : null}
    </section>
  );

  const mineView = (
    <section className="space-y-3">
      {mineQ.isLoading ? (
        <div className="h-24 animate-pulse rounded-[20px] bg-white" />
      ) : !mine.length ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-6 w-6" />}
          title="No meetings yet"
          hint="Book a meeting with your child's teacher from the Book tab."
        />
      ) : (
        <>
          <h3 className="px-1 text-[13px] font-extrabold uppercase tracking-wide text-[#64748B]">Upcoming</h3>
          {upcoming.length ? (
            upcoming.map((a) => (
              <AppointmentCard
                key={a._id}
                appt={a}
                who="teacher"
                actions={
                  <Button variant="outline" size="sm" className="rounded-xl" onClick={() => m.setCancelId(a._id)}>
                    Cancel meeting
                  </Button>
                }
              />
            ))
          ) : (
            <p className="px-1 text-[13px] text-[#64748B]">No upcoming meetings.</p>
          )}
          {history.length ? (
            <>
              <h3 className="px-1 pt-2 text-[13px] font-extrabold uppercase tracking-wide text-[#64748B]">History</h3>
              {history.map((a) => (
                <AppointmentCard key={a._id} appt={a} who="teacher" />
              ))}
            </>
          ) : null}
        </>
      )}
    </section>
  );

  return (
    <div className="min-h-full bg-[#F4F6F8] pb-10">
      <ParentMobilePageHeader title="Meet a Teacher" onBack={() => navigate(-1)} />
      <div className="space-y-4 pt-1">
        <ParentChildSelectBanner />
        <div className="space-y-4 px-4">
          <SegTabs<Tab>
            value={m.tab}
            onChange={m.setTab}
            tabs={[
              { value: "book", label: "Book" },
              { value: "mine", label: "My Meetings", count: upcoming.length },
            ]}
          />
          {m.tab === "book" ? bookingView : mineView}
        </div>
      </div>
    </div>
  );
}

function DateChip({ ymd, today, active, onClick }: { ymd: string; today: string; active: boolean; onClick: () => void }) {
  const c = dayChip(ymd);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-[62px] shrink-0 flex-col items-center rounded-2xl border py-2 transition",
        active
          ? "border-[#0867cc] bg-[#0867cc] text-white shadow-[0_6px_14px_rgba(8,103,204,0.3)]"
          : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#BFDBFE]",
      )}
    >
      <span className={cn("text-[11px] font-bold uppercase", active ? "text-white/80" : "text-[#64748B]")}>
        {ymd === today ? "Today" : c.dow}
      </span>
      <span className="text-[20px] font-extrabold leading-tight">{c.day}</span>
      <span className={cn("text-[11px] font-semibold", active ? "text-white/80" : "text-[#64748B]")}>{c.month}</span>
    </button>
  );
}

// ─── desktop layout ──────────────────────────────────────────────────────────

const panelCard = "rounded-xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";

function DesktopMeetings({ m }: { m: Meetings }) {
  const { children, selected: child, selectedStudentId, setSelectedStudentId, teachersQ, mine, upcoming } = m;
  const pending = upcoming.filter((a) => a.status === "pending").length;
  const confirmed = upcoming.filter((a) => a.status === "approved").length;
  const completed = mine.filter((a) => a.status === "completed").length;
  const teachers = teachersQ.data || [];
  const bookable = teachers.filter((t) => t.acceptingBookings).length;
  const loading = m.mineQ.isLoading;

  return (
    <div className="min-h-full space-y-4 bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className={cn(panelCard, "px-5 py-3.5")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <CalendarClock className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-bold leading-tight tracking-tight text-[#1a2b4b]">Meet a Teacher</h2>
              <p className="mt-0.5 text-sm leading-snug text-slate-500">
                Book a meeting with your child's teacher in one of their free periods.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-primary/5 px-3 py-2">
            <Avatar src={child?.photoImage} className="h-9 w-9" />
            <div className="min-w-0">
              {children.length > 1 ? (
                <select
                  aria-label="Child"
                  className={cn(selectClass, "h-8 font-semibold")}
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                >
                  {children.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.studentName}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm font-bold text-[#1a2b4b]">{m.childrenLoading ? "Loading…" : child?.studentName || "No child linked"}</p>
              )}
              <p className="text-xs text-slate-500">{child ? classSectionLine(child) : "—"}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <PanelStatCard
          label="Waiting for Teacher"
          value={loading ? "…" : pending}
          hint="Requests not answered yet"
          icon={Hourglass}
          iconWrapClass="bg-[#ffedd5]"
          iconClass="text-[#ea580c]"
          valueClass="text-[#ea580c]"
        />
        <PanelStatCard
          label="Confirmed"
          value={loading ? "…" : confirmed}
          hint="Upcoming meetings"
          icon={CalendarCheck2}
          iconWrapClass="bg-[#d1fae5]"
          iconClass="text-[#059669]"
          valueClass="text-[#059669]"
        />
        <PanelStatCard
          label="Completed"
          value={loading ? "…" : completed}
          hint="Meetings held"
          icon={CheckCircle2}
          iconWrapClass="bg-[#ede9fe]"
          iconClass="text-[#7c3aed]"
        />
        <PanelStatCard
          label="Teachers"
          value={teachersQ.isLoading ? "…" : `${bookable}/${teachers.length}`}
          hint="Open for meetings"
          icon={Users}
          iconWrapClass="bg-[#dbeafe]"
          iconClass="text-[#2563eb]"
        />
      </div>

      <div className="w-full max-w-sm">
        <SegTabs<Tab>
          value={m.tab}
          onChange={m.setTab}
          tabs={[
            { value: "book", label: "Book a meeting" },
            { value: "mine", label: "My meetings", count: upcoming.length },
          ]}
        />
      </div>

      {m.tab === "book" ? <DesktopBooking m={m} /> : <DesktopMine m={m} />}
    </div>
  );
}

function DesktopBooking({ m }: { m: Meetings }) {
  const { teachersQ, teacher, child } = m;
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const teachers = (teachersQ.data || []).filter(
    (t) => !q || t.name.toLowerCase().includes(q) || t.subjects.some((s) => s.toLowerCase().includes(q)),
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* Teacher list */}
      <div className={cn(panelCard, "overflow-hidden lg:sticky lg:top-4")}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div>
            <p className="font-bold text-[#1a2b4b]">Teachers</p>
            <p className="text-[12.5px] text-slate-500">{child ? `Teaching ${child.studentName}` : "Your child's teachers"}</p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or subject" className="h-10 pl-9" />
          </div>
        </div>
        <div className="max-h-[calc(100vh-18rem)] min-h-[12rem] overflow-y-auto p-2">
          {teachersQ.isLoading ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : teachersQ.isError ? (
            <p className="p-4 text-sm text-destructive">{(teachersQ.error as Error).message}</p>
          ) : !teachers.length ? (
            <p className="p-6 text-center text-sm text-slate-500">
              {q ? "No teacher matches this search." : "Teachers appear here once they are assigned to your child's class."}
            </p>
          ) : (
            teachers.map((t) => {
              const active = teacher?._id === t._id;
              return (
                <button
                  key={t._id}
                  type="button"
                  disabled={!t.acceptingBookings}
                  onClick={() => m.chooseTeacher(t)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition",
                    active ? "bg-[#EFF6FF] ring-1 ring-[#93C5FD]" : "hover:bg-slate-50",
                    !t.acceptingBookings && "cursor-not-allowed opacity-55 hover:bg-transparent",
                  )}
                >
                  <Avatar src={t.profileImage} className="h-10 w-10" />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[14px] font-bold", active ? "text-[#0867cc]" : "text-[#0F172A]")}>{t.name}</span>
                    <span className="block truncate text-[12px] text-slate-500">
                      {t.subjects.length ? t.subjects.join(", ") : t.designation || "Teacher"}
                    </span>
                    <span className={cn("block truncate text-[11.5px] font-semibold", t.acceptingBookings ? "text-[#059669]" : "text-slate-400")}>
                      {meetsOnLabel(t)}
                    </span>
                  </span>
                  {active ? <ChevronRight className="h-4 w-4 shrink-0 text-[#0867cc]" /> : null}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Booking panel */}
      {!teacher ? (
        <div className={cn(panelCard, "flex min-h-[24rem] flex-col items-center justify-center px-6 py-16 text-center")}>
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#DBEAFE] text-[#0867cc]">
            <MousePointerClick className="h-7 w-7" />
          </span>
          <p className="mt-4 text-lg font-bold text-[#1a2b4b]">Select a teacher</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            Pick a teacher from the list to see the dates and times they are free. Times come from the school timetable:
            periods when the teacher has a lecture are shown as blocked.
          </p>
        </div>
      ) : (
        <DesktopBookingPanel m={m} teacher={teacher} />
      )}
    </div>
  );
}

function StepTitle({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-baseline gap-2">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0867cc] text-[12px] font-bold text-white">{n}</span>
      <p className="font-bold text-[#1a2b4b]">{title}</p>
      {hint ? <p className="text-[12.5px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

function DesktopBookingPanel({ m, teacher }: { m: Meetings; teacher: MeetingTeacher }) {
  const { dates, date, today, slot, child } = m;
  const modeLabel = teacher.mode === "online" ? "Online" : teacher.mode === "both" ? "In person or online" : "In person";
  return (
    <div className={cn(panelCard, "overflow-hidden")}>
      <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 p-5">
        <Avatar src={teacher.profileImage} className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold text-[#1a2b4b]">{teacher.name}</p>
          <p className="truncate text-sm text-slate-500">{teacher.subjects.join(", ") || teacher.designation || "Teacher"}</p>
          <div className="mt-1.5 flex flex-wrap gap-2 text-[12px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
              {teacher.mode === "online" ? <Video className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
              {modeLabel}
              {teacher.location ? ` · ${teacher.location}` : ""}
            </span>
            <span className="rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[#166534]">{meetsOnLabel(teacher)}</span>
          </div>
        </div>
      </div>
      {teacher.note ? (
        <p className="border-b border-slate-100 bg-[#FEF6DC] px-5 py-2.5 text-[13px] font-medium text-[#78350F]">{teacher.note}</p>
      ) : null}

      <div className="space-y-6 p-5">
        <section>
          <StepTitle n={1} title="Pick a date" hint={`Next ${DAYS_AHEAD} days`} />
          {dates.length ? (
            <div className="flex flex-wrap gap-2">
              {dates.map((ymd) => (
                <DateChip key={ymd} ymd={ymd} today={today} active={ymd === date} onClick={() => m.chooseDate(ymd)} />
              ))}
            </div>
          ) : (
            <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title="No upcoming meeting days" />
          )}
        </section>

        {date ? (
          <section>
            <StepTitle
              n={2}
              title="Pick a time"
              hint={`${dayChip(date).dow}, ${dayChip(date).day} ${dayChip(date).month} · the teacher's periods`}
            />
            <SlotsArea m={m} grouped />
          </section>
        ) : null}

        {slot ? (
          <section>
            <StepTitle n={3} title="What would you like to discuss?" />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
              <div className="space-y-3">
                <Textarea
                  value={m.reason}
                  onChange={(e) => m.setReason(e.target.value)}
                  placeholder={`e.g. ${child?.studentName || "My child"}'s progress in ${teacher.subjects[0] || "class"}`}
                  maxLength={500}
                  rows={4}
                />
                <ModePicker m={m} />
              </div>
              <div className="space-y-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">Summary</p>
                <dl className="space-y-1.5 text-[13px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Teacher</dt>
                    <dd className="truncate font-semibold text-[#0F172A]">{teacher.name}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Date</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {dayChip(date).dow}, {dayChip(date).day} {dayChip(date).month}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Time</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {to12h(slot.startTime)} – {to12h(slot.endTime)}
                    </dd>
                  </div>
                  {slot.period ? (
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Period</dt>
                      <dd className="font-semibold text-[#0F172A]">{slot.period}</dd>
                    </div>
                  ) : null}
                </dl>
                <Button
                  className="h-11 w-full bg-[#0867cc] font-bold hover:bg-[#0757ad]"
                  disabled={!m.canSubmit}
                  onClick={() => m.book.mutate()}
                >
                  {m.book.isPending ? "Sending…" : "Send meeting request"}
                </Button>
                <p className="text-center text-[11.5px] text-slate-500">
                  {m.reason.trim().length < 3 ? "Write a short reason to continue." : "The teacher will confirm or suggest another time."}
                </p>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function DesktopMine({ m }: { m: Meetings }) {
  const { mineQ, upcoming, history } = m;
  const [view, setView] = useState<"upcoming" | "history">("upcoming");
  const rows: Appointment[] = view === "upcoming" ? upcoming : history;

  return (
    <Card className="overflow-hidden border-border/80 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["upcoming", `Upcoming (${upcoming.length})`],
              ["history", `History (${history.length})`],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                "rounded-md px-3 py-1.5 text-[13px] font-semibold",
                view === v ? "bg-white text-[#0867cc] shadow-sm" : "text-slate-600",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Button variant="outline" className="h-9" onClick={() => m.setTab("book")}>
          <CalendarClock className="mr-1.5 h-4 w-4" /> Book a meeting
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40">
            <tr>
              <th className="p-3 text-left font-medium">Teacher</th>
              <th className="p-3 text-left font-medium">Student</th>
              <th className="whitespace-nowrap p-3 text-left font-medium">Date &amp; time</th>
              <th className="p-3 text-left font-medium">Reason</th>
              <th className="p-3 text-left font-medium">Status</th>
              <th className="p-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {mineQ.isLoading ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-muted-foreground">
                  Loading meetings…
                </td>
              </tr>
            ) : !rows.length ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-muted-foreground">
                  {view === "upcoming" ? "No upcoming meetings. Book one from the Book a meeting tab." : "No past meetings yet."}
                </td>
              </tr>
            ) : (
              rows.map((a) => (
                <tr key={a._id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={a.teacher?.profileImage} className="h-9 w-9" />
                      <span className="font-semibold text-[#0F172A]">{a.teacher?.name || "—"}</span>
                    </div>
                  </td>
                  <td className="p-3 text-slate-600">{a.student?.studentName || "—"}</td>
                  <td className="whitespace-nowrap p-3">
                    <p className="font-semibold text-[#0F172A]">{a.dateLabel}</p>
                    <p className="text-[12px] text-slate-500">
                      {to12h(a.startTime)} – {to12h(a.endTime)} · {a.mode === "online" ? "Online" : "In person"}
                    </p>
                    <RescheduledNote appt={a} className="mt-0.5 text-[11.5px]" />
                  </td>
                  <td className="max-w-[22rem] p-3">
                    <p className="line-clamp-2 text-slate-700">{a.reason}</p>
                    {a.teacherNote ? <p className="mt-0.5 line-clamp-1 text-[12px] text-[#0867cc]">Teacher: {a.teacherNote}</p> : null}
                    {a.status === "cancelled" && a.cancelReason ? (
                      <p className="mt-0.5 line-clamp-1 text-[12px] text-slate-500">Cancelled: {a.cancelReason}</p>
                    ) : null}
                  </td>
                  <td className="p-3">
                    <StatusPill status={a.status} />
                  </td>
                  <td className="p-3 text-right">
                    {a.status === "pending" || a.status === "approved" ? (
                      <Button variant="outline" size="sm" onClick={() => m.setCancelId(a._id)}>
                        Cancel
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
