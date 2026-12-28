import { getApiRoot, parseJson } from "@/lib/api";
import { authedFetch } from "@/lib/auth";

/** Parent review as website visitors see it. */
export interface PublicReview {
  _id: string;
  name: string;
  role: string;
  quote: string;
  /** /uploads/website/... or empty; visitors load it through `publicPhotoUrl`. */
  photo?: string;
  /** Stars 1-5; 0 or missing: none shown. */
  rating?: number;
}
export interface WebsiteReview extends PublicReview {
  visible: boolean;
  createdAt: string;
}
export type ReviewInput = Pick<WebsiteReview, "name" | "role" | "quote" | "photo" | "rating" | "visible">;

/** Urdu (Arabic script) text reads right to left and needs its own font. */
export const isUrdu = (text: string) => /[\u0600-\u06FF]/.test(text);

async function read<T>(res: Response): Promise<T> {
  const body = await parseJson<{ data?: T; message?: string; details?: string[] }>(res);
  if (!res.ok) throw new Error(body.details?.[0] || body.message || `Request failed (${res.status})`);
  return body.data as T;
}

export const REVIEWS_KEY = ["website-reviews"];
export const PUBLIC_REVIEWS_KEY = ["public-reviews"];

export const fetchPublicReviews = async () => read<PublicReview[]>(await fetch(`${getApiRoot()}/public/reviews`));
export const fetchReviews = async () => read<WebsiteReview[]>(await authedFetch("/reviews"));
/** Adds a review, or updates it when `id` is given. */
export const saveReview = async (input: Partial<ReviewInput>, id?: string) =>
  read<WebsiteReview>(
    await authedFetch(id ? `/reviews/${id}` : "/reviews", { method: id ? "PATCH" : "POST", body: JSON.stringify(input) }),
  );
export const deleteReview = async (id: string) =>
  read<{ deleted: true }>(await authedFetch(`/reviews/${id}`, { method: "DELETE" }));
