import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  FileBarChart2,
  MoreVertical,
  Pencil,
  Save,
  Search,
  Settings,
  UserPlus,
  Users,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Role } from "@/lib/auth";
import type { ModuleActionCaps } from "@/lib/permissions";
import {
  classDisplayName,
  fetchClasses,
  fetchSections,
  fetchSubjects,
  sectionDisplayName,
  subjectDisplayCode,
  subjectDisplayName,
  type SchoolSubject,
} from "@/lib/configApi";
import {
  fetchTeacherAssignments,
  fetchTeacherProfiles,
  syncSectionSubjectTeachers,
  updateTeacherAssignment,
} from "@/lib/timetableApi";
import { orderRosterForSubject, rosterTeachers } from "./teacherRoster";
import { systemConfigHref } from "@/lib/systemConfigMenus";
import { studentManagementHref } from "@/lib/studentManagementMenus";
import { moduleHref } from "@/lib/panelMenus";
import { cn } from "@/lib/utils";

type SectionDraft = Record<string, string>;
/** subjectId → YYYY-MM-DD attendance start (optional until save). */
type SectionFromDraft = Record<string, string>;
type StatusFilter = "all" | "assigned" | "unassigned";
type SortMode = "subject" | "status" | "teacher";

function classIdOf(entity: { class?: string | { _id: string } } | null | undefined): string {
  if (!entity?.class) return "";
  return typeof entity.class === "object" ? entity.class._id : String(entity.class);
}

function todayYmdLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Display YYYY-MM-DD as "15 Nov 2026". */
function formatAssignedFromLabel(ymd: string | null | undefined) {
  const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(m[2]) - 1];
  if (!month) return "";
  return `${Number(m[3])} ${month} ${m[1]}`;
}

function buildFromDraftFromRows(
  sectionId: string,
  subjects: SchoolSubject[],
  rows: Array<{
    section?: { _id: string };
    subject?: { _id: string };
    assignedFrom?: string | null;
  }>,
): SectionFromDraft {
  const next: SectionFromDraft = {};
  for (const sub of subjects) {
    const assigned = rows.find(
      (r) => r.section?._id === sectionId && r.subject?._id === sub._id,
    );
    if (assigned?.assignedFrom) next[sub._id] = assigned.assignedFrom;
  }
  return next;
}

type ReplaceTeacherPrompt = {
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  pickDate: boolean;
  date: string;
};

type EditFromPrompt = {
  assignmentId: string;
  subjectName: string;
  teacherName: string;
  date: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildDraftFromRows(
  sectionId: string,
  subjects: SchoolSubject[],
  rows: Array<{ section?: { _id: string }; subject?: { _id: string }; teacher?: { _id: string } }>,
): SectionDraft {
  const next: SectionDraft = {};
  for (const sub of subjects) {
    const assigned = rows.find(
      (r) => r.section?._id === sectionId && r.subject?._id === sub._id,
    );
    next[sub._id] = assigned?.teacher?._id || "";
  }
  return next;
}

const selectClass =
  "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30";

function MetricCard({
  title,
  value,
  subtitle,
  icon,
  iconBg,
  iconColor,
  progress,
  progressColor = "bg-blue-600",
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
  progress?: number;
  progressColor?: string;
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-start gap-2.5 sm:gap-3">
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl",
            iconBg,
            iconColor,
          )}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium leading-snug text-slate-500 sm:text-sm">{title}</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums tracking-tight text-slate-900 sm:text-2xl">{value}</p>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 sm:text-xs">{subtitle}</p>
        </div>
      </div>
      <div className="mt-auto h-4 pt-2.5">
        {progress != null ? (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn("h-full rounded-full transition-all", progressColor)}
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        ) : (
          <div className="h-1.5" aria-hidden />
        )}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  dirty,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  dirty?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors",
        active
          ? "border-blue-600 bg-blue-600 text-white shadow-sm"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
      )}
    >
      {children}
      {dirty ? <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500" /> : null}
    </button>
  );
}

export default function AssignmentsTab({
  sessionId,
  caps,
  search: searchProp,
  onSearchChange,
  hidePageTitle = false,
}: {
  sessionId: string;
  caps: ModuleActionCaps;
  search?: string;
  onSearchChange?: (value: string) => void;
  hidePageTitle?: boolean;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { role: roleParam } = useParams();
  const role = (roleParam || "admin") as Role;
  const canEdit = caps.canCreate || caps.canEdit;

  const [classId, setClassId] = useSavedFilter("subject-teachers", "classId", "", { perSession: true, quiet: true });
  const [sectionId, setSectionId] = useSavedFilter("subject-teachers", "sectionId", "", { perSession: true, quiet: true });
  const [internalSearch, setInternalSearch] = useState("");
  const search = searchProp ?? internalSearch;
  const setSearch = onSearchChange ?? setInternalSearch;
  const [statusFilter, setStatusFilter] = useSavedFilter<StatusFilter>("subject-teachers", "statusFilter", "all");
  const [teacherFilter, setTeacherFilter] = useSavedFilter("subject-teachers", "teacherFilter", "all");
  const [sortMode, setSortMode] = useSavedFilter<SortMode>("subject-teachers", "sortMode", "subject");
  const [draftsBySection, setDraftsBySection] = useState<Record<string, SectionDraft>>({});
  const [fromDraftsBySection, setFromDraftsBySection] = useState<Record<string, SectionFromDraft>>({});
  const [dirtySections, setDirtySections] = useState<Set<string>>(() => new Set());
  const [subjectsByClass, setSubjectsByClass] = useState<Record<string, SchoolSubject[]>>({});
  const [replacePrompt, setReplacePrompt] = useState<ReplaceTeacherPrompt | null>(null);
  const [editFromPrompt, setEditFromPrompt] = useState<EditFromPrompt | null>(null);

  const { data: classes = [] } = useQuery({
    queryKey: ["config-classes", sessionId],
    queryFn: () => fetchClasses(sessionId),
    enabled: !!sessionId,
  });

  const { data: allSections = [] } = useQuery({
    queryKey: ["config-sections-all", sessionId],
    queryFn: () => fetchSections({ sessionId }),
    enabled: !!sessionId,
  });

  const { data: classSections = [], isSuccess: sectionsLoaded } = useQuery({
    queryKey: ["config-sections", classId, sessionId],
    queryFn: () => fetchSections({ classId, sessionId }),
    enabled: !!classId,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["config-subjects", classId],
    queryFn: () => fetchSubjects(classId),
    enabled: !!classId,
  });

  const { data: teacherProfiles = [] } = useQuery({
    queryKey: ["timetable-teacher-profiles", sessionId],
    queryFn: () => fetchTeacherProfiles(sessionId),
    enabled: !!sessionId,
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["timetable-assignments", sessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId }),
    enabled: !!sessionId,
  });

  const teachers = useMemo(() => rosterTeachers(teacherProfiles), [teacherProfiles]);

  useEffect(() => {
    setDraftsBySection({});
    setFromDraftsBySection({});
    setDirtySections(new Set());
    setSubjectsByClass({});
  }, [sessionId]);

  useEffect(() => {
    if (!classId && classes.length) setClassId(classes[0]._id);
  }, [classes, classId, setClassId]);

  useEffect(() => {
    if (!classId) {
      setSectionId("");
      return;
    }
    // Wait for the list: an empty one while loading would drop the remembered section.
    if (sectionsLoaded && !classSections.some((s) => s._id === sectionId)) {
      setSectionId(classSections[0]?._id || "");
    }
  }, [classId, classSections, sectionsLoaded, sectionId, setSectionId]);

  useEffect(() => {
    if (!classId || !subjects.length) return;
    setSubjectsByClass((prev) => ({ ...prev, [classId]: subjects }));
  }, [classId, subjects]);

  useEffect(() => {
    if (!sectionId || !subjects.length) return;
    if (dirtySections.has(sectionId)) return;
    setDraftsBySection((prev) => ({
      ...prev,
      [sectionId]: buildDraftFromRows(sectionId, subjects, rows),
    }));
    setFromDraftsBySection((prev) => ({
      ...prev,
      [sectionId]: buildFromDraftFromRows(sectionId, subjects, rows),
    }));
  }, [sectionId, subjects, rows, dirtySections]);

  const draft = draftsBySection[sectionId] || {};
  const fromDraft = fromDraftsBySection[sectionId] || {};
  const dirty = dirtySections.size > 0;
  const currentDirty = dirtySections.has(sectionId);

  const assignedCount = subjects.filter((s) => draft[s._id]).length;
  const totalSubjects = subjects.length;
  const unassignedCount = Math.max(0, totalSubjects - assignedCount);
  const assignedPct = totalSubjects > 0 ? Math.round((assignedCount / totalSubjects) * 100) : 0;

  const sectionProgress = useMemo(() => {
    const map = new Map<string, { assigned: number; total: number }>();
    for (const sec of classSections) {
      const d = draftsBySection[sec._id];
      let assigned = 0;
      if (d) {
        assigned = subjects.filter((s) => d[s._id]).length;
      } else {
        assigned = subjects.filter((s) =>
          rows.some((r) => r.section?._id === sec._id && r.subject?._id === s._id && r.teacher?._id),
        ).length;
      }
      map.set(sec._id, { assigned, total: subjects.length });
    }
    return map;
  }, [classSections, draftsBySection, subjects, rows]);

  const loadByTeacher = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const sec = r.section?._id;
      const sub = r.subject?._id;
      const tid = r.teacher?._id;
      if (!sec || !sub || !tid) continue;
      if (draftsBySection[sec]) continue;
      map.set(tid, (map.get(tid) || 0) + 1);
    }
    for (const draftMap of Object.values(draftsBySection)) {
      for (const tid of Object.values(draftMap)) {
        if (!tid) continue;
        map.set(tid, (map.get(tid) || 0) + 1);
      }
    }
    return map;
  }, [rows, draftsBySection]);

  const teacherLoad = useMemo(
    () =>
      teachers
        .map((t) => ({ teacher: t, count: loadByTeacher.get(t._id) || 0 }))
        .sort((a, b) => b.count - a.count || a.teacher.name.localeCompare(b.teacher.name)),
    [teachers, loadByTeacher],
  );

  const maxTeacherLoad = useMemo(
    () => Math.max(1, ...teacherLoad.map((t) => t.count), 1),
    [teacherLoad],
  );

  const teachersWithLoad = teacherLoad.filter((t) => t.count > 0);

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = [...subjects];

    list = list.filter((s) => {
      const tid = draft[s._id] || "";
      if (statusFilter === "assigned" && !tid) return false;
      if (statusFilter === "unassigned" && tid) return false;
      if (teacherFilter !== "all" && tid !== teacherFilter) return false;
      if (!q) return true;
      const name = subjectDisplayName(s).toLowerCase();
      const code = subjectDisplayCode(s).toLowerCase();
      const teacherName = teachers.find((t) => t._id === tid)?.name?.toLowerCase() || "";
      return name.includes(q) || code.includes(q) || teacherName.includes(q);
    });

    list.sort((a, b) => {
      if (sortMode === "status") {
        const aa = draft[a._id] ? 1 : 0;
        const bb = draft[b._id] ? 1 : 0;
        if (aa !== bb) return aa - bb;
      }
      if (sortMode === "teacher") {
        const an = teachers.find((t) => t._id === draft[a._id])?.name || "";
        const bn = teachers.find((t) => t._id === draft[b._id])?.name || "";
        const cmp = an.localeCompare(bn);
        if (cmp) return cmp;
      }
      return subjectDisplayName(a).localeCompare(subjectDisplayName(b));
    });

    return list;
  }, [subjects, search, draft, teachers, statusFilter, teacherFilter, sortMode]);

  const applyTeacherChange = (subjectId: string, teacherId: string, assignedFrom?: string) => {
    if (!sectionId) return;
    setDraftsBySection((prev) => ({
      ...prev,
      [sectionId]: { ...(prev[sectionId] || {}), [subjectId]: teacherId },
    }));
    if (!teacherId) {
      setFromDraftsBySection((prev) => {
        const nextSec = { ...(prev[sectionId] || {}) };
        delete nextSec[subjectId];
        return { ...prev, [sectionId]: nextSec };
      });
    } else {
      const existingFrom = rows.find(
        (r) =>
          r.section?._id === sectionId &&
          r.subject?._id === subjectId &&
          r.teacher?._id === teacherId,
      )?.assignedFrom;
      setFromDraftsBySection((prev) => ({
        ...prev,
        [sectionId]: {
          ...(prev[sectionId] || {}),
          [subjectId]: assignedFrom || existingFrom || todayYmdLocal(),
        },
      }));
    }
    setDirtySections((prev) => new Set(prev).add(sectionId));
  };

  const setTeacher = (subjectId: string, teacherId: string, subjectName: string) => {
    if (!sectionId) return;
    const prevTeacher = draftsBySection[sectionId]?.[subjectId] || "";
    if (teacherId === prevTeacher) return;

    // Clear or first assign → silent today default (no interrupt).
    if (!teacherId || !prevTeacher) {
      applyTeacherChange(subjectId, teacherId);
      return;
    }

    // Re-selecting a teacher who already owns this subject → keep their start date.
    const existingSame = rows.find(
      (r) =>
        r.section?._id === sectionId &&
        r.subject?._id === subjectId &&
        r.teacher?._id === teacherId,
    );
    if (existingSame) {
      applyTeacherChange(subjectId, teacherId, existingSame.assignedFrom || undefined);
      return;
    }

    const teacherName = teachers.find((t) => t._id === teacherId)?.name || "this teacher";
    setReplacePrompt({
      subjectId,
      subjectName,
      teacherId,
      teacherName,
      pickDate: false,
      date: todayYmdLocal(),
    });
  };

  const resolveClassForSection = (secId: string) => {
    const sec = allSections.find((s) => s._id === secId);
    return classIdOf(sec);
  };

  const saveMut = useMutation({
    mutationFn: async (sectionIds: string[]) => {
      for (const secId of sectionIds) {
        const clsId = resolveClassForSection(secId) || classId;
        const classSubjects = subjectsByClass[clsId] || (clsId === classId ? subjects : []);
        const sectionDraft = draftsBySection[secId] || {};
        if (!clsId) throw new Error("Could not resolve class for a section.");
        const loaded = classSubjects.length ? classSubjects : await fetchSubjects(clsId);
        if (!classSubjects.length) {
          setSubjectsByClass((prev) => ({ ...prev, [clsId]: loaded }));
        }
        const fromDraftSec = fromDraftsBySection[secId] || {};
        await syncSectionSubjectTeachers({
          session: sessionId,
          class: clsId,
          section: secId,
          items: loaded.map((s) => ({
            subject: s._id,
            teacher: sectionDraft[s._id] || null,
            assignedFrom: sectionDraft[s._id] ? fromDraftSec[s._id] || todayYmdLocal() : null,
          })),
        });
      }
    },
    onSuccess: (_data, sectionIds) => {
      qc.invalidateQueries({ queryKey: ["timetable-assignments", sessionId] });
      setDirtySections((prev) => {
        const next = new Set(prev);
        for (const id of sectionIds) next.delete(id);
        return next;
      });
      toast({
        title: sectionIds.length > 1 ? "All assignments saved" : "Section assignments saved",
      });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateFromMut = useMutation({
    mutationFn: ({ id, assignedFrom }: { id: string; assignedFrom: string }) =>
      updateTeacherAssignment(id, { assignedFrom }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["timetable-assignments", sessionId] });
      setEditFromPrompt(null);
      toast({ title: "Attendance start updated" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const confirmReplaceWithToday = () => {
    if (!replacePrompt) return;
    applyTeacherChange(replacePrompt.subjectId, replacePrompt.teacherId, todayYmdLocal());
    setReplacePrompt(null);
  };

  const confirmReplaceWithDate = () => {
    if (!replacePrompt?.date) return;
    applyTeacherChange(replacePrompt.subjectId, replacePrompt.teacherId, replacePrompt.date);
    setReplacePrompt(null);
  };

  const saveEditFrom = () => {
    if (!editFromPrompt?.date) return;
    updateFromMut.mutate({ id: editFromPrompt.assignmentId, assignedFrom: editFromPrompt.date });
  };

  if (!sessionId) return null;

  const selectedClass = classes.find((c) => c._id === classId);
  const selectedSection = classSections.find((s) => s._id === sectionId);
  const dirtyCount = dirtySections.size;
  const donutR = 38;
  const donutC = 2 * Math.PI * donutR;
  const donutDash = (assignedPct / 100) * donutC;

  return (
    <div className="bg-slate-50/80 px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-100 bg-[#F0F7FF] px-5 py-4 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">Assign Subject Teachers</h2>
            <p className="mt-1 text-sm leading-snug text-slate-600 whitespace-pre-line">
              {`Assign a session teacher to each subject. Attendance starts from today when you assign someone new.
Use the row menu to change the start date if needed.`}
            </p>
          </div>
        </div>
        <p className="shrink-0 text-sm italic text-blue-600 sm:max-w-[14rem] sm:text-right">
          “Great teachers build great futures.”
        </p>
      </div>

      {/* Left half: KPI cards + filters + table | Right: workload & panels aligned to top */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,26%)] xl:items-start">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-3">
            <MetricCard
              title="Total Subjects"
              value={totalSubjects}
              subtitle={`Assigned: ${assignedCount} | Unassigned: ${unassignedCount}`}
              icon={<BookOpen className="h-5 w-5" />}
              iconBg="bg-blue-50"
              iconColor="text-blue-600"
              progress={assignedPct}
              progressColor="bg-blue-600"
            />
            <MetricCard
              title="Total Teachers"
              value={teachers.length}
              subtitle="Active Teachers"
              icon={<Users className="h-5 w-5" />}
              iconBg="bg-emerald-50"
              iconColor="text-emerald-600"
            />
            <MetricCard
              title="Assigned Subjects"
              value={assignedCount}
              subtitle={`Out of ${totalSubjects || 0}`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              iconBg="bg-violet-50"
              iconColor="text-violet-600"
            />
            <MetricCard
              title="Unassigned Subjects"
              value={unassignedCount}
              subtitle="Need Teacher Assignment"
              icon={<AlertTriangle className="h-5 w-5" />}
              iconBg="bg-amber-50"
              iconColor="text-amber-600"
            />
          </div>

          {/* Class / section bar */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-600 w-16 shrink-0">Class</span>
                  <div className="flex flex-wrap gap-2">
                    {classes.length === 0 ? (
                      <span className="text-sm text-slate-400">No classes</span>
                    ) : (
                      classes.map((c) => {
                        const classSecIds = allSections
                          .filter((s) => classIdOf(s) === c._id)
                          .map((s) => s._id);
                        return (
                          <Chip
                            key={c._id}
                            active={c._id === classId}
                            dirty={classSecIds.some((id) => dirtySections.has(id))}
                            onClick={() => {
                        if (c._id === classId) return;
                        setClassId(c._id);
                        setSectionId("");
                      }}
                          >
                            {classDisplayName(c)}
                          </Chip>
                        );
                      })
                    )}
                  </div>
                </div>
                {classId ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-600 w-16 shrink-0">Section</span>
                    <div className="flex flex-wrap gap-2">
                      {classSections.map((s) => {
                        const prog = sectionProgress.get(s._id);
                        return (
                          <Chip
                            key={s._id}
                            active={s._id === sectionId}
                            dirty={dirtySections.has(s._id)}
                            onClick={() => setSectionId(s._id)}
                          >
                            <span>{sectionDisplayName(s)}</span>
                            {prog && prog.total > 0 ? (
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                                  s._id === sectionId
                                    ? "bg-white/20 text-white"
                                    : "bg-slate-100 text-slate-500",
                                )}
                              >
                                {prog.assigned}/{prog.total}
                              </span>
                            ) : null}
                          </Chip>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              {canEdit ? (
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    variant="outline"
                    className="h-9 gap-2 border-blue-600 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                    disabled={!sectionId || !currentDirty || saveMut.isPending || totalSubjects === 0}
                    onClick={() => saveMut.mutate([sectionId])}
                  >
                    <Save className="h-4 w-4" />
                    Save Section
                  </Button>
                  <Button
                    className="h-9 gap-2 bg-blue-600 text-white hover:bg-blue-700 shadow-sm"
                    disabled={!dirty || saveMut.isPending}
                    onClick={() => saveMut.mutate([...dirtySections])}
                  >
                    <Save className="h-4 w-4" />
                    {saveMut.isPending
                      ? "Saving…"
                      : dirtyCount > 1
                        ? `Save All (${dirtyCount})`
                        : "Save All"}
                  </Button>
                </div>
              ) : null}
            </div>
          </div>

          <Card className="min-w-0 overflow-hidden rounded-xl border-slate-200/80 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-3 py-3 sm:px-5 sm:py-3.5">
              <div className="flex flex-col gap-3">
                {/* Title + badge + progress stay on their own row so they never collapse into the filters */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-[10rem]">
                    <h3 className="text-base font-semibold leading-tight text-slate-900">
                      {selectedClass ? classDisplayName(selectedClass) : "—"}
                      {selectedSection ? (
                        <span className="font-normal text-slate-500">
                          {" "}
                          · Section {sectionDisplayName(selectedSection)}
                        </span>
                      ) : null}
                    </h3>
                    <p className="mt-0.5 whitespace-nowrap text-xs text-slate-500">
                      {assignedCount} of {totalSubjects || 0} subjects assigned
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100 shrink-0">
                    <CheckCircle2 className="h-3 w-3" />
                    {assignedCount} subjects assigned
                  </span>
                  {currentDirty ? (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-100 shrink-0">
                      Unsaved
                    </span>
                  ) : null}
                  <div className="flex items-center gap-2 shrink-0 min-w-[7rem] max-w-[10rem]">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                        style={{ width: `${assignedPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-slate-700 w-8">
                      {assignedPct}%
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full min-w-[12rem] sm:w-[15rem] sm:flex-none">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="h-9 w-full rounded-full border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      placeholder="Search subject or teacher…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className={cn(selectClass, "shrink-0 rounded-full")}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  >
                    <option value="all">All Status</option>
                    <option value="assigned">Assigned</option>
                    <option value="unassigned">Unassigned</option>
                  </select>
                  <select
                    className={cn(selectClass, "shrink-0 rounded-full")}
                    value={teacherFilter}
                    onChange={(e) => setTeacherFilter(e.target.value)}
                  >
                    <option value="all">All Teachers</option>
                    {teachers.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className={cn(selectClass, "shrink-0 rounded-full")}
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                  >
                    <option value="subject">Sort By</option>
                    <option value="status">Sort By Status</option>
                    <option value="teacher">Sort By Teacher</option>
                  </select>
                  <ClearFiltersButton scope="subject-teachers" />
                </div>
              </div>
            </div>

            {!classId || !sectionId ? (
              <p className="p-10 text-center text-sm text-slate-400">Select a class and section to assign teachers.</p>
            ) : isLoading ? (
              <p className="p-10 text-center text-sm text-slate-400">Loading…</p>
            ) : filteredSubjects.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-400">
                {subjects.length === 0 ? "No subjects for this class yet." : "No subjects match your filters."}
              </p>
            ) : (
            <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[48rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-slate-500">
                    <th className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium min-w-[2.75rem]">#</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium min-w-[10rem]">Subject</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium min-w-[6rem]">Code</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium min-w-[16rem]">Teacher</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium min-w-[8.5rem]">Status</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right text-xs font-medium min-w-[4.75rem]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSubjects.map((sub, idx) => {
                    const teacherId = draft[sub._id] || "";
                    const unassigned = !teacherId;
                    const rosterOptions = orderRosterForSubject(teacherProfiles, sub);
                    const savedRow = rows.find(
                      (r) => r.section?._id === sectionId && r.subject?._id === sub._id,
                    );
                    const assignedName =
                      savedRow?.teacher?._id === teacherId
                        ? savedRow.teacher?.name
                        : rows.find((r) => r.teacher?._id === teacherId)?.teacher?.name;
                    const teacherOptions =
                      teacherId && !rosterOptions.some((t) => t._id === teacherId)
                        ? [...rosterOptions, { _id: teacherId, name: assignedName || "Current teacher" }]
                        : rosterOptions;
                    const teacher = teacherOptions.find((t) => t._id === teacherId);
                    const fromValue = fromDraft[sub._id] || savedRow?.assignedFrom || "";
                    const fromLabel = formatAssignedFromLabel(fromValue);
                    const canEditStart =
                      canEdit &&
                      !!savedRow?._id &&
                      savedRow.teacher?._id === teacherId &&
                      !currentDirty;
                    return (
                      <tr
                        key={sub._id}
                        className={cn(
                          "border-b border-slate-100 last:border-0",
                          unassigned ? "bg-amber-50/70" : "bg-white hover:bg-slate-50/60",
                        )}
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-400">{idx + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-800">
                          {subjectDisplayName(sub)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                            {subjectDisplayCode(sub) || "—"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex min-w-[14rem] items-start gap-2">
                            {teacher ? (
                              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-semibold text-white">
                                {initials(teacher.name)}
                              </span>
                            ) : (
                              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-400">
                                <Users className="h-3.5 w-3.5" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <select
                                id={`teacher-select-${sub._id}`}
                                className={cn(
                                  "h-8 w-full min-w-[11rem] rounded-md border bg-white px-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/30",
                                  unassigned
                                    ? "border-amber-200 text-slate-400"
                                    : "border-slate-200 text-slate-800",
                                )}
                                value={teacherId}
                                disabled={!canEdit}
                                onChange={(e) =>
                                  setTeacher(sub._id, e.target.value, subjectDisplayName(sub))
                                }
                              >
                                <option value="">Select Teacher…</option>
                                {teacherOptions.map((t) => (
                                  <option key={t._id} value={t._id}>
                                    {t.name}
                                  </option>
                                ))}
                              </select>
                              {!unassigned && fromLabel ? (
                                <p className="pl-0.5 text-[11px] leading-tight text-slate-500">
                                  From {fromLabel}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          {unassigned ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Unassigned
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              Assigned
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                                disabled={!canEdit}
                                aria-label="Row actions"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuItem
                                onClick={() =>
                                  document.getElementById(`teacher-select-${sub._id}`)?.focus()
                                }
                              >
                                <Pencil className="mr-2 h-3.5 w-3.5" />
                                Change teacher
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={!canEditStart}
                                onClick={() => {
                                  if (!savedRow?._id) return;
                                  setEditFromPrompt({
                                    assignmentId: savedRow._id,
                                    subjectName: subjectDisplayName(sub),
                                    teacherName: teacher?.name || savedRow.teacher?.name || "",
                                    date: fromValue || todayYmdLocal(),
                                  });
                                }}
                              >
                                <CalendarDays className="mr-2 h-3.5 w-3.5" />
                                Edit attendance start
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-4 self-start">
          {/* Teacher Workload */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Teacher Workload</h3>
            </div>
            {teachers.length === 0 ? (
              <p className="text-sm text-slate-400 py-2">
                No teachers on this session yet. Add a teacher profile first.
              </p>
            ) : (
              <ul className="space-y-3.5">
                {(teachersWithLoad.length ? teachersWithLoad : teacherLoad.slice(0, 8)).map(
                  ({ teacher, count }) => {
                    const pct = Math.round((count / maxTeacherLoad) * 100);
                    return (
                      <li key={teacher._id} className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-semibold text-white">
                          {initials(teacher.name)}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-800">{teacher.name}</p>
                              <p className="text-xs text-emerald-600 font-medium">
                                {count} subject{count === 1 ? "" : "s"} assigned
                              </p>
                            </div>
                            <button type="button" className="text-slate-300 hover:text-slate-500 p-0.5">
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold tabular-nums text-emerald-600 w-8 text-right">
                              {pct}%
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  },
                )}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600">
                <Users className="h-3.5 w-3.5" />
                {teachersWithLoad.length} Teachers assigned
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                {unassignedCount} Subjects unassigned
              </span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">Quick Actions</h3>
            <div className="space-y-2">
              <Link
                to={systemConfigHref(role, "teachers")}
                className="flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/80 px-3 py-2.5 transition-colors hover:bg-emerald-50"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                  <UserPlus className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">Add Teacher</span>
                  <span className="block text-xs text-slate-500">Register a new teacher</span>
                </span>
              </Link>
              <Link
                to={studentManagementHref(role, "subjects")}
                className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/80 px-3 py-2.5 transition-colors hover:bg-blue-50"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                  <BookOpen className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">Manage Subjects</span>
                  <span className="block text-xs text-slate-500">Add or edit subjects</span>
                </span>
              </Link>
              {/* Reports module hidden for now
              <Link
                to={moduleHref(role, "reports")}
                className="flex items-start gap-3 rounded-xl border border-violet-100 bg-violet-50/80 px-3 py-2.5 transition-colors hover:bg-violet-50"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
                  <FileBarChart2 className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">View Reports</span>
                  <span className="block text-xs text-slate-500">Teacher & subject reports</span>
                </span>
              </Link>
              */}
              <Link
                to={systemConfigHref(role, "timetable-rules")}
                className="flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50/80 px-3 py-2.5 transition-colors hover:bg-amber-50"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                  <Settings className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">Settings</span>
                  <span className="block text-xs text-slate-500">Configure academic settings</span>
                </span>
              </Link>
            </div>
          </div>

          {/* Assignment Summary */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Assignment Summary</h3>
            <div className="flex items-center gap-4">
              <div className="relative h-[5.5rem] w-[5.5rem] shrink-0">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle cx="50" cy="50" r={donutR} fill="none" stroke="#FEF3C7" strokeWidth="10" />
                  <circle
                    cx="50"
                    cy="50"
                    r={donutR}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${donutDash} ${donutC - donutDash}`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold tabular-nums text-slate-900">{assignedPct}%</span>
                </div>
              </div>
              <ul className="space-y-2 text-xs flex-1 min-w-0">
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> Assigned
                  </span>
                  <span className="font-semibold tabular-nums text-slate-800">{assignedCount}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-amber-400" /> Unassigned
                  </span>
                  <span className="font-semibold tabular-nums text-slate-800">{unassignedCount}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-slate-300" /> Total Subjects
                  </span>
                  <span className="font-semibold tabular-nums text-slate-800">{totalSubjects}</span>
                </li>
              </ul>
            </div>
            <p className="text-center text-xs text-slate-500">
              {assignedCount} of {totalSubjects || 0} subjects assigned
            </p>
          </div>
        </aside>
      </div>

      <Dialog
        open={!!replacePrompt}
        onOpenChange={(open) => {
          if (!open) setReplacePrompt(null);
        }}
      >
        <DialogContent className="sm:max-w-md" onClose={() => setReplacePrompt(null)}>
          <DialogHeader>
            <DialogTitle>Change teacher</DialogTitle>
            <DialogDescription>
              {replacePrompt
                ? `Attendance for ${replacePrompt.subjectName} will start from today for ${replacePrompt.teacherName}. Classes before that date will not count as absent.`
                : null}
            </DialogDescription>
          </DialogHeader>
          {replacePrompt?.pickDate ? (
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="replace-from-date">
                Attendance starts from
              </label>
              <input
                id="replace-from-date"
                type="date"
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                value={replacePrompt.date}
                onChange={(e) =>
                  setReplacePrompt((prev) => (prev ? { ...prev, date: e.target.value } : prev))
                }
              />
              <p className="text-xs text-slate-500">Classes before this date will not count as absent.</p>
            </div>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setReplacePrompt(null)}>
              Cancel
            </Button>
            {replacePrompt?.pickDate ? (
              <Button
                type="button"
                className="bg-blue-600 text-white hover:bg-blue-700"
                disabled={!replacePrompt.date}
                onClick={confirmReplaceWithDate}
              >
                Apply date
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setReplacePrompt((prev) =>
                      prev ? { ...prev, pickDate: true, date: todayYmdLocal() } : prev,
                    )
                  }
                >
                  Pick a date
                </Button>
                <Button
                  type="button"
                  className="bg-blue-600 text-white hover:bg-blue-700"
                  onClick={confirmReplaceWithToday}
                >
                  Use today
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editFromPrompt}
        onOpenChange={(open) => {
          if (!open) setEditFromPrompt(null);
        }}
      >
        <DialogContent className="sm:max-w-md" onClose={() => setEditFromPrompt(null)}>
          <DialogHeader>
            <DialogTitle>Edit attendance start</DialogTitle>
            <DialogDescription>
              {editFromPrompt
                ? `${editFromPrompt.teacherName} · ${editFromPrompt.subjectName}`
                : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700" htmlFor="edit-from-date">
              Attendance starts from
            </label>
            <input
              id="edit-from-date"
              type="date"
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              value={editFromPrompt?.date || ""}
              onChange={(e) =>
                setEditFromPrompt((prev) => (prev ? { ...prev, date: e.target.value } : prev))
              }
            />
            <p className="text-xs text-slate-500">Classes before this date will not count as absent.</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setEditFromPrompt(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-blue-600 text-white hover:bg-blue-700"
              disabled={!editFromPrompt?.date || updateFromMut.isPending}
              onClick={saveEditFrom}
            >
              {updateFromMut.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
