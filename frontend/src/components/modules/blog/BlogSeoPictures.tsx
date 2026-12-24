import type { Editor } from "@tiptap/core";
import { CheckCircle2, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveUploadUrl } from "@/lib/api";
import { updateArticleImage } from "@/lib/blogLinks";
import { articleImages, type SeoInput } from "@/lib/blogSeo";
import { cn } from "@/lib/utils";

/** Alt text and caption of every picture in the article, in one place. */
export default function BlogSeoPictures({ content, editor }: { content: SeoInput["content"]; editor: Editor | null }) {
  const images = articleImages(content);
  const addButton = (
    <Button asChild variant="outline" className="h-10 cursor-pointer gap-2">
      <label htmlFor="blog-article-pictures">
        <ImagePlus className="h-4 w-4" /> Add a picture
      </label>
    </Button>
  );

  if (!images.length) {
    return (
      <div className="rounded-xl border-2 border-dashed px-4 py-10 text-center">
        <p className="font-medium text-[#1a2b4b]">No pictures in the article yet</p>
        <p className="mx-auto mb-4 mt-1 max-w-sm text-sm text-muted-foreground">
          Pictures keep readers interested and can also be found in Google Images.
        </p>
        {addButton}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Alt text describes a picture to Google and to people who cannot see it. Say what the picture shows, e.g. “Students
        in the chemistry lab”.
      </p>
      <ul className="space-y-3">
        {images.map((image, i) => {
          const done = Boolean(image.alt.trim() || image.caption.trim());
          return (
            <li
              key={i}
              className={cn("flex flex-col gap-4 rounded-xl border p-3 sm:flex-row", !done && "border-amber-300 bg-amber-50/60")}
            >
              <img
                src={resolveUploadUrl(image.src)}
                alt=""
                className="h-36 w-full shrink-0 rounded-lg object-cover sm:h-28 sm:w-40"
              />
              <div className="min-w-0 flex-1 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`blog-alt-${i}`}>Picture {i + 1}: alt text</Label>
                    {done ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Done
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-amber-700">Missing</span>
                    )}
                  </div>
                  <Input
                    id={`blog-alt-${i}`}
                    value={image.alt}
                    maxLength={200}
                    placeholder={image.caption ? `Uses the caption: ${image.caption}` : "What does the picture show?"}
                    className="bg-white"
                    onChange={(e) => editor && updateArticleImage(editor, i, { alt: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`blog-caption-${i}`}>Caption (optional, shown under the picture)</Label>
                  <Input
                    id={`blog-caption-${i}`}
                    value={image.caption}
                    maxLength={200}
                    className="bg-white"
                    onChange={(e) => editor && updateArticleImage(editor, i, { caption: e.target.value })}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {addButton}
    </div>
  );
}
