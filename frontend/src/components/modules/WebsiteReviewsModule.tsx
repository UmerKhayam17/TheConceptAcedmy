import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2, Pencil, Plus, Quote, Trash2 } from "lucide-react";
import {
  cancelBtnClass,
  dialogShellClass,
  FormField,
  ModalFooter,
  ModalHeader,
  primaryBtnClass,
} from "@/components/modules/student-management/staffAdvanceShared";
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
import PanelTitleBar from "@/components/modules/PanelTitleBar";
import PhotoField from "@/components/modules/PhotoField";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { ModuleActionCaps } from "@/lib/permissions";
import {
  deleteReview,
  fetchReviews,
  isUrdu,
  PUBLIC_REVIEWS_KEY,
  REVIEWS_KEY,
  saveReview,
  type ReviewInput,
  type WebsiteReview,
} from "@/lib/reviewApi";
import { resolveUploadUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const cardClass = "rounded-2xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";
const MAX_QUOTE = 600;

/** Right-to-left in an Urdu font when the text is Urdu. */
const quoteProps = (text: string) =>
  isUrdu(text) ? { dir: "rtl" as const, lang: "ur", style: { fontFamily: "'Noto Nastaliq Urdu', serif", lineHeight: 2.2 } } : {};

/** Parent reviews on the website: add, edit, hide and delete. */
export default function WebsiteReviewsModule({ caps }: { caps: ModuleActionCaps }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  /** Review being edited, or "new". */
  const [editing, setEditing] = useState<WebsiteReview | "new" | null>(null);
  const [toDelete, setToDelete] = useState<WebsiteReview | null>(null);

  const { data: reviews = [], isLoading, error } = useQuery({
    queryKey: REVIEWS_KEY,
    queryFn: fetchReviews,
    refetchOnMount: "always",
  });

  const onError = (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" });
  const onSettled = () => {
    void qc.invalidateQueries({ queryKey: REVIEWS_KEY });
    void qc.invalidateQueries({ queryKey: PUBLIC_REVIEWS_KEY });
  };
  const saveMut = useMutation({
    mutationFn: ({ input, id }: { input: Partial<ReviewInput>; id?: string; done: string }) => saveReview(input, id),
    onSuccess: (_, { done }) => {
      setEditing(null);
      toast({ title: done });
    },
    onError,
    onSettled,
  });
  const deleteMut = useMutation({
    mutationFn: deleteReview,
    onSuccess: () => toast({ title: "Review deleted" }),
    onError,
    onSettled,
  });

  return (
    <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <PanelTitleBar
        icon={Quote}
        title="Parent Reviews"
        description="Reviews from parents shown on the website."
        quote="Happy parents are our best message."
      />
      <Card className={cn(cardClass, "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between")}>
        <p className="text-sm text-slate-600">
          The Achievers page shows all visible reviews. The Home page shows the newest 3.
        </p>
        {caps.canCreate ? (
          <Button className="h-10 shrink-0 gap-2" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add review
          </Button>
        ) : null}
      </Card>

      {isLoading ? (
        <Card className={cn(cardClass, "p-8 text-center text-sm text-muted-foreground")}>
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-primary" /> Loading reviews…
        </Card>
      ) : error ? (
        <Card className={cn(cardClass, "p-6 text-center text-sm text-destructive")}>{(error as Error).message}</Card>
      ) : !reviews.length ? (
        <Card className={cn(cardClass, "px-6 py-12 text-center")}>
          <p className="font-semibold text-[#1a2b4b]">No reviews yet</p>
          <p className="mt-1 text-sm text-muted-foreground">The reviews section stays hidden on the website until you add one.</p>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {reviews.map((r) => (
          <Card key={r._id} className={cn(cardClass, "flex flex-col p-5")}>
            <div className="flex items-start justify-between gap-3">
              {r.photo ? (
                <img src={resolveUploadUrl(r.photo)} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-full object-cover object-top" />
              ) : null}
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-semibold text-[#1a2b4b]">{r.name}</h3>
                <p className="text-xs text-slate-500">
                  {r.role}
                  {r.rating ? ` · ${r.rating}/5 stars` : ""}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  r.visible ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600",
                )}
              >
                {r.visible ? "On website" : "Hidden"}
              </span>
            </div>
            <p className="mt-3 flex-1 break-words text-sm leading-relaxed text-slate-600" {...quoteProps(r.quote)}>
              {r.quote}
            </p>
            {caps.canEdit || caps.canDelete ? (
              <div className="mt-4 flex items-center gap-1.5 border-t pt-3">
                {caps.canEdit ? (
                  <>
                    <Button size="sm" variant="outline" className="h-9 gap-1.5" aria-label={`Edit review by ${r.name}`} onClick={() => setEditing(r)}>
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 gap-1.5"
                      aria-label={`${r.visible ? "Hide" : "Show"} review by ${r.name}`}
                      disabled={saveMut.isPending}
                      onClick={() =>
                        saveMut.mutate({
                          id: r._id,
                          input: { visible: !r.visible },
                          done: r.visible ? "Review hidden from the website" : "Review is on the website",
                        })
                      }
                    >
                      {r.visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {r.visible ? "Hide" : "Show"}
                    </Button>
                  </>
                ) : null}
                {caps.canDelete ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="ml-auto h-9 w-9 text-red-600 hover:bg-red-50 hover:text-red-700"
                    aria-label={`Delete review by ${r.name}`}
                    title="Delete"
                    onClick={() => setToDelete(r)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            ) : null}
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && !saveMut.isPending && setEditing(null)}>
        <DialogContent className={dialogShellClass("sm:max-w-[32rem]")}>
          {editing ? (
            <ReviewForm
              review={editing === "new" ? null : editing}
              busy={saveMut.isPending}
              onClose={() => setEditing(null)}
              onSave={(input) =>
                saveMut.mutate(
                  editing === "new" ? { input, done: "Review added" } : { input, id: editing._id, done: "Review updated" },
                )
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this review?</AlertDialogTitle>
            <AlertDialogDescription>
              The review by {toDelete?.name} will be removed from the website. This can’t be undone.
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

/** Mounted only while the dialog is open, so it always starts from the chosen review. */
function ReviewForm({
  review,
  busy,
  onClose,
  onSave,
}: {
  review: WebsiteReview | null;
  busy: boolean;
  onClose: () => void;
  onSave: (input: ReviewInput) => void;
}) {
  const [name, setName] = useState(review?.name ?? "");
  const [role, setRole] = useState(review?.role ?? "Parent");
  const [quote, setQuote] = useState(review?.quote ?? "");
  const [visible, setVisible] = useState(review?.visible ?? true);
  const [photo, setPhoto] = useState(review?.photo ?? "");
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [uploading, setUploading] = useState(false);
  const valid = name.trim().length >= 2 && quote.trim().length >= 5 && !uploading;

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ name: name.trim(), role: role.trim() || "Parent", quote: quote.trim(), photo, rating, visible });
      }}
    >
      <ModalHeader icon={Quote} title={review ? "Edit review" : "Add review"} description="Shown on the website Home and Achievers pages" />
      <div className="space-y-4 overflow-y-auto bg-muted/30 px-5 py-4">
        <FormField label="Photo (optional)">
          <PhotoField owner="reviews" value={photo} onChange={setPhoto} onBusyChange={setUploading} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Parent name">
            <Input aria-label="Parent name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="bg-background" />
          </FormField>
          <FormField label="Line under the name">
            <Input aria-label="Line under the name" value={role} onChange={(e) => setRole(e.target.value)} maxLength={60} placeholder="Parent, Class 10" className="bg-background" />
          </FormField>
        </div>
        <FormField label="Review (English or Urdu)">
          <Textarea
            aria-label="Review"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            maxLength={MAX_QUOTE}
            rows={6}
            className="bg-background"
            {...quoteProps(quote)}
          />
          <p className="text-right text-xs text-muted-foreground">
            {quote.length}/{MAX_QUOTE}
          </p>
        </FormField>
        <FormField label="Stars given by the parent">
          <select
            aria-label="Stars"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={rating}
            onChange={(e) => setRating(Number(e.target.value))}
          >
            <option value={0}>No stars</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "star" : "stars"}
              </option>
            ))}
          </select>
        </FormField>
        <label className="flex items-center justify-between gap-3 rounded-md border bg-background px-4 py-3 text-sm font-medium">
          Show on the website
          <Switch checked={visible} onCheckedChange={setVisible} />
        </label>
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" className={cancelBtnClass} disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className={primaryBtnClass} disabled={busy || !valid}>
          {busy ? "Saving…" : review ? "Save changes" : "Add review"}
        </Button>
      </ModalFooter>
    </form>
  );
}
