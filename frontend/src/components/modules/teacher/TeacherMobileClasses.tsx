import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  GraduationCap,
  Loader2,
  Hash,
  Phone,
  Search,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import {
  fetchAcademyStudents,
  fetchClassSubjectReportPdf,
  fetchStudentSubjectReport,
  fetchStudentSubjectReportPdf,
  resolveUploadUrl,
  type AcademyStudent,
  type StudentSubjectReport,
} from "@/lib/studentManagementApi";
import { downloadBlobFile } from "@/lib/downloadFile";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export type MobileClassRow = {
  key: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjects: { subjectId: string; subjectName: string; subjectCode: string }[];
};

/** Card colours cycle so each class is easy to tell apart. */
const THEMES = [
  { bg: "linear-gradient(135deg,#0739ac,#0873ed)", chip: "bg-white/20" },
  { bg: "linear-gradient(135deg,#005a4e,#0f9d7a)", chip: "bg-white/20" },
  { bg: "linear-gradient(135deg,#5b20c5,#8b5cf6)", chip: "bg-white/20" },
  { bg: "linear-gradient(135deg,#c2410c,#f59e0b)", chip: "bg-white/20" },
  { bg: "linear-gradient(135deg,#be185d,#ec4899)", chip: "bg-white/20" },
];

function classTitle(name: string) {
  return /^class\b/i.test(name) ? name : `Class ${name}`;
}

function initials(name: string) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function useClassStudents(row: MobileClassRow | null) {
  const { apiSessionId } = usePanelSession();
  return useQuery({
    queryKey: ["teacher-mobile-class-students", apiSessionId, row?.classId, row?.sectionId],
    // The server returns at most 100 students per page, so load every page of the class.
    queryFn: async () => {
      const all: AcademyStudent[] = [];
      for (let page = 1; page <= 20; page += 1) {
        const res = await fetchAcademyStudents({
          page,
          limit: 100,
          classId: row!.classId,
          sectionId: row!.sectionId || undefined,
          sessionId: apiSessionId,
        });
        all.push(...res.students);
        const total = res.pagination?.total ?? all.length;
        if (!res.students.length || all.length >= total) break;
      }
      return all;
    },
    enabled: Boolean(row && apiSessionId),
    staleTime: 60_000,
  });
}

function ClassCard({ row, index, onOpen }: { row: MobileClassRow; index: number; onOpen: () => void }) {
  const theme = THEMES[index % THEMES.length];
  const { apiSessionId } = usePanelSession();
  const countQ = useQuery({
    queryKey: ["teacher-mobile-class-count", apiSessionId, row.classId, row.sectionId],
    queryFn: () =>
      fetchAcademyStudents({
        page: 1,
        limit: 1,
        classId: row.classId,
        sectionId: row.sectionId || undefined,
        sessionId: apiSessionId,
      }),
    enabled: Boolean(apiSessionId),
    staleTime: 60_000,
  });
  const count = countQ.data?.pagination?.total ?? countQ.data?.students?.length;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative w-full overflow-hidden rounded-[24px] p-4 text-left text-white shadow-[0_10px_24px_#123f8238] active:scale-[0.99]"
      style={{ background: theme.bg }}
    >
      <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
      <span className="pointer-events-none absolute -bottom-12 right-14 h-24 w-24 rounded-full border-[10px] border-white/10" />
      <div className="relative flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20">
          <GraduationCap className="h-6 w-6" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[21px] font-extrabold leading-tight">{classTitle(row.className)}</span>
          <span className="mt-0.5 block text-[14px] font-bold text-white/85">
            Section {row.sectionName || "—"}
          </span>
        </span>
        <ChevronRight className="mt-3 h-5 w-5 shrink-0 text-white/80" />
      </div>
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {row.subjects.map((s) => (
          <span key={s.subjectId} className={cn("rounded-full px-2.5 py-1 text-[12px] font-bold", theme.chip)}>
            {s.subjectName}
          </span>
        ))}
      </div>
      <div className="relative mt-3 flex items-center justify-between border-t border-white/20 pt-3 text-[13px] font-bold">
        <span className="inline-flex items-center gap-1.5">
          <UsersRound className="h-4 w-4" />
          {count == null ? "Loading students…" : `${count} student${count === 1 ? "" : "s"}`}
        </span>
        <span className="rounded-full bg-white px-3 py-1 text-[12px] font-extrabold text-[#0739ac]">View students</span>
      </div>
    </button>
  );
}

function StudentAvatar({ student, size = "h-12 w-12" }: { student: AcademyStudent; size?: string }) {
  const photo = student.photoImage ? resolveUploadUrl(student.photoImage) : "";
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#DBEAFE] bg-[#EFF6FF] text-[15px] font-extrabold text-[#0863c5]",
        size,
      )}
    >
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials(student.studentName)}
    </span>
  );
}

const fmtDay = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Student sheet: every subject the student takes, with its tests and exams and a PDF per subject. */
function StudentSubjects({ student }: { student: AcademyStudent }) {
  const { toast } = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["student-subject-report", student._id],
    queryFn: () => fetchStudentSubjectReport(student._id),
  });
  const download = async (sub: StudentSubjectReport["subjects"][number]) => {
    setDownloading(sub.subjectId);
    try {
      const blob = await fetchStudentSubjectReportPdf(student._id, sub.subjectId);
      const name = `${student.studentName} - ${sub.subjectName} report.pdf`.replace(/[/:*?"<>|\\]+/g, " ");
      await downloadBlobFile(blob, name);
      toast({ title: "Downloaded", description: name });
    } catch (e) {
      toast({ title: "Download failed", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <section className="mt-4" aria-label="Subjects">
      <p className="mb-2 px-1 text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">Your subjects — tests & exams</p>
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
        <p className="rounded-2xl bg-[#F8FAFC] px-4 py-5 text-center text-[13px] font-semibold text-[#64748B]">None of your subjects are taken by this student.</p>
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
                      {downloading === sub.subjectId ? "Downloading…" : `Download ${sub.subjectName} report (PDF)`}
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

function StudentSheet({ student, row, onClose }: { student: AcademyStudent | null; row: MobileClassRow; onClose: () => void }) {
  const phone = student?.phone || student?.contactPhoneRes || "";
  const details: [string, string][] = student
    ? [
        ["Roll number", student.rollNumber || "—"],
        ["Student ID", student.studentId || "—"],
        ["Father name", student.fatherName || "—"],
        ...(student.guardianName && student.guardianName !== student.fatherName
          ? ([["Guardian", `${student.guardianName}${student.guardianRelation ? ` (${student.guardianRelation})` : ""}`]] as [string, string][])
          : []),
        ["Class", `${classTitle(row.className)} · Section ${row.sectionName || "—"}`],
        ["Gender", student.gender ? student.gender[0]!.toUpperCase() + student.gender.slice(1) : "—"],
        ["Phone", phone || "—"],
      ]
    : [];
  return (
    <Sheet open={Boolean(student)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[28px] px-5 pb-[max(1.5rem,var(--safe-bottom))] pt-6">
        {student ? (
          <>
            <SheetHeader className="items-center text-center">
              <StudentAvatar student={student} size="h-20 w-20 text-[24px]" />
              <SheetTitle className="mt-2 text-[21px] font-extrabold text-[#08215a]">{student.studentName}</SheetTitle>
              <SheetDescription className="text-[13px] font-semibold text-[#0863c5]">
                {classTitle(row.className)} · Section {row.sectionName || "—"}
              </SheetDescription>
            </SheetHeader>
            <dl className="mt-4 overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white">
              {details.map(([k, v], i) => (
                <div key={k} className={cn("flex items-center justify-between gap-3 px-4 py-3", i > 0 && "border-t border-[#EEF2F6]")}>
                  <dt className="text-[13px] font-semibold text-[#64748B]">{k}</dt>
                  <dd className="min-w-0 truncate text-right text-[14px] font-bold text-[#0F172A]">{v}</dd>
                </div>
              ))}
            </dl>
            <StudentSubjects student={student} />
            {phone ? (
              <a
                href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] text-[15px] font-extrabold text-white shadow-[0_8px_18px_#16a34a40]"
              >
                <Phone className="h-5 w-5" /> Call parent
              </a>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ClassStudents({ row, index }: { row: MobileClassRow; index: number }) {
  const theme = THEMES[index % THEMES.length];
  const studentsQ = useClassStudents(row);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<AcademyStudent | null>(null);

  const students = useMemo(() => {
    const list = [...(studentsQ.data || [])].sort((a, b) =>
      String(a.rollNumber || a.studentName).localeCompare(String(b.rollNumber || b.studentName), undefined, { numeric: true }),
    );
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      [s.studentName, s.rollNumber, s.fatherName, s.studentId].some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [studentsQ.data, search]);
  const { toast } = useToast();
  const [reportBusy, setReportBusy] = useState<string | null>(null);
  const downloadClassReport = async (subjectId: string, subjectName: string) => {
    setReportBusy(subjectId);
    try {
      const blob = await fetchClassSubjectReportPdf({ classId: row.classId, sectionId: row.sectionId || undefined, subjectId });
      const name = `${subjectName} - ${classTitle(row.className)} ${row.sectionName || ""} report.pdf`.replace(/\s+/g, " ").replace(/[/:*?"<>|\\]+/g, " ");
      await downloadBlobFile(blob, name);
      toast({ title: "Downloaded", description: name });
    } catch (e) {
      toast({ title: "Download failed", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setReportBusy(null);
    }
  };
  const total = studentsQ.data?.length ?? 0;
  const boys = (studentsQ.data || []).filter((s) => s.gender === "male").length;
  const girls = (studentsQ.data || []).filter((s) => s.gender === "female").length;

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[24px] p-4 text-white shadow-[0_10px_24px_#123f8238]" style={{ background: theme.bg }}>
        <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
        <h2 className="relative text-[24px] font-extrabold leading-tight">{classTitle(row.className)}</h2>
        <p className="relative text-[14px] font-bold text-white/85">Section {row.sectionName || "—"}</p>
        <div className="relative mt-3 flex flex-wrap gap-1.5">
          {row.subjects.map((s) => (
            <span key={s.subjectId} className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[12px] font-bold">
              <BookOpen className="h-3.5 w-3.5" />
              {s.subjectName}
            </span>
          ))}
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-2">
          {[
            ["Students", studentsQ.isLoading ? "…" : total],
            ["Boys", studentsQ.isLoading ? "…" : boys],
            ["Girls", studentsQ.isLoading ? "…" : girls],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-2xl bg-white/15 px-2 py-2 text-center">
              <p className="text-[20px] font-extrabold leading-none">{v}</p>
              <p className="mt-1 text-[11.5px] font-bold text-white/80">{k}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Whole-class report per subject the teacher teaches here */}
      <div className="space-y-2">
        {row.subjects.map((s) => (
          <button
            key={s.subjectId}
            type="button"
            onClick={() => void downloadClassReport(s.subjectId, s.subjectName)}
            disabled={reportBusy === s.subjectId}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[14px] font-bold text-white shadow-[0_6px_14px_#0867cc40] disabled:opacity-60"
          >
            {reportBusy === s.subjectId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {reportBusy === s.subjectId ? "Downloading…" : `Download ${s.subjectName} Class Report PDF`}
          </button>
        ))}
      </div>

      <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
        <Search className="h-5 w-5 text-[#94A3B8]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, roll no, father name…"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
        />
      </label>

      {studentsQ.isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[72px] animate-pulse rounded-[20px] bg-white" />
          ))}
        </div>
      ) : studentsQ.isError ? (
        <p className="rounded-2xl bg-red-50 px-4 py-6 text-center text-[14px] font-semibold text-red-700">
          {(studentsQ.error as Error)?.message || "Could not load students."}
        </p>
      ) : students.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <UserRound className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">{search ? "No student matches your search" : "No students in this class yet"}</p>
        </div>
      ) : (
        <ul className="space-y-2.5" aria-label="Students">
          {students.map((s, i) => (
            <li key={s._id}>
              <button
                type="button"
                onClick={() => setOpen(s)}
                className="flex w-full items-center gap-3 rounded-[20px] border border-[#E2E8F0] bg-white px-3.5 py-3 text-left shadow-[0_5px_14px_rgba(15,23,42,0.05)] active:bg-[#F8FAFC]"
              >
                <span className="w-6 shrink-0 text-center text-[12px] font-bold text-[#94A3B8]">{i + 1}</span>
                <StudentAvatar student={s} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-extrabold text-[#08215a]">{s.studentName}</span>
                  <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] font-semibold text-[#0863c5]">
                    <Hash className="h-3.5 w-3.5 shrink-0" />
                    {s.rollNumber || "No roll number"}
                  </span>
                  {s.fatherName ? (
                    <span className="block truncate text-[12.5px] font-medium text-[#64748B]">Father: {s.fatherName}</span>
                  ) : null}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#94A3B8]" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <StudentSheet student={open} row={row} onClose={() => setOpen(null)} />
    </div>
  );
}

/** Teacher phone: class cards; tapping one lists that class's students. */
export default function TeacherMobileClasses({ rows }: { rows: MobileClassRow[] }) {
  const [params, setParams] = useSearchParams();
  const openKey = params.get("class") || "";
  const index = rows.findIndex((r) => r.key === openKey);
  const open = index >= 0 ? rows[index] : null;

  const openClass = (key: string) => {
    const next = new URLSearchParams(params);
    next.set("class", key);
    setParams(next);
    document.querySelector("main")?.scrollTo({ top: 0 });
  };
  if (open) return <ClassStudents row={open} index={index} />;

  return (
    <div className="space-y-3.5">
      {rows.map((row, i) => (
        <ClassCard key={row.key} row={row} index={i} onOpen={() => openClass(row.key)} />
      ))}
    </div>
  );
}
