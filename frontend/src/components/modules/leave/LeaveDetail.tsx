import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  Check,
  ChevronLeft,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  Hash,
  History,
  Phone,
  ShieldCheck,
  User,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import InfoSection from "@/components/modules/student-management/InfoSection";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useOneStepBack } from "@/hooks/useOneStepBack";
import { fetchLeaveRequests, LEAVE_KEY, LEAVE_STATUS, leavePerson, useLeaveLiveRefresh, type LeaveRequest } from "@/lib/leaveApi";
import { moduleHref } from "@/lib/panelMenus";
import { resolveUploadUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { EQUAL_COLUMNS } from "./equalColumns";
import { AttachmentButton, LeaveStatusPill } from "./LeaveShared";
import { useLeaveAnswer } from "./useLeaveAnswer";

const listHref = moduleHref("admin", "leave");

function dayText(ymd: string) {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function dateText(iso?: string) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

function timeText(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

const samePerson = (a: LeaveRequest, b: LeaveRequest) =>
  a.kind === b.kind && (a.kind === "student" ? a.student?._id === b.student?._id : a.applicant?._id === b.applicant?._id);

/** Admin: everything about one leave request, with the same approve / decline / cancel actions as the list. */
export default function LeaveDetail({ id, canDecide }: { id: string; canDecide: boolean }) {
  useLeaveLiveRefresh();
  const { ask, answerDialog } = useLeaveAnswer();
  const goBack = useOneStepBack(listHref);
  const [tab, setTab] = useState("details");
  const listQ = useQuery({ queryKey: LEAVE_KEY, queryFn: fetchLeaveRequests, refetchOnMount: "always" });
  const all = listQ.data || [];
  const r = all.find((x) => x._id === id);

  if (!r) {
    return (
      <div className="space-y-4 px-4 py-12 text-center sm:px-6 lg:px-8">
        <p className="text-sm text-muted-foreground">
          {listQ.isFetching ? "Loading request…" : listQ.isError ? (listQ.error as Error).message : "This leave request was not found."}
        </p>
        {listQ.isFetching ? null : (
          <Button variant="outline" asChild>
            <Link to={listHref}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Back to leave requests
            </Link>
          </Button>
        )}
      </div>
    );
  }

  const student = r.kind === "student";
  const others = all.filter((x) => x._id !== r._id && samePerson(x, r));
  const approvedDays = all
    .filter((x) => samePerson(x, r) && x.status === "approved")
    .reduce((n, x) => n + x.markedDays.length, 0);

  const photo = student ? r.student?.photo : r.applicant?.profileImage;
  const photoSrc = photo ? resolveUploadUrl(photo) : "";
  const name = leavePerson(r);
  const pending = r.status === "pending";
  const role = <span className="capitalize">{r.applicant?.role || "Staff"}</span>;
  const phone = r.applicant?.phone ? (
    <a className="text-primary hover:underline" href={`tel:${r.applicant.phone}`}>
      {r.applicant.phone}
    </a>
  ) : null;

  const metaItems: { icon: LucideIcon; text: ReactNode }[] = [
    { icon: CalendarDays, text: r.dateLabel },
    student
      ? { icon: GraduationCap, text: `Class: ${[r.student?.className, r.student?.sectionName].filter(Boolean).join(" · ") || "—"}` }
      : { icon: Briefcase, text: role },
    ...(student ? [{ icon: Hash, text: `Roll No: ${r.student?.rollNumber || "—"}` }] : []),
    { icon: User, text: `Applied by: ${student ? r.applicant?.name || "—" : "Self"}` },
  ];
  const cards: { label: string; value: number; tab: string; icon: LucideIcon; box: string; iconBox: string }[] = [
    { label: "School Days", value: r.schoolDays, tab: "details", icon: CalendarDays, box: "bg-primary text-primary-foreground border-primary", iconBox: "bg-white/15 text-white" },
    { label: "Marked as Leave", value: r.markedDays.length, tab: "attendance", icon: CalendarCheck2, box: "bg-emerald-50 border-emerald-200 text-[#10244A]", iconBox: "bg-emerald-500 text-white" },
    { label: "All Requests", value: others.length + 1, tab: "history", icon: ClipboardList, box: "bg-violet-50 border-violet-200 text-[#10244A]", iconBox: "bg-violet-600 text-white" },
    { label: "Total Leave Days", value: approvedDays, tab: "history", icon: CalendarOff, box: "bg-amber-50 border-amber-200 text-[#10244A]", iconBox: "bg-amber-500 text-white" },
  ];
  const tabs: { key: string; label: string; icon: LucideIcon }[] = [
    { key: "details", label: "Details", icon: User },
    { key: "attendance", label: "Attendance", icon: CalendarDays },
    { key: "history", label: "Other Requests", icon: History },
  ];

  return (
    <div className="w-full space-y-3 px-4 py-4 sm:px-6 lg:px-8">
      <Card className="rounded-xl border-slate-200 bg-white px-4 py-3.5 shadow-sm sm:px-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#F4C76A] to-[#D9A441] p-[3px] shadow-sm">
              <span className="grid h-full w-full place-items-center overflow-hidden rounded-full bg-[#EEF2F8] text-2xl font-bold text-[#10244A]">
                {photoSrc ? <img src={photoSrc} alt={`${name} photo`} className="h-full w-full object-cover" /> : initials(name)}
              </span>
            </span>
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-xl font-bold tracking-tight text-[#10244A] sm:text-2xl">{name}</h1>
                <LeaveStatusPill status={r.status} />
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
            <Button variant="outline" className="h-10 gap-1.5 border-slate-300 px-5 font-semibold" onClick={goBack}>
              <ChevronLeft className="h-4 w-4" /> Back
            </Button>
            {canDecide && pending ? (
              <>
                <Button
                  variant="outline"
                  className="h-10 gap-2 border-rose-300 font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  onClick={() => ask("reject", r)}
                >
                  <X className="h-4 w-4" /> Decline
                </Button>
                <Button className="h-10 gap-2 px-5 font-semibold" onClick={() => ask("approve", r)}>
                  <Check className="h-4 w-4" /> Approve
                </Button>
              </>
            ) : null}
            {canDecide && r.status === "approved" ? (
              <Button
                variant="outline"
                className="h-10 gap-2 border-rose-300 font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                onClick={() => ask("cancel", r)}
              >
                <Ban className="h-4 w-4" /> Cancel leave
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => setTab(c.tab)}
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
            </span>
          </button>
        ))}
      </div>

      <div role="tablist" className="flex flex-wrap gap-2.5">
        {tabs.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={tab === x.key}
            onClick={() => setTab(x.key)}
            className={cn(
              "flex h-11 min-w-[7.5rem] flex-[1_1_auto] items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-3 text-[14px] font-semibold shadow-sm transition-colors",
              tab === x.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-slate-200 bg-white text-[#10244A] hover:border-primary/40 hover:bg-primary/5",
            )}
          >
            <x.icon className="h-4 w-4 shrink-0" />
            <span>{x.label}</span>
          </button>
        ))}
      </div>

      {tab === "details" ? (
        <div className="space-y-3">
          <InfoSection
            title="Leave Information"
            icon={CalendarOff}
            watermark={CalendarOff}
            columns={[
              [
                { icon: CalendarDays, label: "First day", value: dayText(r.startDate) },
                { icon: Clock, label: "Applied on", value: timeText(r.createdAt) },
              ],
              [
                { icon: CalendarDays, label: "Last day", value: dayText(r.endDate) },
                { icon: FileText, label: "Attachment", value: r.attachmentType ? <AttachmentButton request={r} /> : "None" },
              ],
              [{ icon: ClipboardList, label: "Reason", value: r.reason }],
            ]}
          />
          {student ? (
            <InfoSection
              title="Student Information"
              icon={User}
              watermark={GraduationCap}
              columns={[
                [
                  {
                    icon: User,
                    label: "Student name",
                    value: r.student ? (
                      <Link className="text-primary hover:underline" to={`${moduleHref("admin", "students")}/${r.student._id}`}>
                        {r.student.name}
                      </Link>
                    ) : null,
                  },
                  { icon: Hash, label: "Roll number", value: r.student?.rollNumber },
                ],
                [
                  { icon: GraduationCap, label: "Class", value: r.student?.className },
                  { icon: GraduationCap, label: "Section", value: r.student?.sectionName },
                ],
                [
                  { icon: Users, label: "Applied by", value: r.applicant?.name },
                  { icon: Phone, iconClass: "text-emerald-600", label: "Phone", value: phone },
                ],
              ]}
            />
          ) : (
            <InfoSection
              title="Staff Information"
              icon={User}
              watermark={Briefcase}
              columns={[
                [{ icon: User, label: "Name", value: r.applicant?.name }],
                [{ icon: Briefcase, label: "Role", value: role }],
                [{ icon: Phone, iconClass: "text-emerald-600", label: "Phone", value: phone }],
              ]}
            />
          )}
          <InfoSection
            title="Admin Answer"
            icon={ShieldCheck}
            watermark={ShieldCheck}
            columns={[
              [
                { icon: ClipboardList, label: "Status", value: LEAVE_STATUS[r.status].label },
                { icon: FileText, label: "Note", value: r.adminNote },
              ],
              [{ icon: User, label: "Answered by", value: pending ? "Not answered yet" : r.reviewedBy?.name }],
              [{ icon: Clock, label: "Answered on", value: pending ? "—" : timeText(r.reviewedAt) }],
            ]}
          />
        </div>
      ) : null}

      {tab === "attendance" ? (
        <>
          <Table
            columns={["#", "Date", "Attendance"]}
            empty={pending ? "Days are marked when the request is approved." : "No days are marked for this request."}
          >
            {r.markedDays.map((day, i) => (
              <tr key={day} className="border-b last:border-0 hover:bg-muted/20">
                <td className="p-3 text-slate-600">{i + 1}</td>
                <td className="whitespace-nowrap p-3 font-semibold text-[#1a2b4b]">{dayText(day)}</td>
                <td className="p-3">
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Leave</span>
                </td>
              </tr>
            ))}
          </Table>
          {r.status === "approved" && r.markedDays.length < r.schoolDays ? (
            <p className="text-xs text-slate-500">Days already attended or off were left as they were.</p>
          ) : null}
        </>
      ) : null}

      {tab === "history" ? (
        <Table
          columns={[
            "Dates",
            "Days",
            "Reason",
            "Attachment",
            ...(student ? ["Applied by"] : []),
            "Applied on",
            "Status",
            "Answered by",
            "Answered on",
            "Admin note",
            "Actions",
          ]}
          empty="No other leave requests."
        >
          {others.map((x) => (
            <tr key={x._id} className="border-b last:border-0 hover:bg-muted/20">
              <td className="whitespace-nowrap p-3 font-semibold text-[#1a2b4b]">{x.dateLabel}</td>
              <td className="p-3 text-slate-600">{x.schoolDays}</td>
              <td className="max-w-[16rem] break-words p-3 text-slate-600">{x.reason}</td>
              <td className="p-3 text-slate-600">{x.attachmentType ? <AttachmentButton request={x} /> : "—"}</td>
              {student ? <td className="whitespace-nowrap p-3 text-slate-600">{x.applicant?.name || "—"}</td> : null}
              <td className="whitespace-nowrap p-3 text-slate-600">{dateText(x.createdAt)}</td>
              <td className="p-3">
                <LeaveStatusPill status={x.status} />
              </td>
              <td className="whitespace-nowrap p-3 text-slate-600">{(x.status !== "pending" && x.reviewedBy?.name) || "—"}</td>
              <td className="whitespace-nowrap p-3 text-slate-600">{x.status === "pending" ? "—" : dateText(x.reviewedAt)}</td>
              <td className="max-w-[16rem] break-words p-3 text-slate-600">{x.adminNote || "—"}</td>
              <td className="p-3">
                <Button asChild variant="ghost" size="icon" className="-ml-2 h-8 w-8 text-muted-foreground hover:text-primary">
                  <Link to={`${listHref}/${x._id}`} aria-label={`View request for ${x.dateLabel}`} title="View details">
                    <Eye className="h-4 w-4" />
                  </Link>
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      ) : null}

      {answerDialog}
    </div>
  );
}

function Table({ columns, empty, children }: { columns: string[]; empty: string; children: ReactNode[] }) {
  return (
    <Card className="overflow-hidden border-border/80 shadow-sm">
      <div className="overflow-x-auto">
        <table className={EQUAL_COLUMNS} style={{ gridTemplateColumns: `repeat(${columns.length}, auto)` }}>
          <thead>
            <tr className="border-b bg-muted/40">
              {columns.map((label) => (
                <th key={label} className="whitespace-nowrap p-3 text-left font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {children.length ? (
              children
            ) : (
              <tr>
                <td colSpan={columns.length} className="col-span-full p-10 text-center text-muted-foreground">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
