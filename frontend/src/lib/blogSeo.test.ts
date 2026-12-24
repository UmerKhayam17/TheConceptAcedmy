import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { analyzeSeo, searchResultOf, slugify, type SeoInput } from "./blogSeo";

const text = (value: string, href?: string): JSONContent => ({
  type: "text",
  text: value,
  ...(href ? { marks: [{ type: "link", attrs: { href } }] } : {}),
});
const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const h = (value: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [text(value)] });
const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });
const filler = (n: number) => p(text(Array.from({ length: n }, (_, i) => `word${i}`).join(" ")));

const empty: SeoInput = {
  title: "",
  seoTitle: "",
  metaDescription: "",
  excerpt: "",
  focusKeyword: "",
  slug: "",
  cover: "",
  content: doc(),
};
const perfect: SeoInput = {
  ...empty,
  title: "MDCAT Preparation: A Simple Plan for 2027",
  metaDescription: `MDCAT preparation made simple: ${"study every day ".repeat(7)}`.trim(),
  focusKeyword: "mdcat  Preparation",
  slug: "mdcat-preparation-plan",
  cover: "/uploads/blog/a.png",
  content: doc(
    p(text("Good MDCAT preparation starts early.")),
    h("Your MDCAT preparation plan"),
    ...Array.from({ length: 6 }, () => filler(100)),
    h("Next steps"),
    p(text("Apply", "/admissions"), text(" or read "), text("PMDC", "https://pmdc.pk")),
    { type: "image", attrs: { src: "x", alt: "Students in class", caption: "" } },
  ),
};
const statusOf = (input: SeoInput, id: string) => analyzeSeo(input).checks.find((c) => c.id === id)?.status;

describe("blog SEO score", () => {
  it("has rules worth exactly 100 points", () => {
    expect(analyzeSeo(empty).checks.reduce((sum, c) => sum + c.points, 0)).toBe(100);
  });
  it("gives 0 to an empty post and 100 to a complete one", () => {
    expect(analyzeSeo(empty).score).toBe(0);
    expect(analyzeSeo(perfect).checks.filter((c) => c.status !== "good")).toEqual([]);
    expect(analyzeSeo(perfect).score).toBe(100);
  });
  it("matches the keyword as whole words only", () => {
    expect(statusOf({ ...perfect, focusKeyword: "prep" }, "keyword-title")).toBe("bad");
    expect(statusOf({ ...perfect, focusKeyword: "MDCAT" }, "keyword-title")).toBe("good");
  });
  it("warns about keyword stuffing", () => {
    expect(statusOf({ ...perfect, content: doc(p(text("mdcat preparation ".repeat(30)))) }, "keyword-use")).toBe("ok");
  });
  it("counts a caption as the picture description, and flags pictures without any", () => {
    const image = (attrs: object) => ({ ...perfect, content: doc({ type: "image", attrs }) });
    expect(statusOf(image({ caption: "Library" }), "alt")).toBe("good");
    expect(statusOf(image({ caption: "", alt: " " }), "alt")).toBe("bad");
  });
  it("falls back to the title and summary for the search result", () => {
    expect(searchResultOf({ ...empty, title: "T", excerpt: "S" })).toEqual({ title: "T", description: "S" });
  });
  it("makes links from titles, also in Urdu", () => {
    expect(slugify("  What's New? MDCAT & ECAT 2027 ")).toBe("whats-new-mdcat-ecat-2027");
    expect(slugify("امتحان کی تیاری")).toBe("امتحان-کی-تیاری");
  });
});
