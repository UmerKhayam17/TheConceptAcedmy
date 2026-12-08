import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, ChevronDown, Download, FileText, Sparkles } from "lucide-react";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { useToast } from "@/hooks/use-toast";
import { fetchAssessmentDateSheet, fetchAssessmentDateSheetPdf, type DateSheetRow } from "@/lib/configApi";
import { downloadBlobFile } from "@/lib/downloadFile";
import { fetchTeacherAssignments } from "@/lib/timetableApi";
import { localTodayYmd } from "@/lib/localDate";
import { buildDateSheetBatches, dateSheetPrintParams, type DateSheetBatch } from "@/components/modules/exams/dateSheetBatch";
import { cn } from "@/lib/utils";

type Kind = "all" | "test" | "exam";

const ymdOf = (v?: string) => String(v || "").slice(0, 10);
const refId = (r: unknown) => (r && typeof r === "object" ? String((r as { _id?: string })._id || "") : String(r || ""));

function parts(ymd: string) {
  const d = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(d.getTime())) return { day: "—", month: "", weekday: "", full: ymd };
  return {
    day: String(d.getDate()),
    month: d.toLocaleDateString("en-GB", { month: "short" }),
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }),
    full: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  };
}
function shortRange(from: string, to: string) {
  const a = parts(ymdOf(from));
  const b = parts(ymdOf(to || from));
  if (!to || ymdOf(from) === ymdOf(to)) return `${a.day} ${a.month}`;
  return a.month === b.month ? `${a.day} – ${b.day} ${b.month}` : `${a.day} ${a.month} – ${b.day} ${b.month}`;
}
function daysFromToday(ymd: string, today: string) {
  return Math.round((new Date(`${ymd}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
}
function whenLabel(n: number) {
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return `In ${n} days`;
}
function classLine(b: { className?: string; sectionName?: string }) {
  const section = b.sectionName && b.sectionName !== "—" ? `Section ${b.sectionName}` : "All sections";
  return [b.className, section].filter(Boolean).join(" · ");
}
function batchState(b: DateSheetBatch, today: string): "upcoming" | "ongoing" | "done" {
  const from = ymdOf(b.dateFrom);
  const to = ymdOf(b.dateTo || b.dateFrom);
  if (to < today) return "done";
  if (from <= today) return "ongoing";
  return "upcoming";
}
const STATE = {
  upcoming: { label: "Upcoming", cls: "bg-[#DBEAFE] text-[#0867cc]" },
  ongoing: { label: "In progress", cls: "bg-[#DCFCE7] text-[#15803D]" },
  done: { label: "Completed", cls: "bg-[#F1F5F9] text-[#64748B]" },
};

/** Teacher phone date sheet: next paper, then each test / exam as a card with its paper timeline. */
export default function TeacherMobileDateSheet() {
  const { toast } = useToast();
  const { apiSessionId } = usePanelSession();
  const today = localTodayYmd();
  const [kind, setKind] = useState<Kind>("all");
  const [classKey, setClassKey] = useState("all");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);

  const sheetQ = useQuery({
    queryKey: ["assessment-date-sheet", apiSessionId, "", ""],
    queryFn: () => fetchAssessmentDateSheet(apiSessionId!, {}),
    enabled: Boolean(apiSessionId),
    retry: false,
  });
  const assignmentsQ = useQuery({
    queryKey: ["my-teacher-assignments", apiSessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId: apiSessionId! }),
    enabled: Boolean(apiSessionId),
    staleTime: 60_000,
  });
  const mySubjects = useMemo(
    () => new Set((assignmentsQ.data || []).map((a) => `${refId(a.class)}:${refId(a.section)}:${refId(a.subject)}`)),
    [assignmentsQ.data],
  );
  const isMine = (r: DateSheetRow) => mySubjects.has(`${r.classId}:${r.sectionId}:${r.subjectId}`);

  // Only the teacher's own classes: a paper for the whole class counts when the teacher teaches
  // any section of it; a section paper only for that section.
  const myClasses = useMemo(() => {
    const classes = new Set<string>();
    const sections = new Set<string>();
    for (const a of assignmentsQ.data || []) {
      classes.add(refId(a.class));
      sections.add(`${refId(a.class)}:${refId(a.section)}`);
    }
    return { classes, sections };
  }, [assignmentsQ.data]);
  const allRows = useMemo(
    () =>
      (sheetQ.data?.rows || []).filter((r) =>
        r.sectionId ? myClasses.sections.has(`${r.classId}:${r.sectionId}`) : myClasses.classes.has(String(r.classId)),
      ),
    [sheetQ.data?.rows, myClasses],
  );
  const classChips = useMemo(() => {
    const m = new Map<string, string>();
    allRows.forEach((r) => m.set(`${r.classId}:${r.sectionId}`, classLine(r) || "Class"));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [allRows]);

  const rows = useMemo(
    () =>
      allRows.filter(
        (r) => (kind === "all" || r.category === kind) && (classKey === "all" || `${r.classId}:${r.sectionId}` === classKey),
      ),
    [allRows, kind, classKey],
  );

  const batches = useMemo(() => {
    const list = buildDateSheetBatches(rows);
    const rank = { ongoing: 0, upcoming: 1, done: 2 } as const;
    return list.sort((a, b) => {
      const sa = batchState(a, today);
      const sb = batchState(b, today);
      if (sa !== sb) return rank[sa] - rank[sb];
      return sa === "done" ? ymdOf(b.dateFrom).localeCompare(ymdOf(a.dateFrom)) : ymdOf(a.dateFrom).localeCompare(ymdOf(b.dateFrom));
    });
  }, [rows, today]);

  const nextPaper = useMemo(
    () =>
      [...rows]
        .filter((r) => ymdOf(r.examDate) >= today)
        .sort((a, b) => ymdOf(a.examDate).localeCompare(ymdOf(b.examDate)) || Number(isMine(b)) - Number(isMine(a)))[0],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, today, mySubjects],
  );

  const expanded = openKey ?? batches.find((b) => batchState(b, today) !== "done")?.key ?? null;

  const download = async (b: DateSheetBatch) => {
    if (!apiSessionId) return;
    setPrinting(b.key);
    try {
      const { params } = dateSheetPrintParams(apiSessionId, b);
      const blob = await fetchAssessmentDateSheetPdf(apiSessionId, params);
      const name = `Date sheet - ${b.title} - ${[b.className, b.sectionName].filter(Boolean).join(" ")}.pdf`;
      await downloadBlobFile(blob, name);
      toast({ title: "Downloaded", description: name });
    } catch (err) {
      toast({ title: "Download failed", description: err instanceof Error ? err.message : "Try again.", variant: "destructive" });
    } finally {
      setPrinting(null);
    }
  };

  return (
    <div className="-mt-2 space-y-3.5">
      {/* Filters */}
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
      {classChips.length > 1 ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Class">
          {[["all", "All my classes"] as [string, string], ...classChips].map(([k, label]) => (
            <button
              key={k}
              type="button"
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

      {/* Next paper */}
      {nextPaper ? (
        <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
          <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
          <p className="relative flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.1em] text-white/80">
            <Sparkles className="h-3.5 w-3.5" /> Next paper
          </p>
          <div className="relative mt-2 flex items-center gap-3.5">
            <span className="grid h-[68px] w-[60px] shrink-0 place-items-center rounded-2xl bg-white text-center text-[#0739ac]">
              <span>
                <span className="block text-[11px] font-bold uppercase">{parts(ymdOf(nextPaper.examDate)).month}</span>
                <span className="block text-[26px] font-extrabold leading-none">{parts(ymdOf(nextPaper.examDate)).day}</span>
                <span className="block text-[10.5px] font-bold">{parts(ymdOf(nextPaper.examDate)).weekday}</span>
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[20px] font-extrabold leading-tight">{nextPaper.subjectName}</span>
              <span className="mt-0.5 block truncate text-[13px] font-semibold text-white/85">
                {nextPaper.testName} · {classLine(nextPaper)}
              </span>
              <span className="mt-1.5 inline-flex rounded-full bg-white px-2.5 py-0.5 text-[12px] font-extrabold text-[#0739ac]">
                {whenLabel(daysFromToday(ymdOf(nextPaper.examDate), today))}
              </span>
            </span>
          </div>
        </section>
      ) : null}

      {/* Batches */}
      {sheetQ.isLoading || assignmentsQ.isLoading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[22px] bg-white" />
          ))}
        </div>
      ) : sheetQ.isError ? (
        <p className="rounded-2xl bg-red-50 px-4 py-6 text-center text-[14px] font-semibold text-red-700">
          {(sheetQ.error as Error)?.message || "Could not load the date sheet."}
        </p>
      ) : batches.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <CalendarDays className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">No date sheet published yet</p>
          <p className="mt-0.5 text-[13px] text-[#64748B]">Published tests and exams for your classes will show here.</p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label="Date sheets">
          {batches.map((b) => {
            const state = batchState(b, today);
            const open = expanded === b.key;
            const papers = [...b.papers].sort((x, y) => ymdOf(x.examDate).localeCompare(ymdOf(y.examDate)));
            return (
              <li key={b.key} className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
                <button type="button" onClick={() => setOpenKey(open ? "" : b.key)} aria-expanded={open} className="w-full px-4 py-3.5 text-left">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
                        b.category === "exam" ? "bg-[#EDE9FE] text-[#6D28D9]" : "bg-[#E0F2FE] text-[#0369A1]",
                      )}
                    >
                      {b.typeLabel || (b.category === "exam" ? "Exam" : "Test")}
                    </span>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", STATE[state].cls)}>{STATE[state].label}</span>
                    <ChevronDown className={cn("ml-auto h-5 w-5 text-[#94A3B8] transition-transform", open && "rotate-180")} />
                  </div>
                  <p className="mt-2 text-[17px] font-extrabold leading-tight text-[#08215a]">{b.title}</p>
                  <p className="mt-0.5 text-[13px] font-semibold text-[#0863c5]">{classLine(b)}</p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                    {[
                      ["Dates", shortRange(b.dateFrom, b.dateTo)],
                      ["Subjects", String(b.papers.length)],
                      ["Total marks", String(b.totalMarks || "—")],
                    ].map(([k, v]) => (
                      <span key={k} className="rounded-xl bg-[#F8FAFC] px-1 py-2">
                        <span className="block truncate text-[14px] font-extrabold text-[#0F172A]">{v}</span>
                        <span className="block text-[10.5px] font-bold text-[#94A3B8]">{k}</span>
                      </span>
                    ))}
                  </div>
                </button>

                {open ? (
                  <div className="border-t border-[#EEF2F6] px-4 pb-4 pt-1">
                    <ol className="relative">
                      {papers.map((r, i) => {
                        const ymd = ymdOf(r.examDate);
                        const d = parts(ymd);
                        const isToday = ymd === today;
                        const past = ymd < today;
                        const mine = isMine(r);
                        return (
                          <li key={`${r.subjectId}-${ymd}-${i}`} className={cn("flex gap-3 border-t border-[#F1F5F9] py-3 first:border-t-0", past && "opacity-60")}>
                            <span
                              className={cn(
                                "grid h-[58px] w-[52px] shrink-0 place-items-center rounded-2xl text-center",
                                isToday ? "bg-[#16A34A] text-white" : mine ? "bg-[#0867cc] text-white" : "bg-[#EFF6FF] text-[#0867cc]",
                              )}
                            >
                              <span>
                                <span className="block text-[10px] font-bold uppercase">{d.month}</span>
                                <span className="block text-[20px] font-extrabold leading-none">{d.day}</span>
                                <span className="block text-[10px] font-bold">{d.weekday}</span>
                              </span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[15px] font-extrabold text-[#111827]">{r.subjectName}</span>
                                {mine ? (
                                  <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[10.5px] font-bold text-[#0867cc]">Your subject</span>
                                ) : null}
                                {isToday ? <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10.5px] font-bold text-[#15803D]">Today</span> : null}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1 text-[12.5px] font-semibold text-[#64748B]">
                                <BookOpen className="h-3.5 w-3.5" />
                                {r.totalMarks ? `${r.totalMarks} marks` : "Marks not set"}
                              </span>
                              {r.syllabus ? (
                                <span className="mt-1 line-clamp-2 flex gap-1 text-[12.5px] text-[#475569]">
                                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                                  {r.syllabus}
                                </span>
                              ) : (
                                <span className="mt-1 block text-[12px] italic text-[#94A3B8]">No syllabus added yet</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                    <button
                      type="button"
                      onClick={() => void download(b)}
                      disabled={printing === b.key}
                      className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F04444] text-sm font-semibold text-white disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      {printing === b.key ? "Downloading…" : "Download PDF"}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
