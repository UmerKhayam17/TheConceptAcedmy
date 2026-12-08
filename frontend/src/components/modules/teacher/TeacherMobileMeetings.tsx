import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, Check, Clock, MapPin, MessageSquareText, Phone, Settings2, Video, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { localTodayYmd } from "@/lib/localDate";
import {
  STATUS_META,
  approveAppointment,
  cancelAppointment,
  completeAppointment,
  fetchAppointments,
  rejectAppointment,
  rescheduleAppointment,
  useAppointmentLiveRefresh,
  type Appointment,
} from "@/lib/appointmentsApi";
import { Avatar, ChangeTimeDialog, NoteDialog, RescheduledNote } from "@/components/modules/appointments/AppointmentShared";
import TeacherMobileMeetingSettings from "./TeacherMobileMeetingSettings";
import { cn } from "@/lib/utils";

type Tab = "requests" | "upcoming" | "past";
type Kind = "approve" | "reject" | "cancel" | "complete";

function dateTile(ymd: string) {
  const d = new Date(`${ymd}T12:00:00`);
  return {
    month: d.toLocaleDateString("en-GB", { month: "short" }),
    day: String(d.getDate()),
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }),
  };
}

const DIALOG: Record<Kind, { title: string; confirm: string; placeholder: string; destructive?: boolean }> = {
  approve: { title: "Confirm this meeting?", confirm: "Confirm", placeholder: "Note for the parent (optional), e.g. room number" },
  reject: { title: "Decline this request?", confirm: "Decline", placeholder: "Reason (optional), e.g. please pick another day", destructive: true },
  cancel: { title: "Cancel this meeting?", confirm: "Cancel meeting", placeholder: "Reason (optional)", destructive: true },
  complete: { title: "Mark meeting as done?", confirm: "Mark done", placeholder: "Meeting notes (optional)" },
};

function MeetingCard({
  a,
  today,
  onAction,
  onMove,
}: {
  a: Appointment;
  today: string;
  onAction: (kind: Kind, a: Appointment) => void;
  onMove: (a: Appointment) => void;
}) {
  const t = dateTile(a.date);
  const isToday = a.date === today;
  const open = a.date >= today;
  const phone = a.parent?.phone && a.parent.phone !== "N/A" ? a.parent.phone : "";
  const meta = STATUS_META[a.status];
  return (
    <article
      className={cn(
        "overflow-hidden rounded-[20px] border bg-white shadow-[0_4px_14px_rgba(15,23,42,0.05)]",
        (a.status === "cancelled" || a.status === "rejected") && "opacity-80",
        a.status === "pending" && open ? "border-[#FCD34D]" : isToday && a.status === "approved" ? "border-[#86EFAC]" : "border-[#E2E8F0]",
      )}
    >
      <div className="flex items-center gap-2.5 px-4 pt-3.5">
        <Avatar src={a.parent?.profileImage} className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-[#0F172A]">{a.parent?.name || "Parent"}</p>
          <p className="truncate text-[11.5px] font-medium text-[#64748B]">Parent of {a.student?.studentName || "student"}</p>
        </div>
        {phone ? (
          <a
            href={`tel:${phone.replace(/[^\d+]/g, "")}`}
            aria-label={`Call ${a.parent?.name || "parent"}`}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#DCFCE7] text-[#16A34A]"
          >
            <Phone className="h-[18px] w-[18px]" />
          </a>
        ) : null}
      </div>

      <div className="mx-4 mt-2.5 flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] p-2">
        <span
          className={cn(
            "grid h-12 w-11 shrink-0 place-items-center rounded-xl text-center",
            isToday ? "bg-[#16A34A] text-white" : "bg-[#0867cc] text-white",
          )}
        >
          <span>
            <span className="block text-[9px] font-bold uppercase leading-tight">{t.month}</span>
            <span className="block text-[17px] font-extrabold leading-none">{t.day}</span>
            <span className="block text-[9px] font-bold leading-tight">{isToday ? "Today" : t.weekday}</span>
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#0F172A]">
            <Clock className="h-3.5 w-3.5 text-[#0867cc]" />
            {a.label}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B]">
            {a.mode === "online" ? <Video className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
            {a.mode === "online" ? "Online" : "In person"}
          </span>
          <RescheduledNote appt={a} className="mt-0.5 text-[11px]" />
        </span>
        <span className={cn("shrink-0 self-start rounded-full px-2 py-0.5 text-[10.5px] font-semibold", meta.cls)}>{meta.label}</span>
      </div>

      <p className="mx-4 mt-2.5 flex gap-2 text-[12.5px] leading-[18px] text-[#334155]">
        <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
        <span className="break-words">{a.reason}</span>
      </p>
      {a.teacherNote ? (
        <p className="mx-4 mt-2 rounded-lg bg-[#EFF6FF] px-2.5 py-1.5 text-[11.5px] leading-4 text-[#1E3A8A]">
          <span className="font-bold">Your note: </span>
          {a.teacherNote}
        </p>
      ) : null}
      {a.status === "cancelled" && a.cancelReason ? (
        <p className="mx-4 mt-2 rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-[11.5px] leading-4 text-[#334155]">
          <span className="font-bold">Cancelled by {a.cancelledBy || "user"}: </span>
          {a.cancelReason}
        </p>
      ) : null}

      <div className="px-4 pb-3.5 pt-2.5">
        {a.status === "pending" && open ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAction("approve", a)}
              className="col-span-2 flex h-10 items-center justify-center gap-2 rounded-xl bg-[#16A34A] text-[13px] font-bold text-white"
            >
              <Check className="h-4 w-4" /> Approve
            </button>
            <button type="button" onClick={() => onMove(a)} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[13px] font-bold text-[#0867cc]">
              <Clock className="h-4 w-4" /> Change time
            </button>
            <button type="button" onClick={() => onAction("reject", a)} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[13px] font-bold text-[#DC2626]">
              <X className="h-4 w-4" /> Decline
            </button>
          </div>
        ) : a.status === "approved" ? (
          <div className="grid grid-cols-2 gap-2">
            {a.date <= today ? (
              <button
                type="button"
                onClick={() => onAction("complete", a)}
                className={cn("flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0867cc] text-[13px] font-bold text-white", !open && "col-span-2")}
              >
                <CalendarCheck2 className="h-4 w-4" /> Mark done
              </button>
            ) : null}
            {open ? (
              <>
                <button type="button" onClick={() => onMove(a)} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[13px] font-bold text-[#0867cc]">
                  <Clock className="h-4 w-4" /> Change time
                </button>
                <button
                  type="button"
                  onClick={() => onAction("cancel", a)}
                  className={cn(
                    "flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[13px] font-bold text-[#DC2626]",
                    a.date <= today && "col-span-2",
                  )}
                >
                  <X className="h-4 w-4" /> Cancel
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** Teacher phone Parent Meetings: Requests / Upcoming / Past tabs with app-style meeting cards. */
export default function TeacherMobileMeetings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  useAppointmentLiveRefresh();
  const today = localTodayYmd();
  const [tab, setTab] = useState<Tab>("requests");
  const [params, setParams] = useSearchParams();
  const settings = params.get("view") === "settings";
  const openSettings = () => {
    const next = new URLSearchParams(params);
    next.set("view", "settings");
    setParams(next);
  };
  const [action, setAction] = useState<{ kind: Kind; appt: Appointment } | null>(null);
  const [moving, setMoving] = useState<Appointment | null>(null);

  const listQ = useQuery({ queryKey: ["appointments", "teacher"], queryFn: () => fetchAppointments() });
  const all = useMemo(() => listQ.data || [], [listQ.data]);
  const groups = useMemo(() => {
    const key = (a: Appointment) => a.date + a.startTime;
    const requests = all.filter((a) => a.status === "pending" && a.date >= today).sort((x, y) => key(x).localeCompare(key(y)));
    const upcoming = all.filter((a) => a.status === "approved" && a.date >= today).sort((x, y) => key(x).localeCompare(key(y)));
    const used = new Set([...requests, ...upcoming].map((a) => a._id));
    const past = all.filter((a) => !used.has(a._id)).sort((x, y) => key(y).localeCompare(key(x)));
    return { requests, upcoming, past };
  }, [all, today]);
  const todayCount = useMemo(() => all.filter((a) => a.date === today && a.status === "approved").length, [all, today]);

  const run = useMutation({
    mutationFn: async ({ kind, id, note }: { kind: Kind; id: string; note: string }) => {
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

  if (settings) {
    return (
      <div className="space-y-3 px-4 py-4">
        <TeacherMobileMeetingSettings />
      </div>
    );
  }

  const list = groups[tab];
  const empty = {
    requests: { title: "No new requests", hint: "When a parent books a meeting with you, it shows here for you to approve." },
    upcoming: { title: "No upcoming meetings", hint: "Meetings you approve will show here." },
    past: { title: "No past meetings yet", hint: "Completed, declined and cancelled meetings show here." },
  }[tab];

  return (
    <div className="space-y-3.5 px-4 py-4">
      {todayCount > 0 ? (
        <button
          type="button"
          onClick={() => setTab("upcoming")}
          className="flex w-full items-center gap-3 rounded-[20px] bg-[linear-gradient(135deg,#15803D,#22C55E)] px-4 py-3 text-left text-white shadow-[0_8px_18px_#16a34a40]"
        >
          <CalendarCheck2 className="h-6 w-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">
              {todayCount} meeting{todayCount === 1 ? "" : "s"} today
            </span>
            <span className="block text-[12.5px] font-semibold text-white/85">Tap to see them</span>
          </span>
        </button>
      ) : null}

      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-2xl bg-[#EEF2F7] p-1" role="tablist" aria-label="Meetings">
          {(
            [
              ["requests", "Requests", groups.requests.length],
              ["upcoming", "Upcoming", groups.upcoming.length],
              ["past", "Past", groups.past.length],
            ] as const
          ).map(([k, label, n]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                "flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold",
                tab === k ? "bg-white text-[#0867cc] shadow-sm" : "text-[#64748B]",
              )}
            >
              {label}
              {n > 0 ? (
                <span
                  className={cn(
                    "grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-extrabold",
                    k === "requests" ? "bg-[#F04444] text-white" : tab === k ? "bg-[#DBEAFE] text-[#0867cc]" : "bg-white text-[#64748B]",
                  )}
                >
                  {n}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openSettings}
          aria-label="Meeting settings"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-[#E2E8F0] bg-white text-[#475569]"
        >
          <Settings2 className="h-5 w-5" />
        </button>
      </div>

      {listQ.isLoading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-[22px] bg-white" />
          ))}
        </div>
      ) : listQ.isError ? (
        <p className="rounded-2xl bg-red-50 px-4 py-6 text-center text-[14px] font-semibold text-red-700">
          {(listQ.error as Error)?.message || "Could not load meetings."}
        </p>
      ) : list.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <CalendarCheck2 className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">{empty.title}</p>
          <p className="mt-0.5 text-[13px] text-[#64748B]">{empty.hint}</p>
        </div>
      ) : (
        <div className="space-y-3" aria-label={`${tab} meetings`}>
          {list.map((a) => (
            <MeetingCard key={a._id} a={a} today={today} onAction={(kind, appt) => setAction({ kind, appt })} onMove={setMoving} />
          ))}
        </div>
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
        title={action ? DIALOG[action.kind].title : ""}
        description={action ? `${action.appt.parent?.name || "Parent"} · ${action.appt.dateLabel} · ${action.appt.label}` : ""}
        placeholder={action ? DIALOG[action.kind].placeholder : ""}
        confirmLabel={action ? DIALOG[action.kind].confirm : "OK"}
        destructive={Boolean(action && DIALOG[action.kind].destructive)}
        busy={run.isPending}
        onClose={() => setAction(null)}
        onConfirm={(note) => action && run.mutate({ kind: action.kind, id: action.appt._id, note })}
      />
    </div>
  );
}
