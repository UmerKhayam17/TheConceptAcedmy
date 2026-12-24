import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CircleCheck,
  GraduationCap,
  Globe,
  Heart,
  Home,
  IdCard,
  Mail,
  MapPin,
  Phone,
  Plus,
  School,
  Smartphone,
  Tag,
  Trash2,
  KeyRound,
  ImageIcon,
  User,
  Users,
} from "lucide-react";
import { cn, localYmd } from "@/lib/utils";
import {
  cnicValidationMessage,
  formatCnicInput,
  formatMobileInput,
  isValidCnic,
  isValidMobile,
  mobileValidationMessage,
} from "@/lib/pkFieldFormat";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import type { ModuleActionCaps } from "@/lib/permissions";
import {
  academyStudentRoutes,
  type AcademyStudentRoutes,
} from "@/lib/studentManagementMenus";
import {
  fetchAcademyClasses,
  fetchAdditionalCharges,
  fetchConcessionCategories,
  fetchDisciplinesByClassWithMeta,
  fetchEnrollmentSubjects,
  fetchSectionsByClass,
  getAcademyStudent,
  previewFees,
  registerAcademyStudent,
  activateAcademyStudent,
  registerDirectAcademyStudent,
  resolveUploadUrl,
  updateAcademyStudent,
  uploadAcademyStudentPhoto,
  type AcademyStudentActivateResult,
  type AcademyStudent,
  type EnrollmentSubjectLayout,
  type FeePreview,
} from "@/lib/studentManagementApi";
import { chargeAppliesToStudent } from "@/lib/additionalCharges";
import {
  buildStudentPayload,
  defaultRegisterForm,
  emptyAcademicRow,
  indicativePercent,
  mapStudentToForm,
  type AcademicRow,
  type FeeReliefType,
} from "./registerStudentForm";
import { DateDmYInput } from "@/components/ui/date-dmy-input";
import { AdditionalChargesChecklist } from "./AdditionalChargesChecklist";
import { ClassProgramOptions } from "@/components/modules/ClassProgramSelect";
import { formatDate, formatPkr } from "./studentDisplayUtils";
import { ExemptionRemarksInput } from "./ExemptionRemarksInput";
import {
  FeeModeSelector,
  FreeStudentBadge,
  isFullFeeWaiver,
  type FeeMode,
} from "./FeeModeSelector";

function deriveChoiceSelections(
  layout: EnrollmentSubjectLayout,
  selectedSubjects: string[],
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const group of layout.choiceGroups) {
    const pick = group.subjects.find((s) => selectedSubjects.includes(s._id));
    if (pick) map[group._id] = pick._id;
  }
  return map;
}

function SectionTitle({
  children,
  description,
}: {
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="space-y-1 border-b border-border/60 pb-3">
      <h3 className="text-sm font-semibold tracking-tight text-primary">{children}</h3>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
    </div>
  );
}

function ActivateSummaryBanner({ student }: { student: AcademyStudent }) {
  const className =
    typeof student.classId === "object" && student.classId ? student.classId.className : undefined;

  return (
    <div className="rounded-xl border bg-gradient-to-br from-primary/8 via-background to-accent/10 p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Pending admission
          </p>
          <h3 className="text-lg font-semibold text-foreground truncate">{student.studentName}</h3>
          <p className="text-sm text-muted-foreground">{student.fatherName}</p>
          {student.phone ? (
            <p className="text-sm text-muted-foreground">{student.phone}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {student.rollNumber ? (
            <Badge variant="secondary" className="font-normal">
              Temp roll {student.rollNumber}
            </Badge>
          ) : null}
          {student.registrationNumber ? (
            <Badge variant="outline" className="font-normal">
              Ref {student.registrationNumber}
            </Badge>
          ) : null}
          {className ? (
            <Badge variant="outline" className="font-normal">
              {className}
            </Badge>
          ) : null}
          {student.createdAt ? (
            <Badge variant="outline" className="font-normal">
              Intake {formatDate(student.createdAt)}
            </Badge>
          ) : null}
        </div>
      </div>
      {student.intakeNotes?.trim() ? (
        <div className="mt-4 rounded-lg border bg-background/80 px-3 py-2.5 text-sm">
          <p className="text-xs font-medium text-muted-foreground mb-1">Intake notes</p>
          <p className="text-foreground">{student.intakeNotes.trim()}</p>
        </div>
      ) : null}
    </div>
  );
}

function sectionShellClass(isActivate: boolean, last = false) {
  return cn(
    "space-y-4",
    isActivate
      ? "rounded-xl border bg-card p-5 sm:p-6 shadow-sm"
      : cn("pb-10", !last && "border-b"),
  );
}

function FormField({
  id,
  label,
  required,
  className,
  error,
  children,
}: {
  id?: string;
  label: string;
  required?: boolean;
  className?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div id={id} className={cn("space-y-1.5", className)}>
      <Label className={cn(error && "text-destructive")}>
        {label}
        {required && <span className="text-destructive ml-0.5">*</span>}
      </Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

type SubmitBlocker = { message: string; fieldId: string };

function scrollToSubmitField(fieldId: string) {
  const el = document.getElementById(fieldId);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const focusable = el.matches("input, select, textarea, button")
    ? el
    : el.querySelector<HTMLElement>("input, select, textarea, button");
  window.setTimeout(() => focusable?.focus?.(), 280);
}

function IconInput({
  icon: Icon,
  className,
  ...props
}: React.ComponentProps<typeof Input> & { icon: LucideIcon }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input className={cn("pl-9", className)} {...props} />
    </div>
  );
}

function IconTextarea({
  icon: Icon,
  className,
  ...props
}: React.ComponentProps<typeof Textarea> & { icon: LucideIcon }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
      <Textarea className={cn("pl-9 min-h-[80px]", className)} {...props} />
    </div>
  );
}

function IconSelect({
  icon: Icon,
  className,
  children,
  ...props
}: React.ComponentProps<"select"> & { icon: LucideIcon }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <select
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 py-2 text-sm font-sans ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export default function RegisterStudentPage({
  caps,
  studentId,
  routes: routesProp,
  sessionId = "",
  mode = "register",
  asDialog = false,
  open = true,
  onOpenChange,
}: {
  caps: ModuleActionCaps;
  studentId?: string;
  routes?: AcademyStudentRoutes;
  sessionId?: string;
  mode?: "register" | "activate" | "direct";
  asDialog?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const isActivate = mode === "activate";
  const isDirect = mode === "direct";
  const isAccountsEnrollment = isActivate || isDirect;
  const isEdit = Boolean(studentId) && !isActivate;
  const { toast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [form, setForm] = useState(defaultRegisterForm);
  const [feePreview, setFeePreview] = useState<FeePreview | null>(null);
  const [feeMode, setFeeMode] = useState<FeeMode>("normal");
  const [formReady, setFormReady] = useState(!studentId);
  const [choiceSelections, setChoiceSelections] = useState<Record<string, string>>({});
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<AcademyStudentActivateResult["credentials"] | null>(null);
  const [fieldTouched, setFieldTouched] = useState({
    fatherGuardianCnic: false,
    mobileNo: false,
    contactPhoneRes: false,
  });
  const [showSubmitErrors, setShowSubmitErrors] = useState(false);
  const autoPackageSectionRef = useRef<string | null>(null);
  /** When true, next fee preview fills payables to list price (after subject/class change). */
  const defaultPayablesRef = useRef(true);
  const feeModeRef = useRef<FeeMode>("normal");
  feeModeRef.current = feeMode;

  const { data: concessionCategories = [] } = useQuery({
    queryKey: ["concession-categories"],
    queryFn: fetchConcessionCategories,
  });

  const routes =
    routesProp ?? (user?.role ? academyStudentRoutes(user.role, "registration") : null);
  const listHref = routes?.list ?? "..";
  const detailHref = studentId && routes ? routes.detail(studentId) : listHref;
  const listBackLabel = routes?.list.includes("/students")
    ? "Back to student list"
    : "Back to registration";

  const { data: existingStudent, isLoading: loadingStudent } = useQuery({
    queryKey: ["academy-student", studentId],
    queryFn: () => getAcademyStudent(studentId!),
    enabled: Boolean(studentId),
  });

  useEffect(() => {
    if (isActivate && existingStudent && existingStudent.status !== "pending_fee" && !asDialog) {
      navigate(detailHref, { replace: true });
    }
  }, [isActivate, existingStudent, detailHref, navigate, asDialog]);

  useEffect(() => {
    if (isActivate && existingStudent && existingStudent.status !== "pending_fee" && asDialog) {
      onOpenChange?.(false);
    }
  }, [isActivate, existingStudent, asDialog, onOpenChange]);

  useEffect(() => {
    if (existingStudent) {
      defaultPayablesRef.current = false;
      setForm(mapStudentToForm(existingStudent));
      setFeeMode(isFullFeeWaiver(existingStudent) ? "waiver" : "normal");
      setPhotoFile(null);
      setPhotoPreview(
        existingStudent.photoImage ? resolveUploadUrl(existingStudent.photoImage) : null,
      );
      setFormReady(true);
    }
  }, [existingStudent]);

  useEffect(() => {
    return () => {
      if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const onPickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    e.target.value = "";
  };

  const clearPhoto = () => {
    if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(
      existingStudent?.photoImage ? resolveUploadUrl(existingStudent.photoImage) : null,
    );
  };

  const { data: classes = [] } = useQuery({
    queryKey: ["academy-classes", sessionId],
    queryFn: () => fetchAcademyClasses({ status: "active", sessionId: sessionId || undefined }),
    enabled: isEdit || isActivate || isDirect || Boolean(sessionId),
  });

  const { data: disciplineResult } = useQuery({
    queryKey: ["academy-disciplines", form.classId],
    queryFn: () => fetchDisciplinesByClassWithMeta(form.classId, { status: "active" }),
    enabled: Boolean(form.classId),
  });
  const disciplines = disciplineResult?.data ?? [];
  const requiresDiscipline = Boolean(disciplineResult?.meta?.requiresDiscipline);

  const { data: enrollmentLayout, isLoading: enrollmentLoading } = useQuery({
    queryKey: ["enrollment-subjects", form.classId, form.sectionId, form.disciplineId],
    queryFn: () =>
      fetchEnrollmentSubjects(
        form.classId,
        form.sectionId,
        form.disciplineId || undefined,
      ),
    enabled:
      Boolean(form.classId) &&
      Boolean(form.sectionId) &&
      (!requiresDiscipline || Boolean(form.disciplineId)),
  });

  const hasChoiceGroups = Boolean(enrollmentLayout?.hasChoiceGroups);
  const sharedSubjects = enrollmentLayout?.sharedSubjects?.length
    ? enrollmentLayout.sharedSubjects
    : null;
  const streamSubjects = enrollmentLayout?.streamSubjects?.length
    ? enrollmentLayout.streamSubjects
    : null;
  const displayCoreSubjects =
    sharedSubjects || streamSubjects
      ? [...(sharedSubjects || []), ...(streamSubjects || [])]
      : enrollmentLayout?.coreSubjects ?? [];

  useEffect(() => {
    if (!enrollmentLayout?.hasChoiceGroups || !formReady) return;
    if (Object.keys(choiceSelections).length > 0) return;
    const derived = deriveChoiceSelections(enrollmentLayout, form.selectedSubjects);
    if (Object.keys(derived).length > 0) setChoiceSelections(derived);
  }, [enrollmentLayout, formReady, form.selectedSubjects, choiceSelections]);

  useEffect(() => {
    if (!enrollmentLayout?.hasChoiceGroups || !form.isFullPackage) return;
    const coreIds = enrollmentLayout.coreSubjects.map((s) => s._id);
    const groupIds = enrollmentLayout.choiceGroups
      .map((g) => choiceSelections[g._id])
      .filter(Boolean);
    const next = [...coreIds, ...groupIds];
    setForm((f) => {
      const same =
        f.selectedSubjects.length === next.length &&
        next.every((id) => f.selectedSubjects.includes(id));
      return same ? f : { ...f, selectedSubjects: next };
    });
  }, [enrollmentLayout, form.isFullPackage, choiceSelections]);

  useEffect(() => {
    if (!isActivate || !form.sectionId || !enrollmentLayout) return;
    if (autoPackageSectionRef.current === form.sectionId) return;
    autoPackageSectionRef.current = form.sectionId;
    if (!enrollmentLayout.hasChoiceGroups && enrollmentLayout.coreSubjects.length > 0) {
      setForm((f) => ({
        ...f,
        isFullPackage: true,
        selectedSubjects: enrollmentLayout.coreSubjects.map((s) => s._id),
      }));
    } else if (enrollmentLayout.hasChoiceGroups) {
      setForm((f) => ({ ...f, isFullPackage: true }));
    }
  }, [isActivate, form.sectionId, enrollmentLayout]);

  const { data: sections = [], isLoading: sectionsLoading } = useQuery({
    queryKey: ["academy-sections", form.classId],
    queryFn: () => fetchSectionsByClass(form.classId, { status: "active" }),
    enabled: Boolean(form.classId),
  });

  const { data: allCharges = [] } = useQuery({
    queryKey: ["additional-charges"],
    queryFn: fetchAdditionalCharges,
    enabled: Boolean(form.classId),
  });

  const chargeStudentStub = {
    _id: existingStudent?._id || "new",
    classId: form.classId,
    sectionId: form.sectionId,
  } as Pick<AcademyStudent, "_id" | "classId" | "sectionId">;

  const enrollmentMonth = new Date().getMonth() + 1;
  const applicableCharges = allCharges.filter(
    (c) => c.status === "active" && chargeAppliesToStudent(c, chargeStudentStub, enrollmentMonth),
  );

  const selectedChargesTotal = applicableCharges
    .filter((c) => form.defaultChargeIds.includes(c._id))
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  const recurringChargesTotal = applicableCharges
    .filter(
      (c) =>
        form.defaultChargeIds.includes(c._id) &&
        (c.frequency === "every_month" ||
          (c.frequency === "selected_months" && (c.months || []).map(Number).includes(enrollmentMonth))),
    )
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  const subjectsKey = form.selectedSubjects.slice().sort().join(",");

  // New registrations: when class/subjects change, next preview resets payables for the active fee mode.
  useEffect(() => {
    if (isEdit || isActivate) return;
    defaultPayablesRef.current = true;
    setForm((f) => ({
      ...f,
      monthlyPayable: "",
      admissionPayable: "",
      monthlyFeeDiscount: "0",
      admissionFeeDiscount: "0",
    }));
  }, [form.classId, form.isFullPackage, subjectsKey, isEdit, isActivate]);

  const applyFeeMode = (mode: FeeMode, listMonthly: number, listAdmission: number) => {
    if (mode === "waiver") {
      return {
        monthlyPayable: "0",
        admissionPayable: "0",
        monthlyFeeDiscount: String(listMonthly),
        admissionFeeDiscount: String(listAdmission),
      };
    }
    return {
      monthlyPayable: String(listMonthly),
      admissionPayable: String(listAdmission),
      monthlyFeeDiscount: "0",
      admissionFeeDiscount: "0",
    };
  };

  /**
   * Monthly tuition discount comes only from the chosen relief:
   * none → full fee, concession → category % (editable), exemption → amount + remarks.
   */
  const reliefFor = (
    f: ReturnType<typeof defaultRegisterForm>,
    listMonthly: number,
    recomputePercent: boolean,
  ) => {
    if (!f.feeReliefType) {
      return { reliefAmount: "0", monthlyFeeDiscount: "0", monthlyPayable: String(listMonthly) };
    }
    let amt = Number(f.reliefAmount) || 0;
    const pct = Number(f.concessionPercent) || 0;
    if (recomputePercent && f.feeReliefType === "concession" && pct > 0) {
      amt = Math.round((listMonthly * pct) / 100);
    }
    amt = Math.min(Math.max(0, Math.round(amt)), listMonthly);
    return {
      reliefAmount: String(amt),
      monthlyFeeDiscount: String(amt),
      monthlyPayable: String(listMonthly - amt),
    };
  };

  const setRelief = (patch: Partial<ReturnType<typeof defaultRegisterForm>>, recomputePercent = false) => {
    const listMonthly = feePreview?.monthlyFee ?? 0;
    setForm((f) => {
      const next = { ...f, ...patch, reliefDirty: true };
      return { ...next, ...reliefFor(next, listMonthly, recomputePercent) };
    });
  };

  const handleFeeModeChange = (mode: FeeMode) => {
    setFeeMode(mode);
    const listMonthly = feePreview?.monthlyFee ?? 0;
    const listAdmission = feePreview?.admissionFee ?? 0;
    setForm((f) => ({
      ...f,
      ...applyFeeMode(mode, listMonthly, listAdmission),
      // Free student = full tuition exemption; back to normal clears the relief.
      ...(mode === "waiver"
        ? {
            feeReliefType: "exemption" as FeeReliefType,
            reliefAmount: String(listMonthly),
            exemptionRemarks: "Full Fee Waiver",
            concessionCategory: "",
            concessionPercent: "0",
          }
        : { feeReliefType: "" as FeeReliefType, reliefAmount: "0", exemptionRemarks: "", concessionCategory: "", concessionPercent: "0" }),
      reliefDirty: true,
    }));
  };

  useEffect(() => {
    if (!form.classId) {
      setFeePreview(null);
      return;
    }
    if (!form.isFullPackage && form.selectedSubjects.length === 0) {
      setFeePreview(null);
      return;
    }
    if (form.isFullPackage && hasChoiceGroups && enrollmentLayout) {
      const groupsReady = enrollmentLayout.choiceGroups.every((g) => {
        const groupIds = g.subjects.map((s) => s._id);
        return form.selectedSubjects.filter((id) => groupIds.includes(id)).length === g.pickCount;
      });
      if (!groupsReady) {
        setFeePreview(null);
        return;
      }
    }
    const t = setTimeout(() => {
      previewFees({
        classId: form.classId,
        selectedSubjects: form.selectedSubjects,
        isFullPackage: form.isFullPackage,
        monthlyFeeDiscount: Number(form.monthlyFeeDiscount) || 0,
        admissionFeeDiscount: Number(form.admissionFeeDiscount) || 0,
      })
        .then((preview) => {
          setFeePreview(preview);
          setForm((f) => {
            const listMonthly = preview.monthlyFee || 0;
            const listAdmission = preview.admissionFee || 0;
            const mode = feeModeRef.current;

            if (defaultPayablesRef.current) {
              defaultPayablesRef.current = false;
              const reset = { ...f, ...applyFeeMode(mode, listMonthly, listAdmission) };
              return mode === "waiver" ? reset : { ...reset, ...reliefFor(reset, listMonthly, true) };
            }

            if (mode === "waiver") {
              const waived = applyFeeMode("waiver", listMonthly, listAdmission);
              if (
                waived.monthlyPayable === f.monthlyPayable &&
                waived.admissionPayable === f.admissionPayable &&
                waived.monthlyFeeDiscount === f.monthlyFeeDiscount &&
                waived.admissionFeeDiscount === f.admissionFeeDiscount
              ) {
                return f;
              }
              return { ...f, ...waived };
            }

            const { reliefAmount, monthlyPayable } = reliefFor(f, listMonthly, false);
            const admissionPayable = String(
              Math.min(Math.max(0, Number(f.admissionPayable) || 0), listAdmission),
            );
            const monthlyFeeDiscount = String(
              Math.max(0, listMonthly - (Number(monthlyPayable) || 0)),
            );
            const admissionFeeDiscount = String(
              Math.max(0, listAdmission - (Number(admissionPayable) || 0)),
            );
            if (
              reliefAmount === f.reliefAmount &&
              monthlyPayable === f.monthlyPayable &&
              admissionPayable === f.admissionPayable &&
              monthlyFeeDiscount === f.monthlyFeeDiscount &&
              admissionFeeDiscount === f.admissionFeeDiscount
            ) {
              return f;
            }
            return {
              ...f,
              reliefAmount,
              monthlyPayable,
              admissionPayable,
              monthlyFeeDiscount,
              admissionFeeDiscount,
            };
          });
        })
        .catch(() => setFeePreview(null));
    }, 300);
    return () => clearTimeout(t);
  }, [
    form.classId,
    form.selectedSubjects,
    form.isFullPackage,
    form.monthlyFeeDiscount,
    form.admissionFeeDiscount,
    hasChoiceGroups,
    enrollmentLayout,
    choiceSelections,
  ]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const mobileErr = mobileValidationMessage(form.mobileNo);
      if (mobileErr) throw new Error(mobileErr);
      const cnicErr = cnicValidationMessage(form.fatherGuardianCnic);
      if (cnicErr) throw new Error(cnicErr);
      if (form.contactPhoneRes.trim()) {
        const contactErr = mobileValidationMessage(form.contactPhoneRes);
        if (contactErr) throw new Error(contactErr);
      }

      const body = buildStudentPayload(form);
      if (isActivate && studentId) {
        const result = await activateAcademyStudent(studentId, body);
        if (photoFile) {
          await uploadAcademyStudentPhoto(result.student._id, photoFile);
        }
        return result;
      }
      if (isDirect) {
        const result = await registerDirectAcademyStudent(body);
        if (photoFile) {
          await uploadAcademyStudentPhoto(result.student._id, photoFile);
        }
        return result;
      }
      const student =
        isEdit && studentId
          ? await updateAcademyStudent(studentId, body)
          : await registerAcademyStudent(body);
      if (photoFile) {
        await uploadAcademyStudentPhoto(student._id, photoFile);
      }
      return { student, credentials: null as AcademyStudentActivateResult["credentials"] | null };
    },
    onSuccess: ({ student, credentials: creds }) => {
      qc.invalidateQueries({ queryKey: ["academy-students"] });
      qc.invalidateQueries({ queryKey: ["academy-student", studentId] });
      qc.invalidateQueries({ queryKey: ["academy-student-record", studentId] });
      qc.invalidateQueries({ queryKey: ["academy-fees"] });
      qc.invalidateQueries({ queryKey: ["academy-fees-summary"] });
      qc.invalidateQueries({ queryKey: ["academy-fee-history"] });
      qc.invalidateQueries({ queryKey: ["fee-defaulters"] });
      if (creds) {
        setCredentials(creds);
        toast({
          title: isDirect ? "Student registered" : "Student activated",
          description: `Roll ${creds.rollNumber} · ID ${creds.studentId}`,
        });
        return;
      }
      if (isEdit) {
        const feeWarnings = (student as { feeWarnings?: string[] }).feeWarnings;
        if (feeWarnings?.length) {
          toast({ title: "Student updated — check the discount", description: feeWarnings.join(" "), variant: "destructive" });
        } else {
          toast({ title: "Student updated" });
        }
        if (asDialog) onOpenChange?.(false);
        else navigate(detailHref, { replace: true });
      } else {
        toast({ title: "Student registered", description: `ID: ${student.studentId}` });
        if (asDialog) onOpenChange?.(false);
        else navigate(listHref);
      }
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const toggleSubject = (id: string) => {
    setForm((f) => ({
      ...f,
      isFullPackage: false,
      selectedSubjects: f.selectedSubjects.includes(id)
        ? f.selectedSubjects.filter((x) => x !== id)
        : [...f.selectedSubjects, id],
    }));
  };

  const toggleGroupChoice = (groupId: string, subjectId: string, checked: boolean) => {
    setChoiceSelections((prev) => {
      if (!checked) {
        if (prev[groupId] !== subjectId) return prev;
        const next = { ...prev };
        delete next[groupId];
        return next;
      }
      return { ...prev, [groupId]: subjectId };
    });

    setForm((f) => {
      const group = enrollmentLayout?.choiceGroups.find((g) => g._id === groupId);
      const groupSubjectIds = group?.subjects.map((s) => s._id) ?? [];
      let nextSubjects = f.selectedSubjects.filter((id) => !groupSubjectIds.includes(id));
      if (checked) nextSubjects = [...nextSubjects, subjectId];
      return { ...f, selectedSubjects: nextSubjects };
    });
  };

  const selectFullPackage = (checked: boolean) => {
    setForm((f) => ({
      ...f,
      isFullPackage: checked,
      selectedSubjects: checked && enrollmentLayout
        ? enrollmentLayout.coreSubjects.map((s) => s._id)
        : checked
          ? []
          : f.selectedSubjects,
    }));
    if (!checked) setChoiceSelections({});
  };

  const updateAcademic = (index: number, patch: Partial<AcademicRow>) => {
    setForm((f) => ({
      ...f,
      academicHistory: f.academicHistory.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }));
  };

  const subjectSelectionValid = (() => {
    if (form.isFullPackage) {
      if (!hasChoiceGroups) return true;
      return (
        enrollmentLayout?.choiceGroups.every((g) => {
          const groupIds = g.subjects.map((s) => s._id);
          const picks = form.selectedSubjects.filter((id) => groupIds.includes(id));
          return picks.length === g.pickCount;
        }) ?? false
      );
    }
    if (hasChoiceGroups) {
      return (
        form.selectedSubjects.length > 0 &&
        (enrollmentLayout?.choiceGroups.every((g) => {
          const groupIds = g.subjects.map((s) => s._id);
          const picks = form.selectedSubjects.filter((id) => groupIds.includes(id));
          return picks.length === 0 || picks.length === g.pickCount;
        }) ?? false)
      );
    }
    return form.selectedSubjects.length > 0;
  })();

  const submitBlockers = ((): SubmitBlocker[] => {
    const missing: SubmitBlocker[] = [];
    if (!form.studentName.trim()) {
      missing.push({ message: "Student name is required", fieldId: "field-student-name" });
    }
    if (!form.fatherName.trim()) {
      missing.push({ message: "Father's name is required", fieldId: "field-father-name" });
    }
    if (!form.dateOfBirth) {
      missing.push({ message: "Date of birth is required", fieldId: "field-date-of-birth" });
    }
    if (!form.gender) {
      missing.push({ message: "Gender is required", fieldId: "field-gender" });
    }
    if (!isValidMobile(form.mobileNo)) {
      missing.push({
        message: mobileValidationMessage(form.mobileNo) || "Mobile number is required",
        fieldId: "field-mobile-no",
      });
    }
    if (form.fatherGuardianCnic.trim() && !isValidCnic(form.fatherGuardianCnic)) {
      missing.push({
        message: cnicValidationMessage(form.fatherGuardianCnic) || "CNIC must be 13 digits",
        fieldId: "field-cnic",
      });
    }
    if (form.contactPhoneRes.trim() && !isValidMobile(form.contactPhoneRes)) {
      missing.push({
        message: mobileValidationMessage(form.contactPhoneRes) || "Residence phone is invalid",
        fieldId: "field-contact-phone",
      });
    }
    if (!form.classId) {
      missing.push({ message: "Class is required", fieldId: "field-class" });
    }
    if (!form.sectionId) {
      missing.push({ message: "Section is required", fieldId: "field-section" });
    }
    if (requiresDiscipline && !form.disciplineId) {
      missing.push({ message: "Discipline / Stream is required", fieldId: "field-discipline" });
    }
    if (!subjectSelectionValid) {
      missing.push({
        message: form.isFullPackage && hasChoiceGroups
          ? "Select one elective per group (section 6)"
          : "Select subjects or full package (section 6)",
        fieldId: "field-subjects",
      });
    }
    if (!isEdit && !isAccountsEnrollment) {
      if (!form.guardianEmail.trim()) {
        missing.push({
          message: "Guardian email is required (section 2)",
          fieldId: "field-guardian-email",
        });
      }
      if (form.parentPassword.trim().length < 8) {
        missing.push({
          message: "Parent login password must be at least 8 characters (section 2)",
          fieldId: "field-parent-password",
        });
      }
    }
    return missing;
  })();

  const canSubmit = submitBlockers.length === 0;

  const fieldErrors = (() => {
    if (!showSubmitErrors) return {} as Record<string, string>;
    const map: Record<string, string> = {};
    for (const b of submitBlockers) map[b.fieldId] = b.message;
    return map;
  })();

  const fieldErr = (fieldId: string) => fieldErrors[fieldId] ?? null;

  const selectedClassName = classes.find((c) => c._id === form.classId)?.className;

  const cnicError =
    fieldErr("field-cnic")
    ?? (fieldTouched.fatherGuardianCnic ? cnicValidationMessage(form.fatherGuardianCnic) : null);
  const mobileError =
    fieldErr("field-mobile-no")
    ?? (fieldTouched.mobileNo ? mobileValidationMessage(form.mobileNo) : null);
  const contactError =
    fieldErr("field-contact-phone")
    ?? (fieldTouched.contactPhoneRes && form.contactPhoneRes.trim()
      ? mobileValidationMessage(form.contactPhoneRes)
      : null);

  const handleClose = () => {
    if (asDialog) onOpenChange?.(false);
    else if (isEdit || isActivate) navigate(detailHref, { replace: true });
    else navigate(listHref);
  };

  if ((isEdit || isActivate) && (loadingStudent || !formReady)) {
    if (asDialog) {
      return (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="sm:max-w-lg">
            <p className="py-8 text-center text-muted-foreground">Loading student…</p>
          </DialogContent>
        </Dialog>
      );
    }
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-12 text-center text-muted-foreground">
        Loading student…
      </div>
    );
  }

  if (!isEdit && !isActivate && !isDirect && !sessionId && !asDialog) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-12 space-y-3 text-center">
        <Button variant="outline" asChild>
          <Link to={listHref}>{listBackLabel}</Link>
        </Button>
      </div>
    );
  }

  const formBody = (
    <div className={cn(asDialog ? "space-y-6" : "space-y-10")}>
      {!asDialog && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-6">
          <div className="space-y-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" asChild>
                <Link to={listHref}>
                  <ArrowLeft className="h-4 w-4" /> {listBackLabel}
                </Link>
              </Button>
              {isEdit && (
                <Button variant="ghost" size="sm" asChild>
                  {/* replace: otherwise "Back" on the student page would reopen this form */}
                  <Link to={detailHref} replace>
                    View student
                  </Link>
                </Button>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-primary">
              {isActivate
                ? "Complete admission & activate"
                : isDirect
                  ? "Register student"
                  : isEdit
                    ? "Edit student"
                    : "Register new student"}
            </h2>
            {isActivate && !existingStudent && (
              <p className="text-sm text-muted-foreground">
                Confirm student details, assign section and subjects, then activate.
              </p>
            )}
            {isDirect && (
              <p className="text-sm text-muted-foreground">
                Complete the student profile, assign section and subjects, then register.
              </p>
            )}
          </div>
        </div>
      )}

      {isActivate && existingStudent ? (
        <ActivateSummaryBanner student={existingStudent} />
      ) : null}

      <div className={cn((isActivate || isDirect) ? "space-y-6" : "space-y-10")}>
        <section className={sectionShellClass(isActivate || isDirect)}>
          <SectionTitle
            description={
              isActivate
                ? "Verify and complete the student profile before activation."
                : isDirect
                  ? "Enter the full student profile for walk-in registration."
                  : undefined
            }
          >
            1. Student information
          </SectionTitle>
          <div className="flex justify-center pb-2">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="h-28 w-28 rounded-full border-2 border-dashed border-border bg-muted flex items-center justify-center overflow-hidden">
                {photoPreview ? (
                  <img src={photoPreview} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-10 w-10 text-muted-foreground" />
                )}
              </div>
              <input
                id="student-photo-input"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                className="sr-only"
                onChange={onPickPhoto}
              />
              <Label htmlFor="student-photo-input" className="cursor-pointer text-xs text-accent hover:underline">
                {photoPreview ? "Change photo" : "Upload photo"}
              </Label>
              {photoFile ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-destructive"
                  onClick={clearPhoto}
                >
                  Remove selection
                </button>
              ) : null}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField
              id="field-student-name"
              label="Student name"
              required
              error={fieldErr("field-student-name")}
            >
              <IconInput
                icon={User}
                id="input-student-name"
                placeholder="e.g. Ali Ahmed Khan"
                className={cn(fieldErr("field-student-name") && "border-destructive")}
                value={form.studentName}
                onChange={(e) => setForm((f) => ({ ...f, studentName: e.target.value }))}
              />
            </FormField>
            <FormField
              id="field-father-name"
              label="Father's name"
              required
              error={fieldErr("field-father-name")}
            >
              <IconInput
                icon={Users}
                id="input-father-name"
                placeholder="e.g. Muhammad Ahmed Khan"
                className={cn(fieldErr("field-father-name") && "border-destructive")}
                value={form.fatherName}
                onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))}
              />
            </FormField>
            <FormField
              id="field-date-of-birth"
              label="Date of birth"
              required
              error={fieldErr("field-date-of-birth")}
            >
              <DateDmYInput
                id="input-date-of-birth"
                value={form.dateOfBirth}
                onChange={(iso) => setForm((f) => ({ ...f, dateOfBirth: iso }))}
                maxIso={localYmd()}
                className={cn(fieldErr("field-date-of-birth") && "[&_input]:border-destructive")}
              />
              {!fieldErr("field-date-of-birth") && (
                <p className="text-xs text-muted-foreground mt-1">Format: dd/mm/yyyy</p>
              )}
            </FormField>
            <FormField label="Nationality">
              <IconInput
                icon={Globe}
                placeholder="Pakistan"
                value={form.nationality}
                onChange={(e) => setForm((f) => ({ ...f, nationality: e.target.value }))}
              />
            </FormField>
            <FormField
              id="field-gender"
              label="Gender"
              required
              error={fieldErr("field-gender")}
            >
              <IconSelect
                icon={Users}
                id="input-gender"
                className={cn(fieldErr("field-gender") && "border-destructive")}
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </IconSelect>
            </FormField>
            <FormField label="Student email">
              <IconInput
                icon={Mail}
                type="email"
                placeholder="student@email.com"
                value={form.studentEmail}
                onChange={(e) => setForm((f) => ({ ...f, studentEmail: e.target.value }))}
              />
            </FormField>
            {isEdit && (
              <FormField label="Status">
                <IconSelect
                  icon={User}
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as typeof f.status }))}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </IconSelect>
              </FormField>
            )}
          </div>
        </section>

        <section className={sectionShellClass(isActivate || isDirect)}>
          <SectionTitle
            description={isAccountsEnrollment ? "Guardian contact details only — parent portal logins are created from Users." : undefined}
          >
            2. Guardian information
          </SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField label="Guardian name">
              <IconInput
                icon={User}
                placeholder="Guardian full name"
                value={form.guardianName}
                onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
              />
            </FormField>
            <FormField label="Relation with student">
              <IconInput
                icon={Heart}
                placeholder="e.g. Father, Uncle, Mother"
                value={form.guardianRelation}
                onChange={(e) => setForm((f) => ({ ...f, guardianRelation: e.target.value }))}
              />
            </FormField>
            <FormField
              id="field-cnic"
              label="Father / Guardian CNIC no."
              error={cnicError}
            >
              <IconInput
                icon={IdCard}
                id="input-cnic"
                type="tel"
                inputMode="numeric"
                placeholder="35201-1234567-1"
                maxLength={15}
                className={cn(cnicError && "border-destructive")}
                value={form.fatherGuardianCnic}
                onChange={(e) => setForm((f) => ({ ...f, fatherGuardianCnic: formatCnicInput(e.target.value) }))}
                onBlur={() => setFieldTouched((t) => ({ ...t, fatherGuardianCnic: true }))}
              />
            </FormField>
            <FormField label="Occupation">
              <IconInput
                icon={Briefcase}
                placeholder="e.g. Business, Teacher"
                value={form.guardianOccupation}
                onChange={(e) => setForm((f) => ({ ...f, guardianOccupation: e.target.value }))}
              />
            </FormField>
            <FormField label="Official / work address">
              <IconInput
                icon={Building2}
                placeholder="Office or workplace address"
                value={form.guardianWorkAddress}
                onChange={(e) => setForm((f) => ({ ...f, guardianWorkAddress: e.target.value }))}
              />
            </FormField>
            <FormField
              id="field-guardian-email"
              label="Guardian email"
              required={!isEdit && !isAccountsEnrollment}
              error={fieldErr("field-guardian-email")}
            >
              <IconInput
                icon={Mail}
                id="input-guardian-email"
                type="email"
                placeholder="guardian@email.com"
                className={cn(fieldErr("field-guardian-email") && "border-destructive")}
                value={form.guardianEmail}
                onChange={(e) => setForm((f) => ({ ...f, guardianEmail: e.target.value }))}
              />
            </FormField>
            {!isEdit && !isAccountsEnrollment && (
              <FormField
                id="field-parent-password"
                label="Parent login password"
                required
                error={fieldErr("field-parent-password")}
              >
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="input-parent-password"
                    type="text"
                    className={cn(
                      "pl-9 font-mono",
                      fieldErr("field-parent-password") && "border-destructive",
                    )}
                    placeholder="Concept@1234"
                    value={form.parentPassword}
                    onChange={(e) => setForm((f) => ({ ...f, parentPassword: e.target.value }))}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Password is shown in plain text:{" "}
                  <span className="font-medium text-foreground font-mono">Concept@1234</span>
                </p>
              </FormField>
            )}
          </div>
        </section>

        <section className={sectionShellClass(isActivate || isDirect)}>
          <SectionTitle>3. Contact & address</SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField id="field-mobile-no" label="Mobile no." required error={mobileError}>
              <IconInput
                icon={Smartphone}
                id="input-mobile-no"
                type="tel"
                inputMode="numeric"
                placeholder="03XX-XXXXXXX"
                maxLength={12}
                className={cn(mobileError && "border-destructive")}
                value={form.mobileNo}
                onChange={(e) => setForm((f) => ({ ...f, mobileNo: formatMobileInput(e.target.value) }))}
                onBlur={() => setFieldTouched((t) => ({ ...t, mobileNo: true }))}
              />
            </FormField>
            <FormField id="field-contact-phone" label="Contact no. (residence)" error={contactError}>
              <IconInput
                icon={Phone}
                id="input-contact-phone"
                type="tel"
                inputMode="numeric"
                placeholder="03XX-XXXXXXX"
                maxLength={12}
                className={cn(contactError && "border-destructive")}
                value={form.contactPhoneRes}
                onChange={(e) => setForm((f) => ({ ...f, contactPhoneRes: formatMobileInput(e.target.value) }))}
                onBlur={() => setFieldTouched((t) => ({ ...t, contactPhoneRes: true }))}
              />
            </FormField>
            <FormField label="Postal address" className="sm:col-span-2 lg:col-span-3">
              <IconTextarea
                icon={MapPin}
                rows={2}
                placeholder="House no., street, area, city"
                value={form.postalAddress}
                onChange={(e) => setForm((f) => ({ ...f, postalAddress: e.target.value }))}
              />
            </FormField>
            <FormField label="Permanent address" className="sm:col-span-2 lg:col-span-3">
              <IconTextarea
                icon={Home}
                rows={2}
                placeholder="Permanent home address (if different)"
                value={form.permanentAddress}
                onChange={(e) => setForm((f) => ({ ...f, permanentAddress: e.target.value }))}
              />
            </FormField>
          </div>
        </section>

        <section className={sectionShellClass(isActivate || isDirect)}>
          <SectionTitle>4. Previous school / college</SectionTitle>
          <FormField label="Student current school / college">
            <IconInput
              icon={School}
              placeholder="Name of current or last attended school"
              value={form.currentSchoolCollege}
              onChange={(e) => setForm((f) => ({ ...f, currentSchoolCollege: e.target.value }))}
            />
          </FormField>
        </section>

        <section className={sectionShellClass(isActivate || isDirect)}>
          <div className="flex items-center justify-between gap-2">
            <SectionTitle>5. Academic history</SectionTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1"
              onClick={() => setForm((f) => ({ ...f, academicHistory: [...f.academicHistory, emptyAcademicRow()] }))}
            >
              <Plus className="h-3.5 w-3.5" /> Add row
            </Button>
          </div>
          <div className="overflow-x-auto border rounded-md">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="text-left p-2">Institution</th>
                  <th className="text-left p-2">Class</th>
                  <th className="text-left p-2">Total</th>
                  <th className="text-left p-2">Obtained</th>
                  <th className="text-left p-2">%</th>
                  <th className="text-left p-2">Year</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {form.academicHistory.map((row, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="p-1">
                      <Input className="h-8 text-xs" placeholder="School name" value={row.institutionName} onChange={(e) => updateAcademic(i, { institutionName: e.target.value })} />
                    </td>
                    <td className="p-1">
                      <Input className="h-8 text-xs" placeholder="Class" value={row.className} onChange={(e) => updateAcademic(i, { className: e.target.value })} />
                    </td>
                    <td className="p-1">
                      <Input className="h-8 text-xs" type="number" min={0} placeholder="Total" value={row.totalMarks} onChange={(e) => updateAcademic(i, { totalMarks: e.target.value })} />
                    </td>
                    <td className="p-1">
                      <Input className="h-8 text-xs" type="number" min={0} placeholder="Obtained" value={row.obtainedMarks} onChange={(e) => updateAcademic(i, { obtainedMarks: e.target.value })} />
                    </td>
                    <td className="p-1">
                      <Input className="h-8 text-xs" type="number" min={0} max={100} placeholder="%" value={row.percentage} onChange={(e) => updateAcademic(i, { percentage: e.target.value })} />
                    </td>
                    <td className="p-1">
                      <Input className="h-8 text-xs" placeholder="Year" value={row.year} onChange={(e) => updateAcademic(i, { year: e.target.value })} />
                    </td>
                    <td className="p-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setForm((f) => ({
                          ...f,
                          academicHistory: f.academicHistory.length > 1
                            ? f.academicHistory.filter((_, j) => j !== i)
                            : [emptyAcademicRow()],
                        }))}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={sectionShellClass(isActivate || isDirect, true)}>
          <SectionTitle
            description={
              isActivate
                ? "Assign section, subjects, and review fees before activation."
                : isDirect
                  ? "Assign section, subjects, and review fees before registering."
                  : undefined
            }
          >
            6. Class & subject selection
          </SectionTitle>
          <FormField id="field-class" label="Class" required error={fieldErr("field-class")}>
            <IconSelect
              id="enroll-class"
              icon={GraduationCap}
              className={cn(fieldErr("field-class") && "border-destructive")}
              value={form.classId}
              onChange={(e) => {
                setForm((f) => ({
                  ...f,
                  classId: e.target.value,
                  sectionId: "",
                  disciplineId: "",
                  selectedSubjects: [],
                  isFullPackage: false,
                }));
                setChoiceSelections({});
              }}
            >
              <ClassProgramOptions classes={classes} emptyLabel="Choose class to enroll…" />
            </IconSelect>
          </FormField>

          <FormField id="field-section" label="Section" required error={fieldErr("field-section")}>
            <IconSelect
              id="enroll-section"
              icon={GraduationCap}
              className={cn(fieldErr("field-section") && "border-destructive")}
              value={form.sectionId}
              onChange={(e) => {
                setForm((f) => ({
                  ...f,
                  sectionId: e.target.value,
                  selectedSubjects: [],
                  isFullPackage: false,
                }));
                setChoiceSelections({});
              }}
              disabled={!form.classId || sectionsLoading}
            >
              <option value="">{form.classId ? "Choose section…" : "Select class first…"}</option>
              {sections.map((s) => (
                <option key={s._id} value={s._id}>{s.sectionName}</option>
              ))}
            </IconSelect>
          </FormField>

          {requiresDiscipline && (
            <FormField
              id="field-discipline"
              label="Discipline / Stream"
              required
              error={fieldErr("field-discipline")}
            >
              <IconSelect
                id="enroll-discipline"
                icon={GraduationCap}
                className={cn(fieldErr("field-discipline") && "border-destructive")}
                value={form.disciplineId}
                onChange={(e) => {
                  setForm((f) => ({
                    ...f,
                    disciplineId: e.target.value,
                    selectedSubjects: [],
                    isFullPackage: false,
                  }));
                  setChoiceSelections({});
                }}
                disabled={!form.classId}
              >
                <option value="">Choose Medical / Engineering / ICS…</option>
                {disciplines.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </IconSelect>
              {disciplines.length === 0 && (
                <p className="text-xs text-muted-foreground mt-1">
                  No active disciplines — configure them under Student Management → Disciplines.
                </p>
              )}
            </FormField>
          )}

          {form.classId && form.sectionId && (!requiresDiscipline || form.disciplineId) && (
            <div
              id="field-subjects"
              className={cn(
                "space-y-4 rounded-lg border bg-muted/20 p-4",
                fieldErr("field-subjects") && "border-destructive",
              )}
            >
              <p className={cn("text-sm font-medium", fieldErr("field-subjects") && "text-destructive")}>
                Subjects for {selectedClassName}
                {form.disciplineId
                  ? ` · ${disciplines.find((d) => d._id === form.disciplineId)?.name || "stream"}`
                  : ""}
              </p>

              <label className="flex items-start gap-3 rounded-md border bg-background p-3 cursor-pointer hover:bg-muted/30">
                <Checkbox
                  checked={form.isFullPackage}
                  onCheckedChange={(v) => selectFullPackage(Boolean(v))}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-medium text-sm">Full package</span>
                </div>
              </label>

              {enrollmentLoading && (
                <p className="text-sm text-muted-foreground">Loading subjects…</p>
              )}

              {!enrollmentLoading && hasChoiceGroups && enrollmentLayout && (
                <>
                  {form.isFullPackage && enrollmentLayout.coreSubjects.length > 0 && (
                    <div className="space-y-2 rounded-md border bg-background p-3">
                      <p className="text-sm font-medium">Included in full package</p>
                      <div className="flex flex-wrap gap-2">
                        {enrollmentLayout.coreSubjects.map((s) => (
                          <span
                            key={s._id}
                            className="inline-flex items-center rounded-full border bg-muted/30 px-3 py-1 text-sm"
                          >
                            {s.subjectName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {enrollmentLayout.choiceGroups.map((group) => (
                    <div key={group._id} className="space-y-2 rounded-md border bg-background p-3">
                      <p className="text-sm font-medium">{group.groupName}</p>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {group.subjects.map((s) => {
                          const selected = choiceSelections[group._id] === s._id;
                          return (
                            <label
                              key={s._id}
                              className={`flex items-center gap-3 rounded-md border p-3 cursor-pointer transition-colors ${selected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                                }`}
                            >
                              <Checkbox
                                checked={selected}
                                onCheckedChange={(checked) =>
                                  toggleGroupChoice(group._id, s._id, checked === true)
                                }
                              />
                              <div>
                                <p className="font-medium text-sm">{s.subjectName}</p>
                                <p className="text-xs text-muted-foreground">{s.subjectCode}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {!subjectSelectionValid && (
                    <p className="text-sm text-destructive">
                      {form.isFullPackage
                        ? "Pick one subject from each group above."
                        : "Select at least one subject. From each group, you may enroll in only one subject."}
                    </p>
                  )}
                </>
              )}

              {!form.isFullPackage && (
                <div className="space-y-4">
                  {!enrollmentLoading && hasChoiceGroups && enrollmentLayout && (
                    <>
                      {enrollmentLayout.coreSubjects.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-sm font-medium">Subjects to enroll</p>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {enrollmentLayout.coreSubjects.map((s) => {
                              const selected = form.selectedSubjects.includes(s._id);
                              return (
                                <label
                                  key={s._id}
                                  className={`flex items-center gap-3 rounded-md border p-3 cursor-pointer transition-colors ${selected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                                    }`}
                                >
                                  <Checkbox
                                    checked={selected}
                                    onCheckedChange={() => toggleSubject(s._id)}
                                  />
                                  <div>
                                    <p className="font-medium text-sm">{s.subjectName}</p>
                                    <p className="text-xs text-muted-foreground">{s.subjectCode}</p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {!enrollmentLoading && !hasChoiceGroups && (
                    <>
                      {(sharedSubjects || streamSubjects) ? (
                        <div className="space-y-3">
                          {streamSubjects && streamSubjects.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-sm font-medium">Stream subjects</p>
                              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                {streamSubjects.map((s) => {
                                  const selected = form.selectedSubjects.includes(s._id);
                                  return (
                                    <label
                                      key={s._id}
                                      className={`flex items-center gap-3 rounded-md border p-3 cursor-pointer transition-colors ${selected ? "border-primary bg-primary/5" : "bg-background hover:bg-muted/40"}`}
                                    >
                                      <Checkbox checked={selected} onCheckedChange={() => toggleSubject(s._id)} />
                                      <div className="min-w-0">
                                        <p className="font-medium text-sm truncate">{s.subjectName}</p>
                                        <p className="text-xs text-muted-foreground">{s.subjectCode}</p>
                                      </div>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          {sharedSubjects && sharedSubjects.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-sm font-medium">Shared subjects</p>
                              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                {sharedSubjects.map((s) => {
                                  const selected = form.selectedSubjects.includes(s._id);
                                  return (
                                    <label
                                      key={s._id}
                                      className={`flex items-center gap-3 rounded-md border p-3 cursor-pointer transition-colors ${selected ? "border-primary bg-primary/5" : "bg-background hover:bg-muted/40"}`}
                                    >
                                      <Checkbox checked={selected} onCheckedChange={() => toggleSubject(s._id)} />
                                      <div className="min-w-0">
                                        <p className="font-medium text-sm truncate">{s.subjectName}</p>
                                        <p className="text-xs text-muted-foreground">{s.subjectCode}</p>
                                      </div>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <p className="text-sm text-muted-foreground">
                            Or select one or more subjects (checkboxes):
                          </p>
                          {(enrollmentLayout?.coreSubjects.length ?? 0) === 0 ? (
                            <p className="text-sm text-amber-700 dark:text-amber-400">
                              No subjects found for this class. Add subjects in the Subjects tab first.
                            </p>
                          ) : (
                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                              {(enrollmentLayout?.coreSubjects ?? []).map((s) => {
                                const selected = form.selectedSubjects.includes(s._id);
                                return (
                                  <label
                                    key={s._id}
                                    className={`flex items-center gap-3 rounded-md border p-3 cursor-pointer transition-colors ${selected ? "border-primary bg-primary/5" : "bg-background hover:bg-muted/40"}`}
                                  >
                                    <Checkbox checked={selected} onCheckedChange={() => toggleSubject(s._id)} />
                                    <div className="min-w-0">
                                      <p className="font-medium text-sm truncate">{s.subjectName}</p>
                                      <p className="text-xs text-muted-foreground">{s.subjectCode}</p>
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                      {form.selectedSubjects.length > 0 && (
                        <p className="text-sm font-medium text-primary">
                          {form.selectedSubjects.length} subject{form.selectedSubjects.length > 1 ? "s" : ""} selected
                        </p>
                      )}
                      {!subjectSelectionValid && displayCoreSubjects.length > 0 && !fieldErr("field-subjects") && (
                        <p className="text-sm text-destructive">Select at least one subject or choose full package.</p>
                      )}
                    </>
                  )}
                </div>
              )}
              {fieldErr("field-subjects") ? (
                <p className="text-xs text-destructive">{fieldErr("field-subjects")}</p>
              ) : null}
            </div>
          )}

          <FeeModeSelector
            value={feeMode}
            onChange={handleFeeModeChange}
            disabled={!feePreview}
            relief={{
              value: form.feeReliefType,
              onChange: (type) => {
                // Leaving a full waiver restores the normal admission fee too.
                if (feeMode === "waiver") handleFeeModeChange("normal");
                setRelief({
                  feeReliefType: type,
                  reliefAmount: "0",
                  concessionCategory: "",
                  concessionPercent: "0",
                  exemptionRemarks: "",
                });
              },
            }}
          />

          {feeMode === "waiver" && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-600/30 bg-emerald-500/10 px-3 py-2">
              <FreeStudentBadge />
              <span className="text-sm text-emerald-900 dark:text-emerald-200">
                Full waiver — monthly and admission payable are ₨ 0
              </span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            {form.feeReliefType === "legacy" && feeMode !== "waiver" && (
              <div className="space-y-1 sm:col-span-2 rounded-lg border p-3 text-sm">
                <p className="font-medium">
                  Legacy discount: ₨ {(Number(form.monthlyFeeDiscount) || 0).toLocaleString()} / month
                  {feePreview && indicativePercent(Number(form.monthlyFeeDiscount) || 0, feePreview.monthlyFee)
                    ? ` (\u2248${indicativePercent(Number(form.monthlyFeeDiscount) || 0, feePreview.monthlyFee)}% of current fee)`
                    : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  Given before concession categories existed. The fixed amount is kept as is; the % is indicative
                  only. Choose Concession or Exemption above to convert it.
                </p>
                {feePreview && (Number(existingStudent?.monthlyFeeDiscount) || 0) > feePreview.monthlyFee && (
                  <p className="text-xs text-destructive">
                    The saved discount (₨ {(Number(existingStudent?.monthlyFeeDiscount) || 0).toLocaleString()}) is
                    more than the new monthly fee (₨ {feePreview.monthlyFee.toLocaleString()}). It will be capped at
                    the fee.
                  </p>
                )}
                {feePreview && (
                  <p className="text-xs text-muted-foreground">
                    Monthly tuition payable:{" "}
                    <span className="font-semibold text-foreground">
                      ₨ {(Number(form.monthlyPayable) || 0).toLocaleString()}
                    </span>
                  </p>
                )}
              </div>
            )}
            {form.feeReliefType && form.feeReliefType !== "legacy" && feeMode !== "waiver" && (
            <div className="space-y-3 sm:col-span-2 rounded-lg border p-3">
              <div className="grid sm:grid-cols-3 gap-3">
                {form.feeReliefType === "concession" && (
                  <FormField label="Concession category">
                    <select
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-70"
                      value={form.concessionCategory}
                      onChange={(e) => {
                        const cat = concessionCategories.find((c) => c.key === e.target.value);
                        setRelief(
                          {
                            concessionCategory: e.target.value,
                            concessionPercent: String(Number(cat?.discountPercent) || 0),
                          },
                          true,
                        );
                      }}
                    >
                      <option value="">
                        {form.reliefDirty || form.concessionCategory ? "— Select category —" : "No category (old discount)"}
                      </option>
                      {concessionCategories
                        .filter((c) => c.isActive || c.key === form.concessionCategory)
                        .map((c) => (
                          <option key={c._id} value={c.key}>
                            {c.name} ({Number(c.discountPercent) || 0}%)
                          </option>
                        ))}
                    </select>
                  </FormField>
                )}
                {form.feeReliefType === "exemption" && (
                  <FormField label="Exemption remarks" className="sm:col-span-2">
                    <ExemptionRemarksInput
                      value={form.exemptionRemarks}
                      onChange={(v) => setRelief({ exemptionRemarks: v })}
                    />
                  </FormField>
                )}
                {form.feeReliefType && (
                  <FormField
                    label={form.feeReliefType === "concession" ? "Concession (PKR / month)" : "Exemption (PKR / month)"}
                  >
                    <IconInput
                      icon={Tag}
                      type="number"
                      min={0}
                      step={1}
                      max={feePreview?.monthlyFee}
                      value={form.reliefAmount}
                      disabled={form.feeReliefType === "concession" && !form.concessionCategory && form.reliefDirty}
                      onChange={(e) => setRelief({ reliefAmount: e.target.value })}
                    />
                  </FormField>
                )}
              </div>
              {feePreview && (
                <p className="text-xs text-muted-foreground">
                  Monthly tuition payable:{" "}
                  <span className="font-semibold text-foreground">
                    ₨ {(Number(form.monthlyPayable) || 0).toLocaleString()}
                  </span>
                  {` (₨ ${feePreview.monthlyFee.toLocaleString()} − ${
                    form.feeReliefType === "exemption" ? "exemption" : "concession"
                  } ₨ ${(Number(form.monthlyFeeDiscount) || 0).toLocaleString()})`}
                </p>
              )}
              {form.reliefDirty && form.feeReliefType === "concession" && !form.concessionCategory && (
                <p className="text-xs text-destructive">Choose a concession category.</p>
              )}
              {form.reliefDirty && form.feeReliefType === "exemption" && !form.exemptionRemarks.trim() && (
                <p className="text-xs text-destructive">Enter or choose exemption remarks.</p>
              )}
            </div>
            )}
            <FormField label="Admission total payable (PKR)">
              <IconInput
                icon={Tag}
                type="number"
                min={0}
                step={1}
                max={feePreview?.admissionFee}
                placeholder={feePreview ? String(feePreview.admissionFee) : "0"}
                value={form.admissionPayable}
                disabled={feeMode === "waiver"}
                onChange={(e) => {
                  const raw = e.target.value;
                  const list = feePreview?.admissionFee ?? 0;
                  const payable = Math.min(Math.max(0, Number(raw) || 0), list || Number(raw) || 0);
                  setFeeMode("normal");
                  setForm((f) => ({
                    ...f,
                    admissionPayable: raw,
                    admissionFeeDiscount: list
                      ? String(Math.max(0, list - payable))
                      : f.admissionFeeDiscount,
                  }));
                }}
              />
              <p className="text-xs text-muted-foreground mt-1">
                One-time admission amount. Discount is calculated automatically
                {feePreview
                  ? ` (list ₨ ${feePreview.admissionFee.toLocaleString()} − discount ₨ ${(Number(form.admissionFeeDiscount) || 0).toLocaleString()})`
                  : ""}
              </p>
            </FormField>
          </div>

          {form.classId && (
            <div className="rounded-md border">
              <div className="px-3 py-2 border-b text-xs font-medium text-muted-foreground">
                Additional charges for this student (optional)
              </div>
              <AdditionalChargesChecklist
                charges={applicableCharges}
                selectedIds={form.defaultChargeIds}
                onChange={(ids) => setForm((f) => ({ ...f, defaultChargeIds: ids }))}
                emptyLabel="No additional charges apply to this class/section yet."
              />
              {selectedChargesTotal > 0 && (
                <p className="px-3 py-2 border-t text-xs text-muted-foreground">
                  Selected charges add {formatPkr(selectedChargesTotal)} on the first-month challan
                  {recurringChargesTotal > 0
                    ? ` and ${formatPkr(recurringChargesTotal)} on later months when applicable`
                    : ""}
                  .
                </p>
              )}
            </div>
          )}

          {feePreview && (
            <div className="rounded-lg border border-accent/30 bg-accent/5 p-4 grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 text-sm">
              <div>
                <span className="text-muted-foreground">Monthly fee</span>
                <p className="font-bold text-lg">₨ {feePreview.monthlyFee.toLocaleString()}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Admission fee</span>
                <p className="font-bold text-lg">₨ {feePreview.admissionFee.toLocaleString()}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Subtotal</span>
                <p className="font-bold text-lg">
                  ₨ {(feePreview.subtotal ?? feePreview.monthlyFee + feePreview.admissionFee).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Monthly discount</span>
                <p className="font-bold text-lg text-destructive">
                  − ₨ {(feePreview.monthlyFeeDiscount ?? 0).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Admission discount</span>
                <p className="font-bold text-lg text-destructive">
                  − ₨ {(feePreview.admissionFeeDiscount ?? 0).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">First month due</span>
                <p className="font-bold text-lg text-accent">
                  ₨ {(feePreview.totalFee + selectedChargesTotal).toLocaleString()}
                </p>
                {selectedChargesTotal > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    includes {formatPkr(selectedChargesTotal)} charges
                  </p>
                )}
              </div>
              <div>
                <span className="text-muted-foreground">Next months</span>
                <p className="font-bold text-lg">
                  ₨{" "}
                  {(
                    Math.max(
                      0,
                      (feePreview.monthlyFee || 0) - (feePreview.monthlyFeeDiscount || 0),
                    ) + recurringChargesTotal
                  ).toLocaleString()}
                </p>
                {recurringChargesTotal > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    includes {formatPkr(recurringChargesTotal)} charges
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        <div className={cn(
          "flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2",
          (isActivate || isDirect) && "rounded-xl border bg-muted/20 p-4 sm:p-5",
        )}>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            disabled={saveMut.isPending}
            className={cn((isActivate || isDirect) && "gap-2")}
            onClick={() => {
              setFieldTouched({
                fatherGuardianCnic: true,
                mobileNo: true,
                contactPhoneRes: true,
              });
              if (!canSubmit) {
                setShowSubmitErrors(true);
                const first = submitBlockers[0];
                toast({
                  title: "Missing required fields",
                  description: first?.message
                    ?? submitBlockers.map((b) => b.message).join("; "),
                  variant: "destructive",
                });
                if (first) scrollToSubmitField(first.fieldId);
                return;
              }
              setShowSubmitErrors(false);
              saveMut.mutate();
            }}
          >
            {saveMut.isPending
              ? "Saving…"
              : isActivate
                ? (
                  <>
                    <CircleCheck className="h-4 w-4" />
                    Activate student
                  </>
                )
                : isDirect
                  ? (
                    <>
                      <CircleCheck className="h-4 w-4" />
                      Register student
                    </>
                  )
                  : isEdit
                    ? "Save changes"
                    : "Register & enroll"}
          </Button>
        </div>
      </div>
    </div>
  );

  const credentialsDialog = (
    <Dialog
      open={Boolean(credentials)}
      onOpenChange={(o) => {
        if (!o) {
          setCredentials(null);
          if (asDialog) onOpenChange?.(false);
          else navigate(detailHref, { replace: true });
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CircleCheck className="h-5 w-5 text-primary" />
            {isDirect ? "Student registered" : "Student activated"}
          </DialogTitle>
        </DialogHeader>
        {credentials && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border bg-muted/30 p-4 grid sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Student ID</p>
                <p className="font-medium">{credentials.studentId}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Roll number</p>
                <p className="font-medium">{credentials.rollNumber}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Parent login email</p>
                <p className="font-medium break-all">
                  {credentials.parentEmail || credentials.studentEmail}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Parent password</p>
                <p className="font-medium font-mono tracking-wide">
                  {credentials.parentPassword || credentials.studentPassword || "Concept@1234"}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Only parents have portal access. Share these credentials with the family. Default
              password is Concept@1234.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button
            onClick={() => {
              setCredentials(null);
              if (asDialog) onOpenChange?.(false);
              else navigate(detailHref, { replace: true });
            }}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (asDialog) {
    if (!open) return credentialsDialog;
    return (
      <>
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader className="space-y-2">
              <DialogTitle>Complete admission & activate</DialogTitle>
              <DialogDescription>
                Review intake details, complete the profile, assign section and subjects, then activate the student.
              </DialogDescription>
            </DialogHeader>
            {formBody}
          </DialogContent>
        </Dialog>
        {credentialsDialog}
      </>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {formBody}
      {credentialsDialog}
    </div>
  );
}
