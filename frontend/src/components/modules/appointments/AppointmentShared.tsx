import { useState, type ReactNode } from "react";
import { CalendarDays, Clock, MapPin, MessageSquareText, UserRound, Video } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { resolveUploadUrl } from "@/lib/api";
import { STATUS_META, to12h, type Appointment } from "@/lib/appointmentsApi";
import { cn } from "@/lib/utils";

export function Avatar({ src, className }: { src?: string; className?: string }) {
  const url = src ? resolveUploadUrl(src) : "";
  return (
    <span
      className={cn(
        "grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#DBEAFE] text-[#0867cc]",
        className,
      )}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-5 w-5" />}
    </span>
  );
}

export function StatusPill({ status }: { status: Appointment["status"] }) {
  const meta = STATUS_META[status];
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap", meta.cls)}>
      {meta.label}
    </span>
  );
}

/** One appointment card; `who` decides whose name is the headline. */
export function AppointmentCard({
  appt,
  who,
  actions,
}: {
  appt: Appointment;
  who: "teacher" | "parent";
  actions?: ReactNode;
}) {
  const person = who === "teacher" ? appt.teacher : appt.parent;
  return (
    <article className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
      <div className="flex items-start gap-3">
        <Avatar src={person?.profileImage} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-extrabold text-[#0F172A]">{person?.name || "—"}</p>
              <p className="truncate text-[12.5px] font-semibold text-[#64748B]">
                {who === "parent" ? "Parent of " : "About "}
                {appt.student?.studentName || "student"}
                {who === "parent" && appt.parent?.phone ? ` · ${appt.parent.phone}` : ""}
              </p>
            </div>
            <StatusPill status={appt.status} />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold text-[#334155]">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-[#0867cc]" />
              {appt.dateLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#0867cc]" />
              {appt.label}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {appt.mode === "online" ? (
                <Video className="h-4 w-4 text-[#0867cc]" />
              ) : (
                <MapPin className="h-4 w-4 text-[#0867cc]" />
              )}
              {appt.mode === "online" ? "Online" : "In person"}
            </span>
          </div>
          <p className="mt-2 flex gap-1.5 text-[13px] text-[#475569]">
            <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
            <span className="break-words">{appt.reason}</span>
          </p>
          <RescheduledNote appt={appt} className="mt-2 rounded-xl bg-[#FEF3C7] px-3 py-2" />
          {appt.teacherNote ? (
            <p className="mt-2 rounded-xl bg-[#F1F5F9] px-3 py-2 text-[12.5px] text-[#334155]">
              <span className="font-bold">Teacher note: </span>
              {appt.teacherNote}
            </p>
          ) : null}
          {appt.status === "cancelled" && appt.cancelReason ? (
            <p className="mt-2 rounded-xl bg-[#F1F5F9] px-3 py-2 text-[12.5px] text-[#334155]">
              <span className="font-bold">Cancelled by {appt.cancelledBy || "user"}: </span>
              {appt.cancelReason}
            </p>
          ) : null}
          {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      </div>
    </article>
  );
}

/** Confirm dialog with an optional note / reason box. */
export function NoteDialog({
  open,
  title,
  description,
  placeholder,
  confirmLabel,
  destructive,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description?: string;
  placeholder?: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setNote("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={placeholder || "Optional note"}
          maxLength={500}
          rows={3}
        />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Back
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy}
            onClick={() => {
              onConfirm(note.trim());
              setNote("");
            }}
          >
            {busy ? "Please wait…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EmptyState({ icon, title, hint }: { icon: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border border-dashed border-[#CBD5E1] bg-white px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#DBEAFE] text-[#0867cc]">{icon}</span>
      <p className="mt-3 text-[15px] font-extrabold text-[#0F172A]">{title}</p>
      {hint ? <p className="mt-1 max-w-xs text-[13px] text-[#64748B]">{hint}</p> : null}
    </div>
  );
}

export function SegTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="flex gap-1 rounded-2xl bg-[#E2E8F0]/70 p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[13px] font-bold transition-colors",
            value === t.value ? "bg-white text-[#0867cc] shadow-sm" : "text-[#475569]",
          )}
        >
          {t.label}
          {t.count ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#0867cc] px-1 text-[11px] text-white">
              {t.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

function shortDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "Time changed by the teacher (was Tue 8 Dec, 5:25 PM)" — shown when a meeting was moved. */
export function RescheduledNote({ appt, className }: { appt: Appointment; className?: string }) {
  const from = appt.rescheduledFrom;
  if (!from?.date || !from.startTime) return null;
  return (
    <p className={cn("text-[12.5px] font-semibold text-[#92400E]", className)}>
      Time changed by the teacher (was {shortDate(from.date)}, {to12h(from.startTime)})
    </p>
  );
}

/** Teacher picks any new date / start / end time for a parent's meeting request. */
export function ChangeTimeDialog({
  appt,
  busy,
  minDate,
  onClose,
  onConfirm,
}: {
  appt: Appointment | null;
  busy?: boolean;
  minDate: string;
  onClose: () => void;
  onConfirm: (v: { date: string; startTime: string; endTime: string; note: string }) => void;
}) {
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  const [lastId, setLastId] = useState<string | null>(null);

  // Prefill with the requested time whenever a new meeting is opened.
  if (appt && appt._id !== lastId) {
    setLastId(appt._id);
    setDate(appt.date < minDate ? minDate : appt.date);
    setStart(appt.startTime);
    setEnd(appt.endTime);
    setNote("");
  }
  if (!appt && lastId) setLastId(null);

  const invalid = !date || !start || !end || end <= start;
  return (
    <Dialog open={Boolean(appt)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change meeting time</DialogTitle>
          <DialogDescription>
            {appt
              ? `${appt.parent?.name || "Parent"} asked for ${shortDate(appt.date)}, ${appt.label}. Set any time that suits you; the meeting is confirmed at the new time and the parent is notified.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ct-date">Date</Label>
            <Input id="ct-date" type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ct-start">Start time</Label>
              <Input id="ct-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ct-end">End time</Label>
              <Input id="ct-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          {start && end && end <= start ? (
            <p className="text-[12.5px] font-medium text-red-600">End time must be after the start time.</p>
          ) : null}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Message for the parent (optional), e.g. I have a lecture then, please come at this time"
            maxLength={500}
            rows={3}
          />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Back
          </Button>
          <Button disabled={busy || invalid} onClick={() => onConfirm({ date, startTime: start, endTime: end, note: note.trim() })}>
            {busy ? "Please wait…" : "Save new time"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
