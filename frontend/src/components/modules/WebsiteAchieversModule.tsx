import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2, Trophy, UserRound } from "lucide-react";
import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import PanelTitleBar from "@/components/modules/PanelTitleBar";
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
import PhotoField from "@/components/modules/PhotoField";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import {
  ACHIEVER_CATEGORIES,
  ACHIEVER_CATEGORY_KEYS,
  ACHIEVERS_KEY,
  deleteAchiever,
  fetchAchievers,
  PUBLIC_ACHIEVERS_KEY,
  saveAchiever,
  type AchieverCategory,
  type AchieverInput,
  type WebsiteAchiever,
} from "@/lib/achieverApi";
import { resolveUploadUrl } from "@/lib/api";
import { matchesPanelSearch } from "@/lib/panelSearch";
import type { ModuleActionCaps } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const cardClass = "rounded-2xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";

const categoryOptions = ACHIEVER_CATEGORY_KEYS.map((key) => (
  <option key={key} value={key}>
    {ACHIEVER_CATEGORIES[key]}
  </option>
));

/** Students on the website Achievers page: add, edit, hide and delete. */
export default function WebsiteAchieversModule({ caps }: { caps: ModuleActionCaps }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useSavedFilter("achievers", "search", "");
  const [category, setCategory] = useSavedFilter<"" | AchieverCategory>("achievers", "category", "");
  /** Student being edited, or "new". */
  const [editing, setEditing] = useState<WebsiteAchiever | "new" | null>(null);
  const [toDelete, setToDelete] = useState<WebsiteAchiever | null>(null);

  const { data: all = [], isLoading, error } = useQuery({
    queryKey: ACHIEVERS_KEY,
    queryFn: fetchAchievers,
    refetchOnMount: "always",
  });

  const onError = (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" });
  const onSettled = () => {
    void qc.invalidateQueries({ queryKey: ACHIEVERS_KEY });
    void qc.invalidateQueries({ queryKey: PUBLIC_ACHIEVERS_KEY });
  };
  const saveMut = useMutation({
    mutationFn: ({ input, id }: { input: Partial<AchieverInput>; id?: string; done: string }) => saveAchiever(input, id),
    onSuccess: (_, { done }) => {
      setEditing(null);
      toast({ title: done });
    },
    onError,
    onSettled,
  });
  const deleteMut = useMutation({
    mutationFn: deleteAchiever,
    onSuccess: () => toast({ title: "Achiever deleted" }),
    onError,
    onSettled,
  });

  const shown = all.filter(
    (s) => (!category || s.category === category) && (!search.trim() || matchesPanelSearch(search, s.name, s.result, s.note)),
  );
  const groups = ACHIEVER_CATEGORY_KEYS.map((key) => ({ key, students: shown.filter((s) => s.category === key) })).filter(
    (g) => g.students.length,
  );

  return (
    <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <PanelTitleBar
        icon={Trophy}
        title="High Achievers"
        description="Students and results shown on the website Achievers page."
        quote="Hard work today, success tomorrow."
      />
      <Card className={cn(cardClass, "p-3 sm:p-4")}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <PanelSearchBar value={search} onChange={setSearch} placeholder="Search students…" className="md:max-w-md md:flex-1" />
          <select aria-label="Section filter" className={selectClass} value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
            <option value="">All sections</option>
            {categoryOptions}
          </select>
          <ClearFiltersButton scope="achievers" />
          {caps.canCreate ? (
            <Button className="h-10 gap-2 md:ml-auto" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" /> Add achiever
            </Button>
          ) : null}
        </div>
      </Card>

      {isLoading ? (
        <Card className={cn(cardClass, "p-8 text-center text-sm text-muted-foreground")}>
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-primary" /> Loading achievers…
        </Card>
      ) : error ? (
        <Card className={cn(cardClass, "p-6 text-center text-sm text-destructive")}>{(error as Error).message}</Card>
      ) : !shown.length ? (
        <Card className={cn(cardClass, "px-6 py-12 text-center")}>
          <p className="font-semibold text-[#1a2b4b]">{all.length ? "No achievers match your filters" : "No achievers yet"}</p>
        </Card>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.key} className={cn(cardClass, "overflow-hidden")}>
            <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
              <h3 className="font-semibold text-[#1a2b4b]">{ACHIEVER_CATEGORIES[g.key]}</h3>
              <span className="text-xs text-slate-500">
                {g.students.length} {g.students.length === 1 ? "student" : "students"}
              </span>
            </div>
            <ul className="divide-y">
              {g.students.map((s) => (
                <li key={s._id} className="flex items-center gap-3 px-4 py-2.5">
                  {s.photo ? (
                    <img src={resolveUploadUrl(s.photo)} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-full object-cover object-top" />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted">
                      <UserRound className="h-4 w-4 text-muted-foreground" />
                    </span>
                  )}
                  <div className={cn("min-w-0 flex-1", !s.visible && "opacity-60")}>
                    <p className="break-words text-sm font-medium text-[#1a2b4b]">
                      {s.name}
                      {!s.visible ? (
                        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Hidden</span>
                      ) : null}
                    </p>
                    {s.note ? <p className="break-words text-xs text-slate-500">{s.note}</p> : null}
                  </div>
                  {s.result ? <span className="shrink-0 text-sm font-bold tabular-nums text-primary">{s.result}</span> : null}
                  <div className="flex shrink-0">
                    {caps.canEdit ? (
                      <>
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${s.name}`} title="Edit" onClick={() => setEditing(s)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          aria-label={`${s.visible ? "Hide" : "Show"} ${s.name}`}
                          title={s.visible ? "Hide from the website" : "Show on the website"}
                          disabled={saveMut.isPending}
                          onClick={() =>
                            saveMut.mutate({
                              id: s._id,
                              input: { visible: !s.visible },
                              done: s.visible ? "Hidden from the website" : "Shown on the website",
                            })
                          }
                        >
                          {s.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </Button>
                      </>
                    ) : null}
                    {caps.canDelete ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete ${s.name}`}
                        title="Delete"
                        onClick={() => setToDelete(s)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && !saveMut.isPending && setEditing(null)}>
        <DialogContent className={dialogShellClass("sm:max-w-[32rem]")}>
          {editing ? (
            <AchieverForm
              achiever={editing === "new" ? null : editing}
              defaultCategory={category || "class12"}
              busy={saveMut.isPending}
              onClose={() => setEditing(null)}
              onSave={(input) =>
                saveMut.mutate(
                  editing === "new" ? { input, done: "Achiever added" } : { input, id: editing._id, done: "Achiever updated" },
                )
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this achiever?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.name} will be removed from the website Achievers page. This can’t be undone.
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

/** Mounted only while the dialog is open, so it always starts from the chosen student. */
function AchieverForm({
  achiever,
  defaultCategory,
  busy,
  onClose,
  onSave,
}: {
  achiever: WebsiteAchiever | null;
  defaultCategory: AchieverCategory;
  busy: boolean;
  onClose: () => void;
  onSave: (input: AchieverInput) => void;
}) {
  const [name, setName] = useState(achiever?.name ?? "");
  const [category, setCategory] = useState<AchieverCategory>(achiever?.category ?? defaultCategory);
  const [result, setResult] = useState(achiever?.result ?? "");
  const [note, setNote] = useState(achiever?.note ?? "");
  const [visible, setVisible] = useState(achiever?.visible ?? true);
  const [photo, setPhoto] = useState(achiever?.photo ?? "");
  const [uploading, setUploading] = useState(false);
  const valid = name.trim().length >= 2 && !uploading;

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ name: name.trim(), category, result: result.trim(), note: note.trim(), photo, visible });
      }}
    >
      <ModalHeader icon={Trophy} title={achiever ? "Edit achiever" : "Add achiever"} description="Shown on the website Achievers page" />
      <div className="grid gap-4 overflow-y-auto bg-muted/30 px-5 py-4 sm:grid-cols-2">
        <FormField label="Photo (optional)" className="sm:col-span-2">
          <PhotoField owner="achievers" value={photo} onChange={setPhoto} onBusyChange={setUploading} />
        </FormField>
        <FormField label="Student name">
          <Input aria-label="Student name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="bg-background" />
        </FormField>
        <FormField label="Section">
          <select aria-label="Section" className={cn(selectClass, "w-full")} value={category} onChange={(e) => setCategory(e.target.value as AchieverCategory)}>
            {categoryOptions}
          </select>
        </FormField>
        <FormField label="Result (optional)">
          <Input
            aria-label="Result"
            value={result}
            onChange={(e) => setResult(e.target.value)}
            maxLength={20}
            placeholder={category === "position" ? "1st Position" : category === "mdcat" || category === "ecat" ? "185/200" : "97%"}
            className="bg-background"
          />
        </FormField>
        <FormField label="Extra line (optional)">
          <Input aria-label="Extra line" value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="Year or university" className="bg-background" />
        </FormField>
        <label className="flex items-center justify-between gap-3 rounded-md border bg-background px-4 py-3 text-sm font-medium sm:col-span-2">
          Show on the website
          <Switch checked={visible} onCheckedChange={setVisible} />
        </label>
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" className={cancelBtnClass} disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className={primaryBtnClass} disabled={busy || !valid}>
          {busy ? "Saving…" : achiever ? "Save changes" : "Add achiever"}
        </Button>
      </ModalFooter>
    </form>
  );
}
