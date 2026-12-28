import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { resolveUploadUrl } from "@/lib/api";
import { BLOG_IMAGE_TYPES } from "@/lib/blogImage";
import { uploadWebsitePhoto } from "@/lib/websitePhoto";

type Props = {
  owner: "achievers" | "reviews" | "faculty";
  /** /uploads/website/... or empty. */
  value: string;
  onChange: (photo: string) => void;
  onBusyChange: (busy: boolean) => void;
};

/** Round photo with choose and remove buttons, for the website achiever, review and faculty forms. */
export default function PhotoField({ owner, value, onChange, onBusyChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const mark = (next: boolean) => {
    setBusy(next);
    onBusyChange(next);
  };

  const upload = async (file: File) => {
    mark(true);
    try {
      onChange(await uploadWebsitePhoto(owner, file));
    } catch (err) {
      toast({ title: "Photo not added", description: (err as Error).message, variant: "destructive" });
    } finally {
      mark(false);
    }
  };

  return (
    <div className="flex items-center gap-4 rounded-md border bg-background p-3">
      <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full bg-muted ring-2 ring-accent">
        {busy ? (
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        ) : value ? (
          <img src={resolveUploadUrl(value)} alt="" className="h-full w-full object-cover object-top" />
        ) : (
          <UserRound className="h-6 w-6 text-muted-foreground" />
        )}
      </span>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept={BLOG_IMAGE_TYPES.join(",")}
          className="hidden"
          aria-label="Photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
        <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus className="h-4 w-4" /> {value ? "Change photo" : "Add photo"}
        </Button>
        {value ? (
          <Button type="button" size="sm" variant="ghost" className="h-9 gap-1.5 text-red-600 hover:bg-red-50 hover:text-red-700" disabled={busy} onClick={() => onChange("")}>
            <Trash2 className="h-4 w-4" /> Remove
          </Button>
        ) : null}
      </div>
    </div>
  );
}
