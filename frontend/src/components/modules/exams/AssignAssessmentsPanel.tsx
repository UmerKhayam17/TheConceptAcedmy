import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  BookOpen,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileStack,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SyllabusText } from "@/components/ui/syllabus-text";
import PanelStatCard from "@/components/modules/PanelStatCard";
import { cn, localYmd } from "@/lib/utils";
import { containsUrduScript } from "@/lib/urduText";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import type { ModuleActionCaps } from "@/lib/permissions";
import { ASSESSMENT_TYPE_LABELS, type AssessmentType } from "@/lib/assessmentTaxonomy";
import { systemConfigHref } from "@/lib/systemConfigMenus";
import { classTestMarksHref, classTestSeriesHref } from "@/lib/testExamsMenus";
import { useAuth } from "@/hooks/useAuth";
import {
  createAssessmentAssignment,
  deleteAssessmentAssignment,
  fetchAssessmentAssignments,
  fetchAssessmentPlan,
  fetchSessions,
  fetchTeacherTestScope,
  updateAssessmentAssignment,
  upsertAssessmentAssignmentPapers,
  type AssessmentAssignment,
  type AssessmentPlanItem,
  type AssessmentPlanPaper,
  type TeacherTestScopeAssignment,
} from "@/lib/configApi";
import {
  deleteClassTest,
  fetchAcademyClasses,
  fetchClassTests,
  fetchDisciplinesByClass,
  fetchSectionsByClass,
  fetchSubjectsByClass,
  formatClassTestSchedule,
  type AcademyClassTest,
  type AcademyClass,
  type AcademyDiscipline,
  type AcademySection,
  type AcademySubject,
} from "@/lib/studentManagementApi";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import AwardListButton from "@/components/modules/exams/AwardListButton";
import MarksReportButton from "@/components/modules/exams/MarksReportButton";
import { MarksProgressCell, SubjectNamesByMarks, sumProgress } from "@/components/modules/exams/MarksProgress";
import { matchesPanelSearch } from "@/lib/panelSearch";
import { publishClassTestResults, unpublishClassTestResults } from "@/lib/studentManagementApi";
import { setExamSubjectApproval } from "@/lib/examApi";

/** Results approval: Approved (parents can see) or Unapproved. */
function ApprovalBadge({
  approval,
}: {
  approval?: { approved: number; total: number; state: "approved" | "partial" | "unapproved" | "none" };
}) {
  const ok = approval?.state === "approved";
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold",
        ok ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-amber-100 text-amber-800 border-amber-200",
      )}
      title={ok ? "Parents can see these results" : "Parents can't see these results yet"}
    >
      {ok ? "Approved" : "Unapproved"}
    </span>
  );
}

/** Modal frame — same as the Student Fee Details / Announcement modals (navy header, white ×). */
function assessmentDialogShell(maxWidth: string) {
  return cn(
    "flex w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full sm:p-0 max-h-[94dvh]",
    maxWidth,
    "[&>button]:right-5 [&>button]:top-5 [&>button]:text-primary-foreground [&>button]:opacity-100 [&>button]:hover:text-primary-foreground",
  );
}

/** First published class-test id on an assignment (for marks report). */
function firstClassTestIdOf(a: AssessmentAssignment): string | undefined {
  for (const p of a.papers || []) {
    if (p.classTestId) return String(p.classTestId);
  }
  return undefined;
}

function idOf(ref: string | { _id: string } | undefined | null): string {
  if (!ref) return "";
  return typeof ref === "object" ? ref._id : ref;
}

function classNameOf(a: AssessmentAssignment) {
  const c = a.classId;
  return typeof c === "object" && c ? c.className || "—" : "—";
}

function sectionNameOf(a: AssessmentAssignment) {
  const s = a.sectionId;
  return typeof s === "object" && s ? s.sectionName || "" : "";
}

function disciplineNameOf(a: AssessmentAssignment) {
  const d = a.disciplineId;
  return typeof d === "object" && d ? d.name || "" : "";
}

function paperDate(p: AssessmentPlanPaper) {
  if (!p.examDate) return "";
  try {
    return localYmd(p.examDate);
  } catch {
    return "";
  }
}

function paperLabel(p: AssessmentPlanPaper) {
  const s = p.subjectId;
  if (typeof s === "object" && s && "subjectName" in s && s.subjectName) return s.subjectName;
  return "Subject";
}

function testClassName(test: AcademyClassTest) {
  const c = test.classId;
  return typeof c === "object" && c ? c.className || "—" : "—";
}

function testSubjectName(test: AcademyClassTest) {
  const s = test.subjectId;
  return typeof s === "object" && s ? s.subjectName || "—" : "—";
}

function subjectIdsForScope(
  scopeRows: TeacherTestScopeAssignment[],
  classId: string,
  sectionId?: string,
) {
  const set = new Set<string>();
  for (const row of scopeRows) {
    if (row.classId !== classId) continue;
    if (sectionId && row.sectionId !== sectionId) continue;
    set.add(row.subjectId);
  }
  return set;
}

/** "Left" groups (e.g. section "LEFT 9TH") hold students who have left; never offer them for new tests/exams. */
const isLeftGroup = (name?: string) => /\bleft\b/i.test(name || "");

function uniqueClassOptions(scopeRows: TeacherTestScopeAssignment[]) {
  const map = new Map<string, string>();
  for (const r of scopeRows) map.set(r.classId, r.className || r.classId);
  return [...map.entries()].map(([id, name]) => ({ _id: id, className: name }));
}

function sectionOptionsForClass(scopeRows: TeacherTestScopeAssignment[], classId: string) {
  const map = new Map<string, string>();
  for (const r of scopeRows) {
    if (r.classId !== classId) continue;
    map.set(r.sectionId, r.sectionName || r.sectionId);
  }
  return [...map.entries()].map(([id, name]) => ({ _id: id, sectionName: name }));
}

/**
 * Assessments → Assign
 * Pick a catalog test/exam and assign it to any number of classes/sections
 * with subject marks, dates, and syllabus.
 * Teachers are gated by Teacher Subject Assignment (class + section + subject).
 */
export default function AssignAssessmentsPanel({
  caps,
  category,
  onEnterExam,
}: {
  caps: ModuleActionCaps;
  category: "test" | "exam";
  onEnterExam?: (examId: string, subjectId?: string) => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const role = user?.role ?? "admin";
  const isTeacher = role === "teacher";
  const canManage = caps.canCreate || caps.canEdit;
  const canEnterMarks = caps.canEdit || caps.canCreate;
  const canDelete = caps.canDelete;

  const { data: sessions = [] } = useQuery({
    queryKey: ["academic-sessions"],
    queryFn: () => fetchSessions(),
  });
  const activeId = useMemo(() => sessions.find((s) => s.isActive)?._id || sessions[0]?._id || "", [sessions]);
  const filterScope = `assessments-${category}`;
  const [sessionId, setSessionId] = useSavedFilter(filterScope, "sessionId", "");
  const effectiveSessionId = sessionId || activeId;

  const branch = category;
  const [search, setSearch] = useSavedFilter(filterScope, "search", "");
  const [classFilter, setClassFilter] = useSavedFilter(filterScope, "classFilter", "");
  const [sectionFilter, setSectionFilter] = useSavedFilter(filterScope, "sectionFilter", "");
  const [statusFilter, setStatusFilter] = useSavedFilter(filterScope, "statusFilter", "");
  const [assignOpen, setAssignOpen] = useState(false);
  const [configAssignment, setConfigAssignment] = useState<AssessmentAssignment | null>(null);
  /** Other sections created together with configAssignment (step 1 with several sections). */
  const [configSiblings, setConfigSiblings] = useState<AssessmentAssignment[]>([]);
  const [subjectsAssignment, setSubjectsAssignment] = useState<AssessmentAssignment | null>(null);

  const { data: planData, isLoading: planLoading } = useQuery({
    queryKey: ["assessment-plan", effectiveSessionId],
    queryFn: () => fetchAssessmentPlan(effectiveSessionId),
    enabled: Boolean(effectiveSessionId),
  });

  const { data: assignData, isLoading } = useQuery({
    queryKey: ["assessment-assignments", effectiveSessionId, branch],
    queryFn: () => fetchAssessmentAssignments(effectiveSessionId, { category: branch }),
    enabled: Boolean(effectiveSessionId),
  });

  const { data: teacherScope } = useQuery({
    queryKey: ["teacher-test-scope", effectiveSessionId],
    queryFn: () => fetchTeacherTestScope(effectiveSessionId),
    enabled: Boolean(effectiveSessionId) && isTeacher && branch === "test",
  });
  const scopeRows = teacherScope?.assignments || [];

  const { data: classes = [] } = useQuery({
    queryKey: ["academy-classes", effectiveSessionId, "assign-filter"],
    queryFn: () => fetchAcademyClasses({ sessionId: effectiveSessionId, status: "active" }),
    enabled: Boolean(effectiveSessionId) && !isTeacher,
  });

  const filterClasses = isTeacher
    ? uniqueClassOptions(scopeRows)
    : (classes as AcademyClass[]).map((c) => ({ _id: c._id, className: c.className }));

  const { data: classSections = [] } = useQuery({
    queryKey: ["academy-sections", classFilter],
    queryFn: () => fetchSectionsByClass(classFilter, { status: "active" }),
    enabled: Boolean(classFilter) && !isTeacher,
  });

  const filterSections = isTeacher
    ? sectionOptionsForClass(scopeRows, classFilter)
    : (classSections as AcademySection[]).map((s) => ({ _id: s._id, sectionName: s.sectionName }));

  const catalogItems = (planData?.plan.items || []).filter((i) => i.category === branch);
  const assignments = assignData?.assignments || [];
  const { data: classTests = [] } = useQuery({
    queryKey: ["class-tests", classFilter, effectiveSessionId, "marks-list"],
    queryFn: () => fetchClassTests(classFilter || undefined, undefined, effectiveSessionId),
    enabled: branch === "test",
  });

  const linkedTestIds = useMemo(() => {
    const ids = new Set<string>();
    for (const a of assignments) {
      for (const p of a.papers || []) {
        if (p.classTestId) ids.add(String(p.classTestId));
      }
    }
    return ids;
  }, [assignments]);

  const otherTests = useMemo(() => {
    if (branch !== "test") return [];
    return classTests.filter((t) => {
      if (linkedTestIds.has(t._id)) return false;
      if (sectionFilter) {
        const sid = idOf(t.sectionId);
        if (sid && sid !== sectionFilter) return false;
      }
      if (statusFilter) {
        const approved = t.resultsPublished !== false;
        if (statusFilter === "approved" ? !approved : approved) return false;
      }
      return matchesPanelSearch(search, [
        t.title,
        t.seriesLabel,
        testClassName(t),
        testSubjectName(t),
        ASSESSMENT_TYPE_LABELS[t.assessmentType as AssessmentType],
      ]);
    });
  }, [branch, classTests, linkedTestIds, search, statusFilter, sectionFilter]);

  const draftCount = assignments.filter((a) => a.status === "draft").length;
  const publishedCount = assignments.filter((a) => a.status === "published").length;

  const filtered = useMemo(() => {
    const list = assignments.filter((a) => {
      if (classFilter && idOf(a.classId) !== classFilter) return false;
      if (sectionFilter) {
        // Assignments with no section apply to every section of the class.
        const sid = idOf(a.sectionId);
        if (sid && sid !== sectionFilter) return false;
      }
      if (statusFilter) {
        const approved = a.resultsApproval?.state === "approved";
        if (statusFilter === "approved" ? !approved : approved) return false;
      }
      return matchesPanelSearch(search, [
        a.name,
        classNameOf(a),
        sectionNameOf(a),
        disciplineNameOf(a),
        ASSESSMENT_TYPE_LABELS[a.assessmentType as AssessmentType],
      ]);
    });
    if (!isTeacher) return list;
    // Teachers: tests with a paper today first, then the most recent; not-yet-due ones last (soonest first).
    const today = localYmd(new Date());
    const keyOf = (a: AssessmentAssignment) => {
      const dates = (a.papers || []).map(paperDate).filter(Boolean).sort();
      const due = dates.filter((d) => d <= today);
      return due.length ? { due: true, d: due[due.length - 1] } : { due: false, d: dates[0] || "9999" };
    };
    return [...list].sort((x, y) => {
      const a = keyOf(x);
      const b = keyOf(y);
      if (a.due !== b.due) return a.due ? -1 : 1;
      return a.due ? b.d.localeCompare(a.d) : a.d.localeCompare(b.d);
    });
  }, [assignments, search, classFilter, sectionFilter, statusFilter, isTeacher]);

  const papersForTeacher = (a: AssessmentAssignment) => {
    if (!isTeacher) return a.papers || [];
    const allowed = subjectIdsForScope(scopeRows, idOf(a.classId), idOf(a.sectionId) || undefined);
    return (a.papers || []).filter((p) => allowed.has(idOf(p.subjectId)));
  };

  // Marks-entry progress over what is on screen (filters + teacher scope).
  const overall = sumProgress([
    ...filtered.flatMap((a) => papersForTeacher(a).map((p) => p.marksProgress)),
    ...otherTests.map((t) => t.marksProgress),
  ]);
  const overallPct = overall.expected ? Math.round((overall.entered / overall.expected) * 100) : null;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["assessment-assignments", effectiveSessionId] });
    qc.invalidateQueries({ queryKey: ["assessment-plan", effectiveSessionId] });
    qc.invalidateQueries({ queryKey: ["class-tests"] });
    qc.invalidateQueries({ queryKey: ["exams"] });
    qc.invalidateQueries({ queryKey: ["teacher-test-scope", effectiveSessionId] });
  };

  if (!effectiveSessionId) {
    return (
      <p className="text-sm text-muted-foreground py-8">No academic session found.</p>
    );
  }

  const catalogReady = planData?.plan.status === "ready";

  const noun = branch === "test" ? "test" : "exam";

  if (isTeacher && branch === "test" && teacherScope && scopeRows.length === 0) {
    return (
      <Card className="p-6 space-y-2">
        <p className="text-sm font-medium">No teaching assignments</p>
        <p className="text-sm text-muted-foreground">
          You are not assigned to any subject/class yet. Ask an admin to add your Teacher Subject Assignment
          in Academic Setup.
        </p>
      </Card>
    );
  }
  const HeaderIcon = branch === "test" ? ClipboardList : Award;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border-0 bg-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm ring-1 ring-black/[0.04]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <HeaderIcon className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#1a2b4b] leading-tight">
                {branch === "test" ? "Tests" : "Exams"}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm leading-snug text-slate-500 max-w-md">
                {branch === "test"
                  ? "Create and manage class tests — add marks & dates, enter marks, and print reports."
                  : "Create and manage term exams — date sheet, marks entry, and publish results."}
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 max-w-[14rem]">
            <p className="text-xs sm:text-sm italic leading-snug text-[#1a2b4b]/80">
              <span className="mr-1 text-primary not-italic font-serif text-base leading-none">
                &ldquo;
              </span>
              Education is the key to a better tomorrow.
              <span className="ml-0.5 text-primary not-italic font-serif text-base leading-none">
                &rdquo;
              </span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <PanelStatCard
          label={branch === "test" ? "Total Tests" : "Total Exams"}
          value={isLoading ? "…" : assignments.length}
          hint="This session"
          icon={branch === "test" ? ClipboardList : Award}
          iconWrapClass="bg-[#dbeafe]"
          iconClass="text-[#2563eb]"
        />
        <PanelStatCard
          label="Incomplete"
          value={isLoading ? "…" : draftCount}
          hint="Marks or dates missing"
          icon={Pencil}
          iconWrapClass="bg-[#ffedd5]"
          iconClass="text-[#ea580c]"
        />
        <PanelStatCard
          label="Live"
          value={isLoading ? "…" : publishedCount}
          hint={
            isLoading || !assignments.length
              ? undefined
              : `${Math.round((publishedCount / Math.max(assignments.length, 1)) * 100)}%`
          }
          icon={CheckCircle2}
          iconWrapClass="bg-[#d1fae5]"
          iconClass="text-[#059669]"
        />
        <PanelStatCard
          label="Catalog"
          value={isLoading ? "…" : catalogItems.length}
          hint="Available types"
          icon={FileStack}
          iconWrapClass="bg-[#ede9fe]"
          iconClass="text-[#7c3aed]"
        />
        <PanelStatCard
          label="Marks Entry"
          value={isLoading ? "…" : overallPct == null ? "—" : `${overallPct}%`}
          hint={
            isLoading || overallPct == null
              ? "No live papers yet"
              : overall.left
                ? `${overall.left} student marks left · ${overall.papersDone}/${overall.papers} subjects done`
                : "All marks entered"
          }
          icon={ListChecks}
          iconWrapClass={overall.left || overallPct == null ? "bg-[#fef3c7]" : "bg-[#d1fae5]"}
          iconClass={overall.left || overallPct == null ? "text-[#d97706]" : "text-[#059669]"}
          valueClass={overall.left || overallPct == null ? "text-[#d97706]" : "text-[#059669]"}
        />
      </div>

      {!planLoading && !catalogReady && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-5 space-y-3 shadow-sm">
          <p className="text-sm text-muted-foreground">
            No {noun}s in the catalog for this session yet.
            {isTeacher
              ? " Ask an admin to add them in Assessment Catalog first."
              : " Add them in Assessment Catalog first."}
          </p>
          {!isTeacher && (
            <Button variant="outline" size="sm" asChild>
              <Link to={systemConfigHref(role, branch === "exam" ? "exam-catalog" : "test-catalog")}>
                Open {noun} catalog
              </Link>
            </Button>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
        {/* One line on desktop (lg+); stacks into a grid on smaller screens. */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
            <div className="min-w-0 lg:flex-[1.4]">
              <Label className="mb-1 block text-xs text-slate-500">Search</Label>
              <PanelSearchBar
                value={search}
                onChange={setSearch}
                placeholder={`Search ${noun}, class…`}
                className="max-w-none w-full min-w-0"
                inputClassName="h-10"
              />
            </div>
            <div className="min-w-0 lg:flex-1">
              <Label className="mb-1 block text-xs text-slate-500">Session</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={effectiveSessionId}
                onChange={(e) => {
                  setSessionId(e.target.value);
                  setClassFilter("");
                  setSectionFilter("");
                }}
              >
                {sessions.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                    {s.isActive ? " (active)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 lg:flex-1">
              <Label className="mb-1 block text-xs text-slate-500">Class</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setSectionFilter("");
                }}
              >
                <option value="">All Classes (School + College)</option>
                {filterClasses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.className}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 lg:flex-1">
              <Label className="mb-1 block text-xs text-slate-500">Section</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-60"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                disabled={!classFilter}
              >
                <option value="">{classFilter ? "All Sections" : "Select class first"}</option>
                {filterSections.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.sectionName}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 lg:flex-1">
              <Label className="mb-1 block text-xs text-slate-500">Status</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All</option>
                <option value="approved">Approved</option>
                <option value="unapproved">Unapproved</option>
              </select>
            </div>
          </div>
          <ClearFiltersButton scope={filterScope} />
          {canManage && branch === "test" && isTeacher && (
            <Button size="sm" className="h-10 w-full shrink-0 gap-2 lg:w-auto" onClick={() => setAssignOpen(true)} disabled={!catalogReady || !scopeRows.length}>
              <Plus className="h-4 w-4" />
              Create {noun}
            </Button>
          )}
          {canManage && !(branch === "test" && isTeacher) && (
            <Button size="sm" className="h-10 w-full shrink-0 gap-2 lg:w-auto" onClick={() => setAssignOpen(true)} disabled={!catalogReady}>
              <Plus className="h-4 w-4" />
              Create {noun}
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left p-2.5 font-medium">Name</th>
                <th className="text-left p-2.5 font-medium">Type</th>
                <th className="text-left p-2.5 font-medium">Class</th>
                <th className="text-left p-2.5 font-medium hidden md:table-cell">Section</th>
                <th className="text-left p-2.5 font-medium hidden lg:table-cell">Discipline</th>
                <th className="text-left p-2.5 font-medium">Subjects</th>
                <th className="text-left p-2.5 font-medium">Marks entered</th>
                <th className="text-left p-2.5 font-medium">Status</th>
                <th className="text-right p-2.5 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                    </span>
                  </td>
                </tr>
              )}
              {!isLoading && assignments.length === 0 && otherTests.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    No {noun}s yet. Create one from the catalog, then set the date, marks, and syllabus.
                  </td>
                </tr>
              )}
              {!isLoading && (assignments.length > 0 || otherTests.length > 0) && filtered.length === 0 && otherTests.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    Nothing matches these filters.
                  </td>
                </tr>
              )}
              {filtered.map((a) => {
                const visiblePapers = papersForTeacher(a);
                return (
                <tr
                  key={a._id}
                  className="border-b last:border-0 hover:bg-muted/30 cursor-pointer"
                  onClick={() => setSubjectsAssignment(a)}
                >
                  <td className="p-2.5 font-medium text-primary">{a.name}</td>
                  <td className="p-2.5 text-muted-foreground">
                    {ASSESSMENT_TYPE_LABELS[a.assessmentType as AssessmentType] || a.assessmentType}
                  </td>
                  <td className="p-2.5">{classNameOf(a)}</td>
                  <td className="p-2.5 hidden md:table-cell">{sectionNameOf(a) || "All"}</td>
                  <td className="p-2.5 hidden lg:table-cell">{disciplineNameOf(a) || "All"}</td>
                  <td className="p-2.5 text-muted-foreground">
                    <SubjectNamesByMarks
                      items={visiblePapers.map((p, i) => ({
                        key: `${paperLabel(p)}-${i}`,
                        label: paperLabel(p),
                        progress: a.status === "published" ? p.marksProgress : null,
                      }))}
                    />
                  </td>
                  <td className="p-2.5">
                    {a.status === "published" ? (
                      <MarksProgressCell list={visiblePapers.map((p) => p.marksProgress)} single={visiblePapers.length === 1} />
                    ) : (
                      <span className="text-xs text-muted-foreground" title="Open the subjects and add total marks and a date. The test then goes live for teachers.">
                        Add marks &amp; dates to start marks entry
                      </span>
                    )}
                  </td>
                  <td className="p-2.5">
                    <ApprovalBadge approval={a.resultsApproval} />
                  </td>
                  <td
                    className="p-2.5 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex justify-end gap-0.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        title="View assessment"
                        aria-label="View assessment"
                        onClick={() => setSubjectsAssignment(a)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {canManage && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-sky-600 hover:text-sky-700"
                          title="Edit"
                          aria-label="Edit"
                          onClick={() => setConfigAssignment(a)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canManage && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-violet-600 hover:text-violet-700"
                          title="Syllabus"
                          aria-label="Syllabus"
                          onClick={() => setConfigAssignment(a)}
                        >
                          <BookOpen className="h-4 w-4" />
                        </Button>
                      )}
                      {a.status === "published" && a.category === "exam" && a.examId && (
                        <MarksReportButton
                          examId={String(a.examId)}
                          iconOnly
                          title="Print exam marks report"
                        />
                      )}
                      {a.status === "published" &&
                        a.category !== "exam" &&
                        firstClassTestIdOf(a) && (
                          <MarksReportButton
                            testId={firstClassTestIdOf(a)}
                            iconOnly
                            title="Print test marks report"
                          />
                        )}
                      {canDelete && (
                        <DeleteButton
                          sessionId={effectiveSessionId}
                          assignmentId={a._id}
                          published={a.status === "published"}
                          onDone={invalidate}
                        />
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
              {otherTests.map((t) => (
                <tr
                  key={t._id}
                  className="border-b last:border-0 hover:bg-muted/30 cursor-pointer"
                  onClick={() => {
                    if (t.seriesId && t.recurrence && t.recurrence !== "once") {
                      navigate(classTestSeriesHref(role, t.seriesId));
                    } else {
                      navigate(classTestMarksHref(role, t._id));
                    }
                  }}
                >
                  <td className="p-2.5 font-medium">{t.seriesLabel || t.title}</td>
                  <td className="p-2.5 text-muted-foreground">
                    {ASSESSMENT_TYPE_LABELS[t.assessmentType as AssessmentType] || t.assessmentType}
                  </td>
                  <td className="p-2.5">{testClassName(t)}</td>
                  <td className="p-2.5 hidden md:table-cell">—</td>
                  <td className="p-2.5 hidden lg:table-cell">
                    {typeof t.disciplineId === "object" && t.disciplineId
                      ? t.disciplineId.name
                      : "All"}
                  </td>
                  <td className="p-2.5 text-primary">
                    <SubjectNamesByMarks items={[{ key: t._id, label: testSubjectName(t), progress: t.marksProgress }]} />
                  </td>
                  <td className="p-2.5">
                    <MarksProgressCell list={[t.marksProgress]} single />
                  </td>
                  <td className="p-2.5">
                    <ApprovalBadge
                      approval={{
                        approved: t.resultsPublished === false ? 0 : 1,
                        total: 1,
                        state: t.resultsPublished === false ? "unapproved" : "approved",
                      }}
                    />
                  </td>
                  <td
                    className="p-2.5 text-right space-x-1 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-muted-foreground text-xs mr-1">
                      {formatClassTestSchedule(t)} · {t.totalMarks} marks
                    </span>
                    <MarksReportButton
                      testId={t._id}
                      iconOnly
                      title="Print test marks report"
                    />
                    <AwardListButton testId={t._id} />
                    {canDelete && (
                      <DeleteClassTestButton test={t} onDone={invalidate} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <TestSubjectsDialog
        assignment={
          subjectsAssignment
            ? assignments.find((x) => x._id === subjectsAssignment._id) || subjectsAssignment
            : null
        }
        canApprove={caps.canCreate && !isTeacher}
        onApprovalChanged={invalidate}
        subjectFilter={
          subjectsAssignment && isTeacher
            ? subjectIdsForScope(
                scopeRows,
                idOf(subjectsAssignment.classId),
                idOf(subjectsAssignment.sectionId) || undefined,
              )
            : undefined
        }
        canEnterMarks={canEnterMarks}
        onOpenChange={(open) => {
          if (!open) setSubjectsAssignment(null);
        }}
        onEnterMarks={(testId) => navigate(classTestMarksHref(role, testId))}
        onEnterExam={(examId, subjectId) => {
          setSubjectsAssignment(null);
          onEnterExam?.(examId, subjectId);
        }}
      />

      <AssignDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        sessionId={effectiveSessionId}
        catalogItems={catalogItems}
        branch={branch}
        isTeacher={isTeacher}
        scopeRows={scopeRows}
        onCreated={(a, siblings) => {
          invalidate();
          setAssignOpen(false);
          setConfigSiblings(siblings);
          setConfigAssignment(a);
        }}
      />

      <ConfigureAssignmentDialog
        open={Boolean(configAssignment)}
        onOpenChange={(o) => {
          if (!o) {
            setConfigAssignment(null);
            setConfigSiblings([]);
          }
        }}
        sessionId={effectiveSessionId}
        assignment={configAssignment}
        siblings={configSiblings}
        canManage={canManage}
        isTeacher={isTeacher}
        scopeRows={scopeRows}
        onSaved={() => {
          invalidate();
          setConfigAssignment(null);
          setConfigSiblings([]);
        }}
      />
    </div>
  );
}

/**
 * Subjects table keyboard moves: Enter / ↓ go to the same field of the next subject, ↑ goes back.
 * Enter on the last subject jumps to the first subject of the next column (marks → date → syllabus).
 * Date fields keep ↑ / ↓ for changing the date; Shift+Enter still adds a line in the syllabus.
 */
function movePaperFieldFocus(e: React.KeyboardEvent<HTMLElement>) {
  const el = e.target as HTMLInputElement | HTMLTextAreaElement;
  const col = el.dataset?.gridCol;
  const row = el.dataset?.gridRow;
  if (col === undefined || row === undefined) return;
  const isDate = el.type === "date";
  const isText = el.tagName === "TEXTAREA";
  let dir = 0;
  if (e.key === "Enter" && !e.shiftKey) dir = 1;
  else if (e.key === "ArrowDown" && !isDate) {
    if (isText && (el.selectionEnd ?? 0) < el.value.length) return;
    dir = 1;
  } else if (e.key === "ArrowUp" && !isDate) {
    if (isText && (el.selectionStart ?? 0) > 0) return;
    dir = -1;
  }
  if (!dir) return;
  e.preventDefault();
  const table = el.closest("tbody");
  if (!table) return;
  const pick = (c: number, r: number) =>
    table.querySelector<HTMLElement>(`[data-grid-col="${c}"][data-grid-row="${r}"]:not(:disabled)`);
  const r = Number(row) + dir;
  let next = pick(Number(col), r);
  if (!next && dir === 1 && e.key === "Enter") next = pick(Number(col) + 1, 0);
  if (next) {
    next.focus();
    if (next instanceof HTMLInputElement && next.type === "number") next.select();
  }
}


function DeleteButton({
  sessionId,
  assignmentId,
  published,
  onDone,
}: {
  sessionId: string;
  assignmentId: string;
  published?: boolean;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const mut = useMutation({
    mutationFn: () => deleteAssessmentAssignment(sessionId, assignmentId),
    onSuccess: () => {
      onDone();
      toast({ title: "Assignment removed" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="h-8 w-8"
      disabled={mut.isPending}
      title={published ? "Delete assessment" : "Delete draft"}
      aria-label={published ? "Delete assessment" : "Delete draft"}
      onClick={() => {
        const msg = published
          ? "Delete this published test and its papers/marks?"
          : "Delete this draft assignment?";
        if (!confirm(msg)) return;
        mut.mutate();
      }}
    >
      {mut.isPending ? (
        <Loader2 className="h-4 w-4 animate-spin text-destructive" />
      ) : (
        <Trash2 className="h-4 w-4 text-destructive" />
      )}
    </Button>
  );
}

function DeleteClassTestButton({
  test,
  onDone,
}: {
  test: AcademyClassTest;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const mut = useMutation({
    mutationFn: (deleteSeries: boolean) =>
      deleteClassTest(test._id, deleteSeries ? { deleteSeries: true } : undefined),
    onSuccess: () => {
      onDone();
      toast({ title: "Test removed" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="h-8 w-8"
      title="Delete test"
      aria-label="Delete test"
      disabled={mut.isPending}
      onClick={() => {
        const series = Boolean(test.seriesId && test.occurrenceCount && test.occurrenceCount > 1);
        const msg = series ? "Delete entire test series?" : "Delete this test and its marks?";
        if (!confirm(msg)) return;
        mut.mutate(series);
      }}
    >
      {mut.isPending ? (
        <Loader2 className="h-4 w-4 animate-spin text-destructive" />
      ) : (
        <Trash2 className="h-4 w-4 text-destructive" />
      )}
    </Button>
  );
}

function formatPaperDate(value?: string) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function TestSubjectsDialog({
  assignment,
  subjectFilter,
  canEnterMarks = false,
  canApprove = false,
  onApprovalChanged,
  onOpenChange,
  onEnterMarks,
  onEnterExam,
}: {
  assignment: AssessmentAssignment | null;
  subjectFilter?: Set<string>;
  canEnterMarks?: boolean;
  /** Admin: approve / unapprove chosen subjects. */
  canApprove?: boolean;
  onApprovalChanged?: () => void;
  onOpenChange: (open: boolean) => void;
  onEnterMarks: (testId: string) => void;
  onEnterExam: (examId: string, subjectId?: string) => void;
}) {
  const papers = (assignment?.papers || []).filter((p) =>
    subjectFilter && subjectFilter.size ? subjectFilter.has(idOf(p.subjectId)) : true,
  );
  const examId =
    assignment?.category === "exam" && assignment.examId
      ? String(assignment.examId)
      : "";
  const { toast } = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [approving, setApproving] = useState(false);
  useEffect(() => setPicked(new Set()), [assignment?._id]);
  const keyOf = (p: AssessmentPlanPaper) => idOf(p.subjectId) || String(p._id || paperLabel(p));
  const pickable = papers.filter((p) => (examId ? true : Boolean(p.classTestId)));
  const allPicked = pickable.length > 0 && pickable.every((p) => picked.has(keyOf(p)));
  const togglePick = (k: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const runApproval = async (approve: boolean) => {
    const chosen = papers.filter((p) => picked.has(keyOf(p)));
    if (!chosen.length) return;
    setApproving(true);
    const ok: string[] = [];
    const skipped: string[] = [];
    try {
      if (examId) {
        const res = await setExamSubjectApproval(examId, chosen.map((p) => idOf(p.subjectId)), approve);
        chosen.forEach((p) => {
          const sk = res.skipped.find((x) => x.subjectId === idOf(p.subjectId));
          if (sk) skipped.push(`${paperLabel(p)} (${sk.reason})`);
          else ok.push(paperLabel(p));
        });
      } else {
        for (const p of chosen) {
          if (!p.classTestId) continue;
          try {
            if (approve) await publishClassTestResults(String(p.classTestId));
            else await unpublishClassTestResults(String(p.classTestId));
            ok.push(paperLabel(p));
          } catch (e) {
            skipped.push(`${paperLabel(p)} (${e instanceof Error ? e.message.replace(/^Enter all results before approving /, "marks missing ") : "failed"})`);
          }
        }
      }
      toast({
        title: ok.length
          ? `${approve ? "Approved" : "Unapproved"}: ${ok.join(", ")}`
          : approve
            ? "Nothing approved"
            : "Nothing unapproved",
        description: skipped.length ? `Skipped: ${skipped.join("; ")}` : undefined,
        variant: ok.length ? undefined : "destructive",
      });
      setPicked(new Set());
      onApprovalChanged?.();
    } finally {
      setApproving(false);
    }
  };
  return (
    <Dialog open={Boolean(assignment)} onOpenChange={onOpenChange}>
      <DialogContent className={assessmentDialogShell("sm:max-w-[min(95vw,88rem)]")}>
        <DialogHeader className="shrink-0 space-y-1 bg-primary px-6 py-4 pr-12 text-left text-primary-foreground">
          <DialogTitle className="flex items-center gap-3 text-xl font-semibold text-primary-foreground">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/15">
              <FileStack className="h-5 w-5" />
            </span>
            <span className="min-w-0 truncate">
              {assignment?.name}
              {assignment ? ` — ${classNameOf(assignment)}` : ""}
              {assignment && sectionNameOf(assignment) ? ` · ${sectionNameOf(assignment)}` : ""}
            </span>
          </DialogTitle>
          <DialogDescription className="pl-12 text-primary-foreground/80">
            Subjects, dates and marks for this assessment.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4">
        <div className="space-y-3 rounded-md border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {assignment
              ? `${ASSESSMENT_TYPE_LABELS[assignment.assessmentType as AssessmentType] || assignment.assessmentType} — subjects in your teaching scope.`
              : ""}
          </p>
          {canEnterMarks && examId ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 shrink-0"
              onClick={() => onEnterExam(examId)}
            >
              Enter all marks
            </Button>
          ) : null}
        </div>
        {canApprove && pickable.length ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
            <span className="text-sm font-medium text-[#1a2b4b]">Selected: {picked.size}</span>
            <span className="text-xs text-muted-foreground">
              {examId
                ? "Parents see this exam when every subject is approved."
                : "Only subjects with all marks entered can be approved."}
            </span>
            <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
              <Button
                size="sm"
                className="h-8 min-w-[9rem] flex-1 gap-1.5 sm:flex-none"
                disabled={!picked.size || approving}
                onClick={() => void runApproval(true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {approving ? "Working…" : "Approve selected"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 min-w-[9rem] flex-1 border-amber-300 text-amber-800 hover:bg-amber-50 sm:flex-none"
                disabled={!picked.size || approving}
                onClick={() => void runApproval(false)}
              >
                Unapprove selected
              </Button>
            </div>
          </div>
        ) : null}
        {!papers.length ? (
          <p className="text-sm text-muted-foreground py-4">
            No subjects yet. Open syllabus to set the date, marks, and syllabus for each subject.
          </p>
        ) : (
          <div className="border rounded-md overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  {canApprove ? (
                    <th className="w-10 p-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all subjects"
                        className="h-4 w-4 accent-[#0E234E]"
                        checked={allPicked}
                        onChange={() =>
                          setPicked(allPicked ? new Set() : new Set(pickable.map((p) => keyOf(p))))
                        }
                      />
                    </th>
                  ) : null}
                  <th className="text-left p-2.5 font-medium">Subject</th>
                  <th className="text-left p-2.5 font-medium">Date</th>
                  <th className="text-left p-2.5 font-medium">Marks</th>
                  <th className="text-left p-2.5 font-medium">Marks entered</th>
                  <th className="text-left p-2.5 font-medium">Syllabus</th>
                  <th className="text-left p-2.5 font-medium">Approval</th>
                  <th className="text-right p-2.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {papers.map((p) => (
                  <tr key={p._id || paperLabel(p)} className="border-t">
                    {canApprove ? (
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${paperLabel(p)}`}
                          className="h-4 w-4 accent-[#0E234E]"
                          disabled={!pickable.includes(p)}
                          checked={picked.has(keyOf(p))}
                          onChange={() => togglePick(keyOf(p))}
                        />
                      </td>
                    ) : null}
                    <td className="p-2.5 font-medium">{paperLabel(p)}</td>
                    <td className="p-2.5 whitespace-nowrap">{formatPaperDate(p.examDate)}</td>
                    <td className="p-2.5">{p.totalMarks ?? "—"}</td>
                    <td className="p-2.5">
                      <MarksProgressCell list={[p.marksProgress]} single />
                      {p.marksProgress?.absent ? (
                        <p className="text-[11px] text-muted-foreground">{p.marksProgress.absent} marked absent</p>
                      ) : null}
                    </td>
                    <td className="p-2.5 text-muted-foreground max-w-[240px]">
                      <SyllabusText text={p.syllabus} className="block whitespace-pre-wrap" />
                    </td>
                    <td className="p-2.5">
                      <ApprovalBadge
                        approval={{ approved: p.approved ? 1 : 0, total: 1, state: p.approved ? "approved" : "unapproved" }}
                      />
                    </td>
                    <td className="p-2.5 text-right whitespace-nowrap">
                      {assignment?.category === "exam" && assignment.examId ? (
                        <div className="inline-flex items-center gap-1.5">
                          <MarksReportButton
                            examId={String(assignment.examId)}
                            subjectId={idOf(p.subjectId)}
                            reportView="subject"
                            iconOnly
                            title={`Print ${paperLabel(p)} report`}
                          />
                          <AwardListButton
                            examId={String(assignment.examId)}
                            subjectId={idOf(p.subjectId)}
                          />
                          {canEnterMarks ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-3"
                              onClick={() =>
                                onEnterExam(
                                  String(assignment.examId),
                                  idOf(p.subjectId) || undefined,
                                )
                              }
                            >
                              Enter marks
                            </Button>
                          ) : null}
                        </div>
                      ) : p.classTestId ? (
                        <div className="inline-flex items-center gap-1.5">
                          <MarksReportButton
                            testId={String(p.classTestId)}
                            reportView="subject"
                            iconOnly
                            title={`Print ${paperLabel(p)} report`}
                          />
                          <AwardListButton testId={String(p.classTestId)} />
                          {canEnterMarks ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-3"
                              onClick={() => onEnterMarks(String(p.classTestId))}
                            >
                              Enter marks
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not published</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AssignDialog({
  open,
  onOpenChange,
  sessionId,
  catalogItems,
  branch,
  isTeacher,
  scopeRows,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sessionId: string;
  catalogItems: AssessmentPlanItem[];
  branch: "test" | "exam";
  isTeacher: boolean;
  scopeRows: TeacherTestScopeAssignment[];
  /** First created assignment, plus the other sections created in the same step. */
  onCreated: (a: AssessmentAssignment, siblings: AssessmentAssignment[]) => void;
}) {
  const { toast } = useToast();
  const [planItemId, setPlanItemId] = useState("");
  const [classId, setClassId] = useState("");
  /** Every selected section gets its own test / exam (same catalog item, dates and marks). */
  const [sectionIds, setSectionIds] = useState<string[]>([]);
  const [disciplineId, setDisciplineId] = useState("");

  useEffect(() => {
    if (open) {
      setPlanItemId("");
      setClassId("");
      setSectionIds([]);
      setDisciplineId("");
    }
  }, [open, branch]);

  const { data: allClasses = [] } = useQuery({
    queryKey: ["academy-classes", sessionId],
    queryFn: () => fetchAcademyClasses({ sessionId, status: "active" }),
    enabled: open && Boolean(sessionId) && !isTeacher,
  });

  const { data: allSections = [] } = useQuery({
    queryKey: ["academy-sections", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: Boolean(classId) && !isTeacher,
  });

  const { data: disciplines = [] } = useQuery({
    queryKey: ["academy-disciplines", classId, "active"],
    queryFn: () => fetchDisciplinesByClass(classId, { status: "active" }),
    enabled: Boolean(classId),
  });

  const classes = (isTeacher ? uniqueClassOptions(scopeRows) : (allClasses as AcademyClass[])).filter(
    (c) => !isLeftGroup(c.className),
  );
  const sections = (
    isTeacher ? sectionOptionsForClass(scopeRows, classId) : (allSections as AcademySection[])
  ).filter((s) => !isLeftGroup(s.sectionName));
  const hasDisciplines = (disciplines as AcademyDiscipline[]).length > 0;

  const sectionNameById = useMemo(
    () =>
      new Map(
        sections.map((s) => [s._id, "sectionName" in s ? s.sectionName : (s as AcademySection).sectionName]),
      ),
    [sections],
  );
  const orderedSectionIds = sections.map((s) => s._id).filter((id) => sectionIds.includes(id));
  const allSectionsPicked = sections.length > 0 && orderedSectionIds.length === sections.length;
  const toggleSection = (id: string) =>
    setSectionIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const subjectHint = useMemo(() => {
    if (!isTeacher || !classId || !sectionIds.length) return "";
    const names = [
      ...new Set(
        scopeRows
          .filter((r) => r.classId === classId && sectionIds.includes(r.sectionId))
          .map((r) => r.subjectName),
      ),
    ];
    return names.length ? `Your subjects: ${names.join(", ")}` : "";
  }, [isTeacher, classId, sectionIds, scopeRows]);

  const mut = useMutation({
    mutationFn: async () => {
      const created: AssessmentAssignment[] = [];
      const failed: string[] = [];
      for (const sid of orderedSectionIds) {
        try {
          const res = await createAssessmentAssignment(sessionId, {
            planItemId,
            classId,
            sectionId: sid,
            disciplineId: disciplineId || undefined,
          });
          created.push(res.assignment);
        } catch (e) {
          failed.push(`${sectionNameById.get(sid) || "Section"}: ${(e as Error).message}`);
        }
      }
      return { created, failed };
    },
    onSuccess: ({ created, failed }) => {
      if (failed.length) {
        toast({
          title: created.length ? `Created for ${created.length} section(s); some failed` : "Could not create",
          description: failed.join(" · "),
          variant: "destructive",
        });
      }
      if (created.length) onCreated(created[0], created.slice(1));
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const canContinue = Boolean(planItemId && classId && orderedSectionIds.length);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={assessmentDialogShell("sm:max-w-[34rem]")}>
        <DialogHeader className="shrink-0 space-y-1 bg-primary px-6 py-4 pr-12 text-left text-primary-foreground">
          <DialogTitle className="flex items-center gap-3 text-xl font-semibold text-primary-foreground">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/15">
              <ClipboardList className="h-5 w-5" />
            </span>
            Create {branch === "test" ? "test" : "exam"}
          </DialogTitle>
          <DialogDescription className="pl-12 text-primary-foreground/80">
            Step 1 of 2 · pick it from the catalog and choose the class.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4">
        <section className="grid gap-3 rounded-md border bg-background p-4">
          <div className="space-y-1">
            <Label>{branch === "test" ? "Test" : "Exam"} from catalog</Label>
            <Select value={planItemId || "_"} onValueChange={(v) => setPlanItemId(v === "_" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_">Select…</SelectItem>
                {catalogItems.map((i) => (
                  <SelectItem key={i._id} value={i._id}>
                    {i.name} ({ASSESSMENT_TYPE_LABELS[i.assessmentType as AssessmentType] || i.assessmentType})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Class</Label>
            <Select
              value={classId || "_"}
              onValueChange={(v) => {
                setClassId(v === "_" ? "" : v);
                setSectionIds([]);
                setDisciplineId("");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_">Select Class</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c._id} value={c._id}>
                    {"className" in c ? c.className : (c as AcademyClass).className}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>Sections</Label>
              {sections.length > 1 && (
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={() => setSectionIds(allSectionsPicked ? [] : sections.map((s) => s._id))}
                >
                  {allSectionsPicked ? "Clear" : "Select all"}
                </button>
              )}
            </div>
            {!classId ? (
              <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                Select a class first.
              </p>
            ) : sections.length === 0 ? (
              <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                {isTeacher ? "You have no sections in this class." : "This class has no active sections."}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Sections">
                {sections.map((s) => {
                  const on = sectionIds.includes(s._id);
                  return (
                    <button
                      key={s._id}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggleSection(s._id)}
                      className={cn(
                        "inline-flex h-9 min-w-[3.5rem] items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors",
                        on
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background hover:border-primary/50 hover:bg-primary/5",
                      )}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                      {sectionNameById.get(s._id)}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">
              {orderedSectionIds.length > 1
                ? `A separate ${branch === "test" ? "test" : "exam"} is made for each of the ${orderedSectionIds.length} sections. Dates and marks are entered once for all of them.`
                : "Pick one or more sections. Teachers only see the students of their own section."}
            </p>
          </div>
          {hasDisciplines && (
            <div className="space-y-1">
              <Label>Discipline (optional)</Label>
              <Select
                value={disciplineId || "_"}
                onValueChange={(v) => setDisciplineId(v === "_" ? "" : v)}
                disabled={!classId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All disciplines" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_">All Disciplines</SelectItem>
                  {(disciplines as AcademyDiscipline[]).map((d) => (
                    <SelectItem key={d._id} value={d._id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Pick a stream for stream subjects (e.g. Biology). Leave as All for shared subjects.
              </p>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {isTeacher
              ? `Choose a catalog test and your class/sections. ${subjectHint}`
              : `Choose a catalog ${branch === "test" ? "test" : "exam"}. Date, marks, and syllabus come next. The same catalog item can be used for another class.`}
          </p>
        </section>
        </div>
        <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:space-x-0">
          <Button variant="outline" className="h-10 w-full gap-2 border-primary text-primary hover:bg-primary/5 hover:text-primary sm:w-auto" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="h-10 w-full gap-2 sm:w-auto" disabled={!canContinue || mut.isPending} onClick={() => mut.mutate()}>
            {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfigureAssignmentDialog({
  open,
  onOpenChange,
  sessionId,
  assignment,
  siblings = [],
  canManage,
  isTeacher,
  scopeRows,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sessionId: string;
  assignment: AssessmentAssignment | null;
  /** Same test created for other sections in step 1 — saved with the same subjects, dates and marks. */
  siblings?: AssessmentAssignment[];
  canManage: boolean;
  isTeacher: boolean;
  scopeRows: TeacherTestScopeAssignment[];
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const published = assignment?.status === "published";
  const classId = idOf(assignment?.classId);
  const [sectionId, setSectionId] = useState("");
  const [disciplineId, setDisciplineId] = useState("");
  const [paperRows, setPaperRows] = useState<
    Record<string, { totalMarks: string; examDate: string; syllabus: string }>
  >({});

  useEffect(() => {
    if (!assignment) return;
    setSectionId(idOf(assignment.sectionId));
    setDisciplineId(idOf(assignment.disciplineId));
    const map: Record<string, { totalMarks: string; examDate: string; syllabus: string }> = {};
    for (const p of assignment.papers || []) {
      map[idOf(p.subjectId)] = {
        totalMarks: p.totalMarks != null ? String(p.totalMarks) : "",
        examDate: paperDate(p),
        syllabus: p.syllabus || "",
      };
    }
    setPaperRows(map);
  }, [assignment]);

  const { data: allSections = [] } = useQuery({
    queryKey: ["academy-sections", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: Boolean(classId) && !isTeacher,
  });

  const { data: disciplines = [] } = useQuery({
    queryKey: ["academy-disciplines", classId, "active"],
    queryFn: () => fetchDisciplinesByClass(classId, { status: "active" }),
    enabled: Boolean(classId),
  });

  const { data: allSubjects = [] } = useQuery({
    queryKey: ["academy-subjects", classId, sectionId || "", disciplineId || ""],
    queryFn: () =>
      fetchSubjectsByClass(classId, {
        status: "active",
        sectionId: sectionId || undefined,
        disciplineId: disciplineId || undefined,
      }),
    enabled: Boolean(classId),
  });

  const sections = isTeacher
    ? sectionOptionsForClass(scopeRows, classId)
    : (allSections as AcademySection[]);
  const hasDisciplines = (disciplines as AcademyDiscipline[]).length > 0;

  const allowedSubjectIds = useMemo(() => {
    if (!isTeacher) return null;
    return subjectIdsForScope(scopeRows, classId, sectionId || undefined);
  }, [isTeacher, scopeRows, classId, sectionId]);

  const subjects = useMemo(() => {
    const list = allSubjects as AcademySubject[];
    if (!allowedSubjectIds) return list;
    return list.filter((s) => allowedSubjectIds.has(s._id));
  }, [allSubjects, allowedSubjectIds]);

  useEffect(() => {
    if (!subjects.length) return;
    setPaperRows((prev) => {
      const next = { ...prev };
      for (const s of subjects) {
        if (!next[s._id]) next[s._id] = { totalMarks: "", examDate: "", syllabus: "" };
      }
      return next;
    });
  }, [subjects]);

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!assignment) return;
      if (!published) {
        const sectionChanged = sectionId !== idOf(assignment.sectionId);
        const disciplineChanged = disciplineId !== idOf(assignment.disciplineId);
        if (sectionChanged || disciplineChanged) {
          if (isTeacher && !sectionId) throw new Error("Section is required");
          await updateAssessmentAssignment(sessionId, assignment._id, {
            ...(sectionChanged ? { sectionId: sectionId || null } : {}),
            ...(disciplineChanged && !isTeacher
              ? { disciplineId: disciplineId || null }
              : {}),
          });
        }
      }
      const papers = subjects.map((s) => {
        const row = paperRows[s._id] || { totalMarks: "", examDate: "", syllabus: "" };
        return {
          subjectId: s._id,
          totalMarks: row.totalMarks,
          examDate: row.examDate,
          syllabus: row.syllabus,
        };
      });
      const res = await upsertAssessmentAssignmentPapers(sessionId, assignment._id, papers);
      // Other sections: same papers, limited to the subjects that section actually has.
      const siblingErrors: string[] = [];
      for (const sib of siblings) {
        const sibSection = idOf(sib.sectionId);
        try {
          const sibSubjects = (await fetchSubjectsByClass(classId, {
            status: "active",
            sectionId: sibSection || undefined,
            disciplineId: disciplineId || undefined,
          })) as AcademySubject[];
          const have = new Set(sibSubjects.map((x) => x._id));
          const sibPapers = papers.filter((x) => have.has(x.subjectId));
          if (disciplineId !== idOf(sib.disciplineId) && !isTeacher) {
            await updateAssessmentAssignment(sessionId, sib._id, { disciplineId: disciplineId || null });
          }
          await upsertAssessmentAssignmentPapers(sessionId, sib._id, sibPapers);
        } catch (e) {
          siblingErrors.push(`${sectionNameOf(sib) || "Section"}: ${(e as Error).message}`);
        }
      }
      if (siblingErrors.length) throw new Error(`Saved for ${sectionNameOf(assignment) || "this section"}, but: ${siblingErrors.join(" · ")}`);
      return res;
    },
    onSuccess: (res) => {
      const wentLive = !published && res?.assignment?.status === "published";
      const count = siblings.length + 1;
      toast({
        title: count > 1 ? `Saved for ${count} sections` : "Saved",
        description: wentLive
          ? "Marks and dates saved — teachers can now enter marks."
          : "Syllabus, marks, and dates updated.",
      });
      onSaved();
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  if (!assignment) return null;

  const canEditPapers = canManage;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={assessmentDialogShell("sm:max-w-3xl")}>
        <DialogHeader className="shrink-0 space-y-1 bg-primary px-6 py-4 pr-12 text-left text-primary-foreground">
          <DialogTitle className="flex items-center gap-3 text-xl font-semibold text-primary-foreground">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/15">
              <CalendarRange className="h-5 w-5" />
            </span>
            <span className="min-w-0 truncate">
              {assignment.name} — {classNameOf(assignment)}
              {siblings.length
                ? ` · ${[assignment, ...siblings].map(sectionNameOf).filter(Boolean).join(", ")}`
                : sectionNameOf(assignment)
                  ? ` · ${sectionNameOf(assignment)}`
                  : ""}
            </span>
          </DialogTitle>
          <DialogDescription className="pl-12 text-primary-foreground/80">
            {published
              ? "Fill missed subjects or update dates and syllabus, then save."
              : "Step 2 of 2 · set the date, marks and syllabus for each subject."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4">
        <div className="grid gap-4 rounded-md border bg-background p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Section</Label>
              <Select
                value={sectionId || "_"}
                onValueChange={(v) => setSectionId(v === "_" ? "" : v)}
                disabled={published || !canManage || isTeacher}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Section" />
                </SelectTrigger>
                <SelectContent>
                  {!sectionId && <SelectItem value="_">Select section</SelectItem>}
                  {sections.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {"sectionName" in s ? s.sectionName : (s as AcademySection).sectionName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {hasDisciplines && (
              <div className="space-y-1">
                <Label>Discipline</Label>
                <Select
                  value={disciplineId || "_"}
                  onValueChange={(v) => setDisciplineId(v === "_" ? "" : v)}
                  disabled={published || !canManage || isTeacher}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All disciplines" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_">All Disciplines</SelectItem>
                    {(disciplines as AcademyDiscipline[]).map((d) => (
                      <SelectItem key={d._id} value={d._id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {siblings.length > 0 && (
            <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">
              The dates, marks and syllabus you enter here are also saved for{" "}
              <strong>{siblings.map(sectionNameOf).filter(Boolean).join(", ")}</strong>.
            </p>
          )}

          {!subjects.length ? (
            <p className="text-sm text-muted-foreground">
              {isTeacher
                ? "No subjects assigned to you for this class/section."
                : disciplineId
                  ? "No subjects for this section/discipline combination."
                  : "No subjects on this class yet."}
            </p>
          ) : (
            <div className="border rounded-md overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/50 text-left">
                    <th className="p-2 font-medium">Subject</th>
                    <th className="p-2 font-medium w-28">Total marks</th>
                    <th className="p-2 font-medium w-36">Test date</th>
                    <th className="p-2 font-medium">Syllabus</th>
                  </tr>
                </thead>
                <tbody onKeyDown={movePaperFieldFocus}>
                  {subjects.map((s, rowIdx) => {
                    const row = paperRows[s._id] || { totalMarks: "", examDate: "", syllabus: "" };
                    return (
                      <tr key={s._id} className="border-t">
                        <td className="p-2 font-medium whitespace-nowrap">{s.subjectName}</td>
                        <td className="p-2">
                          <Input
                            type="number"
                            min={1}
                            className="h-8"
                            data-grid-col={0}
                            data-grid-row={rowIdx}
                            value={row.totalMarks}
                            disabled={!canEditPapers}
                            onChange={(e) =>
                              setPaperRows((prev) => ({
                                ...prev,
                                [s._id]: { ...row, totalMarks: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="p-2">
                          <Input
                            type="date"
                            className="h-8"
                            data-grid-col={1}
                            data-grid-row={rowIdx}
                            value={row.examDate}
                            disabled={!canEditPapers}
                            onChange={(e) =>
                              setPaperRows((prev) => ({
                                ...prev,
                                [s._id]: { ...row, examDate: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="p-2">
                          <Textarea
                            className={cn(
                              "min-h-[2.5rem] text-sm",
                              containsUrduScript(row.syllabus) && "font-urdu text-right"
                            )}
                            dir={containsUrduScript(row.syllabus) ? "rtl" : "auto"}
                            lang={containsUrduScript(row.syllabus) ? "ur" : undefined}
                            rows={1}
                            data-grid-col={2}
                            data-grid-row={rowIdx}
                            value={row.syllabus}
                            disabled={!canEditPapers}
                            placeholder="Syllabus / chapters"
                            onChange={(e) =>
                              setPaperRows((prev) => ({
                                ...prev,
                                [s._id]: { ...row, syllabus: e.target.value },
                              }))
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {isTeacher
              ? "Only your assigned subjects are shown. Leave blank to skip. Filled rows need both marks and date."
              : published
                ? "Add missed subjects anytime. Filled rows need both marks and date. Saving creates live tests for new subjects."
                : "Leave a subject blank to skip. Filled rows need both marks and date."}
          </p>
        </div>
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:space-x-0">
          <Button variant="outline" className="h-10 w-full gap-2 border-primary text-primary hover:bg-primary/5 hover:text-primary sm:w-auto" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {canEditPapers && (
            <Button className="h-10 w-full gap-2 sm:w-auto" onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
              {saveMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {published ? "Save changes" : "Save syllabus"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
