import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Hourglass,
  MapPin,
  RefreshCw,
  Search,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import PanelStatCard from "@/components/modules/PanelStatCard";
import FilterToolbar, { FilterToolbarActions } from "@/components/modules/FilterToolbar";
import { useToast } from "@/hooks/use-toast";
import {
  WEEKDAYS,
  approveAppointment,
  cancelAppointment,
  completeAppointment,
  fetchAppointments,
  fetchMyAvailability,
  fetchMyMeetingPlan,
  rejectAppointment,
  rescheduleAppointment,
  saveMyAvailability,
  to12h,
  useAppointmentLiveRefresh,
  type Appointment,
  type AppointmentStatus,
  type PlanPeriodStatus,
  type TeacherAvailability,
} from "@/lib/appointmentsApi";
import { localTodayYmd } from "@/lib/localDate";
import { cn } from "@/lib/utils";
import { Avatar, ChangeTimeDialog, NoteDialog, RescheduledNote, StatusPill } from "./AppointmentShared";

type View = "meetings" | "hours";
type When = "all" | "today" | "upcoming" | "past";
type Action = { kind: "approve" | "reject" | "cancel" | "complete"; appt: Appointment } | null;

const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm min-w-[7.5rem] shrink-0";
const cardClass = "rounded-xl border-0 bg-white p-4 sm:p-5 shadow-sm ring-1 ring-black/[0.04]";

/** Sort: open requests first, then confirmed upcoming, then everything else newest first. */
function rank(a: Appointment, today: string) {
  if (a.status === "pending" && a.date >= today) return 0;
  if (a.status === "approved" && a.date >= today) return 1;
  return 2;
}

export default function TeacherAppointments({ adminView = false }: { adminView?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  useAppointmentLiveRefresh();
  const [view, setView] = useState<View>("meetings");
  const [action, setAction] = useState<Action>(null);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [search, setSearch] = useSavedFilter("appointments", "search", "");
  const [statusFilter, setStatusFilter] = useSavedFilter<"" | AppointmentStatus>("appointments", "statusFilter", "");
  const [when, setWhen] = useSavedFilter<When>("appointments", "when", "all");
  const [teacherFilter, setTeacherFilter] = useSavedFilter("appointments", "teacherFilter", "");

  const listQ = useQuery({ queryKey: ["appointments", "teacher"], queryFn: () => fetchAppointments() });
  const everything = useMemo(() => listQ.data || [], [listQ.data]);
  const today = localTodayYmd();

  const teacherOptions = useMemo(
    () =>
      Array.from(new Map(everything.filter((a) => a.teacher).map((a) => [a.teacher!._id, a.teacher!.name])).entries()).sort(
        (a, b) => a[1].localeCompare(b[1]),
      ),
    [everything],
  );

  const stats = useMemo(
    () => ({
      pending: everything.filter((a) => a.status === "pending" && a.date >= today).length,
      upcoming: everything.filter((a) => a.status === "approved" && a.date >= today).length,
      today: everything.filter((a) => a.date === today && (a.status === "approved" || a.status === "pending")).length,
      completed: everything.filter((a) => a.status === "completed").length,
    }),
    [everything, today],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return everything
      .filter((a) => !teacherFilter || a.teacher?._id === teacherFilter)
      .filter((a) => !statusFilter || a.status === statusFilter)
      .filter((a) =>
        when === "today" ? a.date === today : when === "upcoming" ? a.date >= today : when === "past" ? a.date < today : true,
      )
      .filter((a) =>
        !q
          ? true
          : [a.parent?.name, a.parent?.phone, a.student?.studentName, a.teacher?.name, a.reason]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(q)),
      )
      .sort((a, b) => {
        const r = rank(a, today) - rank(b, today);
        if (r) return r;
        const ka = a.date + a.startTime;
        const kb = b.date + b.startTime;
        return rank(a, today) < 2 ? ka.localeCompare(kb) : kb.localeCompare(ka);
      });
  }, [everything, teacherFilter, statusFilter, when, search, today]);

  const filtersActive = Boolean(search || statusFilter || when !== "all" || teacherFilter);

  const run = useMutation({
    mutationFn: async ({ kind, id, note }: { kind: NonNullable<Action>["kind"]; id: string; note: string }) => {
      if (kind === "approve") return approveAppointment(id, note);
      if (kind === "reject") return rejectAppointment(id, note);
      if (kind === "cancel") return cancelAppointment(id, note);
      return completeAppointment(id, note);
    },
    onSuccess: (_d, v) => {
      const msg = {
        approve: "Meeting confirmed. The parent has been notified.",
        reject: "Request declined. The parent has been notified.",
        cancel: "Meeting cancelled. The parent has been notified.",
        complete: "Meeting marked as done.",
      }[v.kind];
      toast({ title: "Done", description: msg });
      setAction(null);
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err: Error) => toast({ title: "Failed", description: err.message, variant: "destructive" }),
  });

  const move = useMutation({
    mutationFn: (v: { id: string; date: string; startTime: string; endTime: string; note: string }) =>
      rescheduleAppointment(v.id, { date: v.date, startTime: v.startTime, endTime: v.endTime, note: v.note }),
    onSuccess: (a) => {
      toast({ title: "Meeting time changed", description: `Confirmed for ${a.dateLabel}, ${a.label}. The parent has been notified.` });
      setMoving(null);
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err: Error) => toast({ title: "Could not change the time", description: err.message, variant: "destructive" }),
  });

  const changeTimeBtn = (a: Appointment) => (
    <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => setMoving(a)}>
      <Clock className="h-3.5 w-3.5" /> Change time
    </Button>
  );

  const dialog = action
    ? {
        approve: { title: "Confirm this meeting?", confirm: "Confirm", placeholder: "Note for the parent (optional), e.g. room number" },
        reject: { title: "Decline this request?", confirm: "Decline", placeholder: "Reason (optional), e.g. please pick another day" },
        cancel: { title: "Cancel this meeting?", confirm: "Cancel meeting", placeholder: "Reason (optional)" },
        complete: { title: "Mark meeting as done?", confirm: "Mark done", placeholder: "Meeting notes (optional)" },
      }[action.kind]
    : null;

  const rowActions = (a: Appointment) => {
    const open = a.date >= today;
    if (a.status === "pending" && open) {
      return (
        <>
          <Button size="sm" className="h-8 bg-[#16A34A] hover:bg-[#15803D]" onClick={() => setAction({ kind: "approve", appt: a })}>
            Approve
          </Button>
          {changeTimeBtn(a)}
          <Button size="sm" variant="outline" className="h-8" onClick={() => setAction({ kind: "reject", appt: a })}>
            Decline
          </Button>
        </>
      );
    }
    if (a.status === "approved") {
      return (
        <>
          {a.date <= today ? (
            <Button size="sm" className="h-8" onClick={() => setAction({ kind: "complete", appt: a })}>
              Mark done
            </Button>
          ) : null}
          {open ? changeTimeBtn(a) : null}
          {open ? (
            <Button size="sm" variant="outline" className="h-8" onClick={() => setAction({ kind: "cancel", appt: a })}>
              Cancel
            </Button>
          ) : null}
        </>
      );
    }
    return <span className="text-xs text-muted-foreground">—</span>;
  };

  return (
    <div className="min-h-full bg-slate-50 px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      {/* Compact theme header — matches Staff / Salary */}
      <div className="rounded-xl border-0 bg-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm ring-1 ring-black/[0.04]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <CalendarClock className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#1a2b4b] leading-tight">
                {view === "hours" ? "My Meeting Periods" : "Parent Meetings"}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm leading-snug text-slate-500 max-w-md">
                {view === "hours"
                  ? "Parents can book you in your free timetable periods. Set the meeting length, type and place here."
                  : adminView
                    ? "All parent–teacher meeting requests, approvals and history across the academy."
                    : "Respond to parents' meeting requests and manage your upcoming meetings."}
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 max-w-[14rem]">
            <p className="text-xs sm:text-sm italic leading-snug text-[#1a2b4b]/80">
              <span className="mr-1 text-primary not-italic font-serif text-base leading-none">&ldquo;</span>
              Strong partnerships build strong students.
              <span className="ml-0.5 text-primary not-italic font-serif text-base leading-none">&rdquo;</span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <PanelStatCard
          label="Pending Requests"
          value={listQ.isLoading ? "…" : stats.pending}
          hint="Waiting for teacher"
          icon={Hourglass}
          iconWrapClass="bg-[#ffedd5]"
          iconClass="text-[#ea580c]"
          valueClass="text-[#ea580c]"
        />
        <PanelStatCard
          label="Confirmed"
          value={listQ.isLoading ? "…" : stats.upcoming}
          hint="Upcoming meetings"
          icon={CalendarCheck2}
          iconWrapClass="bg-[#d1fae5]"
          iconClass="text-[#059669]"
          valueClass="text-[#059669]"
        />
        <PanelStatCard
          label="Today"
          value={listQ.isLoading ? "…" : stats.today}
          hint="Meetings scheduled today"
          icon={CalendarClock}
          iconWrapClass="bg-[#dbeafe]"
          iconClass="text-[#2563eb]"
        />
        <PanelStatCard
          label="Completed"
          value={listQ.isLoading ? "…" : stats.completed}
          hint="Meetings held"
          icon={CheckCircle2}
          iconWrapClass="bg-[#ede9fe]"
          iconClass="text-[#7c3aed]"
        />
      </div>

      {view === "hours" && !adminView ? (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
            <FilterToolbar>
              <Button variant="outline" className="h-10 gap-2" onClick={() => setView("meetings")}>
                <ArrowLeft className="h-4 w-4" /> Back to meetings
              </Button>
            </FilterToolbar>
          </div>
          <AvailabilityEditor />
        </>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
            <FilterToolbar>
              <select className={selectClass} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | AppointmentStatus)} aria-label="Status">
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="rejected">Declined</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select className={selectClass} value={when} onChange={(e) => setWhen(e.target.value as When)} aria-label="Date">
                <option value="all">All dates</option>
                <option value="today">Today</option>
                <option value="upcoming">Upcoming</option>
                <option value="past">Past</option>
              </select>
              {adminView ? (
                <select className={cn(selectClass, "min-w-[11rem]")} value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)} aria-label="Teacher">
                  <option value="">All teachers</option>
                  {teacherOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : null}
              <div className="relative w-full min-w-[12rem] sm:max-w-md sm:flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={adminView ? "Search parent, student, teacher, reason..." : "Search parent, student, reason..."}
                  className="h-10 pl-9"
                />
              </div>
              <FilterToolbarActions>
                {filtersActive ? (
                  <Button
                    variant="ghost"
                    className="h-10"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("");
                      setWhen("all");
                      setTeacherFilter("");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : null}
                <Button variant="outline" className="h-10 gap-2" onClick={() => listQ.refetch()} disabled={listQ.isFetching}>
                  <RefreshCw className={cn("h-4 w-4", listQ.isFetching && "animate-spin")} /> Refresh
                </Button>
                {!adminView ? (
                  <Button className="h-10 gap-2 rounded-md bg-slate-900 text-white hover:bg-slate-800" onClick={() => setView("hours")}>
                    <Clock className="h-4 w-4" /> My meeting periods
                  </Button>
                ) : null}
              </FilterToolbarActions>
            </FilterToolbar>
          </div>

          <Card className="overflow-hidden shadow-sm border-border/80">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b">
                  <tr>
                    <th className="text-left p-3 font-medium">Parent</th>
                    <th className="text-left p-3 font-medium">{adminView ? <><span className="2xl:hidden">Student / Teacher</span><span className="hidden 2xl:inline">Student</span></> : "Student"}</th>
                    {adminView ? <th className="text-left p-3 font-medium hidden 2xl:table-cell">Teacher</th> : null}
                    <th className="text-left p-3 font-medium whitespace-nowrap">Date &amp; time</th>
                    <th className={cn("text-left p-3 font-medium hidden", adminView ? "2xl:table-cell" : "md:table-cell")}>Reason</th>
                    <th className="text-left p-3 font-medium">Status</th>
                    <th className="text-right p-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {listQ.isLoading ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-muted-foreground">
                        Loading meetings…
                      </td>
                    </tr>
                  ) : null}
                  {!listQ.isLoading && rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-muted-foreground">
                        {filtersActive
                          ? "No meetings match these filters."
                          : adminView
                            ? "No parent meeting requests yet."
                            : "No meeting requests yet. Parents can book you in your free timetable periods."}
                      </td>
                    </tr>
                  ) : null}
                  {rows.map((a) => (
                    <tr key={a._id} className={cn("border-b last:border-0 hover:bg-muted/20", a.status === "pending" && a.date >= today && "bg-amber-50/40")}>
                      <td className="p-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={a.parent?.profileImage} className="h-9 w-9" />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#1a2b4b] truncate">{a.parent?.name || "—"}</div>
                            <div className="text-xs text-muted-foreground">{a.parent?.phone || ""}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="whitespace-nowrap">{a.student?.studentName || "—"}</div>
                        {adminView ? (
                          <div className="2xl:hidden max-w-[14rem] truncate text-xs text-muted-foreground" title={a.reason}>
                            <span className="font-semibold text-[#1a2b4b]">{a.teacher?.name || "—"}</span> · {a.reason}
                          </div>
                        ) : null}
                      </td>
                      {adminView ? <td className="p-3 whitespace-nowrap hidden 2xl:table-cell">{a.teacher?.name || "—"}</td> : null}
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-medium text-[#1a2b4b]">{a.dateLabel}</div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          {a.label}
                          <span className="mx-1">·</span>
                          {a.mode === "online" ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
                          {a.mode === "online" ? "Online" : "In person"}
                        </div>
                        <RescheduledNote appt={a} className="mt-0.5 text-[11.5px]" />
                      </td>
                      <td className={cn("p-3 hidden max-w-[18rem]", adminView ? "2xl:table-cell" : "md:table-cell")}>
                        <div className="line-clamp-2 text-slate-700" title={a.reason}>
                          {a.reason}
                        </div>
                        {a.teacherNote || a.cancelReason ? (
                          <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground" title={a.teacherNote || a.cancelReason}>
                            {a.status === "cancelled" ? `Cancelled by ${a.cancelledBy || "user"}: ${a.cancelReason}` : `Note: ${a.teacherNote}`}
                          </div>
                        ) : null}
                      </td>
                      <td className="p-3">
                        <StatusPill status={a.status} />
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-2 whitespace-nowrap">{rowActions(a)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <ChangeTimeDialog
        appt={moving}
        minDate={today}
        busy={move.isPending}
        onClose={() => setMoving(null)}
        onConfirm={(v) => moving && move.mutate({ id: moving._id, ...v })}
      />

      <NoteDialog
        open={Boolean(action)}
        title={dialog?.title || ""}
        description={action ? `${action.appt.parent?.name || "Parent"} · ${action.appt.dateLabel} · ${action.appt.label}` : ""}
        placeholder={dialog?.placeholder}
        confirmLabel={dialog?.confirm || "OK"}
        destructive={action?.kind === "reject" || action?.kind === "cancel"}
        busy={run.isPending}
        onClose={() => setAction(null)}
        onConfirm={(note) => action && run.mutate({ kind: action.kind, id: action.appt._id, note })}
      />
    </div>
  );
}

const PLAN_STATUS: Record<PlanPeriodStatus, { label: string; cls: string }> = {
  free: { label: "Open for meetings", cls: "bg-[#DCFCE7] text-[#166534] ring-[#BBF7D0]" },
  class: { label: "Your class", cls: "bg-[#FEF3C7] text-[#92400E] ring-[#FDE68A]" },
};

export function AvailabilityEditor() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const availQ = useQuery({ queryKey: ["appointments", "availability"], queryFn: fetchMyAvailability });
  const planQ = useQuery({ queryKey: ["appointments", "meeting-plan"], queryFn: fetchMyMeetingPlan });
  const [form, setForm] = useState<TeacherAvailability | null>(null);

  useEffect(() => {
    if (availQ.data && !form) {
      setForm({
        slotMinutes: availQ.data.slotMinutes || 15,
        mode: availQ.data.mode || "in_person",
        location: availQ.data.location || "",
        note: availQ.data.note || "",
        active: availQ.data.active !== false,
      });
    }
  }, [availQ.data, form]);

  const save = useMutation({
    mutationFn: () => saveMyAvailability(form!),
    onSuccess: () => {
      toast({ title: "Meeting settings saved" });
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  if (!form) return <div className="h-40 animate-pulse rounded-xl bg-white" />;

  const set = (patch: Partial<TeacherAvailability>) => setForm({ ...form, ...patch });
  const week = planQ.data?.week || {};

  return (
    <div className="space-y-4">
      <div className={cn(cardClass, "flex items-center justify-between gap-3")}>
        <div>
          <p className="font-bold text-[#1a2b4b]">Accept meeting requests</p>
          <p className="text-[13px] text-muted-foreground">Turn off to pause new bookings.</p>
        </div>
        <Switch checked={form.active} onCheckedChange={(v) => set({ active: v })} />
      </div>

      <div className={cn(cardClass, "grid gap-3 sm:grid-cols-3")}>
        <label className="space-y-1 text-[13px] font-semibold">
          <span>Meeting length</span>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.slotMinutes}
            onChange={(e) => set({ slotMinutes: Number(e.target.value) })}
          >
            {[10, 15, 20, 30, 40].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-[13px] font-semibold">
          <span>Meeting type</span>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.mode}
            onChange={(e) => set({ mode: e.target.value as TeacherAvailability["mode"] })}
          >
            <option value="in_person">In person</option>
            <option value="online">Online</option>
            <option value="both">Parent chooses</option>
          </select>
        </label>
        <label className="space-y-1 text-[13px] font-semibold">
          <span>Location</span>
          <Input value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="e.g. Staff room" />
        </label>
        <label className="space-y-1 text-[13px] font-semibold sm:col-span-3">
          <span>Note for parents (optional)</span>
          <Textarea rows={2} value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Please bring the diary" />
        </label>
        <div className="flex justify-end sm:col-span-3">
          <Button className="h-10 gap-2 rounded-md bg-slate-900 text-white hover:bg-slate-800" onClick={() => save.mutate()} disabled={save.isPending}>
            <CalendarCheck2 className="h-4 w-4" />
            {save.isPending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </div>

      <div className={cn(cardClass, "space-y-2")}>
        <p className="font-bold text-[#1a2b4b]">Your meeting periods (from the timetable)</p>
        <p className="text-[13px] text-muted-foreground">
          On days you teach, parents can book you in every period where you have no lecture. Periods with your
          lectures are shown to parents as blocked. To change these, the timetable has to change.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {(Object.keys(PLAN_STATUS) as PlanPeriodStatus[]).map((k) => (
            <span key={k} className={cn("rounded-md px-2 py-0.5 text-[11.5px] font-semibold ring-1", PLAN_STATUS[k].cls)}>
              {PLAN_STATUS[k].label}
            </span>
          ))}
        </div>
        {planQ.isLoading ? (
          <div className="h-32 animate-pulse rounded-lg bg-slate-50" />
        ) : (
          <div className="divide-y">
            {WEEKDAYS.map((day) => {
              const plan = week[day];
              const open = plan?.periods.filter((p) => p.status === "free").length || 0;
              return (
                <div key={day} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                  <div className="w-28 shrink-0 pt-1 text-[14px] font-bold capitalize">
                    {day}
                    {plan?.onCampus ? (
                      <span className="block text-[11.5px] font-medium text-muted-foreground">
                        {open ? `${open} open period${open > 1 ? "s" : ""}` : "No open period"}
                      </span>
                    ) : null}
                  </div>
                  {plan?.onCampus ? (
                    <div className="flex flex-1 flex-wrap gap-1.5">
                      {plan.periods.map((p) => (
                        <span
                          key={p.startTime}
                          title={PLAN_STATUS[p.status].label}
                          className={cn("rounded-md px-2 py-1 text-[12px] font-semibold ring-1", PLAN_STATUS[p.status].cls)}
                        >
                          {p.label} · {to12h(p.startTime)}–{to12h(p.endTime)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="flex flex-1 items-center gap-1 pt-1 text-[13px] text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" /> No classes, so no meetings
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
