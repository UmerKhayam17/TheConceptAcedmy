import { getApiRoot, parseJson } from "@/lib/api";
import { authedFetch } from "@/lib/auth";
import { prepareBlogImage } from "@/lib/blogImage";

/** Address of an achiever, parent or teacher photo for website visitors (no login). */
export const publicPhotoUrl = (photo: string) => `${getApiRoot()}/public/photos/${photo.split("/").pop()}`;

/** Stores one photo and returns its /uploads/website/... path. */
export async function uploadWebsitePhoto(owner: "achievers" | "reviews" | "faculty", file: File): Promise<string> {
  const fd = new FormData();
  fd.append("photo", await prepareBlogImage(file));
  const res = await authedFetch(`/${owner}/photo`, { method: "POST", body: fd });
  const body = await parseJson<{ data?: { path: string }; message?: string }>(res);
  if (!res.ok || !body.data) throw new Error(body.message || `Request failed (${res.status})`);
  return body.data.path;
}
