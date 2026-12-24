import StudentSubjectReports from "@/components/modules/exams/StudentSubjectReports";
import { useMemo, useState } from "react";
import { recordDayYmd } from "@/lib/localDate";
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Calculator,
  ChevronDown,
  ChevronLeft,
  CreditCard,
  Flag,
  Hash,
  Home,
  IdCard,
  Mail,
  MapPin,
  Phone,
  School,
  ShieldCheck,
  TrendingUp,
  BarChart3,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
  Calendar,
  CalendarClock,
  Info,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  User,
  UserCheck,
  UserRound,
  HandCoins,
  XCircle,
} from "lucide-react";
import StudentFeeDetailsDialog from "./StudentFeeDetailsDialog";
import { useAuth } from "@/hooks/useAuth";
import type { ModuleActionCaps } from "@/lib/permissions";
import {
  type AcademyAssessmentRecord,
  type AcademyAttendanceRecord,
  type AcademyStudent,
  type AcademyStudentRecord,
  type AcademySubject,
  type AcademyTimetableSlot,
  getAcademyStudentRecord,
  fetchAcademyStudents,
  fetchConcessionCategories,
  fetchStudentMonthAttendance,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  ASSESSMENT_TYPE_LABELS,
  resolveUploadUrl,
} from "@/lib/studentManagementApi";
import { fetchStudentExamResults, type ExamResult } from "@/lib/examApi";
import AssessmentFormDialog from "@/components/modules/exams/AssessmentFormDialog";
import TestPaperCapture from "@/components/modules/exams/TestPaperCapture";
import AcademyFeesManagement from "@/components/modules/student-management/AcademyFeesManagement";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import PanelStatCard from "@/components/modules/PanelStatCard";
import { matchesPanelSearch } from "@/lib/panelSearch";
import { getAccessToken } from "@/lib/auth";
import { createdByLabel } from "@/lib/createdBy";
import CreatedByLine from "@/components/modules/CreatedByLine";
import { getApiRoot } from "@/lib/api";
import { cn, formatWallClockRange } from "@/lib/utils";
import { recordIsAbsent } from "@/lib/marksValidation";
import { AbsentBadge } from "@/components/modules/exams/MarksAbsentToggle";
import {
  academyStudentRoutes,
  type AcademyStudentRoutes,
} from "@/lib/studentManagementMenus";
import {
  classLabel,
  examPercentage,
  formatDate,
  formatPkr,
  subjectCode,
  subjectName,
  WEEKDAY_NAMES,
} from "./studentDisplayUtils";
import { FreeStudentBadge, isFullFeeWaiver } from "./FeeModeSelector";
import { feeReliefSummary } from "./registerStudentForm";
import { useIsAdminPanel, useOneStepBack } from "@/hooks/useOneStepBack";
import AdminBackButton from "@/components/modules/AdminBackButton";

const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const CAL_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ymdLocal(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function attendanceDayTone(status?: string) {
  switch (status) {
    case "present":
      return "bg-emerald-500 text-white";
    case "late":
      return "bg-amber-500 text-white";
    case "absent":
      return "bg-rose-500 text-white";
    case "leave":
      return "bg-sky-500 text-white";
    default:
      return "bg-slate-100 text-slate-500";
  }
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold text-primary border-b pb-1.5 mb-3">{children}</h3>;
}

function QuickStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 min-w-[7rem]">
      <span className="text-xs text-muted-foreground whitespace-nowrap">{label}</span>
      <span className="text-sm font-semibold text-primary tabular-nums">{value}</span>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium break-words">{value ?? "—"}</p>
    </div>
  );
}

function EmptyBlock({ message }: { message: string }) {
  return (
    <p className="text-sm text-muted-foreground py-5 text-center border rounded-md bg-muted/20">
      {message}
    </p>
  );
}

function SummaryCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="rounded-md border bg-card p-3 space-y-0.5">
      <p className="text-[11px] text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className="text-lg font-semibold text-primary leading-tight">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function DataTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: React.ReactNode[][];
}) {
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto border rounded-md">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 border-b">
          <tr>
            {headers.map((h) => (
              <th
                key={h}
                className={`p-3 font-medium ${h === "Media" ? "text-center" : "text-left"}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-b last:border-0">
              {cells.map((cell, j) => (
                <td
                  key={j}
                  className={`p-3 ${headers[j] === "Media" ? "text-center align-middle" : ""}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const label = status === "pending_fee" ? "Pending fee" : status;
  const colors: Record<string, string> = {
    active: "bg-accent/15 text-accent",
    pending_fee: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
    present: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    absent: "bg-destructive/15 text-destructive",
    overdue: "bg-destructive/15 text-destructive",
    pending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    late: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    leave: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
    waived: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={`inline-flex text-xs font-semibold rounded-full px-2 py-0.5 capitalize ${colors[status] || "bg-muted text-muted-foreground"
        }`}
    >
      {label}
    </span>
  );
}

function initialsOf(name?: string) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

type InfoItem = { icon: LucideIcon; iconClass?: string; label: string; value: React.ReactNode } | null | false;

/** Navy title bar + 3 columns of icon / label / value, faded icon on the right (student page). */
function InfoSection({
  title,
  icon: Icon,
  watermark: Watermark,
  columns,
  extra,
}: {
  title: React.ReactNode;
  icon: LucideIcon;
  watermark: LucideIcon;
  columns: InfoItem[][];
  extra?: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 bg-primary px-4 py-2 text-primary-foreground">
        <Icon className="h-4 w-4 shrink-0" />
        <h3 className="text-[14.5px] font-bold">{title}</h3>
      </div>
      <div className="relative bg-gradient-to-r from-white via-white to-[#e8effa] px-4 py-3 pr-4 sm:pr-28">
        <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {columns.map((col, ci) => (
            <div key={ci} className="space-y-2.5">
              {col.filter(Boolean).map((it) => {
                const item = it as Exclude<InfoItem, null | false>;
                const empty = item.value === undefined || item.value === null || item.value === "";
                return (
                  <div key={item.label} className="flex items-start gap-2.5">
                    <item.icon className={cn("mt-0.5 h-4 w-4 shrink-0", item.iconClass || "text-[#2a4a7f]")} />
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                      <p className="break-words text-[13.5px] font-bold text-[#10244A]">{empty ? "—" : item.value}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {extra}
        <Watermark
          aria-hidden
          strokeWidth={1.2}
          className="pointer-events-none absolute right-6 top-1/2 hidden h-16 w-16 -translate-y-1/2 text-[#5b7fc0]/60 sm:block"
        />
      </div>
    </section>
  );
}

/** Small navy-header card with label → value rows; header toggles it open/closed. */
function CompactCard({
  title,
  icon: Icon,
  iconBox = "bg-white/15 text-white",
  rows,
  bodyClass,
}: {
  title: React.ReactNode;
  icon: LucideIcon;
  iconBox?: string;
  rows: ({ label: string; value: React.ReactNode } | null | false)[];
  bodyClass?: string;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm",
        open ? "h-full" : "self-start",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[3.25rem] w-full items-center gap-2.5 bg-primary px-3.5 py-2 text-left text-primary-foreground"
      >
        <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md", iconBox)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 text-[13px] font-bold leading-tight">{title}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open ? "" : "-rotate-90")} />
      </button>
      {open ? (
        <dl className={cn("space-y-1.5 px-3.5 py-3", bodyClass)}>
          {rows.filter(Boolean).map((row) => {
            const r = row as { label: string; value: React.ReactNode };
            return (
              <div key={r.label} className="flex items-start justify-between gap-3 text-[13px]">
                <dt className="font-medium text-[#2a4a7f]">{r.label}</dt>
                <dd className="break-words text-right font-bold text-[#10244A]">
                  {r.value === undefined || r.value === null || r.value === "" ? "–" : r.value}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </section>
  );
}

/** Fee / previous school / contact cards in one row (used under the attendance tab). */
function StudentSummaryCards({ student, hideSensitive }: { student: AcademyStudent; hideSensitive: boolean }) {
  const subtotal = (student.monthlyFee || 0) + (student.admissionFee || 0);
  const legacyDiscount =
    (student.discountAmount ?? 0) > 0 && !(student.monthlyFeeDiscount || student.admissionFeeDiscount);
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2 sm:items-stretch xl:grid-cols-4">
      {!hideSensitive ? (
        <>
          <CompactCard
            title="Fee Structure at Registration"
            icon={Wallet}
            rows={[
              { label: "Class", value: classLabel(student.classId) },
              { label: "Admission Fee", value: formatPkr(student.admissionFee) },
              { label: "Tuition Fee", value: formatPkr(student.monthlyFee) },
              { label: "Subtotal", value: formatPkr(subtotal) },
            ]}
          />
          <CompactCard
            title="Fees"
            icon={Receipt}
            iconBox="bg-amber-400 text-[#10244A]"
            rows={[
              { label: "Monthly Fee", value: formatPkr(student.monthlyFee) },
              {
                label: "Admission Total Payable",
                value: formatPkr(Math.max(0, (student.admissionFee || 0) - (student.admissionFeeDiscount || 0))),
              },
              { label: "Monthly Fee Discount", value: formatPkr(student.monthlyFeeDiscount) },
              {
                label: legacyDiscount ? "Combined Discount" : "Total Discount",
                value: formatPkr(student.discountAmount),
              },
              { label: "First Month Challan", value: formatPkr(student.totalFee) },
            ]}
          />
        </>
      ) : (
        <CompactCard title="Class" icon={GraduationCap} rows={[{ label: "Class", value: classLabel(student.classId) }]} />
      )}
      <CompactCard
        title="Previous School / College"
        icon={CheckCircle2}
        rows={[{ label: "School / College", value: student.currentSchoolCollege }]}
      />
      <CompactCard
        title="Contact & Address"
        icon={Phone}
        rows={[
          !hideSensitive && { label: "Mobile", value: student.phone },
          { label: "Permanent Address", value: student.permanentAddress },
          !hideSensitive && { label: "Residence Phone", value: student.contactPhoneRes },
          { label: "Postal Address", value: student.postalAddress || student.address },
        ]}
      />
    </div>
  );
}

function ProfileTab({
  student,
  enrollment,
  hideSensitive = false,
}: {
  student: AcademyStudent;
  enrollment?: AcademyStudentRecord["enrollment"];
  hideSensitive?: boolean;
}) {
  const subtotal = (student.monthlyFee || 0) + (student.admissionFee || 0);
  const { data: concessionCategories = [] } = useQuery({
    queryKey: ["concession-categories"],
    queryFn: fetchConcessionCategories,
    enabled: !hideSensitive && Boolean(student.concessionCategory),
    retry: false,
  });
  const relief = feeReliefSummary(
    student,
    Object.fromEntries(concessionCategories.map((c) => [c.key, c.name])),
  );

  const enrolledSubjects = (enrollment?.subjects || []) as AcademySubject[];
  const subjectsCard = enrollment ? (
    <CompactCard
      title={`Enrolled Subjects (${enrollment.subjectCount})`}
      icon={BookOpen}
      iconBox="bg-sky-500 text-white"
      bodyClass="max-h-60 overflow-y-auto"
      rows={[
        {
          label: "Package",
          value: enrollment.isFullPackage
            ? "Full package"
            : `${enrollment.subjectCount} of ${enrollment.classSubjectsTotal} subjects`,
        },
        ...(enrolledSubjects.length
          ? enrolledSubjects.map((sub, i) => ({
              label: `${i + 1}. ${sub.subjectName || "—"}`,
              value: sub.subjectCode || "",
            }))
          : [{ label: "Subjects", value: "None enrolled yet" }]),
      ]}
    />
  ) : null;
  const concessionName = student.concessionCategory
    ? concessionCategories.find((c) => c.key === student.concessionCategory)?.name || student.concessionCategory
    : "";
  const discipline = student.disciplineId
    ? typeof student.disciplineId === "object"
      ? student.disciplineId.name
      : String(student.disciplineId)
    : null;
  const monthlyPayable = Math.max(0, (student.monthlyFee || 0) - (student.monthlyFeeDiscount || 0));
  const legacyDiscount =
    (student.discountAmount ?? 0) > 0 && !(student.monthlyFeeDiscount || student.admissionFeeDiscount);
  const genderLabel = student.gender ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1) : null;
  const green = "text-emerald-600";
  const blue = "text-[#2563eb]";

  return (
    <div className="space-y-3">
      <InfoSection
        title="Student Information"
        icon={User}
        watermark={GraduationCap}
        columns={[
          [
            { icon: UserRound, label: "Student name", value: student.studentName },
            { icon: CalendarDays, iconClass: blue, label: "Admission date", value: formatDate(student.createdAt) },
            { icon: User, iconClass: blue, label: "Gender", value: genderLabel },
          ],
          [
            { icon: UserRound, label: "Father's name", value: student.fatherName },
            student.status === "active" && {
              icon: BadgeCheck,
              iconClass: green,
              label: "Activated",
              value: formatDate(student.activatedAt),
            },
            { icon: Mail, iconClass: green, label: "Student email", value: student.studentEmail },
          ],
          [
            { icon: Calendar, label: "Date of birth", value: formatDate(student.dateOfBirth) },
            { icon: Flag, label: "Nationality", value: student.nationality },
          ],
        ]}
      />

      <InfoSection
        title="Guardian Information"
        icon={Users}
        watermark={ShieldCheck}
        columns={[
          [
            { icon: UserRound, label: "Guardian name", value: student.guardianName },
            { icon: Briefcase, label: "Occupation", value: student.guardianOccupation },
          ],
          [
            { icon: Users, label: "Relation", value: student.guardianRelation },
            { icon: MapPin, label: "Work address", value: student.guardianWorkAddress },
          ],
          [
            { icon: IdCard, label: "CNIC", value: student.fatherGuardianCnic },
            !hideSensitive && { icon: Mail, iconClass: blue, label: "Parent / portal email", value: student.guardianEmail },
          ],
        ]}
      />

      <InfoSection
        title="Contact & Address"
        icon={Phone}
        watermark={Home}
        columns={[
          [
            !hideSensitive && { icon: Phone, iconClass: green, label: "Mobile", value: student.phone },
            { icon: MapPin, iconClass: green, label: "Permanent address", value: student.permanentAddress },
          ],
          [!hideSensitive && { icon: Phone, label: "Residence phone", value: student.contactPhoneRes }],
          [{ icon: Phone, label: "Postal address", value: student.postalAddress || student.address }],
        ]}
      />

      <InfoSection
        title="Previous School / College"
        icon={School}
        watermark={School}
        columns={[[{ icon: School, label: "School / college", value: student.currentSchoolCollege }], [], []]}
        extra={
          student.academicHistory && student.academicHistory.length > 0 ? (
            <div className="mt-3">
              <DataTable
                headers={["Institution", "Class", "Total", "Obtained", "%", "Year"]}
                rows={student.academicHistory.map((row) => [
                  row.institutionName || "—",
                  row.className || "—",
                  row.totalMarks ?? "—",
                  row.obtainedMarks ?? "—",
                  row.percentage != null ? `${row.percentage}%` : "—",
                  row.year || "—",
                ])}
              />
            </div>
          ) : null
        }
      />

      {!hideSensitive ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <CompactCard
            title="Fee Structure at Registration"
            icon={Wallet}
            rows={[
              { label: "Class", value: classLabel(student.classId) },
              discipline ? { label: "Discipline", value: discipline } : null,
              { label: "Admission Fee", value: formatPkr(student.admissionFee) },
              { label: "Tuition Fee", value: formatPkr(student.monthlyFee) },
              { label: "Subtotal", value: formatPkr(subtotal) },
              isFullFeeWaiver(student) ? { label: "Fee mode", value: <FreeStudentBadge /> } : null,
            ]}
          />
          <CompactCard
            title="Fees"
            icon={Receipt}
            iconBox="bg-amber-400 text-[#10244A]"
            rows={[
              { label: "Monthly Fee", value: formatPkr(student.monthlyFee) },
              { label: "Monthly Total Payable", value: formatPkr(monthlyPayable) },
              {
                label: "Admission Total Payable",
                value: formatPkr(Math.max(0, (student.admissionFee || 0) - (student.admissionFeeDiscount || 0))),
              },
              (student.defaultChargeIds?.length ?? 0) > 0
                ? { label: "Additional Charges", value: `${student.defaultChargeIds!.length} selected` }
                : null,
              { label: "First Month Challan", value: formatPkr(student.totalFee) },
              { label: "Later Months", value: formatPkr(monthlyPayable) },
            ]}
          />
          <CompactCard
            title="Discounts & Exemption"
            icon={HandCoins}
            iconBox="bg-emerald-500 text-white"
            rows={[
              {
                label: "Relief Type",
                value: isFullFeeWaiver(student) ? (
                  <span className="inline-flex items-center gap-1.5">
                    {relief.typeLabel || "Full waiver"} <FreeStudentBadge />
                  </span>
                ) : (
                  relief.typeLabel || "None"
                ),
              },
              relief.type === "concession"
                ? { label: "Concession Category", value: concessionName || "No category (old discount)" }
                : null,
              relief.type === "concession" && (student.concessionPercent ?? 0) > 0
                ? { label: "Concession %", value: `${student.concessionPercent}%` }
                : null,
              {
                label: "Reason",
                value:
                  relief.type === "exemption"
                    ? student.exemptionRemarks || "No reason given"
                    : relief.type === "concession"
                      ? concessionName
                        ? `${concessionName} concession`
                        : "Concession"
                      : relief.type === "legacy"
                        ? `Old discount${relief.detail ? ` (${relief.detail})` : ""}`
                        : "—",
              },
              { label: "Monthly Fee Discount", value: formatPkr(student.monthlyFeeDiscount) },
              { label: "Admission Fee Discount", value: formatPkr(student.admissionFeeDiscount) },
              {
                label: legacyDiscount ? "Combined Discount (legacy)" : "Total Discount",
                value: formatPkr(
                  student.discountAmount ||
                    (student.monthlyFeeDiscount || 0) + (student.admissionFeeDiscount || 0),
                ),
              },
              relief.type ? { label: "Relief per Month", value: formatPkr(relief.amount) } : null,
            ]}
          />
          {subjectsCard}
        </div>
      ) : (
        <>
        <InfoSection
          title="Class"
          icon={GraduationCap}
          watermark={GraduationCap}
          columns={[
            [{ icon: GraduationCap, label: "Class", value: classLabel(student.classId) }],
            [discipline ? { icon: BookOpen, label: "Discipline", value: discipline } : null],
            [],
          ]}
        />
        {subjectsCard ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{subjectsCard}</div> : null}
        </>
      )}
    </div>
  );
}

function EnrollmentTab({ record }: { record: AcademyStudentRecord }) {
  const { enrollment, student } = record;
  const subjects = enrollment.subjects as AcademySubject[];

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryCard label="Enrolled subjects" value={enrollment.subjectCount} />
        <SummaryCard label="Class total subjects" value={enrollment.classSubjectsTotal} />
        <SummaryCard
          label="Package"
          value={enrollment.isFullPackage ? "Full package" : "Selected subjects"}
        />
        <SummaryCard label="Class" value={classLabel(student.classId)} />
        {student.disciplineId && (
          <SummaryCard
            label="Discipline"
            value={
              typeof student.disciplineId === "object"
                ? student.disciplineId.name
                : String(student.disciplineId)
            }
          />
        )}
      </div>

      {subjects.length === 0 ? (
        <EmptyBlock message="No subjects enrolled for this student." />
      ) : (
        <DataTable
          headers={["#", "Subject", "Code", "Status"]}
          rows={subjects.map((s, i) => [
            i + 1,
            s.subjectName || "—",
            s.subjectCode || "—",
            <StatusBadge key="st" status={s.status || "active"} />,
          ])}
        />
      )}
    </div>
  );
}

const SUBJECT_PILLS = [
  "bg-blue-100 text-blue-700",
  "bg-emerald-100 text-emerald-700",
  "bg-violet-100 text-violet-700",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
  "bg-lime-100 text-lime-800",
  "bg-fuchsia-100 text-fuchsia-700",
];

function subjectPillClass(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return SUBJECT_PILLS[h % SUBJECT_PILLS.length];
}

function TimetableTab({ slots }: { slots: AcademyTimetableSlot[] }) {
  const [dayFilter, setDayFilter] = useState<string>("all");
  const todayIdx = new Date().getDay();
  const byDay = WEEKDAY_NAMES.map((day, dayIndex) => ({
    day,
    dayIndex,
    slots: slots
      .filter((sl) => sl.dayOfWeek === dayIndex)
      .sort((x, y) => String(x.startTime).localeCompare(String(y.startTime))),
  }))
    .filter((g) => g.slots.length > 0)
    // Week starts Monday; Sunday last.
    .sort((x, y) => ((x.dayIndex + 6) % 7) - ((y.dayIndex + 6) % 7));
  const shown = dayFilter === "all" ? byDay : byDay.filter((g) => String(g.dayIndex) === dayFilter);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-primary px-4 py-2.5 text-primary-foreground">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-5 w-5" />
          <h3 className="text-[15px] font-bold">Weekly Timetable</h3>
        </div>
        {byDay.length ? (
          <select
            aria-label="Day"
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="h-8 w-auto min-w-[9rem] cursor-pointer rounded-lg border border-white/25 bg-white/10 pl-3 pr-8 text-[13px] font-semibold text-white outline-none transition-colors hover:bg-white/15 focus:ring-2 focus:ring-white/40 [&>option]:text-slate-900"
          >
            <option value="all">This Week</option>
            {byDay.map((g) => (
              <option key={g.dayIndex} value={String(g.dayIndex)}>
                {g.day}
                {g.dayIndex === todayIdx ? " (today)" : ""}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <div className="grid gap-4 bg-slate-50/60 p-4 lg:grid-cols-2">
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-[#2a4a7f] lg:col-span-2">
            <CalendarDays className="h-10 w-10" strokeWidth={1.4} />
            <p className="text-sm font-semibold">No timetable for this student's class and subjects yet.</p>
          </div>
        ) : (
          shown.map(({ day, dayIndex, slots: daySlots }) => (
            <div
              key={day}
              className={cn(
                "flex h-full flex-col overflow-hidden rounded-xl border bg-white shadow-sm",
                dayIndex === todayIdx ? "border-amber-300 ring-2 ring-amber-200/70" : "border-slate-200",
              )}
            >
              <div className="flex items-center gap-2.5 bg-primary px-4 py-2.5 text-primary-foreground">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-white/15">
                  <CalendarDays className="h-3.5 w-3.5" />
                </span>
                <h4 className="text-[14px] font-bold tracking-wide">{day}</h4>
                <span className="ml-auto flex items-center gap-2">
                  {dayIndex === todayIdx ? (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-[#10244A]">Today</span>
                  ) : null}
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
                    {daySlots.length} {daySlots.length === 1 ? "class" : "classes"}
                  </span>
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[30rem] table-fixed text-[13px]">
                  <colgroup>
                    <col className="w-[38%]" />
                    <col className="w-[30%]" />
                    <col className="w-[19%]" />
                    <col className="w-[13%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100/70 text-left text-[11.5px] uppercase tracking-wide text-slate-600">
                      <th className="px-4 py-2 font-semibold">Time</th>
                      <th className="px-4 py-2 font-semibold">Subject</th>
                      <th className="px-4 py-2 font-semibold">Code</th>
                      <th className="px-4 py-2 font-semibold">Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daySlots.map((sl) => {
                      const name = subjectName(sl.subjectId as AcademySubject);
                      return (
                        <tr key={sl._id} className="border-b border-slate-100 transition-colors last:border-0 even:bg-slate-50/50 hover:bg-primary/[0.04]">
                          <td className="whitespace-nowrap px-4 py-2.5 font-semibold tabular-nums text-[#10244A]">
                            {formatWallClockRange(sl.startTime, sl.endTime)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={cn(
                                "inline-flex max-w-full truncate rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 ring-inset ring-black/5",
                                subjectPillClass(name),
                              )}
                              title={name}
                            >
                              {name}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[12.5px] font-semibold tracking-wide text-slate-700">
                            {subjectCode(sl.subjectId as AcademySubject) || "—"}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{sl.room || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
        {shown.length > 0 ? (
          <div
            className={cn(
              "relative flex items-center gap-4 overflow-hidden rounded-xl border border-blue-100 bg-gradient-to-r from-[#e9f0fb] to-[#dfe8f8] px-5 py-4 pr-24",
              shown.length % 2 === 0 && "lg:col-span-2",
            )}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-white">
              <Info className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[15px] font-bold text-[#10244A]">Note</p>
              <p className="text-[13.5px] leading-relaxed text-[#2a4a7f]">
                Please follow the above timetable for your classes. If you have any queries, contact your class
                teacher.
              </p>
            </div>
            <CalendarClock
              aria-hidden
              strokeWidth={1.3}
              className="pointer-events-none absolute right-5 top-1/2 h-14 w-14 -translate-y-1/2 text-[#5b7fc0]/60"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function AttendanceRing({ rate }: { rate: number | null }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = rate ?? 0;
  return (
    <div className="relative h-[136px] w-[136px] shrink-0">
      <svg viewBox="0 0 136 136" className="h-full w-full -rotate-90">
        <circle cx="68" cy="68" r={r} fill="none" stroke="#d6dbe3" strokeWidth="14" />
        {pct > 0 ? (
          <circle
            cx="68"
            cy="68"
            r={r}
            fill="none"
            stroke="#10b981"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * c} ${c}`}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-2xl font-bold leading-none text-[#10244A]">{rate != null ? `${rate}%` : "0%"}</p>
        <p className="mt-1 text-[12px] font-medium text-[#10244A]">Attendance</p>
      </div>
    </div>
  );
}

function AttendanceTab({
  studentId,
  allRecords,
  footer,
}: {
  studentId: string;
  allRecords: AcademyAttendanceRecord[];
  footer?: React.ReactNode;
}) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["student-attendance-month", studentId, month, year],
    queryFn: () => fetchStudentMonthAttendance({ studentId, month, year }),
    enabled: Boolean(studentId),
  });

  const summary = data?.summary;
  const records = useMemo(
    () => [...(data?.records || [])].sort((x, y) => recordDayYmd(x).localeCompare(recordDayYmd(y))),
    [data?.records],
  );

  /** Per-month days and attendance rate for the 9 months ending at the selected month. */
  const trend = useMemo(() => {
    const out: { label: string; present: number; late: number; absent: number; leave: number; rate: number | null }[] = [];
    for (let i = 8; i >= 0; i -= 1) {
      const d = new Date(year, month - 1 - i, 1);
      const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const inMonth = allRecords.filter((r) => recordDayYmd(r).startsWith(prefix));
      const count = (st: string) => inMonth.filter((r) => r.status === st).length;
      const present = count("present");
      const late = count("late");
      out.push({
        label: `${SHORT_MONTHS[d.getMonth()]}${d.getMonth() === 0 || i === 8 ? ` ${String(d.getFullYear()).slice(2)}` : ""}`,
        present,
        late,
        absent: count("absent"),
        leave: count("leave"),
        rate: inMonth.length ? Math.round(((present + late) / inMonth.length) * 100) : null,
      });
    }
    return out;
  }, [allRecords, month, year]);
  const maxDays = Math.max(5, ...trend.map((t) => t.present + t.late + t.absent + t.leave));

  const n = (v?: number) => (isLoading ? "…" : v ?? 0);
  const legend = [
    { label: "Present", dot: "bg-emerald-500", value: n(summary?.present) },
    { label: "Absent", dot: "bg-rose-500", value: n(summary?.absent) },
    { label: "Leave", dot: "bg-amber-400", value: n(summary?.leave) },
    ...((summary?.late ?? 0) > 0 ? [{ label: "Late", dot: "bg-orange-500", value: n(summary?.late) }] : []),
  ];
  const selectClass = "h-8 rounded-md border border-white/30 bg-white/10 px-2 text-[13px] font-semibold text-white [&>option]:text-slate-900";

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-primary px-4 py-2 text-primary-foreground">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-4 w-4" />
            <h3 className="text-[14.5px] font-bold">Attendance Record</h3>
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Month" className={selectClass} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {FULL_MONTH_NAMES.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select aria-label="Year" className={selectClass} value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-4 p-4 lg:grid-cols-[auto_1fr_15rem] lg:items-center">
          <div className="flex items-center gap-6 lg:border-r lg:border-slate-200 lg:pr-6">
            <AttendanceRing rate={summary?.attendanceRate ?? null} />
            <ul className="space-y-3">
              {legend.map((l) => (
                <li key={l.label} className="flex items-center gap-3 text-[14px] font-medium text-[#10244A]">
                  <span className={cn("h-3 w-3 rounded-full", l.dot)} />
                  <span className="w-16">{l.label}</span>
                  <span className="font-bold tabular-nums">{l.value}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-bold text-[#10244A]">Attendance Trend</p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1"><span className="h-0.5 w-4 rounded bg-[#10244A]" /> Rate %</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Present</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-orange-400" /> Late</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Absent</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-300" /> Leave</span>
              </div>
            </div>
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trend} margin={{ top: 10, right: 4, bottom: 0, left: -14 }}>
                  <defs>
                    <linearGradient id="attRateFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10244A" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="#10244A" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#10244A" }} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} />
                  <YAxis
                    yAxisId="rate"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: "#10244A" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="days"
                    orientation="right"
                    domain={[0, maxDays]}
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: "#94a3b8" }}
                    tickLine={false}
                    axisLine={false}
                    width={28}
                  />
                  <RechartsTooltip
                    cursor={{ fill: "rgba(16,36,74,0.05)" }}
                    contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 12 }}
                    formatter={(v: number | null, name: string) =>
                      name === "Rate" ? [v == null ? "No days marked" : `${v}%`, "Attendance"] : [`${v} day${v === 1 ? "" : "s"}`, name]
                    }
                  />
                  <Bar yAxisId="days" dataKey="present" name="Present" stackId="d" fill="#10b981" barSize={18} />
                  <Bar yAxisId="days" dataKey="late" name="Late" stackId="d" fill="#fb923c" barSize={18} />
                  <Bar yAxisId="days" dataKey="absent" name="Absent" stackId="d" fill="#f43f5e" barSize={18} />
                  <Bar yAxisId="days" dataKey="leave" name="Leave" stackId="d" fill="#fcd34d" barSize={18} radius={[4, 4, 0, 0]} />
                  <Area
                    yAxisId="rate"
                    type="monotone"
                    dataKey="rate"
                    name="Rate"
                    stroke="#10244A"
                    strokeWidth={2.5}
                    fill="url(#attRateFill)"
                    connectNulls
                    dot={{ r: 4, fill: "#fff", stroke: "#10244A", strokeWidth: 2 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-xl bg-[#e3ebf8] p-4">
            <p className="mb-2.5 flex items-center gap-2 text-[14px] font-bold text-[#10244A]">
              <CalendarDays className="h-4 w-4" /> Quick Info
            </p>
            <dl className="space-y-2 text-[13.5px]">
              {[
                ["Total Days", n(summary?.total)],
                ["Present Days", n(summary?.present)],
                ["Absent Days", n(summary?.absent)],
                ["Leave Days", n(summary?.leave)],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex items-center justify-between">
                  <dt className="font-medium text-[#2a4a7f]">{k}</dt>
                  <dd className="font-bold tabular-nums text-[#10244A]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-primary text-left text-primary-foreground">
                <th className="w-14 px-4 py-2 font-bold">#</th>
                <th className="px-4 py-2 font-bold">Date</th>
                <th className="px-4 py-2 font-bold">Status</th>
                <th className="px-4 py-2 font-bold">Remarks</th>
                <th className="px-4 py-2 text-right font-bold">Marked by</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r, i) => {
                const day = recordDayYmd(r);
                const by = r.markedBy && typeof r.markedBy === "object" ? r.markedBy.name : "";
                return (
                  <tr key={r._id || day} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-2.5 tabular-nums text-slate-500">{i + 1}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#10244A]">
                      {new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.notes || "—"}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600">{by || (r.source === "ai" ? "AI scan" : "—")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {isLoading ? <p className="py-6 text-center text-sm text-muted-foreground">Loading attendance…</p> : null}
        {isError ? (
          <p className="py-6 text-center text-sm text-destructive">{(error as Error)?.message || "Failed to load attendance"}</p>
        ) : null}
        {!isLoading && !isError && records.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-[#2a4a7f]">
            <CalendarDays className="h-10 w-10" strokeWidth={1.4} />
            <p className="text-sm font-semibold">No attendance records found!</p>
          </div>
        ) : null}
      </section>
      {footer}
    </div>
  );
}

function TestsTab({
  record,
  studentId,
  classId,
  caps,
}: {
  record: AcademyStudentRecord;
  studentId: string;
  classId: string;
  caps: ModuleActionCaps;
}) {
  const qc = useQueryClient();
  const { summary, records } = record.assessments;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AcademyAssessmentRecord | null>(null);

  const canManageTests = caps.canEdit || caps.canCreate;
  const [search, setSearch] = useState("");
  const recordsFiltered = useMemo(() => {
    if (!search.trim()) return records;
    return records.filter((r) => {
      const classTest =
        r.classTestId && typeof r.classTestId === "object" ? r.classTestId : null;
      return matchesPanelSearch(
        search,
        r.title,
        r.assessmentType,
        r.examDate,
        r.remarks,
        r.subjectId ? subjectName(r.subjectId as AcademySubject) : "",
        r.obtainedMarks,
        r.totalMarks,
        createdByLabel(classTest?.createdBy || classTest?.teacherId || r.createdBy),
        createdByLabel(r.recordedBy || r.createdBy)
      );
    });
  }, [records, search]);

  const { data: termResults = [] } = useQuery({
    queryKey: ["student-exam-results", studentId],
    queryFn: () => fetchStudentExamResults(studentId),
  });

  const saveMut = useMutation({
    mutationFn: (body: Parameters<typeof createAssessment>[1]) =>
      editing
        ? updateAssessment(editing._id, body)
        : createAssessment(studentId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["academy-student-record", studentId] });
      setDialogOpen(false);
      setEditing(null);
    },
  });

  const deleteMut = useMutation({
    mutationFn: deleteAssessment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["academy-student-record", studentId] }),
  });

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between mb-3">
          <SectionTitle>Ongoing tests (this student)</SectionTitle>
          {canManageTests && (
            <Button
              size="sm"
              variant="hero"
              className="gap-1"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add test
            </Button>
          )}
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <SummaryCard label="Tests / reports" value={summary.count} />
          <SummaryCard
            label="Average score"
            value={summary.averagePercentage != null ? `${summary.averagePercentage}%` : "—"}
          />
          <SummaryCard
            label="Highest"
            value={summary.highestPercentage != null ? `${summary.highestPercentage}%` : "—"}
          />
          <SummaryCard
            label="Lowest"
            value={summary.lowestPercentage != null ? `${summary.lowestPercentage}%` : "—"}
          />
        </div>

        {records.length > 0 && (
          <PanelSearchBar value={search} onChange={setSearch} placeholder="Search tests…" className="max-w-md mb-4" />
        )}
        {records.length === 0 ? (
          <EmptyBlock message="No tests recorded yet. Add quiz, weekly, or monthly tests per subject." />
        ) : recordsFiltered.length === 0 ? (
          <EmptyBlock message="No tests match your search." />
        ) : (
          <DataTable
            headers={[
              "Date",
              "Title",
              "Type",
              "Subject",
              "Obtained",
              "Total",
              "%",
              "Media",
              "Test created by",
              "Marks by",
              "Remarks",
              "",
            ]}
            rows={recordsFiltered.map((r: AcademyAssessmentRecord) => {
              const classTest =
                r.classTestId && typeof r.classTestId === "object" ? r.classTestId : null;
              const testCreatedBy =
                classTest?.createdBy || classTest?.teacherId || r.createdBy;
              const marksBy = r.recordedBy || r.createdBy;
              return [
                formatDate(r.examDate),
                r.title,
                ASSESSMENT_TYPE_LABELS[r.assessmentType as keyof typeof ASSESSMENT_TYPE_LABELS] ||
                r.assessmentType,
                r.subjectId ? subjectName(r.subjectId as AcademySubject) : "—",
                recordIsAbsent(r) ? (
                  <span className="inline-flex items-center gap-1.5">
                    <AbsentBadge />
                    <span className="tabular-nums text-muted-foreground">Ab</span>
                  </span>
                ) : (
                  r.obtainedMarks
                ),
                r.totalMarks,
                recordIsAbsent(r)
                  ? "—"
                  : examPercentage(r.obtainedMarks, r.totalMarks),
                r.testPaperImage ? (
                  <TestPaperCapture
                    value={r.testPaperImage}
                    disabled
                    onPick={() => undefined}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">No image</span>
                ),
                createdByLabel(testCreatedBy),
                createdByLabel(marksBy),
                r.remarks || "—",
                canManageTests ? (
                  <span className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(r);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => {
                        if (window.confirm("Delete this test?")) deleteMut.mutate(r._id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                ) : (
                  "—"
                ),
              ];
            })}
          />
        )}
      </div>

      <div>
        <SectionTitle>Term exam results (published)</SectionTitle>
        {termResults.length === 0 ? (
          <EmptyBlock message="No published term exam results yet." />
        ) : (
          <div className="space-y-3">
            {termResults.map((r: ExamResult) => {
              const examTitle =
                typeof r.exam === "object" && r.exam ? r.exam.title : "Exam";
              const marks = r.subjectMarks || [];
              const fullyAbsent =
                marks.length > 0 && marks.every((m) => recordIsAbsent(m));
              const hasAbsent = marks.some((m) => recordIsAbsent(m));
              return (
                <div
                  key={r._id}
                  className="border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-medium inline-flex items-center gap-2">
                      {examTitle}
                      {(fullyAbsent || hasAbsent) && <AbsentBadge />}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {fullyAbsent
                        ? `Ab / ${r.totalMarks}`
                        : `${r.obtainedMarks} / ${r.totalMarks}`}
                      {" · "}
                      {fullyAbsent
                        ? "Absent"
                        : `${Math.round(r.percentage)}% · Grade ${r.grade}`}
                      {!fullyAbsent && r.position != null
                        ? ` · Position #${r.position}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const token = getAccessToken();
                      const preview = window.open("about:blank", "_blank");
                      try {
                        const res = await fetch(`${getApiRoot()}/results/${r._id}/pdf`, {
                          headers: token ? { Authorization: `Bearer ${token}` } : {},
                          credentials: "include",
                        });
                        if (!res.ok) {
                          preview?.close();
                          return;
                        }
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        if (preview && !preview.closed) {
                          preview.location.replace(url);
                          preview.focus();
                        } else {
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `result-card-${r._id}.pdf`;
                          a.click();
                        }
                        window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
                      } catch {
                        preview?.close();
                      }
                    }}
                  >
                    Result card
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AssessmentFormDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setEditing(null);
        }}
        classId={classId}
        initial={editing}
        loading={saveMut.isPending}
        onSubmit={(body) => saveMut.mutate(body)}
      />
    </div>
  );
}

export default function StudentDetailPage({
  caps,
  studentId,
  routes: routesProp,
}: {
  caps: ModuleActionCaps;
  studentId: string;
  routes?: AcademyStudentRoutes;
}) {
  const { user } = useAuth();
  const isAdminPanel = useIsAdminPanel();
  const [searchParams, setSearchParams] = useSearchParams();
  const routes =
    routesProp ?? (user?.role ? academyStudentRoutes(user.role, "registration") : null);
  const editHref = routes ? routes.edit(studentId) : "#";
  const activateHref = routes ? routes.activate(studentId) : "#";

  const { data: parentSiblings = [] } = useQuery({
    queryKey: ["parent-children-list", user?.id],
    queryFn: async () => {
      const { students } = await fetchAcademyStudents({ limit: 100 });
      return students;
    },
    enabled: user?.role === "parent",
  });

  const listHref =
    user?.role === "parent" && parentSiblings.length <= 1
      ? `/panel/parent`
      : routes?.list ?? "..";
  const listBackLabel =
    user?.role === "parent"
      ? parentSiblings.length <= 1
        ? "Back to dashboard"
        : "Back to My Children"
      : routes?.list.includes("/students")
        ? "Back to student records"
        : "Back to registration";

  const { data: record, isLoading, isError, error } = useQuery({
    queryKey: ["academy-student-record", studentId],
    queryFn: () => getAcademyStudentRecord(studentId),
  });

  const isPendingStudent = record?.student.status === "pending_fee";
  const isTeacherUser = user?.role === "teacher";
  const studentTabs = isPendingStudent
    ? (["profile"] as const)
    : isTeacherUser
      ? (["profile", "enrollment", "timetable", "attendance", "tests", "subjects"] as const)
      : (["profile", "enrollment", "timetable", "attendance", "fees", "tests", "subjects"] as const);
  const tabFromUrl = searchParams.get("tab") || "";
  const activeTab = (studentTabs as readonly string[]).includes(tabFromUrl)
    ? tabFromUrl
    : "profile";
  const setActiveTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === "profile") params.delete("tab");
    else params.set("tab", next);
    setSearchParams(params, { replace: true });
  };
  const [feeDialogOpen, setFeeDialogOpen] = useState(false);
  const goBack = useOneStepBack(listHref);

  if (isLoading) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-12 text-center text-muted-foreground">
        Loading student record…
      </div>
    );
  }

  if (isError || !record) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-12 space-y-4 text-center">
        <p className="text-destructive">{(error as Error)?.message || "Student not found"}</p>
        <Button variant="outline" asChild>
          <Link to={listHref}>Back to list</Link>
        </Button>
      </div>
    );
  }

  const { student, enrollment, attendance, fees, assessments } = record;
  const isPending = student.status === "pending_fee";
  const isParent = user?.role === "parent";
  const isTeacher = user?.role === "teacher";
  const hideSensitive = isTeacher;

  const photoSrc = student.photoImage ? resolveUploadUrl(student.photoImage) : null;
  const sessionName =
    typeof student.classId === "object" && student.classId && typeof student.classId.sessionId === "object"
      ? student.classId.sessionId?.name || ""
      : "";
  const sectionName =
    typeof student.sectionId === "object" && student.sectionId ? student.sectionId.sectionName : "";
  const todayRecord = (attendance.records || []).find((r) => recordDayYmd(r) === ymdLocal(new Date()));
  const todayStatus = todayRecord?.status || "";
  const todayLabel = todayStatus ? todayStatus.charAt(0).toUpperCase() + todayStatus.slice(1) : "Not marked";
  const todayTone =
    todayStatus === "present"
      ? "text-emerald-600"
      : todayStatus === "absent"
        ? "text-rose-600"
        : todayStatus === "late" || todayStatus === "leave"
          ? "text-amber-600"
          : "text-slate-500";
  const showMoney = !hideSensitive && !isParent;
  const avgPct = assessments.summary.averagePercentage;

  type TabCard = { key: string; tab: string; label: string; icon: LucideIcon };
  const tabCards: TabCard[] = [
    { key: "profile", tab: "profile", label: "Student Info", icon: User },
    ...(isPending
      ? []
      : [
          { key: "attendance", tab: "attendance", label: "Attendance", icon: CalendarDays },
          ...(showMoney ? [{ key: "fees", tab: "fees", label: "Fees", icon: Receipt }] : []),
          { key: "timetable", tab: "timetable", label: "Timetable", icon: Calendar },
          { key: "tests", tab: "tests", label: "Test", icon: ClipboardList },
          { key: "subjects", tab: "subjects", label: "Result", icon: Trophy },
        ]),
  ];
  const attendanceRate = attendance.summary.attendanceRate;
  type StatCard = {
    key: string;
    tab: string;
    label: string;
    value: React.ReactNode;
    icon: LucideIcon;
    box: string;
    iconBox: string;
    progress?: number;
  };
  const statCards: StatCard[] = isPending
    ? []
    : [
        {
          key: "attendance",
          tab: "attendance",
          label: "Attendance",
          value: attendanceRate != null ? `${attendanceRate}%` : "0%",
          icon: CalendarDays,
          box: "bg-primary text-primary-foreground border-primary",
          iconBox: "bg-white/15 text-white",
          progress: attendanceRate ?? 0,
        },
        ...(showMoney
          ? [
              {
                key: "fees",
                tab: "fees",
                label: "Fees",
                value: fees.summary.recordsCount,
                icon: Receipt,
                box: "bg-emerald-50 border-emerald-200 text-[#10244A]",
                iconBox: "bg-emerald-500 text-white",
              },
              {
                key: "paid",
                tab: "fees",
                label: "Paid",
                value: formatPkr(fees.summary.totalPaid),
                icon: CheckCircle2,
                box: "bg-violet-50 border-violet-200 text-[#10244A]",
                iconBox: "bg-violet-600 text-white",
              },
            ]
          : []),
        {
          key: "tests",
          tab: "tests",
          label: "Tests",
          value: assessments.summary.count,
          icon: ClipboardList,
          box: "bg-cyan-50 border-cyan-200 text-[#10244A]",
          iconBox: "bg-teal-600 text-white",
        },
        {
          key: "avg",
          tab: "tests",
          label: "Avg %",
          value: avgPct != null ? `${avgPct}%` : "—",
          icon: BarChart3,
          box: "bg-amber-50 border-amber-200 text-[#10244A]",
          iconBox: "bg-amber-500 text-white",
        },
      ];
  const tabCardClass = (on: boolean) =>
    cn(
      "flex h-11 min-w-[7.5rem] flex-[1_1_auto] items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-3 text-[14px] font-semibold shadow-sm transition-colors",
      on
        ? "border-primary bg-primary text-primary-foreground"
        : "border-slate-200 bg-white text-[#10244A] hover:border-primary/40 hover:bg-primary/5",
    );
  const metaItems: { icon: LucideIcon; text: React.ReactNode }[] = [
    sessionName ? { icon: CalendarDays, text: sessionName } : null,
    { icon: GraduationCap, text: `Class: ${classLabel(student.classId)}${sectionName ? ` · ${sectionName}` : ""}` },
    { icon: Hash, text: `Roll No: ${student.rollNumber || "—"}` },
    isPending
      ? { icon: IdCard, text: student.registrationNumber ? `Reg: ${student.registrationNumber}` : "Pending admission" }
      : {
          icon: CheckCircle2,
          text: (
            <>
              Status: <span className={todayTone}>{todayLabel}</span>
            </>
          ),
        },
  ].filter(Boolean) as { icon: LucideIcon; text: React.ReactNode }[];

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 space-y-3">
      {/* Header card */}
      <Card className="rounded-xl border-slate-200 bg-white px-4 py-3.5 shadow-sm sm:px-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#F4C76A] to-[#D9A441] p-[3px] shadow-sm">
              <span className="grid h-full w-full place-items-center overflow-hidden rounded-full bg-[#EEF2F8] text-2xl font-bold text-[#10244A]">
                {photoSrc ? (
                  <img src={photoSrc} alt={`${student.studentName} photo`} className="h-full w-full object-cover" />
                ) : (
                  initialsOf(student.studentName)
                )}
              </span>
            </span>
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-xl font-bold tracking-tight text-[#10244A] sm:text-2xl">
                  {student.studentName}
                </h1>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    isPending ? "bg-amber-100 text-amber-800" : "bg-[#dff3ef] text-[#10244A]",
                  )}
                >
                  {isPending ? "Pending fee" : student.status === "active" ? "Active" : student.status}
                  <span className={cn("h-2 w-2 rounded-full", isPending ? "bg-amber-500" : "bg-emerald-500")} />
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-y-1 text-[12.5px] font-semibold text-[#10244A]">
                {metaItems.map((m, i) => (
                  <span key={i} className="inline-flex items-center">
                    {i > 0 ? <span className="mx-3 h-4 w-px bg-slate-300" aria-hidden /> : null}
                    <span className="inline-flex items-center gap-1.5">
                      <m.icon className="h-3.5 w-3.5 text-slate-600" /> {m.text}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isAdminPanel ? (
              <Button variant="outline" className="h-10 gap-1.5 border-slate-300 px-5 font-semibold" onClick={goBack}>
                <ChevronLeft className="h-4 w-4" /> Back
              </Button>
            ) : (
              <Button variant="outline" className="h-10 gap-1.5 border-slate-300 px-4 font-semibold" asChild>
                <Link to={listHref}>
                  <ChevronLeft className="h-4 w-4" /> {listBackLabel}
                </Link>
              </Button>
            )}
            {!isPending && showMoney && (
              <Button
                variant="outline"
                className="h-10 gap-2 border-violet-300 font-semibold text-violet-700 hover:bg-violet-50 hover:text-violet-800"
                onClick={() => setFeeDialogOpen(true)}
              >
                <HandCoins className="h-4 w-4" /> Fee details
              </Button>
            )}
            {caps.canEdit &&
              (isPending ? (
                <Button className="h-10 gap-2 px-4 font-semibold" asChild>
                  <Link to={activateHref} replace>
                    <UserCheck className="h-4 w-4" /> Complete & activate
                  </Link>
                </Button>
              ) : (
                <Button className="h-10 gap-2 px-5 font-semibold" asChild>
                  <Link to={editHref} replace>
                    <Pencil className="h-4 w-4" /> Edit
                  </Link>
                </Button>
              ))}
          </div>
        </div>
      </Card>

      {isPending ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-muted-foreground">
          Admission intake only. Send the family to accounts to record the fee and complete enrollment
          (section, subjects, roll number, and portal logins).
        </div>
      ) : null}

      {statCards.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {statCards.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setActiveTab(c.tab)}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3 text-left shadow-sm transition-transform hover:-translate-y-0.5",
                c.box,
              )}
            >
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-lg", c.iconBox)}>
                <c.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-semibold opacity-90">{c.label}</span>
                <span className="block truncate text-xl font-bold leading-tight tabular-nums">{c.value}</span>
                {c.progress !== undefined ? (
                  <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full rounded-full bg-white" style={{ width: `${Math.min(100, c.progress)}%` }} />
                  </span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div role="tablist" className="flex flex-wrap gap-2.5">
          {tabCards.map((c) => {
            const on = c.tab === activeTab;
            return (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveTab(c.tab)}
                className={tabCardClass(on)}
              >
                <c.icon className="h-4 w-4 shrink-0" />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        <TabsContent value="profile" className="mt-3 focus-visible:outline-none">
          <ProfileTab student={student} enrollment={isPending ? undefined : enrollment} hideSensitive={hideSensitive} />
        </TabsContent>
        {!isPending && (
          <>
            <TabsContent value="enrollment" className="mt-3 focus-visible:outline-none">
              <EnrollmentTab record={record} />
            </TabsContent>
            <TabsContent value="timetable" className="mt-3 focus-visible:outline-none">
              <TimetableTab slots={record.timetable} />
            </TabsContent>
            <TabsContent value="attendance" className="mt-3 focus-visible:outline-none">
              <AttendanceTab
                studentId={studentId}
                allRecords={attendance.records || []}
                footer={<StudentSummaryCards student={student} hideSensitive={hideSensitive} />}
              />
            </TabsContent>
            {!hideSensitive && !isParent && (
              <TabsContent value="fees" className="mt-3 focus-visible:outline-none">
                <AcademyFeesManagement
                  caps={caps}
                  studentId={studentId}
                  routes={routes ?? undefined}
                  showGenerate={false}
                  showFilters={false}
                />
              </TabsContent>
            )}
            <TabsContent value="subjects" className="mt-3 focus-visible:outline-none">
              <StudentSubjectReports studentId={studentId} studentName={student.studentName} />
            </TabsContent>
            <TabsContent value="tests" className="mt-3 focus-visible:outline-none">
              <TestsTab
                record={record}
                studentId={studentId}
                classId={
                  typeof student.classId === "object" && student.classId
                    ? student.classId._id
                    : String(student.classId)
                }
                caps={caps}
              />
            </TabsContent>
          </>
        )}
      </Tabs>

      <StudentFeeDetailsDialog
        open={feeDialogOpen}
        onOpenChange={setFeeDialogOpen}
        studentId={studentId}
        caps={caps}
        routes={routes ?? undefined}
      />
    </div>
  );
}
