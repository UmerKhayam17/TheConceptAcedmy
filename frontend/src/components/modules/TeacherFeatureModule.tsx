import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, GraduationCap, Layers, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import FilterToolbar from "@/components/modules/FilterToolbar";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import type { ModuleActionCaps, ModuleKey } from "@/lib/permissions";
import { MODULES } from "@/lib/permissions";
import { fetchTeacherAssignments, type TeacherAssignment } from "@/lib/timetableApi";
import { isAllSessions } from "@/lib/configApi";
import TeacherMobileClasses from "@/components/modules/teacher/TeacherMobileClasses";
import { ClassReportButton } from "@/components/modules/exams/ClassSubjectReport";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";

const COPY: Partial<Record<ModuleKey, { title: string; body: string }>> = {
  homework: {
    title: "Homework / Assignments",
    body: "Create, edit, and delete homework for your assigned classes and subjects.",
  },
  "study-materials": {
    title: "Study Materials",
    body: "Upload and manage study materials for your classes.",
  },
  "lesson-plans": {
    title: "Lesson Plans",
    body: "Create and view lesson plans for your teaching schedule.",
  },
  "student-progress": {
    title: "Student Progress",
    body: "View progress reports for students in your assigned classes.",
  },
  behaviour: {
    title: "Behaviour / Discipline",
    body: "Add behaviour notes and disciplinary remarks for your students.",
  },
  "parent-meetings": {
    title: "Parent Meetings",
    body: "Schedule and manage parent–teacher meeting records.",
  },
  "online-classes": {
    title: "Online Classes",
    body: "Create and manage online class sessions (optional).",
  },
  library: {
    title: "Library",
    body: "View books issued to you from the school library.",
  },
  "school-calendar": {
    title: "School Calendar",
    body: "View school events and the academic calendar.",
  },
  notifications: {
    title: "Notifications",
    body: "View your in-app notifications.",
  },
  leave: {
    title: "Leave Management",
    body: "Apply for leave and track approval status.",
  },
  "staff-attendance": {
    title: "Staff Attendance",
    body: "View and mark your attendance (manual time in / out and AI check-in).",
  },
};

function refId(ref: { _id: string } | string | undefined | null) {
  if (!ref) return "";
  return typeof ref === "object" ? ref._id : String(ref);
}

function refName(ref: { _id: string; name?: string } | string | undefined | null) {
  if (!ref) return "—";
  if (typeof ref === "object") return ref.name || "—";
  return String(ref);
}

function refCode(ref: { _id: string; name?: string; code?: string } | string | undefined | null) {
  if (!ref || typeof ref !== "object") return "";
  return ref.code || "";
}

type ClassRow = {
  key: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjects: { subjectId: string; subjectName: string; subjectCode: string }[];
};

type SubjectRow = {
  key: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  placements: { className: string; sectionName: string; classId?: string; sectionId?: string; subjectId?: string }[];
};

function groupByClass(assignments: TeacherAssignment[]): ClassRow[] {
  const map = new Map<string, ClassRow>();
  for (const a of assignments) {
    const classId = refId(a.class);
    const sectionId = refId(a.section);
    const key = `${classId}:${sectionId}`;
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        classId,
        className: refName(a.class),
        sectionId,
        sectionName: refName(a.section),
        subjects: [],
      };
      map.set(key, row);
    }
    const subjectId = refId(a.subject);
    if (subjectId && !row.subjects.some((s) => s.subjectId === subjectId)) {
      row.subjects.push({
        subjectId,
        subjectName: refName(a.subject),
        subjectCode: refCode(a.subject),
      });
    }
  }
  return [...map.values()].sort((a, b) =>
    `${a.className} ${a.sectionName}`.localeCompare(`${b.className} ${b.sectionName}`),
  );
}

function groupBySubject(assignments: TeacherAssignment[], { byName = true }: { byName?: boolean } = {}): SubjectRow[] {
  const map = new Map<string, SubjectRow>();
  for (const a of assignments) {
    const subjectId = refId(a.subject);
    if (!subjectId) continue;
    // Each class has its own subject record (9th Chemistry ≠ 11th Chemistry): show one card per
    // subject name, and keep each class's own subject id for its report.
    const nameKey = byName ? refName(a.subject).trim().toLowerCase() || subjectId : subjectId;
    let row = map.get(nameKey);
    if (!row) {
      row = {
        key: nameKey,
        subjectId,
        subjectName: refName(a.subject),
        subjectCode: refCode(a.subject),
        placements: [],
      };
      map.set(nameKey, row);
    } else if (row.subjectCode && row.subjectCode !== refCode(a.subject)) {
      row.subjectCode = ""; // merged classes use different codes — don't show just one of them
    }
    const className = refName(a.class);
    const sectionName = refName(a.section);
    const placeKey = `${className}|${sectionName}`;
    if (!row.placements.some((p) => `${p.className}|${p.sectionName}` === placeKey)) {
      row.placements.push({ className, sectionName, classId: refId(a.class), sectionId: refId(a.section), subjectId });
    }
  }
  return [...map.values()].sort((a, b) => a.subjectName.localeCompare(b.subjectName));
}

function useMyAssignments() {
  const { sessionId, apiSessionId, hasScope } = usePanelSession();
  const needsConcreteSession = !apiSessionId || isAllSessions(sessionId);

  const query = useQuery({
    queryKey: ["my-teacher-assignments", apiSessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId: apiSessionId! }),
    enabled: Boolean(apiSessionId) && !isAllSessions(sessionId),
  });

  return { ...query, needsConcreteSession, hasScope, sessionId };
}

function MyClassesPanel() {
  const { data: assignments = [], isLoading, isError, error, needsConcreteSession, hasScope } =
    useMyAssignments();
  const rows = useMemo(() => groupByClass(assignments), [assignments]);
  const phone = usePhoneLayout();

  if (!hasScope || needsConcreteSession) {
    return (
      <EmptyState message="Select an academic session in the header to see your assigned classes." />
    );
  }
  if (isLoading) return <EmptyState message="Loading your classes…" />;
  if (isError) {
    return (
      <EmptyState
        message={(error as Error)?.message || "Could not load your class assignments."}
        tone="error"
      />
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState message="No classes assigned yet. Ask admin to assign you subjects in Academic Setup → Assign Subject Teachers." />
    );
  }

  if (phone) return <TeacherMobileClasses rows={rows} />;

  return <MyClassesDesktop rows={rows} />;
}

/** Desktop My Classes: standard page header, filter bar, then the class cards. */
function MyClassesDesktop({ rows }: { rows: ClassRow[] }) {
  const [search, setSearch] = useSavedFilter("my-classes", "search", "");
  const [classFilter, setClassFilter] = useSavedFilter("my-classes", "classFilter", "");
  const [subjectFilter, setSubjectFilter] = useSavedFilter("my-classes", "subjectFilter", "");
  const classOptions = useMemo(() => [...new Set(rows.map((r) => r.className))].sort(), [rows]);
  const subjectOptions = useMemo(
    () => [...new Set(rows.flatMap((r) => r.subjects.map((s) => s.subjectName)))].sort(),
    [rows],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!classFilter || r.className === classFilter) &&
        (!subjectFilter || r.subjects.some((s) => s.subjectName === subjectFilter)) &&
        (!q || [r.className, r.sectionName, ...r.subjects.map((s) => s.subjectName)].some((v) => String(v || "").toLowerCase().includes(q))),
    );
  }, [rows, search, classFilter, subjectFilter]);
  const subjectCount = new Set(rows.flatMap((r) => r.subjects.map((s) => s.subjectId))).size;
  const selectCls = "h-10 rounded-md border border-input bg-background px-3 text-sm sm:w-48";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-0 bg-white px-4 py-3 shadow-sm ring-1 ring-black/[0.04] sm:px-5 sm:py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <GraduationCap className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-tight tracking-tight text-[#1a2b4b] sm:text-xl">My Classes</h2>
              <p className="mt-0.5 max-w-md text-xs leading-snug text-slate-500 sm:text-sm">
                {rows.length} class{rows.length === 1 ? "" : "es"} / section{rows.length === 1 ? "" : "s"} and {subjectCount} subject
                {subjectCount === 1 ? "" : "s"} assigned to you this session. Open a class report for any subject you teach.
              </p>
            </div>
          </div>
          <div className="max-w-[14rem] shrink-0 rounded-lg bg-primary/10 px-3 py-2">
            <p className="text-xs italic leading-snug text-[#1a2b4b]/80 sm:text-sm">
              <span className="mr-1 font-serif text-base not-italic leading-none text-primary">&ldquo;</span>
              Education is the key to a better tomorrow.
              <span className="ml-0.5 font-serif text-base not-italic leading-none text-primary">&rdquo;</span>
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border-0 bg-white px-4 py-3 shadow-sm ring-1 ring-black/[0.04]">
        <FilterToolbar>
          <div className="relative w-full min-w-0 sm:max-w-sm sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search class, section or subject…" className="h-10 pl-9" />
          </div>
          <select aria-label="Filter by class" className={selectCls} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="">All classes</option>
            {classOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Filter by subject" className={selectCls} value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="">All subjects</option>
            {subjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {search || classFilter || subjectFilter ? (
            <Button type="button" variant="ghost" className="h-10" onClick={() => { setSearch(""); setClassFilter(""); setSubjectFilter(""); }}>
              Clear
            </Button>
          ) : null}
          <span className="text-sm text-muted-foreground sm:ml-auto">
            Showing {shown.length} of {rows.length}
          </span>
        </FilterToolbar>
      </div>

      {shown.length === 0 ? (
        <EmptyState message="No class matches these filters." />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((row) => (
          <Card key={row.key} className="p-4 space-y-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                <GraduationCap className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900 truncate">{row.className}</h3>
                <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Layers className="h-3.5 w-3.5" />
                  Section {row.sectionName}
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1.5">
                Subjects you teach ({row.subjects.length})
              </p>
              <ul className="space-y-1">
                {row.subjects.map((s) => (
                  <li
                    key={s.subjectId}
                    className="text-sm rounded-md border bg-muted/30 px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium truncate">{s.subjectName}</span>
                    <ClassReportButton
                      classId={row.classId}
                      sectionId={row.sectionId || undefined}
                      subjectId={s.subjectId}
                      label={`${s.subjectName} - ${row.className} ${row.sectionName || ""}`}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function MySubjectsPanel() {
  const phone = usePhoneLayout();
  const { data: assignments = [], isLoading, isError, error, needsConcreteSession, hasScope } =
    useMyAssignments();
  // Phone keeps its original grouping (one row per subject record); desktop merges same names.
  const rows = useMemo(() => groupBySubject(assignments, { byName: !phone }), [assignments, phone]);

  if (!hasScope || needsConcreteSession) {
    return (
      <EmptyState message="Select an academic session in the header to see your assigned subjects." />
    );
  }
  if (isLoading) return <EmptyState message="Loading your subjects…" />;
  if (isError) {
    return (
      <EmptyState
        message={(error as Error)?.message || "Could not load your subject assignments."}
        tone="error"
      />
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState message="No subjects assigned yet. Ask admin to assign you subjects in Academic Setup → Assign Subject Teachers." />
    );
  }

  if (phone) return <MySubjectsPhoneTable rows={rows} />;
  return <MySubjectsView rows={rows} />;
}

/** Phone view: unchanged original layout. */
function MySubjectsPhoneTable({ rows }: { rows: SubjectRow[] }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div data-phone-hide>
          <h2 className="font-display text-lg font-semibold text-primary">My Subjects</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Subjects you teach, with the classes and sections for each.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          {rows.length} subject{rows.length === 1 ? "" : "s"}
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b">
              <tr>
                <th className="text-left p-3 font-medium">Subject</th>
                <th className="text-left p-3 font-medium">Code</th>
                <th className="text-left p-3 font-medium">Taught in</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="p-3 font-medium">
                    <span className="inline-flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-blue-600 shrink-0" />
                      {row.subjectName}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-xs text-muted-foreground">
                    {row.subjectCode || "—"}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {row.placements.map((p) => (
                        <span
                          key={`${p.className}-${p.sectionName}`}
                          className="inline-flex items-center rounded-full border bg-background px-2.5 py-0.5 text-xs"
                        >
                          {p.className}
                          {p.sectionName !== "—" ? ` · ${p.sectionName}` : ""}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/** My Subjects: standard page header, filter bar, then one card per subject with its classes. */
function MySubjectsView({ rows }: { rows: SubjectRow[] }) {
  const [search, setSearch] = useSavedFilter("my-subjects", "search", "");
  const [classFilter, setClassFilter] = useSavedFilter("my-subjects", "classFilter", "");
  const classOptions = useMemo(
    () => [...new Set(rows.flatMap((r) => r.placements.map((p) => p.className)))].sort(),
    [rows],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!classFilter || r.placements.some((p) => p.className === classFilter)) &&
        (!q ||
          [r.subjectName, r.subjectCode, ...r.placements.flatMap((p) => [p.className, p.sectionName])].some((v) =>
            String(v || "").toLowerCase().includes(q),
          )),
    );
  }, [rows, search, classFilter]);
  const placementCount = rows.reduce((n, r) => n + r.placements.length, 0);
  const tones = ["bg-blue-50 text-blue-700", "bg-emerald-50 text-emerald-700", "bg-violet-50 text-violet-700", "bg-amber-50 text-amber-700", "bg-rose-50 text-rose-700"];

  return (
    <div className="space-y-4">
      <div data-phone-hide className="rounded-xl border-0 bg-white px-4 py-3 shadow-sm ring-1 ring-black/[0.04] sm:px-5 sm:py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <BookOpen className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-tight tracking-tight text-[#1a2b4b] sm:text-xl">My Subjects</h2>
              <p className="mt-0.5 max-w-md text-xs leading-snug text-slate-500 sm:text-sm">
                {rows.length} subject{rows.length === 1 ? "" : "s"} taught in {placementCount} class
                {placementCount === 1 ? "" : "es"} / section{placementCount === 1 ? "" : "s"} this session. Open any class report from here.
              </p>
            </div>
          </div>
          <div className="max-w-[14rem] shrink-0 rounded-lg bg-primary/10 px-3 py-2">
            <p className="text-xs italic leading-snug text-[#1a2b4b]/80 sm:text-sm">
              <span className="mr-1 font-serif text-base not-italic leading-none text-primary">&ldquo;</span>
              Education is the key to a better tomorrow.
              <span className="ml-0.5 font-serif text-base not-italic leading-none text-primary">&rdquo;</span>
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border-0 bg-white px-4 py-3 shadow-sm ring-1 ring-black/[0.04]">
        <FilterToolbar>
          <div className="relative w-full min-w-0 sm:max-w-sm sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subject, code or class…" className="h-10 pl-9" />
          </div>
          <select
            aria-label="Filter by class"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:w-48"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="">All classes</option>
            {classOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {search || classFilter ? (
            <Button type="button" variant="ghost" className="h-10" onClick={() => { setSearch(""); setClassFilter(""); }}>
              Clear
            </Button>
          ) : null}
          <span className="text-sm text-muted-foreground sm:ml-auto">
            Showing {shown.length} of {rows.length}
          </span>
        </FilterToolbar>
      </div>

      {shown.length === 0 ? <EmptyState message="No subject matches these filters." /> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((row, i) => {
          const places = classFilter ? row.placements.filter((p) => p.className === classFilter) : row.placements;
          return (
            <Card key={row.key} className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", tones[i % tones.length])}>
                  <BookOpen className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold text-slate-900">{row.subjectName}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {row.subjectCode ? <span className="font-mono text-xs">{row.subjectCode} · </span> : null}
                    {places.length} class{places.length === 1 ? "" : "es"} / section{places.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Taught in</p>
                <ul className="space-y-1">
                  {places.map((p) => (
                    <li key={`${p.className}-${p.sectionName}`} className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-sm">
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium">
                        <GraduationCap className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        {p.className}
                        {p.sectionName && p.sectionName !== "—" ? <span className="text-muted-foreground">· Section {p.sectionName}</span> : null}
                      </span>
                      {p.classId ? (
                        <ClassReportButton
                          classId={p.classId}
                          sectionId={p.sectionId || undefined}
                          subjectId={p.subjectId || row.subjectId}
                          label={`${row.subjectName} - ${p.className} ${p.sectionName || ""}`}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function EmptyState({
  message,
  tone = "muted",
}: {
  message: string;
  tone?: "muted" | "error";
}) {
  return (
    <Card className="p-8 text-center">
      <p className={tone === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {message}
      </p>
    </Card>
  );
}

function ComingSoonCard({
  moduleKey,
  caps,
}: {
  moduleKey: ModuleKey;
  caps: ModuleActionCaps;
}) {
  const mod = MODULES.find((m) => m.key === moduleKey);
  const copy = COPY[moduleKey] || {
    title: mod?.label || "Module",
    body: mod?.desc || "This module is available based on your permissions.",
  };

  return (
    <Card className="p-6 space-y-3 max-w-2xl">
      <h2 className="text-xl font-semibold text-primary">{copy.title} — Coming soon</h2>
      <p className="text-sm text-muted-foreground">{copy.body}</p>
      <p className="text-xs text-muted-foreground">
        Access:{" "}
        {[
          caps.canView && "View",
          caps.canCreate && "Create",
          caps.canEdit && "Edit",
          caps.canDelete && "Delete",
        ]
          .filter(Boolean)
          .join(", ") || "None"}
      </p>
    </Card>
  );
}

/** Teacher portal pages — My Classes / My Subjects load live assignment data. */
export default function TeacherFeatureModule({
  moduleKey,
  caps,
}: {
  moduleKey: ModuleKey;
  caps: ModuleActionCaps;
}) {
  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6">
      {moduleKey === "my-classes" ? (
        <MyClassesPanel />
      ) : moduleKey === "my-subjects" ? (
        <MySubjectsPanel />
      ) : (
        <ComingSoonCard moduleKey={moduleKey} caps={caps} />
      )}
    </div>
  );
}
