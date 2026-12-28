import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarCheck2, Check, Eye, GraduationCap, Hourglass, Paperclip, Search, UserRound, X } from "lucide-react";
import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import FilterToolbar from "@/components/modules/FilterToolbar";
import PanelStatCard from "@/components/modules/PanelStatCard";
import { Avatar } from "@/components/modules/appointments/AppointmentShared";
import ListPagination from "@/components/modules/student-management/ListPagination";
import { DEFAULT_PAGE_SIZE } from "@/components/modules/student-management/PageSizeSelect";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateRangePickerField } from "@/components/ui/date-range-picker";
import { Input } from "@/components/ui/input";
import { SquareCheckbox } from "@/components/ui/square-checkbox";
import { useSavedFilter, useSavedPair } from "@/hooks/useSavedFilter";
import { useToast } from "@/hooks/use-toast";
import {
  answerLeaves,
  daysText,
  fetchLeaveRequests,
  LEAVE_KEY,
  LEAVE_STATUS,
  leavePerson,
  useLeaveLiveRefresh,
  type LeaveRequest,
  type LeaveStatus,
} from "@/lib/leaveApi";
import { localTodayYmd } from "@/lib/localDate";
import { moduleHref } from "@/lib/panelMenus";
import { cn } from "@/lib/utils";
import AnswerDialog from "./AnswerDialog";
import { EQUAL_COLUMNS } from "./equalColumns";
import { LeaveStatusPill } from "./LeaveShared";
import { useLeaveAnswer } from "./useLeaveAnswer";

const SCOPE = "leave-requests";
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";

/** Only what is needed to decide; everything else is on the detail page. */
const COLUMNS = ["Name", "Type", "Class", "Section", "Applied by", "Applied on", "Dates", "Days", "Reason", "Status"];

const countText = (n: number) => `${n} request${n === 1 ? "" : "s"}`;

/** Admin page: every leave request, with approve / decline for one or several at once. */
export default function LeaveAdmin({ canDecide }: { canDecide: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  useLeaveLiveRefresh();
  const [search, setSearch] = useSavedFilter(SCOPE, "search", "");
  const [status, setStatus] = useSavedFilter<"" | LeaveStatus>(SCOPE, "status", "");
  const [kind, setKind] = useSavedFilter<"" | LeaveRequest["kind"]>(SCOPE, "kind", "");
  const [dateFrom, dateTo, setDateRange] = useSavedPair(SCOPE, "range", "", "");

  const { ask, answerDialog } = useLeaveAnswer();
  const navigate = useNavigate();
  const openDetail = (r: LeaveRequest) => navigate(`${moduleHref("admin", "leave")}/${r._id}`);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"approve" | "reject" | null>(null);
  useEffect(() => setPage(1), [search, status, kind, dateFrom, dateTo, pageSize]);

  const listQ = useQuery({ queryKey: LEAVE_KEY, queryFn: fetchLeaveRequests, refetchOnMount: "always" });
  const all = useMemo(() => listQ.data || [], [listQ.data]);
  const today = localTodayYmd();

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all
      .filter((r) => (!status || r.status === status) && (!kind || r.kind === kind))
      // Any leave with at least one day inside the chosen dates.
      .filter((r) => (!dateFrom || r.endDate >= dateFrom) && (!dateTo || r.startDate <= dateTo))
      .filter((r) =>
        [r.applicant?.name, r.applicant?.phone, r.student?.name, r.student?.rollNumber, r.student?.className, r.student?.sectionName, r.reason].some((v) =>
          (v || "").toLowerCase().includes(q),
        ),
      )
      .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  }, [all, search, status, kind, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  // Only waiting requests on the open page can be ticked, so nothing out of sight is ever answered.
  const selectable = canDecide ? pageRows.filter((r) => r.status === "pending") : [];
  const selected = selectable.filter((r) => selectedIds.includes(r._id));
  const allSelected = selectable.length > 0 && selected.length === selectable.length;
  const toggle = (id: string) => setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const awayToday = all.filter((r) => r.status === "approved" && r.markedDays.includes(today));
  const stats = [
    { label: "Waiting", value: all.filter((r) => r.status === "pending").length, hint: "Need your answer", icon: Hourglass, wrap: "bg-[#ffedd5]", ink: "text-[#ea580c]" },
    { label: "Staff on leave today", value: awayToday.filter((r) => r.kind === "staff").length, hint: "Approved requests", icon: UserRound, wrap: "bg-[#dbeafe]", ink: "text-[#2563eb]" },
    { label: "Students on leave today", value: awayToday.filter((r) => r.kind === "student").length, hint: "Approved requests", icon: GraduationCap, wrap: "bg-[#ede9fe]", ink: "text-[#7c3aed]" },
    { label: "Approved", value: all.filter((r) => r.status === "approved").length, hint: "All requests", icon: CalendarCheck2, wrap: "bg-[#d1fae5]", ink: "text-[#059669]" },
  ];

  const bulk = useMutation({
    mutationFn: ({ action, ids, note }: { action: "approve" | "reject"; ids: string[]; note: string }) => answerLeaves(ids, action, note),
    onSuccess: (r, { action }) => {
      const reasons = [...new Set(r.failed.map((f) => f.message))].join(". ");
      toast({
        title: `${countText(r.done)} ${action === "approve" ? "approved" : "declined"}`,
        description: r.failed.length
          ? `${countText(r.failed.length)} could not be answered: ${reasons}`
          : action === "approve"
            ? `${daysText(r.markedDays)} marked as Leave in attendance.`
            : "The applicants have been notified.",
        variant: r.failed.length ? "destructive" : "default",
      });
      setSelectedIds([]);
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
    onSettled: () => {
      setBulkAction(null);
      void qc.invalidateQueries({ queryKey: LEAVE_KEY });
    },
  });
  const selectedStaff = selected.filter((r) => r.kind === "staff").length;

  return (
    <div className="min-h-full space-y-4 bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <PanelStatCard
            key={s.label}
            label={s.label}
            value={listQ.isLoading ? "…" : s.value}
            hint={s.hint}
            icon={s.icon}
            iconWrapClass={s.wrap}
            iconClass={s.ink}
          />
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <FilterToolbar>
          <DateRangePickerField from={dateFrom} to={dateTo} onChange={setDateRange} />
          <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as "" | LeaveStatus)} aria-label="Status">
            <option value="">All statuses</option>
            {Object.entries(LEAVE_STATUS).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as "" | LeaveRequest["kind"])} aria-label="Staff or students">
            <option value="">Staff and students</option>
            <option value="staff">Staff</option>
            <option value="student">Students</option>
          </select>
          <div className="relative w-full min-w-[12rem] sm:max-w-md sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, class, reason..." className="h-10 pl-9" />
          </div>
          <ClearFiltersButton scope={SCOPE} />
        </FilterToolbar>
      </div>

      {selected.length ? (
        <Card className="border-border/80 p-3 shadow-sm sm:px-4 sm:py-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-[#1a2b4b]">{selected.length}</span> selected
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" size="sm" className="h-9 gap-1.5" disabled={bulk.isPending} onClick={() => setBulkAction("approve")}>
                <Check className="h-4 w-4" /> Approve selected
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                disabled={bulk.isPending}
                onClick={() => setBulkAction("reject")}
              >
                <X className="h-4 w-4" /> Decline selected
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 gap-1.5 text-muted-foreground"
                disabled={bulk.isPending}
                onClick={() => setSelectedIds([])}
              >
                <X className="h-4 w-4" /> Clear
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="overflow-hidden border-border/80 shadow-sm">
        <div className="overflow-x-auto">
          <table className={EQUAL_COLUMNS} style={{ gridTemplateColumns: `2.5rem repeat(${COLUMNS.length + 1}, auto)` }}>
            <thead>
              <tr className="border-b bg-muted/40">
                <th className="w-10 p-3 text-center">
                  {canDecide ? (
                    <SquareCheckbox
                      checked={allSelected}
                      indeterminate={!allSelected && selected.length > 0}
                      onChange={() => setSelectedIds(allSelected ? [] : selectable.map((r) => r._id))}
                      aria-label="Select all waiting requests on this page"
                    />
                  ) : null}
                </th>
                {COLUMNS.map((label) => (
                  <th key={label} className="whitespace-nowrap p-3 text-left font-medium">
                    {label}
                  </th>
                ))}
                <th className="p-3 text-left font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!pageRows.length ? (
                <tr>
                  <td colSpan={COLUMNS.length + 2} className="col-span-full p-10 text-center text-muted-foreground">
                    {listQ.isLoading
                      ? "Loading…"
                      : listQ.isError
                        ? `Could not load leave requests. ${(listQ.error as Error).message}`
                        : all.length
                          ? "No requests match your filters."
                          : "No leave requests yet."}
                  </td>
                </tr>
              ) : null}
              {pageRows.map((r) => (
                <tr
                  key={r._id}
                  className={cn(
                    "cursor-pointer border-b transition-colors last:border-0 hover:bg-sky-50/60",
                    selected.includes(r) && "bg-muted/50",
                  )}
                  onClick={() => openDetail(r)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openDetail(r);
                    }
                  }}
                  tabIndex={0}
                  role="link"
                  aria-label={`View ${leavePerson(r)}`}
                >
                  <td className="w-10 p-3 text-center" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    {canDecide && r.status === "pending" ? (
                      <SquareCheckbox checked={selectedIds.includes(r._id)} onChange={() => toggle(r._id)} aria-label={`Select ${leavePerson(r)}`} />
                    ) : null}
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={r.kind === "student" ? r.student?.photo : r.applicant?.profileImage} className="h-9 w-9 shrink-0" />
                      <span className="whitespace-nowrap font-semibold text-[#1a2b4b]">{leavePerson(r)}</span>
                    </div>
                  </td>
                  <td className="p-3">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
                        r.kind === "student" ? "bg-[#ede9fe] text-[#7c3aed]" : "bg-[#dbeafe] text-[#1d4ed8]",
                      )}
                    >
                      {r.kind === "student" ? "Student" : r.applicant?.role || "Staff"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap p-3 text-slate-600">{r.student?.className || "—"}</td>
                  <td className="whitespace-nowrap p-3 text-slate-600">{r.student?.sectionName || "—"}</td>
                  <td className="whitespace-nowrap p-3 text-slate-600">{r.kind === "staff" ? "Self" : r.applicant?.name || "—"}</td>
                  <td className="whitespace-nowrap p-3 text-slate-600" title={new Date(r.createdAt).toLocaleString("en-GB")}>
                    {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </td>
                  <td className="whitespace-nowrap p-3 text-slate-600">{r.dateLabel}</td>
                  <td className="whitespace-nowrap p-3 text-slate-600">{r.schoolDays}</td>
                  <td className="max-w-[16rem] p-3 text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate" title={r.reason}>
                        {r.reason}
                      </span>
                      {r.attachmentType ? <Paperclip className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Has an attachment" /> : null}
                    </div>
                  </td>
                  <td className="p-3">
                    <LeaveStatusPill status={r.status} />
                  </td>
                  <td className="p-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <div className="-ml-2 flex gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        onClick={() => openDetail(r)}
                        aria-label={`View ${leavePerson(r)}`}
                        title="View details"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {canDecide && r.status === "pending" ? (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                            onClick={() => ask("approve", r)}
                            aria-label={`Approve ${leavePerson(r)}`}
                            title="Approve"
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => ask("reject", r)}
                            aria-label={`Decline ${leavePerson(r)}`}
                            title="Decline"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </>
                      ) : canDecide && r.status === "approved" ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-amber-600 hover:bg-amber-50 hover:text-amber-700"
                          onClick={() => ask("cancel", r)}
                          aria-label={`Cancel leave ${leavePerson(r)}`}
                          title="Cancel leave"
                        >
                          <Ban className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length ? (
          <ListPagination
            page={safePage}
            totalPages={totalPages}
            total={rows.length}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            onPageChange={setPage}
            noun="requests"
          />
        ) : null}
      </Card>

      {answerDialog}
      <AnswerDialog
        open={Boolean(bulkAction)}
        action={bulkAction || "approve"}
        title={`${bulkAction === "reject" ? "Decline" : "Approve"} ${countText(selected.length)}?`}
        description="The same answer goes to every selected request."
        message={
          bulkAction === "reject"
            ? "The applicants will be notified."
            : `School days will be marked as Leave in attendance.${
                selectedStaff ? ` ${selectedStaff} of them ${selectedStaff === 1 ? "is" : "are"} from staff: leave days are deducted from salary.` : ""
              }`
        }
        placeholder="Every applicant will see it"
        confirmLabel={bulkAction === "reject" ? "Decline all" : "Approve all"}
        busy={bulk.isPending}
        onClose={() => setBulkAction(null)}
        onConfirm={(note) => bulkAction && bulk.mutate({ action: bulkAction, ids: selected.map((r) => r._id), note })}
      />
    </div>
  );
}
