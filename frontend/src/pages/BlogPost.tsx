import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import BlogArticle from "@/components/BlogArticle";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { fetchPublicBlog, publicBlogImage } from "@/lib/blogApi";

const BlogPost = () => {
  const { slug = "" } = useParams();
  const { data: post, isLoading, isError, refetch } = useQuery({
    queryKey: ["public-blog", slug],
    queryFn: () => fetchPublicBlog(slug),
    refetchOnMount: "always", // edits show at once
  });

  const url = `${window.location.origin}/blog/${encodeURIComponent(slug)}`;
  // Full address: Google and social networks ignore relative ones.
  const image = post?.coverImage
    ? new URL(publicBlogImage(post.slug, post.coverImage), window.location.origin).href
    : undefined;

  return (
    <article className="container max-w-3xl py-12 md:py-16">
      <Link
        to="/blog"
        className="mb-8 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-accent"
      >
        <ArrowLeft className="h-4 w-4" /> All posts
      </Link>

      {isLoading ? <p className="text-muted-foreground">Loading…</p> : null}
      {isError && !post ? (
        <div className="space-y-4">
          <p className="text-muted-foreground">This post could not be loaded.</p>
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : null}
      {post === null ? (
        <>
          <SEO title="Post not found — The Concept Educational System" description="This blog post is not available." />
          <h1 className="font-display text-3xl font-bold text-primary">Post not found</h1>
          <p className="mt-2 text-muted-foreground">It may have been removed or is not published yet.</p>
        </>
      ) : null}

      {post ? (
        <>
          <SEO
            title={post.seoTitle || post.title}
            description={post.metaDescription || post.title}
            canonical={url}
            type="article"
            image={image}
            jsonLd={{
              "@context": "https://schema.org",
              "@type": "BlogPosting",
              headline: post.title,
              description: post.metaDescription,
              ...(image ? { image: [image] } : {}),
              datePublished: post.publishedAt,
              dateModified: post.updatedAt || post.publishedAt,
              ...(post.author ? { author: { "@type": "Person", name: post.author } } : {}),
              publisher: { "@type": "Organization", name: "The Concept Academy" },
              mainEntityOfPage: url,
            }}
          />
          <BlogArticle
            post={{ ...post, cover: image || null }}
            imageUrl={(src) => publicBlogImage(post.slug, src)}
          />
        </>
      ) : null}
    </article>
  );
};

export default BlogPost;
