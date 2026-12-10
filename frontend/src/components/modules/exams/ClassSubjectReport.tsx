import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  fetchAcademyClasses,
  fetchClassSubjectReportPdf,
  fetchSectionsByClass,
  fetchSubjectsByClass,
} from "@/lib/studentManagementApi";
import { fetchTeacherAssignments } from "@/lib/timetableApi";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { previewOrDownloadPdf, prefersPdfPreview } from "@/lib/downloadFile";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

const idOf = (v: unknown): string =>
  !v ? "" : typeof v === "string" ? v : String((v as { _id?: string })._id || "");
const nameOf = (v: unknown, key: string): string =>
  v && typeof v === "object" ? String((v as Record<string, unknown>)[key] || "") : "";

/** Download the whole-class report for one subject (all tests and exams). */
export function useClassSubjectReportDownload() {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const download = async (p: { classId: string; sectionId?: string; subjectId: string; label: string }) => {
    const key = `${p.classId}:${p.sectionId || ""}:${p.subjectId}`;
    setBusy(key);
    try {
      const name = `${p.label} report.pdf`.replace(/\s+/g, " ").replace(/[/:*?"<>|\\]+/g, " ");
      const how = await previewOrDownloadPdf(() => fetchClassSubjectReportPdf(p), name);
      if (how === "download") toast({ title: "Downloaded", description: name });
    } catch (e) {
      toast({ title: "Report not available", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };
  return { busy, download, keyOf: (classId: string, sectionId: string | undefined, subjectId: string) => `${classId}:${sectionId || ""}:${subjectId}` };
}

/** Small button: one subject's class report (used on the teacher's My Classes cards). */
export function ClassReportButton({
  classId,
  sectionId,
  subjectId,
  label,
}: {
  classId: string;
  sectionId?: string;
  subjectId: string;
  label: string;
}) {
  const { busy, download, keyOf } = useClassSubjectReportDownload();
  const working = busy === keyOf(classId, sectionId, subjectId);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-7 gap-1 px-2 text-xs"
      disabled={working}
      onClick={() => void download({ classId, sectionId, subjectId, label })}
      title="Download this subject's class report (all tests and exams)"
    >
      {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : prefersPdfPreview() ? <Eye className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
      Class report
    </Button>
  );
}

/**
 * Result Cards page: pick class, section and subject → download the class report.
 * Admins choose from every class; teachers only from the classes/subjects they teach.
 */
export default function ClassSubjectReportBox() {
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const { apiSessionId } = usePanelSession();
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const { busy, download, keyOf } = useClassSubjectReportDownload();

  const assignmentsQ = useQuery({
    queryKey: ["my-teacher-assignments", apiSessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId: apiSessionId! }),
    enabled: isTeacher && Boolean(apiSessionId),
  });
  const classesQ = useQuery({
    queryKey: ["class-report-classes", apiSessionId],
    queryFn: () => fetchAcademyClasses({ status: "active", sessionId: apiSessionId || undefined }),
    enabled: !isTeacher,
  });
  const sectionsQ = useQuery({
    queryKey: ["class-report-sections", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: !isTeacher && Boolean(classId),
  });
  const subjectsQ = useQuery({
    queryKey: ["class-report-subjects", classId, sectionId],
    queryFn: () => fetchSubjectsByClass(classId, { status: "active", sectionId: sectionId || undefined }),
    enabled: !isTeacher && Boolean(classId),
  });

  // Options: teacher → from their assignments; admin → from the class lists.
  const opts = useMemo(() => {
    if (isTeacher) {
      const rows = assignmentsQ.data || [];
      const classes = new Map<string, string>();
      const sections = new Map<string, string>();
      const subjects = new Map<string, string>();
      rows.forEach((a) => {
        const cid = idOf(a.class);
        const sid = idOf(a.section);
        classes.set(cid, nameOf(a.class, "name") || nameOf(a.class, "className") || "Class");
        if (cid === classId) sections.set(sid, nameOf(a.section, "name") || nameOf(a.section, "sectionName") || "Section");
        if (cid === classId && (!sectionId || sid === sectionId)) subjects.set(idOf(a.subject), nameOf(a.subject, "name") || nameOf(a.subject, "subjectName") || "Subject");
      });
      return {
        classes: [...classes].map(([value, label]) => ({ value, label })),
        sections: [...sections].map(([value, label]) => ({ value, label })),
        subjects: [...subjects].map(([value, label]) => ({ value, label })),
      };
    }
    return {
      classes: (classesQ.data || []).map((c) => ({ value: c._id, label: c.className })),
      sections: (sectionsQ.data || [])
        .filter((s) => !/left/i.test(s.sectionName || ""))
        .map((s) => ({ value: s._id, label: s.sectionName })),
      subjects: (subjectsQ.data || []).map((s) => ({ value: s._id, label: s.subjectName })),
    };
  }, [isTeacher, assignmentsQ.data, classesQ.data, sectionsQ.data, subjectsQ.data, classId, sectionId]);

  const label = [
    opts.subjects.find((s) => s.value === subjectId)?.label,
    "-",
    opts.classes.find((c) => c.value === classId)?.label,
    opts.sections.find((s) => s.value === sectionId)?.label,
  ]
    .filter(Boolean)
    .join(" ");
  const working = busy === keyOf(classId, sectionId || undefined, subjectId);

  const selectCls = "mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-slate-50 disabled:text-slate-400";
  const labelCls = "text-[11px] font-semibold uppercase tracking-wide text-slate-500";
  const ready = Boolean(classId && subjectId && (!isTeacher || sectionId));

  return (
    <Card className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Header strip */}
      <div className="flex flex-col gap-2 border-b border-slate-100 bg-gradient-to-r from-primary/[0.06] to-transparent px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <FileSpreadsheet className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-tight text-[#1a2b4b]">Subject Class Report</p>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Every student's marks in one subject — all tests and exams, with total, average and grade.
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
          <FileSpreadsheet className="h-3.5 w-3.5 text-primary" /> PDF · standard report layout
        </span>
      </div>

      {/* Choices + action */}
      <div className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
        <label className="block">
          <span className={labelCls}>1 · Class</span>
          <select aria-label="Report class" className={selectCls} value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); setSubjectId(""); }}>
            <option value="">Choose class…</option>
            {opts.classes.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>2 · Section</span>
          <select aria-label="Report section" className={selectCls} value={sectionId} disabled={!classId} onChange={(e) => { setSectionId(e.target.value); setSubjectId(""); }}>
            <option value="">{isTeacher ? "Choose section…" : "All sections"}</option>
            {opts.sections.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>3 · Subject</span>
          <select aria-label="Report subject" className={selectCls} value={subjectId} disabled={!classId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choose subject…</option>
            {opts.subjects.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <Button
          type="button"
          className="h-10 w-full gap-2 px-5 lg:w-auto"
          disabled={!ready || working}
          onClick={() => void download({ classId, sectionId: sectionId || undefined, subjectId, label })}
        >
          {working ? <Loader2 className="h-4 w-4 animate-spin" /> : prefersPdfPreview() ? <Eye className="h-4 w-4" /> : <Download className="h-4 w-4" />}
          {working ? "Opening…" : prefersPdfPreview() ? "View Class Report PDF" : "Download Class Report PDF"}
        </Button>
      </div>
      {!ready ? (
        <p className="border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-xs text-slate-500 sm:px-5">
          Choose a class{isTeacher ? ", section" : ""} and subject to create the report.
          {!isTeacher ? " Leave section as “All sections” for the whole class." : ""}
        </p>
      ) : null}
    </Card>
  );
}
