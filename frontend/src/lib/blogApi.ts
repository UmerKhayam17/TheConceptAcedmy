import type { JSONContent } from "@tiptap/core";
import { getApiRoot, parseJson } from "@/lib/api";
import { authedFetch } from "@/lib/auth";

export type BlogStatus = "draft" | "published";

/** A post as the admin panel sees it. */
export interface BlogPost {
  _id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  /** Article as the editor's document tree. Not sent with the list. */
  content?: JSONContent;
  author: string;
  coverImage: string;
  focusKeyword?: string;
  seoTitle?: string;
  metaDescription?: string;
  seoScore?: number;
  status: BlogStatus;
  publishedAt?: string;
  createdAt: string;
  createdBy?: { name?: string } | string;
}

/** A published post as website visitors see it. */
export interface PublicBlogPost {
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  author: string;
  publishedAt: string;
  readMinutes: number;
  /** /uploads/blog/...; visitors load it through `publicBlogImage`. */
  coverImage: string;
  /** Only with a single post. */
  content?: JSONContent;
  seoTitle?: string;
  metaDescription?: string;
  updatedAt?: string;
}

export interface BlogPostInput {
  title: string;
  category: string;
  excerpt: string;
  content: JSONContent;
  author: string;
  coverImage: string;
  /** Empty: made from the title. Leave out once the post was published. */
  slug?: string;
  focusKeyword: string;
  seoTitle: string;
  metaDescription: string;
  seoScore: number;
  status: BlogStatus;
}

async function read<T>(res: Response): Promise<T> {
  const body = await parseJson<{ data?: T; message?: string; details?: string[] }>(res);
  if (!res.ok) throw new Error(body.details?.[0] || body.message || `Request failed (${res.status})`);
  return body.data as T;
}

export const fetchBlogPosts = async () => read<BlogPost[]>(await authedFetch("/blog"));
export const fetchBlogPost = async (id: string) => read<BlogPost>(await authedFetch(`/blog/${id}`));

/** Creates a post, or updates it when `id` is given. */
export const saveBlogPost = async (input: BlogPostInput, id?: string) =>
  read<BlogPost>(
    await authedFetch(id ? `/blog/${id}` : "/blog", { method: id ? "PATCH" : "POST", body: JSON.stringify(input) }),
  );

/** Stores one picture and returns its /uploads/blog/... path. */
export async function uploadBlogImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("image", file);
  return (await read<{ path: string }>(await authedFetch("/blog/images", { method: "POST", body: fd }))).path;
}

export const setBlogStatus = async (id: string, status: BlogStatus) =>
  read<BlogPost>(await authedFetch(`/blog/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }));

export const deleteBlogPost = async (id: string) =>
  read<{ deleted: boolean }>(await authedFetch(`/blog/${id}`, { method: "DELETE" }));

export const fetchPublicBlogs = async (page = 1, limit = 9) =>
  read<{ posts: PublicBlogPost[]; total: number; page: number; pages: number }>(
    await fetch(`${getApiRoot()}/public/blogs?page=${page}&limit=${limit}`),
  );

/** Null when there is no published post at this address. */
export async function fetchPublicBlog(slug: string): Promise<PublicBlogPost | null> {
  const res = await fetch(`${getApiRoot()}/public/blogs/${encodeURIComponent(slug)}`);
  return res.status === 404 ? null : read<PublicBlogPost>(res);
}

/** Address of a post's picture that works without a login. */
export const publicBlogImage = (slug: string, image: string) =>
  `${getApiRoot()}/public/blogs/${encodeURIComponent(slug)}/images/${image.split("/").pop()}`;

export const formatBlogDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
