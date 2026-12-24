import type { JSONContent } from "@tiptap/core";
import { isOwnLink } from "./blogLinks";

/** SEO score of a blog post: a checklist of common on-page rules, worth 100 points together. */

export interface SeoInput {
  title: string;
  seoTitle: string;
  metaDescription: string;
  excerpt: string;
  focusKeyword: string;
  slug: string;
  cover: string;
  content: JSONContent;
}

export type SeoStatus = "good" | "ok" | "bad";

export interface SeoCheck {
  id: string;
  group: "Focus keyword" | "Search result" | "Article" | "Pictures & links";
  status: SeoStatus;
  text: string;
  points: number;
}

export const SEO_TITLE_MAX = 70;
export const META_DESCRIPTION_MAX = 200;
const AUTO_DESCRIPTION_LENGTH = 160;

/** Same rule as the server (services/blogService slugify), so the shown link is the real one. */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
}

function* walk(node: JSONContent): Generator<JSONContent> {
  yield node;
  for (const child of node.content || []) yield* walk(child);
}

const textOf = (node: JSONContent): string =>
  [...walk(node)]
    .map((n) => (n.type === "text" ? n.text || "" : ["paragraph", "heading", "hardBreak"].includes(n.type || "") ? " " : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);
/** Lower-case words with single spaces: "MDCAT Prep!" → "mdcat prep". */
const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** How often `phrase` appears in `text` as whole words. Both are already normalized. */
function countPhrase(text: string, phrase: string): number {
  if (!phrase) return 0;
  let count = 0;
  for (let at = ` ${text} `.indexOf(` ${phrase} `); at >= 0; at = ` ${text} `.indexOf(` ${phrase} `, at + 1)) count += 1;
  return count;
}

/** Pictures of the article, in reading order. */
export const articleImages = (content: JSONContent) =>
  [...walk(content)]
    .filter((n) => n.type === "image")
    .map((n) => ({
      src: String(n.attrs?.src || ""),
      alt: String(n.attrs?.alt || ""),
      caption: String(n.attrs?.caption || ""),
    }));

/** What Google is given: the SEO fields, or what is used when they are empty. */
export function searchResultOf(post: SeoInput) {
  const text = textOf(post.content);
  const auto =
    text.length > AUTO_DESCRIPTION_LENGTH ? `${text.slice(0, AUTO_DESCRIPTION_LENGTH).replace(/\s+\S*$/, "")}…` : text;
  return {
    title: post.seoTitle.trim() || post.title.trim(),
    description: post.metaDescription.trim() || post.excerpt.trim() || auto,
  };
}

export function analyzeSeo(post: SeoInput): { score: number; checks: SeoCheck[] } {
  const checks: SeoCheck[] = [];
  let earned = 0;
  const add = (id: string, group: SeoCheck["group"], points: number, status: SeoStatus, text: string) => {
    checks.push({ id, group, status, text, points });
    earned += status === "good" ? points : status === "ok" ? points / 2 : 0;
  };

  const { title, description } = searchResultOf(post);
  const nodes = [...walk(post.content)];
  const body = textOf(post.content);
  const wordCount = wordsOf(body).length;
  const headings = nodes.filter((n) => n.type === "heading" && textOf(n));

  // ── Focus keyword (45) ──
  const keyword = normalize(post.focusKeyword);
  const has = (text: string) => countPhrase(normalize(text), keyword) > 0;
  const keywordCheck = (id: string, points: number, ok: boolean, good: string, bad: string) =>
    add(id, "Focus keyword", points, ok ? "good" : "bad", ok ? good : bad);

  keywordCheck("keyword", 5, Boolean(keyword), "Focus keyword is set", "Add a focus keyword: the words people would search for");
  keywordCheck("keyword-title", 10, has(title), "Keyword is in the search title", "Use the keyword in the search title");
  keywordCheck("keyword-description", 7, has(description), "Keyword is in the description", "Use the keyword in the description");
  keywordCheck("keyword-slug", 6, has(post.slug), "Keyword is in the link", "Use the keyword in the link");
  keywordCheck(
    "keyword-intro",
    6,
    has(wordsOf(body).slice(0, 100).join(" ")),
    "Keyword is in the first 100 words",
    "Use the keyword in the first 100 words",
  );
  keywordCheck(
    "keyword-heading",
    5,
    headings.some((h) => has(textOf(h))),
    "Keyword is in a heading",
    "Use the keyword in at least one heading",
  );
  const uses = countPhrase(normalize(body), keyword);
  const density = wordCount ? (uses * keyword.split(" ").length * 100) / wordCount : 0;
  if (uses < 2) add("keyword-use", "Focus keyword", 6, "bad", "Use the keyword at least 2 times in the article");
  else if (density > 4) {
    add("keyword-use", "Focus keyword", 6, "ok", `Keyword is used too often (${uses} times). Google may see it as spam`);
  } else add("keyword-use", "Focus keyword", 6, "good", `Keyword is used ${uses} times`);

  // ── Search result (17) ──
  const t = title.length;
  if (t >= 30 && t <= 60) add("title-length", "Search result", 8, "good", `Search title has a good length (${t})`);
  else if (!t) add("title-length", "Search result", 8, "bad", "Add a title");
  else {
    add("title-length", "Search result", 8, "ok", `Search title is too ${t < 30 ? "short" : "long"} (${t}). Aim for 30–60 letters`);
  }
  const d = description.length;
  const ownDescription = Boolean(post.metaDescription.trim() || post.excerpt.trim());
  if (!ownDescription) {
    add("description-length", "Search result", 9, "bad", "Write a description of 120–160 letters");
  } else if (d >= 120 && d <= 160) {
    add("description-length", "Search result", 9, "good", `Description has a good length (${d})`);
  } else {
    add("description-length", "Search result", 9, "ok", `Description is too ${d < 120 ? "short" : "long"} (${d}). Aim for 120–160 letters`);
  }

  // ── Article (21) ──
  add(
    "length",
    "Article",
    10,
    wordCount >= 600 ? "good" : wordCount >= 300 ? "ok" : "bad",
    wordCount >= 600 ? `Article has ${wordCount} words` : `Article has ${wordCount} words. Aim for 600 or more`,
  );
  add(
    "headings",
    "Article",
    6,
    headings.length >= 2 ? "good" : headings.length ? "ok" : "bad",
    headings.length >= 2 ? `Article has ${headings.length} headings` : "Split the article with 2 or more headings",
  );
  const longParagraphs = nodes.filter((n) => n.type === "paragraph" && wordsOf(textOf(n)).length > 120).length;
  add(
    "paragraphs",
    "Article",
    5,
    !wordCount ? "bad" : longParagraphs ? "ok" : "good",
    !wordCount
      ? "Write the article"
      : longParagraphs
        ? `${longParagraphs} paragraph${longParagraphs === 1 ? " is" : "s are"} very long. Keep them under 120 words`
        : "Paragraphs are easy to read",
  );

  // ── Pictures & links (17) ──
  const images = articleImages(post.content);
  add("cover", "Pictures & links", 5, post.cover ? "good" : "bad", post.cover ? "Cover photo is added" : "Add a cover photo");
  const missingAlt = images.filter((i) => !i.alt.trim() && !i.caption.trim()).length;
  if (!images.length) add("alt", "Pictures & links", 5, "bad", "Add a picture with a description to the article");
  else {
    add(
      "alt",
      "Pictures & links",
      5,
      missingAlt ? "bad" : "good",
      missingAlt
        ? `${missingAlt} picture${missingAlt === 1 ? " has" : "s have"} no description (alt text)`
        : "Every picture has a description (alt text)",
    );
  }
  const hrefs = nodes.flatMap((n) => (n.marks || []).filter((m) => m.type === "link").map((m) => String(m.attrs?.href || "")));
  const own = hrefs.some(isOwnLink);
  const other = hrefs.some((href) => /^https?:/i.test(href) && !isOwnLink(href));
  add("link-own", "Pictures & links", 4, own ? "good" : "bad", own ? "Links to your own website" : "Link to a page of your own website");
  add("link-other", "Pictures & links", 3, other ? "good" : "bad", other ? "Links to a trusted outside source" : "Link to a trusted outside website");

  return { score: Math.round(earned), checks };
}

export const seoLevel = (score: number) =>
  score >= 80
    ? { label: "Good", text: "text-emerald-700", bar: "bg-emerald-600", chip: "bg-emerald-100 text-emerald-800" }
    : score >= 50
      ? { label: "Needs work", text: "text-amber-700", bar: "bg-amber-500", chip: "bg-amber-100 text-amber-800" }
      : { label: "Poor", text: "text-red-700", bar: "bg-red-600", chip: "bg-red-100 text-red-800" };
