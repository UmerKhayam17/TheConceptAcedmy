import { useEffect } from "react";

interface SEOProps {
  title: string;
  description: string;
  canonical?: string;
  type?: "website" | "article";
  /** Full address of the picture shown when the page is shared. */
  image?: string;
  /** schema.org data for search engines. */
  jsonLd?: Record<string, unknown>;
}

/** Same as index.html. */
const DEFAULT_IMAGE = "/favicon.png";

const SEO = ({ title, description, canonical, type = "website", image, jsonLd }: SEOProps) => {
  const structured = jsonLd ? JSON.stringify(jsonLd) : "";
  useEffect(() => {
    document.title = title;

    const setMeta = (name: string, content: string, attr: "name" | "property" = "name") => {
      let el = document.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta("description", description);
    setMeta("og:title", title, "property");
    setMeta("og:description", description, "property");
    setMeta("og:type", type, "property");
    setMeta("og:url", canonical ?? window.location.href, "property");
    setMeta("og:image", image ?? DEFAULT_IMAGE, "property");
    setMeta("twitter:title", title);
    setMeta("twitter:description", description);
    setMeta("twitter:image", image ?? DEFAULT_IMAGE);
    setMeta("twitter:card", "summary_large_image");

    const href = canonical ?? window.location.href;
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = href;

    if (!structured) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = structured;
    document.head.appendChild(script);
    return () => script.remove();
  }, [title, description, canonical, type, image, structured]);

  return null;
};

export default SEO;
