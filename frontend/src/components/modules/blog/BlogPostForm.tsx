import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { resolveUploadUrl } from "@/lib/api";
import type { Role } from "@/lib/auth";
import { fetchBlogPost, saveBlogPost, uploadBlogImage, type BlogPost, type BlogStatus } from "@/lib/blogApi";
import { BLOG_IMAGE_TYPES, prepareBlogImage } from "@/lib/blogImage";
import { analyzeSeo, seoLevel, slugify } from "@/lib/blogSeo";
import { moduleHref } from "@/lib/panelMenus";
import { cn } from "@/lib/utils";
import BlogEditor from "./BlogEditor";
import BlogPreviewDialog from "./BlogPreviewDialog";
import BlogSeoCard from "./BlogSeoCard";

const CATEGORIES = ["Exam Prep", "Study Skills", "Parenting", "Career", "Admissions", "News", "Events", "General"];
const EMPTY_DOC: JSONContent = { type: "doc", content: [] };

const plainText = (node: JSONContent): string =>
  node.type === "text" ? node.text || "" : `${(node.content || []).map(plainText).join("")} `;
const hasImage = (node: JSONContent): boolean => node.type === "image" || (node.content || []).some(hasImage);

export default function BlogPostForm({ role, postId }: { role: Role; postId?: string }) {
  const postQ = useQuery({
    queryKey: ["blog-post", postId],
    queryFn: () => fetchBlogPost(postId!),
    enabled: Boolean(postId),
    // Always edit the latest text, not the copy saved on this device.
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnReconnect: false,
  });
  if (postId && !postQ.isFetchedAfterMount) return <p className="p-8 text-sm text-muted-foreground">Loading post…</p>;
  if (postId && (postQ.isError || !postQ.data)) {
    return <p className="p-8 text-sm text-destructive">{(postQ.error as Error)?.message || "Post not found"}</p>;
  }
  return <BlogPostEditor key={postId || "new"} role={role} post={postQ.data} />;
}

function BlogPostEditor({ role, post }: { role: Role; post?: BlogPost }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const listHref = moduleHref(role, "blog");
  const live = post?.status === "published";

  const [form, setForm] = useState(() => ({
    title: post?.title || "",
    category: post?.category || "",
    excerpt: post?.excerpt || "",
    author: post ? post.author : user?.name || "",
    /** Stored path, or the temporary address of a picture in `images`. */
    cover: post?.coverImage || "",
    content: post?.content || EMPTY_DOC,
    focusKeyword: post?.focusKeyword || "",
    seoTitle: post?.seoTitle || "",
    metaDescription: post?.metaDescription || "",
    /** Link typed by the author; empty while it follows the title. */
    slug: post && (post.publishedAt || post.slug !== slugify(post.title)) ? post.slug : "",
  }));
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(params.get("preview") === "1");
  const [editor, setEditor] = useState<Editor | null>(null);
  /** The bar with the save buttons stays on top from tablet size up; 0 while it scrolls away. */
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => setBarHeight(getComputedStyle(bar).position === "sticky" ? bar.offsetHeight : 0);
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  /** Counts edits, so text typed while a save is running still counts as unsaved. */
  const edits = useRef(0);
  const set = (patch: Partial<typeof form>) => {
    edits.current += 1;
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  /** The link was public once: changing it would break shared links and Google results. */
  const slugLocked = Boolean(post?.publishedAt);
  const slug = slugLocked ? post!.slug : slugify(form.slug || form.title);
  // The score is worked out a moment after typing, so long articles stay quick to edit.
  const scored = useDeferredValue(form);
  const seo = useMemo(
    () => analyzeSeo({ ...scored, slug: slugLocked ? post!.slug : slugify(scored.slug || scored.title) }),
    [scored, slugLocked, post],
  );

  /** Pictures waiting for upload, and the stored path of those already uploaded. */
  const images = useRef(new Map<string, File>()).current;
  const uploaded = useRef(new Map<string, string>()).current;

  // Leaving the page would lose the article: ask first, for the browser tab and for every link in the panel.
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || link.closest("[contenteditable=true]")) return;
      if (window.confirm("Leave this page? Your unsaved changes will be lost.")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const storedPath = async (src: string) => {
    const file = images.get(src);
    if (!file) return src;
    if (!uploaded.has(src)) uploaded.set(src, await uploadBlogImage(file));
    return uploaded.get(src)!;
  };
  /** The article with every new picture uploaded and pointing to its stored path. */
  const withStoredImages = async (node: JSONContent): Promise<JSONContent> => {
    if (node.type === "image") return { ...node, attrs: { ...node.attrs, src: await storedPath(node.attrs?.src) } };
    if (!node.content) return node;
    const content: JSONContent[] = [];
    for (const child of node.content) content.push(await withStoredImages(child));
    return { ...node, content };
  };

  const saveMut = useMutation({
    mutationFn: async (status: BlogStatus) => {
      const version = edits.current;
      const { cover, content, slug: typedSlug, ...text } = form;
      const saved = await saveBlogPost(
        {
          ...text,
          ...(slugLocked ? {} : { slug: slugify(typedSlug) }),
          status,
          seoScore: analyzeSeo({ ...form, slug }).score,
          coverImage: await storedPath(cover),
          content: await withStoredImages(content),
        },
        post?._id,
      );
      return { saved, version };
    },
    onSuccess: ({ saved, version }) => {
      for (const key of ["blog-posts", "blog-post", "public-blogs", "public-blog"]) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      if (saved.status === "published") {
        toast({ title: live ? "The website is updated" : "Your post is live on the website" });
        navigate(listHref, { replace: true });
        return;
      }
      toast({ title: "Draft saved" });
      if (!post) navigate(`${listHref}/${saved._id}/edit`, { replace: true });
      else if (edits.current === version) setDirty(false);
    },
    onError: (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" }),
  });

  const requireTitle = () => {
    if (form.title.trim()) return true;
    toast({ title: "Add a title first", variant: "destructive" });
    document.getElementById("blog-title")?.focus();
    return false;
  };
  const text = plainText(form.content).trim();
  const openPreview = () => {
    if (!requireTitle()) return;
    if (!text && !hasImage(form.content)) {
      toast({ title: "Write the article first", variant: "destructive" });
      return;
    }
    setPreview(true);
  };

  const pickCover = async (file?: File) => {
    if (!file) return;
    try {
      const ready = await prepareBlogImage(file);
      const src = URL.createObjectURL(ready);
      images.set(src, ready);
      set({ cover: src });
    } catch (e) {
      toast({ title: "Could not add the photo", description: (e as Error).message, variant: "destructive" });
    }
  };

  /**
   * Scrolls to an element and focuses it. Moves the panel's content area only: scrollIntoView
   * would also shift the fixed panel frame on phones.
   */
  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    const area = el?.closest("main");
    if (!el || !area) return;
    const covered = barHeight + 24 + (el.matches("input, textarea, select") ? 40 : 0);
    const top = area.scrollTop + el.getBoundingClientRect().top - area.getBoundingClientRect().top - covered;
    area.scrollTo({ top, behavior: "smooth" });
    el.focus({ preventScroll: true });
  };

  const saving = saveMut.isPending;
  const cardClass = "rounded-2xl border-0 bg-white p-4 shadow-sm ring-1 ring-black/[0.04] sm:p-5";
  const status = saving ? "Saving…" : dirty ? "Unsaved changes" : post ? "All changes saved" : "Not saved yet";

  return (
    <div
      className="space-y-4 px-4 py-6 sm:px-6 lg:px-8"
      style={{ "--blog-bar": `${barHeight}px` } as CSSProperties}
    >
      <div
        ref={barRef}
        className={cn(cardClass, "flex flex-wrap items-center gap-3 !py-3 sm:sticky sm:top-0 sm:z-30 sm:shadow-md")}
      >
        <Button asChild variant="outline" size="icon" className="h-10 w-10 shrink-0">
          <Link to={listHref} aria-label="All posts" title="All posts">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold leading-tight text-[#1a2b4b]">{post ? "Edit post" : "New post"}</h2>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                live ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
              )}
            >
              {live ? "Published" : "Draft"}
            </span>
          </div>
          <p className="text-xs text-slate-500">{status}</p>
        </div>
        <button
          type="button"
          title="Show the SEO checks"
          className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", seoLevel(seo.score).chip)}
          onClick={() => jumpTo("blog-seo")}
        >
          SEO {seo.score}/100
        </button>
        <div className="flex w-full gap-2 sm:w-auto">
          {!live ? (
            <Button
              variant="outline"
              className="h-10 flex-1 gap-2"
              disabled={saving}
              onClick={() => requireTitle() && saveMut.mutate("draft")}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save draft
            </Button>
          ) : null}
          <Button className="h-10 flex-1 gap-2" disabled={saving} onClick={openPreview}>
            <Eye className="h-4 w-4" /> {live ? "Preview & update" : "Preview & publish"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card id="blog-article" className={cn(cardClass, "space-y-4")}>
          <Textarea
            id="blog-title"
            aria-label="Title"
            rows={1}
            value={form.title}
            maxLength={150}
            placeholder="Post title"
            className="min-h-0 resize-none border-0 px-1 py-1 !font-display text-2xl font-bold leading-snug text-primary shadow-none [field-sizing:content] placeholder:text-slate-300 focus-visible:ring-0 focus-visible:ring-offset-0 sm:text-3xl md:text-3xl"
            onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })}
          />
          <BlogEditor initialContent={form.content} images={images} onChange={(content) => set({ content })} onReady={setEditor} />
        </Card>

        <div className="space-y-4">
          <Card id="blog-cover-card" className={cn(cardClass, "space-y-3")}>
            <h3 className="text-sm font-semibold text-[#1a2b4b]">Cover photo</h3>
            {form.cover ? (
              <>
                <img
                  src={resolveUploadUrl(form.cover)}
                  alt="Cover"
                  className="aspect-[16/10] w-full rounded-lg object-cover"
                />
                <div className="flex gap-2">
                  <Button asChild variant="outline" className="flex-1 cursor-pointer gap-2">
                    <label htmlFor="blog-cover">
                      <ImagePlus className="h-4 w-4" /> Change
                    </label>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="text-red-600"
                    aria-label="Remove cover photo"
                    onClick={() => set({ cover: "" })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </>
            ) : (
              <label
                htmlFor="blog-cover"
                className="flex aspect-[16/10] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed text-sm text-slate-500 hover:border-primary/50 hover:bg-primary/5"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void pickCover(e.dataTransfer.files[0]);
                }}
              >
                <ImagePlus className="h-6 w-6 text-primary" />
                <span className="font-medium text-primary">Add a cover photo</span>
                <span className="text-xs">Click, or drop a picture here</span>
              </label>
            )}
            <input
              id="blog-cover"
              type="file"
              accept={BLOG_IMAGE_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                void pickCover(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </Card>

          <Card className={cn(cardClass, "space-y-4")}>
            <h3 className="text-sm font-semibold text-[#1a2b4b]">Post details</h3>
            <div className="space-y-1.5">
              <Label htmlFor="blog-category">Category</Label>
              <Input
                id="blog-category"
                list="blog-categories"
                value={form.category}
                maxLength={40}
                placeholder="General"
                onChange={(e) => set({ category: e.target.value })}
              />
              <datalist id="blog-categories">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="blog-author">Author name</Label>
              <Input
                id="blog-author"
                value={form.author}
                maxLength={80}
                onChange={(e) => set({ author: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <Label htmlFor="blog-excerpt">Short summary</Label>
                <span className="text-xs tabular-nums text-muted-foreground">{form.excerpt.length}/300</span>
              </div>
              <Textarea
                id="blog-excerpt"
                rows={4}
                value={form.excerpt}
                maxLength={300}
                onChange={(e) => set({ excerpt: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Shown on the blog card. If empty, the start of the article is used.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <BlogSeoCard
        form={form}
        slug={slug}
        slugLocked={slugLocked}
        seo={seo}
        editor={editor}
        postId={post?._id}
        onChange={set}
        jumpTo={jumpTo}
      />

      <BlogPreviewDialog
        open={preview}
        onOpenChange={setPreview}
        live={live}
        saving={saving}
        onPublish={() => saveMut.mutate("published")}
        post={{
          ...form,
          cover: form.cover ? resolveUploadUrl(form.cover) : null,
          publishedAt: post?.publishedAt || new Date().toISOString(),
          readMinutes: Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200)),
        }}
      />
    </div>
  );
}
