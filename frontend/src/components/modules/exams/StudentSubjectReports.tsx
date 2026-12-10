import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, ChevronDown, Download, Eye, FileText, Loader2, Percent } from "lucide-react";
import {
  fetchStudentSubjectReport,
  fetchStudentSubjectReportPdf,
  type StudentSubjectReport,
} from "@/lib/studentManagementApi";
import { previewOrDownloadPdf, prefersPdfPreview } from "@/lib/downloadFile";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";

const fmtDay = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/**
 * A student's subjects with every test and exam and a PDF per subject. Teachers get only the
 * subjects they teach (the server filters); admins get all of the student's subjects.
 */
export default function StudentSubjectReports({ studentId, studentName }: { studentId: string; studentName: string }) {
  const student = { _id: studentId, studentName };
  const { toast } = useToast();
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const preview = prefersPdfPreview();
  const [openId, setOpenId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const phone = usePhoneLayout();
  const q = useQuery({
    queryKey: ["student-subject-report", student._id],
    queryFn: () => fetchStudentSubjectReport(student._id),
  });
  const download = async (sub: StudentSubjectReport["subjects"][number]) => {
    setDownloading(sub.subjectId);
    try {
      const name = `${student.studentName} - ${sub.subjectName} report.pdf`.replace(/[/:*?"<>|\\]+/g, " ");
      const how = await previewOrDownloadPdf(() => fetchStudentSubjectReportPdf(student._id, sub.subjectId), name);
      if (how === "download") toast({ title: "Downloaded", description: name });
    } catch (e) {
      toast({ title: "Report not available", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setDownloading(null);
    }
  };

  if (!phone) {
    return (
      <DesktopSubjects
        q={q}
        isTeacher={isTeacher}
        preview={preview}
        openId={openId}
        setOpenId={setOpenId}
        downloading={downloading}
        onReport={(sub) => void download(sub)}
      />
    );
  }

  return (
    <section className="mt-4" aria-label="Subjects">
      <p className="mb-2 px-1 text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">
        {isTeacher ? "Your subjects — tests & exams" : "Subjects — tests & exams"}
      </p>
      {q.isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-[18px] bg-[#F1F5F9]" />
          ))}
        </div>
      ) : q.isError ? (
        <p className="rounded-2xl bg-red-50 px-4 py-4 text-center text-[13px] font-semibold text-red-700">
          {(q.error as Error)?.message || "Could not load subjects."}
        </p>
      ) : !q.data?.subjects.length ? (
        <p className="rounded-2xl bg-[#F8FAFC] px-4 py-5 text-center text-[13px] font-semibold text-[#64748B]">{isTeacher ? "None of your subjects are taken by this student." : "No subjects found for this student."}</p>
      ) : (
        <ul className="space-y-2">
          {q.data.subjects.map((sub) => {
            const open = openId === sub.subjectId;
            const has = sub.items.length > 0;
            const pct = sub.pct ?? 0;
            return (
              <li key={sub.subjectId} className="overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : sub.subjectId)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EAF2FD] text-[#0867cc]">
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-extrabold text-[#0F172A]">{sub.subjectName}</span>
                    <span className="block text-[12px] font-semibold text-[#64748B]">
                      {has ? `${sub.tests} test${sub.tests === 1 ? "" : "s"} · ${sub.exams} exam${sub.exams === 1 ? "" : "s"}` : "No marks yet"}
                    </span>
                    {has ? (
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF2F7]">
                        <span
                          className={cn("block h-full rounded-full", pct >= 60 ? "bg-[#16A34A]" : pct >= 40 ? "bg-[#F59E0B]" : "bg-[#EF4444]")}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </span>
                    ) : null}
                  </span>
                  {has ? (
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-extrabold text-[#0F172A]">{sub.pct}%</span>
                      <span className="block text-[11.5px] font-bold text-[#0867cc]">Grade {sub.grade}</span>
                    </span>
                  ) : null}
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#94A3B8] transition-transform", open && "rotate-180")} />
                </button>
                {open ? (
                  <div className="border-t border-[#EEF2F6] px-3.5 pb-3.5 pt-2">
                    {has ? (
                      <ul className="divide-y divide-[#F1F5F9]" aria-label={`${sub.subjectName} marks`}>
                        {sub.items.map((it, i) => (
                          <li key={i} className="flex items-center gap-2 py-2">
                            <span
                              className={cn(
                                "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase",
                                it.kind === "exam" ? "bg-[#EDE9FE] text-[#6D28D9]" : "bg-[#E0F2FE] text-[#0369A1]",
                              )}
                            >
                              {it.kind}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-bold text-[#0F172A]">{it.title}</span>
                              <span className="block text-[11.5px] text-[#64748B]">{fmtDay(it.date)}</span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className={cn("block text-[13px] font-extrabold", it.absent ? "text-[#DC2626]" : "text-[#0F172A]")}>
                                {it.absent ? "Absent" : `${it.obtained}/${it.total}`}
                              </span>
                              {!it.absent && it.pct != null ? <span className="block text-[11.5px] font-semibold text-[#64748B]">{it.pct}%</span> : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="py-2 text-[12.5px] text-[#64748B]">No tests or exams recorded yet.</p>
                    )}
                    <button
                      type="button"
                      onClick={() => void download(sub)}
                      disabled={!has || downloading === sub.subjectId}
                      className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[13.5px] font-bold text-white disabled:opacity-50"
                    >
                      {downloading === sub.subjectId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      {downloading === sub.subjectId
                        ? preview ? "Opening…" : "Downloading…"
                        : `${preview ? "View" : "Download"} ${sub.subjectName} report (PDF)`}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}


type ReportSubject = StudentSubjectReport["subjects"][number];
const CARD = "rounded-xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";
const pctTone = (p: number) => (p >= 60 ? "bg-emerald-500" : p >= 40 ? "bg-amber-500" : "bg-rose-500");
const gradeTone = (p: number) =>
  p >= 60 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : p >= 40 ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-rose-50 text-rose-700 ring-rose-200";

/** Desktop: summary tiles + a subjects table; "View marks" opens that subject's tests and exams. */
function DesktopSubjects({
  q,
  isTeacher,
  preview,
  openId,
  setOpenId,
  downloading,
  onReport,
}: {
  q: { isLoading: boolean; isError: boolean; error: unknown; data?: StudentSubjectReport };
  isTeacher: boolean;
  preview: boolean;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  downloading: string | null;
  onReport: (sub: ReportSubject) => void;
}) {
  if (q.isLoading) {
    return (
      <div className="space-y-3" aria-label="Subjects">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-xl bg-slate-100" />)}
        </div>
        <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
      </div>
    );
  }
  if (q.isError) {
    return (
      <p className="rounded-xl bg-red-50 px-4 py-4 text-sm font-medium text-red-700" aria-label="Subjects">
        {(q.error as Error)?.message || "Could not load subjects."}
      </p>
    );
  }
  const subjects = q.data?.subjects || [];
  if (!subjects.length) {
    return (
      <section aria-label="Subjects" className={cn(CARD, "flex flex-col items-center px-6 py-12 text-center")}>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <BookOpen className="h-7 w-7" />
        </span>
        <p className="mt-3 text-base font-semibold text-[#1a2b4b]">
          {isTeacher ? "None of your subjects are taken by this student" : "No subjects found for this student"}
        </p>
        <p className="mt-1 max-w-md text-sm text-slate-500">
          {isTeacher
            ? "This student isn't enrolled in any subject you teach in their class."
            : "The student isn't enrolled in any subjects yet and has no test or exam marks. Add subjects in the Enrollment tab, or enter marks, and they will appear here."}
        </p>
      </section>
    );
  }

  const withMarks = subjects.filter((s) => s.items.length);
  const tests = subjects.reduce((n, s) => n + s.tests, 0);
  const exams = subjects.reduce((n, s) => n + s.exams, 0);
  const obt = withMarks.reduce((n, s) => n + s.obtained, 0);
  const tot = withMarks.reduce((n, s) => n + s.total, 0);
  const overall = tot ? Math.round((obt / tot) * 1000) / 10 : null;
  const tiles = [
    { label: isTeacher ? "Your subjects" : "Subjects", value: subjects.length, hint: `${withMarks.length} with marks`, Icon: BookOpen, tone: "bg-blue-50 text-blue-600" },
    { label: "Tests", value: tests, hint: "Class tests recorded", Icon: FileText, tone: "bg-emerald-50 text-emerald-600" },
    { label: "Exams", value: exams, hint: "Exam papers recorded", Icon: CalendarDays, tone: "bg-violet-50 text-violet-600" },
    { label: "Overall", value: overall == null ? "—" : `${overall}%`, hint: tot ? `${obt} / ${tot} marks` : "No marks yet", Icon: Percent, tone: "bg-amber-50 text-amber-600" },
  ];

  return (
    <section className="space-y-3" aria-label="Subjects">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={cn(CARD, "flex items-center gap-3 p-4")}>
            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", t.tone)}>
              <t.Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{t.label}</p>
              <p className="text-xl font-bold leading-tight text-[#1a2b4b] tabular-nums">{t.value}</p>
              <p className="truncate text-xs text-slate-500">{t.hint}</p>
            </div>
          </div>
        ))}
      </div>

      <div className={cn(CARD, "overflow-hidden")}>
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold text-[#1a2b4b]">{isTeacher ? "Your subjects — tests & exams" : "Subjects — tests & exams"}</p>
          <p className="text-xs text-slate-500">Open a subject to see every test and exam, or view its report.</p>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold">Subject</th>
              <th className="px-3 py-2.5 text-center font-semibold">Tests</th>
              <th className="px-3 py-2.5 text-center font-semibold">Exams</th>
              <th className="px-3 py-2.5 text-center font-semibold">Marks</th>
              <th className="w-[22%] px-3 py-2.5 text-left font-semibold">Percentage</th>
              <th className="px-3 py-2.5 text-center font-semibold">Grade</th>
              <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((sub) => {
              const open = openId === sub.subjectId;
              const has = sub.items.length > 0;
              const p = sub.pct ?? 0;
              const busy = downloading === sub.subjectId;
              return (
                <Fragment key={sub.subjectId}>
                  <tr className={cn("border-t", open && "bg-primary/[0.03]")}>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2.5 font-semibold text-[#1a2b4b]">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <BookOpen className="h-4 w-4" />
                        </span>
                        {sub.subjectName}
                        {sub.subjectCode ? <span className="font-mono text-xs font-normal text-slate-400">{sub.subjectCode}</span> : null}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center tabular-nums">{sub.tests}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{sub.exams}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{has ? `${sub.obtained} / ${sub.total}` : "—"}</td>
                    <td className="px-3 py-3">
                      {has ? (
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className={cn("h-full rounded-full", pctTone(p))} style={{ width: `${Math.min(100, p)}%` }} />
                          </div>
                          <span className="w-12 text-right font-semibold tabular-nums">{sub.pct}%</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">No marks yet</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {has ? <span className={cn("inline-flex min-w-[36px] justify-center rounded-md px-2 py-0.5 text-xs font-bold ring-1", gradeTone(p))}>{sub.grade}</span> : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenId(open ? null : sub.subjectId)}
                          disabled={!has}
                          aria-expanded={open}
                          className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
                          {open ? "Hide marks" : "View marks"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onReport(sub)}
                          disabled={!has || busy}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
                          title={`${preview ? "View" : "Download"} ${sub.subjectName} report (PDF)`}
                        >
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : preview ? <Eye className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                          {preview ? "View report" : "Download"}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {open ? (
                    <tr className="bg-primary/[0.03]">
                      <td colSpan={7} className="px-4 pb-4 pt-0">
                        <table className="w-full overflow-hidden rounded-lg text-sm ring-1 ring-slate-200" aria-label={`${sub.subjectName} marks`}>
                          <thead className="bg-white text-xs text-slate-500">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium">#</th>
                              <th className="px-3 py-2 text-left font-medium">Assessment</th>
                              <th className="px-3 py-2 text-left font-medium">Type</th>
                              <th className="px-3 py-2 text-left font-medium">Date</th>
                              <th className="px-3 py-2 text-center font-medium">Marks</th>
                              <th className="px-3 py-2 text-center font-medium">%</th>
                            </tr>
                          </thead>
                          <tbody className="bg-white">
                            {sub.items.map((it, i) => (
                              <tr key={i} className="border-t">
                                <td className="px-3 py-2 text-slate-400">{i + 1}</td>
                                <td className="px-3 py-2 font-medium text-[#1a2b4b]">{it.title}</td>
                                <td className="px-3 py-2">
                                  <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", it.kind === "exam" ? "bg-violet-50 text-violet-700" : "bg-sky-50 text-sky-700")}>
                                    {it.kind}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-slate-500">{fmtDay(it.date)}</td>
                                <td className={cn("px-3 py-2 text-center font-semibold tabular-nums", it.absent && "text-rose-600")}>
                                  {it.absent ? "Absent" : `${it.obtained} / ${it.total}`}
                                </td>
                                <td className="px-3 py-2 text-center tabular-nums text-slate-600">{it.absent || it.pct == null ? "—" : `${it.pct}%`}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
