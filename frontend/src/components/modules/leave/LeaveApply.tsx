import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarCheck2, CalendarDays, CalendarOff, CalendarX2, Hourglass, Paperclip, Plus, Send, X } from "lucide-react";
import PanelStatCard from "@/components/modules/PanelStatCard";
import { Avatar, EmptyState } from "@/components/modules/appointments/AppointmentShared";
import ParentChildSelectBanner, { classSectionLine, useParentSelectedChild } from "@/components/modules/parent/ParentChildSelectBanner";
import ParentMobilePageHeader from "@/components/modules/parent/ParentMobilePageHeader";
import ListPagination from "@/components/modules/student-management/ListPagination";
import { DEFAULT_PAGE_SIZE } from "@/components/modules/student-management/PageSizeSelect";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAppBack } from "@/hooks/useAppBack";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useToast } from "@/hooks/use-toast";
import { BLOG_IMAGE_TYPES, prepareBlogImage } from "@/lib/blogImage";
import {
  answerLeave,
  applyForLeave,
  daysText,
  fetchLeaveRequests,
  LEAVE_KEY,
  useLeaveLiveRefresh,
  type LeaveRequest,
  type LeaveStatus,
} from "@/lib/leaveApi";
import type { Role } from "@/lib/auth";
import { localTodayYmd } from "@/lib/localDate";
import { moduleHref } from "@/lib/panelMenus";
import { cn } from "@/lib/utils";
import { AttachmentButton, LeaveStatusPill } from "./LeaveShared";

const MAX_PDF = 5 * 1024 * 1024;
/** Same card and button looks as the other phone pages (Meet a Teacher). */
const phoneCard = "rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]";
const phoneButton = "h-12 w-full gap-2 rounded-xl bg-[#0867cc] text-[15px] font-bold hover:bg-[#0757ad]";
const VIEWS = [
  ["all", "All"],
  ["pending", "Waiting"],
  ["approved", "Approved"],
  ["rejected", "Not approved"],
] as const;
type View = (typeof VIEWS)[number][0];

function ymdPlus(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localTodayYmd(d);
}

/**
 * Leave page of teachers, accountants (own leave) and parents (their child's leave).
 * `/leave/new` is the application form: a page of its own on phones, a dialog over the list on computers.
 */
export default function LeaveApply({ role, creating }: { role: Role; creating: boolean }) {
  const parent = role === "parent";
  const listHref = moduleHref(role, "leave");
  const navigate = useNavigate();
  const { state } = useLocation();
  const goBack = useAppBack(creating ? listHref : `/panel/${role}`);
  /** After sending, always show the list (the form may have been opened from another page). */
  const showList = () => ((state as { fromList?: boolean } | null)?.fromList ? goBack() : navigate(listHref, { replace: true }));
  const qc = useQueryClient();
  const phone = usePhoneLayout();
  const { toast } = useToast();
  useLeaveLiveRefresh();
  const [cancelling, setCancelling] = useState<LeaveRequest | null>(null);
  const listQ = useQuery({ queryKey: LEAVE_KEY, queryFn: fetchLeaveRequests, refetchOnMount: "always" });
  const { children, childrenLoading, selected: child, selectedStudentId, setSelectedStudentId } = useParentSelectedChild({ enabled: parent });
  // Parents see the chosen child, as on every other parent page.
  const requests = (listQ.data || []).filter((r) => !parent || !selectedStudentId || r.student?._id === selectedStudentId);
  const count = (status: LeaveStatus) => requests.filter((r) => r.status === status).length;
  const [view, setView] = useSavedFilter<View>("my-leave", "view", "all", { quiet: true });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  useEffect(() => setPage(1), [view, pageSize, selectedStudentId]);
  const rows = view === "all" ? requests : requests.filter((r) => r.status === view);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const cancel = useMutation({
    mutationFn: (id: string) => answerLeave(id, "cancel"),
    onSuccess: () => {
      toast({ title: "Request withdrawn" });
      setCancelling(null);
    },
    onError: (err: Error) => toast({ title: "Could not withdraw", description: err.message, variant: "destructive" }),
    onSettled: () => qc.invalidateQueries({ queryKey: LEAVE_KEY }),
  });

  const withdrawDialog = (
    <AlertDialog open={Boolean(cancelling)} onOpenChange={(o) => !o && setCancelling(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Withdraw this request?</AlertDialogTitle>
          <AlertDialogDescription>Your leave request for {cancelling?.dateLabel} will be cancelled.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction disabled={cancel.isPending} onClick={() => cancelling && cancel.mutate(cancelling._id)}>
            Withdraw
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (phone) {
    return (
      <div className="min-h-full bg-[#F4F6F8] pb-10">
        {/* Teachers get this title bar from the panel itself. */}
        {parent ? <ParentMobilePageHeader title={creating ? "Apply for Leave" : "Leave Requests"} onBack={goBack} /> : null}
        <div className={cn("space-y-4", parent ? "pt-1" : "pt-4")}>
          {parent ? <ParentChildSelectBanner /> : null}
          <div className="space-y-4 px-4">
            {creating ? (
              <>
                {role === "accountant" ? (
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={goBack}>
                    <ArrowLeft className="h-4 w-4" /> Back to requests
                  </Button>
                ) : null}
                <div className={phoneCard}>
                  <LeaveForm parent={parent} phone onSent={showList} />
                </div>
              </>
            ) : (
              <>
                <Button asChild className={phoneButton}>
                  <Link to={`${listHref}/new`} state={{ fromList: true }}>
                    <Plus className="h-5 w-5" /> Apply for leave
                  </Link>
                </Button>
                {listQ.isLoading ? (
                  <div className="h-28 animate-pulse rounded-[20px] bg-white" />
                ) : !requests.length ? (
                  <EmptyState
                    icon={<CalendarOff className="h-6 w-6" />}
                    title={listQ.isError ? "Could not load requests" : "No leave requests yet"}
                    hint={listQ.isError ? (listQ.error as Error).message : "Your requests and the admin's answers appear here."}
                  />
                ) : (
                  <>
                    <PhoneSection title="Waiting for answer" items={requests.filter((r) => r.status === "pending")} onWithdraw={setCancelling} />
                    <PhoneSection title="Answered" items={requests.filter((r) => r.status !== "pending")} onWithdraw={setCancelling} />
                  </>
                )}
              </>
            )}
          </div>
        </div>
        {withdrawDialog}
      </div>
    );
  }

  const stats = [
    { label: "Waiting", value: count("pending"), hint: "Not answered yet", icon: Hourglass, wrap: "bg-[#ffedd5]", ink: "text-[#ea580c]" },
    { label: "Approved", value: count("approved"), hint: "Requests accepted", icon: CalendarCheck2, wrap: "bg-[#d1fae5]", ink: "text-[#059669]" },
    { label: "Not approved", value: count("rejected"), hint: "Requests declined", icon: CalendarX2, wrap: "bg-[#fee2e2]", ink: "text-[#dc2626]" },
    {
      label: "Leave days",
      value: requests.reduce((n, r) => n + (r.status === "approved" ? r.markedDays.length : 0), 0),
      hint: "Marked in attendance",
      icon: CalendarDays,
      wrap: "bg-[#dbeafe]",
      ink: "text-[#2563eb]",
    },
  ];

  return (
    <div className="min-h-full space-y-4 bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-5 py-3.5 shadow-sm ring-1 ring-black/[0.04]">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
            <CalendarOff className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-tight tracking-tight text-[#1a2b4b]">Leave Requests</h2>
            <p className="mt-0.5 text-sm leading-snug text-slate-500">
              {parent ? "Apply for your child's leave and see the admin's answer." : "Apply for leave and see the admin's answer."}
            </p>
          </div>
        </div>
        {parent ? (
          <div className="flex items-center gap-3 rounded-lg bg-primary/5 px-3 py-2">
            <Avatar src={child?.photoImage} className="h-9 w-9" />
            <div className="min-w-0">
              {children.length > 1 ? (
                <select
                  aria-label="Child"
                  className="h-8 rounded-md border border-input bg-background px-3 text-sm font-semibold"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                >
                  {children.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.studentName}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm font-bold text-[#1a2b4b]">{childrenLoading ? "Loading…" : child?.studentName || "No child linked"}</p>
              )}
              <p className="text-xs text-slate-500">{child ? classSectionLine(child) : "—"}</p>
            </div>
          </div>
        ) : null}
      </div>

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

      <Card className="overflow-hidden border-border/80 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {VIEWS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-[13px] font-semibold",
                  view === value ? "bg-white text-[#0867cc] shadow-sm" : "text-slate-600",
                )}
              >
                {label} ({value === "all" ? requests.length : count(value)})
              </button>
            ))}
          </div>
          <Button asChild className="h-9 gap-1.5">
            <Link to={`${listHref}/new`} state={{ fromList: true }}>
              <Plus className="h-4 w-4" /> Apply for leave
            </Link>
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                {[...(parent ? ["Student"] : []), "Dates", "Reason", "Attachment", "Status"].map((label) => (
                  <th key={label} className="whitespace-nowrap p-3 text-left font-medium">
                    {label}
                  </th>
                ))}
                <th className="p-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {!pageRows.length ? (
                <tr>
                  <td colSpan={parent ? 6 : 5} className="p-10 text-center text-muted-foreground">
                    {listQ.isLoading
                      ? "Loading…"
                      : listQ.isError
                        ? `Could not load requests. ${(listQ.error as Error).message}`
                        : requests.length
                          ? "No requests in this list."
                          : "No leave requests yet. Use Apply for leave to send one."}
                  </td>
                </tr>
              ) : null}
              {pageRows.map((r) => (
                <tr key={r._id} className="border-b last:border-0 hover:bg-muted/20">
                  {parent ? (
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={r.student?.photo} className="h-9 w-9 shrink-0" />
                        <span className="font-semibold text-[#0F172A]">{r.student?.name || "—"}</span>
                      </div>
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap p-3">
                    <p className="font-semibold text-[#0F172A]">{r.dateLabel}</p>
                    <p className="text-[12px] text-slate-500">{daysText(r.schoolDays)}</p>
                  </td>
                  <td className="max-w-[22rem] break-words p-3 text-slate-700">
                    {r.reason}
                    {r.adminNote ? <p className="mt-0.5 text-[12px] text-[#0867cc]">Admin: {r.adminNote}</p> : null}
                  </td>
                  <td className="p-3">
                    {r.attachmentType ? <AttachmentButton request={r} /> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="p-3">
                    <LeaveStatusPill status={r.status} />
                  </td>
                  <td className="p-3 text-right">
                    {r.canCancel ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => setCancelling(r)}>
                        Withdraw
                      </Button>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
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

      <Dialog open={creating} onOpenChange={(open) => !open && goBack()}>
        {/* A click beside the dialog must not throw away what was typed. */}
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Apply for leave</DialogTitle>
            <DialogDescription>The admin gets your request right away.</DialogDescription>
          </DialogHeader>
          <LeaveForm parent={parent} onSent={showList} />
        </DialogContent>
      </Dialog>
      {withdrawDialog}
    </div>
  );
}

/** Edge and date tile colours of the phone card. */
const CARD_TONE: Record<LeaveStatus, { edge: string; tile: string }> = {
  pending: { edge: "border-l-amber-400", tile: "bg-amber-500" },
  approved: { edge: "border-l-emerald-500", tile: "bg-emerald-600" },
  rejected: { edge: "border-l-rose-500", tile: "bg-rose-600" },
  cancelled: { edge: "border-l-slate-300", tile: "bg-slate-400" },
};

const shortDate = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-GB", options);

/** Label left, value right, as in the phone fee voucher. */
function CardRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[#EEF2F6] py-2.5 last:border-b-0">
      <dt className="shrink-0 text-[13px] font-medium text-[#94A3B8]">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[14px] font-bold text-[#102A43]">{children}</dd>
    </div>
  );
}

const cardAction = "h-12 flex-1 gap-1.5 rounded-none border-0 bg-transparent text-[14px] font-bold shadow-none";

function PhoneLeaveCard({ request: r, onWithdraw }: { request: LeaveRequest; onWithdraw: (r: LeaveRequest) => void }) {
  const tone = CARD_TONE[r.status];
  const first = new Date(`${r.startDate}T12:00:00`);
  return (
    <article className={cn(phoneCard, "overflow-hidden border-l-4 p-0", tone.edge)}>
      <div className="flex items-center gap-3 px-4 pt-4">
        <span className="w-12 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white text-center" aria-hidden>
          <span className={cn("block py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-white", tone.tile)}>
            {shortDate(first, { month: "short" })}
          </span>
          <span className="block py-1 text-[19px] font-extrabold leading-none text-[#0F172A]">{first.getDate()}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-extrabold leading-snug text-[#0F172A]">{r.dateLabel}</p>
          <p className="mt-0.5 text-[12.5px] font-semibold text-[#64748B]">
            {r.startDate === r.endDate ? `${shortDate(first, { weekday: "long" })} · ` : ""}
            {daysText(r.schoolDays)}
          </p>
        </div>
        <LeaveStatusPill status={r.status} />
      </div>
      <dl className="mt-3 border-t border-[#EEF2F6] px-4">
        <CardRow label="Reason">{r.reason}</CardRow>
        <CardRow label="Applied on">{shortDate(new Date(r.createdAt), { day: "numeric", month: "short", year: "numeric" })}</CardRow>
        {r.adminNote ? <CardRow label="Admin note">{r.adminNote}</CardRow> : null}
      </dl>
      {r.attachmentType || r.canCancel ? (
        <div className="flex divide-x divide-[#EEF2F6] border-t border-[#EEF2F6] bg-[#F8FAFC]">
          <AttachmentButton request={r} className={cn(cardAction, "text-[#0867cc] hover:bg-[#EFF6FF] hover:text-[#0867cc]")} />
          {r.canCancel ? (
            <Button
              type="button"
              variant="ghost"
              className={cn(cardAction, "text-rose-600 hover:bg-rose-50 hover:text-rose-700")}
              onClick={() => onWithdraw(r)}
            >
              <X className="h-4 w-4" /> Withdraw
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function PhoneSection({ title, items, onWithdraw }: { title: string; items: LeaveRequest[]; onWithdraw: (r: LeaveRequest) => void }) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h3 className="px-1 text-[13px] font-extrabold uppercase tracking-wide text-[#64748B]">{title}</h3>
      {items.map((r) => (
        <PhoneLeaveCard key={r._id} request={r} onWithdraw={onWithdraw} />
      ))}
    </section>
  );
}

/** On phones the child is chosen in the banner above the form, like on the other parent pages. */
function LeaveForm({ parent, phone, onSent }: { parent: boolean; phone?: boolean; onSent: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { children, childrenLoading, selectedStudentId, setSelectedStudentId } = useParentSelectedChild({ enabled: parent });
  const [startDate, setStartDate] = useState(ymdPlus(1));
  const [endDate, setEndDate] = useState(ymdPlus(1));
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const apply = useMutation({
    mutationFn: () =>
      applyForLeave({ student: parent ? selectedStudentId : undefined, startDate, endDate, reason: reason.trim(), attachment: file }),
    onSuccess: () => {
      toast({ title: "Request sent", description: "You will get a notification when the admin answers." });
      void qc.invalidateQueries({ queryKey: LEAVE_KEY });
      onSent();
    },
    onError: (err: Error) => toast({ title: "Could not send the request", description: err.message, variant: "destructive" }),
  });

  const pickFile = async (picked?: File) => {
    if (!picked) return;
    try {
      if (picked.type === "application/pdf") {
        if (picked.size > MAX_PDF) throw new Error("This PDF is too large. Choose one up to 5 MB.");
        setFile(picked);
      } else if (BLOG_IMAGE_TYPES.includes(picked.type)) {
        // Phone photos are shrunk, so the upload is quick and within the limit.
        const small = await prepareBlogImage(picked);
        setFile(small === picked ? picked : new File([small], picked.name.replace(/\.\w+$/, "") + small.name.replace(/^.*(\.\w+)$/, "$1"), { type: small.type }));
      } else throw new Error("Choose a photo (JPG, PNG, WebP) or a PDF.");
    } catch (err) {
      toast({ title: "Could not attach the file", description: (err as Error).message, variant: "destructive" });
    }
  };

  const datesOk = Boolean(startDate && endDate && endDate >= startDate);
  const ready = datesOk && reason.trim().length >= 3 && (!parent || Boolean(selectedStudentId)) && !apply.isPending;

  return (
    <form
      className="space-y-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (ready) apply.mutate();
      }}
    >
      {parent && !phone ? (
        <div className="space-y-1.5">
          <Label htmlFor="leave-child">Child</Label>
          <select
            id="leave-child"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={selectedStudentId}
            disabled={!children.length}
            onChange={(e) => setSelectedStudentId(e.target.value)}
          >
            {children.length ? null : <option value="">{childrenLoading ? "Loading…" : "No child linked"}</option>}
            {children.map((c) => (
              <option key={c._id} value={c._id}>
                {c.studentName}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="leave-start">First day</Label>
          <Input
            id="leave-start"
            type="date"
            className="px-2 sm:px-3"
            value={startDate}
            min={ymdPlus(-30)}
            max={ymdPlus(180)}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (e.target.value > endDate) setEndDate(e.target.value);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="leave-end">Last day</Label>
          <Input
            id="leave-end"
            type="date"
            className="px-2 sm:px-3"
            value={endDate}
            min={startDate}
            max={ymdPlus(180)}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>
      {startDate && endDate && !datesOk ? (
        <p className="text-sm text-destructive">The last day must be on or after the first day.</p>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor="leave-reason">Reason</Label>
        <Textarea
          id="leave-reason"
          rows={4}
          maxLength={500}
          value={reason}
          placeholder="e.g. Fever, the doctor advised rest"
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Attachment (optional)</p>
        <input
          ref={fileInput}
          type="file"
          hidden
          data-testid="leave-file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => {
            void pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {file ? (
          <div className="flex h-10 items-center gap-2 rounded-md border px-3 text-sm">
            <Paperclip className="h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <button type="button" aria-label="Remove attachment" className="shrink-0 text-slate-500 hover:text-red-600" onClick={() => setFile(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Button type="button" variant="outline" className="h-10 w-full gap-2" onClick={() => fileInput.current?.click()}>
            <Paperclip className="h-4 w-4" /> Add photo or PDF
          </Button>
        )}
        <p className="text-xs text-muted-foreground">For example a doctor's note, up to 5 MB.</p>
      </div>
      <Button type="submit" className={phone ? phoneButton : "h-11 w-full gap-2"} disabled={!ready}>
        <Send className="h-4 w-4" /> {apply.isPending ? "Sending…" : "Send request"}
      </Button>
    </form>
  );
}
