import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, EyeOff, GraduationCap, Loader2, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import PanelTitleBar from "@/components/modules/PanelTitleBar";
import PhotoField from "@/components/modules/PhotoField";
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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { resolveUploadUrl } from "@/lib/api";
import {
  allSubjects,
  deleteTeacher,
  FACULTY_GROUP_KEYS,
  FACULTY_GROUPS,
  FACULTY_KEY,
  fetchFaculty,
  groupBySubject,
  PUBLIC_FACULTY_KEY,
  saveTeacher,
  swapTeachers,
  type FacultyGroup,
  type TeacherInput,
  type WebsiteTeacher,
} from "@/lib/facultyApi";
import { matchesPanelSearch } from "@/lib/panelSearch";
import type { ModuleActionCaps } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const cardClass = "rounded-2xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";
/** Same limit as the server. */
const MAX_SUBJECTS = 6;

/** The sections of the website Faculty page. A person with a role and a subject is in both. */
const toSections = (people: WebsiteTeacher[]) => [
  ...FACULTY_GROUP_KEYS.map((key) => ({ title: FACULTY_GROUPS[key] as string, people: people.filter((p) => p.group === key) })),
  ...groupBySubject(people).map((s) => ({ title: s.subject, people: s.teachers })),
];

/** People on the website Faculty page: add, edit, reorder, hide and delete. */
export default function WebsiteFacultyModule({ caps }: { caps: ModuleActionCaps }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useSavedFilter("faculty", "search", "");
  const [section, setSection] = useSavedFilter("faculty", "section", "");
  /** Person being edited, or "new". */
  const [editing, setEditing] = useState<WebsiteTeacher | "new" | null>(null);
  const [toDelete, setToDelete] = useState<WebsiteTeacher | null>(null);

  const { data: all = [], isLoading, error } = useQuery({
    queryKey: FACULTY_KEY,
    queryFn: fetchFaculty,
    refetchOnMount: "always",
  });

  const onError = (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" });
  const onSettled = () =>
    Promise.all([qc.invalidateQueries({ queryKey: FACULTY_KEY }), qc.invalidateQueries({ queryKey: PUBLIC_FACULTY_KEY })]);
  const saveMut = useMutation({
    mutationFn: ({ input, id }: { input: Partial<TeacherInput>; id?: string; done: string }) => saveTeacher(input, id),
    onSuccess: (_, { done }) => {
      setEditing(null);
      toast({ title: done });
    },
    onError,
    onSettled,
  });
  const moveMut = useMutation({
    mutationFn: ({ first, second }: { first: string; second: string }) => swapTeachers(first, second),
    onError,
    onSettled,
  });
  const deleteMut = useMutation({
    mutationFn: deleteTeacher,
    onSuccess: () => toast({ title: "Person deleted" }),
    onError,
    onSettled,
  });

  const searching = Boolean(search.trim());
  const matches = all.filter((p) => !searching || matchesPanelSearch(search, p.name, p.role, p.note, ...p.subjects));
  const titles = toSections(all)
    .filter((s) => s.people.length)
    .map((s) => s.title);
  const shown = toSections(matches).filter((s) => s.people.length && (!section || s.title === section));

  return (
    <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <PanelTitleBar
        icon={GraduationCap}
        title="Website Faculty"
        description="Teachers and leadership shown on the website Faculty page."
        quote="Great teachers inspire great students."
      />
      <Card className={cn(cardClass, "p-3 sm:p-4")}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <PanelSearchBar value={search} onChange={setSearch} placeholder="Search teachers…" className="md:max-w-md md:flex-1" />
          <select aria-label="Section filter" className={selectClass} value={section} onChange={(e) => setSection(e.target.value)}>
            <option value="">All sections</option>
            {/* Keeps a saved section selectable when nobody is in it any more. */}
            {[...new Set(section ? [...titles, section] : titles)].map((title) => (
              <option key={title} value={title}>
                {title}
              </option>
            ))}
          </select>
          <ClearFiltersButton scope="faculty" />
          {caps.canCreate ? (
            <Button className="h-10 gap-2 md:ml-auto" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" /> Add person
            </Button>
          ) : null}
        </div>
      </Card>

      {isLoading ? (
        <Card className={cn(cardClass, "p-8 text-center text-sm text-muted-foreground")}>
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-primary" /> Loading faculty…
        </Card>
      ) : error ? (
        <Card className={cn(cardClass, "p-6 text-center text-sm text-destructive")}>{(error as Error).message}</Card>
      ) : !shown.length ? (
        <Card className={cn(cardClass, "px-6 py-12 text-center")}>
          <p className="font-semibold text-[#1a2b4b]">{all.length ? "Nobody matches your filters" : "No teachers yet"}</p>
        </Card>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {shown.map((s) => (
          <Card key={s.title} className={cn(cardClass, "overflow-hidden")}>
            <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
              <h3 className="font-semibold text-[#1a2b4b]">{s.title}</h3>
              <span className="text-xs text-slate-500">
                {s.people.length} {s.people.length === 1 ? "person" : "people"}
              </span>
            </div>
            <ul className="divide-y">
              {s.people.map((p, i) => (
                <li key={p._id} className="flex flex-wrap items-center gap-x-3 px-4 py-2.5 sm:flex-nowrap">
                  {p.photo ? (
                    <img src={resolveUploadUrl(p.photo)} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-full object-cover object-top" />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted">
                      <UserRound className="h-4 w-4 text-muted-foreground" />
                    </span>
                  )}
                  <div className={cn("min-w-0 flex-1", !p.visible && "opacity-60")}>
                    <p className="break-words text-sm font-medium text-[#1a2b4b]">
                      {p.name}
                      {!p.visible ? (
                        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Hidden</span>
                      ) : null}
                    </p>
                    <p className="break-words text-xs text-slate-500">{[p.role, ...p.subjects, p.note].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex w-full shrink-0 justify-end sm:w-auto">
                    {caps.canEdit ? (
                      <>
                        {/* Neighbours are only the real ones while nothing is searched. */}
                        {!searching && s.people.length > 1
                          ? ([
                              ["up", ArrowUp, s.people[i - 1]],
                              ["down", ArrowDown, s.people[i + 1]],
                            ] as const).map(([way, Icon, other]) => (
                              <Button
                                key={way}
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                aria-label={`Move ${p.name} ${way} in ${s.title}`}
                                title={`Move ${way}`}
                                disabled={!other || moveMut.isPending}
                                onClick={() => other && moveMut.mutate({ first: p._id, second: other._id })}
                              >
                                <Icon className="h-4 w-4" />
                              </Button>
                            ))
                          : null}
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${p.name}`} title="Edit" onClick={() => setEditing(p)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          aria-label={`${p.visible ? "Hide" : "Show"} ${p.name}`}
                          title={p.visible ? "Hide from the website" : "Show on the website"}
                          disabled={saveMut.isPending}
                          onClick={() =>
                            saveMut.mutate({
                              id: p._id,
                              input: { visible: !p.visible },
                              done: p.visible ? "Hidden from the website" : "Shown on the website",
                            })
                          }
                        >
                          {p.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </Button>
                      </>
                    ) : null}
                    {caps.canDelete ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete ${p.name}`}
                        title="Delete"
                        onClick={() => setToDelete(p)}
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
        <DialogContent className={dialogShellClass("sm:max-w-[36rem]")}>
          {editing ? (
            <TeacherForm
              teacher={editing === "new" ? null : editing}
              knownSubjects={allSubjects(all)}
              busy={saveMut.isPending}
              onClose={() => setEditing(null)}
              onSave={(input) =>
                saveMut.mutate(editing === "new" ? { input, done: "Person added" } : { input, id: editing._id, done: "Person updated" })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this person?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.name} will be removed from every section of the website Faculty page. This can’t be undone.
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

/** Mounted only while the dialog is open, so it always starts from the chosen person. */
function TeacherForm({
  teacher,
  knownSubjects,
  busy,
  onClose,
  onSave,
}: {
  teacher: WebsiteTeacher | null;
  knownSubjects: string[];
  busy: boolean;
  onClose: () => void;
  onSave: (input: TeacherInput) => void;
}) {
  const [name, setName] = useState(teacher?.name ?? "");
  const [subjects, setSubjects] = useState<string[]>(teacher?.subjects ?? []);
  const [newSubject, setNewSubject] = useState("");
  const [group, setGroup] = useState<"" | FacultyGroup>(teacher?.group ?? "");
  const [role, setRole] = useState(teacher?.role ?? "");
  const [note, setNote] = useState(teacher?.note ?? "");
  const [visible, setVisible] = useState(teacher?.visible ?? true);
  const [photo, setPhoto] = useState(teacher?.photo ?? "");
  const [uploading, setUploading] = useState(false);

  const full = subjects.length >= MAX_SUBJECTS;
  const options = [...new Set([...knownSubjects, ...subjects])];
  const toggle = (s: string) => setSubjects((now) => (now.includes(s) ? now.filter((x) => x !== s) : [...now, s]));
  /** Uses the known spelling when the subject already exists. */
  const addSubject = () => {
    const typed = newSubject.trim().replace(/\s+/g, " ");
    if (typed.length < 2 || full) return;
    const subject = options.find((s) => s.toLowerCase() === typed.toLowerCase()) ?? typed;
    setSubjects((now) => (now.includes(subject) ? now : [...now, subject]));
    setNewSubject("");
  };

  const problem =
    name.trim().length < 2
      ? "Write the name"
      : newSubject.trim()
        ? "Press Add to use the new subject, or clear it"
        : !group && !subjects.length
          ? "Choose a subject, or Leadership or Council"
          : group && !role.trim()
            ? "Write the role, for example Vice Principal"
            : "";

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (problem || uploading) return;
        onSave({ name: name.trim(), subjects, group, role: group ? role.trim() : "", note: note.trim(), photo, visible });
      }}
    >
      <ModalHeader icon={GraduationCap} title={teacher ? "Edit person" : "Add person"} description="Shown on the website Faculty page" />
      <div className="grid gap-4 overflow-y-auto bg-muted/30 px-5 py-4 sm:grid-cols-2">
        <FormField label="Photo (optional)" className="sm:col-span-2">
          <PhotoField owner="faculty" value={photo} onChange={setPhoto} onBusyChange={setUploading} />
        </FormField>
        <FormField label="Name">
          <Input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Prof. Ali Ahmed" className="bg-background" />
        </FormField>
        <FormField label="Extra line (optional)">
          <Input aria-label="Extra line" value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="Gold Medalist" className="bg-background" />
        </FormField>
        <FormField label="Subjects" className="sm:col-span-2">
          <div className="space-y-3 rounded-md border bg-background p-3">
            <div className="flex flex-wrap gap-2">
              {options.map((s) => {
                const on = subjects.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && full}
                    onClick={() => toggle(s)}
                    className={cn(
                      "max-w-full break-words rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-40",
                      on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-foreground hover:bg-muted",
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Input
                aria-label="Another subject"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  addSubject();
                }}
                maxLength={40}
                disabled={full}
                placeholder="Another subject"
                className="h-9 bg-background"
              />
              <Button type="button" variant="outline" className="h-9" disabled={full || newSubject.trim().length < 2} onClick={addSubject}>
                Add
              </Button>
            </div>
          </div>
        </FormField>
        <FormField label="Also show in">
          <select aria-label="Also show in" className={cn(selectClass, "w-full")} value={group} onChange={(e) => setGroup(e.target.value as typeof group)}>
            <option value="">Subjects only</option>
            {FACULTY_GROUP_KEYS.map((key) => (
              <option key={key} value={key}>
                {FACULTY_GROUPS[key]}
              </option>
            ))}
          </select>
        </FormField>
        {group ? (
          <FormField label="Role">
            <Input
              aria-label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              maxLength={60}
              placeholder={group === "council" ? "Mentor & Academic Council" : "Vice Principal"}
              className="bg-background"
            />
          </FormField>
        ) : null}
        <label className="flex items-center justify-between gap-3 rounded-md border bg-background px-4 py-3 text-sm font-medium sm:col-span-2">
          Show on the website
          <Switch checked={visible} onCheckedChange={setVisible} />
        </label>
        {problem ? <p className="text-xs text-muted-foreground sm:col-span-2">{problem}</p> : null}
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" className={cancelBtnClass} disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className={primaryBtnClass} disabled={busy || uploading || Boolean(problem)}>
          {busy ? "Saving…" : teacher ? "Save changes" : "Add person"}
        </Button>
      </ModalFooter>
    </form>
  );
}
