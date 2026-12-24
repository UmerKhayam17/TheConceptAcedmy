import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { AlertCircle, CheckCircle2, ChevronDown, ImageIcon, Link2, Search, XCircle } from "lucide-react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  articleImages,
  META_DESCRIPTION_MAX,
  searchResultOf,
  SEO_TITLE_MAX,
  seoLevel,
  type SeoCheck,
  type SeoInput,
} from "@/lib/blogSeo";
import { cn } from "@/lib/utils";
import BlogSeoLinks from "./BlogSeoLinks";
import BlogSeoPictures from "./BlogSeoPictures";

type Tab = "search" | "pictures" | "links";

const TABS = [
  { value: "search", label: "Search", Icon: Search },
  { value: "pictures", label: "Pictures", Icon: ImageIcon },
  { value: "links", label: "Links", Icon: Link2 },
] as const;

/** Where each check is fixed: a field (and the tab it is in), or the article itself. */
const FIX: Record<string, { tab?: Tab; field: string }> = {
  keyword: { tab: "search", field: "blog-keyword" },
  "keyword-title": { tab: "search", field: "blog-seo-title" },
  "title-length": { tab: "search", field: "blog-seo-title" },
  "keyword-description": { tab: "search", field: "blog-meta" },
  "description-length": { tab: "search", field: "blog-meta" },
  "keyword-slug": { tab: "search", field: "blog-slug" },
  alt: { tab: "pictures", field: "blog-seo-tabs" },
  "link-own": { tab: "links", field: "blog-link-page" },
  "link-other": { tab: "links", field: "blog-link-url" },
  cover: { field: "blog-cover-card" },
};

function ScoreRing({ score }: { score: number }) {
  const level = seoLevel(score);
  const length = 2 * Math.PI * 34;
  return (
    <div
      role="progressbar"
      aria-label="SEO score"
      aria-valuenow={score}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative h-20 w-20 shrink-0"
    >
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r="34" fill="none" strokeWidth="7" className="stroke-slate-200" />
        <circle
          cx="40"
          cy="40"
          r="34"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - score / 100)}
          className={cn("stroke-current transition-[stroke-dashoffset] duration-500", level.text, !score && "opacity-0")}
        />
      </svg>
      <span
        data-testid="seo-score"
        className={cn("absolute inset-0 grid place-items-center text-2xl font-bold tabular-nums", level.text)}
      >
        {score}
      </span>
    </div>
  );
}

/** Letter count that turns green inside the recommended range. */
function Count({ value, from, to }: { value: number; from: number; to: number }) {
  return (
    <span className={cn("text-xs tabular-nums", value >= from && value <= to ? "text-emerald-700" : "text-amber-700")}>
      {value} (best {from}–{to})
    </span>
  );
}

/** Search engine fields, pictures, links and the live score of the post being written. */
export default function BlogSeoCard({
  form,
  slug,
  slugLocked,
  seo,
  editor,
  postId,
  onChange,
  jumpTo,
}: {
  form: SeoInput;
  /** The link the post gets when saved now. */
  slug: string;
  slugLocked: boolean;
  seo: { score: number; checks: SeoCheck[] };
  editor: Editor | null;
  postId?: string;
  onChange: (patch: Partial<SeoInput>) => void;
  /** Scrolls to an element of the page and focuses it. */
  jumpTo: (id: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("search");
  const level = seoLevel(seo.score);
  const result = searchResultOf(form);
  const lost = (check: SeoCheck) => (check.status === "good" ? 0 : check.status === "ok" ? check.points / 2 : check.points);
  const todo = seo.checks.filter((c) => c.status !== "good").sort((a, b) => lost(b) - lost(a));
  const done = seo.checks.filter((c) => c.status === "good");
  const openIn = (value: Tab) => todo.filter((c) => FIX[c.id]?.tab === value).length;

  const fix = (check: SeoCheck) => {
    const target = FIX[check.id];
    if (!target) {
      jumpTo("blog-article");
      editor?.commands.focus(undefined, { scrollIntoView: false });
      return;
    }
    // The tab must be on screen before its field can be focused.
    if (target.tab) flushSync(() => setTab(target.tab!));
    const missing = articleImages(form.content).findIndex((i) => !i.alt.trim() && !i.caption.trim());
    jumpTo(check.id === "alt" && missing >= 0 ? `blog-alt-${missing}` : target.field);
  };

  return (
    <Card id="blog-seo" className="overflow-hidden rounded-2xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]">
      <div className="flex items-center gap-4 border-b bg-slate-50/70 p-4 sm:p-5">
        <ScoreRing score={seo.score} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-[#1a2b4b]">SEO score</h3>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", level.chip)}>{level.label}</span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            {todo.length
              ? `${done.length} of ${seo.checks.length} checks done. Fix the rest to help people find this post on Google.`
              : "All checks are done. This post is ready for Google."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Tabs id="blog-seo-tabs" value={tab} onValueChange={(v) => setTab(v as Tab)} className="p-4 sm:p-5">
          <TabsList className="grid h-auto w-full grid-cols-3 sm:inline-grid sm:w-auto">
            {TABS.map(({ value, label, Icon }) => (
              <TabsTrigger key={value} value={value} className="h-9 gap-1.5 px-2 sm:px-4">
                <Icon className="hidden h-4 w-4 sm:block" />
                {label}
                {openIn(value) ? (
                  <span
                    title={`${openIn(value)} to do`}
                    className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white"
                  >
                    {openIn(value)}
                  </span>
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Done" />
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="search" className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="blog-keyword">Focus keyword</Label>
              <Input
                id="blog-keyword"
                value={form.focusKeyword}
                maxLength={80}
                placeholder="e.g. MDCAT preparation"
                onChange={(e) => onChange({ focusKeyword: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">The words a parent or student would type into Google.</p>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <Label htmlFor="blog-seo-title">Search title</Label>
                <Count value={result.title.length} from={30} to={60} />
              </div>
              <Input
                id="blog-seo-title"
                value={form.seoTitle}
                maxLength={SEO_TITLE_MAX}
                placeholder={form.title.trim() || "Same as the post title"}
                onChange={(e) => onChange({ seoTitle: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <Label htmlFor="blog-meta">Search description</Label>
                <Count value={result.description.length} from={120} to={160} />
              </div>
              <Textarea
                id="blog-meta"
                rows={3}
                value={form.metaDescription}
                maxLength={META_DESCRIPTION_MAX}
                placeholder={form.excerpt.trim() || "If empty, the short summary is used"}
                onChange={(e) => onChange({ metaDescription: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="blog-slug">Link</Label>
              <div className="flex items-center rounded-md border border-input bg-background pl-3 text-sm focus-within:ring-2 focus-within:ring-ring">
                <span className="shrink-0 text-muted-foreground">/blog/</span>
                <Input
                  id="blog-slug"
                  value={slugLocked ? slug : form.slug}
                  disabled={slugLocked}
                  maxLength={80}
                  placeholder={slug || "made-from-the-title"}
                  className="border-0 px-1 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                  onChange={(e) => onChange({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {slugLocked
                  ? "Fixed after the first publish, so shared links keep working."
                  : "Made from the title if empty. It cannot be changed after publishing."}
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Google preview</p>
              <div data-testid="google-preview" className="rounded-xl border p-4 shadow-sm [font-family:Arial,sans-serif]">
                <p className="truncate text-xs text-[#4d5156]">
                  {window.location.hostname} › blog › {slug || "…"}
                </p>
                <p className="mt-1 truncate text-xl leading-snug text-[#1a0dab]">{result.title || "Post title"}</p>
                <p className="mt-1 line-clamp-2 break-words text-sm text-[#4d5156]">
                  {result.description || "The description appears here."}
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="pictures" className="mt-5">
            <BlogSeoPictures content={form.content} editor={editor} />
          </TabsContent>
          <TabsContent value="links" className="mt-5">
            {editor ? <BlogSeoLinks editor={editor} postId={postId} /> : null}
          </TabsContent>
        </Tabs>

        <div className="border-t p-4 sm:p-5 xl:border-l xl:border-t-0" data-testid="seo-checklist">
          <p className="mb-3 text-sm font-semibold text-[#1a2b4b]">To do ({todo.length})</p>
          {todo.length ? (
            <ul className="space-y-2 xl:max-h-[34rem] xl:overflow-y-auto xl:pr-1">
              {todo.map((check) => {
                const Icon = check.status === "ok" ? AlertCircle : XCircle;
                return (
                  <li key={check.id} className="flex items-center gap-2.5 rounded-lg border px-3 py-2">
                    <Icon
                      className={cn("h-4 w-4 shrink-0", check.status === "ok" ? "text-amber-500" : "text-red-500")}
                      aria-label={check.status === "ok" ? "Can be better" : "To do"}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug text-slate-700">{check.text}</p>
                      <p className="text-xs text-slate-400">
                        +{lost(check)} {lost(check) === 1 ? "point" : "points"}
                      </p>
                    </div>
                    {check.id === "keyword-slug" && slugLocked ? null : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 shrink-0 px-3"
                        aria-label={`Fix: ${check.text}`}
                        onClick={() => fix(check)}
                      >
                        Fix
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> Nothing left to do
            </p>
          )}

          {done.length ? (
            <Collapsible className="group mt-5">
              <CollapsibleTrigger className="flex w-full items-center justify-between text-sm font-semibold text-[#1a2b4b]">
                Done ({done.length})
                <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-3 space-y-2">
                  {done.map((check) => (
                    <li key={check.id} className="flex items-start gap-2.5 text-sm text-slate-600">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {check.text}
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
