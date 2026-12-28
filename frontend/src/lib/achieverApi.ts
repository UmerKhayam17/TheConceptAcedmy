import { getApiRoot, parseJson } from "@/lib/api";
import { authedFetch } from "@/lib/auth";

/** Sections of the website Achievers page, in display order. Same keys as the backend model. */
export const ACHIEVER_CATEGORIES = {
  position: "Position Holders",
  class12: "Class 12",
  class11: "Class 11",
  class10: "Class 10",
  class9: "Class 9",
  mdcat: "MDCAT",
  ecat: "ECAT",
} as const;
export type AchieverCategory = keyof typeof ACHIEVER_CATEGORIES;
export const ACHIEVER_CATEGORY_KEYS = Object.keys(ACHIEVER_CATEGORIES) as AchieverCategory[];

/** Student as website visitors see it. The server sends the best results first. */
export interface PublicAchiever {
  _id: string;
  name: string;
  category: AchieverCategory;
  /** "97%", "185/200", "2nd Position" or empty. */
  result: string;
  note: string;
  /** /uploads/website/... or empty; visitors load it through `publicPhotoUrl`. */
  photo?: string;
}
export interface WebsiteAchiever extends PublicAchiever {
  visible: boolean;
}
export type AchieverInput = Omit<WebsiteAchiever, "_id">;

async function read<T>(res: Response): Promise<T> {
  const body = await parseJson<{ data?: T; message?: string; details?: string[] }>(res);
  if (!res.ok) throw new Error(body.details?.[0] || body.message || `Request failed (${res.status})`);
  return body.data as T;
}

export const ACHIEVERS_KEY = ["website-achievers"];
export const PUBLIC_ACHIEVERS_KEY = ["public-achievers"];

export const fetchPublicAchievers = async () => read<PublicAchiever[]>(await fetch(`${getApiRoot()}/public/achievers`));
export const fetchAchievers = async () => read<WebsiteAchiever[]>(await authedFetch("/achievers"));
/** Adds a student, or updates one when `id` is given. */
export const saveAchiever = async (input: Partial<AchieverInput>, id?: string) =>
  read<WebsiteAchiever>(
    await authedFetch(id ? `/achievers/${id}` : "/achievers", { method: id ? "PATCH" : "POST", body: JSON.stringify(input) }),
  );
export const deleteAchiever = async (id: string) =>
  read<{ deleted: true }>(await authedFetch(`/achievers/${id}`, { method: "DELETE" }));
