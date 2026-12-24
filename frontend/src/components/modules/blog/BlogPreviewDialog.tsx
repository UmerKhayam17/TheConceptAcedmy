import { useState } from "react";
import { ArrowLeft, Loader2, Monitor, Send, Smartphone } from "lucide-react";
import BlogArticle, { type BlogArticleData } from "@/components/BlogArticle";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { resolveUploadUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

/** The post exactly as visitors will see it. Publishing is only possible from here. */
export default function BlogPreviewDialog({
  open,
  onOpenChange,
  post,
  live,
  saving,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: BlogArticleData;
  /** Already on the website. */
  live: boolean;
  saving: boolean;
  onPublish: () => void;
}) {
  const [phone, setPhone] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex h-dvh max-h-dvh w-screen max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none sm:rounded-none sm:p-0 [&>button:last-child]:hidden">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-white px-4 py-3">
          <Button variant="outline" className="h-10 gap-2" disabled={saving} onClick={() => onOpenChange(false)}>
            <ArrowLeft className="h-4 w-4" /> Back to editing
          </Button>
          <div className="hidden min-w-0 md:block">
            <DialogTitle className="text-base">Preview</DialogTitle>
            <DialogDescription className="text-xs">
              {live ? "Your changes are not on the website yet." : "This post is not on the website yet."}
            </DialogDescription>
          </div>
          <div className="ml-auto hidden rounded-lg border p-0.5 md:flex">
            {[
              { value: false, label: "Computer", Icon: Monitor },
              { value: true, label: "Phone", Icon: Smartphone },
            ].map(({ value, label, Icon }) => (
              <button
                key={label}
                type="button"
                aria-pressed={phone === value}
                onClick={() => setPhone(value)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium",
                  phone === value ? "bg-primary text-primary-foreground" : "text-slate-600 hover:bg-muted",
                )}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          <Button className="ml-auto h-10 gap-2 md:ml-0" disabled={saving} onClick={onPublish}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {saving ? "Publishing…" : live ? "Update on website" : "Publish now"}
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100 md:p-6">
          <article
            className={cn(
              "mx-auto min-h-full bg-background px-5 py-10 shadow-sm",
              phone ? "max-w-[390px] md:rounded-3xl" : "max-w-4xl md:rounded-xl",
              // The panel switches headings to its own font; show the website's here.
              "[&_h1]:!font-display [&_h2]:!font-display [&_h3]:!font-display",
            )}
          >
            {/* Same text width as the website page. */}
            <div className="mx-auto max-w-[720px]">
              <BlogArticle post={post} imageUrl={resolveUploadUrl} narrow={phone} />
            </div>
          </article>
        </div>
      </DialogContent>
    </Dialog>
  );
}
