import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, CalendarOff, Clock, MapPin, MessageSquareText, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  WEEKDAYS,
  fetchMyAvailability,
  fetchMyMeetingPlan,
  saveMyAvailability,
  to12h,
  type TeacherAvailability,
  type Weekday,
} from "@/lib/appointmentsApi";
import { cn } from "@/lib/utils";

const LENGTHS = [10, 15, 20, 30, 40];
const MODES: { value: TeacherAvailability["mode"]; label: string }[] = [
  { value: "in_person", label: "In person" },
  { value: "online", label: "Online" },
  { value: "both", label: "Parent chooses" },
];
const DAY: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

function range(start: string, end: string) {
  const a = to12h(start);
  const b = to12h(end);
  const am = (x: string) => x.slice(-2);
  return am(a) === am(b) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
}

function Label({ children }: { children: string }) {
  return <p className="mb-2 text-[11.5px] font-bold uppercase tracking-wide text-[#94A3B8]">{children}</p>;
}

/** Teacher phone "Meeting settings": accept toggle, meeting options and the weekly meeting times. */
export default function TeacherMobileMeetingSettings() {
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
    mutationFn: (next: TeacherAvailability) => saveMyAvailability(next),
    onSuccess: () => {
      toast({ title: "Meeting settings saved" });
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  if (!form) return <div className="h-40 animate-pulse rounded-[22px] bg-white" />;
  const set = (patch: Partial<TeacherAvailability>) => setForm({ ...form, ...patch });
  const week = planQ.data?.week || {};
  const teaching = WEEKDAYS.filter((d) => week[d]?.onCampus);
  const offDays = WEEKDAYS.filter((d) => !week[d]?.onCampus);

  return (
    <div className="space-y-3.5">
      {/* Accepting toggle — saves straight away */}
      <section
        className={cn(
          "flex items-center gap-3 rounded-[22px] p-4 shadow-[0_6px_18px_rgba(15,23,42,0.06)]",
          form.active ? "bg-[linear-gradient(135deg,#0B4FA8,#0867cc_55%,#2F8CF0)] text-white" : "border border-[#E2E8F0] bg-white text-[#0F172A]",
        )}
      >
        <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", form.active ? "bg-white/20" : "bg-[#F1F5F9] text-[#64748B]")}>
          {form.active ? <CalendarCheck2 className="h-5 w-5" /> : <CalendarOff className="h-5 w-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">{form.active ? "Accepting meeting requests" : "Bookings paused"}</span>
          <span className={cn("block text-[12px] font-medium", form.active ? "text-white/85" : "text-[#64748B]")}>
            {form.active ? "Parents can book you in your free periods." : "Parents can't book new meetings right now."}
          </span>
        </span>
        <Switch
          checked={form.active}
          aria-label="Accept meeting requests"
          onCheckedChange={(v) => {
            const next = { ...form, active: v };
            setForm(next);
            save.mutate(next);
          }}
          className={cn(form.active && "data-[state=checked]:bg-white [&>span]:bg-[#0867cc]")}
        />
      </section>

      {/* Options */}
      <section className="space-y-4 rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
        <div>
          <Label>Meeting length</Label>
          <div className="grid grid-cols-5 gap-1.5">
            {LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={form.slotMinutes === m}
                onClick={() => set({ slotMinutes: m })}
                className={cn(
                  "h-11 rounded-xl text-[13px] font-bold",
                  form.slotMinutes === m ? "bg-[#0867cc] text-white shadow-sm" : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
                )}
              >
                {m}
                <span className="block text-[9.5px] font-semibold opacity-80">min</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label>Meeting type</Label>
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#EEF2F7] p-1" role="radiogroup" aria-label="Meeting type">
            {MODES.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={form.mode === o.value}
                onClick={() => set({ mode: o.value })}
                className={cn("h-10 rounded-xl text-[12.5px] font-bold", form.mode === o.value ? "bg-white text-[#0867cc] shadow-sm" : "text-[#64748B]")}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <Label>Location</Label>
          <span className="flex h-12 items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 focus-within:border-[#0867cc] focus-within:bg-white">
            <MapPin className="h-4 w-4 shrink-0 text-[#94A3B8]" />
            <input
              value={form.location}
              onChange={(e) => set({ location: e.target.value })}
              placeholder="e.g. Staff room"
              className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#94A3B8]"
            />
          </span>
        </label>
        <label className="block">
          <Label>Note for parents (optional)</Label>
          <span className="flex gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 focus-within:border-[#0867cc] focus-within:bg-white">
            <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
            <textarea
              rows={2}
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="e.g. Please bring the diary"
              className="min-w-0 flex-1 resize-none bg-transparent text-[14px] leading-5 outline-none placeholder:text-[#94A3B8]"
            />
          </span>
        </label>
        <button
          type="button"
          onClick={() => save.mutate(form)}
          disabled={save.isPending}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[14.5px] font-bold text-white shadow-[0_8px_18px_#0867cc40] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
      </section>

      {/* Weekly meeting times from the timetable */}
      <section className="space-y-2.5">
        <div className="px-1">
          <p className="text-[16px] font-extrabold text-[#08215a]">Your weekly meeting times</p>
          <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#64748B]">
            From your timetable: parents can book any free period on days you teach. Periods with your lectures stay blocked.
          </p>
          <div className="mt-2 flex gap-2 text-[11px] font-bold">
            <span className="rounded-full bg-[#E0EEFF] px-2.5 py-0.5 text-[#0867cc]">Open for meetings</span>
            <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[#92400E]">Your class (blocked)</span>
          </div>
        </div>

        {planQ.isLoading ? (
          <div className="h-32 animate-pulse rounded-[22px] bg-white" />
        ) : (
          <>
            {teaching.length === 0 ? (
              <p className="rounded-[20px] bg-white px-4 py-6 text-center text-[13px] font-semibold text-[#64748B] shadow-sm">
                You have no classes on the timetable yet, so parents can't book you.
              </p>
            ) : null}
            {teaching.map((day) => {
              const periods = week[day]?.periods || [];
              const open = periods.filter((p) => p.status === "free").length;
              const classes = periods.length - open;
              return (
                <div key={day} className="rounded-[20px] border border-[#E2E8F0] bg-white p-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.04)]">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[15px] font-extrabold text-[#0F172A]">{DAY[day]}</span>
                    <span className="text-[11.5px] font-semibold text-[#64748B]">
                      {open} open · {classes} class{classes === 1 ? "" : "es"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {periods.map((p) => (
                      <span
                        key={p.startTime}
                        className={cn(
                          "rounded-xl px-2.5 py-1.5",
                          p.status === "free" ? "bg-[#EFF6FF] ring-1 ring-[#BFDBFE]" : "bg-[#FFFBEB] ring-1 ring-[#FCD34D]",
                        )}
                      >
                        <span className={cn("block text-[11px] font-bold", p.status === "free" ? "text-[#0867cc]" : "text-[#B45309]")}>
                          {p.label} · {p.status === "free" ? "Open" : "Your class"}
                        </span>
                        <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[#475569]">
                          <Clock className="h-3 w-3" />
                          {range(p.startTime, p.endTime)}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
            {offDays.length ? (
              <p className="flex items-start gap-2 rounded-[18px] bg-[#F8FAFC] px-3.5 py-3 text-[12.5px] text-[#64748B] ring-1 ring-[#E2E8F0]">
                <CalendarOff className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <span className="font-bold text-[#475569]">No classes (no meetings): </span>
                  {offDays.map((d) => DAY[d].slice(0, 3)).join(", ")}
                </span>
              </p>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
