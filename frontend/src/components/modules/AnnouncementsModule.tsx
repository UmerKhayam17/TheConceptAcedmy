import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  CalendarDays,
  Globe,
  GraduationCap,
  Loader2,
  Megaphone,
  Plus,
  Send,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import PanelStatCard from "@/components/modules/PanelStatCard";
import { createdByLabel, type CreatedByUser } from "@/lib/createdBy";
import { ModuleActionCaps, PermLevel } from "@/lib/permissions";
import { useToast } from "@/hooks/use-toast";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import { matchesPanelSearch } from "@/lib/panelSearch";
import { useAuth } from "@/hooks/useAuth";
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncements,
  type Announcement,
  type AnnouncementAudience,
} from "@/lib/announcementApi";
import ParentMobileNoticeBoard from "@/components/modules/parent/ParentMobileNoticeBoard";
import TeacherMobileNoticeBoard from "@/components/modules/teacher/TeacherMobileNoticeBoard";
import { cn } from "@/lib/utils";

const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  all: "Everyone",
  teachers: "Teachers",
  parents: "Parents",
  class: "Class",
  section: "Section",
};

// Modal shell — same as the Student Fee Details / Add extra class modals.
const dialogShellClass = cn(
  "flex w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full sm:p-0 max-h-[94dvh] sm:max-w-[38rem]",
  "[&>button]:right-5 [&>button]:top-5 [&>button]:text-primary-foreground [&>button]:opacity-100 [&>button]:hover:text-primary-foreground",
);

const AUDIENCE_CHOICES: {
  value: AnnouncementAudience;
  label: string;
  hint: string;
  icon: typeof Globe;
}[] = [
  { value: "all", label: "Everyone", hint: "Teachers & parents", icon: Globe },
  {
    value: "teachers",
    label: "Teachers",
    hint: "Staff only",
    icon: GraduationCap,
  },
  { value: "parents", label: "Parents", hint: "Parents only", icon: Users },
];

const AUDIENCE_TONE: Record<
  string,
  { badge: string; iconWrap: string; icon: string }
> = {
  all: {
    badge: "bg-emerald-50 text-emerald-700",
    iconWrap: "bg-[#dcfce7]",
    icon: "text-[#16a34a]",
  },
  teachers: {
    badge: "bg-violet-50 text-violet-700",
    iconWrap: "bg-[#ede9fe]",
    icon: "text-[#7c3aed]",
  },
  parents: {
    badge: "bg-orange-50 text-orange-700",
    iconWrap: "bg-[#ffedd5]",
    icon: "text-[#ea580c]",
  },
  class: {
    badge: "bg-sky-50 text-sky-700",
    iconWrap: "bg-[#dbeafe]",
    icon: "text-[#2563eb]",
  },
  section: {
    badge: "bg-sky-50 text-sky-700",
    iconWrap: "bg-[#dbeafe]",
    icon: "text-[#2563eb]",
  },
};

const AnnouncementsModule = ({
  perm: _perm,
  caps,
}: {
  perm: PermLevel;
  caps: ModuleActionCaps;
}) => {
  const { user } = useAuth();
  const isParent = user?.role === "parent";
  const isTeacher = user?.role === "teacher";
  const qc = useQueryClient();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("all");
  const [search, setSearch] = useSavedFilter("announcements", "search", "");
  const [audienceFilter, setAudienceFilter] = useSavedFilter<
    "" | AnnouncementAudience
  >("announcements", "audienceFilter", "");
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Announcement | null>(null);
  const openNew = () => setOpen(true);
  const closeNew = () => {
    setOpen(false);
    setTitle("");
    setBody("");
    setAudience("all");
  };

  const { data: list = [], isLoading } = useQuery({
    queryKey: ["announcements", isParent ? "parent" : "all"],
    queryFn: () => fetchAnnouncements(),
  });

  const publishMut = useMutation({
    mutationFn: () =>
      createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        targetAudience: audience,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["announcements"] });
      toast({ title: "Announcement published" });
      closeNew();
    },
    onError: (e: Error) =>
      toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: deleteAnnouncement,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["announcements"] });
      toast({ title: "Announcement removed" });
    },
    onError: (e: Error) =>
      toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const listFiltered = useMemo(() => {
    const scoped = isParent
      ? list.filter((a) => {
          const aud = String(a.targetAudience || "all");
          return (
            aud === "all" ||
            aud === "parents" ||
            aud === "class" ||
            aud === "section"
          );
        })
      : list;
    const sorted = [...scoped].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const byAudience = audienceFilter
      ? sorted.filter((a) => a.targetAudience === audienceFilter)
      : sorted;
    if (!search.trim()) return byAudience;
    return byAudience.filter((a) =>
      matchesPanelSearch(search, a.title, a.body, a.targetAudience, a.type),
    );
  }, [list, search, isParent, audienceFilter]);

  const stats = useMemo(() => {
    const count = (aud: string) =>
      list.filter((a) => (a.targetAudience || "all") === aud).length;
    return {
      total: list.length,
      all: count("all"),
      teachers: count("teachers"),
      parents: count("parents"),
    };
  }, [list]);

  const publish = () => {
    if (!title.trim()) return;
    publishMut.mutate();
  };

  return (
    <>
      {isParent ? (
        <div className="min-h-full md:hidden">
          <ParentMobileNoticeBoard />
        </div>
      ) : null}
      {isTeacher ? (
        <div className="min-h-full md:hidden">
          <TeacherMobileNoticeBoard caps={caps} />
        </div>
      ) : null}

      <div
        className={cn(
          "px-4 sm:px-6 lg:px-8 py-6 space-y-4",
          (isParent || isTeacher) && "hidden md:block",
        )}
      >
        {/* Top bar — same as the other panel pages */}
        <div className="rounded-xl border-0 bg-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm ring-1 ring-black/[0.04]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
                <Megaphone
                  className="h-5 w-5 text-primary-foreground"
                  strokeWidth={2.25}
                />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#1a2b4b] leading-tight">
                  Announcements
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm leading-snug text-slate-500 max-w-md">
                  {caps.canCreate
                    ? "Publish notices for everyone, teachers or parents. They appear on the notice board and in the apps."
                    : "School notices and updates."}
                </p>
              </div>
            </div>
            <div className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 max-w-[14rem]">
              <p className="text-xs sm:text-sm italic leading-snug text-[#1a2b4b]/80">
                <span className="mr-1 text-primary not-italic font-serif text-base leading-none">
                  &ldquo;
                </span>
                Good communication builds a strong school.
                <span className="ml-0.5 text-primary not-italic font-serif text-base leading-none">
                  &rdquo;
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        {!isParent ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <PanelStatCard
              label="Total"
              value={stats.total}
              hint="All announcements"
              icon={Megaphone}
              iconWrapClass="bg-[#dbeafe]"
              iconClass="text-[#2563eb]"
            />
            <PanelStatCard
              label="Everyone"
              value={stats.all}
              hint="Teachers & parents"
              icon={Globe}
              iconWrapClass="bg-[#dcfce7]"
              iconClass="text-[#16a34a]"
            />
            <PanelStatCard
              label="Teachers"
              value={stats.teachers}
              hint="Staff only"
              icon={GraduationCap}
              iconWrapClass="bg-[#ede9fe]"
              iconClass="text-[#7c3aed]"
            />
            <PanelStatCard
              label="Parents"
              value={stats.parents}
              hint="Parents only"
              icon={Users}
              iconWrapClass="bg-[#ffedd5]"
              iconClass="text-[#ea580c]"
            />
          </div>
        ) : null}

        {/* Filter bar */}
        <Card className="rounded-2xl border-0 bg-white p-3 sm:p-4 shadow-sm ring-1 ring-black/[0.04]">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <PanelSearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search announcements…"
              className="md:max-w-md md:flex-1"
            />
            {!isParent ? (
              <select
                aria-label="Audience filter"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm md:w-48"
                value={audienceFilter}
                onChange={(e) =>
                  setAudienceFilter(e.target.value as "" | AnnouncementAudience)
                }
              >
                <option value="">All audiences</option>
                <option value="all">Everyone</option>
                <option value="teachers">Teachers</option>
                <option value="parents">Parents</option>
              </select>
            ) : null}
            {search || audienceFilter ? (
              <Button
                variant="ghost"
                className="h-10 gap-1.5 text-muted-foreground"
                onClick={() => {
                  setSearch("");
                  setAudienceFilter("");
                }}
              >
                <X className="h-4 w-4" /> Clear
              </Button>
            ) : null}
            {caps.canCreate ? (
              <Button className="h-10 gap-2 md:ml-auto" onClick={openNew}>
                <Plus className="h-4 w-4" /> New announcement
              </Button>
            ) : null}
          </div>
        </Card>

        {/* List */}
        <div className="space-y-3">
          {isLoading ? (
            <Card className="rounded-2xl border-0 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm ring-1 ring-black/[0.04]">
              <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-primary" />{" "}
              Loading announcements…
            </Card>
          ) : null}
          {!isLoading && listFiltered.length === 0 ? (
            <Card className="rounded-2xl border-0 bg-white px-6 py-12 text-center shadow-sm ring-1 ring-black/[0.04]">
              <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                <Megaphone className="h-6 w-6 text-primary" />
              </span>
              <p className="font-semibold text-[#1a2b4b]">
                {search || audienceFilter
                  ? "No announcements match your filters"
                  : "No announcements yet"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {caps.canCreate && !search && !audienceFilter
                  ? "Click “New announcement” to publish the first one."
                  : "Try a different search or audience."}
              </p>
            </Card>
          ) : null}
          {listFiltered.map((a) => {
            const tone = AUDIENCE_TONE[a.targetAudience] || AUDIENCE_TONE.all;
            const by = createdByLabel(
              a.createdBy as CreatedByUser | string | undefined,
            );
            return (
              <Card
                key={a._id}
                className="group rounded-2xl border-0 bg-white p-4 sm:p-5 shadow-sm ring-1 ring-black/[0.04] transition-shadow hover:shadow-md"
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                      tone.iconWrap,
                    )}
                  >
                    <Megaphone className={cn("h-5 w-5", tone.icon)} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[#1a2b4b] leading-snug">
                        {a.title}
                      </h3>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          tone.badge,
                        )}
                      >
                        {AUDIENCE_LABELS[a.targetAudience] || a.targetAudience}
                      </span>
                    </div>
                    {a.body ? (
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                        {a.body}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {new Date(a.createdAt).toLocaleString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: true,
                        })}
                      </span>
                      {by !== "—" ? (
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="h-3.5 w-3.5" /> {by}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {caps.canDelete ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0 text-red-600 hover:bg-red-50 hover:text-red-700"
                      aria-label={`Delete ${a.title}`}
                      onClick={() => setToDelete(a)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* New announcement — standard modal */}
      <Dialog
        open={open}
        onOpenChange={(o) => (o ? setOpen(true) : closeNew())}
      >
        <DialogContent className={dialogShellClass}>
          <DialogHeader className="shrink-0 space-y-1 bg-primary px-6 py-4 pr-12 text-left text-primary-foreground">
            <DialogTitle className="flex items-center gap-3 text-xl font-semibold text-primary-foreground">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/15">
                <Megaphone className="h-5 w-5" />
              </span>
              New Announcement
            </DialogTitle>
            <DialogDescription className="pl-12 text-primary-foreground/80">
              Shows on the notice board and in the teacher / parent apps.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4">
            <div className="space-y-4">
              <section className="rounded-md border bg-background p-4 space-y-3">
                <p className="text-sm font-semibold text-primary">
                  Who should see it?
                </p>
                <div
                  className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3"
                  role="radiogroup"
                  aria-label="Audience"
                >
                  {AUDIENCE_CHOICES.map((c) => {
                    const Icon = c.icon;
                    const on = audience === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setAudience(c.value)}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
                          on
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-input hover:bg-muted/40",
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-8 w-8 shrink-0 place-items-center rounded-md",
                            on
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-foreground">
                            {c.label}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {c.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-md border bg-background p-4 space-y-4">
                <p className="text-sm font-semibold text-primary">
                  Announcement
                </p>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="ann-title"
                    className="text-sm font-medium text-muted-foreground"
                  >
                    Title <span className="text-red-600">*</span>
                  </Label>
                  <Input
                    id="ann-title"
                    className="h-10"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. School closed on Friday"
                    maxLength={150}
                    autoFocus
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="ann-body"
                    className="text-sm font-medium text-muted-foreground"
                  >
                    Message
                  </Label>
                  <Textarea
                    id="ann-body"
                    rows={5}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write the announcement…"
                  />
                </div>
              </section>
            </div>
          </div>

          <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full gap-2 border-primary text-primary hover:bg-primary/5 hover:text-primary sm:w-auto"
              onClick={closeNew}
              disabled={publishMut.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-10 w-full gap-2 sm:w-auto"
              disabled={!title.trim() || publishMut.isPending}
              onClick={publish}
            >
              {publishMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {publishMut.isPending ? "Publishing…" : "Publish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete announcement?</AlertDialogTitle>
            <AlertDialogDescription>
              “{toDelete?.title}” will be removed for everyone. This can’t be
              undone.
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
    </>
  );
};

export default AnnouncementsModule;
