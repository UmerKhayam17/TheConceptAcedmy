import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import BlogCard from "@/components/BlogCard";
import PageHeader from "@/components/PageHeader";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { toBlogItem } from "@/data/highlights";
import { fetchPublicBlogs } from "@/lib/blogApi";

const Blog = () => {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["public-blogs", page, 9],
    queryFn: () => fetchPublicBlogs(page),
    refetchOnMount: "always", // new posts show at once
  });
  const goTo = (next: number) => {
    setParams(next > 1 ? { page: String(next) } : {});
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <SEO
        title="Blog — The Concept Educational System"
        description="Study tips, exam guides and news from The Concept Educational System, for students and parents."
      />
      <PageHeader
        eyebrow="Our Blog"
        title="Insights, guides & student stories."
        description="Practical advice and news from our teachers and admissions team."
      />
      <section className="py-16 md:py-20">
        <div className="container">
          {isLoading ? <p className="text-center text-muted-foreground">Loading posts…</p> : null}
          {isError && !data ? (
            <div className="space-y-4 text-center">
              <p className="text-muted-foreground">The posts could not be loaded.</p>
              <Button variant="outline" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : null}
          {data && data.posts.length === 0 ? (
            <p className="text-center text-muted-foreground">
              {page > 1 ? "There are no more posts." : "No posts yet. Please check back soon."}
            </p>
          ) : null}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data?.posts.map((post) => (
              <BlogCard key={post.slug} post={toBlogItem(post)} />
            ))}
          </div>
          {data && (data.pages > 1 || page > 1) ? (
            <div className="mt-10 flex items-center justify-center gap-4">
              <Button variant="outline" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                Newer
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {data.pages}
              </span>
              <Button variant="outline" disabled={page >= data.pages} onClick={() => goTo(page + 1)}>
                Older
              </Button>
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
};

export default Blog;
