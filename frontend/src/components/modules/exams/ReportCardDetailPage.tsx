import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Eye,
  FileBadge,
  Loader2,
  Percent,
  Printer,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import type { Role } from "@/lib/auth";
import type { ModuleActionCaps } from "@/lib/permissions";
import { fetchSessions } from "@/lib/configApi";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import FilterToolbar, { FilterToolbarActions } from "@/components/modules/FilterToolbar";
import { saveBlobToDevice } from "@/lib/downloadFile";
import PanelStatCard from "@/components/modules/PanelStatCard";
import ToppersDialog from "@/components/modules/exams/ToppersDialog";
import {
  assessmentTypeLabel,
  fetchClassTestEntry,
  fetchClassTests,
  formatClassTestSchedule,
  fetchClassTestMarksReportPdf,
  fetchClassTestToppersPdf,
  previewClassTestMarksReportPdf,
  printClassTestMarksReportPdf,
  type AcademyClassTest,
  type ClassTestEntryRow,
} from "@/lib/studentManagementApi";
import {
  fetchExam,
  fetchExamMarksReportPdf,
  fetchExamToppersPdf,
  fetchExamResults,
  fetchResultCardPdf,
  previewExamMarksReportPdf,
  previewResultCardPdf,
  printResultCardPdf,
  type ExamResult,
} from "@/lib/examApi";
import { matchesPanelSearch } from "@/lib/panelSearch";
import { recordIsAbsent } from "@/lib/marksValidation";
import { gradeRemarks, isUngraded, letterGrade } from "@/lib/examGrading";
import { cn } from "@/lib/utils";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";
import { viewPdf } from "@/lib/pdfViewer";
import { Search } from "lucide-react";
import { AbsentBadge } from "@/components/modules/exams/MarksAbsentToggle";
import AdminBackButton from "@/components/modules/AdminBackButton";

function idOf(ref: string | { _id: string } | undefined | null): string {
  if (!ref) return "";
  return typeof ref === "object" ? String(ref._id) : String(ref);
}

function testSubjectName(test: AcademyClassTest) {
  const s = test.subjectId;
  return typeof s === "object" && s ? s.subjectName || s.subjectCode || "—" : "—";
}

function normalizeTestLabel(value: string | undefined | null) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[#.]/g, " ")
    .replace(/\s+/g, " ");
}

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

function reportPct(obtained: number, total: number) {
  if (!total || total <= 0) return 0;
  return Math.round((obtained / total) * 1000) / 10;
}


const tableHeadClass = "p-3 font-medium text-slate-600 text-left";
const tableCellClass = "p-3 border-t border-slate-100";

type TestStudentListRow = ClassTestEntryRow & {
  obtainedTotal: number;
  marksTotal: number;
  subjectMarkCount: number;
  absentCount: number;
  isFullyAbsent: boolean;
};

export default function ReportCardDetailPage({
  kind,
  id,
  role,
  caps: _caps,
}: {
  kind: "test" | "exam";
  id: string;
  role: Role;
  caps: ModuleActionCaps;
}) {
  const { toast } = useToast();
  const phone = usePhoneLayout();
  // Teacher phone: students as compact app-style rows instead of the wide table.
  const phoneRows = phone && role === "teacher";
  const [phoneFilter, setPhoneFilter] = useState<"all" | "passed" | "low" | "absent">("all");
  const [phoneSort, setPhoneSort] = useState<"roll" | "top" | "low">("roll");
  const [studentSearch, setStudentSearch] = useState("");
  const [printingId, setPrintingId] = useState<string | null>(null);

  const { data: sessions = [] } = useQuery({
    queryKey: ["academic-sessions"],
    queryFn: () => fetchSessions(),
  });
  const sessionId = useMemo(
    () => sessions.find((s) => s.isActive)?._id || sessions[0]?._id || "",
    [sessions]
  );

  const primaryTestQ = useQuery({
    queryKey: ["class-test-entry", id, "report-card-detail"],
    queryFn: () => fetchClassTestEntry(id),
    enabled: kind === "test" && Boolean(id),
  });

  const peerTestsQ = useQuery({
    queryKey: ["report-card-peer-tests", id, sessionId],
    queryFn: async () => {
      const primary = primaryTestQ.data?.test;
      if (!primary) return [] as { test: AcademyClassTest; entry: Awaited<ReturnType<typeof fetchClassTestEntry>> }[];
      const classId = idOf(primary.classId);
      const batchKey = testBatchGroupKey(primary);
      let tests = await fetchClassTests(classId || undefined, undefined, sessionId);
      tests = tests.filter((t) => testBatchGroupKey(t) === batchKey);
      const rows = await Promise.all(
        tests.map(async (test) => {
          try {
            const entry = await fetchClassTestEntry(test._id);
            return { test, entry };
          } catch {
            return null;
          }
        })
      );
      return rows.filter((r): r is NonNullable<typeof r> => Boolean(r));
    },
    enabled: kind === "test" && Boolean(primaryTestQ.data?.test) && Boolean(sessionId),
  });

  const examQ = useQuery({
    queryKey: ["exam", id, "report-card-detail"],
    queryFn: () => fetchExam(id),
    enabled: kind === "exam" && Boolean(id),
  });

  const examResultsQ = useQuery({
    queryKey: ["exam-results", id, "report-card-detail"],
    queryFn: async () => {
      // Admin and teacher see every result card, published or not (parents only see published ones).
      const results = await fetchExamResults(id);
      return results || [];
    },
    enabled: kind === "exam" && Boolean(id),
  });

  const subjectNames = useMemo(() => {
    if (kind !== "test") return [];
    return (peerTestsQ.data || [])
      .map((r) => testSubjectName(r.test))
      .filter((n) => n && n !== "—")
      .sort((a, b) => a.localeCompare(b));
  }, [kind, peerTestsQ.data]);

  // Opened from the Report Card list for one section (?section=<id>) → only that section's students.
  const [searchParams] = useSearchParams();
  const sectionFilter = kind === "exam" ? searchParams.get("section") || "" : "";
  const allExamStudents = useMemo(() => {
    if (kind !== "exam") return [] as ExamResult[];
    const all = examResultsQ.data || [];
    if (!sectionFilter) return all;
    return all.filter((r) => {
      const sec = r.academyStudent?.sectionId;
      return String(typeof sec === "object" && sec ? sec._id : sec || "") === sectionFilter;
    });
  }, [kind, examResultsQ.data, sectionFilter]);
  const sectionFilterName = useMemo(() => {
    const sec = allExamStudents[0]?.academyStudent?.sectionId;
    return sectionFilter && typeof sec === "object" && sec ? sec.sectionName || "" : "";
  }, [allExamStudents, sectionFilter]);

  const headingTitle = useMemo(() => {
    if (kind === "test") {
      const test = primaryTestQ.data?.test;
      if (!test) return "Report Card";
      if (test.occurrenceIndex != null) return `Test ${test.occurrenceIndex}`;
      return test.title || "Report Card";
    }
    return examQ.data?.title
      ? `${examQ.data.title}${sectionFilterName ? ` · Section ${sectionFilterName}` : ""}`
      : "Report Card";
  }, [kind, primaryTestQ.data, examQ.data, sectionFilterName]);

  const headingMeta = useMemo(() => {
    if (kind === "test") {
      const test = primaryTestQ.data?.test;
      if (!test) return "";
      const typeLabel =
        assessmentTypeLabel(test.assessmentType) || test.assessmentType || "";
      const subjects = subjectNames.join(", ") || testSubjectName(test);
      return [typeLabel, subjects].filter(Boolean).join(" · ");
    }
    if (!examQ.data) return "";
    return [examQ.data.type, examQ.data.sessionLabel].filter(Boolean).join(" · ");
  }, [kind, primaryTestQ.data, subjectNames, examQ.data]);

  const allTestStudents = useMemo((): TestStudentListRow[] => {
    if (kind !== "test") return [];
    type Acc = {
      row: ClassTestEntryRow;
      obtainedTotal: number;
      marksTotal: number;
      subjectMarkCount: number;
      absentCount: number;
    };
    const byStudent = new Map<string, Acc>();
    const addRow = (row: ClassTestEntryRow) => {
      if (!row.assessment) return;
      const sid = String(row.student._id);
      const obtained = Number(row.assessment.obtainedMarks) || 0;
      const total = Number(row.assessment.totalMarks) || 0;
      const absent = recordIsAbsent(row.assessment) ? 1 : 0;
      const prev = byStudent.get(sid);
      if (!prev) {
        byStudent.set(sid, {
          row,
          obtainedTotal: obtained,
          marksTotal: total,
          subjectMarkCount: 1,
          absentCount: absent,
        });
        return;
      }
      prev.obtainedTotal += obtained;
      prev.marksTotal += total;
      prev.subjectMarkCount += 1;
      prev.absentCount += absent;
    };

    const peers = peerTestsQ.data || [];
    if (peers.length) {
      peers.forEach((p) => (p.entry.students || []).forEach(addRow));
    } else {
      (primaryTestQ.data?.students || []).forEach(addRow);
    }

    return [...byStudent.values()].map((a) => ({
      ...a.row,
      obtainedTotal: a.obtainedTotal,
      marksTotal: a.marksTotal,
      subjectMarkCount: a.subjectMarkCount,
      absentCount: a.absentCount,
      isFullyAbsent: a.subjectMarkCount > 0 && a.absentCount === a.subjectMarkCount,
    }));
  }, [kind, peerTestsQ.data, primaryTestQ.data]);

  const testStudents = useMemo(() => {
    if (!studentSearch.trim()) return allTestStudents;
    return allTestStudents.filter((r) =>
      matchesPanelSearch(
        studentSearch,
        r.student.studentName,
        r.student.studentId,
        r.student.fatherName,
        r.student.rollNumber,
        r.student.phone,
        r.student.contactPhoneRes
      )
    );
  }, [allTestStudents, studentSearch]);


  const examStudents = useMemo(() => {
    if (!studentSearch.trim()) return allExamStudents;
    return allExamStudents.filter((r) =>
      matchesPanelSearch(
        studentSearch,
        r.academyStudent?.studentName,
        r.academyStudent?.studentId,
        r.academyStudent?.fatherName,
        r.academyStudent?.rollNumber,
        r.academyStudent?.phone,
        r.academyStudent?.contactPhoneRes
      )
    );
  }, [allExamStudents, studentSearch]);

  const stats = useMemo(() => {
    if (kind === "test") {
      const total = allTestStudents.length;
      let graded = 0;
      let pctSum = 0;
      allTestStudents.forEach((row) => {
        const pct = reportPct(row.obtainedTotal, row.marksTotal);
        pctSum += pct;
        if (!row.isFullyAbsent && !isUngraded(pct)) graded += 1;
      });
      return {
        total,
        graded,
        ungraded: Math.max(0, total - graded),
        avgPct: total ? Math.round((pctSum / total) * 10) / 10 : 0,
      };
    }
    const total = allExamStudents.length;
    let graded = 0;
    let pctSum = 0;
    allExamStudents.forEach((r) => {
      const obtained = Number(r.obtainedMarks) || 0;
      const marks = Number(r.totalMarks) || 0;
      const subjectMarks = r.subjectMarks || [];
      const isFullyAbsent =
        subjectMarks.length > 0 && subjectMarks.every((m) => recordIsAbsent(m));
      const pct =
        r.percentage != null
          ? Math.round(Number(r.percentage) * 10) / 10
          : reportPct(obtained, marks);
      pctSum += pct;
      if (!isFullyAbsent && !isUngraded(pct)) graded += 1;
    });
    return {
      total,
      graded,
      ungraded: Math.max(0, total - graded),
      avgPct: total ? Math.round((pctSum / total) * 10) / 10 : 0,
    };
  }, [kind, allTestStudents, allExamStudents]);

  const studentsLoading =
    kind === "test"
      ? primaryTestQ.isLoading || peerTestsQ.isLoading
      : examQ.isLoading || examResultsQ.isLoading;

  const openExamCard = async (result: ExamResult, mode: "view" | "print") => {
    setPrintingId(`${mode}:${result._id}`);
    try {
      if (mode === "print") await printResultCardPdf(result._id);
      else await previewResultCardPdf(result._id);
    } catch (err) {
      toast({
        title: mode === "print" ? "Print failed" : "View failed",
        description: err instanceof Error ? err.message : "Could not open PDF",
        variant: "destructive",
      });
    } finally {
      setPrintingId(null);
    }
  };

  const openTestCard = async (studentId: string, mode: "view" | "print") => {
    setPrintingId(`${mode}:${studentId}`);
    const open =
      mode === "print" ? printClassTestMarksReportPdf : previewClassTestMarksReportPdf;
    try {
      await open(id, { view: "student", studentIds: [studentId] });
    } catch {
      try {
        await open(id, { view: "test", studentIds: [studentId] });
      } catch (err2) {
        toast({
          title: mode === "print" ? "Print failed" : "View failed",
          description: err2 instanceof Error ? err2.message : "Could not open PDF",
          variant: "destructive",
        });
      }
    } finally {
      setPrintingId(null);
    }
  };

  const printAll = async () => {
    setPrintingId("all");
    try {
      if (kind === "test") {
        const ids = testStudents.map((r) => r.student._id);
        try {
          await previewClassTestMarksReportPdf(id, {
            view: "student",
            studentIds: ids.length ? ids : undefined,
          });
        } catch {
          await previewClassTestMarksReportPdf(id, { view: "test" });
        }
      } else {
        await previewExamMarksReportPdf(id, { view: "student" });
      }
    } catch (err) {
      toast({
        title: "Report failed",
        description: err instanceof Error ? err.message : "Could not open PDF",
        variant: "destructive",
      });
    } finally {
      setPrintingId(null);
    }
  };

  /** Phone app: save the PDF (share sheet in the app, normal download in a browser). */
  const [toppersOpen, setToppersOpen] = useState(false);
  const downloadPdf = async (key: string, fileName: string, load: () => Promise<Blob>) => {
    setPrintingId(`dl:${key}`);
    try {
      await viewPdf(load, fileName);
    } catch (err) {
      toast({
        title: "Report card not available",
        description: err instanceof Error ? err.message : "Could not open the PDF",
        variant: "destructive",
      });
    } finally {
      setPrintingId(null);
    }
  };
  const topLabel = (positions: string) => (positions === "all" ? "All positions" : `Top ${positions}`);
  const openToppers = async (positions: string) => {
    await downloadPdf("toppers", `Toppers (${topLabel(positions)}) - ${fileTitle()}.pdf`, () =>
      kind === "test" ? fetchClassTestToppersPdf(id, "pdf", positions) : fetchExamToppersPdf(id, "pdf", positions),
    );
    setToppersOpen(false);
  };
  /** Excel: saved straight to the computer / phone (Documents › TCA Reports in the app). */
  const saveToppersExcel = async (positions: string) => {
    setPrintingId("dl:toppers-xlsx");
    try {
      const blob =
        kind === "test"
          ? await fetchClassTestToppersPdf(id, "excel", positions)
          : await fetchExamToppersPdf(id, "excel", positions);
      const where = await saveBlobToDevice(blob, `Toppers (${topLabel(positions)}) - ${fileTitle()}.xlsx`);
      toast({ title: "Toppers list saved", description: `Saved to ${where}.` });
      setToppersOpen(false);
    } catch (err) {
      toast({
        title: "Toppers list not available",
        description: err instanceof Error ? err.message : "Could not make the Excel file",
        variant: "destructive",
      });
    } finally {
      setPrintingId(null);
    }
  };
  const fileTitle = () => String(headingTitle || (kind === "test" ? "Test" : "Exam")).replace(/\s+/g, " ").trim();
  const downloadTestCard = (studentId: string, name: string) =>
    downloadPdf(studentId, `Report card - ${name} - ${fileTitle()}.pdf`, async () => {
      try {
        return await fetchClassTestMarksReportPdf(id, { view: "student", studentIds: [studentId] });
      } catch {
        return fetchClassTestMarksReportPdf(id, { view: "test", studentIds: [studentId] });
      }
    });
  const downloadExamCard = (result: ExamResult, name: string) =>
    downloadPdf(result._id, `Result card - ${name} - ${fileTitle()}.pdf`, async () => {
      return fetchResultCardPdf(result._id);
    });
  const downloadAll = () =>
    downloadPdf("all", `Report cards - ${fileTitle()}.pdf`, async () => {
      if (kind === "test") {
        const ids = testStudents.map((r) => r.student._id);
        try {
          return await fetchClassTestMarksReportPdf(id, { view: "student", studentIds: ids.length ? ids : undefined });
        } catch {
          return fetchClassTestMarksReportPdf(id, { view: "test" });
        }
      }
      return fetchExamMarksReportPdf(id, { view: "student", sectionId: sectionFilter || undefined });
    });

  const scheduleLine =
    kind === "test" && primaryTestQ.data?.test
      ? formatClassTestSchedule(primaryTestQ.data.test)
      : kind === "exam" && examQ.data?.startDate
        ? new Date(examQ.data.startDate).toLocaleDateString()
        : "";

  const listCount = kind === "test" ? testStudents.length : examStudents.length;

  return (
    <div className="space-y-4">
      <AdminBackButton className="self-start" />
      <ToppersDialog
        open={toppersOpen}
        onOpenChange={setToppersOpen}
        title={fileTitle()}
        busy={printingId === "dl:toppers" || printingId === "dl:toppers-xlsx"}
        onPrint={(positions, format) => void (format === "excel" ? saveToppersExcel(positions) : openToppers(positions))}
      />
      {phoneRows ? (
        <div className="-mt-2 space-y-3">
          <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
            <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
            <span className="relative inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide">
              {kind === "test" ? "Class test" : "Term exam"}
            </span>
            <h2 className="relative mt-2 text-[21px] font-extrabold leading-tight">{headingTitle}</h2>
            {[headingMeta, scheduleLine].filter(Boolean).length ? (
              <p className="relative mt-0.5 line-clamp-2 text-[13px] font-semibold text-white/80">
                {[headingMeta, scheduleLine].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <div className="relative mt-3 grid grid-cols-4 gap-1.5 text-center">
              {(
                [
                  ["Students", studentsLoading ? "…" : stats.total],
                  ["Passed", studentsLoading ? "…" : stats.graded],
                  ["Need help", studentsLoading ? "…" : stats.ungraded],
                  ["Average", studentsLoading ? "…" : `${stats.avgPct}%`],
                ] as const
              ).map(([k, v]) => (
                <span key={k} className="rounded-xl bg-white/15 px-1 py-2">
                  <span className="block text-[17px] font-extrabold leading-none">{v}</span>
                  <span className="mt-1 block text-[10px] font-bold text-white/80">{k}</span>
                </span>
              ))}
            </div>
          </section>

          <button
            type="button"
            onClick={() => void downloadAll()}
            disabled={printingId === "dl:all" || listCount === 0}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F04444] text-sm font-semibold text-white disabled:opacity-60"
          >
            <Eye className="h-4 w-4" />
            {printingId === "dl:all" ? "Opening…" : `View PDF · all ${listCount} report cards`}
          </button>
          <button
            type="button"
            onClick={() => setToppersOpen(true)}
            disabled={listCount === 0}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white text-sm font-semibold text-[#0E234E] shadow-[0_5px_12px_#194a8112] disabled:opacity-60"
          >
            <Trophy className="h-4 w-4 text-amber-500" />
            Toppers list · class & sections
          </button>

          <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
            <Search className="h-5 w-5 text-[#94A3B8]" />
            <input
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Search by name or roll no…"
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
            />
          </label>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Show">
            {(
              [
                ["all", "All"],
                ["passed", "Passed"],
                ["low", "Below 40%"],
                ["absent", "Absent"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={phoneFilter === k}
                onClick={() => setPhoneFilter(k)}
                className={cn(
                  "h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold",
                  phoneFilter === k ? "bg-[#0867cc] text-white" : "border border-[#E2E8F0] bg-white text-[#64748B]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2" aria-label="Sort">
            <span className="text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">Sort</span>
            {(
              [
                ["roll", "Roll no."],
                ["top", "Top marks"],
                ["low", "Lowest marks"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={phoneSort === k}
                onClick={() => setPhoneSort(k)}
                className={cn(
                  "h-8 rounded-lg px-3 text-[12.5px] font-bold",
                  phoneSort === k ? "bg-[#DBEAFE] text-[#0867cc]" : "text-[#64748B]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {!phoneRows && (
      <>
      <div className="rounded-xl border-0 bg-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm ring-1 ring-black/[0.04]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <FileBadge className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {kind === "test" ? (
                  <Badge variant="secondary" className="text-[10px]">
                    Class test
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-[10px]">
                    Term exam
                  </Badge>
                )}
              </div>
              <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-[#1a2b4b] leading-tight truncate">
                {headingTitle}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm leading-snug text-slate-500 line-clamp-2 max-w-2xl">
                {[headingMeta, scheduleLine].filter(Boolean).join(" · ") ||
                  "View or print individual report cards, or open all at once."}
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

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <PanelStatCard
          label="Students"
          value={studentsLoading ? "…" : stats.total}
          hint="With recorded results"
          icon={Users}
          iconWrapClass="bg-[#dbeafe]"
          iconClass="text-[#2563eb]"
        />
        <PanelStatCard
          label="Graded"
          value={studentsLoading ? "…" : stats.graded}
          hint={stats.total ? `${Math.round((stats.graded / stats.total) * 100)}% ≥ 40%` : "—"}
          icon={CheckCircle2}
          iconWrapClass="bg-[#d1fae5]"
          iconClass="text-[#059669]"
        />
        <PanelStatCard
          label="Ungraded"
          value={studentsLoading ? "…" : stats.ungraded}
          hint={stats.total ? `${Math.round((stats.ungraded / stats.total) * 100)}% below 40%` : "—"}
          icon={XCircle}
          iconWrapClass="bg-[#fee2e2]"
          iconClass="text-[#dc2626]"
        />
        <PanelStatCard
          label="Class average"
          value={studentsLoading ? "…" : `${stats.avgPct}%`}
          hint="Across all students"
          icon={Percent}
          iconWrapClass="bg-[#ffedd5]"
          iconClass="text-[#ea580c]"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
        <FilterToolbar>
          <PanelSearchBar
            value={studentSearch}
            onChange={setStudentSearch}
            placeholder="Search by name, roll no…"
            className="min-w-[12rem] flex-1 max-w-md"
          />
          <FilterToolbarActions>
          <Button size="sm" className="h-10 gap-1.5" disabled={listCount === 0} onClick={() => setToppersOpen(true)}>
            <Trophy className="h-3.5 w-3.5" />
            Toppers list
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-10 gap-1.5"
            disabled={printingId === "all" || listCount === 0}
            onClick={() => void printAll()}
          >
            {printingId === "all" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Printer className="h-3.5 w-3.5" />
            )}
            Print all
          </Button>
          </FilterToolbarActions>
        </FilterToolbar>
      </div>
      </>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className={cn("px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2", phoneRows && "hidden")}>
          <div>
            <p className="text-sm font-semibold text-[#1a2b4b]">Student report cards</p>
            <p className="text-xs text-slate-500">
              {studentsLoading
                ? "Loading students…"
                : `${listCount} student${listCount === 1 ? "" : "s"}${studentSearch.trim() ? " matching search" : " ready to view or print"
                }.`}
            </p>
          </div>
          {studentsLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>

        {kind === "test" && !studentsLoading && testStudents.length === 0 && (
          <p className="p-6 text-sm text-muted-foreground">
            {studentSearch.trim()
              ? "No students with marks match the current search."
              : "No students with recorded marks for this assessment."}
          </p>
        )}

        {kind === "exam" && !studentsLoading && examStudents.length === 0 && (
          <p className="p-6 text-sm text-muted-foreground">
            {studentSearch.trim()
              ? "No published results match the current search."
              : "No published results for this exam yet."}
          </p>
        )}

        {phoneRows && listCount > 0 && phoneFilter !== "all" && phoneCount(
          kind === "test"
            ? testStudents.map((row) => ({ pct: reportPct(row.obtainedTotal, row.marksTotal), absent: row.isFullyAbsent }))
            : examStudents.map((r) => {
                const marks = r.subjectMarks || [];
                return {
                  pct: r.percentage != null ? Number(r.percentage) : reportPct(Number(r.obtainedMarks) || 0, Number(r.totalMarks) || 0),
                  absent: marks.length > 0 && marks.every((m) => recordIsAbsent(m)),
                };
              }),
          phoneFilter,
        ) === 0 ? (
          <p className="px-4 py-8 text-center text-[14px] font-semibold text-[#64748B]">No students in this group.</p>
        ) : null}

        {kind === "test" && testStudents.length > 0 && phoneRows && (
          <ul className="divide-y divide-[#EEF2F6]" aria-label="Student report cards">
            {phoneOrder(
              testStudents.map((row) => ({ row, pct: reportPct(row.obtainedTotal, row.marksTotal), absent: row.isFullyAbsent, roll: row.student.rollNumber || "" })),
              phoneFilter,
              phoneSort,
            ).map(({ row, pct }, idx) => {
              return (
                <PhoneStudentRow
                  key={row.student._id}
                  index={idx + 1}
                  name={row.student.studentName || "—"}
                  roll={row.student.rollNumber || ""}
                  father={row.student.fatherName || ""}
                  obtained={row.obtainedTotal}
                  total={row.marksTotal}
                  pct={pct}
                  absent={row.isFullyAbsent}
                  downloading={printingId === `dl:${row.student._id}`}
                  onDownload={() => void downloadTestCard(row.student._id, row.student.studentName || "student")}
                />
              );
            })}
          </ul>
        )}

        {kind === "test" && testStudents.length > 0 && !phoneRows && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className={cn(tableHeadClass, "w-10")}>#</th>
                  <th className={tableHeadClass}>Student name</th>
                  <th className={tableHeadClass}>Father name</th>
                  <th className={tableHeadClass}>Roll no.</th>
                  <th className={tableHeadClass}>Student ID</th>
                  <th className={tableHeadClass}>Total marks</th>
                  <th className={tableHeadClass}>%age</th>
                  <th className={tableHeadClass}>Grade</th>
                  <th className={tableHeadClass}>Remarks</th>
                  <th className={cn(tableHeadClass, "text-right")}>Action</th>
                </tr>
              </thead>
              <tbody>
                {testStudents.map((row, idx) => {
                  const viewing = printingId === `view:${row.student._id}`;
                  const printing = printingId === `print:${row.student._id}`;
                  const busy = viewing || printing;
                  const obtained = row.obtainedTotal;
                  const total = row.marksTotal;
                  const pct = reportPct(obtained, total);
                  const grade = row.isFullyAbsent ? "—" : letterGrade(pct);
                  const remarks = row.isFullyAbsent ? "Absent" : gradeRemarks(pct);
                  const low = remarks === "Absent" || isUngraded(pct);
                  return (
                    <tr key={row.student._id} className="hover:bg-slate-50/60">
                      <td className={cn(tableCellClass, "tabular-nums text-muted-foreground")}>
                        {idx + 1}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "font-medium text-[#1a2b4b] whitespace-nowrap"
                        )}
                      >
                        {row.student.studentName || "—"}
                      </td>
                      <td className={cn(tableCellClass, "text-muted-foreground whitespace-nowrap")}>
                        {row.student.fatherName || "—"}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "tabular-nums text-muted-foreground whitespace-nowrap"
                        )}
                      >
                        {row.student.rollNumber || "—"}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "tabular-nums text-muted-foreground whitespace-nowrap"
                        )}
                      >
                        {row.student.studentId || "—"}
                      </td>
                      <td className={cn(tableCellClass, "tabular-nums whitespace-nowrap font-medium")}>
                        {obtained}/{total}
                      </td>
                      <td className={cn(tableCellClass, "tabular-nums")}>
                        {row.isFullyAbsent ? "—" : `${pct}%`}
                      </td>
                      <td className={cn(tableCellClass, "font-medium")}>{grade}</td>
                      <td className={tableCellClass}>
                        {row.isFullyAbsent ? (
                          <AbsentBadge />
                        ) : (
                          <Badge
                            variant={low ? "destructive" : "secondary"}
                            className="text-[10px]"
                          >
                            {remarks}
                          </Badge>
                        )}
                      </td>
                      <td className={cn(tableCellClass, "text-right")}>
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-primary"
                            disabled={busy}
                            aria-label="View report card"
                            title="View"
                            onClick={() => void openTestCard(row.student._id, "view")}
                          >
                            {viewing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            disabled={busy}
                            aria-label="Print report card"
                            title="Print"
                            onClick={() => void openTestCard(row.student._id, "print")}
                          >
                            {printing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Printer className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {kind === "exam" && examStudents.length > 0 && phoneRows && (
          <ul className="divide-y divide-[#EEF2F6]" aria-label="Student report cards">
            {phoneOrder(
              examStudents.map((r) => {
                const marks = r.subjectMarks || [];
                const ob = Number(r.obtainedMarks) || 0;
                const tot = Number(r.totalMarks) || 0;
                return {
                  row: r,
                  pct: r.percentage != null ? Math.round(Number(r.percentage) * 10) / 10 : reportPct(ob, tot),
                  absent: marks.length > 0 && marks.every((m) => recordIsAbsent(m)),
                  roll: r.academyStudent?.rollNumber || "",
                };
              }),
              phoneFilter,
              phoneSort,
            ).map(({ row: r, pct, absent }, idx) => {
              const obtained = Number(r.obtainedMarks) || 0;
              const total = Number(r.totalMarks) || 0;
              return (
                <PhoneStudentRow
                  key={r._id}
                  index={idx + 1}
                  name={r.academyStudent?.studentName || "—"}
                  roll={r.academyStudent?.rollNumber || ""}
                  father={r.academyStudent?.fatherName || ""}
                  obtained={obtained}
                  total={total}
                  pct={pct}
                  absent={absent}
                  downloading={printingId === `dl:${r._id}`}
                  onDownload={() => void downloadExamCard(r, r.academyStudent?.studentName || "student")}
                />
              );
            })}
          </ul>
        )}

        {kind === "exam" && examStudents.length > 0 && !phoneRows && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className={cn(tableHeadClass, "w-10")}>#</th>
                  <th className={tableHeadClass}>Student name</th>
                  <th className={tableHeadClass}>Father name</th>
                  <th className={tableHeadClass}>Roll no.</th>
                  <th className={tableHeadClass}>Student ID</th>
                  <th className={tableHeadClass}>Total marks</th>
                  <th className={tableHeadClass}>%age</th>
                  <th className={tableHeadClass}>Grade</th>
                  <th className={tableHeadClass}>Remarks</th>
                  <th className={cn(tableHeadClass, "text-right")}>Action</th>
                </tr>
              </thead>
              <tbody>
                {examStudents.map((r, idx) => {
                  const viewing = printingId === `view:${r._id}`;
                  const printing = printingId === `print:${r._id}`;
                  const busy = viewing || printing;
                  const obtained = Number(r.obtainedMarks) || 0;
                  const total = Number(r.totalMarks) || 0;
                  const subjectMarks = r.subjectMarks || [];
                  const isFullyAbsent =
                    subjectMarks.length > 0 &&
                    subjectMarks.every((m) => recordIsAbsent(m));
                  const pct =
                    r.percentage != null
                      ? Math.round(Number(r.percentage) * 10) / 10
                      : reportPct(obtained, total);
                  const grade = isFullyAbsent ? "—" : letterGrade(pct);
                  const remarks = isFullyAbsent ? "Absent" : gradeRemarks(pct);
                  const low = remarks === "Absent" || isUngraded(pct);
                  return (
                    <tr key={r._id} className="hover:bg-slate-50/60">
                      <td className={cn(tableCellClass, "tabular-nums text-muted-foreground")}>
                        {idx + 1}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "font-medium text-[#1a2b4b] whitespace-nowrap"
                        )}
                      >
                        {r.academyStudent?.studentName || "—"}
                      </td>
                      <td className={cn(tableCellClass, "text-muted-foreground whitespace-nowrap")}>
                        {r.academyStudent?.fatherName || "—"}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "tabular-nums text-muted-foreground whitespace-nowrap"
                        )}
                      >
                        {r.academyStudent?.rollNumber || "—"}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "tabular-nums text-muted-foreground whitespace-nowrap"
                        )}
                      >
                        {r.academyStudent?.studentId || "—"}
                      </td>
                      <td
                        className={cn(
                          tableCellClass,
                          "tabular-nums font-medium whitespace-nowrap"
                        )}
                      >
                        {obtained}/{total}
                      </td>
                      <td className={cn(tableCellClass, "tabular-nums")}>
                        {isFullyAbsent ? "—" : `${pct}%`}
                      </td>
                      <td className={cn(tableCellClass, "font-medium")}>{grade}</td>
                      <td className={tableCellClass}>
                        {isFullyAbsent ? (
                          <AbsentBadge />
                        ) : (
                          <Badge
                            variant={low ? "destructive" : "secondary"}
                            className="text-[10px]"
                          >
                            {remarks}
                          </Badge>
                        )}
                      </td>
                      <td className={cn(tableCellClass, "text-right")}>
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-primary"
                            disabled={busy}
                            aria-label="View report card"
                            title="View"
                            onClick={() => void openExamCard(r, "view")}
                          >
                            {viewing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            disabled={busy}
                            aria-label="Print report card"
                            title="Print"
                            onClick={() => void openExamCard(r, "print")}
                          >
                            {printing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Printer className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}


function gradeTone(grade: string, absent: boolean) {
  if (absent) return "bg-[#F1F5F9] text-[#64748B]";
  if (/^A/.test(grade)) return "bg-[#DCFCE7] text-[#15803D]";
  if (/^B/.test(grade)) return "bg-[#DBEAFE] text-[#1D4ED8]";
  if (/^C/.test(grade)) return "bg-[#FEF3C7] text-[#B45309]";
  return "bg-[#FEE2E2] text-[#B91C1C]";
}

/** One student on the teacher phone: marks bar, grade, remark, view / print. */
function PhoneStudentRow({
  index,
  name,
  roll,
  father,
  obtained,
  total,
  pct,
  absent,
  downloading,
  onDownload,
}: {
  index: number;
  name: string;
  roll: string;
  father: string;
  obtained: number;
  total: number;
  pct: number;
  absent: boolean;
  downloading: boolean;
  onDownload: () => void;
}) {
  const grade = absent ? "—" : letterGrade(pct);
  const remark = absent ? "Absent" : gradeRemarks(pct);
  const low = absent || isUngraded(pct);
  const bar = absent ? "bg-[#CBD5E1]" : pct >= 60 ? "bg-[#16A34A]" : pct >= 40 ? "bg-[#F59E0B]" : "bg-[#EF4444]";
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="w-5 shrink-0 text-center text-[12px] font-bold text-[#94A3B8]">{index}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-extrabold text-[#08215a]">{name}</span>
          <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] font-extrabold", gradeTone(grade, absent))}>{grade}</span>
        </span>
        <span className="block truncate text-[12px] font-medium text-[#64748B]">
          {[roll, father && `Father: ${father}`].filter(Boolean).join(" · ") || "—"}
        </span>
        <span className="mt-1.5 flex items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EEF2F6]">
            <span className={cn("block h-full rounded-full", bar)} style={{ width: `${absent ? 0 : Math.min(100, Math.max(0, pct))}%` }} />
          </span>
          <span className="shrink-0 text-[12px] font-bold tabular-nums text-[#334155]">
            {absent ? "Absent" : `${obtained}/${total} · ${pct}%`}
          </span>
        </span>
        <span className={cn("mt-0.5 block text-[11.5px] font-semibold", low ? "text-[#B91C1C]" : "text-[#64748B]")}>{remark}</span>
      </span>
      <button
        type="button"
        onClick={onDownload}
        disabled={downloading}
        aria-label={`View ${name}'s report card`}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0867cc] text-white shadow-sm disabled:opacity-40"
      >
        {downloading ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Eye className="h-[18px] w-[18px]" strokeWidth={2.25} />}
      </button>
    </li>
  );
}


type PhoneFilter = "all" | "passed" | "low" | "absent";

function phoneMatch(item: { pct: number; absent: boolean }, filter: PhoneFilter) {
  if (filter === "absent") return item.absent;
  if (filter === "low") return !item.absent && isUngraded(item.pct);
  if (filter === "passed") return !item.absent && !isUngraded(item.pct);
  return true;
}

function phoneCount(items: { pct: number; absent: boolean }[], filter: PhoneFilter) {
  return items.filter((i) => phoneMatch(i, filter)).length;
}

/** Filter + sort the phone student list (roll number, top marks or lowest marks first). */
function phoneOrder<T extends { pct: number; absent: boolean; roll: string }>(
  items: T[],
  filter: PhoneFilter,
  sort: "roll" | "top" | "low",
): T[] {
  const list = items.filter((i) => phoneMatch(i, filter));
  if (sort === "roll") return list.sort((a, b) => a.roll.localeCompare(b.roll, undefined, { numeric: true }));
  const score = (i: T) => (i.absent ? -1 : i.pct);
  return list.sort((a, b) => (sort === "top" ? score(b) - score(a) : score(a) - score(b)));
}
