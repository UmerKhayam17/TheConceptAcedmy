import { useEffect, useMemo, useState, type ComponentType, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  Minus,
  MoreVertical,
  Save,
  Search,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import type { Role } from "@/lib/auth";
import type { ModuleActionCaps } from "@/lib/permissions";
import { classTestSeriesHref, testExamsHref } from "@/lib/testExamsMenus";
import { createdByLabel } from "@/lib/createdBy";
import { matchesPanelSearch } from "@/lib/panelSearch";
import AwardListButton from "@/components/modules/exams/AwardListButton";
import FilterToolbar, { FilterToolbarActions } from "@/components/modules/FilterToolbar";
import TestPaperCapture from "@/components/modules/exams/TestPaperCapture";
import { DEFAULT_PAGE_SIZE } from "@/components/modules/student-management/PageSizeSelect";
import ListPagination from "@/components/modules/student-management/ListPagination";
import { formatDate } from "@/components/modules/student-management/studentDisplayUtils";
import {
  ASSESSMENT_TYPE_LABELS,
  fetchClassTestEntry,
  saveClassTestMarks,
  uploadClassTestPaper,
  type AcademyClassTest,
  type AssessmentType,
  type ClassTestEntryRow,
} from "@/lib/studentManagementApi";
import {
  clampMarksInput,
  handleMarksFieldEnterKey,
  focusAdjacentMarksField,
  marksInputMeansAbsent,
  normalizeMarksForSave,
  recordIsAbsent,
  validateObtainedVsTotal,
} from "@/lib/marksValidation";
import { cn, formatWallClock } from "@/lib/utils";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";
import { CheckCircle2 as PhoneDoneIcon } from "lucide-react";
import MarksAbsentToggle, {
  AbsentBadge,
} from "@/components/modules/exams/MarksAbsentToggle";

function classNameOf(test: AcademyClassTest) {
  const c = test.classId;
  return typeof c === "object" && c ? c.className : "—";
}

function subjectNameOf(test: AcademyClassTest) {
  const s = test.subjectId;
  return typeof s === "object" && s ? s.subjectName : "—";
}

function sectionNameOf(test: AcademyClassTest) {
  const s = test.sectionId;
  return typeof s === "object" && s ? s.sectionName : "";
}

function disciplineNameOf(test: AcademyClassTest) {
  const d = test.disciplineId;
  return typeof d === "object" && d ? d.name : "";
}

function scheduleParts(test: AcademyClassTest) {
  const date = formatDate(test.examDate);
  const time = formatWallClock(test.testTime);
  return { date, time, label: time ? `${date} at ${time}` : date };
}

function typeLabel(test: AcademyClassTest) {
  return ASSESSMENT_TYPE_LABELS[test.assessmentType as AssessmentType] || test.assessmentType;
}

function sectionBadgeClass(name: string) {
  const letter = name.trim().charAt(0).toUpperCase();
  if (letter === "A") return "bg-sky-100 text-sky-800 border-sky-200";
  if (letter === "B") return "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200";
  if (letter === "C") return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (letter === "D") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function initialOf(name?: string) {
  const ch = (name || "?").trim().charAt(0).toUpperCase();
  return ch || "?";
}

function SquareCheckbox({
  checked,
  indeterminate = false,
  onChange,
  "aria-label": ariaLabel,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  "aria-label": string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border border-slate-300 bg-white transition-colors",
        "hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        (checked || indeterminate) && "border-primary bg-primary text-primary-foreground",
      )}
    >
      {indeterminate ? (
        <Minus className="h-3 w-3" strokeWidth={3} />
      ) : checked ? (
        <Check className="h-3 w-3" strokeWidth={3} />
      ) : null}
    </button>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  iconBg,
  iconColor,
}: {
  title: string;
  value: string;
  description: string;
  icon: ComponentType<{ className?: string; strokeWidth?: string | number; style?: CSSProperties }>;
  iconBg: string;
  iconColor: string;
}) {
  return (
    <div className="relative flex min-h-[118px] flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
      <div className="flex items-start gap-2.5">
        <div
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
          style={{ backgroundColor: iconBg }}
        >
          <Icon className="h-5 w-5" style={{ color: iconColor }} strokeWidth={2} />
        </div>
        <p className="truncate pt-0.5 text-[12px] font-semibold text-slate-500">{title}</p>
      </div>
      <div className="mt-auto min-w-0 pt-3">
        <div className="truncate text-[24px] font-bold leading-none tracking-tight text-[#10244A]">
          {value}
        </div>
        <p className="mt-2 text-[11px] font-medium text-slate-400">{description}</p>
      </div>
    </div>
  );
}

const selectClass =
  "h-10 rounded-md border border-input bg-background px-3 text-sm min-w-[9rem] shrink-0";

export default function ClassTestMarksPage({
  testId,
  role,
  caps,
}: {
  testId: string;
  role: Role;
  caps: ModuleActionCaps;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const canEnter = caps.canEdit || caps.canCreate;
  const phone = usePhoneLayout();
  const [phoneFilter, setPhoneFilter] = useState<"all" | "todo" | "done" | "absent">("all");
  const listHref = testExamsHref(role, "enter-tests");

  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [marks, setMarks] = useState<
    Record<
      string,
      {
        obtained: string;
        remarks: string;
        isAbsent: boolean;
        assessmentId?: string;
        testPaperImage?: string;
        uploadingPaper?: boolean;
      }
    >
  >({});

  const { data: entry, isLoading, isError, error } = useQuery({
    queryKey: ["class-test-entry", testId],
    queryFn: () => fetchClassTestEntry(testId),
  });

  const rows = entry?.students ?? [];
  const test = entry?.test;
  const series = entry?.series ?? [];
  const totalMarks = test?.totalMarks ?? 20;
  const seriesHref =
    test?.seriesId && test.recurrence && test.recurrence !== "once"
      ? classTestSeriesHref(role, test.seriesId)
      : null;

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      const s = (r.student.sectionName || "").trim();
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const rowsFiltered = useMemo(() => {
    let list = rows;
    if (sectionFilter) {
      list = list.filter(
        (row) => (row.student.sectionName || "").trim() === sectionFilter,
      );
    }
    if (search.trim()) {
      list = list.filter((row) =>
        matchesPanelSearch(
          search,
          row.student.studentName,
          row.student.studentId,
          row.student.fatherName,
          row.student.rollNumber,
          row.student.phone,
          row.student.sectionName,
          row.student.guardianName,
        ),
      );
    }
    return list;
  }, [rows, search, sectionFilter]);

  const totalFiltered = rowsFiltered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rowsFiltered.slice(start, start + pageSize);
  }, [rowsFiltered, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, sectionFilter, pageSize]);

  useEffect(() => {
    setSelectedIds([]);
  }, [safePage, pageSize, search, sectionFilter, testId]);

  useEffect(() => {
    if (!rows.length) return;
    const draft: Record<
      string,
      {
        obtained: string;
        remarks: string;
        isAbsent: boolean;
        assessmentId?: string;
        testPaperImage?: string;
      }
    > = {};
    rows.forEach((row: ClassTestEntryRow) => {
      const sid = row.student._id;
      const absent = recordIsAbsent(row.assessment);
      draft[sid] = {
        obtained:
          row.assessment != null && !absent
            ? String(row.assessment.obtainedMarks)
            : "",
        remarks: row.assessment?.remarks || "",
        isAbsent: absent,
        assessmentId: row.assessment?._id,
        testPaperImage: row.assessment?.testPaperImage,
      };
    });
    setMarks(draft);
  }, [entry]);

  const marksEnteredCount = useMemo(
    () =>
      rows.filter((r) => {
        const cell = marks[r.student._id];
        if (!cell) return false;
        return cell.isAbsent || cell.obtained !== "";
      }).length,
    [rows, marks],
  );
  const marksPct =
    rows.length > 0 ? Math.round((marksEnteredCount / rows.length) * 100) : 0;

  const emptyCell = { obtained: "", remarks: "", isAbsent: false as boolean };

  const handleTestPaperUpload = async (studentId: string, file: File) => {
    setMarks((m) => ({
      ...m,
      [studentId]: { ...(m[studentId] || emptyCell), uploadingPaper: true },
    }));
    try {
      const { testPaperImage } = await uploadClassTestPaper(testId, studentId, file);
      setMarks((m) => ({
        ...m,
        [studentId]: {
          ...(m[studentId] || emptyCell),
          testPaperImage,
          uploadingPaper: false,
        },
      }));
      toast({
        title: "Test paper uploaded",
        description: "Image saved. Enter marks and click Save marks when ready.",
      });
    } catch (e) {
      setMarks((m) => ({
        ...m,
        [studentId]: { ...(m[studentId] || emptyCell), uploadingPaper: false },
      }));
      toast({
        title: "Upload failed",
        description: e instanceof Error ? e.message : "Could not upload image",
        variant: "destructive",
      });
    }
  };

  const saveMut = useMutation({
    mutationFn: (entries: Parameters<typeof saveClassTestMarks>[1]) =>
      saveClassTestMarks(testId, entries),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["class-test-entry", testId] });
      qc.invalidateQueries({ queryKey: ["class-tests"] });
      toast({ title: `Saved ${data.savedCount} mark(s)` });
    },
    onError: (e: Error) =>
      toast({ title: "Save failed", description: e.message, variant: "destructive" }),
  });

  const handleSave = () => {
    if (!test) return;
    for (const row of rows) {
      const cell = marks[row.student._id];
      if (!cell) continue;
      const absent = cell.isAbsent || marksInputMeansAbsent(cell.obtained);
      if (!absent && cell.obtained === "") continue;
      const err = validateObtainedVsTotal(Number(cell.obtained), totalMarks, {
        isAbsent: absent,
      });
      if (err) {
        toast({
          title: "Invalid marks",
          description: `${row.student.studentName}: ${err}`,
          variant: "destructive",
        });
        return;
      }
    }
    const entries = rows
      .map((row) => {
        const cell = marks[row.student._id];
        if (!cell) return null;
        const absent = cell.isAbsent || marksInputMeansAbsent(cell.obtained);
        if (!absent && cell.obtained === "") return null;
        const normalized = normalizeMarksForSave(cell.obtained, cell.isAbsent);
        return {
          studentId: row.student._id,
          assessmentId: cell.assessmentId,
          obtainedMarks: normalized.obtained,
          isAbsent: normalized.isAbsent,
          remarks: normalized.isAbsent
            ? cell.remarks?.trim() || "Absent"
            : cell.remarks,
          testPaperImage: cell.testPaperImage,
        };
      })
      .filter(Boolean) as Parameters<typeof saveClassTestMarks>[1];

    saveMut.mutate(entries);
  };

  const pageIds = pageRows.map((r) => r.student._id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const somePageSelected = pageIds.some((id) => selectedIds.includes(id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  if (isLoading) {
    return (
      <div className="py-12 text-center text-muted-foreground text-sm">
        Loading test and students…
      </div>
    );
  }

  if (isError || !test) {
    return (
      <div className="py-12 space-y-4 text-center">
        <p className="text-destructive text-sm">
          {(error as Error)?.message || "Test not found"}
        </p>
        <Button variant="outline" asChild>
          <Link to={listHref}>Back to tests</Link>
        </Button>
      </div>
    );
  }

  const sectionLabel = sectionNameOf(test);
  const disciplineLabel = disciplineNameOf(test);
  const schedule = scheduleParts(test);
  const assessmentLabel = typeLabel(test);
  const createdBy = createdByLabel(test.createdBy);
  const teacherName =
    test.teacherId && typeof test.teacherId === "object"
      ? createdByLabel(test.teacherId)
      : "—";

  const showingFrom = totalFiltered > 0 ? (safePage - 1) * pageSize + 1 : 0;
  const showingTo = Math.min(safePage * pageSize, totalFiltered);
  const metaBits = [
    classNameOf(test),
    sectionLabel || null,
    disciplineLabel || null,
    subjectNameOf(test),
    assessmentLabel,
    schedule.label,
    `Total ${test.totalMarks} marks`,
  ].filter(Boolean);

  if (phone && role === "teacher") {
    const cellOf = (id: string) => marks[id] || emptyCell;
    const isDone = (id: string) => {
      const c = cellOf(id);
      return c.isAbsent || c.obtained !== "";
    };
    const q = search.trim().toLowerCase();
    const list = rows
      .filter((r) => !q || [r.student.studentName, r.student.rollNumber, r.student.fatherName].some((v) => String(v || "").toLowerCase().includes(q)))
      // Filters use the saved marks, so a row stays in place while its mark is being typed.
      .filter((r) => {
        const saved = r.assessment != null;
        const savedAbsent = recordIsAbsent(r.assessment);
        if (phoneFilter === "todo") return !saved;
        if (phoneFilter === "done") return saved && !savedAbsent;
        if (phoneFilter === "absent") return savedAbsent;
        return true;
      });
    const savedCount = rows.filter((r) => r.assessment != null).length;
    const savedAbsentCount = rows.filter((r) => recordIsAbsent(r.assessment)).length;
    const setCell = (id: string, patch: Partial<typeof emptyCell>) =>
      setMarks((m) => ({ ...m, [id]: { ...(m[id] || emptyCell), ...patch } }));
    const absentCount = rows.filter((r) => cellOf(r.student._id).isAbsent).length;
    return (
      <div className="-mt-2 space-y-3">
        <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
          <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
          <span className="relative inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide">{assessmentLabel}</span>
          <h2 className="relative mt-2 text-[22px] font-extrabold leading-tight">{subjectNameOf(test)}</h2>
          <p className="relative mt-0.5 text-[13px] font-semibold text-white/85">
            {[test.title, [classNameOf(test), sectionLabel && `Section ${sectionLabel}`].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")}
          </p>
          <p className="relative mt-0.5 text-[12.5px] font-semibold text-white/70">
            {[schedule.label, `Out of ${totalMarks} marks`].filter(Boolean).join(" · ")}
          </p>
          <div className="relative mt-3">
            <div className="flex items-center justify-between text-[12.5px] font-bold">
              <span>{marksEnteredCount}/{rows.length} entered{absentCount ? ` · ${absentCount} absent` : ""}</span>
              <span>{marksPct}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white transition-all" style={{ width: `${marksPct}%` }} />
            </div>
          </div>
        </section>

        {!canEnter ? (
          <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[13px] font-semibold text-slate-600">You can view these marks but not change them.</p>
        ) : null}

        <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
          <Search className="h-5 w-5 text-[#94A3B8]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or roll no…"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
          />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Show">
          {(
            [
              ["all", `All (${rows.length})`],
              ["todo", `Not entered (${rows.length - savedCount})`],
              ["done", `Entered (${savedCount - savedAbsentCount})`],
              ["absent", `Absent (${savedAbsentCount})`],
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

        {list.length === 0 ? (
          <p className="rounded-[20px] bg-white px-4 py-8 text-center text-[14px] font-semibold text-[#64748B] shadow-sm">No students in this group.</p>
        ) : (
          <ul className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]" aria-label="Students">
            {list.map((r, i) => {
              const id = r.student._id;
              const c = cellOf(id);
              const num = c.obtained === "" ? NaN : Number(c.obtained);
              const over = !c.isAbsent && !Number.isNaN(num) && (num > totalMarks || num < 0);
              const done = isDone(id);
              return (
                <li key={id} className={cn("flex items-center gap-3 px-3.5 py-3", i > 0 && "border-t border-[#EEF2F6]", done && !over && "bg-[#F0FDF4]")}>
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold",
                      c.isAbsent ? "bg-[#F1F5F9] text-[#64748B]" : done ? "bg-[#16A34A] text-white" : "bg-[#EFF6FF] text-[#0867cc]",
                    )}
                  >
                    {done && !c.isAbsent ? <PhoneDoneIcon className="h-5 w-5" /> : initialOf(r.student.studentName)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-extrabold text-[#08215a]">{r.student.studentName}</span>
                    <span className="block truncate text-[12px] font-medium text-[#64748B]">{r.student.rollNumber || "No roll no."}</span>
                    {over ? <span className="block text-[11.5px] font-bold text-[#DC2626]">Max {totalMarks}</span> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {c.isAbsent ? (
                      <span className="flex h-11 w-[84px] items-center justify-center rounded-xl bg-[#F1F5F9] text-[13px] font-bold text-[#64748B]">Absent</span>
                    ) : (
                      <label className={cn("flex h-11 w-[84px] items-center rounded-xl border px-2", over ? "border-[#DC2626] bg-[#FEF2F2]" : "border-[#CBD5E1] bg-white focus-within:border-[#0867cc]")}>
                        <input
                          value={c.obtained}
                          onChange={(e) => {
                            // Only numbers; anything above the paper's total becomes the total.
                            const raw = e.target.value.replace(/[^\d.]/g, "");
                            const n = Number(raw);
                            setCell(id, { obtained: raw !== "" && !Number.isNaN(n) && n > totalMarks ? String(totalMarks) : raw });
                          }}
                          inputMode="decimal"
                          disabled={!canEnter}
                          aria-label={`Marks for ${r.student.studentName}`}
                          placeholder="—"
                          className="w-full min-w-0 bg-transparent text-right text-[17px] font-extrabold text-[#0F172A] outline-none"
                        />
                        <span className="pl-1 text-[12px] font-bold text-[#94A3B8]">/{totalMarks}</span>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={!canEnter}
                      aria-pressed={c.isAbsent}
                      aria-label={c.isAbsent ? `Mark ${r.student.studentName} present` : `Mark ${r.student.studentName} absent`}
                      onClick={() => setCell(id, { isAbsent: !c.isAbsent, obtained: "" })}
                      className={cn(
                        "h-11 w-11 rounded-xl text-[13px] font-extrabold disabled:opacity-40",
                        c.isAbsent ? "bg-[#E11D48] text-white" : "border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48]",
                      )}
                    >
                      A
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {canEnter ? (
          <div className="sticky bottom-2 z-20">
            <button
              type="button"
              onClick={handleSave}
              disabled={saveMut.isPending}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[15px] font-bold text-white shadow-[0_10px_24px_#0867cc55] disabled:opacity-60"
            >
              <Save className="h-5 w-5" />
              {saveMut.isPending ? "Saving…" : `Save marks (${marksEnteredCount}/${rows.length})`}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="rounded-xl border-0 bg-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm ring-1 ring-black/[0.04]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
              <ClipboardList className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-400">
                <Link to={listHref} className="hover:text-primary">
                  Exams
                </Link>
                <span className="mx-1 text-slate-300">›</span>
                <Link to={seriesHref ?? listHref} className="hover:text-primary">
                  {seriesHref ? "Schedule" : "Test Scheduling"}
                </Link>
                <span className="mx-1 text-slate-300">›</span>
                Marks entry
              </p>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#1a2b4b] leading-tight">
                {test.seriesLabel || test.title}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm leading-snug text-slate-500 max-w-3xl truncate">
                {metaBits.join(" · ")}
                {createdBy !== "—" ? ` · Created by ${createdBy}` : ""}
                {teacherName !== "—" ? ` · Teacher ${teacherName}` : ""}
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 max-w-[15rem]">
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
      </Card>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          title="Total Students"
          value={String(rows.length)}
          description="Students registered for this test"
          icon={Users}
          iconBg="hsl(var(--primary) / 0.1)"
          iconColor="hsl(var(--primary))"
        />
        <MetricCard
          title="Marks Entered"
          value={`${marksEnteredCount} / ${rows.length}`}
          description={`${marksPct}% completed`}
          icon={CheckCircle2}
          iconBg="#D1FAE5"
          iconColor="#059669"
        />
        <MetricCard
          title="Total Marks"
          value={String(totalMarks)}
          description="Per student"
          icon={FileText}
          iconBg="#EDE9FE"
          iconColor="#7C3AED"
        />
        <MetricCard
          title="Test Date & Time"
          value={schedule.time ? `${schedule.date} • ${schedule.time}` : schedule.date}
          description={assessmentLabel}
          icon={Calendar}
          iconBg="#FCE7F3"
          iconColor="#DB2777"
        />
      </div>

      <Card className="p-3 sm:p-4 shadow-sm border-border/80">
        <FilterToolbar>
          <div className="relative w-full min-w-0 sm:max-w-xl sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, father, roll..."
              className="h-10 pl-9"
            />
          </div>
          <select
            className={selectClass}
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            aria-label="Section filter"
          >
            <option value="">All Sections</option>
            {sectionOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <FilterToolbarActions>
            <AwardListButton
              testId={testId}
              size="default"
              label="Award list"
              className="h-10"
            />
            {canEnter && (
              <Button
                className="h-10 gap-2"
                onClick={handleSave}
                disabled={saveMut.isPending}
              >
                <Save className="h-4 w-4" />
                {saveMut.isPending ? "Saving…" : "Save marks"}
              </Button>
            )}
          </FilterToolbarActions>
        </FilterToolbar>
      </Card>

      <Card className="overflow-hidden shadow-sm border-border/80">
        {rows.length === 0 ? (
          <p className="p-10 text-sm text-center text-muted-foreground">
            No students enrolled in this test&apos;s subject.
          </p>
        ) : totalFiltered === 0 ? (
          <p className="p-10 text-sm text-center text-muted-foreground">
            No students match your search.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto overflow-y-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b">
                  <tr>
                    <th className="w-10 p-3 text-center">
                      <SquareCheckbox
                        checked={allPageSelected}
                        indeterminate={!allPageSelected && somePageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all on this page"
                      />
                    </th>
                    <th className="text-left p-3 font-medium w-10">#</th>
                    <th className="text-left p-3 font-medium min-w-[160px]">Student</th>
                    <th className="text-left p-3 font-medium min-w-[120px]">Father name</th>
                    <th className="text-left p-3 font-medium min-w-[110px]">Roll number</th>
                    <th className="text-left p-3 font-medium">Section</th>
                    <th className="text-center p-3 font-medium min-w-[9.5rem]">Attendance</th>
                    <th className="text-center p-3 font-medium min-w-[8.5rem]">
                      Obtained / Total
                    </th>
                    <th className="text-center p-3 font-medium w-[7rem]">Test paper</th>
                    <th className="text-left p-3 font-medium min-w-[140px]">Remarks</th>
                    <th className="text-right p-3 font-medium w-12">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row, idx) => {
                    const sid = row.student._id;
                    const cell = marks[sid] || {
                      obtained: "",
                      remarks: "",
                      isAbsent: false,
                    };
                    const isSelected = selectedIds.includes(sid);
                    const name = row.student.studentName;
                    const roll = row.student.rollNumber || "—";
                    const absent = cell.isAbsent || marksInputMeansAbsent(cell.obtained);
                    return (
                      <tr
                        key={sid}
                        className={cn(
                          "border-b last:border-0 hover:bg-muted/20",
                          isSelected && "bg-muted/40",
                        )}
                      >
                        <td className="w-10 p-3 text-center">
                          <SquareCheckbox
                            checked={isSelected}
                            onChange={() => toggleSelectOne(sid)}
                            aria-label={`Select ${name}`}
                          />
                        </td>
                        <td className="p-3 text-muted-foreground tabular-nums">
                          {(safePage - 1) * pageSize + idx + 1}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                              {initialOf(name)}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold capitalize leading-snug text-[#1a2b4b]">
                                {name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                Roll No: {roll}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-sm text-slate-600 whitespace-nowrap">
                          {row.student.fatherName || "—"}
                        </td>
                        <td className="p-3 whitespace-nowrap text-xs tabular-nums text-slate-500">
                          {roll}
                        </td>
                        <td className="p-3">
                          {row.student.sectionName ? (
                            <span
                              className={cn(
                                "inline-flex min-w-[1.75rem] items-center justify-center rounded-md border px-2 py-0.5 text-xs font-semibold",
                                sectionBadgeClass(row.student.sectionName),
                              )}
                            >
                              {row.student.sectionName}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="p-3 align-middle">
                          <div className="mx-auto flex justify-center">
                            {canEnter ? (
                              <MarksAbsentToggle
                                absent={absent}
                                disabled={!canEnter}
                                onChange={(nextAbsent) => {
                                  setMarks((m) => ({
                                    ...m,
                                    [sid]: {
                                      ...cell,
                                      isAbsent: nextAbsent,
                                      obtained: "",
                                      remarks: nextAbsent
                                        ? cell.remarks?.trim() || "Absent"
                                        : cell.remarks === "Absent"
                                          ? ""
                                          : cell.remarks,
                                    },
                                  }));
                                  if (nextAbsent) {
                                    const toggle = document.activeElement;
                                    if (toggle instanceof HTMLElement) {
                                      focusAdjacentMarksField(toggle, "next");
                                    }
                                  }
                                }}
                              />
                            ) : absent ? (
                              <AbsentBadge />
                            ) : (
                              <span className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-[#1a2b4b]">
                                Present
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 align-middle">
                          <div className="mx-auto flex h-9 w-fit items-center justify-center">
                            <label
                              className={cn(
                                "flex h-9 items-center gap-1.5 rounded-md border px-2.5 transition-colors focus-within:ring-2",
                                absent
                                  ? "border-red-200 bg-red-50/60 focus-within:border-red-300 focus-within:ring-red-500/15"
                                  : "border-border bg-background focus-within:border-primary/40 focus-within:ring-primary/15",
                              )}
                            >
                              <input
                                className={cn(
                                  "h-8 w-11 border-0 bg-transparent p-0 text-center text-sm tabular-nums outline-none [appearance:textfield] disabled:cursor-not-allowed disabled:opacity-50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                                  absent
                                    ? "font-semibold text-[#b91c1c] placeholder:font-semibold placeholder:text-[#b91c1c]"
                                    : "placeholder:text-muted-foreground/50",
                                )}
                                type="number"
                                min={0}
                                max={totalMarks}
                                step="any"
                                inputMode="decimal"
                                placeholder={absent ? "Ab" : "—"}
                                data-marks-field
                                value={cell.obtained}
                                disabled={!canEnter}
                                aria-label={`Obtained marks out of ${totalMarks}`}
                                onKeyDown={handleMarksFieldEnterKey}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const nextAbsent = marksInputMeansAbsent(raw);
                                  const next = nextAbsent
                                    ? ""
                                    : clampMarksInput(raw, totalMarks);
                                  setMarks((m) => ({
                                    ...m,
                                    [sid]: {
                                      ...cell,
                                      obtained: next,
                                      isAbsent: nextAbsent,
                                      remarks: nextAbsent
                                        ? cell.remarks?.trim() || "Absent"
                                        : cell.remarks === "Absent"
                                          ? ""
                                          : cell.remarks,
                                    },
                                  }));
                                }}
                              />
                              <span className="select-none text-xs tabular-nums text-muted-foreground">
                                / {totalMarks}
                              </span>
                            </label>
                          </div>
                        </td>
                        <td className="p-3 align-middle">
                          <TestPaperCapture
                            value={cell.testPaperImage}
                            disabled={!canEnter}
                            uploading={cell.uploadingPaper}
                            onPick={(file) => handleTestPaperUpload(sid, file)}
                            onClear={
                              canEnter
                                ? () =>
                                    setMarks((m) => ({
                                      ...m,
                                      [sid]: { ...cell, testPaperImage: undefined },
                                    }))
                                : undefined
                            }
                          />
                        </td>
                        <td className="p-3 align-middle">
                          <Input
                            className="h-9"
                            placeholder="Optional"
                            value={cell.remarks}
                            disabled={!canEnter}
                            onChange={(e) =>
                              setMarks((m) => ({
                                ...m,
                                [sid]: { ...cell, remarks: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="p-3 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground"
                                aria-label="Row actions"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEnter ? (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setMarks((m) => ({
                                      ...m,
                                      [sid]: {
                                        ...cell,
                                        obtained: "",
                                        remarks: "",
                                        isAbsent: false,
                                      },
                                    }));
                                  }}
                                >
                                  Clear marks
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem disabled>No actions</DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ListPagination
              page={safePage}
              totalPages={totalPages}
              total={totalFiltered}
              from={showingFrom}
              to={showingTo}
              pageSize={pageSize}
              onPageSizeChange={(n) => {
                setPageSize(n);
                setPage(1);
              }}
              onPageChange={setPage}
              noun="students"
            />
          </>
        )}
      </Card>
    </div>
  );
}
