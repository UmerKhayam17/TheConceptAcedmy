import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { localTodayYmd } from "@/lib/localDate";
import {
  fetchAcademyStudents,
  fetchAdvanceFeeQuote,
  payAdvanceFees,
  printFeeReceipt,
  type AcademyFeeRecord,
  type AcademyStudent,
  type FeeReceiptSize,
} from "@/lib/studentManagementApi";
import { cn } from "@/lib/utils";
import { formatPkr, MONTH_NAMES } from "./studentDisplayUtils";

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "online", label: "Online" },
  { value: "other", label: "Other" },
];
const MAX_SLIP_BYTES = 5 * 1024 * 1024;
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

const monthText = (m: { month: number; year: number }) => `${MONTH_NAMES[m.month - 1]} ${m.year}`;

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
      <DialogContent className="max-h-[92vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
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
  const studentsQ = useQuery({
    queryKey: ["academy-students", "advance-fee", term, sessionId],
    queryFn: () => fetchAcademyStudents({ search: term, status: "active", limit: 12, sessionId }),
    enabled: !student && term.length >= 2,
  });
  const quoteQ = useQuery({
    queryKey: ["advance-fee-quote", student?._id],
    queryFn: () => fetchAdvanceFeeQuote(student!._id),
    enabled: Boolean(student),
    staleTime: 0,
  });

  const quote = quoteQ.data;
  const payable = (quote?.months || []).filter((m) => m.status === "available" && m.amount > 0);
  const selected = payable.slice(0, count);
  const total = selected.reduce((sum, m) => sum + m.amount, 0);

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
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Advance fee collected
          </DialogTitle>
          <DialogDescription>
            {student?.studentName}: these months are paid and will not be billed again.
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-lg border">
          {receipts.map((r) => (
            <li key={r._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{monthText(r)}</span>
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
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Advance fee</DialogTitle>
        <DialogDescription>Collect upcoming months now. Paid months are not billed again.</DialogDescription>
      </DialogHeader>

      {!student ? (
        <div className="space-y-2">
          <Label htmlFor="advance-student-search">Student</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="advance-student-search"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, roll no or student ID"
              autoComplete="off"
            />
          </div>
          {term.length >= 2 ? (
            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border text-sm">
              {studentsQ.isLoading ? <li className="px-3 py-2 text-muted-foreground">Searching…</li> : null}
              {studentsQ.isError ? (
                <li className="px-3 py-2 text-destructive">{(studentsQ.error as Error).message}</li>
              ) : null}
              {studentsQ.data?.students.map((s) => (
                <li key={s._id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-muted/50"
                    onClick={() => {
                      setStudent(s);
                      setCount(1);
                    }}
                  >
                    <span className="font-medium">{s.studentName}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {[s.studentId, s.fatherName].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
              {studentsQ.data && studentsQ.data.students.length === 0 ? (
                <li className="px-3 py-2 text-muted-foreground">No active student found.</li>
              ) : null}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">Type at least 2 letters.</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{student.studentName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[student.studentId, student.fatherName].filter(Boolean).join(" · ")}
                {quote ? ` · ${formatPkr(quote.monthlyAmount)} per month` : ""}
              </p>
            </div>
            <Button size="sm" variant="outline" disabled={payMut.isPending} onClick={() => setStudent(null)}>
              Change
            </Button>
          </div>

          {quoteQ.isLoading ? <p className="text-sm text-muted-foreground">Loading months…</p> : null}
          {quoteQ.isError ? <p className="text-sm text-destructive">{(quoteQ.error as Error).message}</p> : null}

          {quote && quote.dues.count > 0 ? (
            <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This student still owes {formatPkr(quote.dues.total)} for {quote.dues.count} earlier voucher
                {quote.dues.count === 1 ? "" : "s"}. This payment will not clear it.
              </span>
            </p>
          ) : null}

          {quote && payable.length === 0 ? (
            <p className="rounded-lg border px-3 py-3 text-sm text-muted-foreground">
              {quote.monthlyAmount <= 0
                ? "This student has no monthly fee to collect."
                : "There are no unpaid months left to collect in this session."}
            </p>
          ) : null}

          {quote && payable.length > 0 ? (
            <>
              <div className="space-y-2">
                <Label>Pay up to</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                          "rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed",
                          on && "border-primary bg-primary text-primary-foreground",
                          !on && position >= 0 && "hover:border-primary/50 hover:bg-primary/5",
                          position < 0 && "bg-muted/50 text-muted-foreground",
                        )}
                      >
                        <span className="block font-medium">{monthText(m)}</span>
                        <span className="block text-xs tabular-nums opacity-80">
                          {position >= 0 ? formatPkr(m.amount) : m.status === "waived" ? "Waived" : "Already paid"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  Tap the last month to pay; the months before it are included.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="advance-method">Payment method</Label>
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
                  <Label htmlFor="advance-date">Payment date</Label>
                  <Input
                    id="advance-date"
                    type="date"
                    value={paidAt}
                    max={localTodayYmd()}
                    onChange={(e) => setPaidAt(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="advance-slip-number">Slip number (optional)</Label>
                  <Input
                    id="advance-slip-number"
                    value={slipNumber}
                    maxLength={100}
                    onChange={(e) => setSlipNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="advance-slip">Payment slip (optional)</Label>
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
                  <Label htmlFor="advance-notes">Notes (optional)</Label>
                  <Input
                    id="advance-notes"
                    value={notes}
                    maxLength={500}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-3">
                <span className="text-sm font-medium">
                  {selected.length} month{selected.length === 1 ? "" : "s"}
                </span>
                <span className="text-2xl font-bold tabular-nums text-primary">{formatPkr(total)}</span>
              </div>
            </>
          ) : null}
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {student ? (
          <Button
            className="gap-2"
            disabled={!selected.length || !paidAt || quoteQ.isFetching || payMut.isPending}
            onClick={() => payMut.mutate()}
          >
            {payMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {payMut.isPending ? "Saving…" : `Collect ${formatPkr(total)}`}
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
