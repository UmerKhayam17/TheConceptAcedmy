import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Eye, EyeOff, Loader2, Newspaper, Pencil, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useToast } from "@/hooks/use-toast";
import { resolveUploadUrl } from "@/lib/api";
import type { Role } from "@/lib/auth";
import { deleteBlogPost, fetchBlogPosts, formatBlogDate, setBlogStatus, type BlogPost, type BlogStatus } from "@/lib/blogApi";
import { seoLevel } from "@/lib/blogSeo";
import { moduleHref } from "@/lib/panelMenus";
import { matchesPanelSearch } from "@/lib/panelSearch";
import type { ModuleActionCaps } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const cardClass = "rounded-2xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";

/** Panel list of website blog posts: write, publish, hide and delete. */
export default function BlogModule({ caps, role }: { caps: ModuleActionCaps; role: Role }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const base = moduleHref(role, "blog");
  const [search, setSearch] = useSavedFilter("blog", "search", "");
  const [status, setStatus] = useSavedFilter<"" | BlogStatus>("blog", "status", "");
  const [toDelete, setToDelete] = useState<BlogPost | null>(null);

  const { data: posts = [], isLoading, error } = useQuery({
    queryKey: ["blog-posts"],
    queryFn: fetchBlogPosts,
    // The copy saved on this device can miss a post saved just before a page reload.
    refetchOnMount: "always",
  });

  const refresh = () => {
    for (const key of ["blog-posts", "blog-post", "public-blogs", "public-blog"]) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };
  const onError = (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" });
  const hideMut = useMutation({
    mutationFn: (post: BlogPost) => setBlogStatus(post._id, "draft"),
    onSuccess: () => {
      refresh();
      toast({ title: "Post hidden from the website" });
    },
    onError,
  });
  const deleteMut = useMutation({
    mutationFn: deleteBlogPost,
    onSuccess: () => {
      refresh();
      toast({ title: "Post deleted" });
    },
    onError,
  });

  const shown = useMemo(
    () =>
      posts.filter(
        (p) =>
          (!status || p.status === status) &&
          (!search.trim() || matchesPanelSearch(search, p.title, p.category, p.author, p.excerpt)),
      ),
    [posts, search, status],
  );

  return (
    <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-sm ring-1 ring-black/[0.04] sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
          <Newspaper className="h-5 w-5 text-primary-foreground" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight text-[#1a2b4b] sm:text-xl">Website Blogs</h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Published posts appear on the website home page and Blog page. Drafts stay private.
          </p>
        </div>
      </div>

      <Card className={cn(cardClass, "p-3 sm:p-4")}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <PanelSearchBar value={search} onChange={setSearch} placeholder="Search posts…" className="md:max-w-md md:flex-1" />
          <select
            aria-label="Status filter"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm md:w-44"
            value={status}
            onChange={(e) => setStatus(e.target.value as "" | BlogStatus)}
          >
            <option value="">All posts</option>
            <option value="published">Published</option>
            <option value="draft">Drafts</option>
          </select>
          <ClearFiltersButton scope="blog" />
          {caps.canCreate ? (
            <Button asChild className="h-10 gap-2 md:ml-auto">
              <Link to={`${base}/new`}>
                <Plus className="h-4 w-4" /> New post
              </Link>
            </Button>
          ) : null}
        </div>
      </Card>

      {isLoading ? (
        <Card className={cn(cardClass, "p-8 text-center text-sm text-muted-foreground")}>
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-primary" /> Loading posts…
        </Card>
      ) : null}
      {error ? (
        <Card className={cn(cardClass, "p-6 text-center text-sm text-destructive")}>{(error as Error).message}</Card>
      ) : null}
      {!isLoading && !error && shown.length === 0 ? (
        <Card className={cn(cardClass, "px-6 py-12 text-center")}>
          <p className="font-semibold text-[#1a2b4b]">{posts.length ? "No posts match your filters" : "No blog posts yet"}</p>
          {!posts.length && caps.canCreate ? (
            <p className="mt-1 text-sm text-muted-foreground">Click “New post” to write the first one.</p>
          ) : null}
        </Card>
      ) : null}

      <div className="space-y-3">
        {shown.map((post) => {
          const live = post.status === "published";
          return (
            <Card key={post._id} className={cn(cardClass, "flex flex-col gap-4 p-4 sm:flex-row sm:items-center")}>
              {post.coverImage ? (
                <img
                  src={resolveUploadUrl(post.coverImage)}
                  alt=""
                  className="h-36 w-full shrink-0 rounded-lg object-cover sm:h-20 sm:w-32"
                />
              ) : (
                <span className="hidden h-20 w-32 shrink-0 place-items-center rounded-lg bg-muted sm:grid">
                  <Newspaper className="h-6 w-6 text-muted-foreground" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words font-semibold leading-snug text-[#1a2b4b]">{post.title}</h3>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      live ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
                    )}
                  >
                    {live ? "Published" : "Draft"}
                  </span>
                  {post.seoScore !== undefined ? (
                    <span
                      className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", seoLevel(post.seoScore).chip)}
                      title={`SEO score: ${seoLevel(post.seoScore).label}`}
                    >
                      SEO {post.seoScore}/100
                    </span>
                  ) : null}
                </div>
                {post.excerpt ? <p className="mt-1 line-clamp-2 text-sm text-slate-600">{post.excerpt}</p> : null}
                <p className="mt-1.5 text-xs text-slate-500">
                  {[
                    post.category,
                    post.author,
                    live ? `Published ${formatBlogDate(post.publishedAt)}` : `Created ${formatBlogDate(post.createdAt)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {live ? (
                  <Button asChild size="icon" variant="outline" className="h-9 w-9">
                    <a
                      href={`/blog/${post.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`View ${post.title} on the website`}
                      title="View on website"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                ) : null}
                {caps.canEdit ? (
                  <>
                    {live ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 gap-1.5"
                        disabled={hideMut.isPending}
                        onClick={() => hideMut.mutate(post)}
                      >
                        <EyeOff className="h-4 w-4" /> Hide
                      </Button>
                    ) : (
                      <Button asChild size="sm" className="h-9 gap-1.5">
                        <Link to={`${base}/${post._id}/edit?preview=1`}>
                          <Eye className="h-4 w-4" /> Preview & publish
                        </Link>
                      </Button>
                    )}
                    <Button asChild size="icon" variant="outline" className="h-9 w-9">
                      <Link to={`${base}/${post._id}/edit`} aria-label={`Edit ${post.title}`} title="Edit">
                        <Pencil className="h-4 w-4" />
                      </Link>
                    </Button>
                  </>
                ) : null}
                {caps.canDelete ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-red-600 hover:bg-red-50 hover:text-red-700"
                    aria-label={`Delete ${post.title}`}
                    title="Delete"
                    onClick={() => setToDelete(post)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              “{toDelete?.title}” and its photo will be deleted, and its website link will stop working. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                if (toDelete) deleteMut.mutate(toDelete._id);
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
