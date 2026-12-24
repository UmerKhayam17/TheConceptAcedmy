// import ClassSubjectReportBox from "@/components/modules/exams/ClassSubjectReport"; // hidden for now
import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Eye,
  FileBadge,
  FileText,
  Loader2,
  Search,
  Trophy,
  Users,
} from "lucide-react";
import ToppersDialog from "@/components/modules/exams/ToppersDialog";
import { printToppers, type ToppersTarget } from "@/lib/toppersPrint";
import { useToast } from "@/hooks/use-toast";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";
import { fetchTeacherAssignments } from "@/lib/timetableApi";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import type { ModuleActionCaps } from "@/lib/permissions";
import { fetchSessions } from "@/lib/configApi";
import ClassProgramSelect from "@/components/modules/ClassProgramSelect";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import FilterToolbar, { FilterToolbarActions } from "@/components/modules/FilterToolbar";
import PanelStatCard from "@/components/modules/PanelStatCard";
import {
  reportCardExamHref,
  reportCardTestHref,
} from "@/lib/testExamsMenus";
import {
  assessmentTypeLabel,
  fetchAcademyClasses,
  fetchClassTestEntry,
  fetchClassTests,
  fetchSectionsByClass,
  type AcademyClassTest,
  type ClassTestEntryRow,
} from "@/lib/studentManagementApi";
import {
  fetchExamResults,
  fetchExams,
  type Exam,
} from "@/lib/examApi";
import { matchesPanelSearch } from "@/lib/panelSearch";
import { cn } from "@/lib/utils";
import { dateSheetDateRangeParts, formatDateSheetDate } from "./dateSheetBatch";

type ReportKind = "all" | "test" | "exam";

const filterSelectClass =
  "h-10 rounded-md border border-input bg-background px-3 text-sm w-[10rem] shrink-0";

function idOf(ref: string | { _id: string } | undefined | null): string {
  if (!ref) return "";
  return typeof ref === "object" ? String(ref._id) : String(ref);
}

function testSubjectName(test: AcademyClassTest) {
  const s = test.subjectId;
  return typeof s === "object" && s ? s.subjectName || s.subjectCode || "—" : "—";
}

function testSectionId(test: AcademyClassTest) {
  return idOf(test.sectionId);
}

function testClassName(test: AcademyClassTest) {
  const c = test.classId;
  return typeof c === "object" && c ? c.className || "—" : "—";
}

function testSectionName(test: AcademyClassTest) {
  const s = test.sectionId;
  return typeof s === "object" && s && "sectionName" in s
    ? String((s as { sectionName?: string }).sectionName || "—")
    : "—";
}

const tableHeadClass = "p-3 font-medium text-slate-600 text-left";
const tableCellClass = "p-3 border-t border-slate-100";

function normalizeTestLabel(value: string | undefined | null) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[#.]/g, " ")
    .replace(/\s+/g, " ");
}

/** Same batch key as backend — groups peer subjects (Test No. 1 Chemistry + Biology). */
function testBatchKey(test: AcademyClassTest) {
  const title = normalizeTestLabel(test.title);
  const series = normalizeTestLabel(test.seriesLabel);
  const numbered =
    title.match(/\btest\s*(?:no|number)?\s*(\d+)\b/) ||
    series.match(/\btest\s*(?:no|number)?\s*(\d+)\b/);
  if (numbered) return `test-no-${numbered[1]}`;
  if (series && test.occurrenceIndex != null) {
    return `${series}::occ-${test.occurrenceIndex}`;
  }
  return title || series || test._id;
}

function testBatchGroupKey(test: AcademyClassTest) {
  return [
    idOf(test.classId),
    idOf(test.sectionId) || "all",
    idOf(test.disciplineId) || "all",
    testBatchKey(test),
  ].join("|");
}

type PublishedTestRow = {
  test: AcademyClassTest;
  studentCount: number;
  entry: { students?: ClassTestEntryRow[] };
};

type PublishedTestBatch = {
  key: string;
  primaryTest: AcademyClassTest;
  tests: AcademyClassTest[];
  subjectNames: string[];
  studentCount: number;
  /** Earliest exam date among peer subjects. */
  dateFrom: string | undefined;
  /** Latest exam date among peer subjects. */
  dateTo: string | undefined;
};

function formatBatchDateRangeLabel(dateFrom?: string, dateTo?: string) {
  const parts = dateSheetDateRangeParts(dateFrom, dateTo);
  if (!parts) return "—";
  return parts.to ? `${parts.from} – ${parts.to}` : parts.from;
}

function BatchDateRangeCell({
  dateFrom,
  dateTo,
}: {
  dateFrom?: string;
  dateTo?: string;
}) {
  const parts = dateSheetDateRangeParts(dateFrom, dateTo);
  if (!parts) return <>{"—"}</>;
  if (!parts.to) return <>{parts.from}</>;
  return (
    <span className="inline-flex flex-col leading-snug">
      <span>{parts.from}</span>
      <span>{parts.to}</span>
    </span>
  );
}

function classNameOfExam(exam: Exam) {
  const c = exam.academyClass;
  return typeof c === "object" && c ? c.className || "—" : "—";
}

export default function ReportCardPanel({ caps: _caps }: { caps: ModuleActionCaps }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const role = user?.role;
  const isParent = user?.role === "parent";
  const phone = usePhoneLayout();

  const { data: sessions = [] } = useQuery({
    queryKey: ["academic-sessions"],
    queryFn: () => fetchSessions(),
  });
  const activeSessionId = useMemo(
    () => sessions.find((s) => s.isActive)?._id || sessions[0]?._id || "",
    [sessions]
  );

  const [kind, setKind] = useSavedFilter<ReportKind>("report-cards", "kind", "all");
  const [classId, setClassId] = useSavedFilter("report-cards", "classId", "");
  const [sectionId, setSectionId] = useSavedFilter("report-cards", "sectionId", "");
  const [search, setSearch] = useSavedFilter("report-cards", "search", "");

  const effectiveSessionId = activeSessionId;
  const showTests = kind === "all" || kind === "test";
  const showExams = kind === "all" || kind === "exam";

  const { data: classes = [] } = useQuery({
    queryKey: ["academy-classes", effectiveSessionId, "report-card"],
    queryFn: () => fetchAcademyClasses({ sessionId: effectiveSessionId, status: "active" }),
    enabled: Boolean(effectiveSessionId) && !isParent,
  });

  const { data: sections = [] } = useQuery({
    queryKey: ["academy-sections", classId, "report-card"],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: Boolean(classId) && !isParent,
  });

  /** Published class tests with recorded marks (session-wide by default). */
  const publishedTestsQ = useQuery({
    queryKey: ["report-card-published-tests", classId || "all", sectionId || "all", effectiveSessionId],
    queryFn: async () => {
      let tests = await fetchClassTests(classId || undefined, undefined, effectiveSessionId);
      if (classId) {
        tests = tests.filter((t) => idOf(t.classId) === classId);
      }
      if (sectionId) {
        tests = tests.filter((t) => !testSectionId(t) || testSectionId(t) === sectionId);
      }
      const rows = await Promise.all(
        tests.map(async (test) => {
          try {
            const entry = await fetchClassTestEntry(test._id);
            const withMarks = (entry.students || []).filter((row) => row.assessment);
            if (!withMarks.length) return null;
            return { test, studentCount: withMarks.length, entry };
          } catch {
            return null;
          }
        })
      );
      return rows
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .sort(
          (a, b) =>
            new Date(b.test.examDate || 0).getTime() - new Date(a.test.examDate || 0).getTime()
        );
    },
    enabled: showTests && Boolean(effectiveSessionId) && !isParent,
  });

  /** Term exams with at least one published result (all classes by default). */
  const publishedExamsQ = useQuery({
    queryKey: [
      "report-card-published-exams",
      classId || "all",
      effectiveSessionId,
      classes.map((c) => c._id).join(","),
    ],
    queryFn: async () => {
      let exams = await fetchExams(classId || undefined);
      if (classId) {
        exams = exams.filter((e) => idOf(e.academyClass) === classId);
      } else if (classes.length) {
        const classIds = new Set(classes.map((c) => String(c._id)));
        exams = exams.filter((e) => classIds.has(idOf(e.academyClass)));
      }
      const rows = await Promise.all(
        exams.map(async (exam) => {
          try {
            const results = await fetchExamResults(exam._id);
            // Admin and teacher see result cards before they are published, too.
            const all = results || [];
            if (!all.length) return null;
            return { exam, results: all, studentCount: all.length };
          } catch {
            return null;
          }
        })
      );
      return rows
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .sort(
          (a, b) =>
            new Date(b.exam.startDate || 0).getTime() - new Date(a.exam.startDate || 0).getTime()
        );
    },
    enabled: showExams && Boolean(effectiveSessionId) && !isParent,
  });

  /** Group peer subject tests into one list row (e.g. Test 1 · Chemistry, Biology). */
  const publishedTestBatches = useMemo((): PublishedTestBatch[] => {
    const rows = (publishedTestsQ.data || []) as PublishedTestRow[];
    const map = new Map<string, PublishedTestRow[]>();
    rows.forEach((row) => {
      const key = testBatchGroupKey(row.test);
      const list = map.get(key) || [];
      list.push(row);
      map.set(key, list);
    });
    return [...map.entries()]
      .map(([key, group]) => {
        const sorted = [...group].sort((a, b) =>
          testSubjectName(a.test).localeCompare(testSubjectName(b.test))
        );
        const byDate = [...group].sort(
          (a, b) =>
            new Date(a.test.examDate || 0).getTime() - new Date(b.test.examDate || 0).getTime()
        );
        const primary = byDate[0]?.test || sorted[0].test;
        const lastByDate = byDate[byDate.length - 1]?.test || primary;
        const studentIds = new Set<string>();
        group.forEach((g) => {
          (g.entry?.students || []).forEach((s) => {
            if (s.assessment) studentIds.add(String(s.student._id));
          });
        });
        return {
          key,
          primaryTest: primary,
          tests: sorted.map((g) => g.test),
          subjectNames: sorted.map((g) => testSubjectName(g.test)).filter((n) => n && n !== "—"),
          studentCount: studentIds.size || Math.max(...group.map((g) => g.studentCount), 0),
          dateFrom: primary.examDate,
          dateTo: lastByDate.examDate,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.dateFrom || 0).getTime() - new Date(a.dateFrom || 0).getTime()
      );
  }, [publishedTestsQ.data]);

  const filteredTestBatches = useMemo(() => {
    if (!search.trim()) return publishedTestBatches;
    return publishedTestBatches.filter((batch) => {
      const test = batch.primaryTest;
      return matchesPanelSearch(search, [
        test.title,
        test.occurrenceIndex != null ? `Test ${test.occurrenceIndex}` : "",
        testClassName(test),
        testSectionName(test),
        assessmentTypeLabel(test.assessmentType) || test.assessmentType,
        batch.subjectNames.join(" "),
        formatBatchDateRangeLabel(batch.dateFrom, batch.dateTo),
      ]);
    });
  }, [publishedTestBatches, search]);

  const filteredExams = useMemo(() => {
    let list = publishedExamsQ.data || [];
    // Section filter: an exam covers the whole class, so keep only that section's students.
    if (sectionId) {
      list = list
        .map((row) => {
          const results = row.results.filter((r) => idOf(r.academyStudent?.sectionId) === sectionId);
          return { ...row, results, studentCount: results.length };
        })
        .filter((row) => row.studentCount > 0);
    }
    if (!search.trim()) return list;
    return list.filter(({ exam }) =>
      matchesPanelSearch(search, [
        exam.title,
        classNameOfExam(exam),
        exam.type,
        exam.sessionLabel,
      ])
    );
  }, [publishedExamsQ.data, search, sectionId]);

  const listLoading =
    (showTests && publishedTestsQ.isLoading) || (showExams && publishedExamsQ.isLoading);

  /** One list for tests and exams. Exams are split per section (like tests), newest first. */
  const combinedRows = useMemo(() => {
    type Row = {
      key: string;
      kind: "test" | "exam";
      title: string;
      subtitle: string;
      className: string;
      sectionName: string;
      typeLabel: string;
      subjects: string;
      dateFrom?: string;
      dateTo?: string;
      students: number;
      href: string;
      /** For the toppers list: class-test id / exam id, and the row's section. */
      targetId: string;
      sectionId: string;
    };
    const rows: Row[] = [];
    if (showTests) {
      filteredTestBatches.forEach((batch) => {
        const test = batch.primaryTest;
        rows.push({
          key: `t:${batch.key}`,
          kind: "test",
          title: test.occurrenceIndex != null ? `Test ${test.occurrenceIndex}` : test.title,
          subtitle: test.occurrenceIndex != null ? test.title || "" : "",
          className: testClassName(test),
          sectionName: testSectionName(test),
          typeLabel: assessmentTypeLabel(test.assessmentType) || test.assessmentType || "—",
          subjects: batch.subjectNames.join(", ") || testSubjectName(test),
          dateFrom: batch.dateFrom,
          dateTo: batch.dateTo,
          students: batch.studentCount,
          href: role ? reportCardTestHref(role, test._id) : "#",
          targetId: test._id,
          sectionId: testSectionId(test),
        });
      });
    }
    if (showExams) {
      filteredExams.forEach(({ exam, results }) => {
        const subjects = new Set<string>();
        const bySection = new Map<string, { name: string; count: number }>();
        results.forEach((r) => {
          (r.subjectMarks || []).forEach((m) => {
            const sub = m.subject as unknown as { subjectName?: string } | string | undefined;
            if (sub && typeof sub === "object" && sub.subjectName) subjects.add(sub.subjectName);
          });
          const sec = r.academyStudent?.sectionId;
          const secId = sec ? idOf(sec as string | { _id: string }) : "";
          const secName = sec && typeof sec === "object" ? sec.sectionName || "—" : "—";
          const cur = bySection.get(secId) || { name: secName, count: 0 };
          cur.count += 1;
          bySection.set(secId, cur);
        });
        const subjectList = [...subjects].sort((x, y) => x.localeCompare(y)).join(", ");
        [...bySection.entries()]
          .sort((x, y) => x[1].name.localeCompare(y[1].name))
          .forEach(([secId, sec]) => {
            rows.push({
              key: `e:${exam._id}:${secId || "none"}`,
              kind: "exam",
              title: exam.title,
              subtitle: exam.sessionLabel || "",
              className: classNameOfExam(exam),
              sectionName: sec.name,
              typeLabel: exam.type || "—",
              subjects: subjectList,
              dateFrom: exam.startDate,
              dateTo: exam.endDate,
              students: sec.count,
              href: role ? reportCardExamHref(role, exam._id, secId || undefined) : "#",
              targetId: exam._id,
              sectionId: secId,
            });
          });
      });
    }
    return rows.sort(
      (x, y) => new Date(y.dateFrom || 0).getTime() - new Date(x.dateFrom || 0).getTime(),
    );
  }, [showTests, showExams, filteredTestBatches, filteredExams, role]);

  // ---- Toppers list: "Class toppers" button (pick a test/exam of the class) or a row's 🏆 ----
  type ToppersRow = (typeof combinedRows)[number];
  const [toppersFor, setToppersFor] = useState<null | { mode: "class" } | { mode: "row"; row: ToppersRow }>(null);
  const [toppersBusy, setToppersBusy] = useState(false);
  /** One entry per test round / exam of the chosen class (rows are per section). */
  const classToppersChoices = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>();
    combinedRows.forEach((r) => {
      const k = `${r.kind}|${r.title}|${r.subtitle}|${r.typeLabel}`;
      if (seen.has(k)) return;
      const label = [r.title, r.kind === "test" ? r.subtitle || r.typeLabel : r.typeLabel]
        .filter(Boolean)
        .join(" · ")
        .replace(/\s*[—–]\s*/g, " · ");
      seen.set(k, { value: `${r.kind}:${r.targetId}`, label: `${label} (${r.kind === "test" ? "Class test" : "Term exam"})` });
    });
    return [...seen.values()];
  }, [combinedRows]);
  const selectedClassName = classes.find((c) => String(c._id) === classId)?.className || "";
  const printToppersFrom = async (
    positions: string,
    format: "pdf" | "excel",
    opts: { sectionId?: string; choice?: string },
  ) => {
    let target: ToppersTarget | null = null;
    let sectionName = "";
    if (toppersFor?.mode === "row") {
      const r = toppersFor.row;
      target = { kind: r.kind, id: r.targetId, title: `${r.title} ${r.className}` };
      sectionName = r.sectionName;
    } else if (opts.choice) {
      const [k, tid] = opts.choice.split(":");
      const label = classToppersChoices.find((c) => c.value === opts.choice)?.label || "";
      target = { kind: k === "exam" ? "exam" : "test", id: tid, title: `${label.split(" (")[0]} ${selectedClassName}` };
    }
    if (!target) return;
    setToppersBusy(true);
    try {
      const where = await printToppers(target, { positions, format, sectionId: opts.sectionId, sectionName });
      if (where) toast({ title: "Toppers list saved", description: `Saved to ${where}.` });
      setToppersFor(null);
    } catch (err) {
      toast({
        title: "Toppers list not available",
        description: err instanceof Error ? err.message : "Could not make the toppers list",
        variant: "destructive",
      });
    } finally {
      setToppersBusy(false);
    }
  };

  const visibleTestCount = filteredTestBatches.length;
  const visibleExamCount = filteredExams.length;
  // The summary line follows every filter (class, section, type and search).
  const publishedTestCount = visibleTestCount;
  const publishedExamCount = visibleExamCount;
  const listRefreshing =
    !listLoading &&
    ((showTests && publishedTestsQ.isFetching) || (showExams && publishedExamsQ.isFetching));
  const reportStudentsReady = useMemo(() => {
    const testStudentsCount = publishedTestBatches.reduce((sum, b) => sum + b.studentCount, 0);
    const examStudentsCount = (publishedExamsQ.data || []).reduce(
      (sum, r) => sum + (r.studentCount || 0),
      0
    );
    return testStudentsCount + examStudentsCount;
  }, [publishedTestBatches, publishedExamsQ.data]);

  if (phone && role === "teacher") {
    return (
      <TeacherPhoneReportList
        batches={publishedTestBatches}
        exams={publishedExamsQ.data || []}
        testRows={(publishedTestsQ.data || []) as PublishedTestRow[]}
        loading={listLoading}
        sessionId={effectiveSessionId}
        onOpen={(k, id) => navigate(k === "test" ? reportCardTestHref("teacher", id) : reportCardExamHref("teacher", id))}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-0 bg-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm ring-1 ring-black/[0.04]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <FileBadge className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#1a2b4b] leading-tight">
                Report Card
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm leading-snug text-slate-500 max-w-md">
                All published tests and exams are listed by default. Pick one to print report cards.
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

      {isParent ? (
        <Card className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-muted-foreground shadow-sm">
          Report cards for parents are available from your child&apos;s results once the academy
          publishes them.
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <PanelStatCard
              label="Tests with results"
              value={listLoading && showTests ? "…" : publishedTestCount}
              hint={classId ? "Selected class" : "All classes"}
              icon={ClipboardList}
              iconWrapClass="bg-[#dbeafe]"
              iconClass="text-[#2563eb]"
            />
            <PanelStatCard
              label="Exams with results"
              value={listLoading && showExams ? "…" : publishedExamCount}
              hint={classId ? "Selected class" : "All classes"}
              icon={Award}
              iconWrapClass="bg-[#ede9fe]"
              iconClass="text-[#7c3aed]"
            />
            <PanelStatCard
              label="Ready to Print"
              value={listLoading ? "…" : publishedTestCount + publishedExamCount}
              hint="Assessments with results"
              icon={CheckCircle2}
              iconWrapClass="bg-[#d1fae5]"
              iconClass="text-[#059669]"
            />
            <PanelStatCard
              label="Student Cards"
              value={listLoading ? "…" : reportStudentsReady}
              hint="Across listed assessments"
              icon={Users}
              iconWrapClass="bg-[#ffedd5]"
              iconClass="text-[#ea580c]"
            />
          </div>

          {/* Subject Class Report box — hidden for now; restore by uncommenting this line and the import.
          <ClassSubjectReportBox /> */}

          <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
            <FilterToolbar>
              <PanelSearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search test, exam, class…"
                className="min-w-[12rem] flex-1 max-w-md"
              />
              <select
                className={filterSelectClass}
                value={kind}
                onChange={(e) => setKind(e.target.value as ReportKind)}
                aria-label="Type filter"
              >
                <option value="all">All Types</option>
                <option value="test">Class Tests</option>
                <option value="exam">Term Exams</option>
              </select>
              <ClassProgramSelect
                className="w-[16.5rem] shrink-0"
                label={false}
                value={classId}
                onChange={(v) => {
              setClassId(v);
              setSectionId("");
            }}
                classes={classes}
                allowAll
                selectClassName="rounded-md border-input h-10"
              />
              <select
                className={filterSelectClass}
                value={sectionId}
                disabled={!classId || sections.length === 0}
                onChange={(e) => setSectionId(e.target.value)}
                aria-label="Section filter"
              >
                <option value="">All Sections</option>
                {sections.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.sectionName}
                  </option>
                ))}
              </select>
              <ClearFiltersButton scope="report-cards" />
              <FilterToolbarActions>
                <Button
                  className="h-10 gap-1.5 shrink-0"
                  disabled={!classId || classToppersChoices.length === 0}
                  title={classId ? "Toppers of the whole class (all sections)" : "Pick a class first"}
                  onClick={() => setToppersFor({ mode: "class" })}
                >
                  <Trophy className="h-4 w-4" />
                  Class toppers
                </Button>
              </FilterToolbarActions>
            </FilterToolbar>
          </div>

          <ToppersDialog
            open={Boolean(toppersFor)}
            onOpenChange={(o) => {
              if (!o) setToppersFor(null);
            }}
            title={
              toppersFor?.mode === "row"
                ? `${toppersFor.row.title} · ${toppersFor.row.className}`
                : selectedClassName
                  ? `${selectedClassName} · all sections`
                  : undefined
            }
            busy={toppersBusy}
            choices={toppersFor?.mode === "class" ? classToppersChoices : undefined}
            section={
              toppersFor?.mode === "row" && toppersFor.row.sectionId
                ? { id: toppersFor.row.sectionId, name: toppersFor.row.sectionName }
                : undefined
            }
            onPrint={(positions, format, opts) => void printToppersFrom(positions, format, opts)}
          />

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#1a2b4b]">
                  {kind === "all"
                    ? "Tests & exams with results"
                    : kind === "test"
                      ? "Class tests with results"
                      : "Term exams with results"}
                </p>
                <p className="text-xs text-slate-500">
                  {listLoading
                    ? "Loading published assessments…"
                    : listRefreshing
                      ? "Updating for the selected filters…"
                    : `${showTests ? `${publishedTestCount} test${publishedTestCount === 1 ? "" : "s"}` : ""}${showTests && showExams ? " · " : ""
                    }${showExams ? `${publishedExamCount} exam${publishedExamCount === 1 ? "" : "s"}` : ""}${classId ? (sectionId ? " for selected section" : " for selected class") : " across all classes"
                    }. Open one to view and print report cards.`}
                </p>
              </div>
              {listLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </div>

            {showTests && !listLoading && visibleTestCount === 0 && kind === "test" && (
              <p className="p-6 text-sm text-muted-foreground">
                {search.trim()
                  ? "No class tests match your search."
                  : `No class tests with recorded marks${classId ? " for this class" : ""}${sectionId ? " / section" : ""
                  }.`}
              </p>
            )}

            {showExams && !listLoading && visibleExamCount === 0 && kind === "exam" && (
              <p className="p-6 text-sm text-muted-foreground">
                {search.trim()
                  ? "No term exams match your search."
                  : `No term exams with published results${classId ? " for this class" : ""}.`}
              </p>
            )}

            {kind === "all" &&
              !listLoading &&
              visibleTestCount === 0 &&
              visibleExamCount === 0 && (
                <p className="p-6 text-sm text-muted-foreground">
                  {search.trim()
                    ? "No published tests or exams match your search."
                    : `No published tests or exams with results yet${classId ? " for this class" : ""
                    }.`}
                </p>
              )}

            {combinedRows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[960px] lg:min-w-0">
                  <thead className="sticky top-0 z-[1]">
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className={tableHeadClass}>Test / Exam</th>
                      <th className={tableHeadClass}>Category</th>
                      <th className={tableHeadClass}>Class</th>
                      <th className={tableHeadClass}>Section</th>
                      <th className={tableHeadClass}>Type</th>
                      <th className={tableHeadClass}>Subjects</th>
                      <th className={tableHeadClass}>Date</th>
                      <th className={tableHeadClass}>Students</th>
                      <th className={cn(tableHeadClass, "text-right")}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {combinedRows.map((row) => (
                      <tr
                        key={row.key}
                        className="hover:bg-slate-50/80 cursor-pointer"
                        onClick={() => {
                          if (row.href !== "#") navigate(row.href);
                        }}
                      >
                        <td className={tableCellClass}>
                          <p className="font-semibold text-[#1a2b4b] lg:whitespace-normal whitespace-nowrap">{row.title}</p>
                          {row.subtitle ? (
                            <p className="text-xs text-slate-500 truncate max-w-[16rem] lg:max-w-[11rem]">{row.subtitle}</p>
                          ) : null}
                        </td>
                        <td className={cn(tableCellClass, "whitespace-nowrap")}>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold whitespace-nowrap",
                              row.kind === "test"
                                ? "border-sky-300 bg-sky-100 text-sky-800"
                                : "border-violet-300 bg-violet-100 text-violet-800",
                            )}
                          >
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full",
                                row.kind === "test" ? "bg-sky-500" : "bg-violet-500",
                              )}
                              aria-hidden
                            />
                            {row.kind === "test" ? "Class Test" : "Term Exam"}
                          </span>
                        </td>
                        <td className={cn(tableCellClass, "whitespace-nowrap lg:whitespace-normal font-medium")}>{row.className}</td>
                        <td className={cn(tableCellClass, "whitespace-nowrap text-muted-foreground")}>
                          {row.sectionName}
                        </td>
                        <td className={cn(tableCellClass, "whitespace-nowrap lg:whitespace-normal text-muted-foreground")}>
                          {row.typeLabel}
                        </td>
                        <td className={cn(tableCellClass, "max-w-[14rem]")}>
                          <span className="line-clamp-2">{row.subjects || "—"}</span>
                        </td>
                        <td className={cn(tableCellClass, "whitespace-nowrap text-muted-foreground")}>
                          <BatchDateRangeCell dateFrom={row.dateFrom} dateTo={row.dateTo} />
                        </td>
                        <td className={tableCellClass}>
                          <Badge variant="secondary" className="text-[10px]">
                            {row.students} student{row.students === 1 ? "" : "s"}
                          </Badge>
                        </td>
                        <td className={cn(tableCellClass, "text-right whitespace-nowrap")} onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-amber-500 hover:bg-amber-50 hover:text-amber-600"
                            aria-label={`Toppers list: ${row.title} ${row.className} ${row.sectionName}`}
                            title="Toppers list"
                            onClick={() => setToppersFor({ mode: "row", row })}
                          >
                            <Trophy className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-primary"
                            aria-label={`View report cards: ${row.title} ${row.className} ${row.sectionName}`}
                            title="View"
                            asChild
                          >
                            <Link to={row.href}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}


/** Teacher phone: published tests / exams as app-style cards → tap to open the students' report cards. */
type ClassScore = { avg: number; passed: number; low: number; absent: number; count: number };

/** Class performance from per-student percentages (pass = 40% or more). */
function scoreOf(pcts: (number | null)[]): ClassScore {
  const present = pcts.filter((v): v is number => v != null);
  const absent = pcts.length - present.length;
  // Same as the report card page: absent students count as 0% in the class average.
  const avg = pcts.length ? Math.round((present.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : 0;
  const passed = present.filter((v) => v >= 40).length;
  return { avg, passed, low: present.length - passed, absent, count: pcts.length };
}

function TeacherPhoneReportList({
  batches,
  exams,
  testRows,
  loading,
  sessionId,
  onOpen,
}: {
  batches: PublishedTestBatch[];
  exams: { exam: Exam; studentCount: number; results?: { percentage?: number; subjectMarks?: { isAbsent?: boolean }[] }[] }[];
  testRows: PublishedTestRow[];
  loading: boolean;
  sessionId: string;
  onOpen: (kind: "test" | "exam", id: string) => void;
}) {
  const [kind, setKind] = useState<"all" | "test" | "exam">("all");
  const [classKey, setClassKey] = useState("all");
  const [search, setSearch] = useState("");
  const { data: mine = [] } = useQuery({
    queryKey: ["my-teacher-assignments", sessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId }),
    enabled: Boolean(sessionId),
    staleTime: 60_000,
  });
  const nameOf = (r: unknown) => (r && typeof r === "object" ? String((r as { name?: string }).name || "") : "");
  const myClassIds = useMemo(() => new Set(mine.map((a) => idOf(a.class as never))), [mine]);
  const mySections = useMemo(() => new Set(mine.map((a) => `${idOf(a.class as never)}:${idOf(a.section as never)}`)), [mine]);
  const chips = useMemo(() => {
    const m = new Map<string, string>();
    mine.forEach((a) => m.set(idOf(a.class as never), nameOf(a.class)));
    return [...m.entries()].sort((x, y) => x[1].localeCompare(y[1]));
  }, [mine]);

  type Item = {
    key: string;
    kind: "test" | "exam";
    id: string;
    title: string;
    sub: string;
    typeLabel: string;
    classId: string;
    classLine: string;
    subjects: string[];
    date: string;
    sortDate: number;
    students: number;
    score: ClassScore | null;
  };
  /** Per-student % for a class test (null = absent). */
  const pctByTest = useMemo(() => {
    const m = new Map<string, (number | null)[]>();
    testRows.forEach((r) => {
      const total = Number(r.test.totalMarks) || 0;
      const list: (number | null)[] = [];
      (r.entry?.students || []).forEach((row) => {
        const a = row.assessment as { obtainedMarks?: number; isAbsent?: boolean; remarks?: string } | null;
        if (!a) return;
        if (a.isAbsent) list.push(null);
        else list.push(total ? (Number(a.obtainedMarks) / total) * 100 : 0);
      });
      m.set(r.test._id, list);
    });
    return m;
  }, [testRows]);
  const items = useMemo(() => {
    const out: Item[] = [];
    batches.forEach((b) => {
      const t = b.primaryTest;
      const classId = idOf(t.classId);
      const sectionId = testSectionId(t);
      if (mine.length && (!myClassIds.has(classId) || (sectionId && !mySections.has(`${classId}:${sectionId}`)))) return;
      out.push({
        key: `t-${b.key}`,
        kind: "test",
        id: t._id,
        title: cleanTitle(t.title, assessmentTypeLabel(t.assessmentType) || "Test"),
        sub: t.occurrenceIndex != null ? `Test ${t.occurrenceIndex}` : "",
        typeLabel: assessmentTypeLabel(t.assessmentType) || "Test",
        classId,
        classLine: [testClassName(t), testSectionName(t) && testSectionName(t) !== "—" ? `Section ${testSectionName(t)}` : "All sections"].join(", "),
        subjects: b.subjectNames,
        date: niceRange(b.dateFrom, b.dateTo),
        sortDate: new Date(b.dateFrom || 0).getTime(),
        students: b.studentCount,
        score: (() => {
          const all = b.tests.flatMap((x) => pctByTest.get(x._id) || []);
          return all.length ? scoreOf(all) : null;
        })(),
      });
    });
    exams.forEach(({ exam, studentCount }) => {
      const classId = idOf(exam.academyClass as never);
      if (mine.length && !myClassIds.has(classId)) return;
      out.push({
        key: `e-${exam._id}`,
        kind: "exam",
        id: exam._id,
        title: exam.title,
        sub: "",
        typeLabel: exam.type || "Exam",
        classId,
        classLine: classNameOfExam(exam),
        subjects: [],
        date: niceRange(exam.startDate, exam.endDate),
        sortDate: new Date(exam.startDate || 0).getTime(),
        students: studentCount,
        score: (() => {
          const rs = (exams.find((e) => e.exam._id === exam._id)?.results || []) as { percentage?: number; subjectMarks?: { isAbsent?: boolean }[] }[];
          const pcts = rs.map((r) =>
            (r.subjectMarks || []).length && (r.subjectMarks || []).every((m) => m.isAbsent) ? null : Number(r.percentage) || 0,
          );
          return pcts.length ? scoreOf(pcts) : null;
        })(),
      });
    });
    const q = search.trim().toLowerCase();
    return out
      .filter((i) => kind === "all" || i.kind === kind)
      .filter((i) => classKey === "all" || i.classId === classKey)
      .filter((i) => !q || `${i.title} ${i.sub} ${i.classLine} ${i.subjects.join(" ")} ${i.typeLabel}`.toLowerCase().includes(q))
      .sort((a, b) => b.sortDate - a.sortDate);
  }, [batches, exams, mine, myClassIds, mySections, kind, classKey, search, pctByTest]);

  const allScores = items.map((i) => i.score).filter((x): x is ClassScore => Boolean(x));
  const overallAvg = allScores.length ? Math.round((allScores.reduce((a, b) => a + b.avg, 0) / allScores.length) * 10) / 10 : null;
  const testsCount = items.filter((i) => i.kind === "test").length;
  const examsCount = items.filter((i) => i.kind === "exam").length;
  const cardsCount = items.reduce((n, i) => n + i.students, 0);

  return (
    <div className="-mt-2 space-y-3.5">
      <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
        <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20">
            <FileBadge className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-white/75">Results · your classes</p>
            <p className="text-[18px] font-extrabold leading-tight">
              {loading ? "Loading…" : items.length ? `${items.length} result${items.length === 1 ? "" : "s"} ready to print` : "No results yet"}
            </p>
          </div>
        </div>
        <div className="relative mt-3 grid grid-cols-4 gap-1.5 text-center">
          {(
            [
              ["Tests", loading ? "…" : testsCount],
              ["Exams", loading ? "…" : examsCount],
              ["Cards", loading ? "…" : cardsCount],
              ["Average", loading ? "…" : overallAvg != null ? `${overallAvg}%` : "—"],
            ] as const
          ).map(([k, v]) => (
            <span key={k} className="rounded-xl bg-white/15 px-1 py-2">
              <span className="block text-[17px] font-extrabold leading-none">{v}</span>
              <span className="mt-1 block text-[10px] font-bold text-white/80">{k}</span>
            </span>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#EEF2F7] p-1" role="tablist" aria-label="Type">
        {(
          [
            ["all", "All"],
            ["test", "Tests"],
            ["exam", "Exams"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={cn("h-10 rounded-xl text-[14px] font-bold", kind === k ? "bg-white text-[#0867cc] shadow-sm" : "text-[#64748B]")}
          >
            {label}
          </button>
        ))}
      </div>
      {chips.length > 1 ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Class">
          {[["all", "All my classes"] as [string, string], ...chips].map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={classKey === k}
              onClick={() => setClassKey(k)}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold",
                classKey === k ? "bg-[#0867cc] text-white" : "border border-[#E2E8F0] bg-white text-[#64748B]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
        <Search className="h-5 w-5 text-[#94A3B8]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search test, exam, subject…"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
        />
      </label>

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-[22px] bg-white" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <FileBadge className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">{search ? "Nothing matches your search" : "No report cards yet"}</p>
          <p className="mt-0.5 text-[13px] text-[#64748B]">Tests and exams with marks entered show here, ready to print.</p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label="Report cards">
          {items.map((i) => (
            <li key={i.key} className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
              <button type="button" onClick={() => onOpen(i.kind, i.id)} className="block w-full px-4 pb-3 pt-3.5 text-left">
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
                      i.kind === "exam" ? "bg-[#EDE9FE] text-[#6D28D9]" : "bg-[#E0F2FE] text-[#0369A1]",
                    )}
                  >
                    {i.typeLabel}
                  </span>
                  <span className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-[#94A3B8]">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {i.date}
                  </span>
                </span>
                <span className="mt-2.5 block text-[18px] font-extrabold leading-tight text-[#08215a]">{i.title}</span>
                <span className="mt-1 block text-[13px] font-semibold text-[#475569]">
                  {[i.sub, i.subjects.join(", "), i.classLine].filter(Boolean).join(" · ")}
                </span>
              </button>
              {i.score ? (
                <div className="mx-4 mb-3 rounded-2xl bg-[#F8FAFC] p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">Class average</span>
                    <span className={cn("text-[20px] font-extrabold", i.score.avg >= 60 ? "text-[#15803D]" : i.score.avg >= 40 ? "text-[#B45309]" : "text-[#B91C1C]")}>
                      {i.score.avg}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
                    <div
                      className={cn("h-full rounded-full", i.score.avg >= 60 ? "bg-[#16A34A]" : i.score.avg >= 40 ? "bg-[#F59E0B]" : "bg-[#EF4444]")}
                      style={{ width: `${Math.min(100, i.score.avg)}%` }}
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
                    {(
                      [
                        ["Passed", i.score.passed, "bg-[#DCFCE7] text-[#15803D]"],
                        ["Below 40%", i.score.low, "bg-[#FEE2E2] text-[#B91C1C]"],
                        ["Absent", i.score.absent, "bg-[#F1F5F9] text-[#64748B]"],
                      ] as const
                    ).map(([k, v, cls]) => (
                      <span key={k} className={cn("rounded-xl py-1.5", cls)}>
                        <span className="block text-[16px] font-extrabold leading-none">{v}</span>
                        <span className="mt-0.5 block text-[10.5px] font-bold">{k}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="px-4 pb-4">
                <button
                  type="button"
                  onClick={() => onOpen(i.kind, i.id)}
                  className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0867cc] text-[14px] font-bold text-white"
                >
                  <Users className="h-4 w-4" />
                  View {i.students} report card{i.students === 1 ? "" : "s"}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


/** "Dummy Weekly Test — Weekly Test" → "Dummy Weekly Test" (the type is already on the badge). */
function cleanTitle(title: string, typeLabel: string) {
  const t = String(title || "").trim();
  for (const sep of [" — ", " – ", " - "]) {
    const i = t.lastIndexOf(sep);
    if (i > 0 && t.slice(i + sep.length).trim().toLowerCase() === typeLabel.trim().toLowerCase()) {
      return t.slice(0, i).trim();
    }
  }
  return t || typeLabel;
}

/** "2 Dec 2026" or "1 – 4 Dec 2026". */
function niceRange(from?: string, to?: string) {
  const f = from ? new Date(from) : null;
  if (!f || Number.isNaN(f.getTime())) return "";
  const t = to ? new Date(to) : null;
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", opts);
  if (!t || Number.isNaN(t.getTime()) || t.toDateString() === f.toDateString()) {
    return fmt(f, { day: "numeric", month: "short", year: "numeric" });
  }
  return f.getMonth() === t.getMonth() && f.getFullYear() === t.getFullYear()
    ? `${f.getDate()} – ${fmt(t, { day: "numeric", month: "short", year: "numeric" })}`
    : `${fmt(f, { day: "numeric", month: "short" })} – ${fmt(t, { day: "numeric", month: "short", year: "numeric" })}`;
}
