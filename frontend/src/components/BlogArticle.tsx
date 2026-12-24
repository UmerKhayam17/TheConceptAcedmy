import type { JSONContent } from "@tiptap/core";
import { Clock } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { formatBlogDate } from "@/lib/blogApi";
import { cn } from "@/lib/utils";

export interface BlogArticleData {
  title: string;
  category: string;
  author: string;
  publishedAt?: string;
  readMinutes: number;
  /** Ready-to-use picture address. */
  cover: string | null;
  content?: JSONContent;
}

const IMAGE_WIDTH: Record<string, string> = { small: "max-w-xs", medium: "max-w-lg", full: "max-w-full" };
const SAFE_LINK = /^(?:https?:\/\/|mailto:|tel:|\/(?!\/))/i;

function renderText(node: JSONContent): ReactNode {
  return (node.marks || []).reduce<ReactNode>((inner, mark) => {
    if (mark.type === "bold") return <strong>{inner}</strong>;
    if (mark.type === "italic") return <em>{inner}</em>;
    if (mark.type === "underline") return <u>{inner}</u>;
    const href = String(mark.attrs?.href || "");
    if (mark.type === "link" && SAFE_LINK.test(href)) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">
          {inner}
        </a>
      );
    }
    return inner;
  }, node.text);
}

/** Article body. Built as React elements from the editor document, so no HTML is ever injected. */
function renderNode(node: JSONContent, imageUrl: (src: string) => string): ReactNode {
  const children = (node.content || []).map((child, i) => <Fragment key={i}>{renderNode(child, imageUrl)}</Fragment>);
  switch (node.type) {
    case "text":
      return renderText(node);
    case "hardBreak":
      return <br />;
    case "horizontalRule":
      return <hr className="border-border" />;
    case "paragraph":
      return children.length ? <p>{children}</p> : null;
    case "heading":
      return node.attrs?.level === 3 ? (
        <h3 className="pt-1 font-display text-xl font-semibold text-primary">{children}</h3>
      ) : (
        <h2 className="pt-3 font-display text-2xl font-semibold text-primary">{children}</h2>
      );
    case "bulletList":
      return <ul className="list-disc space-y-1.5 pl-6">{children}</ul>;
    case "orderedList":
      return <ol className="list-decimal space-y-1.5 pl-6">{children}</ol>;
    case "listItem":
      return <li>{children}</li>;
    case "blockquote":
      return <blockquote className="space-y-3 border-l-4 border-accent pl-5 italic text-foreground/80">{children}</blockquote>;
    case "image": {
      const caption = String(node.attrs?.caption || "");
      return (
        <figure className={cn("mx-auto", IMAGE_WIDTH[node.attrs?.size] || IMAGE_WIDTH.full)}>
          <img src={imageUrl(String(node.attrs?.src || ""))} alt={String(node.attrs?.alt || "") || caption} loading="lazy" className="mx-auto rounded-xl" />
          {caption ? <figcaption className="mt-2 text-center text-sm text-muted-foreground">{caption}</figcaption> : null}
        </figure>
      );
    }
    default:
      return children;
  }
}

/** One blog post as visitors see it. The panel preview uses this too, so both always match. */
export default function BlogArticle({
  post,
  imageUrl,
  narrow = false,
}: {
  post: BlogArticleData;
  /** Turns a stored picture path into an address the browser can load. */
  imageUrl: (src: string) => string;
  /** Phone look, whatever the window size. */
  narrow?: boolean;
}) {
  return (
    <>
      <span className="block w-fit rounded-full bg-accent px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-foreground">
        {post.category || "General"}
      </span>
      <h1
        className={cn(
          "mt-4 break-words font-display text-3xl font-bold leading-tight text-primary",
          !narrow && "md:text-5xl",
        )}
      >
        {post.title}
      </h1>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {post.author ? <span>{post.author}</span> : null}
        <span>{formatBlogDate(post.publishedAt)}</span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-4 w-4" /> {post.readMinutes} min read
        </span>
      </div>
      {post.cover ? (
        <img src={post.cover} alt={post.title} className="mt-8 max-h-[30rem] w-full rounded-2xl object-cover shadow-card" />
      ) : null}
      <div className="mt-8 space-y-5 break-words text-base leading-relaxed text-foreground/90 [&_li>p]:inline">
        {post.content ? renderNode(post.content, imageUrl) : null}
      </div>
    </>
  );
}
