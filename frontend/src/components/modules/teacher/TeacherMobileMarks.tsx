import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, ChevronRight, NotebookPen, PenLine } from "lucide-react";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { fetchAssessmentAssignments, fetchTeacherTestScope, type AssessmentAssignment, type MarksProgress } from "@/lib/configApi";
import { assessmentTypeLabel, fetchClassTests, type AcademyClassTest } from "@/lib/studentManagementApi";
import { classTestMarksHref, examMarksHref } from "@/lib/testExamsMenus";
import { cn, localYmd } from "@/lib/utils";

type Kind = "all" | "test" | "exam";

const idOf = (r: unknown) => (r && typeof r === "object" ? String((r as { _id?: string })._id || "") : String(r || ""));
const nameOf = (r: unknown, key: string) => (r && typeof r === "object" ? String((r as Record<string, unknown>)[key] || "") : "");

type Paper = {
  key: string;
  subjectId: string;
  subject: string;
  date: string;
  totalMarks?: number;
  progress?: MarksProgress | null;
  href: string | null;
};
type Item = {
  key: string;
  kind: "test" | "exam";
  title: string;
  typeLabel: string;
  classId: string;
  classLine: string;
  papers: Paper[];
  sortDate: string;
};

/** A paper shows to teachers from its test date onward (no date → shown). */
function isDue(date: string | undefined, today: string) {
  if (!date) return true;
  try {
    return localYmd(date) <= today;
  } catch {
    return true;
  }
}

/** Most recent paper date (YYYY-MM-DD) — today's tests sort first, then the latest ones. */
function latestYmd(dates: (string | undefined)[]) {
  let best = "";
  for (const d of dates) {
    if (!d) continue;
    let v = "";
    try {
      v = localYmd(d);
    } catch {
      v = "";
    }
    if (v > best) best = v;
  }
  return best;
}

function shortDate(v?: string) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  // Show the year when it is not this year, so a wrong-year date (e.g. 2026 for 2027) stands out.
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Teacher phone "Mark Exams": tests and exams in one list (like the parent app's Results), showing
 * only the subjects this teacher teaches, each with its marks-entry progress and an Enter marks button.
 */
export default function TeacherMobileMarks({ initialKind = "all" }: { initialKind?: Kind }) {
  const navigate = useNavigate();
  const { apiSessionId } = usePanelSession();
  const sid = apiSessionId || "";
  const [kind, setKind] = useState<Kind>(initialKind);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [classKey, setClassKey] = useState("all");

  const scopeQ = useQuery({
    queryKey: ["teacher-test-scope", sid],
    queryFn: () => fetchTeacherTestScope(sid),
    enabled: Boolean(sid),
    staleTime: 60_000,
  });
  const testsQ = useQuery({
    queryKey: ["assessment-assignments", sid, "test"],
    queryFn: () => fetchAssessmentAssignments(sid, { category: "test" }),
    enabled: Boolean(sid),
  });
  const examsQ = useQuery({
    queryKey: ["assessment-assignments", sid, "exam"],
    queryFn: () => fetchAssessmentAssignments(sid, { category: "exam" }),
    enabled: Boolean(sid),
  });
  const classTestsQ = useQuery({
    queryKey: ["class-tests", "", sid, "marks-list"],
    queryFn: () => fetchClassTests(undefined, undefined, sid),
    enabled: Boolean(sid),
  });

  const scope = useMemo(() => scopeQ.data?.assignments || [], [scopeQ.data?.assignments]);
  const subjectName = useMemo(() => new Map(scope.map((a) => [a.subjectId, a.subjectName])), [scope]);
  /** class:section → subject ids the teacher teaches there ("class:" = any section). */
  const allowed = (classId: string, sectionId: string) =>
    new Set(scope.filter((a) => a.classId === classId && (!sectionId || a.sectionId === sectionId)).map((a) => a.subjectId));

  const { items, upcoming } = useMemo(() => {
    const today = localYmd(new Date());
    let upcoming = 0;
    const out: Item[] = [];
    const linked = new Set<string>();
    const fromAssignment = (a: AssessmentAssignment) => {
      if (a.status !== "published") return;
      const classId = idOf(a.classId);
      const sectionId = idOf(a.sectionId);
      const mine = allowed(classId, sectionId);
      const papers: (Paper & { due: boolean })[] = (a.papers || [])
        .filter((p) => mine.has(idOf(p.subjectId)))
        .map((p, i) => {
          const subjectId = idOf(p.subjectId);
          if (p.classTestId) linked.add(String(p.classTestId));
          return {
            key: `${a._id}-${subjectId}-${i}`,
            subjectId,
            subject: nameOf(p.subjectId, "subjectName") || subjectName.get(subjectId) || "Subject",
            date: p.examDate || "",
            totalMarks: p.totalMarks,
            progress: p.marksProgress,
            due: isDue(p.examDate, today),
            href:
              a.category === "exam"
                ? a.examId
                  ? examMarksHref("teacher", a.examId, subjectId)
                  : null
                : p.classTestId
                  ? classTestMarksHref("teacher", String(p.classTestId))
                  : null,
          };
        });
      upcoming += papers.filter((p) => !p.due).length;
      const duePapers = papers.filter((p) => p.due).map(({ due: _due, ...p }) => p);
      if (!duePapers.length) return;
      const className = nameOf(a.classId, "className");
      const sectionName = nameOf(a.sectionId, "sectionName");
      out.push({
        key: a._id,
        kind: a.category,
        title: a.name,
        typeLabel: assessmentTypeLabel(a.assessmentType as never) || (a.category === "exam" ? "Exam" : "Test"),
        classId,
        classLine: [className, sectionName ? `Section ${sectionName}` : "All sections"].filter(Boolean).join(" · "),
        papers: duePapers,
        sortDate: latestYmd(duePapers.map((p) => p.date)),
      });
    };
    (testsQ.data?.assignments || []).forEach(fromAssignment);
    (examsQ.data?.assignments || []).forEach(fromAssignment);

    // Class tests created on their own (not from a published assessment).
    (classTestsQ.data || []).forEach((t: AcademyClassTest) => {
      if (linked.has(t._id) || t.assignmentId) return;
      const classId = idOf(t.classId);
      const sectionId = idOf(t.sectionId);
      const subjectId = idOf(t.subjectId);
      if (!allowed(classId, sectionId).has(subjectId)) return;
      if (!isDue(t.examDate, today)) {
        upcoming += 1;
        return;
      }
      out.push({
        key: `ct-${t._id}`,
        kind: "test",
        title: t.title,
        typeLabel: assessmentTypeLabel(t.assessmentType) || "Test",
        classId,
        classLine: [nameOf(t.classId, "className"), nameOf(t.sectionId, "sectionName") ? `Section ${nameOf(t.sectionId, "sectionName")}` : "All sections"].join(" · "),
        papers: [
          {
            key: t._id,
            subjectId,
            subject: nameOf(t.subjectId, "subjectName") || subjectName.get(subjectId) || "Subject",
            date: t.examDate,
            totalMarks: t.totalMarks,
            progress: t.marksProgress,
            href: classTestMarksHref("teacher", t._id),
          },
        ],
        sortDate: latestYmd([t.examDate]),
      });
    });
    return { items: out.sort((a, b) => b.sortDate.localeCompare(a.sortDate)), upcoming };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testsQ.data, examsQ.data, classTestsQ.data, scope, subjectName]);

  const pending = (p: Paper) => Boolean(p.progress && p.progress.expected > 0 && p.progress.left > 0);
  const classChips = useMemo(() => {
    const m = new Map<string, string>();
    scope.forEach((a) => m.set(a.classId, a.className));
    return [...m.entries()].sort((x, y) => x[1].localeCompare(y[1]));
  }, [scope]);

  const visible = items
    .filter((i) => kind === "all" || i.kind === kind)
    .filter((i) => classKey === "all" || i.classId === classKey)
    .filter((i) => !pendingOnly || i.papers.some(pending));
  const allPapers = items.flatMap((i) => i.papers);
  const toMark = allPapers.filter(pending);
  const studentsLeft = toMark.reduce((n, p) => n + (p.progress?.left || 0), 0);
  const loading = scopeQ.isLoading || testsQ.isLoading || examsQ.isLoading || classTestsQ.isLoading;

  return (
    <div className="-mt-2 space-y-3.5">
      <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
        <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20">
            <NotebookPen className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-white/75">Your subjects only</p>
            <p className="text-[18px] font-extrabold leading-tight">
              {loading ? "Loading…" : toMark.length ? `${toMark.length} paper${toMark.length === 1 ? "" : "s"} need marks` : "All marks entered"}
            </p>
          </div>
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Papers", loading ? "…" : allPapers.length],
              ["To mark", loading ? "…" : toMark.length],
              ["Students left", loading ? "…" : studentsLeft],
            ] as const
          ).map(([k, v]) => (
            <span key={k} className="rounded-2xl bg-white/15 px-1 py-2">
              <span className="block text-[19px] font-extrabold leading-none">{v}</span>
              <span className="mt-1 block text-[10.5px] font-bold text-white/80">{k}</span>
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

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Filter">
        <button
          type="button"
          aria-pressed={pendingOnly}
          onClick={() => setPendingOnly((v) => !v)}
          className={cn(
            "h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold",
            pendingOnly ? "bg-[#DC2626] text-white" : "border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
          )}
        >
          Marks missing
        </button>
        {classChips.length > 1
          ? [["all", "All my classes"] as [string, string], ...classChips].map(([k, label]) => (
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
            ))
          : null}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-[22px] bg-white" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-8 w-8 text-[#16A34A]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">{pendingOnly ? "No marks missing" : "Nothing to mark yet"}</p>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            {upcoming
              ? `${upcoming} upcoming paper${upcoming === 1 ? "" : "s"} will show here on the test date.`
              : "Published tests and exams for your subjects show here on the test date."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label="Assessments">
          {visible.map((i) => (
            <li key={i.key} className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
              <div className="px-4 pb-1 pt-3.5">
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
                      i.kind === "exam" ? "bg-[#EDE9FE] text-[#6D28D9]" : "bg-[#E0F2FE] text-[#0369A1]",
                    )}
                  >
                    {i.typeLabel}
                  </span>
                  {i.papers.some(pending) ? (
                    <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">Marks missing</span>
                  ) : (
                    <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">All entered</span>
                  )}
                </span>
                <p className="mt-2 text-[17px] font-extrabold leading-tight text-[#08215a]">
                  {i.title}
                  <span className="text-[#0863c5]"> · {i.classLine}</span>
                </p>
              </div>
              <ul className="px-4 pb-3">
                {i.papers.map((p) => {
                  const prog = p.progress;
                  const pct = prog?.expected ? Math.round((Math.min(prog.entered, prog.expected) / prog.expected) * 100) : 0;
                  const miss = pending(p);
                  return (
                    <li key={p.key} className="border-t border-[#F1F5F9] py-3 first:border-t-0">
                      <div className="flex items-center gap-2">
                        <span className={cn("min-w-0 flex-1 truncate text-[15px] font-extrabold", miss ? "text-[#DC2626]" : "text-[#111827]")}>{p.subject}</span>
                        {p.date ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#94A3B8]">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {shortDate(p.date)}
                          </span>
                        ) : null}
                      </div>
                      {prog && prog.expected > 0 ? (
                        <>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EEF2F6]">
                              <span className={cn("block h-full rounded-full", miss ? "bg-[#F59E0B]" : "bg-[#16A34A]")} style={{ width: `${pct}%` }} />
                            </span>
                            <span className="shrink-0 text-[12px] font-bold tabular-nums text-[#334155]">
                              {Math.min(prog.entered, prog.expected)}/{prog.expected} · {pct}%
                            </span>
                          </div>
                          <p className={cn("mt-0.5 text-[11.5px] font-semibold", miss ? "text-[#B91C1C]" : "text-[#15803D]")}>
                            {miss ? `${prog.left} student${prog.left === 1 ? "" : "s"} left to enter` : "All marks entered"}
                            {p.totalMarks ? ` · out of ${p.totalMarks}` : ""}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-[12px] font-medium text-[#94A3B8]">No students on this paper</p>
                      )}
                      {p.href ? (
                        <button
                          type="button"
                          onClick={() => navigate(p.href!)}
                          className={cn(
                            "mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold",
                            miss ? "bg-[#0867cc] text-white" : "border border-[#BFDBFE] bg-[#EFF6FF] text-[#0867cc]",
                          )}
                        >
                          <PenLine className="h-4 w-4" />
                          {miss ? "Enter marks" : "View / edit marks"}
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {!loading && visible.length > 0 && upcoming > 0 ? (
        <p className="px-1 text-center text-[12.5px] font-semibold text-[#64748B]">
          {upcoming} upcoming paper{upcoming === 1 ? "" : "s"} will show here on the test date.
        </p>
      ) : null}
    </div>
  );
}
