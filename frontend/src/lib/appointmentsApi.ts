import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authedFetch } from "@/lib/auth";
import { parseJson } from "@/lib/api";
import socketService from "@/services/socket/socket.service";

export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";
export const WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
export const WEEKDAY_SHORT: Record<Weekday, string> = {
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
  sunday: "Sun",
};

export type AppointmentStatus = "pending" | "approved" | "rejected" | "cancelled" | "completed";
export type MeetingMode = "in_person" | "online" | "both";

export interface MeetingTeacher {
  _id: string;
  name: string;
  profileImage: string;
  designation: string;
  subjects: string[];
  availableDays: Weekday[];
  mode: MeetingMode;
  location: string;
  note: string;
  acceptingBookings: boolean;
}

export interface MeetingSlot {
  startTime: string;
  endTime: string;
  label: string;
  /** Timetable period the slot falls in, e.g. "Period 3". */
  period?: string;
  available: boolean;
  reason: null | "past" | "in_class" | "booked";
}

export interface DaySlots {
  date: string;
  weekday: Weekday;
  closedReason: string | null;
  slots: MeetingSlot[];
}

/** Meeting settings only: meeting times come from free periods in the timetable. */
export interface TeacherAvailability {
  slotMinutes: number;
  mode: MeetingMode;
  location: string;
  note: string;
  active: boolean;
}

interface PersonRef {
  _id: string;
  name: string;
  profileImage?: string;
  phone?: string;
  email?: string;
  designation?: string;
}

export interface Appointment {
  _id: string;
  teacher: PersonRef | null;
  parent: PersonRef | null;
  student: { _id: string; studentName: string; rollNumber?: string } | null;
  date: string;
  dateLabel: string;
  startTime: string;
  endTime: string;
  label: string;
  reason: string;
  mode: "in_person" | "online";
  status: AppointmentStatus;
  teacherNote?: string;
  cancelReason?: string;
  cancelledBy?: "parent" | "teacher" | "admin" | null;
  /** The time the parent asked for, when the teacher changed it. */
  rescheduledFrom?: { date: string; startTime: string; endTime: string } | null;
  rescheduledAt?: string;
  createdAt: string;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authedFetch(`/appointments${path}`, init);
  const body = await parseJson<{ data?: T; message?: string; details?: unknown }>(res);
  if (!res.ok) {
    const details = Array.isArray(body.details) ? body.details.map(String).join(", ") : "";
    throw new Error(body.message === "Validation failed" && details ? details : body.message || details || `Request failed (${res.status})`);
  }
  return body.data as T;
}

const json = (method: string, data?: unknown): RequestInit => ({
  method,
  body: data === undefined ? undefined : JSON.stringify(data),
});

export const fetchMeetingTeachers = (studentId: string) =>
  api<MeetingTeacher[]>(`/teachers?student=${encodeURIComponent(studentId)}`);

export const fetchDaySlots = (teacherId: string, date: string) =>
  api<DaySlots>(`/slots?teacher=${encodeURIComponent(teacherId)}&date=${date}`);

export const fetchAppointments = (params: { scope?: "upcoming" | "past"; status?: string } = {}) => {
  const q = new URLSearchParams();
  if (params.scope) q.set("scope", params.scope);
  if (params.status) q.set("status", params.status);
  const s = q.toString();
  return api<Appointment[]>(s ? `/?${s}` : "/");
};

export const fetchAppointmentSummary = () => api<{ pending: number; upcoming: number }>("/summary");

export const bookAppointment = (body: {
  teacher: string;
  student: string;
  date: string;
  startTime: string;
  reason: string;
  mode?: "in_person" | "online";
}) => api<Appointment>("/", json("POST", body));

export const approveAppointment = (id: string, note?: string) =>
  api<Appointment>(`/${id}/approve`, json("PATCH", { note: note || "" }));
export const rejectAppointment = (id: string, note?: string) =>
  api<Appointment>(`/${id}/reject`, json("PATCH", { note: note || "" }));
export const rescheduleAppointment = (
  id: string,
  body: { date: string; startTime: string; endTime?: string; note?: string },
) => api<Appointment>(`/${id}/reschedule`, json("PATCH", body));
export const cancelAppointment = (id: string, reason?: string) =>
  api<Appointment>(`/${id}/cancel`, json("PATCH", { reason: reason || "" }));
export const completeAppointment = (id: string, note?: string) =>
  api<Appointment>(`/${id}/complete`, json("PATCH", { note: note || "" }));

export const fetchMyAvailability = () => api<TeacherAvailability>("/availability");
export const saveMyAvailability = (body: TeacherAvailability) =>
  api<TeacherAvailability>("/availability", json("PUT", body));
export type PlanPeriodStatus = "class" | "free";
export interface MeetingPlan {
  week: Partial<
    Record<Weekday, { onCampus: boolean; periods: { label: string; startTime: string; endTime: string; status: PlanPeriodStatus }[] }>
  >;
}
export const fetchMyMeetingPlan = () => api<MeetingPlan>("/my-meeting-plan");

/** Query keys refreshed when an appointment notification arrives. */
export const APPOINTMENT_KEYS = ["appointments", "appointment-slots", "appointment-summary"];

/** Live refresh: any appointment notification for this user reloads appointment queries. */
export function useAppointmentLiveRefresh() {
  const qc = useQueryClient();
  useEffect(() => {
    const handler = (payload: unknown) => {
      const p = (payload || {}) as { moduleKey?: string; type?: string };
      if (p.moduleKey === "parentMeetings" || String(p.type || "").startsWith("appointment_")) {
        APPOINTMENT_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      }
    };
    socketService.onNotificationNew(handler);
    return () => socketService.offNotificationNew(handler);
  }, [qc]);
}

/** "13:30" → "1:30 PM" */
export function to12h(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export const STATUS_META: Record<AppointmentStatus, { label: string; cls: string }> = {
  pending: { label: "Waiting for teacher", cls: "bg-[#FEF3C7] text-[#92400E]" },
  approved: { label: "Confirmed", cls: "bg-[#DCFCE7] text-[#166534]" },
  rejected: { label: "Declined", cls: "bg-[#FEE2E2] text-[#991B1B]" },
  cancelled: { label: "Cancelled", cls: "bg-[#F1F5F9] text-[#475569]" },
  completed: { label: "Completed", cls: "bg-[#DBEAFE] text-[#1E40AF]" },
};
