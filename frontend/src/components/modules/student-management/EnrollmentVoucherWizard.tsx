import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  assignSectionAfterPayment,
  fetchAcademyStudents,
  fetchConcessionCategories,
  fetchDisciplinesByClassWithMeta,
  fetchEnrollmentSubjects,
  fetchSectionsByClass,
  getAcademyStudent,
  applyFeeCharges,
  fetchAdditionalCharges,
  prepareEnrollmentVoucher,
  payAcademyFees,
  previewFees,
  printFeeChallan,
  type AcademyFeeRecord,
  type AcademyStudent,
  type FeePreview,
} from "@/lib/studentManagementApi";
import {
  applicableChargesForFees,
  defaultTickedChargeIds,
  feeAmountWithCharges,
} from "@/lib/additionalCharges";
import { formatPkr } from "./studentDisplayUtils";
import { cn } from "@/lib/utils";
import { AdditionalChargesChecklist } from "./AdditionalChargesChecklist";
import {
  FeeModeSelector,
  FreeStudentBadge,
  type FeeMode,
} from "./FeeModeSelector";
import { ExemptionRemarksInput } from "./ExemptionRemarksInput";
import { indicativePercent, studentFeeRelief, type FeeReliefKind } from "./registerStudentForm";
import {
  ChallanPrintDialog,
  type ChallanPrintRequest,
} from "./ChallanPrintDialog";

type Step = "student" | "subjects" | "voucher" | "pay" | "section";

function studentLabel(s: AcademyStudent) {
  const className =
    typeof s.classId === "object" && s.classId?.className ? s.classId.className : "";
  const ref = s.rollNumber || s.studentId || s.registrationNumber || "";
  return [s.studentName, className, ref].filter(Boolean).join(" · ");
}

function classIdOf(s: AcademyStudent | null | undefined) {
  if (!s?.classId) return "";
  return typeof s.classId === "object" ? s.classId._id : String(s.classId);
}

export function EnrollmentVoucherWizard({
  open,
  onOpenChange,
  initialStudentId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prefill a provisional student (e.g. from registration activate). */
  initialStudentId?: string | null;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>("student");
  const [studentId, setStudentId] = useState(initialStudentId || "");
  const [search, setSearch] = useState("");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [isFullPackage, setIsFullPackage] = useState(false);
  const [disciplineId, setDisciplineId] = useState("");
  const [monthlyDiscount, setMonthlyDiscount] = useState("0");
  const [admissionDiscount, setAdmissionDiscount] = useState("0");
  const [feeMode, setFeeMode] = useState<FeeMode>("normal");
  /** Tuition relief behind the monthly discount: concession (category %) or exemption (reason). */
  const [reliefType, setReliefType] = useState<FeeReliefKind>("");
  const [concessionCategory, setConcessionCategory] = useState("");
  const [concessionPercent, setConcessionPercent] = useState(0);
  const [exemptionRemarks, setExemptionRemarks] = useState("");
  const [voucher, setVoucher] = useState<AcademyFeeRecord | null>(null);
  const [fees, setFees] = useState<FeePreview | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [selectedChargeIds, setSelectedChargeIds] = useState<string[]>([]);
  const [challanPrint, setChallanPrint] = useState<ChallanPrintRequest | null>(null);
  const [sectionId, setSectionId] = useState("");
  const [gender, setGender] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep(initialStudentId ? "subjects" : "student");
    setStudentId(initialStudentId || "");
    setSearch("");
    setSelectedSubjects([]);
    setIsFullPackage(false);
    setDisciplineId("");
    setMonthlyDiscount("0");
    setAdmissionDiscount("0");
    setFeeMode("normal");
    setReliefType("");
    setConcessionCategory("");
    setConcessionPercent(0);
    setExemptionRemarks("");
    setVoucher(null);
    setFees(null);
    setPaymentMethod("cash");
    setPaymentNotes("");
    setSelectedChargeIds([]);
    setChallanPrint(null);
    setSectionId("");
    setGender("");
  }, [open, initialStudentId]);

  const { data: pendingPage, isLoading: studentsLoading } = useQuery({
    queryKey: ["enrollment-voucher-pending-students", search],
    queryFn: () =>
      fetchAcademyStudents({ status: "pending_fee", search: search || undefined, limit: 50, page: 1 }),
    enabled: open && step === "student",
  });

  const { data: student, isLoading: studentLoading } = useQuery({
    queryKey: ["enrollment-voucher-student", studentId],
    queryFn: () => getAcademyStudent(studentId),
    enabled: open && Boolean(studentId) && step !== "student",
  });

  const classId = classIdOf(student);

  const { data: concessionCategories = [] } = useQuery({
    queryKey: ["concession-categories"],
    queryFn: fetchConcessionCategories,
    enabled: open && step === "subjects",
  });
  const activeConcessionCategories = concessionCategories.filter(
    (c) => c.isActive || c.key === concessionCategory,
  );

  useEffect(() => {
    if (student?.gender) setGender(student.gender);
  }, [student?.gender]);

  // Re-opening a student who already has a relief (e.g. voucher regenerated) keeps it.
  useEffect(() => {
    if (!student) return;
    const relief = studentFeeRelief(student);
    if (!relief) return;
    setReliefType(relief);
    setConcessionCategory(relief === "concession" ? student.concessionCategory || "" : "");
    setConcessionPercent(relief === "concession" ? Number(student.concessionPercent) || 0 : 0);
    setExemptionRemarks(relief === "exemption" ? student.exemptionRemarks || "" : "");
    setMonthlyDiscount(String(Number(student.monthlyFeeDiscount) || 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?._id]);

  useEffect(() => {
    if (!student?.disciplineId) return;
    const id =
      typeof student.disciplineId === "object"
        ? student.disciplineId._id
        : String(student.disciplineId);
    if (id) setDisciplineId(id);
  }, [student?.disciplineId]);

  const { data: disciplineResult } = useQuery({
    queryKey: ["academy-disciplines", classId],
    queryFn: () => fetchDisciplinesByClassWithMeta(classId, { status: "active" }),
    enabled: open && Boolean(classId) && (step === "subjects" || step === "voucher"),
  });
  const disciplines = disciplineResult?.data ?? [];
  const requiresDiscipline = Boolean(disciplineResult?.meta?.requiresDiscipline);

  const { data: layout, isLoading: layoutLoading } = useQuery({
    queryKey: ["enrollment-subjects", classId, "no-section", disciplineId],
    queryFn: () => fetchEnrollmentSubjects(classId, undefined, disciplineId || undefined),
    enabled:
      open &&
      Boolean(classId) &&
      (step === "subjects" || step === "voucher") &&
      (!requiresDiscipline || Boolean(disciplineId)),
  });

  const { data: preview } = useQuery({
    queryKey: [
      "enrollment-fee-preview",
      classId,
      selectedSubjects.join(","),
      isFullPackage,
      monthlyDiscount,
      admissionDiscount,
    ],
    queryFn: () =>
      previewFees({
        classId,
        selectedSubjects,
        isFullPackage,
        monthlyFeeDiscount: Number(monthlyDiscount) || 0,
        admissionFeeDiscount: Number(admissionDiscount) || 0,
      }),
    enabled:
      open &&
      Boolean(classId) &&
      step === "subjects" &&
      (isFullPackage || selectedSubjects.length > 0),
  });

  useEffect(() => {
    if (feeMode !== "waiver" || !preview) return;
    const monthly = String(preview.monthlyFee || 0);
    const admission = String(preview.admissionFee || 0);
    if (monthlyDiscount !== monthly) setMonthlyDiscount(monthly);
    if (admissionDiscount !== admission) setAdmissionDiscount(admission);
  }, [feeMode, preview, monthlyDiscount, admissionDiscount]);

  const { data: sections = [], isLoading: sectionsLoading } = useQuery({
    queryKey: ["enrollment-sections", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: open && Boolean(classId) && step === "section",
  });

  const coreSubjects = layout?.coreSubjects || [];
  const choiceGroups = layout?.choiceGroups || [];
  const sharedSubjects = layout?.sharedSubjects || [];
  const streamSubjects = layout?.streamSubjects || [];

  const toggleSubject = (id: string, opts?: { keepFullPackage?: boolean }) => {
    if (!opts?.keepFullPackage) setIsFullPackage(false);
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const generateMut = useMutation({
    mutationFn: () =>
      prepareEnrollmentVoucher(studentId, {
        classId,
        disciplineId: disciplineId || undefined,
        selectedSubjects,
        isFullPackage,
        monthlyFeeDiscount: Number(monthlyDiscount) || 0,
        admissionFeeDiscount: Number(admissionDiscount) || 0,
        gender: gender || undefined,
        // A legacy discount goes through as-is: only its amount, no relief type / category.
        ...(reliefType === "legacy"
          ? {}
          : {
              feeReliefType: reliefType,
              concessionCategory: reliefType === "concession" ? concessionCategory : "",
              concessionPercent: reliefType === "concession" ? concessionPercent : 0,
              exemptionRemarks: reliefType === "exemption" ? exemptionRemarks.trim() : "",
            }),
      }),
    onSuccess: (result) => {
      setVoucher(result.voucher);
      setFees(result.fees);
      setStep("voucher");
      qc.invalidateQueries({ queryKey: ["academy-fees"] });
      qc.invalidateQueries({ queryKey: ["academy-students"] });
      const free =
        result.voucher &&
        (Number(result.voucher.amount) || 0) === 0 &&
        (result.voucher.status === "paid" || result.voucher.status === "waived");
      toast({
        title: free ? "Free student voucher created" : "Unpaid voucher generated",
        description: result.voucher
          ? `Challan ${result.voucher.receiptNumber || result.voucher._id} · ${formatPkr(result.voucher.amount)}${
              free ? " · Paid (full waiver)" : ""
            }`
          : "Enrollment fee locked for this student.",
      });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const { data: allCharges = [] } = useQuery({
    queryKey: ["additional-charges"],
    queryFn: fetchAdditionalCharges,
    enabled: open && (step === "pay" || step === "voucher"),
  });

  const enrollmentApplicableCharges = useMemo(
    () =>
      voucher && student
        ? applicableChargesForFees(allCharges, student, [voucher])
        : [],
    [allCharges, student, voucher]
  );

  // New admissions have no charges chosen yet → every applicable charge starts ticked.
  const enrollmentDefaultsKey = enrollmentApplicableCharges.map((c) => c._id).join(",");
  useEffect(() => {
    if (!voucher) return;
    setSelectedChargeIds(defaultTickedChargeIds(student, [voucher], enrollmentApplicableCharges));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voucher?._id, enrollmentDefaultsKey]);

  const enrollmentPayTotal = useMemo(() => {
    if (!voucher) return 0;
    return feeAmountWithCharges(voucher, student, allCharges, selectedChargeIds);
  }, [voucher, student, allCharges, selectedChargeIds]);

  const payMut = useMutation({
    mutationFn: async () => {
      if (!voucher?._id) throw new Error("No voucher to pay");
      await applyFeeCharges({
        feeRecordIds: [voucher._id],
        chargeIds: selectedChargeIds,
      });
      return payAcademyFees({
        feeRecordIds: [voucher._id],
        paymentMethod,
        notes: paymentNotes.trim() || undefined,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["academy-fees"] });
      qc.invalidateQueries({ queryKey: ["academy-fee-history"] });
      setStep("section");
      toast({ title: "Payment recorded", description: "Assign a section to activate the student." });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const assignMut = useMutation({
    mutationFn: () =>
      assignSectionAfterPayment(studentId, {
        sectionId,
        classId,
        gender: gender || undefined,
        phone: student?.phone,
      }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["academy-students"] });
      qc.invalidateQueries({ queryKey: ["academy-fees"] });
      toast({
        title: "Student activated",
        description: `${result.student.studentName} · ${result.credentials.studentId}`,
      });
      onOpenChange(false);
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const printMut = useMutation({
    mutationFn: (chargeIds: string[]) => printFeeChallan(studentId, "a4", undefined, chargeIds),
    onSuccess: () => setChallanPrint(null),
    onError: (e: Error) =>
      toast({ title: "Could not print", description: e.message, variant: "destructive" }),
  });

  const reliefInvalid =
    (reliefType === "concession" && !concessionCategory) ||
    (reliefType === "exemption" && !exemptionRemarks.trim()) ||
    (Boolean(reliefType) && feeMode !== "waiver" && !(Number(monthlyDiscount) > 0));

  const canGenerate =
    Boolean(studentId && classId) &&
    !reliefInvalid &&
    (!requiresDiscipline || Boolean(disciplineId)) &&
    (isFullPackage || selectedSubjects.length > 0) &&
    !generateMut.isPending;

  const stepTitle = useMemo(() => {
    switch (step) {
      case "student":
        return "Select student";
      case "subjects":
        return "Select subjects";
      case "voucher":
        return "Unpaid voucher";
      case "pay":
        return "Record payment";
      case "section":
        return "Assign section";
      default:
        return "Enrollment voucher";
    }
  }, [step]);

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{stepTitle}</DialogTitle>
          <p className="text-xs text-muted-foreground">
            Generate unpaid voucher first, mark paid, then assign section.
          </p>
        </DialogHeader>

        {step === "student" ? (
          <div className="space-y-3">
            <div>
              <Label>Search pending-fee students</Label>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, registration no…"
                className="mt-1"
              />
            </div>
            <div className="max-h-64 overflow-y-auto rounded-md border divide-y">
              {studentsLoading ? (
                <div className="p-4 text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </div>
              ) : (pendingPage?.students || []).length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">No pending-fee students found.</div>
              ) : (
                (pendingPage?.students || []).map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    className={cn(
                      "w-full text-left px-3 py-2.5 text-sm hover:bg-slate-50",
                      studentId === s._id && "bg-blue-50",
                    )}
                    onClick={() => {
                      setStudentId(s._id);
                      setStep("subjects");
                    }}
                  >
                    {studentLabel(s)}
                  </button>
                ))
              )}
            </div>
          </div>
        ) : null}

        {step === "subjects" ? (
          <div className="space-y-3">
            {studentLoading ? (
              <div className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading student…
              </div>
            ) : student ? (
              <p className="text-sm font-medium text-[#0B2347]">{studentLabel(student)}</p>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Gender</Label>
                <select
                  className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                >
                  <option value="">Select…</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              {requiresDiscipline ? (
                <div>
                  <Label>Discipline</Label>
                  <select
                    className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                    value={disciplineId}
                    onChange={(e) => {
                      setDisciplineId(e.target.value);
                      setSelectedSubjects([]);
                      setIsFullPackage(false);
                    }}
                  >
                    <option value="">Medical / Eng / ICS…</option>
                    {disciplines.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            {requiresDiscipline && !disciplineId ? (
              <p className="text-xs text-amber-700">Select a discipline to load stream subjects.</p>
            ) : layoutLoading ? (
              <div className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading subjects…
              </div>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={isFullPackage}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsFullPackage(checked);
                      if (checked && layout) {
                        setSelectedSubjects(layout.coreSubjects.map((s) => s._id));
                      }
                    }}
                  />
                  Full package
                </label>

                <div className="space-y-1.5 max-h-48 overflow-y-auto rounded-md border p-2">
                  {sharedSubjects.length > 0 || streamSubjects.length > 0 ? (
                    <>
                      {streamSubjects.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-slate-500 mb-1">Stream</p>
                          {streamSubjects.map((s) => (
                            <label key={s._id} className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={isFullPackage || selectedSubjects.includes(s._id)}
                                disabled={isFullPackage}
                                onChange={() => toggleSubject(s._id)}
                              />
                              {s.subjectName}
                            </label>
                          ))}
                        </div>
                      )}
                      {sharedSubjects.length > 0 && (
                        <div className={streamSubjects.length ? "pt-2 border-t" : ""}>
                          <p className="text-xs font-semibold text-slate-500 mb-1">Shared</p>
                          {sharedSubjects.map((s) => (
                            <label key={s._id} className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={isFullPackage || selectedSubjects.includes(s._id)}
                                disabled={isFullPackage}
                                onChange={() => toggleSubject(s._id)}
                              />
                              {s.subjectName}
                            </label>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    coreSubjects.map((s) => (
                      <label key={s._id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={isFullPackage || selectedSubjects.includes(s._id)}
                          disabled={isFullPackage}
                          onChange={() => toggleSubject(s._id)}
                        />
                        {s.subjectName}
                      </label>
                    ))
                  )}
                  {choiceGroups.map((g) => (
                    <div key={g._id} className="pt-2 border-t">
                      <p className="text-xs font-semibold text-slate-500 mb-1">
                        {g.groupName} (pick {g.pickCount})
                      </p>
                      {g.subjects.map((s) => (
                        <label key={s._id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={selectedSubjects.includes(s._id)}
                            onChange={() => toggleSubject(s._id, { keepFullPackage: isFullPackage })}
                          />
                          {s.subjectName}
                        </label>
                      ))}
                    </div>
                  ))}
                  {!coreSubjects.length && !choiceGroups.length ? (
                    <p className="text-xs text-muted-foreground">No subjects configured for this class.</p>
                  ) : null}
                </div>

                <FeeModeSelector
                  value={feeMode}
                  onChange={(mode) => {
                    setFeeMode(mode);
                    setConcessionCategory("");
                    setConcessionPercent(0);
                    if (mode === "waiver" && preview) {
                      // Full waiver = full tuition exemption (same as Register Student).
                      setReliefType("exemption");
                      setExemptionRemarks("Full Fee Waiver");
                      setMonthlyDiscount(String(preview.monthlyFee || 0));
                      setAdmissionDiscount(String(preview.admissionFee || 0));
                    } else if (mode === "normal") {
                      setReliefType("");
                      setExemptionRemarks("");
                      setMonthlyDiscount("0");
                      setAdmissionDiscount("0");
                    }
                  }}
                  relief={{
                    value: feeMode === "waiver" ? "" : reliefType,
                    onChange: (type) => {
                      if (feeMode === "waiver") setAdmissionDiscount("0");
                      setFeeMode("normal");
                      setReliefType(type);
                      setConcessionCategory("");
                      setConcessionPercent(0);
                      setExemptionRemarks("");
                      setMonthlyDiscount("0");
                    },
                  }}
                  disabled={!preview}
                />

                {reliefType && feeMode !== "waiver" ? (
                  <div className="space-y-2 rounded-md border p-3">
                    {reliefType === "concession" ? (
                      <div>
                        <Label>Concession category</Label>
                        <select
                          className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                          value={concessionCategory}
                          onChange={(e) => {
                            const key = e.target.value;
                            const pct =
                              Number(concessionCategories.find((c) => c.key === key)?.discountPercent) || 0;
                            setConcessionCategory(key);
                            setConcessionPercent(pct);
                            setMonthlyDiscount(
                              String(key ? Math.round(((preview?.monthlyFee || 0) * pct) / 100) : 0),
                            );
                          }}
                        >
                          <option value="">-- Select Category --</option>
                          {activeConcessionCategories.map((c) => (
                            <option key={c._id} value={c.key}>
                              {c.name} ({Number(c.discountPercent) || 0}%){c.isActive ? "" : " (inactive)"}
                            </option>
                          ))}
                        </select>
                        {concessionCategories.length > 0 &&
                        !concessionCategories.some((c) => c.isActive) ? (
                          <p className="mt-1 text-xs text-amber-700">
                            No active concession categories. Add them in System Config &rarr; Concession Discount
                            Categories.
                          </p>
                        ) : null}
                      </div>
                    ) : reliefType === "legacy" ? (
                      <div className="text-sm space-y-1">
                        <p className="font-medium">
                          Legacy discount: {formatPkr(Number(monthlyDiscount) || 0)} / month
                          {preview && indicativePercent(Number(monthlyDiscount) || 0, preview.monthlyFee)
                            ? ` (\u2248${indicativePercent(Number(monthlyDiscount) || 0, preview.monthlyFee)}% of this fee)`
                            : ""}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Kept as is (no category needed). Choose Concession or Exemption above to convert it.
                        </p>
                        {preview && (Number(monthlyDiscount) || 0) > (preview.monthlyFee || 0) ? (
                          <p className="text-xs text-destructive">
                            More than the monthly fee ({formatPkr(preview.monthlyFee)}). It will be capped at the fee.
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <div>
                        <Label>Exemption remarks</Label>
                        <div className="mt-1">
                          <ExemptionRemarksInput
                            className="h-9"
                            value={exemptionRemarks}
                            onChange={setExemptionRemarks}
                          />
                        </div>
                      </div>
                    )}
                    {reliefType === "concession" && !concessionCategory ? (
                      <p className="text-xs text-destructive">Choose a concession category.</p>
                    ) : null}
                    {reliefType === "exemption" && !exemptionRemarks.trim() ? (
                      <p className="text-xs text-destructive">Enter or choose exemption remarks.</p>
                    ) : null}
                  </div>
                ) : null}

                {feeMode === "waiver" && (
                  <div className="flex items-center gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/10 px-3 py-2">
                    <FreeStudentBadge />
                    <span className="text-xs text-emerald-900">Full waiver — first voucher ₨ 0 (Paid)</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>
                      {reliefType === "exemption" && feeMode !== "waiver"
                        ? "Exemption (PKR / month)"
                        : reliefType === "concession"
                          ? "Concession (PKR / month)"
                          : reliefType === "legacy"
                            ? "Legacy discount (PKR / month)"
                            : "Monthly discount"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={monthlyDiscount}
                      disabled={
                        feeMode === "waiver" ||
                        !reliefType ||
                        reliefType === "legacy" ||
                        (reliefType === "concession" && !concessionCategory)
                      }
                      title={!reliefType ? "Choose Concession or Exemption to give a monthly discount" : undefined}
                      onChange={(e) => setMonthlyDiscount(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Admission discount</Label>
                    <Input
                      type="number"
                      min={0}
                      value={admissionDiscount}
                      disabled={feeMode === "waiver"}
                      onChange={(e) => {
                        setFeeMode("normal");
                        setAdmissionDiscount(e.target.value);
                      }}
                      className="mt-1"
                    />
                  </div>
                </div>

                {preview ? (
                  <div className="rounded-md bg-slate-50 px-3 py-2 text-sm space-y-0.5">
                    <div className="flex justify-between">
                      <span>Monthly</span>
                      <span>{formatPkr(preview.monthlyFee)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Admission</span>
                      <span>{formatPkr(preview.admissionFee)}</span>
                    </div>
                    <div className="flex justify-between font-semibold">
                      <span>First voucher</span>
                      <span>
                        {formatPkr(
                          Math.max(
                            0,
                            (preview.monthlyFee || 0) +
                              (preview.admissionFee || 0) -
                              (Number(monthlyDiscount) || 0) -
                              (Number(admissionDiscount) || 0),
                          ),
                        )}
                      </span>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {step === "voucher" ? (
          <div className="space-y-3 text-sm">
            {student ? <p className="font-medium">{studentLabel(student)}</p> : null}
            {voucher &&
            (Number(voucher.amount) || 0) === 0 &&
            (voucher.status === "paid" || voucher.status === "waived") ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <FreeStudentBadge />
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                    Paid — full waiver
                  </p>
                </div>
                <p className="text-lg font-bold text-[#0B2347]">{formatPkr(0)}</p>
                {voucher.receiptNumber ? (
                  <p className="text-xs text-slate-500">Receipt {voucher.receiptNumber}</p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-md border bg-amber-50 border-amber-100 px-3 py-3 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Unpaid</p>
                <p className="text-lg font-bold text-[#0B2347]">
                  {formatPkr(voucher?.amount ?? fees?.totalFee ?? 0)}
                </p>
                {voucher?.receiptNumber ? (
                  <p className="text-xs text-slate-500">Receipt {voucher.receiptNumber}</p>
                ) : null}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!studentId || printMut.isPending}
                onClick={() => setChallanPrint({ studentId, size: "a4" })}
              >
                {printMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Print challan
              </Button>
              {voucher &&
              (Number(voucher.amount) || 0) === 0 &&
              (voucher.status === "paid" || voucher.status === "waived") ? (
                <Button type="button" disabled={!voucher} onClick={() => setStep("section")}>
                  Continue to section
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    setSelectedChargeIds([]);
                    setStep("pay");
                  }}
                  disabled={!voucher}
                >
                  Mark as paid
                </Button>
              )}
            </div>
          </div>
        ) : null}

        {step === "pay" ? (
          <div className="space-y-3">
            <div className="rounded-md border">
              <div className="px-3 py-2 border-b text-xs font-medium text-muted-foreground">
                Additional charges (optional)
              </div>
              <AdditionalChargesChecklist
                charges={enrollmentApplicableCharges}
                selectedIds={selectedChargeIds}
                onChange={setSelectedChargeIds}
              />
              <div className="flex items-center justify-between px-3 py-2 border-t bg-muted/30 text-sm">
                <span className="text-muted-foreground">Total due</span>
                <span className="font-semibold">{formatPkr(enrollmentPayTotal)}</span>
              </div>
            </div>
            <div>
              <Label>Payment method</Label>
              <select
                className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="online">Online</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <Label>Notes</Label>
              <Input
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                className="mt-1"
                placeholder="Optional"
              />
            </div>
          </div>
        ) : null}

        {step === "section" ? (
          <div className="space-y-3">
            {student ? <p className="text-sm font-medium">{studentLabel(student)}</p> : null}
            <div>
              <Label>Gender</Label>
              <select
                className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">Select…</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <Label>Section</Label>
              {sectionsLoading ? (
                <div className="mt-2 text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading sections…
                </div>
              ) : (
                <select
                  className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                  value={sectionId}
                  onChange={(e) => setSectionId(e.target.value)}
                >
                  <option value="">Select Section…</option>
                  {sections.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.sectionName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        ) : null}

        <DialogFooter className="gap-2 sm:gap-0">
          {step !== "student" && step !== "section" ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (step === "subjects") setStep(initialStudentId ? "subjects" : "student");
                else if (step === "voucher") setStep("subjects");
                else if (step === "pay") setStep("voucher");
              }}
            >
              Back
            </Button>
          ) : null}

          {step === "subjects" ? (
            <Button type="button" disabled={!canGenerate} onClick={() => generateMut.mutate()}>
              {generateMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {feeMode === "waiver" ? "Generate free voucher" : "Generate unpaid voucher"}
            </Button>
          ) : null}

          {step === "pay" ? (
            <Button type="button" disabled={payMut.isPending || !voucher} onClick={() => payMut.mutate()}>
              {payMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirm payment
            </Button>
          ) : null}

          {step === "section" ? (
            <Button
              type="button"
              disabled={!sectionId || !gender || assignMut.isPending}
              onClick={() => assignMut.mutate()}
            >
              {assignMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Assign section &amp; activate
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <ChallanPrintDialog
      request={challanPrint}
      onClose={() => setChallanPrint(null)}
      confirming={printMut.isPending}
      onConfirm={(chargeIds) => printMut.mutate(chargeIds)}
    />
    </>
  );
}

/** Standalone section assignment after an enrollment voucher was paid outside the wizard. */
export function AssignSectionDialog({
  open,
  onOpenChange,
  studentId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentId: string | null;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [sectionId, setSectionId] = useState("");
  const [gender, setGender] = useState("");

  const { data: student } = useQuery({
    queryKey: ["assign-section-student", studentId],
    queryFn: () => getAcademyStudent(studentId!),
    enabled: open && Boolean(studentId),
  });

  const classId = classIdOf(student);

  useEffect(() => {
    if (!open) return;
    setSectionId("");
    setGender(student?.gender || "");
  }, [open, student?.gender]);

  const { data: sections = [], isLoading } = useQuery({
    queryKey: ["assign-section-list", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: open && Boolean(classId),
  });

  const mut = useMutation({
    mutationFn: () =>
      assignSectionAfterPayment(studentId!, {
        sectionId,
        classId,
        gender: gender || undefined,
        phone: student?.phone,
      }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["academy-students"] });
      qc.invalidateQueries({ queryKey: ["academy-fees"] });
      toast({
        title: "Student activated",
        description: `${result.student.studentName} · ${result.credentials.studentId}`,
      });
      onOpenChange(false);
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open && Boolean(studentId)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign section</DialogTitle>
          <p className="text-xs text-muted-foreground">
            Enrollment fee is paid. Choose a section to activate the student.
          </p>
        </DialogHeader>
        {student ? <p className="text-sm font-medium">{studentLabel(student)}</p> : null}
        <div className="space-y-3">
          <div>
            <Label>Gender</Label>
            <select
              className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
            >
              <option value="">Select…</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <Label>Section</Label>
            {isLoading ? (
              <div className="mt-2 text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : (
              <select
                className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
              >
                <option value="">Select Section…</option>
                {sections.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.sectionName}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={!sectionId || !gender || mut.isPending}
            onClick={() => mut.mutate()}
          >
            {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Assign section &amp; activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
