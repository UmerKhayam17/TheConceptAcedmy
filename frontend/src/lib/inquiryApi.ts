import { getApiRoot, parseJson } from "@/lib/api";
import { authedFetch } from "@/lib/auth";

export type InquiryStatus = "new" | "contacted" | "closed";

/** Sent from the public website: an admission application or a contact message. */
export interface WebsiteInquiry {
  _id: string;
  kind: "admission" | "contact";
  /** Student (admission) or sender (contact). */
  name: string;
  fatherName: string;
  program: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: InquiryStatus;
  handledBy?: { name?: string } | null;
  handledAt?: string;
  createdAt: string;
}

export type AdmissionInput = {
  name: string;
  fatherName: string;
  program: string;
  phone: string;
  email: string;
  message: string;
  /** Hidden field: people leave it empty, bots fill it in. */
  website: string;
};
export type ContactInput = { name: string; email: string; subject: string; message: string; website: string };

async function read<T>(res: Response): Promise<T> {
  const body = await parseJson<{ data?: T; message?: string; details?: string[] }>(res);
  if (!res.ok) throw new Error(body.details?.[0] || body.message || `Request failed (${res.status})`);
  return body.data as T;
}

const send = async (path: string, input: AdmissionInput | ContactInput) =>
  read<{ received: true }>(
    await fetch(`${getApiRoot()}/public/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
export const sendAdmission = (input: AdmissionInput) => send("admission", input);
export const sendContact = (input: ContactInput) => send("contact", input);

export const INQUIRIES_KEY = ["website-inquiries"];
/** Under INQUIRIES_KEY, so it reloads together with the list. */
export const NEW_INQUIRIES_KEY = [...INQUIRIES_KEY, "new-count"];
export const fetchNewInquiryCount = async () => (await read<{ count: number }>(await authedFetch("/inquiries/new-count"))).count;
export const fetchInquiries = async () => read<WebsiteInquiry[]>(await authedFetch("/inquiries"));
export const setInquiryStatus = async (id: string, status: InquiryStatus) =>
  read<WebsiteInquiry>(await authedFetch(`/inquiries/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }));
export const deleteInquiry = async (id: string) =>
  read<{ deleted: true }>(await authedFetch(`/inquiries/${id}`, { method: "DELETE" }));
