import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ExternalLink, Globe, Home, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { fetchBlogPosts } from "@/lib/blogApi";
import {
  addArticleLink,
  articleLinks,
  isOwnLink,
  removeArticleLink,
  selectedText,
  toLinkHref,
  WEBSITE_PAGES,
} from "@/lib/blogLinks";
import { cn } from "@/lib/utils";

/** Add and review the article's links: pages of this website, and other websites. */
export default function BlogSeoLinks({ editor, postId }: { editor: Editor; postId?: string }) {
  const { toast } = useToast();
  const { links, selection } = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ links: articleLinks(e), selection: selectedText(e) }),
  });
  const { data: posts = [] } = useQuery({ queryKey: ["blog-posts"], queryFn: fetchBlogPosts });
  const otherPosts = posts.filter((p) => p.status === "published" && p._id !== postId);

  const [page, setPage] = useState("");
  const [pageText, setPageText] = useState("");
  const [url, setUrl] = useState("");
  const [urlText, setUrlText] = useState("");
  const urlHref = toLinkHref(url);
  const urlOk = Boolean(urlHref && /^https?:/i.test(urlHref) && !isOwnLink(urlHref));

  const add = (href: string, text: string) => {
    const where = addArticleLink(editor, href, text.trim());
    toast({
      title: "Link added",
      description: where === "selection" ? "The selected words are now a link." : "You will find it at the end of the article.",
    });
  };
  const textOrSelection = (id: string, value: string, onChange: (v: string) => void) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Words to click on</Label>
      <Input
        id={id}
        value={selection || value}
        disabled={Boolean(selection)}
        maxLength={150}
        placeholder="e.g. official PMDC website"
        className="bg-white"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
        {selection ? (
          <>
            The words you selected in the article will become the link: <strong className="break-words">“{selection}”</strong>
          </>
        ) : (
          "Tip: select words in the article first to turn them into the link. Otherwise the link is added at the end."
        )}
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
        <LinkForm
          icon={<Home className="h-4 w-4" />}
          title="Your website"
          hint="Leads readers to your other pages."
          done={links.some((l) => isOwnLink(l.href))}
          disabled={!page || !(selection || pageText.trim())}
          onSubmit={() => {
            add(page, pageText);
            setPage("");
            setPageText("");
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="blog-link-page">Page</Label>
            <select
              id="blog-link-page"
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
              value={page}
              onChange={(e) => {
                const href = e.target.value;
                setPage(href);
                setPageText(
                  WEBSITE_PAGES.find((p) => p.href === href)?.text ||
                    otherPosts.find((p) => `/blog/${p.slug}` === href)?.title ||
                    "",
                );
              }}
            >
              <option value="">Choose a page…</option>
              <optgroup label="Website pages">
                {WEBSITE_PAGES.map((p) => (
                  <option key={p.href} value={p.href}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              {otherPosts.length ? (
                <optgroup label="Your blog posts">
                  {otherPosts.map((p) => (
                    <option key={p._id} value={`/blog/${p.slug}`}>
                      {p.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>
          {textOrSelection("blog-link-page-text", pageText, setPageText)}
        </LinkForm>

        <LinkForm
          icon={<Globe className="h-4 w-4" />}
          title="Another website"
          hint="An official or well-known source builds trust."
          done={links.some((l) => /^https?:/i.test(l.href) && !isOwnLink(l.href))}
          disabled={!urlOk || !(selection || urlText.trim())}
          onSubmit={() => {
            add(urlHref!, urlText);
            setUrl("");
            setUrlText("");
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="blog-link-url">Web address</Label>
            <Input
              id="blog-link-url"
              value={url}
              placeholder="e.g. pmdc.pk"
              className="bg-white"
              onChange={(e) => setUrl(e.target.value)}
            />
            {url.trim() && !urlOk ? (
              <p className="text-xs text-destructive">Enter the address of another website, e.g. pmdc.pk</p>
            ) : null}
          </div>
          {textOrSelection("blog-link-url-text", urlText, setUrlText)}
        </LinkForm>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-[#1a2b4b]">Links in this article ({links.length})</p>
        {links.length ? (
          <ul className="divide-y rounded-xl border">
            {links.map((link) => (
              <li key={link.from} className="flex items-center gap-3 px-3 py-2">
                {isOwnLink(link.href) ? (
                  <Home className="h-4 w-4 shrink-0 text-primary" aria-label="Your website" />
                ) : (
                  <Globe className="h-4 w-4 shrink-0 text-slate-500" aria-label="Another website" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{link.text}</p>
                  <p className="truncate text-xs text-muted-foreground">{link.href}</p>
                </div>
                <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                  <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${link.text}`} title="Open">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                  aria-label={`Remove link ${link.text}`}
                  title="Remove link (the words stay)"
                  onClick={() => removeArticleLink(editor, link)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm text-muted-foreground">No links yet.</p>
        )}
      </div>
    </div>
  );
}

function LinkForm({
  icon,
  title,
  hint,
  done,
  disabled,
  onSubmit,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  done: boolean;
  disabled: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <form
      aria-label={title}
      className="flex flex-col gap-3 rounded-xl border bg-slate-50/70 p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!disabled) onSubmit();
      }}
    >
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#1a2b4b]">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
            done ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
          )}
        >
          {done ? "Added" : "Missing"}
        </span>
      </div>
      {children}
      <Button type="submit" disabled={disabled} className="mt-auto h-10 gap-2">
        <Plus className="h-4 w-4" /> Add link
      </Button>
    </form>
  );
}
