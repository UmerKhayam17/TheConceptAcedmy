import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarPlus, Check, CheckCircle2, ChevronRight, History, Loader2, PlusCircle, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { localTodayYmd } from "@/lib/localDate";
import {
  fetchAcademyClasses,
  fetchAcademyStudents,
  fetchAdditionalCharges,
  fetchAdvanceFeeQuote,
  fetchStudentFeeHistory,
  fetchSectionsByClass,
  payAdvanceFees,
  printFeeReceipt,
  type AcademyFeeRecord,
  type AcademyStudent,
  type FeeReceiptSize,
} from "@/lib/studentManagementApi";
import { cn } from "@/lib/utils";
import {
  cancelBtnClass,
  dialogShellClass,
  formLabelClass,
  ModalFooter,
  ModalHeader,
  primaryBtnClass,
  sectionCardClass,
  sectionTitleClass,
} from "./staffAdvanceShared";
import { formatPkr, MONTH_NAMES } from "./studentDisplayUtils";
import { applicableChargesForFees, chargeAppliesToStudent, defaultTickedChargeIds } from "@/lib/additionalCharges";
import { AdditionalChargesChecklist } from "./AdditionalChargesChecklist";
import { PaidFeesTable } from "./PaidFeesTable";

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "online", label: "Online" },
  { value: "other", label: "Other" },
];
const MAX_SLIP_BYTES = 5 * 1024 * 1024;
const LIST_LIMIT = 100;
const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60";
const bodyClass = "min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4";

const monthText = (m: { month: number; year: number }) => `${MONTH_NAMES[m.month - 1]} ${m.year}`;

/** "9th · Section B", from the populated class and section. */
function classText(s: AcademyStudent) {
  const cls = s.classId && typeof s.classId === "object" ? s.classId.className : "";
  const sec = s.sectionId && typeof s.sectionId === "object" ? s.sectionId.sectionName : "";
  return [cls, sec ? `Section ${sec}` : ""].filter(Boolean).join(" · ");
}

function Initials({ name }: { name: string }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary" aria-hidden>
      {letters}
    </span>
  );
}

/** Collect one student's upcoming months now. Those months are then not billed again. */
export default function AdvanceFeeDialog({
  open,
  onOpenChange,
  sessionId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={dialogShellClass("sm:max-w-[42rem] lg:max-w-[76rem]")}>
        {/* Mounted only while open, so every opening starts empty. */}
        <AdvanceFeeForm sessionId={sessionId} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AdvanceFeeForm({ sessionId, onClose }: { sessionId?: string; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [student, setStudent] = useState<AcademyStudent | null>(null);
  /** How many of the payable months are taken, always starting from the nearest one. */
  const [count, setCount] = useState(1);
  const [method, setMethod] = useState("cash");
  const [paidAt, setPaidAt] = useState(localTodayYmd());
  const [slipNumber, setSlipNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [slip, setSlip] = useState<File | null>(null);
  const [receipts, setReceipts] = useState<AcademyFeeRecord[] | null>(null);

  const term = search.trim();
  /** A class alone is enough to list its students; without one, type at least 2 letters. */
  const canList = Boolean(classId) || term.length >= 2;
  const classesQ = useQuery({
    queryKey: ["academy-classes", "advance-fee", sessionId],
    queryFn: () => fetchAcademyClasses({ status: "active", sessionId }),
  });
  const sectionsQ = useQuery({
    queryKey: ["academy-sections", "advance-fee", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: Boolean(classId),
  });
  const studentsQ = useQuery({
    queryKey: ["academy-students", "advance-fee", term, sessionId, classId, sectionId],
    queryFn: () =>
      fetchAcademyStudents({
        search: term || undefined,
        status: "active",
        limit: LIST_LIMIT,
        sessionId,
        classId: classId || undefined,
        sectionId: sectionId || undefined,
      }),
    enabled: !student && canList,
  });
  const quoteQ = useQuery({
    queryKey: ["advance-fee-quote", student?._id],
    queryFn: () => fetchAdvanceFeeQuote(student!._id),
    enabled: Boolean(student),
    staleTime: 0,
  });

  const historyQ = useQuery({
    queryKey: ["academy-fee-history", student?._id],
    queryFn: () => fetchStudentFeeHistory(student!._id),
    enabled: Boolean(student),
  });
  const chargesQ = useQuery({ queryKey: ["additional-charges"], queryFn: fetchAdditionalCharges, enabled: Boolean(student) });

  const quote = quoteQ.data;
  const admissionDue = quote?.admissionDue || 0;
  const payable = admissionDue > 0 ? [] : (quote?.months || []).filter((m) => m.status === "available" && m.amount > 0);
  const selected = payable.slice(0, count);
  const total = selected.reduce((sum, m) => sum + m.amount, 0);

  const feeStudent = historyQ.data?.student || student;
  const records = useMemo(() => historyQ.data?.records || [], [historyQ.data]);
  const paidFees = useMemo(
    () =>
      records
        .filter((r) => r.status === "paid" && r.amount > 0)
        .sort((a, b) => b.year - a.year || b.month - a.month),
    [records]
  );
  const payableKey = payable.map((m) => `${m.year}-${m.month}`).join(",");
  /** Charges that can apply to any month still payable (the same list Record payment shows). */
  const applicable = useMemo(
    () =>
      applicableChargesForFees(
        chargesQ.data || [],
        feeStudent,
        payableKey.split(",").filter(Boolean).map((k) => ({ month: Number(k.split("-")[1]), feeType: "monthly" as const }))
      ),
    [chargesQ.data, feeStudent, payableKey]
  );
  const [chargeIds, setChargeIds] = useState<string[] | null>(null);
  const applicableKey = applicable.map((c) => c._id).join(",");
  useEffect(() => {
    if (!historyQ.data || !chargesQ.data) return;
    // Chosen before → the saved choice; never chosen → every applicable charge ticked.
    const saved = historyQ.data.student?.chargesChosen
      ? applicable
          .map((c) => c._id)
          .filter((id) =>
            (historyQ.data.student?.defaultChargeIds || []).some(
              (x) => String(typeof x === "object" && x ? (x as { _id: string })._id : x) === id
            )
          )
      : defaultTickedChargeIds(historyQ.data.student, records, applicable);
    setChargeIds(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyQ.data, chargesQ.data, applicableKey]);
  const ticked = chargeIds || [];
  const tickedKey = ticked.join(",");
  /** Split of the selected months: charges come out of the agreed fee, the rest is tuition. */
  const split = useMemo(() => {
    let charges = 0;
    for (const m of selected) {
      const monthCharges = applicable
        .filter((c) => ticked.includes(c._id) && chargeAppliesToStudent(c, feeStudent, m.month))
        .reduce((t, c) => t + (Number(c.amount) || 0), 0);
      charges += monthCharges <= m.amount ? monthCharges : 0;
    }
    return { charges, tuition: total - charges };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.length, total, tickedKey, applicableKey, feeStudent]);

  const payMut = useMutation({
    mutationFn: () =>
      payAdvanceFees({
        studentId: student!._id,
        months: selected.map(({ month, year }) => ({ month, year })),
        expectedTotal: total,
        paymentMethod: method,
        paymentSlipNumber: slipNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        paidAt,
        slip,
        chargeIds: chargeIds ?? undefined,
      }),
    onSuccess: (result) => {
      for (const key of [
        "academy-fees",
        "academy-fees-summary",
        "academy-fee-history",
        "academy-student-record",
        "advance-fee-quote",
        "fee-defaulters",
      ]) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      toast({
        title: "Advance fee collected",
        description: `${result.paid} month${result.paid === 1 ? "" : "s"} · ${formatPkr(result.total)}`,
      });
      setReceipts(result.records);
    },
    onError: (e: Error) => {
      toast({ title: "Could not collect advance fee", description: e.message, variant: "destructive" });
      void quoteQ.refetch();
    },
  });

  const printMut = useMutation({
    mutationFn: ({ id, size }: { id: string; size: FeeReceiptSize }) => printFeeReceipt(id, size),
    onError: (e: Error) => toast({ title: "Could not print", description: e.message, variant: "destructive" }),
  });

  if (receipts) {
    return (
      <>
        <ModalHeader
          icon={CheckCircle2}
          title="Advance fee collected"
          description={`${student?.studentName}: these months are paid and will not be billed again.`}
        />
        <div className={bodyClass}>
          <section className={sectionCardClass}>
            <p className={sectionTitleClass}>Receipts</p>
            <ul className="divide-y">
              {receipts.map((r) => (
                <li key={r._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0">
                  <span>
                    <span className="font-medium text-foreground">{monthText(r)}</span>
                    <span className="ml-2 tabular-nums text-muted-foreground">{formatPkr(r.amount)}</span>
                  </span>
                  <span className="flex gap-1.5">
                    {(["a4", "thermal"] as const).map((size) => (
                      <Button
                        key={size}
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        disabled={printMut.isPending}
                        aria-label={`Print ${size === "a4" ? "A4" : "thermal"} receipt for ${monthText(r)}`}
                        onClick={() => printMut.mutate({ id: r._id, size })}
                      >
                        <Printer className="h-3.5 w-3.5" /> {size === "a4" ? "A4" : "Thermal"}
                      </Button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <ModalFooter>
          <Button className={primaryBtnClass} onClick={onClose}>
            Done
          </Button>
        </ModalFooter>
      </>
    );
  }

  const students = studentsQ.data?.students || [];

  return (
    <>
      <ModalHeader
        icon={CalendarPlus}
        title="Advance fee"
        description="Collect upcoming months now. Paid months are not billed again."
      />

      <div className={bodyClass}>
        {!student ? (
          <section className={sectionCardClass}>
            <p className={sectionTitleClass}>Find student</p>
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="advance-class" className={formLabelClass}>
                    Class
                  </Label>
                  <select
                    id="advance-class"
                    className={selectClass}
                    value={classId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      setSectionId("");
                    }}
                  >
                    <option value="">All classes</option>
                    {(classesQ.data || []).map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.className}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="advance-section" className={formLabelClass}>
                    Section
                  </Label>
                  <select
                    id="advance-section"
                    className={selectClass}
                    value={sectionId}
                    disabled={!classId}
                    onChange={(e) => setSectionId(e.target.value)}
                  >
                    <option value="">{classId ? "All sections" : "Choose a class first"}</option>
                    {(sectionsQ.data || []).map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.sectionName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="advance-student-search" className={formLabelClass}>
                  Student
                </Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="advance-student-search"
                    className="h-10 pl-9"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name, roll no or student ID"
                    autoComplete="off"
                  />
                </div>
              </div>
              {classesQ.isError || sectionsQ.isError ? (
                <p className="text-sm text-destructive">Could not load classes or sections. You can still search by name.</p>
              ) : null}

              {canList ? (
                <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border bg-background text-sm">
                  {studentsQ.isLoading ? <li className="px-3 py-3 text-muted-foreground">Loading students…</li> : null}
                  {studentsQ.isError ? (
                    <li className="px-3 py-3 text-destructive">{(studentsQ.error as Error).message}</li>
                  ) : null}
                  {students.map((s) => (
                    <li key={s._id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-primary/5"
                        onClick={() => {
                          setStudent(s);
                          setCount(1);
                        }}
                      >
                        <Initials name={s.studentName} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground">{s.studentName}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[s.rollNumber || s.studentId, s.fatherName].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">{classText(s)}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  ))}
                  {studentsQ.data && students.length === 0 ? (
                    <li className="px-3 py-3 text-muted-foreground">No active student found.</li>
                  ) : null}
                  {students.length >= LIST_LIMIT ? (
                    <li className="px-3 py-2 text-xs text-muted-foreground">
                      Showing the first {LIST_LIMIT}. Choose a section or type a name to find others.
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">Choose a class, or type at least 2 letters of the name.</p>
              )}
            </div>
          </section>
        ) : (
          <>
            <section className={cn(sectionCardClass, "flex items-center gap-3 space-y-0")}>
              <Initials name={student.studentName} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">{student.studentName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[classText(student), student.studentId, student.fatherName].filter(Boolean).join(" · ")}
                </p>
              </div>
              {quote ? (
                <div className="hidden shrink-0 text-right sm:block">
                  <p className="text-xs text-muted-foreground">Monthly fee</p>
                  <p className="font-semibold tabular-nums text-foreground">{formatPkr(quote.monthlyAmount)}</p>
                </div>
              ) : null}
              <Button size="sm" variant="outline" disabled={payMut.isPending} onClick={() => setStudent(null)}>
                Change
              </Button>
            </section>

            {quoteQ.isLoading ? <p className="text-sm text-muted-foreground">Loading months…</p> : null}
            {quoteQ.isError ? <p className="text-sm text-destructive">{(quoteQ.error as Error).message}</p> : null}

            {admissionDue > 0 ? (
              <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="space-y-1">
                  <p className="font-semibold">Collect the admission fee first</p>
                  <p>
                    <strong>{formatPkr(admissionDue)}</strong> of the admission fee is not paid yet. Collect it with{" "}
                    <strong>Record payment</strong> on the Fees page, then come back to collect advance months.
                  </p>
                </div>
              </div>
            ) : null}

            {quote && !admissionDue && quote.dues.count > 0 ? (
              <p className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  This student still owes <strong>{formatPkr(quote.dues.total)}</strong> for {quote.dues.count} earlier
                  voucher{quote.dues.count === 1 ? "" : "s"}. This payment will not clear it.
                </span>
              </p>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
              <div className="min-w-0 space-y-4">
                <section className={cn(sectionCardClass, "p-0")}>
                  <p className={cn(sectionTitleClass, "flex items-center gap-2 px-4 pt-3")}>
                    <History className="h-4 w-4 text-primary" /> Previous Paid Fees
                    {paidFees.length > 0 ? (
                      <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium normal-case text-emerald-700">
                        {paidFees.length} paid · {formatPkr(paidFees.reduce((t, f) => t + (Number(f.paidAmount) || f.amount), 0))}
                      </span>
                    ) : null}
                  </p>
                  {historyQ.isLoading ? (
                    <p className="px-4 pb-3 text-sm text-muted-foreground">Loading…</p>
                  ) : historyQ.isError ? (
                    <p className="px-4 pb-3 text-sm text-destructive">{(historyQ.error as Error).message}</p>
                  ) : paidFees.length === 0 ? (
                    <p className="px-4 pb-3 text-sm text-muted-foreground">No fees paid yet.</p>
                  ) : (
                    <PaidFeesTable fees={paidFees} />
                  )}
                </section>
                {quote && payable.length > 0 ? (
                  <section className={sectionCardClass}>
                    <p className={sectionTitleClass}>Pay up to</p>
                    <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 sm:grid-cols-4">
                      {quote.months.map((m) => {
                        const position = payable.indexOf(m);
                        const on = position >= 0 && position < count;
                        return (
                          <button
                            key={`${m.year}-${m.month}`}
                            type="button"
                            disabled={position < 0 || payMut.isPending}
                            aria-pressed={on}
                            onClick={() => setCount(position + 1)}
                            className={cn(
                              "relative rounded-lg border bg-background px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed",
                              on && "border-primary bg-primary text-primary-foreground",
                              !on && position >= 0 && "hover:border-primary/50 hover:bg-primary/5",
                              position < 0 && "bg-muted/50 text-muted-foreground",
                            )}
                          >
                            <span className="block font-medium">{monthText(m)}</span>
                            <span className="block text-xs tabular-nums opacity-80">
                              {position >= 0 ? formatPkr(m.amount) : m.status === "waived" ? "Waived" : "Already paid"}
                            </span>
                            {on ? <Check className="absolute right-2 top-2 h-3.5 w-3.5" aria-hidden /> : null}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tap the last month to pay; the months before it are included.
                    </p>
                  </section>
                ) : null}
                {quote && payable.length > 0 ? (
                  <>
                  {applicable.length > 0 ? (
                    <section className={sectionCardClass}>
                      <p className={cn(sectionTitleClass, "flex items-center gap-2")}>
                        <PlusCircle className="h-4 w-4 text-primary" /> Additional Charges
                      </p>
                      <div className="rounded-md border bg-background">
                        <AdditionalChargesChecklist charges={applicable} selectedIds={ticked} onChange={setChargeIds} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Ticked charges are taken out of the monthly fee; the rest is tuition. The amount to collect does not change.
                      </p>
                    </section>
                  ) : null}
                  </>
                ) : null}
              </div>
              <div className="min-w-0 space-y-4">
                {quote && !admissionDue && payable.length === 0 ? (
                  <p className={cn(sectionCardClass, "text-sm text-muted-foreground")}>
                    {quote.monthlyAmount <= 0
                      ? "This student has no monthly fee to collect."
                      : "There are no unpaid months left to collect in this session."}
                  </p>
                ) : null}
                {quote && payable.length > 0 ? (
                  <>
                  {selected.length > 0 ? (
                    <section className={sectionCardClass}>
                      <p className={sectionTitleClass}>Breakdown</p>
                      <dl className="divide-y rounded-md border bg-background text-sm">
                        <div className="flex justify-between px-3 py-2">
                          <dt className="text-muted-foreground">
                            Tuition · {selected.length} month{selected.length === 1 ? "" : "s"}
                          </dt>
                          <dd className="tabular-nums">{formatPkr(split.tuition)}</dd>
                        </div>
                        <div className="flex justify-between px-3 py-2">
                          <dt className="text-muted-foreground">Charges</dt>
                          <dd className="tabular-nums">{split.charges > 0 ? formatPkr(split.charges) : "—"}</dd>
                        </div>
                        <div className="flex justify-between px-3 py-2 font-semibold">
                          <dt>Total to collect</dt>
                          <dd className="tabular-nums text-primary">{formatPkr(total)}</dd>
                        </div>
                      </dl>
                    </section>
                  ) : null}
                  <section className={sectionCardClass}>
                    <p className={sectionTitleClass}>Payment details</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="advance-method" className={formLabelClass}>Payment method</Label>
                        <select
                          id="advance-method"
                          className={selectClass}
                          value={method}
                          onChange={(e) => setMethod(e.target.value)}
                        >
                          {METHODS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="advance-date" className={formLabelClass}>Payment date</Label>
                        <Input
                          id="advance-date"
                          type="date"
                          value={paidAt}
                          max={localTodayYmd()}
                          onChange={(e) => setPaidAt(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="advance-slip-number" className={formLabelClass}>Slip number (optional)</Label>
                        <Input
                          id="advance-slip-number"
                          value={slipNumber}
                          maxLength={100}
                          onChange={(e) => setSlipNumber(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="advance-slip" className={formLabelClass}>Payment slip (optional)</Label>
                        <Input
                          id="advance-slip"
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            if (file && file.size > MAX_SLIP_BYTES) {
                              e.target.value = "";
                              setSlip(null);
                              toast({
                                title: "Slip is too large",
                                description: "Upload an image or PDF up to 5 MB.",
                                variant: "destructive",
                              });
                              return;
                            }
                            setSlip(file);
                          }}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="advance-notes" className={formLabelClass}>Notes (optional)</Label>
                        <Input
                          id="advance-notes"
                          value={notes}
                          maxLength={500}
                          onChange={(e) => setNotes(e.target.value)}
                        />
                      </div>
                    </div>
                  </section>
                  </>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>

      {student && selected.length > 0 ? (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-background px-5 pt-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {selected.length} month{selected.length === 1 ? "" : "s"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {selected.length === 1
                ? monthText(selected[0])
                : `${monthText(selected[0])} to ${monthText(selected[selected.length - 1])}`}
            </p>
          </div>
          <p className="shrink-0 text-2xl font-bold tabular-nums text-primary">{formatPkr(total)}</p>
        </div>
      ) : null}
      <ModalFooter>
        <Button variant="outline" className={cancelBtnClass} onClick={onClose}>
          Cancel
        </Button>
        {student && !admissionDue ? (
          <Button
            className={primaryBtnClass}
            disabled={!selected.length || !paidAt || quoteQ.isFetching || payMut.isPending}
            onClick={() => payMut.mutate()}
          >
            {payMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {payMut.isPending ? "Saving…" : `Collect ${formatPkr(total)}`}
          </Button>
        ) : null}
      </ModalFooter>
    </>
  );
}
