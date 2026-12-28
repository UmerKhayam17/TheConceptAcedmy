import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authedFetch } from "@/lib/auth";
import { parseJson } from "@/lib/api";
import socketService from "@/services/socket/socket.service";

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LeaveRequest {
  _id: string;
  kind: "staff" | "student";
  applicant: { _id: string; name: string; phone: string; profileImage: string; role: string } | null;
  student: { _id: string; name: string; rollNumber: string; photo: string; className: string; sectionName: string } | null;
  startDate: string;
  endDate: string;
  dateLabel: string;
  /** School days in the range (off days and holidays left out). */
  schoolDays: number;
  reason: string;
  attachmentType: "" | "image" | "pdf";
  status: LeaveStatus;
  adminNote: string;
  reviewedBy?: { _id: string; name: string } | null;
  reviewedAt?: string;
  /** Days marked as Leave in attendance. */
  markedDays: string[];
  /** The signed-in user may still withdraw it. */
  canCancel: boolean;
  createdAt: string;
}

export const LEAVE_KEY = ["leave-requests"];

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; cls: string }> = {
  pending: { label: "Waiting", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "Approved", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Not approved", cls: "bg-red-100 text-red-800" },
  cancelled: { label: "Cancelled", cls: "bg-slate-100 text-slate-600" },
};

/** Name of the person who will be away. */
export const leavePerson = (r: LeaveRequest) => (r.kind === "student" ? r.student?.name : r.applicant?.name) || "—";

export const daysText = (n: number) => `${n} school ${n === 1 ? "day" : "days"}`;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authedFetch(`/leave-requests${path}`, init);
  const body = await parseJson<{ data?: T; message?: string; details?: string[] }>(res);
  if (!res.ok) throw new Error(body.details?.[0] || body.message || `Request failed (${res.status})`);
  return body.data as T;
}

export const fetchLeaveRequests = () => api<LeaveRequest[]>("/");

export function applyForLeave(input: {
  student?: string;
  startDate: string;
  endDate: string;
  reason: string;
  attachment: File | null;
}) {
  const form = new FormData();
  if (input.student) form.append("student", input.student);
  form.append("startDate", input.startDate);
  form.append("endDate", input.endDate);
  form.append("reason", input.reason);
  if (input.attachment) form.append("attachment", input.attachment);
  return api<LeaveRequest>("/", { method: "POST", body: form });
}

export const answerLeave = (id: string, action: "approve" | "reject" | "cancel", note = "") =>
  api<LeaveRequest>(`/${id}/${action}`, { method: "PATCH", body: JSON.stringify({ note }) });

/** Same answer for several waiting requests; `failed` lists the ones that could not be answered. */
export const answerLeaves = (ids: string[], action: "approve" | "reject", note = "") =>
  api<{ done: number; markedDays: number; failed: { id: string; message: string }[] }>("/bulk", {
    method: "PATCH",
    body: JSON.stringify({ ids, action, note }),
  });

export async function fetchLeaveAttachment(id: string): Promise<Blob> {
  const res = await authedFetch(`/leave-requests/${id}/attachment`);
  if (!res.ok) throw new Error((await parseJson<{ message?: string }>(res)).message || "Could not open the attachment");
  return res.blob();
}

/** Reloads the list when a leave notification arrives (new request, or an answer). */
export function useLeaveLiveRefresh() {
  const qc = useQueryClient();
  useEffect(() => {
    const handler = (payload: unknown) => {
      if ((payload as { moduleKey?: string } | null)?.moduleKey === "leave") {
        void qc.invalidateQueries({ queryKey: LEAVE_KEY });
      }
    };
    socketService.onNotificationNew(handler);
    return () => socketService.offNotificationNew(handler);
  }, [qc]);
}
